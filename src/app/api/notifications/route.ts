import { NextRequest, NextResponse } from "next/server";
import {
  getActiveUser,
  getSessionUserId,
  getStaffUser,
  invalidateUserSessionCache,
  isAdminAuthenticated,
} from "@/lib/session";
import {
  getUserNotifications,
  createNotification,
  getNotificationsStore,
  getNotificationsStoreVersion,
  saveNotificationsStore,
} from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { TEAM_PUBLIC_SELECT } from "@/lib/prisma-selects";
import { invalidateCacheTags } from "@/lib/server-cache";
import { respondPracticeSession } from "@/lib/practice-service";

export async function GET(req: NextRequest) {
  const sessionUserId = getSessionUserId(req);
  const knownVersion =
    req.nextUrl.searchParams.get("version") ||
    req.headers.get("if-none-match") ||
    null;

  if (!sessionUserId) {
    // Visitante deslogado: valida apenas a versão do store sem consultar User/Team nem transferir newState se inalterado
    const storeVersion = await getNotificationsStoreVersion();
    const compositeVersion = `${storeVersion}:anon`;

    if (knownVersion && knownVersion === compositeVersion) {
      return NextResponse.json(
        { unchanged: true, version: compositeVersion },
        { headers: { ETag: compositeVersion } }
      );
    }

    const notifications = await getUserNotifications(null, null);
    return NextResponse.json(
      {
        unchanged: false,
        version: compositeVersion,
        notifications,
        unreadCount: notifications.filter((n) => !n.read).length,
      },
      { headers: { ETag: compositeVersion } }
    );
  }

  // Usuário autenticado via cookie HMAC: consulta mínima no servidor (apenas id, role e ownedTeam.id)
  // Jamais confia em teamId enviado pelo cliente.
  const [storeVersion, userRecord] = await Promise.all([
    getNotificationsStoreVersion(),
    prisma.user.findUnique({
      where: { id: sessionUserId },
      select: {
        id: true,
        role: true,
        ownedTeam: {
          select: { id: true },
        },
      },
    }),
  ]);

  const isValidUser =
    userRecord && (userRecord.role !== "ADMIN" || isAdminAuthenticated(req));
  const validUserId = isValidUser ? userRecord.id : null;
  const validTeamId = isValidUser ? userRecord.ownedTeam?.id ?? null : null;
  const compositeVersion = validUserId
    ? `${storeVersion}:u:${validUserId}:t:${validTeamId || "none"}`
    : `${storeVersion}:anon`;

  if (knownVersion && knownVersion === compositeVersion) {
    return NextResponse.json(
      { unchanged: true, version: compositeVersion },
      { headers: { ETag: compositeVersion } }
    );
  }

  const notifications = await getUserNotifications(validUserId, validTeamId);

  return NextResponse.json(
    {
      unchanged: false,
      version: compositeVersion,
      notifications,
      unreadCount: notifications.filter((n) => !n.read).length,
    },
    { headers: { ETag: compositeVersion } }
  );
}

