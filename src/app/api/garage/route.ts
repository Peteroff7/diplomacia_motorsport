import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUser } from "@/lib/session";
import { calculateCarOverall, getCarUpgradeCost } from "@/engine/progression";
import { getCachedActiveSeason, invalidateCacheTags } from "@/lib/server-cache";

export async function POST(req: NextRequest) {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const body = await req.json();
    const { teamId, attribute } = body;

    const validAttrs = ["aerodynamics", "engine", "tires", "chassis"] as const;
    type CarAttr = (typeof validAttrs)[number];

    if (!validAttrs.includes(attribute)) {
      return NextResponse.json(
        { error: "Atributo técnico inválido." },
        { status: 400 }
      );
    }

    const team = await prisma.team.findUnique({
      where: { id: teamId },
    });

    if (!team) {
      return NextResponse.json(
        { error: "Escuderia não encontrada." },
        { status: 404 }
      );
    }

    if (team.ownerId !== user.id && user.role !== "ADMIN") {
      return NextResponse.json(
        {
          error:
            "Apenas o proprietário da escuderia pode desenvolver o carro na Garagem.",
        },
        { status: 403 }
      );
    }

    const activeSeason = await getCachedActiveSeason();
    if (!activeSeason) {
      return NextResponse.json(
        { error: "Nenhuma temporada ativa encontrada." },
        { status: 400 }
      );
    }

    const car = await prisma.car.findUnique({
      where: {
        teamId_seasonId: {
          teamId: team.id,
          seasonId: activeSeason.id,
        },
      },
    });

    if (!car) {
      return NextResponse.json(
        { error: "Carro da temporada não encontrado." },
        { status: 404 }
      );
    }

    if (car.seasonDevPoints >= activeSeason.maxDevPointsPerTeam) {
      return NextResponse.json(
        {
          error: `Limite do Regulamento Técnico atingido (${activeSeason.maxDevPointsPerTeam} melhorias por temporada).`,
        },
        { status: 400 }
      );
    }

    const currentVal = car[attribute as CarAttr];
    if (currentVal >= 100) {
      return NextResponse.json(
        { error: "Este componente técnico já atingiu o nível máximo (100)." },
        { status: 400 }
      );
    }

    const cost = getCarUpgradeCost(currentVal);
    if (team.budget < cost) {
      return NextResponse.json(
        {
          error: `Orçamento insuficiente na escuderia. Custo de pesquisa: $ ${cost.toLocaleString(
            "pt-BR"
          )}.`,
        },
        { status: 400 }
      );
    }

    const nextCarState = {
      aerodynamics: car.aerodynamics,
      engine: car.engine,
      tires: car.tires,
      chassis: car.chassis,
      [attribute]: currentVal + 1,
    };
    const nextOverall = calculateCarOverall(nextCarState);

    const attrLabelMap: Record<CarAttr, string> = {
      aerodynamics: "AERODYNAMICS",
      engine: "ENGINE",
      tires: "TIRES",
      chassis: "CHASSIS",
    };

    await prisma.$transaction([
      prisma.team.update({
        where: { id: team.id },
        data: {
          budget: team.budget - cost,
        },
      }),
      prisma.car.update({
        where: { id: car.id },
        data: {
          [attribute]: currentVal + 1,
          overall: nextOverall,
          seasonDevPoints: car.seasonDevPoints + 1,
        },
      }),
      prisma.teamDevelopment.create({
        data: {
          teamId: team.id,
          seasonId: activeSeason.id,
          attribute: attrLabelMap[attribute as CarAttr],
          previousValue: currentVal,
          newValue: currentVal + 1,
          pointsAdded: 1,
          cost,
          notes: `Upgrade de ${attrLabelMap[attribute as CarAttr]} (${currentVal} -> ${
            currentVal + 1
          })`,
        },
      }),
    ]);

    invalidateCacheTags(["teams", "standings", "sync", "user"]);

    return NextResponse.json({
      success: true,
      newValue: currentVal + 1,
      newOverall: nextOverall,
      remainingBudget: team.budget - cost,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Erro ao processar desenvolvimento.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

