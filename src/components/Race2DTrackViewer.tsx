"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  Trophy,
  Eye,
  EyeOff,
  Sparkles,
  Wrench,
  Cpu,
  HardDrive,
  Loader2,
} from "lucide-react";
import { CompactReplayPackage, unpackReplay } from "@/lib/replay-packaging";
import { getCachedReplay, setCachedReplay } from "@/lib/client-replay-cache";
import { getCircuitLayout } from "@/lib/circuit-layouts";

export interface LapDriverData {
  position: number;
  gridPosition: number;
  driverId: string;
  driverName: string;
  driverCode: string;
  driverNumber: number;
  teamId: string;
  teamName: string;
  teamColor: string;
  lastLapTimeMs: number;
  bestLapTimeMs: number;
  totalTimeMs: number;
  gapToLeaderMs: number;
  intervalToAheadMs: number;
  tireCompound: string;
  tireHealth: number;
  tireAgeLaps: number;
  pitStops: number;
  status: string;
}

export interface LapSnapshotData {
  lap: number;
  totalLaps: number;
  weather: string;
  trackTempC: number;
  fastestLapDriverCode: string;
  fastestLapTimeMs: number;
  standings: LapDriverData[];
}

export interface RaceEventData {
  id?: string;
  lap: number;
  type: string;
  severity: string;
  description: string;
  primaryDriverId?: string | null;
  secondaryDriverId?: string | null;
}

interface Race2DTrackViewerProps {
  raceId?: string;
  circuitName: string;
  circuitLengthKm?: number;
  totalLaps?: number;
  svgPath?: string | null;
  compactPackage?: CompactReplayPackage;
  lapSnapshots?: LapSnapshotData[];
  events?: RaceEventData[];
  defaultDurationSeconds?: number;
  initialFocusedDriverId?: string;
}

// Traçado padrão de Interlagos (ViewBox 10 15 280 195)
const DEFAULT_INTERLAGOS_SVG =
  "M 35 120 C 20 80, 50 30, 110 35 L 220 45 C 260 50, 270 95, 230 110 L 160 120 C 130 125, 130 155, 175 160 L 235 162 C 265 165, 255 195, 210 192 L 75 180 C 40 175, 45 145, 35 120 Z";

const DEFAULT_PIT_SVG = "M 160 188 C 120 186, 80 183, 48 152";

const TIRE_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  SOFT: { bg: "bg-red-500/20", text: "text-red-400", border: "border-red-500" },
  MEDIUM: { bg: "bg-amber-400/20", text: "text-amber-300", border: "border-amber-400" },
  HARD: { bg: "bg-slate-200/20", text: "text-slate-200", border: "border-slate-300" },
  WET: { bg: "bg-blue-500/20", text: "text-blue-300", border: "border-blue-400" },
};

interface DriverLapEntry {
  lap: number;
  totalTimeMs: number;
  lapTimeMs: number;
  position: number;
  gapToLeaderMs: number;
  tireCompound: string;
  pitStops: number;
  status: string;
}

interface DriverTimeline {
  driverId: string;
  driverName: string;
  driverCode: string;
  driverNumber: number;
  teamId: string;
  teamName: string;
  teamColor: string;
  isSecondaryTeammate: boolean;
  gridPosition: number;
  laps: DriverLapEntry[];
}

function smoothstep(min: number, max: number, value: number): number {
  const x = Math.max(0, Math.min(1, (value - min) / (max - min)));
  return x * x * (3 - 2 * x);
}

function getPitLateralOffset(
  lapProgress: number,
  isPitting: boolean,
  multiplier = 1
): number {
  if (!isPitting) return 0;
  if (lapProgress < 0.76 || lapProgress > 0.98) return 0;
  const baseOffset = 4.5 * multiplier;
  if (lapProgress < 0.82) {
    return smoothstep(0.76, 0.82, lapProgress) * baseOffset;
  }
  if (lapProgress <= 0.93) {
    return baseOffset;
  }
  return (1 - smoothstep(0.93, 0.98, lapProgress)) * baseOffset;
}