export async function POST(req: NextRequest) {
  try {
    const user = await getActiveUser();
    const isAdmin = isAdminAuthenticated();
    const staff = await getStaffUser(user);
    if (!user && !isAdmin && !staff) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const body = await req.json();
    const { action, notificationId, teamId, driverId, title, message } = body;

    // 1. Marcar notificação como lida
    if (action === "MARK_AS_READ") {
      const store = await getNotificationsStore({ fresh: true });
      const updated = store.map((n) =>
        n.id === notificationId ? { ...n, read: true } : n
      );
      await saveNotificationsStore(updated);
      return NextResponse.json({ success: true });
    }

    // 2. Marcar todas como lidas para o usuário atual
    if (action === "MARK_ALL_READ") {
      const store = await getNotificationsStore({ fresh: true });
      const userTeamId = user?.ownedTeam?.id;
      const updated = store.map((n) => {
        if (
          n.targetUserId === user?.id ||
          (userTeamId && n.targetTeamId === userTeamId) ||
          n.isGlobal
        ) {
          return { ...n, read: true };
        }
        return n;
      });
      await saveNotificationsStore(updated);
      return NextResponse.json({ success: true });
    }

    // 3. Notificação Geral do Sistema / Treinos / Corridas (Admin ou Editor)
    if (action === "BROADCAST_GENERAL") {
      if (!staff) {
        return NextResponse.json(
          { error: "Apenas administradores ou editores podem disparar comunicados gerais." },
          { status: 403 }
        );
      }
      const notif = await createNotification({
        type: "RACE_EVENT",
        title: title || "Aviso Oficial de Pista",
        message: message || "Sessão de treinos e corridas atualizada.",
        isGlobal: true,
      });
      return NextResponse.json({ success: true, notification: notif });
    }

    // 4. Escuderia CONVIDA piloto (TEAM_INVITE)
    if (action === "SEND_TEAM_INVITE") {
      if (!teamId || !driverId) {
        return NextResponse.json(
          { error: "Informe teamId e driverId." },
          { status: 400 }
        );
      }

      const team = await prisma.team.findUnique({
        where: { id: teamId },
        select: {
          ...TEAM_PUBLIC_SELECT,
          drivers: true,
          owner: true,
        },
      });

      if (!team) {
        return NextResponse.json(
          { error: "Escuderia não encontrada." },
          { status: 404 }
        );
      }

      if (team.ownerId !== user?.id && !isAdmin) {
        return NextResponse.json(
          { error: "Apenas o dono da escuderia pode enviar convites." },
          { status: 403 }
        );
      }

      const titularCount = team.drivers.filter((d) => d.isTitular).length;
      if (titularCount >= 2) {
        return NextResponse.json(
          { error: "A escuderia já preencheu suas 2 vagas titulares." },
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

      if (driver.teamId === team.id) {
        return NextResponse.json(
          { error: "Este piloto já faz parte da sua escuderia." },
          { status: 400 }
        );
      }

      // Se o piloto não tem userId vinculado, não tem conta de usuário para receber convite
      if (!driver.userId) {
        return NextResponse.json(
          {
            error:
              "Este piloto não possui conta de usuário vinculada para receber convites interativos.",
          },
          { status: 400 }
        );
      }

      const notif = await createNotification({
        type: "TEAM_INVITE",
        title: `Convite de Escuderia: ${team.name}`,
        message: `A escuderia ${team.name} (${team.shortName}) convidou você (#${driver.number} ${driver.name}) para ocupar um cockpit titular! Aceite ou recuse abaixo.`,
        targetUserId: driver.userId,
        targetTeamId: team.id,
        actionable: true,
        actionStatus: "PENDING",
        invitationData: {
          teamId: team.id,
          teamName: team.name,
          teamColor: team.primaryColor,
          driverId: driver.id,
          driverName: driver.name,
          driverNumber: driver.number,
          ownerUserId: team.ownerId,
          driverUserId: driver.userId,
        },
      });

      return NextResponse.json({
        success: true,
        message: `Convite enviado com sucesso para ${driver.name}!`,
        notification: notif,
      });
    }

    // 5. Piloto SOLICITA entrada em escuderia (TEAM_JOIN_REQUEST)
    if (action === "REQUEST_JOIN_TEAM") {
      if (!user) {
        return NextResponse.json(
          { error: "Você precisa estar conectado à sua conta para solicitar vaga." },
          { status: 401 }
        );
      }

      if (!user?.driver) {
        return NextResponse.json(
          {
            error:
              "Você precisa ter um perfil de piloto cadastrado para solicitar vaga em uma escuderia. Inscreva-se na aba Pilotos.",
          },
          { status: 400 }
        );
      }

      const driver = await prisma.driver.findUnique({
        where: { id: user.driver.id },
        include: { team: { select: TEAM_PUBLIC_SELECT } },
      });
      if (!driver) {
        return NextResponse.json(
          { error: "Perfil de piloto não encontrado." },
          { status: 404 }
        );
      }

      const team = await prisma.team.findUnique({
        where: { id: teamId },
        select: {
          ...TEAM_PUBLIC_SELECT,
          drivers: true,
          owner: true,
        },
      });

      if (!team) {
        return NextResponse.json(
          { error: "Escuderia não encontrada." },
          { status: 404 }
        );
      }

      if (team.status !== "APPROVED") {
        return NextResponse.json(
          { error: "Esta escuderia ainda não está oficialmente homologada no grid." },
          { status: 400 }
        );
      }

      if (team.ownerId === user.id) {
        return NextResponse.json(
          { error: "Você é o proprietário desta escuderia. Gerencie seus pilotos diretamente na Garagem." },
          { status: 400 }
        );
      }

      if (driver.teamId === team.id) {
        return NextResponse.json(
          { error: "Você já faz parte desta escuderia como piloto titular." },
          { status: 400 }
        );
      }

      const titularCount = team.drivers.filter((d) => d.isTitular).length;
      if (titularCount >= 2) {
        return NextResponse.json(
          { error: "Esta escuderia já está com o grid completo de 2 pilotos titulares." },
          { status: 400 }
        );
      }

      const store = await getNotificationsStore({ fresh: true });
      const existingPending = store.find(
        (n) =>
          n.type === "TEAM_JOIN_REQUEST" &&
          n.actionStatus === "PENDING" &&
          n.targetTeamId === team.id &&
          n.invitationData?.driverId === driver.id
      );
      if (existingPending) {
        return NextResponse.json(
          {
            error:
              "Você já possui uma solicitação pendente para esta escuderia. Aguarde a análise do proprietário.",
          },
          { status: 400 }
        );
      }

      const isTransfer = Boolean(driver.teamId && driver.team);
      const notif = await createNotification({
        type: "TEAM_JOIN_REQUEST",
        title: isTransfer
          ? `Pedido de Transferência: #${driver.number} ${driver.name}`
          : `Solicitação de Vaga: #${driver.number} ${driver.name}`,
        message: isTransfer
          ? `O piloto #${driver.number} ${driver.name} (${driver.code}), atualmente na ${driver.team?.name}, solicitou transferência para sua escuderia ${team.name}. Você pode aprovar ou rejeitar a entrada.`
          : `O piloto #${driver.number} ${driver.name} (${driver.code}) solicitou entrar na sua escuderia ${team.name}. Você pode aprovar ou rejeitar a entrada.`,
        targetUserId: team.ownerId,
        targetTeamId: team.id,
        actionable: true,
        actionStatus: "PENDING",
        invitationData: {
          teamId: team.id,
          teamName: team.name,
          teamColor: team.primaryColor,
          driverId: driver.id,
          driverName: driver.name,
          driverNumber: driver.number,
          ownerUserId: team.ownerId,
          driverUserId: driver.userId || user.id,
        },
      });

      return NextResponse.json({
        success: true,
        message: isTransfer
          ? `Pedido de transferência enviado ao proprietário da ${team.name}!`
          : `Solicitação enviada ao proprietário da escuderia ${team.name}!`,
        notification: notif,
      });
    }

    // 6. Resposta a Convite / Solicitação (ACCEPT / REJECT)
    if (action === "RESPOND_ACTION") {
      const { responseAction } = body; // "ACCEPT" | "REJECT"
      const store = await getNotificationsStore({ fresh: true });
      const targetNotif = store.find((n) => n.id === notificationId);

      if (!targetNotif) {
        return NextResponse.json(
          { error: "Notificação ou solicitação não encontrada." },
          { status: 404 }
        );
      }

      if (
        targetNotif.type === "PRACTICE_REQUEST" &&
        targetNotif.practiceData
      ) {
        const result = await respondPracticeSession({
          actorUserId: user?.id ?? getSessionUserId(req),
          isAdmin,
          sessionId: targetNotif.practiceData.sessionId,
          decision: responseAction === "ACCEPT" ? "APPROVE" : "REJECT",
        });
        return NextResponse.json({
          success: true,
          message: result.message,
        });
      }

      if (!targetNotif.invitationData) {
        return NextResponse.json(
          { error: "Notificação ou convite não encontrado." },
          { status: 404 }
        );
      }

      const invData = targetNotif.invitationData;

      // Resposta ao Convite da Escuderia (Piloto respondendo)
      if (targetNotif.type === "TEAM_INVITE") {
        if (targetNotif.targetUserId !== user?.id && !isAdmin) {
          return NextResponse.json(
            { error: "Apenas o piloto convidado pode responder a este convite." },
            { status: 403 }
          );
        }

        if (responseAction === "ACCEPT") {
          // Verifica se escuderia ainda tem vaga
          const team = await prisma.team.findUnique({
            where: { id: invData.teamId },
            select: {
              ...TEAM_PUBLIC_SELECT,
              drivers: true,
            },
          });

          if (!team) {
            return NextResponse.json({ error: "Escuderia não encontrada." }, { status: 404 });
          }

          const titularCount = team.drivers.filter((d) => d.isTitular).length;
          if (titularCount >= 2) {
            return NextResponse.json(
              { error: "Infelizmente a escuderia já preencheu todas as vagas titulares." },
              { status: 400 }
            );
          }

          // Associa o piloto à escuderia
          await prisma.driver.update({
            where: { id: invData.driverId },
            data: {
              teamId: team.id,
              isTitular: true,
            },
          });

          // Notifica o dono da equipe
          await createNotification({
            type: "TEAM_INVITE_ACCEPTED",
            title: `Convite Aceito: #${invData.driverNumber} ${invData.driverName}`,
            message: `O piloto #${invData.driverNumber} ${invData.driverName} aceitou seu convite e agora é titular oficial da escuderia ${invData.teamName}!`,
            targetUserId: invData.ownerUserId,
            targetTeamId: invData.teamId,
          });
        } else {
          // Recusou o convite
          await createNotification({
            type: "TEAM_INVITE_REJECTED",
            title: `Convite Recusado: #${invData.driverNumber} ${invData.driverName}`,
            message: `O piloto #${invData.driverNumber} ${invData.driverName} recusou o convite para integrar a escuderia ${invData.teamName}.`,
            targetUserId: invData.ownerUserId,
            targetTeamId: invData.teamId,
          });
        }
      }

      // Resposta à Solicitação de Entrada (Dono respondendo)
      if (targetNotif.type === "TEAM_JOIN_REQUEST") {
        if (targetNotif.targetUserId !== user?.id && !isAdmin) {
          return NextResponse.json(
            { error: "Apenas o dono da escuderia pode aprovar ou rejeitar solicitações." },
            { status: 403 }
          );
        }

        if (responseAction === "ACCEPT") {
          const team = await prisma.team.findUnique({
            where: { id: invData.teamId },
            select: {
              ...TEAM_PUBLIC_SELECT,
              drivers: true,
            },
          });

          if (!team) {
            return NextResponse.json({ error: "Escuderia não encontrada." }, { status: 404 });
          }

          const titularCount = team.drivers.filter((d) => d.isTitular).length;
          if (titularCount >= 2) {
            return NextResponse.json(
              { error: "A sua escuderia já atingiu o limite de 2 pilotos titulares." },
              { status: 400 }
            );
          }

          const currentDriver = await prisma.driver.findUnique({
            where: { id: invData.driverId },
            include: { team: { select: TEAM_PUBLIC_SELECT } },
          });

          const previousTeam = currentDriver?.team;

          // Associa o piloto à escuderia
          await prisma.driver.update({
            where: { id: invData.driverId },
            data: {
              teamId: team.id,
              isTitular: true,
            },
          });

          // Notifica o piloto
          await createNotification({
            type: "TEAM_JOIN_ACCEPTED",
            title: `Solicitação Aprovada: ${invData.teamName}`,
            message: `Parabéns! O proprietário da ${invData.teamName} aprovou sua solicitação de entrada. Você agora é piloto titular oficial da equipe!`,
            targetUserId: invData.driverUserId,
          });

          // Se veio de outra escuderia (transferência), notifica a escuderia anterior
          if (previousTeam && previousTeam.id !== team.id) {
            await createNotification({
              type: "DRIVER_LEFT_TEAM",
              title: `Transferência: #${invData.driverNumber} ${invData.driverName}`,
              message: `O piloto #${invData.driverNumber} ${invData.driverName} se transferiu oficialmente para a escuderia ${team.name}. A vaga em sua equipe agora está aberta.`,
              targetUserId: previousTeam.ownerId,
              targetTeamId: previousTeam.id,
            });
          }
        } else {
          // Rejeitou a solicitação
          await createNotification({
            type: "TEAM_JOIN_REJECTED",
            title: `Solicitação Negada: ${invData.teamName}`,
            message: `Sua solicitação de vaga na escuderia ${invData.teamName} não foi aprovada pelo proprietário.`,
            targetUserId: invData.driverUserId,
          });
        }
      }

      // Re-lê a store atualizada (após createNotification acima) para não sobrescrever a nova notificação criada
      const latestStore = await getNotificationsStore({ fresh: true });
      const updatedStore = latestStore.map((n) =>
        n.id === notificationId
          ? {
              ...n,
              actionStatus: (responseAction === "ACCEPT"
                ? "ACCEPTED"
                : "REJECTED") as "ACCEPTED" | "REJECTED",
              read: true,
            }
          : n
      );
      await saveNotificationsStore(updatedStore);
      invalidateCacheTags(["drivers", "teams", "sync", "user"]);
      invalidateUserSessionCache(invData.driverUserId);
      invalidateUserSessionCache(invData.ownerUserId);

      return NextResponse.json({
        success: true,
        message:
          responseAction === "ACCEPT"
            ? "Solicitação aceita com sucesso!"
            : "Solicitação recusada.",
      });
    }

    return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Erro ao processar notificação.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
