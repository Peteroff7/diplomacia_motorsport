"use client";

import React, { useEffect, useState } from "react";
import { Wifi, Database, Radio } from "lucide-react";

interface SeasonRouteLoadingProps {
  title: string;
  subtitle: string;
  contextualMessage: string;
  cardsCount?: number;
}

export function SeasonRouteLoading({
  title,
  subtitle,
  contextualMessage,
  cardsCount = 4,
}: SeasonRouteLoadingProps) {
  const [phase, setPhase] = useState<"CONNECTING" | "CONTEXT" | "COLD_START">(
    "CONNECTING"
  );

  useEffect(() => {
    const t1 = setTimeout(() => setPhase("CONTEXT"), 350);
    const t2 = setTimeout(() => setPhase("COLD_START"), 1400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  return (
    <div className="space-y-6">
      {/* Cabeçalho Skeleton */}
      <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-motorsport-red">
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              <span>Telemetria da Temporada • Sincronização em Tempo Real</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-black uppercase text-white">
              {title}
            </h1>
            <p className="text-xs text-slate-400">{subtitle}</p>
          </div>

          <div className="flex items-center gap-2.5 rounded-xl border border-motorsport-border bg-[#08090E] px-4 py-2.5 text-xs">
            {phase === "COLD_START" ? (
              <Database className="h-4 w-4 animate-bounce text-amber-400" />
            ) : (
              <Wifi className="h-4 w-4 animate-pulse text-red-400" />
            )}
            <span className="font-bold uppercase tracking-wider text-slate-200">
              {phase === "CONNECTING"
                ? "Conectando ao servidor..."
                : phase === "COLD_START"
                ? "Despertando Banco de Dados (Cold Start)..."
                : contextualMessage}
            </span>
          </div>
        </div>

        {phase === "COLD_START" && (
          <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-950/20 px-4 py-3 text-xs text-amber-200">
            <strong>Aguardando Cold Start do Servidor de Banco de Dados:</strong>{" "}
            O banco de dados Neon está saindo do modo de suspensão para buscar os
            dados mais recentes do andamento da temporada (pontuação, corridas,
            evolução de carros e pilotos). Isso leva apenas alguns segundos na
            primeira conexão.
          </div>
        )}

        <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div className="h-full w-2/3 animate-pulse rounded-full bg-gradient-to-r from-motorsport-red via-amber-500 to-motorsport-red" />
        </div>
      </div>

      {/* Blocos de Skeleton */}
      <div className="grid gap-4 sm:grid-cols-2">
        {Array.from({ length: cardsCount }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 space-y-3"
          >
            <div className="h-4 w-1/3 animate-pulse rounded bg-slate-800" />
            <div className="h-12 w-full animate-pulse rounded-xl bg-[#0B0E17]" />
            <div className="h-12 w-full animate-pulse rounded-xl bg-[#0B0E17]" />
            <div className="h-12 w-4/5 animate-pulse rounded-xl bg-[#0B0E17]" />
          </div>
        ))}
      </div>
    </div>
  );
}

