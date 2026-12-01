import React from 'react';

export interface AnimalMascotSpec {
  id: string;
  name: string;
  bgClass: string;
  bgHex: string;
}

export const ANIMAL_MASCOTS: AnimalMascotSpec[] = [
  { id: 'fox', name: 'Fox', bgClass: 'bg-orange-500', bgHex: '#f97316' },
  { id: 'panda', name: 'Panda', bgClass: 'bg-emerald-500', bgHex: '#10b981' },
  { id: 'tiger', name: 'Tiger', bgClass: 'bg-amber-500', bgHex: '#f59e0b' },
  { id: 'koala', name: 'Koala', bgClass: 'bg-sky-500', bgHex: '#0ea5e9' },
  { id: 'wolf', name: 'Wolf', bgClass: 'bg-indigo-500', bgHex: '#6366f1' },
  { id: 'bear', name: 'Bear', bgClass: 'bg-rose-500', bgHex: '#f43f5e' },
  { id: 'cat', name: 'Cat', bgClass: 'bg-violet-500', bgHex: '#8b5cf6' },
  { id: 'owl', name: 'Owl', bgClass: 'bg-teal-500', bgHex: '#14b8a6' },
  { id: 'penguin', name: 'Penguin', bgClass: 'bg-cyan-500', bgHex: '#06b6d4' },
  { id: 'lion', name: 'Lion', bgClass: 'bg-yellow-500', bgHex: '#eab308' },
  { id: 'bunny', name: 'Bunny', bgClass: 'bg-pink-500', bgHex: '#ec4899' },
  { id: 'frog', name: 'Frog', bgClass: 'bg-lime-500', bgHex: '#84cc16' },
];

export function pickUniqueAvatarIndex(
  usedIndices: Iterable<number>,
  preferredIndex?: number
): number {
  const used = new Set(usedIndices);
  if (
    preferredIndex !== undefined &&
    preferredIndex >= 0 &&
    preferredIndex < ANIMAL_MASCOTS.length &&
    !used.has(preferredIndex)
  ) {
    return preferredIndex;
  }
  for (let i = 0; i < ANIMAL_MASCOTS.length; i++) {
    if (!used.has(i)) return i;
  }
  return used.size % ANIMAL_MASCOTS.length;
}

