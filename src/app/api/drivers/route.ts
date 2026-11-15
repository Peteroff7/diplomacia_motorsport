import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  createUserSessionToken,
  getActiveUser,
  SESSION_COOKIE_NAME,
} from "@/lib/session";
import { serverEnv } from "@/config/env";
import {
  calculateDriverOverall,
  getDriverAttributePointCost,
} from "@/engine/progression";
import {
  getCachedActiveSeason,
  getOrSetCache,
  invalidateCacheTags,
} from "@/lib/server-cache";

export async function GET() {
  const drivers = await getOrSetCache(
    "api:drivers:list",
    15_000,
    ["drivers", "teams"],
    async () =>
      prisma.driver.findMany({
        include: {
          team: true,
          attributes: true,
          experienceHistory: {
            orderBy: { createdAt: "desc" },
            take: 10,
          },
        },
        orderBy: [{ isTitular: "desc" }, { careerPoints: "desc" }],
      })
  );

  return NextResponse.json({ drivers });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, code, number, nationality, joinOwnedTeam, login, password } =
      body;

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

    let user = await getActiveUser();

    // 1. Se o usuário já está autenticado na sessão e NÃO possui piloto cadastrado:
    // Vincula o novo piloto diretamente à sua conta ativa!
    if (user && !user.driver) {
      if (password && String(password).length >= 4) {
        await prisma.user.update({
          where: { id: user.id },
          data: {
            passwordHash: String(password),
          },
        });
      }
    } else {
      // 2. Se não está autenticado (ou já tem piloto e está criando uma nova conta):
      const normalizedLogin = String(login || "")
        .toLowerCase()
        .trim();

      if (!normalizedLogin || !password) {
        return NextResponse.json(
          { error: "Informe um login e uma senha para criar o cadastro do piloto." },
          { status: 400 }
        );
      }

      if (String(password).length < 4) {
        return NextResponse.json(
          { error: "A senha deve ter pelo menos 4 caracteres." },
          { status: 400 }
        );
      }

      if (normalizedLogin === serverEnv.adminEmail) {
        return NextResponse.json(
          { error: "Este login é reservado à administração." },
          { status: 400 }
        );
      }

      const existingByLogin = await prisma.user.findUnique({
        where: { email: normalizedLogin },
        include: {
          ownedTeam: {
            include: {
              drivers: { include: { attributes: true } },
              cars: true,
            },
          },
          driver: {
            include: {
              attributes: true,
              team: true,
            },
          },
        },
      });

      if (existingByLogin) {
        if (existingByLogin.driver) {
          return NextResponse.json(
            { error: "Esta conta já possui um piloto oficial cadastrado." },
            { status: 400 }
          );
        }
        if (existingByLogin.passwordHash && existingByLogin.passwordHash !== password) {
          return NextResponse.json(
            { error: "Já existe uma conta com este login. Digite a senha correta para vincular seu piloto." },
            { status: 401 }
          );
        }
        user = existingByLogin;
      } else {
        const createdUser = await prisma.user.create({
          data: {
            name: String(name).trim(),
            email: normalizedLogin,
            passwordHash: String(password),
            role: "PLAYER",
          },
        });
        user = await prisma.user.findUnique({
          where: { id: createdUser.id },
          include: {
            ownedTeam: {
              include: {
                drivers: { include: { attributes: true } },
                cars: true,
              },
            },
            driver: {
              include: {
                attributes: true,
                team: true,
              },
            },
          },
        });
      }
    }

    if (!user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    if (user.driver) {
      return NextResponse.json(
        { error: "Você já possui um perfil permanente de piloto cadastrado nesta conta." },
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

    const res = NextResponse.json({ success: true, driver: created });
    res.cookies.set(SESSION_COOKIE_NAME, createUserSessionToken(user.id), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Erro ao cadastrar piloto.";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    invalidateCacheTags(["drivers", "teams", "sync", "user"]);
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

    const activeSeason = await getCachedActiveSeason();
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

    await prisma.$transaction([
      prisma.driverAttributes.update({
        where: { driverId: driver.id },
        data: {
          [attributeKey]: currentVal + 1,
          overall: nextOverall,
        },
      }),
      prisma.driver.update({
        where: { id: driver.id },
        data: {
          availablePoints: driver.availablePoints - pointCost,
          seasonPointsSpent: driver.seasonPointsSpent + 1,
        },
      }),
    ]);

    invalidateCacheTags(["drivers", "teams", "sync", "user"]);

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

