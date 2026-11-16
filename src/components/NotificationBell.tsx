"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  CheckCircle2,
  XCircle,
  Flag,
  Users,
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

const AUTH_POLL_INTERVAL_MS = 120_000; // 120s para usuários autenticados
const RETURN_TO_TAB_MIN_ELAPSED_MS = 30_000; // Mínimo de 30s para revalidar ao focar a aba
const IDLE_SCALE_TO_ZERO_MS = 270_000; // 4,5 min sem interação do usuário pausa polling para permitir Scale-to-Zero (5 min) no Neon
const BROADCAST_CHANNEL_NAME = "dm_notifications_sync_v1";

export function NotificationBell({
  currentUserId,
  currentUserTeamId,
}: NotificationBellProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [actingId, setActingId] = useState<string | null>(null);

  const isFetchingRef = React.useRef(false);
  const lastFetchedAtRef = React.useRef(0);
  const lastVersionRef = React.useRef<string | null>(null);
  const lastActivityAtRef = React.useRef(Date.now());
  const channelRef = React.useRef<BroadcastChannel | null>(null);

  const fetchNotifications = React.useCallback(
    async (options?: { force?: boolean; bypassVersion?: boolean }) => {
      const force = options?.force === true;
      const bypassVersion = options?.bypassVersion === true;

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

      // Se o usuário estiver completamente inativo por > 4,5 min em poll automático,
      // omite a chamada de background para permitir que o Neon entre em Scale to Zero (5 min).
      // Assim que o usuário mexer no mouse, focar a aba ou abrir o sino, atualiza imediatamente.
      if (!force && now - lastActivityAtRef.current >= IDLE_SCALE_TO_ZERO_MS) {
        return;
      }

      isFetchingRef.current = true;
      try {
        const versionToSend =
          !bypassVersion && lastVersionRef.current
            ? `?version=${encodeURIComponent(lastVersionRef.current)}`
            : "";
        const res = await fetch(`/api/notifications${versionToSend}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          lastFetchedAtRef.current = Date.now();

          if (data.version) {
            lastVersionRef.current = data.version;
          }

          if (!data.unchanged && Array.isArray(data.notifications)) {
            setNotifications(data.notifications);
            setUnreadCount(data.unreadCount || 0);

            // Sincroniza outras abas abertas do mesmo navegador para evitar requisições duplicadas
            if (channelRef.current) {
              try {
                channelRef.current.postMessage({
                  type: "NOTIFICATIONS_UPDATED",
                  userId: currentUserId || null,
                  version: data.version || null,
                  notifications: data.notifications,
                  unreadCount: data.unreadCount || 0,
                  fetchedAt: lastFetchedAtRef.current,
                });
              } catch {
                // Ignora erro de BroadcastChannel
              }
            }
          } else if (data.unchanged && channelRef.current) {
            try {
              channelRef.current.postMessage({
                type: "NOTIFICATIONS_CHECKED_UNCHANGED",
                userId: currentUserId || null,
                version: data.version || lastVersionRef.current,
                fetchedAt: lastFetchedAtRef.current,
              });
            } catch {
              // Ignora
            }
          }
        }
      } catch {
        // Ignora erro transitório de rede em background
      } finally {
        isFetchingRef.current = false;
      }
    },
    [currentUserId]
  );

  // Sincronização entre múltiplas abas abertas (BroadcastChannel) e rastreamento de atividade
  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("BroadcastChannel" in window) {
      try {
        const bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        bc.onmessage = (ev) => {
          const msg = ev.data;
          if (!msg || msg.userId !== (currentUserId || null)) return;
          if (msg.type === "NOTIFICATIONS_UPDATED") {
            lastFetchedAtRef.current = msg.fetchedAt || Date.now();
            if (msg.version) lastVersionRef.current = msg.version;
            setNotifications(msg.notifications || []);
            setUnreadCount(msg.unreadCount || 0);
          } else if (msg.type === "NOTIFICATIONS_CHECKED_UNCHANGED") {
            lastFetchedAtRef.current = msg.fetchedAt || Date.now();
            if (msg.version) lastVersionRef.current = msg.version;
          }
        };
        channelRef.current = bc;
      } catch {
        channelRef.current = null;
      }
    }

    const markUserActive = () => {
      const now = Date.now();
      const wasIdle = now - lastActivityAtRef.current >= IDLE_SCALE_TO_ZERO_MS;
      lastActivityAtRef.current = now;
      // Se o usuário estava inativo (>4.5 min) e voltou a interagir, verifica se há novidade
      if (wasIdle && now - lastFetchedAtRef.current >= AUTH_POLL_INTERVAL_MS) {
        fetchNotifications({ force: false });
      }
    };

    window.addEventListener("pointerdown", markUserActive, { passive: true });
    window.addEventListener("keydown", markUserActive, { passive: true });

    return () => {
      window.removeEventListener("pointerdown", markUserActive);
      window.removeEventListener("keydown", markUserActive);
      if (channelRef.current) {
        channelRef.current.close();
        channelRef.current = null;
      }
    };
  }, [currentUserId, fetchNotifications]);

  // Busca inicial ao montar ou ao mudar usuário/equipe (login/logout) + Polling apenas para autenticados
  useEffect(() => {
    lastVersionRef.current = null;
    lastFetchedAtRef.current = 0;
    lastActivityAtRef.current = Date.now();
    fetchNotifications({ force: true, bypassVersion: true });

    // Visitantes deslogados NÃO mantêm polling periódico contínuo (permite Scale to Zero imediato).
    // Usuários autenticados verificam a cada 120 segundos quando a aba está visível e ativa.
    let interval: ReturnType<typeof setInterval> | null = null;
    if (currentUserId) {
      interval = setInterval(() => {
        if (
          typeof document !== "undefined" &&
          document.visibilityState === "hidden"
        ) {
          return;
        }
        fetchNotifications({ force: false });
      }, AUTH_POLL_INTERVAL_MS);
    }

    const handleReturnToTab = () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "visible"
      ) {
        lastActivityAtRef.current = Date.now();
        if (
          Date.now() - lastFetchedAtRef.current >=
          RETURN_TO_TAB_MIN_ELAPSED_MS
        ) {
          fetchNotifications({ force: true });
        }
      }
    };

    document.addEventListener("visibilitychange", handleReturnToTab);
    window.addEventListener("focus", handleReturnToTab);

    return () => {
      if (interval) clearInterval(interval);
      document.removeEventListener("visibilitychange", handleReturnToTab);
      window.removeEventListener("focus", handleReturnToTab);
    };
  }, [currentUserId, currentUserTeamId, fetchNotifications]);

  async function handleMarkAllAsRead() {
    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "MARK_ALL_READ" }),
      });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
        setUnreadCount(0);
        lastVersionRef.current = null;
      }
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
        lastVersionRef.current = null;
        await fetchNotifications({ force: true, bypassVersion: true });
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
          const nextOpen = !open;
          setOpen(nextOpen);
          lastActivityAtRef.current = Date.now();
          if (nextOpen) {
            // Ao abrir o sino: executa atualização imediata e marca como lidas se houver não lidas
            fetchNotifications({ force: true }).then(() => {
              if (unreadCount > 0) {
                handleMarkAllAsRead();
              }
            });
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
                const isPracticeRequest = n.type === "PRACTICE_REQUEST";
                const isPracticeApproved = n.type === "PRACTICE_APPROVED";
                const isPracticeRejected = n.type === "PRACTICE_REJECTED";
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
                        {n.type === "RACE_EVENT" || isPracticeRequest ? (
                          <Flag className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                        ) : isInvite || isJoinRequest ? (
                          <Users className="h-3.5 w-3.5 text-motorsport-red shrink-0" />
                        ) : n.type.includes("ACCEPTED") || isPracticeApproved ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        ) : n.type.includes("REJECTED") || isPracticeRejected ? (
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
