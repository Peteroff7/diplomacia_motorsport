"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { getCarUpgradeCost } from "@/engine/progression";
import { F1CarVisualizer } from "@/components/F1CarVisualizer";
import { TeamCarCustomizerModal } from "@/components/TeamCarCustomizerModal";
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
}

export function GarageClient({
  team,
  car,
  maxDevPointsPerTeam,
  teamDrivers,
  freeDrivers,
  developments,
}: GarageClientProps) {
  const router = useRouter();
  const [loadingAttr, setLoadingAttr] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  async function handleUpgrade(
    attribute: "aerodynamics" | "engine" | "tires" | "chassis"
  ) {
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

  async function handleDriverContract(
    action: "HIRE_DRIVER" | "RELEASE_DRIVER" | "INVITE_DRIVER",
    driverId: string
  ) {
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

  async function handleDeleteTeam() {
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
      {/* Cabeçalho da Garagem */}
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
              Centro de Engenharia & Desenvolvimento Tecnológico (Seção 5)
            </span>
            <h1 className="font-display text-2xl font-black uppercase text-white">
              Garagem Oficial — {team.name} ({car.modelName})
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              Invista o orçamento da escuderia para evoluir os 4 atributos
              técnicos do carro dentro do limite regulamentar da temporada.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:gap-3">
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-2.5 py-2 sm:px-4 sm:py-2.5 text-center">
              <div className="text-[9px] sm:text-[10px] uppercase text-slate-400">
                Orçamento
              </div>
              <div className="font-mono text-xs sm:text-base font-bold text-emerald-400 truncate">
                $ {team.budget.toLocaleString("pt-BR")}
              </div>
            </div>
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-2.5 py-2 sm:px-4 sm:py-2.5 text-center">
              <div className="text-[9px] sm:text-[10px] uppercase text-slate-400">
                Teto P&D
              </div>
              <div className="font-mono text-xs sm:text-base font-bold text-amber-400">
                {car.seasonDevPoints}/{maxDevPointsPerTeam} pts
              </div>
            </div>
            <div className="rounded-xl border border-motorsport-border bg-[#08090E] px-2.5 py-2 sm:px-4 sm:py-2.5 text-center">
              <div className="text-[9px] sm:text-[10px] uppercase text-slate-400">
                Overall
              </div>
              <div className="font-display text-base sm:text-xl font-black text-white">
                {car.overall}
              </div>
            </div>
          </div>
        </div>

        {/* Visualizador de Estúdio do Monoposto + Escolha do Chassi */}
        <div className="mt-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Visual do Monoposto & Identidade da Equipe
            </span>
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

      {/* Painel de P&D dos 4 Atributos Técnicos */}
      <div className="grid gap-5 md:grid-cols-2">
        {attributesConfig.map((item) => {
          const cost = getCarUpgradeCost(item.value);
          const canAfford =
            team.budget >= cost &&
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
              </div>
            </div>
          );
        })}
      </div>

      {/* Gestão de Pilotos Titulares e Contratação da 2ª Vaga (Seção 2.2) */}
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
                <button
                  onClick={() => handleDriverContract("RELEASE_DRIVER", d.id)}
                  disabled={loadingAttr === d.id}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20"
                >
                  <UserMinus className="h-3.5 w-3.5" />
                  <span>Liberar Vaga</span>
                </button>
              </div>
            ))}

            {teamDrivers.length < 2 && (
              <div className="rounded-xl border border-dashed border-amber-500/40 bg-amber-500/5 p-4 text-xs text-amber-200">
                Sua escuderia possui {2 - teamDrivers.length} vaga(s) titular(es)
                aberta(s). Contrate um piloto disponível abaixo para pontuar com
                os dois carros no Campeonato de Construtores!
              </div>
            )}
          </div>

          {freeDrivers.length > 0 && teamDrivers.length < 2 && (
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
                        onClick={() =>
                          handleDriverContract("INVITE_DRIVER", fd.id)
                        }
                        disabled={loadingAttr === fd.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 font-bold text-amber-300 hover:bg-amber-500/25"
                        title="Enviar convite formal com notificação para o piloto aceitar"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>Convidar</span>
                      </button>
                      <button
                        onClick={() =>
                          handleDriverContract("HIRE_DRIVER", fd.id)
                        }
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
            <div className="space-y-2.5">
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
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-red-500/30 bg-red-950/10 p-6 sm:flex-row sm:items-center">
        <div>
          <h3 className="font-display text-sm font-bold uppercase text-red-300">
            Encerrar Operações da Escuderia
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Apagar permanentemente a escuderia <strong>{team.name}</strong> do
            campeonato. Os pilotos titulares serão liberados como agentes
            livres.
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
    </div>
  );
}

