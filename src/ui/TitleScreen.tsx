import { useState } from 'react';
import {
  Check,
  Crown,
  Gamepad2,
  Play,
  QrCode,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Trophy,
  UtensilsCrossed,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { EpisodeId, PlayerId } from '../core/types';

interface TitleScreenProps {
  episodeId: EpisodeId;
  bestTimeSeconds: number | null;
  muted: boolean;
  connectedGamepads: number[];
  roomCode: string | null;
  phoneConnected: Record<PlayerId, boolean>;
  onSelectEpisode: (id: EpisodeId) => void;
  onQuickStart: () => void;
  onOpenJoin: () => void;
  onOpenPhoneMode: () => void;
  onToggleMute: () => void;
}

export function TitleScreen({
  episodeId,
  bestTimeSeconds,
  muted,
  connectedGamepads,
  roomCode,
  phoneConnected,
  onSelectEpisode,
  onQuickStart,
  onOpenJoin,
  onOpenPhoneMode,
  onToggleMute,
}: TitleScreenProps) {
  const [bgFailed, setBgFailed] = useState(false);
  const isShop = episodeId === 'minishop';
  const phoneCount = Number(phoneConnected.loki) + Number(phoneConnected.manar);

  return (
    <div className="pointer-events-auto absolute inset-0 z-20 flex flex-col justify-between overflow-hidden bg-[#1b162e]">
      {/* Full-bleed Illustrated Title Backdrop */}
      {!bgFailed && (
        <img
          src="/assets/aistudio/image_89e20900.png"
          alt="Loki and Manar sitting on the couch with their cat beneath the Loki and Manar logo"
          referrerPolicy="no-referrer"
          onError={() => setBgFailed(true)}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
        />
      )}

      {/* Subtle edge framing scrims — leaves the upper-center "Loki and Manar" logo, characters & cat cleanly visible */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#130f22]/65 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-60 bg-gradient-to-t from-[#120e20] via-[#120e20]/82 to-transparent" />

      {/* Top Corner Chrome (leaves center logo unobstructed) */}
      <div className="relative z-10 flex items-start justify-between p-4 md:px-7 md:pt-5">
        {/* Left Episode Ribbon */}
        <div className="game-ticket flex items-center gap-2.5 rounded-2xl bg-[#fff8eb] px-3.5 py-2 text-[#171326]">
          <span
            className={`rounded-lg border-2 border-[#171326] px-2 py-0.5 font-display text-[11px] font-bold tracking-wider uppercase ${
              isShop ? 'bg-[#f472b6] text-[#171326]' : 'bg-[#fbbf24] text-[#171326]'
            }`}
          >
            {isShop ? 'Episode 02' : 'Episode 01'}
          </span>
          <span className="font-display text-sm font-bold tracking-tight">
            {isShop ? 'Mini-Shop Mayhem' : 'Breakfast Disaster'}
          </span>
        </div>

        {/* Right Room Pill, Record & Audio Controls */}
        <div className="flex items-center gap-2">
          {roomCode && (
            <button
              type="button"
              onClick={onOpenJoin}
              className="game-btn hidden items-center gap-1.5 rounded-2xl bg-[#fff8eb] px-3 py-2 text-xs font-extrabold text-[#171326] hover:bg-[#fce7f3] sm:flex tabular-nums"
              title="Open QR Code & Room Setup"
            >
              <QrCode className="h-3.5 w-3.5 text-pink-600" />
              <span>Room {roomCode}</span>
              {phoneCount > 0 && (
                <span className="rounded bg-emerald-400 px-1.5 py-0.5 text-[10px]">
                  {phoneCount} Phone
                </span>
              )}
            </button>
          )}
          {bestTimeSeconds !== null && (
            <div className="game-ticket flex items-center gap-2 rounded-2xl bg-[#fff8eb] px-3.5 py-2 text-xs font-extrabold text-[#171326] tabular-nums">
              <Trophy className="h-4 w-4 text-amber-500" />
              <span>Best {bestTimeSeconds.toFixed(1)}s</span>
            </div>
          )}
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
            title={muted ? 'Unmute Audio' : 'Mute Audio'}
            className="game-btn flex h-10 w-10 items-center justify-center rounded-2xl bg-[#fff8eb] text-[#171326] hover:bg-[#fde68a]"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Fallback header if image fails */}
      {bgFailed && (
        <div className="relative z-10 my-auto text-center">
          <h1 className="font-display text-5xl font-bold tracking-tight text-[#fbbf24] drop-shadow-[0_4px_0_#171326]">
            Loki <span className="text-white">&amp;</span>{' '}
            <span className="text-[#f472b6]">Manar</span>
          </h1>
          <p className="mt-1 font-display text-lg font-semibold text-white/90">
            Everyday Chaos · 2-Player Co-op
          </p>
        </div>
      )}

      {/* Bottom Overcooked-style Episode Selector & Action Dock */}
      <div className="relative z-10 mx-auto w-full max-w-5xl px-4 pb-4 md:px-6 md:pb-5">
        <div className="game-panel rounded-3xl bg-[#241e3d]/96 p-3.5 md:p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-stretch">
            {/* Episode Ticket Cards */}
            <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-2">
              {/* Episode 01 Card */}
              <button
                type="button"
                onClick={() => onSelectEpisode('breakfast')}
                className={`game-btn group relative flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left ${
                  episodeId === 'breakfast'
                    ? 'bg-[#fff8eb] text-[#171326]'
                    : 'bg-[#312952] text-slate-100 hover:bg-[#3a3161]'
                }`}
              >
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#171326] ${
                    episodeId === 'breakfast'
                      ? 'bg-[#fbbf24] text-[#171326]'
                      : 'bg-[#42386c] text-[#fbbf24]'
                  }`}
                >
                  <UtensilsCrossed className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`font-display text-[11px] font-bold tracking-wider uppercase ${
                        episodeId === 'breakfast' ? 'text-amber-700' : 'text-[#fbbf24]'
                      }`}
                    >
                      Ep 01 · Kitchen
                    </span>
                    {episodeId === 'breakfast' && (
                      <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                        Selected
                      </span>
                    )}
                  </div>
                  <div className="font-display truncate text-base font-bold">
                    Breakfast Disaster
                  </div>
                  <div
                    className={`truncate text-xs ${
                      episodeId === 'breakfast' ? 'text-slate-600' : 'text-slate-300'
                    }`}
                  >
                    Crack eggs, toast bread &amp; clear the hall
                  </div>
                </div>
              </button>

              {/* Episode 02 Card */}
              <button
                type="button"
                onClick={() => onSelectEpisode('minishop')}
                className={`game-btn group relative flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left ${
                  episodeId === 'minishop'
                    ? 'bg-[#fff8eb] text-[#171326]'
                    : 'bg-[#312952] text-slate-100 hover:bg-[#3a3161]'
                }`}
              >
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#171326] ${
                    episodeId === 'minishop'
                      ? 'bg-[#f472b6] text-[#171326]'
                      : 'bg-[#42386c] text-[#f472b6]'
                  }`}
                >
                  <ShoppingBasket className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`font-display text-[11px] font-bold tracking-wider uppercase ${
                        episodeId === 'minishop' ? 'text-pink-700' : 'text-[#f472b6]'
                      }`}
                    >
                      Ep 02 · Store
                    </span>
                    {episodeId === 'minishop' && (
                      <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                        Selected
                      </span>
                    )}
                  </div>
                  <div className="font-display truncate text-base font-bold">
                    Mini-Shop Mayhem
                  </div>
                  <div
                    className={`truncate text-xs ${
                      episodeId === 'minishop' ? 'text-slate-600' : 'text-slate-300'
                    }`}
                  >
                    Freezer heist, co-op pallet &amp; checkout dash
                  </div>
                </div>
              </button>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col gap-2.5 sm:flex-row lg:w-auto">
              <button
                type="button"
                onClick={onOpenJoin}
                className="game-btn flex items-center justify-center gap-2 rounded-2xl bg-[#fff8eb] px-4 py-3 font-display text-sm font-bold text-[#171326] hover:bg-[#fce7f3]"
              >
                <QrCode className="h-4 w-4 text-pink-600" />
                <span>QR &amp; Co-op</span>
                {phoneCount > 0 && (
                  <span className="rounded-md border border-[#171326] bg-emerald-400 px-1.5 py-0.5 text-[10px] font-extrabold">
                    {phoneCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={onQuickStart}
                className="game-btn flex min-w-[192px] items-center justify-center gap-2.5 rounded-2xl bg-[#fbbf24] px-6 py-3 font-display text-base font-bold text-[#171326] hover:bg-[#fcd34d]"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>{isShop ? 'Open Mini-Shop!' : 'Start Breakfast!'}</span>
              </button>
            </div>
          </div>

          {/* Slim Footer Key & Phone Controller Link Row */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/12 pt-2 text-[11px] font-bold text-slate-200">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1 text-[#fbbf24]">
                <Crown className="h-3.5 w-3.5" />
                Loki (P1): <span className="text-white">WASD · E Grab · Q Throw · Space Hold</span>
              </span>
              <span className="text-white/25">•</span>
              <span className="inline-flex items-center gap-1 text-[#f472b6]">
                <Sparkles className="h-3.5 w-3.5" />
                Manar (P2):{' '}
                <span className="text-white">
                  Phone / Pad / Arrows · Enter Grab · . Throw · R-Shift Hold
                </span>
              </span>
            </div>

            <div className="flex items-center gap-2.5 text-slate-300">
              <button
                type="button"
                onClick={onOpenPhoneMode}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-0.5 text-[11px] font-extrabold text-[#fbbf24] transition-colors hover:bg-white/20"
              >
                <Smartphone className="h-3 w-3" />
                <span>Use This Device as Phone Pad</span>
              </button>
              <span className="text-white/25">•</span>
              <span className="inline-flex items-center gap-1">
                <Gamepad2 className="h-3.5 w-3.5 text-[#f472b6]" />
                {connectedGamepads.length > 0
                  ? `${connectedGamepads.length} Pad`
                  : 'Enter to Play'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
