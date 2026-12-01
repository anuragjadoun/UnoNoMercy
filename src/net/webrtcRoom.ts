import { ClientAction, GameState, LobbyPlayer, PublicRoomSummary, TransportKind } from '../types/uno';

export interface PeerConnectionInfo {
  peerId: string;
  name: string;
  avatarIndex: number;
  transport: TransportKind;
}

export interface RoomClientCallbacks {
  onRoomsList: (rooms: PublicRoomSummary[]) => void;
  onRoomCreated: (roomCode: string, peerId: string) => void;
  onRoomJoined: (roomCode: string, peerId: string, hostId: string, hostName: string) => void;
  onJoinError: (message: string) => void;
  onRoomClosed: (reason: string) => void;
  onPeerJoined: (peer: PeerConnectionInfo) => void;
  onPeerRejoined?: (peer: PeerConnectionInfo & { previousPeerId: string }) => void;
  onPeerNameUpdated: (peerId: string, name: string) => void;
  onPeerAvatarUpdated: (peerId: string, avatarIndex: number) => void;
  onPeerTransportUpdated: (peerId: string, transport: TransportKind) => void;
  onPeerLeft: (peerId: string) => void;
  onLobbySync: (players: LobbyPlayer[]) => void;
  onStateSync: (state: GameState) => void;
  onClientAction: (action: ClientAction) => void;
  onActionError: (message: string) => void;
  onConnectionStatus: (connected: boolean) => void;
}

interface PeerLink {
  pc: RTCPeerConnection | null;
  dc: RTCDataChannel | null;
  transport: 'webrtc' | 'relay';
  fallbackTimer: number | null;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:global.stun.twilio.com:3478' },
  ],
  iceCandidatePoolSize: 10,
};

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

export class WebRtcRoomClient {
  private ws: WebSocket | null = null;
  private callbacks: RoomClientCallbacks;
  private myPeerId = '';
  private isHost = false;
  private isOfflineHotspot = false;
  private hostPeerId = '';
  private hostName = 'Host';
  private roomCode = '';
  private peers = new Map<string, PeerLink>();
  private pendingHotspotHostPeer: { peerId: string; pc: RTCPeerConnection; dc: RTCDataChannel } | null = null;
  private hotspotGuestLink: { pc: RTCPeerConnection; dc: RTCDataChannel | null } | null = null;
  private reconnectTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private joinRetryTimer: number | null = null;
  private pendingJoinAttempt: {
    roomCode: string;
    name: string;
    avatarIndex: number;
    rejoin: boolean;
    previousPeerId: string;
    retriesLeft: number;
  } | null = null;
  private pendingRoomConfirm: {
    roomCode: string;
    peerId: string;
    hostId: string;
    hostName: string;
    playerName: string;
    avatarIndex: number;
  } | null = null;
  private pendingWsQueue: unknown[] = [];
  private closedManually = false;

  constructor(callbacks: RoomClientCallbacks) {
    this.callbacks = callbacks;
    this.connectWs();
    this.startHeartbeat();
  }

