import React, { useState } from 'react';
import {
  Copy,
  Check,
  Plus,
  Bot,
  Play,
  Users,
  Wifi,
  ArrowRight,
  LogOut,
  RefreshCw,
  Download,
  Share,
  PlusSquare,
  X,
} from 'lucide-react';
import { LobbyPlayer, PublicRoomSummary } from '../types/uno';
import { InstallOutcome } from '../hooks/useAppInstallAndUpdate';
import { PlayerAvatar } from './PlayerAvatar';

interface LobbyScreenProps {
  playerName: string;
  onChangeName: (name: string) => void;
  roomCode: string | null;
  isHost: boolean;
  lobbyPlayers: LobbyPlayer[];
  publicRooms: PublicRoomSummary[];
  connected: boolean;
  joinError: string | null;
  isStandalone: boolean;
  onInstallApp: () => Promise<InstallOutcome>;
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
  connected,
  joinError,
  isStandalone,
  onInstallApp,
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
  const [installGuide, setInstallGuide] = useState<'ios' | 'manual' | null>(null);

  const handleInstallClick = async () => {
    const outcome = await onInstallApp();
    if (outcome === 'ios-guide') {
      setInstallGuide('ios');
    } else if (outcome === 'manual-guide') {
      setInstallGuide('manual');
    }
  };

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
      <div className="min-h-dvh felt-surface flex flex-col justify-between">
        <header className="w-full max-w-4xl mx-auto px-4 py-4 flex items-center justify-between gap-4 border-b border-white/10">
          <span className="font-display font-black text-xl tracking-tight text-white whitespace-nowrap shrink-0">
            NoMercyUno
          </span>
          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900/80 border border-white/15 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Leave Room
          </button>
        </header>

        <main className="flex-1 w-full max-w-4xl mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 bg-slate-950/85 border border-white/10 rounded-2xl p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-emerald-300/80">Friend Room</p>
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

