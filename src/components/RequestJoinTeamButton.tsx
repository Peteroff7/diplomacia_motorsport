"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { UserPlus, CheckCircle2, Loader2 } from "lucide-react";

interface RequestJoinTeamButtonProps {
  teamId: string;
  teamName: string;
  hasOpenSeat: boolean;
  isAlreadyMember: boolean;
  hasDriverProfile: boolean;
}

export function RequestJoinTeamButton({
  teamId,
  teamName,
  hasOpenSeat,
  isAlreadyMember,
  hasDriverProfile,
}: RequestJoinTeamButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  if (!hasDriverProfile || isAlreadyMember || !hasOpenSeat) {
    return null;
  }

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
        setMessage("Solicitação enviada ao dono da equipe!");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="inline-flex items-center gap-1.5">
      {message ? (
        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-400">
          <CheckCircle2 className="h-3 w-3" />
          <span>{message}</span>
        </span>
      ) : error ? (
        <span className="font-mono text-[10px] text-red-400">{error}</span>
      ) : (
        <button
          onClick={handleRequestJoin}
          disabled={loading}
          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold uppercase text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
          title={`Solicitar vaga titular na escuderia ${teamName}`}
        >
          {loading ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <UserPlus className="h-3 w-3" />
          )}
          <span>Pedir Vaga</span>
        </button>
      )}
    </div>
  );
}

