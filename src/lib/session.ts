import * as React from "react";
import { cookies } from "next/headers";
import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { TEAM_PUBLIC_SELECT } from "./prisma-selects";
import { serverEnv } from "@/config/env";
import { invalidateCacheKey } from "./server-cache";

// Garante uso seguro do React.cache restrito ao ciclo de renderização RSC (React 18 react-server)
const rscCache: <T extends (...args: never[]) => unknown>(fn: T) => T =
  typeof React.cache === "function" ? React.cache : (fn) => fn;

// Coalescência apenas para promessas em voo na mesma requisição (sem TTL entre requisições
// e estritamente isolada por userId autenticado, evitando qualquer vazamento entre sessões).
const inFlightSessionPromises = new Map<string, Promise<unknown>>();

function coalesceInFlight<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inFlightSessionPromises.get(key);
  if (existing) {
    return existing as Promise<T>;
  }
  const promise = fn().finally(() => {
    inFlightSessionPromises.delete(key);
  });
  inFlightSessionPromises.set(key, promise);
  return promise;
}

export const NAVBAR_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  avatarUrl: true,
  ownedTeam: {
    select: {
      id: true,
      name: true,
      shortName: true,
      primaryColor: true,
      status: true,
    },
  },
  driver: {
    select: {
      id: true,
      name: true,
      code: true,
      number: true,
    },
  },
} satisfies Prisma.UserSelect;

export const ACTIVE_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  avatarUrl: true,
  passwordHash: true,
  ownedTeam: {
    select: TEAM_PUBLIC_SELECT,
  },
  driver: {
    select: {
      id: true,
      userId: true,
      name: true,
      code: true,
      number: true,
      nationality: true,
      level: true,
      xp: true,
      availablePoints: true,
      seasonPointsSpent: true,
      isTitular: true,
      teamId: true,
      team: {
        select: TEAM_PUBLIC_SELECT,
      },
    },
  },
} satisfies Prisma.UserSelect;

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

interface CookieReader {
  cookies?: {
    get(name: string): { value?: string } | undefined;
  };
}

export function isAdminAuthenticated(req?: CookieReader): boolean {
  try {
    const token = req?.cookies
      ? req.cookies.get(ADMIN_SESSION_COOKIE_NAME)?.value
      : cookies().get(ADMIN_SESSION_COOKIE_NAME)?.value;
    if (!token) return false;
    return token === computeAdminToken();
  } catch {
    return false;
  }
}

export function getSessionUserId(req?: CookieReader): string | null {
  try {
    const rawToken = req?.cookies
      ? req.cookies.get(SESSION_COOKIE_NAME)?.value
      : cookies().get(SESSION_COOKIE_NAME)?.value;
    return verifyUserSessionToken(rawToken);
  } catch {
    return null;
  }
}

export function invalidateUserSessionCache(userId?: string | null): void {
  if (userId) {
    invalidateCacheKey(`user:session:${userId}`);
  }
  invalidateCacheKey("user:admin");
}

const fetchAdminUserFromDb = rscCache(async () => {
  return coalesceInFlight("admin:user", async () => {
    const selectAdmin = {
      id: true,
      name: true,
      email: true,
      role: true,
    } satisfies Prisma.UserSelect;

    let admin = await prisma.user.findUnique({
      where: { email: serverEnv.adminEmail },
      select: selectAdmin,
    });
    if (!admin) {
      admin = await prisma.user.findFirst({
        where: { role: "ADMIN" },
        select: selectAdmin,
      });
    }
    return admin;
  });
});

export async function getAdminUser() {
  if (!isAdminAuthenticated()) return null;
  return fetchAdminUserFromDb();
}

const fetchNavbarUserById = rscCache(async (activeId: string) => {
  // Se a consulta completa (activeUser) já estiver em voo para este mesmo ID na mesma requisição,
  // reaproveita a promessa sem disparar segunda query ao banco.
  const inflightFull = inFlightSessionPromises.get(`active:${activeId}`) as
    | Promise<Prisma.UserGetPayload<{ select: typeof NAVBAR_USER_SELECT }> | null>
    | undefined;
  if (inflightFull) {
    return inflightFull;
  }

  return coalesceInFlight(`navbar:${activeId}`, () =>
    prisma.user.findUnique({
      where: { id: activeId },
      select: NAVBAR_USER_SELECT,
    })
  );
});

/**
 * Consulta enxuta de sessão exclusiva para o Navbar / RootLayout e telas que
 * precisam apenas da identificação básica do usuário, equipe e piloto.
 * Não carrega carros, atributos de pilotos, histórico nem imagens Base64.
 */
export async function getNavbarUser() {
  const activeId = getSessionUserId();

  if (activeId) {
    const user = await fetchNavbarUserById(activeId);
    if (user && (user.role !== "ADMIN" || isAdminAuthenticated())) {
      return user;
    }
  }

  return null;
}

const fetchActiveUserById = rscCache(async (activeId: string) => {
  return coalesceInFlight(`active:${activeId}`, () =>
    prisma.user.findUnique({
      where: { id: activeId },
      select: ACTIVE_USER_SELECT,
    })
  );
});

export async function getActiveUser() {
  const activeId = getSessionUserId();

  if (activeId) {
    const user = await fetchActiveUserById(activeId);
    if (user && (user.role !== "ADMIN" || isAdminAuthenticated())) {
      return user;
    }
  }

  // Sem fallback automático: o usuário precisa efetuar login com sua senha
  return null;
}

export const getStaffUser = rscCache(
  async (
    preloadedUser?: {
      id: string;
      name: string;
      email: string;
      role: string;
    } | null
  ): Promise<{
    id: string;
    name: string;
    email: string;
    role: "ADMIN" | "EDITOR";
  } | null> => {
    const admin = await getAdminUser();
    if (admin) {
      return {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role: "ADMIN",
      };
    }

    const activeUser =
      preloadedUser !== undefined ? preloadedUser : await getActiveUser();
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
);
