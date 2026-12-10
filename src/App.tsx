import { useEffect, useRef, useState } from 'react';
import { Game } from './core/Game';
import type { RoomPlayerId } from './core/roomProtocol';
import type { DeviceAssignment, HudSnapshot, InputDeviceType, PlayerId } from './core/types';
import { GameHUD } from './ui/GameHUD';
import { PauseMenu, VictoryModal } from './ui/GameModals';
import { PhoneControllerView } from './ui/PhoneControllerView';
import { PlayerJoinModal } from './ui/PlayerJoinModal';
import { TitleScreen } from './ui/TitleScreen';

function getInitialPhoneParams(): {
  isPhoneMode: boolean;
  joinCode: string;
  preferredPlayer?: RoomPlayerId;
} {
  if (typeof window === 'undefined') {
    return { isPhoneMode: false, joinCode: '' };
  }
  const params = new URLSearchParams(window.location.search);
  const joinParam = (params.get('join') ?? '').trim().toUpperCase();
  const controllerParam = params.get('controller');
  const playerParam = params.get('player');
  const preferredPlayer: RoomPlayerId | undefined =
    playerParam === 'loki' || playerParam === 'manar' ? playerParam : undefined;

  return {
    isPhoneMode: Boolean(joinParam) || controllerParam === '1',
    joinCode: joinParam,
    preferredPlayer,
  };
}

export default function App() {
  const initialParams = useRef(getInitialPhoneParams());
  const [phoneControllerMode, setPhoneControllerMode] = useState(
    initialParams.current.isPhoneMode,
  );

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Game | null>(null);

  const [loading, setLoading] = useState(!initialParams.current.isPhoneMode);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [assignment, setAssignment] = useState<DeviceAssignment>({
    loki: 'keyboard_wasd',
    manar: 'keyboard_arrows',
  });
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    if (phoneControllerMode) {
      setLoading(false);
      return;
    }

    let mounted = true;
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    setLoading(true);
    setLoadError(null);

    Game.create(mountEl, (snapshot) => {
      if (mounted) {
        setHud(snapshot);
        const g = gameRef.current;
        if (g) {
          setAssignment(g.getDeviceAssignment());
        }
      }
    })
      .then((game) => {
        if (!mounted) {
          game.dispose();
          return;
        }
        gameRef.current = game;
        setAssignment(game.getDeviceAssignment());
        setMuted(game.isMuted());
        setLoading(false);
      })
      .catch((err) => {
        if (mounted) {
          setLoadError(err instanceof Error ? err.message : 'Failed to initialize 3D engine');
          setLoading(false);
        }
      });

    return () => {
      mounted = false;
      gameRef.current?.dispose();
      gameRef.current = null;
    };
  }, [phoneControllerMode]);

  // Enter key on Title screen starts immediately
  useEffect(() => {
    if (phoneControllerMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' && hud?.phase === 'title') {
        gameRef.current?.startEpisode();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud?.phase, phoneControllerMode]);

  const handleAssign = (playerId: PlayerId, device: InputDeviceType) => {
    const g = gameRef.current;
    if (!g) return;
    g.assignDevice(playerId, device);
    setAssignment(g.getDeviceAssignment());
  };

  const handleToggleMute = () => {
    const g = gameRef.current;
    if (!g) return;
    setMuted(g.toggleMute());
  };

  if (phoneControllerMode) {
    return (
      <PhoneControllerView
        initialCode={initialParams.current.joinCode}
        initialPlayer={initialParams.current.preferredPlayer}
        onExitToGame={() => {
          if (window.location.search) {
            window.history.replaceState({}, '', window.location.pathname);
          }
          setPhoneControllerMode(false);
        }}
      />
    );
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#171326]">
      {/* Isolated WebGL Canvas Container */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {loading && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#171326] p-6 text-white">
          <div className="game-panel rounded-3xl bg-[#241e3d] px-8 py-6 text-center">
            <div className="font-display text-2xl font-bold text-[#fbbf24]">
              Setting Up Loki &amp; Manar...
            </div>
            <p className="mt-1.5 text-xs font-bold text-[#f9a8d4]">
              Warming up the kitchen stove and mini-shop register
            </p>
            <button
              type="button"
              onClick={() => setPhoneControllerMode(true)}
              className="game-btn mt-4 rounded-2xl bg-[#fff8eb] px-4 py-2 text-xs font-extrabold text-[#171326] hover:bg-[#fde68a]"
            >
              Joining on a Phone? Open Wireless Controller
            </button>
          </div>
        </div>
      )}

      {loadError && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#171326] p-6 text-center text-white">
          <div className="game-panel max-w-md rounded-3xl bg-[#241e3d] p-6">
            <h2 className="font-display text-xl font-bold text-[#f472b6]">
              Browser Support Notice
            </h2>
            <p className="mt-2 text-sm font-semibold text-slate-200">{loadError}</p>
            <button
              type="button"
              onClick={() => setPhoneControllerMode(true)}
              className="game-btn mt-4 rounded-2xl bg-[#fbbf24] px-4 py-2.5 font-display text-sm font-bold text-[#171326]"
            >
              Open Phone Controller Mode Instead
            </button>
          </div>
        </div>
      )}

      {!loading && hud && (
        <>
          {hud.phase === 'title' && (
            <TitleScreen
              episodeId={hud.episodeId}
              bestTimeSeconds={hud.stats.bestTimeSeconds}
              muted={muted}
              connectedGamepads={hud.connectedGamepads}
              roomCode={hud.roomCode}
              phoneConnected={hud.phoneConnected}
              onSelectEpisode={(id) => gameRef.current?.selectEpisode(id)}
              onQuickStart={() => gameRef.current?.startEpisode()}
              onOpenJoin={() => gameRef.current?.setPhase('join')}
              onOpenPhoneMode={() => setPhoneControllerMode(true)}
              onToggleMute={handleToggleMute}
            />
          )}

          {hud.phase === 'join' && (
            <PlayerJoinModal
              assignment={assignment}
              connectedGamepads={hud.connectedGamepads}
              roomCode={hud.roomCode}
              phoneConnected={hud.phoneConnected}
              onAssign={handleAssign}
              onStart={() => gameRef.current?.startEpisode()}
              onBack={() => gameRef.current?.setPhase('title')}
            />
          )}

          {hud.phase === 'playing' && (
            <GameHUD
              hud={hud}
              muted={muted}
              onPause={() => gameRef.current?.setPhase('paused')}
              onRestart={() => gameRef.current?.restartEpisode()}
              onToggleMute={handleToggleMute}
            />
          )}

          {hud.phase === 'paused' && (
            <PauseMenu
              episodeId={hud.episodeId}
              disconnectedWarning={hud.disconnectedWarning}
              onResume={() => gameRef.current?.setPhase('playing')}
              onRestart={() => gameRef.current?.restartEpisode()}
              onOpenSetup={() => gameRef.current?.setPhase('join')}
              onQuitToTitle={() => {
                gameRef.current?.restartEpisode();
                gameRef.current?.setPhase('title');
              }}
            />
          )}

          {hud.phase === 'victory' && (
            <VictoryModal
              episodeId={hud.episodeId}
              stats={hud.stats}
              onReplay={() => gameRef.current?.restartEpisode()}
              onSwitchEpisode={() => {
                const next = hud.episodeId === 'breakfast' ? 'minishop' : 'breakfast';
                gameRef.current?.selectEpisode(next);
                gameRef.current?.startEpisode();
              }}
              onQuitToTitle={() => {
                gameRef.current?.restartEpisode();
                gameRef.current?.setPhase('title');
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
