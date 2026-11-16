import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { RACE_EVENT_PUBLIC_SELECT } from "@/lib/prisma-selects";
import { getOrSetCache } from "@/lib/server-cache";

export const dynamic = "force-dynamic";

async function getFullRaceSnapshot(raceId: string, updatedAtKey: string) {
  return getOrSetCache(
    `realtime:race:${raceId}:${updatedAtKey}`,
    15_000,
    ["races"],
    async () => {
      const race = await prisma.race.findUnique({
        where: { id: raceId },
        include: {
          circuit: true,
          results: {
            include: {
              driver: { select: { id: true, name: true, code: true, number: true } },
              team: { select: { id: true, name: true, primaryColor: true } },
            },
            orderBy: { finishPosition: "asc" },
          },
          events: {
            select: RACE_EVENT_PUBLIC_SELECT,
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
        orderedEvents,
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
  );
}

async function buildRealtimePayload(
  raceId: string,
  afterSeq: number,
  knownUpdatedAt?: string | null
) {
  // Consulta ultraleve de metadados (sem transferir lapSnapshotsJson de ~300KB)
  const meta = await prisma.race.findUnique({
    where: { id: raceId },
    select: {
      id: true,
      status: true,
      weather: true,
      suspensionReason: true,
      updatedAt: true,
    },
  });

  if (!meta) return null;

  const isoUpdatedAt = meta.updatedAt.toISOString();

  // Se o cliente já possui exatamente a versão mais recente, retorna resposta enxuta (~120 bytes)
  if (knownUpdatedAt && knownUpdatedAt === isoUpdatedAt) {
    let trackFlag: "GREEN" | "YELLOW" | "RED" | "CHECKERED" = "GREEN";
    if (meta.status === "SUSPENDED") trackFlag = "RED";
    else if (meta.status === "COMPLETED" || meta.status === "HOMOLOGATED") {
      trackFlag = "CHECKERED";
    }
    return {
      raceId: meta.id,
      status: meta.status,
      weather: meta.weather,
      trackFlag,
      suspensionReason: meta.suspensionReason,
      updatedAt: isoUpdatedAt,
      unchanged: true,
      latestSeq: afterSeq,
      deltaEvents: [],
    };
  }

  const snapshot = await getFullRaceSnapshot(raceId, isoUpdatedAt);
  if (!snapshot) return null;

  const deltaEvents = snapshot.orderedEvents.filter((ev) => ev.seq > afterSeq);

  return {
    raceId: snapshot.raceId,
    status: snapshot.status,
    weather: snapshot.weather,
    trackFlag: snapshot.trackFlag,
    suspensionReason: snapshot.suspensionReason,
    updatedAt: snapshot.updatedAt,
    latestSeq: snapshot.latestSeq,
    deltaEvents,
    qualifying: snapshot.qualifying,
    lapSnapshots: snapshot.lapSnapshots,
    results: snapshot.results,
  };
}

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const mode = req.nextUrl.searchParams.get("mode") || "poll";
  const afterSeq = Number(req.nextUrl.searchParams.get("afterSeq") || "0");
  const knownUpdatedAt = req.nextUrl.searchParams.get("updatedAt");

  if (mode === "stream") {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          const payload = await buildRealtimePayload(
            params.id,
            afterSeq,
            knownUpdatedAt
          );
          if (payload) {
            const eventId = `seq-${payload.latestSeq}`;
            // Inclui diretiva retry: 30000 para evitar reconexões agressivas de clientes EventSource externos
            const chunk = `retry: 30000\nid: ${eventId}\nevent: race_update\ndata: ${JSON.stringify(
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

  // Modo Poll / Snapshot com recuperação de eventos perdidos via afterSeq e diff por updatedAt
  const payload = await buildRealtimePayload(
    params.id,
    afterSeq,
    knownUpdatedAt
  );
  if (!payload) {
    return NextResponse.json(
      { error: "Corrida não encontrada." },
      { status: 404 }
    );
  }

  return NextResponse.json(payload);
}

