import React from 'react';
import { CardColor, UnoCard } from '../types/uno';

export type CardSizeVariant = 'hand-lg' | 'hand-md' | 'hand-sm' | 'table';

interface UnoCardViewProps {
  card: UnoCard;
  size: CardSizeVariant;
  onClick?: () => void;
  disabled?: boolean;
  activeColorOverride?: CardColor;
  className?: string;
}

const COLOR_STYLES: Record<CardColor | 'wild', { bg: string; text: string; ovalBg: string }> = {
  red: {
    bg: 'bg-red-600',
    text: 'text-white',
    ovalBg: 'bg-red-700/70',
  },
  yellow: {
    bg: 'bg-amber-400',
    text: 'text-slate-950',
    ovalBg: 'bg-amber-300/80',
  },
  green: {
    bg: 'bg-emerald-600',
    text: 'text-white',
    ovalBg: 'bg-emerald-700/70',
  },
  blue: {
    bg: 'bg-blue-600',
    text: 'text-white',
    ovalBg: 'bg-blue-700/70',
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
    case 'reverse':
      return '⇄';
    case 'draw2':
      return '+2';
    case 'wild':
      return 'W';
    case 'wild4':
      return '+4';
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
    corner: 'text-xs sm:text-sm top-1 left-1.5',
    center: 'text-xl sm:text-2xl',
    border: 'border-2',
  },
  // 8-14 cards: Compact size for 2 neat rows
  'hand-md': {
    box: 'w-11 h-16 sm:w-13 sm:h-20 rounded-lg',
    corner: 'text-[11px] sm:text-xs top-1 left-1',
    center: 'text-base sm:text-lg',
    border: 'border-2',
  },
  // 15+ cards: Extra-compact size for 2-3 neat rows
  'hand-sm': {
    box: 'w-10 h-14 sm:w-12 sm:h-18 rounded-lg',
    corner: 'text-[10px] sm:text-[11px] top-0.5 left-1',
    center: 'text-sm sm:text-base',
    border: 'border-[1.5px]',
  },
  // Center Discard Pile card
  table: {
    box: 'w-20 h-28 sm:w-24 sm:h-34 rounded-2xl',
    corner: 'text-sm sm:text-base top-1.5 left-2',
    center: 'text-3xl sm:text-4xl',
    border: 'border-[3px]',
  },
};

export const UnoCardView: React.FC<UnoCardViewProps> = ({
  card,
  size,
  onClick,
  disabled = false,
  activeColorOverride,
  className = '',
}) => {
  const paletteKey = card.color === 'wild' && activeColorOverride ? activeColorOverride : card.color;
  const palette = COLOR_STYLES[paletteKey];
  const dims = SIZE_CLASSES[size];
  const symbol = getCornerSymbol(card.value);
  const isInteractive = Boolean(onClick);

  const Tag = isInteractive ? 'button' : 'div';

  return (
    <Tag
      type={isInteractive ? 'button' : undefined}
      onClick={onClick}
      disabled={isInteractive ? disabled : undefined}
      aria-label={`${card.color} ${card.value}`}
      className={`relative select-none shrink-0 overflow-hidden ${dims.box} ${dims.border} border-white ${palette.bg} ${palette.text} shadow-md transition-transform duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
        isInteractive
          ? 'cursor-pointer active:scale-95 hover:-translate-y-1'
          : ''
      } ${className}`}
    >
      {/* Top-Left Corner Number/Symbol — Always crisp and clearly readable */}
      <span
        className={`absolute ${dims.corner} font-display font-black leading-none tracking-tight z-10`}
      >
        {symbol}
      </span>

      {/* Center Tilted Oval Emblem */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        {card.color === 'wild' && !activeColorOverride ? (
          <div className="w-[62%] aspect-square rounded-full overflow-hidden grid grid-cols-2 grid-rows-2 border border-white/80 rotate-12 shadow-inner">
            <div className="bg-red-600" />
            <div className="bg-blue-600" />
            <div className="bg-amber-400" />
            <div className="bg-emerald-600" />
            <span
              className={`absolute inset-0 flex items-center justify-center font-display font-black ${
                size === 'hand-sm' ? 'text-xs' : size === 'hand-md' ? 'text-sm' : 'text-base sm:text-lg'
              } text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] -rotate-12`}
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
            size === 'table' ? 'bottom-1.5 right-2 text-sm sm:text-base' : 'bottom-1 right-1.5 text-xs sm:text-sm'
          } font-display font-black leading-none tracking-tight rotate-180 z-10`}
        >
          {symbol}
        </span>
      )}
    </Tag>
  );
};

interface UnoCardBackProps {
  onClick?: () => void;
  disabled?: boolean;
  deckCount: number;
}

export const UnoCardBack: React.FC<UnoCardBackProps> = ({ onClick, disabled, deckCount }) => {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={`Draw pile with ${deckCount} cards remaining`}
      className={`relative select-none w-20 h-28 sm:w-24 sm:h-34 rounded-2xl border-[3px] border-white bg-zinc-950 shadow-lg flex flex-col items-center justify-center overflow-hidden transition-transform duration-150 ${
        !disabled
          ? 'cursor-pointer hover:-translate-y-1 active:scale-95'
          : 'cursor-default opacity-90'
      }`}
    >
      <div className="w-[78%] h-[64%] rounded-full bg-red-600 -rotate-18 border-2 border-amber-300 flex items-center justify-center shadow-inner">
        <span className="font-display font-black text-amber-300 text-lg sm:text-xl tracking-tight rotate-6 drop-shadow-[0_2px_0_rgba(0,0,0,0.6)]">
          UNO
        </span>
      </div>
      <span className="mt-1 text-[11px] font-mono tabular-nums font-bold text-slate-300">
        {deckCount} left
      </span>
    </button>
  );
};
