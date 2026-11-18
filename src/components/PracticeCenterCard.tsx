"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { formatLapTime } from "@/engine/simulator";
import {
  PRACTICE_SESSION_COST,
  MAX_PRACTICE_SESSIONS_PER_RACE,
  PracticeFocusArea,
  PracticeLapTelemetry,
} from "@/engine/practice";
import {
  Activity,
  CheckCircle2,
  Clock,
  Flag,
  Gauge,
  Loader2,
  Play,
  Send,
  Sparkles,
  Timer,
  XCircle,
} from "lucide-react";

export interface PracticeSessionDTO {
  id: string;
  sessionNumber: number;
  focusArea: string;
  status: string;
  cost: number;
  bestLapTimeMs: number | null;
  consistencyScore: number | null;
  performanceRating: number | null;
  lapsCompleted: number;
  telemetryJson: string | null;
  xpEarned: number;
  levelBefore: number | null;
  levelAfter: number | null;
  pointsAwarded: number;
  levelUpOccurred: boolean;
  rejectionReason: string | null;
  requestedAt: string;
  approvedAt: string | null;
  completedAt: string | null;
}

export interface NextScheduledRaceDTO {
  id: string;
  name: string;
  roundNumber: number;
  weather: string;
  scheduledAt: string;
  circuitName: string;
  circuitCountry: string;
  circuitLengthKm: number;
  circuitLaps: number;
  status?: string;
  isPracticeOpen?: boolean;
  lockReason?: string | null;
}

interface PracticeCenterCardProps {
  driver: {
    id: string;
    name: string;
    isTitular: boolean;
    teamId?: string | null;
    teamName: string;
    teamStatus?: string | null;
    teamBudget: number;
    isOwnerOfTeam?: boolean;
  };
  nextScheduledRace: NextScheduledRaceDTO | null;
  practiceSessions: PracticeSessionDTO[];
}

const FOCUS_OPTIONS: Array<{
  key: PracticeFocusArea;
  title: string;
  desc: string;
}> = [
  {
    key: "BALANCED",
    title: "Setup Equilibrado",
    desc: "Média de Velocidade, Controle, Consistência e Pneus (Médio)",
  },
  {
    key: "QUALY_PACE",
    title: "Ritmo de Classificação",
    desc: "Foco em volta lançada: Velocidade (70%) + Controle (30%) com Pneu Macio",
  },
  {
    key: "RACE_PACE",
    title: "Ritmo de Corrida",
    desc: "Foco em stint sólido: Consistência (50%) + Velocidade (50%) com Pneu Médio",
  },
  {
    key: "TIRE_TEST",
    title: "Conservação de Pneus",
    desc: "Foco em durabilidade: Gestão de Pneus (50%) + Controle (50%) com Pneu Duro",
  },
];

function getFocusTitle(key: string): string {
  return FOCUS_OPTIONS.find((o) => o.key === key)?.title || "Setup Equilibrado";
}

function getTrainingStageLabel(progress: number): string {
  if (progress < 20) return "Saindo dos boxes para volta de instalação...";
  if (progress < 40) return "Aquecendo pneus e calibração de freios...";
  if (progress < 65) return "Acelerando tudo nos Setores 1 e 2...";
  if (progress < 85) return "Fechando voltas lançadas e coletando telemetria...";
  return "Retornando ao box e calculando ganho de XP...";
}

