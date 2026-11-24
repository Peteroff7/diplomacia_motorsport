import { prisma } from "./prisma";
import {
  MAX_PRACTICE_SESSIONS_PER_RACE,
  PRACTICE_SESSION_COST,
  PracticeFocusArea,
  simulatePracticeSession,
} from "@/engine/practice";
import { SimCar, WeatherCondition } from "@/engine/types";
import {
  createNotification,
  getNotificationsStore,
  saveNotificationsStore,
} from "./notifications";
import { invalidateCacheTags } from "./server-cache";
import { invalidateUserSessionCache } from "./session";

const VALID_FOCUS_AREAS: PracticeFocusArea[] = [
  "BALANCED",
  "QUALY_PACE",
  "RACE_PACE",
  "TIRE_TEST",
];

function normalizeFocusArea(raw?: string | null): PracticeFocusArea {
  if (raw && VALID_FOCUS_AREAS.includes(raw as PracticeFocusArea)) {
    return raw as PracticeFocusArea;
  }
  return "BALANCED";
}

function getFocusLabel(focusArea: PracticeFocusArea): string {
  switch (focusArea) {
    case "QUALY_PACE":
      return "Ritmo de Classificação";
    case "RACE_PACE":
      return "Ritmo de Corrida";
    case "TIRE_TEST":
      return "Gestão e Teste de Pneus";
    case "BALANCED":
    default:
      return "Setup Equilibrado";
  }
}

async function markPracticeRequestNotificationStatus(
  sessionId: string,
  actionStatus: "ACCEPTED" | "REJECTED"
) {
  const store = await getNotificationsStore({ fresh: true });
  let changed = false;
  const updated = store.map((n) => {
    if (
      n.type === "PRACTICE_REQUEST" &&
      n.practiceData?.sessionId === sessionId &&
      n.actionStatus === "PENDING"
    ) {
      changed = true;
      return {
        ...n,
        actionStatus,
        read: true,
      };
    }
    return n;
  });

  if (changed) {
    await saveNotificationsStore(updated);
  }
}

/**
 * Validação mandatória: Os treinos livres de uma etapa só podem ser liberados
 * se a etapa anterior da temporada já tiver sido concluída ou oficialmente HOMOLOGADA.
 */
export async function ensurePreviousRaceHomologated(race: {
  id: string;
  seasonId: string;
  roundNumber: number;
  name: string;
}) {
  if (race.roundNumber <= 1) return;

  const previousRace = await prisma.race.findFirst({
    where: {
      seasonId: race.seasonId,
      roundNumber: race.roundNumber - 1,
    },
    select: {
      id: true,
      name: true,
      roundNumber: true,
      status: true,
    },
  });

  if (
    !previousRace ||
    (previousRace.status !== "HOMOLOGATED" &&
      previousRace.status !== "COMPLETED")
  ) {
    const prevStatusLabel =
      previousRace?.status === "QUALIFYING_READY"
        ? "Classificação em Andamento"
        : previousRace?.status === "SCHEDULED"
        ? "Agendada"
        : previousRace?.status || "Pendente";

    throw new Error(
      `Os treinos livres para o ${race.name} estão bloqueados. Os treinos desta etapa só serão liberados após a realização ou homologação da etapa anterior (${previousRace?.name || `Etapa #${race.roundNumber - 1}`} — Status atual: ${prevStatusLabel}).`
    );
  }
}

