import { ArrowLeft, Crown, Gamepad2, Keyboard, Play, Sparkles } from 'lucide-react';
import type { DeviceAssignment, InputDeviceType, PlayerId } from '../core/types';
import { getActionKeyHints, getDeviceLabel } from '../input/InputMapping';

interface PlayerJoinModalProps {
  assignment: DeviceAssignment;
  connectedGamepads: number[];
  onAssign: (playerId: PlayerId, device: InputDeviceType) => void;
  onStart: () => void;
  onBack: () => void;
}

const ALL_DEVICES: InputDeviceType[] = [
  'keyboard_wasd',
  'keyboard_arrows',
  'gamepad_0',
  'gamepad_1',
];

export function PlayerJoinModal({
  assignment,
  connectedGamepads,
  onAssign,
  onStart,
  onBack,
}: PlayerJoinModalProps) {
  const renderCard = (playerId: PlayerId) => {
    const isLoki = playerId === 'loki';
    const selected = assignment[playerId];
    const hints = getActionKeyHints(selected);

    return (
      <div className="game-ticket flex-1 overflow-hidden rounded-3xl bg-[#fff8eb] text-[#171326]">
        {/* Character Header Banner */}
        <div
          className={`flex items-center justify-between border-b-2 border-[#171326] px-4 py-3 ${
            isLoki ? 'bg-[#fbbf24]' : 'bg-[#f472b6]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#171326] bg-[#fff8eb] text-[#171326]">
              {isLoki ? <Crown className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
            </div>
            <div>
              <div className="text-[10px] font-extrabold tracking-wider uppercase opacity-80">
                {isLoki ? 'Player 1' : 'Player 2'}
              </div>
              <h3 className="font-display text-lg leading-tight font-bold">
                {isLoki ? 'Loki · Developer' : 'Manar · Dreamer'}
              </h3>
            </div>
          </div>
          <span className="rounded-lg border-2 border-[#171326] bg-[#fff8eb] px-2.5 py-1 text-[11px] font-extrabold text-[#171326]">
            {getDeviceLabel(selected)}
          </span>
        </div>

        <div className="p-4">
          {/* Device Selector Grid */}
          <div className="mb-3.5 grid grid-cols-2 gap-2">
            {ALL_DEVICES.map((dev) => {
              const isGamepad = dev.startsWith('gamepad_');
              const padIdx = dev === 'gamepad_0' ? 0 : 1;
              const padConnected = !isGamepad || connectedGamepads.includes(padIdx);
              const active = selected === dev;
              const takenByOther = assignment[isLoki ? 'manar' : 'loki'] === dev;

              return (
                <button
                  key={dev}
                  type="button"
                  disabled={isGamepad && !padConnected}
                  onClick={() => onAssign(playerId, dev)}
                  className={`game-btn flex items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-extrabold ${
                    active
                      ? isLoki
                        ? 'bg-[#fef3c7] text-[#171326]'
                        : 'bg-[#fce7f3] text-[#171326]'
                      : isGamepad && !padConnected
                        ? 'cursor-not-allowed border-slate-300 bg-slate-200/70 text-slate-400 shadow-none'
                        : 'bg-white text-[#171326] hover:bg-slate-100'
                  }`}
                >
                  {isGamepad ? (
                    <Gamepad2 className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <Keyboard className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span className="truncate">{getDeviceLabel(dev)}</span>
                  {takenByOther && (
                    <span className="ml-auto rounded bg-[#171326] px-1.5 py-0.5 text-[10px] font-bold text-white">
                      Swap
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Keycap Control Legend */}
          <div className="rounded-2xl border-2 border-[#171326]/15 bg-[#f3ead8] p-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center justify-between gap-1">
                <span className="font-bold text-slate-600">Move</span>
                <span className="game-keycap rounded-md bg-white px-2 py-0.5 font-extrabold text-[#171326]">
                  {hints.move}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span className="font-bold text-slate-600">Grab / Use</span>
                <span className="game-keycap rounded-md bg-white px-2 py-0.5 font-extrabold text-[#171326]">
                  {hints.interact}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span className="font-bold text-slate-600">Throw</span>
                <span className="game-keycap rounded-md bg-white px-2 py-0.5 font-extrabold text-[#171326]">
                  {hints.drop}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span className="font-bold text-slate-600">Hold / Co-op</span>
                <span className="game-keycap rounded-md bg-white px-2 py-0.5 font-extrabold text-[#171326]">
                  {hints.context}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#120e20]/88 p-4">
      <div className="game-panel w-full max-w-3xl rounded-3xl bg-[#241e3d] p-5 text-white md:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-display text-xs font-bold tracking-wider text-[#fbbf24] uppercase">
              Couch Co-op Setup
            </div>
            <h2 className="font-display text-2xl font-bold text-white md:text-3xl">
              Assign Players &amp; Controls
            </h2>
            <p className="mt-0.5 text-xs font-semibold text-slate-300">
              Pick keyboard layouts or press any button on a controller to connect it.
            </p>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="game-btn flex items-center gap-1.5 rounded-2xl bg-[#fff8eb] px-3.5 py-2 text-xs font-extrabold text-[#171326] hover:bg-[#fde68a]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>
        </div>

        <div className="mb-5 flex flex-col gap-4 md:flex-row">
          {renderCard('loki')}
          {renderCard('manar')}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-white/15 pt-4">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
            <Gamepad2 className="h-4 w-4 text-[#f472b6]" />
            <span>
              {connectedGamepads.length > 0
                ? `${connectedGamepads.length} Controller Detected`
                : 'No Gamepads Active Yet'}
            </span>
          </div>
          <button
            type="button"
            onClick={onStart}
            className="game-btn flex items-center gap-2 rounded-2xl bg-[#fbbf24] px-6 py-3 font-display text-base font-bold text-[#171326] hover:bg-[#fcd34d]"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Jump In!</span>
          </button>
        </div>
      </div>
    </div>
  );
}
