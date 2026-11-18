"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import {
  CachedCircuit,
  CachedDriver,
  CachedStanding,
  CachedTeam,
  CachedSeason,
  readCachedCatalog,
  syncPersistentCache,
} from "@/lib/persistent-cache";

interface CacheContextValue {
  lastSyncAt: string | null;
  isOfflineFallback: boolean;
  isSyncing: boolean;
  isReady: boolean;
  teams: CachedTeam[];
  drivers: CachedDriver[];
  circuits: CachedCircuit[];
  standings: CachedStanding[];
  activeSeason: CachedSeason | null;
  triggerSync: (forceFull?: boolean) => Promise<void>;
}

const CacheContext = createContext<CacheContextValue>({
  lastSyncAt: null,
  isOfflineFallback: false,
  isSyncing: false,
  isReady: false,
  teams: [],
  drivers: [],
  circuits: [],
  standings: [],
  activeSeason: null,
  triggerSync: async () => {},
});

export function usePersistentCache() {
  return useContext(CacheContext);
}

export function PersistentCacheProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [isOfflineFallback, setIsOfflineFallback] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [teams, setTeams] = useState<CachedTeam[]>([]);
  const [drivers, setDrivers] = useState<CachedDriver[]>([]);
  const [circuits, setCircuits] = useState<CachedCircuit[]>([]);
  const [standings, setStandings] = useState<CachedStanding[]>([]);
  const [activeSeason, setActiveSeason] = useState<CachedSeason | null>(null);

  const syncingRef = useRef(false);

  const loadFromIDB = useCallback(async () => {
    try {
      const catalog = await readCachedCatalog();
      setTeams(catalog.teams);
      setDrivers(catalog.drivers);
      setCircuits(catalog.circuits);
      setStandings(catalog.standings);
      setActiveSeason(catalog.activeSeason);
      setLastSyncAt(catalog.lastSyncAt);
      setIsReady(true);
      return catalog;
    } catch {
      setIsReady(true);
      return null;
    }
  }, []);

  const triggerSync = useCallback(
    async (forceFull = false) => {
      if (syncingRef.current) return;
      syncingRef.current = true;
      setIsSyncing(true);
      try {
        const result = await syncPersistentCache(forceFull);
        await loadFromIDB();
        setIsOfflineFallback(result.fromFallbackCache);
      } finally {
        syncingRef.current = false;
        setIsSyncing(false);
      }
    },
    [loadFromIDB]
  );

  useEffect(() => {
    // 1. Carregamento imediato do IndexedDB (< 5ms)
    loadFromIDB().then((catalog) => {
      // 2. Dispara sincronização diferencial em segundo plano se o cache for novo ou requerer verificação
      const now = Date.now();
      const lastSyncTime = catalog?.lastSyncAt
        ? Date.parse(catalog.lastSyncAt)
        : 0;
      if (!lastSyncTime || now - lastSyncTime > 20_000) {
        triggerSync(false);
      }
    });

    // 3. Ouvinte de eventos de sincronização interna
    const handleSyncEvent = () => {
      loadFromIDB();
    };
    window.addEventListener("dm:cache-synced", handleSyncEvent);

    // 4. Verificação sob demanda ao retomar foco na janela
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        triggerSync(false);
      }
    };
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      window.removeEventListener("dm:cache-synced", handleSyncEvent);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [loadFromIDB, triggerSync]);

  return (
    <CacheContext.Provider
      value={{
        lastSyncAt,
        isOfflineFallback,
        isSyncing,
        isReady,
        teams,
        drivers,
        circuits,
        standings,
        activeSeason,
        triggerSync,
      }}
    >
      {children}
    </CacheContext.Provider>
  );
}
