"use client";

import { publicEnv } from "@/config/env";
import { LapSnapshot, QualifyingEntry } from "@/engine/types";

export interface RealtimeRaceEvent {
  id: string;
  seq?: number;
  lap: number;
  type: string;
  severity: string;
  primaryDriverName?: string | null;
  teamColor?: string | null;
  description: string;
  createdAt?: string;
}

export interface RealtimeRaceState {
  raceId: string;
  status: string;
  weather: string;
  trackFlag: "GREEN" | "YELLOW" | "RED" | "CHECKERED";
  suspensionReason?: string | null;
  updatedAt: string;
  unchanged?: boolean;
  latestSeq: number;
  deltaEvents: RealtimeRaceEvent[];
  qualifying?: QualifyingEntry[];
  lapSnapshots?: LapSnapshot[];
  results?: unknown[];
}

/**
 * Cliente de Transmissão em Tempo Real (Melhoria 4)
 * - Conecta via WebSocket (quando NEXT_PUBLIC_WS_URL estiver definido) ou Server-Sent Events (SSE).
 * - Reconexão automática com backoff exponencial.
 * - Recuperação de eventos perdidos após interrupção via cursor `afterSeq`.
 * - Deduplicação estrita por ID único de evento e ordenação cronológica (lap ASC, seq ASC).
 * - Polling complementar com diff por `updatedAt` e pausa automática em corridas já homologadas ou abas ocultas.
 */
export class RaceRealtimeClient {
  private raceId: string;
  private initialStatus: string;
  private lastUpdatedAt: string | null = null;
  private lastSeq = 0;
  private seenIds = new Set<string>();
  private eventsList: RealtimeRaceEvent[] = [];
  private ws: WebSocket | null = null;
  private sse: EventSource | null = null;
  private safetyPollTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private stopped = false;
  private isPolling = false;
  private onUpdate: (
    state: RealtimeRaceState,
    mergedEvents: RealtimeRaceEvent[],
    connectionState: "CONNECTED" | "RECONNECTING" | "POLLING_FALLBACK"
  ) => void;

  constructor(
    raceId: string,
    initialEvents: RealtimeRaceEvent[],
    onUpdate: (
      state: RealtimeRaceState,
      mergedEvents: RealtimeRaceEvent[],
      connectionState: "CONNECTED" | "RECONNECTING" | "POLLING_FALLBACK"
    ) => void,
    initialStatus = "SCHEDULED"
  ) {
    this.raceId = raceId;
    this.initialStatus = initialStatus;
    this.onUpdate = onUpdate;

    // Registra eventos iniciais no controle de deduplicação
    initialEvents.forEach((ev, idx) => {
      if (ev.id && !this.seenIds.has(ev.id)) {
        this.seenIds.add(ev.id);
        this.eventsList.push({ ...ev, seq: ev.seq ?? idx + 1 });
      }
    });
    this.lastSeq = this.eventsList.length;
  }

