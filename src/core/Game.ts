import * as THREE from 'three';
import { BreakfastEpisode } from '../episodes/breakfast/BreakfastEpisode';
import { MiniShopEpisode } from '../episodes/minishop/MiniShopEpisode';
import { AudioManager } from '../gameplay/AudioManager';
import { ParticleSystem } from '../gameplay/ParticleSystem';
import { getActionKeyHints } from '../input/InputMapping';
import { InputManager } from '../input/InputManager';
import { InteractionSystem } from '../interaction/InteractionSystem';
import { RoomHostClient } from '../network/RoomHostClient';
import { CarrySystem } from '../physics/CarrySystem';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { preloadCharacterModels } from '../players/CharacterFactory';
import { Player } from '../players/Player';
import { PlayerController } from '../players/PlayerController';
import { CameraManager } from '../rendering/CameraManager';
import { preloadKenneyAssets } from '../rendering/KenneyAssets';
import { setupApartmentLighting } from '../rendering/Lighting';
import { GameRenderer } from '../rendering/Renderer';
import { DebugOverlay } from './DebugOverlay';
import type { GameEpisode } from './Episode';
import { EventBus } from './EventBus';
import type {
  ChaosStats,
  DeviceAssignment,
  DialogueLine,
  EpisodeId,
  GamePhase,
  HudSnapshot,
  InputDeviceType,
  ObjectiveItem,
  PlayerId,
} from './types';

export class Game {
  readonly bus = new EventBus();
  readonly scene = new THREE.Scene();
  readonly gameRenderer: GameRenderer;
  readonly cameraMgr: CameraManager;
  readonly inputMgr: InputManager;
  readonly audioMgr: AudioManager;
  readonly physics: PhysicsWorld;
  readonly carrySystem: CarrySystem;
  readonly interactionSystem: InteractionSystem;
  readonly playerController: PlayerController;
  readonly particles: ParticleSystem;
  readonly debugOverlay: DebugOverlay;
  private roomClient: RoomHostClient;
  episode: GameEpisode;

  readonly loki: Player;
  readonly manar: Player;

  private activeEpisodeId: EpisodeId = 'breakfast';
  private phase: GamePhase = 'title';
  private frameId = 0;
  private lastTime = performance.now();
  private hudEmitAccum = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private tabHidden = false;
  private victoryDelayTimer = 0;

  private activeDialogue: DialogueLine | null = null;
  private dialogueTimer = 0;
  private disconnectedWarning: string | null = null;
  private roomCode: string | null = null;
  private phoneConnected: Record<PlayerId, boolean> = { loki: false, manar: false };
  private latestObjectives: ObjectiveItem[] = [];
  private contextPromptLoki: string | null = null;
  private contextPromptManar: string | null = null;
  private stats: ChaosStats = {
    elapsedSeconds: 0,
    throwsMade: 0,
    itemsDropped: 0,
    coopActionsCompleted: 0,
    kitchenMessCount: 0,
    bestTimeSeconds: null,
  };

  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private container: HTMLElement;

