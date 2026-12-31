/**
 * WebSocket real-time client for KamOjek (`/ws`).
 * Automatically reconnects with exponential backoff when a backend session token exists.
 */

import { getApiBaseUrl, getAuthToken } from './api';

export interface RealtimeMessage {
  event: string;
  orderId?: string;
  data?: unknown;
}

type Listener = (msg: RealtimeMessage) => void;

class KamojekRealtimeClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private subscribedOrders = new Set<string>();
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private manualClose = false;

  private resolveWsUrl(token: string): string {
    const base = getApiBaseUrl();
    if (base) {
      const wsBase = base.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
      return `${wsBase}/ws?token=${encodeURIComponent(token)}`;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
  }

  connect(): void {
    const token = getAuthToken();
    if (!token || typeof WebSocket === 'undefined') return;

    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this.manualClose = false;
    try {
      const ws = new WebSocket(this.resolveWsUrl(token));
      this.ws = ws;

      ws.onopen = () => {
        this.reconnectAttempt = 0;
        for (const orderId of this.subscribedOrders) {
          this.sendJson({ type: 'subscribe_order', orderId });
        }
      };

      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(String(event.data || '{}')) as RealtimeMessage;
          if (!parsed || typeof parsed.event !== 'string') return;
          for (const listener of this.listeners) {
            listener(parsed);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        this.ws = null;
        if (this.manualClose || !getAuthToken()) return;
        const delayMs = Math.min(20_000, 1500 * Math.pow(2, this.reconnectAttempt));
        this.reconnectAttempt += 1;
        this.reconnectTimer = window.setTimeout(() => this.connect(), delayMs);
      };

      ws.onerror = () => {
        // Closed handler handles safe reconnect
      };
    } catch {
      // Ignore connection setup error when backend is unreachable
    }
  }

  disconnect(): void {
    this.manualClose = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  subscribeOrder(orderId: string): void {
    this.subscribedOrders.add(orderId);
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.sendJson({ type: 'subscribe_order', orderId });
    } else {
      this.connect();
    }
  }

  unsubscribeOrder(orderId: string): void {
    this.subscribedOrders.delete(orderId);
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.sendJson({ type: 'unsubscribe_order', orderId });
    }
  }

  sendDriverLocation(lat: number, lng: number, city?: string): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.sendJson({ type: 'driver:location', lat, lng, city });
    }
  }

  onMessage(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private sendJson(payload: Record<string, unknown>): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }
}

export const kamojekRealtime = new KamojekRealtimeClient();
