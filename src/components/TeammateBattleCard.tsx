"use client";

import React from "react";
import Link from "next/link";
import { Swords, Trophy, Zap, Shield, Flag, Award } from "lucide-react";

export interface TeammateBattleDriver {
  id: string;
  name: string;
  code: string;
  number: number;
  avatarUrl?: string | null;
  overall: number;
}

export interface TeammateBattleStats {
  racesTogether: number;
  qualifyH2H: { driverA: number; driverB: number };
  raceH2H: { driverA: number; driverB: number };
  points: { driverA: number; driverB: number };
  podiums: { driverA: number; driverB: number };
  wins: { driverA: number; driverB: number };
  fastestLaps: { driverA: number; driverB: number };
}

interface TeammateBattleCardProps {
  driverA: TeammateBattleDriver;
  driverB: TeammateBattleDriver;
  teamColor?: string;
  teamName: string;
  stats: TeammateBattleStats;
}

interface DualBarProps {
  label: string;
  valA: number;
  valB: number;
  teamColor?: string;
  unit?: string;
}

function DualBar({ label, valA, valB, teamColor = "#E10600", unit = "" }: DualBarProps) {
  const sum = valA + valB;
  const pctA = sum === 0 ? 50 : Math.round((valA / sum) * 100);
  const pctB = sum === 0 ? 50 : 100 - pctA;

  const aWins = valA > valB;
  const bWins = valB > valA;

  return (
    <div className="space-y-1.5 py-2">
      <div className="flex items-center justify-between text-xs font-mono">
        <span
          className={`font-black text-sm ${
            aWins ? "text-emerald-400 font-black" : "text-slate-300"
          }`}
        >
          {valA}
          {unit}
        </span>
        <span className="font-display text-[11px] font-bold uppercase tracking-wider text-slate-400">
          {label}
        </span>
        <span
          className={`font-black text-sm ${
            bWins ? "text-emerald-400 font-black" : "text-slate-300"
          }`}
        >
          {valB}
          {unit}
        </span>
      </div>

      {/* Barra Proporcional Bipartida */}
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-900 border border-white/5">
        <div
          className={`transition-all duration-500 ${
            aWins ? "brightness-125" : "opacity-60"
          }`}
          style={{
            width: `${pctA}%`,
            backgroundColor: teamColor,
          }}
        />
        <div
          className={`transition-all duration-500 bg-slate-600 ${
            bWins ? "bg-amber-400 opacity-100" : "opacity-40"
          }`}
          style={{
            width: `${pctB}%`,
          }}
        />
      </div>
    </div>
  );
}

