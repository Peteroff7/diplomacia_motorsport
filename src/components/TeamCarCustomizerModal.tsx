"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { invalidatePersistentCache } from "@/lib/persistent-cache";
import { F1CarVisualizer } from "@/components/F1CarVisualizer";
import {
  AERO_ACCENT_OPTIONS,
  CarVisualConfig,
  CHASSIS_STYLES,
  FONT_COLOR_OPTIONS,
  LIVERY_PATTERNS,
  parseCarVisualConfig,
  TIRE_STRIPE_OPTIONS,
  WHEEL_COLOR_OPTIONS,
} from "@/lib/car-visuals";
import {
  Sparkles,
  CheckCircle2,
  X,
  Palette,
  Settings2,
} from "lucide-react";

interface TeamCarCustomizerModalProps {
  teamId: string;
  teamName: string;
  shortName: string;
  initialPrimaryColor: string;
  initialSecondaryColor: string;
  initialModelName: string;
  initialLogoUrl?: string | null;
  carNumber?: number | string;
  buttonLabel?: string;
  buttonVariant?: "primary" | "outline";
}

export function TeamCarCustomizerModal({
  teamId,
  teamName,
  shortName,
  initialPrimaryColor,
  initialSecondaryColor,
  initialModelName,
  initialLogoUrl,
  carNumber = 1,
  buttonLabel = "Escolha do Chassi & Pintura",
  buttonVariant = "primary",
}: TeamCarCustomizerModalProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const initialVisual = parseCarVisualConfig(
    initialLogoUrl,
    initialPrimaryColor
  );

  const [primaryColor, setPrimaryColor] = useState(initialPrimaryColor);
  const [secondaryColor, setSecondaryColor] = useState(initialSecondaryColor);
  const [modelName, setModelName] = useState(initialModelName || `${shortName}-26`);
  const [visual, setVisual] = useState<CarVisualConfig>(initialVisual);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    setSaving(true);
    try {
      const res = await fetch("/api/teams", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_BRANDING",
          teamId,
          primaryColor,
          secondaryColor,
          modelName,
          carVisual: visual,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao salvar estilo do chassi.");
      } else {
        setSuccessMsg("Chassi e identidade visual atualizados com sucesso!");
        await invalidatePersistentCache();
        router.refresh();
        setTimeout(() => {
          setOpen(false);
          setSuccessMsg("");
        }, 900);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError("");
          setSuccessMsg("");
          setOpen(true);
        }}
        className={
          buttonVariant === "primary"
            ? "inline-flex items-center gap-2 rounded-xl bg-motorsport-red px-4 py-2 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-red-950/50 transition hover:bg-red-700"
            : "inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-amber-300 transition hover:bg-amber-500/25"
        }
      >
        <Sparkles className="h-3.5 w-3.5" />
        <span>{buttonLabel}</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/85 p-3 sm:p-6 backdrop-blur-md">
          <div className="my-auto max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-motorsport-border bg-motorsport-surface p-5 sm:p-7 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-motorsport-border pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
                  Estúdio Oficial de Design & Engenharia Visual
                </span>
                <h3 className="font-display text-lg sm:text-xl font-black uppercase text-white">
                  Escolha do Chassi & Identidade — {teamName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-5">
              {/* Preview Ao Vivo do Carro em Estúdio */}
              <F1CarVisualizer
                primaryColor={primaryColor}
                secondaryColor={secondaryColor}
                shortName={shortName}
                modelName={modelName}
                carNumber={carNumber}
                config={visual}
              />

              {error && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
                  {error}
                </div>
              )}

              {successMsg && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              {/* 1. Seleção dos 4 Estilos de Chassi */}
              <div>
                <label className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white">
                  <Settings2 className="h-4 w-4 text-motorsport-red" />
                  <span>1. Escolha a Geração / Estilo do Chassi</span>
                </label>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {CHASSIS_STYLES.map((style) => {
                    const selected = visual.chassisStyle === style.id;
                    return (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() =>
                          setVisual((prev) => ({
                            ...prev,
                            chassisStyle: style.id,
                          }))
                        }
                        className={`flex flex-col justify-between rounded-xl border p-3 text-left transition ${
                          selected
                            ? "border-motorsport-red bg-motorsport-red/15 shadow-lg shadow-red-950/30"
                            : "border-motorsport-border bg-[#08090E] hover:border-slate-600"
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-display text-sm font-black uppercase text-white">
                              {style.name}
                            </span>
                            {selected && (
                              <span className="rounded bg-motorsport-red px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                                Ativo
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] font-semibold text-amber-400">
                            {style.eraTag}
                          </div>
                          <p className="mt-1.5 text-[11px] leading-snug text-slate-300">
                            {style.shortDesc}
                          </p>
                        </div>
                        <div className="mt-2 border-t border-white/10 pt-1.5 font-mono text-[9px] text-slate-400">
                          {style.specs}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Padrão de Pintura (Livery) */}
              <div>
                <label className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white">
                  <Palette className="h-4 w-4 text-amber-400" />
                  <span>2. Padrão de Pintura da Carenagem (Livery)</span>
                </label>
                <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
                  {LIVERY_PATTERNS.map((pat) => {
                    const active = visual.liveryPattern === pat.id;
                    return (
                      <button
                        key={pat.id}
                        type="button"
                        onClick={() =>
                          setVisual((prev) => ({
                            ...prev,
                            liveryPattern: pat.id,
                          }))
                        }
                        className={`rounded-xl border p-2.5 text-left transition ${
                          active
                            ? "border-amber-400 bg-amber-500/15"
                            : "border-motorsport-border bg-[#08090E] hover:border-slate-600"
                        }`}
                      >
                        <div className="font-display text-xs font-bold uppercase text-white">
                          {pat.name}
                        </div>
                        <div className="mt-1 text-[10px] leading-snug text-slate-400">
                          {pat.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Cores, Rodas, Pneus, Asas e Inscrição Lateral */}
              <div className="grid gap-4 rounded-xl border border-motorsport-border bg-[#08090E] p-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-slate-300">
                    Cor Principal & Secundária
                  </label>
                  <div className="flex items-center gap-3">
                    <label className="flex flex-1 items-center gap-2 rounded-lg border border-motorsport-border bg-motorsport-surface px-2.5 py-1.5 text-xs">
                      <input
                        type="color"
                        value={primaryColor}
                        onChange={(e) => setPrimaryColor(e.target.value)}
                        className="h-6 w-8 cursor-pointer border-0 bg-transparent"
                      />
                      <span className="font-mono text-[11px] text-white">
                        {primaryColor}
                      </span>
                    </label>
                    <label className="flex flex-1 items-center gap-2 rounded-lg border border-motorsport-border bg-motorsport-surface px-2.5 py-1.5 text-xs">
                      <input
                        type="color"
                        value={secondaryColor}
                        onChange={(e) => setSecondaryColor(e.target.value)}
                        className="h-6 w-8 cursor-pointer border-0 bg-transparent"
                      />
                      <span className="font-mono text-[11px] text-white">
                        {secondaryColor}
                      </span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-slate-300">
                    Nome do Modelo / Chassi
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={22}
                    value={modelName}
                    onChange={(e) => setModelName(e.target.value)}
                    placeholder="Ex: IMP-26 Hybrid"
                    className="w-full rounded-lg border border-motorsport-border bg-motorsport-surface px-3 py-2 font-mono text-xs text-white focus:border-motorsport-red focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-slate-300">
                    Cor da Fonte / Letras (Preto ou Branco)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {FONT_COLOR_OPTIONS.map((opt) => {
                      const active = visual.fontColor === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setVisual((prev) => ({
                              ...prev,
                              fontColor: opt.id,
                            }))
                          }
                          className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold uppercase transition ${
                            active
                              ? "border-amber-400 bg-amber-500/20 text-amber-300"
                              : "border-motorsport-border bg-motorsport-surface text-slate-300 hover:border-slate-600"
                          }`}
                        >
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-slate-500"
                            style={{ backgroundColor: opt.hex }}
                          />
                          <span>{opt.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-slate-300">
                    Inscrição / Marca no Sidepod
                  </label>
                  <input
                    type="text"
                    maxLength={14}
                    value={visual.customDecalText || ""}
                    onChange={(e) =>
                      setVisual((prev) => ({
                        ...prev,
                        customDecalText: e.target.value,
                      }))
                    }
                    placeholder={`Padrão: ${shortName}`}
                    className="w-full rounded-lg border border-motorsport-border bg-motorsport-surface px-3 py-2 font-mono text-xs uppercase text-white focus:border-motorsport-red focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-slate-300">
                    Acabamento das Rodas
                  </label>
                  <select
                    value={visual.wheelColor}
                    onChange={(e) =>
                      setVisual((prev) => ({
                        ...prev,
                        wheelColor: e.target
                          .value as CarVisualConfig["wheelColor"],
                      }))
                    }
                    className="w-full rounded-lg border border-motorsport-border bg-motorsport-surface px-3 py-2 text-xs text-white focus:border-motorsport-red focus:outline-none"
                  >
                    {WHEEL_COLOR_OPTIONS.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-slate-300">
                    Acabamento das Asas Dianteira/Traseira
                  </label>
                  <select
                    value={visual.aeroAccent}
                    onChange={(e) =>
                      setVisual((prev) => ({
                        ...prev,
                        aeroAccent: e.target
                          .value as CarVisualConfig["aeroAccent"],
                      }))
                    }
                    className="w-full rounded-lg border border-motorsport-border bg-motorsport-surface px-3 py-2 text-xs text-white focus:border-motorsport-red focus:outline-none"
                  >
                    {AERO_ACCENT_OPTIONS.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-slate-300">
                    Faixa dos Pneus & Cor do Capacete
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="flex flex-1 items-center gap-1.5 rounded-lg border border-motorsport-border bg-motorsport-surface px-2.5 py-1.5">
                      {TIRE_STRIPE_OPTIONS.map((t) => (
                        <button
                          key={t.color}
                          type="button"
                          title={t.label}
                          onClick={() =>
                            setVisual((prev) => ({
                              ...prev,
                              tireStripeColor: t.color,
                            }))
                          }
                          className={`h-5 w-5 rounded-full border transition ${
                            visual.tireStripeColor === t.color
                              ? "scale-110 border-white ring-2 ring-white/40"
                              : "border-black/40 opacity-75 hover:opacity-100"
                          }`}
                          style={{ backgroundColor: t.color }}
                        />
                      ))}
                    </div>
                    <label
                      title="Cor do Capacete no Cockpit"
                      className="flex items-center gap-1.5 rounded-lg border border-motorsport-border bg-motorsport-surface px-2 py-1 text-[10px] text-slate-300"
                    >
                      <span>Capacete</span>
                      <input
                        type="color"
                        value={visual.helmetColor}
                        onChange={(e) =>
                          setVisual((prev) => ({
                            ...prev,
                            helmetColor: e.target.value,
                          }))
                        }
                        className="h-5 w-6 cursor-pointer border-0 bg-transparent"
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 border-t border-motorsport-border pt-3">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-xl border border-motorsport-border px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-motorsport-red px-5 py-2 text-xs font-bold uppercase text-white shadow-lg shadow-red-950/50 transition hover:bg-red-700 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {saving
                      ? "Salvando Chassi..."
                      : "Salvar Chassi & Identidade Visual"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

