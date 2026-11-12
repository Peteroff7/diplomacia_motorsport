import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getActiveUser, isAdminAuthenticated } from "@/lib/session";
import { formatTotalRaceTime } from "@/engine/simulator";
import { F1CarVisualizer } from "@/components/F1CarVisualizer";
import { TeamCarCustomizerModal } from "@/components/TeamCarCustomizerModal";
import {
  getTeamFontColorHex,
  parseCarVisualConfig,
} from "@/lib/car-visuals";
import {
  Shield,
  Users,
  Wrench,
  Trophy,
  History,
  DollarSign,
  ArrowLeft,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function TeamDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const isAdmin = isAdminAuthenticated();
  const activeUser = await getActiveUser();
  const team = await prisma.team.findUnique({
    where: { id: params.id },
    include: {
      owner: true,
      drivers: {
        include: { attributes: true },
        orderBy: { number: "asc" },
      },
      cars: {
        include: { season: true },
        orderBy: { updatedAt: "desc" },
      },
      developments: {
        orderBy: { createdAt: "desc" },
        take: 10,
      },
      standings: {
        where: { type: "CONSTRUCTOR" },
        include: { season: true },
      },
      raceResults: {
        include: {
          race: { include: { circuit: true } },
          driver: true,
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      },
    },
  });

  if (!team) {
    notFound();
  }

  const currentCar = team.cars[0];
  const currentStanding = team.standings[0];
  const isOwner = Boolean(activeUser && activeUser.id === team.ownerId);
  const canViewBudget = Boolean(
    activeUser &&
      (activeUser.id === team.ownerId ||
        team.drivers.some((d) => d.userId === activeUser.id))
  );

  return (
    <div className="space-y-8">
      <Link
        href="/teams"
        className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Voltar para Diretório de Escuderias</span>
      </Link>

      {/* Banner Institucional da Escuderia */}
      <section className="relative overflow-hidden rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 sm:p-8">
        <div
          className="absolute inset-x-0 top-0 h-2"
          style={{
            background: `linear-gradient(90deg, ${team.primaryColor}, ${team.secondaryColor})`,
          }}
        />
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="flex items-center gap-4">
            <div
              className="flex h-16 w-16 items-center justify-center rounded-2xl font-display text-xl font-black shadow-xl"
              style={{
                backgroundColor: team.primaryColor,
                color: getTeamFontColorHex(team.logoUrl, team.primaryColor),
              }}
            >
              {team.shortName}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-slate-300">
                  Escuderia Homologada • Temporada #{team.foundedSeason}
                </span>
              </div>
              <h1 className="mt-1 font-display text-2xl sm:text-3xl font-black uppercase text-white">
                {team.name}
              </h1>
              <p className="text-xs text-slate-400">
                Proprietário:{" "}
                <strong className="text-white">{team.owner.name}</strong> •
                Cores Oficiais:{" "}
                <span className="font-mono">{team.primaryColor}</span> /{" "}
                <span className="font-mono">{team.secondaryColor}</span>
              </p>
            </div>
          </div>

          <div
            className={`grid gap-3 text-center ${
              canViewBudget ? "grid-cols-3" : "grid-cols-2"
            }`}
          >
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-4 py-3">
              <div className="text-[10px] uppercase text-slate-400">
                Posição Atual
              </div>
              <div className="font-display text-xl font-black text-white">
                {currentStanding ? `${currentStanding.position}º` : "-"}
              </div>
            </div>
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-4 py-3">
              <div className="text-[10px] uppercase text-slate-400">
                Pontos
              </div>
              <div className="font-display text-xl font-black text-amber-400">
                {currentStanding?.points ?? 0}
              </div>
            </div>
            {canViewBudget && (
              <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-4 py-3">
                <div className="text-[10px] uppercase text-slate-400">
                  Orçamento
                </div>
                <div className="font-mono text-sm font-bold text-emerald-400">
                  ${(team.budget / 1000000).toFixed(2)}M
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Showroom Oficial do Monoposto + Botão Escolha do Chassi */}
        <div className="mt-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Showroom Oficial do Monoposto ({currentCar?.modelName || team.requestedCarModel})
            </span>
            {isOwner && (
              <TeamCarCustomizerModal
                teamId={team.id}
                teamName={team.name}
                shortName={team.shortName}
                initialPrimaryColor={team.primaryColor}
                initialSecondaryColor={team.secondaryColor}
                initialModelName={
                  currentCar?.modelName || team.requestedCarModel
                }
                initialLogoUrl={team.logoUrl}
                carNumber={team.drivers[0]?.number ?? 1}
                buttonLabel="Escolha do Chassi & Pintura"
              />
            )}
          </div>
          <F1CarVisualizer
            primaryColor={team.primaryColor}
            secondaryColor={team.secondaryColor}
            shortName={team.shortName}
            modelName={currentCar?.modelName || team.requestedCarModel}
            carNumber={team.drivers[0]?.number ?? 1}
            config={parseCarVisualConfig(team.logoUrl, team.primaryColor)}
          />
        </div>
      </section>

      {/* Pilotos Titulares e Especificações Técnicas do Carro */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Dupla de Pilotos */}
        <div className="lg:col-span-6 rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-motorsport-red" />
              <h2 className="font-display text-base font-bold uppercase text-white">
                Dupla de Pilotos Titulares
              </h2>
            </div>
            {activeUser?.id === team.ownerId && (
              <Link
                href="/garage"
                className="text-xs font-bold text-red-400 hover:underline"
              >
                Gerenciar na Garagem →
              </Link>
            )}
          </div>

          <div className="space-y-3">
            {team.drivers.map((drv, idx) => (
              <Link
                key={drv.id}
                href={`/drivers/${drv.id}`}
                className="flex items-center justify-between rounded-xl border border-motorsport-border bg-[#0B0E17] p-4 transition hover:border-slate-500"
              >
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400">
                    Carro #{idx + 1} • Número #{drv.number}
                  </span>
                  <div className="font-display text-base font-bold text-white">
                    {drv.name}{" "}
                    <span className="font-mono text-xs text-slate-400">
                      ({drv.code})
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    Nível {drv.level} • Vitórias: {drv.careerWins} • Pódios:{" "}
                    {drv.careerPodiums} • Pontos na Carreira: {drv.careerPoints}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] uppercase text-slate-400">
                    Overall
                  </div>
                  <div className="font-display text-2xl font-black text-white">
                    {drv.attributes?.overall ?? 60}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Monoposto e Atributos Técnicos */}
        <div className="lg:col-span-6 rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wrench className="h-5 w-5 text-amber-400" />
              <h2 className="font-display text-base font-bold uppercase text-white">
                Monoposto: {currentCar?.modelName || "STD"}
              </h2>
            </div>
            <span className="rounded bg-amber-500/20 px-2.5 py-0.5 font-mono text-xs font-bold text-amber-300">
              OVR {currentCar?.overall ?? 60}
            </span>
          </div>

          {currentCar && (
            <div className="space-y-4">
              {[
                {
                  label: "Aerodinâmica (Curvas e Estabilidade)",
                  val: currentCar.aerodynamics,
                },
                {
                  label: "Motor (Aceleração e Velocidade Final)",
                  val: currentCar.engine,
                },
                {
                  label: "Pneus (Aderência e Conservação)",
                  val: currentCar.tires,
                },
                {
                  label: "Chassi (Equilíbrio e Dirigibilidade)",
                  val: currentCar.chassis,
                },
              ].map((attr) => (
                <div key={attr.label}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="font-medium text-slate-300">
                      {attr.label}
                    </span>
                    <span className="font-mono font-bold text-white">
                      {attr.val} / 100
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#08090E]">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${attr.val}%`,
                        backgroundColor: team.primaryColor,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Histórico de Resultados da Escuderia */}
      <section className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
        <div className="mb-4 flex items-center gap-2">
          <History className="h-5 w-5 text-motorsport-red" />
          <h2 className="font-display text-base font-bold uppercase text-white">
            Histórico Oficial de Resultados nas Pistas
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-motorsport-border text-[11px] uppercase text-slate-400">
                <th className="py-2.5">Etapa</th>
                <th className="py-2.5">Piloto</th>
                <th className="py-2.5 text-center">Grid</th>
                <th className="py-2.5 text-center">Chegada</th>
                <th className="py-2.5">Estratégia</th>
                <th className="py-2.5 text-right">Tempo / Status</th>
                <th className="py-2.5 text-right">Pontos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-motorsport-border/60">
              {team.raceResults.map((res) => (
                <tr key={res.id} className="hover:bg-slate-800/40">
                  <td className="py-2.5 font-semibold text-white">
                    <Link
                      href={`/races/${res.raceId}`}
                      className="hover:text-red-400"
                    >
                      R#{res.race.roundNumber} — {res.race.circuit.city}
                    </Link>
                  </td>
                  <td className="py-2.5 text-slate-300">{res.driver.name}</td>
                  <td className="py-2.5 text-center font-mono text-slate-400">
                    P{res.gridPosition}
                  </td>
                  <td className="py-2.5 text-center font-display font-bold text-white">
                    {res.status === "FINISHED"
                      ? `${res.finishPosition}º`
                      : "DNF"}
                  </td>
                  <td className="py-2.5 font-mono text-[11px] text-slate-400">
                    {res.tireStrategy}
                  </td>
                  <td className="py-2.5 text-right font-mono text-slate-300">
                    {res.status === "FINISHED"
                      ? formatTotalRaceTime(res.totalTimeMs)
                      : res.dnfReason || res.status}
                  </td>
                  <td className="py-2.5 text-right font-display font-bold text-amber-400">
                    +{res.pointsEarned}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

