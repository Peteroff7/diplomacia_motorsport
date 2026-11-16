import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getActiveUser, isAdminAuthenticated } from "@/lib/session";
import { formatTotalRaceTime } from "@/engine/simulator";
import { F1CarVisualizer } from "@/components/F1CarVisualizer";
import { TeamCarCustomizerModal } from "@/components/TeamCarCustomizerModal";
import { RequestJoinTeamButton } from "@/components/RequestJoinTeamButton";
import { TeammateBattleCard } from "@/components/TeammateBattleCard";
import { getNotificationsStore } from "@/lib/notifications";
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
  Award,
  ExternalLink,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function TeamDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const isAdmin = isAdminAuthenticated();
  const [activeUser, notificationsStore, team] = await Promise.all([
    getActiveUser(),
    getNotificationsStore(),
    prisma.team.findUnique({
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
            race: {
              select: {
                id: true,
                roundNumber: true,
                name: true,
                circuit: {
                  select: { id: true, name: true, country: true, city: true },
                },
              },
            },
            driver: true,
          },
          orderBy: { createdAt: "desc" },
          take: 20,
        },
      },
    }),
  ]);

  if (!team) {
    notFound();
  }

  const currentCar = team.cars[0];
  const currentStanding = team.standings[0];
  const isOwner = Boolean(activeUser && activeUser.id === team.ownerId);
  const titularCount = team.drivers.filter((d) => d.isTitular).length;
  const isAlreadyMember = Boolean(
    activeUser?.driver &&
      team.drivers.some((d) => d.id === activeUser.driver?.id)
  );
  const hasPendingRequest = Boolean(
    activeUser?.driver &&
      notificationsStore.some(
        (n) =>
          n.type === "TEAM_JOIN_REQUEST" &&
          n.actionStatus === "PENDING" &&
          n.targetTeamId === team.id &&
          n.invitationData?.driverId === activeUser.driver?.id
      )
  );
  const canViewBudget = Boolean(
    activeUser &&
      (activeUser.id === team.ownerId ||
        team.drivers.some((d) => d.userId === activeUser.id))
  );

  const titularDrivers = team.drivers.filter((d) => d.isTitular);
  const battleDrivers =
    titularDrivers.length >= 2
      ? titularDrivers.slice(0, 2)
      : team.drivers.length >= 2
      ? team.drivers.slice(0, 2)
      : null;

  let battleStats = null;
  if (battleDrivers && battleDrivers.length === 2) {
    const [dA, dB] = battleDrivers;
    const battleResults = await prisma.raceResult.findMany({
      where: {
        driverId: { in: [dA.id, dB.id] },
      },
      select: {
        raceId: true,
        driverId: true,
        gridPosition: true,
        finishPosition: true,
        status: true,
        isFastestLap: true,
        pointsEarned: true,
      },
    });

    const resultsByRace = new Map<
      string,
      { resA?: (typeof battleResults)[0]; resB?: (typeof battleResults)[0] }
    >();
    for (const r of battleResults) {
      const entry = resultsByRace.get(r.raceId) || {};
      if (r.driverId === dA.id) entry.resA = r;
      if (r.driverId === dB.id) entry.resB = r;
      resultsByRace.set(r.raceId, entry);
    }

    let qualifyA = 0;
    let qualifyB = 0;
    let raceA = 0;
    let raceB = 0;
    let racesTogether = 0;

    resultsByRace.forEach((pair) => {
      if (pair.resA && pair.resB) {
        racesTogether++;
        if (pair.resA.gridPosition < pair.resB.gridPosition) qualifyA++;
        else if (pair.resB.gridPosition < pair.resA.gridPosition) qualifyB++;

        const aFinished = pair.resA.status === "FINISHED";
        const bFinished = pair.resB.status === "FINISHED";
        if (aFinished && !bFinished) raceA++;
        else if (!aFinished && bFinished) raceB++;
        else {
          if (pair.resA.finishPosition < pair.resB.finishPosition) raceA++;
          else if (pair.resB.finishPosition < pair.resA.finishPosition) raceB++;
        }
      }
    });

    battleStats = {
      racesTogether,
      qualifyH2H: { driverA: qualifyA, driverB: qualifyB },
      raceH2H: { driverA: raceA, driverB: raceB },
      points: { driverA: dA.careerPoints, driverB: dB.careerPoints },
      podiums: { driverA: dA.careerPodiums, driverB: dB.careerPodiums },
      wins: { driverA: dA.careerWins, driverB: dB.careerWins },
      fastestLaps: {
        driverA: dA.careerFastestLaps,
        driverB: dB.careerFastestLaps,
      },
    };
  }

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

      {/* Espaço Estratégico: Patrocinador Oficial da Escuderia */}
      {team.sponsorLogoUrl ? (
        <section className="relative overflow-hidden rounded-2xl border border-motorsport-border bg-gradient-to-r from-[#0B0E17] via-[#101422] to-[#0B0E17] p-5 shadow-2xl transition hover:border-amber-500/50">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-motorsport-border/60 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400 shadow-sm">
                <Award className="h-4 w-4" />
              </div>
              <div>
                <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-amber-400">
                  Patrocinador Oficial da Escuderia
                </span>
                <div className="font-display text-base font-bold uppercase text-white">
                  {team.sponsorName || "Patrocinador Master"}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {team.sponsorTagline && (
                <span className="hidden sm:inline rounded-full border border-slate-700/80 bg-[#08090E] px-3 py-1 font-mono text-[11px] text-slate-300">
                  {team.sponsorTagline}
                </span>
              )}

              {team.sponsorTargetUrl && (
                <a
                  href={team.sponsorTargetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1 font-mono text-xs font-bold uppercase text-amber-300 transition hover:bg-amber-500 hover:text-black"
                >
                  <span>Conhecer Parceiro</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>

          <div className="relative mt-4 h-36 sm:h-44 md:h-52 w-full overflow-hidden rounded-xl border border-motorsport-border bg-[#06070B] p-2 flex items-center justify-center">
            <img
              src={team.sponsorLogoUrl}
              alt={team.sponsorName || "Patrocinador Oficial"}
              className="max-h-full max-w-full object-contain transition-transform duration-500 hover:scale-[1.02]"
            />
          </div>
        </section>
      ) : (
        <section className="relative overflow-hidden rounded-2xl border border-dashed border-motorsport-border/80 bg-gradient-to-r from-[#0B0E17] via-[#0E121E] to-[#0B0E17] px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-500/20 bg-amber-500/5 text-amber-400/70">
                <Award className="h-4 w-4" />
              </div>
              <div>
                <div className="font-mono text-[9px] font-bold uppercase tracking-widest text-slate-400">
                  Espaço Comercial Exclusivo
                </div>
                <div className="font-display text-sm font-bold uppercase text-slate-300">
                  Patrocinador Oficial • {team.name}
                </div>
                <p className="text-[11px] text-slate-400">
                  Espaço reservado para a marca parceira oficial da escuderia.
                </p>
              </div>
            </div>

            {isAdmin && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 font-mono text-[11px] font-bold uppercase text-amber-300 hover:bg-amber-500/25 transition"
              >
                <span>Configurar no Painel Admin</span>
                <ExternalLink className="h-3 w-3" />
              </Link>
            )}
          </div>
        </section>
      )}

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

            {Array.from({ length: Math.max(0, 2 - titularCount) }).map((_, i) => {
              const seatNum = titularCount + i + 1;
              return (
                <div
                  key={`open-seat-${seatNum}`}
                  className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-xl border border-dashed border-emerald-500/40 bg-emerald-950/15 p-4 transition hover:border-emerald-500/60"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] font-bold uppercase text-emerald-400">
                        Cockpit #{seatNum} • Vaga Aberta
                      </span>
                      <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-emerald-300">
                        Vaga Disponível
                      </span>
                    </div>
                    <div className="mt-0.5 font-display text-sm font-bold uppercase text-white">
                      Vaga para Piloto Titular
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Cockpit disponível para contratação oficial nesta escuderia.
                    </p>
                  </div>

                  <div>
                    <RequestJoinTeamButton
                      teamId={team.id}
                      teamName={team.name}
                      hasOpenSeat={true}
                      isAlreadyMember={isAlreadyMember}
                      hasDriverProfile={Boolean(activeUser?.driver)}
                      isLoggedIn={Boolean(activeUser)}
                      isOwner={isOwner}
                      hasPendingRequest={hasPendingRequest}
                      currentTeamName={activeUser?.driver?.team?.name}
                    />
                  </div>
                </div>
              );
            })}

            {titularCount >= 2 && (
              <div className="rounded-lg border border-slate-800/80 bg-[#08090E] p-2.5 text-center text-xs text-slate-400 font-mono">
                ✓ Grid de Pilotos Titulares Completo (2/2)
              </div>
            )}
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

      {/* Teammate Battle (Duelo Interno da Garagem) */}
      {battleDrivers && battleStats && (
        <TeammateBattleCard
          driverA={{
            id: battleDrivers[0].id,
            name: battleDrivers[0].name,
            code: battleDrivers[0].code,
            number: battleDrivers[0].number,
            avatarUrl: battleDrivers[0].avatarUrl,
            overall: battleDrivers[0].attributes?.overall ?? 60,
          }}
          driverB={{
            id: battleDrivers[1].id,
            name: battleDrivers[1].name,
            code: battleDrivers[1].code,
            number: battleDrivers[1].number,
            avatarUrl: battleDrivers[1].avatarUrl,
            overall: battleDrivers[1].attributes?.overall ?? 60,
          }}
          teamColor={team.primaryColor}
          teamName={team.name}
          stats={battleStats}
        />
      )}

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

