"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { getCarUpgradeCost } from "@/engine/progression";
import {
  MAX_MECHANICS_LEVEL,
  MAX_TEAM_LEVEL,
  MECHANICS_LEVEL_CONFIG,
  TEAM_LEVEL_CONFIG,
  getMechanicsUpgradeCost,
  getTeamUpgradeCost,
  canAccessLapTimeEstimate,
  calculatePitStopLossMs,
} from "@/engine/team-progression";
import { F1CarVisualizer } from "@/components/F1CarVisualizer";
import { TeamCarCustomizerModal } from "@/components/TeamCarCustomizerModal";
import {
  GaragePracticeCard,
  GaragePracticeSessionDTO,
} from "@/components/GaragePracticeCard";
import { parseCarVisualConfig } from "@/lib/car-visuals";
import {
  Wrench,
  DollarSign,
  Users,
  Plus,
  UserPlus,
  UserMinus,
  History,
  CheckCircle2,
  Trash2,
  Box,
  Building2,
  Timer,
  Lock,
  Unlock,
  ShieldAlert,
  Info,
  ChevronRight,
  TrendingUp,
} from "lucide-react";

interface GarageClientProps {
  team: {
    id: string;
    name: string;
    shortName: string;
    primaryColor: string;
    secondaryColor: string;
    logoUrl?: string | null;
    budget: number;
  };
  mechanicsLevel?: number;
  teamLevel?: number;
  canInvest?: boolean;
  isDriver?: boolean;
  boxInvestments?: {
    id: string;
    category: string;
    previousLevel: number;
    newLevel: number;
    cost: number;
    benefit: string;
    notes: string | null;
    createdAt: string;
  }[];
  car: {
    id: string;
    modelName: string;
    aerodynamics: number;
    engine: number;
    tires: number;
    chassis: number;
    overall: number;
    seasonDevPoints: number;
  };
  maxDevPointsPerTeam: number;
  teamDrivers: {
    id: string;
    name: string;
    code: string;
    number: number;
    level: number;
    overall: number;
  }[];
  freeDrivers: {
    id: string;
    name: string;
    code: string;
    number: number;
    level: number;
    overall: number;
  }[];
  developments: {
    id: string;
    attribute: string;
    previousValue: number;
    newValue: number;
    cost: number;
    notes: string | null;
    createdAt: string;
  }[];
  practiceSessions?: GaragePracticeSessionDTO[];
}

