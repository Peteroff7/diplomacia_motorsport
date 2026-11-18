"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { formatLapTime } from "@/engine/simulator";
import { getCircuitLayout } from "@/lib/circuit-layouts";
import {
  usePersistentCache,
} from "@/components/PersistentCacheProvider";
import {
  CachedCircuit,
  seedPersistentCacheFromSSR,
} from "@/lib/persistent-cache";
import {
  MapPin,
  Calendar,
  Zap,
  ArrowRight,
  Search,
} from "lucide-react";

interface CircuitsCatalogClientProps {
  initialCircuits: any[];
}

export function CircuitsCatalogClient({
  initialCircuits,
}: CircuitsCatalogClientProps) {
  const { circuits: cachedCircuits, isReady } = usePersistentCache();

  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (isReady && cachedCircuits.length === 0 && initialCircuits.length > 0) {
      seedPersistentCacheFromSSR({
        circuits: initialCircuits.map((c) => ({
          ...c,
          races: (c.races || []).map((r: any) => ({
            id: r.id,
            roundNumber: r.roundNumber,
            name: r.name,
            status: r.status,
            scheduledAt:
              typeof r.scheduledAt === "string"
                ? r.scheduledAt
                : r.scheduledAt?.toISOString?.() || new Date().toISOString(),
            weather: r.weather,
            winnerDriverCode: r.results?.[0]?.driver?.code || null,
          })),
          updatedAt:
            typeof c.updatedAt === "string"
              ? c.updatedAt
              : c.updatedAt?.toISOString?.() || new Date().toISOString(),
        })),
      });
    }
  }, [isReady, cachedCircuits.length, initialCircuits]);

  const circuitsSource: CachedCircuit[] = useMemo(() => {
    if (isReady && cachedCircuits.length > 0) {
      return cachedCircuits;
    }
    return initialCircuits.map((c) => ({
      ...c,
      races: (c.races || []).map((r: any) => ({
        id: r.id,
        roundNumber: r.roundNumber,
        name: r.name,
        status: r.status,
        scheduledAt:
          typeof r.scheduledAt === "string"
            ? r.scheduledAt
            : r.scheduledAt?.toISOString?.() || new Date().toISOString(),
        weather: r.weather,
        winnerDriverCode: r.results?.[0]?.driver?.code || null,
      })),
      updatedAt:
        typeof c.updatedAt === "string"
          ? c.updatedAt
          : c.updatedAt?.toISOString?.() || new Date().toISOString(),
    }));
  }, [isReady, cachedCircuits, initialCircuits]);

  const filteredCircuits = useMemo(() => {
    if (!searchQuery.trim()) return circuitsSource;
    const q = searchQuery.toLowerCase().trim();
    return circuitsSource.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.country.toLowerCase().includes(q) ||
        c.countryCode.toLowerCase().includes(q)
    );
  }, [circuitsSource, searchQuery]);

  return (
    <div className="space-y-8">
      {/* Cabeçalho */}
      <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
        <span className="text-xs font-bold uppercase tracking-widest text-motorsport-red">
          Homologação de Pistas • Características e Pesos Técnicos
        </span>
        <h1 className="mt-1 font-display text-2xl font-black uppercase text-white">
          Circuitos Oficiais & Calendário da Temporada
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          Cada pista possui proporção de retas, abrasividade de asfalto,
          dificuldade de ultrapassagem e pesos técnicos específicos que
          favorecem diferentes conceitos de carro.
        </p>
      </div>

      {/* Barra de Busca Rápida Local */}
      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filtrar circuitos por nome, cidade ou país..."
          className="w-full rounded-xl border border-motorsport-border bg-motorsport-surface/80 py-2.5 pl-11 pr-4 text-xs text-white placeholder-slate-500 focus:border-motorsport-red focus:outline-none transition"
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-white"
          >
            Limpar
          </button>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {filteredCircuits.map((c) => {
          const race = c.races?.[0];
          const winnerCode = race?.winnerDriverCode;

          return (
            <div
              key={c.id}
              className="flex flex-col justify-between rounded-2xl border border-motorsport-border bg-motorsport-surface p-6"
            >
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-bold uppercase text-motorsport-red">
                      <MapPin className="h-3.5 w-3.5" />
                      <span>
                        {c.city}, {c.country} ({c.countryCode})
                      </span>
                    </div>
                    <h2 className="mt-1 font-display text-lg font-extrabold uppercase text-white">
                      {c.name}
                    </h2>
                  </div>
                  {race && (
                    <span className="shrink-0 rounded-lg border border-motorsport-border bg-[#08090E] px-2.5 py-1 font-mono text-xs font-bold text-slate-300">
                      Etapa #{race.roundNumber}
                    </span>
                  )}
                </div>

                {/* Imagem de Capa do Circuito */}
                {c.imageUrl && (
                  <div className="mt-3 relative h-36 w-full overflow-hidden rounded-xl border border-motorsport-border/80">
                    <img
                      src={c.imageUrl}
                      alt={c.name}
                      className="h-full w-full object-cover transition duration-300 hover:scale-105"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#08090E] via-transparent to-transparent opacity-60" />
                  </div>
                )}

                {/* Representação Vetorial do Circuito + Métricas */}
                <div className="mt-4 grid gap-4 sm:grid-cols-12 items-center rounded-xl border border-motorsport-border/80 bg-[#08090E] p-4">
                  <div className="sm:col-span-5 flex items-center justify-center">
                    <svg
                      viewBox="0 0 300 210"
                      className="h-28 w-full overflow-visible"
                    >
                      <path
                        d={c.svgPath || getCircuitLayout(c.id || c.name).svgPath}
                        fill="none"
                        stroke="#1E293B"
                        strokeWidth={10}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d={c.svgPath || getCircuitLayout(c.id || c.name).svgPath}
                        fill="none"
                        stroke="#E10600"
                        strokeWidth={3.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>

                  <div className="sm:col-span-7 grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-lg bg-motorsport-surface p-2">
                      <div className="text-[10px] uppercase text-slate-400">
                        Extensão / Voltas
                      </div>
                      <div className="font-mono font-bold text-white">
                        {c.lengthKm} km • {c.laps} voltas
                      </div>
                    </div>
                    <div className="rounded-lg bg-motorsport-surface p-2">
                      <div className="text-[10px] uppercase text-slate-400">
                        Curvas / Retas
                      </div>
                      <div className="font-mono font-bold text-white">
                        {c.corners} curvas • {Math.round(c.straightRatio * 100)}%
                        retas
                      </div>
                    </div>
                    <div className="rounded-lg bg-motorsport-surface p-2">
                      <div className="text-[10px] uppercase text-slate-400">
                        Dif. Ultrapassagem
                      </div>
                      <div className="font-mono font-bold text-amber-400">
                        {c.overtakingDifficulty} / 100
                      </div>
                    </div>
                    <div className="rounded-lg bg-motorsport-surface p-2">
                      <div className="text-[10px] uppercase text-slate-400">
                        Desgaste de Pneus
                      </div>
                      <div className="font-mono font-bold text-red-400">
                        {c.tireWearRate} / 100
                      </div>
                    </div>
                  </div>
                </div>

                {/* Pesos Técnicos */}
                <div className="mt-4">
                  <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Pesos Técnicos Exigidos pelo Circuito
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center text-xs">
                    <div className="rounded-lg border border-motorsport-border bg-[#0B0E17] p-2">
                      <div className="text-[10px] text-slate-400">Aero</div>
                      <div className="font-mono font-bold text-white">
                        {Math.round(c.weightAero * 100)}%
                      </div>
                    </div>
                    <div className="rounded-lg border border-motorsport-border bg-[#0B0E17] p-2">
                      <div className="text-[10px] text-slate-400">Motor</div>
                      <div className="font-mono font-bold text-white">
                        {Math.round(c.weightEngine * 100)}%
                      </div>
                    </div>
                    <div className="rounded-lg border border-motorsport-border bg-[#0B0E17] p-2">
                      <div className="text-[10px] text-slate-400">Pneus</div>
                      <div className="font-mono font-bold text-white">
                        {Math.round(c.weightTires * 100)}%
                      </div>
                    </div>
                    <div className="rounded-lg border border-motorsport-border bg-[#0B0E17] p-2">
                      <div className="text-[10px] text-slate-400">Chassi</div>
                      <div className="font-mono font-bold text-white">
                        {Math.round(c.weightChassis * 100)}%
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Recorde de Volta e Link */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-motorsport-border pt-3 text-xs">
                <div className="flex items-center gap-1.5 text-slate-400">
                  <Zap className="h-3.5 w-3.5 text-purple-400" />
                  {c.lapRecordTimeMs ? (
                    <span>
                      Recorde:{" "}
                      <strong className="font-mono text-purple-300">
                        {formatLapTime(c.lapRecordTimeMs)}
                      </strong>{" "}
                      ({c.lapRecordDriverName})
                    </span>
                  ) : (
                    <span>
                      Tempo Base Ref.: {formatLapTime(c.baseLapTimeMs)}
                    </span>
                  )}
                </div>

                {race && (
                  <Link
                    href={`/races/${race.id}`}
                    className="inline-flex items-center gap-1 font-bold text-red-400 hover:text-red-300"
                  >
                    <span>
                      {winnerCode ? `Vencedor: ${winnerCode}` : "Abrir Etapa"}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