export async function requestPracticeSession(params: {
  userId: string;
  raceId: string;
  focusArea?: string | null;
}) {
  const { userId, raceId } = params;
  const focusArea = normalizeFocusArea(params.focusArea);

  const driver = await prisma.driver.findUnique({
    where: { userId },
    select: {
      id: true,
      userId: true,
      name: true,
      code: true,
      number: true,
      isTitular: true,
      teamId: true,
      team: {
        select: {
          id: true,
          name: true,
          shortName: true,
          status: true,
          ownerId: true,
          budget: true,
        },
      },
    },
  });

  if (!driver) {
    throw new Error("Perfil de piloto não encontrado para este usuário.");
  }

  if (!driver.teamId || !driver.team || driver.team.status !== "APPROVED") {
    throw new Error(
      "Você precisa estar vinculado a uma escuderia homologada para solicitar treinos."
    );
  }

  if (!driver.isTitular) {
    throw new Error(
      "Apenas pilotos titulares da escuderia podem solicitar sessões de treino livre."
    );
  }

  const race = await prisma.race.findUnique({
    where: { id: raceId },
    select: {
      id: true,
      name: true,
      status: true,
      roundNumber: true,
      seasonId: true,
    },
  });

  if (!race) {
    throw new Error("Corrida não encontrada.");
  }

  if (race.status !== "SCHEDULED" && race.status !== "QUALIFYING_READY") {
    throw new Error(
      "Os treinos livres só podem ser realizados antes da largada oficial da corrida."
    );
  }

  await ensurePreviousRaceHomologated(race);

  const existingSessions = await prisma.driverPracticeSession.findMany({
    where: {
      raceId: race.id,
      driverId: driver.id,
      status: { in: ["PENDING", "APPROVED", "COMPLETED"] },
    },
    orderBy: { requestedAt: "asc" },
    select: {
      id: true,
      status: true,
      sessionNumber: true,
    },
  });

  const pendingSession = existingSessions.find((s) => s.status === "PENDING");
  if (pendingSession) {
    throw new Error(
      "Você já possui uma solicitação de treino aguardando autorização do dono da escuderia."
    );
  }

  const approvedSession = existingSessions.find((s) => s.status === "APPROVED");
  if (approvedSession) {
    throw new Error(
      "Você já possui um treino autorizado e liberado! Aperte o botão para treinar antes de solicitar outro."
    );
  }

  if (existingSessions.length >= MAX_PRACTICE_SESSIONS_PER_RACE) {
    throw new Error(
      `Limite de ${MAX_PRACTICE_SESSIONS_PER_RACE} treinos antes da classificação já atingido para esta prova.`
    );
  }

  if (driver.team.budget < PRACTICE_SESSION_COST) {
    throw new Error(
      `A escuderia ${driver.team.name} não possui saldo suficiente ($ ${PRACTICE_SESSION_COST.toLocaleString("pt-BR")} necessários).`
    );
  }

  const sessionNumber = existingSessions.length + 1;

  const session = await prisma.driverPracticeSession.create({
    data: {
      raceId: race.id,
      driverId: driver.id,
      teamId: driver.team.id,
      sessionNumber,
      focusArea,
      status: "PENDING",
      cost: PRACTICE_SESSION_COST,
    },
  });

  const focusLabel = getFocusLabel(focusArea);

  await createNotification({
    type: "PRACTICE_REQUEST",
    title: `Solicitação de Treino #${sessionNumber}: #${driver.number} ${driver.name}`,
    message: `O piloto #${driver.number} ${driver.name} solicitou autorização para o Treino Livre #${sessionNumber} (${focusLabel}) no ${race.name}. Custo para a escuderia: $ ${PRACTICE_SESSION_COST.toLocaleString("pt-BR")}.`,
    targetUserId: driver.team.ownerId,
    targetTeamId: driver.team.id,
    actionable: true,
    actionStatus: "PENDING",
    practiceData: {
      sessionId: session.id,
      raceId: race.id,
      raceName: race.name,
      sessionNumber,
      cost: PRACTICE_SESSION_COST,
      focusArea,
      teamId: driver.team.id,
      teamName: driver.team.name,
      driverId: driver.id,
      driverName: driver.name,
      driverNumber: driver.number,
      ownerUserId: driver.team.ownerId,
      driverUserId: driver.userId || userId,
    },
  });

  invalidateCacheTags(["drivers", "teams", "user", "notifications"]);
  invalidateUserSessionCache(userId);
  invalidateUserSessionCache(driver.team.ownerId);

  return {
    session,
    message: `Solicitação de Treino #${sessionNumber} enviada para aprovação do dono da ${driver.team.name}!`,
  };
}