export function GarageClient({
  team,
  mechanicsLevel = 1,
  teamLevel = 1,
  canInvest = true,
  isDriver = false,
  boxInvestments = [],
  car,
  maxDevPointsPerTeam,
  teamDrivers,
  freeDrivers,
  developments,
  practiceSessions = [],
}: GarageClientProps) {
  const router = useRouter();

  // Controle de Abas: 'car' (Garagem & Monoposto) ou 'boxes' (Boxes & Estrutura da Equipe)
  const [activeTab, setActiveTab] = useState<"car" | "boxes">("car");

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.search.includes("tab=boxes")) {
      setActiveTab("boxes");
    }
  }, []);

  const [currentMechanicsLevel, setCurrentMechanicsLevel] = useState(mechanicsLevel);
  const [currentTeamLevel, setCurrentTeamLevel] = useState(teamLevel);
  const [localBudget, setLocalBudget] = useState(team.budget);
  const [localBoxInvestments, setLocalBoxInvestments] = useState(boxInvestments);

  const [loadingAttr, setLoadingAttr] = useState<string | null>(null);
  const [loadingBoxCategory, setLoadingBoxCategory] = useState<"MECHANICS" | "TEAM_STRUCTURE" | null>(null);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Handler de Upgrade dos Atributos do Carro (P&D)
  async function handleUpgrade(
    attribute: "aerodynamics" | "engine" | "tires" | "chassis"
  ) {
    if (!canInvest) {
      setError("Apenas o proprietário da escuderia pode desenvolver o carro.");
      return;
    }
    setError("");
    setSuccessMsg("");
    setLoadingAttr(attribute);
    try {
      const res = await fetch("/api/garage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamId: team.id, attribute }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao evoluir carro.");
      } else {
        setSuccessMsg(
          `Melhoria concluída! Novo nível do componente: ${data.newValue} (Carro OVR ${data.newOverall}).`
        );
        router.refresh();
      }
    } finally {
      setLoadingAttr(null);
    }
  }

  // Handler de Upgrade dos Boxes e da Estrutura da Equipe
  async function handleBoxUpgrade(category: "MECHANICS" | "TEAM_STRUCTURE") {
    if (!canInvest) {
      setError("Apenas o proprietário da escuderia pode realizar investimentos nos boxes.");
      return;
    }
    setError("");
    setSuccessMsg("");
    setLoadingBoxCategory(category);
    try {
      const res = await fetch("/api/garage/boxes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamId: team.id, category }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao processar investimento de boxes.");
      } else {
        setSuccessMsg(data.message || "Investimento concluído com sucesso!");
        if (category === "MECHANICS") {
          setCurrentMechanicsLevel(data.newLevel);
        } else {
          setCurrentTeamLevel(data.newLevel);
        }
        setLocalBudget(data.newBudget);
        setLocalBoxInvestments((prev) => [
          {
            id: `inv-${Date.now()}`,
            category,
            previousLevel: data.previousLevel,
            newLevel: data.newLevel,
            cost: data.cost,
            benefit: data.benefit,
            notes: null,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ]);
        router.refresh();
      }
    } catch (err: any) {
      setError("Erro de conexão ao processar investimento.");
    } finally {
      setLoadingBoxCategory(null);
    }
  }

  // Handler de Contratos de Pilotos
  async function handleDriverContract(
    action: "HIRE_DRIVER" | "RELEASE_DRIVER" | "INVITE_DRIVER",
    driverId: string
  ) {
    if (!canInvest) {
      setError("Apenas o proprietário pode gerenciar contratações da escuderia.");
      return;
    }
    setError("");
    setSuccessMsg("");
    setLoadingAttr(driverId);
    try {
      if (action === "INVITE_DRIVER") {
        const res = await fetch("/api/notifications", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "SEND_TEAM_INVITE",
            teamId: team.id,
            driverId,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Erro ao convidar piloto.");
        } else {
          setSuccessMsg(data.message || "Convite enviado com sucesso!");
        }
        return;
      }

      const res = await fetch("/api/teams", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, teamId: team.id, driverId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao atualizar contrato.");
      } else {
        setSuccessMsg(
          action === "HIRE_DRIVER"
            ? "Piloto contratado para a vaga titular!"
            : "Piloto liberado do grid titular."
        );
        router.refresh();
      }
    } finally {
      setLoadingAttr(null);
    }
  }

  // Handler de Exclusão da Escuderia
  async function handleDeleteTeam() {
    if (!canInvest) return;
    if (
      !window.confirm(
        `Tem certeza que deseja APAGAR permanentemente a escuderia '${team.name}'? Todos os pilotos vinculados ficarão livres e os dados da equipe serão excluídos.`
      )
    ) {
      return;
    }

    setError("");
    setSuccessMsg("");
    setLoadingAttr("DELETE_TEAM");
    try {
      const res = await fetch("/api/teams", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "DELETE_TEAM", teamId: team.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao apagar escuderia.");
      } else {
        router.push("/teams");
        router.refresh();
      }
    } finally {
      setLoadingAttr(null);
    }
  }

  // Cálculos dinâmicos dos Boxes
  const currentMechanicsConfig = MECHANICS_LEVEL_CONFIG[currentMechanicsLevel] ?? MECHANICS_LEVEL_CONFIG[1];
  const nextMechanicsConfig = MECHANICS_LEVEL_CONFIG[currentMechanicsLevel + 1] ?? null;
  const mechanicsUpgradeCost = getMechanicsUpgradeCost(currentMechanicsLevel);
  const canAffordMechanics = localBudget >= mechanicsUpgradeCost && currentMechanicsLevel < MAX_MECHANICS_LEVEL;

  const currentTeamConfig = TEAM_LEVEL_CONFIG[currentTeamLevel] ?? TEAM_LEVEL_CONFIG[1];
  const nextTeamConfig = TEAM_LEVEL_CONFIG[currentTeamLevel + 1] ?? null;
  const teamUpgradeCost = getTeamUpgradeCost(currentTeamLevel);
  const canAffordTeam = localBudget >= teamUpgradeCost && currentTeamLevel < MAX_TEAM_LEVEL;

  const hasUnlockedLapTime = canAccessLapTimeEstimate(currentTeamLevel);
  const estimatedPitLossSec = (calculatePitStopLossMs(currentMechanicsLevel, car.chassis) / 1000).toFixed(1);

  const attributesConfig = [
    {
      key: "aerodynamics" as const,
      title: "Aerodinâmica",
      influence: "Velocidade de contorno de curva, downforce e estabilidade",
      value: car.aerodynamics,
    },
    {
      key: "engine" as const,
      title: "Motor (Unidade de Potência)",
      influence: "Aceleração em saídas de curva, velocidade final em retas e ultrapassagens",
      value: car.engine,
    },
    {
      key: "tires" as const,
      title: "Sistema de Pneus & Suspensão",
      influence: "Aderência mecânica e redução da taxa de desgaste por volta",
      value: car.tires,
    },
    {
      key: "chassis" as const,
      title: "Chassi & Equilíbrio",
      influence: "Dirigibilidade, agilidade nos pit stops e defesa de posição",
      value: car.chassis,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Cabeçalho Unificado da Escuderia */}
      <div className="relative overflow-hidden rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
        <div
          className="absolute inset-x-0 top-0 h-2"
          style={{
            background: `linear-gradient(90deg, ${team.primaryColor}, ${team.secondaryColor})`,
          }}
        />
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-amber-400">
              Centro de Operações Técnicas & Engenharia
            </span>
            <h1 className="font-display text-2xl font-black uppercase text-white">
              {team.name} ({car.modelName})
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              Gerencie a evolução dos 4 atributos técnicos do monoposto, aprimore a equipe de mecânicos e expanda a capacidade operacional da escuderia.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-3">
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-3 py-2 sm:px-4 sm:py-2.5 text-center">
              <div className="text-[9px] sm:text-[10px] uppercase text-slate-400">
                Orçamento
              </div>
              <div className="font-mono text-xs sm:text-base font-bold text-emerald-400 truncate">
                $ {localBudget.toLocaleString("pt-BR")}
              </div>
            </div>
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-3 py-2 sm:px-4 sm:py-2.5 text-center">
              <div className="text-[9px] sm:text-[10px] uppercase text-slate-400">
                Mecânicos
              </div>
              <div className="font-display text-xs sm:text-base font-bold text-amber-400">
                Nv. {currentMechanicsLevel}/10
              </div>
            </div>
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-3 py-2 sm:px-4 sm:py-2.5 text-center">
              <div className="text-[9px] sm:text-[10px] uppercase text-slate-400">
                Estrutura
              </div>
              <div className="font-display text-xs sm:text-base font-bold text-sky-400">
                Nv. {currentTeamLevel}/10
              </div>
            </div>
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-3 py-2 sm:px-4 sm:py-2.5 text-center">
              <div className="text-[9px] sm:text-[10px] uppercase text-slate-400">
                Carro OVR
              </div>
              <div className="font-display text-xs sm:text-base font-black text-white">
                {car.overall}
              </div>
            </div>
          </div>
        </div>

        {/* Banner Informativo para Pilotos Titulares */}
        {isDriver && (
          <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-sky-500/30 bg-sky-950/25 p-3 text-xs text-sky-200">
            <Info className="h-4 w-4 shrink-0 text-sky-400" />
            <span>
              <strong>Painel do Piloto Titular (Somente Visualização):</strong> Acompanhe a evolução técnica do carro, os níveis da estrutura de boxes e o histórico de investimentos da equipe. Apenas o proprietário pode realizar investimentos.
            </span>
          </div>
        )}

        {/* Navegador de Abas: Garagem (Carro) vs Boxes (Mecânicos e Estrutura) */}
        <div className="mt-6 flex border-b border-motorsport-border">
          <button
            type="button"
            onClick={() => setActiveTab("car")}
            className={`flex items-center gap-2 border-b-2 px-5 py-3 text-xs font-bold uppercase tracking-wider transition ${
              activeTab === "car"
                ? "border-motorsport-red text-white bg-motorsport-red/10"
                : "border-transparent text-slate-400 hover:text-white"
            }`}
          >
            <Wrench className="h-4 w-4" />
            <span>Garagem & Monoposto</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("boxes")}
            className={`flex items-center gap-2 border-b-2 px-5 py-3 text-xs font-bold uppercase tracking-wider transition ${
              activeTab === "boxes"
                ? "border-motorsport-red text-white bg-motorsport-red/10"
                : "border-transparent text-slate-400 hover:text-white"
            }`}
          >
            <Box className="h-4 w-4" />
            <span>Boxes & Equipe</span>
            {hasUnlockedLapTime ? (
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[9px] font-black text-emerald-400 border border-emerald-500/30">
                Central Ativa
              </span>
            ) : (
              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[9px] font-black text-amber-400 border border-amber-500/30">
                Nv. {currentTeamLevel}/10
              </span>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-300">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4" />
          <span>{successMsg}</span>
        </div>
      )}

      <GaragePracticeCard
        sessions={practiceSessions}
        localBudget={localBudget}
        canApprove={canInvest}
        onApprovedBudget={(newBudget, msg) => {
          setLocalBudget(newBudget);
          setSuccessMsg(msg);
        }}
        onError={(errMsg) => setError(errMsg)}
      />

      {/* ========================================================================= */}
      {/* ABA 1: GARAGEM & DESENVOLVIMENTO DO MONOPOSTO                             */}
      {/* ========================================================================= */}
      {activeTab === "car" && (
        <div className="space-y-8">
          {/* Visualizador de Estúdio do Monoposto + Escolha do Chassi */}
          <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Visual do Monoposto & Identidade da Equipe
              </span>
              {canInvest && (
                <TeamCarCustomizerModal
                  teamId={team.id}
                  teamName={team.name}
                  shortName={team.shortName}
                  initialPrimaryColor={team.primaryColor}
                  initialSecondaryColor={team.secondaryColor}
                  initialModelName={car.modelName}
                  initialLogoUrl={team.logoUrl}
                  carNumber={teamDrivers[0]?.number ?? 1}
                  buttonLabel="Escolha do Chassi & Pintura"
                />
              )}
            </div>
            <F1CarVisualizer
              primaryColor={team.primaryColor}
              secondaryColor={team.secondaryColor}
              shortName={team.shortName}
              modelName={car.modelName}
              carNumber={teamDrivers[0]?.number ?? 1}
              config={parseCarVisualConfig(team.logoUrl, team.primaryColor)}
            />
          </div>

          {/* Painel de P&D dos 4 Atributos Técnicos */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-base font-bold uppercase text-white">
                Desenvolvimento Técnico do Monoposto (P&D)
              </h2>
              <span className="text-xs font-mono text-amber-400">
                Teto da Temporada: {car.seasonDevPoints}/{maxDevPointsPerTeam} pts
              </span>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              {attributesConfig.map((item) => {
                const cost = getCarUpgradeCost(item.value);
                const canAfford =
                  canInvest &&
                  localBudget >= cost &&
                  car.seasonDevPoints < maxDevPointsPerTeam &&
                  item.value < 100;

                return (
                  <div
                    key={item.key}
                    className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="font-display text-base font-bold uppercase text-white">
                          {item.title}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {item.influence}
                        </p>
                      </div>
                      <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-3.5 py-2 text-center">
                        <div className="text-[9px] uppercase text-slate-400">
                          Nível
                        </div>
                        <div className="font-display text-xl font-black text-white">
                          {item.value}
                        </div>
                      </div>
                    </div>

                    <div className="my-4 h-3 w-full overflow-hidden rounded-full bg-[#08090E]">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${item.value}%`,
                          backgroundColor: team.primaryColor,
                        }}
                      />
                    </div>

                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between border-t border-motorsport-border pt-3 text-xs">
                      <div className="font-mono text-slate-300">
                        Custo P&D (+1 pt):{" "}
                        <strong className="text-emerald-400">
                          $ {cost.toLocaleString("pt-BR")}
                        </strong>
                      </div>

                      {canInvest ? (
                        <button
                          onClick={() => handleUpgrade(item.key)}
                          disabled={!canAfford || loadingAttr === item.key}
                          className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-motorsport-red px-4 py-2.5 sm:py-2 text-xs font-bold uppercase text-white transition hover:bg-red-700 disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>
                            {loadingAttr === item.key
                              ? "Desenvolvendo..."
                              : "Desenvolver +1"}
                          </span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-500 italic">
                          Apenas o dono pode aprimorar.
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Gestão de Pilotos Titulares e Contratação da 2ª Vaga */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-6 rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
              <div className="mb-4 flex items-center gap-2">
                <Users className="h-5 w-5 text-motorsport-red" />
                <h2 className="font-display text-base font-bold uppercase text-white">
                  Cockpits Titulares da Escuderia ({teamDrivers.length}/2)
                </h2>
              </div>

              <div className="space-y-3">
                {teamDrivers.map((d, i) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between rounded-xl border border-motorsport-border bg-[#0B0E17] p-4"
                  >
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400">
                        Titular #{i + 1} • Carro #{d.number}
                      </span>
                      <div className="font-display text-sm font-bold text-white">
                        {d.name} ({d.code}) — OVR {d.overall}
                      </div>
                    </div>
                    {canInvest && (
                      <button
                        onClick={() => handleDriverContract("RELEASE_DRIVER", d.id)}
                        disabled={loadingAttr === d.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                        <span>Liberar Vaga</span>
                      </button>
                    )}
                  </div>
                ))}

                {teamDrivers.length < 2 && (
                  <div className="rounded-xl border border-dashed border-amber-500/40 bg-amber-500/5 p-4 text-xs text-amber-200">
                    Sua escuderia possui {2 - teamDrivers.length} vaga(s) titular(es) aberta(s). Contrate um piloto disponível abaixo para pontuar com os dois carros no Campeonato de Construtores!
                  </div>
                )}
              </div>

              {canInvest && freeDrivers.length > 0 && teamDrivers.length < 2 && (
                <div className="mt-5 border-t border-motorsport-border pt-4">
                  <h3 className="mb-2 text-xs font-bold uppercase text-slate-300">
                    Pilotos Livres Disponíveis para Contratação
                  </h3>
                  <div className="space-y-2">
                    {freeDrivers.map((fd) => (
                      <div
                        key={fd.id}
                        className="flex items-center justify-between rounded-xl border border-motorsport-border bg-[#08090E] px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <span className="font-bold text-white">
                            #{fd.number} {fd.name} ({fd.code})
                          </span>
                          <span className="ml-2 text-slate-400">
                            OVR {fd.overall} • Nível {fd.level}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleDriverContract("INVITE_DRIVER", fd.id)}
                            disabled={loadingAttr === fd.id}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 font-bold text-amber-300 hover:bg-amber-500/25"
                            title="Enviar convite formal com notificação para o piloto aceitar"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            <span>Convidar</span>
                          </button>
                          <button
                            onClick={() => handleDriverContract("HIRE_DRIVER", fd.id)}
                            disabled={loadingAttr === fd.id}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white hover:bg-emerald-500"
                            title="Contratar diretamente para o cockpit"
                          >
                            <span>Vincular</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Histórico de P&D da Garagem */}
            <div className="lg:col-span-6 rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
              <div className="mb-4 flex items-center gap-2">
                <History className="h-5 w-5 text-amber-400" />
                <h2 className="font-display text-base font-bold uppercase text-white">
                  Registro de Upgrades Tecnológicos
                </h2>
              </div>

              {developments.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Nenhuma melhoria técnica realizada nesta temporada ainda.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                  {developments.map((dev) => (
                    <div
                      key={dev.id}
                      className="flex items-center justify-between rounded-xl border border-motorsport-border bg-[#0B0E17] px-4 py-3 text-xs"
                    >
                      <div>
                        <div className="font-bold text-white">
                          {dev.notes || dev.attribute}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Nível {dev.previousValue} → {dev.newValue}
                        </div>
                      </div>
                      <div className="font-mono font-bold text-amber-400">
                        -$ {dev.cost.toLocaleString("pt-BR")}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Zona de Perigo: Apagar Escuderia */}
          {canInvest && (
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-red-500/30 bg-red-950/10 p-6 sm:flex-row sm:items-center">
              <div>
                <h3 className="font-display text-sm font-bold uppercase text-red-300">
                  Encerrar Operações da Escuderia
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  Apagar permanentemente a escuderia <strong>{team.name}</strong> do campeonato. Os pilotos titulares serão liberados como agentes livres.
                </p>
              </div>
              <button
                onClick={handleDeleteTeam}
                disabled={loadingAttr === "DELETE_TEAM"}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-red-500/50 bg-red-600/20 px-4 py-2.5 text-xs font-bold uppercase text-red-200 transition hover:bg-red-600/35 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                <span>
                  {loadingAttr === "DELETE_TEAM"
                    ? "Apagando..."
                    : "Apagar Escuderia"}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 2: BOXES, MECÂNICOS E EVOLUÇÃO DA EQUIPE                               */}
      {/* ========================================================================= */}
      {activeTab === "boxes" && (
        <div className="space-y-8">
          {/* Cartões Principais de Investimento: Mecânicos e Estrutura */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* CARD 1: EVOLUÇÃO DOS MECÂNICOS */}
            <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-4 border-b border-motorsport-border pb-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400">
                      <Timer className="h-6 w-6" />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                        Agilidade no Pit Lane • Ambos os Carros
                      </span>
                      <h3 className="font-display text-lg font-bold uppercase text-white">
                        Equipe de Mecânicos
                      </h3>
                    </div>
                  </div>

                  <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-3.5 py-1.5 text-center">
                    <div className="text-[9px] uppercase text-slate-400">Nível</div>
                    <div className="font-display text-xl font-black text-amber-400">
                      {currentMechanicsLevel}/{MAX_MECHANICS_LEVEL}
                    </div>
                  </div>
                </div>

                {/* Barra de Progresso de Nível */}
                <div className="my-4 space-y-1.5">
                  <div className="flex justify-between text-xs font-bold text-slate-300">
                    <span>Evolução do Esquadrão</span>
                    <span className="font-mono text-amber-400">
                      {currentMechanicsLevel >= MAX_MECHANICS_LEVEL
                        ? "Nível Máximo"
                        : `Nível ${currentMechanicsLevel} de ${MAX_MECHANICS_LEVEL}`}
                    </span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-[#08090E] border border-motorsport-border">
                    <div
                      className="h-full bg-gradient-to-r from-amber-500 to-amber-300 transition-all duration-500"
                      style={{
                        width: `${(currentMechanicsLevel / MAX_MECHANICS_LEVEL) * 100}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Status Atual */}
                <div className="rounded-xl border border-motorsport-border/60 bg-[#0B0E17] p-4 space-y-2 mb-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white uppercase">
                      {currentMechanicsConfig.title}
                    </span>
                    <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-[10px] font-mono font-bold text-amber-300 border border-amber-500/30">
                      ~{currentMechanicsConfig.totalTimeSeconds}s / parada
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">{currentMechanicsConfig.benefit}</p>
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5 pt-1">
                    <Wrench className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    <span>Equipamento: {currentMechanicsConfig.equipment}</span>
                  </div>
                </div>

                {/* Próximo Nível */}
                {nextMechanicsConfig ? (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/10 p-4 space-y-2 mb-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase text-emerald-400 flex items-center gap-1.5">
                        <TrendingUp className="h-4 w-4" />
                        Próximo Nível ({nextMechanicsConfig.level})
                      </span>
                      <span className="text-xs font-mono font-bold text-emerald-300">
                        ~{nextMechanicsConfig.totalTimeSeconds}s (-0.15s)
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{nextMechanicsConfig.benefit}</p>
                    <div className="text-[11px] text-slate-400">
                      Novo Equipamento: {nextMechanicsConfig.equipment}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-950/15 p-4 text-center text-xs text-amber-300 font-bold mb-4">
                    Equipe de Mecânicos no patamar mais alto da categoria! (Padrão Elite Mundial)
                  </div>
                )}
              </div>

              {/* Botão de Investimento em Mecânicos */}
              <div className="border-t border-motorsport-border pt-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-xs">
                    <span className="text-slate-400">Investimento Necessário: </span>
                    {currentMechanicsLevel < MAX_MECHANICS_LEVEL ? (
                      <strong className="font-mono text-emerald-400 font-bold text-sm">
                        $ {mechanicsUpgradeCost.toLocaleString("pt-BR")}
                      </strong>
                    ) : (
                      <span className="text-slate-500 italic">Evolução Completa</span>
                    )}
                  </div>

                  {canInvest ? (
                    <button
                      type="button"
                      onClick={() => handleBoxUpgrade("MECHANICS")}
                      disabled={
                        !canAffordMechanics ||
                        loadingBoxCategory === "MECHANICS" ||
                        currentMechanicsLevel >= MAX_MECHANICS_LEVEL
                      }
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-motorsport-red px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-motorsport-red/20 transition hover:bg-motorsport-red/90 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Plus className="h-4 w-4" />
                      <span>
                        {loadingBoxCategory === "MECHANICS"
                          ? "Processando..."
                          : currentMechanicsLevel >= MAX_MECHANICS_LEVEL
                          ? "Nível Máximo"
                          : `Investir em Mecânicos`}
                      </span>
                    </button>
                  ) : (
                    <span className="text-xs text-slate-500 italic">
                      Somente o proprietário pode investir.
                    </span>
                  )}
                </div>

                {canInvest && !canAffordMechanics && currentMechanicsLevel < MAX_MECHANICS_LEVEL && (
                  <p className="mt-2 text-[11px] text-red-400">
                    Orçamento insuficiente no caixa da escuderia para este investimento.
                  </p>
                )}
              </div>
            </div>

            {/* CARD 2: EVOLUÇÃO DA ESTRUTURA GERAL DA EQUIPE */}
            <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-4 border-b border-motorsport-border pb-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/10 border border-sky-500/30 text-sky-400">
                      <Building2 className="h-6 w-6" />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                        Capacidade Técnica & Operacional
                      </span>
                      <h3 className="font-display text-lg font-bold uppercase text-white">
                        Estrutura da Escuderia
                      </h3>
                    </div>
                  </div>

                  <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-3.5 py-1.5 text-center">
                    <div className="text-[9px] uppercase text-slate-400">Nível</div>
                    <div className="font-display text-xl font-black text-sky-400">
                      {currentTeamLevel}/{MAX_TEAM_LEVEL}
                    </div>
                  </div>
                </div>

                {/* Barra de Progresso de Nível */}
                <div className="my-4 space-y-1.5">
                  <div className="flex justify-between text-xs font-bold text-slate-300">
                    <span>Nível Operacional da Fábrica & Pit Wall</span>
                    <span className="font-mono text-sky-400">
                      {currentTeamLevel >= MAX_TEAM_LEVEL
                        ? "Nível Máximo"
                        : `Nível ${currentTeamLevel} de ${MAX_TEAM_LEVEL}`}
                    </span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-[#08090E] border border-motorsport-border">
                    <div
                      className="h-full bg-gradient-to-r from-sky-500 to-indigo-400 transition-all duration-500"
                      style={{
                        width: `${(currentTeamLevel / MAX_TEAM_LEVEL) * 100}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Destaque Obrigatório: Marco do Nível 5 */}
                <div
                  className={`rounded-xl border p-3.5 mb-4 transition flex items-center justify-between gap-3 ${
                    hasUnlockedLapTime
                      ? "border-emerald-500/40 bg-emerald-950/20 text-emerald-200"
                      : "border-amber-500/40 bg-amber-950/20 text-amber-200"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {hasUnlockedLapTime ? (
                      <Unlock className="h-5 w-5 shrink-0 text-emerald-400" />
                    ) : (
                      <Lock className="h-5 w-5 shrink-0 text-amber-400" />
                    )}
                    <div className="text-xs">
                      <div className="font-bold uppercase tracking-wider">
                        {hasUnlockedLapTime
                          ? "Central de Engenharia Estratégica: ATIVA"
                          : "Central de Engenharia Estratégica: BLOQUEADA"}
                      </div>
                      <div className="text-[11px] opacity-90">
                        {hasUnlockedLapTime
                          ? "Estimativa de Tempo Médio de Volta liberada nas recomendações de pneus."
                          : "Alcance o Nível 5 de Equipe para desbloquear a estimativa de tempo médio por volta."}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-black uppercase ${
                      hasUnlockedLapTime
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                        : "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                    }`}
                  >
                    {hasUnlockedLapTime ? "Desbloqueado" : "Requer Nv. 5"}
                  </span>
                </div>

                {/* Status Atual */}
                <div className="rounded-xl border border-motorsport-border/60 bg-[#0B0E17] p-4 space-y-2 mb-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white uppercase">
                      {currentTeamConfig.title}
                    </span>
                    <span className="rounded-md bg-sky-500/20 px-2 py-0.5 text-[10px] font-mono font-bold text-sky-300 border border-sky-500/30">
                      Capacidade Nv. {currentTeamLevel}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">{currentTeamConfig.benefit}</p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {currentTeamConfig.unlockedFeatures.map((feat, i) => (
                      <span
                        key={i}
                        className="rounded-md bg-slate-800/80 px-2 py-0.5 text-[10px] font-mono text-slate-300 border border-slate-700"
                      >
                        ✓ {feat}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Próximo Nível */}
                {nextTeamConfig ? (
                  <div className="rounded-xl border border-sky-500/30 bg-sky-950/10 p-4 space-y-2 mb-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase text-sky-400 flex items-center gap-1.5">
                        <TrendingUp className="h-4 w-4" />
                        Próximo Nível ({nextTeamConfig.level}): {nextTeamConfig.title}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{nextTeamConfig.benefit}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {nextTeamConfig.unlockedFeatures.map((feat, i) => (
                        <span
                          key={i}
                          className="rounded-md bg-sky-950/40 px-2 py-0.5 text-[10px] font-mono text-sky-200 border border-sky-500/30"
                        >
                          + {feat}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-sky-500/30 bg-sky-950/15 p-4 text-center text-xs text-sky-300 font-bold mb-4">
                    Estrutura da equipe no nível máximo da categoria! (Centro de Excelência Técnica)
                  </div>
                )}
              </div>

              {/* Botão de Investimento na Estrutura */}
              <div className="border-t border-motorsport-border pt-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-xs">
                    <span className="text-slate-400">Investimento Necessário: </span>
                    {currentTeamLevel < MAX_TEAM_LEVEL ? (
                      <strong className="font-mono text-emerald-400 font-bold text-sm">
                        $ {teamUpgradeCost.toLocaleString("pt-BR")}
                      </strong>
                    ) : (
                      <span className="text-slate-500 italic">Evolução Completa</span>
                    )}
                  </div>

                  {canInvest ? (
                    <button
                      type="button"
                      onClick={() => handleBoxUpgrade("TEAM_STRUCTURE")}
                      disabled={
                        !canAffordTeam ||
                        loadingBoxCategory === "TEAM_STRUCTURE" ||
                        currentTeamLevel >= MAX_TEAM_LEVEL
                      }
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-motorsport-red px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-motorsport-red/20 transition hover:bg-motorsport-red/90 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Plus className="h-4 w-4" />
                      <span>
                        {loadingBoxCategory === "TEAM_STRUCTURE"
                          ? "Processando..."
                          : currentTeamLevel >= MAX_TEAM_LEVEL
                          ? "Nível Máximo"
                          : `Evoluir Estrutura`}
                      </span>
                    </button>
                  ) : (
                    <span className="text-xs text-slate-500 italic">
                      Somente o proprietário pode investir.
                    </span>
                  )}
                </div>

                {canInvest && !canAffordTeam && currentTeamLevel < MAX_TEAM_LEVEL && (
                  <p className="mt-2 text-[11px] text-red-400">
                    Orçamento insuficiente no caixa da escuderia para este investimento.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* CARD 3: HISTÓRICO DE INVESTIMENTOS DOS BOXES */}
          <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="h-5 w-5 text-amber-400" />
                <h2 className="font-display text-base font-bold uppercase text-white">
                  Histórico de Investimentos dos Boxes & Estrutura
                </h2>
              </div>
              <span className="text-xs text-slate-400 font-mono">
                {localBoxInvestments.length} registro(s)
              </span>
            </div>

            {localBoxInvestments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-motorsport-border p-8 text-center text-xs text-slate-400">
                Nenhum investimento nos boxes ou na estrutura da equipe realizado ainda.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {localBoxInvestments.map((inv) => {
                  const isMech = inv.category === "MECHANICS";
                  return (
                    <div
                      key={inv.id}
                      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-motorsport-border bg-[#0B0E17] p-4 text-xs"
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                            isMech
                              ? "bg-amber-500/10 border-amber-500/30 text-amber-400"
                              : "bg-sky-500/10 border-sky-500/30 text-sky-400"
                          }`}
                        >
                          {isMech ? (
                            <Timer className="h-4 w-4" />
                          ) : (
                            <Building2 className="h-4 w-4" />
                          )}
                        </div>
                        <div>
                          <div className="font-bold text-white flex items-center gap-2">
                            <span>{isMech ? "Equipe de Mecânicos" : "Estrutura da Escuderia"}</span>
                            <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-mono text-slate-300">
                              Nv. {inv.previousLevel} → Nv. {inv.newLevel}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-300 mt-0.5">{inv.benefit}</p>
                          <span className="text-[10px] text-slate-500 font-mono">
                            {new Date(inv.createdAt).toLocaleString("pt-BR")}
                          </span>
                        </div>
                      </div>

                      <div className="font-mono font-bold text-amber-400 shrink-0 self-end sm:self-center text-sm">
                        -$ {inv.cost.toLocaleString("pt-BR")}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
