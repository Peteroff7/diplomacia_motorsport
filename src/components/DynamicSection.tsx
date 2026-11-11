"use client";

import React, { useEffect, useState, useCallback } from "react";
import { RefreshCw, AlertCircle, Wifi } from "lucide-react";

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
    | "registrations";
  loadingMessage: DynamicLoadingMessage;
  queryParams?: Record<string, string>;
  skeletonRows?: number;
  children: React.ReactNode;
}

/**
 * Container de Carregamento Sob Demanda por Seção (Melhoria 3)
 * - Cada seção possui seu próprio estado de carregamento independente sem bloquear a página.
 * - Exibe skeletons e mensagens contextuais ("Conectando ao servidor...", "Carregando classificação...", "Atualizando calendário...", "Buscando resultados...").
 * - Em caso de falha de conexão, exibe opção "Tentar novamente" e indica claramente a última atualização caso exiba dados anteriores.
 */
export function DynamicSection({
  section,
  loadingMessage,
  queryParams,
  skeletonRows = 3,
  children,
}: DynamicSectionProps) {
  const [status, setStatus] = useState<"CONNECTING" | "LOADING" | "READY" | "ERROR">(
    "CONNECTING"
  );
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [hasPreviousSnapshot, setHasPreviousSnapshot] = useState(false);

  const verifySection = useCallback(async () => {
    setStatus("CONNECTING");
    const stepTimer = setTimeout(() => {
      setStatus((prev) => (prev === "CONNECTING" ? "LOADING" : prev));
    }, 140);

    try {
      const qs = new URLSearchParams({ section, ...(queryParams || {}) });
      const res = await fetch(`/api/dynamic?${qs.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      clearTimeout(stepTimer);
      setLastUpdatedAt(data.serverUpdatedAt || new Date().toISOString());
      setHasPreviousSnapshot(true);
      setStatus("READY");
    } catch {
      clearTimeout(stepTimer);
      setStatus("ERROR");
    }
  }, [section, queryParams]);

  useEffect(() => {
    verifySection();
  }, [verifySection]);

  if (status === "CONNECTING" || status === "LOADING") {
    return (
      <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-400">
            <Wifi className="h-4 w-4 animate-pulse" />
            <span>
              {status === "CONNECTING"
                ? "Conectando ao servidor..."
                : loadingMessage}
            </span>
          </div>
          <span className="font-mono text-[10px] text-slate-500">
            Sincronizando dados em tempo real
          </span>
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
              Falha ao consultar dados dinâmicos no servidor ({loadingMessage}).
              {hasPreviousSnapshot && lastUpdatedAt && (
                <strong className="ml-1 font-mono text-amber-300">
                  Exibindo última leitura de{" "}
                  {new Date(lastUpdatedAt).toLocaleTimeString("pt-BR")}.
                </strong>
              )}
            </span>
          </div>
          <button
            onClick={verifySection}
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
      {lastUpdatedAt && (
        <div className="mb-2 flex items-center justify-end gap-2 text-[10px] font-mono text-slate-500">
          <span>
            Dados competitivos verificados às{" "}
            {new Date(lastUpdatedAt).toLocaleTimeString("pt-BR")}
          </span>
          <button
            onClick={verifySection}
            title="Atualizar seção"
            className="inline-flex items-center gap-1 text-slate-400 hover:text-white"
          >
            <RefreshCw className="h-3 w-3" />
          </button>
        </div>
      )}
      {children}
    </div>
  );
}

