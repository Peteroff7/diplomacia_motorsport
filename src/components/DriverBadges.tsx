"use client";

import React, { useState } from "react";
import { DriverAchievement } from "@/lib/achievements";
import { Award, Lock, CheckCircle2, Sparkles } from "lucide-react";

interface DriverBadgesProps {
  achievements: DriverAchievement[];
  driverName?: string;
}

export function DriverBadges({
  achievements,
  driverName,
}: DriverBadgesProps) {
  const [filter, setFilter] = useState<"ALL" | "UNLOCKED" | "LOCKED">("ALL");

  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const totalCount = achievements.length;
  const completionPct = Math.round((unlockedCount / totalCount) * 100);

  const filtered = achievements.filter((a) => {
    if (filter === "UNLOCKED") return a.unlocked;
    if (filter === "LOCKED") return !a.unlocked;
    return true;
  });

  return (
    <div className="rounded-3xl border border-motorsport-border bg-motorsport-surface p-6 shadow-xl">
      {/* Cabeçalho de Conquistas */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center border-b border-motorsport-border pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-amber-400" />
            <h2 className="font-display text-base sm:text-lg font-bold uppercase text-white">
              Conquistas e Emblemas de Piloto
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {driverName
              ? `Histórico de feitos oficiais homologados na carreira de ${driverName}.`
              : "Marcos históricos e títulos conquistados na sua trajetória oficial."}
          </p>
        </div>

        {/* Resumo do Progresso */}
        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="font-mono text-sm font-black text-amber-400">
              {unlockedCount} / {totalCount} Desbloqueadas
            </div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              {completionPct}% Concluído
            </div>
          </div>
          <div className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
            <Sparkles className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Barra de Progresso Geral */}
      <div className="mt-4">
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full bg-gradient-to-r from-amber-500 to-yellow-400 transition-all duration-500"
            style={{ width: `${completionPct}%` }}
          />
        </div>
      </div>

      {/* Filtros */}
      <div className="mt-5 flex items-center gap-2 border-b border-motorsport-border/60 pb-3 text-xs">
        <button
          type="button"
          onClick={() => setFilter("ALL")}
          className={`rounded-lg px-3 py-1 font-bold uppercase transition ${
            filter === "ALL"
              ? "bg-white/10 text-white border border-white/20"
              : "text-slate-400 hover:text-white"
          }`}
        >
          Todas ({totalCount})
        </button>
        <button
          type="button"
          onClick={() => setFilter("UNLOCKED")}
          className={`rounded-lg px-3 py-1 font-bold uppercase transition ${
            filter === "UNLOCKED"
              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
              : "text-slate-400 hover:text-white"
          }`}
        >
          Desbloqueadas ({unlockedCount})
        </button>
        <button
          type="button"
          onClick={() => setFilter("LOCKED")}
          className={`rounded-lg px-3 py-1 font-bold uppercase transition ${
            filter === "LOCKED"
              ? "bg-slate-800 text-slate-200 border border-slate-700"
              : "text-slate-400 hover:text-white"
          }`}
        >
          A Conquistar ({totalCount - unlockedCount})
        </button>
      </div>

      {/* Grid de Badges */}
      <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {filtered.map((item) => (
          <div
            key={item.id}
            className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border p-4 transition-all duration-200 ${
              item.unlocked
                ? "border-amber-500/40 bg-gradient-to-br from-[#121626] to-[#0A0D15] shadow-lg shadow-amber-500/5 hover:border-amber-400"
                : "border-motorsport-border/60 bg-[#07090F]/80 opacity-75 grayscale hover:grayscale-0 hover:opacity-100"
            }`}
          >
            {/* Tag de Categoria */}
            <div className="flex items-center justify-between">
              <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-slate-400">
                {item.category}
              </span>
              {item.unlocked ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[9px] font-bold text-emerald-400 border border-emerald-500/30">
                  <CheckCircle2 className="h-2.5 w-2.5" />
                  Conquistado
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 text-[9px] font-bold text-slate-400">
                  <Lock className="h-2.5 w-2.5" />
                  Bloqueado
                </span>
              )}
            </div>

            {/* Ícone e Título */}
            <div className="mt-3 flex items-start gap-3">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl shadow-inner ${
                  item.unlocked
                    ? "border border-amber-500/40 bg-amber-500/10"
                    : "border border-slate-800 bg-slate-900 text-slate-600"
                }`}
              >
                {item.icon}
              </div>
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold uppercase text-white truncate">
                  {item.title}
                </h3>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400 line-clamp-2">
                  {item.description}
                </p>
              </div>
            </div>

            {/* Progresso / Requisito */}
            <div className="mt-3 border-t border-white/5 pt-2 font-mono text-[10px]">
              <span
                className={
                  item.unlocked ? "text-emerald-400 font-bold" : "text-slate-400"
                }
              >
                {item.progressText || (item.unlocked ? "Conquistado" : "Requisito pendente")}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

