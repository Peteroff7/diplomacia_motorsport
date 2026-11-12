"use client";

import React from "react";
import { Radio, Clock } from "lucide-react";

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
  return (
    <div className="space-y-6">
      {/* Cabeçalho Skeleton */}
      <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-motorsport-red">
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              <span>Diplomacia Motorsport • Temporada Oficial</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-black uppercase text-white">
              {title}
            </h1>
            <p className="text-xs text-slate-400">{subtitle}</p>
          </div>

          <div className="flex items-center gap-2.5 rounded-xl border border-motorsport-border bg-[#08090E] px-4 py-2.5 text-xs">
            <Clock className="h-4 w-4 animate-pulse text-red-400" />
            <span className="font-bold uppercase tracking-wider text-slate-200">
              {contextualMessage}
            </span>
          </div>
        </div>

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

