import { cookies } from "next/headers";
import { prisma } from "./prisma";
import { serverEnv } from "@/config/env";

export const SESSION_COOKIE_NAME = "dm_active_user_id";
export const ADMIN_SESSION_COOKIE_NAME = "dm_admin_session";

function computeAdminToken(): string {
  // Token determinístico assinado no servidor a partir das variáveis de ambiente
  const raw = `${serverEnv.adminEmail}::${serverEnv.adminPassword}::${serverEnv.adminSessionSecret}`;
  let h1 = 0xdeadbeef ^ raw.length;
  let h2 = 0x41c6ce57 ^ raw.length;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `dm_adm_${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}`;
}

export function getExpectedAdminSessionToken(): string {
  return computeAdminToken();
}

function computeUserSignature(userId: string): string {
  const raw = `user_sess::${userId}::${serverEnv.adminSessionSecret}`;
  let h1 = 0xdeadbeef ^ raw.length;
  let h2 = 0x41c6ce57 ^ raw.length;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}`;
}

export function createUserSessionToken(userId: string): string {
  return `${userId}.${computeUserSignature(userId)}`;
}

export function verifyUserSessionToken(token: string | undefined): string | null {
  if (!token || !token.includes(".")) return null;
  const lastDot = token.lastIndexOf(".");
  const userId = token.slice(0, lastDot);
  const sig = token.slice(lastDot + 1);
  if (!userId || !sig) return null;
  const expectedSig = computeUserSignature(userId);
  if (sig !== expectedSig) return null;
  return userId;
}

export function isAdminAuthenticated(): boolean {
  const cookieStore = cookies();
  const token = cookieStore.get(ADMIN_SESSION_COOKIE_NAME)?.value;
  if (!token) return false;
  return token === computeAdminToken();
}

export async function getAdminUser() {
  if (!isAdminAuthenticated()) return null;
  let admin = await prisma.user.findUnique({
    where: { email: serverEnv.adminEmail },
  });
  if (!admin) {
    admin = await prisma.user.findFirst({
      where: { role: "ADMIN" },
    });
  }
  return admin;
}

export async function getStaffUser(): Promise<{
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "EDITOR";
} | null> {
  const admin = await getAdminUser();
  if (admin) {
    return {
      id: admin.id,
      name: admin.name,
      email: admin.email,
      role: "ADMIN",
    };
  }

  const activeUser = await getActiveUser();
  if (activeUser && activeUser.role === "EDITOR") {
    return {
      id: activeUser.id,
      name: activeUser.name,
      email: activeUser.email,
      role: "EDITOR",
    };
  }

  return null;
}

export async function getActiveUser() {
  const cookieStore = cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const activeId = verifyUserSessionToken(rawToken);

  if (activeId) {
    const user = await prisma.user.findUnique({
      where: { id: activeId },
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
    if (user && (user.role !== "ADMIN" || isAdminAuthenticated())) {
      return user;
    }
  }

  // Sem fallback automático: o usuário precisa efetuar login com sua senha
  return null;
}
