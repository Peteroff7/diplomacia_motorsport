import { prisma } from "./prisma";
import {
  applyExperienceGain,
  getPointsForPosition,
} from "@/engine/progression";
import { simulateQualifying, simulateRace } from "@/engine/simulator";
import {
  QualifyingEntry,
  RaceSimulationInput,
  SimCar,
  SimDriver,
  TeamTireStrategy,
  WeatherCondition,
} from "@/engine/types";
import { recalculateSeasonStandings } from "./standings";
import { invalidateCacheTags } from "./server-cache";

async function buildSimulationInput(raceId: string): Promise<RaceSimulationInput> {
  const race = await prisma.race.findUnique({
    where: { id: raceId },
    select: {
      id: true,
      name: true,
      seasonId: true,
      randomSeed: true,
      weather: true,
      qualyResultsJson: true,
      circuit: true,
    },
  });

  if (!race) {
    throw new Error("Corrida não encontrada.");
  }

  // Busca escuderias aprovadas, carros da temporada e estratégias da prova em paralelo
  const [approvedTeams, cars, dbStrategies] = await Promise.all([
    prisma.team.findMany({
      where: { status: "APPROVED" },
      select: {
        id: true,
        name: true,
        shortName: true,
        primaryColor: true,
        allowSingleDriverException: true,
        mechanicsLevel: true,
        teamLevel: true,
        drivers: {
          where: { isTitular: true },
          include: { attributes: true },
          orderBy: { number: "asc" },
        },
      },
    }),
    prisma.car.findMany({
      where: { seasonId: race.seasonId },
    }),
    prisma.raceStrategy.findMany({
      where: { raceId: race.id },
    }),
  ]);

  const existingQualyDriverIds = new Set<string>();
  if (race.qualyResultsJson) {
    try {
      const parsed: QualifyingEntry[] = JSON.parse(race.qualyResultsJson);
      parsed.forEach((q) => existingQualyDriverIds.add(q.driverId));
    } catch {}
  }

  // Regra 1: A equipe precisa de dois pilotos titulares para competir oficialmente, salvo exceção administrativa ou presença confirmada no grid
  const eligibleTeams = approvedTeams.filter(
    (t) =>
      t.drivers.length === 2 ||
      (t.allowSingleDriverException && t.drivers.length >= 1) ||
      t.drivers.some((d) => existingQualyDriverIds.has(d.id))
  );

  const simDrivers: SimDriver[] = [];
  for (const team of eligibleTeams) {
    for (const d of team.drivers) {
      simDrivers.push({
        id: d.id,
        name: d.name,
        code: d.code,
        number: d.number,
        teamId: team.id,
        teamName: team.name,
        teamShortName: team.shortName,
        teamColor: team.primaryColor,
        level: d.level,
        xp: d.xp,
        attributes: {
          speed: d.attributes?.speed ?? 60,
          control: d.attributes?.control ?? 60,
          consistency: d.attributes?.consistency ?? 60,
          overtaking: d.attributes?.overtaking ?? 60,
          defense: d.attributes?.defense ?? 60,
          tireManagement: d.attributes?.tireManagement ?? 60,
          overall: d.attributes?.overall ?? 60,
        },
      });
    }
  }

  if (simDrivers.length === 0) {
    throw new Error(
      "Não há escuderias elegíveis no grid. Cada escuderia aprovada precisa de 2 pilotos titulares (ou exceção administrativa ativa) para competir oficialmente."
    );
  }

  const carsByTeamId: Record<string, SimCar> = {};
  for (const c of cars) {
    carsByTeamId[c.teamId] = {
      teamId: c.teamId,
      modelName: c.modelName,
      aerodynamics: c.aerodynamics,
      engine: c.engine,
      tires: c.tires,
      chassis: c.chassis,
      overall: c.overall,
    };
  }

  const strategiesByTeamId: Record<string, TeamTireStrategy> = {};
  for (const st of dbStrategies) {
    try {
      const stintCompounds = JSON.parse(st.stintCompoundsJson);
      const plannedPitLaps = JSON.parse(st.plannedPitLapsJson);
      strategiesByTeamId[st.teamId] = {
        teamId: st.teamId,
        driverId: st.driverId ?? undefined,
        pitStopsCount: st.pitStopsCount as 1 | 2 | 3 | 4,
        stintCompounds,
        plannedPitLaps,
        riskLevel: st.riskLevel as any,
      };
    } catch (err) {
      console.error(`Erro ao carregar estratégia da equipe ${st.teamId}:`, err);
    }
  }

  const mechanicsLevelByTeamId: Record<string, number> = {};
  const teamLevelByTeamId: Record<string, number> = {};
  for (const team of eligibleTeams) {
    mechanicsLevelByTeamId[team.id] = team.mechanicsLevel ?? 1;
    teamLevelByTeamId[team.id] = team.teamLevel ?? 1;
  }

  return {
    raceId: race.id,
    raceName: race.name,
    randomSeed: race.randomSeed,
    weather: (race.weather as WeatherCondition) || "DRY",
    circuit: {
      id: race.circuit.id,
      name: race.circuit.name,
      country: race.circuit.country,
      lengthKm: race.circuit.lengthKm,
      laps: race.circuit.laps,
      corners: race.circuit.corners,
      baseLapTimeMs: race.circuit.baseLapTimeMs,
      straightRatio: race.circuit.straightRatio,
      overtakingDifficulty: race.circuit.overtakingDifficulty,
      tireWearRate: race.circuit.tireWearRate,
      weightAero: race.circuit.weightAero,
      weightEngine: race.circuit.weightEngine,
      weightTires: race.circuit.weightTires,
      weightChassis: race.circuit.weightChassis,
    },
    drivers: simDrivers,
    carsByTeamId,
    strategiesByTeamId,
    mechanicsLevelByTeamId,
    teamLevelByTeamId,
  };
}

