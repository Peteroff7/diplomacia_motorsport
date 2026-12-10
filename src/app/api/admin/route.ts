import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStaffUser } from "@/lib/session";
import { serverEnv } from "@/config/env";
import {
  applyRacePenalty,
  executeRaceSimulation,
  homologateRaceResults,
  prepareRaceQualifying,
  addEligibleDriversToQualifyingGrid,
  removeDriverFromQualifyingGrid,
  getRaceGridDetails,
  revertRaceHomologation,
  rescheduleRace,
  suspendRace,
} from "@/lib/race-service";
import { recalculateSeasonStandings } from "@/lib/standings";
import {
  getSponsors,
  saveSponsors,
  SponsorBanner,
  SponsorSlot,
  SPONSOR_SLOT_LABELS,
} from "@/lib/sponsors";
import { invalidateAllServerCache, invalidateCacheTags } from "@/lib/server-cache";
import { getCircuitLayout } from "@/lib/circuit-layouts";
import { parseBrazilDatetimeLocal } from "@/lib/timezone";

const ADMIN_ONLY_ACTIONS = [
  "AUTHORIZE_TEAM_REQUEST",
  "CONFIRM_TEAM_PAYMENT",
  "REJECT_TEAM_REQUEST",
  "TOGGLE_SINGLE_DRIVER_EXCEPTION",
  "TRANSFER_TEAM_OWNER",
  "DELETE_TEAM",
  "TOGGLE_SEASON_CONFIG",
  "ADJUST_TEAM_BUDGET",
  "ADJUST_DRIVER_POINTS",
  "SET_USER_ROLE",
  "CREATE_EDITOR_ACCOUNT",
  "RESET_USER_PASSWORD",
  "REVERT_HOMOLOGATION",
  "RESCHEDULE_RACE",
  "UPDATE_RACE",
  "UPDATE_RACE_CONFIG",
  "CREATE_RACE",
  "DELETE_RACE",
  "RESET_CHAMPIONSHIP_STANDINGS",
  "ADD_DRIVERS_TO_GRID",
  "REMOVE_DRIVER_FROM_GRID",
  "GET_RACE_GRID",
  "TOGGLE_DRIVER_TITULAR",
  "RESET_RACE_PRACTICE",
];

