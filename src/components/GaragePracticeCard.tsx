"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { formatLapTime } from "@/engine/simulator";
import { CheckCircle2, Clock, Flag, Gauge, XCircle } from "lucide-react";

export interface GaragePracticeSessionDTO {
  id: string;
  sessionNumber: number;
  focusArea: string;
  status: string;
  cost: number;
  bestLapTimeMs: number | null;
  performanceRating: number | null;
  xpEarned: number;
  levelUpOccurred: boolean;
  levelAfter: number | null;
  requestedAt: string;
  driver: {
    id: string;
    name: string;
    code: string;
    number: number;
  };
  race: {
    id: string;
    name: string;
    roundNumber: number;
    status: string;
  };
}

interface GaragePracticeCardProps {
  sessions: GaragePracticeSessionDTO[];
  localBudget: number;
  canApprove: boolean;
  onApprovedBudget?: (newBudget: number, message: string) => void;
  onError?: (errorMsg: string) => void;
}

const FOCUS_LABELS: Record<string, string> = {
  BALANCED: "Setup Equilibrado",
  QUALY_PACE: "Ritmo de Classificação",
  RACE_PACE: "Ritmo de Corrida",
  TIRE_TEST: "Conservação de Pneus",
};

export function GaragePracticeCard({
  sessions,
  localBudget,
  canApprove,
  onApprovedBudget,
  onError,
}: GaragePracticeCardProps) {
  const router = useRouter();
  const [actingId, setActingId] = useState<string | null>(null);

  if (sessions.length === 0) {
    return null;
  }

  const pendingSessions = sessions.filter((s) => s.status === "PENDING");
  const otherSessions = sessions.filter((s) => s.status !== "PENDING");

  async function handleRespond(
    sessionId: string,
    action: "APPROVE" | "REJECT"
  ) {
    setActingId(sessionId);
    onError?.("");
    try {
      const res = await fetch("/api/practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, sessionId }),
      });
      const data = await res.json();
      if (!res.ok) {
        onError?.(data.error || "Erro ao responder solicitação de treino.");
      } else {
        if (typeof data.newBudget === "number") {
          onApprovedBudget?.(
            data.newBudget,
            data.message || "Treino autorizado!"
          );
        } else {
          onApprovedBudget?.(
            localBudget,
            data.message || "Solicitação atualizada."
          );
        }
        router.refresh();
      }
    } catch {
      onError?.("Erro de comunicação ao responder solicitação de treino.");
    } finally {
      setActingId(null);
    }
  }

  return (
    <section className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Gauge className="h-5 w-5 text-amber-400" />
          <h2 className="font-display text-base font-bold uppercase text-white">
            Autorizações de Treino Livre dos Pilotos ($ 10.000 / treino)
          </h2>
        </div>
        {pendingSessions.length > 0 && (
          <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-0.5 text-[11px] font-bold uppercase text-amber-300">
            {pendingSessions.length} pendente(s)
          </span>
        )}
      </div>

      {pendingSessions.length > 0 && (
        <div className="space-y-2.5">
          {pendingSessions.map((ps) => {
            const canAfford = localBudget >= ps.cost;
            return (
              <div
                key={ps.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-950/15 p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                      <Clock className="h-3 w-3" />
                      Aguardando Autorização
                    </span>
                    <span className="font-display text-sm font-bold text-white">
                      #{ps.driver.number} {ps.driver.name} ({ps.driver.code})
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-300">
                    Treino Livre #{ps.sessionNumber} •{" "}
                    <strong>
                      Etapa #{ps.race.roundNumber}: {ps.race.name}
                    </strong>{" "}
                    • Foco:{" "}
                    <strong>
                      {FOCUS_LABELS[ps.focusArea] || ps.focusArea}
                    </strong>
                  </p>
                </div>

                {canApprove ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={actingId === ps.id}
                      onClick={() => handleRespond(ps.id, "REJECT")}
                      className="inline-flex items-center gap-1 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-bold uppercase text-red-300 transition hover:bg-red-500/20 disabled:opacity-40"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Recusar</span>
                    </button>
                    <button
                      type="button"
                      disabled={actingId === ps.id || !canAfford}
                      onClick={() => handleRespond(ps.id, "APPROVE")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold uppercase text-white transition hover:bg-emerald-500 disabled:opacity-40"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>
                        {actingId === ps.id
                          ? "Autorizando..."
                          : !canAfford
                          ? "Saldo Insuficiente"
                          : `Permitir Treino (-$ ${ps.cost.toLocaleString("pt-BR")})`}
                      </span>
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] italic text-slate-400">
                    Somente o dono da escuderia pode autorizar.
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {otherSessions.length > 0 && (
        <div className="space-y-2">
          {otherSessions.slice(0, 6).map((ps) => (
            <div
              key={ps.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-motorsport-border bg-[#0B0E17] px-4 py-2.5 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Flag className="h-3.5 w-3.5 text-slate-400" />
                <span className="font-bold text-white">
                  #{ps.driver.number} {ps.driver.code}
                </span>
                <span className="text-slate-400">
                  Treino #{ps.sessionNumber} • {ps.race.name}
                </span>
              </div>

              <div>
                {ps.status === "APPROVED" && (
                  <span className="rounded bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                    Autorizado — Aguardando piloto ir para a pista
                  </span>
                )}
                {ps.status === "COMPLETED" && (
                  <span className="font-mono text-[11px] font-bold text-emerald-400">
                    Concluído •{" "}
                    {ps.bestLapTimeMs
                      ? `${formatLapTime(ps.bestLapTimeMs)} • `
                      : ""}
                    +{ps.xpEarned} XP
                  </span>
                )}
                {ps.status === "REJECTED" && (
                  <span className="rounded bg-red-500/15 px-2.5 py-0.5 text-[11px] font-bold text-red-300">
                    Recusado
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

