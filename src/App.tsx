import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CardColor,
  ClientAction,
  GameState,
  LobbyPlayer,
} from './types/uno';
import {
  applyCallUno,
  applyCatchUno,
  applyDrawCard,
  applyPassTurn,
  applyPlayCard,
  applyPlayCombo,
  applyRoulettePickColor,
  applyTurnTimeout,
  chooseBotMove,
  createInitialGameState,
} from './engine/unoEngine';
import { ConnectionStatus, MqttRoomClient } from './net/mqttRoom';
import { ConnectionMode, LobbyScreen } from './components/LobbyScreen';
import { GameTable } from './components/GameTable';
import { SplashScreen } from './components/SplashScreen';
import { ANIMAL_MASCOTS, pickUniqueAvatarIndex } from './components/PlayerAvatar';
import { useAppInstallAndUpdate } from './hooks/useAppInstallAndUpdate';
import { soundFx } from './audio/soundFx';

const BOT_NAMES = ['Bot Maya', 'Bot Leo', 'Bot Zara', 'Bot Kai', 'Bot Nora', 'Bot Sam', 'Bot Theo'];
const SESSION_STORAGE_KEY = 'nomercyuno_active_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

export interface SavedSession {
  roomCode: string;
  myId: string;
  isHost: boolean;
  playerName: string;
  avatarIndex: number;
  lobbyPlayers: LobbyPlayer[];
  gameState: GameState | null;
  updatedAt: number;
}

function readSavedSession(): SavedSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedSession;
    if (!parsed || !parsed.roomCode || Date.now() - parsed.updatedAt > SESSION_TTL_MS) {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function clearSavedSessionStorage() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage error
  }
}

