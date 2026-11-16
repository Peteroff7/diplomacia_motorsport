import { prisma } from "./prisma";

interface CacheEntry<T = unknown> {
  value: T;
  expiresAt: number;
  tags: string[];
}

const globalForServerCache = globalThis as unknown as {
  serverCacheStore?: Map<string, CacheEntry>;
  serverCacheInFlight?: Map<string, Promise<unknown>>;
};

const cacheStore =
  globalForServerCache.serverCacheStore ?? new Map<string, CacheEntry>();
const inFlightStore =
  globalForServerCache.serverCacheInFlight ?? new Map<string, Promise<unknown>>();

globalForServerCache.serverCacheStore = cacheStore;
globalForServerCache.serverCacheInFlight = inFlightStore;

export type ServerCacheTag =
  | "season"
  | "standings"
  | "races"
  | "teams"
  | "drivers"
  | "circuits"
  | "sponsors"
  | "notifications"
  | "sync"
  | "user";

const IS_SERVERLESS =
  process.env.NETLIFY === "true" ||
  Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME) ||
  Boolean(process.env.VERCEL);

// Em ambiente serverless multi-instância (Netlify), chaves mutáveis sem versão no próprio
// nome usam micro-TTL (2s) + coalescência de promessas em voo para eliminar N+1/bursts
// concorrentes sem jamais servir estado defasado após mutações em outra instância.
const SERVERLESS_MUTABLE_MAX_TTL_MS = 2_000;

/**
 * Busca um valor no cache em memória do servidor ou executa `fetcher` com deduplicação
 * de requisições concorrentes (evita cache stampede no Neon PostgreSQL).
 * Chaves versionadas por timestamp (ex.: `realtime:race:<id>:<updatedAt>`) mantêm o TTL
 * integral pois a própria chave muda quando o registro sofre alteração no banco.
 */
export async function getOrSetCache<T>(
  key: string,
  ttlMs: number,
  tags: ServerCacheTag[],
  fetcher: () => Promise<T>,
  options?: { isVersionedKey?: boolean; allowServerlessTtl?: boolean }
): Promise<T> {
  const now = Date.now();
  const keepFullTtl =
    options?.isVersionedKey === true ||
    options?.allowServerlessTtl === true ||
    key.startsWith("realtime:race:");
  const effectiveTtlMs =
    IS_SERVERLESS && !keepFullTtl
      ? Math.min(ttlMs, SERVERLESS_MUTABLE_MAX_TTL_MS)
      : ttlMs;

  const existing = cacheStore.get(key);
  if (existing && existing.expiresAt > now) {
    return existing.value as T;
  }

  const inflight = inFlightStore.get(key);
  if (inflight) {
    return inflight as Promise<T>;
  }

  const promise = (async () => {
    try {
      const value = await fetcher();
      cacheStore.set(key, {
        value,
        expiresAt: Date.now() + effectiveTtlMs,
        tags,
      });
      return value;
    } finally {
      inFlightStore.delete(key);
    }
  })();

  inFlightStore.set(key, promise);
  return promise;
}

export function setCacheValue<T>(
  key: string,
  value: T,
  ttlMs: number,
  tags: ServerCacheTag[]
): void {
  cacheStore.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
    tags,
  });
}

export function invalidateCacheKey(key: string): void {
  cacheStore.delete(key);
}

export function invalidateCacheTags(tags: ServerCacheTag[]): void {
  if (!tags.length) return;
  const tagSet = new Set<string>(tags);
  const keysToDelete: string[] = [];
  cacheStore.forEach((entry, key) => {
    if (entry.tags.some((t) => tagSet.has(t))) {
      keysToDelete.push(key);
    }
  });
  for (const key of keysToDelete) {
    cacheStore.delete(key);
  }
}

export function invalidateAllServerCache(): void {
  cacheStore.clear();
}

/**
 * Retorna a temporada ativa com cache curto (30s) e deduplicação concorrente.
 * Invalidado imediatamente em qualquer alteração administrativa de temporada/corrida.
 */
export async function getCachedActiveSeason() {
  return getOrSetCache(
    "season:active",
    30_000,
    ["season"],
    async () => {
      return prisma.season.findFirst({
        where: { status: "ACTIVE" },
      });
    }
  );
}

