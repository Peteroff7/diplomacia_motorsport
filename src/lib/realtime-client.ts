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
 * Calcula o intervalo de polling condicional conforme o estado atual da corrida:
 * - HOMOLOGATED: 0 (encerrado/imutável — sem polling)
 * - QUALIFYING_READY / IN_PROGRESS: 12s (aguardando largada ou transmissão ativa)
 * - SCHEDULED / COMPLETED / SUSPENDED: 30s (verificação condicional leve por updatedAt)
 */
export function getPollIntervalForStatus(status: string): number {
  if (status === "HOMOLOGATED") return 0;
  if (status === "QUALIFYING_READY" || status === "IN_PROGRESS") return 12_000;
  return 30_000;
}

/**
 * Cliente de Transmissão em Tempo Real (Etapa 3)
 * - Inicializa `lastUpdatedAt` com o timestamp vindo do SSR para eliminar
 *   a transferência duplicada de `lapSnapshotsJson` (~300 KB) na abertura da página.
 * - Utiliza WebSocket dedicado quando `NEXT_PUBLIC_WS_URL` estiver definido;
 *   caso contrário, utiliza um único mecanismo de polling condicional leve (`?mode=poll&updatedAt=...`)
 *   sem abrir conexões SSE que fecham e reconectam em loop.
 * - Ajusta dinamicamente a frequência de atualização segundo o status da prova e
 *   pausa requisições quando a aba está oculta (`visibilityState === "hidden"`).
 */
