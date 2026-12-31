import { Response } from 'express';

export type OrderHubListener = (channelKey: string, event: string, data: unknown) => void;

/**
 * Lightweight real-time hub supporting SSE order & user streams plus WebSocket bridge listeners.
 * Clients can pair this with standard REST polling as a reliable fallback.
 */
export class OrderEventHub {
  private channels = new Map<string, Set<Response>>();
  private listeners = new Set<OrderHubListener>();

  onBroadcast(listener: OrderHubListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  subscribe(orderId: string, res: Response): () => void {
    return this.subscribeKey(`order:${orderId}`, res);
  }

  subscribeUser(userId: string, res: Response): () => void {
    return this.subscribeKey(`user:${userId}`, res);
  }

  private subscribeKey(channelKey: string, res: Response): () => void {
    let set = this.channels.get(channelKey);
    if (!set) {
      set = new Set();
      this.channels.set(channelKey, set);
    }
    set.add(res);

    return () => {
      const current = this.channels.get(channelKey);
      if (!current) return;
      current.delete(res);
      if (current.size === 0) {
        this.channels.delete(channelKey);
      }
    };
  }

  publish(orderId: string, event: string, data: unknown): void {
    this.publishKey(`order:${orderId}`, event, data);
  }

  publishToUser(userId: string, event: string, data: unknown): void {
    this.publishKey(`user:${userId}`, event, data);
  }

  private publishKey(channelKey: string, event: string, data: unknown): void {
    const clients = this.channels.get(channelKey);
    if (clients && clients.size > 0) {
      const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
      for (const res of clients) {
        try {
          res.write(payload);
        } catch {
          clients.delete(res);
        }
      }
    }

    for (const listener of this.listeners) {
      try {
        listener(channelKey, event, data);
      } catch {
        // Ignore broken WebSocket listener errors
      }
    }
  }
}
