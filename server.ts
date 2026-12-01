import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ClientMeta {
  ws: WebSocket;
  peerId: string;
  name: string;
  roomCode: string | null;
  isHost: boolean;
}

interface RoomRecord {
  code: string;
  hostPeerId: string;
  hostName: string;
  inGame: boolean;
  peers: Set<string>;
  hostDisconnectTimer: ReturnType<typeof setTimeout> | null;
}

const PORT = Number(process.env.PORT || 3000);
const APP_BOOT_VERSION = String(Date.now());
const clients = new Map<string, ClientMeta>();
const rooms = new Map<string, RoomRecord>();

function generateCode(): string {
  for (let attempt = 0; attempt < 200; attempt++) {
    const pin = String(1000 + Math.floor(Math.random() * 9000));
    if (!rooms.has(pin)) return pin;
  }
  return String(1000 + Math.floor(Math.random() * 9000));
}

function generatePeerId(): string {
  return 'p_' + Math.random().toString(36).slice(2, 10);
}

function sendJson(ws: WebSocket, data: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(data));
  }
}

function broadcastRoomList() {
  const openRooms = Array.from(rooms.values())
    .filter((r) => !r.inGame && r.peers.size < 8)
    .map((r) => ({
      code: r.code,
      hostName: r.hostName,
      playerCount: r.peers.size,
      maxPlayers: 8,
    }));

  for (const client of clients.values()) {
    if (!client.roomCode) {
      sendJson(client.ws, { type: 'rooms_list', rooms: openRooms });
    }
  }
}

function destroyRoom(room: RoomRecord, reason: string) {
  if (room.hostDisconnectTimer) {
    clearTimeout(room.hostDisconnectTimer);
    room.hostDisconnectTimer = null;
  }
  for (const remainingId of room.peers) {
    const peer = clients.get(remainingId);
    if (peer) {
      peer.roomCode = null;
      sendJson(peer.ws, { type: 'room_closed', reason });
    }
  }
  rooms.delete(room.code);
  broadcastRoomList();
}

