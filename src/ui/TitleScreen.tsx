import { Gamepad2, Play, Settings2, Volume2, VolumeX } from 'lucide-react';

interface TitleScreenProps {
  bestTimeSeconds: number | null;
  muted: boolean;
  connectedGamepads: number[];
  onQuickStart: () => void;
  onOpenJoin: () => void;
  onToggleMute: () => void;
}

export function TitleScreen({
  bestTimeSeconds,
  muted,
  connectedGamepads,
  onQuickStart,
  onOpenJoin,
  onToggleMute,
}: TitleScreenProps) {
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-6 md:p-10">
      {/* Top Bar */}
      <div className="flex items-start justify-between">
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-white/15 bg-[#161822]/90 px-4 py-2 text-xs font-bold tracking-wide text-amber-300 shadow-lg">
          <span>EPISODE 01</span>
          <span className="text-white/30">|</span>
          <span className="text-slate-200">BREAKFAST DISASTER</span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {bestTimeSeconds !== null && (
            <div className="rounded-xl border border-amber-400/30 bg-[#161822]/90 px-3.5 py-2 text-xs font-bold text-amber-200 tabular-nums">
              Best Time: {bestTimeSeconds.toFixed(1)}s
            </div>
          )}
          <button
            type="button"
            onClick={onToggleMute}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-[#161822]/90 text-slate-200 transition-colors hover:border-amber-400/50 hover:text-amber-300"
            title={muted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Left-aligned Title Lockup leaving center-right 3D world clearly visible */}
      <div className="my-auto max-w-md">
        <div className="pointer-events-auto rounded-2xl border border-white/15 bg-[#161822]/92 p-6 shadow-2xl">
          <div className="mb-4 flex items-center gap-4">
            <img
              src="/assets/aistudio/image_88b702c0.png"
              alt="Loki and Manar"
              className="h-20 w-28 rounded-xl border-2 border-amber-400/50 object-cover shadow-md"
            />
            <div className="flex-1">
              {/* Bespoke inline SVG Title Lockup */}
              <svg
                viewBox="0 0 280 96"
                className="h-auto w-full"
                aria-label="Loki and Manar: Everyday Chaos"
              >
                <defs>
                  <linearGradient id="lmGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#fbbf24" />
                    <stop offset="55%" stopColor="#fb7185" />
                    <stop offset="100%" stopColor="#38bdf8" />
                  </linearGradient>
                </defs>
                <text
                  x="2"
                  y="34"
                  fill="#ffffff"
                  fontFamily="Fredoka, Nunito, sans-serif"
                  fontWeight="700"
                  fontSize="31"
                  letterSpacing="0.5"
                >
                  LOKI &amp; MANAR
                </text>
                <rect x="2" y="45" width="268" height="36" rx="8" fill="url(#lmGrad)" />
                <text
                  x="136"
                  y="70"
                  textAnchor="middle"
                  fill="#141622"
                  fontFamily="Fredoka, Nunito, sans-serif"
                  fontWeight="700"
                  fontSize="21"
                  letterSpacing="1.6"
                >
                  EVERYDAY CHAOS
                </text>
              </svg>
            </div>
          </div>

          <p className="mb-5 text-sm leading-relaxed text-slate-300">
            Two people, one apartment, zero common sense. Team up locally to raid the spring-loaded pantry, cook breakfast, and haul it across the dining room.
          </p>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={onQuickStart}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition-transform hover:bg-amber-300 active:scale-[0.98]"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Start Breakfast</span>
            </button>
            <button
              type="button"
              onClick={onOpenJoin}
              className="flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-slate-800 px-4 py-3 text-sm font-bold text-slate-100 transition-colors hover:border-sky-400/60 hover:bg-slate-700"
            >
              <Settings2 className="h-4 w-4 text-sky-300" />
              <span>Player Setup</span>
            </button>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs text-slate-400">
            <span className="flex items-center gap-1.5">
              <Gamepad2 className="h-3.5 w-3.5 text-sky-400" />
              {connectedGamepads.length > 0
                ? `${connectedGamepads.length} Controller Ready`
                : 'Keyboard Co-op or Controller Ready'}
            </span>
            <span className="font-semibold text-amber-300">Press Enter to Play</span>
          </div>
        </div>
      </div>

      {/* Single flat control-hint line */}
      <div className="flex justify-center">
        <div className="rounded-xl border border-white/10 bg-[#161822]/90 px-4 py-2 text-xs font-semibold text-slate-300 shadow">
          P1 (Loki): WASD Move · E Pick Up · Q Throw · Space Hold &nbsp;|&nbsp; P2 (Manar): Controller or Arrows · Enter Pick Up · . Throw · R-Shift Hold
        </div>
      </div>
    </div>
  );
}
