import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUser } from "@/lib/session";
import {
  calculateDriverOverall,
  getDriverAttributePointCost,
} from "@/engine/progression";

export async function GET() {
  const drivers = await prisma.driver.findMany({
    include: {
      team: true,
      attributes: true,
      experienceHistory: {
        orderBy: { createdAt: "desc" },
        take: 10,
      },
    },
    orderBy: [{ isTitular: "desc" }, { careerPoints: "desc" }],
  });

  return NextResponse.json({ drivers });
}

export async function POST(req: NextRequest) {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    if (user.driver) {
      return NextResponse.json(
        { error: "Você já possui um perfil permanente de piloto cadastrado." },
        { status: 400 }
      );
    }

    const body = await req.json();
    const { name, code, number, nationality, joinOwnedTeam } = body;

    const cleanCode = String(code || "")
      .toUpperCase()
      .trim();
    const num = Number(number);

    if (!name || cleanCode.length !== 3 || isNaN(num) || num < 1 || num > 99) {
      return NextResponse.json(
        {
          error:
            "Informe o nome do piloto, código de 3 letras (ex: SEN) e número de 1 a 99.",
        },
        { status: 400 }
      );
    }

    const conflict = await prisma.driver.findFirst({
      where: {
        OR: [{ code: cleanCode }, { number: num }],
      },
    });
    if (conflict) {
      return NextResponse.json(
        { error: "Já existe um piloto utilizando este código ou número no grid." },
        { status: 400 }
      );
    }

    let targetTeamId: string | null = null;
    let isTitular = false;

    if (joinOwnedTeam && user.ownedTeam) {
      const currentTitulars = await prisma.driver.count({
        where: { teamId: user.ownedTeam.id, isTitular: true },
      });
      if (currentTitulars < 2) {
        targetTeamId = user.ownedTeam.id;
        isTitular = true;
      }
    }

    // Seção 4.2: Pilotos novos começam com atributos modestos, overall 60
    const created = await prisma.driver.create({
      data: {
        userId: user.id,
        name: String(name).trim(),
        code: cleanCode,
        number: num,
        nationality: String(nationality || "BR")
          .toUpperCase()
          .slice(0, 2),
        level: 1,
        xp: 0,
        availablePoints: 0,
        seasonPointsSpent: 0,
        teamId: targetTeamId,
        isTitular,
      },
    });

    await prisma.driverAttributes.create({
      data: {
        driverId: created.id,
        speed: 60,
        control: 60,
        consistency: 60,
        overtaking: 60,
        defense: 60,
        tireManagement: 60,
        overall: 60,
      },
    });

    return NextResponse.json({ success: true, driver: created });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Erro ao cadastrar piloto.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const body = await req.json();
    const { driverId, attributeKey } = body;

    const validKeys = [
      "speed",
      "control",
      "consistency",
      "overtaking",
      "defense",
      "tireManagement",
    ] as const;
    type AttrKey = (typeof validKeys)[number];

    if (!validKeys.includes(attributeKey)) {
      return NextResponse.json(
        { error: "Atributo inválido." },
        { status: 400 }
      );
    }

    const driver = await prisma.driver.findUnique({
      where: { id: driverId },
      include: { attributes: true },
    });

    if (!driver || !driver.attributes) {
      return NextResponse.json(
        { error: "Piloto não encontrado." },
        { status: 404 }
      );
    }

    if (driver.userId !== user.id && user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Você só pode distribuir pontos do seu próprio piloto." },
        { status: 403 }
      );
    }

    const activeSeason = await prisma.season.findFirst({
      where: { status: "ACTIVE" },
    });
    const maxSeasonPoints = activeSeason?.maxAttrPointsPerDriver ?? 15;

    if (driver.seasonPointsSpent >= maxSeasonPoints) {
      return NextResponse.json(
        {
          error: `Limite de progressão por temporada atingido (${maxSeasonPoints} pontos).`,
        },
        { status: 400 }
      );
    }

    const currentVal = driver.attributes[attributeKey as AttrKey];
    if (currentVal >= 100) {
      return NextResponse.json(
        { error: "Este atributo já atingiu a nota máxima (100)." },
        { status: 400 }
      );
    }

    const pointCost = getDriverAttributePointCost(currentVal);
    if (driver.availablePoints < pointCost) {
      return NextResponse.json(
        {
          error: `Pontos insuficientes. Subir este atributo de ${currentVal} para ${
            currentVal + 1
          } requer ${pointCost} ponto(s).`,
        },
        { status: 400 }
      );
    }

    const nextAttrs = {
      speed: driver.attributes.speed,
      control: driver.attributes.control,
      consistency: driver.attributes.consistency,
      overtaking: driver.attributes.overtaking,
      defense: driver.attributes.defense,
      tireManagement: driver.attributes.tireManagement,
      [attributeKey]: currentVal + 1,
    };

    const nextOverall = calculateDriverOverall(nextAttrs);

    await prisma.driverAttributes.update({
      where: { driverId: driver.id },
      data: {
        [attributeKey]: currentVal + 1,
        overall: nextOverall,
      },
    });

    await prisma.driver.update({
      where: { id: driver.id },
      data: {
        availablePoints: driver.availablePoints - pointCost,
        seasonPointsSpent: driver.seasonPointsSpent + 1,
      },
    });

    return NextResponse.json({
      success: true,
      newValue: currentVal + 1,
      newOverall: nextOverall,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Erro ao evoluir atributo.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

