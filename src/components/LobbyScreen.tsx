import React, { useState } from 'react';
import {
  Copy,
  Check,
  Plus,
  Bot,
  Play,
  Users,
  Wifi,
  Radio,
  ArrowRight,
  LogOut,
  RefreshCw,
  Download,
  Share,
  PlusSquare,
  Pencil,
  X,
} from 'lucide-react';
import { LobbyPlayer, PublicRoomSummary } from '../types/uno';
import { InstallOutcome } from '../hooks/useAppInstallAndUpdate';
import { ANIMAL_MASCOTS, PlayerAvatar } from './PlayerAvatar';

export type ConnectionMode = 'quick_pin' | 'offline_hotspot';

interface LobbyScreenProps {
  playerName: string;
  avatarIndex: number;
  onChangeName: (name: string) => void;
  onChangeAvatar: (index: number) => void;
  connectionMode: ConnectionMode;
  onChangeConnectionMode: (mode: ConnectionMode) => void;
  roomCode: string | null;
  isHotspotRoom: boolean;
  isHost: boolean;
  lobbyPlayers: LobbyPlayer[];
  publicRooms: PublicRoomSummary[];
  connected: boolean;
  joinError: string | null;
  isStandalone: boolean;
  onInstallApp: () => Promise<InstallOutcome>;
  onCreateRoom: () => void;
  onJoinRoom: (pin: string) => void;
  onCreateHotspotInvite: () => Promise<string>;
  onAcceptHotspotReply: (replyCode: string) => Promise<void>;
  onJoinHotspotInvite: (inviteCode: string) => Promise<string>;
  onRefreshRooms: () => void;
  onLeaveRoom: () => void;
  onAddBot: () => void;
  onRemoveBot: (botId: string) => void;
  onStartGame: () => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  playerName,
  avatarIndex,
  onChangeName,
  onChangeAvatar,
  connectionMode,
  onChangeConnectionMode,
  roomCode,
  isHotspotRoom,
  isHost,
  lobbyPlayers,
  publicRooms,
  connected,
  joinError,
  isStandalone,
  onInstallApp,
  onCreateRoom,
  onJoinRoom,
  onCreateHotspotInvite,
  onAcceptHotspotReply,
  onJoinHotspotInvite,
  onRefreshRooms,
  onLeaveRoom,
  onAddBot,
  onRemoveBot,
  onStartGame,
}) => {
  const [joinPinInput, setJoinPinInput] = useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return (params.get('room') || '').replace(/\D/g, '').slice(0, 4);
    }
    return '';
  });
  const [copiedPin, setCopiedPin] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);
  const [installGuide, setInstallGuide] = useState<'ios' | 'manual' | null>(null);

  // Offline Hotspot handshake states
  const [hotspotInviteOut, setHotspotInviteOut] = useState('');
  const [hotspotReplyIn, setHotspotReplyIn] = useState('');
  const [hotspotInviteIn, setHotspotInviteIn] = useState('');
  const [hotspotReplyOut, setHotspotReplyOut] = useState('');
  const [hotspotStatus, setHotspotStatus] = useState<string | null>(null);
  const [hotspotBusy, setHotspotBusy] = useState(false);

  const handleInstallClick = async () => {
    const outcome = await onInstallApp();
    if (outcome === 'ios-guide') {
      setInstallGuide('ios');
    } else if (outcome === 'manual-guide') {
      setInstallGuide('manual');
    }
  };

  const handleCopyPin = async () => {
    if (!roomCode) return;
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopiedPin(true);
      window.setTimeout(() => setCopiedPin(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyInviteLink = async () => {
    if (!roomCode) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleGenerateHotspotInvite = async () => {
    setHotspotBusy(true);
    setHotspotStatus(null);
    try {
      const code = await onCreateHotspotInvite();
      setHotspotInviteOut(code);
    } catch (err) {
      setHotspotStatus(err instanceof Error ? err.message : 'Could not create invite code.');
    } finally {
      setHotspotBusy(false);
    }
  };

  const handleConnectHotspotFriend = async () => {
    if (!hotspotReplyIn.trim()) return;
    setHotspotBusy(true);
    setHotspotStatus(null);
    try {
      await onAcceptHotspotReply(hotspotReplyIn);
      setHotspotReplyIn('');
      setHotspotInviteOut('');
      setHotspotStatus('Friend connected to table!');
    } catch (err) {
      setHotspotStatus(err instanceof Error ? err.message : 'Invalid reply code.');
    } finally {
      setHotspotBusy(false);
    }
  };

  const handleJoinHotspotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hotspotInviteIn.trim()) return;
    setHotspotBusy(true);
    setHotspotStatus(null);
    try {
      const reply = await onJoinHotspotInvite(hotspotInviteIn);
      setHotspotReplyOut(reply);
      setHotspotStatus('Send this Reply Code back to the Host to finish joining.');
    } catch (err) {
      setHotspotStatus(err instanceof Error ? err.message : 'Invalid invite code.');
    } finally {
      setHotspotBusy(false);
    }
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ignore
    }
  };

  const renderAvatarPickerModal = () => {
    if (!showAvatarPicker) return null;
    return (
      <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-950 border border-white/15 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-extrabold text-lg text-white">
              Choose Your Animal Avatar
            </h2>
            <button
              type="button"
              onClick={() => setShowAvatarPicker(false)}
              aria-label="Close"
              className="w-8 h-8 rounded-lg bg-slate-900 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-4 gap-3">
            {ANIMAL_MASCOTS.map((animal, idx) => {
              const selected = idx === avatarIndex;
              return (
                <button
                  key={animal.id}
                  type="button"
                  onClick={() => {
                    onChangeAvatar(idx);
                    setShowAvatarPicker(false);
                  }}
                  className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border transition-transform active:scale-95 cursor-pointer ${
                    selected
                      ? 'bg-emerald-950/90 border-emerald-400 ring-2 ring-emerald-400/50'
                      : 'bg-slate-900/80 border-white/10 hover:bg-slate-800'
                  }`}
                >
                  <PlayerAvatar avatarIndex={idx} size="md" />
                  <span className="text-[11px] font-semibold text-slate-200">{animal.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const renderAvatarNameCard = (inputId: string) => (
    <section className="bg-slate-950/85 border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={inputId} className="text-xs sm:text-sm font-bold text-slate-200">
          Your Display Name
        </label>
        <button
          type="button"
          onClick={() => setShowAvatarPicker(true)}
          className="text-xs font-bold text-emerald-400 hover:text-emerald-300 transition-colors cursor-pointer"
        >
          Change Avatar
        </button>
      </div>

      <div className="flex items-center gap-3.5">
        <button
          type="button"
          onClick={() => setShowAvatarPicker(true)}
          aria-label="Change Avatar"
          className="relative shrink-0 cursor-pointer group"
        >
          <PlayerAvatar avatarIndex={avatarIndex} size="lg" />
          <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-slate-900 border-2 border-emerald-400 text-emerald-300 flex items-center justify-center group-hover:bg-emerald-500 group-hover:text-slate-950 transition-colors">
            <Pencil className="w-3 h-3" />
          </span>
        </button>

        <input
          id={inputId}
          type="text"
          maxLength={18}
          value={playerName}
          onChange={(e) => onChangeName(e.target.value)}
          placeholder="Enter your name"
          className="flex-1 min-w-0 px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 text-sm font-medium focus:outline-none focus:border-emerald-400"
        />
      </div>
    </section>
  );

  // --- ROOM LOBBY VIEW (WHEN SEATED IN A TABLE) ---
  if (roomCode) {
    return (
      <div className="min-h-dvh felt-surface flex flex-col justify-between">
        <header className="w-full max-w-4xl mx-auto px-4 py-3.5 flex items-center justify-between gap-4 border-b border-white/10">
          <span className="font-display font-black text-xl tracking-tight text-white whitespace-nowrap shrink-0">
            NoMercyUno
          </span>
          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900/80 border border-white/15 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Leave Table
          </button>
        </header>

        <main className="flex-1 w-full max-w-4xl mx-auto px-4 py-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-4">
            {renderAvatarNameCard('room-display-name')}

            <section className="bg-slate-950/85 border border-white/10 rounded-2xl p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-emerald-300/80">
                    {isHotspotRoom ? 'Offline Hotspot Table' : 'Room PIN'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5 mt-1">
                    <span className="font-mono font-bold text-3xl sm:text-4xl tracking-widest text-white tabular-nums">
                      {roomCode}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyPin}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-white transition-colors cursor-pointer"
                    >
                      {copiedPin ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedPin ? 'PIN Copied' : 'Copy PIN'}
                    </button>
                    {!isHotspotRoom && (
                      <button
                        type="button"
                        onClick={handleCopyInviteLink}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-white transition-colors cursor-pointer"
                      >
                        {copiedInvite ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Share className="w-3.5 h-3.5" />
                        )}
                        {copiedInvite ? 'Link Copied' : 'Invite Link'}
                      </button>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-400">Players Seated</p>
                  <p className="font-mono font-bold text-lg text-white tabular-nums">
                    {lobbyPlayers.length} / 8
                  </p>
                </div>
              </div>

              {isHotspotRoom && isHost && (
                <div className="p-4 rounded-xl bg-slate-900/90 border border-amber-400/30 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-amber-300">
                      Connect a Friend on Mobile Hotspot
                    </p>
                    <button
                      type="button"
                      onClick={handleGenerateHotspotInvite}
                      disabled={hotspotBusy || lobbyPlayers.length >= 8}
                      className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-50"
                    >
                      Generate Invite Code
                    </button>
                  </div>

                  {hotspotInviteOut && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] text-slate-300">
                        1. Copy and send this Invite Code to your friend:
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          readOnly
                          value={hotspotInviteOut}
                          className="flex-1 px-2.5 py-2 rounded-lg bg-slate-950 border border-white/15 font-mono text-[11px] text-emerald-300"
                        />
                        <button
                          type="button"
                          onClick={() => copyText(hotspotInviteOut)}
                          className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer"
                        >
                          Copy
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-300 pt-1">
                        2. Paste your friend&apos;s Reply Code below:
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={hotspotReplyIn}
                          onChange={(e) => setHotspotReplyIn(e.target.value)}
                          placeholder="Paste friend reply code..."
                          className="flex-1 px-2.5 py-2 rounded-lg bg-slate-950 border border-white/15 font-mono text-[11px] text-white"
                        />
                        <button
                          type="button"
                          onClick={handleConnectHotspotFriend}
                          disabled={hotspotBusy || !hotspotReplyIn.trim()}
                          className="px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-50"
                        >
                          Connect
                        </button>
                      </div>
                    </div>
                  )}

                  {hotspotStatus && (
                    <p className="text-xs text-emerald-300 font-medium">{hotspotStatus}</p>
                  )}
                </div>
              )}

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
                <div className="flex flex-wrap items-center gap-3 pt-1">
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
                  Connected to table {roomCode}. Waiting for host to deal cards...
                </div>
              )}
            </section>
          </div>

          <aside className="lg:col-span-5 bg-slate-950/75 border border-white/10 rounded-2xl p-5 space-y-3">
            <h2 className="font-display font-bold text-base text-white">NoMercyUno Rules</h2>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
              <li>1. 168-card deck, 7 starting cards each.</li>
              <li>2. Stack +2, +4, +6, +10 with equal or higher draw cards.</li>
              <li>3. Draw until playable when no card in hand matches.</li>
              <li>4. Reach 25+ cards and you are knocked out immediately.</li>
              <li>5. 0 rotates all hands; 7 swaps hands with any player.</li>
              <li>6. Tap UNO before dropping to 1 card; forget and opponents hit CAUGHT for +5.</li>
            </ul>
          </aside>
        </main>

        <footer className="w-full py-2 text-center text-[10px] text-slate-400/55">
          developed and designed by Anurag jadoun
        </footer>

        {renderAvatarPickerModal()}
      </div>
    );
  }

  // --- HOME LOBBY VIEW ---
  return (
    <div className="min-h-dvh felt-surface flex flex-col justify-between">
      {/* Minimal Header: ONLY NoMercyUno brand on the top-left */}
      <header className="w-full max-w-5xl mx-auto px-4 py-3.5 flex items-center justify-between gap-4 border-b border-white/10">
        <span className="font-display font-black text-2xl tracking-tight text-white whitespace-nowrap shrink-0">
          NoMercyUno
        </span>
        <div className="flex items-center gap-2 text-xs text-slate-300 whitespace-nowrap shrink-0">
          <Wifi className={`w-3.5 h-3.5 ${connected ? 'text-emerald-400' : 'text-amber-400'}`} />
          <span>{connected ? 'Connected' : 'Connecting...'}</span>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 py-5 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          {/* Install App Card (auto-hides when already installed in standalone mode) */}
          {!isStandalone && (
            <section className="bg-slate-950/85 border border-emerald-400/25 rounded-2xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs sm:text-sm font-medium text-slate-200">
                Add NoMercyUno to your home screen for full-screen play
              </p>
              <button
                type="button"
                onClick={handleInstallClick}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                Install App
              </button>
            </section>
          )}

          {/* Avatar + Display Name Card */}
          {renderAvatarNameCard('home-display-name')}

          {/* Connection Mode Card */}
          <section className="bg-slate-950/85 border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="space-y-3">
              <h2 className="font-display font-bold text-base text-white">Connection Mode</h2>

              {/* Segmented Toggle: Quick PIN | Offline Hotspot */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-900 border border-white/10">
                <button
                  type="button"
                  onClick={() => onChangeConnectionMode('quick_pin')}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    connectionMode === 'quick_pin'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Wifi className="w-4 h-4 shrink-0" />
                  <span>Quick PIN</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeConnectionMode('offline_hotspot')}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    connectionMode === 'offline_hotspot'
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Radio className="w-4 h-4 shrink-0" />
                  <span>Offline Hotspot</span>
                </button>
              </div>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {connectionMode === 'quick_pin'
                  ? "Host a table to get a 4-digit Room PIN, or enter a friend's PIN to jump straight into the match."
                  : 'Turn on one Mobile Hotspot and connect friends directly with zero internet or mobile data.'}
              </p>
            </div>

            {connectionMode === 'quick_pin' ? (
              <>
                <button
                  type="button"
                  onClick={onCreateRoom}
                  disabled={!connected}
                  className="w-full flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-extrabold text-base disabled:opacity-45 transition-colors cursor-pointer"
                >
                  <Plus className="w-5 h-5" />
                  Create Table (Host)
                </button>

                <div className="relative flex items-center justify-center">
                  <div className="w-full border-t border-white/10" />
                  <span className="px-3 bg-slate-950 text-xs font-medium text-slate-400 whitespace-nowrap">
                    or join a friend&apos;s table
                  </span>
                  <div className="w-full border-t border-white/10" />
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (joinPinInput.trim().length === 4) {
                      onJoinRoom(joinPinInput.trim());
                    }
                  }}
                  className="flex items-stretch gap-2.5"
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={joinPinInput}
                    onChange={(e) => setJoinPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="4-digit PIN"
                    aria-label="4-digit Room PIN"
                    className="flex-1 px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono font-bold text-center text-lg tracking-widest placeholder-slate-600 focus:outline-none focus:border-emerald-400"
                  />
                  <button
                    type="submit"
                    disabled={!connected || joinPinInput.trim().length !== 4}
                    className="inline-flex items-center justify-center gap-1.5 px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-display font-bold text-sm disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Join
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onCreateRoom}
                  className="w-full flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-base transition-colors cursor-pointer"
                >
                  <Plus className="w-5 h-5" />
                  Create Table (Host)
                </button>

                <div className="relative flex items-center justify-center">
                  <div className="w-full border-t border-white/10" />
                  <span className="px-3 bg-slate-950 text-xs font-medium text-slate-400 whitespace-nowrap">
                    or join a friend&apos;s table
                  </span>
                  <div className="w-full border-t border-white/10" />
                </div>

                <form onSubmit={handleJoinHotspotSubmit} className="space-y-2.5">
                  <div className="flex items-stretch gap-2">
                    <input
                      type="text"
                      value={hotspotInviteIn}
                      onChange={(e) => setHotspotInviteIn(e.target.value)}
                      placeholder="Paste Host Invite Code"
                      aria-label="Host Invite Code"
                      className="flex-1 px-3.5 py-3 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono text-xs placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="submit"
                      disabled={hotspotBusy || !hotspotInviteIn.trim()}
                      className="inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-display font-bold text-sm disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Join
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>

                  {hotspotReplyOut && (
                    <div className="p-3 rounded-xl bg-slate-900 border border-emerald-400/30 space-y-2">
                      <p className="text-xs font-semibold text-emerald-300">
                        Copy this Reply Code and send it back to the Host:
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          readOnly
                          value={hotspotReplyOut}
                          className="flex-1 px-2.5 py-2 rounded-lg bg-slate-950 border border-white/15 font-mono text-[11px] text-white"
                        />
                        <button
                          type="button"
                          onClick={() => copyText(hotspotReplyOut)}
                          className="px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
                        >
                          Copy
                        </button>
                      </div>
                    </div>
                  )}

                  {hotspotStatus && (
                    <p className="text-xs text-amber-300 font-medium">{hotspotStatus}</p>
                  )}
                </form>
              </>
            )}

            {joinError && (
              <div className="px-4 py-2.5 rounded-xl bg-red-950/70 border border-red-500/40 text-sm text-red-200">
                {joinError}
              </div>
            )}

            {connectionMode === 'quick_pin' && (
              <div className="pt-2 border-t border-white/10">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                    <Users className="w-4 h-4 text-emerald-400" />
                    <span>Open Friend Tables</span>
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
                  <p className="text-sm text-slate-400 py-2">
                    No open tables right now. Create a table to get your 4-digit PIN.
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
                              PIN {room.code}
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
                          Join
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        <aside className="lg:col-span-5 bg-slate-950/75 border border-white/10 rounded-2xl p-5 sm:p-6 space-y-4">
          <h2 className="font-display font-bold text-lg text-white">NoMercyUno Rules</h2>
          <div className="space-y-3 text-sm text-slate-300 leading-relaxed">
            <p>
              <strong className="text-white">Mercy Knockout:</strong> Reach 25+ cards and you are knocked out immediately. Win by emptying your hand or being the last survivor.
            </p>
            <p>
              <strong className="text-white">Stackable Draws:</strong> Stack +2, +4, +6, or +10 with equal or higher draw cards. Wild Reverse +4 rebounds in 2-player games.
            </p>
            <p>
              <strong className="text-white">Combo Multi-Play:</strong> Hold any playable number card (0–9) to throw all identical copies together in one move.
            </p>
            <p>
              <strong className="text-white">UNO &amp; CAUGHT:</strong> Tap UNO before dropping to 1 card. Forget and the latest offender takes +5 cards when caught.
            </p>
          </div>
        </aside>
      </main>

      <footer className="w-full py-2 text-center text-[10px] text-slate-400/55">
        developed and designed by Anurag jadoun
      </footer>

      {renderAvatarPickerModal()}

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
