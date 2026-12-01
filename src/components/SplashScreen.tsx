import React from 'react';

interface SplashScreenProps {
  onSkip: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onSkip }) => {
  return (
    <div
      onClick={onSkip}
      className="min-h-dvh obsidian-surface flex flex-col items-center justify-between px-6 py-8 select-none cursor-pointer"
    >
      <div />

      <div className="flex flex-col items-center text-center gap-6">
        {/* Tilted NoMercyUno Card Emblem */}
        <div className="animate-splash-card relative w-32 h-44 rounded-3xl border-[4px] border-white bg-[#151A24] shadow-2xl overflow-hidden grid grid-cols-2 grid-rows-2">
          <div className="bg-[#E52521]" />
          <div className="bg-blue-600" />
          <div className="bg-[#F59E0B]" />
          <div className="bg-emerald-600" />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-[78%] h-[58%] rounded-full bg-[#0B0E14] border-[3px] border-white rotate-12 flex items-center justify-center">
              <span className="font-display font-black text-[#F59E0B] text-2xl tracking-tight -rotate-12">
                NO MERCY
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <h1 className="font-display font-black text-4xl sm:text-5xl tracking-tight text-white">
            NoMercy<span className="text-[#E52521]">Uno</span>
          </h1>
          <p className="text-sm text-slate-300 font-medium">
            168-Card Stacking · 25-Card Knockout
          </p>
        </div>

        <div className="w-48 h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full w-full bg-[#E52521] rounded-full animate-splash-bar" />
        </div>
      </div>

      <footer className="text-[10px] text-slate-500 tracking-wide">
        developed and designed by Anurag jadoun
      </footer>
    </div>
  );
};
