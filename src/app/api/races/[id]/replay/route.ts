import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { packReplay } from "@/lib/replay-packaging";
import { getOrSetCache } from "@/lib/server-cache";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const raceId = params.id;
  if (!raceId) {
    return NextResponse.json({ error: "ID da corrida obrigatório" }, { status: 400 });
  }

  try {
    // 1. Busca do cache em memória do servidor ou monta o pacote compacto
    const compactPackage = await getOrSetCache(
      `replay:compact:${raceId}`,
      300_000, // 5 minutos de cache em memória
      ["races"],
      async () => {
        const race = await prisma.race.findUnique({
          where: { id: raceId },
          select: {
            id: true,
            status: true,
            lapSnapshotsJson: true,
            circuit: {
              select: { lengthKm: true, svgPath: true },
            },
            events: {
              select: {
                lap: true,
                type: true,
                severity: true,
                description: true,
                primaryDriverId: true,
              },
              orderBy: [{ lap: "asc" }, { createdAt: "asc" }],
            },
          },
        });

        if (!race || !race.lapSnapshotsJson) {
          return null;
        }

        const rawSnapshots = JSON.parse(race.lapSnapshotsJson);
        const circuitLength = race.circuit?.lengthKm || 4.309;

        return {
          status: race.status,
          circuitSvgPath: race.circuit?.svgPath || null,
          pkg: packReplay(race.id, rawSnapshots, circuitLength, race.events),
        };
      }
    );

    if (!compactPackage || !compactPackage.pkg) {
      return NextResponse.json(
        { error: "Telemetria de replay não disponível para esta prova" },
        { status: 404 }
      );
    }

    const isCompleted =
      compactPackage.status === "COMPLETED" ||
      compactPackage.status === "HOMOLOGATED";

    // Se a prova já foi concluída, permite cache imutável de 1 ano no navegador/CDN
    const headers = new Headers();
    if (isCompleted) {
      headers.set("Cache-Control", "public, max-age=31536000, immutable");
    } else {
      headers.set("Cache-Control", "public, max-age=15, stale-while-revalidate=30");
    }

    return NextResponse.json(
      {
        pkg: compactPackage.pkg,
        circuitSvgPath: compactPackage.circuitSvgPath,
      },
      { headers }
    );
  } catch (error) {
    console.error(`Erro ao gerar pacote de replay para ${raceId}:`, error);
    return NextResponse.json(
      { error: "Erro interno ao processar replay" },
      { status: 500 }
    );
  }
}

