import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { publicEnv } from "@/config/env";
import { getOrSetCache } from "@/lib/server-cache";

async function querySyncData(sinceDate: Date | null) {
  const serverTimestamp = new Date().toISOString();

  const [teams, drivers, circuits, activeIds] = await Promise.all([
    prisma.team.findMany({
      where: {
        status: "APPROVED",
        ...(sinceDate ? { updatedAt: { gt: sinceDate } } : {}),
      },
      select: {
        id: true,
        name: true,
        shortName: true,
        logoUrl: true,
        primaryColor: true,
        secondaryColor: true,
        foundedSeason: true,
        updatedAt: true,
      },
    }),
    prisma.driver.findMany({
      where: sinceDate ? { updatedAt: { gt: sinceDate } } : undefined,
      include: {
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
      },
    }),
    getOrSetCache(
      "sync:activeIds",
      30_000,
      ["sync", "teams", "drivers"],
      async () => {
        const [approvedIds, allDriverIds] = await Promise.all([
          prisma.team.findMany({
            where: { status: "APPROVED" },
            select: { id: true },
          }),
          prisma.driver.findMany({
            select: { id: true },
          }),
        ]);
        return {
          teams: approvedIds.map((t) => t.id),
          drivers: allDriverIds.map((d) => d.id),
        };
      }
    ),
  ]);

  const sanitizedDrivers = drivers.map((d) => ({
    id: d.id,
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

  return {
    schemaVersion: publicEnv.appVersion,
    serverTimestamp,
    isIncremental: Boolean(sinceDate),
    activeIds,
    teams: teams.map((t) => ({
      ...t,
      updatedAt: t.updatedAt.toISOString(),
    })),
    drivers: sanitizedDrivers,
    circuits: circuits.map((c) => ({
      ...c,
      updatedAt: c.updatedAt.toISOString(),
    })),
  };
}

/**
 * Endpoint de Sincronização Incremental do Cache Persistente (Melhoria 2)
 * Retorna apenas informações públicas e estáveis (Escuderias aprovadas, Pilotos e Circuitos).
 * Suporta ?since=<ISO_TIMESTAMP> para transferir apenas registros modificados.
 */
export async function GET(req: NextRequest) {
  try {
    const sinceParam = req.nextUrl.searchParams.get("since");
    const sinceDate =
      sinceParam && !isNaN(Date.parse(sinceParam))
        ? new Date(sinceParam)
        : null;

    const payload = sinceDate
      ? await querySyncData(sinceDate)
      : await getOrSetCache(
          "sync:full",
          30_000,
          ["sync", "teams", "drivers", "circuits"],
          () => querySyncData(null)
        );

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "public, max-age=15, stale-while-revalidate=30",
      },
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Erro ao sincronizar cache.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

