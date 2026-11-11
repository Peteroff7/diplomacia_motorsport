import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

async function buildRealtimePayload(raceId: string, afterSeq: number) {
  const race = await prisma.race.findUnique({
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
  });

  if (!race) return null;

  // Atribui número de sequência monotônico e garante ID único em ordem cronológica
  const orderedEvents = race.events.map((ev, idx) => ({
    id: ev.id,
    seq: idx + 1,
    lap: ev.lap,
    type: ev.type,
    severity: ev.severity,
    primaryDriverName: ev.primaryDriverName,
    teamColor: ev.teamColor,
    description: ev.description,
    createdAt: ev.createdAt.toISOString(),
  }));

  // Filtra apenas eventos posteriores ao cursor afterSeq (recuperação de eventos perdidos)
  const deltaEvents = orderedEvents.filter((ev) => ev.seq > afterSeq);
  const latestSeq =
    orderedEvents.length > 0
      ? orderedEvents[orderedEvents.length - 1].seq
      : 0;

  // Determina a bandeira de pista a partir do estado da sessão e ocorrências
  let trackFlag: "GREEN" | "YELLOW" | "RED" | "CHECKERED" = "GREEN";
  if (race.status === "SUSPENDED") {
    trackFlag = "RED";
  } else if (race.status === "COMPLETED" || race.status === "HOMOLOGATED") {
    trackFlag = "CHECKERED";
  } else if (
    orderedEvents.some((e) => e.type === "DNF" || e.type === "INCIDENT")
  ) {
    trackFlag = "YELLOW";
  }

  return {
    raceId: race.id,
    status: race.status,
    weather: race.weather,
    trackFlag,
    suspensionReason: race.suspensionReason,
    updatedAt: race.updatedAt.toISOString(),
    latestSeq,
    deltaEvents,
    qualifying: race.qualyResultsJson ? JSON.parse(race.qualyResultsJson) : [],
    lapSnapshots: race.lapSnapshotsJson
      ? JSON.parse(race.lapSnapshotsJson)
      : [],
    results: race.results.map((r) => ({
      id: r.id,
      driverId: r.driverId,
      driverName: r.driver.name,
      driverCode: r.driver.code,
      driverNumber: r.driver.number,
      teamId: r.teamId,
      teamName: r.team.name,
      teamColor: r.team.primaryColor,
      gridPosition: r.gridPosition,
      qualyTimeMs: r.qualyTimeMs,
      finishPosition: r.finishPosition,
      totalTimeMs: r.totalTimeMs,
      gapToLeaderMs: r.gapToLeaderMs,
      intervalToAheadMs: r.intervalToAheadMs,
      lapsCompleted: r.lapsCompleted,
      fastestLapTimeMs: r.fastestLapTimeMs,
      isFastestLap: r.isFastestLap,
      pitStopsCount: r.pitStopsCount,
      tireStrategy: r.tireStrategy,
      status: r.status,
      dnfReason: r.dnfReason,
      pointsEarned: r.pointsEarned,
      xpEarned: r.xpEarned,
      penaltySeconds: r.penaltySeconds,
      penaltyReason: r.penaltyReason,
    })),
  };
}

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const mode = req.nextUrl.searchParams.get("mode") || "poll";
  const afterSeq = Number(req.nextUrl.searchParams.get("afterSeq") || "0");

  if (mode === "stream") {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          const payload = await buildRealtimePayload(params.id, afterSeq);
          if (payload) {
            const eventId = `seq-${payload.latestSeq}`;
            const chunk = `id: ${eventId}\nevent: race_update\ndata: ${JSON.stringify(
              payload
            )}\n\n`;
            controller.enqueue(encoder.encode(chunk));
          }
        } catch {
          // Encerra stream silenciosamente se ocorrer erro
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  }

  // Modo Poll / Snapshot com recuperação de eventos perdidos via afterSeq
  const payload = await buildRealtimePayload(params.id, afterSeq);
  if (!payload) {
    return NextResponse.json(
      { error: "Corrida não encontrada." },
      { status: 404 }
    );
  }

  return NextResponse.json(payload);
}