function renderAnimalSvg(id: string) {
  switch (id) {
    case 'fox':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          {/* Ears */}
          <polygon points="13,11 25,21 15,28" fill="#ea580c" />
          <polygon points="51,11 39,21 49,28" fill="#ea580c" />
          <polygon points="16,15 23,21 17,25" fill="#fed7aa" />
          <polygon points="48,15 41,21 47,25" fill="#fed7aa" />
          {/* Head */}
          <ellipse cx="32" cy="36" rx="19" ry="16" fill="#f97316" />
          {/* Cheeks */}
          <path d="M13,36 Q22,49 32,49 Q42,49 51,36 Q42,39 32,44 Q22,39 13,36 Z" fill="#fff7ed" />
          {/* Eyes & Nose */}
          <circle cx="24" cy="33" r="2.6" fill="#0f172a" />
          <circle cx="40" cy="33" r="2.6" fill="#0f172a" />
          <circle cx="24.8" cy="32.2" r="0.9" fill="#ffffff" />
          <circle cx="40.8" cy="32.2" r="0.9" fill="#ffffff" />
          <ellipse cx="32" cy="41" rx="3.2" ry="2.2" fill="#0f172a" />
        </svg>
      );

    case 'panda':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <circle cx="17" cy="19" r="7" fill="#0f172a" />
          <circle cx="47" cy="19" r="7" fill="#0f172a" />
          <ellipse cx="32" cy="36" rx="19" ry="17" fill="#ffffff" />
          <ellipse cx="23" cy="33" rx="5.5" ry="6.5" transform="rotate(-15 23 33)" fill="#0f172a" />
          <ellipse cx="41" cy="33" rx="5.5" ry="6.5" transform="rotate(15 41 33)" fill="#0f172a" />
          <circle cx="24" cy="32" r="2" fill="#ffffff" />
          <circle cx="40" cy="32" r="2" fill="#ffffff" />
          <ellipse cx="32" cy="40" rx="3.2" ry="2.2" fill="#0f172a" />
          <path d="M28,44 Q32,47 36,44" stroke="#0f172a" strokeWidth="2" fill="none" strokeLinecap="round" />
        </svg>
      );

    case 'tiger':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <circle cx="16" cy="20" r="6.5" fill="#f59e0b" />
          <circle cx="48" cy="20" r="6.5" fill="#f59e0b" />
          <circle cx="16" cy="20" r="3" fill="#fef3c7" />
          <circle cx="48" cy="20" r="3" fill="#fef3c7" />
          <ellipse cx="32" cy="36" rx="19" ry="16" fill="#fb923c" />
          {/* Stripes */}
          <path d="M29,21 L32,27 L35,21" fill="#0f172a" />
          <path d="M14,32 L20,34 L14,36" fill="#0f172a" />
          <path d="M50,32 L44,34 L50,36" fill="#0f172a" />
          <ellipse cx="32" cy="42" rx="9" ry="6.5" fill="#fffbeb" />
          <circle cx="24" cy="33" r="2.5" fill="#0f172a" />
          <circle cx="40" cy="33" r="2.5" fill="#0f172a" />
          <polygon points="29,39 35,39 32,42" fill="#0f172a" />
          <path d="M28,45 Q32,47 36,45" stroke="#0f172a" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </svg>
      );

    case 'koala':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <circle cx="14" cy="28" r="9" fill="#94a3b8" />
          <circle cx="50" cy="28" r="9" fill="#94a3b8" />
          <circle cx="14" cy="28" r="5" fill="#e2e8f0" />
          <circle cx="50" cy="28" r="5" fill="#e2e8f0" />
          <ellipse cx="32" cy="36" rx="17" ry="16" fill="#cbd5e1" />
          <circle cx="24" cy="33" r="2.4" fill="#0f172a" />
          <circle cx="40" cy="33" r="2.4" fill="#0f172a" />
          <ellipse cx="32" cy="38" rx="4.2" ry="5.5" fill="#334155" />
          <path d="M29,46 Q32,48 35,46" stroke="#334155" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </svg>
      );

    case 'wolf':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <polygon points="15,12 25,23 15,30" fill="#475569" />
          <polygon points="49,12 39,23 49,30" fill="#475569" />
          <polygon points="17,16 23,23 17,27" fill="#cbd5e1" />
          <polygon points="47,16 41,23 47,27" fill="#cbd5e1" />
          <ellipse cx="32" cy="36" rx="18" ry="16" fill="#64748b" />
          <path d="M16,38 Q32,33 48,38 Q42,51 32,51 Q22,51 16,38 Z" fill="#f1f5f9" />
          <circle cx="24" cy="33" r="2.4" fill="#fef08a" />
          <circle cx="40" cy="33" r="2.4" fill="#fef08a" />
          <circle cx="24" cy="33" r="1.1" fill="#0f172a" />
          <circle cx="40" cy="33" r="1.1" fill="#0f172a" />
          <ellipse cx="32" cy="41" rx="3.5" ry="2.4" fill="#0f172a" />
        </svg>
      );

    case 'bear':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <circle cx="17" cy="20" r="6.5" fill="#78350f" />
          <circle cx="47" cy="20" r="6.5" fill="#78350f" />
          <circle cx="17" cy="20" r="3.2" fill="#d97706" />
          <circle cx="47" cy="20" r="3.2" fill="#d97706" />
          <ellipse cx="32" cy="36" rx="19" ry="16" fill="#92400e" />
          <ellipse cx="32" cy="41" rx="8.5" ry="6.5" fill="#fde68a" />
          <circle cx="24" cy="32" r="2.5" fill="#0f172a" />
          <circle cx="40" cy="32" r="2.5" fill="#0f172a" />
          <ellipse cx="32" cy="39" rx="3.4" ry="2.2" fill="#0f172a" />
          <path d="M28,44 Q32,47 36,44" stroke="#0f172a" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </svg>
      );

    case 'cat':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <polygon points="15,13 26,23 15,31" fill="#f8fafc" />
          <polygon points="49,13 38,23 49,31" fill="#f8fafc" />
          <polygon points="17,17 24,23 17,28" fill="#fda4af" />
          <polygon points="47,17 40,23 47,28" fill="#fda4af" />
          <ellipse cx="32" cy="37" rx="18" ry="15" fill="#ffffff" />
          <circle cx="24" cy="35" r="2.5" fill="#0f172a" />
          <circle cx="40" cy="35" r="2.5" fill="#0f172a" />
          <polygon points="29.5,39 34.5,39 32,42" fill="#fb7185" />
          <path d="M15,38 L22,39 M15,42 L22,42 M49,38 L42,39 M49,42 L42,42" stroke="#94a3b8" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'owl':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <polygon points="16,17 24,23 18,26" fill="#7c2d12" />
          <polygon points="48,17 40,23 46,26" fill="#7c2d12" />
          <ellipse cx="32" cy="36" rx="18" ry="17" fill="#b45309" />
          <circle cx="24" cy="33" r="7" fill="#fef3c7" />
          <circle cx="40" cy="33" r="7" fill="#fef3c7" />
          <circle cx="24" cy="33" r="3.4" fill="#0f172a" />
          <circle cx="40" cy="33" r="3.4" fill="#0f172a" />
          <circle cx="25" cy="32" r="1.1" fill="#ffffff" />
          <circle cx="41" cy="32" r="1.1" fill="#ffffff" />
          <polygon points="29,37 35,37 32,43" fill="#f59e0b" />
        </svg>
      );

    case 'penguin':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <ellipse cx="32" cy="35" rx="18" ry="18" fill="#0f172a" />
          <path d="M18,37 Q18,24 26,26 Q32,29 32,33 Q32,29 38,26 Q46,24 46,37 Q46,50 32,50 Q18,50 18,37 Z" fill="#ffffff" />
          <circle cx="25" cy="32" r="2.3" fill="#0f172a" />
          <circle cx="39" cy="32" r="2.3" fill="#0f172a" />
          <polygon points="28,36 36,36 32,42" fill="#fb923c" />
        </svg>
      );

    case 'lion':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <circle cx="32" cy="35" r="22" fill="#b45309" />
          <circle cx="19" cy="21" r="5" fill="#fbbf24" />
          <circle cx="45" cy="21" r="5" fill="#fbbf24" />
          <ellipse cx="32" cy="36" rx="15" ry="14" fill="#fcd34d" />
          <circle cx="26" cy="33" r="2.3" fill="#0f172a" />
          <circle cx="38" cy="33" r="2.3" fill="#0f172a" />
          <polygon points="29,37 35,37 32,40" fill="#78350f" />
          <path d="M28,43 Q32,46 36,43" stroke="#78350f" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </svg>
      );

    case 'bunny':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <ellipse cx="24" cy="17" rx="4.5" ry="12" transform="rotate(-8 24 17)" fill="#f8fafc" />
          <ellipse cx="40" cy="17" rx="4.5" ry="12" transform="rotate(8 40 17)" fill="#f8fafc" />
          <ellipse cx="24" cy="18" rx="2.3" ry="8" transform="rotate(-8 24 18)" fill="#fda4af" />
          <ellipse cx="40" cy="18" rx="2.3" ry="8" transform="rotate(8 40 18)" fill="#fda4af" />
          <ellipse cx="32" cy="40" rx="17" ry="14" fill="#ffffff" />
          <circle cx="25" cy="38" r="2.4" fill="#0f172a" />
          <circle cx="39" cy="38" r="2.4" fill="#0f172a" />
          <ellipse cx="32" cy="42" rx="2.5" ry="1.8" fill="#fb7185" />
          <path d="M29,45 Q32,47.5 35,45" stroke="#0f172a" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </svg>
      );

    case 'frog':
    default:
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <circle cx="21" cy="23" r="7" fill="#22c55e" />
          <circle cx="43" cy="23" r="7" fill="#22c55e" />
          <ellipse cx="32" cy="38" rx="19" ry="14" fill="#4ade80" />
          <circle cx="21" cy="23" r="4.2" fill="#ffffff" />
          <circle cx="43" cy="23" r="4.2" fill="#ffffff" />
          <circle cx="21" cy="23" r="2.2" fill="#0f172a" />
          <circle cx="43" cy="23" r="2.2" fill="#0f172a" />
          <circle cx="19" cy="39" r="3" fill="#fca5a5" opacity="0.7" />
          <circle cx="45" cy="39" r="3" fill="#fca5a5" opacity="0.7" />
          <path d="M24,41 Q32,46 40,41" stroke="#0f172a" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </svg>
      );
  }
}

interface PlayerAvatarProps {
  avatarIndex: number;
  size?: 'sm' | 'md' | 'lg';
}

export const PlayerAvatar: React.FC<PlayerAvatarProps> = React.memo(
  ({ avatarIndex, size = 'sm' }) => {
    const spec = ANIMAL_MASCOTS[Math.abs(avatarIndex) % ANIMAL_MASCOTS.length];
    const boxSize =
      size === 'lg' ? 'w-14 h-14' : size === 'md' ? 'w-10 h-10' : 'w-7 h-7';

    return (
      <span
        aria-label={spec.name}
        className={`${boxSize} rounded-full ${spec.bgClass} border-2 border-white/80 flex items-center justify-center shrink-0 overflow-hidden p-0.5`}
      >
        {renderAnimalSvg(spec.id)}
      </span>
    );
  }
);

PlayerAvatar.displayName = 'PlayerAvatar';
