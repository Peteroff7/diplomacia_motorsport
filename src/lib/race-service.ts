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

async function buildSimulationInput(raceId: string): Promise<RaceSimulationInput> {
  const race = await prisma.race.findUnique({
    where: { id: raceId },
    include: {
      circuit: true,
      season: true,
    },
  });

  if (!race) {
    throw new Error("Corrida não encontrada.");
  }

  // Busca escuderias aprovadas e seus pilotos titulares
  const approvedTeams = await prisma.team.findMany({
    where: { status: "APPROVED" },
    include: {
      drivers: {
        where: { isTitular: true },
        include: { attributes: true },
        orderBy: { number: "asc" },
      },
    },
  });

  // Regra 1: A equipe precisa de dois pilotos titulares para competir oficialmente, salvo exceção administrativa
  const eligibleTeams = approvedTeams.filter(
    (t) => t.drivers.length === 2 || (t.allowSingleDriverException && t.drivers.length >= 1)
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

  const cars = await prisma.car.findMany({
    where: { seasonId: race.seasonId },
  });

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

  // Carrega as estratégias de pneus registradas pelas equipes para esta corrida
  const dbStrategies = await prisma.raceStrategy.findMany({
    where: { raceId: race.id },
  });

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
export async function prepareRaceQualifying(raceId: string, adminId: string) {
  const race = await prisma.race.findUnique({ where: { id: raceId } });
  if (!race) throw new Error("Corrida não encontrada.");
  if (race.status === "HOMOLOGATED") {
    throw new Error("Corrida já homologada não pode refazer a classificação.");
  }

  const simInput = await buildSimulationInput(raceId);
  const qualifying = simulateQualifying(simInput);

  await prisma.race.update({
    where: { id: raceId },
    data: {
      status: "QUALIFYING_READY",
      qualyResultsJson: JSON.stringify(qualifying),
    },
  });

  await prisma.auditLog.create({
    data: {
      adminId,
      actionType: "RACE_PREPARE",
      targetEntity: "Race",
      targetId: raceId,
      summary: `Classificação processada para ${race.name}. Pole: ${qualifying[0]?.driverName ?? "N/A"}.`,
      reason: "Preparação oficial do grid de largada pela Direção de Prova.",
    },
  });

  return qualifying;
}

/** Etapa Administrativa 2: Simular Corrida Volta a Volta no Servidor */
export async function executeRaceSimulation(raceId: string, adminId: string) {
  const race = await prisma.race.findUnique({
    where: { id: raceId },
    include: { circuit: true },
  });
  if (!race) throw new Error("Corrida não encontrada.");
  if (race.status === "HOMOLOGATED") {
    throw new Error("Esta corrida já foi homologada e seus resultados são imutáveis.");
  }

  const simInput = await buildSimulationInput(raceId);
  const existingQualy: QualifyingEntry[] | undefined = race.qualyResultsJson
    ? JSON.parse(race.qualyResultsJson)
    : undefined;

  const simOutput = simulateRace(simInput, existingQualy);

  await prisma.raceResult.deleteMany({ where: { raceId } });
  await prisma.raceEvent.deleteMany({ where: { raceId } });

  for (const res of simOutput.results) {
    await prisma.raceResult.create({
      data: {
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
      },
    });
  }

  for (const ev of simOutput.events) {
    await prisma.raceEvent.create({
      data: {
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
      },
    });
  }

  await prisma.race.update({
    where: { id: raceId },
    data: {
      status: "COMPLETED",
      qualyResultsJson: JSON.stringify(simOutput.qualifying),
      lapSnapshotsJson: JSON.stringify(simOutput.lapSnapshots),
      fastestLapDriverId: simOutput.fastestLapDriverId,
      fastestLapTimeMs: simOutput.fastestLapTimeMs,
      suspensionReason: null,
    },
  });

  await recalculateSeasonStandings(race.seasonId);

  const winner = simOutput.results[0];
  await prisma.auditLog.create({
    data: {
      adminId,
      actionType: "RACE_SIMULATE",
      targetEntity: "Race",
      targetId: raceId,
      summary: `Simulação oficial concluída para ${race.name}. Vencedor provisório: ${winner?.driverName ?? "N/A"}.`,
      reason: "Início de corrida acionado pela Administração.",
    },
  });

  return simOutput;
}

/** Etapa Administrativa 3: Homologar Resultados + Distribuir XP e Recordes */
export async function homologateRaceResults(raceId: string, adminId: string) {
  const race = await prisma.race.findUnique({
    where: { id: raceId },
    include: {
      results: {
        include: { driver: true },
        orderBy: { finishPosition: "asc" },
      },
      circuit: true,
      season: true,
    },
  });

  if (!race) throw new Error("Corrida não encontrada.");
  if (race.status === "HOMOLOGATED") {
    throw new Error("A corrida já está homologada.");
  }
  if (race.status !== "COMPLETED") {
    throw new Error("A corrida precisa ser simulada (COMPLETED) antes da homologação.");
  }

  for (const res of race.results) {
    const existingLog = await prisma.experienceHistory.findFirst({
      where: { raceId: race.id, driverId: res.driverId },
    });
    if (existingLog) continue;

    const driver = res.driver;
    const { newLevel, newXp, pointsAwarded } = applyExperienceGain(
      driver.level,
      driver.xp,
      res.xpEarned
    );

    await prisma.driver.update({
      where: { id: driver.id },
      data: {
        level: newLevel,
        xp: newXp,
        availablePoints: driver.availablePoints + pointsAwarded,
      },
    });

    await prisma.experienceHistory.create({
      data: {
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
      },
    });
  }

  const fastestResult = race.results.find((r) => r.isFastestLap);
  if (
    fastestResult &&
    (!race.circuit.lapRecordTimeMs ||
      fastestResult.fastestLapTimeMs < race.circuit.lapRecordTimeMs)
  ) {
    await prisma.circuit.update({
      where: { id: race.circuitId },
      data: {
        lapRecordTimeMs: fastestResult.fastestLapTimeMs,
        lapRecordDriverName: fastestResult.driver.name,
        lapRecordSeason: race.season.number,
      },
    });
  }

  await prisma.race.update({
    where: { id: raceId },
    data: { status: "HOMOLOGATED" },
  });

  await recalculateSeasonStandings(race.seasonId);

  await prisma.auditLog.create({
    data: {
      adminId,
      actionType: "RACE_HOMOLOGATE",
      targetEntity: "Race",
      targetId: raceId,
      summary: `Resultados homologados para ${race.name}. XP e pontos creditados oficialmente.`,
      reason: "Homologação oficial da Direção de Prova.",
    },
  });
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
    include: {
      results: {
        include: { driver: true },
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

  for (let i = 0; i < allUpdated.length; i++) {
    const r = allUpdated[i];
    const newPos = i + 1;
    const prev = i > 0 ? allUpdated[i - 1] : null;
    const newPoints = getPointsForPosition(newPos, r.status);

    await prisma.raceResult.update({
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
  }

  await recalculateSeasonStandings(race.seasonId);

  const afterTarget = await prisma.raceResult.findUnique({
    where: { id: targetResult.id },
  });

  await prisma.auditLog.create({
    data: {
      adminId,
      actionType: disqualify ? "RESULT_CORRECTION" : "PENALTY_APPLIED",
      targetEntity: "RaceResult",
      targetId: targetResult.id,
      summary: disqualify
        ? `Desclassificação (DSQ) aplicada a ${targetResult.driver.name} em ${race.name}.`
        : `Punição de +${penaltySeconds}s aplicada a ${targetResult.driver.name} em ${race.name} (P${targetResult.finishPosition} -> P${afterTarget?.finishPosition}).`,
      previousState: prevSnapshot,
      newState: JSON.stringify({
        finishPosition: afterTarget?.finishPosition,
        totalTimeMs: afterTarget?.totalTimeMs,
        penaltySeconds: afterTarget?.penaltySeconds,
        status: afterTarget?.status,
        pointsEarned: afterTarget?.pointsEarned,
      }),
      reason,
    },
  });
}

/** Etapa Administrativa 5: Suspender Prova com Registro de Auditoria */
export async function suspendRace(
  raceId: string,
  reason: string,
  adminId: string
) {
  const race = await prisma.race.findUnique({ where: { id: raceId } });
  if (!race) throw new Error("Corrida não encontrada.");

  const prevStatus = race.status;
  await prisma.race.update({
    where: { id: raceId },
    data: {
      status: "SUSPENDED",
      suspensionReason: reason,
    },
  });

  await recalculateSeasonStandings(race.seasonId);

  await prisma.auditLog.create({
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
  });
}
