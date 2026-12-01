import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CardColor,
  ClientAction,
  GameState,
  LobbyPlayer,
  PublicRoomSummary,
  TransportKind,
} from './types/uno';
import {
  applyCallUno,
  applyCatchUno,
  applyDrawCard,
  applyPassTurn,
  applyPlayCard,
  applyPlayCombo,
  applyRoulettePickColor,
  chooseBotMove,
  createInitialGameState,
} from './engine/unoEngine';
import { WebRtcRoomClient } from './net/webrtcRoom';
import { ConnectionMode, LobbyScreen } from './components/LobbyScreen';
import { GameTable } from './components/GameTable';
import { UpdateBanner } from './components/UpdateBanner';
import { SplashScreen } from './components/SplashScreen';
import { ANIMAL_MASCOTS, pickUniqueAvatarIndex } from './components/PlayerAvatar';
import { useAppInstallAndUpdate } from './hooks/useAppInstallAndUpdate';
import { soundFx } from './audio/soundFx';

const BOT_NAMES = ['Bot Maya', 'Bot Leo', 'Bot Zara', 'Bot Kai', 'Bot Nora', 'Bot Sam', 'Bot Theo'];

export default function App() {
  const { isStandalone, updateAvailable, triggerInstall, applyUpdate } = useAppInstallAndUpdate();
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

  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('quick_pin');
  const [wsConnected, setWsConnected] = useState(false);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [isHotspotRoom, setIsHotspotRoom] = useState(false);
  const [myId, setMyId] = useState<string>('');
  const [isHost, setIsHost] = useState(false);
  const [lobbyPlayers, setLobbyPlayers] = useState<LobbyPlayer[]>([]);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

  const clientRef = useRef<WebRtcRoomClient | null>(null);
  const gameStateRef = useRef<GameState | null>(null);
  const lobbyPlayersRef = useRef<LobbyPlayer[]>([]);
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
    isHostRef.current = isHost;
  }, [isHost]);

  useEffect(() => {
    myIdRef.current = myId;
  }, [myId]);

  useEffect(() => {
    avatarIndexRef.current = avatarIndex;
  }, [avatarIndex]);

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
    const client = new WebRtcRoomClient({
      onConnectionStatus: (connected) => {
        setWsConnected(connected);
      },
      onRoomsList: (rooms) => {
        setPublicRooms(rooms);
      },
      onRoomCreated: (code, peerId) => {
        setJoinError(null);
        setRoomCode(code);
        setIsHotspotRoom(false);
        setMyId(peerId);
        myIdRef.current = peerId;
        setIsHost(true);
        setGameState(null);
        const hostPlayer: LobbyPlayer = {
          id: peerId,
          name: (window.localStorage.getItem('uno_player_name') || 'Host').trim() || 'Host',
          avatarIndex: avatarIndexRef.current,
          isHost: true,
          isBot: false,
          transport: 'host',
        };
        setLobbyPlayers([hostPlayer]);
      },
      onRoomJoined: (code, peerId, hostId, hostName) => {
        setJoinError(null);
        setRoomCode(code);
        setMyId(peerId);
        myIdRef.current = peerId;
        setIsHost(false);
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
        setJoinError(message);
      },
      onRoomClosed: (reason) => {
        setRoomCode(null);
        setIsHotspotRoom(false);
        setIsHost(false);
        setGameState(null);
        setLobbyPlayers([]);
        setJoinError(reason);
      },
      onPeerJoined: (peer) => {
        setLobbyPlayers((prev) => {
          if (prev.some((p) => p.id === peer.peerId)) return prev;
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
          window.setTimeout(() => clientRef.current?.broadcastLobby(updated), 120);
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
      onPeerTransportUpdated: (peerId, transport: TransportKind) => {
        setLobbyPlayers((prev) =>
          prev.map((p) => (p.id === peerId ? { ...p, transport } : p))
        );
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
      onLobbySync: (players) => {
        setLobbyPlayers(players);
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
      default:
        if (gameState.alert.text.includes('drew')) {
          soundFx.drawCard();
        } else if (gameState.alert.text.includes('played')) {
          soundFx.playCard();
        }
        break;
    }
  }, [gameState?.alert]);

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
    const cleanName = playerName.trim() || 'Host';
    handleChangeName(cleanName);
    setJoinError(null);
    if (connectionMode === 'offline_hotspot') {
      const created = clientRef.current?.createHotspotRoom();
      if (!created) return;
      setRoomCode(created.roomCode);
      setMyId(created.peerId);
      myIdRef.current = created.peerId;
      setIsHost(true);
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
      return;
    }
    setIsHotspotRoom(false);
    clientRef.current?.createRoom(cleanName);
  };

  const handleJoinRoom = (pin: string) => {
    const cleanName = playerName.trim() || 'Player';
    handleChangeName(cleanName);
    setJoinError(null);
    setIsHotspotRoom(false);
    clientRef.current?.joinRoom(pin, cleanName, avatarIndex);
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
    clientRef.current?.leaveRoom();
    setRoomCode(null);
    setIsHotspotRoom(false);
    setIsHost(false);
    setGameState(null);
    setLobbyPlayers([]);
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
      clientRef.current?.broadcastLobby(updated);
      return updated;
    });
  };

  const handleRemoveBot = (botId: string) => {
    if (!isHost) return;
    setLobbyPlayers((prev) => {
      const updated = prev.filter((p) => p.id !== botId);
      clientRef.current?.broadcastLobby(updated);
      return updated;
    });
  };

  const handleStartGame = () => {
    if (!isHost || !roomCode || lobbyPlayers.length < 2) return;
    clientRef.current?.setRoomInGame(true);
    const initial = createInitialGameState(roomCode, lobbyPlayers);
    commitHostState(initial);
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
    const nextMatch = createInitialGameState(roomCode, roster);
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
      <>
        <UpdateBanner visible={updateAvailable} onUpdate={applyUpdate} />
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
      </>
    );
  }

  return (
    <>
      <UpdateBanner visible={updateAvailable} onUpdate={applyUpdate} />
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
        publicRooms={publicRooms}
        connected={wsConnected}
        joinError={joinError}
        isStandalone={isStandalone}
        onInstallApp={triggerInstall}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onCreateHotspotInvite={handleCreateHotspotInvite}
        onAcceptHotspotReply={handleAcceptHotspotReply}
        onJoinHotspotInvite={handleJoinHotspotInvite}
        onRefreshRooms={() => clientRef.current?.refreshRooms()}
        onLeaveRoom={handleLeaveRoom}
        onAddBot={handleAddBot}
        onRemoveBot={handleRemoveBot}
        onStartGame={handleStartGame}
      />
    </>
  );
}
