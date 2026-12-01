import React, { useState } from 'react';
import { Copy, Check, Plus, Bot, Play, Users, Wifi, ArrowRight, LogOut, RefreshCw } from 'lucide-react';
import { LobbyPlayer, PublicRoomSummary } from '../types/uno';

interface LobbyScreenProps {
  playerName: string;
  onChangeName: (name: string) => void;
  roomCode: string | null;
  isHost: boolean;
  lobbyPlayers: LobbyPlayer[];
  publicRooms: PublicRoomSummary[];
  wsConnected: boolean;
  joinError: string | null;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onRefreshRooms: () => void;
  onLeaveRoom: () => void;
  onAddBot: () => void;
  onRemoveBot: (botId: string) => void;
  onStartGame: () => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  playerName,
  onChangeName,
  roomCode,
  isHost,
  lobbyPlayers,
  publicRooms,
  wsConnected,
  joinError,
  onCreateRoom,
  onJoinRoom,
  onRefreshRooms,
  onLeaveRoom,
  onAddBot,
  onRemoveBot,
  onStartGame,
}) => {
  const [joinCodeInput, setJoinCodeInput] = useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return (params.get('room') || '').toUpperCase().slice(0, 5);
    }
    return '';
  });
  const [copied, setCopied] = useState(false);

  const handleCopyInvite = async () => {
    if (!roomCode) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  if (roomCode) {
    return (
      <div className="min-h-dvh felt-surface flex flex-col">
        <header className="w-full max-w-4xl mx-auto px-4 py-4 flex items-center justify-between gap-4 border-b border-white/10">
          <span className="font-display font-black text-xl tracking-tight text-white whitespace-nowrap shrink-0">
            letsplayuno
          </span>
          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900/70 border border-white/15 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Leave Room
          </button>
        </header>

        <main className="flex-1 w-full max-w-4xl mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 bg-slate-950/75 backdrop-blur-md border border-white/10 rounded-2xl p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-emerald-300/80">WebRTC LAN Room</p>
                <div className="flex items-center gap-3 mt-1">
                  <span className="font-mono font-bold text-3xl tracking-widest text-white tabular-nums">
                    {roomCode}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Link Copied' : 'Copy Invite'}
                  </button>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-400">Players Seated</p>
                <p className="font-mono font-bold text-lg text-white tabular-nums">
                  {lobbyPlayers.length} / 8
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {lobbyPlayers.map((p, idx) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-900/90 border border-white/10"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-md bg-emerald-900/80 border border-emerald-500/30 text-emerald-300 font-mono text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                      {idx + 1}
                    </span>
                    <span className="font-semibold text-sm text-white truncate">{p.name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-xs text-slate-400">
                    <span>
                      {p.isHost
                        ? 'Host'
                        : p.isBot
                        ? 'Bot'
                        : p.transport === 'webrtc'
                        ? 'WebRTC P2P'
                        : 'LAN Relay'}
                    </span>
                    {isHost && p.isBot && (
                      <button
                        type="button"
                        onClick={() => onRemoveBot(p.id)}
                        className="px-2 py-1 rounded bg-slate-800 hover:bg-red-950/70 text-slate-300 hover:text-red-300 transition-colors cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {isHost ? (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onAddBot}
                  disabled={lobbyPlayers.length >= 8}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-sm font-semibold text-slate-100 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <Bot className="w-4 h-4" />
                  Add Bot
                </button>
                <button
                  type="button"
                  onClick={onStartGame}
                  disabled={lobbyPlayers.length < 2}
                  className="flex-1 min-w-[180px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-base disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Start Match ({lobbyPlayers.length} Players)
                </button>
              </div>
            ) : (
              <div className="px-4 py-3 rounded-xl bg-slate-900/70 border border-white/10 text-sm text-slate-300 text-center">
                Connected to room {roomCode}. Waiting for host to deal cards...
              </div>
            )}
          </section>

          <aside className="lg:col-span-5 bg-slate-950/65 backdrop-blur-md border border-white/10 rounded-2xl p-5 space-y-3">
            <h2 className="font-display font-bold text-base text-white">Table House Rules</h2>
            <ul className="space-y-2 text-sm text-slate-300 leading-relaxed">
              <li>1. Standard 108-card deck shuffled with Fisher-Yates.</li>
              <li>2. Hand cards show equal brightness with no play hints.</li>
              <li>3. Draw 1 card per turn, then play a card or Pass Turn.</li>
              <li>4. Cannot win on a special card—finish on a number card (0–9).</li>
              <li>5. Holding 2 cards? Tap UNO! first before playing down to 1.</li>
              <li>6. Forget UNO! and any opponent can hit CAUGHT! for +7 cards.</li>
              <li>7. Play continues until only 1 loser remains.</li>
            </ul>
          </aside>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-dvh felt-surface flex flex-col">
      <header className="w-full max-w-5xl mx-auto px-4 py-4 flex items-center justify-between gap-4 border-b border-white/10">
        <span className="font-display font-black text-2xl tracking-tight text-white whitespace-nowrap shrink-0">
          letsplayuno
        </span>
        <div className="flex items-center gap-2 text-xs text-slate-300 whitespace-nowrap shrink-0">
          <Wifi className={`w-3.5 h-3.5 ${wsConnected ? 'text-emerald-400' : 'text-amber-400'}`} />
          <span>{wsConnected ? 'LAN Signaling Ready' : 'Connecting...'}</span>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 py-6 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-slate-950/80 backdrop-blur-md border border-white/10 rounded-2xl p-5 sm:p-6 space-y-6">
          <div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white tracking-tight text-balance">
              Fast Multiplayer Card Table
            </h1>
            <p className="mt-1.5 text-sm text-slate-300">
              Host a WebRTC LAN room or join friends with a 5-character room code.
            </p>
          </div>

          <div>
            <label htmlFor="player-name" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Your Table Name
            </label>
            <input
              id="player-name"
              type="text"
              maxLength={18}
              value={playerName}
              onChange={(e) => onChangeName(e.target.value)}
              placeholder="Enter your name"
              className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 text-sm font-medium focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={onCreateRoom}
              disabled={!wsConnected}
              className="flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-base disabled:opacity-45 transition-colors cursor-pointer"
            >
              <Plus className="w-5 h-5" />
              Host New Room
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (joinCodeInput.trim()) onJoinRoom(joinCodeInput.trim().toUpperCase());
              }}
              className="flex items-stretch gap-2"
            >
              <input
                type="text"
                maxLength={5}
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                placeholder="CODE"
                aria-label="Room Code"
                className="w-28 px-3 py-3 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono font-bold text-center tracking-widest uppercase placeholder-slate-600 focus:outline-none focus:border-emerald-400"
              />
              <button
                type="submit"
                disabled={!wsConnected || joinCodeInput.trim().length < 4}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-semibold text-sm disabled:opacity-45 transition-colors cursor-pointer"
              >
                Join
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>

          {joinError && (
            <div className="px-4 py-2.5 rounded-xl bg-red-950/70 border border-red-500/40 text-sm text-red-200">
              {joinError}
            </div>
          )}

          <div className="pt-2 border-t border-white/10">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                <Users className="w-4 h-4 text-emerald-400" />
                <span>Open LAN Rooms</span>
              </div>
              <button
                type="button"
                onClick={onRefreshRooms}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </button>
            </div>

            {publicRooms.length === 0 ? (
              <p className="text-sm text-slate-400 py-3">
                No open rooms right now. Host a room to start playing.
              </p>
            ) : (
              <div className="space-y-2">
                {publicRooms.map((room) => (
                  <div
                    key={room.code}
                    className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-900/90 border border-white/10"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sm text-emerald-300">
                          {room.code}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span className="text-sm font-medium text-white truncate">
                          {room.hostName}&apos;s Table
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 tabular-nums">
                        {room.playerCount}/{room.maxPlayers} players
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onJoinRoom(room.code)}
                      className="px-3.5 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-xs font-bold text-emerald-300 transition-colors cursor-pointer shrink-0"
                    >
                      Join Room
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <aside className="lg:col-span-5 bg-slate-950/65 backdrop-blur-md border border-white/10 rounded-2xl p-5 sm:p-6 space-y-4">
          <h2 className="font-display font-bold text-lg text-white">Strict Ruleset</h2>
          <div className="space-y-3 text-sm text-slate-300 leading-relaxed">
            <p>
              <strong className="text-white">Zero Hints:</strong> Hand cards stay at full equal brightness, and the UNO! button never glows or pulses as a reminder.
            </p>
            <p>
              <strong className="text-white">UNO! Before Playing:</strong> With 2 cards, press UNO! first, then play down to 1. If you forget, your UNO! locks out and opponents get a flashing red CAUGHT! alert for +7 cards.
            </p>
            <p>
              <strong className="text-white">1-Draw + Pass Turn:</strong> Drawing takes 1 card; play if you want, or tap Pass Turn.
            </p>
            <p>
              <strong className="text-white">Play Until 1 Loser:</strong> No winning on Skip, Reverse, +2, Wild, or +4. Games run until only one player remains.
            </p>
          </div>
        </aside>
      </main>
    </div>
  );
};
