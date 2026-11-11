"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { invalidatePersistentCache } from "@/lib/persistent-cache";
import { PlusCircle, X, Shield, CheckCircle2 } from "lucide-react";

interface CreateTeamModalProps {
  openSlots: number;
  teamCreationCost: number;
  canCreate: boolean;
  isResubmission?: boolean;
  hasDriverProfile: boolean;
  reasonIfBlocked?: string;
}

export function CreateTeamModal({
  openSlots,
  teamCreationCost,
  canCreate,
  isResubmission = false,
  hasDriverProfile,
  reasonIfBlocked,
}: CreateTeamModalProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [carModelName, setCarModelName] = useState("");
  const [primaryColor, setPrimaryColor] = useState("#E10600");
  const [secondaryColor, setSecondaryColor] = useState("#FACC15");
  const [joinAsDriver, setJoinAsDriver] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [submittedSuccess, setSubmittedSuccess] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmittedSuccess("");
    setLoading(true);
    try {
      const res = await fetch("/api/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          shortName,
          carModelName,
          primaryColor,
          secondaryColor,
          joinAsDriver,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao solicitar escuderia.");
      } else {
        setSubmittedSuccess(
          data.message ||
            "Solicitação enviada com sucesso! Aguarde a análise da administração."
        );
        await invalidatePersistentCache();
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        onClick={() => {
          setSubmittedSuccess("");
          setError("");
          setOpen(true);
        }}
        className="inline-flex items-center gap-2 rounded-xl bg-motorsport-red px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-red-950/50 transition hover:bg-red-700"
      >
        <PlusCircle className="h-4 w-4" />
        <span>
          {isResubmission
            ? "Reenviar Solicitação de Escuderia"
            : `Solicitar Criação de Escuderia (${openSlots} Vagas)`}
        </span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-motorsport-red" />
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  Solicitar Criação de Escuderia
                </h3>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {submittedSuccess ? (
              <div className="space-y-4">
                <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs text-emerald-200">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                  <div>
                    <div className="font-bold uppercase text-emerald-300">
                      Solicitação Registrada — Status: Pendente
                    </div>
                    <p className="mt-1 leading-relaxed">{submittedSuccess}</p>
                    <p className="mt-2 text-slate-300">
                      1. A administração analisará os dados da sua equipe.
                      <br />
                      2. Após autorizada, o estado mudará para{" "}
                      <strong>Aguardando pagamento</strong> ($
                      {teamCreationCost.toLocaleString("pt-BR")} no jogo
                      Diplomacia).
                      <br />
                      3. Confirmado o pagamento manual pela administração, a
                      escuderia será oficialmente liberada no grid.
                    </p>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    onClick={() => setOpen(false)}
                    className="rounded-lg bg-motorsport-red px-4 py-2 text-xs font-bold uppercase text-white"
                  >
                    Entendido
                  </button>
                </div>
              </div>
            ) : !canCreate ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
                  {reasonIfBlocked ||
                    "Você já possui uma solicitação/escuderia ativa ou não há vagas abertas no grid."}
                </div>
                <div className="flex justify-end">
                  <button
                    onClick={() => setOpen(false)}
                    className="rounded-lg border border-motorsport-border px-4 py-2 text-xs font-semibold text-white"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
                    {error}
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold uppercase text-slate-300">
                      Nome Oficial da Escuderia
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ex: Scuderia Imperium"
                      className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-sm text-white focus:border-motorsport-red focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-slate-300">
                      Sigla (3 Letras)
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={3}
                      value={shortName}
                      onChange={(e) =>
                        setShortName(e.target.value.toUpperCase())
                      }
                      placeholder="IMP"
                      className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 font-mono text-sm uppercase text-white focus:border-motorsport-red focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-300">
                    Identificação do Carro (Chassi/Modelo)
                  </label>
                  <input
                    type="text"
                    required
                    value={carModelName}
                    onChange={(e) => setCarModelName(e.target.value)}
                    placeholder="Ex: IMP-26 Hybrid"
                    className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 font-mono text-sm text-white focus:border-motorsport-red focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-slate-300">
                      Cor Institucional Principal
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={primaryColor}
                        onChange={(e) => setPrimaryColor(e.target.value)}
                        className="h-9 w-12 cursor-pointer rounded border border-motorsport-border bg-transparent"
                      />
                      <span className="font-mono text-xs text-slate-300">
                        {primaryColor}
                      </span>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-slate-300">
                      Cor Institucional Secundária
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={secondaryColor}
                        onChange={(e) => setSecondaryColor(e.target.value)}
                        className="h-9 w-12 cursor-pointer rounded border border-motorsport-border bg-transparent"
                      />
                      <span className="font-mono text-xs text-slate-300">
                        {secondaryColor}
                      </span>
                    </div>
                  </div>
                </div>

                <label className="flex items-center gap-2 rounded-lg border border-motorsport-border bg-[#08090E] p-3 text-xs text-slate-200">
                  <input
                    type="checkbox"
                    checked={joinAsDriver}
                    onChange={(e) => setJoinAsDriver(e.target.checked)}
                    className="rounded border-slate-600"
                  />
                  <span>
                    Ocupar a 1ª vaga de Piloto Titular na escuderia quando
                    aprovada{" "}
                    {!hasDriverProfile &&
                      "(cadastre seu perfil de piloto na aba Pilotos)"}
                  </span>
                </label>

                <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-3 text-[11px] text-slate-300 space-y-1">
                  <div>
                    Taxa Oficial de Fundação (Pagamento manual no Diplomacia):{" "}
                    <strong className="font-mono text-amber-300">
                      $ {teamCreationCost.toLocaleString("pt-BR")}
                    </strong>
                  </div>
                  <div className="text-slate-400">
                    Fluxo: 1. Solicitação Pendente → 2. Autorização Admin
                    (Aguardando pagamento) → 3. Confirmação de Pagamento → 4.
                    Escuderia Aprovada e liberada no grid.
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-lg border border-motorsport-border px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="rounded-lg bg-motorsport-red px-5 py-2 text-xs font-bold uppercase text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    {loading ? "Enviando..." : "Enviar Solicitação"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