  private startHeartbeat() {
    if (this.heartbeatTimer !== null) return;
    this.heartbeatTimer = window.setInterval(() => {
      if (this.closedManually) return;
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'PING' }));
      }
      for (const link of this.peers.values()) {
        if (link.dc && link.dc.readyState === 'open') {
          try {
            link.dc.send(JSON.stringify({ kind: 'PING' }));
          } catch {
            // Ignore transient send error
          }
        }
      }
    }, 4000);
  }

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  private connectWs() {
    if (this.closedManually) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const ws = new WebSocket(this.getWsUrl());
    this.ws = ws;

    ws.onopen = () => {
      this.callbacks.onConnectionStatus(true);
      this.sendWs({ type: 'list_rooms' });
      if (this.isHost && this.roomCode && !this.isOfflineHotspot) {
        ws.send(
          JSON.stringify({
            type: 'create_room',
            name: this.hostName,
            preferredPin: this.roomCode,
            reclaim: true,
          })
        );
      }
      while (this.pendingWsQueue.length > 0) {
        const queued = this.pendingWsQueue.shift();
        if (queued !== undefined && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(queued));
        }
      }
    };

    ws.onmessage = async (event) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'welcome') {
        this.myPeerId = String(msg.peerId || '');
        return;
      }

      if (type === 'PONG') {
        return;
      }

      if (type === 'rooms_list') {
        this.callbacks.onRoomsList((msg.rooms as PublicRoomSummary[]) || []);
        return;
      }

      if (type === 'room_created') {
        this.isHost = true;
        this.isOfflineHotspot = false;
        this.roomCode = String(msg.roomCode || '');
        this.myPeerId = String(msg.peerId || this.myPeerId);
        this.hostPeerId = this.myPeerId;
        this.callbacks.onRoomCreated(this.roomCode, this.myPeerId);
        return;
      }

      if (type === 'room_joined') {
        this.isHost = false;
        this.isOfflineHotspot = false;
        this.roomCode = String(msg.roomCode || '');
        this.myPeerId = String(msg.peerId || this.myPeerId);
        this.hostPeerId = String(msg.hostId || '');
        const hostName = String(msg.hostName || 'Host');
        const attempt = this.pendingJoinAttempt;
        this.pendingJoinAttempt = null;
        if (this.joinRetryTimer !== null) {
          clearTimeout(this.joinRetryTimer);
          this.joinRetryTimer = null;
        }
        this.pendingRoomConfirm = {
          roomCode: this.roomCode,
          peerId: this.myPeerId,
          hostId: this.hostPeerId,
          hostName,
          playerName: attempt?.name || 'Player',
          avatarIndex: attempt?.avatarIndex ?? 0,
        };
        this.initiateWebRtcToPeer(this.hostPeerId);
        // Send explicit JOIN_REQUEST to Host over active transport
        this.sendToPeer(this.hostPeerId, {
          kind: 'JOIN_REQUEST',
          player: {
            id: this.myPeerId,
            name: attempt?.name || 'Player',
            avatarIndex: attempt?.avatarIndex ?? 0,
          },
        });
        return;
      }

      if (type === 'join_error') {
        const code = String(msg.code || '');
        const message = String(
          msg.message ||
            "Room not found. Double-check the 4-digit PIN and make sure the host's screen is open."
        );
        if (
          code === 'peer-unavailable' &&
          this.pendingJoinAttempt &&
          this.pendingJoinAttempt.retriesLeft > 0
        ) {
          this.pendingJoinAttempt.retriesLeft -= 1;
          const retry = this.pendingJoinAttempt;
          if (this.joinRetryTimer !== null) clearTimeout(this.joinRetryTimer);
          this.joinRetryTimer = window.setTimeout(() => {
            this.joinRetryTimer = null;
            if (!this.pendingJoinAttempt) return;
            this.sendWs({
              type: 'join_room',
              roomCode: retry.roomCode,
              name: retry.name,
              avatarIndex: retry.avatarIndex,
              rejoin: retry.rejoin,
              previousPeerId: retry.previousPeerId,
            });
          }, 1500);
          return;
        }
        this.pendingJoinAttempt = null;
        this.pendingRoomConfirm = null;
        this.callbacks.onJoinError(message);
        return;
      }

      if (type === 'room_closed') {
        this.cleanupAllPeers();
        this.roomCode = '';
        this.isHost = false;
        this.pendingJoinAttempt = null;
        this.pendingRoomConfirm = null;
        this.callbacks.onRoomClosed(String(msg.reason || 'Host closed the table.'));
        return;
      }

      if (type === 'peer_joined') {
        const peerId = String(msg.peerId || '');
        const name = String(msg.name || 'Player');
        const avatarIndex = Number.isFinite(Number(msg.avatarIndex)) ? Number(msg.avatarIndex) : 0;
        this.ensurePeerLink(peerId);
        this.callbacks.onPeerJoined({ peerId, name, avatarIndex, transport: 'relay' });
        return;
      }

      if (type === 'peer_rejoined') {
        const peerId = String(msg.peerId || '');
        const previousPeerId = String(msg.previousPeerId || '');
        const name = String(msg.name || 'Player');
        const avatarIndex = Number.isFinite(Number(msg.avatarIndex)) ? Number(msg.avatarIndex) : 0;
        this.ensurePeerLink(peerId);
        if (this.callbacks.onPeerRejoined) {
          this.callbacks.onPeerRejoined({
            peerId,
            previousPeerId,
            name,
            avatarIndex,
            transport: 'relay',
          });
        } else {
          this.callbacks.onPeerJoined({ peerId, name, avatarIndex, transport: 'relay' });
        }
        return;
      }

      if (type === 'peer_name_updated') {
        const peerId = String(msg.peerId || '');
        const name = String(msg.name || 'Player');
        this.callbacks.onPeerNameUpdated(peerId, name);
        return;
      }

      if (type === 'peer_avatar_updated') {
        const peerId = String(msg.peerId || '');
        const avatarIndex = Number.isFinite(Number(msg.avatarIndex)) ? Number(msg.avatarIndex) : 0;
        this.callbacks.onPeerAvatarUpdated(peerId, avatarIndex);
        return;
      }

      if (type === 'peer_left') {
        const peerId = String(msg.peerId || '');
        this.cleanupPeer(peerId);
        this.callbacks.onPeerLeft(peerId);
        return;
      }

      if (type === 'signal') {
        const fromPeerId = String(msg.fromPeerId || '');
        await this.handleSignal(fromPeerId, msg.signal as Record<string, unknown>);
        return;
      }

      if (type === 'relay') {
        this.handleDataMessage(msg.payload as Record<string, unknown>);
      }
    };

    ws.onclose = () => {
      this.callbacks.onConnectionStatus(false);
      if (!this.closedManually) {
        this.reconnectTimer = window.setTimeout(() => this.connectWs(), 1500);
      }
    };
  }

  private sendWs(data: unknown) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
      return;
    }
    if (!this.closedManually) {
      this.pendingWsQueue.push(data);
      if (!this.ws || this.ws.readyState === WebSocket.CLOSED || this.ws.readyState === WebSocket.CLOSING) {
        this.connectWs();
      }
    }
  }

  private ensurePeerLink(peerId: string): PeerLink {
    let link = this.peers.get(peerId);
    if (!link) {
      link = { pc: null, dc: null, transport: 'relay', fallbackTimer: null };
      this.peers.set(peerId, link);
    }
    return link;
  }

  private async initiateWebRtcToPeer(targetPeerId: string) {
    if (typeof RTCPeerConnection === 'undefined') return;
    const link = this.ensurePeerLink(targetPeerId);
    const pc = new RTCPeerConnection(RTC_CONFIG);
    link.pc = pc;

    const dc = pc.createDataChannel('uno-game', { ordered: true });
    link.dc = dc;
    this.attachDataChannelHandlers(targetPeerId, dc, link);

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.sendWs({
          type: 'signal',
          targetPeerId,
          signal: { kind: 'ice', candidate: event.candidate },
        });
      }
    };

    link.fallbackTimer = window.setTimeout(() => {
      if (link.transport !== 'webrtc') {
        this.callbacks.onPeerTransportUpdated(targetPeerId, 'relay');
      }
    }, 2500);

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.sendWs({
        type: 'signal',
        targetPeerId,
        signal: { kind: 'offer', sdp: offer },
      });
    } catch {
      link.transport = 'relay';
    }
  }

  private async handleSignal(fromPeerId: string, signal: Record<string, unknown>) {
    if (typeof RTCPeerConnection === 'undefined') return;
    const link = this.ensurePeerLink(fromPeerId);

    if (signal.kind === 'offer') {
      const pc = new RTCPeerConnection(RTC_CONFIG);
      link.pc = pc;

      pc.ondatachannel = (event) => {
        link.dc = event.channel;
        this.attachDataChannelHandlers(fromPeerId, event.channel, link);
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          this.sendWs({
            type: 'signal',
            targetPeerId: fromPeerId,
            signal: { kind: 'ice', candidate: event.candidate },
          });
        }
      };

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp as RTCSessionDescriptionInit));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.sendWs({
          type: 'signal',
          targetPeerId: fromPeerId,
          signal: { kind: 'answer', sdp: answer },
        });
      } catch {
        link.transport = 'relay';
      }
      return;
    }

    if (signal.kind === 'answer' && link.pc) {
      try {
        await link.pc.setRemoteDescription(new RTCSessionDescription(signal.sdp as RTCSessionDescriptionInit));
      } catch {
        link.transport = 'relay';
      }
      return;
    }

    if (signal.kind === 'ice' && link.pc && signal.candidate) {
      try {
        await link.pc.addIceCandidate(new RTCIceCandidate(signal.candidate as RTCIceCandidateInit));
      } catch {
        // Ignore late candidates
      }
    }
  }

  private attachDataChannelHandlers(peerId: string, dc: RTCDataChannel, link: PeerLink) {
    dc.onopen = () => {
      link.transport = 'webrtc';
      if (link.fallbackTimer) {
        clearTimeout(link.fallbackTimer);
        link.fallbackTimer = null;
      }
      this.callbacks.onPeerTransportUpdated(peerId, 'webrtc');
    };

    dc.onclose = () => {
      if (!this.isOfflineHotspot) {
        link.transport = 'relay';
        this.callbacks.onPeerTransportUpdated(peerId, 'relay');
      }
    };

    dc.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        this.handleDataMessage(payload);
      } catch {
        // Ignore malformed
      }
    };
  }

  // --- OFFLINE HOTSPOT ZERO-INTERNET HANDSHAKE ---

  public createHotspotRoom(): { roomCode: string; peerId: string } {
    this.cleanupAllPeers();
    this.isHost = true;
    this.isOfflineHotspot = true;
    const pin = String(1000 + Math.floor(Math.random() * 9000));
    const peerId = 'hs_host_' + Math.random().toString(36).slice(2, 8);
    this.roomCode = pin;
    this.myPeerId = peerId;
    this.hostPeerId = peerId;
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

    const link: PeerLink = { pc, dc, transport: 'webrtc', fallbackTimer: null };
    this.peers.set(peerId, link);

    dc.onopen = () => {
      this.callbacks.onPeerJoined({
        peerId,
        name: parsed.name || 'Friend',
        avatarIndex: parsed.avatarIndex ?? 0,
        transport: 'webrtc',
      });
    };
    dc.onclose = () => {
      this.cleanupPeer(peerId);
      this.callbacks.onPeerLeft(peerId);
    };
    dc.onmessage = (event) => {
      try {
        this.handleDataMessage(JSON.parse(event.data));
      } catch {
        // Ignore malformed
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

    this.cleanupAllPeers();
    this.isHost = false;
    this.isOfflineHotspot = true;
    this.roomCode = parsed.pin;
    this.myPeerId = parsed.peerId;
    this.hostPeerId = parsed.hostId;

    const pc = new RTCPeerConnection(HOTSPOT_RTC_CONFIG);
    this.hotspotGuestLink = { pc, dc: null };

    const link: PeerLink = { pc, dc: null, transport: 'webrtc', fallbackTimer: null };
    this.peers.set(this.hostPeerId, link);

    pc.ondatachannel = (event) => {
      const dc = event.channel;
      link.dc = dc;
      if (this.hotspotGuestLink) this.hotspotGuestLink.dc = dc;
      this.attachDataChannelHandlers(this.hostPeerId, dc, link);
      dc.onopen = () => {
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

  private confirmPendingGuestRoom(roomState?: LobbyPlayer[]) {
    if (this.pendingRoomConfirm) {
      const c = this.pendingRoomConfirm;
      this.pendingRoomConfirm = null;
      this.callbacks.onRoomJoined(c.roomCode, c.peerId, c.hostId, c.hostName);
    }
    if (roomState) {
      this.callbacks.onLobbySync(roomState);
    }
  }

  private handleDataMessage(payload: Record<string, unknown>) {
    const kind = String(payload.kind || '');
    if (kind === 'PING') {
      return;
    }
    if (kind === 'JOIN_REQUEST' && payload.player && this.isHost) {
      const p = payload.player as { id: string; name: string; avatarIndex: number };
      this.ensurePeerLink(p.id);
      this.callbacks.onPeerJoined({
        peerId: p.id,
        name: p.name || 'Player',
        avatarIndex: Number.isFinite(Number(p.avatarIndex)) ? Number(p.avatarIndex) : 0,
        transport: this.peers.get(p.id)?.transport || 'relay',
      });
      return;
    }
    if (kind === 'JOIN_ACCEPTED') {
      this.confirmPendingGuestRoom(payload.roomState as LobbyPlayer[] | undefined);
      return;
    }
    if (kind === 'LOBBY_SYNC' && payload.players) {
      this.confirmPendingGuestRoom(payload.players as LobbyPlayer[]);
    } else if ((kind === 'STATE_SYNC' || kind === 'GAME_START') && payload.state) {
      this.confirmPendingGuestRoom();
      this.callbacks.onStateSync(payload.state as GameState);
    } else if (kind === 'CLIENT_ACTION' && payload.action) {
      this.callbacks.onClientAction(payload.action as ClientAction);
    } else if (kind === 'ACTION_ERROR' && payload.message) {
      this.callbacks.onActionError(String(payload.message));
    } else if (kind === 'HOTSPOT_NAME' && payload.peerId && payload.name) {
      this.callbacks.onPeerNameUpdated(String(payload.peerId), String(payload.name));
    } else if (kind === 'HOTSPOT_AVATAR' && payload.peerId && payload.avatarIndex !== undefined) {
      this.callbacks.onPeerAvatarUpdated(String(payload.peerId), Number(payload.avatarIndex));
    }
  }

  private sendToPeer(peerId: string, payload: unknown) {
    const link = this.peers.get(peerId);
    if (link && link.dc && link.dc.readyState === 'open') {
      link.dc.send(JSON.stringify(payload));
    } else if (!this.isOfflineHotspot) {
      this.sendWs({
        type: 'relay',
        targetPeerId: peerId,
        payload,
      });
    }
  }

  public refreshRooms() {
    this.sendWs({ type: 'list_rooms' });
  }

  public createRoom(name: string, preferredPin?: string, inGame = false, reclaim = false) {
    this.isHost = true;
    this.isOfflineHotspot = false;
    this.hostName = name;
    if (preferredPin) this.roomCode = preferredPin;
    this.sendWs({ type: 'create_room', name, preferredPin, inGame, reclaim });
  }

  public joinRoom(
    roomCode: string,
    name: string,
    avatarIndex: number,
    rejoin = false,
    previousPeerId = ''
  ) {
    const cleanPin = roomCode.replace(/\D/g, '').trim().slice(0, 4);
    if (this.joinRetryTimer !== null) {
      clearTimeout(this.joinRetryTimer);
      this.joinRetryTimer = null;
    }
    this.pendingJoinAttempt = {
      roomCode: cleanPin,
      name,
      avatarIndex,
      rejoin,
      previousPeerId,
      retriesLeft: 2,
    };
    this.sendWs({
      type: 'join_room',
      roomCode: cleanPin,
      name,
      avatarIndex,
      rejoin,
      previousPeerId,
    });
  }

  public setRoomInGame(inGame: boolean) {
    if (this.isHost && !this.isOfflineHotspot) {
      this.sendWs({ type: 'set_room_in_game', inGame });
    }
  }

  public leaveRoom() {
    if (this.joinRetryTimer !== null) {
      clearTimeout(this.joinRetryTimer);
      this.joinRetryTimer = null;
    }
    this.pendingJoinAttempt = null;
    this.pendingRoomConfirm = null;
    this.cleanupAllPeers();
    const wasHotspot = this.isOfflineHotspot;
    this.roomCode = '';
    this.isHost = false;
    this.isOfflineHotspot = false;
    if (!wasHotspot) {
      this.sendWs({ type: 'leave_room' });
    }
  }

  public updateName(name: string) {
    if (this.isHost) this.hostName = name;
    if (this.isOfflineHotspot) {
      if (!this.isHost && this.hostPeerId) {
        this.sendToPeer(this.hostPeerId, { kind: 'HOTSPOT_NAME', peerId: this.myPeerId, name });
      }
      return;
    }
    this.sendWs({ type: 'update_name', name });
  }

  public updateAvatar(avatarIndex: number) {
    if (this.isOfflineHotspot) {
      if (!this.isHost && this.hostPeerId) {
        this.sendToPeer(this.hostPeerId, {
          kind: 'HOTSPOT_AVATAR',
          peerId: this.myPeerId,
          avatarIndex,
        });
      }
      return;
    }
    this.sendWs({ type: 'update_avatar', avatarIndex });
  }

  public sendJoinAccepted(peerId: string, roomState: LobbyPlayer[]) {
    if (!this.isHost) return;
    this.sendToPeer(peerId, { kind: 'JOIN_ACCEPTED', roomState });
  }

  public broadcastLobby(players: LobbyPlayer[]) {
    if (!this.isHost) return;
    const payload = { kind: 'LOBBY_SYNC', players };
    for (const peerId of this.peers.keys()) {
      this.sendToPeer(peerId, payload);
    }
  }

  public broadcastGameStart(state: GameState) {
    if (!this.isHost) return;
    const payload = { kind: 'GAME_START', state };
    for (const peerId of this.peers.keys()) {
      this.sendToPeer(peerId, payload);
    }
  }

  public broadcastState(state: GameState) {
    if (!this.isHost) return;
    const payload = { kind: 'STATE_SYNC', state };
    for (const peerId of this.peers.keys()) {
      this.sendToPeer(peerId, payload);
    }
  }

  public sendActionToHost(action: ClientAction) {
    if (this.isHost || !this.hostPeerId) return;
    this.sendToPeer(this.hostPeerId, { kind: 'CLIENT_ACTION', action });
  }

  public sendErrorToPeer(peerId: string, message: string) {
    if (!this.isHost) return;
    this.sendToPeer(peerId, { kind: 'ACTION_ERROR', message });
  }

  private cleanupPeer(peerId: string) {
    const link = this.peers.get(peerId);
    if (!link) return;
    if (link.fallbackTimer) clearTimeout(link.fallbackTimer);
    try {
      link.dc?.close();
      link.pc?.close();
    } catch {
      // Ignore cleanup error
    }
    this.peers.delete(peerId);
  }

  private cleanupAllPeers() {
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
    for (const id of Array.from(this.peers.keys())) {
      this.cleanupPeer(id);
    }
  }

  public destroy() {
    this.closedManually = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    if (this.joinRetryTimer) clearTimeout(this.joinRetryTimer);
    this.cleanupAllPeers();
    this.ws?.close();
  }
}