export default function App() {
  const { isStandalone, triggerInstall } = useAppInstallAndUpdate();
  const [showSplash, setShowSplash] = useState(true);

  const [playerName, setPlayerName] = useState<string>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('uno_player_name') : null;
    return saved || `Player ${Math.floor(10 + Math.random() * 89)}`;
  });

  const [avatarIndex, setAvatarIndex] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('uno_avatar_index');
      const parsed = saved !== null ? Number(saved) : NaN;
      if (Number.isInteger(parsed) && parsed >= 0 && parsed < ANIMAL_MASCOTS.length) {
        return parsed;
      }
    }
    return Math.floor(Math.random() * ANIMAL_MASCOTS.length);
  });

  const [connectionMode, setConnectionMode] = useState<ConnectionMode>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('hotspot')) return 'offline_hotspot';
    }
    return 'quick_pin';
  });
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [isHotspotRoom, setIsHotspotRoom] = useState(false);
  const [myId, setMyId] = useState<string>('');
  const [isHost, setIsHost] = useState(false);
  const [lobbyPlayers, setLobbyPlayers] = useState<LobbyPlayer[]>([]);
  const [bonusZeroSevenEnabled, setBonusZeroSevenEnabled] = useState<boolean>(true);
  const [turnTimerEnabled, setTurnTimerEnabled] = useState<boolean>(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [savedSession, setSavedSession] = useState<SavedSession | null>(() => readSavedSession());
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

  const clientRef = useRef<MqttRoomClient | null>(null);
  const gameStateRef = useRef<GameState | null>(null);
  const lobbyPlayersRef = useRef<LobbyPlayer[]>([]);
  const bonusZeroSevenRef = useRef<boolean>(true);
  const turnTimerRef = useRef<boolean>(false);
  const isHostRef = useRef(false);
  const myIdRef = useRef('');
  const avatarIndexRef = useRef(avatarIndex);
  const lastAlertIdRef = useRef<number>(0);

  // 4-second startup animation timer
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setShowSplash(false);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  useEffect(() => {
    lobbyPlayersRef.current = lobbyPlayers;
  }, [lobbyPlayers]);

  useEffect(() => {
    bonusZeroSevenRef.current = bonusZeroSevenEnabled;
  }, [bonusZeroSevenEnabled]);

  useEffect(() => {
    turnTimerRef.current = turnTimerEnabled;
  }, [turnTimerEnabled]);

  useEffect(() => {
    isHostRef.current = isHost;
  }, [isHost]);

  useEffect(() => {
    myIdRef.current = myId;
  }, [myId]);

  useEffect(() => {
    avatarIndexRef.current = avatarIndex;
  }, [avatarIndex]);

  // Persist active session for accidental refresh recovery
  useEffect(() => {
    if (!roomCode || isHotspotRoom || !myId) return;
    const session: SavedSession = {
      roomCode,
      myId,
      isHost,
      playerName: playerName.trim() || (isHost ? 'Host' : 'Player'),
      avatarIndex,
      lobbyPlayers,
      gameState,
      updatedAt: Date.now(),
    };
    try {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } catch {
      // Ignore storage failures
    }
  }, [roomCode, isHotspotRoom, myId, isHost, playerName, avatarIndex, lobbyPlayers, gameState]);

  const handleChangeName = (name: string) => {
    setPlayerName(name);
    try {
      window.localStorage.setItem('uno_player_name', name);
    } catch {
      // Ignore storage failures
    }
    if (roomCode && !gameState) {
      const clean = name.trim() || (isHost ? 'Host' : 'Player');
      clientRef.current?.updateName(clean);
      if (isHost) {
        setLobbyPlayers((prev) => {
          const updated = prev.map((p) => (p.id === myId ? { ...p, name: clean } : p));
          clientRef.current?.broadcastLobby(updated);
          return updated;
        });
      }
    }
  };

  const handleChangeAvatar = (index: number) => {
    let resolved = index;
    if (roomCode && !gameState && isHost) {
      const others = lobbyPlayers.filter((p) => p.id !== myId).map((p) => p.avatarIndex);
      resolved = pickUniqueAvatarIndex(others, index);
    }
    setAvatarIndex(resolved);
    avatarIndexRef.current = resolved;
    try {
      window.localStorage.setItem('uno_avatar_index', String(resolved));
    } catch {
      // Ignore storage failures
    }
    if (roomCode && !gameState) {
      clientRef.current?.updateAvatar(resolved);
      if (isHost) {
        setLobbyPlayers((prev) => {
          const updated = prev.map((p) => (p.id === myId ? { ...p, avatarIndex: resolved } : p));
          clientRef.current?.broadcastLobby(updated);
          return updated;
        });
      }
    }
  };

  const commitHostState = useCallback((nextState: GameState) => {
    gameStateRef.current = nextState;
    setGameState(nextState);
    clientRef.current?.broadcastState(nextState);
  }, []);

  const processHostAction = useCallback(
    (action: ClientAction): string | null => {
      const current = gameStateRef.current;
      if (!current) return null;

      if (action.type === 'PLAY_CARD') {
        const { nextState, error } = applyPlayCard(
          current,
          action.playerId,
          action.cardId,
          action.chosenColor,
          action.swapTargetId
        );
        if (error) return error;
        commitHostState(nextState);
        return null;
      }

      if (action.type === 'PLAY_COMBO') {
        const { nextState, error } = applyPlayCombo(
          current,
          action.playerId,
          action.cardIds,
          action.swapTargetId
        );
        if (error) return error;
        commitHostState(nextState);
        return null;
      }

      if (action.type === 'DRAW_CARD') {
        const nextState = applyDrawCard(current, action.playerId);
        if (nextState !== current) commitHostState(nextState);
        return null;
      }

      if (action.type === 'PASS_TURN') {
        const nextState = applyPassTurn(current, action.playerId);
        if (nextState !== current) commitHostState(nextState);
        return null;
      }

      if (action.type === 'CALL_UNO') {
        const nextState = applyCallUno(current, action.playerId);
        if (nextState !== current) commitHostState(nextState);
        return null;
      }

      if (action.type === 'CATCH_UNO') {
        const nextState = applyCatchUno(current, action.playerId);
        if (nextState !== current) commitHostState(nextState);
        return null;
      }

      if (action.type === 'ROULETTE_PICK_COLOR') {
        const nextState = applyRoulettePickColor(current, action.playerId, action.chosenColor);
        if (nextState !== current) commitHostState(nextState);
        return null;
      }

      return null;
    },
    [commitHostState]
  );

  // Initialize room client once
  useEffect(() => {
    const client = new MqttRoomClient({
      onConnectionStatus: (status) => {
        setConnectionStatus(status);
      },
      onRoomCreated: (code, peerId) => {
        setIsCreatingRoom(false);
        setJoinError(null);
        setRoomCode(code);
        setIsHotspotRoom(false);
        const prevId = myIdRef.current;
        setMyId(peerId);
        myIdRef.current = peerId;
        setIsHost(true);
        isHostRef.current = true;
        setSavedSession(null);

        setLobbyPlayers((prev) => {
          const cleanName = (window.localStorage.getItem('uno_player_name') || 'Host').trim() || 'Host';
          if (prev.length === 0) {
            const initial: LobbyPlayer[] = [
              {
                id: peerId,
                name: cleanName,
                avatarIndex: avatarIndexRef.current,
                isHost: true,
                isBot: false,
                transport: 'host',
              },
            ];
            window.setTimeout(
              () =>
                clientRef.current?.broadcastLobby(
                  initial,
                  bonusZeroSevenRef.current,
                  turnTimerRef.current
                ),
              40
            );
            return initial;
          }
          const updated = prev.map((p) =>
            p.isHost || p.id === prevId ? { ...p, id: peerId } : p
          );
          window.setTimeout(
            () =>
              clientRef.current?.broadcastLobby(
                updated,
                bonusZeroSevenRef.current,
                turnTimerRef.current
              ),
            40
          );
          return updated;
        });

        const currentGame = gameStateRef.current;
        if (currentGame && prevId && prevId !== peerId) {
          const updatedGame: GameState = {
            ...currentGame,
            roomCode: code,
            players: currentGame.players.map((p) =>
              p.isHost || p.id === prevId ? { ...p, id: peerId } : p
            ),
          };
          commitHostState(updatedGame);
        }
      },
      onCreateError: (message) => {
        setIsCreatingRoom(false);
        setJoinError(message);
      },
      onRoomJoined: (code, peerId, hostId, hostName) => {
        setIsJoining(false);
        setJoinError(null);
        setRoomCode(code);
        setMyId(peerId);
        myIdRef.current = peerId;
        setIsHost(false);
        isHostRef.current = false;
        setSavedSession(null);
        setGameState(null);
        setLobbyPlayers((prev) => {
          if (prev.some((p) => p.id === peerId)) return prev;
          return [
            { id: hostId, name: hostName, avatarIndex: 0, isHost: true, isBot: false, transport: 'host' },
            {
              id: peerId,
              name: (window.localStorage.getItem('uno_player_name') || 'Player').trim() || 'Player',
              avatarIndex: avatarIndexRef.current,
              isHost: false,
              isBot: false,
              transport: 'relay',
            },
          ];
        });
      },
      onJoinError: (message) => {
        setIsJoining(false);
        setJoinError(message);
      },
      onRoomClosed: (reason) => {
        setIsCreatingRoom(false);
        setIsJoining(false);
        clearSavedSessionStorage();
        setSavedSession(null);
        setRoomCode(null);
        setIsHotspotRoom(false);
        setIsHost(false);
        isHostRef.current = false;
        setGameState(null);
        setLobbyPlayers([]);
        setBonusZeroSevenEnabled(true);
        bonusZeroSevenRef.current = true;
        setTurnTimerEnabled(false);
        turnTimerRef.current = false;
        setJoinError(reason);
      },
      onPeerJoined: (peer) => {
        setLobbyPlayers((prev) => {
          if (prev.some((p) => p.id === peer.peerId)) {
            window.setTimeout(() => {
              clientRef.current?.broadcastLobby(prev);
            }, 40);
            return prev;
          }
          const assignedAvatar = pickUniqueAvatarIndex(
            prev.map((p) => p.avatarIndex),
            peer.avatarIndex
          );
          const updated: LobbyPlayer[] = [
            ...prev,
            {
              id: peer.peerId,
              name: peer.name,
              avatarIndex: assignedAvatar,
              isHost: false,
              isBot: false,
              transport: peer.transport,
            },
          ];
          window.setTimeout(() => {
            clientRef.current?.broadcastLobby(updated);
          }, 40);
          return updated;
        });
      },
      onPeerRejoined: (peer) => {
        const active = gameStateRef.current;
        if (active) {
          const matched = active.players.find(
            (p) =>
              p.id === peer.previousPeerId ||
              p.name === peer.name ||
              p.name === `${peer.name} (Bot)`
          );
          if (matched) {
            const restored: GameState = {
              ...active,
              players: active.players.map((p) =>
                p.id === matched.id
                  ? { ...p, id: peer.peerId, name: peer.name, isBot: false, transport: peer.transport }
                  : p
              ),
            };
            window.setTimeout(() => commitHostState(restored), 80);
          }
        }
        setLobbyPlayers((prev) => {
          const filtered = prev.filter((p) => p.id !== peer.previousPeerId && p.id !== peer.peerId);
          const assignedAvatar = pickUniqueAvatarIndex(
            filtered.map((p) => p.avatarIndex),
            peer.avatarIndex
          );
          const updated: LobbyPlayer[] = [
            ...filtered,
            {
              id: peer.peerId,
              name: peer.name,
              avatarIndex: assignedAvatar,
              isHost: false,
              isBot: false,
              transport: peer.transport,
            },
          ];
          window.setTimeout(() => clientRef.current?.broadcastLobby(updated), 80);
          return updated;
        });
      },
      onPeerNameUpdated: (peerId, name) => {
        setLobbyPlayers((prev) => {
          const updated = prev.map((p) => (p.id === peerId ? { ...p, name } : p));
          clientRef.current?.broadcastLobby(updated);
          return updated;
        });
      },
      onPeerAvatarUpdated: (peerId, nextAvatarIndex) => {
        setLobbyPlayers((prev) => {
          const otherAvatars = prev.filter((p) => p.id !== peerId).map((p) => p.avatarIndex);
          const assigned = pickUniqueAvatarIndex(otherAvatars, nextAvatarIndex);
          const updated = prev.map((p) =>
            p.id === peerId ? { ...p, avatarIndex: assigned } : p
          );
          clientRef.current?.broadcastLobby(updated);
          return updated;
        });
      },
      onPeerLeft: (peerId) => {
        setLobbyPlayers((prev) => {
          const updated = prev.filter((p) => p.id !== peerId);
          if (isHostRef.current) clientRef.current?.broadcastLobby(updated);
          return updated;
        });
        const active = gameStateRef.current;
        if (active && active.phase === 'PLAYING' && isHostRef.current) {
          const updated: GameState = {
            ...active,
            players: active.players.map((p) =>
              p.id === peerId ? { ...p, isBot: true, transport: 'bot', name: `${p.name} (Bot)` } : p
            ),
          };
          commitHostState(updated);
        }
      },
      onLobbySync: (players, bonusFlag, timerFlag) => {
        setLobbyPlayers(players);
        if (!isHostRef.current && typeof bonusFlag === 'boolean') {
          setBonusZeroSevenEnabled(bonusFlag);
          bonusZeroSevenRef.current = bonusFlag;
        }
        if (!isHostRef.current && typeof timerFlag === 'boolean') {
          setTurnTimerEnabled(timerFlag);
          turnTimerRef.current = timerFlag;
        }
        const me = players.find((p) => p.id === myIdRef.current);
        if (me) {
          setAvatarIndex(me.avatarIndex);
          avatarIndexRef.current = me.avatarIndex;
        }
      },
      onStateSync: (state) => {
        setGameState(state);
      },
      onClientAction: (action) => {
        if (!isHostRef.current) return;
        const err = processHostAction(action);
        if (err) {
          clientRef.current?.sendErrorToPeer(action.playerId, err);
        }
      },
      onActionError: (message) => {
        soundFx.errorTap();
        setLocalError(message);
        window.setTimeout(() => {
          setLocalError((prev) => (prev === message ? null : prev));
        }, 2500);
      },
    });

    clientRef.current = client;
    return () => {
      client.destroy();
    };
  }, [commitHostState, processHostAction]);

  // Play sound effects on state transitions
  useEffect(() => {
    if (!gameState?.alert) return;
    if (gameState.alert.id === lastAlertIdRef.current) return;
    lastAlertIdRef.current = gameState.alert.id;

    switch (gameState.alert.kind) {
      case 'caught':
      case 'knockout':
        soundFx.caughtAlert();
        break;
      case 'uno':
        soundFx.unoCall();
        break;
      case 'win':
        soundFx.winFanfare();
        break;
      case 'timeout':
        soundFx.turnTimeout();
        break;
      default:
        if (gameState.alert.text.includes('drew')) {
          soundFx.drawCard();
        } else if (gameState.alert.text.includes('played')) {
          soundFx.playCard();
        }
        break;
    }
  }, [gameState?.alert]);

  // Host-authoritative 10-second turn timeout enforcement (when Turn Timer is ON)
  useEffect(() => {
    if (!isHost || !gameState || gameState.phase !== 'PLAYING' || !gameState.turnTimerEnabled) {
      return;
    }
    const activeTurnId = gameState.turnId;
    const timer = window.setTimeout(() => {
      const latest = gameStateRef.current;
      if (!latest || latest.phase !== 'PLAYING' || !latest.turnTimerEnabled) return;
      if (latest.turnId !== activeTurnId) return;
      const next = applyTurnTimeout(latest, activeTurnId);
      if (next !== latest) {
        commitHostState(next);
      }
    }, 10000);

    return () => window.clearTimeout(timer);
  }, [isHost, gameState?.phase, gameState?.turnTimerEnabled, gameState?.turnId, commitHostState]);

  // Host executes Bot turns (including Color Roulette picks) automatically
  useEffect(() => {
    if (!isHost || !gameState || gameState.phase !== 'PLAYING') return;

    const rouletteBot = gameState.awaitingRoulettePlayerId
      ? gameState.players.find((p) => p.id === gameState.awaitingRoulettePlayerId && p.isBot)
      : null;
    const current = rouletteBot ?? gameState.players[gameState.currentPlayerIndex];

    if (!current || !current.isBot || current.finished || current.eliminated) return;

    const timer = window.setTimeout(() => {
      const latest = gameStateRef.current;
      if (!latest || latest.phase !== 'PLAYING') return;

      const latestTarget = latest.awaitingRoulettePlayerId
        ? latest.players.find((p) => p.id === latest.awaitingRoulettePlayerId && p.isBot)
        : latest.players[latest.currentPlayerIndex];

      if (!latestTarget || latestTarget.id !== current.id || !latestTarget.isBot) return;

      const move = chooseBotMove(latest, latestTarget);
      if (move.kind === 'ROULETTE_PICK') {
        processHostAction({
          type: 'ROULETTE_PICK_COLOR',
          playerId: latestTarget.id,
          chosenColor: move.chosenColor,
        });
      } else if (move.kind === 'CALL_UNO') {
        processHostAction({ type: 'CALL_UNO', playerId: latestTarget.id });
      } else if (move.kind === 'PLAY') {
        processHostAction({
          type: 'PLAY_CARD',
          playerId: latestTarget.id,
          cardId: move.cardId,
          chosenColor: move.chosenColor,
          swapTargetId: move.swapTargetId,
        });
      } else if (move.kind === 'DRAW') {
        processHostAction({ type: 'DRAW_CARD', playerId: latestTarget.id });
      } else {
        processHostAction({ type: 'PASS_TURN', playerId: latestTarget.id });
      }
    }, 750);

    return () => clearTimeout(timer);
  }, [isHost, gameState, processHostAction]);

  // Bots optionally catch the latest offender after a 3.6s human reaction window
  useEffect(() => {
    if (!isHost || !gameState || gameState.phase !== 'PLAYING' || !gameState.caughtTargetId) return;
    const offenderId = gameState.caughtTargetId;

    const botCatcher = gameState.players.find(
      (p) => p.isBot && !p.finished && !p.eliminated && p.id !== offenderId
    );
    if (!botCatcher) return;

    const timer = window.setTimeout(() => {
      const latest = gameStateRef.current;
      if (!latest || latest.phase !== 'PLAYING') return;
      if (latest.caughtTargetId === offenderId) {
        processHostAction({ type: 'CATCH_UNO', playerId: botCatcher.id });
      }
    }, 3600);

    return () => clearTimeout(timer);
  }, [isHost, gameState, processHostAction]);

  const dispatchAction = (action: ClientAction) => {
    if (isHost) {
      const err = processHostAction(action);
      if (err) {
        soundFx.errorTap();
        setLocalError(err);
        window.setTimeout(() => {
          setLocalError((prev) => (prev === err ? null : prev));
        }, 2500);
      }
    } else {
      clientRef.current?.sendActionToHost(action);
    }
  };

  const handleCreateRoom = () => {
    const cleanName = playerName.trim();
    if (!cleanName || isCreatingRoom) return;
    handleChangeName(cleanName);
    setJoinError(null);
    setSavedSession(null);
    setIsHotspotRoom(false);
    setIsCreatingRoom(true);

    const requestedPin = String(1000 + Math.floor(Math.random() * 9000));
    void clientRef.current?.createRoom(requestedPin, false);
  };

  const handleCreateDirectHotspotRoom = () => {
    const cleanName = playerName.trim();
    if (!cleanName) return;
    handleChangeName(cleanName);
    setJoinError(null);
    setSavedSession(null);
    const created = clientRef.current?.createHotspotRoom();
    if (!created) return;
    setRoomCode(created.roomCode);
    setMyId(created.peerId);
    myIdRef.current = created.peerId;
    setIsHost(true);
    isHostRef.current = true;
    setIsHotspotRoom(true);
    setGameState(null);
    setLobbyPlayers([
      {
        id: created.peerId,
        name: cleanName,
        avatarIndex,
        isHost: true,
        isBot: false,
        transport: 'webrtc',
      },
    ]);
  };

  const handleJoinRoom = (pin: string) => {
    const cleanName = playerName.trim();
    const cleanPin = pin.replace(/\D/g, '').trim().slice(0, 4);
    if (!cleanName || cleanPin.length !== 4) return;
    handleChangeName(cleanName);
    setJoinError(null);
    setIsHotspotRoom(false);
    setIsJoining(true);
    void clientRef.current?.joinRoom(cleanPin, cleanName, avatarIndex);
  };

  const handleRejoinSession = () => {
    if (!savedSession) return;
    const cleanName = playerName.trim() || savedSession.playerName || 'Player';
    setJoinError(null);

    if (savedSession.isHost) {
      setRoomCode(savedSession.roomCode);
      setMyId(savedSession.myId);
      myIdRef.current = savedSession.myId;
      setIsHost(true);
      isHostRef.current = true;
      setIsHotspotRoom(false);
      setLobbyPlayers(savedSession.lobbyPlayers);
      setGameState(savedSession.gameState);
      gameStateRef.current = savedSession.gameState;
      setSavedSession(null);
      void clientRef.current?.createRoom(
        savedSession.roomCode,
        Boolean(savedSession.gameState)
      );
      return;
    }

    setIsHotspotRoom(false);
    setIsJoining(true);
    void clientRef.current?.joinRoom(
      savedSession.roomCode,
      cleanName,
      savedSession.avatarIndex,
      true,
      savedSession.myId
    );
  };

  const handleClearSavedSession = () => {
    clearSavedSessionStorage();
    setSavedSession(null);
  };

  const handleCreateHotspotInvite = async (): Promise<string> => {
    if (!clientRef.current) throw new Error('Connection is not ready yet.');
    const cleanName = playerName.trim() || 'Host';
    return clientRef.current.createHotspotInviteCode(cleanName);
  };

  const handleAcceptHotspotReply = async (replyCode: string): Promise<void> => {
    if (!clientRef.current) throw new Error('Connection is not ready yet.');
    await clientRef.current.acceptHotspotReplyCode(replyCode);
  };

  const handleJoinHotspotInvite = async (inviteCode: string): Promise<string> => {
    if (!clientRef.current) throw new Error('Connection is not ready yet.');
    const cleanName = playerName.trim() || 'Player';
    handleChangeName(cleanName);
    setJoinError(null);
    setIsHotspotRoom(true);
    const res = await clientRef.current.joinHotspotWithInviteCode(inviteCode, cleanName, avatarIndex);
    return res.replyCode;
  };

  const handleLeaveRoom = () => {
    setIsCreatingRoom(false);
    setIsJoining(false);
    clearSavedSessionStorage();
    setSavedSession(null);
    clientRef.current?.leaveRoom();
    setRoomCode(null);
    setIsHotspotRoom(false);
    setIsHost(false);
    isHostRef.current = false;
    setGameState(null);
    setLobbyPlayers([]);
    setBonusZeroSevenEnabled(true);
    bonusZeroSevenRef.current = true;
    setTurnTimerEnabled(false);
    turnTimerRef.current = false;
  };

  const handleAddBot = () => {
    if (!isHost || lobbyPlayers.length >= 8) return;
    const usedNames = new Set(lobbyPlayers.map((p) => p.name));
    const nextName = BOT_NAMES.find((n) => !usedNames.has(n)) || `Bot ${lobbyPlayers.length + 1}`;
    const avatarIndex = pickUniqueAvatarIndex(lobbyPlayers.map((p) => p.avatarIndex));
    const bot: LobbyPlayer = {
      id: `bot_${Math.random().toString(36).slice(2, 8)}`,
      name: nextName,
      avatarIndex,
      isHost: false,
      isBot: true,
      transport: 'bot',
    };
    setLobbyPlayers((prev) => {
      const updated = [...prev, bot];
      clientRef.current?.broadcastLobby(updated, bonusZeroSevenRef.current, turnTimerRef.current);
      return updated;
    });
  };

  const handleRemoveBot = (botId: string) => {
    if (!isHost) return;
    setLobbyPlayers((prev) => {
      const updated = prev.filter((p) => p.id !== botId);
      clientRef.current?.broadcastLobby(updated, bonusZeroSevenRef.current, turnTimerRef.current);
      return updated;
    });
  };

  const handleToggleBonusZeroSeven = () => {
    if (!isHost) return;
    setBonusZeroSevenEnabled((prev) => {
      const next = !prev;
      bonusZeroSevenRef.current = next;
      clientRef.current?.broadcastLobby(lobbyPlayersRef.current, next, turnTimerRef.current);
      return next;
    });
  };

  const handleToggleTurnTimer = () => {
    if (!isHost) return;
    setTurnTimerEnabled((prev) => {
      const next = !prev;
      turnTimerRef.current = next;
      clientRef.current?.broadcastLobby(lobbyPlayersRef.current, bonusZeroSevenRef.current, next);
      return next;
    });
  };

  const handleStartGame = () => {
    if (!isHost || !roomCode || lobbyPlayers.length < 2) return;
    clientRef.current?.setRoomInGame(true);
    const initial = createInitialGameState(
      roomCode,
      lobbyPlayers,
      bonusZeroSevenEnabled,
      turnTimerEnabled
    );
    gameStateRef.current = initial;
    setGameState(initial);
    clientRef.current?.broadcastGameStart(initial);
  };

  const handlePlayAgain = () => {
    if (!isHost || !roomCode || !gameState) return;
    const roster: LobbyPlayer[] = gameState.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatarIndex: p.avatarIndex,
      isHost: p.isHost,
      isBot: p.isBot,
      transport: p.transport,
    }));
    const nextMatch = createInitialGameState(
      roomCode,
      roster,
      gameState.bonusZeroSevenEnabled,
      gameState.turnTimerEnabled
    );
    commitHostState(nextMatch);
  };

  const handleToggleMute = () => {
    soundFx.muted = !muted;
    setMuted(!muted);
  };

  if (showSplash) {
    return <SplashScreen onSkip={() => setShowSplash(false)} />;
  }

  if (gameState && roomCode) {
    return (
      <GameTable
        state={gameState}
        myId={myId}
        isHost={isHost}
        muted={muted}
        localError={localError}
        onToggleMute={handleToggleMute}
        onLeaveRoom={handleLeaveRoom}
        onPlayCard={(cardId: string, chosenColor?: CardColor, swapTargetId?: string) =>
          dispatchAction({ type: 'PLAY_CARD', playerId: myId, cardId, chosenColor, swapTargetId })
        }
        onPlayCombo={(cardIds: string[], swapTargetId?: string) =>
          dispatchAction({ type: 'PLAY_COMBO', playerId: myId, cardIds, swapTargetId })
        }
        onDrawCard={() => dispatchAction({ type: 'DRAW_CARD', playerId: myId })}
        onPassTurn={() => dispatchAction({ type: 'PASS_TURN', playerId: myId })}
        onCallUno={() => dispatchAction({ type: 'CALL_UNO', playerId: myId })}
        onCatchUno={() => dispatchAction({ type: 'CATCH_UNO', playerId: myId })}
        onRoulettePickColor={(chosenColor: CardColor) =>
          dispatchAction({ type: 'ROULETTE_PICK_COLOR', playerId: myId, chosenColor })
        }
        onPlayAgain={handlePlayAgain}
      />
    );
  }

  return (
    <LobbyScreen
      playerName={playerName}
      avatarIndex={avatarIndex}
      onChangeName={handleChangeName}
      onChangeAvatar={handleChangeAvatar}
      connectionMode={connectionMode}
      onChangeConnectionMode={setConnectionMode}
      roomCode={roomCode}
      isHotspotRoom={isHotspotRoom}
      isHost={isHost}
      lobbyPlayers={lobbyPlayers}
      bonusZeroSevenEnabled={bonusZeroSevenEnabled}
      onToggleBonusZeroSeven={handleToggleBonusZeroSeven}
      turnTimerEnabled={turnTimerEnabled}
      onToggleTurnTimer={handleToggleTurnTimer}
      connectionStatus={connectionStatus}
      isCreatingRoom={isCreatingRoom}
      isJoining={isJoining}
      joinError={joinError}
      savedSession={savedSession ? { roomCode: savedSession.roomCode } : null}
      onRejoinSession={handleRejoinSession}
      onClearSavedSession={handleClearSavedSession}
      isStandalone={isStandalone}
      onInstallApp={triggerInstall}
      onCreateRoom={handleCreateRoom}
      onCreateDirectHotspotRoom={handleCreateDirectHotspotRoom}
      onJoinRoom={handleJoinRoom}
      onCreateHotspotInvite={handleCreateHotspotInvite}
      onAcceptHotspotReply={handleAcceptHotspotReply}
      onJoinHotspotInvite={handleJoinHotspotInvite}
      onLeaveRoom={handleLeaveRoom}
      onAddBot={handleAddBot}
      onRemoveBot={handleRemoveBot}
      onStartGame={handleStartGame}
    />
  );
}
