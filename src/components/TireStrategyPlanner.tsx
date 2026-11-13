"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  TireCompound,
  StrategyRiskLevel,
  WeatherCondition,
} from "@/engine/types";
import {
  CircuitStrategyRecommendations,
  StrategyPlan,
  evaluateStints,
  classifyStrategy,
  estimateStrategyTotalTime,
  formatEstimatedTime,
  formatEstimatedLapTime,
} from "@/engine/strategy-recommender";
import {
  ShieldAlert,
  Zap,
  CheckCircle2,
  AlertTriangle,
  Flame,
  Clock,
  Sparkles,
  Save,
  HelpCircle,
  RefreshCw,
  Info,
  Lock,
} from "lucide-react";

interface TeamOption {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
}

interface SavedStrategy {
  id: string;
  teamId: string;
  pitStopsCount: 1 | 2 | 3 | 4;
  stintCompounds: TireCompound[];
  plannedPitLaps: number[];
  riskLevel: StrategyRiskLevel;
  updatedAt: string;
}

interface TireStrategyPlannerProps {
  raceId: string;
  raceName: string;
  totalLaps: number;
  weather: string;
  tireWearRate: number;
  circuitLengthKm: number;
  userTeam: TeamOption | null;
  approvedTeams: TeamOption[];
  isAdmin: boolean;
  canEdit: boolean;
  isTitularDriver?: boolean;
  mechanicsLevel?: number;
  teamLevel?: number;
  initialRecommendations: CircuitStrategyRecommendations;
  initialStrategy: SavedStrategy | null;
  allStrategies?: SavedStrategy[];
  onStrategySaved?: () => void;
}

const TIRE_CONFIG: Record<
  TireCompound,
  {
    name: string;
    letter: string;
    color: string;
    bgBadge: string;
    border: string;
    text: string;
    deltaDesc: string;
  }
> = {
  SOFT: {
    name: "Macio (Soft)",
    letter: "S",
    color: "#EF4444",
    bgBadge: "bg-red-500/20",
    border: "border-red-500",
    text: "text-red-400",
    deltaDesc: "-0.42s/v (Rápido, desgaste alto)",
  },
  MEDIUM: {
    name: "Médio (Medium)",
    letter: "M",
    color: "#F59E0B",
    bgBadge: "bg-amber-400/20",
    border: "border-amber-400",
    text: "text-amber-300",
    deltaDesc: "0.00s/v (Equilíbrio ritmo/durabilidade)",
  },
  HARD: {
    name: "Duro (Hard)",
    letter: "H",
    color: "#E2E8F0",
    bgBadge: "bg-slate-200/20",
    border: "border-slate-300",
    text: "text-slate-100",
    deltaDesc: "+0.34s/v (Alta resistência, ritmo estável)",
  },
  WET: {
    name: "Chuva (Wet)",
    letter: "W",
    color: "#3B82F6",
    bgBadge: "bg-blue-500/20",
    border: "border-blue-400",
    text: "text-blue-300",
    deltaDesc: "Pista molhada (Drenagem e aderência na água)",
  },
};

