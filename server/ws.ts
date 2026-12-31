import http from 'http';
import { URL } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { verifyAuthToken } from './auth.ts';
import { ServerConfig } from './config.ts';
import { DataRepository } from './repositories/types.ts';
import { OrderEventHub } from './sse.ts';
import { AuthTokenPayload } from './types.ts';
import { driverLocationSchema, uuidSchema } from './validation.ts';

interface ClientSession {
  ws: WebSocket;
  auth: AuthTokenPayload | null;
  subscribedOrders: Set<string>;
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // Ignore socket write failures
  }
}

export function attachRealtimeWebSocket(
  httpServer: http.Server,
  opts: { config: ServerConfig; repo: DataRepository; hub: OrderEventHub }
): () => void {
  const { config, repo, hub } = opts;
  const wss = new WebSocketServer({ noServer: true });
  const sessions = new Set<ClientSession>();
  const userSockets = new Map<string, Set<ClientSession>>();
  const orderSockets = new Map<string, Set<ClientSession>>();

  const addToMapSet = (
    map: Map<string, Set<ClientSession>>,
    key: string,
    session: ClientSession
  ) => {
    let set = map.get(key);
    if (!set) {
      set = new Set();
      map.set(key, set);
    }
    set.add(session);
  };

  const removeFromMapSet = (
    map: Map<string, Set<ClientSession>>,
    key: string,
    session: ClientSession
  ) => {
    const set = map.get(key);
    if (!set) return;
    set.delete(session);
    if (set.size === 0) map.delete(key);
  };

  const unsubscribeHub = hub.onBroadcast((channelKey, event, data) => {
    const timestamp = new Date().toISOString();
    if (channelKey.startsWith('order:')) {
      const orderId = channelKey.slice('order:'.length);
      const targets = orderSockets.get(orderId);
      if (!targets || targets.size === 0) return;
      for (const s of targets) {
        sendJson(s.ws, { channel: 'order', orderId, event, data, timestamp });
      }
      return;
    }

    if (channelKey.startsWith('user:')) {
      const userId = channelKey.slice('user:'.length);
      const targets = userSockets.get(userId);
      if (!targets || targets.size === 0) return;
      for (const s of targets) {
        sendJson(s.ws, { channel: 'user', userId, event, data, timestamp });
      }
    }
  });

  const canAccessOrder = (
    auth: AuthTokenPayload,
    order: { customer_id: string; driver_id: string | null }
  ) => {
    if (auth.role === 'admin') return true;
    if (auth.role === 'customer' && order.customer_id === auth.sub) return true;
    if (auth.role === 'driver' && order.driver_id === auth.sub) return true;
    return false;
  };

  const bindAuth = (session: ClientSession, auth: AuthTokenPayload) => {
    if (session.auth) {
      removeFromMapSet(userSockets, session.auth.sub, session);
    }
    session.auth = auth;
    addToMapSet(userSockets, auth.sub, session);
    sendJson(session.ws, {
      event: 'auth:ok',
      data: { userId: auth.sub, role: auth.role },
      timestamp: new Date().toISOString(),
    });
  };

  const onUpgrade = (req: http.IncomingMessage, socket: import('stream').Duplex, head: Buffer) => {
    try {
      const parsed = new URL(req.url || '/', 'http://localhost');
      if (parsed.pathname !== '/ws') {
        socket.destroy();
        return;
      }

      const tokenParam = parsed.searchParams.get('token');
      let initialAuth: AuthTokenPayload | null = null;
      if (tokenParam) {
        try {
          initialAuth = verifyAuthToken(tokenParam, config);
        } catch {
          socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
          socket.destroy();
          return;
        }
      }

      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req, initialAuth);
      });
    } catch {
      socket.destroy();
    }
  };

  httpServer.on('upgrade', onUpgrade);

  wss.on(
    'connection',
    (ws: WebSocket, _req: http.IncomingMessage, initialAuth: AuthTokenPayload | null) => {
      const session: ClientSession = {
        ws,
        auth: null,
        subscribedOrders: new Set(),
      };
      sessions.add(session);

      if (initialAuth) {
        bindAuth(session, initialAuth);
      } else {
        sendJson(ws, {
          event: 'auth:required',
          data: { message: 'Kirim { type: "auth", token } untuk autentikasi.' },
          timestamp: new Date().toISOString(),
        });
      }

      ws.on('message', async (raw) => {
        try {
          const text = typeof raw === 'string' ? raw : raw.toString('utf8');
          if (text.length > 8192) return;
          const msg = JSON.parse(text) as {
            type?: string;
            token?: string;
            orderId?: string;
            lat?: number;
            lng?: number;
            city?: string;
          };

          if (msg.type === 'ping') {
            sendJson(ws, { event: 'pong', timestamp: new Date().toISOString() });
            return;
          }

          if (msg.type === 'auth' && typeof msg.token === 'string') {
            try {
              const verified = verifyAuthToken(msg.token, config);
              bindAuth(session, verified);
            } catch {
              sendJson(ws, { event: 'auth:error', data: { error: 'Token tidak valid.' } });
              ws.close(4001, 'Unauthorized');
            }
            return;
          }

          if (!session.auth) {
            sendJson(ws, { event: 'error', data: { error: 'Autentikasi diperlukan.' } });
            return;
          }

          if (msg.type === 'subscribe_order' && typeof msg.orderId === 'string') {
            const idCheck = uuidSchema.safeParse(msg.orderId);
            if (!idCheck.success) return;
            const order = await repo.getOrderById(idCheck.data);
            if (!order || !canAccessOrder(session.auth, order)) {
              sendJson(ws, {
                event: 'subscribe:error',
                data: { orderId: idCheck.data, error: 'Akses order ditolak.' },
              });
              return;
            }
            session.subscribedOrders.add(order.id);
            addToMapSet(orderSockets, order.id, session);
            sendJson(ws, {
              event: 'subscribe:ok',
              data: { orderId: order.id, status: order.status },
              timestamp: new Date().toISOString(),
            });
            return;
          }

          if (msg.type === 'unsubscribe_order' && typeof msg.orderId === 'string') {
            session.subscribedOrders.delete(msg.orderId);
            removeFromMapSet(orderSockets, msg.orderId, session);
            return;
          }

          if (msg.type === 'driver_location' && session.auth.role === 'driver') {
            const parsedLoc = driverLocationSchema.safeParse({
              lat: msg.lat,
              lng: msg.lng,
              city: msg.city,
            });
            if (!parsedLoc.success) return;
            const updated = await repo.updateDriverLocation(session.auth.sub, parsedLoc.data);
            if (!updated) return;

            const activeOrders = await repo.listOrdersForDriver(session.auth.sub);
            for (const o of activeOrders) {
              if (
                o.status === 'diterima' ||
                o.status === 'menuju_jemput' ||
                o.status === 'berjalan'
              ) {
                hub.publish(o.id, 'driver:location', {
                  orderId: o.id,
                  driverId: session.auth.sub,
                  lat: updated.last_lat,
                  lng: updated.last_lng,
                  updatedAt: updated.location_updated_at,
                });
              }
            }
          }
        } catch {
          // Ignore malformed JSON frames
        }
      });

      ws.on('close', () => {
        sessions.delete(session);
        if (session.auth) {
          removeFromMapSet(userSockets, session.auth.sub, session);
        }
        for (const orderId of session.subscribedOrders) {
          removeFromMapSet(orderSockets, orderId, session);
        }
        session.subscribedOrders.clear();
      });
    }
  );

  return () => {
    unsubscribeHub();
    httpServer.off('upgrade', onUpgrade);
    for (const s of sessions) {
      s.ws.close();
    }
    wss.close();
  };
}
