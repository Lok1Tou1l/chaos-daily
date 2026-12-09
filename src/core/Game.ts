import * as THREE from 'three';
import { BreakfastEpisode } from '../episodes/breakfast/BreakfastEpisode';
import { AudioManager } from '../gameplay/AudioManager';
import { ParticleSystem } from '../gameplay/ParticleSystem';
import { getActionKeyHints } from '../input/InputMapping';
import { InputManager } from '../input/InputManager';
import { InteractionSystem } from '../interaction/InteractionSystem';
import { CarrySystem } from '../physics/CarrySystem';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { Player } from '../players/Player';
import { PlayerController } from '../players/PlayerController';
import { CameraManager } from '../rendering/CameraManager';
import { setupApartmentLighting } from '../rendering/Lighting';
import { GameRenderer } from '../rendering/Renderer';
import { DebugOverlay } from './DebugOverlay';
import { EventBus } from './EventBus';
import type {
  ChaosStats,
  DeviceAssignment,
  DialogueLine,
  GamePhase,
  HudSnapshot,
  InputDeviceType,
  ObjectiveItem,
  PlayerId,
} from './types';

const APARTMENT_BOUNDS = {
  minX: -7.85,
  maxX: 8.15,
  minZ: -4.65,
  maxZ: 4.75,
};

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
  readonly episode: BreakfastEpisode;

  readonly loki: Player;
  readonly manar: Player;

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
  private latestObjectives: ObjectiveItem[] = [];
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
      new THREE.Vector3(-4.2, 0, 1.4),
      this.physics,
      this.scene,
    );
    this.manar = new Player(
      'manar',
      'Manar',
      new THREE.Vector3(-1.4, 0, 1.6),
      this.physics,
      this.scene,
    );

    this.carrySystem.registerCarrier('loki', this.loki);
    this.carrySystem.registerCarrier('manar', this.manar);

    this.episode = new BreakfastEpisode(
      this.scene,
      this.physics,
      this.bus,
      this.carrySystem,
      this.interactionSystem,
      this.particles,
      this.gameRenderer.renderer.capabilities.getMaxAnisotropy(),
      this.cameraMgr,
    );
    this.episode.setPlayersRef({ loki: this.loki, manar: this.manar });

    // Pre-warm shaders when running on GPU
    if (!this.gameRenderer.isSoftwareGl) {
      this.gameRenderer.renderer.compile(this.scene, this.cameraMgr.camera);
    }

    this.wireEvents();
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleGlobalKeys);
    document.addEventListener('visibilitychange', this.handleVisibility);

    this.emitHudSnapshot();
    this.startLoop();
  }

  static async create(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
  ): Promise<Game> {
    const physics = await PhysicsWorld.create();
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

  startEpisode(): void {
    this.audioMgr.unlock();
    this.audioMgr.startBackgroundGroove();
    this.disconnectedWarning = null;
    this.setPhase('playing');
    this.bus.emit('dialogue:show', {
      id: 'intro-1',
      speaker: 'Manar',
      text: 'Okay Loki, simple plan: eggs, toast, coffee. Do NOT throw the pan.',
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
      text: 'Fresh kitchen! Nobody saw that first attempt.',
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
    this.playerController.update(this.loki, lokiIn, dt, APARTMENT_BOUNDS);
    this.playerController.update(this.manar, manarIn, dt, APARTMENT_BOUNDS);
    this.playerController.separatePlayers(this.loki, this.manar);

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
          localStorage.setItem('lm_best_time', this.stats.bestTimeSeconds.toFixed(1));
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

    // Inject contextual hold hints when near cupboard/stove dial
    const lPos = this.loki.getPosition();
    const mPos = this.manar.getPosition();
    if (Math.hypot(lPos.x - -5.3, lPos.z - -3.15) < 1.45 && !lokiPrompt.visible) {
      lokiPrompt.text = 'Hold Cupboard Open';
      lokiPrompt.actionKey = lokiHints.context;
      lokiPrompt.visible = true;
      lokiPrompt.isCoop = true;
    }
    if (Math.hypot(mPos.x - -5.3, mPos.z - -3.15) < 1.45 && !manarPrompt.visible) {
      manarPrompt.text = 'Hold Cupboard Open';
      manarPrompt.actionKey = manarHints.context;
      manarPrompt.visible = true;
      manarPrompt.isCoop = true;
    }

    this.onHudUpdate({
      phase: this.phase,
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
    this.inputMgr.dispose();
    this.audioMgr.dispose();
    this.debugOverlay.dispose();
    this.physics.dispose();
    this.gameRenderer.dispose();
    this.bus.clear();
  }
}