function parseTelemetry(jsonStr: string | null): PracticeLapTelemetry[] {
  if (!jsonStr) return [];
  try {
    const parsed = JSON.parse(jsonStr);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function PracticeCenterCard({
  driver,
  nextScheduledRace,
  practiceSessions,
}: PracticeCenterCardProps) {
  const router = useRouter();
  const [focusArea, setFocusArea] = useState<PracticeFocusArea>("BALANCED");
  const [submitting, setSubmitting] = useState(false);
  const [isTraining, setIsTraining] = useState(false);
  const [trainingProgress, setTrainingProgress] = useState(0);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(
    null
  );
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, []);

  const activeSessions = practiceSessions.filter(
    (s) => s.status !== "REJECTED"
  );
  const pendingSession = practiceSessions.find((s) => s.status === "PENDING");
  const approvedSession = practiceSessions.find((s) => s.status === "APPROVED");
  const completedSessions = practiceSessions.filter(
    (s) => s.status === "COMPLETED"
  );
  const rejectedSessions = practiceSessions.filter(
    (s) => s.status === "REJECTED"
  );

  const canParticipate = Boolean(
    driver.teamId && driver.teamStatus === "APPROVED" && driver.isTitular
  );
  const canAfford = driver.teamBudget >= PRACTICE_SESSION_COST;

  async function handleRequestPractice() {
    if (!nextScheduledRace) return;
    setError("");
    setFeedback("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REQUEST",
          raceId: nextScheduledRace.id,
          focusArea,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao solicitar treino.");
      } else {
        setFeedback(
          data.message ||
            "Solicitação enviada ao proprietário da escuderia!"
        );
        router.refresh();
      }
    } catch {
      setError("Erro de conexão ao solicitar treino.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOwnerQuickApprove(sessionId: string) {
    setError("");
    setFeedback("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "APPROVE",
          sessionId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao autorizar treino.");
      } else {
        setFeedback(
          data.message ||
            "Treino permitido e valor debitado! Clique em Treinar Agora."
        );
        router.refresh();
      }
    } catch {
      setError("Erro de conexão ao autorizar treino.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStartTraining(sessionId: string) {
    setError("");
    setFeedback("");
    setIsTraining(true);
    setTrainingProgress(4);

    const startedAt = Date.now();
    const durationMs = 5000;

    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const pct = Math.min(99, Math.round((elapsed / durationMs) * 100));
      setTrainingProgress(pct);
    }, 100);

    try {
      const [res] = await Promise.all([
        fetch("/api/practice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "EXECUTE",
            sessionId,
          }),
        }),
        new Promise<void>((resolve) => setTimeout(resolve, durationMs)),
      ]);

      const data = await res.json();
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setTrainingProgress(100);

      if (!res.ok) {
        setError(data.error || "Erro ao executar sessão de treino.");
      } else {
        setFeedback(data.message || "Treino livre concluído com sucesso!");
        if (data.session?.id) {
          setExpandedSessionId(data.session.id);
        }
        router.refresh();
      }
    } catch {
      setError("Falha de conexão durante a sessão de treino.");
    } finally {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setIsTraining(false);
    }
  }

  return (
    <section className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
      <div className="flex flex-col justify-between gap-4 border-b border-motorsport-border pb-4 md:flex-row md:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-amber-400">
            <Gauge className="h-3.5 w-3.5" />
            Centro de Treinos Livres — Pré-Qualificação
          </span>
          <h2 className="mt-0.5 font-display text-lg font-black uppercase text-white">
            {nextScheduledRace
              ? `Etapa #${nextScheduledRace.roundNumber}: ${nextScheduledRace.name}`
              : "Nenhuma Etapa Agendada para Treino"}
          </h2>
          {nextScheduledRace && (
            <p className="text-xs text-slate-400">
              {nextScheduledRace.circuitName} ({nextScheduledRace.circuitCountry}) •{" "}
              {nextScheduledRace.circuitLaps} voltas • Máximo de{" "}
              {MAX_PRACTICE_SESSIONS_PER_RACE} treinos antes da classificação (evolua até 1 nível a cada 2 treinos).
            </p>
          )}
        </div>

        {nextScheduledRace && (
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-3.5 py-2 text-center">
              <div className="text-[10px] uppercase text-slate-400">
                Treinos na Etapa
              </div>
              <div className="font-display text-base font-black text-white">
                {activeSessions.length} / {MAX_PRACTICE_SESSIONS_PER_RACE}
              </div>
            </div>
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-3.5 py-2 text-center">
              <div className="text-[10px] uppercase text-slate-400">
                Custo / Sessão
              </div>
              <div className="font-mono text-sm font-bold text-amber-400">
                $ {PRACTICE_SESSION_COST.toLocaleString("pt-BR")}
              </div>
            </div>
            {canParticipate && (
              <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-3.5 py-2 text-center">
                <div className="text-[10px] uppercase text-slate-400">
                  Caixa {driver.teamName}
                </div>
                <div
                  className={`font-mono text-sm font-bold ${
                    canAfford ? "text-emerald-400" : "text-red-400"
                  }`}
                >
                  $ {driver.teamBudget.toLocaleString("pt-BR")}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
          {error}
        </div>
      )}

      {feedback && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Conteúdo Principal do Estado Atual */}
      <div className="mt-5">
        {!nextScheduledRace ? (
          <div className="rounded-xl border border-motorsport-border/70 bg-[#0B0E17] p-4 text-xs text-slate-400">
            Não há corridas abertas em status agendado (pré-qualify) no momento.
          </div>
        ) : !canParticipate ? (
          <div className="rounded-xl border border-motorsport-border/70 bg-[#0B0E17] p-4 text-xs text-slate-400">
            Apenas pilotos titulares vinculados a uma escuderia homologada podem solicitar treinos livres para a corrida.
          </div>
        ) : !nextScheduledRace.isPracticeOpen ? (
          <div className="rounded-xl border border-amber-500/40 bg-amber-950/25 p-5 space-y-2.5">
            <div className="flex items-center gap-2 font-display text-xs font-black uppercase tracking-wider text-amber-400">
              <Clock className="h-4 w-4" />
              <span>Janela de Treinos Fechada — Aguardando Homologação</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {nextScheduledRace.lockReason ||
                "Os treinos livres desta etapa foram encerrados. Os treinos da próxima etapa serão liberados assim que a prova atual for homologada oficialmente pela Direção de Prova."}
            </p>
          </div>
        ) : isTraining ? (
          /* Estado 3B: Treinando por 5 segundos */
          <div className="rounded-xl border border-emerald-500/40 bg-[#0B0E17] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
                <div>
                  <div className="font-display text-sm font-black uppercase text-emerald-400">
                    TREINANDO NA PISTA...
                  </div>
                  <p className="text-xs text-slate-300">
                    {getTrainingStageLabel(trainingProgress)}
                  </p>
                </div>
              </div>
              <span className="font-mono text-sm font-bold text-emerald-400">
                {trainingProgress}%
              </span>
            </div>

            <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-400 transition-all duration-100"
                style={{ width: `${trainingProgress}%` }}
              />
            </div>

            <div className="mt-3 flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>Circuito: {nextScheduledRace.circuitName}</span>
              <span>Stint de 6 voltas cronometradas em andamento</span>
            </div>
          </div>
        ) : approvedSession ? (
          /* Estado 3A: Autorizado pelo dono -> Botão de Treinar */
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-emerald-500/40 bg-emerald-950/15 p-5 sm:flex-row sm:items-center">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                Treino #{approvedSession.sessionNumber} Permitido pela Escuderia
              </div>
              <h3 className="mt-2 font-display text-base font-bold uppercase text-white">
                Pista Liberada — {getFocusTitle(approvedSession.focusArea)}
              </h3>
              <p className="mt-1 text-xs text-slate-300">
                O dono da escuderia autorizou este treino e o valor de{" "}
                <strong className="text-emerald-300">
                  $ {approvedSession.cost.toLocaleString("pt-BR")}
                </strong>{" "}
                já foi debitado. Clique ao lado para ir à pista!
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleStartTraining(approvedSession.id)}
              disabled={isTraining}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-xs font-black uppercase tracking-wider text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-500 disabled:opacity-50"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Treinar Agora</span>
            </button>
          </div>
        ) : pendingSession ? (
          /* Estado 2: Aguardando Aprovação do Dono */
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-amber-500/40 bg-amber-950/15 p-5 sm:flex-row sm:items-center">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                <Clock className="h-3 w-3" />
                Aguardando Aprovação do Dono
              </div>
              <h3 className="mt-2 font-display text-base font-bold uppercase text-white">
                Treino #{pendingSession.sessionNumber} Solicitado —{" "}
                {getFocusTitle(pendingSession.focusArea)}
              </h3>
              <p className="mt-1 text-xs text-slate-300">
                Solicitação enviada para a escuderia{" "}
                <strong className="text-white">{driver.teamName}</strong> (custo
                de $ {pendingSession.cost.toLocaleString("pt-BR")} debitado somente
                após permissão). Você receberá uma notificação quando for aprovado!
              </p>
            </div>

            {driver.isOwnerOfTeam && (
              <button
                type="button"
                onClick={() => handleOwnerQuickApprove(pendingSession.id)}
                disabled={submitting || !canAfford}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold uppercase text-black transition hover:bg-amber-400 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {submitting
                    ? "Liberando..."
                    : `Permitir Treino (-$ ${PRACTICE_SESSION_COST.toLocaleString("pt-BR")})`}
                </span>
              </button>
            )}
          </div>
        ) : activeSessions.length >= MAX_PRACTICE_SESSIONS_PER_RACE ? (
          /* Limite de 2 treinos atingido */
          <div className="rounded-xl border border-motorsport-border bg-[#0B0E17] p-4 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-bold text-emerald-400">
              <Flag className="h-4 w-4" />
              <span>
                Sessões de Treino Concluídas ({MAX_PRACTICE_SESSIONS_PER_RACE}/
                {MAX_PRACTICE_SESSIONS_PER_RACE})
              </span>
            </div>
            <p className="mt-1 text-slate-400">
              Você já completou o limite de 2 treinos livres disponíveis antes da classificação desta prova. Novas solicitações serão liberadas na próxima corrida do calendário.
            </p>
          </div>
        ) : (
          /* Estado 1: Solicitar Novo Treino */
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {FOCUS_OPTIONS.map((opt) => {
                const selected = focusArea === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setFocusArea(opt.key)}
                    className={`rounded-xl border p-3.5 text-left transition ${
                      selected
                        ? "border-amber-400 bg-amber-500/10"
                        : "border-motorsport-border bg-[#0B0E17] hover:border-slate-500"
                    }`}
                  >
                    <div className="font-display text-xs font-bold uppercase text-white">
                      {opt.title}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-xl border border-motorsport-border bg-[#0B0E17] p-4 sm:flex-row sm:items-center">
              <div className="text-xs text-slate-300">
                <div>
                  Programa:{" "}
                  <strong className="text-white">
                    {getFocusTitle(focusArea)}
                  </strong>{" "}
                  (Sessão #{activeSessions.length + 1} de{" "}
                  {MAX_PRACTICE_SESSIONS_PER_RACE})
                </div>
                <div className="text-[11px] text-slate-400">
                  Ao solicitar, o dono da escuderia precisará autorizar o débito de{" "}
                  <strong className="text-amber-400">
                    $ {PRACTICE_SESSION_COST.toLocaleString("pt-BR")}
                  </strong>{" "}
                  antes de você ir para a pista.
                </div>
              </div>

              <button
                type="button"
                onClick={handleRequestPractice}
                disabled={submitting || !canAfford}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-motorsport-red px-5 py-2.5 text-xs font-bold uppercase text-white transition hover:bg-red-700 disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
                <span>
                  {submitting
                    ? "Solicitando..."
                    : !canAfford
                    ? "Saldo Insuficiente na Equipe"
                    : `Solicitar Treino ($ ${PRACTICE_SESSION_COST.toLocaleString("pt-BR")})`}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Histórico e Telemetria dos Treinos desta Etapa */}
      {(completedSessions.length > 0 || rejectedSessions.length > 0) && (
        <div className="mt-6 space-y-3 border-t border-motorsport-border pt-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
            <Activity className="h-4 w-4 text-emerald-400" />
            <span>Sessões Registradas nesta Etapa</span>
          </div>

          {completedSessions.map((ps) => {
            const laps = parseTelemetry(ps.telemetryJson);
            const isExpanded = expandedSessionId === ps.id;

            return (
              <div
                key={ps.id}
                className="rounded-xl border border-motorsport-border bg-[#0B0E17] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                        Treino #{ps.sessionNumber} Concluído
                      </span>
                      <span className="font-display text-xs font-bold uppercase text-white">
                        {getFocusTitle(ps.focusArea)}
                      </span>
                      {ps.levelUpOccurred && (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                          <Sparkles className="h-3 w-3" />
                          Subiu para NV {ps.levelAfter} (+{ps.pointsAwarded} pts)
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-4 text-[11px] text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Timer className="h-3.5 w-3.5 text-amber-400" />
                        Melhor Volta:{" "}
                        <strong className="font-mono text-white">
                          {ps.bestLapTimeMs
                            ? formatLapTime(ps.bestLapTimeMs)
                            : "--"}
                        </strong>
                      </span>
                      <span>
                        Nota:{" "}
                        <strong className="text-white">
                          {ps.performanceRating ?? 0}/100
                        </strong>
                      </span>
                      <span>
                        Consistência:{" "}
                        <strong className="text-white">
                          {ps.consistencyScore ?? 0}%
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm font-bold text-emerald-400">
                      +{ps.xpEarned} XP
                    </span>
                    {laps.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSessionId(isExpanded ? null : ps.id)
                        }
                        className="rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-1.5 text-[11px] font-bold uppercase text-slate-300 hover:border-slate-500 hover:text-white"
                      >
                        {isExpanded ? "Ocultar Voltas" : "Ver Telemetria"}
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && laps.length > 0 && (
                  <div className="mt-3 overflow-x-auto border-t border-motorsport-border/60 pt-3">
                    <table className="w-full text-left text-[11px]">
                      <thead>
                        <tr className="border-b border-motorsport-border/60 text-slate-400">
                          <th className="py-1.5 pr-3">Volta</th>
                          <th className="py-1.5 pr-3">Composto</th>
                          <th className="py-1.5 pr-3">S1</th>
                          <th className="py-1.5 pr-3">S2</th>
                          <th className="py-1.5 pr-3">S3</th>
                          <th className="py-1.5 pr-3">Tempo</th>
                          <th className="py-1.5">Observação do Engenheiro</th>
                        </tr>
                      </thead>
                      <tbody>
                        {laps.map((lap) => {
                          const isBest =
                            ps.bestLapTimeMs &&
                            lap.lapTimeMs === ps.bestLapTimeMs;
                          return (
                            <tr
                              key={lap.lap}
                              className="border-b border-motorsport-border/30 last:border-0"
                            >
                              <td className="py-1.5 pr-3 font-mono font-bold text-slate-300">
                                V{lap.lap}
                              </td>
                              <td className="py-1.5 pr-3 font-mono text-slate-300">
                                {lap.compound}
                              </td>
                              <td className="py-1.5 pr-3 font-mono text-slate-400">
                                {(lap.sector1Ms / 1000).toFixed(3)}s
                              </td>
                              <td className="py-1.5 pr-3 font-mono text-slate-400">
                                {(lap.sector2Ms / 1000).toFixed(3)}s
                              </td>
                              <td className="py-1.5 pr-3 font-mono text-slate-400">
                                {(lap.sector3Ms / 1000).toFixed(3)}s
                              </td>
                              <td
                                className={`py-1.5 pr-3 font-mono font-bold ${
                                  isBest
                                    ? "text-purple-400"
                                    : lap.cleanLap
                                    ? "text-white"
                                    : "text-amber-400"
                                }`}
                              >
                                {formatLapTime(lap.lapTimeMs)}
                              </td>
                              <td className="py-1.5 text-slate-300">
                                {lap.note}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}

          {rejectedSessions.map((ps) => (
            <div
              key={ps.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-950/10 px-4 py-2.5 text-xs"
            >
              <div className="flex items-center gap-2 text-red-300">
                <XCircle className="h-4 w-4 shrink-0" />
                <span>
                  Solicitação recusada ({getFocusTitle(ps.focusArea)}) — não
                  consome o limite de 2 treinos da etapa.
                  {ps.rejectionReason ? ` Motivo: ${ps.rejectionReason}` : ""}
                </span>
              </div>
              <span className="font-mono text-[10px] text-slate-400">
                {new Date(ps.requestedAt).toLocaleDateString("pt-BR")}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