  start() {
    // Corridas já homologadas são imutáveis: evita abrir conexões SSE ou timers de polling desnecessários
    if (this.initialStatus === "HOMOLOGATED") {
      this.stopped = true;
      return;
    }

    this.stopped = false;
    this.connectStream();
    // Polling complementar de segurança a cada 15s (pausado quando a aba está em background)
    this.safetyPollTimer = setInterval(() => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        return;
      }
      this.fetchDeltaPoll();
    }, 15_000);
  }

  stop() {
    this.stopped = true;
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    if (this.sse) {
      this.sse.close();
      this.sse = null;
    }
    if (this.safetyPollTimer) {
      clearInterval(this.safetyPollTimer);
      this.safetyPollTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private mergeAndSortEvents(delta: RealtimeRaceEvent[]): RealtimeRaceEvent[] {
    for (const ev of delta) {
      const uniqueKey = ev.id || `${ev.lap}-${ev.type}-${ev.description}`;
      if (!this.seenIds.has(uniqueKey)) {
        this.seenIds.add(uniqueKey);
        this.eventsList.push({ ...ev, id: uniqueKey });
      }
      if (ev.seq && ev.seq > this.lastSeq) {
        this.lastSeq = ev.seq;
      }
    }

    // Mantém rigorosamente a ordem cronológica dos acontecimentos
    this.eventsList.sort((a, b) => {
      if (a.lap !== b.lap) return a.lap - b.lap;
      return (a.seq ?? 0) - (b.seq ?? 0);
    });

    return [...this.eventsList];
  }

  private connectStream() {
    if (this.stopped || typeof window === "undefined") return;

    // 1. Se houver servidor WebSocket dedicado configurado (ex: Cloudflare Durable Object)
    if (publicEnv.wsUrl) {
      try {
        const wsEndpoint = `${publicEnv.wsUrl.replace(/\/$/, "")}/race/${
          this.raceId
        }?afterSeq=${this.lastSeq}`;
        this.ws = new WebSocket(wsEndpoint);

        this.ws.onopen = () => {
          this.reconnectAttempts = 0;
        };

        this.ws.onmessage = (msg) => {
          try {
            const payload = JSON.parse(msg.data) as RealtimeRaceState;
            const merged = this.mergeAndSortEvents(payload.deltaEvents || []);
            this.onUpdate(payload, merged, "CONNECTED");
          } catch {
            // Ignora frame malformado
          }
        };

        this.ws.onclose = () => {
          this.scheduleReconnect();
        };
        return;
      } catch {
        // Fallback imediato para SSE
      }
    }

    // 2. Conexão via Server-Sent Events (SSE) com cursor afterSeq e updatedAt
    if ("EventSource" in window) {
      const updatedParam = this.lastUpdatedAt
        ? `&updatedAt=${encodeURIComponent(this.lastUpdatedAt)}`
        : "";
      const url = `/api/realtime/race/${this.raceId}?mode=stream&afterSeq=${this.lastSeq}${updatedParam}`;
      this.sse = new EventSource(url);

      this.sse.addEventListener("race_update", (event) => {
        try {
          const messageEvent = event as MessageEvent;
          const payload = JSON.parse(messageEvent.data) as RealtimeRaceState;
          this.reconnectAttempts = 0;
          if (payload.updatedAt) {
            this.lastUpdatedAt = payload.updatedAt;
          }
          const merged = this.mergeAndSortEvents(payload.deltaEvents || []);
          this.onUpdate(payload, merged, "CONNECTED");
          if (payload.status === "HOMOLOGATED") {
            this.stop();
          }
        } catch {
          // Ignora erro de parse
        }
      });

      this.sse.onerror = () => {
        if (this.sse) {
          this.sse.close();
          this.sse = null;
        }
        this.scheduleReconnect();
      };
    } else {
      this.fetchDeltaPoll();
    }
  }

  private scheduleReconnect() {
    if (this.stopped) return;
    this.reconnectAttempts += 1;
    const delayMs = Math.min(20000, 3000 * Math.pow(1.5, this.reconnectAttempts));
    this.reconnectTimer = setTimeout(() => {
      this.fetchDeltaPoll().finally(() => {
        this.connectStream();
      });
    }, delayMs);
  }

  async fetchDeltaPoll() {
    if (this.stopped || this.isPolling) return;
    this.isPolling = true;
    try {
      const updatedParam = this.lastUpdatedAt
        ? `&updatedAt=${encodeURIComponent(this.lastUpdatedAt)}`
        : "";
      const res = await fetch(
        `/api/realtime/race/${this.raceId}?mode=poll&afterSeq=${this.lastSeq}${updatedParam}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const payload = (await res.json()) as RealtimeRaceState;
      if (payload.updatedAt) {
        this.lastUpdatedAt = payload.updatedAt;
      }
      const merged = this.mergeAndSortEvents(payload.deltaEvents || []);
      this.onUpdate(payload, merged, "CONNECTED");
      if (payload.status === "HOMOLOGATED") {
        this.stop();
      }
    } catch {
      // Ignora erro transitório de rede durante polling complementar
    } finally {
      this.isPolling = false;
    }
  }
}

