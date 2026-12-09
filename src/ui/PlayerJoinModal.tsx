import { ArrowLeft, Gamepad2, Keyboard, Play } from 'lucide-react';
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
  const renderCard = (playerId: PlayerId, title: string, accentClass: string, badgeColor: string) => {
    const selected = assignment[playerId];
    const hints = getActionKeyHints(selected);

    return (
      <div className={`flex-1 rounded-2xl border ${accentClass} bg-[#1a1d2b] p-5`}>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <span className={`text-xs font-extrabold uppercase tracking-wider ${badgeColor}`}>
              {playerId === 'loki' ? 'Player 1' : 'Player 2'}
            </span>
            <h3 className="font-display text-2xl font-bold text-white">{title}</h3>
          </div>
          <div className="rounded-lg bg-black/30 px-2.5 py-1 text-xs font-bold text-slate-300">
            {getDeviceLabel(selected)}
          </div>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-2">
          {ALL_DEVICES.map((dev) => {
            const isGamepad = dev.startsWith('gamepad_');
            const padIdx = dev === 'gamepad_0' ? 0 : 1;
            const padConnected = !isGamepad || connectedGamepads.includes(padIdx);
            const active = selected === dev;
            const takenByOther = assignment[playerId === 'loki' ? 'manar' : 'loki'] === dev;

            return (
              <button
                key={dev}
                type="button"
                disabled={isGamepad && !padConnected}
                onClick={() => onAssign(playerId, dev)}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition-colors ${
                  active
                    ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                    : isGamepad && !padConnected
                      ? 'cursor-not-allowed border-white/5 bg-white/5 text-slate-600'
                      : 'border-white/10 bg-slate-900/60 text-slate-300 hover:border-white/30'
                }`}
              >
                {isGamepad ? <Gamepad2 className="h-3.5 w-3.5 shrink-0" /> : <Keyboard className="h-3.5 w-3.5 shrink-0" />}
                <span className="truncate">{getDeviceLabel(dev)}</span>
                {takenByOther && (
                  <span className="ml-auto text-[10px] text-slate-400">Swap</span>
                )}
              </button>
            );
          })}
        </div>

        <div className="rounded-xl bg-black/25 p-3 text-xs text-slate-300">
          <div className="grid grid-cols-2 gap-y-1.5">
            <span>Move: <strong className="text-white">{hints.move}</strong></span>
            <span>Pick Up / Use: <strong className="text-white">{hints.interact}</strong></span>
            <span>Throw / Drop: <strong className="text-white">{hints.drop}</strong></span>
            <span>Hold / Co-op: <strong className="text-white">{hints.context}</strong></span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0f111a]/80 p-4">
      <div className="w-full max-w-3xl rounded-2xl border border-white/15 bg-[#161822] p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/image_88b702c0.png"
              alt="Loki and Manar"
              className="h-12 w-16 rounded-lg border border-white/20 object-cover"
            />
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Local Co-op Device Setup</h2>
              <p className="text-xs text-slate-400">
                Assign separate input devices for Loki and Manar. Press a button on a controller to wake it up.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>
        </div>

        <div className="mb-6 flex flex-col gap-4 md:flex-row">
          {renderCard('loki', 'Loki', 'border-amber-400/40', 'text-amber-400')}
          {renderCard('manar', 'Manar', 'border-sky-400/40', 'text-sky-400')}
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onStart}
            className="flex items-center gap-2 rounded-xl bg-amber-400 px-6 py-3 text-sm font-extrabold text-slate-950 shadow-lg hover:bg-amber-300"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Enter Apartment</span>
          </button>
        </div>
      </div>
    </div>
  );
}
