import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUser, getStaffUser, isAdminAuthenticated } from "@/lib/session";
import {
  classifyStrategy,
  generateCircuitRecommendations,
} from "@/engine/strategy-recommender";
import { SimCircuit, TireCompound, WeatherCondition } from "@/engine/types";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const [race, activeUser] = await Promise.all([
      prisma.race.findUnique({
        where: { id: params.id },
        select: {
          id: true,
          name: true,
          status: true,
          weather: true,
          circuit: true,
        },
      }),
      getActiveUser(),
    ]);
    const staff = await getStaffUser(activeUser);

    if (!race) {
      return NextResponse.json(
        { error: "Corrida não encontrada." },
        { status: 404 }
      );
    }

    const isAdmin = !!staff;
    const isOwner = !!activeUser?.ownedTeam;
    const isTitularDriver =
      !!activeUser?.driver?.isTitular && !!activeUser?.driver?.team;

    if (!isAdmin && !isOwner && !isTitularDriver) {
      return NextResponse.json(
        {
          error:
            "Acesso restrito. Apenas o proprietário ou piloto titular da escuderia pode acessar o painel de estratégia da sua equipe.",
        },
        { status: 403 }
      );
    }

    // Identifica exclusivamente a equipe da qual o usuário é dono ou piloto titular
    let userTeamId: string | null = null;
    let userTeamInfo: {
      id: string;
      name: string;
      shortName: string;
      primaryColor: string;
    } | null = null;

    if (activeUser?.ownedTeam) {
      userTeamId = activeUser.ownedTeam.id;
      userTeamInfo = {
        id: activeUser.ownedTeam.id,
        name: activeUser.ownedTeam.name,
        shortName: activeUser.ownedTeam.shortName,
        primaryColor: activeUser.ownedTeam.primaryColor,
      };
    } else if (isTitularDriver && activeUser?.driver?.team) {
      userTeamId = activeUser.driver.team.id;
      userTeamInfo = {
        id: activeUser.driver.team.id,
        name: activeUser.driver.team.name,
        shortName: activeUser.driver.team.shortName,
        primaryColor: activeUser.driver.team.primaryColor,
      };
    }

    const simCircuit: SimCircuit = {
      id: race.circuit.id,
      name: race.circuit.name,
      country: race.circuit.country,
      lengthKm: race.circuit.lengthKm,
      laps: race.circuit.laps,
      corners: race.circuit.corners,
      baseLapTimeMs: race.circuit.baseLapTimeMs,
      straightRatio: race.circuit.straightRatio,
      overtakingDifficulty: race.circuit.overtakingDifficulty,
      tireWearRate: race.circuit.tireWearRate,
      weightAero: race.circuit.weightAero,
      weightEngine: race.circuit.weightEngine,
      weightTires: race.circuit.weightTires,
      weightChassis: race.circuit.weightChassis,
    };

    // Reutiliza mechanicsLevel e teamLevel já carregados em getActiveUser()
    const userTeamObj =
      activeUser?.ownedTeam ?? activeUser?.driver?.team ?? null;
    const mechanicsLevel = userTeamObj?.mechanicsLevel ?? 1;
    const teamLevel = userTeamObj?.teamLevel ?? 1;

    const recommendations = generateCircuitRecommendations(
      simCircuit,
      (race.weather as WeatherCondition) || "DRY",
      mechanicsLevel,
      teamLevel
    );

    // Regra Obrigatória (Seção 3): Escuderias com nível < 5 NÃO recebem estimativa de tempo médio por volta
    if (teamLevel < 5) {
      recommendations.hasUnlockedLapTimeEstimate = false;
      recommendations.recommended.estimatedAvgLapTimeMs = null;
      recommendations.recommended.formattedAvgLapTime = null;
      recommendations.conservative.estimatedAvgLapTimeMs = null;
      recommendations.conservative.formattedAvgLapTime = null;
      recommendations.aggressive.estimatedAvgLapTimeMs = null;
      recommendations.aggressive.formattedAvgLapTime = null;
    }

    // Filtra estratégias diretamente no banco (SQL) para proteger sigilo e reduzir tráfego
    const [allStrategies, approvedTeams] = await Promise.all([
      prisma.raceStrategy.findMany({
        where: isAdmin
          ? { raceId: race.id }
          : { raceId: race.id, teamId: userTeamId ?? "__none__" },
        include: {
          team: {
            select: {
              id: true,
              name: true,
              shortName: true,
              primaryColor: true,
            },
          },
        },
      }),
      isAdmin
        ? prisma.team.findMany({
            where: { status: "APPROVED" },
            select: {
              id: true,
              name: true,
              shortName: true,
              primaryColor: true,
            },
            orderBy: { name: "asc" },
          })
        : Promise.resolve([]),
    ]);

    const parsedStrategies = allStrategies.map((st) => ({
      id: st.id,
      teamId: st.teamId,
      teamName: st.team.name,
      teamShortName: st.team.shortName,
      teamColor: st.team.primaryColor,
      pitStopsCount: st.pitStopsCount,
      stintCompounds: JSON.parse(st.stintCompoundsJson) as TireCompound[],
      plannedPitLaps: JSON.parse(st.plannedPitLapsJson) as number[],
      riskLevel: st.riskLevel,
      updatedAt: st.updatedAt,
    }));

    // Estratégia da equipe do usuário atual (se houver)
    const currentTeamStrategy = userTeamId
      ? parsedStrategies.find((s) => s.teamId === userTeamId) ?? null
      : null;

    // Modificação é restrita ao dono da escuderia e administradores (pilotos titulares têm somente visualização)
    const isRaceOpen =
      race.status === "SCHEDULED" || race.status === "QUALIFYING_READY";
    const canEdit = isRaceOpen && (isAdmin || isOwner);

    // Proteção de sigilo estratégico: usuários comuns não acessam estratégias de outras equipes
    const visibleStrategies = parsedStrategies;

    return NextResponse.json({
      race: {
        id: race.id,
        name: race.name,
        status: race.status,
        weather: race.weather,
        laps: race.circuit.laps,
        circuitName: race.circuit.name,
        lengthKm: race.circuit.lengthKm,
        tireWearRate: race.circuit.tireWearRate,
      },
      recommendations,
      userTeam: userTeamInfo,
      currentStrategy: currentTeamStrategy,
      allStrategies: visibleStrategies,
      approvedTeams,
      canEdit,
      isAdmin,
      userRole: isAdmin ? "ADMIN" : isOwner ? "OWNER" : "TITULAR_DRIVER",
    });
  } catch (error: any) {
    console.error("Erro na rota GET /api/races/[id]/strategy:", error);
    return NextResponse.json(
      { error: "Falha ao carregar informações de estratégia da corrida." },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const race = await prisma.race.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        status: true,
        weather: true,
        circuit: true,
      },
    });

    if (!race) {
      return NextResponse.json(
        { error: "Corrida não encontrada." },
        { status: 404 }
      );
    }

    if (race.status === "COMPLETED" || race.status === "HOMOLOGATED") {
      return NextResponse.json(
        {
          error:
            "A estratégia não pode ser alterada pois a corrida já foi realizada.",
        },
        { status: 400 }
      );
    }

    const body = await req.json();
    const { teamId, pitStopsCount, stintCompounds, plannedPitLaps } = body;

    if (!teamId) {
      return NextResponse.json(
        { error: "Escuderia não especificada." },
        { status: 400 }
      );
    }

    const activeUser = await getActiveUser();
    const staff = await getStaffUser(activeUser);

    const isAdmin = !!staff;
    const isOwner = activeUser?.ownedTeam?.id === teamId;

    if (!isAdmin && !isOwner) {
      return NextResponse.json(
        {
          error:
            "Acesso negado. Pilotos titulares possuem permissão apenas para visualização. A edição da estratégia é exclusiva do proprietário da escuderia.",
        },
        { status: 403 }
      );
    }

    // Validação das paradas
    if (![1, 2, 3, 4].includes(pitStopsCount)) {
      return NextResponse.json(
        { error: "Número de paradas deve ser entre 1 e 4." },
        { status: 400 }
      );
    }

    // Validação da sequência de compostos
    const expectedStints = pitStopsCount + 1;
    if (
      !Array.isArray(stintCompounds) ||
      stintCompounds.length !== expectedStints
    ) {
      return NextResponse.json(
        {
          error: `A estratégia de ${pitStopsCount} paradas requer a definição de exatamente ${expectedStints} compostos (1 para cada trecho/stint).`,
        },
        { status: 400 }
      );
    }

    const validCompounds: TireCompound[] = ["SOFT", "MEDIUM", "HARD", "WET"];
    for (const c of stintCompounds) {
      if (!validCompounds.includes(c)) {
        return NextResponse.json(
          { error: `Composto inválido selecionado: ${c}` },
          { status: 400 }
        );
      }
    }

    // Validação das janelas de voltas
    if (
      !Array.isArray(plannedPitLaps) ||
      plannedPitLaps.length !== pitStopsCount
    ) {
      return NextResponse.json(
        {
          error: `Deve ser definida exatamente uma volta planejada para cada uma das ${pitStopsCount} paradas.`,
        },
        { status: 400 }
      );
    }

    const totalLaps = race.circuit.laps;
    let prevLap = 0;
    for (let i = 0; i < plannedPitLaps.length; i++) {
      const pitLap = Number(plannedPitLaps[i]);
      if (isNaN(pitLap) || pitLap <= 1 || pitLap >= totalLaps) {
        return NextResponse.json(
          {
            error: `Volta da parada #${i + 1} (${pitLap}) inválida. Deve estar entre a volta 2 e a volta ${totalLaps - 1}.`,
          },
          { status: 400 }
        );
      }

      if (pitLap <= prevLap) {
        return NextResponse.json(
          {
            error: `As voltas de pit stop devem estar em ordem cronológica crescente (Parada #${i + 1} deve ocorrer após a #${i}).`,
          },
          { status: 400 }
        );
      }

      if (pitLap - prevLap < 2) {
        return NextResponse.json(
          {
            error: `Intervalo insuficiente entre paradas. Deve haver pelo menos 2 voltas entre cada parada nos boxes.`,
          },
          { status: 400 }
        );
      }

      prevLap = pitLap;
    }

    // Classificação da estratégia
    const simCircuit: SimCircuit = {
      id: race.circuit.id,
      name: race.circuit.name,
      country: race.circuit.country,
      lengthKm: race.circuit.lengthKm,
      laps: race.circuit.laps,
      corners: race.circuit.corners,
      baseLapTimeMs: race.circuit.baseLapTimeMs,
      straightRatio: race.circuit.straightRatio,
      overtakingDifficulty: race.circuit.overtakingDifficulty,
      tireWearRate: race.circuit.tireWearRate,
      weightAero: race.circuit.weightAero,
      weightEngine: race.circuit.weightEngine,
      weightTires: race.circuit.weightTires,
      weightChassis: race.circuit.weightChassis,
    };

    const classification = classifyStrategy(
      simCircuit,
      pitStopsCount as 1 | 2 | 3 | 4,
      stintCompounds,
      plannedPitLaps,
      (race.weather as WeatherCondition) || "DRY"
    );

    // Salva ou atualiza a estratégia no banco de dados
    const saved = await prisma.raceStrategy.upsert({
      where: {
        raceId_teamId: {
          raceId: race.id,
          teamId,
        },
      },
      create: {
        raceId: race.id,
        teamId,
        pitStopsCount,
        stintCompoundsJson: JSON.stringify(stintCompounds),
        plannedPitLapsJson: JSON.stringify(plannedPitLaps),
        riskLevel: classification.riskLevel,
      },
      update: {
        pitStopsCount,
        stintCompoundsJson: JSON.stringify(stintCompounds),
        plannedPitLapsJson: JSON.stringify(plannedPitLaps),
        riskLevel: classification.riskLevel,
      },
    });

    return NextResponse.json({
      success: true,
      message: "Estratégia de pneus e pit stops registrada com sucesso!",
      strategy: {
        id: saved.id,
        teamId: saved.teamId,
        pitStopsCount: saved.pitStopsCount,
        stintCompounds,
        plannedPitLaps,
        riskLevel: saved.riskLevel,
        updatedAt: saved.updatedAt,
      },
      warnings: classification.warnings,
    });
  } catch (error: any) {
    console.error("Erro na rota POST /api/races/[id]/strategy:", error);
    return NextResponse.json(
      { error: "Falha ao registrar a estratégia de pneus." },
      { status: 500 }
    );
  }
}

