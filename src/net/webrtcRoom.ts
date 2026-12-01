import { ClientAction, GameState, LobbyPlayer, PublicRoomSummary, TransportKind } from '../types/uno';

export interface PeerConnectionInfo {
  peerId: string;
  name: string;
  transport: TransportKind;
}

export interface RoomClientCallbacks {
  onRoomsList: (rooms: PublicRoomSummary[]) => void;
  onRoomCreated: (roomCode: string, peerId: string) => void;
  onRoomJoined: (roomCode: string, peerId: string, hostId: string, hostName: string) => void;
  onJoinError: (message: string) => void;
  onRoomClosed: (reason: string) => void;
  onPeerJoined: (peer: PeerConnectionInfo) => void;
  onPeerNameUpdated: (peerId: string, name: string) => void;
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
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export class WebRtcRoomClient {
  private ws: WebSocket | null = null;
  private callbacks: RoomClientCallbacks;
  private myPeerId = '';
  private isHost = false;
  private hostPeerId = '';
  private roomCode = '';
  private peers = new Map<string, PeerLink>();
  private reconnectTimer: number | null = null;
  private closedManually = false;

  constructor(callbacks: RoomClientCallbacks) {
    this.callbacks = callbacks;
    this.connectWs();
  }

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  private connectWs() {
    if (this.closedManually) return;
    const ws = new WebSocket(this.getWsUrl());
    this.ws = ws;

    ws.onopen = () => {
      this.callbacks.onConnectionStatus(true);
      this.sendWs({ type: 'list_rooms' });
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

      if (type === 'rooms_list') {
        this.callbacks.onRoomsList((msg.rooms as PublicRoomSummary[]) || []);
        return;
      }

      if (type === 'room_created') {
        this.isHost = true;
        this.roomCode = String(msg.roomCode || '');
        this.myPeerId = String(msg.peerId || this.myPeerId);
        this.hostPeerId = this.myPeerId;
        this.callbacks.onRoomCreated(this.roomCode, this.myPeerId);
        return;
      }

      if (type === 'room_joined') {
        this.isHost = false;
        this.roomCode = String(msg.roomCode || '');
        this.myPeerId = String(msg.peerId || this.myPeerId);
        this.hostPeerId = String(msg.hostId || '');
        const hostName = String(msg.hostName || 'Host');
        this.callbacks.onRoomJoined(this.roomCode, this.myPeerId, this.hostPeerId, hostName);
        // Guest initiates WebRTC offer to Host
        this.initiateWebRtcToPeer(this.hostPeerId);
        return;
      }

      if (type === 'join_error') {
        this.callbacks.onJoinError(String(msg.message || 'Could not join room.'));
        return;
      }

      if (type === 'room_closed') {
        this.cleanupAllPeers();
        this.roomCode = '';
        this.isHost = false;
        this.callbacks.onRoomClosed(String(msg.reason || 'Room closed.'));
        return;
      }

      if (type === 'peer_joined') {
        const peerId = String(msg.peerId || '');
        const name = String(msg.name || 'Player');
        // Host registers peer; starts with relay-ready fallback until WebRTC DataChannel opens
        this.ensurePeerLink(peerId);
        this.callbacks.onPeerJoined({ peerId, name, transport: 'relay' });
        return;
      }

      if (type === 'peer_name_updated') {
        const peerId = String(msg.peerId || '');
        const name = String(msg.name || 'Player');
        this.callbacks.onPeerNameUpdated(peerId, name);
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
        this.reconnectTimer = window.setTimeout(() => this.connectWs(), 2000);
      }
    };
  }

  private sendWs(data: unknown) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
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

    // Fallback timeout: if WebRTC ICE doesn't open within 2.5s, keep relay active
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
        // Ignore late/invalid candidates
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
      link.transport = 'relay';
      this.callbacks.onPeerTransportUpdated(peerId, 'relay');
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

  private handleDataMessage(payload: Record<string, unknown>) {
    const kind = String(payload.kind || '');
    if (kind === 'LOBBY_SYNC' && payload.players) {
      this.callbacks.onLobbySync(payload.players as LobbyPlayer[]);
    } else if (kind === 'STATE_SYNC' && payload.state) {
      this.callbacks.onStateSync(payload.state as GameState);
    } else if (kind === 'CLIENT_ACTION' && payload.action) {
      this.callbacks.onClientAction(payload.action as ClientAction);
    } else if (kind === 'ACTION_ERROR' && payload.message) {
      this.callbacks.onActionError(String(payload.message));
    }
  }

  private sendToPeer(peerId: string, payload: unknown) {
    const link = this.peers.get(peerId);
    if (link && link.dc && link.dc.readyState === 'open') {
      link.dc.send(JSON.stringify(payload));
    } else {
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

  public createRoom(name: string) {
    this.sendWs({ type: 'create_room', name });
  }

  public joinRoom(roomCode: string, name: string) {
    this.sendWs({ type: 'join_room', roomCode, name });
  }

  public setRoomInGame(inGame: boolean) {
    if (this.isHost) {
      this.sendWs({ type: 'set_room_in_game', inGame });
    }
  }

  public leaveRoom() {
    this.cleanupAllPeers();
    this.roomCode = '';
    this.isHost = false;
    this.sendWs({ type: 'leave_room' });
  }

  public updateName(name: string) {
    this.sendWs({ type: 'update_name', name });
  }

  public broadcastLobby(players: LobbyPlayer[]) {
    if (!this.isHost) return;
    const payload = { kind: 'LOBBY_SYNC', players };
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
    for (const id of Array.from(this.peers.keys())) {
      this.cleanupPeer(id);
    }
  }

  public destroy() {
    this.closedManually = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.cleanupAllPeers();
    this.ws?.close();
  }
}
