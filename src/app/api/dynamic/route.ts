import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  RACE_EVENT_PUBLIC_SELECT,
  TEAM_PUBLIC_SELECT,
} from "@/lib/prisma-selects";
import { getActiveUser } from "@/lib/session";
import { getCachedActiveSeason, getOrSetCache } from "@/lib/server-cache";

/**
 * Endpoint de Carregamento Sob Demanda de Informações Dinâmicas e Competitivas (Melhoria 3)
 * Seções suportadas: standings | calendar | race_results | garage | registrations
 */
export async function GET(req: NextRequest) {
  const startedAt = Date.now();
  try {
    const section = req.nextUrl.searchParams.get("section") || "standings";
    const raceId = req.nextUrl.searchParams.get("raceId");
    const serverUpdatedAt = new Date().toISOString();

    const activeSeason = await getCachedActiveSeason();

    if (section === "standings") {
      const { driverStandings, constructorStandings } = await getOrSetCache(
        `dynamic:standings:${activeSeason?.id ?? "all"}`,
        20_000,
        ["standings", "teams", "drivers"],
        async () => {
          const [drivers, constructors] = await Promise.all([
            prisma.championshipStanding.findMany({
              where: {
                ...(activeSeason ? { seasonId: activeSeason.id } : {}),
                type: "DRIVER",
                driver: {
                  teamId: { not: null },
                  team: { status: "APPROVED" },
                },
              },
              include: {
                driver: {
                  include: {
                    team: { select: TEAM_PUBLIC_SELECT },
                    attributes: true,
                  },
                },
              },
              orderBy: { position: "asc" },
            }),
            prisma.championshipStanding.findMany({
              where: activeSeason
                ? { seasonId: activeSeason.id, type: "CONSTRUCTOR" }
                : { type: "CONSTRUCTOR" },
              include: {
                team: {
                  select: {
                    ...TEAM_PUBLIC_SELECT,
                    cars: true,
                    drivers: true,
                  },
                },
              },
              orderBy: { position: "asc" },
            }),
          ]);
          return { driverStandings: drivers, constructorStandings: constructors };
        }
      );

      return NextResponse.json({
        section: "standings",
        serverUpdatedAt,
        driverStandings,
        constructorStandings,
      });
    }

    if (section === "calendar") {
      const races = await getOrSetCache(
        `dynamic:calendar:${activeSeason?.id ?? "all"}`,
        20_000,
        ["races", "circuits"],
        async () =>
          prisma.race.findMany({
            where: activeSeason ? { seasonId: activeSeason.id } : undefined,
            select: {
              id: true,
              seasonId: true,
              circuitId: true,
              roundNumber: true,
              name: true,
              scheduledAt: true,
              weather: true,
              status: true,
              randomSeed: true,
              fastestLapDriverId: true,
              fastestLapTimeMs: true,
              suspensionReason: true,
              updatedAt: true,
              circuit: true,
              results: {
                where: { finishPosition: { lte: 3 }, status: "FINISHED" },
                include: { driver: true, team: { select: TEAM_PUBLIC_SELECT } },
                orderBy: { finishPosition: "asc" },
              },
            },
            orderBy: { roundNumber: "asc" },
          })
      );

      return NextResponse.json({
        section: "calendar",
        serverUpdatedAt,
        races,
      });
    }

    if (section === "race_results") {
      const race = raceId
        ? await getOrSetCache(
            `dynamic:race_results:${raceId}`,
            15_000,
            ["races"],
            async () =>
              prisma.race.findUnique({
                where: { id: raceId },
                select: {
                  id: true,
                  seasonId: true,
                  circuitId: true,
                  roundNumber: true,
                  name: true,
                  scheduledAt: true,
                  weather: true,
                  status: true,
                  fastestLapDriverId: true,
                  fastestLapTimeMs: true,
                  suspensionReason: true,
                  qualyResultsJson: true,
                  updatedAt: true,
                  circuit: true,
                  results: {
                    include: {
                      driver: true,
                      team: { select: TEAM_PUBLIC_SELECT },
                    },
                    orderBy: { finishPosition: "asc" },
                  },
                  events: {
                    select: RACE_EVENT_PUBLIC_SELECT,
                    orderBy: [{ lap: "asc" }, { createdAt: "asc" }],
                  },
                },
              })
          )
        : await getOrSetCache(
            `dynamic:race_results:latest:${activeSeason?.id ?? "all"}`,
            15_000,
            ["races"],
            async () =>
              prisma.race.findFirst({
                where: {
                  status: { in: ["HOMOLOGATED", "COMPLETED"] },
                  ...(activeSeason ? { seasonId: activeSeason.id } : {}),
                },
                select: {
                  id: true,
                  seasonId: true,
                  circuitId: true,
                  roundNumber: true,
                  name: true,
                  scheduledAt: true,
                  weather: true,
                  status: true,
                  fastestLapDriverId: true,
                  fastestLapTimeMs: true,
                  suspensionReason: true,
                  updatedAt: true,
                  circuit: true,
                  results: {
                    include: {
                      driver: true,
                      team: { select: TEAM_PUBLIC_SELECT },
                    },
                    orderBy: { finishPosition: "asc" },
                  },
                },
                orderBy: { roundNumber: "desc" },
              })
          );

      return NextResponse.json({
        section: "race_results",
        serverUpdatedAt,
        latencyMs: Date.now() - startedAt,
        race,
      });
    }

    if (section === "career") {
      const user = await getActiveUser();
      if (!user) {
        return NextResponse.json(
          { error: "Não autenticado." },
          { status: 401 }
        );
      }

      const driverId = user.driver?.id;
      const driver = driverId
        ? await prisma.driver.findUnique({
            where: { id: driverId },
            include: {
              attributes: true,
              team: { select: TEAM_PUBLIC_SELECT },
              experienceHistory: {
                orderBy: { createdAt: "desc" },
                take: 10,
              },
            },
          })
        : null;

      return NextResponse.json({
        section: "career",
        serverUpdatedAt,
        latencyMs: Date.now() - startedAt,
        driver,
      });
    }

    if (section === "registrations") {
      const [user, counts] = await Promise.all([
        getActiveUser(),
        getOrSetCache(
          "dynamic:registrations:counts",
          15_000,
          ["teams", "drivers"],
          async () => {
            const [approvedTeamsCount, titularDriversCount] = await Promise.all([
              prisma.team.count({ where: { status: "APPROVED" } }),
              prisma.driver.count({ where: { isTitular: true } }),
            ]);
            return { approvedTeamsCount, titularDriversCount };
          }
        ),
      ]);
      const myTeam = user?.ownedTeam ?? null;

      return NextResponse.json({
        section: "registrations",
        serverUpdatedAt,
        approvedTeamsCount: counts.approvedTeamsCount,
        maxTeams: activeSeason?.maxTeams ?? 10,
        teamCreationCost: activeSeason?.teamCreationCost ?? 500000,
        registrationOpen: activeSeason?.registrationOpen ?? true,
        titularDriversCount: counts.titularDriversCount,
        myTeamStatus: myTeam?.status ?? null,
        myTeamName: myTeam?.name ?? null,
        myTeamRejectionReason: myTeam?.rejectionReason ?? null,
      });
    }

    if (section === "garage") {
      const user = await getActiveUser();
      if (!user) {
        return NextResponse.json(
          { error: "Não autenticado." },
          { status: 401 }
        );
      }

      const teamId = user.ownedTeam?.id;

      if (!teamId || user.ownedTeam?.status !== "APPROVED") {
        return NextResponse.json({
          section: "garage",
          serverUpdatedAt,
          team: null,
        });
      }

      const team = await prisma.team.findUnique({
        where: { id: teamId },
        select: {
          ...TEAM_PUBLIC_SELECT,
          cars: {
            where: activeSeason ? { seasonId: activeSeason.id } : undefined,
          },
          developments: {
            orderBy: { createdAt: "desc" },
            take: 15,
          },
          drivers: {
            include: { attributes: true },
          },
        },
      });

      return NextResponse.json({
        section: "garage",
        serverUpdatedAt,
        team,
      });
    }

    return NextResponse.json({
      section,
      serverUpdatedAt,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Erro ao carregar seção dinâmica.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

