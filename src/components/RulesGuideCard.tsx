import React from 'react';
import { ArrowRight, Flame, Layers, ShieldAlert, Sparkles } from 'lucide-react';
import { UnoCard } from '../types/uno';
import { UnoCardView } from './UnoCardView';

const POWER_CARDS: Array<{
  card: UnoCard;
  title: string;
  rule: string;
  exampleLabel: string;
  example: React.ReactNode;
}> = [
  {
    card: { id: 'rule_discard_all', color: 'red', value: 'discard_all' },
    title: 'Discard All (Colored)',
    rule: 'Throw away every single card of that same color from your hand in one move!',
    exampleLabel: 'Example:',
    example: (
      <>
        You play <strong className="text-white">Blue Discard All</strong> and have 4 other Blue
        cards → All <strong className="text-white">5 Blue cards</strong> go into the pile at once!
      </>
    ),
  },
  {
    card: { id: 'rule_skip_everyone', color: 'yellow', value: 'skip_everyone' },
    title: 'Skip Everyone (Colored)',
    rule: 'Skips every other player at the table so you immediately get another turn.',
    exampleLabel: 'Example:',
    example: (
      <>
        Playing with 4 friends? Drop <strong className="text-white">Skip Everyone</strong> and play
        your next card right away without waiting!
      </>
    ),
  },
  {
    card: { id: 'rule_wild_rev_draw4', color: 'wild', value: 'wild_reverse_draw4' },
    title: 'Wild Reverse Draw 4 (Black)',
    rule: 'Flips play direction, lets you pick a color, and hits the next player in the new direction with +4 cards.',
    exampleLabel: 'Example (2-Player Twist):',
    example: (
      <>
        In a 1v1 game, reversing bounces the <strong className="text-white">+4 right back onto you</strong>{' '}
        unless you stack another <code className="font-mono text-[#F59E0B]">+4</code>,{' '}
        <code className="font-mono text-[#F59E0B]">+6</code>, or{' '}
        <code className="font-mono text-[#F59E0B]">+10</code>!
      </>
    ),
  },
  {
    card: { id: 'rule_wild_draw6', color: 'wild', value: 'wild_draw6' },
    title: 'Wild Draw 6 (Black)',
    rule: 'Choose any color and force the next player to draw 6 cards (only +6 or +10 can pass it on).',
    exampleLabel: 'Example:',
    example: (
      <>
        Switch the color to <strong className="text-emerald-400">Green</strong> and slap{' '}
        <strong className="text-white">+6</strong> on the player who only had 1 card left!
      </>
    ),
  },
  {
    card: { id: 'rule_wild_draw10', color: 'wild', value: 'wild_draw10' },
    title: 'Wild Draw 10 (Black)',
    rule: 'The ultimate finisher! Pick any color and force the next player to draw 10 cards (only another +10 can stop it).',
    exampleLabel: 'Example:',
    example: (
      <>
        Your friend has 16 cards → Drop <strong className="text-white">Wild Draw 10</strong> → They
        jump to <strong className="text-red-300">26 cards</strong> and get{' '}
        <strong className="text-red-300">knocked out</strong>!
      </>
    ),
  },
  {
    card: { id: 'rule_color_roulette', color: 'wild', value: 'wild_color_roulette' },
    title: 'Wild Color Roulette (Black)',
    rule: "Cannot be stacked! The next player picks a color, then flips cards one by one from the deck until they reveal that color (Wilds don't count)—and must keep all flipped cards.",
    exampleLabel: 'Example:',
    example: (
      <>
        Your opponent picks <strong className="text-red-400">Red</strong>, flips 6 non-Red cards,
        and finally reveals a Red card → They take{' '}
        <strong className="text-white">all 7 cards</strong> into their hand!
      </>
    ),
  },
];

