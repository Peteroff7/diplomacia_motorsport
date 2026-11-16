import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { TEAM_PUBLIC_SELECT } from "@/lib/prisma-selects";
import { getActiveUser } from "@/lib/session";
import { invalidateCacheTags } from "@/lib/server-cache";
import {
  MAX_MECHANICS_LEVEL,
  MAX_TEAM_LEVEL,
  MECHANICS_LEVEL_CONFIG,
  TEAM_LEVEL_CONFIG,
  getMechanicsUpgradeCost,
  getTeamUpgradeCost,
  canAccessLapTimeEstimate,
} from "@/engine/team-progression";

export async function GET(req: NextRequest) {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const teamIdParam = searchParams.get("teamId");

    // Identifica a equipe: passada como parâmetro ou equipe pertencente ao usuário
    let targetTeamId = teamIdParam;
    if (!targetTeamId) {
      if (user.ownedTeam) {
        targetTeamId = user.ownedTeam.id;
      } else if (user.driver?.team) {
        targetTeamId = user.driver.team.id;
      }
    }

    if (!targetTeamId) {
      return NextResponse.json(
        { error: "Nenhuma escuderia especificada ou associada ao usuário." },
        { status: 400 }
      );
    }

    const team = await prisma.team.findUnique({
      where: { id: targetTeamId },
      select: {
        ...TEAM_PUBLIC_SELECT,
        boxInvestments: {
          orderBy: { createdAt: "desc" },
          take: 30,
        },
      },
    });

    if (!team) {
      return NextResponse.json(
        { error: "Escuderia não encontrada." },
        { status: 404 }
      );
    }

    const isAdmin = user.role === "ADMIN";
    const isOwner = team.ownerId === user.id;
    const isTeamDriver = user.driver?.teamId === team.id;

    if (!isAdmin && !isOwner && !isTeamDriver) {
      return NextResponse.json(
        { error: "Acesso não autorizado aos dados de boxes desta escuderia." },
        { status: 403 }
      );
    }

    const mechanicsLevel = team.mechanicsLevel ?? 1;
    const teamLevel = team.teamLevel ?? 1;
    const mechanicsUpgradeCost = getMechanicsUpgradeCost(mechanicsLevel);
    const teamUpgradeCost = getTeamUpgradeCost(teamLevel);

    return NextResponse.json({
      team: {
        id: team.id,
        name: team.name,
        shortName: team.shortName,
        primaryColor: team.primaryColor,
        secondaryColor: team.secondaryColor,
        budget: team.budget,
        mechanicsLevel,
        teamLevel,
      },
      mechanics: {
        currentLevel: mechanicsLevel,
        maxLevel: MAX_MECHANICS_LEVEL,
        currentInfo: MECHANICS_LEVEL_CONFIG[mechanicsLevel] ?? null,
        nextInfo: MECHANICS_LEVEL_CONFIG[mechanicsLevel + 1] ?? null,
        upgradeCost: mechanicsUpgradeCost,
        canAfford: team.budget >= mechanicsUpgradeCost,
        isMaxLevel: mechanicsLevel >= MAX_MECHANICS_LEVEL,
      },
      teamStructure: {
        currentLevel: teamLevel,
        maxLevel: MAX_TEAM_LEVEL,
        currentInfo: TEAM_LEVEL_CONFIG[teamLevel] ?? null,
        nextInfo: TEAM_LEVEL_CONFIG[teamLevel + 1] ?? null,
        upgradeCost: teamUpgradeCost,
        canAfford: team.budget >= teamUpgradeCost,
        isMaxLevel: teamLevel >= MAX_TEAM_LEVEL,
        hasUnlockedLapTimeEstimate: canAccessLapTimeEstimate(teamLevel),
      },
      canInvest: isOwner || isAdmin,
      isDriver: isTeamDriver && !isOwner && !isAdmin,
      investments: team.boxInvestments.map((inv) => ({
        id: inv.id,
        category: inv.category,
        previousLevel: inv.previousLevel,
        newLevel: inv.newLevel,
        cost: inv.cost,
        benefit: inv.benefit,
        notes: inv.notes,
        createdAt: inv.createdAt.toISOString(),
      })),
    });
  } catch (error: any) {
    console.error("Erro na rota GET /api/garage/boxes:", error);
    return NextResponse.json(
      { error: "Erro interno ao consultar dados de boxes da equipe." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const body = await req.json();
    const { teamId, category } = body;

    if (!teamId || !category) {
      return NextResponse.json(
        { error: "Parâmetros 'teamId' e 'category' são obrigatórios." },
        { status: 400 }
      );
    }

    if (category !== "MECHANICS" && category !== "TEAM_STRUCTURE") {
      return NextResponse.json(
        {
          error:
            "Categoria de investimento inválida. Use 'MECHANICS' ou 'TEAM_STRUCTURE'.",
        },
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

    const isAdmin = user.role === "ADMIN";
    const isOwner = team.ownerId === user.id;

    // Regra Obrigatória de Permissão: Apenas o proprietário ou administrador pode investir
    if (!isOwner && !isAdmin) {
      return NextResponse.json(
        {
          error:
            "Acesso negado. Pilotos e terceiros possuem apenas permissão de consulta. Apenas o proprietário da escuderia pode realizar investimentos nos boxes.",
        },
        { status: 403 }
      );
    }

    if (team.status !== "APPROVED") {
      return NextResponse.json(
        {
          error:
            "Investimentos de boxes permitidos apenas para escuderias com status APROVADO.",
        },
        { status: 400 }
      );
    }

    if (category === "MECHANICS") {
      const currentLevel = team.mechanicsLevel ?? 1;
      if (currentLevel >= MAX_MECHANICS_LEVEL) {
        return NextResponse.json(
          {
            error: `A equipe de mecânicos já atingiu o nível máximo (${MAX_MECHANICS_LEVEL}).`,
          },
          { status: 400 }
        );
      }

      const nextLevel = currentLevel + 1;
      const cost = getMechanicsUpgradeCost(currentLevel);
      const nextConfig = MECHANICS_LEVEL_CONFIG[nextLevel];

      if (cost <= 0 || !nextConfig) {
        return NextResponse.json(
          { error: "Configuração de nível de mecânicos inválida." },
          { status: 400 }
        );
      }

      if (team.budget < cost) {
        return NextResponse.json(
          {
            error: `Orçamento insuficiente na escuderia. Custo do Nível ${nextLevel}: $ ${cost.toLocaleString(
              "pt-BR"
            )} (Saldo atual: $ ${team.budget.toLocaleString("pt-BR")}).`,
          },
          { status: 400 }
        );
      }

      const [updatedTeam, investment] = await prisma.$transaction([
        prisma.team.update({
          where: { id: team.id },
          data: {
            budget: team.budget - cost,
            mechanicsLevel: nextLevel,
          },
        }),
        prisma.boxInvestment.create({
          data: {
            teamId: team.id,
            category: "MECHANICS",
            previousLevel: currentLevel,
            newLevel: nextLevel,
            cost,
            benefit: `${nextConfig.title}: ${nextConfig.benefit}`,
            notes: `Evolução de Mecânicos para Nível ${nextLevel} (-$ ${cost.toLocaleString(
              "pt-BR"
            )})`,
          },
        }),
        prisma.auditLog.create({
          data: {
            adminId: user.id,
            actionType: "BOX_UPGRADE",
            targetEntity: "Team",
            targetId: team.id,
            summary: `Escuderia ${team.name} evoluiu Mecânicos: Nível ${currentLevel} -> ${nextLevel}. Custo: $ ${cost.toLocaleString(
              "pt-BR"
            )}.`,
            previousState: `mechanicsLevel: ${currentLevel}`,
            newState: `mechanicsLevel: ${nextLevel}`,
            reason: "Investimento do proprietário na equipe de boxes.",
          },
        }),
      ]);

      invalidateCacheTags(["teams", "sync", "user"]);

      return NextResponse.json({
        success: true,
        category: "MECHANICS",
        previousLevel: currentLevel,
        newLevel: nextLevel,
        cost,
        newBudget: updatedTeam.budget,
        benefit: investment.benefit,
        message: `Mecânicos evoluídos para o Nível ${nextLevel}! Tempo estimado de parada reduzido para ~${nextConfig.totalTimeSeconds}s.`,
      });
    } else {
      // TEAM_STRUCTURE
      const currentLevel = team.teamLevel ?? 1;
      if (currentLevel >= MAX_TEAM_LEVEL) {
        return NextResponse.json(
          {
            error: `A estrutura da escuderia já atingiu o nível máximo (${MAX_TEAM_LEVEL}).`,
          },
          { status: 400 }
        );
      }

      const nextLevel = currentLevel + 1;
      const cost = getTeamUpgradeCost(currentLevel);
      const nextConfig = TEAM_LEVEL_CONFIG[nextLevel];

      if (cost <= 0 || !nextConfig) {
        return NextResponse.json(
          { error: "Configuração de nível de equipe inválida." },
          { status: 400 }
        );
      }

      if (team.budget < cost) {
        return NextResponse.json(
          {
            error: `Orçamento insuficiente na escuderia. Custo do Nível ${nextLevel}: $ ${cost.toLocaleString(
              "pt-BR"
            )} (Saldo atual: $ ${team.budget.toLocaleString("pt-BR")}).`,
          },
          { status: 400 }
        );
      }

      const [updatedTeam, investment] = await prisma.$transaction([
        prisma.team.update({
          where: { id: team.id },
          data: {
            budget: team.budget - cost,
            teamLevel: nextLevel,
          },
        }),
        prisma.boxInvestment.create({
          data: {
            teamId: team.id,
            category: "TEAM_STRUCTURE",
            previousLevel: currentLevel,
            newLevel: nextLevel,
            cost,
            benefit: `${nextConfig.title}: ${nextConfig.benefit}`,
            notes: `Evolução da Estrutura da Equipe para Nível ${nextLevel} (-$ ${cost.toLocaleString(
              "pt-BR"
            )})`,
          },
        }),
        prisma.auditLog.create({
          data: {
            adminId: user.id,
            actionType: "TEAM_STRUCTURE_UPGRADE",
            targetEntity: "Team",
            targetId: team.id,
            summary: `Escuderia ${team.name} evoluiu Estrutura da Equipe: Nível ${currentLevel} -> ${nextLevel}. Custo: $ ${cost.toLocaleString(
              "pt-BR"
            )}.`,
            previousState: `teamLevel: ${currentLevel}`,
            newState: `teamLevel: ${nextLevel}`,
            reason: "Investimento do proprietário na estrutura operacional da escuderia.",
          },
        }),
      ]);

      invalidateCacheTags(["teams", "sync", "user"]);

      const unlockedLapTime = canAccessLapTimeEstimate(nextLevel);

      return NextResponse.json({
        success: true,
        category: "TEAM_STRUCTURE",
        previousLevel: currentLevel,
        newLevel: nextLevel,
        cost,
        newBudget: updatedTeam.budget,
        benefit: investment.benefit,
        unlockedLapTime,
        message: `Estrutura da equipe evoluída para o Nível ${nextLevel}! ${
          nextLevel === 5
            ? "Central de Engenharia Estratégica ativada: Estimativa de Tempo Médio de Volta desbloqueada!"
            : nextConfig.title
        }`,
      });
    }
  } catch (error: any) {
    console.error("Erro na rota POST /api/garage/boxes:", error);
    return NextResponse.json(
      { error: "Erro interno ao processar investimento de boxes." },
      { status: 500 }
    );
  }
}