export function TeammateBattleCard({
  driverA,
  driverB,
  teamColor = "#E10600",
  teamName,
  stats,
}: TeammateBattleCardProps) {
  return (
    <section className="relative overflow-hidden rounded-3xl border border-motorsport-border bg-gradient-to-b from-[#101422] via-[#0B0E17] to-[#08090E] p-6 shadow-2xl">
      {/* Faixa decorativa superior */}
      <div
        className="absolute inset-x-0 top-0 h-2"
        style={{
          background: `linear-gradient(90deg, ${teamColor}, #F59E0B 50%, ${teamColor})`,
        }}
      />

      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-motorsport-red/30 bg-motorsport-red/10 text-motorsport-red">
            <Swords className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[9px] font-black uppercase tracking-widest text-red-400">
                Garagem H2H • Duelo Interno
              </span>
            </div>
            <h2 className="font-display text-base sm:text-lg font-black uppercase text-white">
              Teammate Battle • {teamName}
            </h2>
          </div>
        </div>

        <div className="rounded-full border border-white/10 bg-black/40 px-3 py-1 font-mono text-[11px] text-slate-300">
          <span className="text-slate-400">Etapas Juntos: </span>
          <strong className="text-white">{stats.racesTogether} GPs</strong>
        </div>
      </div>

      {/* Confronto dos Dois Pilotos (Avatar + Nome + OVR) */}
      <div className="mt-5 grid grid-cols-2 gap-4 border-b border-white/10 pb-5">
        {/* Piloto A (Esquerda) */}
        <Link
          href={`/drivers/${driverA.id}`}
          className="group flex flex-col items-center sm:flex-row sm:items-center sm:gap-4 rounded-2xl border border-white/5 bg-white/[0.02] p-3 text-center sm:text-left transition hover:border-white/20"
        >
          <div
            className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 bg-slate-900 shadow-lg"
            style={{ borderColor: teamColor }}
          >
            {driverA.avatarUrl ? (
              <img
                src={driverA.avatarUrl}
                alt={driverA.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="font-display text-xl font-black text-white">
                {driverA.code}
              </span>
            )}
          </div>
          <div className="mt-2 sm:mt-0 min-w-0">
            <div className="flex items-center justify-center sm:justify-start gap-1.5">
              <span className="font-display text-sm font-black text-slate-400">
                #{driverA.number}
              </span>
              <span className="font-mono text-xs font-bold text-slate-300">
                {driverA.code}
              </span>
            </div>
            <div className="font-display text-sm sm:text-base font-black uppercase text-white truncate group-hover:text-red-400 transition">
              {driverA.name}
            </div>
            <div className="mt-0.5 inline-block rounded bg-white/10 px-1.5 py-0.2 font-mono text-[10px] font-bold text-slate-300">
              OVR {driverA.overall}
            </div>
          </div>
        </Link>

        {/* Piloto B (Direita) */}
        <Link
          href={`/drivers/${driverB.id}`}
          className="group flex flex-col items-center sm:flex-row-reverse sm:items-center sm:gap-4 rounded-2xl border border-white/5 bg-white/[0.02] p-3 text-center sm:text-right transition hover:border-white/20"
        >
          <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-amber-400/80 bg-slate-900 shadow-lg">
            {driverB.avatarUrl ? (
              <img
                src={driverB.avatarUrl}
                alt={driverB.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="font-display text-xl font-black text-amber-300">
                {driverB.code}
              </span>
            )}
          </div>
          <div className="mt-2 sm:mt-0 min-w-0">
            <div className="flex items-center justify-center sm:justify-end gap-1.5">
              <span className="font-mono text-xs font-bold text-slate-300">
                {driverB.code}
              </span>
              <span className="font-display text-sm font-black text-slate-400">
                #{driverB.number}
              </span>
            </div>
            <div className="font-display text-sm sm:text-base font-black uppercase text-white truncate group-hover:text-amber-400 transition">
              {driverB.name}
            </div>
            <div className="mt-0.5 inline-block rounded bg-white/10 px-1.5 py-0.2 font-mono text-[10px] font-bold text-slate-300">
              OVR {driverB.overall}
            </div>
          </div>
        </Link>
      </div>

      {/* Duelos Head-to-Head */}
      <div className="mt-4 divide-y divide-white/5">
        <DualBar
          label="Qualify H2H (Largou na frente)"
          valA={stats.qualifyH2H.driverA}
          valB={stats.qualifyH2H.driverB}
          teamColor={teamColor}
        />
        <DualBar
          label="Corrida H2H (Chegou na frente)"
          valA={stats.raceH2H.driverA}
          valB={stats.raceH2H.driverB}
          teamColor={teamColor}
        />
        <DualBar
          label="Pontos Conquistados"
          valA={stats.points.driverA}
          valB={stats.points.driverB}
          teamColor={teamColor}
          unit=" pts"
        />
        <DualBar
          label="Pódios Oficiais"
          valA={stats.podiums.driverA}
          valB={stats.podiums.driverB}
          teamColor={teamColor}
        />
        <DualBar
          label="Vitórias em GPs"
          valA={stats.wins.driverA}
          valB={stats.wins.driverB}
          teamColor={teamColor}
        />
        <DualBar
          label="Voltas Mais Rápidas"
          valA={stats.fastestLaps.driverA}
          valB={stats.fastestLaps.driverB}
          teamColor={teamColor}
        />
      </div>
    </section>
  );
}

