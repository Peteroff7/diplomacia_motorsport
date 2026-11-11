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
    // 1. Carrega instantaneamente do IndexedDB na abertura do site
    readCachedCatalog().then((cat) => {
      if (cat.lastSyncAt) {
        setTeams(cat.teams);
        setDrivers(cat.drivers);
        setCircuits(cat.circuits);
        setLastSyncAt(cat.lastSyncAt);
      }
      // 2. Sincroniza incrementalmente registros modificados em background
      triggerSync(false);
    });

    const handleInvalidate = () => {
      triggerSync(true);
    };
    window.addEventListener("dm:cache-synced", handleInvalidate);
    return () =>
      window.removeEventListener("dm:cache-synced", handleInvalidate);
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
      {isOfflineFallback && lastSyncAt && (
        <div className="border-b border-amber-500/40 bg-amber-950/60 px-4 py-1.5 text-center text-xs text-amber-200">
          <span>
            Modo de contingência ativo: exibindo catálogo local sincronizado em{" "}
            <strong className="font-mono">
              {new Date(lastSyncAt).toLocaleString("pt-BR")}
            </strong>
            .
          </span>
          <button
            onClick={() => triggerSync(false)}
            className="ml-3 inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 font-bold text-amber-300 hover:bg-amber-500/30"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Reconectar</span>
          </button>
        </div>
      )}
      {children}
      {/* Indicador discreto do Cache Persistente IndexedDB no canto inferior */}
      {lastSyncAt && (
        <div className="fixed bottom-3 right-3 z-30 hidden sm:flex items-center gap-2 rounded-full border border-motorsport-border bg-[#0B0E17]/90 px-3 py-1 text-[10px] text-slate-400 shadow-lg backdrop-blur">
          <Database className="h-3 w-3 text-emerald-400" />
          <span>
            Cache IndexedDB v1.1 • Sinc.{" "}
            {new Date(lastSyncAt).toLocaleTimeString("pt-BR")}
          </span>
          <button
            onClick={() => triggerSync(true)}
            title="Forçar sincronização do cache local"
            className="text-slate-400 hover:text-white"
          >
            <RefreshCw
              className={`h-3 w-3 ${isSyncing ? "animate-spin text-red-400" : ""}`}
            />
          </button>
        </div>
      )}
    </CacheContext.Provider>
  );
}