  private constructor(
    container: HTMLElement,
    physics: PhysicsWorld,
    onHudUpdate: (snapshot: HudSnapshot) => void,
  ) {
    this.container = container;
    this.physics = physics;
    this.onHudUpdate = onHudUpdate;

    const savedBest = localStorage.getItem('lm_best_time');
    if (savedBest && !Number.isNaN(Number(savedBest))) {
      this.stats.bestTimeSeconds = Number(savedBest);
    }

    this.gameRenderer = new GameRenderer(container, this.scene);
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.cameraMgr = new CameraManager(w / h);
    setupApartmentLighting(this.scene);

    this.inputMgr = new InputManager(this.bus);
    this.audioMgr = new AudioManager(this.bus);
    this.carrySystem = new CarrySystem(this.bus);
    this.interactionSystem = new InteractionSystem();
    this.playerController = new PlayerController(this.bus);
    this.particles = new ParticleSystem(this.scene);
    this.debugOverlay = new DebugOverlay(this.scene);

    this.loki = new Player(
      'loki',
      'Loki',
      new THREE.Vector3(-2.9, 0, -0.4),
      this.physics,
      this.scene,
    );
    this.manar = new Player(
      'manar',
      'Manar',
      new THREE.Vector3(-1.3, 0, -0.3),
      this.physics,
      this.scene,
    );

    this.carrySystem.registerCarrier('loki', this.loki);
    this.carrySystem.registerCarrier('manar', this.manar);

    this.episode = this.buildEpisode('breakfast');
    this.episode.setPlayersRef({ loki: this.loki, manar: this.manar });

    // Pre-warm shaders when running on GPU
    if (!this.gameRenderer.isSoftwareGl) {
      this.gameRenderer.renderer.compile(this.scene, this.cameraMgr.camera);
    }

    this.wireEvents();
    this.roomClient = new RoomHostClient({
      onRoomCreated: (code) => {
        this.roomCode = code;
        this.emitHudSnapshot();
      },
      onPhonesChanged: (connected) => {
        const prevLoki = this.phoneConnected.loki;
        const prevManar = this.phoneConnected.manar;
        this.phoneConnected = { ...connected };
        this.inputMgr.phone.setConnected('loki', connected.loki);
        this.inputMgr.phone.setConnected('manar', connected.manar);

        if (connected.loki && !prevLoki) {
          this.inputMgr.setDevice('loki', 'phone');
          this.disconnectedWarning = null;
          this.bus.emit('audio:sfx', { name: 'coop', volume: 0.75 });
        }
        if (connected.manar && !prevManar) {
          this.inputMgr.setDevice('manar', 'phone');
          this.disconnectedWarning = null;
          this.bus.emit('audio:sfx', { name: 'coop', volume: 0.75 });
        }

        const assign = this.inputMgr.getAssignment();
        if (
          (!connected.loki && prevLoki && assign.loki === 'phone') ||
          (!connected.manar && prevManar && assign.manar === 'phone')
        ) {
          const who = !connected.loki && prevLoki && assign.loki === 'phone' ? 'Loki' : 'Manar';
          this.disconnectedWarning = `${who}'s phone disconnected — re-scan the QR code or switch to Keyboard/Gamepad.`;
          if (this.phase === 'playing') {
            this.setPhase('paused');
          }
        }
        this.emitHudSnapshot();
      },
      onPhoneInput: (playerId, input) => {
        this.inputMgr.phone.applyRemoteInput(playerId, input);
      },
      onPhoneCommand: (_playerId, command) => {
        if (command === 'start' && (this.phase === 'title' || this.phase === 'join')) {
          this.startEpisode();
        } else if (command === 'pause' && this.phase === 'playing') {
          this.setPhase('paused');
        } else if (command === 'resume' && this.phase === 'paused') {
          this.setPhase('playing');
        }
      },
    });

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleGlobalKeys);
    document.addEventListener('visibilitychange', this.handleVisibility);

