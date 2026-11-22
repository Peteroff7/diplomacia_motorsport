import React from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { TEAM_PUBLIC_SELECT } from "@/lib/prisma-selects";
import { DynamicSection } from "@/components/DynamicSection";
import { SponsorBannerDisplay } from "@/components/SponsorBannerDisplay";
import { getSponsors } from "@/lib/sponsors";
import { getCachedActiveSeason, getOrSetCache } from "@/lib/server-cache";
import {
  Calendar,
  Radio,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function RacesCalendarPage() {
  const [activeSeason, sponsors] = await Promise.all([
    getCachedActiveSeason(),
    getSponsors({ slot: "RACE_BROADCAST" }),
  ]);

  const races = await getOrSetCache(
    `page:races:${activeSeason?.id ?? "all"}`,
    20_000,
    ["races", "circuits"],
    async () =>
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
          randomSeed: true,
          fastestLapDriverId: true,
          fastestLapTimeMs: true,
          suspensionReason: true,
          circuit: true,
          results: {
            where: { finishPosition: { lte: 3 }, status: "FINISHED" },
            include: { driver: true, team: { select: TEAM_PUBLIC_SELECT } },
            orderBy: { finishPosition: "asc" },
          },
        },
        orderBy: { roundNumber: "asc" },
      })
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 sm:flex-row sm:items-center">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-motorsport-red">
            Calendário Oficial (2 Corridas por Semana — Seção 8)
          </span>
          <h1 className="font-display text-2xl font-black uppercase text-white">
            Central de Corridas & Transmissões
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Consulte etapas realizadas, assista ao replay volta a volta com
            telemetria em tempo real ou acompanhe as próximas provas da
            temporada.
          </p>
        </div>
        <Link
          href="/admin"
          className="inline-flex items-center gap-2 rounded-xl border border-motorsport-border bg-[#08090E] px-4 py-2.5 text-xs font-bold uppercase text-slate-200 hover:border-motorsport-red hover:text-white"
        >
          <span>Painel de Direção de Prova</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Banner de Teste do Protótipo 2D: Exibido exclusivamente em ambiente de desenvolvimento/teste */}
      {process.env.NODE_ENV !== "production" && (
        <div className="relative overflow-hidden rounded-2xl border border-red-500/30 bg-gradient-to-r from-red-950/40 via-[#0B0F19] to-slate-900/60 p-5 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-600/20 border border-red-500/40 text-red-400">
                <Radio className="h-5 w-5 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-red-600 text-white shadow-sm">
                    Protótipo 2D
                  </span>
                  <span className="text-xs text-slate-400 font-mono">Interlagos • 20 Carros</span>
                </div>
                <h2 className="text-sm sm:text-base font-bold text-white mt-0.5">
                  Simulador Visual da Corrida na Pista (Feedback 2D a 60 FPS)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Veja os 20 carros disputando curva a curva em modo sem spoiler, com ultrapassagens, paradas de box e rádio da prova.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Link
                href="/races/prototype"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs uppercase tracking-wider shadow-lg shadow-red-900/40 transition-all"
              >
                Testar Simulador 2D <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Espaço Estratégico: Banner de Patrocinador de Transmissão / Corridas */}
      <SponsorBannerDisplay
        sponsors={sponsors}
        slot="RACE_BROADCAST"
        placeholderTitle="Patrocinador Oficial de Transmissão • Diplomacia Motorsport"
        compact
      />

      <DynamicSection
        section="calendar"
        loadingMessage="Atualizando calendário..."
        skeletonRows={4}
      >
        <div className="grid gap-5 md:grid-cols-2">
          {races.map((race) => {
            const isDone =
              race.status === "HOMOLOGATED" || race.status === "COMPLETED";

            return (
              <div
                key={race.id}
                className="relative overflow-hidden flex flex-col justify-between rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 transition hover:border-slate-600"
              >
                {race.circuit.imageUrl && (
                  <div className="absolute inset-0 z-0 opacity-15 pointer-events-none">
                    <img
                      src={race.circuit.imageUrl}
                      alt={race.circuit.name}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-motorsport-surface via-motorsport-surface/90 to-transparent" />
                  </div>
                )}
                <div className="relative z-10">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold uppercase text-motorsport-red">
                      Etapa #{race.roundNumber} • {race.circuit.country}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        race.status === "HOMOLOGATED"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : race.status === "COMPLETED"
                          ? "bg-blue-500/20 text-blue-300"
                          : race.status === "QUALIFYING_READY"
                          ? "bg-amber-500/20 text-amber-300"
                          : race.status === "SUSPENDED"
                          ? "bg-red-500/20 text-red-300"
                          : "bg-slate-800 text-slate-300"
                      }`}
                    >
                      {race.status === "HOMOLOGATED" && (
                        <CheckCircle2 className="h-3 w-3" />
                      )}
                      {race.status === "QUALIFYING_READY" && (
                        <Radio className="h-3 w-3" />
                      )}
                      {race.status === "SCHEDULED" && (
                        <Clock className="h-3 w-3" />
                      )}
                      {race.status === "SUSPENDED" && (
                        <AlertTriangle className="h-3 w-3" />
                      )}
                      <span>
                        {race.status === "HOMOLOGATED"
                          ? "Homologada"
                          : race.status === "COMPLETED"
                          ? "Aguardando Homologação"
                          : race.status === "QUALIFYING_READY"
                          ? "Grid Definido"
                          : race.status === "SUSPENDED"
                          ? "Suspensa"
                          : "Agendada"}
                      </span>
                    </span>
                  </div>

                  <h2 className="mt-1.5 font-display text-lg font-extrabold uppercase text-white">
                    {race.name}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {race.circuit.name} • {race.circuit.laps} voltas (
                    {race.circuit.lengthKm} km) • Clima: {race.weather}
                  </p>

                  {isDone && race.results.length > 0 ? (
                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-motorsport-border bg-[#08090E] p-3 text-xs">
                      {race.results.map((r) => (
                        <div key={r.id}>
                          <div className="text-[10px] font-bold text-amber-400">
                            {r.finishPosition}º LUGAR
                          </div>
                          <div className="truncate font-semibold text-white">
                            {r.driver.name}
                          </div>
                          <div className="truncate text-[10px] text-slate-400">
                            {r.team.shortName}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-4 flex items-center justify-between rounded-xl border border-motorsport-border/70 bg-[#08090E] px-4 py-3 text-xs text-slate-300">
                      <span className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        Programada para{" "}
                        {new Date(race.scheduledAt).toLocaleDateString(
                          "pt-BR",
                          {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          }
                        )}
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-motorsport-border pt-3 text-xs">
                  <span className="font-mono text-[11px] text-slate-500">
                    Seed: {race.randomSeed}
                  </span>
                  <Link
                    href={`/races/${race.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-motorsport-red px-3.5 py-1.5 font-bold uppercase text-white hover:bg-red-700"
                  >
                    <Radio className="h-3.5 w-3.5" />
                    <span>
                      {isDone
                        ? "Replay & Resultados"
                        : "Abrir Central da Prova"}
                    </span>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </DynamicSection>
    </div>
  );
}
