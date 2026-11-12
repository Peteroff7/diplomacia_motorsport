import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUser } from "@/lib/session";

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

    const activeSeason = await prisma.season.findFirst({
      where: { status: "ACTIVE" },
    });

    if (section === "standings") {
      const [driverStandings, constructorStandings] = await Promise.all([
        prisma.championshipStanding.findMany({
          where: activeSeason
            ? { seasonId: activeSeason.id, type: "DRIVER" }
            : { type: "DRIVER" },
          include: {
            driver: { include: { team: true, attributes: true } },
          },
          orderBy: { position: "asc" },
        }),
        prisma.championshipStanding.findMany({
          where: activeSeason
            ? { seasonId: activeSeason.id, type: "CONSTRUCTOR" }
            : { type: "CONSTRUCTOR" },
          include: {
            team: { include: { cars: true, drivers: true } },
          },
          orderBy: { position: "asc" },
        }),
      ]);

      return NextResponse.json({
        section: "standings",
        serverUpdatedAt,
        driverStandings,
        constructorStandings,
      });
    }

    if (section === "calendar") {
      const races = await prisma.race.findMany({
        where: activeSeason ? { seasonId: activeSeason.id } : undefined,
        include: {
          circuit: true,
          results: {
            where: { finishPosition: { lte: 3 }, status: "FINISHED" },
            include: { driver: true, team: true },
            orderBy: { finishPosition: "asc" },
          },
        },
        orderBy: { roundNumber: "asc" },
      });

      return NextResponse.json({
        section: "calendar",
        serverUpdatedAt,
        races,
      });
    }

    if (section === "race_results") {
      const race = raceId
        ? await prisma.race.findUnique({
            where: { id: raceId },
            include: {
              circuit: true,
              results: {
                include: { driver: true, team: true },
                orderBy: { finishPosition: "asc" },
              },
              events: {
                orderBy: [{ lap: "asc" }, { createdAt: "asc" }],
              },
            },
          })
        : await prisma.race.findFirst({
            where: {
              status: { in: ["HOMOLOGATED", "COMPLETED"] },
              ...(activeSeason ? { seasonId: activeSeason.id } : {}),
            },
            include: {
              circuit: true,
              results: {
                include: { driver: true, team: true },
                orderBy: { finishPosition: "asc" },
              },
            },
            orderBy: { roundNumber: "desc" },
          });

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
              team: true,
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
      const user = await getActiveUser();
      const approvedTeamsCount = await prisma.team.count({
        where: { status: "APPROVED" },
      });
      const titularDriversCount = await prisma.driver.count({
        where: { isTitular: true },
      });
      const myTeam = user
        ? await prisma.team.findUnique({ where: { ownerId: user.id } })
        : null;

      return NextResponse.json({
        section: "registrations",
        serverUpdatedAt,
        approvedTeamsCount,
        maxTeams: activeSeason?.maxTeams ?? 10,
        teamCreationCost: activeSeason?.teamCreationCost ?? 500000,
        registrationOpen: activeSeason?.registrationOpen ?? true,
        titularDriversCount,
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
        include: {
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

