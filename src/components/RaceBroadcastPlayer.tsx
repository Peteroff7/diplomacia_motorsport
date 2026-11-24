"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LapSnapshot,
  QualifyingEntry,
  TireCompound,
} from "@/engine/types";
import { formatLapTime, formatTotalRaceTime } from "@/engine/simulator";
import {
  RaceRealtimeClient,
  RealtimeRaceEvent,
} from "@/lib/realtime-client";
import { formatBrazilDateTime } from "@/lib/timezone";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Radio,
  Flag,
  Zap,
  CheckCircle2,
  CloudRain,
  Sun,
  Wifi,
  Sparkles,
  UserPlus,
} from "lucide-react";
import {
  Race2DTrackViewer,
  LapSnapshotData,
  RaceEventData,
} from "@/components/Race2DTrackViewer";

interface ResultRow {
  id: string;
  driverId: string;
  driverName: string;
  driverCode: string;
  driverNumber: number;
  teamId: string;
  teamName: string;
  teamColor: string;
  gridPosition: number;
  qualyTimeMs: number;
  finishPosition: number;
  totalTimeMs: number;
  gapToLeaderMs: number;
  intervalToAheadMs: number;
  lapsCompleted: number;
  fastestLapTimeMs: number;
  isFastestLap: boolean;
  pitStopsCount: number;
  tireStrategy: string;
  status: string;
  dnfReason?: string | null;
  pointsEarned: number;
  xpEarned: number;
  penaltySeconds: number;
  penaltyReason?: string | null;
}

interface RaceBroadcastPlayerProps {
  raceId: string;
  raceName: string;
  circuitName?: string;
  circuitLengthKm?: number;
  circuitSvgPath?: string | null;
  totalLaps?: number;
  roundNumber: number;
  status: string;
  weather: string;
  scheduledAt?: string | Date;
  initialUpdatedAt?: string;
  qualifying: QualifyingEntry[];
  lapSnapshots: LapSnapshot[];
  results: ResultRow[];
  events: RealtimeRaceEvent[];
  isAdmin?: boolean;
}

const TIRE_BADGE: Record<
  TireCompound,
  { letter: string; classes: string; label: string }
> = {
  SOFT: {
    letter: "S",
    classes: "border-red-500 bg-red-500/20 text-red-300",
    label: "Macio",
  },
  MEDIUM: {
    letter: "M",
    classes: "border-amber-400 bg-amber-400/20 text-amber-200",
    label: "Médio",
  },
  HARD: {
    letter: "H",
    classes: "border-slate-200 bg-slate-100/15 text-white",
    label: "Duro",
  },
  WET: {
    letter: "W",
    classes: "border-blue-400 bg-blue-500/20 text-blue-200",
    label: "Chuva",
  },
};