const STACK_ROWS: Array<{
  onLabel: string;
  onColorClass: string;
  allowed: Array<{ label: string; bgClass: string }>;
  note: string;
}> = [
  {
    onLabel: '+2',
    onColorClass: 'bg-red-600 text-white border-white/80',
    allowed: [
      { label: '+2', bgClass: 'bg-red-600 text-white border-white/75' },
      { label: '+4', bgClass: 'bg-blue-600 text-white border-white/75' },
      { label: '+6', bgClass: 'bg-zinc-900 text-white border-white/75' },
      { label: '+10', bgClass: 'bg-zinc-900 text-[#F59E0B] border-[#F59E0B]/80' },
    ],
    note: 'Stack any draw card',
  },
  {
    onLabel: '+4',
    onColorClass: 'bg-blue-600 text-white border-white/80',
    allowed: [
      { label: '+4', bgClass: 'bg-blue-600 text-white border-white/75' },
      { label: '+6', bgClass: 'bg-zinc-900 text-white border-white/75' },
      { label: '+10', bgClass: 'bg-zinc-900 text-[#F59E0B] border-[#F59E0B]/80' },
    ],
    note: 'Cannot play +2',
  },
  {
    onLabel: '+6',
    onColorClass: 'bg-zinc-900 text-white border-white/80',
    allowed: [
      { label: '+6', bgClass: 'bg-zinc-900 text-white border-white/75' },
      { label: '+10', bgClass: 'bg-zinc-900 text-[#F59E0B] border-[#F59E0B]/80' },
    ],
    note: 'Cannot play +2 or +4',
  },
  {
    onLabel: '+10',
    onColorClass: 'bg-zinc-900 text-[#F59E0B] border-[#F59E0B]',
    allowed: [{ label: '+10', bgClass: 'bg-zinc-900 text-[#F59E0B] border-[#F59E0B]' }],
    note: 'ONLY +10 stops it!',
  },
];

interface RulesGuideCardProps {
  className?: string;
}

