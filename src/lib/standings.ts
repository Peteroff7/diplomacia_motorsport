import { prisma } from "./prisma";
import { getPointsForPosition } from "@/engine/progression";

/**
 * Recalcula integralmente a tabela de Classificação de Pilotos e Construtores
 * de uma temporada a partir de todas as corridas HOMOLOGADAS (ou COMPLETED).
 */
export async function recalculateSeasonStandings(seasonId: string) {
  const season = await prisma.season.findUnique({
    where: { id: seasonId },
    include: {
      races: {
        where: {
          status: { in: ["COMPLETED", "HOMOLOGATED"] },
        },
        include: {
          results: true,
        },
      },
    },
  });

  if (!season) return;

  const drivers = await prisma.driver.findMany({
    include: { team: true },
  });
  const teams = await prisma.team.findMany({
    where: { status: "APPROVED" },
  });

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

  // Limpa standings anteriores da temporada e insere os novos
  await prisma.championshipStanding.deleteMany({
    where: { seasonId },
  });

  for (let i = 0; i < sortedDrivers.length; i++) {
    const ds = sortedDrivers[i];
    await prisma.championshipStanding.create({
      data: {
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
      },
    });
  }

  for (let i = 0; i < sortedTeams.length; i++) {
    const ts = sortedTeams[i];
    await prisma.championshipStanding.create({
      data: {
        seasonId,
        type: "CONSTRUCTOR",
        position: i + 1,
        teamId: ts.teamId,
        points: ts.points,
        wins: ts.wins,
        podiums: ts.podiums,
        poles: ts.poles,
        fastestLaps: ts.fastestLaps,
        racesCount: ts.racesCount,
        dnfs: ts.dnfs,
      },
    });
  }

  // Atualiza estatísticas históricas permanentes de todos os pilotos (Seção 15)
  const allResults = await prisma.raceResult.findMany({
    where: {
      race: {
        status: { in: ["COMPLETED", "HOMOLOGATED"] },
      },
    },
  });

  for (const d of drivers) {
    const dResults = allResults.filter((r) => r.driverId === d.id);
    const careerWins = dResults.filter(
      (r) => r.finishPosition === 1 && r.status === "FINISHED"
    ).length;
    const careerPodiums = dResults.filter(
      (r) => r.finishPosition <= 3 && r.status === "FINISHED"
    ).length;
    const careerPoles = dResults.filter((r) => r.gridPosition === 1).length;
    const careerFastestLaps = dResults.filter((r) => r.isFastestLap).length;
    const careerPoints = dResults.reduce((acc, r) => acc + r.pointsEarned, 0);

    await prisma.driver.update({
      where: { id: d.id },
      data: {
        careerRaces: dResults.length,
        careerWins,
        careerPodiums,
        careerPoles,
        careerFastestLaps,
        careerPoints,
      },
    });
  }
}