export async function respondPracticeSession(params: {
  actorUserId?: string | null;
  isAdmin: boolean;
  sessionId: string;
  decision: "APPROVE" | "REJECT";
  rejectionReason?: string | null;
}) {
  const { actorUserId, isAdmin, sessionId, decision, rejectionReason } = params;

  const session = await prisma.driverPracticeSession.findUnique({
    where: { id: sessionId },
    include: {
      team: {
        select: {
          id: true,
          name: true,
          ownerId: true,
          budget: true,
        },
      },
      driver: {
        select: {
          id: true,
          userId: true,
          name: true,
          number: true,
        },
      },
      race: {
        select: {
          id: true,
          name: true,
          status: true,
          roundNumber: true,
          seasonId: true,
        },
      },
    },
  });

  if (!session) {
    throw new Error("Solicitação de treino não encontrada.");
  }

  const isTeamOwner = Boolean(actorUserId && session.team.ownerId === actorUserId);
  if (!isTeamOwner && !isAdmin) {
    throw new Error(
      "Apenas o proprietário da escuderia pode aprovar ou recusar solicitações de treino."
    );
  }

  if (session.status !== "PENDING") {
    throw new Error("Esta solicitação de treino já foi processada.");
  }

  if (decision === "APPROVE") {
    if (session.race.status !== "SCHEDULED" && session.race.status !== "QUALIFYING_READY") {
      throw new Error(
        "Não é possível aprovar o treino pois esta corrida já foi concluída."
      );
    }

    await ensurePreviousRaceHomologated(session.race);

    const result = await prisma.$transaction(async (tx) => {
      const budgetUpdate = await tx.team.updateMany({
        where: {
          id: session.teamId,
          budget: { gte: session.cost },
        },
        data: {
          budget: { decrement: session.cost },
        },
      });

      if (budgetUpdate.count === 0) {
        throw new Error(
          `Caixa insuficiente na escuderia ($ ${session.cost.toLocaleString("pt-BR")} necessários).`
        );
      }

      const sessionUpdate = await tx.driverPracticeSession.updateMany({
        where: {
          id: session.id,
          status: "PENDING",
        },
        data: {
          status: "APPROVED",
          approvedAt: new Date(),
        },
      });

      if (sessionUpdate.count === 0) {
        throw new Error("Esta solicitação de treino já foi processada.");
      }

      const [updatedSession, updatedTeam] = await Promise.all([
        tx.driverPracticeSession.findUnique({ where: { id: session.id } }),
        tx.team.findUnique({
          where: { id: session.teamId },
          select: { budget: true },
        }),
      ]);

      return { updatedSession, newBudget: updatedTeam?.budget ?? 0 };
    });

    await markPracticeRequestNotificationStatus(session.id, "ACCEPTED");

    if (session.driver.userId) {
      await createNotification({
        type: "PRACTICE_APPROVED",
        title: `Treino #${session.sessionNumber} Permitido: ${session.race.name}`,
        message: `A escuderia ${session.team.name} autorizou seu Treino Livre #${session.sessionNumber} para o ${session.race.name} ($ ${session.cost.toLocaleString("pt-BR")} debitados). Acesse a aba Carreira e aperte o botão para treinar!`,
        targetUserId: session.driver.userId,
      });
    }

    invalidateCacheTags(["teams", "drivers", "user", "notifications"]);
    invalidateUserSessionCache(session.team.ownerId);
    if (session.driver.userId) {
      invalidateUserSessionCache(session.driver.userId);
    }

    return {
      session: result.updatedSession,
      newBudget: result.newBudget,
      message: `Treino permitido! $ ${session.cost.toLocaleString("pt-BR")} debitados da escuderia e piloto notificado para entrar na pista.`,
    };
  }

  const updatedSession = await prisma.driverPracticeSession.update({
    where: { id: session.id },
    data: {
      status: "REJECTED",
      rejectionReason: rejectionReason || null,
    },
  });

  await markPracticeRequestNotificationStatus(session.id, "REJECTED");

  if (session.driver.userId) {
    await createNotification({
      type: "PRACTICE_REJECTED",
      title: `Treino #${session.sessionNumber} Recusado: ${session.race.name}`,
      message: `O proprietário da escuderia ${session.team.name} recusou sua solicitação de Treino Livre #${session.sessionNumber} para o ${session.race.name}.${rejectionReason ? ` Motivo: ${rejectionReason}` : ""}`,
      targetUserId: session.driver.userId,
    });
  }

  invalidateCacheTags(["teams", "drivers", "user", "notifications"]);
  invalidateUserSessionCache(session.team.ownerId);
  if (session.driver.userId) {
    invalidateUserSessionCache(session.driver.userId);
  }

  return {
    session: updatedSession,
    message: "Solicitação de treino recusada.",
  };
}