export function TireStrategyPlanner({
  raceId,
  raceName,
  totalLaps,
  weather,
  tireWearRate,
  circuitLengthKm,
  userTeam,
  approvedTeams,
  isAdmin,
  canEdit,
  isTitularDriver,
  mechanicsLevel = 1,
  teamLevel = 1,
  initialRecommendations,
  initialStrategy,
  allStrategies,
  onStrategySaved,
}: TireStrategyPlannerProps) {
  const router = useRouter();

  // Equipe selecionada para configurar
  const [selectedTeamId, setSelectedTeamId] = useState<string>(
    userTeam?.id || approvedTeams[0]?.id || ""
  );

  // Paradas (1, 2, 3 ou 4)
  const [pitStopsCount, setPitStopsCount] = useState<1 | 2 | 3 | 4>(
    initialStrategy?.pitStopsCount ?? initialRecommendations.recommended.pitStopsCount
  );

  // Compostos por stint
  const [stintCompounds, setStintCompounds] = useState<TireCompound[]>(
    initialStrategy?.stintCompounds ?? initialRecommendations.recommended.stintCompounds
  );

  // Voltas planejadas para cada parada
  const [plannedPitLaps, setPlannedPitLaps] = useState<number[]>(
    initialStrategy?.plannedPitLaps ?? initialRecommendations.recommended.plannedPitLaps
  );

  const [saving, setSaving] = useState(false);
  const [saveSuccessMessage, setSaveSuccessMessage] = useState("");
  const [saveErrorMessage, setSaveErrorMessage] = useState("");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(
    initialStrategy?.updatedAt || null
  );

  const handleTeamChange = (newTeamId: string) => {
    setSelectedTeamId(newTeamId);
    const existing = allStrategies?.find((s) => s.teamId === newTeamId);
    if (existing) {
      setPitStopsCount(existing.pitStopsCount);
      setStintCompounds([...existing.stintCompounds]);
      setPlannedPitLaps([...existing.plannedPitLaps]);
      setLastSavedAt(existing.updatedAt);
    } else {
      setPitStopsCount(initialRecommendations.recommended.pitStopsCount);
      setStintCompounds([...initialRecommendations.recommended.stintCompounds]);
      setPlannedPitLaps([...initialRecommendations.recommended.plannedPitLaps]);
      setLastSavedAt(null);
    }
    setSaveSuccessMessage("");
    setSaveErrorMessage("");
  };

  // SimCircuit sintetizado para cálculo local em tempo real
  const circuitMock = {
    id: "temp",
    name: "Circuito",
    country: "BR",
    lengthKm: circuitLengthKm,
    laps: totalLaps,
    corners: 14,
    baseLapTimeMs: 78000,
    straightRatio: 0.5,
    overtakingDifficulty: 60,
    tireWearRate,
    weightAero: 0.25,
    weightEngine: 0.25,
    weightTires: 0.25,
    weightChassis: 0.25,
  };

  // Quando o número de paradas muda, ajusta arrays
  const handleStopsCountChange = (count: 1 | 2 | 3 | 4) => {
    setPitStopsCount(count);
    const neededStints = count + 1;

    // Ajusta compostos
    let newCompounds = [...stintCompounds];
    if (newCompounds.length < neededStints) {
      while (newCompounds.length < neededStints) {
        newCompounds.push(weather === "DRY" ? "MEDIUM" : "WET");
      }
    } else if (newCompounds.length > neededStints) {
      newCompounds = newCompounds.slice(0, neededStints);
    }
    setStintCompounds(newCompounds);

    // Ajusta voltas de box
    const step = Math.floor(totalLaps / neededStints);
    const newLaps: number[] = [];
    for (let i = 1; i <= count; i++) {
      newLaps.push(Math.min(totalLaps - 2, step * i));
    }
    setPlannedPitLaps(newLaps);
  };

  // Aplica uma recomendação pré-calculada
  const applyPreset = (plan: StrategyPlan) => {
    setPitStopsCount(plan.pitStopsCount);
    setStintCompounds([...plan.stintCompounds]);
    setPlannedPitLaps([...plan.plannedPitLaps]);
    setSaveSuccessMessage("");
    setSaveErrorMessage("");
  };

  // Atualiza um composto específico de um stint
  const handleCompoundChange = (stintIdx: number, comp: TireCompound) => {
    const updated = [...stintCompounds];
    updated[stintIdx] = comp;
    setStintCompounds(updated);
  };

  // Atualiza a volta planejada de um pit stop
  const handleLapChange = (pitIdx: number, lapValue: number) => {
    const updated = [...plannedPitLaps];
    updated[pitIdx] = lapValue;
    setPlannedPitLaps(updated);
  };

  // Avaliação ao vivo
  const currentStints = evaluateStints(circuitMock, stintCompounds, plannedPitLaps);
  const currentClassification = classifyStrategy(
    circuitMock,
    pitStopsCount,
    stintCompounds,
    plannedPitLaps,
    (weather as WeatherCondition) || "DRY"
  );
  const estimatedTotalTimeMs = estimateStrategyTotalTime(
    circuitMock,
    stintCompounds,
    plannedPitLaps,
    (weather as WeatherCondition) || "DRY"
  );

  // Salvar no servidor
  const handleSaveStrategy = async () => {
    if (!selectedTeamId) {
      setSaveErrorMessage("Nenhuma escuderia selecionada.");
      return;
    }

    setSaving(true);
    setSaveSuccessMessage("");
    setSaveErrorMessage("");

    try {
      const res = await fetch(`/api/races/${raceId}/strategy`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamId: selectedTeamId,
          pitStopsCount,
          stintCompounds,
          plannedPitLaps,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erro ao salvar estratégia.");
      }

      setSaveSuccessMessage("Estratégia salva com sucesso!");
      setLastSavedAt(new Date().toISOString());
      router.refresh();
      if (onStrategySaved) onStrategySaved();
    } catch (err: any) {
      setSaveErrorMessage(err.message || "Falha na comunicação com o servidor.");
    } finally {
      setSaving(false);
    }
  };

  const rec = initialRecommendations.recommended;
  const cons = initialRecommendations.conservative;
  const agg = initialRecommendations.aggressive;

  return (
    <div className="space-y-6">
      {/* Cabeçalho do Planejador */}
      <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-5 sm:p-6 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 h-40 w-40 bg-motorsport-red/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-motorsport-red/20 text-motorsport-red">
                <Sparkles className="h-4 w-4" />
              </span>
              <span className="text-xs font-bold uppercase tracking-widest text-motorsport-red">
                Preparação de Corrida • Gestão Estratégica
              </span>
            </div>
            <h2 className="mt-1 font-display text-xl sm:text-2xl font-black uppercase text-white">
              Estratégia de Pneus & Janelas de Pit Stop
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Defina os compostos de cada trecho, planeje as paradas nos boxes e antecipe a degradação de pista.
            </p>
          </div>

          {/* Seletor de Equipe (se Admin) ou Identificação da Equipe do Usuário */}
          <div className="flex items-center gap-3">
            {isAdmin && approvedTeams.length > 0 ? (
              <div className="flex items-center gap-2 bg-[#0B0C12] border border-motorsport-border rounded-xl px-3 py-1.5">
                <span className="text-[11px] text-slate-400 font-bold uppercase">
                  Escuderia:
                </span>
                <select
                  value={selectedTeamId}
                  onChange={(e) => handleTeamChange(e.target.value)}
                  className="bg-transparent text-xs font-bold text-white outline-none cursor-pointer"
                >
                  {approvedTeams.map((t) => (
                    <option key={t.id} value={t.id} className="bg-slate-900 text-white">
                      {t.name} ({t.shortName})
                    </option>
                  ))}
                </select>
              </div>
            ) : userTeam ? (
              <div className="flex items-center gap-2 rounded-xl border border-motorsport-border bg-[#0B0C12] px-3 py-1.5">
                <span
                  className="h-3 w-3 rounded-full"
                  style={{ backgroundColor: userTeam.primaryColor }}
                />
                <span className="text-xs font-bold text-white">
                  {userTeam.name}
                </span>
              </div>
            ) : null}

            {lastSavedAt && (
              <div className="text-[11px] text-emerald-400 flex items-center gap-1 font-mono">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Salvo</span>
              </div>
            )}
          </div>
        </div>

        {/* Informações Técnicas do Circuito */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-motorsport-border/60 bg-[#090A0F] p-3 text-center">
            <span className="text-[10px] uppercase font-bold text-slate-500">
              Distância da Prova
            </span>
            <div className="font-mono text-sm font-bold text-white mt-0.5">
              {totalLaps} voltas ({Math.round(totalLaps * circuitLengthKm)} km)
            </div>
          </div>
          <div className="rounded-xl border border-motorsport-border/60 bg-[#090A0F] p-3 text-center">
            <span className="text-[10px] uppercase font-bold text-slate-500">
              Exigência sobre Pneus
            </span>
            <div className="font-mono text-sm font-bold text-amber-400 mt-0.5">
              {tireWearRate}/100 ({initialRecommendations.trackWearSeverity})
            </div>
          </div>
          <div className="rounded-xl border border-motorsport-border/60 bg-[#090A0F] p-3 text-center">
            <span className="text-[10px] uppercase font-bold text-slate-500">
              Condição Climática
            </span>
            <div className="font-mono text-sm font-bold text-cyan-400 mt-0.5">
              {weather === "DRY"
                ? "Pista Seca"
                : weather === "LIGHT_RAIN"
                ? "Chuva Leve"
                : weather === "HEAVY_RAIN"
                ? "Chuva Forte"
                : "Clima Instável (Misto)"}
            </div>
          </div>
          <div className="rounded-xl border border-motorsport-border/60 bg-[#090A0F] p-3 text-center">
            <span className="text-[10px] uppercase font-bold text-slate-500">
              Perda Média no Box
            </span>
            <div className="font-mono text-sm font-bold text-slate-300 mt-0.5">
              ~21.2 segundos
            </div>
          </div>
        </div>

        {/* Banner Informativo para Pilotos Titulares (Somente Visualização) */}
        {isTitularDriver && (
          <div className="mt-4 rounded-xl border border-sky-500/30 bg-sky-950/25 p-3 text-xs text-sky-200 flex items-center gap-2.5">
            <Info className="h-4 w-4 shrink-0 text-sky-400" />
            <span>
              <strong>Painel do Piloto Titular (Somente Visualização):</strong> Acompanhe a estratégia e janelas de paradas planejadas pelo proprietário da sua escuderia.
            </span>
          </div>
        )}
      </div>

      {/* Seção 11: Recomendações Estratégicas Automáticas por Circuito */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-amber-400" />
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-slate-200">
              Recomendações Técnicas Oficiais da Direção de Prova
            </h3>
          </div>
          <span className="text-[11px] text-slate-400 italic">
            Consultivas • Escolha uma estratégia ou monte a sua
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {/* Card: Recomendada */}
          <div className="relative flex flex-col justify-between rounded-2xl border-2 border-emerald-500/40 bg-gradient-to-b from-emerald-950/20 to-motorsport-surface p-5 transition hover:border-emerald-500/70">
            <div className="absolute -top-3 left-4 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-black">
              Recomendada Oficial ({rec.pitStopsCount} {rec.pitStopsCount === 1 ? "Parada" : "Paradas"})
            </div>
            <div>
              <div className="flex items-center justify-between mt-1 mb-2">
                <span className="text-xs font-bold text-emerald-400">
                  Equilíbrio Ritmo / Boxes
                </span>
                <div className="flex flex-col items-end">
                  <span className="font-mono text-xs font-bold text-white">
                    {rec.formattedTotalTime}
                  </span>
                  {rec.formattedAvgLapTime ? (
                    <span className="text-[10px] font-mono font-bold text-emerald-400">
                      Média: {rec.formattedAvgLapTime}
                    </span>
                  ) : (
                    <span
                      className="text-[10px] font-mono text-slate-500 flex items-center gap-1"
                      title="Requer Nível 5 de Equipe para desbloquear a estimativa de média por volta"
                    >
                      <Lock className="h-2.5 w-2.5 text-slate-500" /> Média bloqueada
                    </span>
                  )}
                </div>
              </div>
              <p className="text-xs text-slate-300 mb-3">{rec.justification}</p>

              {/* Sequência de compostos */}
              <div className="flex items-center gap-1.5 mb-3 flex-wrap">
                {rec.stintCompounds.map((comp, i) => (
                  <React.Fragment key={i}>
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-black ${TIRE_CONFIG[comp].border} ${TIRE_CONFIG[comp].bgBadge} ${TIRE_CONFIG[comp].text}`}
                      title={TIRE_CONFIG[comp].name}
                    >
                      {TIRE_CONFIG[comp].letter}
                    </span>
                    {i < rec.stintCompounds.length - 1 && (
                      <span className="text-[10px] text-slate-500 font-mono">
                        v.{rec.plannedPitLaps[i]} →
                      </span>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>

            <button
              onClick={() => applyPreset(rec)}
              disabled={!canEdit}
              className="mt-3 w-full rounded-xl bg-emerald-500/20 py-2 text-xs font-bold uppercase tracking-wider text-emerald-300 hover:bg-emerald-500/30 transition border border-emerald-500/30 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Aplicar Recomendada
            </button>
          </div>

          {/* Card: Conservadora */}
          <div className="relative flex flex-col justify-between rounded-2xl border border-sky-500/30 bg-gradient-to-b from-sky-950/15 to-motorsport-surface p-5 transition hover:border-sky-500/60">
            <div className="absolute -top-3 left-4 rounded-full bg-sky-500/90 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-black">
              Conservadora ({cons.pitStopsCount} {cons.pitStopsCount === 1 ? "Parada" : "Paradas"})
            </div>
            <div>
              <div className="flex items-center justify-between mt-1 mb-2">
                <span className="text-xs font-bold text-sky-400">
                  Menos Boxes, Pneus Duros
                </span>
                <div className="flex flex-col items-end">
                  <span className="font-mono text-xs font-bold text-slate-300">
                    {cons.formattedTotalTime}
                  </span>
                  {cons.formattedAvgLapTime ? (
                    <span className="text-[10px] font-mono font-bold text-sky-300">
                      Média: {cons.formattedAvgLapTime}
                    </span>
                  ) : (
                    <span
                      className="text-[10px] font-mono text-slate-500 flex items-center gap-1"
                      title="Requer Nível 5 de Equipe para desbloquear a estimativa de média por volta"
                    >
                      <Lock className="h-2.5 w-2.5 text-slate-500" /> Média bloqueada
                    </span>
                  )}
                </div>
              </div>
              <p className="text-xs text-slate-300 mb-3">{cons.justification}</p>

              <div className="flex items-center gap-1.5 mb-3 flex-wrap">
                {cons.stintCompounds.map((comp, i) => (
                  <React.Fragment key={i}>
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-black ${TIRE_CONFIG[comp].border} ${TIRE_CONFIG[comp].bgBadge} ${TIRE_CONFIG[comp].text}`}
                      title={TIRE_CONFIG[comp].name}
                    >
                      {TIRE_CONFIG[comp].letter}
                    </span>
                    {i < cons.stintCompounds.length - 1 && (
                      <span className="text-[10px] text-slate-500 font-mono">
                        v.{cons.plannedPitLaps[i]} →
                      </span>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>

            <button
              onClick={() => applyPreset(cons)}
              disabled={!canEdit}
              className="mt-3 w-full rounded-xl bg-sky-500/20 py-2 text-xs font-bold uppercase tracking-wider text-sky-300 hover:bg-sky-500/30 transition border border-sky-500/30 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Aplicar Conservadora
            </button>
          </div>

          {/* Card: Agressiva */}
          <div className="relative flex flex-col justify-between rounded-2xl border border-red-500/30 bg-gradient-to-b from-red-950/15 to-motorsport-surface p-5 transition hover:border-red-500/60">
            <div className="absolute -top-3 left-4 rounded-full bg-red-500/90 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
              Agressiva ({agg.pitStopsCount} {agg.pitStopsCount === 1 ? "Parada" : "Paradas"})
            </div>
            <div>
              <div className="flex items-center justify-between mt-1 mb-2">
                <span className="text-xs font-bold text-red-400">
                  Ritmo Máximo, Pneus Macios
                </span>
                <div className="flex flex-col items-end">
                  <span className="font-mono text-xs font-bold text-slate-300">
                    {agg.formattedTotalTime}
                  </span>
                  {agg.formattedAvgLapTime ? (
                    <span className="text-[10px] font-mono font-bold text-red-300">
                      Média: {agg.formattedAvgLapTime}
                    </span>
                  ) : (
                    <span
                      className="text-[10px] font-mono text-slate-500 flex items-center gap-1"
                      title="Requer Nível 5 de Equipe para desbloquear a estimativa de média por volta"
                    >
                      <Lock className="h-2.5 w-2.5 text-slate-500" /> Média bloqueada
                    </span>
                  )}
                </div>
              </div>
              <p className="text-xs text-slate-300 mb-3">{agg.justification}</p>

              <div className="flex items-center gap-1.5 mb-3 flex-wrap">
                {agg.stintCompounds.map((comp, i) => (
                  <React.Fragment key={i}>
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-black ${TIRE_CONFIG[comp].border} ${TIRE_CONFIG[comp].bgBadge} ${TIRE_CONFIG[comp].text}`}
                      title={TIRE_CONFIG[comp].name}
                    >
                      {TIRE_CONFIG[comp].letter}
                    </span>
                    {i < agg.stintCompounds.length - 1 && (
                      <span className="text-[10px] text-slate-500 font-mono">
                        v.{agg.plannedPitLaps[i]} →
                      </span>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>

            <button
              onClick={() => applyPreset(agg)}
              disabled={!canEdit}
              className="mt-3 w-full rounded-xl bg-red-500/20 py-2 text-xs font-bold uppercase tracking-wider text-red-300 hover:bg-red-500/30 transition border border-red-500/30 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Aplicar Agressiva
            </button>
          </div>
        </div>
      </div>

      {/* Construtor Interativo da Estratégia */}
      <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-5 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-motorsport-border pb-4">
          <div>
            <h3 className="font-display text-base font-bold uppercase text-white">
              Configuração Personalizada da Equipe
            </h3>
            <p className="text-xs text-slate-400">
              Ajuste as paradas, escolha os compostos e determine as voltas exatas de entrada no box.
            </p>
          </div>

          {/* Seleção do Número de Paradas */}
          <div className="flex items-center gap-1.5 bg-[#0B0C12] p-1 rounded-xl border border-motorsport-border">
            {([1, 2, 3, 4] as const).map((count) => (
              <button
                key={count}
                type="button"
                disabled={!canEdit}
                onClick={() => handleStopsCountChange(count)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition disabled:opacity-40 disabled:cursor-not-allowed ${
                  pitStopsCount === count
                    ? "bg-motorsport-red text-white shadow-md"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {count} {count === 1 ? "Parada" : "Paradas"}
              </button>
            ))}
          </div>
        </div>

        {/* Resumo Visual em Linha do Tempo (Timeline Bar) */}
        <div>
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-bold text-slate-300 uppercase tracking-wider text-[11px]">
              Linha do Tempo dos Stints (1 a {totalLaps} voltas)
            </span>
            <span className="text-[11px] text-slate-400 font-mono">
              Total: {stintCompounds.length} trechos • {pitStopsCount} paradas
            </span>
          </div>

          <div className="flex h-10 w-full overflow-hidden rounded-xl border border-motorsport-border bg-[#0B0C12]">
            {currentStints.map((stint, idx) => {
              const widthPct = (stint.laps / totalLaps) * 100;
              const cfg = TIRE_CONFIG[stint.compound];
              return (
                <div
                  key={idx}
                  style={{
                    width: `${widthPct}%`,
                    backgroundColor: `${cfg.color}25`,
                    borderColor: cfg.color,
                  }}
                  className={`flex flex-col items-center justify-center border-r last:border-r-0 relative group p-1 transition`}
                  title={`Stint ${stint.stint}: ${cfg.name} (Voltas ${stint.startLap} a ${stint.endLap})`}
                >
                  <div className="flex items-center gap-1">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: cfg.color }}
                    />
                    <span className="font-mono text-xs font-black text-white">
                      {cfg.letter}
                    </span>
                  </div>
                  <span className="text-[9px] font-mono text-slate-300 truncate">
                    V.{stint.startLap}-{stint.endLap} ({stint.laps}v)
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Grid de Configuração por Stint */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stintCompounds.map((compound, idx) => {
            const stintNum = idx + 1;
            const isLast = idx === stintCompounds.length - 1;
            const stintEst = currentStints[idx];
            const cfg = TIRE_CONFIG[compound];

            return (
              <div
                key={idx}
                className={`rounded-2xl border bg-[#090A0F] p-4 transition ${
                  stintEst?.hasCliffRisk
                    ? "border-red-500/60 bg-red-950/10"
                    : "border-motorsport-border hover:border-slate-600"
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-1.5">
                    <span className="flex h-5 w-5 items-center justify-center rounded-md bg-slate-800 text-[10px] font-bold text-white">
                      #{stintNum}
                    </span>
                    <span className="text-xs font-bold uppercase text-white">
                      {idx === 0 ? "Largada" : `Stint ${stintNum}`}
                    </span>
                  </div>
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-black ${cfg.border} ${cfg.bgBadge} ${cfg.text}`}
                  >
                    {cfg.letter}
                  </span>
                </div>

                {/* Seleção do Composto */}
                <div className="space-y-1 mb-3">
                  <label className="text-[10px] uppercase font-bold text-slate-400">
                    Composto
                  </label>
                  <select
                    value={compound}
                    onChange={(e) =>
                      handleCompoundChange(idx, e.target.value as TireCompound)
                    }
                    disabled={!canEdit}
                    className="w-full rounded-xl border border-motorsport-border bg-[#0B0C12] px-3 py-2 text-xs font-bold text-white outline-none focus:border-motorsport-red"
                  >
                    <option value="SOFT">Macio (Soft)</option>
                    <option value="MEDIUM">Médio (Medium)</option>
                    <option value="HARD">Duro (Hard)</option>
                    <option value="WET">Chuva (Wet)</option>
                  </select>
                </div>

                {/* Volta da Parada (se não for o último stint) */}
                {!isLast ? (
                  <div className="space-y-1 mb-3">
                    <div className="flex items-center justify-between text-[10px] uppercase font-bold text-slate-400">
                      <span>Parada #{stintNum}</span>
                      <span className="text-white font-mono">
                        Volta {plannedPitLaps[idx]}
                      </span>
                    </div>
                    <input
                      type="number"
                      min={idx === 0 ? 3 : plannedPitLaps[idx - 1] + 2}
                      max={totalLaps - 2}
                      value={plannedPitLaps[idx] || ""}
                      onChange={(e) =>
                        handleLapChange(idx, parseInt(e.target.value) || 0)
                      }
                      disabled={!canEdit}
                      className="w-full rounded-xl border border-motorsport-border bg-[#0B0C12] px-3 py-1.5 text-xs font-mono font-bold text-white outline-none focus:border-motorsport-red text-center"
                    />
                  </div>
                ) : (
                  <div className="py-2.5 text-center text-[10px] uppercase font-bold text-slate-500 mb-3 border border-dashed border-motorsport-border/40 rounded-xl">
                    Trecho até a Bandeirada (V.{totalLaps})
                  </div>
                )}

                {/* Estimativa de Desgaste do Stint */}
                {stintEst && (
                  <div className="border-t border-motorsport-border/40 pt-2 space-y-1.5 text-[11px]">
                    <div className="flex justify-between text-slate-400">
                      <span>Extensão:</span>
                      <span className="font-mono text-white font-bold">
                        {stintEst.laps} voltas
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-400">
                      <span>Saúde final:</span>
                      <span
                        className={`font-mono font-bold ${
                          stintEst.endingHealthPercent < 20
                            ? "text-red-400"
                            : stintEst.endingHealthPercent < 35
                            ? "text-amber-400"
                            : "text-emerald-400"
                        }`}
                      >
                        {stintEst.endingHealthPercent}%
                      </span>
                    </div>

                    {stintEst.hasCliffRisk && (
                      <div className="text-[10px] text-red-400 flex items-center gap-1 font-bold pt-1">
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                        <span>Aviso: Queda crítica de rendimento</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Painel de Diagnóstico e Classificação da Estratégia */}
        <div className="rounded-2xl border border-motorsport-border bg-[#0B0C12] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase font-bold text-slate-400">
                Classificação da Estratégia:
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider ${
                  currentClassification.riskLevel === "recomendada"
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                    : currentClassification.riskLevel === "conservadora"
                    ? "bg-sky-500/20 text-sky-300 border border-sky-500/40"
                    : "bg-red-500/20 text-red-300 border border-red-500/40"
                }`}
              >
                {currentClassification.riskLevel}
              </span>
            </div>
            <div className="text-xs text-slate-400 flex flex-wrap items-center gap-x-4 gap-y-1">
              <div className="flex items-center gap-1.5">
                <span>Tempo estimado de prova:</span>
                <span className="font-mono font-bold text-white">
                  {formatEstimatedTime(estimatedTotalTimeMs)}
                </span>
              </div>
              {teamLevel >= 5 ? (
                <div className="flex items-center gap-1.5 border-l border-motorsport-border pl-3">
                  <span>Média por volta:</span>
                  <span className="font-mono font-bold text-emerald-400">
                    {formatEstimatedLapTime(
                      Math.round(estimatedTotalTimeMs / Math.max(1, totalLaps))
                    )}
                  </span>
                </div>
              ) : (
                <div
                  className="flex items-center gap-1 text-[11px] text-slate-500 border-l border-motorsport-border pl-3"
                  title="Evolua a estrutura da equipe para o Nível 5 na Garagem/Boxes para desbloquear estimativa detalhada de média por volta"
                >
                  <Lock className="h-3 w-3 text-slate-500" />
                  <span>Média por volta bloqueada (requer Nível 5 de Equipe)</span>
                </div>
              )}
            </div>
          </div>

          {/* Botão de Salvar Estratégia */}
          <div className="flex items-center gap-3">
            {canEdit ? (
              <button
                type="button"
                onClick={handleSaveStrategy}
                disabled={saving}
                className="flex items-center gap-2 rounded-xl bg-motorsport-red px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-motorsport-red/20 hover:bg-motorsport-red/90 transition disabled:opacity-50 cursor-pointer"
              >
                {saving ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>Salvar Estratégia de Corrida</span>
              </button>
            ) : (
              <div className="text-xs text-slate-500 italic">
                Apenas o dono da escuderia pode definir ou alterar a estratégia.
              </div>
            )}
          </div>
        </div>

        {/* Notificações de Erro ou Sucesso */}
        {saveSuccessMessage && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-bold text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{saveSuccessMessage}</span>
          </div>
        )}
        {saveErrorMessage && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs font-bold text-red-300 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{saveErrorMessage}</span>
          </div>
        )}

        {/* Alertas de Degradação */}
        {currentClassification.warnings.length > 0 && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300 uppercase">
              <AlertTriangle className="h-4 w-4" />
              <span>Observações de Engenharia:</span>
            </div>
            <ul className="list-disc list-inside text-xs text-amber-200/90 space-y-0.5">
              {currentClassification.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

