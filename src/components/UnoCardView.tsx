import React, { useCallback, useEffect, useRef } from 'react';
import { CardColor, UnoCard } from '../types/uno';

export type CardSizeVariant = 'hand-lg' | 'hand-md' | 'hand-sm' | 'table';

interface UnoCardViewProps {
  card: UnoCard;
  size: CardSizeVariant;
  onCardClick?: (card: UnoCard) => void;
  onCardLongPress?: (card: UnoCard) => void;
  comboHighlighted?: boolean;
  disabled?: boolean;
  activeColorOverride?: CardColor;
  className?: string;
}

const COLOR_STYLES: Record<CardColor | 'wild', { bg: string; text: string; ovalBg: string }> = {
  red: {
    bg: 'bg-red-600',
    text: 'text-white',
    ovalBg: 'bg-red-700',
  },
  yellow: {
    bg: 'bg-amber-400',
    text: 'text-slate-950',
    ovalBg: 'bg-amber-300',
  },
  green: {
    bg: 'bg-emerald-600',
    text: 'text-white',
    ovalBg: 'bg-emerald-700',
  },
  blue: {
    bg: 'bg-blue-600',
    text: 'text-white',
    ovalBg: 'bg-blue-700',
  },
  wild: {
    bg: 'bg-zinc-900',
    text: 'text-white',
    ovalBg: 'bg-zinc-800',
  },
};

function getCornerSymbol(value: UnoCard['value']): string {
  switch (value) {
    case 'skip':
      return '⊘';
    case 'skip_everyone':
      return '⊘⊘';
    case 'reverse':
      return '⇄';
    case 'draw2':
      return '+2';
    case 'draw4':
      return '+4';
    case 'discard_all':
      return 'ALL';
    case 'wild_reverse_draw4':
      return '⇄4';
    case 'wild_draw6':
      return '+6';
    case 'wild_draw10':
      return '+10';
    case 'wild_color_roulette':
      return 'CR';
    default:
      return value;
  }
}

const SIZE_CLASSES: Record<
  CardSizeVariant,
  { box: string; corner: string; center: string; border: string }
> = {
  // 1-7 cards: Standard mobile card size in 1 row
  'hand-lg': {
    box: 'w-14 h-20 sm:w-16 sm:h-24 rounded-xl',
    corner: 'text-[11px] sm:text-xs top-1 left-1.5',
    center: 'text-lg sm:text-xl',
    border: 'border-2',
  },
  // 8-14 cards: Compact size for 2 neat rows
  'hand-md': {
    box: 'w-11 h-16 sm:w-13 sm:h-20 rounded-lg',
    corner: 'text-[10px] sm:text-[11px] top-0.5 left-1',
    center: 'text-sm sm:text-base',
    border: 'border-2',
  },
  // 15-24+ cards: Extra-compact size for 3 neat rows on mobile
  'hand-sm': {
    box: 'w-9 h-[52px] sm:w-11 sm:h-16 rounded-lg',
    corner: 'text-[9px] sm:text-[10px] top-0.5 left-1',
    center: 'text-xs sm:text-sm',
    border: 'border-[1.5px]',
  },
  // Center Discard Pile card
  table: {
    box: 'w-20 h-28 sm:w-24 sm:h-34 rounded-2xl',
    corner: 'text-xs sm:text-sm top-1.5 left-2',
    center: 'text-2xl sm:text-3xl',
    border: 'border-[3px]',
  },
};

