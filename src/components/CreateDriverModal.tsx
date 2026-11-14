"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { invalidatePersistentCache } from "@/lib/persistent-cache";
import { UserPlus, X } from "lucide-react";

interface CreateDriverModalProps {
  canRegister: boolean;
  defaultName?: string;
  defaultLogin?: string;
  hasOwnedTeam?: boolean;
  isLoggedIn?: boolean;
}

export function CreateDriverModal({
  canRegister,
  defaultName = "",
  defaultLogin = "",
  hasOwnedTeam = false,
  isLoggedIn = false,
}: CreateDriverModalProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(defaultName);
  const [login, setLogin] = useState(defaultLogin);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [number, setNumber] = useState("25");
  const [nationality, setNationality] = useState("BR");
  const [joinOwnedTeam, setJoinOwnedTeam] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/drivers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          login,
          password,
          code,
          number: Number(number),
          nationality,
          joinOwnedTeam,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao inscrever piloto.");
      } else {
        setOpen(false);
        await invalidatePersistentCache();
        router.push(`/drivers/${data.driver.id}`);
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  if (!canRegister) {
    return null;
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-xl bg-motorsport-red px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-red-950/50 transition hover:bg-red-700"
      >
        <UserPlus className="h-4 w-4" />
        <span>Inscrever-se como Piloto (OVR 60)</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Inscrição Oficial de Piloto
              </h3>
              <button
                onClick={() => setOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {!canRegister && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
                  O jogador ativo já possui piloto. Ao preencher um novo login e
                  senha abaixo, uma nova conta de piloto será criada automaticamente.
                </div>
              )}

              {error && (
                <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
                  {error}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-300">
                  Nome de Pista do Piloto
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Rubens Barrichello-Diplomata"
                  className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-sm text-white focus:border-motorsport-red focus:outline-none"
                />
              </div>

              {isLoggedIn ? (
                <div className="rounded-lg border border-slate-700/60 bg-[#08090E] p-3 text-xs text-slate-300 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] uppercase text-slate-400 block font-mono">
                      Conta Conectada
                    </span>
                    <strong className="text-white">{defaultName || "Você"}</strong>{" "}
                    <span className="font-mono text-slate-400">({defaultLogin})</span>
                  </div>
                  <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-400">
                    Perfil Oficial Vinculado
                  </span>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-slate-300">
                      Criar Login
                    </label>
                    <input
                      type="text"
                      required
                      value={login}
                      onChange={(e) => setLogin(e.target.value)}
                      placeholder="Ex: rubinho_f1"
                      className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-sm text-white focus:border-motorsport-red focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-slate-300">
                      Criar Senha
                    </label>
                    <input
                      type="password"
                      required
                      minLength={4}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 4 caracteres"
                      className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-sm text-white focus:border-motorsport-red focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-300">
                    Sigla (3 Letras)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={3}
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="BAR"
                    className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 font-mono text-sm uppercase text-white focus:border-motorsport-red focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-300">
                    Número (1–99)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={99}
                    value={number}
                    onChange={(e) => setNumber(e.target.value)}
                    className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 font-mono text-sm text-white focus:border-motorsport-red focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-300">
                    País (ISO)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={2}
                    value={nationality}
                    onChange={(e) =>
                      setNationality(e.target.value.toUpperCase())
                    }
                    className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 font-mono text-sm uppercase text-white focus:border-motorsport-red focus:outline-none"
                  />
                </div>
              </div>

              {hasOwnedTeam && canRegister && (
                <label className="flex items-center gap-2 rounded-lg border border-motorsport-border bg-[#08090E] p-3 text-xs text-slate-200">
                  <input
                    type="checkbox"
                    checked={joinOwnedTeam}
                    onChange={(e) => setJoinOwnedTeam(e.target.checked)}
                  />
                  <span>Assumir vaga titular na minha escuderia aprovada</span>
                </label>
              )}

              <div className="rounded-lg bg-slate-900/80 p-3 text-[11px] text-slate-400">
                Regra 4.2: Pilotos novos começam com atributos modestos e{" "}
                <strong className="text-white">Overall 60</strong> (60 em
                Velocidade, Controle, Consistência, Ultrapassagem, Defesa e
                Gestão de Pneus).
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg border border-motorsport-border px-4 py-2 text-xs font-semibold text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-lg bg-motorsport-red px-4 py-2 text-xs font-bold uppercase text-white hover:bg-red-700"
                >
                  {loading ? "Emitindo Superlicença..." : "Confirmar Inscrição"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
