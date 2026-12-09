import { CheckCircle2, Circle, Pause, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { HudSnapshot } from '../core/types';

interface GameHUDProps {
  hud: HudSnapshot;
  muted: boolean;
  onPause: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
}

export function GameHUD({
  hud,
  muted,
  onPause,
  onRestart,
  onToggleMute,
}: GameHUDProps) {
  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {/* Floating World Interaction Prompts */}
      {(['loki', 'manar'] as const).map((pid) => {
        const p = hud.prompts[pid];
        if (!p.visible) return null;
        return (
          <div
            key={pid}
            style={{
              left: `${p.screenX}px`,
              top: `${p.screenY}px`,
              transform: 'translate(-50%, -100%)',
            }}
            className={`absolute flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold shadow-lg ${
              p.isCoop
                ? 'border-amber-400 bg-[#1f1910]/95 text-amber-200'
                : 'border-white/25 bg-[#161822]/95 text-white'
            }`}
          >
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
                pid === 'loki' ? 'bg-amber-400 text-slate-950' : 'bg-sky-400 text-slate-950'
              }`}
            >
              {p.actionKey}
            </span>
            <span className="whitespace-nowrap">{p.text}</span>
          </div>
        );
      })}

      {/* Top Perimeter Bar */}
      <div className="flex items-start justify-between p-4">
        {/* Top-Left Compact Objectives */}
        <div className="w-72 rounded-xl border border-white/15 bg-[#161822]/90 p-3 shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-display text-xs font-bold tracking-wider text-amber-300 uppercase">
              Breakfast Disaster
            </span>
            <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-300">
              {hud.roomName}
            </span>
          </div>
          <div className="space-y-1.5">
            {hud.objectives.map((obj) => (
              <div
                key={obj.id}
                className={`rounded-lg px-2 py-1.5 text-xs ${
                  obj.completed
                    ? 'bg-emerald-500/10 text-emerald-300'
                    : obj.active
                      ? 'border border-amber-400/35 bg-amber-400/10 text-white'
                      : 'text-slate-400'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold">
                  {obj.completed ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                  )}
                  <span>{obj.title}</span>
                </div>
                {obj.active && (
                  <p className="mt-1 pl-5 text-[11px] leading-snug text-slate-300">
                    {obj.detail}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Top-Right Status & Actions */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="rounded-xl border border-white/15 bg-[#161822]/90 px-3.5 py-2 text-sm font-extrabold text-white tabular-nums shadow">
            {formatTime(hud.stats.elapsedSeconds)}
          </div>
          <button
            type="button"
            onClick={onToggleMute}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#161822]/90 text-slate-200 hover:border-amber-400/50 hover:text-amber-300"
            title="Mute / Unmute"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-[#161822]/90 px-3 text-xs font-bold text-slate-200 hover:border-amber-400/50 hover:text-amber-300"
            title="Restart Room (Shift+R)"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={onPause}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#161822]/90 text-slate-200 hover:border-amber-400/50 hover:text-amber-300"
            title="Pause (Esc)"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Optional F3 Debug Overlay */}
      {hud.debugEnabled && hud.debugInfo && (
        <div className="absolute right-4 top-16 rounded-xl border border-sky-400/40 bg-[#0f131f]/92 px-3 py-2 font-mono text-[11px] text-sky-200">
          <div>FPS: {hud.debugInfo.fps} | Bodies: {hud.debugInfo.bodyCount}</div>
          <div>Zone: {hud.debugInfo.cameraZone}</div>
          <div>Loki: ({hud.debugInfo.lokiPos})</div>
          <div>Manar: ({hud.debugInfo.manarPos})</div>
        </div>
      )}

      {/* Bottom Perimeter: Dialogue Banter + Held-Item Strip */}
      <div className="absolute inset-x-0 bottom-4 flex flex-col items-center gap-2 px-4">
        {hud.dialogue && (
          <div className="max-w-lg rounded-xl border border-amber-300/35 bg-[#161822]/95 px-4 py-2.5 text-center shadow-xl">
            <span
              className={`mr-2 text-xs font-extrabold uppercase tracking-wider ${
                hud.dialogue.speaker === 'Loki' ? 'text-amber-400' : 'text-sky-400'
              }`}
            >
              {hud.dialogue.speaker}:
            </span>
            <span className="text-sm font-semibold text-white">{hud.dialogue.text}</span>
          </div>
        )}

        <div className="flex items-center gap-3 rounded-xl border border-white/12 bg-[#161822]/90 px-4 py-1.5 text-xs font-bold shadow">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            <span className="text-amber-300">Loki:</span>
            <span className="text-slate-200">{hud.lokiHeldItem ?? 'Hands Free'}</span>
          </div>
          <span className="text-white/20">|</span>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
            <span className="text-sky-300">Manar:</span>
            <span className="text-slate-200">{hud.manarHeldItem ?? 'Hands Free'}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
