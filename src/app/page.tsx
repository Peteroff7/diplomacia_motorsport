import React from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatLapTime, formatTotalRaceTime } from "@/engine/simulator";
import { DynamicSection } from "@/components/DynamicSection";
import { SponsorBannerDisplay } from "@/components/SponsorBannerDisplay";
import { getSponsors } from "@/lib/sponsors";
import { getCachedActiveSeason, getOrSetCache } from "@/lib/server-cache";
import { formatBrazilDateTime } from "@/lib/timezone";
import { CHRISTMAS_THEME_ENABLED } from "@/lib/seasonal-theme";
import {
  Flag,
  Trophy,
  Radio,
  Shield,
  Calendar,
  Zap,
  Award,
  ArrowRight,
  Wrench,
  TrendingUp,
  Snowflake,
  Sparkles,
  TreePine,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [activeSeason, sponsors] = await Promise.all([
    getCachedActiveSeason(),
    getSponsors({ slot: "HOME_MAIN" }),
  ]);

  const {
    races,
    driverStandings,
    constructorStandings,
    approvedTeamsCount,
    totalDriversCount,
  } = await getOrSetCache(
    `page:home:${activeSeason?.id ?? "all"}`,
    15_000,
    ["season", "races", "standings", "teams", "drivers", "circuits"],
    async () => {
      const [
        racesList,
        driversStandingsList,
        constructorsStandingsList,
        approvedTeams,
        titularDrivers,
      ] = await Promise.all([
        // 1. Consulta enxuta do calendário: apenas metadados das etapas (sem results nem events de todas as corridas)
        prisma.race.findMany({
          where: activeSeason ? { seasonId: activeSeason.id } : undefined,
          select: {
            id: true,
            seasonId: true,
            circuitId: true,
            roundNumber: true,
            name: true,
            scheduledAt: true,
            weather: true,
            status: true,
            fastestLapDriverId: true,
            fastestLapTimeMs: true,
            suspensionReason: true,
            circuit: {
              select: {
                id: true,
                name: true,
                city: true,
                country: true,
                lengthKm: true,
                laps: true,
                corners: true,
              },
            },
          },
          orderBy: { roundNumber: "asc" },
        }),
        prisma.championshipStanding.findMany({
          where: {
            ...(activeSeason ? { seasonId: activeSeason.id } : {}),
            type: "DRIVER",
            driver: {
              teamId: { not: null },
              team: { status: "APPROVED" },
            },
          },
          select: {
            id: true,
            driverId: true,
            position: true,
            points: true,
            wins: true,
            podiums: true,
            driver: {
              select: {
                id: true,
                name: true,
                number: true,
                code: true,
                team: {
                  select: {
                    id: true,
                    name: true,
                    primaryColor: true,
                  },
                },
                attributes: {
                  select: {
                    overall: true,
                  },
                },
              },
            },
          },
          orderBy: { position: "asc" },
          take: 6,
        }),
        prisma.championshipStanding.findMany({
          where: activeSeason
            ? { seasonId: activeSeason.id, type: "CONSTRUCTOR" }
            : { type: "CONSTRUCTOR" },
          select: {
            id: true,
            teamId: true,
            position: true,
            points: true,
            wins: true,
            podiums: true,
            team: {
              select: {
                id: true,
                name: true,
                shortName: true,
                primaryColor: true,
                cars: {
                  where: activeSeason ? { seasonId: activeSeason.id } : undefined,
                  select: {
                    modelName: true,
                    overall: true,
                  },
                  take: 1,
                },
                drivers: {
                  where: { isTitular: true },
                  select: {
                    code: true,
                  },
                  orderBy: { number: "asc" },
                },
              },
            },
          },
          orderBy: { position: "asc" },
          take: 6,
        }),
        prisma.team.count({
          where: { status: "APPROVED" },
        }),
        prisma.driver.count({
          where: { isTitular: true },
        }),
      ]);

      // Identifica a última corrida concluída exatamente pela mesma regra original
      const completedRacesMeta = racesList.filter(
        (r) => r.status === "HOMOLOGATED" || r.status === "COMPLETED"
      );
      const lastRaceMeta =
        completedRacesMeta[completedRacesMeta.length - 1] || null;

      // 2. Carrega resultados (apenas Pódio Top 3 + Volta Mais Rápida) e os 6 destaques SOMENTE para a última corrida concluída
      const lastRaceDetails = lastRaceMeta
        ? await prisma.race.findUnique({
            where: { id: lastRaceMeta.id },
            select: {
              results: {
                where: {
                  OR: [
                    { finishPosition: { lte: 3 } },
                    { isFastestLap: true },
                  ],
                },
                select: {
                  id: true,
                  driverId: true,
                  finishPosition: true,
                  pointsEarned: true,
                  totalTimeMs: true,
                  gapToLeaderMs: true,
                  isFastestLap: true,
                  driver: {
                    select: {
                      name: true,
                    },
                  },
                  team: {
                    select: {
                      name: true,
                      primaryColor: true,
                    },
                  },
                },
                orderBy: { finishPosition: "asc" },
              },
              events: {
                where: { severity: { in: ["HIGHLIGHT", "CRITICAL"] } },
                select: {
                  id: true,
                  lap: true,
                  type: true,
                  description: true,
                },
                orderBy: { lap: "desc" },
                take: 6,
              },
            },
          })
        : null;

      const enrichedRaces = racesList.map((r) =>
        lastRaceMeta && r.id === lastRaceMeta.id && lastRaceDetails
          ? {
              ...r,
              results: lastRaceDetails.results,
              events: lastRaceDetails.events,
            }
          : {
              ...r,
              results: [],
              events: [],
            }
      );

      const seenDrivers = new Set<string>();
      const uniqueDriversStandings = driversStandingsList.filter((s) => {
        const key = s.driverId || s.driver?.id;
        if (!key || seenDrivers.has(key)) return false;
        seenDrivers.add(key);
        return true;
      });

      const seenTeams = new Set<string>();
      const uniqueConstructorsStandings = constructorsStandingsList.filter((s) => {
        const key = s.teamId || s.team?.id;
        if (!key || seenTeams.has(key)) return false;
        seenTeams.add(key);
        return true;
      });

      return {
        races: enrichedRaces,
        driverStandings: uniqueDriversStandings,
        constructorStandings: uniqueConstructorsStandings,
        approvedTeamsCount: approvedTeams,
        totalDriversCount: titularDrivers,
      };
    }
  );

  const completedRaces = races.filter(
    (r) => r.status === "HOMOLOGATED" || r.status === "COMPLETED"
  );
  const lastRace = completedRaces[completedRaces.length - 1] || null;
  const nextRace =
    races.find(
      (r) => r.status === "QUALIFYING_READY" || r.status === "SCHEDULED"
    ) || null;

  const maxTeams = activeSeason?.maxTeams ?? 10;
  const openSlots = Math.max(0, maxTeams - approvedTeamsCount);

  return (
    <div className="space-y-8">
      {/* Hero Banner: Próxima Etapa e Status da Temporada */}
      <section
        className={`relative overflow-hidden rounded-2xl border p-6 sm:p-8 shadow-2xl ${
          CHRISTMAS_THEME_ENABLED
            ? "border-emerald-500/25 bg-gradient-to-br from-[#111928] via-[#0B1218] to-[#1D0A0E] xmas-frost-card"
            : "border-motorsport-border bg-gradient-to-br from-[#131724] via-[#0D101A] to-[#1A090D]"
        }`}
      >
        <div className="f1-stripe absolute inset-x-0 top-0 h-2" />
        {CHRISTMAS_THEME_ENABLED && (
          <>
            <div
              className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-red-600/10 blur-3xl"
              aria-hidden="true"
            />
            <Snowflake
              className="pointer-events-none absolute -right-10 -bottom-10 h-56 w-56 text-sky-200 opacity-[0.035] rotate-12"
              aria-hidden="true"
            />
          </>
        )}
        <div className="relative z-10 grid gap-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-motorsport-red px-3 py-1 text-[11px] font-black uppercase tracking-widest text-white">
                <Radio className="h-3.5 w-3.5 animate-pulse" />
                {activeSeason?.name || "Temporada Oficial I"}
              </span>
              {CHRISTMAS_THEME_ENABLED && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-gradient-to-r from-emerald-950/90 via-red-950/80 to-amber-950/80 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-200">
                  <TreePine className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Especial de Natal</span>
                  <Sparkles className="h-3 w-3 text-amber-300" />
                </span>
              )}
              <span className="rounded-full border border-slate-700 bg-slate-900/80 px-3 py-1 text-xs font-semibold text-slate-300">
                Grid: {approvedTeamsCount}/{maxTeams} Escuderias •{" "}
                {totalDriversCount}/20 Pilotos Titulares
              </span>
              {openSlots > 0 && (
                <Link
                  href="/teams"
                  className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25"
                >
                  {openSlots} Vaga(s) Aberta(s) — Criar Escuderia →
                </Link>
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-4xl font-black uppercase tracking-tight text-white">
              A Elite do Automobilismo no Universo{" "}
              <span className="text-motorsport-red">Diplomacia</span>
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
              Construa sua escuderia, desenvolva seu monoposto na Garagem,
              evolua os atributos do seu piloto e dispute o Campeonato Oficial
              com simulação determinística volta a volta.
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              {nextRace && (
                <Link
                  href={`/races/${nextRace.id}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-motorsport-red px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-red-950/60 transition hover:bg-red-700"
                >
                  <Flag className="h-4 w-4" />
                  <span>Ir para Próxima Etapa (R#{nextRace.roundNumber})</span>
                </Link>
              )}
              {lastRace && (
                <Link
                  href={`/races/${lastRace.id}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-motorsport-border bg-motorsport-surface px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-200 transition hover:border-slate-500 hover:text-white"
                >
                  <Radio className="h-4 w-4 text-red-400" />
                  <span>Replay Volta a Volta: {lastRace.circuit.city}</span>
                </Link>
              )}
              <Link
                href="/garage"
                className="inline-flex items-center gap-2 rounded-xl border border-motorsport-border bg-motorsport-surface px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-200 transition hover:border-slate-500 hover:text-white"
              >
                <Wrench className="h-4 w-4 text-amber-400" />
                <span>Garagem & Upgrades</span>
              </Link>
            </div>
          </div>

          {/* Card da Próxima Etapa */}
          <div className="lg:col-span-5">
            {nextRace ? (
              <div
                className={`rounded-xl border bg-[#0B0E17]/95 p-5 shadow-xl ${
                  CHRISTMAS_THEME_ENABLED
                    ? "border-amber-500/25 xmas-frost-card"
                    : "border-motorsport-border"
                }`}
              >
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-motorsport-red">
                    Próxima Etapa • Etapa #{nextRace.roundNumber}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                      nextRace.status === "QUALIFYING_READY"
                        ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                        : "bg-blue-500/20 text-blue-300"
                    }`}
                  >
                    {nextRace.status === "QUALIFYING_READY"
                      ? "Grid Definido • Pronta p/ Largada"
                      : "Agendada"}
                  </span>
                </div>

                <h2 className="font-display text-lg font-extrabold uppercase text-white">
                  {nextRace.name}
                </h2>
                <p className="text-xs text-slate-400">
                  {nextRace.circuit.name} ({nextRace.circuit.city},{" "}
                  {nextRace.circuit.country})
                </p>

                <div className="my-4 grid grid-cols-3 gap-2 rounded-lg border border-motorsport-border/80 bg-[#08090E] p-3 text-center">
                  <div>
                    <div className="text-[10px] uppercase text-slate-400">
                      Extensão
                    </div>
                    <div className="font-mono text-sm font-bold text-white">
                      {nextRace.circuit.lengthKm} km
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-slate-400">
                      Voltas / Curvas
                    </div>
                    <div className="font-mono text-sm font-bold text-white">
                      {nextRace.circuit.laps}v • {nextRace.circuit.corners}c
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-slate-400">
                      Clima Previsto
                    </div>
                    <div className="font-mono text-sm font-bold text-amber-400">
                      {nextRace.weather === "DRY"
                        ? "Pista Seca"
                        : nextRace.weather === "MIXED"
                        ? "Instável"
                        : "Chuva"}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    {formatBrazilDateTime(nextRace.scheduledAt, {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  <Link
                    href={`/races/${nextRace.id}`}
                    className="inline-flex items-center gap-1 font-bold text-red-400 hover:text-red-300"
                  >
                    <span>Central da Prova</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-motorsport-border bg-[#0B0E17] p-6 text-center">
                <Trophy className="mx-auto mb-2 h-8 w-8 text-amber-400" />
                <h3 className="font-display text-base font-bold uppercase text-white">
                  Todas as Etapas Concluídas!
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  Confira a classificação final e os campeões da temporada.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Espaço Estratégico: Banner Principal de Patrocinador Oficial na Home */}
      <SponsorBannerDisplay
        sponsors={sponsors}
        slot="HOME_MAIN"
        placeholderTitle="Patrocinador Master da Temporada • Diplomacia Motorsport"
      />

      {/* Pódio da Última Corrida + Manchetes/Notícias do Campeonato */}
      {lastRace && (
        <DynamicSection
          section="race_results"
          loadingMessage="Buscando resultados..."
          queryParams={{ raceId: lastRace.id }}
          skeletonRows={3}
        >
          <section className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-widest text-emerald-400">
                    Último Resultado Oficial • Etapa #{lastRace.roundNumber}
                  </span>
                  <h2 className="font-display text-lg font-bold uppercase text-white">
                    {lastRace.name}
                  </h2>
                </div>
                <Link
                  href={`/races/${lastRace.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-motorsport-red/15 border border-motorsport-red/40 px-3 py-1.5 text-xs font-bold text-red-300 hover:bg-motorsport-red/25"
                >
                  <Radio className="h-3.5 w-3.5" />
                  <span>Assistir Transmissão / Telemetria</span>
                </Link>
              </div>

              {/* Cards do Pódio 1º, 2º, 3º */}
              <div className="grid gap-3 sm:grid-cols-3">
                {lastRace.results
                  .filter((r) => r.finishPosition <= 3)
                  .slice(0, 3)
                  .map((res, idx) => {
                  const badgeColors = [
                    "from-amber-500/25 to-amber-900/10 border-amber-500/50 text-amber-300",
                    "from-slate-400/20 to-slate-800/10 border-slate-400/40 text-slate-200",
                    "from-orange-600/20 to-orange-950/10 border-orange-500/40 text-orange-300",
                  ];
                  return (
                    <div
                      key={res.id}
                      className={`rounded-xl border bg-gradient-to-b p-4 ${badgeColors[idx]}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-xl font-black">
                          {res.finishPosition}º LUGAR
                        </span>
                        <span className="rounded bg-black/40 px-2 py-0.5 font-mono text-xs font-bold text-white">
                          +{res.pointsEarned} PTS
                        </span>
                      </div>
                      <div className="mt-3">
                        <Link
                          href={`/drivers/${res.driverId}`}
                          className="font-display text-sm font-bold text-white hover:underline"
                        >
                          {res.driver.name}
                        </Link>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-300">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: res.team.primaryColor }}
                          />
                          <span>{res.team.name}</span>
                        </div>
                      </div>
                      <div className="mt-3 border-t border-white/10 pt-2 font-mono text-xs text-slate-300">
                        {idx === 0
                          ? formatTotalRaceTime(res.totalTimeMs)
                          : `+${(res.gapToLeaderMs / 1000).toFixed(3)}s`}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Volta Mais Rápida e Resumo */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-purple-500/30 bg-purple-950/20 px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2 text-purple-300">
                  <Zap className="h-4 w-4 text-purple-400" />
                  <span className="font-bold uppercase">Melhor Volta:</span>
                  <span>
                    {lastRace.results.find((r) => r.isFastestLap)?.driver.name ||
                      "N/A"}
                  </span>
                </div>
                <span className="font-mono font-bold text-purple-200">
                  {formatLapTime(lastRace.fastestLapTimeMs || 0)}
                </span>
              </div>
            </div>

            {/* Feed de Notícias e Destaques de Pista */}
            <div className="lg:col-span-5 rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-base font-bold uppercase tracking-wider text-white">
                  Boletim Oficial & Destaques
                </h2>
                <span className="rounded bg-motorsport-red/20 px-2 py-0.5 text-[10px] font-bold uppercase text-red-400">
                  FIA Press
                </span>
              </div>

              <div className="space-y-3">
                {lastRace.events.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-motorsport-border/80 bg-[#0B0E17] p-3 text-xs"
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <span className="font-mono text-[10px] font-bold uppercase text-motorsport-red">
                        Volta {ev.lap} • {ev.type}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        Etapa #{lastRace.roundNumber}
                      </span>
                    </div>
                    <p className="text-slate-200 leading-relaxed">
                      {ev.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </DynamicSection>
      )}

      {/* Resumo dos Campeonatos de Pilotos e Construtores */}
      <DynamicSection
        section="standings"
        loadingMessage="Carregando classificação..."
        skeletonRows={4}
      >
        <section className="grid gap-6 lg:grid-cols-2">
          {/* Top Pilotos */}
          <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-amber-400" />
                <h2 className="font-display text-base font-bold uppercase text-white">
                  Campeonato de Pilotos
                </h2>
              </div>
              <Link
                href="/championship"
                className="text-xs font-bold text-red-400 hover:text-red-300"
              >
                Tabela Completa →
              </Link>
            </div>

            {driverStandings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-motorsport-border bg-[#0B0E17] p-6 text-center text-xs text-slate-400">
                Aguardando homologação da primeira etapa da temporada para
                exibir a classificação oficial de pilotos.
              </div>
            ) : (
              <div className="space-y-2">
                {driverStandings.map((st) => (
                  <Link
                    key={st.id}
                    href={`/drivers/${st.driverId}`}
                    className="flex items-center justify-between rounded-xl border border-motorsport-border/70 bg-[#0B0E17] px-4 py-2.5 transition hover:border-slate-600"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-6 font-display text-sm font-black text-slate-400">
                        {st.position}º
                      </span>
                      <span
                        className="h-7 w-1 rounded-full"
                        style={{
                          backgroundColor:
                            st.driver?.team?.primaryColor || "#64748B",
                        }}
                      />
                      <div>
                        <div className="flex items-center gap-2 font-semibold text-white text-sm">
                          <span>{st.driver?.name}</span>
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                            #{st.driver?.number} {st.driver?.code}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {st.driver?.team?.name || "Sem Escuderia"} • OVR{" "}
                          {st.driver?.attributes?.overall ?? 60}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-display text-sm font-black text-white">
                        {st.points} PTS
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {st.wins}V • {st.podiums} Pódios
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Top Construtores */}
          <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-motorsport-red" />
                <h2 className="font-display text-base font-bold uppercase text-white">
                  Campeonato de Construtores
                </h2>
              </div>
              <Link
                href="/teams"
                className="text-xs font-bold text-red-400 hover:text-red-300"
              >
                Ver Escuderias →
              </Link>
            </div>

            {constructorStandings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-motorsport-border bg-[#0B0E17] p-6 text-center text-xs text-slate-400">
                Aguardando homologação de escuderias e etapas da temporada para
                exibir o campeonato de construtores.
              </div>
            ) : (
              <div className="space-y-2">
                {constructorStandings.map((st) => {
                  const car = st.team?.cars[0];
                  return (
                    <Link
                      key={st.id}
                      href={`/teams/${st.teamId}`}
                      className="flex items-center justify-between rounded-xl border border-motorsport-border/70 bg-[#0B0E17] px-4 py-2.5 transition hover:border-slate-600"
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-6 font-display text-sm font-black text-slate-400">
                          {st.position}º
                        </span>
                        <span
                          className="h-7 w-1.5 rounded-full"
                          style={{
                            backgroundColor:
                              st.team?.primaryColor || "#E10600",
                          }}
                        />
                        <div>
                          <div className="flex items-center gap-2 font-semibold text-white text-sm">
                            <span>{st.team?.name}</span>
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                              {st.team?.shortName}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Carro: {car?.modelName || "STD"} (OVR{" "}
                            {car?.overall ?? 60}) •{" "}
                            {st.team?.drivers.map((d) => d.code).join(" / ")}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-display text-sm font-black text-white">
                          {st.points} PTS
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {st.wins}V • {st.podiums} Pódios
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </DynamicSection>

      {/* Atalhos Rápidos de Gestão e Carreira */}
      <section className="grid gap-4 sm:grid-cols-3">
        <Link
          href="/teams"
          className={`group rounded-xl border border-motorsport-border bg-motorsport-surface p-4 transition hover:border-motorsport-red ${
            CHRISTMAS_THEME_ENABLED ? "xmas-frost-card" : ""
          }`}
        >
          <Shield className="mb-2 h-6 w-6 text-motorsport-red" />
          <h3 className="font-display text-sm font-bold uppercase text-white">
            Escuderias & Vagas
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Crie sua escuderia, personalize cores e contrate o 2º piloto titular.
          </p>
        </Link>
        <Link
          href="/garage"
          className={`group rounded-xl border border-motorsport-border bg-motorsport-surface p-4 transition hover:border-amber-500 ${
            CHRISTMAS_THEME_ENABLED ? "xmas-frost-card" : ""
          }`}
        >
          <Wrench className="mb-2 h-6 w-6 text-amber-400" />
          <h3 className="font-display text-sm font-bold uppercase text-white">
            Garagem P&D
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Invista orçamento em Aerodinâmica, Motor, Pneus e Chassi.
          </p>
        </Link>
        <Link
          href="/career"
          className={`group rounded-xl border border-motorsport-border bg-motorsport-surface p-4 transition hover:border-emerald-500 ${
            CHRISTMAS_THEME_ENABLED ? "xmas-frost-card" : ""
          }`}
        >
          <TrendingUp className="mb-2 h-6 w-6 text-emerald-400" />
          <h3 className="font-display text-sm font-bold uppercase text-white">
            Carreira & XP
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Suba de nível e distribua pontos nos 6 atributos do seu piloto.
          </p>
        </Link>
      </section>
    </div>
  );
}

