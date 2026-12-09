import { AlertTriangle, Play, RotateCcw, Settings2, Trophy } from 'lucide-react';
import type { ChaosStats } from '../core/types';

interface PauseMenuProps {
  disconnectedWarning: string | null;
  onResume: () => void;
  onRestart: () => void;
  onOpenSetup: () => void;
  onQuitToTitle: () => void;
}

export function PauseMenu({
  disconnectedWarning,
  onResume,
  onRestart,
  onOpenSetup,
  onQuitToTitle,
}: PauseMenuProps) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0f111a]/80 p-4">
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#161822] p-6 shadow-2xl">
        <h2 className="font-display mb-1 text-2xl font-bold text-white">Kitchen Paused</h2>
        <p className="mb-4 text-xs text-slate-400">Take a breather before something catches fire.</p>

        {disconnectedWarning && (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-400/50 bg-amber-500/15 p-3 text-xs text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>{disconnectedWarning}</span>
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="flex items-center justify-center gap-2 rounded-xl bg-amber-400 py-3 text-sm font-extrabold text-slate-950 hover:bg-amber-300"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Resume Episode</span>
          </button>
          <button
            type="button"
            onClick={onOpenSetup}
            className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-slate-800 py-2.5 text-sm font-bold text-slate-200 hover:bg-slate-700"
          >
            <Settings2 className="h-4 w-4 text-sky-400" />
            <span>Change Controllers / Devices</span>
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-slate-800 py-2.5 text-sm font-bold text-slate-200 hover:bg-slate-700"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Restart Kitchen</span>
          </button>
          <button
            type="button"
            onClick={onQuitToTitle}
            className="rounded-xl border border-white/10 py-2 text-xs font-bold text-slate-400 hover:text-white"
          >
            Back to Title Screen
          </button>
        </div>
      </div>
    </div>
  );
}

interface VictoryModalProps {
  stats: ChaosStats;
  onReplay: () => void;
  onQuitToTitle: () => void;
}

export function VictoryModal({ stats, onReplay, onQuitToTitle }: VictoryModalProps) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0f111a]/82 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-amber-400/40 bg-[#161822] p-6 text-center shadow-2xl">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
          <Trophy className="h-7 w-7" />
        </div>
        <h2 className="font-display text-3xl font-bold text-white">Breakfast Survived!</h2>
        <p className="mt-1 text-sm text-slate-300">
          Loki &amp; Manar actually got food onto the table without calling the fire department.
        </p>

        <div className="my-5 grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-white/10 bg-black/25 p-3">
            <div className="text-[11px] font-bold uppercase text-slate-400">Time</div>
            <div className="font-display text-2xl font-bold text-amber-300 tabular-nums">
              {stats.elapsedSeconds.toFixed(1)}s
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/25 p-3">
            <div className="text-[11px] font-bold uppercase text-slate-400">Co-op Assists</div>
            <div className="font-display text-2xl font-bold text-sky-300 tabular-nums">
              {stats.coopActionsCompleted}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/25 p-3">
            <div className="text-[11px] font-bold uppercase text-slate-400">Props Thrown</div>
            <div className="font-display text-2xl font-bold text-rose-300 tabular-nums">
              {stats.throwsMade}
            </div>
          </div>
        </div>

        {stats.bestTimeSeconds !== null && (
          <div className="mb-5 text-xs font-bold text-emerald-300 tabular-nums">
            Apartment Best Record: {stats.bestTimeSeconds.toFixed(1)}s
          </div>
        )}

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onReplay}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 py-3 text-sm font-extrabold text-slate-950 hover:bg-amber-300"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Replay Breakfast</span>
          </button>
          <button
            type="button"
            onClick={onQuitToTitle}
            className="rounded-xl border border-white/15 bg-slate-800 px-5 py-3 text-sm font-bold text-slate-200 hover:bg-slate-700"
          >
            Title
          </button>
        </div>
      </div>
    </div>
  );
}