    this.emitHudSnapshot();
    this.startLoop();
  }

  private buildEpisode(id: EpisodeId): GameEpisode {
    const maxAniso = this.gameRenderer.renderer.capabilities.getMaxAnisotropy();
    if (id === 'minishop') {
      return new MiniShopEpisode(
        this.scene,
        this.physics,
        this.bus,
        this.carrySystem,
        this.interactionSystem,
        this.particles,
        maxAniso,
        this.cameraMgr,
      );
    }
    return new BreakfastEpisode(
      this.scene,
      this.physics,
      this.bus,
      this.carrySystem,
      this.interactionSystem,
      this.particles,
      maxAniso,
      this.cameraMgr,
    );
  }

  static async create(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
  ): Promise<Game> {
    const [physics] = await Promise.all([
      PhysicsWorld.create(),
      preloadCharacterModels(),
      preloadKenneyAssets(),
    ]);
    return new Game(container, physics, onHudUpdate);
  }

  private wireEvents(): void {
    this.bus.on('dialogue:show', (line) => {
      this.activeDialogue = line;
      this.dialogueTimer = line.duration;
      this.emitHudSnapshot();
    });

    this.bus.on('camera:shake', ({ intensity, duration }) => {
      this.cameraMgr.triggerShake(intensity, duration);
    });

    this.bus.on('player:reaction', ({ playerId, kind }) => {
      if (playerId === 'loki') this.loki.animator.triggerReaction(kind);
      else this.manar.animator.triggerReaction(kind);
    });

    this.bus.on('chaos:bump', ({ type }) => {
      if (type === 'throw') this.stats.throwsMade++;
      if (type === 'drop') this.stats.itemsDropped++;
      if (type === 'coop') this.stats.coopActionsCompleted++;
      if (type === 'mess') this.stats.kitchenMessCount++;
    });

    this.bus.on('gamepad:changed', ({ disconnectedIndex }) => {
      if (disconnectedIndex !== undefined) {
        const assign = this.inputMgr.getAssignment();
        if (
          assign.loki === `gamepad_${disconnectedIndex}` ||
          assign.manar === `gamepad_${disconnectedIndex}`
        ) {
          this.disconnectedWarning = `Controller ${disconnectedIndex + 1} disconnected — reconnect or switch to Keyboard in Pause/Join menu.`;
          if (this.phase === 'playing') {
            this.setPhase('paused');
          }
        }
      } else {
        this.disconnectedWarning = null;
      }
      this.emitHudSnapshot();
    });
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.cameraMgr.resize(w / h);
    this.gameRenderer.resize(w, h);
  };

  private handleGlobalKeys = (e: KeyboardEvent): void => {
    if (e.code === 'Escape') {
      if (this.phase === 'playing') {
        this.setPhase('paused');
      } else if (this.phase === 'paused') {
        this.setPhase('playing');
      }
    } else if (e.code === 'F3') {
      e.preventDefault();
      this.debugOverlay.toggle();
      this.emitHudSnapshot();
    } else if (e.code === 'KeyR' && this.phase === 'playing' && e.shiftKey) {
      this.restartEpisode();
    }
  };

  private handleVisibility = (): void => {
    this.tabHidden = document.hidden;
    if (!this.tabHidden) {
      this.lastTime = performance.now();
    }
  };

  setPhase(next: GamePhase): void {
    this.phase = next;
    this.cameraMgr.setTitleMode(next === 'title' || next === 'join');
    if (next === 'playing') {
      this.audioMgr.unlock();
      this.audioMgr.startBackgroundGroove();
      this.lastTime = performance.now();
    }
    this.emitHudSnapshot();
  }

  selectEpisode(id: EpisodeId): void {
    if (this.activeEpisodeId === id) return;
    this.activeEpisodeId = id;
    this.carrySystem.reset();
    this.episode.dispose();
    this.episode = this.buildEpisode(id);
    this.episode.setPlayersRef({ loki: this.loki, manar: this.manar });

    this.loki.spawnPos.copy(this.episode.spawnLoki);
    this.manar.spawnPos.copy(this.episode.spawnManar);
    this.loki.resetToSpawn();
    this.manar.resetToSpawn();
    this.cameraMgr.reset();
    this.victoryDelayTimer = 0;
    this.activeDialogue = null;
    this.contextPromptLoki = null;
    this.contextPromptManar = null;

    const savedBest = localStorage.getItem(`lm_best_time_${id}`) ?? (id === 'breakfast' ? localStorage.getItem('lm_best_time') : null);
    this.stats = {
      elapsedSeconds: 0,
      throwsMade: 0,
      itemsDropped: 0,
      coopActionsCompleted: 0,
      kitchenMessCount: 0,
      bestTimeSeconds: savedBest && !Number.isNaN(Number(savedBest)) ? Number(savedBest) : null,
    };

    if (!this.gameRenderer.isSoftwareGl) {
      this.gameRenderer.renderer.compile(this.scene, this.cameraMgr.camera);
    }
    this.emitHudSnapshot();
  }

  startEpisode(): void {
    this.audioMgr.unlock();
    this.audioMgr.startBackgroundGroove();
    this.disconnectedWarning = null;
    this.setPhase('playing');
    this.bus.emit('dialogue:show', {
      id: 'intro-1',
      speaker: 'Manar',
      text:
        this.activeEpisodeId === 'minishop'
          ? 'Quick grocery run, Loki! Grab bread, fruit, soda, gelato—and please no cart surfing.'
          : 'Okay Loki, simple plan: eggs, toast, coffee. Do NOT throw the pan.',
      duration: 4.0,
    });
  }

  restartEpisode(): void {
    this.carrySystem.reset();
    this.loki.resetToSpawn();
    this.manar.resetToSpawn();
    this.episode.reset();
    this.cameraMgr.reset();
    this.victoryDelayTimer = 0;
    this.contextPromptLoki = null;
    this.contextPromptManar = null;
    this.stats = {
      elapsedSeconds: 0,
      throwsMade: 0,
      itemsDropped: 0,
      coopActionsCompleted: 0,
      kitchenMessCount: 0,
      bestTimeSeconds: this.stats.bestTimeSeconds,
    };
    this.setPhase('playing');
    this.bus.emit('dialogue:show', {
      id: 'restart-1',
      speaker: 'Loki',
      text:
        this.activeEpisodeId === 'minishop'
          ? 'Clean aisles! Nobody saw that pallet spin out.'
          : 'Fresh kitchen! Nobody saw that first attempt.',
      duration: 3.0,
    });
  }

  assignDevice(playerId: PlayerId, device: InputDeviceType): void {
    this.inputMgr.setDevice(playerId, device);
    this.disconnectedWarning = null;
    this.emitHudSnapshot();
  }

  getDeviceAssignment(): DeviceAssignment {
    return this.inputMgr.getAssignment();
  }

  toggleMute(): boolean {
    this.audioMgr.unlock();
    return this.audioMgr.toggleMute();
  }

  isMuted(): boolean {
    return this.audioMgr.isMuted();
  }

  toggleDebug(): boolean {
    const enabled = this.debugOverlay.toggle();
    this.emitHudSnapshot();
    return enabled;
  }

  private startLoop(): void {
    if (this.gameRenderer.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.gameRenderer.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (!this.tabHidden) {
      // Poll gamepads even in join/pause states
      this.inputMgr.getConnectedGamepads();

      if (this.phase === 'playing') {
        this.stepGameplay(dt);
      } else {
        // Keep ambient camera gentle motion on title/join/victory
        this.cameraMgr.update(dt, this.loki.getPosition(), this.manar.getPosition());
        this.particles.update(dt);
        this.loki.syncVisual(dt);
        this.manar.syncVisual(dt);
      }

      this.gameRenderer.render(this.scene, this.cameraMgr.camera);
    }

    // FPS tracking
    this.fpsAccum += rawDt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.065) {
      this.hudEmitAccum = 0;
      this.emitHudSnapshot();
    }

    if (this.gameRenderer.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private stepGameplay(dt: number): void {
    // 1. Input
    const lokiIn = this.inputMgr.getPlayerInput('loki');
    const manarIn = this.inputMgr.getPlayerInput('manar');

    // 2. Movement via Rapier CharacterController
    this.playerController.update(this.loki, lokiIn, dt, this.episode.bounds);
    this.playerController.update(this.manar, manarIn, dt, this.episode.bounds);
    this.playerController.separatePlayers(this.loki, this.manar, this.episode.bounds);

    // 3. Interaction & Carry Actions
    this.processPlayerActions(this.loki, lokiIn);
    this.processPlayerActions(this.manar, manarIn);

    // 4. Episode cooperative mechanics & carry kinematics
    this.carrySystem.update(dt, this.episode.props);
    const epOut = this.episode.update(
      dt,
      this.loki,
      this.manar,
      lokiIn.contextualAction,
      manarIn.contextualAction,
    );
    this.latestObjectives = epOut.objectives;
    this.contextPromptLoki = epOut.contextPromptLoki;
    this.contextPromptManar = epOut.contextPromptManar;

    if (!epOut.isVictory) {
      this.stats.elapsedSeconds += dt;
    } else {
      this.victoryDelayTimer += dt;
      if (this.victoryDelayTimer > 1.6 && this.phase === 'playing') {
        if (
          this.stats.bestTimeSeconds === null ||
          this.stats.elapsedSeconds < this.stats.bestTimeSeconds
        ) {
          this.stats.bestTimeSeconds = this.stats.elapsedSeconds;
          localStorage.setItem(
            `lm_best_time_${this.activeEpisodeId}`,
            this.stats.bestTimeSeconds.toFixed(1),
          );
          if (this.activeEpisodeId === 'breakfast') {
            localStorage.setItem('lm_best_time', this.stats.bestTimeSeconds.toFixed(1));
          }
        }
        this.setPhase('victory');
      }
    }

    // 5. Fixed-timestep Physics Step
    this.physics.step(dt);

    // 6. Synchronize Visuals & Camera
    this.loki.syncVisual(dt);
    this.manar.syncVisual(dt);
    for (const p of this.episode.props) {
      p.syncVisual();
    }
    this.particles.update(dt);
    this.cameraMgr.update(dt, this.loki.getPosition(), this.manar.getPosition());
    this.debugOverlay.update(this.physics);

    // Dialogue timer
    if (this.dialogueTimer > 0) {
      this.dialogueTimer -= dt;
      if (this.dialogueTimer <= 0) {
        this.activeDialogue = null;
      }
    }
  }

  private processPlayerActions(player: Player, input: ReturnType<InputManager['getPlayerInput']>): void {
    const pos = player.getPosition();
    const bestTarget = this.interactionSystem.findBestTarget(player.id, pos, player.facingYaw);

    if (input.interactJustPressed) {
      if (bestTarget && bestTarget.canInteract(player.id)) {
        bestTarget.interact(player.id);
      } else if (player.getCarryProp()) {
        // Gentle drop if interacting when no station is targeted
        this.carrySystem.releaseProp(player.id, false);
      }
    }

    if (input.dropJustPressed && player.getCarryProp()) {
      this.carrySystem.releaseProp(player.id, true);
    }
  }

  private emitHudSnapshot(): void {
    const assign = this.inputMgr.getAssignment();
    const lokiHints = getActionKeyHints(assign.loki);
    const manarHints = getActionKeyHints(assign.manar);
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    const lokiPrompt = this.interactionSystem.buildPromptInfo(
      'loki',
      this.loki.getPosition(),
      this.cameraMgr.camera,
      w,
      h,
      lokiHints.interact,
      this.loki.getCarryProp()?.label ?? null,
      lokiHints.drop,
    );
    const manarPrompt = this.interactionSystem.buildPromptInfo(
      'manar',
      this.manar.getPosition(),
      this.cameraMgr.camera,
      w,
      h,
      manarHints.interact,
      this.manar.getCarryProp()?.label ?? null,
      manarHints.drop,
    );

    // Inject active episode's contextual hold hints
    const lPos = this.loki.getPosition();
    const mPos = this.manar.getPosition();

    if (this.contextPromptLoki && !lokiPrompt.visible) {
      lokiPrompt.text = this.contextPromptLoki;
      lokiPrompt.actionKey = lokiHints.context;
      lokiPrompt.visible = true;
      lokiPrompt.isCoop = true;
    }
    if (this.contextPromptManar && !manarPrompt.visible) {
      manarPrompt.text = this.contextPromptManar;
      manarPrompt.actionKey = manarHints.context;
      manarPrompt.visible = true;
      manarPrompt.isCoop = true;
    }

    this.roomClient.pushHud({
      phase: this.phase,
      episodeId: this.episode.id,
      episodeTitle: this.episode.title,
      roomName: this.cameraMgr.getActiveZone().label,
      elapsedSeconds: this.stats.elapsedSeconds,
      players: {
        loki: {
          heldItem: this.loki.getCarryProp()?.label ?? null,
          promptText: lokiPrompt.visible ? lokiPrompt.text : null,
          promptCoop: lokiPrompt.isCoop,
        },
        manar: {
          heldItem: this.manar.getCarryProp()?.label ?? null,
          promptText: manarPrompt.visible ? manarPrompt.text : null,
          promptCoop: manarPrompt.isCoop,
        },
      },
    });

    this.onHudUpdate({
      phase: this.phase,
      episodeId: this.episode.id,
      episodeTitle: this.episode.title,
      roomName: this.cameraMgr.getActiveZone().label,
      objectives: this.latestObjectives,
      prompts: {
        loki: lokiPrompt,
        manar: manarPrompt,
      },
      lokiHeldItem: this.loki.getCarryProp()?.label ?? null,
      manarHeldItem: this.manar.getCarryProp()?.label ?? null,
      dialogue: this.activeDialogue,
      stats: { ...this.stats },
      connectedGamepads: this.inputMgr.getConnectedGamepads(),
      roomCode: this.roomCode,
      phoneConnected: { ...this.phoneConnected },
      disconnectedWarning: this.disconnectedWarning,
      debugEnabled: this.debugOverlay.isEnabled(),
      debugInfo: this.debugOverlay.isEnabled()
        ? {
            fps: this.currentFps,
            bodyCount: this.physics.getBodyCount(),
            cameraZone: this.cameraMgr.getActiveZone().id,
            lokiPos: `${lPos.x.toFixed(1)}, ${lPos.z.toFixed(1)}`,
            manarPos: `${mPos.x.toFixed(1)}, ${mPos.z.toFixed(1)}`,
          }
        : undefined,
    });
  }

  dispose(): void {
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleGlobalKeys);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    this.roomClient.dispose();
    this.inputMgr.dispose();
    this.audioMgr.dispose();
    this.debugOverlay.dispose();
    this.physics.dispose();
    this.gameRenderer.dispose();
    this.bus.clear();
  }
}
