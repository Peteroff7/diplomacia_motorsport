"use client";

import React, { useEffect, useState, useCallback } from "react";
import { RefreshCw, AlertCircle, Wifi, Database, Clock } from "lucide-react";

export type DynamicLoadingMessage =
  | "Conectando ao servidor..."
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

/**
 * Container de Carregamento Sob Demanda por Seção com Resiliência a Cold Start (Neon DB / Serverless)
 * - Cada seção possui seu próprio estado de carregamento independente sem bloquear a página.
 * - Detecta atrasos >1.2s típicos de Cold Start do banco de dados serverless (Neon) e exibe feedback claro de sincronização da temporada.
 * - Realiza retentativas automáticas silenciosas durante o despertar do banco antes de exibir erro.
 */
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
    "CONNECTING" | "LOADING" | "COLD_START" | "REVALIDATING" | "READY" | "ERROR"
  >("CONNECTING");
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [hasPreviousSnapshot, setHasPreviousSnapshot] = useState(false);
  const [retryAttempt, setRetryAttempt] = useState(0);

  const verifySection = useCallback(
    async (isBackgroundRevalidate = false) => {
      let stepTimer: ReturnType<typeof setTimeout> | null = null;
      let coldStartTimer: ReturnType<typeof setTimeout> | null = null;

      if (isBackgroundRevalidate) {
        setStatus("REVALIDATING");
      } else {
        setStatus("CONNECTING");
        stepTimer = setTimeout(() => {
          setStatus((prev) => (prev === "CONNECTING" ? "LOADING" : prev));
        }, 180);
        coldStartTimer = setTimeout(() => {
          setStatus((prev) =>
            prev === "CONNECTING" || prev === "LOADING" ? "COLD_START" : prev
          );
        }, 1200);
      }

      const maxAutoRetries = 2;
      for (let attempt = 0; attempt <= maxAutoRetries; attempt++) {
        try {
          if (attempt > 0) {
            setRetryAttempt(attempt);
            setStatus("COLD_START");
            await new Promise((r) => setTimeout(r, 900 * attempt));
          }

          const qs = new URLSearchParams({ section, ...(queryParams || {}) });
          const res = await fetch(`/api/dynamic?${qs.toString()}`, {
            cache: "no-store",
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();

          if (stepTimer) clearTimeout(stepTimer);
          if (coldStartTimer) clearTimeout(coldStartTimer);

          const updatedIso = data.serverUpdatedAt || new Date().toISOString();
          setLastUpdatedAt(updatedIso);
          setHasPreviousSnapshot(true);
          setRetryAttempt(0);
          setStatus("READY");

          try {
            sessionStorage.setItem(cacheKey, updatedIso);
          } catch {
            // Ignora restrições de storage privado
          }
          return;
        } catch {
          if (attempt === maxAutoRetries) {
            if (stepTimer) clearTimeout(stepTimer);
            if (coldStartTimer) clearTimeout(coldStartTimer);
            setStatus("ERROR");
          }
        }
      }
    },
    [section, queryParams, cacheKey]
  );

  useEffect(() => {
    let warmTimestamp: string | null = null;
    try {
      warmTimestamp = sessionStorage.getItem(cacheKey);
    } catch {
      warmTimestamp = null;
    }

    if (warmTimestamp) {
      setLastUpdatedAt(warmTimestamp);
      setHasPreviousSnapshot(true);
      verifySection(true);
    } else {
      verifySection(false);
    }
  }, [cacheKey, verifySection]);

  if (
    status === "CONNECTING" ||
    status === "LOADING" ||
    status === "COLD_START"
  ) {
    return (
      <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 shadow-xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-400">
            {status === "COLD_START" ? (
              <Database className="h-4 w-4 animate-bounce text-amber-400" />
            ) : (
              <Wifi className="h-4 w-4 animate-pulse" />
            )}
            <span>
              {status === "CONNECTING"
                ? "Conectando ao servidor..."
                : status === "COLD_START"
                ? `${loadingMessage} (Despertando Banco de Dados da Temporada...)`
                : loadingMessage}
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-slate-400">
            <Clock className="h-3 w-3 text-motorsport-red" />
            {status === "COLD_START"
              ? retryAttempt > 0
                ? `Aguardando cold start do servidor (tentativa ${retryAttempt}/2)...`
                : "Sincronizando dados atualizados da temporada..."
              : "Sincronizando dados em tempo real"}
          </span>
        </div>

        {status === "COLD_START" && (
          <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-950/20 px-4 py-2.5 text-[11px] text-amber-200">
            O servidor de banco de dados está saindo do modo de espera (Cold
            Start). As tabelas do campeonato, resultados e evolução da temporada
            serão exibidos em instantes.
          </div>
        )}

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
              O servidor demorou mais que o esperado para responder (
              {loadingMessage}).
              {hasPreviousSnapshot && lastUpdatedAt && (
                <strong className="ml-1 font-mono text-amber-300">
                  Exibindo última leitura da temporada às{" "}
                  {new Date(lastUpdatedAt).toLocaleTimeString("pt-BR")}.
                </strong>
              )}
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

  return (
    <div className="relative">
      <div className="mb-2 flex items-center justify-end gap-2 text-[10px] font-mono text-slate-500">
        {status === "REVALIDATING" ? (
          <span className="inline-flex items-center gap-1.5 text-amber-400">
            <RefreshCw className="h-3 w-3 animate-spin" />
            <span>Sincronizando andamento da temporada...</span>
          </span>
        ) : (
          lastUpdatedAt && (
            <span>
              Temporada sincronizada às{" "}
              {new Date(lastUpdatedAt).toLocaleTimeString("pt-BR")}
            </span>
          )
        )}
        <button
          onClick={() => verifySection(false)}
          title="Forçar atualização dos dados da temporada"
          className="inline-flex items-center gap-1 text-slate-400 hover:text-white"
        >
          <RefreshCw className="h-3 w-3" />
        </button>
      </div>
      {children}
    </div>
  );
}
