import mqtt, { MqttClient } from 'mqtt';
import { ClientAction, GameState, LobbyPlayer, TransportKind } from '../types/uno';

export type ConnectionStatus = 'connecting' | 'online' | 'offline';

export interface PeerConnectionInfo {
  peerId: string;
  name: string;
  avatarIndex: number;
  transport: TransportKind;
}

export interface RoomClientCallbacks {
  onConnectionStatus: (status: ConnectionStatus) => void;
  onRoomCreated: (roomCode: string, peerId: string) => void;
  onCreateError: (message: string) => void;
  onRoomJoined: (roomCode: string, peerId: string, hostId: string, hostName: string) => void;
  onJoinError: (message: string) => void;
  onRoomClosed: (reason: string) => void;
  onPeerJoined: (peer: PeerConnectionInfo) => void;
  onPeerRejoined?: (peer: PeerConnectionInfo & { previousPeerId: string }) => void;
  onPeerNameUpdated: (peerId: string, name: string) => void;
  onPeerAvatarUpdated: (peerId: string, avatarIndex: number) => void;
  onPeerLeft: (peerId: string) => void;
  onLobbySync: (
    players: LobbyPlayer[],
    bonusZeroSevenEnabled?: boolean,
    turnTimerEnabled?: boolean
  ) => void;
  onStateSync: (state: GameState) => void;
  onClientAction: (action: ClientAction) => void;
  onActionError: (message: string) => void;
}

const BROKER_URLS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];

const TOPIC_PREFIX = 'nomercyuno/v1/room';

const HOTSPOT_RTC_CONFIG: RTCConfiguration = {
  iceServers: [],
};

function encodeCode(obj: unknown): string {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function decodeCode<T>(raw: string): T | null {
  try {
    const clean = raw.trim().replace(/\s+/g, '');
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  } catch {
    return null;
  }
}

function waitForIceGathering(pc: RTCPeerConnection, timeoutMs = 800): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      pc.removeEventListener('icegatheringstatechange', onState);
      resolve();
    }, timeoutMs);

    const onState = () => {
      if (pc.iceGatheringState === 'complete') {
        window.clearTimeout(timer);
        pc.removeEventListener('icegatheringstatechange', onState);
        resolve();
      }
    };
    pc.addEventListener('icegatheringstatechange', onState);
  });
}

function createClientId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return 'nmu_' + crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  }
  return 'nmu_' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4);
}

interface HotspotLink {
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
}

export class MqttRoomClient {
  private callbacks: RoomClientCallbacks;
  private client: MqttClient | null = null;
  private brokerIndex = 0;
  private connectionState: ConnectionStatus = 'connecting';
  private myPeerId: string = createClientId();
  private isHost = false;
  private isOfflineHotspot = false;
  private hostPeerId = '';
  private roomCode = '';
  private activeTopic = '';
  private inGame = false;
  private joinedConfirmed = false;
  private closedManually = false;

  private connectAttemptTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private connectWaiters: Array<{ resolve: () => void; reject: (err: Error) => void }> = [];

  private lobbyBroadcastTimer: number | null = null;
  private latestLobbyPlayers: LobbyPlayer[] = [];
  private latestBonusZeroSevenEnabled = true;
  private latestTurnTimerEnabled = false;
  private latestGameState: GameState | null = null;
  private txSeq = 0;
  private lastHostSeq = -1;

  private joinRetryTimer: number | null = null;
  private joinTimeoutTimer: number | null = null;

  // Offline (Zero Data) Hotspot direct connections
  private hotspotPeers = new Map<string, HotspotLink>();
  private pendingHotspotHostPeer: { peerId: string; pc: RTCPeerConnection; dc: RTCDataChannel } | null = null;
  private hotspotGuestLink: HotspotLink | null = null;

  constructor(callbacks: RoomClientCallbacks) {
    this.callbacks = callbacks;
    this.connectBroker(0);
  }

