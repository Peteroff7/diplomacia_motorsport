"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { CreateDriverModal } from "@/components/CreateDriverModal";
import {
  usePersistentCache,
} from "@/components/PersistentCacheProvider";
import {
  CachedDriver,
  seedPersistentCacheFromSSR,
} from "@/lib/persistent-cache";
import {
  Users,
  ArrowRight,
  UserCheck,
  Search,
} from "lucide-react";

interface DriversCatalogClientProps {
  initialDrivers: any[];
  activeUser: any;
}

export function DriversCatalogClient({
  initialDrivers,
  activeUser,
}: DriversCatalogClientProps) {
  const { drivers: cachedDrivers, isReady } = usePersistentCache();

  const [searchQuery, setSearchQuery] = useState("");

  // Alimenta o IndexedDB local com os dados SSR caso esteja vazio
  useEffect(() => {
    if (isReady && cachedDrivers.length === 0 && initialDrivers.length > 0) {
      seedPersistentCacheFromSSR({
        drivers: initialDrivers.map((d) => ({
          id: d.id,
          userId: d.userId,
          name: d.name,
          code: d.code,
          number: d.number,
          nationality: d.nationality,
          avatarUrl: d.avatarUrl,
          level: d.level,
          isTitular: d.isTitular,
          careerWins: d.careerWins,
          careerPodiums: d.careerPodiums,
          careerPoles: d.careerPoles,
          careerFastestLaps: d.careerFastestLaps,
          careerRaces: d.careerRaces,
          careerPoints: d.careerPoints,
          careerChampionships: d.careerChampionships,
          teamId: d.team?.status === "APPROVED" ? d.team.id : null,
          teamName: d.team?.status === "APPROVED" ? d.team.name : null,
          teamShortName: d.team?.status === "APPROVED" ? d.team.shortName : null,
          teamColor: d.team?.status === "APPROVED" ? d.team.primaryColor : null,
          teamStatus: d.team?.status ?? null,
          overall: d.attributes?.overall ?? 60,
          attributes: d.attributes ?? {
            overall: 60,
            speed: 60,
            control: 60,
            consistency: 60,
            overtaking: 60,
            defense: 60,
            tireManagement: 60,
          },
          updatedAt:
            typeof d.updatedAt === "string"
              ? d.updatedAt
              : d.updatedAt?.toISOString?.() || new Date().toISOString(),
        })),
      });
    }
  }, [isReady, cachedDrivers.length, initialDrivers]);

  // Escolhe a fonte: IndexedDB prioritário (< 5ms) ou SSR fallback
  const driversSource: CachedDriver[] = useMemo(() => {
    if (isReady && cachedDrivers.length > 0) {
      return cachedDrivers;
    }
    return initialDrivers.map((d) => ({
      id: d.id,
      userId: d.userId,
      name: d.name,
      code: d.code,
      number: d.number,
      nationality: d.nationality,
      avatarUrl: d.avatarUrl,
      level: d.level,
      isTitular: d.isTitular,
      careerWins: d.careerWins,
      careerPodiums: d.careerPodiums,
      careerPoles: d.careerPoles,
      careerFastestLaps: d.careerFastestLaps,
      careerRaces: d.careerRaces,
      careerPoints: d.careerPoints,
      careerChampionships: d.careerChampionships,
      teamId: d.team?.status === "APPROVED" ? d.team.id : null,
      teamName: d.team?.status === "APPROVED" ? d.team.name : null,
      teamShortName: d.team?.status === "APPROVED" ? d.team.shortName : null,
      teamColor: d.team?.status === "APPROVED" ? d.team.primaryColor : null,
      teamStatus: d.team?.status ?? null,
      overall: d.attributes?.overall ?? 60,
      attributes: d.attributes ?? {
        overall: 60,
        speed: 60,
        control: 60,
        consistency: 60,
        overtaking: 60,
        defense: 60,
        tireManagement: 60,
      },
      updatedAt:
        typeof d.updatedAt === "string"
          ? d.updatedAt
          : d.updatedAt?.toISOString?.() || new Date().toISOString(),
    }));
  }, [isReady, cachedDrivers, initialDrivers]);

  // Filtro de busca local instantâneo
  const filteredDrivers = useMemo(() => {
    if (!searchQuery.trim()) return driversSource;
    const q = searchQuery.toLowerCase().trim();
    return driversSource.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.code.toLowerCase().includes(q) ||
        String(d.number).includes(q) ||
        d.nationality.toLowerCase().includes(q) ||
        (d.teamName && d.teamName.toLowerCase().includes(q))
    );
  }, [driversSource, searchQuery]);

  const titularDrivers = useMemo(
    () => filteredDrivers.filter((d) => d.isTitular && d.teamId),
    [filteredDrivers]
  );
  const freeDrivers = useMemo(
    () => filteredDrivers.filter((d) => !d.isTitular || !d.teamId),
    [filteredDrivers]
  );

  return (
    <div className="space-y-8">
      {/* Cabeçalho */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 sm:flex-row sm:items-center">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-motorsport-red">
            Superlicença FIA Diplomacia • Perfis Permanentes
          </span>
          <h1 className="mt-1 font-display text-2xl font-black uppercase text-white">
            Grid de Pilotos ({titularDrivers.length}/20 Titulares)
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Atributos individuais persistentes de 0 a 100, evolução por nível e
            histórico completo de carreira.
          </p>
        </div>

        <div>
          {!activeUser?.driver ? (
            <CreateDriverModal
              canRegister={true}
              defaultName={activeUser?.name || ""}
              defaultLogin={activeUser?.email || ""}
              hasOwnedTeam={activeUser?.ownedTeam?.status === "APPROVED"}
              isLoggedIn={Boolean(activeUser)}
            />
          ) : (
            <Link
              href="/career"
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-emerald-400 hover:bg-emerald-500/20 transition shadow-sm"
            >
              <UserCheck className="h-4 w-4" />
              <span>
                Minha Carreira (#{activeUser.driver.number}{" "}
                {activeUser.driver.code})
              </span>
            </Link>
          )}
        </div>
      </div>

      {/* Barra de Busca Rápida Local */}
      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filtrar por nome, sigla (ex: VER), número ou escuderia..."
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

      {filteredDrivers.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-motorsport-border bg-motorsport-surface/40 p-12 text-center">
          <Users className="mx-auto mb-3 h-10 w-10 text-motorsport-red" />
          <h2 className="font-display text-lg font-bold uppercase text-white">
            {searchQuery
              ? "Nenhum piloto encontrado para a busca"
              : "Nenhum Piloto Cadastrado Ainda"}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
            {searchQuery
              ? "Tente buscar por outro termo ou limpe o filtro."
              : "O grid foi reiniciado para as inscrições oficiais! Clique em 'Inscrever-se como Piloto' acima para emitir a primeira superlicença da temporada."}
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredDrivers.map((drv) => {
            const attrs = drv.attributes;
            const teamApproved = Boolean(drv.teamId);
            const teamColor = teamApproved
              ? drv.teamColor || "#64748B"
              : "#64748B";

            return (
              <Link
                key={drv.id}
                href={`/drivers/${drv.id}`}
                className="group relative overflow-hidden rounded-2xl border border-motorsport-border bg-motorsport-surface p-5 transition hover:border-slate-500"
              >
                <div
                  className="absolute inset-x-0 top-0 h-1.5"
                  style={{ backgroundColor: teamColor }}
                />

                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3">
                    {drv.avatarUrl ? (
                      <img
                        src={drv.avatarUrl}
                        alt={drv.name}
                        className="h-12 w-12 shrink-0 rounded-xl object-cover border border-white/10 shadow-sm"
                        loading="lazy"
                      />
                    ) : (
                      <div
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl font-display text-sm font-black text-white shadow-sm border border-white/5"
                        style={{ backgroundColor: teamColor }}
                      >
                        {drv.code}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display text-lg font-black text-slate-300">
                          #{drv.number}
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-300">
                          {drv.code}
                        </span>
                        <span className="text-[10px] font-bold uppercase text-slate-500">
                          {drv.nationality}
                        </span>
                      </div>
                      <h2 className="mt-0.5 font-display text-base font-bold uppercase text-white group-hover:text-red-400">
                        {drv.name}
                      </h2>
                      <p className="text-xs text-slate-400">
                        {teamApproved && drv.teamName
                          ? drv.teamName
                          : "Agente Livre (Sem Escuderia Aprovada)"}
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-3 py-1.5 text-center">
                      <div className="text-[9px] font-bold uppercase text-slate-400">
                        Overall
                      </div>
                      <div className="font-display text-xl font-black text-white">
                        {attrs?.overall ?? drv.overall ?? 60}
                      </div>
                    </div>
                  </div>
                </div>

                {attrs && (
                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-motorsport-border/70 bg-[#08090E] p-3 text-center text-[11px]">
                    <div>
                      <div className="text-[9px] uppercase text-slate-400">
                        Velocidade
                      </div>
                      <div className="font-mono font-bold text-white">
                        {attrs.speed}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase text-slate-400">
                        Controle
                      </div>
                      <div className="font-mono font-bold text-white">
                        {attrs.control}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase text-slate-400">
                        Consist.
                      </div>
                      <div className="font-mono font-bold text-white">
                        {attrs.consistency}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase text-slate-400">
                        Ultrapass.
                      </div>
                      <div className="font-mono font-bold text-white">
                        {attrs.overtaking}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase text-slate-400">
                        Defesa
                      </div>
                      <div className="font-mono font-bold text-white">
                        {attrs.defense}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase text-slate-400">
                        Pneus
                      </div>
                      <div className="font-mono font-bold text-white">
                        {attrs.tireManagement}
                      </div>
                    </div>
                  </div>
                )}

                <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
                  <span>
                    Nível {drv.level} • {drv.careerWins}V • {drv.careerPodiums}{" "}
                    Pódios • {drv.careerPoints} pts
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-red-400">
                    Perfil <ArrowRight className="h-3 w-3" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {freeDrivers.length > 0 && (
        <div className="rounded-xl border border-motorsport-border bg-motorsport-surface/60 p-4 text-xs text-slate-400">
          Pilotos livres disponíveis para contratação imediata pelas escuderias
          aprovadas:{" "}
          <strong className="text-white">
            {freeDrivers.map((d) => `${d.name} (#${d.number})`).join(", ")}
          </strong>
          .
        </div>
      )}
    </div>
  );
}

