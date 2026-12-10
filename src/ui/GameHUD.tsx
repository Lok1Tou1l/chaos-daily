import {
  Check,
  Clock,
  Pause,
  RotateCcw,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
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
        const isLoki = pid === 'loki';

        return (
          <div
            key={pid}
            style={{
              left: `${p.screenX}px`,
              top: `${p.screenY}px`,
              transform: 'translate(-50%, -100%)',
            }}
            className={`game-keycap absolute flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-extrabold ${
              p.isCoop
                ? 'bg-[#fef3c7] text-[#171326]'
                : 'bg-[#fff8eb] text-[#171326]'
            }`}
          >
            <span
              className={`rounded-md border-2 border-[#171326] px-1.5 py-0.5 font-display text-[10px] font-bold uppercase ${
                isLoki ? 'bg-[#fbbf24] text-[#171326]' : 'bg-[#f472b6] text-[#171326]'
              }`}
            >
              {p.actionKey}
            </span>
            {p.isCoop && <Users className="h-3.5 w-3.5 shrink-0 text-amber-700" />}
            <span className="whitespace-nowrap">{p.text}</span>
          </div>
        );
      })}

      {/* Top Perimeter Bar */}
      <div className="flex items-start justify-between p-4 md:p-5">
        {/* Top-Left Overcooked Order-Ticket Stack */}
        <div className="game-ticket w-72 overflow-hidden rounded-2xl bg-[#fff8eb] text-[#171326]">
          <div className="flex items-center justify-between border-b-2 border-[#171326] bg-[#241e3d] px-3 py-2 text-white">
            <span className="font-display text-xs font-bold tracking-wider text-[#fbbf24] uppercase">
              {hud.episodeTitle}
            </span>
            <span className="rounded-md border border-white/25 bg-[#362e59] px-2 py-0.5 text-[10px] font-extrabold text-[#f9a8d4]">
              {hud.roomName}
            </span>
          </div>

          <div className="space-y-1.5 p-2.5">
            {hud.objectives.map((obj, index) => (
              <div
                key={obj.id}
                className={`rounded-xl px-2.5 py-1.5 text-xs transition-colors ${
                  obj.completed
                    ? 'bg-emerald-100/90 text-emerald-900'
                    : obj.active
                      ? 'border-2 border-[#171326] bg-[#fef3c7] text-[#171326] shadow-[0_2px_0_#171326]'
                      : 'bg-[#f3ead8]/70 text-slate-500'
                }`}
              >
                <div className="flex items-center gap-2 font-extrabold">
                  {obj.completed ? (
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-md border border-[#171326] bg-emerald-500 text-white">
                      <Check className="h-3 w-3 stroke-[3]" />
                    </span>
                  ) : (
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-md border border-[#171326] font-display text-[10px] font-bold ${
                        obj.active
                          ? 'bg-[#fbbf24] text-[#171326]'
                          : 'bg-white text-slate-500'
                      }`}
                    >
                      {index + 1}
                    </span>
                  )}
                  <span className={obj.completed ? 'line-through decoration-2' : ''}>
                    {obj.title}
                  </span>
                </div>
                {obj.active && (
                  <p className="mt-1 pl-6 text-[11px] leading-snug font-bold text-slate-700">
                    {obj.detail}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Top-Right Overcooked Kitchen Timer & Tactile Actions */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="game-ticket flex items-center gap-2 rounded-2xl bg-[#fff8eb] px-3.5 py-2 text-[#171326]">
            <Clock className="h-4 w-4 text-pink-600" />
            <span className="font-display text-base font-bold tabular-nums">
              {formatTime(hud.stats.elapsedSeconds)}
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
            title="Mute / Unmute"
            className="game-btn flex h-10 w-10 items-center justify-center rounded-2xl bg-[#fff8eb] text-[#171326] hover:bg-[#fde68a]"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onRestart}
            title="Restart Room (Shift+R)"
            className="game-btn flex h-10 items-center gap-1.5 rounded-2xl bg-[#fff8eb] px-3.5 text-xs font-extrabold text-[#171326] hover:bg-[#fce7f3]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={onPause}
            aria-label="Pause Game"
            title="Pause (Esc)"
            className="game-btn flex h-10 w-10 items-center justify-center rounded-2xl bg-[#fbbf24] text-[#171326] hover:bg-[#fcd34d]"
          >
            <Pause className="h-4 w-4 fill-current" />
          </button>
        </div>
      </div>

      {/* Optional F3 Debug Overlay */}
      {hud.debugEnabled && hud.debugInfo && (
        <div className="game-ticket absolute top-20 right-4 rounded-2xl bg-[#241e3d] px-3 py-2 font-mono text-[11px] text-amber-200">
          <div>
            FPS: {hud.debugInfo.fps} | Bodies: {hud.debugInfo.bodyCount}
          </div>
          <div>Zone: {hud.debugInfo.cameraZone}</div>
          <div>Loki: ({hud.debugInfo.lokiPos})</div>
          <div>Manar: ({hud.debugInfo.manarPos})</div>
        </div>
      )}

      {/* Bottom Perimeter: Comic Banter + Player Held-Item Plates */}
      <div className="absolute inset-x-0 bottom-4 flex flex-col items-center gap-2.5 px-4">
        {hud.dialogue && (
          <div className="game-ticket max-w-xl rounded-2xl bg-[#fff8eb] px-4 py-2.5 text-center text-[#171326]">
            <span
              className={`mr-2 inline-block rounded-lg border-2 border-[#171326] px-2 py-0.5 font-display text-xs font-bold uppercase ${
                hud.dialogue.speaker === 'Loki'
                  ? 'bg-[#fbbf24] text-[#171326]'
                  : 'bg-[#f472b6] text-[#171326]'
              }`}
            >
              {hud.dialogue.speaker}
            </span>
            <span className="text-sm font-extrabold text-[#171326]">
              {hud.dialogue.text}
            </span>
          </div>
        )}

        <div className="game-ticket flex flex-wrap items-center justify-center gap-3 rounded-2xl bg-[#241e3d] px-3.5 py-2 text-xs font-extrabold text-white">
          <div className="flex items-center gap-2">
            <span className="rounded-md border-2 border-[#171326] bg-[#fbbf24] px-2 py-0.5 font-display text-[11px] font-bold text-[#171326]">
              Loki
            </span>
            <span className={hud.lokiHeldItem ? 'text-[#fef3c7]' : 'text-slate-300'}>
              {hud.lokiHeldItem ?? 'Hands Free'}
            </span>
          </div>
          <span className="text-white/25">|</span>
          <div className="flex items-center gap-2">
            <span className="rounded-md border-2 border-[#171326] bg-[#f472b6] px-2 py-0.5 font-display text-[11px] font-bold text-[#171326]">
              Manar
            </span>
            <span className={hud.manarHeldItem ? 'text-[#fce7f3]' : 'text-slate-300'}>
              {hud.manarHeldItem ?? 'Hands Free'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
