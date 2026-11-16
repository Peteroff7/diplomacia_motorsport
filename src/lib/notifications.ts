import { prisma } from "./prisma";
import { getOrSetCache, invalidateCacheTags, setCacheValue } from "./server-cache";

export type NotificationType =
  | "TEAM_INVITE" // Escuderia convidando piloto
  | "TEAM_INVITE_ACCEPTED" // Piloto aceitou o convite (notifica dono)
  | "TEAM_INVITE_REJECTED" // Piloto recusou o convite (notifica dono)
  | "TEAM_JOIN_REQUEST" // Piloto solicitando vaga titular na escuderia (notifica dono)
  | "TEAM_JOIN_ACCEPTED" // Dono aceitou a entrada do piloto (notifica piloto)
  | "TEAM_JOIN_REJECTED" // Dono rejeitou a entrada do piloto (notifica piloto)
  | "DRIVER_LEFT_TEAM" // Piloto saiu da escuderia (notifica dono)
  | "DRIVER_RELEASED" // Dono liberou piloto da escuderia (notifica piloto)
  | "PRACTICE_REQUEST" // Piloto solicitando autorização de treino livre (notifica dono)
  | "PRACTICE_APPROVED" // Dono autorizou treino livre e debitou $10.000 (notifica piloto)
  | "PRACTICE_REJECTED" // Dono recusou solicitação de treino livre (notifica piloto)
  | "RACE_EVENT" // Notificação geral de treinos / corridas / classificação
  | "SYSTEM"; // Mensagem do sistema / FIA

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
  // Campos de contexto / destino
  targetUserId?: string; // se direcionado a um usuário específico (piloto ou dono)
  targetTeamId?: string; // se direcionado à escuderia
  isGlobal?: boolean; // se for geral para todos (treinos, corridas, afins)
  // Metadados para ações interativas (ex: aceitar/recusar convite ou solicitação)
  actionable?: boolean;
  actionStatus?: "PENDING" | "ACCEPTED" | "REJECTED";
  invitationData?: {
    teamId: string;
    teamName: string;
    teamColor: string;
    driverId: string;
    driverName: string;
    driverNumber: number;
    ownerUserId: string;
    driverUserId: string;
  };
  practiceData?: {
    sessionId: string;
    raceId: string;
    raceName: string;
    sessionNumber: number;
    cost: number;
    focusArea: string;
    teamId: string;
    teamName: string;
    driverId: string;
    driverName: string;
    driverNumber: number;
    ownerUserId: string;
    driverUserId: string;
  };
}

export const NOTIFICATIONS_CONFIG_RECORD_ID = "system-notifications-data";

function deriveFallbackVersion(rawJson: string): string {
  let hash = 2166136261;
  for (let i = 0; i < rawJson.length; i++) {
    hash ^= rawJson.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `v-${rawJson.length}-${(hash >>> 0).toString(16)}`;
}

async function fetchNotificationsVersionFromDb(): Promise<string> {
  try {
    const record = await prisma.auditLog.findUnique({
      where: { id: NOTIFICATIONS_CONFIG_RECORD_ID },
      select: { previousState: true, createdAt: true },
    });
    if (!record) return "empty";
    if (record.previousState && record.previousState !== "[]") {
      return record.previousState;
    }
    return `init-${record.createdAt.getTime()}`;
  } catch {
    return "empty";
  }
}

export async function getNotificationsStoreVersion(options?: {
  fresh?: boolean;
}): Promise<string> {
  if (options?.fresh) {
    return fetchNotificationsVersionFromDb();
  }
  return getOrSetCache(
    "notifications:version",
    5_000,
    ["notifications"],
    fetchNotificationsVersionFromDb
  );
}

async function fetchNotificationsFromDb(): Promise<NotificationItem[]> {
  try {
    const record = await prisma.auditLog.findUnique({
      where: { id: NOTIFICATIONS_CONFIG_RECORD_ID },
      select: { newState: true, previousState: true },
    });
    if (!record || !record.newState) {
      return [];
    }
    const ver =
      record.previousState && record.previousState !== "[]"
        ? record.previousState
        : deriveFallbackVersion(record.newState);
    setCacheValue("notifications:version", ver, 5_000, ["notifications"]);
    const parsed = JSON.parse(record.newState);
    if (!Array.isArray(parsed)) return [];
    return parsed as NotificationItem[];
  } catch {
    return [];
  }
}

export async function getNotificationsStore(options?: {
  fresh?: boolean;
}): Promise<NotificationItem[]> {
  if (options?.fresh) {
    return fetchNotificationsFromDb();
  }
  return getOrSetCache(
    "notifications:store",
    15_000,
    ["notifications"],
    fetchNotificationsFromDb
  );
}

export async function saveNotificationsStore(
  items: NotificationItem[]
): Promise<void> {
  // Limita o histórico aos últimos 200 itens para performance máxima
  const trimmed = items.slice(0, 200);
  const payload = JSON.stringify(trimmed);
  const nextVersion = `v-${Date.now()}-${Math.random()
    .toString(36)
    .substring(2, 7)}`;

  // Tenta atualizar diretamente o registro existente sem consultar a tabela User
  const updatedCount = await prisma.auditLog.updateMany({
    where: { id: NOTIFICATIONS_CONFIG_RECORD_ID },
    data: {
      previousState: nextVersion,
      newState: payload,
      summary: `Central de notificações atualizada (${trimmed.length} itens).`,
    },
  });

  if (updatedCount.count === 0) {
    // Registro ainda não existe: busca adminId apenas na criação inicial
    let admin = await prisma.user.findFirst({
      where: { role: "ADMIN" },
      select: { id: true },
    });
    if (!admin) {
      admin = await prisma.user.findFirst({ select: { id: true } });
    }
    const validAdminId = admin ? admin.id : "user-admin";

    await prisma.auditLog.upsert({
      where: { id: NOTIFICATIONS_CONFIG_RECORD_ID },
      update: {
        previousState: nextVersion,
        newState: payload,
        summary: `Central de notificações atualizada (${trimmed.length} itens).`,
      },
      create: {
        id: NOTIFICATIONS_CONFIG_RECORD_ID,
        adminId: validAdminId,
        actionType: "NOTIFICATIONS_CONFIG",
        targetEntity: "Notification",
        targetId: "global",
        summary: `Central de notificações inicializada (${trimmed.length} itens).`,
        previousState: nextVersion,
        newState: payload,
        reason: "Armazenamento unificado de notificações e convites.",
      },
    });
  }

  invalidateCacheTags(["notifications"]);
  setCacheValue("notifications:store", trimmed, 15_000, ["notifications"]);
  setCacheValue("notifications:version", nextVersion, 5_000, ["notifications"]);
}

export async function createNotification(
  notif: Omit<NotificationItem, "id" | "createdAt" | "read">
): Promise<NotificationItem> {
  const store = await getNotificationsStore({ fresh: true });
  const newItem: NotificationItem = {
    ...notif,
    id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    read: false,
    createdAt: new Date().toISOString(),
  };
  const updated = [newItem, ...store];
  await saveNotificationsStore(updated);
  return newItem;
}

export async function getUserNotifications(
  userId?: string | null,
  teamId?: string | null
): Promise<NotificationItem[]> {
  const store = await getNotificationsStore();
  return store.filter((item) => {
    // Notificações globais chegam para todos
    if (item.isGlobal) return true;
    // Notificação direta para o usuário
    if (userId && item.targetUserId === userId) return true;
    // Notificação direta para a escuderia que o usuário gerencia
    if (teamId && item.targetTeamId === teamId) return true;
    return false;
  });
}

