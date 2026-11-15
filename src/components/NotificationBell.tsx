"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  CheckCircle2,
  XCircle,
  Flag,
  Users,
  Shield,
  Info,
  Check,
  X,
  Loader2,
} from "lucide-react";
import { NotificationItem } from "@/lib/notifications";

interface NotificationBellProps {
  currentUserId?: string | null;
  currentUserTeamId?: string | null;
}

export function NotificationBell({
  currentUserId,
  currentUserTeamId,
}: NotificationBellProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [actingId, setActingId] = useState<string | null>(null);
  const isFetchingRef = React.useRef(false);
  const lastFetchedAtRef = React.useRef(0);

  const fetchNotifications = React.useCallback(async (force = false) => {
    if (isFetchingRef.current) return;
    if (
      !force &&
      typeof document !== "undefined" &&
      document.visibilityState === "hidden"
    ) {
      return;
    }
    const now = Date.now();
    if (!force && now - lastFetchedAtRef.current < 10_000) {
      return;
    }

    isFetchingRef.current = true;
    try {
      const res = await fetch("/api/notifications");
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
        lastFetchedAtRef.current = Date.now();
      }
    } catch {
      // Ignora erro de rede em background
    } finally {
      isFetchingRef.current = false;
    }
  }, []);

  useEffect(() => {
    fetchNotifications(true);
    // Intervalo adaptativo: 45s para usuários autenticados, 90s para visitantes (apenas avisos globais)
    const pollIntervalMs = currentUserId ? 45_000 : 90_000;
    const interval = setInterval(() => {
      fetchNotifications(false);
    }, pollIntervalMs);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fetchNotifications(false);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [currentUserId, fetchNotifications]);

  async function handleMarkAllAsRead() {
    try {
      await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "MARK_ALL_READ" }),
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      // Ignora erro
    }
  }

  async function handleRespondAction(
    notificationId: string,
    responseAction: "ACCEPT" | "REJECT"
  ) {
    setActingId(notificationId);
    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "RESPOND_ACTION",
          notificationId,
          responseAction,
        }),
      });
      if (res.ok) {
        await fetchNotifications(true);
        router.refresh();
      }
    } finally {
      setActingId(null);
    }
  }

  return (
    <div className="relative">
      <button
        onClick={() => {
          setOpen(!open);
          if (!open && unreadCount > 0) {
            handleMarkAllAsRead();
          }
        }}
        className="relative flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-motorsport-border bg-motorsport-surface text-slate-300 transition hover:border-slate-500 hover:text-white"
        aria-label="Abrir notificações"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-motorsport-red px-1 font-mono text-[9px] font-bold text-white shadow">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-14 sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 z-50 sm:w-96 rounded-2xl border border-motorsport-border bg-[#0E121B] p-4 shadow-2xl backdrop-blur-md">
          <div className="mb-3 flex items-center justify-between border-b border-motorsport-border pb-2.5">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-motorsport-red" />
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-white">
                Notificações & Comunicados
              </h3>
            </div>
            <div className="flex items-center gap-2">
              {notifications.length > 0 && (
                <button
                  onClick={handleMarkAllAsRead}
                  className="text-[10px] text-slate-400 hover:text-white"
                >
                  Marcar lidas
                </button>
              )}
              <button
                onClick={() => setOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
            {notifications.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                Nenhuma notificação no momento.
              </div>
            ) : (
              notifications.map((n) => {
                const isInvite = n.type === "TEAM_INVITE";
                const isJoinRequest = n.type === "TEAM_JOIN_REQUEST";
                const isPendingAction =
                  n.actionable && n.actionStatus === "PENDING";

                return (
                  <div
                    key={n.id}
                    className={`rounded-xl border p-3 text-xs transition ${
                      !n.read
                        ? "border-motorsport-red/40 bg-[#161C2A]"
                        : "border-motorsport-border/70 bg-[#0A0D15]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 font-display text-[11px] font-black uppercase text-white">
                        {n.type === "RACE_EVENT" ? (
                          <Flag className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                        ) : isInvite || isJoinRequest ? (
                          <Users className="h-3.5 w-3.5 text-motorsport-red shrink-0" />
                        ) : n.type.includes("ACCEPTED") ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        ) : n.type.includes("REJECTED") ? (
                          <XCircle className="h-3.5 w-3.5 text-red-400 shrink-0" />
                        ) : (
                          <Info className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                        )}
                        <span className="truncate">{n.title}</span>
                      </div>
                      <span className="font-mono text-[9px] text-slate-400 shrink-0">
                        {new Date(n.createdAt).toLocaleTimeString("pt-BR", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>

                    <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                      {n.message}
                    </p>

                    {/* Botões interativos de aprovação / recusa para convites ou solicitações de ingresso */}
                    {isPendingAction && (
                      <div className="mt-2.5 flex items-center justify-end gap-2 border-t border-white/10 pt-2">
                        <button
                          disabled={actingId === n.id}
                          onClick={() => handleRespondAction(n.id, "REJECT")}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-[10px] font-bold uppercase text-red-300 hover:bg-red-500/20 disabled:opacity-50"
                        >
                          <X className="h-3 w-3" />
                          <span>Recusar</span>
                        </button>
                        <button
                          disabled={actingId === n.id}
                          onClick={() => handleRespondAction(n.id, "ACCEPT")}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-[10px] font-bold uppercase text-white hover:bg-emerald-500 disabled:opacity-50"
                        >
                          {actingId === n.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Check className="h-3 w-3" />
                          )}
                          <span>Aprovar / Aceitar</span>
                        </button>
                      </div>
                    )}

                    {n.actionStatus === "ACCEPTED" && (
                      <div className="mt-2 text-right font-mono text-[10px] font-bold text-emerald-400">
                        ✓ Aprovado / Aceito
                      </div>
                    )}
                    {n.actionStatus === "REJECTED" && (
                      <div className="mt-2 text-right font-mono text-[10px] font-bold text-red-400">
                        ✕ Recusado
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