/** Etapa Administrativa 1: Preparar Classificação (Grid de Largada) */
export async function prepareRaceQualifying(
  raceId: string,
  adminId: string,
  options?: { forceEarlier?: boolean }
) {
  const race = await prisma.race.findUnique({
    where: { id: raceId },
    select: {
      id: true,
      name: true,
      status: true,
      scheduledAt: true,
      roundNumber: true,
      seasonId: true,
    },
  });
  if (!race) throw new Error("Corrida não encontrada.");
  if (race.status === "HOMOLOGATED") {
    throw new Error("Corrida já homologada não pode refazer a classificação.");
  }

  // Validação 1: A etapa anterior da temporada precisa estar homologada
  if (race.roundNumber > 1) {
    const previousRace = await prisma.race.findFirst({
      where: {
        seasonId: race.seasonId,
        roundNumber: race.roundNumber - 1,
      },
      select: { id: true, name: true, status: true },
    });
    if (previousRace && previousRace.status !== "HOMOLOGATED") {
      throw new Error(
        `A etapa anterior (${previousRace.name}) ainda não foi homologada. Finalize e homologue a etapa anterior antes de iniciar os procedimentos oficiais desta prova.`
      );
    }
  }

  // Validação 2: Horário agendado
  if (race.scheduledAt > new Date() && !options?.forceEarlier) {
    const formatted = race.scheduledAt.toLocaleString("pt-BR", {
      timeZone: "America/Sao_Paulo",
      dateStyle: "short",
      timeStyle: "short",
    });
    throw new Error(
      `A classificação está agendada para ${formatted}. Não é permitido processar o grid antes da data e horário previstos sem autorização explícita de antecipação.`
    );
  }

  const simInput = await buildSimulationInput(raceId);
  const qualifying = simulateQualifying(simInput);

  await prisma.$transaction([
    prisma.race.update({
      where: { id: raceId },
      data: {
        status: "QUALIFYING_READY",
        qualyResultsJson: JSON.stringify(qualifying),
      },
    }),
    prisma.auditLog.create({
      data: {
        adminId,
        actionType: "RACE_PREPARE",
        targetEntity: "Race",
        targetId: raceId,
        summary: `Classificação processada para ${race.name}. Pole: ${qualifying[0]?.driverName ?? "N/A"}.`,
        reason: options?.forceEarlier
          ? "Preparação antecipada do grid de largada autorizada pela Direção de Prova."
          : "Preparação oficial do grid de largada pela Direção de Prova.",
      },
    }),
  ]);

  invalidateCacheTags(["races", "sync", "circuits", "standings"]);

  return qualifying;
}

/**
 * Adiciona novos pilotos inscritos / aprovados às últimas colocações do grid de largada.
 * Válido apenas quando o grid já foi definido (status === "QUALIFYING_READY").
 * Exclusivo para ADMINISTRADOR.
 */
