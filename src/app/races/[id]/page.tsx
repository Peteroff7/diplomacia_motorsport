import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import {
  RACE_EVENT_PUBLIC_SELECT,
  TEAM_PUBLIC_SELECT,
} from "@/lib/prisma-selects";
import { getActiveUser, getStaffUser } from "@/lib/session";
import { RaceBroadcastPlayer } from "@/components/RaceBroadcastPlayer";
import { TireStrategyPlanner } from "@/components/TireStrategyPlanner";
import { DynamicSection } from "@/components/DynamicSection";
import { SponsorBannerDisplay } from "@/components/SponsorBannerDisplay";
import { getSponsors } from "@/lib/sponsors";
import { LapSnapshot, QualifyingEntry, WeatherCondition } from "@/engine/types";
import { generateCircuitRecommendations } from "@/engine/strategy-recommender";
import { formatBrazilDate } from "@/lib/timezone";
import { ArrowLeft, MapPin, Calendar } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function RaceDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const [race, sponsors, authData] = await Promise.all([
    prisma.race.findUnique({
      where: { id: params.id },
      include: {
        circuit: true,
        season: true,
        results: {
          include: {
            driver: true,
            team: { select: TEAM_PUBLIC_SELECT },
          },
          orderBy: { finishPosition: "asc" },
        },
        events: {
          select: RACE_EVENT_PUBLIC_SELECT,
          orderBy: [{ lap: "asc" }, { createdAt: "asc" }],
        },
        strategies: {
          include: {
            team: { select: TEAM_PUBLIC_SELECT },
          },
        },
      },
    }),
    getSponsors({ slot: "RACE_BROADCAST" }),
    getActiveUser().then(async (user) => ({
      user,
      staff: await getStaffUser(user),
    })),
  ]);

  const { user: activeUser, staff } = authData;

  if (!race) {
    notFound();
  }

  const isStaff = !!staff;
  const isOwner = !!activeUser?.ownedTeam;
  const isTitularDriver =
    !!activeUser?.driver?.isTitular && !!activeUser?.driver?.team;

  // Apenas o proprietário, administrador ou piloto titular da equipe têm acesso à aba
  const canAccessStrategy = isStaff || isOwner || isTitularDriver;

  let userTeamInfo: {
    id: string;
    name: string;
    shortName: string;
    primaryColor: string;
  } | null = null;

  if (activeUser?.ownedTeam) {
    userTeamInfo = {
      id: activeUser.ownedTeam.id,
      name: activeUser.ownedTeam.name,
      shortName: activeUser.ownedTeam.shortName,
      primaryColor: activeUser.ownedTeam.primaryColor,
    };
  } else if (isTitularDriver && activeUser?.driver?.team) {
    userTeamInfo = {
      id: activeUser.driver.team.id,
      name: activeUser.driver.team.name,
      shortName: activeUser.driver.team.shortName,
      primaryColor: activeUser.driver.team.primaryColor,
    };
  }

  const approvedTeams = isStaff
    ? await prisma.team.findMany({
        where: { status: "APPROVED" },
        select: {
          id: true,
          name: true,
          shortName: true,
          primaryColor: true,
        },
        orderBy: { name: "asc" },
      })
    : [];

  const userTeamObj =
    activeUser?.ownedTeam ?? activeUser?.driver?.team ?? null;

  const mechanicsLevel = userTeamObj?.mechanicsLevel ?? 1;
  const teamLevel = userTeamObj?.teamLevel ?? 1;

  const recommendations = generateCircuitRecommendations(
    race.circuit,
    (race.weather as WeatherCondition) || "DRY",
    mechanicsLevel,
    teamLevel
  );

  // Regra Obrigatória (Seção 3): Escuderias com nível < 5 NÃO recebem estimativa de tempo médio por volta
  if (teamLevel < 5) {
    recommendations.hasUnlockedLapTimeEstimate = false;
    recommendations.recommended.estimatedAvgLapTimeMs = null;
    recommendations.recommended.formattedAvgLapTime = null;
    recommendations.conservative.estimatedAvgLapTimeMs = null;
    recommendations.conservative.formattedAvgLapTime = null;
    recommendations.aggressive.estimatedAvgLapTimeMs = null;
    recommendations.aggressive.formattedAvgLapTime = null;
  }

  const parsedStrategies = race.strategies.map((st) => ({
    id: st.id,
    teamId: st.teamId,
    pitStopsCount: st.pitStopsCount as 1 | 2 | 3 | 4,
    stintCompounds: JSON.parse(st.stintCompoundsJson),
    plannedPitLaps: JSON.parse(st.plannedPitLapsJson),
    riskLevel: st.riskLevel as any,
    updatedAt: st.updatedAt.toISOString(),
  }));

  const userSavedStrategy = userTeamInfo
    ? parsedStrategies.find((s) => s.teamId === userTeamInfo?.id) ?? null
    : null;

  // Edição estritamente restrita ao proprietário da escuderia e à administração
  const isRaceOpen =
    race.status === "SCHEDULED" || race.status === "QUALIFYING_READY";
  const canEdit = isRaceOpen && (isStaff || isOwner);

  // Proteção de sigilo estratégico: escuderias só recebem sua própria estratégia
  const visibleStrategies = isStaff
    ? parsedStrategies
    : parsedStrategies.filter((s) => s.teamId === userTeamInfo?.id);

  const qualifying: QualifyingEntry[] = race.qualyResultsJson
    ? JSON.parse(race.qualyResultsJson)
    : [];
  const lapSnapshots: LapSnapshot[] = race.lapSnapshotsJson
    ? JSON.parse(race.lapSnapshotsJson)
    : [];

  const formattedResults = race.results.map((r) => ({
    id: r.id,
    driverId: r.driverId,
    driverName: r.driver.name,
    driverCode: r.driver.code,
    driverNumber: r.driver.number,
    teamId: r.teamId,
    teamName: r.team.name,
    teamColor: r.team.primaryColor,
    gridPosition: r.gridPosition,
    qualyTimeMs: r.qualyTimeMs,
    finishPosition: r.finishPosition,
    totalTimeMs: r.totalTimeMs,
    gapToLeaderMs: r.gapToLeaderMs,
    intervalToAheadMs: r.intervalToAheadMs,
    lapsCompleted: r.lapsCompleted,
    fastestLapTimeMs: r.fastestLapTimeMs,
    isFastestLap: r.isFastestLap,
    pitStopsCount: r.pitStopsCount,
    tireStrategy: r.tireStrategy,
    status: r.status,
    dnfReason: r.dnfReason,
    pointsEarned: r.pointsEarned,
    xpEarned: r.xpEarned,
    penaltySeconds: r.penaltySeconds,
    penaltyReason: r.penaltyReason,
  }));

  return (
    <div className="space-y-6">
      <Link
        href="/races"
        className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Voltar ao Calendário de Corridas</span>
      </Link>

      {/* Cabeçalho do Grande Prêmio */}
      <div className="relative overflow-hidden rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
        {race.circuit.imageUrl && (
          <div className="absolute inset-0 z-0 opacity-20 pointer-events-none">
            <img
              src={race.circuit.imageUrl}
              alt={race.circuit.name}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-motorsport-surface via-motorsport-surface/80 to-transparent" />
          </div>
        )}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-motorsport-red">
              <span>
                {race.season.name} • Etapa #{race.roundNumber}
              </span>
            </div>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-black uppercase text-white">
              {race.name}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-4 text-xs text-slate-400">
              <span className="flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-motorsport-red" />
                {race.circuit.name} ({race.circuit.lengthKm} km •{" "}
                {race.circuit.laps} voltas)
              </span>
              <span className="flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                {formatBrazilDate(race.scheduledAt, {
                  day: "2-digit",
                  month: "long",
                  year: "numeric",
                })}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 text-center text-xs">
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-3 py-2">
              <div className="text-[10px] text-slate-400">Peso Aero</div>
              <div className="font-mono font-bold text-white">
                {Math.round(race.circuit.weightAero * 100)}%
              </div>
            </div>
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-3 py-2">
              <div className="text-[10px] text-slate-400">Peso Motor</div>
              <div className="font-mono font-bold text-white">
                {Math.round(race.circuit.weightEngine * 100)}%
              </div>
            </div>
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-3 py-2">
              <div className="text-[10px] text-slate-400">Peso Pneus</div>
              <div className="font-mono font-bold text-white">
                {Math.round(race.circuit.weightTires * 100)}%
              </div>
            </div>
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-3 py-2">
              <div className="text-[10px] text-slate-400">Peso Chassi</div>
              <div className="font-mono font-bold text-white">
                {Math.round(race.circuit.weightChassis * 100)}%
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Espaço Estratégico: Banner de Patrocinador na Transmissão Ao Vivo */}
      <SponsorBannerDisplay
        sponsors={sponsors}
        slot="RACE_BROADCAST"
        placeholderTitle="Patrocinador Oficial da Transmissão Ao Vivo"
        compact
      />

      {/* Seção Estratégica: Restrita à Escuderia (Proprietário: Edição / Piloto Titular: Somente Leitura) */}
      {canAccessStrategy && (
        <TireStrategyPlanner
          raceId={race.id}
          raceName={race.name}
          totalLaps={race.circuit.laps}
          weather={race.weather}
          tireWearRate={race.circuit.tireWearRate}
          circuitLengthKm={race.circuit.lengthKm}
          userTeam={userTeamInfo}
          approvedTeams={approvedTeams}
          isAdmin={isStaff}
          canEdit={canEdit}
          isTitularDriver={isTitularDriver && !isOwner && !isStaff}
          mechanicsLevel={mechanicsLevel}
          teamLevel={teamLevel}
          initialRecommendations={recommendations}
          initialStrategy={userSavedStrategy}
          allStrategies={visibleStrategies}
        />
      )}

      {/* Player Interativo de Transmissão Volta a Volta com Carregamento Sob Demanda */}
      <DynamicSection
        section="race_results"
        loadingMessage="Buscando resultados..."
        queryParams={{ raceId: race.id }}
        skeletonRows={4}
      >
        <RaceBroadcastPlayer
          raceId={race.id}
          raceName={race.name}
          circuitName={race.circuit.name}
          circuitLengthKm={race.circuit.lengthKm}
          circuitSvgPath={race.circuit.svgPath}
          totalLaps={race.circuit.laps}
          roundNumber={race.roundNumber}
          status={race.status}
          weather={race.weather}
          scheduledAt={race.scheduledAt.toISOString()}
          initialUpdatedAt={race.updatedAt.toISOString()}
          qualifying={qualifying}
          lapSnapshots={lapSnapshots}
          results={formattedResults}
          events={race.events.map((ev, idx) => ({
            id: ev.id,
            seq: idx + 1,
            lap: ev.lap,
            type: ev.type,
            severity: ev.severity,
            primaryDriverName: ev.primaryDriverName,
            teamColor: ev.teamColor,
            description: ev.description,
            createdAt: ev.createdAt.toISOString(),
          }))}
          isAdmin={isStaff}
        />
      </DynamicSection>
    </div>
  );
}
