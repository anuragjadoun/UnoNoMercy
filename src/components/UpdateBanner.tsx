import React from 'react';
import { Sparkles } from 'lucide-react';

interface UpdateBannerProps {
  visible: boolean;
  onUpdate: () => void;
}

export const UpdateBanner: React.FC<UpdateBannerProps> = ({ visible, onUpdate }) => {
  if (!visible) return null;

  return (
    <div className="w-full bg-amber-400 text-slate-950 border-b border-amber-300 px-3 py-2 z-50">
      <button
        type="button"
        onClick={onUpdate}
        className="w-full max-w-5xl mx-auto flex items-center justify-center gap-2 font-display font-bold text-xs sm:text-sm tracking-tight cursor-pointer hover:opacity-90 transition-opacity"
      >
        <Sparkles className="w-4 h-4 shrink-0" />
        <span>New version available! Tap to update</span>
      </button>
    </div>
  );
};
