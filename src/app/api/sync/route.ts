import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { publicEnv } from "@/config/env";
import { getOrSetCache } from "@/lib/server-cache";
import { TEAM_PUBLIC_SELECT } from "@/lib/prisma-selects";

async function querySyncData(sinceDate: Date | null) {
  const serverTimestamp = new Date().toISOString();

  // Busca temporada ativa para filtrar carros e classificação vigentes
  const activeSeason = await prisma.season.findFirst({
    where: { status: "ACTIVE" },
    orderBy: { number: "desc" },
    select: {
      id: true,
      number: true,
      year: true,
      name: true,
      status: true,
      registrationOpen: true,
      maxTeams: true,
      teamCreationCost: true,
      updatedAt: true,
    },
  });

  const [teams, drivers, circuits, standings, activeIds] = await Promise.all([
    prisma.team.findMany({
      where: sinceDate ? { updatedAt: { gt: sinceDate } } : undefined,
      select: {
        id: true,
        name: true,
        shortName: true,
        logoUrl: true,
        primaryColor: true,
        secondaryColor: true,
        budget: true,
        status: true,
        rejectionReason: true,
        requestedCarModel: true,
        allowSingleDriverException: true,
        sponsorName: true,
        foundedSeason: true,
        ownerId: true,
        updatedAt: true,
        owner: {
          select: {
            id: true,
            name: true,
          },
        },
        drivers: {
          select: {
            id: true,
            userId: true,
            name: true,
            code: true,
            number: true,
            level: true,
            isTitular: true,
            attributes: {
              select: { overall: true },
            },
          },
          orderBy: { number: "asc" },
        },
        cars: {
          where: activeSeason ? { seasonId: activeSeason.id } : undefined,
          select: {
            id: true,
            modelName: true,
            aerodynamics: true,
            engine: true,
            tires: true,
            chassis: true,
            overall: true,
          },
        },
        standings: {
          where: activeSeason
            ? { seasonId: activeSeason.id, type: "CONSTRUCTOR" }
            : { type: "CONSTRUCTOR" },
          select: {
            id: true,
            points: true,
            position: true,
            wins: true,
            podiums: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.driver.findMany({
      where: sinceDate ? { updatedAt: { gt: sinceDate } } : undefined,
      select: {
        id: true,
        userId: true,
        name: true,
        code: true,
        number: true,
        nationality: true,
        avatarUrl: true,
        level: true,
        isTitular: true,
        careerWins: true,
        careerPodiums: true,
        careerPoles: true,
        careerFastestLaps: true,
        careerRaces: true,
        careerPoints: true,
        careerChampionships: true,
        updatedAt: true,
        team: {
          select: {
            id: true,
            name: true,
            shortName: true,
            primaryColor: true,
            status: true,
          },
        },
        attributes: {
          select: {
            overall: true,
            speed: true,
            control: true,
            consistency: true,
            overtaking: true,
            defense: true,
            tireManagement: true,
          },
        },
      },
      orderBy: [{ isTitular: "desc" }, { careerPoints: "desc" }],
    }),
    prisma.circuit.findMany({
      where: sinceDate ? { updatedAt: { gt: sinceDate } } : undefined,
      select: {
        id: true,
        name: true,
        country: true,
        countryCode: true,
        city: true,
        imageUrl: true,
        svgPath: true,
        lengthKm: true,
        laps: true,
        corners: true,
        baseLapTimeMs: true,
        straightRatio: true,
        overtakingDifficulty: true,
        tireWearRate: true,
        weightAero: true,
        weightEngine: true,
        weightTires: true,
        weightChassis: true,
        lapRecordTimeMs: true,
        lapRecordDriverName: true,
        lapRecordSeason: true,
        updatedAt: true,
        races: {
          where: activeSeason ? { seasonId: activeSeason.id } : undefined,
          select: {
            id: true,
            roundNumber: true,
            name: true,
            status: true,
            scheduledAt: true,
            weather: true,
            results: {
              where: { finishPosition: 1 },
              select: {
                driver: { select: { code: true } },
              },
            },
          },
          orderBy: { roundNumber: "asc" },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.championshipStanding.findMany({
      where: {
        ...(activeSeason ? { seasonId: activeSeason.id } : {}),
        ...(sinceDate ? { updatedAt: { gt: sinceDate } } : {}),
        OR: [
          { type: "CONSTRUCTOR" },
          {
            type: "DRIVER",
            driver: {
              teamId: { not: null },
              team: { status: "APPROVED" },
            },
          },
        ],
      },
      select: {
        id: true,
        seasonId: true,
        type: true,
        position: true,
        points: true,
        wins: true,
        podiums: true,
        poles: true,
        fastestLaps: true,
        racesCount: true,
        dnfs: true,
        driverId: true,
        teamId: true,
        updatedAt: true,
        driver: {
          select: {
            id: true,
            name: true,
            code: true,
            number: true,
            nationality: true,
            avatarUrl: true,
            level: true,
            attributes: { select: { overall: true } },
            team: { select: TEAM_PUBLIC_SELECT },
          },
        },
        team: {
          select: {
            ...TEAM_PUBLIC_SELECT,
            owner: { select: { id: true, name: true } },
            drivers: { select: { id: true, name: true, code: true, number: true } },
            cars: {
              where: activeSeason ? { seasonId: activeSeason.id } : undefined,
              select: { modelName: true, overall: true },
            },
          },
        },
      },
      orderBy: { position: "asc" },
    }),
    getOrSetCache(
      "sync:activeIds",
      30_000,
      ["sync", "teams", "drivers", "circuits", "standings"],
      async () => {
        const [allTeams, allDrivers, allCircuits, allStandings] =
          await Promise.all([
            prisma.team.findMany({ select: { id: true } }),
            prisma.driver.findMany({ select: { id: true } }),
            prisma.circuit.findMany({ select: { id: true } }),
            prisma.championshipStanding.findMany({ select: { id: true } }),
          ]);
        return {
          teams: allTeams.map((t) => t.id),
          drivers: allDrivers.map((d) => d.id),
          circuits: allCircuits.map((c) => c.id),
          standings: allStandings.map((s) => s.id),
        };
      }
    ),
  ]);

  const sanitizedDrivers = drivers.map((d) => ({
    id: d.id,
    userId: d.userId,
    name: d.name,
    code: d.code,
    number: d.number,
    nationality: d.nationality,
    avatarUrl: d.avatarUrl,
    level: d.level,
    isTitular: d.isTitular,
    careerWins: d.careerWins,
    careerPodiums: d.careerPodiums,
    careerPoles: d.careerPoles,
    careerFastestLaps: d.careerFastestLaps,
    careerRaces: d.careerRaces,
    careerPoints: d.careerPoints,
    careerChampionships: d.careerChampionships,
    teamId: d.team?.status === "APPROVED" ? d.team.id : null,
    teamName: d.team?.status === "APPROVED" ? d.team.name : null,
    teamShortName: d.team?.status === "APPROVED" ? d.team.shortName : null,
    teamColor: d.team?.status === "APPROVED" ? d.team.primaryColor : null,
    teamStatus: d.team?.status ?? null,
    overall: d.attributes?.overall ?? 60,
    attributes: d.attributes ?? {
      overall: 60,
      speed: 60,
      control: 60,
      consistency: 60,
      overtaking: 60,
      defense: 60,
      tireManagement: 60,
    },
    updatedAt: d.updatedAt.toISOString(),
  }));

  const sanitizedCircuits = circuits.map((c) => ({
    ...c,
    races: c.races.map((r) => ({
      id: r.id,
      roundNumber: r.roundNumber,
      name: r.name,
      status: r.status,
      scheduledAt: r.scheduledAt.toISOString(),
      weather: r.weather,
      winnerDriverCode: r.results[0]?.driver?.code || null,
    })),
    updatedAt: c.updatedAt.toISOString(),
  }));

  const sanitizedTeams = teams.map((t) => ({
    ...t,
    updatedAt: t.updatedAt.toISOString(),
  }));

  const sanitizedStandings = standings.map((s) => ({
    ...s,
    updatedAt: s.updatedAt.toISOString(),
  }));

  return {
    schemaVersion: "1.3.0",
    serverTimestamp,
    isIncremental: Boolean(sinceDate),
    changed: true,
    activeSeason: activeSeason
      ? {
          ...activeSeason,
          updatedAt: activeSeason.updatedAt.toISOString(),
        }
      : null,
    activeIds,
    teams: sanitizedTeams,
    drivers: sanitizedDrivers,
    circuits: sanitizedCircuits,
    standings: sanitizedStandings,
  };
}

/**
 * Endpoint de Sincronização Incremental do Cache On-Device
 * Se o cliente enviar `?since=<TIMESTAMP>`, verifica em < 2ms se houve alterações.
 * Se nada mudou, retorna ~90 bytes avisando `changed: false` (Zero desperdício de banda).
 * Se mudou ou primeira carga, retorna o payload delta estruturado para armazenamento no IndexedDB do dispositivo.
 */
export async function GET(req: NextRequest) {
  try {
    const sinceParam = req.nextUrl.searchParams.get("since");
    const sinceDate =
      sinceParam && !isNaN(Date.parse(sinceParam))
        ? new Date(sinceParam)
        : null;

    // Verificação rápida de modificação antes de fazer queries pesadas
    if (sinceDate) {
      const [hasModTeams, hasModDrivers, hasModCircuits, hasModStandings] =
        await Promise.all([
          prisma.team.findFirst({
            where: { updatedAt: { gt: sinceDate } },
            select: { id: true },
          }),
          prisma.driver.findFirst({
            where: { updatedAt: { gt: sinceDate } },
            select: { id: true },
          }),
          prisma.circuit.findFirst({
            where: { updatedAt: { gt: sinceDate } },
            select: { id: true },
          }),
          prisma.championshipStanding.findFirst({
            where: { updatedAt: { gt: sinceDate } },
            select: { id: true },
          }),
        ]);

      if (
        !hasModTeams &&
        !hasModDrivers &&
        !hasModCircuits &&
        !hasModStandings
      ) {
        return NextResponse.json(
          {
            schemaVersion: "1.2.0",
            serverTimestamp: new Date().toISOString(),
            isIncremental: true,
            changed: false,
          },
          {
            headers: {
              "Cache-Control": "public, max-age=15, stale-while-revalidate=30",
            },
          }
        );
      }
    }

    const payload = sinceDate
      ? await querySyncData(sinceDate)
      : await getOrSetCache(
          "sync:full:v1.2",
          25_000,
          ["sync", "teams", "drivers", "circuits", "standings", "season"],
          () => querySyncData(null)
        );

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "public, max-age=15, stale-while-revalidate=30",
      },
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Erro ao sincronizar cache on-device.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