export const UnoCardView: React.FC<UnoCardViewProps> = React.memo(
  ({
    card,
    size,
    onCardClick,
    onCardLongPress,
    comboHighlighted = false,
    disabled = false,
    activeColorOverride,
    className = '',
  }) => {
    const paletteKey = card.color === 'wild' && activeColorOverride ? activeColorOverride : card.color;
    const palette = COLOR_STYLES[paletteKey];
    const dims = SIZE_CLASSES[size];
    const symbol = getCornerSymbol(card.value);
    const isInteractive = Boolean(onCardClick || onCardLongPress);

    const pressTimerRef = useRef<number | null>(null);
    const longPressedRef = useRef(false);

    const clearPressTimer = useCallback(() => {
      if (pressTimerRef.current !== null) {
        window.clearTimeout(pressTimerRef.current);
        pressTimerRef.current = null;
      }
    }, []);

    useEffect(() => clearPressTimer, [clearPressTimer]);

    const handlePointerDown = useCallback(
      (e: React.PointerEvent) => {
        if (!onCardLongPress) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        clearPressTimer();
        longPressedRef.current = false;
        pressTimerRef.current = window.setTimeout(() => {
          pressTimerRef.current = null;
          longPressedRef.current = true;
          onCardLongPress(card);
        }, 350);
      },
      [onCardLongPress, clearPressTimer, card]
    );

    const handleClick = useCallback(() => {
      if (longPressedRef.current) {
        longPressedRef.current = false;
        return;
      }
      if (onCardClick) onCardClick(card);
    }, [onCardClick, card]);

    const handleContextMenu = useCallback((e: React.MouseEvent) => {
      e.preventDefault();
    }, []);

    const Tag = isInteractive ? 'button' : 'div';

    return (
      <Tag
        type={isInteractive ? 'button' : undefined}
        onClick={isInteractive ? handleClick : undefined}
        onPointerDown={isInteractive ? handlePointerDown : undefined}
        onPointerUp={isInteractive ? clearPressTimer : undefined}
        onPointerCancel={isInteractive ? clearPressTimer : undefined}
        onPointerLeave={isInteractive ? clearPressTimer : undefined}
        onContextMenu={handleContextMenu}
        disabled={isInteractive ? disabled : undefined}
        aria-label={`${card.color} ${card.value}`}
        className={`relative card-no-callout select-none shrink-0 overflow-hidden touch-manipulation ${dims.box} ${dims.border} border-white ${palette.bg} ${palette.text} transition-transform duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
          isInteractive ? 'cursor-pointer active:scale-95 hover:-translate-y-1' : ''
        } ${
          comboHighlighted
            ? 'scale-110 -translate-y-2 ring-2 ring-amber-300 animate-pulse z-20'
            : ''
        } ${className}`}
      >
        {/* Top-Left Corner Number/Symbol — Always crisp and clearly readable */}
        <span
          className={`absolute ${dims.corner} font-display font-black leading-none tracking-tight z-10 pointer-events-none`}
        >
          {symbol}
        </span>

        {/* Center Tilted Oval Emblem */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          {card.color === 'wild' && !activeColorOverride ? (
            <div className="w-[62%] aspect-square rounded-full overflow-hidden grid grid-cols-2 grid-rows-2 border border-white/80 rotate-12">
              <div className="bg-red-600" />
              <div className="bg-blue-600" />
              <div className="bg-amber-400" />
              <div className="bg-emerald-600" />
              <span
                className={`absolute inset-0 flex items-center justify-center font-display font-black ${
                  size === 'hand-sm'
                    ? 'text-[10px]'
                    : size === 'hand-md'
                    ? 'text-xs'
                    : 'text-sm sm:text-base'
                } text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)] -rotate-12`}
              >
                {symbol}
              </span>
            </div>
          ) : (
            <div
              className={`w-[72%] h-[62%] rounded-full ${palette.ovalBg} border border-white/30 -rotate-12 flex items-center justify-center`}
            >
              <span className={`font-display font-black leading-none rotate-12 ${dims.center}`}>
                {symbol}
              </span>
            </div>
          )}
        </div>

        {/* Bottom-Right Corner for standard & table sizes */}
        {(size === 'hand-lg' || size === 'table') && (
          <span
            className={`absolute ${
              size === 'table' ? 'bottom-1.5 right-2 text-xs sm:text-sm' : 'bottom-1 right-1.5 text-[11px] sm:text-xs'
            } font-display font-black leading-none tracking-tight rotate-180 z-10 pointer-events-none`}
          >
            {symbol}
          </span>
        )}
      </Tag>
    );
  }
);

UnoCardView.displayName = 'UnoCardView';

interface UnoCardBackProps {
  onClick?: () => void;
  disabled?: boolean;
  deckCount: number;
}

export const UnoCardBack: React.FC<UnoCardBackProps> = React.memo(
  ({ onClick, disabled, deckCount }) => {
    return (
      <button
        type="button"
        onClick={onClick}
        onContextMenu={(e) => e.preventDefault()}
        disabled={disabled}
        aria-label={`Draw pile with ${deckCount} cards remaining`}
        className={`relative card-no-callout select-none touch-manipulation w-20 h-28 sm:w-24 sm:h-34 rounded-2xl border-[3px] border-white bg-zinc-950 flex flex-col items-center justify-center overflow-hidden transition-transform duration-150 ${
          !disabled
            ? 'cursor-pointer hover:-translate-y-1 active:scale-95'
            : 'cursor-default opacity-90'
        }`}
      >
        <div className="w-[78%] h-[64%] rounded-full bg-red-600 -rotate-18 border-2 border-amber-300 flex items-center justify-center">
          <span className="font-display font-black text-amber-300 text-base sm:text-lg tracking-tight rotate-6">
            UNO
          </span>
        </div>
        <span className="mt-1 text-[11px] font-mono tabular-nums font-bold text-slate-300">
          {deckCount} left
        </span>
      </button>
    );
  }
);

UnoCardBack.displayName = 'UnoCardBack';
