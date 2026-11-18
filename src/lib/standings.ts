import { prisma } from "./prisma";
import { getPointsForPosition } from "@/engine/progression";
import { invalidateCacheTags } from "./server-cache";

/**
 * Recalcula integralmente a tabela de Classificação de Pilotos e Construtores
 * de uma temporada a partir exclusivamente de corridas HOMOLOGADAS.
 * Provas agendadas, em andamento, canceladas ou pendentes de homologação não pontuam.
 */
export async function recalculateSeasonStandings(seasonId: string) {
  const [season, drivers, teams] = await Promise.all([
    prisma.season.findUnique({
      where: { id: seasonId },
      select: {
        id: true,
        races: {
          where: {
            status: "HOMOLOGATED",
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
      where: {
        teamId: { not: null },
        team: { status: "APPROVED" },
      },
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

  // Deduplicação defensiva estrita: apenas 1 registro por piloto e 1 por escuderia
  const uniqueDriversPayload: typeof sortedDrivers = [];
  const seenDriverIds = new Set<string>();
  for (const ds of sortedDrivers) {
    if (seenDriverIds.has(ds.driverId)) continue;
    seenDriverIds.add(ds.driverId);
    uniqueDriversPayload.push(ds);
  }

  const uniqueTeamsPayload: typeof sortedTeams = [];
  const seenTeamIds = new Set<string>();
  for (const ts of sortedTeams) {
    if (seenTeamIds.has(ts.teamId)) continue;
    seenTeamIds.add(ts.teamId);
    uniqueTeamsPayload.push(ts);
  }

  // Limpa standings anteriores da temporada e insere os novos em lote (createMany)
  const standingsPayload = [
    ...uniqueDriversPayload.map((ds, i) => ({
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
    ...uniqueTeamsPayload.map((ts, i) => ({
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
  // Utiliza agregações SQL diretas (GROUP BY) no PostgreSQL via Prisma exclusivamente
  // a partir de corridas devidamente HOMOLOGADAS.
  const completedRaceWhere = {
    race: {
      status: "HOMOLOGATED",
    },
  };

  const [totalsByDriver, podiumRowsByDriver, polesByDriver, fastestByDriver] =
    await Promise.all([
      prisma.raceResult.groupBy({
        by: ["driverId"],
        where: completedRaceWhere,
        _count: { _all: true },
        _sum: { pointsEarned: true },
      }),
      prisma.raceResult.groupBy({
        by: ["driverId", "finishPosition"],
        where: {
          ...completedRaceWhere,
          finishPosition: { lte: 3 },
          status: "FINISHED",
        },
        _count: { _all: true },
      }),
      prisma.raceResult.groupBy({
        by: ["driverId"],
        where: {
          ...completedRaceWhere,
          gridPosition: 1,
        },
        _count: { _all: true },
      }),
      prisma.raceResult.groupBy({
        by: ["driverId"],
        where: {
          ...completedRaceWhere,
          isFastestLap: true,
        },
        _count: { _all: true },
      }),
    ]);

  const racesMap = new Map<string, number>();
  const pointsMap = new Map<string, number>();
  for (const row of totalsByDriver) {
    racesMap.set(row.driverId, row._count._all);
    pointsMap.set(row.driverId, row._sum.pointsEarned ?? 0);
  }

  const winsMap = new Map<string, number>();
  const podiumsMap = new Map<string, number>();
  for (const row of podiumRowsByDriver) {
    const count = row._count._all;
    podiumsMap.set(row.driverId, (podiumsMap.get(row.driverId) ?? 0) + count);
    if (row.finishPosition === 1) {
      winsMap.set(row.driverId, (winsMap.get(row.driverId) ?? 0) + count);
    }
  }

  const polesMap = new Map<string, number>();
  for (const row of polesByDriver) {
    polesMap.set(row.driverId, row._count._all);
  }

  const fastestMap = new Map<string, number>();
  for (const row of fastestByDriver) {
    fastestMap.set(row.driverId, row._count._all);
  }

  const driverUpdates = [];
  for (const d of drivers) {
    const careerRaces = racesMap.get(d.id) ?? 0;
    const careerWins = winsMap.get(d.id) ?? 0;
    const careerPodiums = podiumsMap.get(d.id) ?? 0;
    const careerPoles = polesMap.get(d.id) ?? 0;
    const careerFastestLaps = fastestMap.get(d.id) ?? 0;
    const careerPoints = pointsMap.get(d.id) ?? 0;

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

