import { useEffect, useRef, useState } from 'react';
import { Game } from './core/Game';
import type { DeviceAssignment, HudSnapshot, InputDeviceType, PlayerId } from './core/types';
import { GameHUD } from './ui/GameHUD';
import { PauseMenu, VictoryModal } from './ui/GameModals';
import { PlayerJoinModal } from './ui/PlayerJoinModal';
import { TitleScreen } from './ui/TitleScreen';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Game | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [assignment, setAssignment] = useState<DeviceAssignment>({
    loki: 'keyboard_wasd',
    manar: 'keyboard_arrows',
  });
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    let mounted = true;
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    Game.create(mountEl, (snapshot) => {
      if (mounted) setHud(snapshot);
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
  }, []);

  // Enter key on Title screen starts immediately
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' && hud?.phase === 'title') {
        gameRef.current?.startEpisode();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud?.phase]);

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
              onSelectEpisode={(id) => gameRef.current?.selectEpisode(id)}
              onQuickStart={() => gameRef.current?.startEpisode()}
              onOpenJoin={() => gameRef.current?.setPhase('join')}
              onToggleMute={handleToggleMute}
            />
          )}

          {hud.phase === 'join' && (
            <PlayerJoinModal
              assignment={assignment}
              connectedGamepads={hud.connectedGamepads}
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
