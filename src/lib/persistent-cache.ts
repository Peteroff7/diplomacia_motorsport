"use client";

/**
 * Sistema de Cache Persistente (Melhoria 2)
 * - IndexedDB para dados estruturados públicos (Escuderias, Pilotos, Circuitos e Metadados de Versão/Sincronização).
 * - Cache Storage para imagens, logotipos e arquivos estáticos.
 * - Sincronização incremental por timestamp (atualiza apenas registros modificados).
 * - Preserva dados válidos quando o backend falha (nunca apaga cache válido em erro de rede).
 * - Nunca armazena dados privados, administrativos ou credenciais.
 */

const DB_NAME = "diplomacia_motorsport_idb_v1";
const DB_VERSION = 1;
const STATIC_CACHE_NAME = "dm-static-assets-v1";
const CACHE_SCHEMA_VERSION = "1.1.0";

export interface CachedTeam {
  id: string;
  name: string;
  shortName: string;
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  foundedSeason: number;
  updatedAt: string;
}

export interface CachedDriver {
  id: string;
  name: string;
  code: string;
  number: number;
  nationality: string;
  avatarUrl: string | null;
  level: number;
  isTitular: boolean;
  careerWins: number;
  careerPodiums: number;
  careerPoles: number;
  careerFastestLaps: number;
  careerRaces: number;
  careerPoints: number;
  careerChampionships: number;
  teamId: string | null;
  teamName: string | null;
  teamShortName: string | null;
  teamColor: string | null;
  overall: number;
  updatedAt: string;
}

export interface CachedCircuit {
  id: string;
  name: string;
  country: string;
  countryCode: string;
  city: string;
  imageUrl: string | null;
  svgPath: string | null;
  lengthKm: number;
  laps: number;
  corners: number;
  baseLapTimeMs: number;
  straightRatio: number;
  overtakingDifficulty: number;
  tireWearRate: number;
  weightAero: number;
  weightEngine: number;
  weightTires: number;
  weightChassis: number;
  lapRecordTimeMs: number | null;
  lapRecordDriverName: string | null;
  lapRecordSeason: number | null;
  updatedAt: string;
}