export async function addEligibleDriversToQualifyingGrid(
  raceId: string,
  adminId: string,
  options?: { specificDriverIds?: string[] }
) {
  const race = await prisma.race.findUnique({
    where: { id: raceId },
    select: {
      id: true,
      name: true,
      status: true,
      seasonId: true,
      qualyResultsJson: true,
      roundNumber: true,
    },
  });

  if (!race) throw new Error("Corrida não encontrada.");

  if (race.status !== "QUALIFYING_READY") {
    throw new Error(
      "O grid de largada só pode ser complementado quando a prova estiver com o status 'Grid Definido' (QUALIFYING_READY)."
    );
  }

  const existingQualy: QualifyingEntry[] = race.qualyResultsJson
    ? JSON.parse(race.qualyResultsJson)
    : [];

  const existingDriverIds = new Set(existingQualy.map((q) => q.driverId));

  // Busca pilotos das escuderias
  const targetDriverWhere: any = {
    teamId: { not: null },
  };

  if (options?.specificDriverIds && options.specificDriverIds.length > 0) {
    targetDriverWhere.id = { in: options.specificDriverIds };
  } else {
    // Caso padrão: pilotos titulares de equipes aprovadas
    targetDriverWhere.isTitular = true;
    targetDriverWhere.team = { status: "APPROVED" };
  }

  const candidateDrivers = await prisma.driver.findMany({
    where: targetDriverWhere,
    include: {
      team: {
        select: {
          id: true,
          name: true,
          shortName: true,
          primaryColor: true,
          status: true,
          allowSingleDriverException: true,
          requestedCarModel: true,
        },
      },
      attributes: true,
    },
    orderBy: { number: "asc" },
  });

  // Filtra apenas os que ainda NÃO estão no grid
  let missingDrivers = candidateDrivers.filter(
    (d) => !existingDriverIds.has(d.id) && d.team !== null
  );

  if (missingDrivers.length === 0) {
    return {
      addedCount: 0,
      addedDrivers: [],
      message:
        "Nenhum piloto elegível pendente de adição ao grid desta etapa.",
      qualifying: existingQualy,
    };
  }

  // Garante que a equipe de cada piloto adicionado esteja como APPROVED, com allowSingleDriverException se tiver 1 piloto, e que possua carro
  const teamIdsToUpdate = Array.from(
    new Set(
      missingDrivers
        .map((d) => d.team?.id)
        .filter((id): id is string => Boolean(id))
    )
  );

  for (const tId of teamIdsToUpdate) {
    await prisma.team.update({
      where: { id: tId },
      data: {
        status: "APPROVED",
        allowSingleDriverException: true,
      },
    });

    const existingCar = await prisma.car.findFirst({
      where: { teamId: tId, seasonId: race.seasonId },
    });
    if (!existingCar) {
      const teamData = await prisma.team.findUnique({ where: { id: tId } });
      if (teamData) {
        await prisma.car.create({
          data: {
            teamId: tId,
            seasonId: race.seasonId,
            modelName: teamData.requestedCarModel || `${teamData.shortName}-26`,
            aerodynamics: 60,
            engine: 60,
            tires: 60,
            chassis: 60,
            overall: 60,
            seasonDevPoints: 0,
          },
        });
      }
    }
  }

  // Ordena os novos pilotos por número para consistência
  missingDrivers.sort((a, b) => a.number - b.number);

  // Calcula o tempo base de largada do fundo do grid
  const poleTime = existingQualy[0]?.qualyTimeMs || 75000;
  const lastTime =
    existingQualy[existingQualy.length - 1]?.qualyTimeMs || poleTime + 2000;

  let currentPos = existingQualy.length + 1;
  const addedEntries: QualifyingEntry[] = [];

  for (let i = 0; i < missingDrivers.length; i++) {
    const d = missingDrivers[i];
    const qualyTimeMs = lastTime + (i + 1) * 320;
    const gapToPoleMs = qualyTimeMs - poleTime;
    const sector1Ms = Math.round(qualyTimeMs * 0.285);
    const sector2Ms = Math.round(qualyTimeMs * 0.415);
    const sector3Ms = qualyTimeMs - sector1Ms - sector2Ms;

    const entry: QualifyingEntry = {
      position: currentPos++,
      driverId: d.id,
      driverName: d.name,
      driverCode: d.code,
      driverNumber: d.number,
      teamId: d.team!.id,
      teamName: d.team!.name,
      teamColor: d.team!.primaryColor,
      qualyTimeMs,
      gapToPoleMs,
      sector1Ms,
      sector2Ms,
      sector3Ms,
      compound: "MEDIUM",
    };

    existingQualy.push(entry);
    addedEntries.push(entry);
  }

  // Atualiza no banco com transação e registra log de auditoria
  await prisma.$transaction([
    prisma.race.update({
      where: { id: raceId },
      data: {
        qualyResultsJson: JSON.stringify(existingQualy),
      },
    }),
    prisma.auditLog.create({
      data: {
        adminId,
        actionType: "RACE_GRID_UPDATE",
        targetEntity: "Race",
        targetId: raceId,
        summary: `${addedEntries.length} novo(s) piloto(s) adicionado(s) às últimas posições do grid da etapa #${race.roundNumber} (${race.name}): ${addedEntries.map((e) => `${e.driverName} (#${e.driverNumber}, P${e.position})`).join(", ")}.`,
        reason: "Inclusão de novos pilotos inscritos nas últimas colocações do grid pela regra ADMIN.",
      },
    }),
  ]);

  invalidateCacheTags(["races", "sync", "circuits", "standings"]);

  return {
    addedCount: addedEntries.length,
    addedDrivers: addedEntries,
    message: `${addedEntries.length} piloto(s) adicionado(s) com sucesso às últimas colocações do grid!`,
    qualifying: existingQualy,
  };
}

/**
 * Remove um piloto específico do grid de largada oficial de uma etapa.
 * Reordena as posições subsequentes (1 a N) e registra auditoria.
 * Exclusivo para ADMINISTRADOR.
 */
export async function removeDriverFromQualifyingGrid(
  raceId: string,
  driverId: string,
  adminId: string,
  options?: { unsetTitular?: boolean }
) {
  const race = await prisma.race.findUnique({
    where: { id: raceId },
    select: {
      id: true,
      name: true,
      status: true,
      qualyResultsJson: true,
      roundNumber: true,
    },
  });

  if (!race) throw new Error("Corrida não encontrada.");

  if (race.status !== "QUALIFYING_READY") {
    throw new Error(
      "Pilotos só podem ser removidos do grid quando a etapa estiver com status 'Grid Definido' (QUALIFYING_READY)."
    );
  }

  const existingQualy: QualifyingEntry[] = race.qualyResultsJson
    ? JSON.parse(race.qualyResultsJson)
    : [];

  const targetEntry = existingQualy.find((q) => q.driverId === driverId);
  if (!targetEntry) {
    throw new Error("Piloto não encontrado no grid de largada desta etapa.");
  }

  const updatedQualy = existingQualy
    .filter((q) => q.driverId !== driverId)
    .map((entry, index) => ({
      ...entry,
      position: index + 1,
    }));

  const operations: any[] = [
    prisma.race.update({
      where: { id: raceId },
      data: {
        qualyResultsJson: JSON.stringify(updatedQualy),
      },
    }),
    prisma.auditLog.create({
      data: {
        adminId,
        actionType: "RACE_GRID_UPDATE",
        targetEntity: "Race",
        targetId: raceId,
        summary: `Piloto #${targetEntry.driverNumber} ${targetEntry.driverName} (${targetEntry.teamName}) removido do grid de largada da etapa #${race.roundNumber} (${race.name}).`,
        reason: "Remoção manual de piloto do grid pela regra ADMIN.",
      },
    }),
  ];

  if (options?.unsetTitular) {
    operations.push(
      prisma.driver.update({
        where: { id: driverId },
        data: { isTitular: false },
      })
    );
  }

  await prisma.$transaction(operations);

  invalidateCacheTags(["races", "sync", "circuits", "standings"]);

  return {
    success: true,
    removedDriver: targetEntry,
    qualifying: updatedQualy,
  };
}

/**
 * Retorna os detalhes do grid atual e todos os pilotos candidatos para a etapa.
 */
export async function getRaceGridDetails(raceId: string) {
  const race = await prisma.race.findUnique({
    where: { id: raceId },
    select: {
      id: true,
      name: true,
      status: true,
      roundNumber: true,
      qualyResultsJson: true,
    },
  });

  if (!race) throw new Error("Corrida não encontrada.");

  const currentGrid: QualifyingEntry[] = race.qualyResultsJson
    ? JSON.parse(race.qualyResultsJson)
    : [];

  const gridDriverIds = new Set(currentGrid.map((q) => q.driverId));

  const allTeamDrivers = await prisma.driver.findMany({
    where: {
      teamId: { not: null },
    },
    include: {
      team: {
        select: {
          id: true,
          name: true,
          shortName: true,
          status: true,
          primaryColor: true,
          ownerId: true,
          owner: { select: { id: true, name: true } },
        },
      },
      user: {
        select: { id: true, name: true, email: true },
      },
    },
    orderBy: { number: "asc" },
  });

  const candidateDrivers = allTeamDrivers
    .filter((d) => !gridDriverIds.has(d.id))
    .map((d) => ({
      id: d.id,
      name: d.name,
      code: d.code,
      number: d.number,
      isTitular: d.isTitular,
      teamId: d.team?.id,
      teamName: d.team?.name || "Sem Escuderia",
      teamShortName: d.team?.shortName || "FREE",
      teamStatus: d.team?.status || "UNKNOWN",
      teamColor: d.team?.primaryColor || "#E10600",
      isOwner: Boolean(d.team && d.userId && d.team.ownerId === d.userId),
      ownerName: d.team?.owner?.name,
    }));

  return {
    race: {
      id: race.id,
      name: race.name,
      status: race.status,
      roundNumber: race.roundNumber,
    },
    currentGrid,
    candidateDrivers,
  };
}

/** Etapa Administrativa 2: Simular Corrida Volta a Volta no Servidor */
export async function executeRaceSimulation(
  raceId: string,
  adminId: string,
  options?: { forceEarlier?: boolean }
) {
  const race = await prisma.race.findUnique({
    where: { id: raceId },
    select: {
      id: true,
      name: true,
      status: true,
      seasonId: true,
      roundNumber: true,
      scheduledAt: true,
      qualyResultsJson: true,
    },
  });
  if (!race) throw new Error("Corrida não encontrada.");
  if (race.status === "HOMOLOGATED") {
    throw new Error("Esta corrida já foi homologada e seus resultados são imutáveis.");
  }

  // Validação 1: A etapa anterior da temporada precisa estar homologada
  if (race.roundNumber > 1) {
    const previousRace = await prisma.race.findFirst({
      where: {
        seasonId: race.seasonId,
        roundNumber: race.roundNumber - 1,
      },
      select: { id: true, name: true, status: true },
    });
    if (previousRace && previousRace.status !== "HOMOLOGATED") {
      throw new Error(
        `A etapa anterior (${previousRace.name}) ainda não foi homologada. Finalize e homologue a etapa anterior antes de simular esta prova.`
      );
    }
  }

  // Validação 2: Horário agendado
  if (race.scheduledAt > new Date() && !options?.forceEarlier) {
    const formatted = race.scheduledAt.toLocaleString("pt-BR", {
      timeZone: "America/Sao_Paulo",
      dateStyle: "short",
      timeStyle: "short",
    });
    throw new Error(
      `A corrida está agendada para ${formatted}. Não é permitido disparar a prova antes da data e horário previstos sem autorização explícita de antecipação.`
    );
  }

  const simInput = await buildSimulationInput(raceId);
  const existingQualy: QualifyingEntry[] | undefined = race.qualyResultsJson
    ? JSON.parse(race.qualyResultsJson)
    : undefined;

  const simOutput = simulateRace(simInput, existingQualy);

  const resultsPayload = simOutput.results.map((res) => ({
    raceId,
    driverId: res.driverId,
    teamId: res.teamId,
    gridPosition: res.gridPosition,
    qualyTimeMs: res.qualyTimeMs,
    finishPosition: res.finishPosition,
    totalTimeMs: res.totalTimeMs,
    gapToLeaderMs: res.gapToLeaderMs,
    intervalToAheadMs: res.intervalToAheadMs,
    lapsCompleted: res.lapsCompleted,
    fastestLapTimeMs: res.fastestLapTimeMs,
    isFastestLap: res.isFastestLap,
    pitStopsCount: res.pitStopsCount,
    tireStrategy: res.tireStrategy,
    status: res.status,
    dnfReason: res.dnfReason,
    pointsEarned: res.pointsEarned,
    xpEarned: res.xpEarned,
  }));

  const baseEventTimestamp = Date.now();
  const eventsPayload = simOutput.events.map((ev, idx) => ({
    raceId,
    lap: ev.lap,
    type: ev.type,
    severity: ev.severity,
    primaryDriverId: ev.primaryDriverId,
    primaryDriverName: ev.primaryDriverName,
    secondaryDriverId: ev.secondaryDriverId,
    secondaryDriverName: ev.secondaryDriverName,
    teamColor: ev.teamColor,
    description: ev.description,
    telemetryJson: ev.telemetryJson,
    createdAt: new Date(baseEventTimestamp + idx),
  }));

  const winner = simOutput.results[0];

  await prisma.$transaction([
    prisma.raceResult.deleteMany({ where: { raceId } }),
    prisma.raceEvent.deleteMany({ where: { raceId } }),
    ...(resultsPayload.length > 0
      ? [prisma.raceResult.createMany({ data: resultsPayload })]
      : []),
    ...(eventsPayload.length > 0
      ? [prisma.raceEvent.createMany({ data: eventsPayload })]
      : []),
    prisma.race.update({
      where: { id: raceId },
      data: {
        status: "COMPLETED",
        qualyResultsJson: JSON.stringify(simOutput.qualifying),
        lapSnapshotsJson: JSON.stringify(simOutput.lapSnapshots),
        fastestLapDriverId: simOutput.fastestLapDriverId,
        fastestLapTimeMs: simOutput.fastestLapTimeMs,
        suspensionReason: null,
      },
    }),
    prisma.auditLog.create({
      data: {
        adminId,
        actionType: "RACE_SIMULATE",
        targetEntity: "Race",
        targetId: raceId,
        summary: `Simulação oficial concluída para ${race.name}. Vencedor provisório: ${winner?.driverName ?? "N/A"}.`,
        reason: "Início de corrida acionado pela Administração.",
      },
    }),
  ]);

  await recalculateSeasonStandings(race.seasonId);
  invalidateCacheTags(["races", "standings", "drivers", "teams", "sync"]);

  return simOutput;
}

/** Etapa Administrativa 3: Homologar Resultados + Distribuir XP e Recordes */
export async function homologateRaceResults(raceId: string, adminId: string) {
  const race = await prisma.race.findUnique({
    where: { id: raceId },
    select: {
      id: true,
      name: true,
      status: true,
      seasonId: true,
      circuitId: true,
      results: {
        include: { driver: true },
        orderBy: { finishPosition: "asc" },
      },
      circuit: {
        select: {
          id: true,
          lapRecordTimeMs: true,
        },
      },
      season: {
        select: {
          id: true,
          number: true,
        },
      },
    },
  });

  if (!race) throw new Error("Corrida não encontrada.");
  if (race.status === "HOMOLOGATED") {
    throw new Error("A corrida já está homologada.");
  }
  if (race.status !== "COMPLETED") {
    throw new Error("A corrida precisa ser simulada (COMPLETED) antes da homologação.");
  }

  // Busca em 1 única query os logs de XP já existentes para esta corrida (elimina N+1)
  const existingLogs = await prisma.experienceHistory.findMany({
    where: { raceId: race.id },
    select: { driverId: true },
  });
  const loggedDriverIds = new Set(existingLogs.map((l) => l.driverId));

  const driverUpdates = [];
  const expHistoryPayload = [];

  for (const res of race.results) {
    if (loggedDriverIds.has(res.driverId)) continue;

    const driver = res.driver;
    const { newLevel, newXp, pointsAwarded } = applyExperienceGain(
      driver.level,
      driver.xp,
      res.xpEarned
    );

    driverUpdates.push(
      prisma.driver.update({
        where: { id: driver.id },
        data: {
          level: newLevel,
          xp: newXp,
          availablePoints: driver.availablePoints + pointsAwarded,
        },
      })
    );

    expHistoryPayload.push({
      driverId: driver.id,
      raceId: race.id,
      xpGained: res.xpEarned,
      reasonSummary: `${race.name}: P${res.finishPosition} (Grid P${res.gridPosition})${
        res.isFastestLap ? " + Volta Rápida" : ""
      }`,
      breakdownJson: JSON.stringify({
        finishPosition: res.finishPosition,
        gridPosition: res.gridPosition,
        pointsEarned: res.pointsEarned,
        xpEarned: res.xpEarned,
      }),
      levelBefore: driver.level,
      levelAfter: newLevel,
      pointsAwarded,
    });
  }

  const fastestResult = race.results.find((r) => r.isFastestLap);
  const shouldUpdateRecord =
    fastestResult &&
    (!race.circuit.lapRecordTimeMs ||
      fastestResult.fastestLapTimeMs < race.circuit.lapRecordTimeMs);

  await prisma.$transaction([
    ...driverUpdates,
    ...(expHistoryPayload.length > 0
      ? [prisma.experienceHistory.createMany({ data: expHistoryPayload })]
      : []),
    ...(shouldUpdateRecord && fastestResult
      ? [
          prisma.circuit.update({
            where: { id: race.circuitId },
            data: {
              lapRecordTimeMs: fastestResult.fastestLapTimeMs,
              lapRecordDriverName: fastestResult.driver.name,
              lapRecordSeason: race.season.number,
            },
          }),
        ]
      : []),
    prisma.race.update({
      where: { id: raceId },
      data: { status: "HOMOLOGATED" },
    }),
    prisma.auditLog.create({
      data: {
        adminId,
        actionType: "RACE_HOMOLOGATE",
        targetEntity: "Race",
        targetId: raceId,
        summary: `Resultados homologados para ${race.name}. XP e pontos creditados oficialmente.`,
        reason: "Homologação oficial da Direção de Prova.",
      },
    }),
  ]);

  await recalculateSeasonStandings(race.seasonId);
  invalidateCacheTags(["races", "standings", "drivers", "teams", "circuits", "sync"]);
}

/** Reverter Homologação de uma Corrida (Exclusivo ADMIN) */
export async function revertRaceHomologation(raceId: string, adminId: string) {
  const race = await prisma.race.findUnique({
    where: { id: raceId },
    select: {
      id: true,
      name: true,
      status: true,
      seasonId: true,
      circuitId: true,
      roundNumber: true,
      results: {
        where: { isFastestLap: true },
        include: { driver: true },
      },
      circuit: {
        select: {
          id: true,
          lapRecordTimeMs: true,
          lapRecordDriverName: true,
          lapRecordSeason: true,
        },
      },
      season: {
        select: {
          id: true,
          number: true,
        },
      },
    },
  });

  if (!race) throw new Error("Corrida não encontrada.");
  if (race.status !== "HOMOLOGATED") {
    throw new Error("A corrida não está homologada para ter a homologação revertida.");
  }

  // 1. Busca os registros de histórico de experiência gerados por esta corrida
  const expHistories = await prisma.experienceHistory.findMany({
    where: { raceId: race.id },
  });

  const driverRollbacks = [];
  for (const hist of expHistories) {
    const driver = await prisma.driver.findUnique({
      where: { id: hist.driverId },
      select: { id: true, level: true, xp: true, availablePoints: true },
    });
    if (driver) {
      driverRollbacks.push(
        prisma.driver.update({
          where: { id: driver.id },
          data: {
            level: hist.levelBefore,
            xp: Math.max(0, driver.xp - hist.xpGained),
            availablePoints: Math.max(0, driver.availablePoints - hist.pointsAwarded),
          },
        })
      );
    }
  }

  // 2. Se o recorde do circuito foi estabelecido nesta corrida, reverter
  const fastest = race.results[0];
  const shouldRevertLapRecord =
    fastest &&
    race.circuit.lapRecordDriverName === fastest.driver.name &&
    race.circuit.lapRecordSeason === race.season.number;

  await prisma.$transaction([
    ...driverRollbacks,
    prisma.experienceHistory.deleteMany({
      where: { raceId: race.id },
    }),
    ...(shouldRevertLapRecord
      ? [
          prisma.circuit.update({
            where: { id: race.circuitId },
            data: {
              lapRecordTimeMs: null,
              lapRecordDriverName: null,
              lapRecordSeason: null,
            },
          }),
        ]
      : []),
    prisma.race.update({
      where: { id: raceId },
      data: { status: "COMPLETED" },
    }),
    prisma.auditLog.create({
      data: {
        adminId,
        actionType: "RACE_UNHOMOLOGATE",
        targetEntity: "Race",
        targetId: raceId,
        summary: `Homologação da etapa #${race.roundNumber} (${race.name}) foi revogada pela Administração.`,
        reason: "Revogação manual da homologação pela regra ADMIN.",
      },
    }),
  ]);

  await recalculateSeasonStandings(race.seasonId);
  invalidateCacheTags(["races", "standings", "drivers", "teams", "circuits", "sync"]);

  return { success: true };
}

/** Remarcar Corrida (Exclusivo ADMIN): altera data/horário e opcionalmente reseta status para SCHEDULED */
export async function rescheduleRace(
  raceId: string,
  adminId: string,
  params: {
    scheduledAt: Date;
    resetToScheduled?: boolean;
    name?: string;
    weather?: string;
  }
) {
  const race = await prisma.race.findUnique({
    where: { id: raceId },
    select: {
      id: true,
      name: true,
      status: true,
      seasonId: true,
      roundNumber: true,
      scheduledAt: true,
    },
  });

  if (!race) throw new Error("Corrida não encontrada.");

  // Se a corrida estiver homologada e o admin quiser resetar para agendada, desfaz homologação primeiro
  if (race.status === "HOMOLOGATED" && params.resetToScheduled) {
    await revertRaceHomologation(raceId, adminId);
  }

  const shouldReset = Boolean(params.resetToScheduled);

  if (shouldReset) {
    await prisma.$transaction([
      prisma.raceResult.deleteMany({ where: { raceId } }),
      prisma.raceEvent.deleteMany({ where: { raceId } }),
      prisma.experienceHistory.deleteMany({ where: { raceId } }),
      prisma.driverPracticeSession.deleteMany({ where: { raceId } }),
      prisma.race.update({
        where: { id: raceId },
        data: {
          scheduledAt: params.scheduledAt,
          status: "SCHEDULED",
          qualyResultsJson: null,
          lapSnapshotsJson: null,
          fastestLapDriverId: null,
          fastestLapTimeMs: null,
          suspensionReason: null,
          ...(params.name ? { name: params.name.trim() } : {}),
          ...(params.weather ? { weather: params.weather } : {}),
        },
      }),
      prisma.auditLog.create({
        data: {
          adminId,
          actionType: "RACE_RESCHEDULE",
          targetEntity: "Race",
          targetId: raceId,
          summary: `Etapa #${race.roundNumber} (${race.name}) remarcada para ${params.scheduledAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} e status resetado para AGENDADA.`,
          reason: "Remarcação oficial da etapa e reinício de simulação pela regra ADMIN.",
        },
      }),
    ]);
    await recalculateSeasonStandings(race.seasonId);
  } else {
    await prisma.$transaction([
      prisma.race.update({
        where: { id: raceId },
        data: {
          scheduledAt: params.scheduledAt,
          ...(params.name ? { name: params.name.trim() } : {}),
          ...(params.weather ? { weather: params.weather } : {}),
        },
      }),
      prisma.auditLog.create({
        data: {
          adminId,
          actionType: "RACE_RESCHEDULE",
          targetEntity: "Race",
          targetId: raceId,
          summary: `Etapa #${race.roundNumber} (${race.name}) remarcada para ${params.scheduledAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}.`,
          reason: "Alteração da data/horário oficial da prova pela regra ADMIN.",
        },
      }),
    ]);
  }

  invalidateCacheTags(["races", "standings", "drivers", "teams", "circuits", "sync"]);

  return { success: true };
}

/** Etapa Administrativa 4: Aplicar Punição ou Correção Auditada */
export async function applyRacePenalty(params: {
  raceId: string;
  driverId: string;
  penaltySeconds: number;
  disqualify?: boolean;
  reason: string;
  adminId: string;
}) {
  const { raceId, driverId, penaltySeconds, disqualify, reason, adminId } =
    params;

  const race = await prisma.race.findUnique({
    where: { id: raceId },
    select: {
      id: true,
      name: true,
      seasonId: true,
      results: {
        include: { driver: { select: { id: true, name: true } } },
        orderBy: { finishPosition: "asc" },
      },
    },
  });

  if (!race) throw new Error("Corrida não encontrada.");
  const targetResult = race.results.find((r) => r.driverId === driverId);
  if (!targetResult) throw new Error("Resultado do piloto não encontrado nesta prova.");

  const prevSnapshot = JSON.stringify({
    driver: targetResult.driver.name,
    finishPosition: targetResult.finishPosition,
    totalTimeMs: targetResult.totalTimeMs,
    penaltySeconds: targetResult.penaltySeconds,
    status: targetResult.status,
    pointsEarned: targetResult.pointsEarned,
  });

  const deltaSeconds = penaltySeconds - targetResult.penaltySeconds;
  const updatedTotalTimeMs =
    targetResult.totalTimeMs + deltaSeconds * 1000;
  const updatedStatus = disqualify ? "DSQ" : targetResult.status;

  await prisma.raceResult.update({
    where: { id: targetResult.id },
    data: {
      penaltySeconds,
      penaltyReason: reason,
      totalTimeMs: updatedTotalTimeMs,
      status: updatedStatus,
    },
  });

  const allUpdated = await prisma.raceResult.findMany({
    where: { raceId },
  });

  allUpdated.sort((a, b) => {
    const rankStatus = (s: string) =>
      s === "FINISHED" ? 0 : s === "DSQ" ? 2 : 1;
    if (rankStatus(a.status) !== rankStatus(b.status)) {
      return rankStatus(a.status) - rankStatus(b.status);
    }
    if (a.status !== "FINISHED" && b.status !== "FINISHED") {
      return b.lapsCompleted - a.lapsCompleted;
    }
    return a.totalTimeMs - b.totalTimeMs;
  });

  const leaderTime = allUpdated[0]?.totalTimeMs ?? 0;

  const targetNewIdx = allUpdated.findIndex((r) => r.id === targetResult.id);
  const targetNewPos =
    targetNewIdx >= 0 ? targetNewIdx + 1 : targetResult.finishPosition;
  const afterTargetState =
    targetNewIdx >= 0
      ? {
          finishPosition: targetNewPos,
          totalTimeMs: allUpdated[targetNewIdx].totalTimeMs,
          penaltySeconds: allUpdated[targetNewIdx].penaltySeconds,
          status: allUpdated[targetNewIdx].status,
          pointsEarned: getPointsForPosition(
            targetNewPos,
            allUpdated[targetNewIdx].status
          ),
        }
      : null;

  const positionUpdates = allUpdated.map((r, i) => {
    const newPos = i + 1;
    const prev = i > 0 ? allUpdated[i - 1] : null;
    const newPoints = getPointsForPosition(newPos, r.status);

    return prisma.raceResult.update({
      where: { id: r.id },
      data: {
        finishPosition: newPos,
        pointsEarned: newPoints,
        gapToLeaderMs: r.status === "FINISHED" ? Math.max(0, r.totalTimeMs - leaderTime) : 0,
        intervalToAheadMs:
          r.status === "FINISHED" && prev && prev.status === "FINISHED"
            ? Math.max(0, r.totalTimeMs - prev.totalTimeMs)
            : 0,
      },
    });
  });

  await prisma.$transaction([
    ...positionUpdates,
    prisma.race.update({
      where: { id: raceId },
      data: { updatedAt: new Date() },
    }),
    prisma.auditLog.create({
      data: {
        adminId,
        actionType: disqualify ? "RESULT_CORRECTION" : "PENALTY_APPLIED",
        targetEntity: "RaceResult",
        targetId: targetResult.id,
        summary: disqualify
          ? `Desclassificação (DSQ) aplicada a ${targetResult.driver.name} em ${race.name}.`
          : `Punição de +${penaltySeconds}s aplicada a ${targetResult.driver.name} em ${race.name} (P${targetResult.finishPosition} -> P${targetNewPos}).`,
        previousState: prevSnapshot,
        newState: JSON.stringify(afterTargetState),
        reason,
      },
    }),
  ]);

  await recalculateSeasonStandings(race.seasonId);
  invalidateCacheTags(["races", "standings", "drivers", "teams", "sync"]);
}

/** Etapa Administrativa 5: Suspender Prova com Registro de Auditoria */
export async function suspendRace(
  raceId: string,
  reason: string,
  adminId: string
) {
  const race = await prisma.race.findUnique({
    where: { id: raceId },
    select: { id: true, name: true, status: true, seasonId: true },
  });
  if (!race) throw new Error("Corrida não encontrada.");

  const prevStatus = race.status;
  await prisma.$transaction([
    prisma.race.update({
      where: { id: raceId },
      data: {
        status: "SUSPENDED",
        suspensionReason: reason,
      },
    }),
    prisma.auditLog.create({
      data: {
        adminId,
        actionType: "RACE_SUSPEND",
        targetEntity: "Race",
        targetId: raceId,
        summary: `Prova ${race.name} SUSPENSA pela Direção de Prova.`,
        previousState: JSON.stringify({ status: prevStatus }),
        newState: JSON.stringify({ status: "SUSPENDED", suspensionReason: reason }),
        reason,
      },
    }),
  ]);

  await recalculateSeasonStandings(race.seasonId);
  invalidateCacheTags(["races", "standings", "sync"]);
}
