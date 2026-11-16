"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  DriverRadarChart,
} from "@/components/DriverRadarChart";
import {
  NextScheduledRaceDTO,
  PracticeCenterCard,
  PracticeSessionDTO,
} from "@/components/PracticeCenterCard";
import {
  getDriverAttributePointCost,
  getXpForNextLevel,
} from "@/engine/progression";
import {
  TrendingUp,
  Plus,
  Award,
  History,
  CheckCircle2,
  LogOut,
  Shield,
} from "lucide-react";

interface CareerClientProps {
  driver: {
    id: string;
    name: string;
    code: string;
    number: number;
    nationality: string;
    level: number;
    xp: number;
    availablePoints: number;
    seasonPointsSpent: number;
    isTitular: boolean;
    teamId?: string | null;
    teamName: string;
    teamColor: string;
    teamStatus?: string | null;
    teamBudget: number;
    isOwnerOfTeam?: boolean;
    careerWins: number;
    careerPodiums: number;
    careerPoles: number;
    careerFastestLaps: number;
    careerPoints: number;
    careerRaces: number;
    attributes: {
      speed: number;
      control: number;
      consistency: number;
      overtaking: number;
      defense: number;
      tireManagement: number;
      overall: number;
    };
  };
  maxAttrPointsPerDriver: number;
  nextScheduledRace: NextScheduledRaceDTO | null;
  practiceSessions: PracticeSessionDTO[];
  experienceLogs: {
    id: string;
    xpGained: number;
    reasonSummary: string;
    levelBefore: number;
    levelAfter: number;
    pointsAwarded: number;
    createdAt: string;
  }[];
}

