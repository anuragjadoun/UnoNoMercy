import React, { useState } from 'react';
import { Volume2, VolumeX, LogOut, RotateCw, RotateCcw, Trophy } from 'lucide-react';
import { CardColor, GameState, UnoCard } from '../types/uno';
import { isValidPlay } from '../engine/unoEngine';
import { CardSizeVariant, UnoCardBack, UnoCardView } from './UnoCardView';

interface GameTableProps {
  state: GameState;
  myId: string;
  isHost: boolean;
  muted: boolean;
  localError: string | null;
  onToggleMute: () => void;
  onLeaveRoom: () => void;
  onPlayCard: (cardId: string, chosenColor?: CardColor) => void;
  onDrawCard: () => void;
  onPassTurn: () => void;
  onCallUno: () => void;
  onCatchUno: () => void;
  onPlayAgain: () => void;
}

const ACTIVE_COLOR_PILL: Record<CardColor, { label: string; swatch: string }> = {
  red: { label: 'Red', swatch: 'bg-red-500' },
  yellow: { label: 'Yellow', swatch: 'bg-amber-400' },
  green: { label: 'Green', swatch: 'bg-emerald-500' },
  blue: { label: 'Blue', swatch: 'bg-blue-500' },
};

function getDynamicCardSize(count: number): CardSizeVariant {
  if (count <= 7) return 'hand-lg';
  if (count <= 14) return 'hand-md';
  return 'hand-sm';
}

