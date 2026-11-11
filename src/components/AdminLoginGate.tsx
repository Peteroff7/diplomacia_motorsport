"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, ShieldAlert, KeyRound } from "lucide-react";

export function AdminLoginGate() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ADMIN_LOGIN",
          email,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Credenciais inválidas.");
      } else {
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto my-12 max-w-md rounded-2xl border border-motorsport-border bg-motorsport-surface p-8 shadow-2xl">
      <div className="mb-6 flex flex-col items-center text-center">
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-motorsport-red/20 border border-motorsport-red/40 text-motorsport-red">
          <Lock className="h-7 w-7" />
        </div>
        <span className="text-[11px] font-bold uppercase tracking-widest text-amber-400">
          Acesso Restrito • FIA Diplomacia
        </span>
        <h1 className="mt-1 font-display text-xl font-black uppercase text-white">
          Login do Painel Administrativo
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          Insira as credenciais oficiais da administração para acessar a direção
          de prova, aprovação de escuderias e auditoria.
        </p>
      </div>

      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
          <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleLogin} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase text-slate-300">
            E-mail Administrativo
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Digite o e-mail administrativo"
            className="w-full rounded-xl border border-motorsport-border bg-[#08090E] px-3.5 py-2.5 text-sm text-white focus:border-motorsport-red focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold uppercase text-slate-300">
            Senha
          </label>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••••"
            className="w-full rounded-xl border border-motorsport-border bg-[#08090E] px-3.5 py-2.5 text-sm text-white focus:border-motorsport-red focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-motorsport-red py-3 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-red-950/60 transition hover:bg-red-700 disabled:opacity-50"
        >
          <KeyRound className="h-4 w-4" />
          <span>{loading ? "Validando..." : "Autenticar Administração"}</span>
        </button>
      </form>
    </div>
  );
}