export function CareerClient({
  driver,
  maxAttrPointsPerDriver,
  nextScheduledRace,
  practiceSessions,
  experienceLogs,
}: CareerClientProps) {
  const router = useRouter();
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const nextLevelXp = getXpForNextLevel(driver.level);
  const xpPct = Math.min(100, Math.round((driver.xp / nextLevelXp) * 100));

  async function handleSpendPoint(attributeKey: string) {
    setError("");
    setSuccess("");
    setLoadingKey(attributeKey);
    try {
      const res = await fetch("/api/drivers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          driverId: driver.id,
          attributeKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao evoluir atributo.");
      } else {
        setSuccess(
          `Atributo evoluído para ${data.newValue}! Overall atualizado para ${data.newOverall}.`
        );
        router.refresh();
      }
    } finally {
      setLoadingKey(null);
    }
  }

  async function handleLeaveTeam() {
    if (!driver.teamId) return;
    if (
      !window.confirm(
        `Tem certeza que deseja rescindir seu contrato e sair da escuderia '${driver.teamName}'? Você passará a ser um Agente Livre e poderá receber convites ou solicitar vaga em outras equipes.`
      )
    ) {
      return;
    }

    setError("");
    setSuccess("");
    setLoadingKey("LEAVE_TEAM");
    try {
      const res = await fetch("/api/teams", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "LEAVE_TEAM",
          teamId: driver.teamId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao sair da escuderia.");
      } else {
        setSuccess(
          data.message || "Você rescindiu o contrato com sucesso e agora é um agente livre."
        );
        router.refresh();
      }
    } finally {
      setLoadingKey(null);
    }
  }

  const attrList = [
    {
      key: "speed",
      label: "Velocidade",
      desc: "Ritmo e desempenho natural em voltas lançadas e corrida",
      val: driver.attributes.speed,
    },
    {
      key: "control",
      label: "Controle",
      desc: "Capacidade de evitar erros de pilotagem e domínio em pista molhada",
      val: driver.attributes.control,
    },
    {
      key: "consistency",
      label: "Consistência",
      desc: "Regularidade volta a volta durante toda a extensão do GP",
      val: driver.attributes.consistency,
    },
    {
      key: "overtaking",
      label: "Ultrapassagem",
      desc: "Eficiência em ataques e disputas diretas por posição",
      val: driver.attributes.overtaking,
    },
    {
      key: "defense",
      label: "Defesa",
      desc: "Capacidade de proteger a linha interna e segurar rivais",
      val: driver.attributes.defense,
    },
    {
      key: "tireManagement",
      label: "Gestão de Pneus",
      desc: "Conservação dos compostos e redução do desgaste por volta",
      val: driver.attributes.tireManagement,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Cabeçalho da Carreira */}
      <div className="relative overflow-hidden rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
        <div
          className="absolute inset-x-0 top-0 h-2"
          style={{ backgroundColor: driver.teamColor }}
        />
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
              Central de Carreira & Progressão de Piloto (Seções 4.2 & 10)
            </span>
            <h1 className="font-display text-2xl font-black uppercase text-white">
              #{driver.number} {driver.name} ({driver.code}) — {driver.teamName}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <p className="text-xs text-slate-400">
                Seus atributos são permanentes e acompanham sua carreira mesmo em
                futuras transferências de escuderia.
              </p>
              {driver.teamId && !driver.isOwnerOfTeam && (
                <button
                  type="button"
                  onClick={handleLeaveTeam}
                  disabled={loadingKey === "LEAVE_TEAM"}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-[11px] font-bold uppercase text-red-300 hover:bg-red-500/20 disabled:opacity-50"
                  title="Rescindir contrato e se tornar Agente Livre"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>
                    {loadingKey === "LEAVE_TEAM"
                      ? "Rescindindo..."
                      : "Sair da Escuderia"}
                  </span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-3">
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-3 py-2 sm:px-4 sm:py-2.5 text-center">
              <div className="text-[10px] uppercase text-slate-400">
                Nível Atual
              </div>
              <div className="font-display text-lg sm:text-xl font-black text-emerald-400">
                NV {driver.level}
              </div>
            </div>
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-3 py-2 sm:px-4 sm:py-2.5 text-center">
              <div className="text-[10px] uppercase text-slate-400">
                Pontos Disponíveis
              </div>
              <div className="font-display text-lg sm:text-xl font-black text-amber-400">
                {driver.availablePoints} PTS
              </div>
            </div>
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-3 py-2 sm:px-4 sm:py-2.5 text-center">
              <div className="text-[10px] uppercase text-slate-400">
                Limite Temporada
              </div>
              <div className="font-mono text-sm sm:text-base font-bold text-white">
                {driver.seasonPointsSpent} / {maxAttrPointsPerDriver}
              </div>
            </div>
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-3 py-2 sm:px-4 sm:py-2.5 text-center">
              <div className="text-[10px] uppercase text-slate-400">
                Overall
              </div>
              <div className="font-display text-lg sm:text-xl font-black text-white">
                {driver.attributes.overall}
              </div>
            </div>
          </div>
        </div>

        {/* Barra de XP */}
        <div className="mt-5 rounded-xl border border-motorsport-border bg-[#08090E] p-3.5">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1 text-xs">
            <span className="font-bold uppercase text-slate-300">
              Experiência no Nível {driver.level} (+2 pts a cada nível)
            </span>
            <span className="font-mono font-bold text-emerald-400">
              {driver.xp} / {nextLevelXp} XP ({xpPct}%)
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all"
              style={{ width: `${xpPct}%` }}
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-300">
          {error}
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4" />
          <span>{success}</span>
        </div>
      )}

      {/* Centro de Treinos Livres */}
      <PracticeCenterCard
        driver={{
          id: driver.id,
          name: driver.name,
          isTitular: driver.isTitular,
          teamId: driver.teamId,
          teamName: driver.teamName,
          teamStatus: driver.teamStatus,
          teamBudget: driver.teamBudget,
          isOwnerOfTeam: driver.isOwnerOfTeam,
        }}
        nextScheduledRace={nextScheduledRace}
        practiceSessions={practiceSessions}
      />

      {/* Radar Pentágono/Hexágono + Distribuição de Atributos */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 flex flex-col items-center justify-center rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
          <h2 className="mb-3 font-display text-sm font-bold uppercase tracking-wider text-white">
            Gráfico em Pentágono / Hexágono
          </h2>
          <DriverRadarChart
            speed={driver.attributes.speed}
            control={driver.attributes.control}
            consistency={driver.attributes.consistency}
            overtaking={driver.attributes.overtaking}
            defense={driver.attributes.defense}
            tireManagement={driver.attributes.tireManagement}
            color={driver.teamColor}
            size={280}
          />
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
          <h2 className="mb-4 font-display text-base font-bold uppercase text-white">
            Distribuição de Pontos de Atributos
          </h2>

          <div className="space-y-3.5">
            {attrList.map((attr) => {
              const cost = getDriverAttributePointCost(attr.val);
              const canUpgrade =
                driver.availablePoints >= cost &&
                driver.seasonPointsSpent < maxAttrPointsPerDriver &&
                attr.val < 100;

              return (
                <div
                  key={attr.key}
                  className="rounded-xl border border-motorsport-border bg-[#0B0E17] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="font-display text-sm font-bold uppercase text-white">
                        {attr.label}
                      </span>
                      <p className="text-[11px] text-slate-400">{attr.desc}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-base font-black text-white">
                        {attr.val}
                      </span>
                      <button
                        onClick={() => handleSpendPoint(attr.key)}
                        disabled={!canUpgrade || loadingKey === attr.key}
                        className="inline-flex items-center gap-1 rounded-lg bg-motorsport-red px-3 py-1.5 text-xs font-bold uppercase text-white transition hover:bg-red-700 disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>+1 ({cost} pt)</span>
                      </button>
                    </div>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#08090E]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${attr.val}%`,
                        backgroundColor: driver.teamColor,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Extrato Histórico de Experiência (ExperienceHistory) */}
      <section className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
        <div className="mb-4 flex items-center gap-2">
          <History className="h-5 w-5 text-emerald-400" />
          <h2 className="font-display text-base font-bold uppercase text-white">
            Extrato de Experiência e Evolução por Corrida
          </h2>
        </div>

        {experienceLogs.length === 0 ? (
          <p className="text-xs text-slate-400">
            Participe de corridas oficiais homologadas para receber XP.
          </p>
        ) : (
          <div className="space-y-2.5">
            {experienceLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-motorsport-border bg-[#0B0E17] px-4 py-3 text-xs"
              >
                <div>
                  <div className="font-bold text-white">
                    {log.reasonSummary}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Nível {log.levelBefore} → Nível {log.levelAfter}
                    {log.pointsAwarded > 0 && (
                      <span className="ml-2 font-bold text-amber-400">
                        (+{log.pointsAwarded} pontos de atributo conquistados!)
                      </span>
                    )}
                  </div>
                </div>
                <div className="font-mono text-sm font-bold text-emerald-400">
                  +{log.xpGained} XP
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

