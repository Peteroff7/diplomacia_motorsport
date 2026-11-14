"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  UserPlus,
  CheckCircle2,
  Loader2,
  Clock,
  ArrowRightLeft,
  Users,
  ShieldAlert,
} from "lucide-react";

export interface RequestJoinTeamButtonProps {
  teamId: string;
  teamName: string;
  hasOpenSeat: boolean;
  isAlreadyMember: boolean;
  hasDriverProfile: boolean;
  isLoggedIn?: boolean;
  isOwner?: boolean;
  currentTeamName?: string | null;
  hasPendingRequest?: boolean;
  compact?: boolean;
}

export function RequestJoinTeamButton({
  teamId,
  teamName,
  hasOpenSeat,
  isAlreadyMember,
  hasDriverProfile,
  isLoggedIn = true,
  isOwner = false,
  currentTeamName = null,
  hasPendingRequest = false,
  compact = false,
}: RequestJoinTeamButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pendingSent, setPendingSent] = useState(false);

  // 1. Mensagem de sucesso após envio
  if (message) {
    return (
      <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-950/40 px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-400">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>{message}</span>
      </div>
    );
  }

  // 2. Se o usuário for o proprietário desta escuderia
  if (isOwner) {
    return (
      <Link
        href="/garage"
        className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400 hover:text-white transition"
        title="Gerencie seus pilotos titulares e contratos na Garagem da escuderia"
      >
        <span>Sua Escuderia (Garagem)</span>
        <span>→</span>
      </Link>
    );
  }

  // 3. Se já for piloto titular oficial desta escuderia
  if (isAlreadyMember) {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-emerald-400 shadow-sm"
        title="Você é piloto titular oficial desta escuderia"
      >
        <CheckCircle2 className="h-3 w-3 shrink-0" />
        <span>Seu Cockpit</span>
      </span>
    );
  }

  // 4. Se já possui uma solicitação pendente enviada
  if (hasPendingRequest || pendingSent) {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 font-mono text-[10px] font-bold text-amber-300 shadow-sm"
        title="Sua solicitação de vaga foi enviada e está aguardando aprovação do dono da equipe"
      >
        <Clock className="h-3 w-3 animate-pulse shrink-0 text-amber-400" />
        <span>Solicitação Pendente</span>
      </span>
    );
  }

  // 5. Se as vagas titulares da escuderia já estiverem esgotadas (2/2)
  if (!hasOpenSeat) {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-md border border-slate-700/60 bg-slate-800/40 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-400"
        title="Esta equipe já possui a dupla de 2 pilotos titulares completa"
      >
        <Users className="h-3 w-3 shrink-0 text-slate-500" />
        <span>Vagas Esgotadas (2/2)</span>
      </span>
    );
  }

  // 6. Se o visitante não estiver logado
  if (!isLoggedIn) {
    return (
      <span
        className="font-mono text-[10px] text-slate-500"
        title="Acesse ou crie sua conta para solicitar vaga nesta escuderia"
      >
        Faça login para pedir vaga
      </span>
    );
  }

  // 7. Se o usuário estiver logado mas AINDA NÃO tiver criado seu perfil de piloto
  if (!hasDriverProfile) {
    return (
      <Link
        href="/drivers"
        className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-red-300 hover:bg-red-500/20 transition shadow-sm"
        title="Você precisa cadastrar seu piloto oficial para solicitar vagas no grid"
      >
        <UserPlus className="h-3 w-3 shrink-0" />
        <span>Cadastrar Piloto</span>
      </Link>
    );
  }

  // 8. Piloto habilitado com vagas abertas: pode pedir vaga ou transferência
  const isTransfer = Boolean(currentTeamName);

  async function handleRequestJoin() {
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REQUEST_JOIN_TEAM",
          teamId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao solicitar vaga.");
      } else {
        setMessage(
          isTransfer
            ? "Pedido de transferência enviado!"
            : "Solicitação enviada ao dono da equipe!"
        );
        setPendingSent(true);
        router.refresh();
      }
    } catch {
      setError("Erro de rede ao solicitar vaga.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <div className="inline-flex items-center gap-1.5">
        <button
          onClick={handleRequestJoin}
          disabled={loading}
          className={`inline-flex items-center gap-1.5 rounded-lg border font-bold uppercase transition disabled:opacity-50 shadow-sm ${
            isTransfer
              ? "border-amber-500/50 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 px-2.5 py-1 text-[11px]"
              : "border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 px-2.5 py-1 text-[11px]"
          }`}
          title={
            isTransfer
              ? `Solicitar transferência da ${currentTeamName} para a ${teamName}`
              : `Solicitar vaga titular no cockpit da ${teamName}`
          }
        >
          {loading ? (
            <Loader2 className="h-3 w-3 animate-spin shrink-0" />
          ) : isTransfer ? (
            <ArrowRightLeft className="h-3 w-3 shrink-0" />
          ) : (
            <UserPlus className="h-3 w-3 shrink-0" />
          )}
          <span>{isTransfer ? "Pedir Transferência" : "Pedir Vaga"}</span>
        </button>
      </div>
      {error && (
        <span className="font-mono text-[10px] text-red-400 leading-tight">
          {error}
        </span>
      )}
    </div>
  );
}