export function Race2DTrackViewer({
  raceId,
  circuitName,
  circuitLengthKm = 4.309,
  totalLaps = 15,
  svgPath,
  compactPackage,
  lapSnapshots,
  events = [],
  defaultDurationSeconds = 300,
  initialFocusedDriverId,
}: Race2DTrackViewerProps) {
  const [dynamicSvgPath, setDynamicSvgPath] = useState<string | null>(svgPath || null);
  const circuitLayout = useMemo(
    () => getCircuitLayout(circuitName),
    [circuitName]
  );
  const activeSvgPath = dynamicSvgPath || svgPath || circuitLayout.svgPath;
  const pitMultiplier = circuitLayout.pitOffsetMultiplier;

  // Estados do Pacote Otimizado On-Device
  const [loadedPackage, setLoadedPackage] = useState<CompactReplayPackage | null>(
    compactPackage || null
  );
  const [isLoadingReplay, setIsLoadingReplay] = useState(
    !compactPackage && (!lapSnapshots || lapSnapshots.length === 0) && !!raceId
  );
  const [cacheSource, setCacheSource] = useState<"LOCAL_DEVICE" | "NETWORK">("LOCAL_DEVICE");

  // Estados de Reprodução
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2 | 4 | 8>(1);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [focusedDriverId, setFocusedDriverId] = useState<string | null>(
    initialFocusedDriverId || null
  );
  const [spoilerRevealed, setSpoilerRevealed] = useState(false);

  // Amostragem de alta precisão (1200 pontos) do traçado
  const [trackWaypoints, setTrackWaypoints] = useState<
    { x: number; y: number; angle: number }[]
  >([]);

  const mainPathRef = useRef<SVGPathElement>(null);
  const animationFrameRef = useRef<number | null>(null);
  const lastTimestampRef = useRef<number | null>(null);

  const totalDuration = defaultDurationSeconds;

  // Carregamento Sob Demanda e Cache no Dispositivo (IndexedDB)
  useEffect(() => {
    if (loadedPackage || (lapSnapshots && lapSnapshots.length > 0) || !raceId) return;

    let isMounted = true;
    async function loadReplay() {
      setIsLoadingReplay(true);

      // 1. Tenta recuperar do IndexedDB do próprio dispositivo (0 bytes de rede!)
      try {
        const cached = await getCachedReplay(raceId!);
        if (cached && isMounted) {
          setLoadedPackage(cached);
          setCacheSource("LOCAL_DEVICE");
          setIsLoadingReplay(false);
          return;
        }
      } catch (e) {
        console.warn("Cache local indisponível:", e);
      }

      // 2. Se não estiver no cache local, busca o pacote leve (~4 KB) da API
      try {
        setCacheSource("NETWORK");
        const res = await fetch(`/api/races/${raceId}/replay`);
        if (!res.ok) throw new Error("Falha ao buscar replay");
        const data = await res.json();

        if (data.pkg && isMounted) {
          setLoadedPackage(data.pkg);
          if (data.circuitSvgPath) {
            setDynamicSvgPath(data.circuitSvgPath);
          }
          // Armazena no IndexedDB para as próximas visitas
          await setCachedReplay(raceId!, data.pkg);
        }
      } catch (err) {
        console.warn("Erro ao buscar replay otimizado:", err);
      } finally {
        if (isMounted) setIsLoadingReplay(false);
      }
    }

    loadReplay();
    return () => {
      isMounted = false;
    };
  }, [raceId, loadedPackage, lapSnapshots]);

  // 1. Constrói a linha do tempo contínua individual (unpacked on device)
  const { driverTimelines, winnerTotalTimeMs, resolvedEvents, resolvedTotalLaps } = useMemo(() => {
    // Opção A: Pacote compacto otimizado (unpacked on-device)
    if (loadedPackage) {
      const unpacked = unpackReplay(loadedPackage);
      return {
        driverTimelines: unpacked.driverTimelines,
        winnerTotalTimeMs: unpacked.winnerTotalTimeMs,
        resolvedEvents: unpacked.events.map((e, idx) => ({
          id: `ev-${e.lap}-${idx}`,
          lap: e.lap,
          type: e.type,
          severity: e.severity,
          description: e.desc,
          primaryDriverId: e.pDriverId,
        })),
        resolvedTotalLaps: loadedPackage.totalLaps,
      };
    }

    // Opção B: Snapshots diretos legados (testes locais)
    if (lapSnapshots && lapSnapshots.length > 0) {
      const firstSnap = lapSnapshots[0];
      const initialDrivers = firstSnap.standings || [];
      const teamDriverCounts: Record<string, number> = {};

      const timelines: DriverTimeline[] = initialDrivers.map((initD) => {
        const teamId = initD.teamId || "default";
        const isSecondary = (teamDriverCounts[teamId] || 0) > 0;
        teamDriverCounts[teamId] = (teamDriverCounts[teamId] || 0) + 1;

        let runningTimeMs = 0;
        const laps: DriverLapEntry[] = [];

        for (let i = 0; i < lapSnapshots.length; i++) {
          const snap = lapSnapshots[i];
          const match = snap.standings.find((s) => s.driverId === initD.driverId);

          let lapTime = match?.lastLapTimeMs || 73000;
          let totalTime = match?.totalTimeMs;

          if (!totalTime || totalTime <= runningTimeMs) {
            totalTime = runningTimeMs + lapTime;
          }
          runningTimeMs = totalTime;

          laps.push({
            lap: snap.lap,
            totalTimeMs: totalTime,
            lapTimeMs: lapTime,
            position: match?.position || i + 1,
            gapToLeaderMs: match?.gapToLeaderMs || 0,
            tireCompound: match?.tireCompound || "MEDIUM",
            pitStops: match?.pitStops || 0,
            status: match?.status || "RACING",
          });
        }

        return {
          driverId: initD.driverId,
          driverName: initD.driverName,
          driverCode: initD.driverCode,
          driverNumber: initD.driverNumber,
          teamId: initD.teamId,
          teamName: initD.teamName,
          teamColor: initD.teamColor,
          isSecondaryTeammate: isSecondary,
          gridPosition: initD.gridPosition || 1,
          laps,
        };
      });

      const lastSnap = lapSnapshots[lapSnapshots.length - 1];
      const winnerEntry =
        lastSnap?.standings?.find((s) => s.position === 1) ||
        lastSnap?.standings?.[0];
      const winnerMs = winnerEntry?.totalTimeMs || 73000 * totalLaps;

      return {
        driverTimelines: timelines,
        winnerTotalTimeMs: winnerMs,
        resolvedEvents: events,
        resolvedTotalLaps: totalLaps,
      };
    }

    return {
      driverTimelines: [],
      winnerTotalTimeMs: 73000 * totalLaps,
      resolvedEvents: events,
      resolvedTotalLaps: totalLaps,
    };
  }, [loadedPackage, lapSnapshots, totalLaps, events]);

  // 2. Amostra os waypoints do traçado SVG (executado uma única vez na montagem)
  useEffect(() => {
    if (!mainPathRef.current) return;

    try {
      const path = mainPathRef.current;
      const totalLen = path.getTotalLength();
      if (!totalLen || totalLen <= 0) return;

      const samples = 1200;
      const pts: { x: number; y: number; angle: number }[] = [];

      for (let i = 0; i < samples; i++) {
        const d1 = (i / samples) * totalLen;
        const d2 = ((i + 1) / samples) * totalLen;
        const p1 = path.getPointAtLength(d1);
        const p2 = path.getPointAtLength(d2);
        const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        pts.push({ x: p1.x, y: p1.y, angle });
      }

      setTrackWaypoints(pts);
    } catch (e) {
      console.warn("Erro ao amostrar waypoints do traçado:", e);
    }
  }, [activeSvgPath]);

  // Traçado vetorial dinâmico da pista dos boxes
  const pitLaneSvgPath = useMemo(() => {
    if (trackWaypoints.length === 0) return "";
    const startIdx = Math.floor(0.75 * trackWaypoints.length);
    const endIdx = Math.floor(0.99 * trackWaypoints.length);

    let d = "";
    for (let i = startIdx; i <= endIdx; i += 2) {
      const pt = trackWaypoints[i];
      const pFrac = i / trackWaypoints.length;
      const offset = getPitLateralOffset(pFrac, true, pitMultiplier);
      const nx = -Math.sin(pt.angle);
      const ny = Math.cos(pt.angle);
      const x = pt.x + nx * offset;
      const y = pt.y + ny * offset;

      if (i === startIdx) {
        d += `M ${x.toFixed(2)} ${y.toFixed(2)}`;
      } else {
        d += ` L ${x.toFixed(2)} ${y.toFixed(2)}`;
      }
    }
    return d;
  }, [trackWaypoints, pitMultiplier]);

  // Linha de Largada e Chegada Dinâmica perpendicular ao traçado
  const sfData = useMemo(() => {
    if (trackWaypoints.length === 0) return null;
    const pt = trackWaypoints[0];
    const nx = -Math.sin(pt.angle);
    const ny = Math.cos(pt.angle);
    const lineLen = 7;
    return {
      x1: pt.x - nx * lineLen,
      y1: pt.y - ny * lineLen,
      x2: pt.x + nx * lineLen,
      y2: pt.y + ny * lineLen,
      textX: pt.x - nx * (lineLen + 3),
      textY: pt.y - ny * (lineLen + 3),
    };
  }, [trackWaypoints]);

  // 3. Loop de Animação a 60 FPS
  useEffect(() => {
    if (!isPlaying) {
      lastTimestampRef.current = null;
      return;
    }

    const animate = (timestamp: number) => {
      if (lastTimestampRef.current === null) {
        lastTimestampRef.current = timestamp;
      }
      const deltaSeconds = (timestamp - lastTimestampRef.current) / 1000;
      lastTimestampRef.current = timestamp;

      setCurrentTimeSec((prev) => {
        const next = prev + deltaSeconds * playbackSpeed;
        if (next >= totalDuration) {
          setIsPlaying(false);
          setSpoilerRevealed(true);
          return totalDuration;
        }
        return next;
      });

      animationFrameRef.current = requestAnimationFrame(animate);
    };

    animationFrameRef.current = requestAnimationFrame(animate);

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [isPlaying, playbackSpeed, totalDuration]);

  // 4. Tempo simulado de corrida contínuo em milissegundos
  const progressRatio = Math.min(1, Math.max(0, currentTimeSec / totalDuration));
  const simElapsedMs = progressRatio * winnerTotalTimeMs;

  // 5. Cálculo das posições dos carros na pista (100% contínuo, sem saltos)
  const carsOnTrack = useMemo(() => {
    if (driverTimelines.length === 0) return [];

    const hasWaypoints = trackWaypoints.length > 0;

    const evaluated = driverTimelines.map((driver, idx) => {
      if (simElapsedMs === 0 || !hasWaypoints) {
        const gridSlot = driver.gridPosition || idx + 1;
        const row = Math.floor((gridSlot - 1) / 2);
        const col = (gridSlot - 1) % 2;

        let startX = 70 - row * 2.8 + (col === 0 ? -1.5 : 1.5);
        let startY = 178 - row * 2.2 + (col === 0 ? 1.2 : -1.2);
        let angleDeg = -135;

        if (hasWaypoints) {
          const gridOffsetIdx =
            (trackWaypoints.length -
              Math.min(trackWaypoints.length - 1, 14 + row * 14)) %
            trackWaypoints.length;
          const pt = trackWaypoints[gridOffsetIdx] || trackWaypoints[0];
          const normalX = -Math.sin(pt.angle);
          const normalY = Math.cos(pt.angle);
          const lateral = col === 0 ? -1.6 : 1.6;
          startX = pt.x + normalX * lateral;
          startY = pt.y + normalY * lateral;
          angleDeg = (pt.angle * 180) / Math.PI;
        }

        return {
          driverId: driver.driverId,
          driverName: driver.driverName,
          driverCode: driver.driverCode,
          driverNumber: driver.driverNumber,
          teamId: driver.teamId,
          teamName: driver.teamName,
          teamColor: driver.teamColor,
          isSecondaryTeammate: driver.isSecondaryTeammate,
          currentLap: 1,
          lapProgress: 0,
          totalDistance: 0 - gridSlot * 0.01,
          position: gridSlot,
          tireCompound: driver.laps[0]?.tireCompound || "MEDIUM",
          pitStops: 0,
          status: "RACING",
          x: startX,
          y: startY,
          angleDeg,
          isPitting: false,
          isDnf: false,
          isFocused: driver.driverId === focusedDriverId,
        };
      }

      let lapNumber = 1;
      let lapProgress = 0;
      let currentStatus = "RACING";
      let currentTire = driver.laps[0]?.tireCompound || "MEDIUM";
      let currentPitStops = 0;
      let isPitting = false;
      let isDnf = false;

      let prevLapEndMs = 0;

      for (let l = 0; l < driver.laps.length; l++) {
        const lapData = driver.laps[l];
        const lapEndMs = lapData.totalTimeMs;

        if (lapData.status === "DNF") {
          if (simElapsedMs >= lapEndMs - 20000) {
            isDnf = true;
            currentStatus = "DNF";
            lapNumber = lapData.lap;
            lapProgress = 0.42;
            break;
          }
        }

        if (simElapsedMs <= lapEndMs) {
          lapNumber = lapData.lap;
          const lapSpan = Math.max(1000, lapEndMs - prevLapEndMs);
          lapProgress = Math.min(
            0.999,
            Math.max(0, (simElapsedMs - prevLapEndMs) / lapSpan)
          );
          currentStatus = lapData.status;
          currentTire = lapData.tireCompound;
          currentPitStops = lapData.pitStops;

          const prevPits = l > 0 ? driver.laps[l - 1].pitStops : 0;
          const hasPitStopThisLap =
            currentPitStops > prevPits || lapData.status === "PIT";

          if (hasPitStopThisLap && lapProgress >= 0.76 && lapProgress <= 0.98) {
            isPitting = true;
          }
          break;
        }

        prevLapEndMs = lapEndMs;

        if (l === driver.laps.length - 1) {
          lapNumber = lapData.lap;
          lapProgress = 1.0;
          currentStatus = "FINISHED";
          currentTire = lapData.tireCompound;
          currentPitStops = lapData.pitStops;
        }
      }

      const totalDistance = isDnf ? -999 : (lapNumber - 1) + lapProgress;

      const sampleFloat = lapProgress * trackWaypoints.length;
      const i1 = Math.floor(sampleFloat) % trackWaypoints.length;
      const i2 = (i1 + 1) % trackWaypoints.length;
      const subFrac = sampleFloat - Math.floor(sampleFloat);

      const pt1 = trackWaypoints[i1];
      const pt2 = trackWaypoints[i2];

      const rawX = pt1.x + (pt2.x - pt1.x) * subFrac;
      const rawY = pt1.y + (pt2.y - pt1.y) * subFrac;
      const angle = pt1.angle;
      const angleDeg = (angle * 180) / Math.PI;

      const normalX = -Math.sin(angle);
      const normalY = Math.cos(angle);

      const pitOffset = getPitLateralOffset(lapProgress, isPitting, pitMultiplier);
      const teammateOffset = isDnf
        ? 6.0
        : driver.isSecondaryTeammate
        ? 1.2
        : -1.2;

      const totalLateralDist = isPitting
        ? pitOffset + teammateOffset * 0.25
        : isDnf
        ? 6.0
        : teammateOffset;

      const finalX = rawX + normalX * totalLateralDist;
      const finalY = rawY + normalY * totalLateralDist;

      return {
        driverId: driver.driverId,
        driverName: driver.driverName,
        driverCode: driver.driverCode,
        driverNumber: driver.driverNumber,
        teamId: driver.teamId,
        teamName: driver.teamName,
        teamColor: driver.teamColor,
        isSecondaryTeammate: driver.isSecondaryTeammate,
        currentLap: lapNumber,
        lapProgress,
        totalDistance,
        position: 0,
        tireCompound: currentTire,
        pitStops: currentPitStops,
        status: currentStatus,
        x: finalX,
        y: finalY,
        angleDeg,
        isPitting,
        isDnf,
        isFocused: driver.driverId === focusedDriverId,
      };
    });

    const sorted = [...evaluated].sort((a, b) => b.totalDistance - a.totalDistance);

    sorted.forEach((car, posIdx) => {
      car.position = car.isDnf ? 99 : posIdx + 1;
    });

    return sorted;
  }, [
    driverTimelines,
    simElapsedMs,
    trackWaypoints,
    focusedDriverId,
  ]);

  const leaderCar = carsOnTrack[0];
  const displayLap = leaderCar?.currentLap || 1;
  const isRaceFinished = currentTimeSec >= totalDuration;

  const activeEvents = useMemo(() => {
    return resolvedEvents.filter((e) => e.lap <= displayLap).slice(-3).reverse();
  }, [resolvedEvents, displayLap]);

  function formatTime(sec: number) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }

  function handleSeek(e: React.ChangeEvent<HTMLInputElement>) {
    const val = parseFloat(e.target.value);
    setCurrentTimeSec(val);
  }

  function handleReset() {
    setIsPlaying(false);
    setCurrentTimeSec(0);
    setSpoilerRevealed(false);
  }

  const focusedDriver = carsOnTrack.find((c) => c.driverId === focusedDriverId);

  if (isLoadingReplay) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-motorsport-border bg-[#0B0F19] p-12 text-center min-h-[350px]">
        <Loader2 className="h-8 w-8 text-red-500 animate-spin mb-3" />
        <div className="font-display text-sm font-bold uppercase text-white tracking-wider">
          Carregando Telemetria Otimizada...
        </div>
        <p className="text-xs text-slate-400 mt-1 max-w-sm">
          Desempacotando pacote compacto (~4 KB) no dispositivo para execução a 60 FPS sem consumo de banda do Railway.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Barra de Controles Principais de Transmissão */}
      <div className="rounded-2xl border border-motorsport-border bg-[#0B0F19] p-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Status da Corrida e Volta */}
          <div className="flex items-center gap-4">
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className={`flex h-11 w-11 items-center justify-center rounded-xl font-bold transition-all shadow-lg ${
                isPlaying
                  ? "bg-amber-500 hover:bg-amber-400 text-slate-950"
                  : "bg-red-600 hover:bg-red-500 text-white animate-pulse"
              }`}
              title={isPlaying ? "Pausar Simulação" : "Iniciar Simulação"}
            >
              {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 ml-0.5" />}
            </button>

            <button
              onClick={handleReset}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 text-slate-300 hover:bg-slate-700 transition"
              title="Reiniciar Corrida"
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            <div>
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1.5 font-mono text-xs font-black uppercase text-red-400">
                  <span className="relative flex h-2 w-2">
                    {isPlaying && (
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                    )}
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
                  </span>
                  {isPlaying ? "Transmissão Ao Vivo" : "Pausado"}
                </span>
                <span className="text-slate-600">•</span>
                <span className="font-mono text-xs text-slate-400">
                  Volta <strong className="text-white text-sm">{displayLap}</strong> de {resolvedTotalLaps}
                </span>
              </div>
              <div className="font-mono text-sm font-bold text-white">
                {formatTime(currentTimeSec)}{" "}
                <span className="text-slate-500 text-xs">/ {formatTime(totalDuration)}</span>
              </div>
            </div>
          </div>

          {/* Multiplicador de Velocidade */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-xl border border-slate-700 bg-slate-900/90 p-1">
              {([1, 2, 4, 8] as const).map((spd) => (
                <button
                  key={spd}
                  onClick={() => setPlaybackSpeed(spd)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                    playbackSpeed === spd
                      ? "bg-red-600 text-white shadow-md"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            {/* Alternador de Modo Sem Spoiler */}
            <button
              onClick={() => setSpoilerRevealed(!spoilerRevealed)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                spoilerRevealed
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                  : "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
              }`}
              title="Alternar visibilidade do resultado final"
            >
              {spoilerRevealed ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">
                {spoilerRevealed ? "Resultado Revelado" : "Modo Sem Spoiler"}
              </span>
            </button>
          </div>
        </div>

        {/* Linha do Tempo / Timeline Scrubber */}
        <div className="mt-3 flex items-center gap-3">
          <input
            type="range"
            min={0}
            max={totalDuration}
            step={0.5}
            value={currentTimeSec}
            onChange={handleSeek}
            className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-red-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Grid Principal: Pista 2D à Esquerda + Torre de Posições à Direita */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Pista 2D Vetorial de Alta Visibilidade */}
        <div className="relative flex flex-col items-center justify-center rounded-2xl border border-motorsport-border bg-[#07090E] p-4 lg:col-span-8 overflow-hidden min-h-[420px] shadow-2xl">
          {/* Fundo Tático com Grade */}
          <div
            className="absolute inset-0 opacity-15 pointer-events-none"
            style={{
              backgroundImage:
                "linear-gradient(to right, #38BDF8 1px, transparent 1px), linear-gradient(to bottom, #38BDF8 1px, transparent 1px)",
              backgroundSize: "28px 28px",
            }}
          />

          {/* Nome e Indicador de Circuito */}
          <div className="absolute top-4 left-4 z-10 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
            <span className="font-mono text-xs font-bold tracking-wider uppercase text-slate-300">
              {circuitName}
            </span>
            <span className="text-slate-600 text-xs">•</span>
            <span className="font-mono text-[11px] text-slate-400">{circuitLengthKm} km</span>
          </div>

          {/* Status do Piloto Focado */}
          {focusedDriver && (
            <div className="absolute top-4 right-4 z-10 flex items-center gap-2 rounded-lg bg-slate-900/90 border border-slate-700 px-2.5 py-1 text-xs">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: focusedDriver.teamColor }}
              />
              <span className="font-bold text-white">
                #{focusedDriver.driverNumber} {focusedDriver.driverName}
              </span>
              <span className="font-mono text-slate-400">P{focusedDriver.position}</span>
              {focusedDriver.isPitting && (
                <span className="flex items-center gap-1 font-mono text-[10px] text-amber-400 bg-amber-400/20 px-1.5 py-0.5 rounded font-bold">
                  <Wrench className="w-2.5 h-2.5" /> BOX
                </span>
              )}
            </div>
          )}

          {/* SVG Principal do Circuito e dos Carros */}
          <svg
            viewBox="0 0 300 210"
            className="h-full w-full max-h-[500px] overflow-visible select-none"
          >
            <defs>
              <filter id="carGlow" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="1.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Contorno Externo de Zebras / Asfalto de Escape */}
            <path
              d={activeSvgPath}
              fill="none"
              stroke="#0F172A"
              strokeWidth={14}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Borda Iluminada de Contraste da Pista (Neon Cyan) */}
            <path
              d={activeSvgPath}
              fill="none"
              stroke="#0284C7"
              strokeWidth={10}
              strokeOpacity={0.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Asfalto Principal (Cinza Grafite de Alta Visibilidade) */}
            <path
              ref={mainPathRef}
              d={activeSvgPath}
              fill="none"
              stroke="#1E293B"
              strokeWidth={8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Faixa Central Tracejada */}
            <path
              d={activeSvgPath}
              fill="none"
              stroke="#64748B"
              strokeWidth={0.8}
              strokeDasharray="3 4"
            />

            {/* Pista dos Boxes Dinâmica / Real */}
            {(circuitLayout.pitSvgPath || pitLaneSvgPath) && (
              <path
                d={circuitLayout.pitSvgPath || pitLaneSvgPath}
                fill="none"
                stroke="#64748B"
                strokeWidth={2.4}
                strokeDasharray="2.5 2.5"
                opacity={0.85}
              />
            )}

            {/* Linha de Largada e Chegada Dinâmica */}
            {sfData && (
              <g>
                <line
                  x1={sfData.x1}
                  y1={sfData.y1}
                  x2={sfData.x2}
                  y2={sfData.y2}
                  stroke="#EF4444"
                  strokeWidth={2}
                  strokeLinecap="round"
                />
                <text
                  x={sfData.textX}
                  y={sfData.textY}
                  fill="#F8FAFC"
                  fontSize="4.5"
                  fontFamily="monospace"
                  fontWeight="bold"
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  🏁
                </text>
              </g>
            )}

            {/* Os 20 Carros na Pista (Ligados individualmente a cada piloto) */}
            {carsOnTrack.map((car) => (
              <g
                key={car.driverId}
                transform={`translate(${car.x}, ${car.y})`}
                onClick={() => setFocusedDriverId(car.driverId)}
                className="cursor-pointer transition-transform duration-75"
              >
                {/* Retículo de foco quando o piloto está selecionado */}
                {car.isFocused && (
                  <circle
                    r="7"
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="1.2"
                    strokeDasharray="1.5 1.5"
                  />
                )}

                {/* Brilho neon do carro */}
                <circle
                  r="4.5"
                  fill={car.isPitting ? "#F59E0B" : car.teamColor}
                  opacity={0.45}
                  filter="url(#carGlow)"
                />

                {/* Ponto principal do carro com cor oficial da escuderia */}
                <circle
                  r="3.4"
                  fill={car.isDnf ? "#475569" : car.teamColor}
                  stroke="#FFFFFF"
                  strokeWidth="0.8"
                />

                {/* Diferenciador visual de companheiro de equipe (T-Cam branca vs amarelo neon) */}
                <circle
                  r="1.6"
                  fill={car.isSecondaryTeammate ? "#FACC15" : "#FFFFFF"}
                />

                {/* Facho direcional de movimento na ponta do carro */}
                <circle
                  cx={Math.cos((car.angleDeg * Math.PI) / 180) * 3.6}
                  cy={Math.sin((car.angleDeg * Math.PI) / 180) * 3.6}
                  r="0.9"
                  fill="#FFFFFF"
                />

                {/* Tag com Número, Sigla e Ícone de Box */}
                <rect
                  x={car.isPitting ? "-8.5" : "-7.5"}
                  y="-9"
                  width={car.isPitting ? "17" : "15"}
                  height="4.5"
                  rx="1.2"
                  fill="#0B0F19"
                  fillOpacity="0.92"
                  stroke={
                    car.isFocused
                      ? "#F59E0B"
                      : car.isPitting
                      ? "#F59E0B"
                      : car.isSecondaryTeammate
                      ? "#FACC15"
                      : "#334155"
                  }
                  strokeWidth="0.5"
                />
                <text
                  x="0"
                  y="-5.8"
                  fill="#FFFFFF"
                  fontSize="2.7"
                  fontFamily="monospace"
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  #{car.driverNumber} {car.driverCode}
                  {car.isPitting ? " 🔧" : ""}
                </text>
              </g>
            ))}
          </svg>

          {/* Rádio da Prova / Event Ticker */}
          <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-col gap-1.5 pointer-events-none">
            {activeEvents.map((ev, i) => (
              <div
                key={ev.id || i}
                className="flex items-center gap-2 rounded-xl bg-slate-950/90 border border-slate-800/90 px-3 py-1.5 backdrop-blur shadow-lg animate-fade-in"
              >
                <span className="flex h-2 w-2 rounded-full bg-amber-400" />
                <span className="font-mono text-[10px] font-bold text-amber-400 uppercase">
                  V.{ev.lap}
                </span>
                <span className="text-xs text-slate-200 truncate">{ev.description}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Torre de Líderes F1 em Tempo Real (Ordenada dinamicamente pelas posições da pista) */}
        <div className="flex flex-col rounded-2xl border border-motorsport-border bg-[#0B0F19] p-4 lg:col-span-4 max-h-[620px] overflow-hidden shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-2">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-400" />
              <h2 className="font-display text-sm font-bold uppercase text-white tracking-wide">
                Classificação em Tempo Real
              </h2>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              V.{displayLap}/{resolvedTotalLaps}
            </span>
          </div>

          {/* Lista de Pilotos */}
          <div className="flex-1 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
            {carsOnTrack.map((car, idx) => {
              const tire = TIRE_COLORS[car.tireCompound] || TIRE_COLORS.MEDIUM;
              const isSelected = car.driverId === focusedDriverId;
              const leaderDist = leaderCar?.totalDistance || 0;
              const gapDist = Math.max(0, leaderDist - car.totalDistance);

              return (
                <div
                  key={car.driverId}
                  onClick={() => setFocusedDriverId(car.driverId)}
                  className={`flex items-center justify-between gap-2 p-2 rounded-xl border text-xs cursor-pointer transition ${
                    isSelected
                      ? "border-amber-500/60 bg-amber-500/10"
                      : "border-slate-800/80 bg-slate-900/40 hover:bg-slate-800/60"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded font-mono text-[11px] font-bold ${
                        idx === 0
                          ? "bg-amber-400 text-slate-950 font-black"
                          : idx <= 2
                          ? "bg-slate-700 text-white"
                          : "text-slate-400"
                      }`}
                    >
                      {idx + 1}
                    </span>

                    <span
                      className="h-4 w-1 rounded-full shrink-0"
                      style={{ backgroundColor: car.teamColor }}
                    />

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="font-mono text-[10px] text-slate-400">
                          #{car.driverNumber}
                        </span>
                        <strong className="text-white text-xs font-bold truncate">
                          {car.driverCode}
                        </strong>
                        <span className="text-[10px] text-slate-400 truncate hidden sm:inline">
                          {car.driverName.split(" ").pop()}
                        </span>
                        {car.isSecondaryTeammate && (
                          <span
                            className="h-1.5 w-1.5 rounded-full bg-amber-400 shrink-0"
                            title="2º Carro da Escuderia"
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                    {/* Intervalo para o Líder */}
                    <span className="text-slate-400 min-w-[50px] text-right">
                      {idx === 0
                        ? "LÍDER"
                        : car.isDnf
                        ? "ABANDONOU"
                        : car.isPitting
                        ? "BOX 🔧"
                        : `+${(gapDist * 73).toFixed(1)}s`}
                    </span>

                    {/* Composto de Pneu */}
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${tire.bg} ${tire.text} ${tire.border}`}
                    >
                      {car.tireCompound[0]}
                    </span>

                    {/* Pit Stops */}
                    <span className="flex items-center gap-0.5 text-[10px] text-slate-500">
                      <Wrench className="h-2.5 w-2.5" />
                      {car.pitStops}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Banner de Pódio ao Concluir a Corrida */}
          {isRaceFinished && (
            <div className="mt-3 p-3 rounded-xl border border-amber-500/50 bg-gradient-to-r from-amber-500/20 to-red-500/20 text-center animate-fade-in">
              <div className="flex items-center justify-center gap-1 text-amber-400 text-xs font-bold mb-1">
                <Sparkles className="h-4 w-4" /> BANDEIRA QUADRICULADA!
              </div>
              <p className="text-xs text-white">
                Vencedor: <strong>{carsOnTrack[0]?.driverName}</strong> (
                {carsOnTrack[0]?.teamName})
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
