import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserId, isAdminAuthenticated } from "@/lib/session";
import {
  executePracticeSession,
  requestPracticeSession,
  respondPracticeSession,
} from "@/lib/practice-service";

export async function GET(req: NextRequest) {
  try {
    const sessionUserId = getSessionUserId(req);
    const isAdmin = isAdminAuthenticated(req);

    if (!sessionUserId && !isAdmin) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const raceId = req.nextUrl.searchParams.get("raceId");
    const driverId = req.nextUrl.searchParams.get("driverId");
    const teamId = req.nextUrl.searchParams.get("teamId");

    if (!isAdmin && sessionUserId) {
      const userRecord = await prisma.user.findUnique({
        where: { id: sessionUserId },
        select: {
          id: true,
          driver: { select: { id: true, teamId: true } },
          ownedTeam: { select: { id: true } },
        },
      });

      const ownedTeamId = userRecord?.ownedTeam?.id ?? null;
      const ownDriverId = userRecord?.driver?.id ?? null;

      const orConditions: Array<{ driverId?: string; teamId?: string }> = [];
      if (ownDriverId && (!driverId || driverId === ownDriverId)) {
        orConditions.push({ driverId: ownDriverId });
      }
      if (ownedTeamId && (!teamId || teamId === ownedTeamId)) {
        orConditions.push({ teamId: ownedTeamId });
      }

      if (orConditions.length === 0) {
        return NextResponse.json({ sessions: [] });
      }

      const sessions = await prisma.driverPracticeSession.findMany({
        where: {
          OR: orConditions,
          ...(raceId ? { raceId } : {}),
        },
        include: {
          driver: {
            select: { id: true, name: true, code: true, number: true },
          },
          race: {
            select: { id: true, name: true, roundNumber: true, status: true },
          },
        },
        orderBy: { requestedAt: "desc" },
        take: 20,
      });

      return NextResponse.json({ sessions });
    }

    const sessions = await prisma.driverPracticeSession.findMany({
      where: {
        ...(raceId ? { raceId } : {}),
        ...(driverId ? { driverId } : {}),
        ...(teamId ? { teamId } : {}),
      },
      include: {
        driver: {
          select: { id: true, name: true, code: true, number: true },
        },
        race: {
          select: { id: true, name: true, roundNumber: true, status: true },
        },
      },
      orderBy: { requestedAt: "desc" },
      take: 30,
    });

    return NextResponse.json({ sessions });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Erro ao buscar treinos livres.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const sessionUserId = getSessionUserId(req);
    const isAdmin = isAdminAuthenticated(req);

    if (!sessionUserId && !isAdmin) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const body = await req.json();
    const { action, raceId, focusArea, sessionId, rejectionReason } = body as {
      action?: string;
      raceId?: string;
      focusArea?: string;
      sessionId?: string;
      rejectionReason?: string;
    };

    if (action === "REQUEST") {
      if (!sessionUserId) {
        return NextResponse.json(
          { error: "Usuário piloto não identificado na sessão." },
          { status: 401 }
        );
      }
      if (!raceId) {
        return NextResponse.json(
          { error: "Informe a corrida agendada (raceId) para solicitar o treino." },
          { status: 400 }
        );
      }
      const res = await requestPracticeSession({
        userId: sessionUserId,
        raceId,
        focusArea,
      });
      return NextResponse.json({ success: true, ...res });
    }

    if (action === "APPROVE" || action === "REJECT") {
      if (!sessionId) {
        return NextResponse.json(
          { error: "Informe sessionId da solicitação de treino." },
          { status: 400 }
        );
      }
      const res = await respondPracticeSession({
        actorUserId: sessionUserId,
        isAdmin,
        sessionId,
        decision: action === "APPROVE" ? "APPROVE" : "REJECT",
        rejectionReason,
      });
      return NextResponse.json({ success: true, ...res });
    }

    if (action === "EXECUTE") {
      if (!sessionId) {
        return NextResponse.json(
          { error: "Informe sessionId da sessão de treino autorizada." },
          { status: 400 }
        );
      }
      const res = await executePracticeSession({
        actorUserId: sessionUserId,
        isAdmin,
        sessionId,
      });
      return NextResponse.json({ success: true, ...res });
    }

    return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Erro ao processar treino livre.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