export const RulesGuideCard: React.FC<RulesGuideCardProps> = ({ className = '' }) => {
  return (
    <aside
      className={`bg-[#151A24] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-5 min-w-0 ${className}`}
    >
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
        <h2 className="font-display font-black text-xl text-white tracking-tight">
          NoMercy<span className="text-[#E52521]">Uno</span> Rules
        </h2>
        <span className="font-mono text-[11px] font-bold text-[#F59E0B] uppercase tracking-wider">
          Quick Visual Guide
        </span>
      </div>

      {/* A. How to Win & The 25-Card Knockout */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-[#E52521]/15 border border-[#E52521]/40 text-[#E52521] flex items-center justify-center shrink-0">
            <ShieldAlert className="w-4 h-4" />
          </span>
          <h3 className="font-display font-extrabold text-sm sm:text-base text-white">
            A. How to Win &amp; The 25-Card Knockout
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs sm:text-sm text-slate-300">
          <div className="p-3 rounded-xl bg-[#0B0E14] border border-white/[0.07] space-y-1">
            <p className="font-bold text-white">7 Cards to Start</p>
            <p className="leading-relaxed">Every player begins the round with 7 random cards.</p>
          </div>
          <div className="p-3 rounded-xl bg-[#0B0E14] border border-white/[0.07] space-y-1">
            <p className="font-bold text-white">2 Ways to Win</p>
            <p className="leading-relaxed">
              Empty your hand first <strong className="text-[#F59E0B]">OR</strong> be the{' '}
              <strong className="text-white">last player alive</strong> after everyone else gets
              knocked out!
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#0B0E14] border border-[#E52521]/35 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs sm:text-sm font-bold text-white">
              Mercy Rule (25 Cards = Instant Out!)
            </p>
            <span className="font-mono text-[11px] font-black text-red-300 px-2 py-0.5 rounded bg-[#E52521]/20 border border-[#E52521]/40">
              25+ = OUT
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Holding <strong className="text-white">25 or more cards</strong> at any moment
            eliminates you immediately.
          </p>
          <div className="px-3 py-2 rounded-lg bg-[#151A24] border-l-4 border-[#E52521] text-xs text-slate-200 leading-relaxed">
            <strong className="text-[#F59E0B]">Example:</strong> You have 21 cards and get hit with
            a <strong className="text-white">+4</strong> → You hit{' '}
            <strong className="text-red-300">25 cards</strong> and you&apos;re{' '}
            <strong className="text-red-300">OUT</strong>!
          </div>
        </div>
      </section>

      {/* B. Draw Stacking Rules (+2, +4, +6, +10) — Visual Chart */}
      <section className="space-y-3 pt-4 border-t border-white/[0.08]">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[#F59E0B] flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" />
          </span>
          <h3 className="font-display font-extrabold text-sm sm:text-base text-white">
            B. How Draw Stacking Works (+2, +4, +6, +10)
          </h3>
        </div>

        <div className="p-3.5 rounded-xl bg-[#0B0E14] border border-white/[0.08] space-y-2.5">
          {STACK_ROWS.map((row) => (
            <div
              key={row.onLabel}
              className="flex flex-wrap items-center justify-between gap-2 pb-2 last:pb-0 border-b last:border-b-0 border-white/[0.06]"
            >
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-400 w-6">On</span>
                <span
                  className={`inline-flex items-center justify-center w-9 h-11 rounded-md border-2 font-display font-black text-xs shadow-sm ${row.onColorClass}`}
                >
                  {row.onLabel}
                </span>
                <ArrowRight className="w-4 h-4 text-[#F59E0B] shrink-0" />
                <div className="flex flex-wrap items-center gap-1.5">
                  {row.allowed.map((badge) => (
                    <span
                      key={badge.label}
                      className={`inline-flex items-center justify-center px-2 h-8 rounded-md border font-display font-black text-xs ${badge.bgClass}`}
                    >
                      {badge.label}
                    </span>
                  ))}
                </div>
              </div>
              <span className="text-[11px] font-medium text-slate-400 italic">{row.note}</span>
            </div>
          ))}
        </div>

        <div className="px-3.5 py-2.5 rounded-xl bg-[#0B0E14] border-l-4 border-[#F59E0B] text-xs text-slate-200 leading-relaxed space-y-1">
          <p>
            <strong className="text-[#F59E0B]">Live Stacking Example:</strong> Player A drops{' '}
            <strong className="text-white">+2</strong> → Player B stacks{' '}
            <strong className="text-white">+4</strong> → You stack{' '}
            <strong className="text-white">+6</strong> → Player D has no{' '}
            <code className="font-mono text-[#F59E0B]">+6</code> or{' '}
            <code className="font-mono text-[#F59E0B]">+10</code>, so Player D must draw{' '}
            <strong className="text-white">12 cards (2 + 4 + 6)</strong> and loses their turn!
          </p>
        </div>

        <div className="p-3 rounded-xl bg-[#0B0E14] border border-white/[0.07] text-xs sm:text-sm text-slate-300 leading-relaxed">
          <strong className="text-white">Draw Until You Can Play:</strong> No matching card on your
          turn? Keep pulling cards one by one from the deck until you get a playable card (or hit 25
          cards and get knocked out).
        </div>
      </section>

      {/* C. Power & Action Cards */}
      <section className="space-y-3 pt-4 border-t border-white/[0.08]">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-[#E52521]/15 border border-[#E52521]/40 text-[#E52521] flex items-center justify-center shrink-0">
            <Flame className="w-4 h-4" />
          </span>
          <h3 className="font-display font-extrabold text-sm sm:text-base text-white">
            C. Power &amp; Action Cards
          </h3>
        </div>

        <div className="space-y-2.5">
          {POWER_CARDS.map((item) => (
            <div
              key={item.card.id}
              className="p-3 rounded-xl bg-[#0B0E14] border border-white/[0.08] flex items-start gap-3"
            >
              <div className="shrink-0 pt-0.5">
                <UnoCardView card={item.card} size="hand-md" />
              </div>
              <div className="flex-1 min-w-0 space-y-1.5">
                <h4 className="font-display font-extrabold text-sm text-white">{item.title}</h4>
                <p className="text-xs text-slate-300 leading-relaxed">{item.rule}</p>
                <div className="px-2.5 py-1.5 rounded-lg bg-[#151A24] border-l-2 border-[#F59E0B] text-[11px] sm:text-xs text-slate-200 leading-relaxed">
                  <strong className="text-[#F59E0B]">{item.exampleLabel}</strong> {item.example}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* D. Custom House Controls & Bonus Cards */}
      <section className="space-y-3 pt-4 border-t border-white/[0.08]">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-[#F59E0B] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </span>
          <h3 className="font-display font-extrabold text-sm sm:text-base text-white">
            D. Custom Table Controls &amp; Bonus Cards
          </h3>
        </div>

        <div className="space-y-2.5">
          {/* Combo Multi-Play */}
          <div className="p-3 rounded-xl bg-[#0B0E14] border border-white/[0.08] flex items-start gap-3">
            <div className="shrink-0 flex items-center pt-0.5">
              <UnoCardView card={{ id: 'demo_combo_1', color: 'green', value: '5' }} size="hand-sm" />
              <UnoCardView
                card={{ id: 'demo_combo_2', color: 'green', value: '5' }}
                size="hand-sm"
                className="-ml-4 rotate-6"
              />
            </div>
            <div className="flex-1 min-w-0 space-y-1.5">
              <h4 className="font-display font-extrabold text-sm text-white">
                Combo Multi-Play (Long Press)
              </h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                Hold down any playable normal number card (0–9) to throw all identical copies (same
                color + same number) together.
              </p>
              <div className="px-2.5 py-1.5 rounded-lg bg-[#151A24] border-l-2 border-[#F59E0B] text-[11px] sm:text-xs text-slate-200 leading-relaxed">
                <strong className="text-[#F59E0B]">Example:</strong> Holding two{' '}
                <strong className="text-emerald-400">Green 8</strong> cards? Long-press one to slam{' '}
                <strong className="text-white">both Green 8s</strong> down together!
              </div>
            </div>
          </div>

          {/* UNO & CAUGHT */}
          <div className="p-3 rounded-xl bg-[#0B0E14] border border-white/[0.08] flex items-start gap-3">
            <div className="shrink-0 flex flex-col gap-1.5 pt-0.5 w-[64px]">
              <span className="py-1.5 rounded-lg bg-[#151A24] border border-white/20 text-center font-display font-black text-[11px] text-white">
                UNO
              </span>
              <span className="py-1.5 rounded-lg bg-[#E52521] border border-red-300 text-center font-display font-black text-[10px] text-white shadow-sm shadow-red-600/50">
                CAUGHT
              </span>
            </div>
            <div className="flex-1 min-w-0 space-y-1.5">
              <h4 className="font-display font-extrabold text-sm text-white">UNO &amp; CAUGHT Rule</h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                Tap <strong className="text-white">UNO</strong> right before dropping to 1 card.
                Forget, and <strong className="text-red-400">CAUGHT</strong> flashes{' '}
                <strong className="text-red-400">RED</strong> for everyone else—whoever gets caught
                draws <strong className="text-white">+5 penalty cards</strong> (applies to the
                latest player who forgot).
              </p>
            </div>
          </div>

          {/* 0 & 7 Bonus Cards */}
          <div className="p-3 rounded-xl bg-[#0B0E14] border border-white/[0.08] flex items-start gap-3">
            <div className="shrink-0 flex items-center pt-0.5">
              <UnoCardView card={{ id: 'demo_zero', color: 'blue', value: '0' }} size="hand-sm" />
              <UnoCardView
                card={{ id: 'demo_seven', color: 'red', value: '7' }}
                size="hand-sm"
                className="-ml-4 rotate-6"
              />
            </div>
            <div className="flex-1 min-w-0 space-y-1.5">
              <h4 className="font-display font-extrabold text-sm text-white">
                0 &amp; 7 Bonus Rules (Host Toggle ON/OFF)
              </h4>
              <ul className="text-xs text-slate-300 leading-relaxed space-y-1">
                <li>
                  <strong className="text-[#F59E0B]">When ON in the lobby:</strong> Playing{' '}
                  <strong className="text-white">0</strong> passes everyone&apos;s cards to the next
                  player; playing <strong className="text-white">7</strong> lets you swap your
                  entire hand with any opponent you pick!
                </li>
                <li>
                  <strong className="text-slate-200">When OFF:</strong>{' '}
                  <code className="font-mono text-white">0</code> and{' '}
                  <code className="font-mono text-white">7</code> act like regular number cards.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </aside>
  );
};