  private topicFor(pin: string): string {
    return `${TOPIC_PREFIX}/${pin}`;
  }

  private setStatus(status: ConnectionStatus) {
    this.connectionState = status;
    this.callbacks.onConnectionStatus(status);
  }

  private clearConnectAttemptTimer() {
    if (this.connectAttemptTimer !== null) {
      window.clearTimeout(this.connectAttemptTimer);
      this.connectAttemptTimer = null;
    }
  }

  private resolveConnectWaiters() {
    const waiters = this.connectWaiters.splice(0);
    for (const w of waiters) w.resolve();
  }

  private rejectConnectWaiters(message: string) {
    const waiters = this.connectWaiters.splice(0);
    for (const w of waiters) w.reject(new Error(message));
  }

  private connectBroker(index: number) {
    if (this.closedManually) return;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.clearConnectAttemptTimer();

    if (this.client) {
      try {
        this.client.removeAllListeners();
        this.client.end(true);
      } catch {
        // Ignore cleanup error
      }
      this.client = null;
    }

    this.brokerIndex = index % BROKER_URLS.length;
    const brokerUrl = BROKER_URLS[this.brokerIndex];
    this.setStatus('connecting');

    let settled = false;
    const client = mqtt.connect(brokerUrl, {
      clientId: this.myPeerId,
      clean: true,
      keepalive: 25,
      connectTimeout: 3500,
      reconnectPeriod: 0,
    });
    this.client = client;

    const failThisAttempt = () => {
      if (settled || this.closedManually) return;
      settled = true;
      this.clearConnectAttemptTimer();
      try {
        client.removeAllListeners();
        client.end(true);
      } catch {
        // Ignore
      }
      if (this.client === client) {
        this.client = null;
      }

      const nextIndex = this.brokerIndex + 1;
      if (nextIndex < BROKER_URLS.length) {
        // Automatic failover to secondary broker
        this.connectBroker(nextIndex);
      } else {
        // Both brokers unreachable
        this.setStatus('offline');
        this.rejectConnectWaiters(
          'Could not reach game network. Check your internet connection or use Playing Offline (Zero Data).'
        );
        this.reconnectTimer = window.setTimeout(() => {
          this.connectBroker(0);
        }, 4000);
      }
    };

    this.connectAttemptTimer = window.setTimeout(failThisAttempt, 3800);

    client.on('connect', () => {
      if (settled || this.closedManually) return;
      settled = true;
      this.clearConnectAttemptTimer();
      this.setStatus('online');
      this.resolveConnectWaiters();

      if (this.activeTopic && !this.isOfflineHotspot) {
        client.subscribe(this.activeTopic, { qos: 1 }, () => {
          if (this.isHost && !this.inGame && this.latestLobbyPlayers.length > 0) {
            this.publishLobbyState();
          } else if (this.isHost && this.inGame && this.latestGameState) {
            this.publishRoomMessage({
              type: 'GAME_STATE',
              hostId: this.myPeerId,
              seq: ++this.txSeq,
              state: this.latestGameState,
            });
          }
        });
      }
    });

    client.on('message', (_topic, payload) => {
      try {
        const parsed = JSON.parse(payload.toString()) as Record<string, unknown>;
        this.handleRoomMessage(parsed);
      } catch {
        // Ignore malformed packets
      }
    });

    client.on('error', () => {
      if (!settled) {
        failThisAttempt();
      }
    });

    client.on('close', () => {
      if (this.closedManually) return;
      if (!settled) {
        failThisAttempt();
      } else if (this.client === client) {
        this.setStatus('connecting');
        this.reconnectTimer = window.setTimeout(() => {
          this.connectBroker(this.brokerIndex);
        }, 1200);
      }
    });
  }

