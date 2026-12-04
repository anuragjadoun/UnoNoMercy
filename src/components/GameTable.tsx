import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX, LogOut, RotateCw, RotateCcw, Trophy } from 'lucide-react';
import { CardColor, GameState, PlayerState, UnoCard } from '../types/uno';
import {
  getMatchingNumberCombo,
  hasAnyPlayableCard,
  isNumberCard,
  isValidPlay,
} from '../engine/unoEngine';
import { CardSizeVariant, UnoCardBack, UnoCardView } from './UnoCardView';
import { PlayerAvatar } from './PlayerAvatar';

interface GameTableProps {
  state: GameState;
  myId: string;
  isHost: boolean;
  muted: boolean;
  localError: string | null;
  onToggleMute: () => void;
  onLeaveRoom: () => void;
  onPlayCard: (cardId: string, chosenColor?: CardColor, swapTargetId?: string) => void;
  onPlayCombo: (cardIds: string[], swapTargetId?: string) => void;
  onDrawCard: () => void;
  onPassTurn: () => void;
  onCallUno: () => void;
  onCatchUno: () => void;
  onRoulettePickColor: (color: CardColor) => void;
  onPlayAgain: () => void;
}

const ACTIVE_COLOR_META: Record<CardColor, { label: string; swatch: string }> = {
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

interface PlayerGridTileProps {
  player: PlayerState;
  isTurn: boolean;
  isMe: boolean;
}

const PlayerGridTile: React.FC<PlayerGridTileProps> = React.memo(({ player, isTurn, isMe }) => {
  return (
    <div
      className={`px-2.5 py-1.5 rounded-xl border transition-colors ${
        player.eliminated
          ? 'bg-red-950/35 border-red-500/25 opacity-60'
          : player.finished
          ? 'bg-amber-950/40 border-[#F59E0B]/50'
          : isTurn
          ? 'bg-[#1f2636] border-[#F59E0B]'
          : 'bg-[#151A24] border-white/[0.08]'
      }`}
    >
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <PlayerAvatar avatarIndex={player.avatarIndex} size="sm" />
          <span className="text-xs sm:text-sm font-bold text-white truncate">
            {player.name}
            {isMe ? ' (You)' : ''}
          </span>
        </div>

        {player.eliminated ? (
          <span className="text-[10px] font-mono font-bold text-red-300 shrink-0">OUT</span>
        ) : player.finished ? (
          <span className="text-[10px] font-mono font-bold text-[#F59E0B] shrink-0">WIN</span>
        ) : isTurn ? (
          <span className="text-[10px] font-mono font-bold text-[#F59E0B] shrink-0">TURN</span>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-2 mt-1 text-[11px] text-slate-300">
        <span className="font-mono tabular-nums">
          {player.eliminated
            ? 'Knocked out (25+)'
            : player.finished
            ? 'Winner'
            : `${player.hand.length} ${player.hand.length === 1 ? 'card' : 'cards'}`}
        </span>
        {player.calledUno && !player.finished && !player.eliminated && (
          <span className="font-display font-black text-[10px] text-amber-300">UNO!</span>
        )}
      </div>
    </div>
  );
});

PlayerGridTile.displayName = 'PlayerGridTile';

export const GameTable: React.FC<GameTableProps> = ({
  state,
  myId,
  isHost,
  muted,
  localError,
  onToggleMute,
  onLeaveRoom,
  onPlayCard,
  onPlayCombo,
  onDrawCard,
  onPassTurn,
  onCallUno,
  onCatchUno,
  onRoulettePickColor,
  onPlayAgain,
}) => {
  const [pendingWildCard, setPendingWildCard] = useState<UnoCard | null>(null);
  const [pendingSwapCard, setPendingSwapCard] = useState<UnoCard | null>(null);
  const [pendingComboCards, setPendingComboCards] = useState<UnoCard[] | null>(null);
  const [comboHighlightIds, setComboHighlightIds] = useState<string[]>([]);
  const [comboToast, setComboToast] = useState<string | null>(null);
  const [tapWarning, setTapWarning] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(10);
  const comboTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (comboTimerRef.current !== null) {
        window.clearTimeout(comboTimerRef.current);
      }
    };
  }, []);

  const me = useMemo(
    () => state.players.find((p) => p.id === myId) ?? state.players[0],
    [state.players, myId]
  );
  const myHand = me?.hand ?? [];
  const currentPlayer = state.players[state.currentPlayerIndex];
  const isMyTurn =
    state.phase === 'PLAYING' &&
    !state.awaitingRoulettePlayerId &&
    currentPlayer?.id === myId &&
    !me?.finished &&
    !me?.eliminated;
  const topCard = state.discardPile[state.discardPile.length - 1];

  const myHasPlayable = useMemo(() => {
    if (!topCard) return false;
    return hasAnyPlayableCard(
      myHand,
      topCard,
      state.activeColor,
      state.pendingDrawCount,
      state.pendingDrawMinValue
    );
  }, [myHand, topCard, state.activeColor, state.pendingDrawCount, state.pendingDrawMinValue]);

  // Latest-Offender Rule: CAUGHT lights up in bright pulsing RED for all players OTHER than caughtTargetId
  const canCatchLatestOffender =
    state.phase === 'PLAYING' &&
    Boolean(state.caughtTargetId) &&
    state.caughtTargetId !== myId;

  const isMyRoulette =
    state.phase === 'PLAYING' && state.awaitingRoulettePlayerId === myId;

  // Automatically close any open Wild Color Picker / Swap modals when turn ends or game leaves PLAYING
  useEffect(() => {
    if (!isMyTurn || state.phase !== 'PLAYING') {
      setPendingWildCard(null);
      setPendingSwapCard(null);
      setPendingComboCards(null);
      setComboHighlightIds([]);
      if (comboTimerRef.current !== null) {
        window.clearTimeout(comboTimerRef.current);
        comboTimerRef.current = null;
      }
    }
  }, [isMyTurn, state.phase, state.turnId]);

  // 10-second visual turn countdown (only when Turn Timer is ON)
  useEffect(() => {
    if (!state.turnTimerEnabled || state.phase !== 'PLAYING') {
      setSecondsLeft(10);
      return;
    }
    const deadline = Date.now() + 10000;
    setSecondsLeft(10);
    const interval = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(Math.min(10, remaining));
    }, 200);
    return () => window.clearInterval(interval);
  }, [state.turnTimerEnabled, state.phase, state.turnId]);

  const activeOpponents = useMemo(
    () => state.players.filter((p) => p.id !== myId && !p.finished && !p.eliminated),
    [state.players, myId]
  );

  const cardSize = getDynamicCardSize(myHand.length);

  const showTempWarning = useCallback((msg: string) => {
    setTapWarning(msg);
    window.setTimeout(() => {
      setTapWarning((prev) => (prev === msg ? null : prev));
    }, 2200);
  }, []);

  const handleCardTap = useCallback(
    (card: UnoCard) => {
      if (state.phase !== 'PLAYING' || me?.finished || me?.eliminated) return;
      if (state.awaitingRoulettePlayerId) {
        showTempWarning('Waiting for Color Roulette pick.');
        return;
      }
      if (!isMyTurn) {
        showTempWarning(`Wait for ${currentPlayer?.name ?? 'current player'}'s turn.`);
        return;
      }

      const check = isValidPlay(
        card,
        topCard,
        state.activeColor,
        state.pendingDrawCount,
        state.pendingDrawMinValue
      );
      if (!check.valid) {
        showTempWarning(check.reason || 'Invalid card play.');
        return;
      }

      // If it's a 7 card (and 0 & 7 Bonus Rules is ON) and won't empty my hand, prompt player to pick swap target
      if (
        state.bonusZeroSevenEnabled &&
        card.value === '7' &&
        myHand.length > 1 &&
        activeOpponents.length >= 2
      ) {
        setPendingSwapCard(card);
        return;
      }

      if (card.color === 'wild' && card.value !== 'wild_color_roulette') {
        setPendingWildCard(card);
        return;
      }

      const autoSwapTarget =
        state.bonusZeroSevenEnabled && card.value === '7' && activeOpponents.length === 1
          ? activeOpponents[0].id
          : undefined;
      onPlayCard(card.id, undefined, autoSwapTarget);
    },
    [
      state.phase,
      state.awaitingRoulettePlayerId,
      state.activeColor,
      state.pendingDrawCount,
      state.pendingDrawMinValue,
      state.bonusZeroSevenEnabled,
      me?.finished,
      me?.eliminated,
      isMyTurn,
      currentPlayer?.name,
      topCard,
      myHand.length,
      activeOpponents,
      onPlayCard,
      showTempWarning,
    ]
  );

  const handleCardLongPress = useCallback(
    (card: UnoCard) => {
      if (comboTimerRef.current !== null) return;
      if (state.phase !== 'PLAYING' || me?.finished || me?.eliminated) return;
      if (state.awaitingRoulettePlayerId) {
        showTempWarning('Waiting for Color Roulette pick.');
        return;
      }
      if (!isMyTurn) {
        showTempWarning(`Wait for ${currentPlayer?.name ?? 'current player'}'s turn.`);
        return;
      }

      // Strict Normal Number Cards Only (0-9)
      if (!isNumberCard(card)) {
        handleCardTap(card);
        return;
      }

      const check = isValidPlay(
        card,
        topCard,
        state.activeColor,
        state.pendingDrawCount,
        state.pendingDrawMinValue
      );
      if (!check.valid) {
        showTempWarning(check.reason || 'Invalid card play.');
        return;
      }

      const matching = getMatchingNumberCombo(myHand, card);
      if (matching.length < 2) {
        handleCardTap(card);
        return;
      }

      // 2 or more identical number cards -> pulse all matching copies & throw together!
      const ids = matching.map((c) => c.id);
      setComboHighlightIds(ids);
      const toastMsg = `Combo Play! x${matching.length}`;
      setComboToast(toastMsg);
      window.setTimeout(() => {
        setComboToast((prev) => (prev === toastMsg ? null : prev));
      }, 2000);

      comboTimerRef.current = window.setTimeout(() => {
        comboTimerRef.current = null;
        setComboHighlightIds([]);

        if (
          state.bonusZeroSevenEnabled &&
          card.value === '7' &&
          myHand.length > matching.length &&
          activeOpponents.length >= 2
        ) {
          setPendingSwapCard(null);
          setPendingComboCards(matching);
          return;
        }

        const autoSwapTarget =
          state.bonusZeroSevenEnabled &&
          card.value === '7' &&
          myHand.length > matching.length &&
          activeOpponents.length === 1
            ? activeOpponents[0].id
            : undefined;

        onPlayCombo(ids, autoSwapTarget);
      }, 220);
    },
    [
      state.phase,
      state.awaitingRoulettePlayerId,
      state.activeColor,
      state.pendingDrawCount,
      state.pendingDrawMinValue,
      state.bonusZeroSevenEnabled,
      me?.finished,
      me?.eliminated,
      isMyTurn,
      currentPlayer?.name,
      topCard,
      myHand,
      activeOpponents,
      handleCardTap,
      onPlayCombo,
      showTempWarning,
    ]
  );

  const handleChooseWildColor = (color: CardColor) => {
    if (!pendingWildCard) return;
    const cardId = pendingWildCard.id;
    setPendingWildCard(null);
    onPlayCard(cardId, color);
  };

  const handleChooseSwapTarget = (targetId: string) => {
    if (pendingComboCards && pendingComboCards.length >= 2) {
      const ids = pendingComboCards.map((c) => c.id);
      setPendingComboCards(null);
      onPlayCombo(ids, targetId);
      return;
    }
    if (!pendingSwapCard) return;
    const cardId = pendingSwapCard.id;
    setPendingSwapCard(null);
    onPlayCard(cardId, undefined, targetId);
  };

  const activeColorMeta = ACTIVE_COLOR_META[state.activeColor];
  const displayMessage = localError || comboToast || tapWarning || state.alert?.text || '';
  const isCaughtBanner = !localError && !comboToast && !tapWarning && state.alert?.kind === 'caught';
  const isKnockoutBanner = !localError && !comboToast && !tapWarning && state.alert?.kind === 'knockout';
  const isTimeoutBanner = !localError && !comboToast && !tapWarning && state.alert?.kind === 'timeout';
  const isComboBanner = Boolean(comboToast);

  const winnerPlayer = state.players.find((p) => p.id === state.winnerId);
  const sortedStandings = useMemo(() => {
    return [...state.players].sort((a, b) => {
      if (a.id === state.winnerId) return -1;
      if (b.id === state.winnerId) return 1;
      if (a.eliminated && !b.eliminated) return 1;
      if (!a.eliminated && b.eliminated) return -1;
      return a.hand.length - b.hand.length;
    });
  }, [state.players, state.winnerId]);

  return (
    <div className="game-locked obsidian-surface flex flex-col justify-between select-none">
      {/* Minimal Header: ONLY NoMercyUno brand on the top-left */}
      <header className="w-full max-w-5xl mx-auto px-3 py-2 flex items-center justify-between gap-2 border-b border-white/[0.08]">
        <span className="font-display font-black text-base sm:text-lg text-white whitespace-nowrap shrink-0">
          NoMercy<span className="text-[#E52521]">Uno</span>
        </span>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <span className="font-mono text-xs font-bold text-[#F59E0B] px-2 py-1 rounded-md bg-[#151A24] border border-white/[0.08] whitespace-nowrap">
            {state.roomCode}
          </span>

          <div className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#151A24] border border-white/[0.08] text-[11px] font-medium text-slate-200 whitespace-nowrap">
            {state.direction === 1 ? (
              <RotateCw className="w-3.5 h-3.5 text-[#F59E0B]" />
            ) : (
              <RotateCcw className="w-3.5 h-3.5 text-[#E52521]" />
            )}
            <span className="hidden sm:inline">
              {state.direction === 1 ? 'Clockwise' : 'Counter-CW'}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[#151A24] border border-white/[0.08] text-slate-200 hover:border-white/25 transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onLeaveRoom}
            aria-label="Leave Room"
            className="min-h-[36px] px-2.5 flex items-center gap-1 rounded-lg bg-[#151A24] border border-white/[0.08] text-xs font-semibold text-slate-200 hover:border-white/25 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Leave</span>
          </button>
        </div>
      </header>

      {/* Top Multi-Row Player Grid */}
      <section aria-label="Players" className="w-full max-w-5xl mx-auto px-2 sm:px-3 pt-2">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 sm:gap-2">
          {state.players.map((p, index) => (
            <PlayerGridTile
              key={p.id}
              player={p}
              isTurn={
                state.phase === 'PLAYING' &&
                index === state.currentPlayerIndex &&
                !p.finished &&
                !p.eliminated
              }
              isMe={p.id === myId}
            />
          ))}
        </div>
      </section>

      {/* Center Table Zone: Draw Pile + Discard Pile + Stack Badge + Alert */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-3 py-2 flex flex-col items-center justify-center gap-2.5">
        <div className="flex items-center justify-center gap-5 sm:gap-8">
          <UnoCardBack
            deckCount={state.drawPile.length}
            onClick={isMyTurn ? onDrawCard : undefined}
            disabled={!isMyTurn}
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

        <div className="flex flex-col items-center gap-1.5 w-full max-w-lg text-center">
          <div className="inline-flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-slate-200">
            <span className={`w-3 h-3 rounded-full border border-white/70 ${activeColorMeta.swatch}`} />
            <span>Active: {activeColorMeta.label}</span>
            <span className="text-white/30" aria-hidden="true">·</span>
            <span>{isMyTurn ? 'Your Turn' : `${currentPlayer?.name ?? ''}'s Turn`}</span>
            {state.turnTimerEnabled && state.phase === 'PLAYING' && (
              <span
                aria-label={`${secondsLeft} seconds remaining`}
                className={`font-mono font-extrabold text-[11px] px-2 py-0.5 rounded-full border tabular-nums transition-colors ${
                  secondsLeft <= 2
                    ? 'bg-[#E52521] border-red-300 text-white animate-pulse'
                    : secondsLeft <= 3
                    ? 'bg-[#F59E0B] border-amber-300 text-[#0B0E14] animate-pulse'
                    : 'bg-[#151A24] border-white/[0.15] text-slate-100'
                }`}
              >
                {secondsLeft}s
              </span>
            )}
            {state.pendingDrawCount > 0 && (
              <>
                <span className="text-white/30" aria-hidden="true">·</span>
                <span className="font-mono font-bold text-amber-300">
                  Stack +{state.pendingDrawCount}
                </span>
              </>
            )}
          </div>

          {displayMessage && (
            <div
              role="status"
              className={`w-full px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold border transition-colors ${
                isCaughtBanner || isKnockoutBanner
                  ? 'bg-[#E52521] border-red-300 text-white'
                  : isTimeoutBanner
                  ? 'bg-amber-950/95 border-[#F59E0B] text-amber-100 font-bold'
                  : isComboBanner
                  ? 'bg-[#F59E0B] border-amber-300 text-[#0B0E14] font-extrabold'
                  : localError || tapWarning
                  ? 'bg-amber-950/90 border-[#F59E0B]/50 text-amber-200'
                  : 'bg-[#151A24] border-white/[0.08] text-slate-200'
              }`}
            >
              {displayMessage}
            </div>
          )}
        </div>
      </main>

      {/* Bottom Controls + Zero-Scroll Multi-Row Card Hand + Subtle Footer */}
      <footer className="w-full max-w-5xl mx-auto px-2 sm:px-4 pb-1 pt-1 flex flex-col gap-2">
        <div className="flex items-center justify-center gap-2 sm:gap-3">
          {state.pendingDrawCount > 0 ? (
            <button
              type="button"
              onClick={onDrawCard}
              disabled={!isMyTurn}
              className="min-h-[44px] px-4 rounded-xl bg-[#F59E0B] hover:bg-[#fbbf24] text-[#0B0E14] font-display font-bold text-sm disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
            >
              Take +{state.pendingDrawCount}
            </button>
          ) : isMyTurn && state.hasDrawnThisTurn && myHasPlayable ? (
            <button
              type="button"
              onClick={onPassTurn}
              className="min-h-[44px] px-4 rounded-xl bg-[#F59E0B] hover:bg-[#fbbf24] text-[#0B0E14] font-display font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              Pass Turn
            </button>
          ) : (
            <button
              type="button"
              onClick={onDrawCard}
              disabled={!isMyTurn}
              className="min-h-[44px] px-4 rounded-xl bg-[#151A24] hover:border-white/25 border border-white/[0.12] text-slate-100 font-display font-bold text-sm disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
            >
              {isMyTurn && !myHasPlayable ? 'Draw Until Playable' : 'Draw Card'}
            </button>
          )}

          {/* Neutral UNO button visible for everyone; clicking only works at exact 2 cards */}
          <button
            type="button"
            onClick={onCallUno}
            className="min-h-[44px] px-5 rounded-xl bg-[#151A24] text-slate-100 border border-white/[0.12] hover:border-white/25 active:scale-95 font-display font-extrabold text-sm tracking-wide transition-colors cursor-pointer whitespace-nowrap"
          >
            UNO
          </button>

          {/* CAUGHT button: Neutral normally, bright pulsing RED for all other players when Latest-Offender exists */}
          <button
            type="button"
            onClick={onCatchUno}
            className={`min-h-[44px] px-4 rounded-xl border font-display font-extrabold text-sm tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
              canCatchLatestOffender
                ? 'bg-[#E52521] text-white border-red-400 shadow-lg shadow-red-600/50 animate-pulse'
                : 'bg-[#151A24] text-slate-100 border-white/[0.12] hover:border-white/25'
            }`}
          >
            CAUGHT
          </button>
        </div>

        {/* ZERO-SCROLL MULTI-ROW CARD HAND (All 20-24+ cards visible at once, equal brightness) */}
        <div
          aria-label={`Your hand (${myHand.length} cards)`}
          className="w-full overflow-x-hidden"
        >
          {me?.eliminated ? (
            <div className="py-3 text-center text-sm font-semibold text-red-300">
              You hit 25+ cards and were knocked out! Watching remaining survivors...
            </div>
          ) : me?.finished ? (
            <div className="py-3 text-center text-sm font-semibold text-[#F59E0B]">
              You won the match!
            </div>
          ) : (
            <div
              className={`flex flex-wrap justify-center items-end ${
                myHand.length <= 7
                  ? myHand.length >= 6
                    ? 'gap-y-1.5 [&>button]:-ml-1.5 [&>button:first-child]:ml-0 sm:gap-1.5 sm:[&>button]:ml-0'
                    : 'gap-1.5'
                  : 'gap-1'
              }`}
            >
              {myHand.map((card) => (
                <UnoCardView
                  key={card.id}
                  card={card}
                  size={cardSize}
                  onCardClick={handleCardTap}
                  onCardLongPress={handleCardLongPress}
                  comboHighlighted={comboHighlightIds.includes(card.id)}
                />
              ))}
            </div>
          )}
        </div>

        <div className="text-center text-[10px] text-slate-500 pt-0.5">
          developed and designed by Anurag jadoun
        </div>
      </footer>

      {/* Wild Color Picker Modal */}
      {pendingWildCard && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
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

      {/* 7 Card Swap Hands Modal */}
      {(pendingSwapCard || pendingComboCards) && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-slate-900 border border-white/15 rounded-2xl p-5 space-y-3">
            <h2 className="font-display font-bold text-lg text-white text-center">
              Swap Hands With
            </h2>
            <div className="space-y-2">
              {activeOpponents.map((opp) => (
                <button
                  key={opp.id}
                  type="button"
                  onClick={() => handleChooseSwapTarget(opp.id)}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PlayerAvatar avatarIndex={opp.avatarIndex} size="sm" />
                    <span className="font-semibold text-sm text-white truncate">{opp.name}</span>
                  </div>
                  <span className="font-mono text-xs text-emerald-300 tabular-nums shrink-0">
                    {opp.hand.length} cards
                  </span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setPendingSwapCard(null);
                setPendingComboCards(null);
              }}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Color Roulette Victim Picker Modal */}
      {isMyRoulette && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-slate-900 border border-amber-400/40 rounded-2xl p-5 space-y-4 text-center">
            <div>
              <h2 className="font-display font-extrabold text-lg text-amber-300">
                Color Roulette!
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                Pick a color. Cards flip until that color appears—and you take them all!
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onRoulettePickColor('red')}
                className="h-14 rounded-xl bg-red-600 hover:bg-red-500 border-2 border-white font-display font-bold text-white cursor-pointer"
              >
                Red
              </button>
              <button
                type="button"
                onClick={() => onRoulettePickColor('blue')}
                className="h-14 rounded-xl bg-blue-600 hover:bg-blue-500 border-2 border-white font-display font-bold text-white cursor-pointer"
              >
                Blue
              </button>
              <button
                type="button"
                onClick={() => onRoulettePickColor('green')}
                className="h-14 rounded-xl bg-emerald-600 hover:bg-emerald-500 border-2 border-white font-display font-bold text-white cursor-pointer"
              >
                Green
              </button>
              <button
                type="button"
                onClick={() => onRoulettePickColor('yellow')}
                className="h-14 rounded-xl bg-amber-400 hover:bg-amber-300 border-2 border-white font-display font-bold text-slate-950 cursor-pointer"
              >
                Yellow
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {state.phase === 'GAME_OVER' && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#151A24] border border-white/[0.1] rounded-2xl p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B]">
                <Trophy className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-extrabold text-xl text-white">
                  {winnerPlayer ? `${winnerPlayer.name} Wins!` : 'Match Complete'}
                </h2>
                <p className="text-xs text-slate-400">
                  {state.winReason || 'NoMercyUno final standings'}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {sortedStandings.map((p) => {
                const isWinner = p.id === state.winnerId;
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border ${
                      isWinner
                        ? 'bg-[#F59E0B]/15 border-[#F59E0B]/45'
                        : p.eliminated
                        ? 'bg-red-950/35 border-red-500/25'
                        : 'bg-[#0B0E14] border-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlayerAvatar avatarIndex={p.avatarIndex} size="sm" />
                      <span className="font-semibold text-sm text-white truncate">
                        {p.name}
                        {p.id === myId ? ' (You)' : ''}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-slate-300 tabular-nums shrink-0">
                      {isWinner
                        ? 'WINNER'
                        : p.eliminated
                        ? 'Knocked Out'
                        : `${p.hand.length} cards`}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onLeaveRoom}
                className="px-4 py-3 rounded-xl bg-[#0B0E14] hover:border-white/25 border border-white/[0.12] text-sm font-semibold text-slate-200 cursor-pointer"
              >
                Leave
              </button>
              {isHost ? (
                <button
                  type="button"
                  onClick={onPlayAgain}
                  className="flex-1 py-3 rounded-xl bg-[#E52521] hover:bg-[#f0322e] text-white font-display font-bold text-sm cursor-pointer"
                >
                  Play Again
                </button>
              ) : (
                <div className="flex-1 py-3 rounded-xl bg-[#0B0E14] border border-white/[0.08] text-center text-xs text-slate-300">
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
