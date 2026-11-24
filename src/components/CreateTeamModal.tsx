"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { invalidatePersistentCache } from "@/lib/persistent-cache";
import { F1CarVisualizer } from "@/components/F1CarVisualizer";
import {
  AERO_ACCENT_OPTIONS,
  CarVisualConfig,
  CHASSIS_STYLES,
  DEFAULT_CAR_VISUAL,
  FONT_COLOR_OPTIONS,
  LIVERY_PATTERNS,
  TIRE_STRIPE_OPTIONS,
  WHEEL_COLOR_OPTIONS,
} from "@/lib/car-visuals";
import { PlusCircle, X, Shield, CheckCircle2 } from "lucide-react";

interface CreateTeamModalProps {
  openSlots: number;
  teamCreationCost: number;
  canCreate: boolean;
  hasOwnedTeam?: boolean;
  isResubmission?: boolean;
  hasDriverProfile: boolean;
  reasonIfBlocked?: string;
}

export function CreateTeamModal({
  openSlots,
  teamCreationCost,
  canCreate,
  hasOwnedTeam = false,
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
  const [carVisual, setCarVisual] = useState<CarVisualConfig>({
    ...DEFAULT_CAR_VISUAL,
  });
  const [joinAsDriver, setJoinAsDriver] = useState(hasDriverProfile);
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
          carVisual,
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

  if (hasOwnedTeam) {
    return null;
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
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/85 p-3 sm:p-6 backdrop-blur-sm">
          <div className="my-auto max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-motorsport-border bg-motorsport-surface p-5 sm:p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-motorsport-border pb-3">
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-motorsport-red" />
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  Solicitar Criação de Escuderia & Escolha do Chassi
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

                {/* Preview Ao Vivo do Monoposto */}
                <F1CarVisualizer
                  primaryColor={primaryColor}
                  secondaryColor={secondaryColor}
                  shortName={shortName || "DM"}
                  modelName={carModelName || `${shortName || "DM"}-26`}
                  carNumber={1}
                  config={carVisual}
                />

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

                {/* Escolha dos 4 Estilos de Chassi */}
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase text-white">
                    Escolha do Chassi (Estilo Visual do Monoposto)
                  </label>
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    {CHASSIS_STYLES.map((st) => {
                      const active = carVisual.chassisStyle === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() =>
                            setCarVisual((prev) => ({
                              ...prev,
                              chassisStyle: st.id,
                            }))
                          }
                          className={`rounded-xl border p-2.5 text-left transition ${
                            active
                              ? "border-motorsport-red bg-motorsport-red/15 shadow"
                              : "border-motorsport-border bg-[#08090E] hover:border-slate-600"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-display text-xs font-black uppercase text-white">
                              {st.name}
                            </span>
                            {active && (
                              <span className="rounded bg-motorsport-red px-1.5 py-0.5 text-[8px] font-bold uppercase text-white">
                                Selecionado
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] text-amber-400">
                            {st.eraTag}
                          </div>
                          <div className="mt-1 text-[10px] leading-snug text-slate-400">
                            {st.shortDesc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Personalização Individual da Pintura, Rodas, Pneus e Cores */}
                <div className="grid gap-3 rounded-xl border border-motorsport-border bg-[#08090E] p-3.5 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                      Identificação do Chassi
                    </label>
                    <input
                      type="text"
                      required
                      value={carModelName}
                      onChange={(e) => setCarModelName(e.target.value)}
                      placeholder="Ex: IMP-26 Hybrid"
                      className="w-full rounded-lg border border-motorsport-border bg-motorsport-surface px-3 py-1.5 font-mono text-xs text-white focus:border-motorsport-red focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                      Padrão de Pintura
                    </label>
                    <select
                      value={carVisual.liveryPattern}
                      onChange={(e) =>
                        setCarVisual((prev) => ({
                          ...prev,
                          liveryPattern: e.target
                            .value as CarVisualConfig["liveryPattern"],
                        }))
                      }
                      className="w-full rounded-lg border border-motorsport-border bg-motorsport-surface px-2.5 py-1.5 text-xs text-white focus:border-motorsport-red focus:outline-none"
                    >
                      {LIVERY_PATTERNS.map((pat) => (
                        <option key={pat.id} value={pat.id}>
                          {pat.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                      Rodas & Asas
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={carVisual.wheelColor}
                        onChange={(e) =>
                          setCarVisual((prev) => ({
                            ...prev,
                            wheelColor: e.target
                              .value as CarVisualConfig["wheelColor"],
                          }))
                        }
                        className="rounded-lg border border-motorsport-border bg-motorsport-surface px-2 py-1.5 text-[11px] text-white"
                      >
                        {WHEEL_COLOR_OPTIONS.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={carVisual.aeroAccent}
                        onChange={(e) =>
                          setCarVisual((prev) => ({
                            ...prev,
                            aeroAccent: e.target
                              .value as CarVisualConfig["aeroAccent"],
                          }))
                        }
                        className="rounded-lg border border-motorsport-border bg-motorsport-surface px-2 py-1.5 text-[11px] text-white"
                      >
                        {AERO_ACCENT_OPTIONS.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                      Cor Principal & Secundária
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={primaryColor}
                        onChange={(e) => setPrimaryColor(e.target.value)}
                        className="h-8 w-10 cursor-pointer rounded border border-motorsport-border bg-transparent"
                      />
                      <input
                        type="color"
                        value={secondaryColor}
                        onChange={(e) => setSecondaryColor(e.target.value)}
                        className="h-8 w-10 cursor-pointer rounded border border-motorsport-border bg-transparent"
                      />
                      <span className="font-mono text-[10px] text-slate-400">
                        {primaryColor} / {secondaryColor}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                      Faixa dos Pneus
                    </label>
                    <div className="flex items-center gap-1.5 pt-1">
                      {TIRE_STRIPE_OPTIONS.map((t) => (
                        <button
                          key={t.color}
                          type="button"
                          title={t.label}
                          onClick={() =>
                            setCarVisual((prev) => ({
                              ...prev,
                              tireStripeColor: t.color,
                            }))
                          }
                          className={`h-5 w-5 rounded-full border ${
                            carVisual.tireStripeColor === t.color
                              ? "scale-110 border-white ring-2 ring-white/40"
                              : "border-black/40 opacity-75"
                          }`}
                          style={{ backgroundColor: t.color }}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                      Cor das Fontes / Letras
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {FONT_COLOR_OPTIONS.map((opt) => {
                        const active = carVisual.fontColor === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setCarVisual((prev) => ({
                                ...prev,
                                fontColor: opt.id,
                              }))
                            }
                            className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-bold uppercase transition ${
                              active
                                ? "border-amber-400 bg-amber-500/20 text-amber-300"
                                : "border-motorsport-border bg-motorsport-surface text-slate-300 hover:border-slate-600"
                            }`}
                          >
                            <span
                              className="h-3 w-3 rounded-full border border-slate-500"
                              style={{ backgroundColor: opt.hex }}
                            />
                            <span>
                              {opt.id === "WHITE" ? "Branco" : "Preto"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                      Marca Lateral (Opcional)
                    </label>
                    <input
                      type="text"
                      maxLength={14}
                      value={carVisual.customDecalText || ""}
                      onChange={(e) =>
                        setCarVisual((prev) => ({
                          ...prev,
                          customDecalText: e.target.value,
                        }))
                      }
                      placeholder="Ex: PETRONAS / ORACLE"
                      className="w-full rounded-lg border border-motorsport-border bg-motorsport-surface px-2.5 py-1.5 font-mono text-xs uppercase text-white focus:border-motorsport-red focus:outline-none"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2.5 rounded-lg border border-motorsport-border bg-[#08090E] p-3 text-xs text-slate-200">
                  <input
                    type="checkbox"
                    checked={joinAsDriver && hasDriverProfile}
                    disabled={!hasDriverProfile}
                    onChange={(e) => setJoinAsDriver(e.target.checked)}
                    className="mt-0.5 rounded border-slate-600"
                  />
                  <div>
                    <span className="font-semibold text-white">
                      Ocupar a 1ª vaga de Piloto Titular na escuderia
                    </span>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {hasDriverProfile
                        ? "Marque apenas se você mesmo for pilotar na equipe. Se você for atuar apenas como Chefe de Escuderia, desmarque para contratar pilotos."
                        : "Você não possui perfil de piloto cadastrado nesta conta. A escuderia será criada sob seu comando apenas como Chefe de Escuderia (você contratará pilotos para as vagas)."}
                    </p>
                  </div>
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