  private ensureConnected(): Promise<void> {
    if (this.client && this.client.connected) {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      this.connectWaiters.push({ resolve, reject });
      if (this.connectionState === 'offline') {
        this.connectBroker(0);
      }
    });
  }

  private publishRoomMessage(data: Record<string, unknown>) {
    if (this.isOfflineHotspot) return;
    if (!this.client || !this.client.connected || !this.activeTopic) return;
    const envelope = {
      ...data,
      senderId: this.myPeerId,
    };
    this.client.publish(this.activeTopic, JSON.stringify(envelope), { qos: 1 });
  }

  private subscribeToTopic(topic: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.client || !this.client.connected) {
        reject(new Error('Not connected'));
        return;
      }
      if (this.activeTopic && this.activeTopic !== topic) {
        this.client.unsubscribe(this.activeTopic);
      }
      this.activeTopic = topic;
      this.client.subscribe(topic, { qos: 1 }, (err) => {
        if (err) {
          reject(err);
        } else {
          resolve();
        }
      });
    });
  }

  private startLobbyBroadcastTimer() {
    if (this.lobbyBroadcastTimer !== null) {
      window.clearInterval(this.lobbyBroadcastTimer);
    }
    this.lobbyBroadcastTimer = window.setInterval(() => {
      if (!this.isHost || this.inGame || !this.roomCode || this.isOfflineHotspot) return;
      if (this.latestLobbyPlayers.length > 0) {
        this.publishLobbyState();
      }
    }, 2000);
  }

  private stopLobbyBroadcastTimer() {
    if (this.lobbyBroadcastTimer !== null) {
      window.clearInterval(this.lobbyBroadcastTimer);
      this.lobbyBroadcastTimer = null;
    }
  }

  private publishLobbyState() {
    if (!this.isHost || this.isOfflineHotspot || this.latestLobbyPlayers.length === 0) return;
    this.publishRoomMessage({
      type: 'ROOM_STATE',
      hostId: this.myPeerId,
      status: 'lobby',
      players: this.latestLobbyPlayers,
      bonusZeroSevenEnabled: this.latestBonusZeroSevenEnabled,
      turnTimerEnabled: this.latestTurnTimerEnabled,
    });
  }

  private clearJoinTimers() {
    if (this.joinRetryTimer !== null) {
      window.clearInterval(this.joinRetryTimer);
      this.joinRetryTimer = null;
    }
    if (this.joinTimeoutTimer !== null) {
      window.clearTimeout(this.joinTimeoutTimer);
      this.joinTimeoutTimer = null;
    }
  }

  // --- ROOM CREATION & JOINING (4-DIGIT PIN OVER MQTT WSS) ---

  public async createRoom(preferredPin?: string, inGame = false): Promise<void> {
    this.cleanupHotspotPeers();
    this.clearJoinTimers();
    const pin =
      preferredPin && /^\d{4}$/.test(preferredPin)
        ? preferredPin
        : String(1000 + Math.floor(Math.random() * 9000));

    try {
      await this.ensureConnected();
      const topic = this.topicFor(pin);
      await this.subscribeToTopic(topic);

      this.isHost = true;
      this.isOfflineHotspot = false;
      this.inGame = inGame;
      this.roomCode = pin;
      this.hostPeerId = this.myPeerId;
      this.joinedConfirmed = true;
      this.lastHostSeq = -1;

      if (!inGame) {
        this.startLobbyBroadcastTimer();
      }
      this.callbacks.onRoomCreated(pin, this.myPeerId);
    } catch {
      this.callbacks.onCreateError(
        'Could not create room right now. Check your internet connection or try Playing Offline (Zero Data).'
      );
    }
  }

  public async joinRoom(
    roomCode: string,
    name: string,
    avatarIndex: number,
    rejoin = false,
    previousPeerId = ''
  ): Promise<void> {
    const cleanPin = roomCode.replace(/\D/g, '').trim().slice(0, 4);
    if (cleanPin.length !== 4) {
      this.callbacks.onJoinError('Please enter a valid 4-digit Room PIN.');
      return;
    }

    this.cleanupHotspotPeers();
    this.clearJoinTimers();

    try {
      await this.ensureConnected();
      const topic = this.topicFor(cleanPin);
      await this.subscribeToTopic(topic);

      this.isHost = false;
      this.isOfflineHotspot = false;
      this.inGame = false;
      this.roomCode = cleanPin;
      this.joinedConfirmed = false;
      this.lastHostSeq = -1;

      const sendJoinReq = () => {
        this.publishRoomMessage({
          type: 'JOIN_REQUEST',
          rejoin,
          previousPeerId,
          player: {
            id: this.myPeerId,
            name,
            avatar: avatarIndex,
            avatarIndex,
          },
        });
      };

      sendJoinReq();

      this.joinRetryTimer = window.setInterval(() => {
        if (this.joinedConfirmed) {
          this.clearJoinTimers();
          return;
        }
        sendJoinReq();
      }, 1500);

      this.joinTimeoutTimer = window.setTimeout(() => {
        if (!this.joinedConfirmed) {
          this.clearJoinTimers();
          if (this.client && this.activeTopic) {
            this.client.unsubscribe(this.activeTopic);
          }
          this.activeTopic = '';
          this.roomCode = '';
          this.callbacks.onJoinError(
            "Room not found. Double-check the 4-digit PIN and make sure the host's screen is open."
          );
        }
      }, 10000);
    } catch {
      this.clearJoinTimers();
      this.callbacks.onJoinError(
        'Could not connect. Check your internet connection or try Playing Offline (Zero Data).'
      );
    }
  }

  public setRoomInGame(inGame: boolean) {
    this.inGame = inGame;
    if (inGame) {
      this.stopLobbyBroadcastTimer();
    } else if (this.isHost && !this.isOfflineHotspot && this.roomCode) {
      this.startLobbyBroadcastTimer();
    }
  }

  public leaveRoom() {
    this.clearJoinTimers();
    this.stopLobbyBroadcastTimer();
    this.latestLobbyPlayers = [];
    this.latestGameState = null;

    if (!this.isOfflineHotspot && this.activeTopic) {
      if (this.isHost) {
        this.publishRoomMessage({
          type: 'ROOM_CLOSED',
          reason: 'Host closed the table.',
        });
      } else {
        this.publishRoomMessage({
          type: 'PLAYER_LEFT',
          playerId: this.myPeerId,
        });
      }
      if (this.client && this.client.connected) {
        this.client.unsubscribe(this.activeTopic);
      }
    }

    this.cleanupHotspotPeers();
    this.activeTopic = '';
    this.roomCode = '';
    this.hostPeerId = '';
    this.isHost = false;
    this.isOfflineHotspot = false;
    this.inGame = false;
    this.joinedConfirmed = false;
    this.lastHostSeq = -1;
  }

  public updateName(name: string) {
    if (this.isHost) return;
    if (this.isOfflineHotspot) {
      if (this.hostPeerId) {
        this.sendToHotspotPeer(this.hostPeerId, {
          type: 'PLAYER_UPDATE',
          playerId: this.myPeerId,
          name,
        });
      }
      return;
    }
    this.publishRoomMessage({
      type: 'PLAYER_UPDATE',
      playerId: this.myPeerId,
      name,
    });
  }

  public updateAvatar(avatarIndex: number) {
    if (this.isHost) return;
    if (this.isOfflineHotspot) {
      if (this.hostPeerId) {
        this.sendToHotspotPeer(this.hostPeerId, {
          type: 'PLAYER_UPDATE',
          playerId: this.myPeerId,
          avatar: avatarIndex,
          avatarIndex,
        });
      }
      return;
    }
    this.publishRoomMessage({
      type: 'PLAYER_UPDATE',
      playerId: this.myPeerId,
      avatar: avatarIndex,
      avatarIndex,
    });
  }

  public broadcastLobby(
    players: LobbyPlayer[],
    bonusZeroSevenEnabled?: boolean,
    turnTimerEnabled?: boolean
  ) {
    if (!this.isHost) return;
    this.latestLobbyPlayers = players;
    if (typeof bonusZeroSevenEnabled === 'boolean') {
      this.latestBonusZeroSevenEnabled = bonusZeroSevenEnabled;
    }
    if (typeof turnTimerEnabled === 'boolean') {
      this.latestTurnTimerEnabled = turnTimerEnabled;
    }
    if (this.isOfflineHotspot) {
      this.broadcastToHotspotPeers({
        type: 'ROOM_STATE',
        hostId: this.myPeerId,
        status: 'lobby',
        players,
        bonusZeroSevenEnabled: this.latestBonusZeroSevenEnabled,
        turnTimerEnabled: this.latestTurnTimerEnabled,
      });
      return;
    }
    this.publishLobbyState();
  }

  public broadcastGameStart(state: GameState) {
    if (!this.isHost) return;
    this.inGame = true;
    this.stopLobbyBroadcastTimer();
    this.latestGameState = state;
    const seq = ++this.txSeq;
    if (this.isOfflineHotspot) {
      this.broadcastToHotspotPeers({ type: 'GAME_STATE', hostId: this.myPeerId, seq, state });
      return;
    }
    this.publishRoomMessage({
      type: 'GAME_STATE',
      hostId: this.myPeerId,
      seq,
      state,
    });
  }

  public broadcastState(state: GameState) {
    if (!this.isHost) return;
    this.latestGameState = state;
    const seq = ++this.txSeq;
    if (this.isOfflineHotspot) {
      this.broadcastToHotspotPeers({ type: 'GAME_STATE', hostId: this.myPeerId, seq, state });
      return;
    }
    this.publishRoomMessage({
      type: 'GAME_STATE',
      hostId: this.myPeerId,
      seq,
      state,
    });
  }

  public sendActionToHost(action: ClientAction) {
    if (this.isHost) return;
    if (this.isOfflineHotspot) {
      if (this.hostPeerId) {
        this.sendToHotspotPeer(this.hostPeerId, { type: 'CLIENT_ACTION', action });
      }
      return;
    }
    this.publishRoomMessage({
      type: 'CLIENT_ACTION',
      action,
    });
  }

  public sendErrorToPeer(peerId: string, message: string) {
    if (!this.isHost) return;
    if (this.isOfflineHotspot) {
      this.sendToHotspotPeer(peerId, {
        type: 'ACTION_ERROR',
        targetPlayerId: peerId,
        message,
      });
      return;
    }
    this.publishRoomMessage({
      type: 'ACTION_ERROR',
      targetPlayerId: peerId,
      message,
    });
  }

  // --- INCOMING MESSAGE DISPATCH ---

  private handleRoomMessage(msg: Record<string, unknown>) {
    const senderId = String(msg.senderId || '');
    if (senderId && senderId === this.myPeerId) {
      return;
    }

    const type = String(msg.type || '');

    if (type === 'JOIN_REQUEST' && this.isHost && msg.player) {
      const p = msg.player as {
        id?: string;
        name?: string;
        avatar?: number;
        avatarIndex?: number;
      };
      const peerId = String(p.id || senderId);
      if (!peerId) return;
      const name = String(p.name || 'Player').trim().slice(0, 18) || 'Player';
      const rawAvatar = p.avatarIndex ?? p.avatar ?? 0;
      const avatarIndex = Number.isFinite(Number(rawAvatar)) ? Number(rawAvatar) : 0;
      const isRejoin = Boolean(msg.rejoin);
      const previousPeerId = String(msg.previousPeerId || '');

      if (isRejoin && this.callbacks.onPeerRejoined) {
        this.callbacks.onPeerRejoined({
          peerId,
          previousPeerId,
          name,
          avatarIndex,
          transport: 'relay',
        });
      } else {
        this.callbacks.onPeerJoined({
          peerId,
          name,
          avatarIndex,
          transport: 'relay',
        });
      }
      if (this.inGame && this.latestGameState) {
        window.setTimeout(() => {
          if (this.latestGameState) {
            this.publishRoomMessage({
              type: 'GAME_STATE',
              hostId: this.myPeerId,
              seq: ++this.txSeq,
              state: this.latestGameState,
            });
          }
        }, 120);
      }
      return;
    }

    if (type === 'PLAYER_UPDATE' && this.isHost) {
      const peerId = String(msg.playerId || senderId);
      if (!peerId) return;
      if (typeof msg.name === 'string' && msg.name.trim()) {
        this.callbacks.onPeerNameUpdated(peerId, msg.name.trim().slice(0, 18));
      }
      const nextAvatar = msg.avatarIndex ?? msg.avatar;
      if (nextAvatar !== undefined && Number.isFinite(Number(nextAvatar))) {
        this.callbacks.onPeerAvatarUpdated(peerId, Number(nextAvatar));
      }
      return;
    }

    if (type === 'PLAYER_LEFT' && this.isHost) {
      const peerId = String(msg.playerId || senderId);
      if (peerId) {
        this.callbacks.onPeerLeft(peerId);
      }
      return;
    }

    if (type === 'CLIENT_ACTION' && this.isHost && msg.action) {
      this.callbacks.onClientAction(msg.action as ClientAction);
      return;
    }

    if (type === 'SYNC_REQUEST' && this.isHost && this.latestGameState) {
      this.publishRoomMessage({
        type: 'GAME_STATE',
        hostId: this.myPeerId,
        seq: ++this.txSeq,
        state: this.latestGameState,
      });
      return;
    }

    // --- GUEST HANDLERS ---
    if (this.isHost) return;

    if (type === 'ROOM_STATE' && Array.isArray(msg.players)) {
      const players = msg.players as LobbyPlayer[];
      const includesMe = players.some((p) => p.id === this.myPeerId);
      if (!this.joinedConfirmed && !includesMe) {
        return;
      }
      const hostId = String(msg.hostId || this.hostPeerId || '');
      const hostName = players.find((p) => p.isHost)?.name || 'Host';
      if (!this.joinedConfirmed) {
        this.joinedConfirmed = true;
        this.hostPeerId = hostId;
        this.clearJoinTimers();
        this.callbacks.onRoomJoined(this.roomCode, this.myPeerId, hostId, hostName);
      }
      const bonusFlag =
        typeof msg.bonusZeroSevenEnabled === 'boolean' ? msg.bonusZeroSevenEnabled : undefined;
      const timerFlag =
        typeof msg.turnTimerEnabled === 'boolean' ? msg.turnTimerEnabled : undefined;
      this.callbacks.onLobbySync(players, bonusFlag, timerFlag);
      return;
    }

    if (type === 'GAME_STATE' && msg.state) {
      const seq = Number(msg.seq);
      if (Number.isFinite(seq)) {
        if (seq < this.lastHostSeq) return;
        this.lastHostSeq = seq;
      }
      const state = msg.state as GameState;
      if (!this.joinedConfirmed) {
        this.joinedConfirmed = true;
        this.clearJoinTimers();
        const hostId = String(msg.hostId || state.players.find((p) => p.isHost)?.id || '');
        const hostName = state.players.find((p) => p.isHost)?.name || 'Host';
        this.hostPeerId = hostId;
        this.callbacks.onRoomJoined(this.roomCode, this.myPeerId, hostId, hostName);
      }
      this.inGame = true;
      this.callbacks.onStateSync(state);
      return;
    }

    if (type === 'ACTION_ERROR' && msg.message) {
      const target = String(msg.targetPlayerId || '');
      if (!target || target === this.myPeerId) {
        this.callbacks.onActionError(String(msg.message));
      }
      return;
    }

    if (type === 'ROOM_CLOSED') {
      this.clearJoinTimers();
      this.stopLobbyBroadcastTimer();
      if (this.client && this.activeTopic) {
        this.client.unsubscribe(this.activeTopic);
      }
      this.activeTopic = '';
      this.roomCode = '';
      this.hostPeerId = '';
      this.isHost = false;
      this.inGame = false;
      this.joinedConfirmed = false;
      this.callbacks.onRoomClosed(String(msg.reason || 'Host closed the table.'));
    }
  }

  // --- OFFLINE HOTSPOT (ZERO DATA) DIRECT INVITE / REPLY ---

  public createHotspotRoom(): { roomCode: string; peerId: string } {
    this.clearJoinTimers();
    this.stopLobbyBroadcastTimer();
    this.cleanupHotspotPeers();
    this.isHost = true;
    this.isOfflineHotspot = true;
    this.inGame = false;
    const pin = String(1000 + Math.floor(Math.random() * 9000));
    const peerId = 'hs_host_' + Math.random().toString(36).slice(2, 8);
    this.roomCode = pin;
    this.myPeerId = peerId;
    this.hostPeerId = peerId;
    this.joinedConfirmed = true;
    return { roomCode: pin, peerId };
  }

  public async createHotspotInviteCode(hostName: string): Promise<string> {
    if (typeof RTCPeerConnection === 'undefined') {
      throw new Error('Direct device connection is unavailable in this browser.');
    }
    if (this.pendingHotspotHostPeer) {
      try {
        this.pendingHotspotHostPeer.dc.close();
        this.pendingHotspotHostPeer.pc.close();
      } catch {
        // Ignore
      }
    }

    const peerId = 'hs_' + Math.random().toString(36).slice(2, 9);
    const pc = new RTCPeerConnection(HOTSPOT_RTC_CONFIG);
    const dc = pc.createDataChannel('uno-game', { ordered: true });
    this.pendingHotspotHostPeer = { peerId, pc, dc };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitForIceGathering(pc, 900);

    return encodeCode({
      pin: this.roomCode,
      hostId: this.myPeerId,
      hostName,
      peerId,
      sdp: pc.localDescription,
    });
  }

  public async acceptHotspotReplyCode(replyCode: string): Promise<void> {
    if (!this.pendingHotspotHostPeer) {
      throw new Error('Generate an invite code first.');
    }

    const parsed = decodeCode<{
      name: string;
      avatarIndex: number;
      sdp: RTCSessionDescriptionInit;
    }>(replyCode);
    if (!parsed || !parsed.sdp) {
      throw new Error('Invalid friend reply code.');
    }

    const { peerId, pc, dc } = this.pendingHotspotHostPeer;
    this.pendingHotspotHostPeer = null;

    this.hotspotPeers.set(peerId, { pc, dc });

    dc.onopen = () => {
      this.callbacks.onPeerJoined({
        peerId,
        name: parsed.name || 'Friend',
        avatarIndex: parsed.avatarIndex ?? 0,
        transport: 'webrtc',
      });
    };
    dc.onclose = () => {
      this.cleanupHotspotPeer(peerId);
      this.callbacks.onPeerLeft(peerId);
    };
    dc.onmessage = (event) => {
      try {
        this.handleRoomMessage(JSON.parse(event.data));
      } catch {
        // Ignore
      }
    };

    await pc.setRemoteDescription(new RTCSessionDescription(parsed.sdp));
  }

  public async joinHotspotWithInviteCode(
    inviteCode: string,
    guestName: string,
    guestAvatarIndex: number
  ): Promise<{ replyCode: string; roomCode: string; peerId: string; hostId: string; hostName: string }> {
    if (typeof RTCPeerConnection === 'undefined') {
      throw new Error('Direct device connection is unavailable in this browser.');
    }

    const parsed = decodeCode<{
      pin: string;
      hostId: string;
      hostName: string;
      peerId: string;
      sdp: RTCSessionDescriptionInit;
    }>(inviteCode);

    if (!parsed || !parsed.sdp || !parsed.pin) {
      throw new Error('Invalid host invite code.');
    }

    this.clearJoinTimers();
    this.cleanupHotspotPeers();
    this.isHost = false;
    this.isOfflineHotspot = true;
    this.inGame = false;
    this.roomCode = parsed.pin;
    this.myPeerId = parsed.peerId;
    this.hostPeerId = parsed.hostId;
    this.joinedConfirmed = false;

    const pc = new RTCPeerConnection(HOTSPOT_RTC_CONFIG);
    this.hotspotGuestLink = { pc, dc: null };
    const link: HotspotLink = { pc, dc: null };
    this.hotspotPeers.set(this.hostPeerId, link);

    pc.ondatachannel = (event) => {
      const dc = event.channel;
      link.dc = dc;
      if (this.hotspotGuestLink) this.hotspotGuestLink.dc = dc;
      dc.onmessage = (msgEvent) => {
        try {
          this.handleRoomMessage(JSON.parse(msgEvent.data));
        } catch {
          // Ignore
        }
      };
      dc.onopen = () => {
        this.joinedConfirmed = true;
        this.callbacks.onRoomJoined(this.roomCode, this.myPeerId, this.hostPeerId, parsed.hostName);
      };
    };

    await pc.setRemoteDescription(new RTCSessionDescription(parsed.sdp));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await waitForIceGathering(pc, 900);

    const replyCode = encodeCode({
      name: guestName,
      avatarIndex: guestAvatarIndex,
      sdp: pc.localDescription,
    });

    return {
      replyCode,
      roomCode: parsed.pin,
      peerId: parsed.peerId,
      hostId: parsed.hostId,
      hostName: parsed.hostName,
    };
  }

  private sendToHotspotPeer(peerId: string, payload: Record<string, unknown>) {
    const link = this.hotspotPeers.get(peerId);
    if (link?.dc && link.dc.readyState === 'open') {
      link.dc.send(JSON.stringify({ ...payload, senderId: this.myPeerId }));
    }
  }

  private broadcastToHotspotPeers(payload: Record<string, unknown>) {
    const serialized = JSON.stringify({ ...payload, senderId: this.myPeerId });
    for (const link of this.hotspotPeers.values()) {
      if (link.dc && link.dc.readyState === 'open') {
        link.dc.send(serialized);
      }
    }
  }

  private cleanupHotspotPeer(peerId: string) {
    const link = this.hotspotPeers.get(peerId);
    if (!link) return;
    try {
      link.dc?.close();
      link.pc.close();
    } catch {
      // Ignore
    }
    this.hotspotPeers.delete(peerId);
  }

  private cleanupHotspotPeers() {
    if (this.pendingHotspotHostPeer) {
      try {
        this.pendingHotspotHostPeer.dc.close();
        this.pendingHotspotHostPeer.pc.close();
      } catch {
        // Ignore
      }
      this.pendingHotspotHostPeer = null;
    }
    if (this.hotspotGuestLink) {
      try {
        this.hotspotGuestLink.dc?.close();
        this.hotspotGuestLink.pc.close();
      } catch {
        // Ignore
      }
      this.hotspotGuestLink = null;
    }
    for (const id of Array.from(this.hotspotPeers.keys())) {
      this.cleanupHotspotPeer(id);
    }
  }

  public destroy() {
    this.closedManually = true;
    this.clearConnectAttemptTimer();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.clearJoinTimers();
    this.stopLobbyBroadcastTimer();
    this.cleanupHotspotPeers();
    if (this.client) {
      try {
        this.client.removeAllListeners();
        this.client.end(true);
      } catch {
        // Ignore
      }
      this.client = null;
    }
  }
}
