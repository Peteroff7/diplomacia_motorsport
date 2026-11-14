"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Trash2, X, Loader2, ShieldAlert } from "lucide-react";

interface DeleteAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  userName: string;
  userEmail: string;
  hasOwnedTeam?: boolean;
  teamName?: string;
  hasDriver?: boolean;
  driverName?: string;
}

export function DeleteAccountModal({
  isOpen,
  onClose,
  userName,
  userEmail,
  hasOwnedTeam = false,
  teamName,
  hasDriver = false,
  driverName,
}: DeleteAccountModalProps) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  if (!isOpen) return null;

  async function handleDeleteAccount(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "DELETE_ACCOUNT",
          password,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao excluir conta.");
        setLoading(false);
      } else {
        // Redireciona e recarrega a aplicação limpa
        window.location.href = "/";
      }
    } catch {
      setError("Erro de rede ao processar exclusão da conta.");
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-red-500/40 bg-[#0E111A] p-6 shadow-2xl">
        {/* Cabeçalho */}
        <div className="mb-4 flex items-center justify-between border-b border-motorsport-border/80 pb-3">
          <div className="flex items-center gap-2.5 text-red-400">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-500/10 border border-red-500/30">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <h3 className="font-display text-base font-bold uppercase text-white">
              Excluir Minha Conta
            </h3>
          </div>
          <button
            onClick={onClose}
            disabled={loading}
            className="text-slate-400 hover:text-white transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mensagem de Atenção */}
        <div className="mb-4 rounded-xl border border-red-500/30 bg-red-950/20 p-3.5 text-xs text-slate-300 space-y-2">
          <p className="font-semibold text-red-300 flex items-center gap-1.5">
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
            <span>Esta ação é permanente e irreversível!</span>
          </p>
          <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-400">
            <li>
              Sua conta <strong>{userName}</strong> ({userEmail}) será apagada.
            </li>
            {hasDriver && (
              <li>
                Seu perfil de piloto oficial{" "}
                {driverName ? (
                  <strong className="text-white">({driverName})</strong>
                ) : (
                  ""
                )}{" "}
                será desvinculado e seu cockpit liberado.
              </li>
            )}
            {hasOwnedTeam && (
              <li>
                Sua escuderia{" "}
                {teamName ? (
                  <strong className="text-white">({teamName})</strong>
                ) : (
                  ""
                )}{" "}
                será encerrada e os pilotos serão liberados como agentes livres.
              </li>
            )}
            <li>Você será desconectado de todas as sessões ativas.</li>
          </ul>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-red-500/50 bg-red-500/10 p-3 text-xs text-red-300">
            {error}
          </div>
        )}

        {/* Formulário de Confirmação */}
        <form onSubmit={handleDeleteAccount} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-300">
              Digite sua senha para confirmar
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Sua senha atual"
              className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-sm text-white focus:border-red-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-motorsport-border/80">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="rounded-lg border border-slate-700 bg-slate-800/60 px-4 py-2 text-xs font-bold uppercase text-slate-300 hover:bg-slate-800 hover:text-white transition disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading || !password}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-600 bg-red-600 px-4 py-2 text-xs font-bold uppercase text-white hover:bg-red-700 transition disabled:opacity-50 shadow-md shadow-red-950/50"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              <span>{loading ? "Excluindo..." : "Excluir Definitivamente"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

