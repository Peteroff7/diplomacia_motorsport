import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { TEAM_PUBLIC_SELECT } from "@/lib/prisma-selects";
import { getActiveUser, isAdminAuthenticated } from "@/lib/session";
import { recalculateSeasonStandings } from "@/lib/standings";
import {
  parseCarVisualConfig,
  serializeCarVisualConfig,
} from "@/lib/car-visuals";
import { createNotification } from "@/lib/notifications";
import { getCachedActiveSeason, invalidateCacheTags } from "@/lib/server-cache";

export async function GET() {
  const [activeUser, activeSeason] = await Promise.all([
    getActiveUser(),
    getCachedActiveSeason(),
  ]);

  const allTeams = await prisma.team.findMany({
    select: {
      ...TEAM_PUBLIC_SELECT,
      owner: {
        select: {
          id: true,
          name: true,
        },
      },
      drivers: {
        include: { attributes: true },
        orderBy: { number: "asc" },
      },
      cars: {
        where: activeSeason ? { seasonId: activeSeason.id } : undefined,
      },
      standings: {
        where: activeSeason
          ? { seasonId: activeSeason.id, type: "CONSTRUCTOR" }
          : undefined,
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const approvedTeams = allTeams
    .filter((t) => t.status === "APPROVED")
    .map((t) => {
      const canViewBudget = Boolean(
        activeUser &&
          (activeUser.id === t.ownerId ||
            t.drivers.some((d) => d.userId === activeUser.id))
      );
      return {
        ...t,
        budget: canViewBudget ? t.budget : undefined,
      };
    });
  const myTeamRequest = activeUser
    ? allTeams.find((t) => t.ownerId === activeUser.id) || null
    : null;

  const maxTeams = activeSeason?.maxTeams ?? 10;
  const teamCreationCost = activeSeason?.teamCreationCost ?? 500000;

  return NextResponse.json({
    teams: approvedTeams,
    myTeamRequest,
    approvedCount: approvedTeams.length,
    maxTeams,
    teamCreationCost,
    // Solicitações pendentes não ocupam vagas no grid
    openSlots: Math.max(0, maxTeams - approvedTeams.length),
    registrationOpen: activeSeason?.registrationOpen ?? true,
  });
}

export async function POST(req: NextRequest) {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const activeSeason = await prisma.season.findFirst({
      where: { status: "ACTIVE" },
    });
    if (!activeSeason || !activeSeason.registrationOpen) {
      return NextResponse.json(
        { error: "As solicitações de escuderias estão encerradas no momento." },
        { status: 400 }
      );
    }

    const approvedCount = await prisma.team.count({
      where: { status: "APPROVED" },
    });

    if (approvedCount >= activeSeason.maxTeams) {
      return NextResponse.json(
        {
          error: `Capacidade máxima de ${activeSeason.maxTeams} escuderias aprovadas atingida.`,
        },
        { status: 400 }
      );
    }

    const existingOwned = await prisma.team.findUnique({
      where: { ownerId: user.id },
    });

    if (existingOwned && existingOwned.status !== "REJECTED") {
      const statusLabel =
        existingOwned.status === "APPROVED"
          ? "uma escuderia aprovada"
          : existingOwned.status === "AWAITING_PAYMENT"
          ? "uma solicitação aguardando confirmação de pagamento"
          : "uma solicitação pendente em análise";
      return NextResponse.json(
        {
          error: `Regra de Propriedade: Cada jogador pode possuir somente uma escuderia. Você já possui ${statusLabel} (${existingOwned.name}).`,
        },
        { status: 400 }
      );
    }

    const body = await req.json();
    const {
      name,
      shortName,
      primaryColor,
      secondaryColor,
      carModelName,
      joinAsDriver,
      carVisual,
    } = body;

    if (!name || !shortName || String(shortName).trim().length !== 3) {
      return NextResponse.json(
        {
          error:
            "Informe o nome oficial e a sigla abreviada de exatamente 3 letras.",
        },
        { status: 400 }
      );
    }

    const normalizedName = String(name).trim();
    const normalizedShort = String(shortName).toUpperCase().trim();
    const normalizedModel = carModelName
      ? String(carModelName).trim()
      : `${normalizedShort}-26`;
    const serializedVisual = serializeCarVisualConfig(
      parseCarVisualConfig(
        carVisual ? JSON.stringify(carVisual) : undefined
      )
    );

    const duplicate = await prisma.team.findFirst({
      where: {
        id: existingOwned ? { not: existingOwned.id } : undefined,
        OR: [{ name: normalizedName }, { shortName: normalizedShort }],
      },
    });
    if (duplicate) {
      return NextResponse.json(
        { error: "Já existe uma escuderia ou solicitação com este nome ou sigla." },
        { status: 400 }
      );
    }

    let submittedTeam;
    if (existingOwned && existingOwned.status === "REJECTED") {
      // Reenvio de solicitação anteriormente rejeitada
      submittedTeam = await prisma.team.update({
        where: { id: existingOwned.id },
        data: {
          name: normalizedName,
          shortName: normalizedShort,
          logoUrl: serializedVisual,
          primaryColor: primaryColor || "#E10600",
          secondaryColor: secondaryColor || "#FFFFFF",
          requestedCarModel: normalizedModel,
          requestedJoinAsDriver: Boolean(joinAsDriver),
          status: "PENDING",
          rejectionReason: null,
        },
      });
    } else {
      // Nova solicitação com estado inicial PENDING (Não cria carro nem libera equipe até pagamento confirmado)
      submittedTeam = await prisma.team.create({
        data: {
          name: normalizedName,
          shortName: normalizedShort,
          logoUrl: serializedVisual,
          primaryColor: primaryColor || "#E10600",
          secondaryColor: secondaryColor || "#FFFFFF",
          budget: 10000000,
          status: "PENDING",
          requestedCarModel: normalizedModel,
          requestedJoinAsDriver: Boolean(joinAsDriver),
          foundedSeason: activeSeason.number,
          ownerId: user.id,
        },
      });
    }

    return NextResponse.json({
      success: true,
      team: submittedTeam,
      message:
        "Solicitação enviada à administração! Sua escuderia ficará com status 'Pendente' até análise e confirmação de pagamento.",
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Erro ao solicitar escuderia.";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    invalidateCacheTags(["teams", "drivers", "sync", "user"]);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getActiveUser();
    const isAdmin = isAdminAuthenticated();
    if (!user && !isAdmin) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const body = await req.json();
    const {
      action,
      teamId,
      driverId,
      primaryColor,
      secondaryColor,
      modelName,
      carVisual,
    } = body;

    const team = await prisma.team.findUnique({
      where: { id: teamId },
      include: { drivers: true, cars: true },
    });

    if (!team) {
      return NextResponse.json(
        { error: "Escuderia não encontrada." },
        { status: 404 }
      );
    }

    // 1. Ação especial: Piloto solicitando sair da escuderia (LEAVE_TEAM)
    if (action === "LEAVE_TEAM") {
      if (!user?.driver) {
        return NextResponse.json(
          { error: "Apenas pilotos cadastrados podem sair de uma escuderia." },
          { status: 400 }
        );
      }

      const driver = await prisma.driver.findUnique({
        where: { id: user.driver.id },
      });

      if (!driver || driver.teamId !== team.id) {
        return NextResponse.json(
          { error: "Você não é piloto desta escuderia." },
          { status: 400 }
        );
      }

      // Regra solicitada: "Eles terão a opção de sair da escuderia se não forem donos dela."
      if (team.ownerId === user.id) {
        return NextResponse.json(
          {
            error:
              "O proprietário da escuderia não pode desvincular seu piloto enquanto for o dono da equipe.",
          },
          { status: 400 }
        );
      }

      await prisma.driver.update({
        where: { id: driver.id },
        data: {
          teamId: null,
          isTitular: false,
        },
      });

      // Notifica o dono da equipe
      await createNotification({
        type: "DRIVER_LEFT_TEAM",
        title: `Piloto Saiu da Escuderia: #${driver.number} ${driver.name}`,
        message: `O piloto #${driver.number} ${driver.name} (${driver.code}) rescindiu contrato e deixou a vaga titular da ${team.name}. O cockpit agora está aberto para nova contratação.`,
        targetUserId: team.ownerId,
        targetTeamId: team.id,
      });

      return NextResponse.json({
        success: true,
        message: `Você rescindiu o contrato com a escuderia ${team.name} e agora é um agente livre.`,
      });
    }

    if (team.ownerId !== user?.id && !isAdmin) {
      return NextResponse.json(
        {
          error:
            "Apenas o proprietário da escuderia pode gerenciar sua equipe.",
        },
        { status: 403 }
      );
    }

    if (action === "DELETE_TEAM") {
      await prisma.driver.updateMany({
        where: { teamId: team.id },
        data: {
          teamId: null,
          isTitular: false,
        },
      });

      await prisma.team.delete({
        where: { id: team.id },
      });

      const activeSeason = await prisma.season.findFirst({
        where: { status: "ACTIVE" },
      });
      if (activeSeason) {
        await recalculateSeasonStandings(activeSeason.id);
      }

      return NextResponse.json({
        success: true,
        message: "Escuderia apagada com sucesso.",
      });
    }

    if (action === "UPDATE_BRANDING") {
      if (!user || team.ownerId !== user.id) {
        return NextResponse.json(
          {
            error:
              "Somente o dono da escuderia pode alterar o esquema de cores e o modelo/chassi do carro.",
          },
          { status: 403 }
        );
      }

      const updatedLogoUrl = carVisual
        ? serializeCarVisualConfig(
            parseCarVisualConfig(JSON.stringify(carVisual))
          )
        : team.logoUrl;

      await prisma.team.update({
        where: { id: team.id },
        data: {
          primaryColor: primaryColor || team.primaryColor,
          secondaryColor: secondaryColor || team.secondaryColor,
          logoUrl: updatedLogoUrl,
          requestedCarModel: modelName
            ? String(modelName).trim()
            : team.requestedCarModel,
        },
      });
      if (modelName && team.cars[0]) {
        await prisma.car.update({
          where: { id: team.cars[0].id },
          data: { modelName: String(modelName).trim() },
        });
      }
      return NextResponse.json({ success: true });
    }

    if (team.status !== "APPROVED") {
      return NextResponse.json(
        {
          error:
            "A escuderia precisa estar oficialmente Aprovada (após confirmação de pagamento) para realizar operações de garagem e contratos.",
        },
        { status: 400 }
      );
    }

    if (action === "HIRE_DRIVER") {
      const titularDrivers = team.drivers.filter((d) => d.isTitular);
      if (titularDrivers.length >= 2) {
        return NextResponse.json(
          {
            error:
              "Regra 2.1: Cada escuderia pode ter no máximo 2 pilotos titulares.",
          },
          { status: 400 }
        );
      }

      const driver = await prisma.driver.findUnique({
        where: { id: driverId },
      });
      if (!driver) {
        return NextResponse.json(
          { error: "Piloto não encontrado." },
          { status: 404 }
        );
      }

      // Regra: O proprietário pode ocupar uma das duas vagas. A segunda vaga deve pertencer a outro jogador.
      const ownerAlreadyHasSeat = titularDrivers.some(
        (d) => d.userId === team.ownerId
      );
      if (ownerAlreadyHasSeat && driver.userId === team.ownerId) {
        return NextResponse.json(
          {
            error:
              "Regra de Propriedade: O proprietário pode ocupar apenas uma vaga de piloto; a segunda vaga deve pertencer a outro jogador.",
          },
          { status: 400 }
        );
      }

      if (
        titularDrivers.length === 1 &&
        driver.userId === team.ownerId &&
        titularDrivers[0].userId === team.ownerId
      ) {
        return NextResponse.json(
          {
            error:
              "A segunda vaga de piloto titular deve pertencer a outro jogador.",
          },
          { status: 400 }
        );
      }

      await prisma.driver.update({
        where: { id: driverId },
        data: {
          teamId: team.id,
          isTitular: true,
        },
      });

      return NextResponse.json({ success: true });
    }

    if (action === "RELEASE_DRIVER") {
      const driver = await prisma.driver.findUnique({
        where: { id: driverId },
      });

      await prisma.driver.update({
        where: { id: driverId },
        data: {
          teamId: null,
          isTitular: false,
        },
      });

      if (driver?.userId) {
        await createNotification({
          type: "DRIVER_RELEASED",
          title: `Contrato Rescindido: ${team.name}`,
          message: `A escuderia ${team.name} rescindiu o contrato titular. Seu piloto agora está como agente livre no grid.`,
          targetUserId: driver.userId,
        });
      }

      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Erro ao atualizar escuderia.";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    invalidateCacheTags(["teams", "drivers", "standings", "sync", "user"]);
  }
}
