import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Copy,
  Check,
  Plus,
  Bot,
  Play,
  Wifi,
  Radio,
  ArrowRight,
  LogOut,
  Download,
  Share,
  PlusSquare,
  Pencil,
  X,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { LobbyPlayer } from '../types/uno';
import { ConnectionStatus } from '../net/mqttRoom';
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
  bonusZeroSevenEnabled: boolean;
  onToggleBonusZeroSeven: () => void;
  connectionStatus: ConnectionStatus;
  isCreatingRoom: boolean;
  isJoining: boolean;
  joinError: string | null;
  savedSession: { roomCode: string } | null;
  onRejoinSession: () => void;
  onClearSavedSession: () => void;
  isStandalone: boolean;
  onInstallApp: () => Promise<InstallOutcome>;
  onCreateRoom: () => void;
  onCreateDirectHotspotRoom: () => void;
  onJoinRoom: (pin: string) => void;
  onCreateHotspotInvite: () => Promise<string>;
  onAcceptHotspotReply: (replyCode: string) => Promise<void>;
  onJoinHotspotInvite: (inviteCode: string) => Promise<string>;
  onLeaveRoom: () => void;
  onAddBot: () => void;
  onRemoveBot: (botId: string) => void;
  onStartGame: () => void;
}

function extractHotspotCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.includes('?hotspot=')) {
      const url = new URL(trimmed);
      return url.searchParams.get('hotspot') || trimmed;
    }
  } catch {
    // Not a full URL, use raw string
  }
  return trimmed;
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
  bonusZeroSevenEnabled,
  onToggleBonusZeroSeven,
  connectionStatus,
  isCreatingRoom,
  isJoining,
  joinError,
  savedSession,
  onRejoinSession,
  onClearSavedSession,
  isStandalone,
  onInstallApp,
  onCreateRoom,
  onCreateDirectHotspotRoom,
  onJoinRoom,
  onCreateHotspotInvite,
  onAcceptHotspotReply,
  onJoinHotspotInvite,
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

  // Expandable Direct Offline Link inside Mobile Hotspot
  const [showDirectOffline, setShowDirectOffline] = useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return Boolean(params.get('hotspot'));
    }
    return false;
  });
  const [hotspotInviteOut, setHotspotInviteOut] = useState('');
  const [hotspotQrDataUrl, setHotspotQrDataUrl] = useState('');
  const [hotspotReplyIn, setHotspotReplyIn] = useState('');
  const [hotspotInviteIn, setHotspotInviteIn] = useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('hotspot') || '';
    }
    return '';
  });
  const [hotspotReplyOut, setHotspotReplyOut] = useState('');
  const [hotspotStatus, setHotspotStatus] = useState<string | null>(null);
  const [hotspotBusy, setHotspotBusy] = useState(false);

  useEffect(() => {
    if (!hotspotInviteOut) {
      setHotspotQrDataUrl('');
      return;
    }
    let cancelled = false;
    const shareUrl = `${window.location.origin}${window.location.pathname}?hotspot=${encodeURIComponent(
      hotspotInviteOut
    )}`;
    QRCode.toDataURL(shareUrl, {
      width: 220,
      margin: 2,
      errorCorrectionLevel: 'L',
      color: { dark: '#0B0E14', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setHotspotQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setHotspotQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [hotspotInviteOut]);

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
    const cleanCode = extractHotspotCode(hotspotInviteIn);
    if (!cleanCode) return;
    setHotspotBusy(true);
    setHotspotStatus(null);
    try {
      const reply = await onJoinHotspotInvite(cleanCode);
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
      <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#151A24] border border-white/[0.1] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-extrabold text-lg text-white">
              Choose Your Animal Avatar
            </h2>
            <button
              type="button"
              onClick={() => setShowAvatarPicker(false)}
              aria-label="Close"
              className="w-9 h-9 rounded-xl bg-[#0B0E14] border border-white/[0.1] flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2.5">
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
                      ? 'bg-[#E52521]/20 border-[#E52521] ring-2 ring-[#E52521]/40'
                      : 'bg-[#0B0E14] border-white/[0.08] hover:border-white/20'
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
    <section className="bg-[#151A24] border border-white/[0.08] rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={inputId} className="text-xs sm:text-sm font-bold text-slate-200">
          Your Display Name
        </label>
        <button
          type="button"
          onClick={() => setShowAvatarPicker(true)}
          className="text-xs font-bold text-[#F59E0B] hover:text-[#fbbf24] transition-colors cursor-pointer whitespace-nowrap"
        >
          Change Avatar
        </button>
      </div>

      <div className="flex items-center gap-3 w-full max-w-full">
        <button
          type="button"
          onClick={() => setShowAvatarPicker(true)}
          aria-label="Change Avatar"
          className="relative shrink-0 cursor-pointer group"
        >
          <PlayerAvatar avatarIndex={avatarIndex} size="lg" />
          <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#151A24] border-2 border-[#F59E0B] text-[#F59E0B] flex items-center justify-center group-hover:bg-[#F59E0B] group-hover:text-[#0B0E14] transition-colors">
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
          className="flex-1 min-w-0 w-full px-4 py-3 rounded-xl bg-[#0B0E14] border border-white/[0.1] text-white placeholder-slate-500 text-sm font-medium focus:outline-none focus:border-[#F59E0B]"
        />
      </div>
    </section>
  );

  const hasValidName = playerName.trim().length > 0;

  const renderPinCreateAndJoin = (accent: 'crimson' | 'gold') => (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onCreateRoom}
        disabled={!hasValidName || isCreatingRoom}
        className={`w-full flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl font-display font-extrabold text-base active:scale-[0.98] disabled:opacity-55 transition-all cursor-pointer ${
          accent === 'crimson'
            ? 'bg-[#E52521] hover:bg-[#f0322e] text-white'
            : 'bg-[#F59E0B] hover:bg-[#fbbf24] text-[#0B0E14]'
        }`}
      >
        {!isCreatingRoom && <Plus className="w-5 h-5" />}
        <span>{isCreatingRoom ? 'Creating room...' : 'Create Room (Host)'}</span>
      </button>

      <div className="space-y-2">
        <label htmlFor="join-pin-input" className="block text-xs font-semibold text-slate-400">
          Join with PIN
        </label>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const clean = joinPinInput.replace(/\D/g, '').trim();
            if (clean.length === 4 && hasValidName && !isJoining) {
              onJoinRoom(clean);
            }
          }}
          className="flex items-center gap-2 w-full max-w-full"
        >
          <input
            id="join-pin-input"
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={joinPinInput}
            onChange={(e) => setJoinPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="4-digit PIN"
            aria-label="4-digit Room PIN"
            className="flex-1 min-w-0 w-full px-3.5 py-3 rounded-xl bg-[#0B0E14] border border-white/[0.12] text-white font-mono font-bold text-center text-lg tracking-widest placeholder-slate-500 focus:outline-none focus:border-[#F59E0B]"
          />
          <button
            type="submit"
            disabled={!hasValidName || isJoining || joinPinInput.trim().length !== 4}
            className="shrink-0 min-h-[48px] inline-flex items-center justify-center gap-1.5 px-4 sm:px-5 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#fbbf24] active:scale-[0.98] text-[#0B0E14] font-display font-extrabold text-xs sm:text-sm disabled:opacity-45 transition-all cursor-pointer whitespace-nowrap"
          >
            {isJoining ? (
              <span>Joining...</span>
            ) : (
              <>
                <span>Join</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );

  // --- ROOM WAITING LOBBY VIEW ---
  if (roomCode) {
    return (
      <div className="lobby-scroll obsidian-surface flex flex-col justify-between">
        <header className="w-full max-w-4xl mx-auto px-4 pb-3 flex items-center justify-between gap-3 border-b border-white/[0.08]">
          <span className="font-display font-black text-2xl tracking-tight text-white whitespace-nowrap shrink-0">
            NoMercy<span className="text-[#E52521]">Uno</span>
          </span>
          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#151A24] border border-white/[0.1] text-xs font-semibold text-slate-200 hover:border-white/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Leave Table
          </button>
        </header>

        <main className="flex-1 w-full max-w-4xl mx-auto px-4 py-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-7 space-y-4 min-w-0">
            {renderAvatarNameCard('room-display-name')}

            <section className="bg-[#151A24] border border-white/[0.08] rounded-2xl p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#F59E0B]">
                    {isHotspotRoom ? 'Direct Offline Hotspot Table' : 'Room PIN'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <span className="font-mono font-bold text-3xl sm:text-4xl tracking-widest text-white tabular-nums">
                      {roomCode}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyPin}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0B0E14] hover:border-white/25 border border-white/[0.12] text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {copiedPin ? (
                        <Check className="w-3.5 h-3.5 text-[#F59E0B]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedPin ? 'Copied!' : 'Copy PIN'}
                    </button>
                    {!isHotspotRoom && (
                      <button
                        type="button"
                        onClick={handleCopyInviteLink}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0B0E14] hover:border-white/25 border border-white/[0.12] text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {copiedInvite ? (
                          <Check className="w-3.5 h-3.5 text-[#F59E0B]" />
                        ) : (
                          <Share className="w-3.5 h-3.5" />
                        )}
                        {copiedInvite ? 'Copied!' : 'Invite Link'}
                      </button>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs text-slate-400">Players</p>
                  <p className="font-mono font-bold text-lg text-white tabular-nums">
                    {lobbyPlayers.length} / 8
                  </p>
                </div>
              </div>

              {isHotspotRoom && isHost && (
                <div className="p-3.5 rounded-xl bg-[#0B0E14] border border-[#F59E0B]/30 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#F59E0B]">
                      Direct Offline Friend Connect
                    </p>
                    <button
                      type="button"
                      onClick={handleGenerateHotspotInvite}
                      disabled={hotspotBusy || lobbyPlayers.length >= 8}
                      className="px-3 py-1.5 rounded-lg bg-[#F59E0B] hover:bg-[#fbbf24] text-[#0B0E14] font-bold text-xs cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      Generate Invite Code
                    </button>
                  </div>

                  {hotspotInviteOut && (
                    <div className="space-y-2.5">
                      <p className="text-[11px] text-slate-300">
                        1. Have your friend scan this QR or paste the Invite Code:
                      </p>
                      {hotspotQrDataUrl && (
                        <div className="flex justify-center p-2 rounded-xl bg-white w-fit mx-auto">
                          <img
                            src={hotspotQrDataUrl}
                            alt="Direct room invite QR code"
                            className="w-36 h-36"
                          />
                        </div>
                      )}
                      <div className="flex items-center gap-2 w-full max-w-full">
                        <input
                          type="text"
                          readOnly
                          value={hotspotInviteOut}
                          className="flex-1 min-w-0 w-full px-2.5 py-2 rounded-lg bg-[#151A24] border border-white/10 font-mono text-[11px] text-[#F59E0B]"
                        />
                        <button
                          type="button"
                          onClick={() => copyText(hotspotInviteOut)}
                          className="px-3 py-2 rounded-lg bg-[#151A24] border border-white/15 text-xs font-semibold text-white cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          Copy
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-300 pt-1">
                        2. Paste your friend&apos;s Reply Code below:
                      </p>
                      <div className="flex items-center gap-2 w-full max-w-full">
                        <input
                          type="text"
                          value={hotspotReplyIn}
                          onChange={(e) => setHotspotReplyIn(e.target.value)}
                          placeholder="Paste friend reply code..."
                          className="flex-1 min-w-0 w-full px-2.5 py-2 rounded-lg bg-[#151A24] border border-white/10 font-mono text-[11px] text-white"
                        />
                        <button
                          type="button"
                          onClick={handleConnectHotspotFriend}
                          disabled={hotspotBusy || !hotspotReplyIn.trim()}
                          className="px-3 py-2 rounded-lg bg-[#E52521] hover:bg-[#f0322e] text-white font-bold text-xs cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
                        >
                          Connect
                        </button>
                      </div>
                    </div>
                  )}

                  {hotspotStatus && (
                    <p className="text-xs text-[#F59E0B] font-medium">{hotspotStatus}</p>
                  )}
                </div>
              )}

              <div className="space-y-2">
                {lobbyPlayers.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#0B0E14] border border-white/[0.08]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlayerAvatar avatarIndex={p.avatarIndex} size="sm" />
                      <span className="font-semibold text-sm text-white truncate">{p.name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-xs">
                      {p.isHost ? (
                        <span className="font-mono font-bold text-[11px] text-[#F59E0B]">HOST</span>
                      ) : (
                        <span className="text-slate-400">{p.isBot ? 'Bot' : 'Joined'}</span>
                      )}
                      {isHost && p.isBot && (
                        <button
                          type="button"
                          onClick={() => onRemoveBot(p.id)}
                          aria-label={`Remove ${p.name}`}
                          className="w-7 h-7 rounded-lg bg-[#151A24] border border-white/10 hover:text-red-300 text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* 0 & 7 Bonus Rules Toggle (Host) / Read-Only Status (Guests) */}
              <div className="p-3.5 rounded-xl bg-[#0B0E14] border border-white/[0.08] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white">0 &amp; 7 Bonus Rules</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    0 passes all hands • 7 swaps hands with a player
                  </p>
                </div>

                {isHost ? (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={bonusZeroSevenEnabled}
                    aria-label="Toggle 0 and 7 Bonus Rules"
                    onClick={onToggleBonusZeroSeven}
                    className={`relative shrink-0 inline-flex items-center w-14 h-8 rounded-full transition-colors cursor-pointer border ${
                      bonusZeroSevenEnabled
                        ? 'bg-[#F59E0B] border-[#fbbf24]'
                        : 'bg-[#151A24] border-white/20'
                    }`}
                  >
                    <span
                      className={`inline-block w-6 h-6 rounded-full bg-white shadow-sm transition-transform ${
                        bonusZeroSevenEnabled ? 'translate-x-7' : 'translate-x-1'
                      }`}
                    />
                  </button>
                ) : (
                  <span
                    className={`shrink-0 px-2.5 py-1 rounded-lg font-mono text-xs font-bold border ${
                      bonusZeroSevenEnabled
                        ? 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#F59E0B]'
                        : 'bg-[#151A24] border-white/15 text-slate-300'
                    }`}
                  >
                    0 &amp; 7 Bonus Rules: {bonusZeroSevenEnabled ? 'ON' : 'OFF'}
                  </span>
                )}
              </div>

              {isHost ? (
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={onAddBot}
                    disabled={lobbyPlayers.length >= 8}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#0B0E14] hover:border-white/25 border border-white/[0.12] text-sm font-semibold text-slate-100 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Bot className="w-4 h-4" />
                    + Add Bot
                  </button>
                  <button
                    type="button"
                    onClick={onStartGame}
                    disabled={lobbyPlayers.length < 2}
                    className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#E52521] hover:bg-[#f0322e] active:scale-[0.98] text-white font-display font-bold text-base disabled:opacity-45 disabled:cursor-not-allowed transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Start Match
                  </button>
                </div>
              ) : (
                <div className="px-4 py-3 rounded-xl bg-[#0B0E14] border border-white/[0.08] text-sm text-slate-300 text-center">
                  Waiting for host to start the match...
                </div>
              )}
            </section>
          </div>

          <aside className="lg:col-span-5 bg-[#151A24] border border-white/[0.08] rounded-2xl p-4 space-y-4 min-w-0">
            <h2 className="font-display font-bold text-lg text-white">NoMercyUno Rules</h2>

            <div className="space-y-4 text-xs sm:text-sm text-slate-300 leading-relaxed">
              <div className="space-y-1.5">
                <h3 className="font-display font-bold text-xs uppercase tracking-wider text-[#F59E0B]">
                  1. Setup &amp; How to Win
                </h3>
                <ul className="space-y-1.5">
                  <li>
                    <strong className="text-white">Starting Hand:</strong> Every player starts with{' '}
                    <strong className="text-white">7 cards</strong>.
                  </li>
                  <li>
                    <strong className="text-white">2 Ways to Win:</strong> Win either by{' '}
                    <strong className="text-white">emptying all your cards first</strong>, OR by being the{' '}
                    <strong className="text-white">last player surviving</strong> after everyone else gets knocked out.
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-white/[0.06]">
                <h3 className="font-display font-bold text-xs uppercase tracking-wider text-[#F59E0B]">
                  2. Core No Mercy Rules
                </h3>
                <ul className="space-y-1.5">
                  <li>
                    <strong className="text-white">Mercy Knockout (25-Card Limit):</strong> If you ever hold{' '}
                    <strong className="text-white">25 or more cards</strong> in your hand at any time, you are{' '}
                    <strong className="text-white">immediately eliminated</strong> from the game!
                  </li>
                  <li>
                    <strong className="text-white">Draw Stacking (+2, +4, +6, +10):</strong> If someone plays a Draw card on you, you can stack another Draw card of{' '}
                    <strong className="text-white">equal or higher value</strong> on top to pass the combined total to the next player. Whoever cannot stack must draw all accumulated cards and lose their turn.
                  </li>
                  <li>
                    <strong className="text-white">Draw Until You Can Play:</strong> If you have no matching card on your turn, keep drawing cards one by one from the deck until you get a playable card (or reach 25 cards and get knocked out).
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-white/[0.06]">
                <h3 className="font-display font-bold text-xs uppercase tracking-wider text-[#F59E0B]">
                  3. Special &amp; Wild Power Cards
                </h3>
                <ul className="space-y-1.5">
                  <li>
                    <strong className="text-white">Discard All (Colored):</strong> Play this card and throw away{' '}
                    <strong className="text-white">every card of that same color</strong> from your hand all at once.
                  </li>
                  <li>
                    <strong className="text-white">Skip Everyone (Colored):</strong> Skips every other player at the table so you immediately get{' '}
                    <strong className="text-white">another turn</strong>.
                  </li>
                  <li>
                    <strong className="text-white">Wild Draw 6 (Black):</strong> Pick any color and force the next player to draw{' '}
                    <strong className="text-white">6 cards</strong> (can only be stacked with +6 or +10).
                  </li>
                  <li>
                    <strong className="text-white">Wild Draw 10 (Black):</strong> Pick any color and force the next player to draw{' '}
                    <strong className="text-white">10 cards</strong> (can only be stacked with another +10).
                  </li>
                  <li>
                    <strong className="text-white">Wild Reverse Draw 4 (Black):</strong> Reverses play direction, lets you pick a color, and gives{' '}
                    <strong className="text-white">+4 cards</strong> to the next player in the new direction.{' '}
                    <em className="text-slate-200">(In a 2-player game, the +4 bounces right back onto you unless you stack!)</em>
                  </li>
                  <li>
                    <strong className="text-white">Wild Color Roulette (Black):</strong> Cannot be stacked! The next player chooses a color, then flips cards one by one from the deck until they reveal a card of that color (Wilds don&apos;t count)—and must add{' '}
                    <strong className="text-white">all flipped cards</strong> to their hand.
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-white/[0.06]">
                <h3 className="font-display font-bold text-xs uppercase tracking-wider text-[#F59E0B]">
                  4. Custom Table Controls &amp; Optional Bonus Rules
                </h3>
                <ul className="space-y-1.5">
                  <li>
                    <strong className="text-white">Combo Multi-Play (Long Press):</strong> Hold down any playable normal number card (0–9) to throw all identical copies (same color + same number) together in one move.
                  </li>
                  <li>
                    <strong className="text-white">UNO &amp; CAUGHT Rule:</strong> Tap{' '}
                    <strong className="text-white">UNO</strong> right before dropping to 1 card. If you forget, the{' '}
                    <strong className="text-white">CAUGHT</strong> button flashes{' '}
                    <strong className="text-red-400">RED</strong> for opponents—whoever gets caught draws{' '}
                    <strong className="text-white">+5 penalty cards</strong> (applies to the latest player who forgot).
                  </li>
                  <li>
                    <strong className="text-white">0 &amp; 7 Bonus Rules (Optional — Host Toggle):</strong> When turned{' '}
                    <strong className="text-white">ON</strong> in the lobby, playing <strong className="text-white">0</strong> passes everyone&apos;s cards to the next player, and playing <strong className="text-white">7</strong> lets you swap hands with any player you choose. When <strong className="text-white">OFF</strong>, they act like normal numbers.
                  </li>
                </ul>
              </div>
            </div>
          </aside>
        </main>

        <footer className="w-full py-2 text-center text-[10px] text-slate-500">
          developed and designed by Anurag jadoun
        </footer>

        {renderAvatarPickerModal()}
      </div>
    );
  }

  // --- HOME LOBBY VIEW (SCROLLABLE, ZERO OVERFLOW, STRICTLY 2 MODES) ---
  return (
    <div className="lobby-scroll obsidian-surface flex flex-col justify-between">
      {/* Top-Left Header: ONLY NoMercyUno */}
      <header className="w-full max-w-4xl mx-auto px-4 pb-3 flex items-center justify-between gap-3 border-b border-white/[0.08]">
        <span className="font-display font-black text-2xl tracking-tight text-white whitespace-nowrap shrink-0">
          NoMercy<span className="text-[#E52521]">Uno</span>
        </span>
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0">
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              connectionStatus === 'online'
                ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]'
                : connectionStatus === 'connecting'
                ? 'bg-[#F59E0B] animate-pulse'
                : 'bg-[#E52521]'
            }`}
          />
          <span>
            {connectionStatus === 'online'
              ? 'Online'
              : connectionStatus === 'connecting'
              ? 'Connecting...'
              : 'Offline'}
          </span>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 py-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 space-y-4 min-w-0">
          {/* Session Recovery Banner */}
          {savedSession && (
            <section className="bg-[#151A24] border border-[#F59E0B]/40 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs sm:text-sm font-semibold text-white">
                Previous table found <span className="text-white/40" aria-hidden="true">·</span>{' '}
                <span className="font-mono text-[#F59E0B]">PIN {savedSession.roomCode}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onRejoinSession}
                  disabled={isJoining}
                  className="px-3.5 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#fbbf24] text-[#0B0E14] font-display font-bold text-xs cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {isJoining ? 'Connecting...' : 'Rejoin'}
                </button>
                <button
                  type="button"
                  onClick={onClearSavedSession}
                  className="px-3 py-2 rounded-xl bg-[#0B0E14] border border-white/[0.12] hover:border-white/25 text-slate-300 font-semibold text-xs cursor-pointer whitespace-nowrap"
                >
                  Clear
                </button>
              </div>
            </section>
          )}

          {/* Install App Card (auto-hides in standalone mode) */}
          {!isStandalone && (
            <section className="bg-[#151A24] border border-white/[0.08] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs sm:text-sm font-medium text-slate-200 flex-1 min-w-[180px]">
                Add NoMercyUno to your home screen for full-screen play
              </p>
              <button
                type="button"
                onClick={handleInstallClick}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#fbbf24] active:scale-[0.98] text-[#0B0E14] font-display font-bold text-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                Install App
              </button>
            </section>
          )}

          {/* Player Card (Avatar + Display Name + Change Avatar) */}
          {renderAvatarNameCard('home-display-name')}

          {/* Strictly 2 Connection Modes Card */}
          <section className="bg-[#151A24] border border-white/[0.08] rounded-2xl p-4 space-y-4">
            <div className="space-y-3">
              <h2 className="font-display font-bold text-base text-white">Connection Mode</h2>

              {/* Segmented Toggle: Same Wi-Fi | Mobile Hotspot */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0B0E14] border border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => onChangeConnectionMode('quick_pin')}
                  className={`flex items-center justify-center gap-2 py-2.5 px-2.5 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    connectionMode === 'quick_pin'
                      ? 'bg-[#E52521] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Wifi className="w-4 h-4 shrink-0" />
                  <span>Same Wi-Fi</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeConnectionMode('offline_hotspot')}
                  className={`flex items-center justify-center gap-2 py-2.5 px-2.5 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    connectionMode === 'offline_hotspot'
                      ? 'bg-[#F59E0B] text-[#0B0E14]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Radio className="w-4 h-4 shrink-0" />
                  <span>Mobile Hotspot</span>
                </button>
              </div>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {connectionMode === 'quick_pin'
                  ? 'Everyone connected to the same Wi-Fi can host or join with a 4-digit PIN.'
                  : "Turn on your phone's Hotspot, let friends connect to it, and play directly without internet."}
              </p>
            </div>

            {connectionMode === 'quick_pin' ? (
              renderPinCreateAndJoin('crimson')
            ) : (
              <div className="space-y-4">
                {renderPinCreateAndJoin('gold')}

                {/* Expandable "No Internet? Direct Offline Link" */}
                <div className="pt-2 border-t border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setShowDirectOffline((v) => !v)}
                    className="w-full flex items-center justify-between gap-2 py-2 text-xs font-bold text-[#F59E0B] hover:text-[#fbbf24] cursor-pointer"
                  >
                    <span>Playing Offline (Zero Data)?</span>
                    {showDirectOffline ? (
                      <ChevronUp className="w-4 h-4 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 shrink-0" />
                    )}
                  </button>

                  {showDirectOffline && (
                    <div className="mt-2 p-3.5 rounded-xl bg-[#0B0E14] border border-white/[0.08] space-y-3">
                      <button
                        type="button"
                        onClick={onCreateDirectHotspotRoom}
                        disabled={!hasValidName}
                        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#151A24] hover:border-white/25 border border-[#F59E0B]/40 text-[#F59E0B] font-display font-bold text-sm disabled:opacity-45 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        Host Offline Hotspot Table
                      </button>

                      <form onSubmit={handleJoinHotspotSubmit} className="space-y-2.5">
                        <div className="flex items-center gap-2 w-full max-w-full">
                          <input
                            type="text"
                            value={hotspotInviteIn}
                            onChange={(e) => setHotspotInviteIn(e.target.value)}
                            placeholder="Paste Host Invite Code"
                            aria-label="Host Invite Code"
                            className="flex-1 min-w-0 w-full px-3 py-2.5 rounded-xl bg-[#151A24] border border-white/[0.12] text-white font-mono text-xs placeholder-slate-500 focus:outline-none focus:border-[#F59E0B]"
                          />
                          <button
                            type="submit"
                            disabled={!hasValidName || hotspotBusy || !hotspotInviteIn.trim()}
                            className="shrink-0 min-h-[42px] inline-flex items-center justify-center gap-1 px-4 py-2 rounded-xl bg-[#E52521] hover:bg-[#f0322e] text-white font-display font-bold text-xs disabled:opacity-45 cursor-pointer whitespace-nowrap"
                          >
                            Join
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {hotspotReplyOut && (
                          <div className="p-3 rounded-xl bg-[#151A24] border border-[#F59E0B]/30 space-y-2">
                            <p className="text-xs font-semibold text-[#F59E0B]">
                              Copy this Reply Code and send it back to the Host:
                            </p>
                            <div className="flex items-center gap-2 w-full max-w-full">
                              <input
                                type="text"
                                readOnly
                                value={hotspotReplyOut}
                                className="flex-1 min-w-0 w-full px-2.5 py-2 rounded-lg bg-[#0B0E14] border border-white/10 font-mono text-[11px] text-white"
                              />
                              <button
                                type="button"
                                onClick={() => copyText(hotspotReplyOut)}
                                className="shrink-0 px-3 py-2 rounded-lg bg-[#F59E0B] hover:bg-[#fbbf24] text-[#0B0E14] font-bold text-xs cursor-pointer whitespace-nowrap"
                              >
                                Copy
                              </button>
                            </div>
                          </div>
                        )}

                        {hotspotStatus && (
                          <p className="text-xs text-[#F59E0B] font-medium">{hotspotStatus}</p>
                        )}
                      </form>
                    </div>
                  )}
                </div>
              </div>
            )}

            {joinError && (
              <div className="px-4 py-2.5 rounded-xl bg-[#E52521]/15 border border-[#E52521]/40 text-sm text-red-200">
                {joinError}
              </div>
            )}
          </section>
        </div>

        <aside className="lg:col-span-5 bg-[#151A24] border border-white/[0.08] rounded-2xl p-4 space-y-4 min-w-0">
          <h2 className="font-display font-bold text-lg text-white">NoMercyUno Rules</h2>

          <div className="space-y-4 text-xs sm:text-sm text-slate-300 leading-relaxed">
            <div className="space-y-1.5">
              <h3 className="font-display font-bold text-xs uppercase tracking-wider text-[#F59E0B]">
                1. Setup &amp; How to Win
              </h3>
              <ul className="space-y-1.5">
                <li>
                  <strong className="text-white">Starting Hand:</strong> Every player starts with{' '}
                  <strong className="text-white">7 cards</strong>.
                </li>
                <li>
                  <strong className="text-white">2 Ways to Win:</strong> Win either by{' '}
                  <strong className="text-white">emptying all your cards first</strong>, OR by being the{' '}
                  <strong className="text-white">last player surviving</strong> after everyone else gets knocked out.
                </li>
              </ul>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-white/[0.06]">
              <h3 className="font-display font-bold text-xs uppercase tracking-wider text-[#F59E0B]">
                2. Core No Mercy Rules
              </h3>
              <ul className="space-y-1.5">
                <li>
                  <strong className="text-white">Mercy Knockout (25-Card Limit):</strong> If you ever hold{' '}
                  <strong className="text-white">25 or more cards</strong> in your hand at any time, you are{' '}
                  <strong className="text-white">immediately eliminated</strong> from the game!
                </li>
                <li>
                  <strong className="text-white">Draw Stacking (+2, +4, +6, +10):</strong> If someone plays a Draw card on you, you can stack another Draw card of{' '}
                  <strong className="text-white">equal or higher value</strong> on top to pass the combined total to the next player. Whoever cannot stack must draw all accumulated cards and lose their turn.
                </li>
                <li>
                  <strong className="text-white">Draw Until You Can Play:</strong> If you have no matching card on your turn, keep drawing cards one by one from the deck until you get a playable card (or reach 25 cards and get knocked out).
                </li>
              </ul>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-white/[0.06]">
              <h3 className="font-display font-bold text-xs uppercase tracking-wider text-[#F59E0B]">
                3. Special &amp; Wild Power Cards
              </h3>
              <ul className="space-y-1.5">
                <li>
                  <strong className="text-white">Discard All (Colored):</strong> Play this card and throw away{' '}
                  <strong className="text-white">every card of that same color</strong> from your hand all at once.
                </li>
                <li>
                  <strong className="text-white">Skip Everyone (Colored):</strong> Skips every other player at the table so you immediately get{' '}
                  <strong className="text-white">another turn</strong>.
                </li>
                <li>
                  <strong className="text-white">Wild Draw 6 (Black):</strong> Pick any color and force the next player to draw{' '}
                  <strong className="text-white">6 cards</strong> (can only be stacked with +6 or +10).
                </li>
                <li>
                  <strong className="text-white">Wild Draw 10 (Black):</strong> Pick any color and force the next player to draw{' '}
                  <strong className="text-white">10 cards</strong> (can only be stacked with another +10).
                </li>
                <li>
                  <strong className="text-white">Wild Reverse Draw 4 (Black):</strong> Reverses play direction, lets you pick a color, and gives{' '}
                  <strong className="text-white">+4 cards</strong> to the next player in the new direction.{' '}
                  <em className="text-slate-200">(In a 2-player game, the +4 bounces right back onto you unless you stack!)</em>
                </li>
                <li>
                  <strong className="text-white">Wild Color Roulette (Black):</strong> Cannot be stacked! The next player chooses a color, then flips cards one by one from the deck until they reveal a card of that color (Wilds don&apos;t count)—and must add{' '}
                  <strong className="text-white">all flipped cards</strong> to their hand.
                </li>
              </ul>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-white/[0.06]">
              <h3 className="font-display font-bold text-xs uppercase tracking-wider text-[#F59E0B]">
                4. Custom Table Controls &amp; Optional Bonus Rules
              </h3>
              <ul className="space-y-1.5">
                <li>
                  <strong className="text-white">Combo Multi-Play (Long Press):</strong> Hold down any playable normal number card (0–9) to throw all identical copies (same color + same number) together in one move.
                </li>
                <li>
                  <strong className="text-white">UNO &amp; CAUGHT Rule:</strong> Tap{' '}
                  <strong className="text-white">UNO</strong> right before dropping to 1 card. If you forget, the{' '}
                  <strong className="text-white">CAUGHT</strong> button flashes{' '}
                  <strong className="text-red-400">RED</strong> for opponents—whoever gets caught draws{' '}
                  <strong className="text-white">+5 penalty cards</strong> (applies to the latest player who forgot).
                </li>
                <li>
                  <strong className="text-white">0 &amp; 7 Bonus Rules (Optional — Host Toggle):</strong> When turned{' '}
                  <strong className="text-white">ON</strong> in the lobby, playing <strong className="text-white">0</strong> passes everyone&apos;s cards to the next player, and playing <strong className="text-white">7</strong> lets you swap hands with any player you choose. When <strong className="text-white">OFF</strong>, they act like normal numbers.
                </li>
              </ul>
            </div>
          </div>
        </aside>
      </main>

      <footer className="w-full py-3 text-center text-[10px] text-slate-500">
        developed and designed by Anurag jadoun
      </footer>

      {renderAvatarPickerModal()}

      {installGuide && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#151A24] border border-white/[0.1] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display font-extrabold text-lg text-white">
                Install NoMercyUno
              </h2>
              <button
                type="button"
                onClick={() => setInstallGuide(null)}
                aria-label="Close"
                className="w-8 h-8 rounded-lg bg-[#0B0E14] border border-white/10 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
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
                <div className="flex items-center justify-center gap-4 py-3 px-4 rounded-xl bg-[#0B0E14] border border-white/10">
                  <div className="flex flex-col items-center gap-1 text-xs text-slate-300">
                    <span className="w-10 h-10 rounded-xl bg-[#151A24] border border-white/15 flex items-center justify-center text-sky-400">
                      <Share className="w-5 h-5" />
                    </span>
                    <span>1. Share</span>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-500" />
                  <div className="flex flex-col items-center gap-1 text-xs text-slate-300">
                    <span className="w-10 h-10 rounded-xl bg-[#151A24] border border-white/15 flex items-center justify-center text-[#F59E0B]">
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
              className="w-full py-2.5 rounded-xl bg-[#E52521] hover:bg-[#f0322e] text-white font-display font-bold text-sm cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