export async function executePracticeSession(params: {
  actorUserId?: string | null;
  isAdmin: boolean;
  sessionId: string;
}) {
  const { actorUserId, isAdmin, sessionId } = params;

  const session = await prisma.driverPracticeSession.findUnique({
    where: { id: sessionId },
    include: {
      driver: {
        include: { attributes: true },
      },
      team: {
        select: {
          id: true,
          name: true,
          ownerId: true,
        },
      },
      race: {
        include: { circuit: true },
      },
    },
  });

  if (!session) {
    throw new Error("Sessão de treino não encontrada.");
  }

  const isDriverOwner = Boolean(actorUserId && session.driver.userId === actorUserId);
  const isTeamOwner = Boolean(actorUserId && session.team.ownerId === actorUserId);
  if (!isDriverOwner && !isTeamOwner && !isAdmin) {
    throw new Error("Você não tem permissão para executar esta sessão de treino.");
  }

  if (session.status !== "APPROVED") {
    throw new Error(
      session.status === "PENDING"
        ? "Este treino ainda aguarda autorização do proprietário da escuderia."
        : session.status === "COMPLETED"
        ? "Esta sessão de treino já foi concluída."
        : "Esta sessão de treino não está autorizada para pista."
    );
  }

  if (session.race.status !== "SCHEDULED" && session.race.status !== "QUALIFYING_READY") {
    throw new Error(
      "A janela de treinos foi encerrada porque esta corrida já foi concluída."
    );
  }

  await ensurePreviousRaceHomologated(session.race);

  if (!session.driver.attributes) {
    throw new Error("Atributos do piloto não encontrados.");
  }

  const [teamCar, lastCompletedPractice] = await Promise.all([
    prisma.car.findUnique({
      where: {
        teamId_seasonId: {
          teamId: session.teamId,
          seasonId: session.race.seasonId,
        },
      },
    }),
    prisma.driverPracticeSession.findFirst({
      where: {
        driverId: session.driverId,
        status: "COMPLETED",
      },
      orderBy: [{ completedAt: "desc" }, { requestedAt: "desc" }],
      select: {
        id: true,
        levelUpOccurred: true,
      },
    }),
  ]);

  const car: SimCar = teamCar
    ? {
        teamId: teamCar.teamId,
        modelName: teamCar.modelName,
        aerodynamics: teamCar.aerodynamics,
        engine: teamCar.engine,
        tires: teamCar.tires,
        chassis: teamCar.chassis,
        overall: teamCar.overall,
      }
    : {
        teamId: session.teamId,
        modelName: "STD-26",
        aerodynamics: 60,
        engine: 60,
        tires: 60,
        chassis: 60,
        overall: 60,
      };

  const simResult = simulatePracticeSession({
    driver: {
      id: session.driver.id,
      name: session.driver.name,
      level: session.driver.level,
      xp: session.driver.xp,
      attributes: {
        speed: session.driver.attributes.speed,
        control: session.driver.attributes.control,
        consistency: session.driver.attributes.consistency,
        overtaking: session.driver.attributes.overtaking,
        defense: session.driver.attributes.defense,
        tireManagement: session.driver.attributes.tireManagement,
        overall: session.driver.attributes.overall,
      },
    },
    car,
    circuit: {
      id: session.race.circuit.id,
      name: session.race.circuit.name,
      country: session.race.circuit.country,
      lengthKm: session.race.circuit.lengthKm,
      laps: session.race.circuit.laps,
      corners: session.race.circuit.corners,
      baseLapTimeMs: session.race.circuit.baseLapTimeMs,
      straightRatio: session.race.circuit.straightRatio,
      overtakingDifficulty: session.race.circuit.overtakingDifficulty,
      tireWearRate: session.race.circuit.tireWearRate,
      weightAero: session.race.circuit.weightAero,
      weightEngine: session.race.circuit.weightEngine,
      weightTires: session.race.circuit.weightTires,
      weightChassis: session.race.circuit.weightChassis,
    },
    weather: (session.race.weather as WeatherCondition) || "DRY",
    focusArea: normalizeFocusArea(session.focusArea),
    seed: `${session.race.randomSeed}-practice-${session.id}-${session.sessionNumber}`,
    previousCompletedSessionLevelUp: Boolean(
      lastCompletedPractice?.levelUpOccurred
    ),
  });

  const completedSession = await prisma.$transaction(async (tx) => {
    const guard = await tx.driverPracticeSession.updateMany({
      where: {
        id: session.id,
        status: "APPROVED",
      },
      data: {
        status: "COMPLETED",
        bestLapTimeMs: simResult.bestLapTimeMs,
        consistencyScore: simResult.consistencyScore,
        performanceRating: simResult.performanceRating,
        lapsCompleted: simResult.lapsCompleted,
        telemetryJson: JSON.stringify(simResult.telemetry),
        xpEarned: simResult.xpEarned,
        levelBefore: simResult.levelBefore,
        levelAfter: simResult.levelAfter,
        pointsAwarded: simResult.pointsAwarded,
        levelUpOccurred: simResult.levelUpOccurred,
        completedAt: new Date(),
      },
    });

    if (guard.count === 0) {
      throw new Error("Esta sessão de treino já foi executada.");
    }

    await tx.driver.update({
      where: { id: session.driverId },
      data: {
        xp: simResult.newXp,
        level: simResult.levelAfter,
        availablePoints: {
          increment: simResult.pointsAwarded,
        },
      },
    });

    await tx.experienceHistory.create({
      data: {
        driverId: session.driverId,
        raceId: session.raceId,
        xpGained: simResult.xpEarned,
        reasonSummary: `Treino Livre #${session.sessionNumber} — ${session.race.name} (Desempenho ${simResult.performanceRating}/100)`,
        breakdownJson: JSON.stringify({
          source: "FREE_PRACTICE",
          sessionId: session.id,
          sessionNumber: session.sessionNumber,
          focusArea: session.focusArea,
          bestLapTimeMs: simResult.bestLapTimeMs,
          consistencyScore: simResult.consistencyScore,
          performanceRating: simResult.performanceRating,
          levelCapApplied: simResult.levelCapApplied,
        }),
        levelBefore: simResult.levelBefore,
        levelAfter: simResult.levelAfter,
        pointsAwarded: simResult.pointsAwarded,
      },
    });

    return tx.driverPracticeSession.findUnique({
      where: { id: session.id },
    });
  });

  invalidateCacheTags(["drivers", "teams", "races", "user"]);
  if (session.driver.userId) {
    invalidateUserSessionCache(session.driver.userId);
  }
  invalidateUserSessionCache(session.team.ownerId);

  return {
    session: completedSession,
    simulation: simResult,
    driverProgress: {
      level: simResult.levelAfter,
      xp: simResult.newXp,
      pointsAwarded: simResult.pointsAwarded,
      levelUpOccurred: simResult.levelUpOccurred,
      levelCapApplied: simResult.levelCapApplied,
    },
    message: simResult.levelUpOccurred
      ? `Treino concluído! Você ganhou +${simResult.xpEarned} XP e subiu para o Nível ${simResult.levelAfter} (+${simResult.pointsAwarded} pontos de atributo)!`
      : `Treino concluído! Você ganhou +${simResult.xpEarned} XP com desempenho ${simResult.performanceRating}/100.`,
  };
}

