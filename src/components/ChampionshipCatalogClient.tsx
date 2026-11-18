"use client";

import React, { useEffect, useMemo } from "react";
import Link from "next/link";
import { formatLapTime } from "@/engine/simulator";
import { F1_POINTS_TABLE } from "@/engine/progression";
import { SponsorBannerDisplay } from "@/components/SponsorBannerDisplay";
import {
  usePersistentCache,
} from "@/components/PersistentCacheProvider";
import {
  seedPersistentCacheFromSSR,
} from "@/lib/persistent-cache";
import {
  Trophy,
  Shield,
  History,
  Zap,
  Award,
} from "lucide-react";

interface ChampionshipCatalogClientProps {
  initialData: {
    seasons: any[];
    activeSeason: any;
    driverStandings: any[];
    constructorStandings: any[];
    circuitsWithRecords: any[];
  };
  sponsors: any[];
}

export function ChampionshipCatalogClient({
  initialData,
  sponsors,
}: ChampionshipCatalogClientProps) {
  const { standings: cachedStandings, isReady } = usePersistentCache();

  const {
    seasons,
    activeSeason,
    driverStandings: initialDriverStandings,
    constructorStandings: initialConstructorStandings,
    circuitsWithRecords,
  } = initialData;

  // Alimenta o IndexedDB com as classificações caso vazio
  useEffect(() => {
    if (
      isReady &&
      cachedStandings.length === 0 &&
      (initialDriverStandings.length > 0 ||
        initialConstructorStandings.length > 0)
    ) {
      const combined = [
        ...initialDriverStandings.map((s) => ({
          ...s,
          updatedAt:
            typeof s.updatedAt === "string"
              ? s.updatedAt
              : s.updatedAt?.toISOString?.() || new Date().toISOString(),
        })),
        ...initialConstructorStandings.map((s) => ({
          ...s,
          updatedAt:
            typeof s.updatedAt === "string"
              ? s.updatedAt
              : s.updatedAt?.toISOString?.() || new Date().toISOString(),
        })),
      ];
      seedPersistentCacheFromSSR({ standings: combined });
    }
  }, [
    isReady,
    cachedStandings.length,
    initialDriverStandings,
    initialConstructorStandings,
  ]);

  const driverStandings = useMemo(() => {
    const list =
      isReady && cachedStandings.length > 0
        ? cachedStandings.filter((s) => s.type === "DRIVER")
        : initialDriverStandings;

    // Deduplicação defensiva estrita: cada piloto aparece exatamente uma vez na tabela
    const seenDrivers = new Set<string>();
    const uniqueList: any[] = [];
    for (const item of list) {
      const driverKey = item.driverId || item.driver?.id;
      if (!driverKey) continue;
      if (seenDrivers.has(driverKey)) continue;
      seenDrivers.add(driverKey);
      uniqueList.push(item);
    }

    // Apenas pilotos vinculados a escuderias aprovadas devem figurar no Campeonato de Pilotos
    return uniqueList
      .filter((st: any) => Boolean(st.driver?.team && st.driver.team.status === "APPROVED"))
      .sort((a: any, b: any) => {
        if (b.points !== a.points) return b.points - a.points;
        if (b.wins !== a.wins) return b.wins - a.wins;
        if (b.podiums !== a.podiums) return b.podiums - a.podiums;
        return a.position - b.position;
      })
      .map((st: any, idx: number) => ({
        ...st,
        displayPosition: idx + 1,
      }));
  }, [isReady, cachedStandings, initialDriverStandings]);

  const constructorStandings = useMemo(() => {
    const list =
      isReady && cachedStandings.length > 0
        ? cachedStandings.filter((s) => s.type === "CONSTRUCTOR")
        : initialConstructorStandings;

    // Deduplicação defensiva estrita por escuderia
    const seenTeams = new Set<string>();
    const uniqueList: any[] = [];
    for (const item of list) {
      const teamKey = item.teamId || item.team?.id;
      if (!teamKey) continue;
      if (seenTeams.has(teamKey)) continue;
      seenTeams.add(teamKey);
      uniqueList.push(item);
    }

    return uniqueList.sort((a: any, b: any) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.podiums !== a.podiums) return b.podiums - a.podiums;
      return a.position - b.position;
    });
  }, [isReady, cachedStandings, initialConstructorStandings]);

  const leaderDriverPoints = driverStandings[0]?.points ?? 0;
  const leaderTeamPoints = constructorStandings[0]?.points ?? 0;
  return (
    <div className="space-y-8">
      {/* Cabeçalho */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 sm:flex-row sm:items-center">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-motorsport-red">
            Classificação Oficial & Recordes Permanentes
          </span>
          <h1 className="mt-1 font-display text-2xl font-black uppercase text-white">
            {activeSeason?.name || "Campeonato Oficial"}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            {activeSeason?.regulationSummary}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {Object.entries(F1_POINTS_TABLE).map(([pos, pts]) => (
            <div
              key={pos}
              className="rounded-lg border border-motorsport-border bg-[#08090E] px-2.5 py-1 text-center"
            >
              <div className="text-[10px] font-bold text-slate-400">
                {pos}º
              </div>
              <div className="font-mono text-xs font-bold text-white">
                {pts}p
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Espaço Estratégico: Banner de Patrocinador nas Tabelas do Campeonato */}
      <SponsorBannerDisplay
        sponsors={sponsors}
        slot="CHAMPIONSHIP_TOP"
        placeholderTitle="Patrocinador Oficial da Classificação • Diplomacia Motorsport"
        compact
      />

      {/* Campeonato de Pilotos */}
      <section className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
        <div className="mb-4 flex items-center gap-2">
          <Trophy className="h-5 w-5 text-amber-400" />
          <h2 className="font-display text-lg font-bold uppercase text-white">
            Campeonato Mundial de Pilotos
          </h2>
        </div>

        {driverStandings.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            Nenhuma corrida homologada ou piloto pontuado na temporada atual.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-motorsport-border text-[11px] uppercase text-slate-400">
                  <th className="py-3 pl-3">Pos</th>
                  <th className="py-3">Piloto</th>
                  <th className="py-3">Escuderia</th>
                  <th className="py-3 text-center">OVR</th>
                  <th className="py-3 text-center">GPs</th>
                  <th className="py-3 text-center">Vitórias</th>
                  <th className="py-3 text-center">Pódios</th>
                  <th className="py-3 text-center">Poles</th>
                  <th className="py-3 text-center">V. Rápidas</th>
                  <th className="py-3 text-right">Dif. Líder</th>
                  <th className="py-3 pr-3 text-right">Pontos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-motorsport-border/60">
                {driverStandings.map((st) => {
                  const diff = st.points - leaderDriverPoints;
                  return (
                    <tr
                      key={st.id}
                      className="transition hover:bg-slate-800/40"
                    >
                      <td className="py-3 pl-3 font-display font-black text-white">
                        {st.displayPosition ?? st.position}º
                      </td>
                      <td className="py-3">
                        <Link
                          href={`/drivers/${st.driverId}`}
                          className="flex items-center gap-2 font-semibold text-white hover:text-red-400"
                        >
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                            #{st.driver?.number}
                          </span>
                          <span>{st.driver?.name}</span>
                          <span className="font-mono text-[10px] text-slate-400">
                            ({st.driver?.code})
                          </span>
                        </Link>
                      </td>
                      <td className="py-3">
                        {st.driver?.team &&
                        st.driver.team.status === "APPROVED" ? (
                          <Link
                            href={`/teams/${st.driver.team.id}`}
                            className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white"
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{
                                backgroundColor: st.driver.team.primaryColor,
                              }}
                            />
                            <span>{st.driver.team.name}</span>
                          </Link>
                        ) : (
                          <span className="text-slate-500">Agente Livre</span>
                        )}
                      </td>
                      <td className="py-3 text-center font-mono font-bold text-slate-200">
                        {st.driver?.attributes?.overall ?? 60}
                      </td>
                      <td className="py-3 text-center font-mono text-slate-300">
                        {st.racesCount}
                      </td>
                      <td className="py-3 text-center font-mono font-bold text-amber-400">
                        {st.wins}
                      </td>
                      <td className="py-3 text-center font-mono text-slate-200">
                        {st.podiums}
                      </td>
                      <td className="py-3 text-center font-mono text-blue-300">
                        {st.poles}
                      </td>
                      <td className="py-3 text-center font-mono text-purple-300">
                        {st.fastestLaps}
                      </td>
                      <td className="py-3 text-right font-mono text-slate-400">
                        {diff === 0 ? "Líder" : `${diff} pts`}
                      </td>
                      <td className="py-3 pr-3 text-right font-display text-sm font-black text-white">
                        {st.points}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Campeonato de Construtores */}
      <section className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
        <div className="mb-4 flex items-center gap-2">
          <Shield className="h-5 w-5 text-motorsport-red" />
          <h2 className="font-display text-lg font-bold uppercase text-white">
            Campeonato Mundial de Construtores
          </h2>
        </div>

        {constructorStandings.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            Nenhuma escuderia aprovada pontuou ainda nesta temporada.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-motorsport-border text-[11px] uppercase text-slate-400">
                  <th className="py-3 pl-3">Pos</th>
                  <th className="py-3">Escuderia</th>
                  <th className="py-3">Carro (OVR)</th>
                  <th className="py-3">Dupla Titular</th>
                  <th className="py-3 text-center">Vitórias</th>
                  <th className="py-3 text-center">Pódios</th>
                  <th className="py-3 text-center">Poles</th>
                  <th className="py-3 text-center">V. Rápidas</th>
                  <th className="py-3 text-right">Dif. Líder</th>
                  <th className="py-3 pr-3 text-right">Pontos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-motorsport-border/60">
                {constructorStandings.map((st) => {
                  const car = st.team?.cars?.[0];
                  const diff = st.points - leaderTeamPoints;
                  return (
                    <tr
                      key={st.id}
                      className="transition hover:bg-slate-800/40"
                    >
                      <td className="py-3 pl-3 font-display font-black text-white">
                        {st.displayPosition ?? st.position}º
                      </td>
                      <td className="py-3">
                        <Link
                          href={`/teams/${st.teamId}`}
                          className="flex items-center gap-2.5 font-bold text-white hover:text-red-400"
                        >
                          <span
                            className="h-4 w-1.5 rounded-full"
                            style={{
                              backgroundColor:
                                st.team?.primaryColor || "#E10600",
                            }}
                          />
                          <span>{st.team?.name}</span>
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                            {st.team?.shortName}
                          </span>
                        </Link>
                      </td>
                      <td className="py-3 font-mono text-slate-300">
                        {car?.modelName || "STD"} (OVR {car?.overall ?? 60})
                      </td>
                      <td className="py-3 text-slate-300">
                        {st.team?.drivers?.map((d: any) => d.name).join(" • ") ||
                          "Sem pilotos"}
                      </td>
                      <td className="py-3 text-center font-mono font-bold text-amber-400">
                        {st.wins}
                      </td>
                      <td className="py-3 text-center font-mono text-slate-200">
                        {st.podiums}
                      </td>
                      <td className="py-3 text-center font-mono text-blue-300">
                        {st.poles}
                      </td>
                      <td className="py-3 text-center font-mono text-purple-300">
                        {st.fastestLaps}
                      </td>
                      <td className="py-3 text-right font-mono text-slate-400">
                        {diff === 0 ? "Líder" : `${diff} pts`}
                      </td>
                      <td className="py-3 pr-3 text-right font-display text-sm font-black text-white">
                        {st.points}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Histórico de Temporadas e Recordes de Circuitos */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
          <div className="mb-4 flex items-center gap-2">
            <History className="h-5 w-5 text-amber-400" />
            <h2 className="font-display text-base font-bold uppercase text-white">
              Galeria Histórica de Temporadas (Hall da Fama)
            </h2>
          </div>
          <div className="space-y-3">
            {seasons.map((s) => (
              <div
                key={s.id}
                className="rounded-xl border border-motorsport-border bg-[#0B0E17] p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm font-bold text-white">
                    {s.name}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                      s.status === "ACTIVE"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-amber-500/20 text-amber-300"
                    }`}
                  >
                    {s.status === "ACTIVE" ? "Em Disputa" : "Temporada Encerrada"}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-900/80 p-2.5">
                    <div className="text-[10px] uppercase text-slate-400">
                      Campeão de Pilotos
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 font-bold text-amber-300">
                      <Award className="h-3.5 w-3.5" />
                      <span>
                        {s.championDriverName ||
                          driverStandings[0]?.driver?.name ||
                          "Em aberto"}
                      </span>
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-900/80 p-2.5">
                    <div className="text-[10px] uppercase text-slate-400">
                      Campeã de Construtores
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 font-bold text-white">
                      <Shield className="h-3.5 w-3.5 text-motorsport-red" />
                      <span>
                        {s.championTeamName ||
                          constructorStandings[0]?.team?.name ||
                          "Em aberto"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recordes Oficiais de Volta dos Circuitos */}
        <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
          <div className="mb-4 flex items-center gap-2">
            <Zap className="h-5 w-5 text-purple-400" />
            <h2 className="font-display text-base font-bold uppercase text-white">
              Recordes Oficiais de Circuitos
            </h2>
          </div>
          {circuitsWithRecords.length === 0 ? (
            <p className="text-xs text-slate-400">
              Os recordes oficiais de volta serão registrados automaticamente à
              medida que as etapas da temporada forem homologadas.
            </p>
          ) : (
            <div className="space-y-2.5">
              {circuitsWithRecords.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-xl border border-motorsport-border bg-[#0B0E17] px-4 py-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">{c.name}</div>
                    <div className="text-[11px] text-slate-400">
                      Detentor: {c.lapRecordDriverName} (Temporada #
                      {c.lapRecordSeason})
                    </div>
                  </div>
                  <div className="rounded-lg border border-purple-500/40 bg-purple-950/30 px-3 py-1 font-mono text-xs font-bold text-purple-300">
                    {formatLapTime(c.lapRecordTimeMs || 0)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

