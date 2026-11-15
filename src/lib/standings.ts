import { prisma } from "./prisma";
import { getPointsForPosition } from "@/engine/progression";
import { invalidateCacheTags } from "./server-cache";

/**
 * Recalcula integralmente a tabela de Classificação de Pilotos e Construtores
 * de uma temporada a partir de todas as corridas HOMOLOGADAS (ou COMPLETED).
 */
export async function recalculateSeasonStandings(seasonId: string) {
  const [season, drivers, teams] = await Promise.all([
    prisma.season.findUnique({
      where: { id: seasonId },
      select: {
        id: true,
        races: {
          where: {
            status: { in: ["COMPLETED", "HOMOLOGATED"] },
          },
          select: {
            id: true,
            results: {
              select: {
                driverId: true,
                teamId: true,
                finishPosition: true,
                gridPosition: true,
                status: true,
                isFastestLap: true,
              },
            },
          },
        },
      },
    }),
    prisma.driver.findMany({
      select: {
        id: true,
        teamId: true,
        careerRaces: true,
        careerWins: true,
        careerPodiums: true,
        careerPoles: true,
        careerFastestLaps: true,
        careerPoints: true,
      },
    }),
    prisma.team.findMany({
      where: { status: "APPROVED" },
      select: { id: true },
    }),
  ]);

  if (!season) return;

  const driverStats = new Map<
    string,
    {
      driverId: string;
      teamId: string | null;
      points: number;
      wins: number;
      podiums: number;
      poles: number;
      fastestLaps: number;
      racesCount: number;
      dnfs: number;
    }
  >();

  for (const d of drivers) {
    driverStats.set(d.id, {
      driverId: d.id,
      teamId: d.teamId,
      points: 0,
      wins: 0,
      podiums: 0,
      poles: 0,
      fastestLaps: 0,
      racesCount: 0,
      dnfs: 0,
    });
  }

  const teamStats = new Map<
    string,
    {
      teamId: string;
      points: number;
      wins: number;
      podiums: number;
      poles: number;
      fastestLaps: number;
      racesCount: number;
      dnfs: number;
    }
  >();

  for (const t of teams) {
    teamStats.set(t.id, {
      teamId: t.id,
      points: 0,
      wins: 0,
      podiums: 0,
      poles: 0,
      fastestLaps: 0,
      racesCount: 0,
      dnfs: 0,
    });
  }

  for (const race of season.races) {
    const teamsInRace = new Set<string>();
    for (const res of race.results) {
      const pts = getPointsForPosition(res.finishPosition, res.status);
      const dStat = driverStats.get(res.driverId);
      if (dStat) {
        dStat.points += pts;
        dStat.racesCount += 1;
        if (res.finishPosition === 1 && res.status === "FINISHED") dStat.wins += 1;
        if (res.finishPosition <= 3 && res.status === "FINISHED") dStat.podiums += 1;
        if (res.gridPosition === 1) dStat.poles += 1;
        if (res.isFastestLap) dStat.fastestLaps += 1;
        if (res.status !== "FINISHED") dStat.dnfs += 1;
      }

      const tStat = teamStats.get(res.teamId);
      if (tStat) {
        tStat.points += pts;
        teamsInRace.add(res.teamId);
        if (res.finishPosition === 1 && res.status === "FINISHED") tStat.wins += 1;
        if (res.finishPosition <= 3 && res.status === "FINISHED") tStat.podiums += 1;
        if (res.gridPosition === 1) tStat.poles += 1;
        if (res.isFastestLap) tStat.fastestLaps += 1;
        if (res.status !== "FINISHED") tStat.dnfs += 1;
      }
    }
    teamsInRace.forEach((tid) => {
      const st = teamStats.get(tid);
      if (st) st.racesCount += 1;
    });
  }

  // Ordena Pilotos (Pontos -> Vitórias -> Pódios -> Poles)
  const sortedDrivers = Array.from(driverStats.values()).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.podiums !== a.podiums) return b.podiums - a.podiums;
    return b.poles - a.poles;
  });

  // Ordena Construtores (Pontos -> Vitórias -> Pódios -> Poles)
  const sortedTeams = Array.from(teamStats.values()).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.podiums !== a.podiums) return b.podiums - a.podiums;
    return b.poles - a.poles;
  });

  // Limpa standings anteriores da temporada e insere os novos em lote (createMany)
  const standingsPayload = [
    ...sortedDrivers.map((ds, i) => ({
      seasonId,
      type: "DRIVER",
      position: i + 1,
      driverId: ds.driverId,
      teamId: ds.teamId,
      points: ds.points,
      wins: ds.wins,
      podiums: ds.podiums,
      poles: ds.poles,
      fastestLaps: ds.fastestLaps,
      racesCount: ds.racesCount,
      dnfs: ds.dnfs,
    })),
    ...sortedTeams.map((ts, i) => ({
      seasonId,
      type: "CONSTRUCTOR",
      position: i + 1,
      driverId: null,
      teamId: ts.teamId,
      points: ts.points,
      wins: ts.wins,
      podiums: ts.podiums,
      poles: ts.poles,
      fastestLaps: ts.fastestLaps,
      racesCount: ts.racesCount,
      dnfs: ts.dnfs,
    })),
  ];

  await prisma.$transaction([
    prisma.championshipStanding.deleteMany({
      where: { seasonId },
    }),
    ...(standingsPayload.length > 0
      ? [prisma.championshipStanding.createMany({ data: standingsPayload })]
      : []),
  ]);

  // Atualiza estatísticas históricas permanentes de todos os pilotos (Seção 15)
  const allResults = await prisma.raceResult.findMany({
    where: {
      race: {
        status: { in: ["COMPLETED", "HOMOLOGATED"] },
      },
    },
    select: {
      driverId: true,
      finishPosition: true,
      gridPosition: true,
      status: true,
      isFastestLap: true,
      pointsEarned: true,
    },
  });

  const resultsByDriver = new Map<string, typeof allResults>();
  for (const r of allResults) {
    const list = resultsByDriver.get(r.driverId);
    if (list) {
      list.push(r);
    } else {
      resultsByDriver.set(r.driverId, [r]);
    }
  }

  const driverUpdates = [];
  for (const d of drivers) {
    const dResults = resultsByDriver.get(d.id) ?? [];
    const careerRaces = dResults.length;
    const careerWins = dResults.filter(
      (r) => r.finishPosition === 1 && r.status === "FINISHED"
    ).length;
    const careerPodiums = dResults.filter(
      (r) => r.finishPosition <= 3 && r.status === "FINISHED"
    ).length;
    const careerPoles = dResults.filter((r) => r.gridPosition === 1).length;
    const careerFastestLaps = dResults.filter((r) => r.isFastestLap).length;
    const careerPoints = dResults.reduce((acc, r) => acc + r.pointsEarned, 0);

    // Só envia UPDATE para o banco se algum indicador de carreira realmente mudou
    if (
      d.careerRaces !== careerRaces ||
      d.careerWins !== careerWins ||
      d.careerPodiums !== careerPodiums ||
      d.careerPoles !== careerPoles ||
      d.careerFastestLaps !== careerFastestLaps ||
      d.careerPoints !== careerPoints
    ) {
      driverUpdates.push(
        prisma.driver.update({
          where: { id: d.id },
          data: {
            careerRaces,
            careerWins,
            careerPodiums,
            careerPoles,
            careerFastestLaps,
            careerPoints,
          },
        })
      );
    }
  }

  if (driverUpdates.length > 0) {
    await prisma.$transaction(driverUpdates);
  }

  invalidateCacheTags(["standings", "drivers", "teams", "sync"]);
}

