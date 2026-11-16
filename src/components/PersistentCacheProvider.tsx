"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import {
  CachedCircuit,
  CachedDriver,
  CachedTeam,
  readCachedCatalog,
  syncPersistentCache,
} from "@/lib/persistent-cache";
import { Database, RefreshCw } from "lucide-react";

interface CacheContextValue {
  lastSyncAt: string | null;
  isOfflineFallback: boolean;
  isSyncing: boolean;
  teams: CachedTeam[];
  drivers: CachedDriver[];
  circuits: CachedCircuit[];
  triggerSync: (forceFull?: boolean) => Promise<void>;
}

const CacheContext = createContext<CacheContextValue>({
  lastSyncAt: null,
  isOfflineFallback: false,
  isSyncing: false,
  teams: [],
  drivers: [],
  circuits: [],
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
  const [teams, setTeams] = useState<CachedTeam[]>([]);
  const [drivers, setDrivers] = useState<CachedDriver[]>([]);
  const [circuits, setCircuits] = useState<CachedCircuit[]>([]);

  async function triggerSync(forceFull = false) {
    setIsSyncing(true);
    try {
      const result = await syncPersistentCache(forceFull);
      const catalog = await readCachedCatalog();
      setTeams(catalog.teams);
      setDrivers(catalog.drivers);
      setCircuits(catalog.circuits);
      setLastSyncAt(result.lastSyncAt);
      setIsOfflineFallback(result.fromFallbackCache);
    } finally {
      setIsSyncing(false);
    }
  }

  useEffect(() => {
    // Carrega o catálogo já persistido localmente no IndexedDB (sem disparar /api/sync automaticamente,
    // pois as páginas já recebem os dados via Server Components e usePersistentCache não possui consumidores ativos).
    // A estrutura de triggerSync(forceFull) permanece disponível para chamadas explícitas sob demanda.
    readCachedCatalog().then((cat) => {
      if (cat.lastSyncAt) {
        setTeams(cat.teams);
        setDrivers(cat.drivers);
        setCircuits(cat.circuits);
        setLastSyncAt(cat.lastSyncAt);
      }
    });
  }, []);

  return (
    <CacheContext.Provider
      value={{
        lastSyncAt,
        isOfflineFallback,
        isSyncing,
        teams,
        drivers,
        circuits,
        triggerSync,
      }}
    >
      {children}
    </CacheContext.Provider>
  );
}

