import React from 'react';

interface SplashScreenProps {
  onSkip: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onSkip }) => {
  return (
    <div
      onClick={onSkip}
      className="min-h-dvh felt-surface flex flex-col items-center justify-between px-6 py-8 select-none cursor-pointer"
    >
      <div />

      <div className="flex flex-col items-center text-center gap-6">
        {/* Tilted NoMercyUno Card Emblem */}
        <div className="animate-splash-card relative w-32 h-44 rounded-3xl border-[4px] border-white bg-zinc-950 shadow-2xl overflow-hidden grid grid-cols-2 grid-rows-2">
          <div className="bg-red-600" />
          <div className="bg-blue-600" />
          <div className="bg-amber-400" />
          <div className="bg-emerald-600" />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-[78%] h-[58%] rounded-full bg-zinc-950 border-[3px] border-white rotate-12 flex items-center justify-center">
              <span className="font-display font-black text-amber-300 text-2xl tracking-tight -rotate-12">
                NO MERCY
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <h1 className="font-display font-black text-4xl sm:text-5xl tracking-tight text-white">
            NoMercyUno
          </h1>
          <p className="text-sm text-emerald-200/80 font-medium">
            168-Card Stacking · 25-Card Knockout
          </p>
        </div>

        <div className="w-48 h-1.5 rounded-full bg-white/15 overflow-hidden">
          <div className="h-full w-full bg-amber-400 rounded-full animate-splash-bar" />
        </div>
      </div>

      <footer className="text-[10px] text-slate-400/55 tracking-wide">
        developed and designed by Anurag jadoun
      </footer>
    </div>
  );
};