function removePeerFromRoom(peerId: string, immediateHostLeave = false) {
  const client = clients.get(peerId);
  if (!client || !client.roomCode) return;

  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  const wasHost = client.isHost;
  client.isHost = false;

  if (!room) return;
  room.peers.delete(peerId);

  if (wasHost) {
    if (immediateHostLeave) {
      destroyRoom(room, 'Host closed the room.');
    } else {
      // 45-second grace period so switching apps on mobile to share PIN does not destroy the room
      if (room.hostDisconnectTimer) clearTimeout(room.hostDisconnectTimer);
      room.hostDisconnectTimer = setTimeout(() => {
        if (rooms.get(room.code) === room) {
          destroyRoom(room, 'Host disconnected.');
        }
      }, 45000);
    }
  } else {
    const host = clients.get(room.hostPeerId);
    if (host) {
      sendJson(host.ws, { type: 'peer_left', peerId });
    }
    broadcastRoomList();
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/version', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ version: APP_BOOT_VERSION });
  });

  app.use(['/sw.js', '/manifest.json'], (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, must-revalidate');
    next();
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const peerId = generatePeerId();
    const meta: ClientMeta = {
      ws,
      peerId,
      name: 'Player',
      roomCode: null,
      isHost: false,
    };
    clients.set(peerId, meta);

    sendJson(ws, { type: 'welcome', peerId });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'PING') {
        sendJson(ws, { type: 'PONG' });
        return;
      }

      if (type === 'list_rooms') {
        const openRooms = Array.from(rooms.values())
          .filter((r) => !r.inGame && r.peers.size < 8)
          .map((r) => ({
            code: r.code,
            hostName: r.hostName,
            playerCount: r.peers.size,
            maxPlayers: 8,
          }));
        sendJson(ws, { type: 'rooms_list', rooms: openRooms });
        return;
      }

      if (type === 'create_room') {
        removePeerFromRoom(peerId, true);
        const name = String(msg.name || 'Host').trim().slice(0, 20) || 'Host';
        const requestedPin = String(msg.preferredPin || '')
          .replace(/^nomercyuno-room-/i, '')
          .replace(/\D/g, '')
          .slice(0, 4);
        const isValidPin = /^\d{4}$/.test(requestedPin) && Number(requestedPin) >= 1000;
        const reclaim = Boolean(msg.reclaim);
        const existingRoom = isValidPin ? rooms.get(requestedPin) : undefined;

        if (existingRoom && (reclaim || existingRoom.hostDisconnectTimer !== null)) {
          if (existingRoom.hostDisconnectTimer) {
            clearTimeout(existingRoom.hostDisconnectTimer);
            existingRoom.hostDisconnectTimer = null;
          }
          existingRoom.hostPeerId = peerId;
          existingRoom.hostName = name;
          existingRoom.peers.add(peerId);
          meta.name = name;
          meta.roomCode = existingRoom.code;
          meta.isHost = true;
          sendJson(ws, { type: 'room_created', roomCode: existingRoom.code, peerId });
          broadcastRoomList();
          return;
        }

        const code = isValidPin && !rooms.has(requestedPin) ? requestedPin : generateCode();
        meta.name = name;
        meta.roomCode = code;
        meta.isHost = true;

        rooms.set(code, {
          code,
          hostPeerId: peerId,
          hostName: name,
          inGame: Boolean(msg.inGame),
          peers: new Set([peerId]),
          hostDisconnectTimer: null,
        });

        sendJson(ws, { type: 'room_created', roomCode: code, peerId });
        broadcastRoomList();
        return;
      }

      if (type === 'join_room') {
        removePeerFromRoom(peerId, true);
        const code = String(msg.roomCode || '')
          .trim()
          .replace(/^nomercyuno-room-/i, '')
          .replace(/\D/g, '')
          .slice(0, 4);
        const name = String(msg.name || 'Player').trim().slice(0, 20) || 'Player';
        const avatarIndex = Number.isFinite(Number(msg.avatarIndex)) ? Number(msg.avatarIndex) : 0;
        const isRejoin = Boolean(msg.rejoin);
        const previousPeerId = String(msg.previousPeerId || '');
        const room = rooms.get(code);

        if (!room) {
          sendJson(ws, {
            type: 'join_error',
            code: 'peer-unavailable',
            message:
              "Room not found. Double-check the 4-digit PIN and make sure the host's screen is open.",
          });
          return;
        }
        if (room.inGame && !isRejoin) {
          sendJson(ws, { type: 'join_error', code: 'in-game', message: 'Game already in progress.' });
          return;
        }
        if (room.peers.size >= 8 && !isRejoin) {
          sendJson(ws, {
            type: 'join_error',
            code: 'room-full',
            message: 'Room is full (max 8 players).',
          });
          return;
        }

        meta.name = name;
        meta.roomCode = code;
        meta.isHost = false;
        room.peers.add(peerId);

        sendJson(ws, {
          type: 'room_joined',
          roomCode: code,
          peerId,
          hostPeerId: room.hostPeerId,
          hostName: room.hostName,
        });

        const host = clients.get(room.hostPeerId);
        if (host) {
          sendJson(host.ws, {
            type: isRejoin ? 'peer_rejoined' : 'peer_joined',
            peerId,
            previousPeerId,
            name,
            avatarIndex,
          });
        }
        broadcastRoomList();
        return;
      }

      if (type === 'set_room_in_game') {
        if (meta.roomCode && meta.isHost) {
          const room = rooms.get(meta.roomCode);
          if (room) {
            room.inGame = Boolean(msg.inGame);
            broadcastRoomList();
          }
        }
        return;
      }

      if (type === 'update_name') {
        const name = String(msg.name || '').trim().slice(0, 18) || 'Player';
        meta.name = name;
        if (meta.roomCode) {
          const room = rooms.get(meta.roomCode);
          if (room) {
            if (meta.isHost) {
              room.hostName = name;
              broadcastRoomList();
            } else {
              const host = clients.get(room.hostPeerId);
              if (host) {
                sendJson(host.ws, {
                  type: 'peer_name_updated',
                  peerId,
                  name,
                });
              }
            }
          }
        }
        return;
      }

      if (type === 'update_avatar') {
        const avatarIndex = Number.isFinite(Number(msg.avatarIndex)) ? Number(msg.avatarIndex) : 0;
        if (meta.roomCode && !meta.isHost) {
          const room = rooms.get(meta.roomCode);
          if (room) {
            const host = clients.get(room.hostPeerId);
            if (host) {
              sendJson(host.ws, {
                type: 'peer_avatar_updated',
                peerId,
                avatarIndex,
              });
            }
          }
        }
        return;
      }

      if (type === 'leave_room') {
        removePeerFromRoom(peerId, true);
        return;
      }

      if (type === 'signal') {
        const targetId = String(msg.targetPeerId || '');
        const target = clients.get(targetId);
        if (target && target.roomCode === meta.roomCode) {
          sendJson(target.ws, {
            type: 'signal',
            fromPeerId: peerId,
            signal: msg.signal,
          });
        }
        return;
      }

      if (type === 'relay') {
        const targetId = String(msg.targetPeerId || '');
        if (targetId === 'ALL' && meta.roomCode) {
          const room = rooms.get(meta.roomCode);
          if (room) {
            for (const id of room.peers) {
              if (id !== peerId) {
                const target = clients.get(id);
                if (target) {
                  sendJson(target.ws, {
                    type: 'relay',
                    fromPeerId: peerId,
                    payload: msg.payload,
                  });
                }
              }
            }
          }
        } else {
          const target = clients.get(targetId);
          if (target && target.roomCode === meta.roomCode) {
            sendJson(target.ws, {
              type: 'relay',
              fromPeerId: peerId,
              payload: msg.payload,
            });
          }
        }
      }
    });

    ws.on('close', () => {
      removePeerFromRoom(peerId, false);
      clients.delete(peerId);
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd || !fs.existsSync(distDir)) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*splat', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`NoMercyUno server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