            <div>
              <label htmlFor="room-player-name" className="block text-xs font-semibold text-slate-300 mb-1.5">
                Your Name
              </label>
              <input
                id="room-player-name"
                type="text"
                maxLength={18}
                value={playerName}
                onChange={(e) => onChangeName(e.target.value)}
                placeholder="Enter your name"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 text-sm font-medium focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div className="space-y-2">
              {lobbyPlayers.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-900/90 border border-white/10"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PlayerAvatar avatarIndex={p.avatarIndex} size="sm" />
                    <span className="font-semibold text-sm text-white truncate">{p.name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-xs text-slate-400">
                    <span>{p.isHost ? 'Host' : p.isBot ? 'Bot' : 'Joined'}</span>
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

          <aside className="lg:col-span-5 bg-slate-950/75 border border-white/10 rounded-2xl p-5 space-y-3">
            <h2 className="font-display font-bold text-base text-white">NoMercyUno Rules</h2>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
              <li>1. 168-card deck, 7 starting cards each.</li>
              <li>2. Stack +2, +4, +6, +10 with equal or higher draw cards.</li>
              <li>3. Draw until playable when no card in hand matches.</li>
              <li>4. Reach 25+ cards and you are knocked out immediately.</li>
              <li>5. 0 rotates all hands; 7 swaps hands with any player.</li>
              <li>6. Tap UNO at 2 cards first; forget and opponents get +5 CAUGHT.</li>
            </ul>
          </aside>
        </main>

        <footer className="w-full py-2 text-center text-[10px] text-slate-400/55">
          developed and designed by Anurag jadoun
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-dvh felt-surface flex flex-col justify-between">
      <header className="w-full max-w-5xl mx-auto px-4 py-4 flex items-center justify-between gap-4 border-b border-white/10">
        <span className="font-display font-black text-2xl tracking-tight text-white whitespace-nowrap shrink-0">
          NoMercyUno
        </span>
        <div className="flex items-center gap-2 text-xs text-slate-300 whitespace-nowrap shrink-0">
          <Wifi className={`w-3.5 h-3.5 ${connected ? 'text-emerald-400' : 'text-amber-400'}`} />
          <span>{connected ? 'Connected' : 'Connecting...'}</span>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 py-6 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-slate-950/85 border border-white/10 rounded-2xl p-5 sm:p-6 space-y-6">
          <div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white tracking-tight text-balance">
              Play With Friends
            </h1>
            <p className="mt-1.5 text-sm text-slate-300">
              Host a room or join friends with a 5-character room code.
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

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch gap-3">
            <button
              type="button"
              onClick={onCreateRoom}
              disabled={!connected}
              className="flex-1 min-w-[165px] flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-base disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-5 h-5" />
              Host New Room
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (joinCodeInput.trim()) onJoinRoom(joinCodeInput.trim().toUpperCase());
              }}
              className="flex items-stretch gap-2 flex-1 min-w-[200px]"
            >
              <input
                type="text"
                maxLength={5}
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                placeholder="CODE"
                aria-label="Room Code"
                className="w-24 sm:w-28 px-3 py-3 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono font-bold text-center tracking-widest uppercase placeholder-slate-600 focus:outline-none focus:border-emerald-400"
              />
              <button
                type="submit"
                disabled={!connected || joinCodeInput.trim().length < 4}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-semibold text-sm disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
              >
                Join
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {!isStandalone && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-base transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Install App
              </button>
            )}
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
                <span>Open Friend Rooms</span>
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

        <aside className="lg:col-span-5 bg-slate-950/75 border border-white/10 rounded-2xl p-5 sm:p-6 space-y-4">
          <h2 className="font-display font-bold text-lg text-white">NoMercyUno Rules</h2>
          <div className="space-y-3 text-sm text-slate-300 leading-relaxed">
            <p>
              <strong className="text-white">Mercy Knockout:</strong> Reach 25+ cards and you are eliminated immediately. Win by emptying your hand or being the last survivor.
            </p>
            <p>
              <strong className="text-white">Stackable Draws:</strong> Stack +2, +4, +6, or +10 with equal or higher draw cards. Wild Reverse +4 rebounds in 2-player games.
            </p>
            <p>
              <strong className="text-white">Power Plays:</strong> 0 rotates all hands, 7 swaps hands with any player, Discard All drops an entire color, and Color Roulette flips until a chosen color hits.
            </p>
            <p>
              <strong className="text-white">UNO &amp; CAUGHT:</strong> Tap UNO at 2 cards before playing down to 1. Forget and the latest offender takes +5 cards when caught.
            </p>
          </div>
        </aside>
      </main>

      <footer className="w-full py-2 text-center text-[10px] text-slate-400/55">
        developed and designed by Anurag jadoun
      </footer>

      {installGuide && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-slate-950 border border-white/15 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display font-extrabold text-lg text-white">
                Install NoMercyUno
              </h2>
              <button
                type="button"
                onClick={() => setInstallGuide(null)}
                aria-label="Close"
                className="w-8 h-8 rounded-lg bg-slate-900 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {installGuide === 'ios' ? (
              <div className="space-y-3 text-sm text-slate-200 leading-relaxed">
                <p>
                  Tap the <strong>Share</strong> icon at the bottom, then tap{' '}
                  <strong>&apos;Add to Home Screen&apos;</strong>.
                </p>
                <div className="flex items-center justify-center gap-4 py-3 px-4 rounded-xl bg-slate-900 border border-white/10">
                  <div className="flex flex-col items-center gap-1 text-xs text-slate-300">
                    <span className="w-10 h-10 rounded-xl bg-slate-800 border border-white/15 flex items-center justify-center text-sky-400">
                      <Share className="w-5 h-5" />
                    </span>
                    <span>1. Share</span>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-500" />
                  <div className="flex flex-col items-center gap-1 text-xs text-slate-300">
                    <span className="w-10 h-10 rounded-xl bg-slate-800 border border-white/15 flex items-center justify-center text-emerald-400">
                      <PlusSquare className="w-5 h-5" />
                    </span>
                    <span>2. Add to Home</span>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-200 leading-relaxed">
                Open your browser menu and select <strong>&apos;Install app&apos;</strong> or{' '}
                <strong>&apos;Add to Home Screen&apos;</strong> to launch full-screen anytime.
              </p>
            )}

            <button
              type="button"
              onClick={() => setInstallGuide(null)}
              className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