export function RaceBroadcastPlayer({
  raceId,
  raceName,
  circuitName,
  circuitLengthKm,
  circuitSvgPath,
  totalLaps,
  status: initialStatus,
  scheduledAt,
  initialUpdatedAt,
  qualifying: initialQualifying,
  lapSnapshots: initialSnapshots,
  results: initialResults,
  events: initialEvents,
  isAdmin = false,
}: RaceBroadcastPlayerProps) {
  const router = useRouter();

  // Estados sincronizados em tempo real pelo servidor (Melhoria 4)
  const [liveStatus, setLiveStatus] = useState(initialStatus);
  const [liveQualifying, setLiveQualifying] =
    useState<QualifyingEntry[]>(initialQualifying);
  const [liveSnapshots, setLiveSnapshots] =
    useState<LapSnapshot[]>(initialSnapshots);
  const [liveResults, setLiveResults] = useState<ResultRow[]>(initialResults);
  const [liveEvents, setLiveEvents] =
    useState<RealtimeRaceEvent[]>(initialEvents);
  const [trackFlag, setTrackFlag] = useState<
    "GREEN" | "YELLOW" | "RED" | "CHECKERED"
  >(() => {
    if (initialStatus === "SUSPENDED") return "RED";
    if (initialStatus === "COMPLETED" || initialStatus === "HOMOLOGATED") {
      return "CHECKERED";
    }
    const hasIncident = initialEvents.some(
      (e) => e.type === "DNF" || e.type === "INCIDENT"
    );
    return hasIncident ? "YELLOW" : "GREEN";
  });
  const [realtimeConnection, setRealtimeConnection] = useState<
    "CONNECTED" | "RECONNECTING" | "POLLING_FALLBACK"
  >("CONNECTED");

  const hasBroadcast = liveSnapshots.length > 0;
  const [activeTab, setActiveTab] = useState<
    "2D_TRACK" | "BROADCAST" | "QUALIFYING" | "RESULTS"
  >(
    hasBroadcast
      ? "2D_TRACK"
      : liveQualifying.length > 0
      ? "QUALIFYING"
      : "RESULTS"
  );

  const [currentLapIdx, setCurrentLapIdx] = useState(
    hasBroadcast ? liveSnapshots.length - 1 : 0
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(1100);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState("");

  // Sincroniza estados locais quando o SSR revalida (ex: após ação administrativa via router.refresh())
  useEffect(() => {
    setLiveStatus(initialStatus);
    setLiveQualifying(initialQualifying);
    setLiveSnapshots(initialSnapshots);
    setLiveResults(initialResults);
    setLiveEvents(initialEvents);
    if (initialStatus === "SUSPENDED") {
      setTrackFlag("RED");
    } else if (initialStatus === "COMPLETED" || initialStatus === "HOMOLOGATED") {
      setTrackFlag("CHECKERED");
    } else if (
      initialEvents.some((e) => e.type === "DNF" || e.type === "INCIDENT")
    ) {
      setTrackFlag("YELLOW");
    } else {
      setTrackFlag("GREEN");
    }
  }, [
    initialUpdatedAt,
    initialStatus,
    initialQualifying,
    initialSnapshots,
    initialResults,
    initialEvents,
  ]);

  // Assinatura de atualizações em tempo real (Polling condicional por updatedAt / WebSocket opcional)
  useEffect(() => {
    const client = new RaceRealtimeClient(
      raceId,
      initialEvents,
      (payload, mergedEvents, connState) => {
        setRealtimeConnection(connState);
        setLiveStatus(payload.status);
        if (!payload.unchanged) {
          setTrackFlag(payload.trackFlag);
          setLiveEvents(mergedEvents);

          if (payload.qualifying) {
            setLiveQualifying(payload.qualifying);
          }
          if (payload.lapSnapshots && payload.lapSnapshots.length > 0) {
            const nextSnapshots = payload.lapSnapshots;
            setLiveSnapshots((prev) => {
              if (prev.length === 0 && nextSnapshots.length > 0) {
                setCurrentLapIdx(0);
                setActiveTab("BROADCAST");
                setIsPlaying(true);
              }
              return nextSnapshots;
            });
          }
          if (payload.results) {
            setLiveResults(payload.results as ResultRow[]);
          }
        } else if (
          payload.status === "SUSPENDED" ||
          payload.status === "COMPLETED" ||
          payload.status === "HOMOLOGATED"
        ) {
          setTrackFlag(payload.trackFlag);
        }
      },
      initialStatus,
      initialUpdatedAt
    );

    client.start();
    return () => client.stop();
  }, [raceId, initialStatus, initialUpdatedAt, initialEvents]);

  useEffect(() => {
    if (!isPlaying || !hasBroadcast) return;
    const timer = setInterval(() => {
      setCurrentLapIdx((prev) => {
        if (prev >= liveSnapshots.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, speedMs);

    return () => clearInterval(timer);
  }, [isPlaying, speedMs, hasBroadcast, liveSnapshots.length]);

  async function runRaceControlAction(
    action:
      | "PREPARE_QUALY"
      | "SIMULATE_RACE"
      | "HOMOLOGATE_RACE"
      | "REVERT_HOMOLOGATION"
      | "ADD_DRIVERS_TO_GRID"
  ) {
    setActionError("");
    let forceEarlier = false;

    if (action === "ADD_DRIVERS_TO_GRID") {
      const confirmed = window.confirm(
        "Deseja verificar e adicionar novos pilotos inscritos às últimas colocações do grid de largada?\n\nPilotos titulares de escuderias aprovadas que não estavam na classificação serão incluídos no final do grid sem alterar quem já se qualificou."
      );
      if (!confirmed) return;
    }

    if (action === "PREPARE_QUALY" || action === "SIMULATE_RACE") {
      const scheduledMs = scheduledAt ? new Date(scheduledAt).getTime() : 0;
      if (scheduledMs > Date.now()) {
        const formatted = formatBrazilDateTime(scheduledMs, {
          dateStyle: "short",
          timeStyle: "short",
        });
        const isQualy = action === "PREPARE_QUALY";
        const confirmed = window.confirm(
          `ATENÇÃO: Esta prova está agendada para ${formatted}.\n\nDeseja realmente antecipar e ${
            isQualy ? "processar a classificação" : "DISPARAR a largada da corrida"
          } antes do horário previsto?`
        );
        if (!confirmed) return;
        forceEarlier = true;
      }
    }

    setActionLoading(true);
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, raceId, forceEarlier }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || "Falha ao executar ação.");
      } else {
        if (action === "ADD_DRIVERS_TO_GRID") {
          if (data.qualifying) {
            setLiveQualifying(data.qualifying);
          }
          alert(data.message || "Grid atualizado com sucesso!");
        }
        if (action === "SIMULATE_RACE") {
          setActiveTab("BROADCAST");
          setCurrentLapIdx(0);
          setIsPlaying(true);
        }
        router.refresh();
      }
    } finally {
      setActionLoading(false);
    }
  }

  async function handleRemoveDriverFromGrid(
    driverId: string,
    driverNumber: number,
    driverName: string
  ) {
    const confirmed = window.confirm(
      `Deseja realmente remover o piloto #${driverNumber} ${driverName} do grid de largada desta etapa?\n\nAs posições dos demais pilotos atrás dele serão reordenadas automaticamente.`
    );
    if (!confirmed) return;

    setActionLoading(true);
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REMOVE_DRIVER_FROM_GRID",
          raceId,
          driverId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Falha ao remover piloto do grid.");
      } else {
        if (data.qualifying) {
          setLiveQualifying(data.qualifying);
        }
        alert(
          `Piloto #${driverNumber} ${driverName} removido do grid com sucesso!`
        );
        router.refresh();
      }
    } finally {
      setActionLoading(false);
    }
  }

  const currentSnapshot: LapSnapshot | null = hasBroadcast
    ? liveSnapshots[Math.min(currentLapIdx, liveSnapshots.length - 1)]
    : null;

  const currentLapNumber = currentSnapshot?.lap ?? 1;
  const visibleEvents = liveEvents.filter((e) => e.lap <= currentLapNumber);

  return (
    <div className="space-y-6">
      {/* Barra de Status de Tempo Real e Bandeiras */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-motorsport-border bg-[#0B0E17] px-4 py-2.5 text-xs">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-emerald-400">
            <Wifi className={`h-3.5 w-3.5 ${liveStatus === "HOMOLOGATED" ? "" : "animate-pulse"}`} />
            {liveStatus === "HOMOLOGATED"
              ? "REPLAY E DADOS OFICIAIS HOMOLOGADOS"
              : realtimeConnection === "CONNECTED"
              ? "STREAM EM TEMPO REAL ATIVO"
              : "RECONECTANDO STREAM..."}
          </span>
          <span className="text-slate-600">•</span>
          <span className="font-mono text-[11px] text-slate-300">
            Estado da Sessão: <strong className="text-white">{liveStatus}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`rounded px-2.5 py-0.5 font-display text-[10px] font-black uppercase ${
              trackFlag === "RED"
                ? "bg-red-600 text-white"
                : trackFlag === "YELLOW"
                ? "bg-amber-400 text-black"
                : trackFlag === "CHECKERED"
                ? "bg-white text-black"
                : "bg-emerald-500 text-black"
            }`}
          >
            {trackFlag === "RED"
              ? "BANDEIRA VERMELHA (PROVA SUSPENSA)"
              : trackFlag === "YELLOW"
              ? "BANDEIRA AMARELA NO SETOR"
              : trackFlag === "CHECKERED"
              ? "BANDEIRA QUADRICULADA"
              : "PISTA LIVRE • BANDEIRA VERDE"}
          </span>
        </div>
      </div>

      {/* Barra de Controle da Direção de Prova & Abas */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-motorsport-border bg-motorsport-surface p-4">
        <div className="flex flex-wrap gap-2">
          {hasBroadcast && (
            <button
              onClick={() => setActiveTab("2D_TRACK")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${
                activeTab === "2D_TRACK"
                  ? "bg-red-600 text-white shadow-lg shadow-red-900/30"
                  : "bg-[#08090E] text-slate-300 hover:text-white"
              }`}
            >
              <Sparkles className="h-4 w-4 text-amber-400" />
              <span>Simulador 2D na Pista</span>
            </button>
          )}

          <button
            onClick={() => setActiveTab("BROADCAST")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${
              activeTab === "BROADCAST"
                ? "bg-motorsport-red text-white shadow"
                : "bg-[#08090E] text-slate-300 hover:text-white"
            }`}
          >
            <Radio className="h-4 w-4" />
            <span>Transmissão em Tabela</span>
          </button>

          <button
            onClick={() => setActiveTab("QUALIFYING")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${
              activeTab === "QUALIFYING"
                ? "bg-motorsport-red text-white shadow"
                : "bg-[#08090E] text-slate-300 hover:text-white"
            }`}
          >
            <Zap className="h-4 w-4" />
            <span>Classificação & Grid ({liveQualifying.length})</span>
          </button>

          <button
            onClick={() => setActiveTab("RESULTS")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wider transition ${
              activeTab === "RESULTS"
                ? "bg-motorsport-red text-white shadow"
                : "bg-[#08090E] text-slate-300 hover:text-white"
            }`}
          >
            <Flag className="h-4 w-4" />
            <span>Resultado Final & Pontos</span>
          </button>
        </div>

        {/* Botões Rápidos de Direção de Prova (Exclusivos para Admin Autenticado) */}
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && liveStatus === "SCHEDULED" && (
            <button
              onClick={() => runRaceControlAction("PREPARE_QUALY")}
              disabled={actionLoading}
              className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold uppercase text-black hover:bg-amber-400 disabled:opacity-50"
            >
              {actionLoading ? "Processando..." : "1. Preparar Classificação"}
            </button>
          )}

          {isAdmin && liveStatus === "QUALIFYING_READY" && (
            <button
              onClick={() => runRaceControlAction("ADD_DRIVERS_TO_GRID")}
              disabled={actionLoading}
              title="Adicionar novos pilotos inscritos às últimas posições do grid"
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/50 bg-cyan-500/20 px-3.5 py-2 text-xs font-bold uppercase text-cyan-300 hover:bg-cyan-500/30 disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" />
              <span>
                {actionLoading ? "Atualizando Grid..." : "+ Pilotos ao Grid"}
              </span>
            </button>
          )}

          {isAdmin &&
            (liveStatus === "SCHEDULED" ||
              liveStatus === "QUALIFYING_READY") && (
              <button
                onClick={() => runRaceControlAction("SIMULATE_RACE")}
                disabled={actionLoading}
                className="rounded-xl bg-motorsport-red px-4 py-2 text-xs font-bold uppercase text-white hover:bg-red-700 disabled:opacity-50"
              >
                {actionLoading
                  ? "Simulando Corrida..."
                  : "2. Iniciar Corrida Agora"}
              </button>
            )}

          {isAdmin && liveStatus === "COMPLETED" && (
            <button
              onClick={() => runRaceControlAction("HOMOLOGATE_RACE")}
              disabled={actionLoading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold uppercase text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {actionLoading
                  ? "Homologando..."
                  : "3. Homologar Resultado e Distribuir XP"}
              </span>
            </button>
          )}

          {liveStatus === "HOMOLOGATED" && (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Prova Oficial Homologada
              </span>
              {isAdmin && (
                <button
                  onClick={() => {
                    const confirmed = window.confirm(
                      `ATENÇÃO: Deseja realmente TIRAR A HOMOLOGAÇÃO desta etapa (${raceName})?\n\nEsta ação irá reverter a experiência (XP) e níveis creditados aos pilotos e devolver a corrida ao status COMPLETED.`
                    );
                    if (!confirmed) return;
                    runRaceControlAction("REVERT_HOMOLOGATION");
                  }}
                  disabled={actionLoading}
                  title="Revogar homologação oficial da prova e reverter XP (Exclusivo ADMIN)"
                  className="rounded-xl border border-amber-500/50 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/30 disabled:opacity-50"
                >
                  {actionLoading ? "Revogando..." : "Tirar Homologação"}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {actionError && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
          {actionError}
        </div>
      )}

      {/* ABA 0: SIMULADOR 2D DE PISTA VETORIAL */}
      {activeTab === "2D_TRACK" && hasBroadcast && (
        <div className="space-y-4">
          <Race2DTrackViewer
            raceId={raceId}
            circuitName={circuitName || raceName}
            circuitLengthKm={circuitLengthKm}
            totalLaps={totalLaps || liveSnapshots.length || 15}
            svgPath={circuitSvgPath}
            lapSnapshots={liveSnapshots as unknown as LapSnapshotData[]}
            events={liveEvents.map((ev) => ({
              id: ev.id,
              lap: ev.lap,
              type: ev.type,
              severity: ev.severity,
              description: ev.description,
              primaryDriverId: null,
              secondaryDriverId: null,
            }))}
            defaultDurationSeconds={300}
          />
        </div>
      )}

      {/* ABA 1: TRANSMISSÃO VOLTA A VOLTA INTERATIVA */}
      {activeTab === "BROADCAST" && (
        <>
          {!currentSnapshot ? (
            <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-10 text-center">
              <Radio className="mx-auto mb-3 h-10 w-10 text-motorsport-red" />
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Transmissão Aguardando Largada Oficial
              </h3>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
                Esta etapa está conectada ao canal de tempo real e atualizará
                automaticamente assim que a Direção de Prova iniciar a corrida.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Controles do Player de Replay / Transmissão */}
              <div className="rounded-2xl border border-motorsport-border bg-[#0C0F18] p-4 shadow-xl">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setCurrentLapIdx(0);
                        setIsPlaying(true);
                      }}
                      className="rounded-lg border border-motorsport-border bg-motorsport-surface px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
                    >
                      Reiniciar (Volta 1)
                    </button>

                    <button
                      onClick={() =>
                        setCurrentLapIdx((p) => Math.max(0, p - 1))
                      }
                      className="rounded-lg border border-motorsport-border bg-motorsport-surface p-2 text-slate-200 hover:bg-slate-800"
                      title="Volta Anterior"
                    >
                      <SkipBack className="h-4 w-4" />
                    </button>

                    <button
                      onClick={() => {
                        if (currentLapIdx >= liveSnapshots.length - 1) {
                          setCurrentLapIdx(0);
                        }
                        setIsPlaying(!isPlaying);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-motorsport-red px-4 py-2 text-xs font-bold uppercase text-white hover:bg-red-700"
                    >
                      {isPlaying ? (
                        <>
                          <Pause className="h-4 w-4" />
                          <span>Pausar</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4" />
                          <span>Assistir Volta a Volta</span>
                        </>
                      )}
                    </button>

                    <button
                      onClick={() =>
                        setCurrentLapIdx((p) =>
                          Math.min(liveSnapshots.length - 1, p + 1)
                        )
                      }
                      className="rounded-lg border border-motorsport-border bg-motorsport-surface p-2 text-slate-200 hover:bg-slate-800"
                      title="Próxima Volta"
                    >
                      <SkipForward className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Indicador Central de Volta, Clima e Melhor Volta */}
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-4 py-1.5 text-center">
                      <span className="text-[10px] font-bold uppercase text-slate-400">
                        VOLTA ATUAL
                      </span>
                      <div className="font-display text-lg font-black text-white">
                        {currentSnapshot.lap} / {currentSnapshot.totalLaps}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 rounded-xl border border-motorsport-border bg-[#08090E] px-3.5 py-2 text-xs">
                      {currentSnapshot.weather === "DRY" ? (
                        <Sun className="h-4 w-4 text-amber-400" />
                      ) : (
                        <CloudRain className="h-4 w-4 text-blue-400" />
                      )}
                      <div>
                        <div className="font-bold text-white">
                          {currentSnapshot.weather === "DRY"
                            ? "Pista Seca"
                            : currentSnapshot.weather === "LIGHT_RAIN"
                            ? "Chuva Leve"
                            : "Chuva Forte"}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Asfalto: {currentSnapshot.trackTempC}°C
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-purple-500/40 bg-purple-950/30 px-3.5 py-1.5 text-xs">
                      <div className="text-[10px] font-bold uppercase text-purple-300">
                        Volta Mais Rápida
                      </div>
                      <div className="font-mono font-bold text-white">
                        {currentSnapshot.fastestLapDriverCode} •{" "}
                        {formatLapTime(currentSnapshot.fastestLapTimeMs)}
                      </div>
                    </div>
                  </div>

                  {/* Seletor de Velocidade da Transmissão */}
                  <div className="flex items-center gap-1 rounded-lg border border-motorsport-border bg-[#08090E] p-1 text-xs">
                    {[
                      { label: "1x", ms: 1200 },
                      { label: "2x", ms: 600 },
                      { label: "4x", ms: 260 },
                    ].map((sp) => (
                      <button
                        key={sp.label}
                        onClick={() => setSpeedMs(sp.ms)}
                        className={`rounded px-2.5 py-1 font-mono font-bold ${
                          speedMs === sp.ms
                            ? "bg-motorsport-red text-white"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        {sp.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Linha do Tempo */}
                <div className="mt-4">
                  <input
                    type="range"
                    min={0}
                    max={liveSnapshots.length - 1}
                    value={currentLapIdx}
                    onChange={(e) => {
                      setIsPlaying(false);
                      setCurrentLapIdx(Number(e.target.value));
                    }}
                    className="w-full accent-motorsport-red cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] font-mono text-slate-400">
                    <span>Largada (Volta 1)</span>
                    <span>Meio de Prova</span>
                    <span>Bandeirada (Volta {currentSnapshot.totalLaps})</span>
                  </div>
                </div>
              </div>

              {/* Grid Principal: Torre de Cronometragem + Rádio/Eventos */}
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="lg:col-span-8 rounded-2xl border border-motorsport-border bg-motorsport-surface p-4 sm:p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold uppercase tracking-wider text-white">
                      Torre de Cronometragem Oficial — Volta{" "}
                      {currentSnapshot.lap}
                    </h3>
                    <span className="font-mono text-[11px] text-slate-400">
                      S = Macio • M = Médio • H = Duro • W = Chuva
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-motorsport-border text-[10px] uppercase text-slate-400">
                          <th className="py-2 pl-2">Pos</th>
                          <th className="py-2 text-center">+/-</th>
                          <th className="py-2">Piloto / Escuderia</th>
                          <th className="py-2 text-right">Dif. Líder</th>
                          <th className="py-2 text-right">Intervalo</th>
                          <th className="py-2 text-right">Última Volta</th>
                          <th className="py-2 text-center">Pneu & Desgaste</th>
                          <th className="py-2 pr-2 text-center">Paradas (Real/Plan)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-motorsport-border/50 font-mono">
                        {currentSnapshot.standings.map((row) => {
                          const posDelta = row.gridPosition - row.position;
                          const tireInfo =
                            TIRE_BADGE[row.tireCompound] || TIRE_BADGE.MEDIUM;
                          const isDnf =
                            row.status === "DNF_CRASH" ||
                            row.status === "DNF_MECHANICAL";

                          return (
                            <tr
                              key={row.driverId}
                              className={`transition ${
                                isDnf
                                  ? "opacity-50 bg-red-950/10"
                                  : row.inPit
                                  ? "bg-amber-500/10"
                                  : "hover:bg-slate-800/40"
                              }`}
                            >
                              <td className="py-2 pl-2 font-display text-xs font-black text-white">
                                {row.position}
                              </td>
                              <td className="py-2 text-center text-[10px] font-bold">
                                {posDelta > 0 ? (
                                  <span className="text-emerald-400">
                                    ▲{posDelta}
                                  </span>
                                ) : posDelta < 0 ? (
                                  <span className="text-red-400">
                                    ▼{Math.abs(posDelta)}
                                  </span>
                                ) : (
                                  <span className="text-slate-500">-</span>
                                )}
                              </td>
                              <td className="py-2 font-sans">
                                <div className="flex items-center gap-2">
                                  <span
                                    className="h-5 w-1 rounded-full"
                                    style={{ backgroundColor: row.teamColor }}
                                  />
                                  <span className="font-mono text-[11px] font-bold text-white">
                                    {row.driverCode}
                                  </span>
                                  <span className="truncate font-semibold text-slate-200">
                                    {row.driverName}
                                  </span>
                                  <span className="hidden sm:inline text-[10px] text-slate-400">
                                    ({row.teamName})
                                  </span>
                                </div>
                              </td>
                              <td className="py-2 text-right text-slate-200">
                                {isDnf ? (
                                  <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-bold text-red-300">
                                    OUT
                                  </span>
                                ) : row.position === 1 ? (
                                  <span className="text-amber-400 font-bold">
                                    LÍDER
                                  </span>
                                ) : (
                                  `+${(row.gapToLeaderMs / 1000).toFixed(3)}s`
                                )}
                              </td>
                              <td className="py-2 text-right text-slate-400">
                                {isDnf || row.position === 1
                                  ? "-"
                                  : `+${(row.intervalToAheadMs / 1000).toFixed(
                                      3
                                    )}s`}
                              </td>
                              <td className="py-2 text-right text-slate-200">
                                {isDnf
                                  ? "ABANDONO"
                                  : row.inPit
                                  ? "NO BOX"
                                  : formatLapTime(row.lastLapTimeMs)}
                              </td>
                              <td className="py-2">
                                <div className="flex items-center justify-center gap-2">
                                  <span
                                    title={tireInfo.label}
                                    className={`flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-black ${tireInfo.classes}`}
                                  >
                                    {tireInfo.letter}
                                  </span>
                                  <div className="w-14">
                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                                      <div
                                        className={`h-full ${
                                          row.tireHealth > 55
                                            ? "bg-emerald-400"
                                            : row.tireHealth > 30
                                            ? "bg-amber-400"
                                            : "bg-red-500"
                                        }`}
                                        style={{ width: `${row.tireHealth}%` }}
                                      />
                                    </div>
                                    <div className="text-[9px] text-slate-400 text-center">
                                      {row.tireHealth}% ({row.tireAgeLaps}v)
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-2 pr-2 text-center">
                                <div className="font-mono text-xs font-bold text-slate-200">
                                  {row.pitStops} {row.plannedStops ? `/ ${row.plannedStops}` : ""}
                                </div>
                                {row.nextPitLap && !isDnf && (
                                  <div className="text-[9px] text-amber-400 font-mono">
                                    Janela: V.{row.nextPitLap}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Feed Cronológico de Eventos e Rádio */}
                <div className="lg:col-span-4 rounded-2xl border border-motorsport-border bg-motorsport-surface p-4 sm:p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold uppercase tracking-wider text-white">
                      Controle de Prova & Incidentes
                    </h3>
                    <span className="rounded bg-motorsport-red/20 px-2 py-0.5 font-mono text-[10px] font-bold text-red-300">
                      {visibleEvents.length} Eventos
                    </span>
                  </div>

                  <div className="max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
                    {[...visibleEvents].reverse().map((ev) => {
                      const isCurrentLap = ev.lap === currentLapNumber;
                      return (
                        <div
                          key={ev.id}
                          className={`rounded-xl border p-3 text-xs transition ${
                            isCurrentLap
                              ? "border-motorsport-red bg-motorsport-red/10"
                              : "border-motorsport-border/80 bg-[#0B0E17]"
                          }`}
                        >
                          <div className="mb-1 flex items-center justify-between">
                            <span className="font-mono text-[10px] font-bold uppercase text-amber-400">
                              Volta {ev.lap} • {ev.type}
                            </span>
                            {isCurrentLap && (
                              <span className="rounded bg-motorsport-red px-1.5 py-0.2 text-[9px] font-black uppercase text-white">
                                AGORA
                              </span>
                            )}
                          </div>
                          <p className="text-slate-200 leading-relaxed">
                            {ev.description}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* ABA 2: CLASSIFICAÇÃO (QUALIFYING) & GRID DE LARGADA */}
      {activeTab === "QUALIFYING" && (
        <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Sessão Oficial de Classificação (Qualifying) — {raceName}
              </h3>
              <p className="text-xs text-slate-400">
                Definição oficial da ordem do grid de largada com tempos de
                setores S1, S2 e S3.
              </p>
            </div>
          </div>

          {liveQualifying.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              A sessão de classificação ainda não foi processada para esta
              etapa.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-motorsport-border text-[10px] uppercase text-slate-400">
                    <th className="py-2.5 pl-3">Grid</th>
                    <th className="py-2.5">Piloto</th>
                    <th className="py-2.5">Escuderia</th>
                    <th className="py-2.5 text-right">Setor 1</th>
                    <th className="py-2.5 text-right">Setor 2</th>
                    <th className="py-2.5 text-right">Setor 3</th>
                    <th className="py-2.5 text-right">Tempo Rápido</th>
                    <th className="py-2.5 pr-3 text-right">Dif. Pole</th>
                    {isAdmin && liveStatus === "QUALIFYING_READY" && (
                      <th className="py-2.5 pr-3 text-center">Ações</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-motorsport-border/60 font-mono">
                  {liveQualifying.map((q) => (
                    <tr key={q.driverId} className="hover:bg-slate-800/40">
                      <td className="py-2.5 pl-3 font-display font-black text-white">
                        P{q.position}
                      </td>
                      <td className="py-2.5 font-sans font-semibold text-white">
                        #{q.driverNumber} {q.driverName}{" "}
                        <span className="font-mono text-[10px] text-slate-400">
                          ({q.driverCode})
                        </span>
                      </td>
                      <td className="py-2.5 font-sans">
                        <span className="inline-flex items-center gap-1.5 text-slate-300">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: q.teamColor }}
                          />
                          {q.teamName}
                        </span>
                      </td>
                      <td className="py-2.5 text-right text-slate-400">
                        {(q.sector1Ms / 1000).toFixed(3)}s
                      </td>
                      <td className="py-2.5 text-right text-slate-400">
                        {(q.sector2Ms / 1000).toFixed(3)}s
                      </td>
                      <td className="py-2.5 text-right text-slate-400">
                        {(q.sector3Ms / 1000).toFixed(3)}s
                      </td>
                      <td className="py-2.5 text-right font-bold text-white">
                        {formatLapTime(q.qualyTimeMs)}
                      </td>
                      <td className="py-2.5 pr-3 text-right text-amber-400">
                        {q.position === 1
                          ? "POLE"
                          : `+${(q.gapToPoleMs / 1000).toFixed(3)}s`}
                      </td>
                      {isAdmin && liveStatus === "QUALIFYING_READY" && (
                        <td className="py-2.5 pr-3 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              handleRemoveDriverFromGrid(
                                q.driverId,
                                q.driverNumber,
                                q.driverName
                              )
                            }
                            disabled={actionLoading}
                            title="Remover piloto do grid de largada"
                            className="rounded bg-red-500/20 px-2.5 py-1 font-sans text-[11px] font-bold text-red-300 hover:bg-red-500/30 disabled:opacity-50"
                          >
                            Remover
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ABA 3: RESULTADO FINAL OFICIAL, ESTRATÉGIAS E PONTUAÇÃO */}
      {activeTab === "RESULTS" && (
        <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Classificação Final Oficial — {raceName}
              </h3>
              <p className="text-xs text-slate-400">
                Tempos totais, diferenças, paradas nos boxes, melhor volta,
                pontos no campeonato e experiência distribuída.
              </p>
            </div>
          </div>

          {liveResults.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              A corrida ainda não foi disputada.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-motorsport-border text-[10px] uppercase text-slate-400">
                    <th className="py-2.5 pl-2">Pos</th>
                    <th className="py-2.5 text-center">Grid</th>
                    <th className="py-2.5">Piloto</th>
                    <th className="py-2.5">Escuderia</th>
                    <th className="py-2.5 text-center">Voltas</th>
                    <th className="py-2.5">Estratégia (Stops)</th>
                    <th className="py-2.5 text-right">Melhor Volta</th>
                    <th className="py-2.5 text-right">Tempo / Dif.</th>
                    <th className="py-2.5 text-right">XP</th>
                    <th className="py-2.5 pr-2 text-right">Pontos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-motorsport-border/60">
                  {liveResults.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-800/40">
                      <td className="py-2.5 pl-2 font-display font-black text-white">
                        {r.status === "FINISHED"
                          ? `${r.finishPosition}º`
                          : r.status === "DSQ"
                          ? "DSQ"
                          : "DNF"}
                      </td>
                      <td className="py-2.5 text-center font-mono text-slate-400">
                        P{r.gridPosition}
                      </td>
                      <td className="py-2.5">
                        <Link
                          href={`/drivers/${r.driverId}`}
                          className="font-semibold text-white hover:text-red-400"
                        >
                          #{r.driverNumber} {r.driverName}
                        </Link>
                        {r.penaltySeconds > 0 && (
                          <span
                            title={r.penaltyReason || "Punição de tempo"}
                            className="ml-2 rounded bg-red-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-red-300"
                          >
                            +{r.penaltySeconds}s pen.
                          </span>
                        )}
                      </td>
                      <td className="py-2.5">
                        <Link
                          href={`/teams/${r.teamId}`}
                          className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white"
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: r.teamColor }}
                          />
                          {r.teamName}
                        </Link>
                      </td>
                      <td className="py-2.5 text-center font-mono text-slate-300">
                        {r.lapsCompleted}
                      </td>
                      <td className="py-2.5 font-mono text-[11px] text-slate-400">
                        {r.tireStrategy} ({r.pitStopsCount}x)
                      </td>
                      <td className="py-2.5 text-right font-mono">
                        <span
                          className={
                            r.isFastestLap
                              ? "rounded bg-purple-500/25 px-1.5 py-0.5 font-bold text-purple-300"
                              : "text-slate-300"
                          }
                        >
                          {formatLapTime(r.fastestLapTimeMs)}
                        </span>
                      </td>
                      <td className="py-2.5 text-right font-mono text-slate-200">
                        {r.status !== "FINISHED"
                          ? r.dnfReason || r.status
                          : r.finishPosition === 1
                          ? formatTotalRaceTime(r.totalTimeMs)
                          : `+${(r.gapToLeaderMs / 1000).toFixed(3)}s`}
                      </td>
                      <td className="py-2.5 text-right font-mono font-bold text-emerald-400">
                        +{r.xpEarned} XP
                      </td>
                      <td className="py-2.5 pr-2 text-right font-display font-black text-amber-400">
                        +{r.pointsEarned}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