export const GameTable: React.FC<GameTableProps> = ({
  state,
  myId,
  isHost,
  muted,
  localError,
  onToggleMute,
  onLeaveRoom,
  onPlayCard,
  onDrawCard,
  onPassTurn,
  onCallUno,
  onCatchUno,
  onPlayAgain,
}) => {
  const [pendingWildCard, setPendingWildCard] = useState<UnoCard | null>(null);
  const [tapWarning, setTapWarning] = useState<string | null>(null);

  const me = state.players.find((p) => p.id === myId) ?? state.players[0];
  const myHand = me?.hand ?? [];
  const currentPlayer = state.players[state.currentPlayerIndex];
  const isMyTurn = state.phase === 'PLAYING' && currentPlayer?.id === myId && !me?.finished;
  const topCard = state.discardPile[state.discardPile.length - 1];

  // Strict UNO! disable rule: disabled whenever myHand.length !== 2 or calledUno === true
  const unoDisabled =
    state.phase !== 'PLAYING' ||
    Boolean(me?.finished) ||
    myHand.length !== 2 ||
    Boolean(me?.calledUno);

  // CAUGHT! red alert rule: active & bright red on all OTHER players' screens when any other player has unoVulnerable === true
  const hasVulnerableOpponent =
    state.phase === 'PLAYING' &&
    state.players.some((p) => p.id !== myId && !p.finished && p.unoVulnerable);

  const cardSize = getDynamicCardSize(myHand.length);

  const showTempWarning = (msg: string) => {
    setTapWarning(msg);
    window.setTimeout(() => {
      setTapWarning((prev) => (prev === msg ? null : prev));
    }, 2200);
  };

  const handleCardTap = (card: UnoCard) => {
    if (state.phase !== 'PLAYING' || me?.finished) return;
    if (!isMyTurn) {
      showTempWarning(`Wait for ${currentPlayer?.name ?? 'current player'}'s turn.`);
      return;
    }

    const check = isValidPlay(card, topCard, state.activeColor, myHand.length);
    if (!check.valid) {
      showTempWarning(check.reason || 'Invalid card play.');
      return;
    }

    if (card.color === 'wild') {
      setPendingWildCard(card);
      return;
    }

    onPlayCard(card.id);
  };

  const handleChooseWildColor = (color: CardColor) => {
    if (!pendingWildCard) return;
    const cardId = pendingWildCard.id;
    setPendingWildCard(null);
    onPlayCard(cardId, color);
  };

  const activeColorMeta = ACTIVE_COLOR_PILL[state.activeColor];
  const displayMessage = localError || tapWarning || state.alert?.text || '';
  const isCaughtBanner = !localError && !tapWarning && state.alert?.kind === 'caught';

  // Standings sorted by rank then remaining cards for Game Over view
  const rankedPlayers = [...state.players].sort((a, b) => {
    if (a.finishRank !== null && b.finishRank !== null) return a.finishRank - b.finishRank;
    if (a.finishRank !== null) return -1;
    if (b.finishRank !== null) return 1;
    return a.hand.length - b.hand.length;
  });

  return (
    <div className="min-h-dvh felt-surface flex flex-col justify-between overflow-x-hidden select-none">
      {/* Compact Top Bar */}
      <header className="w-full max-w-5xl mx-auto px-3 py-2 flex items-center justify-between gap-2 border-b border-white/10">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-display font-black text-base sm:text-lg text-white whitespace-nowrap shrink-0">
            letsplayuno
          </span>
          <span className="text-white/25" aria-hidden="true">·</span>
          <span className="font-mono text-xs font-bold text-emerald-300 whitespace-nowrap shrink-0">
            {state.roomCode}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-950/60 border border-white/10 text-[11px] font-medium text-slate-200 whitespace-nowrap">
            {state.direction === 1 ? (
              <RotateCw className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
            )}
            <span className="hidden sm:inline">{state.direction === 1 ? 'Clockwise' : 'Counter-CW'}</span>
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-slate-950/60 border border-white/10 text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onLeaveRoom}
            aria-label="Leave Room"
            className="min-h-[36px] px-2.5 flex items-center gap-1 rounded-lg bg-slate-950/60 border border-white/10 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Leave</span>
          </button>
        </div>
      </header>

      {/* Top Multi-Row Player Grid */}
      <section aria-label="Players" className="w-full max-w-5xl mx-auto px-2 sm:px-3 pt-2">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 sm:gap-2">
          {state.players.map((p, index) => {
            const isTurn = state.phase === 'PLAYING' && index === state.currentPlayerIndex && !p.finished;
            const isMe = p.id === myId;
            return (
              <div
                key={p.id}
                className={`px-2.5 py-1.5 rounded-xl border transition-colors ${
                  p.finished
                    ? 'bg-slate-950/45 border-white/10 opacity-75'
                    : isTurn
                    ? 'bg-emerald-950/90 border-emerald-400 shadow-sm'
                    : 'bg-slate-950/65 border-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs sm:text-sm font-bold text-white truncate">
                    {p.name}
                    {isMe ? ' (You)' : ''}
                  </span>
                  {p.finished ? (
                    <span className="text-[11px] font-mono font-bold text-amber-300 shrink-0">
                      #{p.finishRank}
                    </span>
                  ) : isTurn ? (
                    <span className="text-[10px] font-mono font-bold text-emerald-300 shrink-0">
                      TURN
                    </span>
                  ) : null}
                </div>
                <div className="flex items-center justify-between gap-2 mt-0.5 text-[11px] text-slate-300">
                  <span className="font-mono tabular-nums">
                    {p.finished ? 'Finished' : `${p.hand.length} ${p.hand.length === 1 ? 'card' : 'cards'}`}
                  </span>
                  {p.calledUno && !p.finished && (
                    <span className="font-display font-black text-[10px] text-amber-300">
                      UNO!
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Center Table Zone: Draw Pile + Discard Pile + Event Banner */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-3 py-2 flex flex-col items-center justify-center gap-3">
        <div className="flex items-center justify-center gap-5 sm:gap-8">
          <UnoCardBack
            deckCount={state.drawPile.length}
            onClick={isMyTurn && !state.hasDrawnThisTurn ? onDrawCard : undefined}
            disabled={!isMyTurn || state.hasDrawnThisTurn}
          />

          <div className="flex flex-col items-center gap-2">
            {topCard && (
              <UnoCardView
                card={topCard}
                size="table"
                activeColorOverride={topCard.color === 'wild' ? state.activeColor : undefined}
              />
            )}
          </div>
        </div>

        {/* Active Color + Live Table Message */}
        <div className="flex flex-col items-center gap-1.5 w-full max-w-lg text-center">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200">
            <span className={`w-3 h-3 rounded-full border border-white/70 ${activeColorMeta.swatch}`} />
            <span>Active Color: {activeColorMeta.label}</span>
            <span className="text-white/30" aria-hidden="true">·</span>
            <span>{isMyTurn ? 'Your Turn' : `${currentPlayer?.name ?? ''}'s Turn`}</span>
          </div>

          {displayMessage && (
            <div
              role="status"
              className={`w-full px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold border transition-colors ${
                isCaughtBanner
                  ? 'bg-red-600/90 border-red-300 text-white shadow-md'
                  : localError || tapWarning
                  ? 'bg-amber-950/90 border-amber-400/50 text-amber-200'
                  : 'bg-slate-950/60 border-white/10 text-slate-200'
              }`}
            >
              {displayMessage}
            </div>
          )}
        </div>
      </main>

      {/* Bottom Controls + Zero-Scroll Multi-Row Card Hand */}
      <footer className="w-full max-w-5xl mx-auto px-2 sm:px-4 pb-3 pt-1 flex flex-col gap-2.5">
        {/* Bottom Action Bar */}
        <div className="flex items-center justify-center gap-2 sm:gap-3">
          {isMyTurn && state.hasDrawnThisTurn ? (
            <button
              type="button"
              onClick={onPassTurn}
              className="min-h-[44px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              Pass Turn
            </button>
          ) : (
            <button
              type="button"
              onClick={onDrawCard}
              disabled={!isMyTurn || state.hasDrawnThisTurn}
              className="min-h-[44px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-display font-bold text-sm disabled:opacity-45 disabled:hover:bg-slate-800 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
            >
              Draw Card
            </button>
          )}

          {/* STRICT UNO! BUTTON: Always visible, disabled when myHand.length !== 2 or calledUno === true, ZERO highlight/glow/pulse/color change */}
          <button
            type="button"
            onClick={onCallUno}
            disabled={unoDisabled}
            className="min-h-[44px] px-5 rounded-xl bg-slate-800 text-slate-100 border border-slate-600 hover:bg-slate-700 font-display font-extrabold text-sm tracking-wide disabled:opacity-45 disabled:hover:bg-slate-800 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
          >
            UNO!
          </button>

          {/* CAUGHT! BUTTON: Bright red pulsing alert when ANY OTHER player is unoVulnerable === true, neutral otherwise */}
          <button
            type="button"
            onClick={onCatchUno}
            disabled={!hasVulnerableOpponent}
            className={`min-h-[44px] px-4 rounded-xl border font-display font-extrabold text-sm tracking-wide transition-colors whitespace-nowrap ${
              hasVulnerableOpponent
                ? 'bg-red-600 text-white border-red-400 shadow-lg shadow-red-600/50 animate-pulse cursor-pointer'
                : 'bg-slate-800 text-slate-300 border-slate-600 opacity-45 cursor-not-allowed'
            }`}
          >
            CAUGHT!
          </button>
        </div>

        {/* ZERO-SCROLL MULTI-ROW CARD HAND (All cards visible at once, NO overflow-x-auto, 100% equal brightness) */}
        <div
          aria-label={`Your hand (${myHand.length} cards)`}
          className="w-full overflow-x-hidden"
        >
          {me?.finished ? (
            <div className="py-4 text-center text-sm font-semibold text-emerald-300">
              You finished in #{me.finishRank} place! Watching remaining players finish...
            </div>
          ) : (
            <div
              className={`flex flex-wrap justify-center items-end ${
                myHand.length <= 7
                  ? myHand.length >= 6
                    ? 'gap-y-1.5 [&>button]:-ml-1.5 [&>button:first-child]:ml-0 sm:gap-1.5 sm:[&>button]:ml-0'
                    : 'gap-1.5'
                  : myHand.length <= 14
                  ? 'gap-1 gap-y-1.5'
                  : 'gap-1 gap-y-1'
              }`}
            >
              {myHand.map((card) => (
                <UnoCardView
                  key={card.id}
                  card={card}
                  size={cardSize}
                  onClick={() => handleCardTap(card)}
                />
              ))}
            </div>
          )}
        </div>
      </footer>

      {/* Wild Color Picker Modal */}
      {pendingWildCard && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-slate-900 border border-white/15 rounded-2xl p-5 space-y-4 text-center">
            <h2 className="font-display font-bold text-lg text-white">Choose Wild Color</h2>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleChooseWildColor('red')}
                className="h-14 rounded-xl bg-red-600 hover:bg-red-500 border-2 border-white font-display font-bold text-white cursor-pointer"
              >
                Red
              </button>
              <button
                type="button"
                onClick={() => handleChooseWildColor('blue')}
                className="h-14 rounded-xl bg-blue-600 hover:bg-blue-500 border-2 border-white font-display font-bold text-white cursor-pointer"
              >
                Blue
              </button>
              <button
                type="button"
                onClick={() => handleChooseWildColor('green')}
                className="h-14 rounded-xl bg-emerald-600 hover:bg-emerald-500 border-2 border-white font-display font-bold text-white cursor-pointer"
              >
                Green
              </button>
              <button
                type="button"
                onClick={() => handleChooseWildColor('yellow')}
                className="h-14 rounded-xl bg-amber-400 hover:bg-amber-300 border-2 border-white font-display font-bold text-slate-950 cursor-pointer"
              >
                Yellow
              </button>
            </div>
            <button
              type="button"
              onClick={() => setPendingWildCard(null)}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Play-Until-1-Loser Round Summary Modal */}
      {state.phase === 'GAME_OVER' && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-950 border border-white/15 rounded-2xl p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center text-amber-300">
                <Trophy className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-extrabold text-xl text-white">Round Complete</h2>
                <p className="text-xs text-slate-400">Play-until-1-loser final standings</p>
              </div>
            </div>

            <div className="space-y-2">
              {rankedPlayers.map((p) => {
                const isLoser = p.id === state.loserId;
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border ${
                      isLoser
                        ? 'bg-red-950/40 border-red-500/30'
                        : 'bg-slate-900/80 border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`font-mono font-bold text-xs px-2 py-0.5 rounded ${
                          isLoser
                            ? 'bg-red-600/30 text-red-200'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {isLoser ? 'LOSER' : `#${p.finishRank}`}
                      </span>
                      <span className="font-semibold text-sm text-white truncate">
                        {p.name}
                        {p.id === myId ? ' (You)' : ''}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-slate-300 tabular-nums shrink-0">
                      {isLoser ? `${p.hand.length} cards left` : 'Out'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onLeaveRoom}
                className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-sm font-semibold text-slate-200 cursor-pointer"
              >
                Leave
              </button>
              {isHost ? (
                <button
                  type="button"
                  onClick={onPlayAgain}
                  className="flex-1 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
                >
                  Play Again
                </button>
              ) : (
                <div className="flex-1 py-3 rounded-xl bg-slate-900 border border-white/10 text-center text-xs text-slate-300">
                  Waiting for host to deal again...
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