export async function POST(req: NextRequest) {
  try {
    const staff = await getStaffUser();
    if (!staff) {
      return NextResponse.json(
        {
          error:
            "Acesso negado. Faça login como Administrador ou Editor na rota /admin.",
        },
        { status: 401 }
      );
    }

    const adminId = staff.id;
    const body = await req.json();
    const { action } = body;

    if (ADMIN_ONLY_ACTIONS.includes(action) && staff.role !== "ADMIN") {
      return NextResponse.json(
        {
          error:
            "Acesso restrito: A rule de Editor não possui permissão para gerenciar equipes, ajustar dinheiro/XP ou alterar regulamento.",
        },
        { status: 403 }
      );
    }

    // 0. GERENCIAMENTO DE CARGOS (EDITOR vs PLAYER) — Exclusivo do ADMIN
    if (action === "SET_USER_ROLE") {
      const { userId, role } = body;
      if (!userId || (role !== "EDITOR" && role !== "PLAYER")) {
        return NextResponse.json(
          { error: "Informe um usuário e cargo válido (EDITOR ou PLAYER)." },
          { status: 400 }
        );
      }

      const targetUser = await prisma.user.findUnique({ where: { id: userId } });
      if (!targetUser || targetUser.role === "ADMIN") {
        return NextResponse.json(
          { error: "Usuário inválido para alteração de rule." },
          { status: 400 }
        );
      }

      const prevRole = targetUser.role;
      const updatedUser = await prisma.user.update({
        where: { id: userId },
        data: { role },
      });

      await prisma.auditLog.create({
        data: {
          adminId,
          actionType: "USER_ROLE_UPDATED",
          targetEntity: "User",
          targetId: targetUser.id,
          summary: `Cargo (rule) de '${targetUser.name}' alterado: ${prevRole} → ${role}.`,
          previousState: JSON.stringify({ role: prevRole }),
          newState: JSON.stringify({ role }),
          reason: "Atribuição administrativa de permissão de Editor.",
        },
      });

      return NextResponse.json({
        success: true,
        user: { id: updatedUser.id, name: updatedUser.name, role: updatedUser.role },
      });
    }

    // 0.1. RECUPERAÇÃO E REDEFINIÇÃO DE SENHAS DE USUÁRIOS — Exclusivo do ADMIN
    if (action === "RESET_USER_PASSWORD") {
      const { userId, newPassword, reason } = body;
      if (!userId) {
        return NextResponse.json(
          { error: "Informe o ID do usuário para redefinição de senha." },
          { status: 400 }
        );
      }

      const cleanPassword = String(newPassword || "").trim();
      if (cleanPassword.length < 4) {
        return NextResponse.json(
          { error: "A nova senha deve possuir pelo menos 4 caracteres." },
          { status: 400 }
        );
      }

      const targetUser = await prisma.user.findUnique({
        where: { id: String(userId) },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          passwordHash: true,
        },
      });

      if (!targetUser) {
        return NextResponse.json(
          { error: "Usuário não encontrado no banco de dados." },
          { status: 404 }
        );
      }

      if (targetUser.role === "ADMIN") {
        return NextResponse.json(
          {
            error:
              "A senha do administrador geral é protegida por variáveis de ambiente do servidor e não pode ser alterada aqui.",
          },
          { status: 403 }
        );
      }

      const updatedUser = await prisma.user.update({
        where: { id: targetUser.id },
        data: { passwordHash: cleanPassword },
      });

      await prisma.auditLog.create({
        data: {
          adminId,
          actionType: "USER_PASSWORD_RESET",
          targetEntity: "User",
          targetId: targetUser.id,
          summary: `Senha do jogador '${targetUser.name}' (${targetUser.email}) redefinida pelo Administrador.`,
          reason: reason ? String(reason).trim() : "Recuperação de senha solicitada pelo usuário.",
          previousState: JSON.stringify({ hasPassword: Boolean(targetUser.passwordHash) }),
          newState: JSON.stringify({ passwordUpdated: true }),
        },
      });

      invalidateAllServerCache();

      return NextResponse.json({
        success: true,
        message: `Senha de ${targetUser.name} redefinida com sucesso.`,
        user: {
          id: updatedUser.id,
          name: updatedUser.name,
          email: updatedUser.email,
        },
        newPassword: cleanPassword,
      });
    }

    if (action === "CREATE_EDITOR_ACCOUNT") {
      const { name, login, password } = body;
      if (!name || !login || !password || String(password).length < 4) {
        return NextResponse.json(
          {
            error:
              "Informe nome, login de acesso e uma senha de no mínimo 4 caracteres para o Editor.",
          },
          { status: 400 }
        );
      }

      const normalizedLogin = String(login).toLowerCase().trim();
      if (normalizedLogin === serverEnv.adminEmail) {
        return NextResponse.json(
          { error: "Este login é reservado ao Administrador Geral." },
          { status: 400 }
        );
      }

      const existing = await prisma.user.findUnique({
        where: { email: normalizedLogin },
      });

      let editorUser;
      if (existing) {
        editorUser = await prisma.user.update({
          where: { id: existing.id },
          data: {
            name: String(name).trim(),
            passwordHash: String(password),
            role: "EDITOR",
          },
        });
      } else {
        editorUser = await prisma.user.create({
          data: {
            name: String(name).trim(),
            email: normalizedLogin,
            passwordHash: String(password),
            role: "EDITOR",
          },
        });
      }

      await prisma.auditLog.create({
        data: {
          adminId,
          actionType: "EDITOR_ACCOUNT_CONFIGURED",
          targetEntity: "User",
          targetId: editorUser.id,
          summary: `Conta de Editor '${editorUser.name}' configurada e habilitada com a rule EDITOR.`,
          reason: "Criação/atualização de credencial de Editor pelo Administrador.",
        },
      });

      return NextResponse.json({
        success: true,
        user: { id: editorUser.id, name: editorUser.name, role: editorUser.role },
      });
    }

    // 1. GERENCIAMENTO DE SOLICITAÇÕES DE ESCUDERIAS (Melhoria 1)
    if (action === "AUTHORIZE_TEAM_REQUEST") {
      const { teamId } = body;
      const team = await prisma.team.findUnique({
        where: { id: teamId },
        include: { owner: true },
      });
      if (!team) {
        return NextResponse.json(
          { error: "Solicitação de escuderia não encontrada." },
          { status: 404 }
        );
      }

      const prevStatus = team.status;
      const updated = await prisma.team.update({
        where: { id: teamId },
        data: {
          status: "AWAITING_PAYMENT",
          approvedAt: new Date(),
          rejectionReason: null,
        },
      });

      await prisma.auditLog.create({
        data: {
          adminId,
          actionType: "TEAM_APPROVED",
          targetEntity: "Team",
          targetId: team.id,
          summary: `Solicitação da escuderia '${team.name}' (${team.shortName}) autorizada. Estado alterado para 'Aguardando pagamento'.`,
          previousState: JSON.stringify({ status: prevStatus }),
          newState: JSON.stringify({ status: "AWAITING_PAYMENT" }),
          reason: `Autorização administrativa para ${team.owner.name} realizar pagamento no Diplomacia.`,
        },
      });

      return NextResponse.json({ success: true, team: updated });
    }

    if (action === "CONFIRM_TEAM_PAYMENT") {
      const { teamId } = body;
      const team = await prisma.team.findUnique({
        where: { id: teamId },
        include: {
          owner: { include: { driver: true } },
          cars: true,
        },
      });
      if (!team) {
        return NextResponse.json(
          { error: "Solicitação de escuderia não encontrada." },
          { status: 404 }
        );
      }

      if (team.status !== "AWAITING_PAYMENT") {
        return NextResponse.json(
          {
            error:
              "A solicitação precisa estar no estado 'Aguardando pagamento' antes da confirmação.",
          },
          { status: 400 }
        );
      }

      const activeSeason = await prisma.season.findFirst({
        where: { status: "ACTIVE" },
      });
      if (!activeSeason) {
        return NextResponse.json(
          { error: "Nenhuma temporada ativa encontrada." },
          { status: 400 }
        );
      }

      const approvedCount = await prisma.team.count({
        where: { status: "APPROVED" },
      });
      if (approvedCount >= activeSeason.maxTeams) {
        return NextResponse.json(
          {
            error: `Todas as ${activeSeason.maxTeams} vagas do grid já estão preenchidas.`,
          },
          { status: 400 }
        );
      }

      const prevStatus = team.status;
      const updated = await prisma.team.update({
        where: { id: team.id },
        data: {
          status: "APPROVED",
          paymentConfirmedAt: new Date(),
          rejectionReason: null,
        },
      });

      // Cria oficialmente o carro da escuderia se ainda não existir
      if (team.cars.length === 0) {
        await prisma.car.create({
          data: {
            teamId: team.id,
            seasonId: activeSeason.id,
            modelName: team.requestedCarModel || `${team.shortName}-26`,
            aerodynamics: 60,
            engine: 60,
            tires: 60,
            chassis: 60,
            overall: 60,
            seasonDevPoints: 0,
          },
        });
      }

      // Se o proprietário solicitou ser piloto titular #1 e possui perfil de piloto
      if (team.requestedJoinAsDriver && team.owner.driver) {
        await prisma.driver.update({
          where: { id: team.owner.driver.id },
          data: {
            teamId: team.id,
            isTitular: true,
          },
        });
      }

      await recalculateSeasonStandings(activeSeason.id);

      await prisma.auditLog.create({
        data: {
          adminId,
          actionType: "TEAM_PAYMENT_CONFIRMED",
          targetEntity: "Team",
          targetId: team.id,
          summary: `Pagamento manual confirmado ($ ${activeSeason.teamCreationCost.toLocaleString(
            "pt-BR"
          )})! Escuderia '${team.name}' (${team.shortName}) oficialmente Aprovada e liberada no grid.`,
          previousState: JSON.stringify({ status: prevStatus }),
          newState: JSON.stringify({
            status: "APPROVED",
            paymentConfirmedAt: updated.paymentConfirmedAt,
          }),
          reason:
            "Confirmação administrativa de pagamento realizado manualmente no jogo Diplomacia.",
        },
      });

      return NextResponse.json({ success: true, team: updated });
    }

    if (action === "REJECT_TEAM_REQUEST") {
      const { teamId, reason } = body;
      if (!reason || String(reason).trim().length < 4) {
        return NextResponse.json(
          {
            error:
              "Informe a justificativa de rejeição da solicitação para registro histórico.",
          },
          { status: 400 }
        );
      }

      const team = await prisma.team.findUnique({ where: { id: teamId } });
      if (!team) {
        return NextResponse.json(
          { error: "Solicitação não encontrada." },
          { status: 404 }
        );
      }

      const prevStatus = team.status;
      const updated = await prisma.team.update({
        where: { id: team.id },
        data: {
          status: "REJECTED",
          rejectionReason: String(reason).trim(),
        },
      });

      await prisma.auditLog.create({
        data: {
          adminId,
          actionType: "TEAM_REJECTED",
          targetEntity: "Team",
          targetId: team.id,
          summary: `Solicitação da escuderia '${team.name}' (${team.shortName}) REJEITADA.`,
          previousState: JSON.stringify({ status: prevStatus }),
          newState: JSON.stringify({
            status: "REJECTED",
            rejectionReason: updated.rejectionReason,
          }),
          reason: String(reason).trim(),
        },
      });

      return NextResponse.json({ success: true, team: updated });
    }

    if (action === "TOGGLE_SINGLE_DRIVER_EXCEPTION") {
      const { teamId, allowException } = body;
      const team = await prisma.team.findUnique({ where: { id: teamId } });
      if (!team) {
        return NextResponse.json(
          { error: "Escuderia não encontrada." },
          { status: 404 }
        );
      }

      const updated = await prisma.team.update({
        where: { id: teamId },
        data: { allowSingleDriverException: Boolean(allowException) },
      });

      await prisma.auditLog.create({
        data: {
          adminId,
          actionType: "TEAM_STATUS",
          targetEntity: "Team",
          targetId: team.id,
          summary: `Exceção administrativa de piloto único para '${team.name}': ${
            updated.allowSingleDriverException ? "ATIVADA" : "DESATIVADA"
          }.`,
          reason: "Deliberação administrativa sobre requisito de 2 pilotos titulares.",
        },
      });

      return NextResponse.json({ success: true, team: updated });
    }

    if (action === "TRANSFER_TEAM_OWNER") {
      const { teamId, newOwnerId } = body;
      if (!teamId || !newOwnerId) {
        return NextResponse.json(
          { error: "Informe a escuderia e o novo dono." },
          { status: 400 }
        );
      }

      const [team, newOwner] = await Promise.all([
        prisma.team.findUnique({
          where: { id: teamId },
          include: { owner: { select: { id: true, name: true, email: true } } },
        }),
        prisma.user.findUnique({
          where: { id: newOwnerId },
          include: { ownedTeam: { select: { id: true, name: true } } },
        }),
      ]);

      if (!team) {
        return NextResponse.json(
          { error: "Escuderia não encontrada." },
          { status: 404 }
        );
      }
      if (!newOwner) {
        return NextResponse.json(
          { error: "Usuário escolhido não encontrado." },
          { status: 404 }
        );
      }
      if (team.ownerId === newOwner.id) {
        return NextResponse.json(
          { error: "Este usuário já é o dono desta escuderia." },
          { status: 400 }
        );
      }
      if (newOwner.ownedTeam) {
        return NextResponse.json(
          {
            error: `Este usuário já é dono da escuderia '${newOwner.ownedTeam.name}'.`,
          },
          { status: 400 }
        );
      }

      const updated = await prisma.team.update({
        where: { id: team.id },
        data: { ownerId: newOwner.id },
      });

      await prisma.auditLog.create({
        data: {
          adminId,
          actionType: "TEAM_OWNER_TRANSFERRED",
          targetEntity: "Team",
          targetId: team.id,
          summary: `Propriedade da escuderia '${team.name}' transferida de ${team.owner.name} para ${newOwner.name}.`,
          previousState: JSON.stringify({
            ownerId: team.owner.id,
            ownerName: team.owner.name,
          }),
          newState: JSON.stringify({
            ownerId: newOwner.id,
            ownerName: newOwner.name,
          }),
          reason: "Transferência administrativa de propriedade da escuderia.",
        },
      });

      return NextResponse.json({ success: true, team: updated });
    }

    if (action === "DELETE_TEAM") {
      const { teamId } = body;
      const team = await prisma.team.findUnique({
        where: { id: teamId },
        include: { owner: true },
      });
      if (!team) {
        return NextResponse.json(
          { error: "Escuderia não encontrada." },
          { status: 404 }
        );
      }

      // Libera todos os pilotos vinculados à escuderia para que fiquem como Agentes Livres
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

      await prisma.auditLog.create({
        data: {
          adminId,
          actionType: "TEAM_DELETED",
          targetEntity: "Team",
          targetId: team.id,
          summary: `Escuderia '${team.name}' (${team.shortName}) de ${team.owner.name} foi permanentemente APAGADA.`,
          previousState: JSON.stringify({
            name: team.name,
            shortName: team.shortName,
            status: team.status,
            ownerName: team.owner.name,
          }),
          newState: null,
          reason: "Exclusão administrativa de escuderia.",
        },
      });

      return NextResponse.json({ success: true });
    }

    // 2. DIREÇÃO DE PROVA & SIMULAÇÃO
    if (action === "PREPARE_QUALY") {
      const { raceId, forceEarlier } = body;
      const qualy = await prepareRaceQualifying(raceId, adminId, {
        forceEarlier: Boolean(forceEarlier),
      });
      return NextResponse.json({ success: true, qualifying: qualy });
    }

    if (action === "GET_RACE_GRID") {
      const { raceId } = body;
      const data = await getRaceGridDetails(raceId);
      return NextResponse.json({ success: true, ...data });
    }

    if (action === "ADD_DRIVERS_TO_GRID") {
      const { raceId, specificDriverIds, driverId } = body;
      const driverIds = specificDriverIds || (driverId ? [driverId] : undefined);
      const result = await addEligibleDriversToQualifyingGrid(raceId, adminId, {
        specificDriverIds: driverIds,
      });
      return NextResponse.json({
        ...result,
      });
    }

    if (action === "REMOVE_DRIVER_FROM_GRID") {
      const { raceId, driverId, unsetTitular } = body;
      const result = await removeDriverFromQualifyingGrid(raceId, driverId, adminId, {
        unsetTitular: Boolean(unsetTitular),
      });
      return NextResponse.json({
        ...result,
      });
    }

    if (action === "TOGGLE_DRIVER_TITULAR") {
      const { driverId, isTitular } = body;
      const updated = await prisma.driver.update({
        where: { id: driverId },
        data: { isTitular: Boolean(isTitular) },
      });
      invalidateCacheTags(["teams", "drivers", "sync"]);
      return NextResponse.json({ success: true, driver: updated });
    }

    if (action === "SIMULATE_RACE") {
      const { raceId, forceEarlier } = body;
      const sim = await executeRaceSimulation(raceId, adminId, {
        forceEarlier: Boolean(forceEarlier),
      });
      return NextResponse.json({
        success: true,
        winner: sim.results[0]?.driverName,
      });
    }

    if (action === "HOMOLOGATE_RACE") {
      const { raceId } = body;
      await homologateRaceResults(raceId, adminId);
      return NextResponse.json({ success: true });
    }

    if (action === "REVERT_HOMOLOGATION") {
      const { raceId } = body;
      await revertRaceHomologation(raceId, adminId);
      return NextResponse.json({ success: true });
    }

    if (action === "RESET_RACE_PRACTICE") {
      const { raceId, driverId } = body;
      if (!raceId) {
        return NextResponse.json(
          { error: "Informe raceId." },
          { status: 400 }
        );
      }
      const deleted = await prisma.driverPracticeSession.deleteMany({
        where: {
          raceId,
          ...(driverId ? { driverId } : {}),
        },
      });
      await prisma.auditLog.create({
        data: {
          adminId,
          actionType: "RACE_CONFIG",
          targetEntity: "DriverPracticeSession",
          targetId: raceId,
          summary: `Reset de ${deleted.count} sessões de treino para a corrida ${raceId}${driverId ? ` (piloto: ${driverId})` : ""}.`,
          reason: "Reset manual de treinos livres pelo administrador.",
        },
      });
      invalidateCacheTags(["drivers", "teams", "user", "races"]);
      return NextResponse.json({ success: true, count: deleted.count });
    }

    if (action === "SUSPEND_RACE") {
      const { raceId, reason } = body;
      if (!reason || String(reason).trim().length < 5) {
        return NextResponse.json(
          {
            error:
              "Informe a justificativa técnica para o registro de auditoria.",
          },
          { status: 400 }
        );
      }
      await suspendRace(raceId, String(reason).trim(), adminId);
      return NextResponse.json({ success: true });
    }

    if (action === "APPLY_PENALTY") {
      const { raceId, driverId, penaltySeconds, disqualify, reason } = body;
      if (!reason || String(reason).trim().length < 4) {
        return NextResponse.json(
          {
            error:
              "É obrigatório registrar o motivo da punição/correção para a auditoria.",
          },
          { status: 400 }
        );
      }
      await applyRacePenalty({
        raceId,
        driverId,
        penaltySeconds: Number(penaltySeconds || 0),
        disqualify: Boolean(disqualify),
        reason: String(reason).trim(),
        adminId,
      });
      return NextResponse.json({ success: true });
    }

    if (action === "UPDATE_RACE_CONFIG") {
      const { raceId, weather, scheduledAt } = body;
      const race = await prisma.race.findUnique({ where: { id: raceId } });
      if (!race) {
        return NextResponse.json(
          { error: "Corrida não encontrada." },
          { status: 404 }
        );
      }
      if (race.status === "HOMOLOGATED") {
        return NextResponse.json(
          { error: "Corrida homologada não pode ter clima ou horário alterado." },
          { status: 400 }
        );
      }

      let parsedScheduledAt: Date | undefined = undefined;
      if (scheduledAt !== undefined && scheduledAt !== null && scheduledAt !== "") {
        parsedScheduledAt = parseBrazilDatetimeLocal(scheduledAt);
        if (!parsedScheduledAt) {
          return NextResponse.json(
            { error: "Data/horário agendado inválido." },
            { status: 400 }
          );
        }
      }

      await prisma.race.update({
        where: { id: raceId },
        data: {
          weather: weather || race.weather,
          scheduledAt: parsedScheduledAt || race.scheduledAt,
        },
      });

      invalidateCacheTags(["races", "sync", "circuits", "standings"]);
      return NextResponse.json({ success: true });
    }

    if (action === "TOGGLE_SEASON_CONFIG") {
      const {
        seasonId,
        registrationOpen,
        maxTeams,
        teamCreationCost,
        maxDevPointsPerTeam,
        maxAttrPointsPerDriver,
        regulationSummary,
      } = body;
      const updated = await prisma.season.update({
        where: { id: seasonId },
        data: {
          registrationOpen: Boolean(registrationOpen),
          maxTeams: Number(maxTeams || 10),
          teamCreationCost:
            teamCreationCost !== undefined
              ? Math.max(0, Number(teamCreationCost))
              : undefined,
          maxDevPointsPerTeam: Number(maxDevPointsPerTeam || 24),
          maxAttrPointsPerDriver: Number(maxAttrPointsPerDriver || 15),
          regulationSummary: String(regulationSummary || ""),
        },
      });

      await prisma.auditLog.create({
        data: {
          adminId,
          actionType: "SEASON_CONFIG",
          targetEntity: "Season",
          targetId: seasonId,
          summary: `Regulamento atualizado (Inscrições: ${
            updated.registrationOpen ? "Abertas" : "Fechadas"
          }, Vagas: ${
            updated.maxTeams
          }, Taxa Criação Escuderia: $ ${updated.teamCreationCost.toLocaleString(
            "pt-BR"
          )}).`,
          reason: "Atualização administrativa de regulamento, vagas e valor de criação de escuderia.",
        },
      });

      return NextResponse.json({ success: true, season: updated });
    }

    if (action === "RESET_CHAMPIONSHIP_STANDINGS") {
      let { seasonId } = body;
      if (!seasonId) {
        const activeSeason = await prisma.season.findFirst({
          where: { status: "ACTIVE" },
          orderBy: { number: "desc" },
          select: { id: true, name: true },
        });
        if (!activeSeason) {
          return NextResponse.json(
            { error: "Nenhuma temporada ativa encontrada para recalcular." },
            { status: 404 }
          );
        }
        seasonId = activeSeason.id;
      }

      // 1. Limpa todas as linhas de classificação da temporada
      await prisma.championshipStanding.deleteMany({
        where: { seasonId },
      });

      // 2. Se o admin solicitar limpeza de corridas não homologadas (ex: disparadas antes do tempo)
      if (body.cleanUnconfirmedRaces) {
        const unconfirmedRaces = await prisma.race.findMany({
          where: {
            seasonId,
            status: { in: ["SCHEDULED", "QUALIFYING_READY", "COMPLETED"] },
          },
          select: { id: true },
        });
        const unconfirmedIds = unconfirmedRaces.map((r) => r.id);
        if (unconfirmedIds.length > 0) {
          await prisma.$transaction([
            prisma.raceResult.deleteMany({
              where: { raceId: { in: unconfirmedIds } },
            }),
            prisma.experienceHistory.deleteMany({
              where: { raceId: { in: unconfirmedIds } },
            }),
          ]);
        }
      }

      // 3. Recalcula integralmente a classificação da temporada a partir exclusivamente de provas HOMOLOGADAS
      await recalculateSeasonStandings(seasonId);

      await prisma.auditLog.create({
        data: {
          adminId,
          actionType: "STANDINGS_RESET",
          targetEntity: "Season",
          targetId: seasonId,
          summary: `Tabela de classificação e pontuações da temporada foram recalculadas e resetadas com base exclusivamente em provas homologadas.`,
          reason: "Reset e recálculo manual da classificação e remoção de duplicatas pela regra ADMIN.",
        },
      });

      invalidateAllServerCache();
      invalidateCacheTags(["standings", "drivers", "teams", "sync", "races", "season"]);

      return NextResponse.json({
        success: true,
        message: "Tabela de classificação recalculada e sincronizada com sucesso.",
      });
    }

    if (action === "CREATE_CIRCUIT") {
      const {
        name,
        country,
        countryCode,
        city,
        lengthKm,
        laps,
        corners,
        baseLapTimeMs,
        straightRatio,
        overtakingDifficulty,
        tireWearRate,
        weightAero,
        weightEngine,
        weightTires,
        weightChassis,
      } = body;

      const circuit = await prisma.circuit.create({
        data: {
          name: String(name).trim(),
          country: String(country).trim(),
          countryCode: String(countryCode || "BR")
            .toUpperCase()
            .slice(0, 2),
          city: String(city || country).trim(),
          lengthKm: Number(lengthKm || 4.5),
          laps: Number(laps || 35),
          corners: Number(corners || 15),
          baseLapTimeMs: Number(baseLapTimeMs || 78000),
          straightRatio: Number(straightRatio || 0.55),
          overtakingDifficulty: Number(overtakingDifficulty || 50),
          tireWearRate: Number(tireWearRate || 55),
          weightAero: Number(weightAero || 0.25),
          weightEngine: Number(weightEngine || 0.25),
          weightTires: Number(weightTires || 0.25),
          weightChassis: Number(weightChassis || 0.25),
          svgPath:
            body.svgPath || getCircuitLayout(name).svgPath,
        },
      });

      await prisma.auditLog.create({
        data: {
          adminId,
          actionType: "SEASON_CONFIG",
          targetEntity: "Circuit",
          targetId: circuit.id,
          summary: `Novo circuito homologado: ${circuit.name} (${circuit.country}).`,
          reason: "Cadastro de circuito pela Administração.",
        },
      });

      return NextResponse.json({ success: true, circuit });
    }

    if (action === "CREATE_RACE") {
      const { seasonId, circuitId, name, scheduledAt, weather, roundNumber: reqRound } = body;

      if (!seasonId || !circuitId || !name) {
        return NextResponse.json(
          { error: "Temporada, circuito e nome da prova são obrigatórios." },
          { status: 400 }
        );
      }

      // Busca todas as etapas existentes da temporada para validar números de etapa
      const existingRaces = await prisma.race.findMany({
        where: { seasonId },
        select: { roundNumber: true },
        orderBy: { roundNumber: "asc" },
      });
      const existingRoundSet = new Set(existingRaces.map((r) => r.roundNumber));

      let roundNumber: number;
      if (reqRound !== undefined && reqRound !== null && reqRound !== "" && !isNaN(Number(reqRound))) {
        roundNumber = Number(reqRound);
        if (roundNumber < 1) {
          return NextResponse.json(
            { error: "O número da etapa deve ser um número inteiro positivo (maior ou igual a 1)." },
            { status: 400 }
          );
        }
        if (existingRoundSet.has(roundNumber)) {
          return NextResponse.json(
            { error: `Já existe uma etapa com o número #${roundNumber} nesta temporada. Escolha outro número de etapa ou edite a existente.` },
            { status: 400 }
          );
        }
      } else {
        // Encontra o menor número de etapa livre a partir de 1 (evita colisões com gaps ou etapas apagadas)
        let targetRound = 1;
        while (existingRoundSet.has(targetRound)) {
          targetRound++;
        }
        roundNumber = targetRound;
      }

      let parsedScheduledAt = new Date();
      if (scheduledAt) {
        const d = parseBrazilDatetimeLocal(scheduledAt);
        if (d) {
          parsedScheduledAt = d;
        }
      }

      const newRace = await prisma.race.create({
        data: {
          seasonId,
          circuitId,
          roundNumber,
          name: String(name).trim(),
          scheduledAt: parsedScheduledAt,
          weather: weather || "DRY",
          status: "SCHEDULED",
          randomSeed: `diplomacia-s1-r${roundNumber}-${Date.now()}`,
        },
      });

      await prisma.auditLog.create({
        data: {
          adminId,
          actionType: "SEASON_CONFIG",
          targetEntity: "Race",
          targetId: newRace.id,
          summary: `Etapa #${roundNumber} (${newRace.name}) adicionada ao calendário oficial.`,
          reason: "Agendamento de corrida pela Administração.",
        },
      });

      invalidateCacheTags(["races", "sync", "circuits", "standings"]);

      return NextResponse.json({ success: true, race: newRace });
    }

    if (action === "UPDATE_RACE" || action === "RESCHEDULE_RACE") {
      const { raceId, name, scheduledAt, weather, resetToScheduled } = body;
      const race = await prisma.race.findUnique({ where: { id: raceId } });
      if (!race) {
        return NextResponse.json(
          { error: "Corrida não encontrada." },
          { status: 404 }
        );
      }

      let parsedScheduledAt: Date | undefined = undefined;
      if (scheduledAt !== undefined && scheduledAt !== null && scheduledAt !== "") {
        parsedScheduledAt = parseBrazilDatetimeLocal(scheduledAt);
        if (!parsedScheduledAt) {
          return NextResponse.json(
            { error: "Data/horário agendado inválido." },
            { status: 400 }
          );
        }
      }

      if (parsedScheduledAt || resetToScheduled) {
        await rescheduleRace(raceId, adminId, {
          scheduledAt: parsedScheduledAt || race.scheduledAt,
          resetToScheduled: Boolean(resetToScheduled),
          name: name ? String(name).trim() : undefined,
          weather: weather || undefined,
        });
      } else {
        await prisma.race.update({
          where: { id: raceId },
          data: {
            ...(name ? { name: String(name).trim() } : {}),
            ...(weather ? { weather } : {}),
          },
        });
        invalidateCacheTags(["races", "sync", "circuits", "standings"]);
      }

      return NextResponse.json({ success: true });
    }

    if (action === "DELETE_RACE") {
      const { raceId } = body;
      const race = await prisma.race.findUnique({ where: { id: raceId } });
      if (!race) {
        return NextResponse.json(
          { error: "Corrida não encontrada." },
          { status: 404 }
        );
      }

      if (race.status === "HOMOLOGATED") {
        return NextResponse.json(
          { error: "Não é permitido excluir uma corrida já homologada oficialmente." },
          { status: 400 }
        );
      }

      // Deleta resultados, eventos e logs vinculados antes de apagar a prova
      await prisma.raceResult.deleteMany({ where: { raceId } });
      await prisma.raceEvent.deleteMany({ where: { raceId } });
      await prisma.experienceHistory.deleteMany({ where: { raceId } });
      await prisma.race.delete({ where: { id: raceId } });

      await prisma.auditLog.create({
        data: {
          adminId,
          actionType: "SEASON_CONFIG",
          targetEntity: "Race",
          targetId: raceId,
          summary: `Etapa #${race.roundNumber} (${race.name}) excluída do calendário.`,
          reason: "Exclusão de etapa pela Administração.",
        },
      });

      return NextResponse.json({ success: true });
    }

    if (action === "UPDATE_CIRCUIT_IMAGE") {
      const { circuitId, imageUrl } = body;
      const circuit = await prisma.circuit.findUnique({ where: { id: circuitId } });
      if (!circuit) {
        return NextResponse.json(
          { error: "Circuito não encontrado." },
          { status: 404 }
        );
      }

      const updated = await prisma.circuit.update({
        where: { id: circuitId },
        data: {
          imageUrl: imageUrl ? String(imageUrl).trim() : null,
        },
      });

      await prisma.auditLog.create({
        data: {
          adminId,
          actionType: "SEASON_CONFIG",
          targetEntity: "Circuit",
          targetId: circuit.id,
          summary: `Imagem de capa do circuito '${circuit.name}' atualizada.`,
          reason: "Atualização visual do circuito pela Administração.",
        },
      });

      return NextResponse.json({ success: true, circuit: updated });
    }

    if (action === "ADJUST_TEAM_BUDGET") {
      const { teamId, amount, mode, reason } = body;
      const numericAmount = Number(amount);
      if (!teamId || isNaN(numericAmount)) {
        return NextResponse.json(
          { error: "Selecione uma escuderia e informe um valor numérico válido." },
          { status: 400 }
        );
      }

      const team = await prisma.team.findUnique({ where: { id: teamId } });
      if (!team) {
        return NextResponse.json(
          { error: "Escuderia não encontrada." },
          { status: 404 }
        );
      }

      const prevBudget = team.budget;
      const newBudget = Math.max(
        0,
        mode === "SET" ? Math.round(numericAmount) : Math.round(prevBudget + numericAmount)
      );

      const updated = await prisma.team.update({
        where: { id: team.id },
        data: { budget: newBudget },
      });

      const cleanReason =
        reason && String(reason).trim().length > 0
          ? String(reason).trim()
          : "Restituição / Ajuste financeiro administrativo.";

      await prisma.auditLog.create({
        data: {
          adminId,
          actionType: "TEAM_BUDGET_ADJUSTED",
          targetEntity: "Team",
          targetId: team.id,
          summary: `Orçamento da escuderia '${team.name}' (${team.shortName}) ajustado: $ ${prevBudget.toLocaleString(
            "pt-BR"
          )} → $ ${newBudget.toLocaleString("pt-BR")}.`,
          previousState: JSON.stringify({ budget: prevBudget }),
          newState: JSON.stringify({ budget: newBudget }),
          reason: cleanReason,
        },
      });

      return NextResponse.json({ success: true, team: updated });
    }

    if (action === "ADJUST_DRIVER_POINTS") {
      const { driverId, points, mode, reason } = body;
      const numericPoints = Number(points);
      if (!driverId || isNaN(numericPoints)) {
        return NextResponse.json(
          { error: "Selecione um piloto e informe a quantidade de pontos." },
          { status: 400 }
        );
      }

      const driver = await prisma.driver.findUnique({ where: { id: driverId } });
      if (!driver) {
        return NextResponse.json(
          { error: "Piloto não encontrado." },
          { status: 404 }
        );
      }

      const prevPoints = driver.availablePoints;
      const newPoints = Math.max(
        0,
        mode === "SET" ? Math.round(numericPoints) : Math.round(prevPoints + numericPoints)
      );
      const deltaPoints = newPoints - prevPoints;

      const updated = await prisma.driver.update({
        where: { id: driver.id },
        data: { availablePoints: newPoints },
      });

      const cleanReason =
        reason && String(reason).trim().length > 0
          ? String(reason).trim()
          : "Restituição / Concessão administrativa de pontos de atributo.";

      if (deltaPoints !== 0) {
        await prisma.experienceHistory.create({
          data: {
            driverId: driver.id,
            xpGained: 0,
            reasonSummary: `Ajuste Administrativo (${
              deltaPoints > 0 ? `+${deltaPoints}` : deltaPoints
            } pt(s) de atributo): ${cleanReason}`,
            breakdownJson: JSON.stringify({ adminAdjustment: deltaPoints }),
            levelBefore: driver.level,
            levelAfter: driver.level,
            pointsAwarded: deltaPoints,
          },
        });
      }

      await prisma.auditLog.create({
        data: {
          adminId,
          actionType: "DRIVER_POINTS_ADJUSTED",
          targetEntity: "Driver",
          targetId: driver.id,
          summary: `Pontos de atributo do piloto #${driver.number} ${driver.name} (${driver.code}) ajustados: ${prevPoints} → ${newPoints} pt(s).`,
          previousState: JSON.stringify({ availablePoints: prevPoints }),
          newState: JSON.stringify({ availablePoints: newPoints }),
          reason: cleanReason,
        },
      });

      return NextResponse.json({ success: true, driver: updated });
    }

    if (action === "LINK_DRIVER_USER") {
      const { driverId, targetUserId } = body;
      if (!driverId) {
        return NextResponse.json(
          { error: "driverId é obrigatório." },
          { status: 400 }
        );
      }

      const driver = await prisma.driver.findUnique({
        where: { id: driverId },
        include: { user: true },
      });
      if (!driver) {
        return NextResponse.json(
          { error: "Piloto não encontrado." },
          { status: 404 }
        );
      }

      if (targetUserId) {
        const targetUser = await prisma.user.findUnique({
          where: { id: targetUserId },
          include: { driver: true },
        });
        if (!targetUser) {
          return NextResponse.json(
            { error: "Conta de usuário de destino não encontrada." },
            { status: 404 }
          );
        }
        if (targetUser.driver && targetUser.driver.id !== driver.id) {
          return NextResponse.json(
            {
              error: `A conta '${targetUser.name}' já possui o piloto #${targetUser.driver.number} ${targetUser.driver.name} vinculado. Desvincule-o primeiro se desejar substituí-lo.`,
            },
            { status: 400 }
          );
        }

        await prisma.driver.update({
          where: { id: driver.id },
          data: { userId: targetUser.id },
        });

        await prisma.auditLog.create({
          data: {
            adminId,
            actionType: "LINK_DRIVER_USER",
            targetEntity: "Driver",
            targetId: driver.id,
            summary: `Piloto #${driver.number} ${driver.name} vinculado ao usuário '${targetUser.name}' (${targetUser.email}).`,
            reason: `Vínculo manual do piloto #${driver.number} à conta ${targetUser.email}`,
            newState: JSON.stringify({
              driverId: driver.id,
              userId: targetUser.id,
            }),
          },
        });

        return NextResponse.json({
          success: true,
          message: `Piloto #${driver.number} ${driver.name} vinculado com sucesso à conta '${targetUser.name}'!`,
        });
      } else {
        await prisma.driver.update({
          where: { id: driver.id },
          data: { userId: null },
        });

        await prisma.auditLog.create({
          data: {
            adminId,
            actionType: "UNLINK_DRIVER_USER",
            targetEntity: "Driver",
            targetId: driver.id,
            summary: `Piloto #${driver.number} ${driver.name} desvinculado de conta de usuário.`,
            reason: "Desvinculação manual de conta de usuário",
          },
        });

        return NextResponse.json({
          success: true,
          message: `Piloto #${driver.number} ${driver.name} desvinculado de conta de usuário com sucesso.`,
        });
      }
    }

    if (action === "ADD_SPONSOR") {
      const { name, imageUrl, targetUrl, tagline, slot } = body;
      if (!name || !imageUrl || !slot) {
        return NextResponse.json(
          { error: "Informe o nome do patrocinador, a posição e a URL da imagem." },
          { status: 400 }
        );
      }

      const validSlots: SponsorSlot[] = [
        "HOME_MAIN",
        "CHAMPIONSHIP_TOP",
        "RACE_BROADCAST",
        "TEAMS_GARAGE",
        "GLOBAL_PARTNERS",
      ];
      const chosenSlot = validSlots.includes(slot as SponsorSlot)
        ? (slot as SponsorSlot)
        : "HOME_MAIN";

      const currentSponsors = await getSponsors({ fresh: true });
      const newSponsor: SponsorBanner = {
        id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: String(name).trim(),
        imageUrl: String(imageUrl).trim(),
        targetUrl: targetUrl ? String(targetUrl).trim() : undefined,
        tagline: tagline ? String(tagline).trim() : undefined,
        slot: chosenSlot,
        createdAt: new Date().toISOString(),
      };

      const updatedSponsors = [...currentSponsors, newSponsor];
      await saveSponsors(updatedSponsors, adminId);

      await prisma.auditLog.create({
        data: {
          adminId,
          actionType: "SPONSOR_ADDED",
          targetEntity: "Sponsor",
          targetId: newSponsor.id,
          summary: `Patrocinador '${newSponsor.name}' adicionado na posição '${SPONSOR_SLOT_LABELS[chosenSlot]}'.`,
          reason: "Inclusão de banner de patrocinador pela Administração.",
        },
      });

      return NextResponse.json({ success: true, sponsor: newSponsor });
    }

    if (action === "DELETE_SPONSOR") {
      const { sponsorId } = body;
      const currentSponsors = await getSponsors({ fresh: true });
      const target = currentSponsors.find((s) => s.id === sponsorId);
      if (!target) {
        return NextResponse.json(
          { error: "Banner de patrocinador não encontrado." },
          { status: 404 }
        );
      }

      const updatedSponsors = currentSponsors.filter((s) => s.id !== sponsorId);
      await saveSponsors(updatedSponsors, adminId);

      await prisma.auditLog.create({
        data: {
          adminId,
          actionType: "SPONSOR_DELETED",
          targetEntity: "Sponsor",
          targetId: sponsorId,
          summary: `Banner do patrocinador '${target.name}' removido.`,
          reason: "Remoção de banner de patrocinador pela Administração.",
        },
      });

      return NextResponse.json({ success: true });
    }

    if (action === "UPDATE_TEAM_SPONSOR") {
      if (staff.role !== "ADMIN") {
        return NextResponse.json(
          { error: "Apenas administradores podem configurar patrocinadores de escuderias." },
          { status: 403 }
        );
      }
      const { teamId, sponsorName, sponsorLogoUrl, sponsorTagline, sponsorTargetUrl } = body;
      if (!teamId) {
        return NextResponse.json(
          { error: "Selecione uma escuderia para gerenciar o patrocínio." },
          { status: 400 }
        );
      }

      const team = await prisma.team.findUnique({
        where: { id: String(teamId) },
      });
      if (!team) {
        return NextResponse.json(
          { error: "Escuderia não encontrada." },
          { status: 404 }
        );
      }

      const updated = await prisma.team.update({
        where: { id: team.id },
        data: {
          sponsorName: sponsorName ? String(sponsorName).trim() : null,
          sponsorLogoUrl: sponsorLogoUrl ? String(sponsorLogoUrl).trim() : null,
          sponsorTagline: sponsorTagline ? String(sponsorTagline).trim() : null,
          sponsorTargetUrl: sponsorTargetUrl ? String(sponsorTargetUrl).trim() : null,
        },
      });

      const isRemoval = !sponsorLogoUrl && !sponsorName;

      await prisma.auditLog.create({
        data: {
          adminId,
          actionType: isRemoval ? "TEAM_SPONSOR_REMOVED" : "TEAM_SPONSOR_UPDATED",
          targetEntity: "Team",
          targetId: team.id,
          summary: isRemoval
            ? `Patrocinador oficial removido da escuderia '${team.name}'.`
            : `Patrocinador oficial '${sponsorName || "Patrocinador Oficial"}' configurado para a escuderia '${team.name}'.`,
          reason: "Gerenciamento de Patrocínio Oficial da Escuderia pela Administração.",
        },
      });

      return NextResponse.json({ success: true, team: updated });
    }

    return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Erro na operação administrativa.";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    // Garante invalidação imediata de todo o cache em memória após qualquer mutação administrativa
    invalidateAllServerCache();
  }
}
