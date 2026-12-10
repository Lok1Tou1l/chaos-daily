import {
  AlertTriangle,
  Play,
  RotateCcw,
  Settings2,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { ChaosStats, EpisodeId } from '../core/types';

interface PauseMenuProps {
  episodeId: EpisodeId;
  disconnectedWarning: string | null;
  onResume: () => void;
  onRestart: () => void;
  onOpenSetup: () => void;
  onQuitToTitle: () => void;
}

export function PauseMenu({
  episodeId,
  disconnectedWarning,
  onResume,
  onRestart,
  onOpenSetup,
  onQuitToTitle,
}: PauseMenuProps) {
  const isShop = episodeId === 'minishop';

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#120e20]/86 p-4">
      <div className="game-panel w-full max-w-md overflow-hidden rounded-3xl bg-[#241e3d] text-white">
        <div className="border-b-2 border-[#171326] bg-[#fff8eb] px-6 py-4 text-[#171326]">
          <div className="font-display text-[11px] font-bold tracking-wider text-pink-600 uppercase">
            {isShop ? 'Episode 02 · Store' : 'Episode 01 · Kitchen'}
          </div>
          <h2 className="font-display text-2xl font-bold">
            {isShop ? 'Mini-Shop Paused' : 'Kitchen Paused'}
          </h2>
          <p className="mt-0.5 text-xs font-bold text-slate-600">
            {isShop
              ? 'Catch your breath before the gelato melts.'
              : 'Take a breather before something catches fire.'}
          </p>
        </div>

        <div className="p-6">
          {disconnectedWarning && (
            <div className="game-ticket mb-4 flex items-start gap-2.5 rounded-2xl bg-[#fef3c7] p-3 text-xs font-extrabold text-[#171326]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>{disconnectedWarning}</span>
            </div>
          )}

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="game-btn flex items-center justify-center gap-2 rounded-2xl bg-[#fbbf24] py-3 font-display text-base font-bold text-[#171326] hover:bg-[#fcd34d]"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Resume Episode</span>
            </button>
            <button
              type="button"
              onClick={onOpenSetup}
              className="game-btn flex items-center justify-center gap-2 rounded-2xl bg-[#fff8eb] py-2.5 text-sm font-extrabold text-[#171326] hover:bg-[#fce7f3]"
            >
              <Settings2 className="h-4 w-4 text-pink-600" />
              <span>Change Controllers / Devices</span>
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="game-btn flex items-center justify-center gap-2 rounded-2xl bg-[#312952] py-2.5 text-sm font-extrabold text-white hover:bg-[#3d3366]"
            >
              <RotateCcw className="h-4 w-4 text-[#fbbf24]" />
              <span>{isShop ? 'Restart Mini-Shop' : 'Restart Kitchen'}</span>
            </button>
            <button
              type="button"
              onClick={onQuitToTitle}
              className="game-btn mt-1 rounded-2xl bg-[#1a152e] py-2.5 text-xs font-extrabold text-slate-300 hover:bg-[#2a2247] hover:text-white"
            >
              Back to Title Screen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface VictoryModalProps {
  episodeId: EpisodeId;
  stats: ChaosStats;
  onReplay: () => void;
  onSwitchEpisode: () => void;
  onQuitToTitle: () => void;
}

export function VictoryModal({
  episodeId,
  stats,
  onReplay,
  onSwitchEpisode,
  onQuitToTitle,
}: VictoryModalProps) {
  const isShop = episodeId === 'minishop';

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#120e20]/88 p-4">
      <div className="game-panel w-full max-w-lg overflow-hidden rounded-3xl bg-[#241e3d] text-center text-white">
        {/* Sunny Header Crest */}
        <div className="border-b-2 border-[#171326] bg-[#fbbf24] px-6 py-5 text-[#171326]">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#171326] bg-[#fff8eb] text-[#171326]">
            <Trophy className="h-6 w-6 text-amber-500" />
          </div>
          <div className="font-display text-xs font-bold tracking-wider uppercase">
            Order Served!
          </div>
          <h2 className="font-display text-3xl font-bold">
            {isShop ? 'Checkout Complete!' : 'Breakfast Survived!'}
          </h2>
          <p className="mt-1 text-xs font-extrabold text-[#171326]/80">
            {isShop
              ? 'Loki & Manar scanned the groceries without flipping the shopping cart.'
              : 'Loki & Manar got food onto the table without calling the fire department.'}
          </p>
        </div>

        <div className="p-6">
          <div className="mb-4 grid grid-cols-3 gap-3">
            <div className="game-ticket rounded-2xl bg-[#fff8eb] p-3 text-[#171326]">
              <div className="text-[11px] font-extrabold tracking-wide text-slate-600 uppercase">
                Time
              </div>
              <div className="font-display text-2xl font-bold text-amber-600 tabular-nums">
                {stats.elapsedSeconds.toFixed(1)}s
              </div>
            </div>
            <div className="game-ticket rounded-2xl bg-[#fff8eb] p-3 text-[#171326]">
              <div className="text-[11px] font-extrabold tracking-wide text-slate-600 uppercase">
                Co-op Assists
              </div>
              <div className="font-display text-2xl font-bold text-pink-600 tabular-nums">
                {stats.coopActionsCompleted}
              </div>
            </div>
            <div className="game-ticket rounded-2xl bg-[#fff8eb] p-3 text-[#171326]">
              <div className="text-[11px] font-extrabold tracking-wide text-slate-600 uppercase">
                Props Thrown
              </div>
              <div className="font-display text-2xl font-bold text-indigo-600 tabular-nums">
                {stats.throwsMade}
              </div>
            </div>
          </div>

          {stats.bestTimeSeconds !== null && (
            <div className="mb-5 inline-flex items-center gap-1.5 rounded-xl border-2 border-[#171326] bg-[#312952] px-3.5 py-1.5 text-xs font-extrabold text-emerald-300 tabular-nums">
              <Sparkles className="h-3.5 w-3.5 text-[#fbbf24]" />
              <span>
                {isShop ? 'Mini-Shop Best Record:' : 'Apartment Best Record:'}{' '}
                {stats.bestTimeSeconds.toFixed(1)}s
              </span>
            </div>
          )}

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onReplay}
              className="game-btn flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#fbbf24] px-4 py-3 font-display text-sm font-bold text-[#171326] hover:bg-[#fcd34d]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{isShop ? 'Replay Shop' : 'Replay Breakfast'}</span>
            </button>
            <button
              type="button"
              onClick={onSwitchEpisode}
              className="game-btn flex-1 rounded-2xl bg-[#f472b6] px-4 py-3 font-display text-sm font-bold text-[#171326] hover:bg-[#f9a8d4]"
            >
              {isShop ? 'Play Ep 1: Breakfast' : 'Play Ep 2: Mini-Shop'}
            </button>
            <button
              type="button"
              onClick={onQuitToTitle}
              className="game-btn rounded-2xl bg-[#fff8eb] px-5 py-3 font-display text-sm font-bold text-[#171326] hover:bg-[#fde68a]"
            >
              Title
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
