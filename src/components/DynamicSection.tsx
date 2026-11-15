"use client";

import React, { useEffect, useState, useCallback } from "react";
import { RefreshCw, AlertCircle, Clock } from "lucide-react";

export type DynamicLoadingMessage =
  | "Carregando dados..."
  | "Carregando classificação..."
  | "Atualizando calendário..."
  | "Buscando resultados...";

interface DynamicSectionProps {
  section:
    | "standings"
    | "calendar"
    | "race_results"
    | "garage"
    | "registrations"
    | "career";
  loadingMessage: DynamicLoadingMessage;
  queryParams?: Record<string, string>;
  skeletonRows?: number;
  children: React.ReactNode;
}

const SESSION_WARM_KEY_PREFIX = "dm_dynamic_warm_v1_";

export function DynamicSection({
  section,
  loadingMessage,
  queryParams,
  skeletonRows = 3,
  children,
}: DynamicSectionProps) {
  const cacheKey = `${SESSION_WARM_KEY_PREFIX}${section}_${JSON.stringify(
    queryParams || {}
  )}`;

  const [status, setStatus] = useState<
    "LOADING" | "REVALIDATING" | "READY" | "ERROR"
  >("READY");
  const [hasPreviousSnapshot, setHasPreviousSnapshot] = useState(true);

  const verifySection = useCallback(
    async (isBackgroundRevalidate = false) => {
      if (isBackgroundRevalidate) {
        setStatus("REVALIDATING");
      } else {
        setStatus("LOADING");
      }

      const maxAutoRetries = 2;
      for (let attempt = 0; attempt <= maxAutoRetries; attempt++) {
        try {
          if (attempt > 0) {
            await new Promise((r) => setTimeout(r, 900 * attempt));
          }

          const qs = new URLSearchParams({ section, ...(queryParams || {}) });
          const res = await fetch(`/api/dynamic?${qs.toString()}`, {
            cache: "no-store",
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();

          const updatedIso = data.serverUpdatedAt || new Date().toISOString();
          setHasPreviousSnapshot(true);
          setStatus("READY");

          try {
            sessionStorage.setItem(cacheKey, updatedIso);
          } catch {
            // Ignora restrições de storage privado
          }
          return;
        } catch {
          if (attempt === maxAutoRetries) {
            setStatus("ERROR");
          }
        }
      }
    },
    [section, queryParams, cacheKey]
  );

  useEffect(() => {
    // O conteúdo já chega renderizado pelo Server Component (SSR) na abertura da página.
    // Evita disparar uma segunda requisição duplicada para /api/dynamic na montagem.
    try {
      sessionStorage.setItem(cacheKey, new Date().toISOString());
    } catch {
      // Ignora restrições de storage privado
    }
  }, [cacheKey]);

  if (status === "LOADING") {
    return (
      <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 shadow-xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-400">
            <Clock className="h-4 w-4 animate-pulse" />
            <span>{loadingMessage}</span>
          </div>
        </div>

        <div className="mb-4 h-1 w-full overflow-hidden rounded-full bg-slate-800">
          <div className="h-full w-2/3 animate-pulse rounded-full bg-gradient-to-r from-motorsport-red via-amber-500 to-motorsport-red" />
        </div>

        <div className="space-y-3">
          {Array.from({ length: skeletonRows }).map((_, idx) => (
            <div
              key={idx}
              className="h-12 w-full animate-pulse rounded-xl border border-motorsport-border/60 bg-[#0B0E17]"
            />
          ))}
        </div>
      </div>
    );
  }

  if (status === "ERROR") {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-500/40 bg-red-950/20 px-5 py-4 text-xs text-red-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-400" />
            <span>
              Não foi possível atualizar esta seção no momento ({loadingMessage}).
            </span>
          </div>
          <button
            onClick={() => verifySection(false)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-motorsport-red px-3.5 py-1.5 font-bold uppercase text-white hover:bg-red-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Tentar novamente</span>
          </button>
        </div>
        {hasPreviousSnapshot && children}
      </div>
    );
  }

  return <div className="relative">{children}</div>;
}
