import React from 'react';
import {
  Flame,
  Crown,
  Zap,
  Star,
  Shield,
  Target,
  Rocket,
  Gem,
  Compass,
  Sun,
  Moon,
  Anchor,
  Sparkles,
  Heart,
  Hexagon,
  Award,
} from 'lucide-react';

const AVATAR_SPECS = [
  { bg: 'bg-red-600', Icon: Flame },
  { bg: 'bg-blue-600', Icon: Zap },
  { bg: 'bg-emerald-600', Icon: Shield },
  { bg: 'bg-amber-500', Icon: Crown },
  { bg: 'bg-violet-600', Icon: Gem },
  { bg: 'bg-rose-600', Icon: Heart },
  { bg: 'bg-cyan-600', Icon: Compass },
  { bg: 'bg-orange-600', Icon: Rocket },
  { bg: 'bg-teal-600', Icon: Anchor },
  { bg: 'bg-indigo-600', Icon: Moon },
  { bg: 'bg-lime-600', Icon: Sun },
  { bg: 'bg-pink-600', Icon: Star },
  { bg: 'bg-sky-600', Icon: Target },
  { bg: 'bg-fuchsia-600', Icon: Sparkles },
  { bg: 'bg-yellow-600', Icon: Award },
  { bg: 'bg-slate-600', Icon: Hexagon },
];

export function pickUniqueAvatarIndex(usedIndices: Iterable<number>): number {
  const used = new Set(usedIndices);
  for (let i = 0; i < AVATAR_SPECS.length; i++) {
    if (!used.has(i)) return i;
  }
  return used.size % AVATAR_SPECS.length;
}

interface PlayerAvatarProps {
  avatarIndex: number;
  size?: 'sm' | 'md';
}

export const PlayerAvatar: React.FC<PlayerAvatarProps> = React.memo(
  ({ avatarIndex, size = 'sm' }) => {
    const spec = AVATAR_SPECS[Math.abs(avatarIndex) % AVATAR_SPECS.length];
    const IconComponent = spec.Icon;
    const boxSize = size === 'md' ? 'w-8 h-8' : 'w-6 h-6';
    const iconSize = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';

    return (
      <span
        aria-hidden="true"
        className={`${boxSize} rounded-lg ${spec.bg} text-white border border-white/25 flex items-center justify-center shrink-0`}
      >
        <IconComponent className={iconSize} />
      </span>
    );
  }
);

PlayerAvatar.displayName = 'PlayerAvatar';