export interface CacheMeta {
  key: string;
  schemaVersion: string;
  lastSyncAt: string;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB indisponível neste ambiente."));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("teams")) {
        db.createObjectStore("teams", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("drivers")) {
        db.createObjectStore("drivers", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("circuits")) {
        db.createObjectStore("circuits", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("meta")) {
        db.createObjectStore("meta", { keyPath: "key" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function getAllFromStore<T>(
  db: IDBDatabase,
  storeName: string
): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

async function getMeta(db: IDBDatabase): Promise<CacheMeta | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("meta", "readonly");
    const store = tx.objectStore("meta");
    const req = store.get("sync_state");
    req.onsuccess = () => resolve((req.result as CacheMeta) || null);
    req.onerror = () => reject(req.error);
  });
}

/** Armazena imagens e arquivos estáticos reais no Cache Storage do navegador */
export async function cacheStaticAssets(urls: (string | null | undefined)[]) {
  if (typeof window === "undefined" || !("caches" in window)) return;
  const validUrls = urls.filter((u): u is string => {
    if (!u) return false;
    const trimmed = u.trim();
    if (!trimmed || trimmed.startsWith("{") || trimmed.startsWith("data:")) {
      return false;
    }
    return (
      trimmed.startsWith("http://") ||
      trimmed.startsWith("https://") ||
      trimmed.startsWith("/")
    );
  });
  if (validUrls.length === 0) return;

  try {
    const cache = await window.caches.open(STATIC_CACHE_NAME);
    await Promise.allSettled(
      validUrls.map(async (url) => {
        const matched = await cache.match(url);
        if (!matched) {
          const response = await fetch(url, { mode: "no-cors" });
          if (response) {
            await cache.put(url, response);
          }
        }
      })
    );
  } catch {
    // Falhas em imagens individuais não interrompem o cache estruturado
  }
}

/** Lê todo o snapshot atualmente salvo no IndexedDB */
export async function readCachedCatalog(): Promise<{
  teams: CachedTeam[];
  drivers: CachedDriver[];
  circuits: CachedCircuit[];
  lastSyncAt: string | null;
  schemaVersion: string | null;
}> {
  try {
    const db = await openDatabase();
    const [teams, drivers, circuits, meta] = await Promise.all([
      getAllFromStore<CachedTeam>(db, "teams"),
      getAllFromStore<CachedDriver>(db, "drivers"),
      getAllFromStore<CachedCircuit>(db, "circuits"),
      getMeta(db),
    ]);
    db.close();
    return {
      teams,
      drivers,
      circuits,
      lastSyncAt: meta?.lastSyncAt || null,
      schemaVersion: meta?.schemaVersion || null,
    };
  } catch {
    return {
      teams: [],
      drivers: [],
      circuits: [],
      lastSyncAt: null,
      schemaVersion: null,
    };
  }
}

/**
 * Sincroniza IndexedDB + Cache Storage com o backend (/api/sync).
 * Em caso de falha na conexão, preserva integralmente os dados válidos já armazenados.
 */
export async function syncPersistentCache(forceFull = false): Promise<{
  synced: boolean;
  fromFallbackCache: boolean;
  lastSyncAt: string | null;
  counts: { teams: number; drivers: number; circuits: number };
}> {
  const existing = await readCachedCatalog();

  // Evita chamadas repetitivas a /api/sync durante navegação entre páginas se já sincronizou nos últimos 60s
  if (
    !forceFull &&
    existing.lastSyncAt &&
    existing.schemaVersion === CACHE_SCHEMA_VERSION
  ) {
    const elapsedMs = Date.now() - Date.parse(existing.lastSyncAt);
    if (!isNaN(elapsedMs) && elapsedMs >= 0 && elapsedMs < 60_000) {
      return {
        synced: true,
        fromFallbackCache: false,
        lastSyncAt: existing.lastSyncAt,
        counts: {
          teams: existing.teams.length,
          drivers: existing.drivers.length,
          circuits: existing.circuits.length,
        },
      };
    }
  }

  try {
    const useIncremental =
      !forceFull &&
      existing.lastSyncAt &&
      existing.schemaVersion === CACHE_SCHEMA_VERSION;

    const url = useIncremental
      ? `/api/sync?since=${encodeURIComponent(existing.lastSyncAt!)}`
      : `/api/sync`;

    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) {
      throw new Error(`Status ${res.status}`);
    }

    const payload = await res.json();
    const db = await openDatabase();

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        ["teams", "drivers", "circuits", "meta"],
        "readwrite"
      );
      const teamStore = tx.objectStore("teams");
      const driverStore = tx.objectStore("drivers");
      const circuitStore = tx.objectStore("circuits");
      const metaStore = tx.objectStore("meta");

      // Atualiza apenas registros modificados (ou insere novos)
      for (const t of payload.teams || []) {
        teamStore.put(t);
      }
      for (const d of payload.drivers || []) {
        driverStore.put(d);
      }
      for (const c of payload.circuits || []) {
        circuitStore.put(c);
      }

      // Remove registros que foram excluídos ou desativados no servidor (ex: limpeza de pilotos)
      if (payload.activeIds) {
        const activeTeamSet = new Set<string>(payload.activeIds.teams || []);
        for (const oldTeam of existing.teams) {
          if (!activeTeamSet.has(oldTeam.id)) {
            teamStore.delete(oldTeam.id);
          }
        }
        const activeDriverSet = new Set<string>(
          payload.activeIds.drivers || []
        );
        for (const oldDrv of existing.drivers) {
          if (!activeDriverSet.has(oldDrv.id)) {
            driverStore.delete(oldDrv.id);
          }
        }
      }

      metaStore.put({
        key: "sync_state",
        schemaVersion: payload.schemaVersion || CACHE_SCHEMA_VERSION,
        lastSyncAt: payload.serverTimestamp || new Date().toISOString(),
      });

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    db.close();

    // Sincroniza imagens e logotipos no Cache Storage
    const imageUrls: (string | null | undefined)[] = [
      ...(payload.teams || []).map((t: CachedTeam) => t.logoUrl),
      ...(payload.drivers || []).map((d: CachedDriver) => d.avatarUrl),
      ...(payload.circuits || []).map((c: CachedCircuit) => c.imageUrl),
    ];
    await cacheStaticAssets(imageUrls);

    const updatedCatalog = await readCachedCatalog();
    return {
      synced: true,
      fromFallbackCache: false,
      lastSyncAt: updatedCatalog.lastSyncAt,
      counts: {
        teams: updatedCatalog.teams.length,
        drivers: updatedCatalog.drivers.length,
        circuits: updatedCatalog.circuits.length,
      },
    };
  } catch {
    // Falha de rede: não apaga o cache válido e retorna o estado persistido
    return {
      synced: false,
      fromFallbackCache: true,
      lastSyncAt: existing.lastSyncAt,
      counts: {
        teams: existing.teams.length,
        drivers: existing.drivers.length,
        circuits: existing.circuits.length,
      },
    };
  }
}

/** Marca o estado local de sincronização como expirado e notifica ouvintes sem disparar fetch de rede automático */
export async function invalidatePersistentCache() {
  if (typeof window === "undefined") return;
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(["meta"], "readwrite");
      tx.objectStore("meta").delete("sync_state");
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // Ignora se IndexedDB não estiver disponível
  }
  window.dispatchEvent(new CustomEvent("dm:cache-synced"));
}