export class RaceRealtimeClient {
  private raceId: string;
  private currentStatus: string;
  private lastUpdatedAt: string | null = null;
  private lastSeq = 0;
  private lastPollTimestamp = 0;
  private seenIds = new Set<string>();
  private eventsList: RealtimeRaceEvent[] = [];
  private ws: WebSocket | null = null;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private stopped = false;
  private isPolling = false;
  private boundVisibilityHandler: (() => void) | null = null;
  private boundOnlineHandler: (() => void) | null = null;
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
    initialStatus = "SCHEDULED",
    initialUpdatedAt?: string | null
  ) {
    this.raceId = raceId;
    this.currentStatus = initialStatus;
    this.lastUpdatedAt = initialUpdatedAt ?? null;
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
    // Corridas já homologadas são imutáveis: não abre timers nem conexões
    if (this.currentStatus === "HOMOLOGATED") {
      this.stopped = true;
      return;
    }

    this.stopped = false;
    this.lastPollTimestamp = Date.now();

    if (typeof window !== "undefined" && typeof document !== "undefined") {
      this.boundVisibilityHandler = () => {
        if (
          !this.stopped &&
          document.visibilityState === "visible" &&
          Date.now() - this.lastPollTimestamp >= 10_000
        ) {
          this.fetchDeltaPoll();
        }
      };
      this.boundOnlineHandler = () => {
        if (!this.stopped) {
          this.reconnectAttempts = 0;
          this.fetchDeltaPoll();
        }
      };
      document.addEventListener("visibilitychange", this.boundVisibilityHandler);
      window.addEventListener("online", this.boundOnlineHandler);
    }

    // Se houver servidor WebSocket dedicado configurado, conecta via WS;
    // caso contrário, agenda apenas o polling condicional adaptativo (sem loop SSE).
    if (publicEnv.wsUrl) {
      this.connectWebSocket();
    } else {
      // Se por algum motivo o SSR não informou initialUpdatedAt, busca estado inicial;
      // se informou, aguarda o intervalo condicional sem repetir a carga que acabou de vir no SSR.
      if (!this.lastUpdatedAt) {
        this.fetchDeltaPoll();
      } else {
        this.scheduleNextPoll();
      }
    }
  }

  stop() {
    this.stopped = true;
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (typeof document !== "undefined" && this.boundVisibilityHandler) {
      document.removeEventListener(
        "visibilitychange",
        this.boundVisibilityHandler
      );
      this.boundVisibilityHandler = null;
    }
    if (typeof window !== "undefined" && this.boundOnlineHandler) {
      window.removeEventListener("online", this.boundOnlineHandler);
      this.boundOnlineHandler = null;
    }
  }

  private scheduleNextPoll(customDelayMs?: number) {
    if (this.stopped) return;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }

    const baseInterval = getPollIntervalForStatus(this.currentStatus);
    if (baseInterval <= 0) {
      this.stop();
      return;
    }

    const delayMs = customDelayMs ?? baseInterval;
    this.pollTimer = setTimeout(() => {
      if (this.stopped) return;
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        this.scheduleNextPoll();
        return;
      }
      this.fetchDeltaPoll();
    }, delayMs);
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

  private connectWebSocket() {
    if (this.stopped || typeof window === "undefined" || !publicEnv.wsUrl) {
      return;
    }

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
          this.currentStatus = payload.status;
          if (payload.updatedAt) {
            this.lastUpdatedAt = payload.updatedAt;
          }
          const merged = this.mergeAndSortEvents(payload.deltaEvents || []);
          this.onUpdate(payload, merged, "CONNECTED");
          if (payload.status === "HOMOLOGATED") {
            this.stop();
          }
        } catch {
          // Ignora frame malformado
        }
      };

      this.ws.onclose = () => {
        if (this.stopped) return;
        this.reconnectAttempts += 1;
        const delayMs = Math.min(
          30_000,
          3_000 * Math.pow(1.5, this.reconnectAttempts)
        );
        this.reconnectTimer = setTimeout(() => {
          this.fetchDeltaPoll().finally(() => {
            this.connectWebSocket();
          });
        }, delayMs);
      };
    } catch {
      this.scheduleNextPoll();
    }
  }

  async fetchDeltaPoll() {
    if (this.stopped || this.isPolling) return;
    this.isPolling = true;
    this.lastPollTimestamp = Date.now();

    try {
      const updatedParam = this.lastUpdatedAt
        ? `&updatedAt=${encodeURIComponent(this.lastUpdatedAt)}`
        : "";
      const res = await fetch(
        `/api/realtime/race/${this.raceId}?mode=poll&afterSeq=${this.lastSeq}${updatedParam}`,
        { cache: "no-store" }
      );
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const payload = (await res.json()) as RealtimeRaceState;
      this.reconnectAttempts = 0;
      this.currentStatus = payload.status;

      if (payload.updatedAt) {
        this.lastUpdatedAt = payload.updatedAt;
      }

      const merged = this.mergeAndSortEvents(payload.deltaEvents || []);
      this.onUpdate(payload, merged, "CONNECTED");

      if (payload.status === "HOMOLOGATED") {
        this.stop();
        return;
      }

      this.scheduleNextPoll();
    } catch {
      // Backoff exponencial em caso de queda temporária de conexão
      this.reconnectAttempts += 1;
      const baseInterval = getPollIntervalForStatus(this.currentStatus) || 15_000;
      const backoffDelay = Math.min(
        60_000,
        Math.round(baseInterval * Math.pow(1.5, Math.min(this.reconnectAttempts, 4)))
      );
      if (this.lastUpdatedAt) {
        this.onUpdate(
          {
            raceId: this.raceId,
            status: this.currentStatus,
            weather: "DRY",
            trackFlag:
              this.currentStatus === "SUSPENDED"
                ? "RED"
                : this.currentStatus === "COMPLETED"
                ? "CHECKERED"
                : "GREEN",
            updatedAt: this.lastUpdatedAt,
            unchanged: true,
            latestSeq: this.lastSeq,
            deltaEvents: [],
          },
          [...this.eventsList],
          "RECONNECTING"
        );
      }
      this.scheduleNextPoll(backoffDelay);
    } finally {
      this.isPolling = false;
    }
  }
}
