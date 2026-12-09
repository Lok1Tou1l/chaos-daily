import * as THREE from 'three';
import type { EventBus } from '../../core/EventBus';
import type { Interactable, ObjectiveItem, PlayerId } from '../../core/types';
import type { ParticleSystem } from '../../gameplay/ParticleSystem';
import type { InteractionSystem } from '../../interaction/InteractionSystem';
import type { CarrySystem } from '../../physics/CarrySystem';
import { PhysicsProp } from '../../physics/PhysicsObject';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import type { Player } from '../../players/Player';
import { createLabelTexture } from '../../rendering/ProceduralTextures';
import type { CameraManager } from '../../rendering/CameraManager';
import { damp } from '../../utils/MathUtils';
import { buildKitchenWorld, type KitchenWorldRefs } from './KitchenWorld';

interface StationInteractable extends Interactable {
  id: string;
  label: string;
  priority: number;
}

export class BreakfastEpisode {
  private scene: THREE.Scene;
  private physics: PhysicsWorld;
  private bus: EventBus;
  private carrySystem: CarrySystem;
  private interactionSystem: InteractionSystem;
  private particles: ParticleSystem;
  private worldRefs: KitchenWorldRefs;

  readonly props: PhysicsProp[] = [];
  private eggCarton!: PhysicsProp;
  private breadLoaf!: PhysicsProp;
  private milkCarton!: PhysicsProp;
  private fryingPan!: PhysicsProp;
  private servingPlate!: PhysicsProp;
  private coffeeMug!: PhysicsProp;
  private heavyCrate!: PhysicsProp;

  // Dynamic visual overlays on the Serving Plate & Mug
  private plateEggsMesh!: THREE.Group;
  private plateToastMesh!: THREE.Group;
  private mugCoffeeMesh!: THREE.Mesh;

  // Episode state
  private pantryOpenAngle = 0;
  private pantryHeldBy: PlayerId | null = null;
  private pantryUnlockedOnce = false;

  private panOnStove = false;
  private eggsInPan = false;
  private stovePilotTimer = 0;
  private stoveDialHeldBy: PlayerId | null = null;
  private eggCookProgress = 0; // 0..1
  private eggsCooked = false;
  private sizzleSoundTimer = 0;

  private breadToasting = false;
  private toastProgress = 0; // 0..1
  private toastReady = false;

  private coffeeBrewed = false;
  private coffeeReadyOnCounter = false;

  private plateHasEggs = false;
  private plateHasToast = false;
  private plateServed = false;
  private coffeeServed = false;
  private crateMoved = false;

  private victoryTriggered = false;
  private time = 0;
  private coopHoldRecorded = { pantry: false, stove: false };

  constructor(
    scene: THREE.Scene,
    physics: PhysicsWorld,
    bus: EventBus,
    carrySystem: CarrySystem,
    interactionSystem: InteractionSystem,
    particles: ParticleSystem,
    maxAnisotropy: number,
    cameraMgr: CameraManager,
  ) {
    this.scene = scene;
    this.physics = physics;
    this.bus = bus;
    this.carrySystem = carrySystem;
    this.interactionSystem = interactionSystem;
    this.particles = particles;

    this.worldRefs = buildKitchenWorld(scene, physics, maxAnisotropy, cameraMgr);
    this.spawnProps();
    this.registerStations();
  }

  private createProp(
    id: string,
    label: string,
    mesh: THREE.Object3D,
    hx: number,
    hy: number,
    hz: number,
    x: number,
    y: number,
    z: number,
    mass = 1.1,
    heavyCoop = false,
  ): PhysicsProp {
    this.scene.add(mesh);
    const { body, collider } = this.physics.createDynamicBox(hx, hy, hz, x, y, z, mass);
    const prop = new PhysicsProp(
      this.physics,
      {
        id,
        label,
        mesh,
        body,
        collider,
        spawnPos: new THREE.Vector3(x, y, z),
        heavyCoop,
        throwStrength: heavyCoop ? 2.5 : 8.2,
      },
      (p, playerId) => {
        // Special check: items inside pantry require door open at least partway!
        if ((p.id === 'egg_carton' || p.id === 'bread_loaf') && !this.pantryUnlockedOnce) {
          if (this.pantryOpenAngle < 0.7) {
            this.bus.emit('audio:sfx', { name: 'error', volume: 0.8 });
            this.bus.emit('dialogue:show', {
              id: `pantry-locked-${Date.now()}`,
              speaker: playerId === 'loki' ? 'Loki' : 'Manar',
              text: 'The spring door keeps snapping shut! Hold it open for me!',
              duration: 2.8,
            });
            return;
          }
        }
        this.carrySystem.tryPickUp(p, playerId);
      },
    );
    this.props.push(prop);
    this.interactionSystem.register(prop);
    return prop;
  }

  private spawnProps(): void {
    // 1. Egg Carton (inside Pantry Cupboard on shelf)
    const eggGroup = new THREE.Group();
    const cartonTex = createLabelTexture('EGGS', '#fef08a', '#f59e0b', '#78350f');
    const cartonMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.18, 0.3),
      new THREE.MeshStandardMaterial({ map: cartonTex, roughness: 0.7 }),
    );
    cartonMesh.castShadow = true;
    eggGroup.add(cartonMesh);
    this.eggCarton = this.createProp('egg_carton', 'Egg Carton', eggGroup, 0.22, 0.09, 0.15, -6.05, 1.02, -4.15, 0.8);

    // 2. Bread Loaf (inside Pantry Cupboard on shelf)
    const breadGroup = new THREE.Group();
    const breadMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.2, 0.24),
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.82 }),
    );
    breadMesh.castShadow = true;
    const breadWrap = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.21, 0.25),
      new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.6 }),
    );
    breadGroup.add(breadMesh, breadWrap);
    this.breadLoaf = this.createProp('bread_loaf', 'Bread Loaf', breadGroup, 0.19, 0.1, 0.12, -5.52, 1.02, -4.15, 0.7);

    // 3. Milk Carton (on prep island left / counter near fridge)
    const milkGroup = new THREE.Group();
    const milkTex = createLabelTexture('MILK', '#f8fafc', '#38bdf8', '#0f172a');
    const milkBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.4, 0.24),
      new THREE.MeshStandardMaterial({ map: milkTex, roughness: 0.45 }),
    );
    milkBody.castShadow = true;
    const milkRoof = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.14, 4),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.45 }),
    );
    milkRoof.rotation.y = Math.PI / 4;
    milkRoof.position.y = 0.26;
    milkGroup.add(milkBody, milkRoof);
    this.milkCarton = this.createProp('milk_carton', 'Milk Carton', milkGroup, 0.12, 0.22, 0.12, -7.25, 0.35, -2.95, 1.1);

    // 4. Frying Pan (on Center Island)
    const panGroup = new THREE.Group();
    const panMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.7 });
    const panDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.08, 20), panMat);
    panDisc.castShadow = true;
    const panHandle = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.07), panMat);
    panHandle.position.set(0.34, 0.02, 0);
    panGroup.add(panDisc, panHandle);
    this.fryingPan = this.createProp('frying_pan', 'Frying Pan', panGroup, 0.28, 0.06, 0.28, -3.1, 1.02, 0.35, 1.3);

    // 5. Serving Plate (on Center Island)
    const plateGroup = new THREE.Group();
    const plateMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2, metalness: 0.08 });
    const plateBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.05, 24), plateMat);
    plateBase.castShadow = true;
    plateGroup.add(plateBase);

    this.plateEggsMesh = new THREE.Group();
    const ew = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.025, 14),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 }),
    );
    const ey = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.25 }),
    );
    ey.scale.y = 0.6;
    ey.position.y = 0.02;
    this.plateEggsMesh.add(ew, ey);
    this.plateEggsMesh.position.set(-0.08, 0.04, 0.03);
    this.plateEggsMesh.visible = false;

    this.plateToastMesh = new THREE.Group();
    const toast1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.04, 0.16),
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.75 }),
    );
    toast1.rotation.y = 0.3;
    this.plateToastMesh.add(toast1);
    this.plateToastMesh.position.set(0.11, 0.05, -0.04);
    this.plateToastMesh.visible = false;

    plateGroup.add(this.plateEggsMesh, this.plateToastMesh);
    this.servingPlate = this.createProp('serving_plate', 'Serving Plate', plateGroup, 0.3, 0.06, 0.3, -1.9, 1.02, 0.35, 0.9);

    // 6. Coffee Mug (spawns on counter beside Coffee Maker, activates after brew)
    const mugGroup = new THREE.Group();
    const mugBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.11, 0.24, 16),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.28 }),
    );
    mugBody.castShadow = true;
    this.mugCoffeeMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.02, 16),
      new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.2 }),
    );
    this.mugCoffeeMesh.position.y = 0.115;
    this.mugCoffeeMesh.visible = false;
    mugGroup.add(mugBody, this.mugCoffeeMesh);
    this.coffeeMug = this.createProp('coffee_mug', 'Coffee Mug', mugGroup, 0.13, 0.13, 0.13, 0.35, 1.08, -4.05, 0.75);

    // 7. Heavy 2-Player Moving Crate blocking the archway (x=1.8, z=0.4)
    const crateGroup = new THREE.Group();
    const crateBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.88, 1.05),
      new THREE.MeshStandardMaterial({ color: '#c2854b', roughness: 0.78 }),
    );
    crateBox.castShadow = true;
    crateBox.receiveShadow = true;
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.5 });
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 1.08), stripeMat);
    const handleL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.45), new THREE.MeshStandardMaterial({ color: '#1e293b' }));
    handleL.position.set(-0.58, 0.08, 0);
    const handleR = handleL.clone();
    handleR.position.set(0.58, 0.08, 0);
    crateGroup.add(crateBox, stripe, handleL, handleR);
    this.heavyCrate = this.createProp('heavy_crate', 'Heavy Crate', crateGroup, 0.58, 0.44, 0.53, 1.8, 0.48, 0.4, 8.5, true);

    // Extra comedy physics props (knockable/throwable)
    const stoolMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.45 });
    for (const [sx, sz, idx] of [[-2.9, 1.65, 1], [-1.9, 1.65, 2]] as const) {
      const stool = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 16), stoolMat);
      seat.position.y = 0.28;
      seat.castShadow = true;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.18, 0.5, 12), new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.7 }));
      post.castShadow = true;
      stool.add(seat, post);
      this.createProp(`stool_${idx}`, 'Barstool', stool, 0.24, 0.28, 0.24, sx, 0.32, sz, 2.2);
    }

    const tomatoMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 });
    for (let i = 0; i < 2; i++) {
      const tomato = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), tomatoMat);
      tomato.castShadow = true;
      this.createProp(`tomato_${i}`, 'Tomato', tomato, 0.12, 0.12, 0.12, -2.5 + i * 0.25, 1.05, 0.65, 0.45);
    }
  }

  private registerStations(): void {
    // 1. Stove & Pan station
    const stoveStation: StationInteractable = {
      id: 'station_stove',
      label: 'Stove',
      priority: 4,
      getPosition: () => ({ x: -3.4, y: 0.9, z: -3.45 }),
      canInteract: (playerId) => {
        const held = this.getHeldId(playerId);
        if (!this.panOnStove && held === 'frying_pan') return true;
        if (this.panOnStove && !this.eggsInPan && held === 'egg_carton') return true;
        if (this.panOnStove && this.eggsInPan && !this.eggsCooked) return true;
        if (this.eggsCooked && !this.plateHasEggs && held === 'serving_plate') return true;
        return false;
      },
      getPrompt: (playerId) => {
        const held = this.getHeldId(playerId);
        if (!this.panOnStove && held === 'frying_pan') return 'Place Pan on Stove';
        if (this.panOnStove && !this.eggsInPan && held === 'egg_carton') return 'Crack Eggs into Pan';
        if (this.panOnStove && this.eggsInPan && !this.eggsCooked) return 'Heat Burner (Hold Space Faster!)';
        if (this.eggsCooked && !this.plateHasEggs && held === 'serving_plate') return 'Plate Cooked Eggs';
        return 'Use Stove';
      },
      interact: (playerId) => {
        const held = this.getHeldId(playerId);
        if (!this.panOnStove && held === 'frying_pan') {
          this.carrySystem.releaseProp(playerId, false);
          this.fryingPan.lockedStation = 'stove';
          this.fryingPan.mesh.visible = false;
          this.fryingPan.body.setTranslation({ x: -3.4, y: -6, z: -3.98 }, true);
          this.fryingPan.setCarriedState(true);
          this.panOnStove = true;
          this.worldRefs.stovePanVisual.visible = true;
          this.bus.emit('audio:sfx', { name: 'clatter', volume: 0.9 });
          this.bus.emit('dialogue:show', {
            id: 'pan-placed',
            speaker: playerId === 'loki' ? 'Loki' : 'Manar',
            text: 'Pan is on! Now crack the eggs and crank the dial!',
            duration: 2.5,
          });
        } else if (this.panOnStove && !this.eggsInPan && held === 'egg_carton') {
          this.carrySystem.releaseProp(playerId, false);
          this.eggCarton.resetToSpawn();
          this.eggCarton.mesh.visible = false;
          this.eggCarton.lockedStation = 'consumed';
          this.eggCarton.body.setTranslation({ x: -6, y: -6, z: -6 }, true);
          this.eggCarton.setCarriedState(true);

          this.eggsInPan = true;
          this.stovePilotTimer = 4.0;
          this.worldRefs.stoveEggVisual.visible = true;
          this.particles.emitBurst(-3.4, 1.1, -3.98, '#fef08a', 12, 1.8, 0.9);
          this.bus.emit('audio:sfx', { name: 'sizzle', volume: 1 });
        } else if (this.panOnStove && this.eggsInPan && !this.eggsCooked) {
          this.stovePilotTimer = 4.5;
          this.bus.emit('audio:sfx', { name: 'switch', volume: 0.9 });
        } else if (this.eggsCooked && !this.plateHasEggs && held === 'serving_plate') {
          this.plateHasEggs = true;
          this.plateEggsMesh.visible = true;
          this.worldRefs.stoveEggVisual.visible = false;
          this.particles.emitBurst(-3.4, 1.2, -3.8, '#fbbf24', 10, 2.0, 0.8);
          this.bus.emit('audio:sfx', { name: 'ding', volume: 0.95 });
          this.bus.emit('player:reaction', { playerId, kind: 'happy' });
        }
      },
    };
    this.interactionSystem.register(stoveStation);

    // 2. Toaster Station
    const toasterStation: StationInteractable = {
      id: 'station_toaster',
      label: 'Toaster',
      priority: 4,
      getPosition: () => ({ x: -1.55, y: 0.95, z: -3.45 }),
      canInteract: (playerId) => {
        const held = this.getHeldId(playerId);
        if (!this.breadToasting && !this.toastReady && held === 'bread_loaf') return true;
        if (this.toastReady && !this.plateHasToast && held === 'serving_plate') return true;
        return false;
      },
      getPrompt: (playerId) => {
        const held = this.getHeldId(playerId);
        if (!this.breadToasting && !this.toastReady && held === 'bread_loaf') return 'Toast Bread';
        if (this.toastReady && !this.plateHasToast && held === 'serving_plate') return 'Plate Golden Toast';
        return 'Use Toaster';
      },
      interact: (playerId) => {
        const held = this.getHeldId(playerId);
        if (!this.breadToasting && !this.toastReady && held === 'bread_loaf') {
          this.carrySystem.releaseProp(playerId, false);
          this.breadLoaf.mesh.visible = false;
          this.breadLoaf.lockedStation = 'consumed';
          this.breadLoaf.body.setTranslation({ x: -5.5, y: -6, z: -5 }, true);
          this.breadLoaf.setCarriedState(true);
          this.breadToasting = true;
          this.toastProgress = 0;
          this.worldRefs.toasterBreadVisual.visible = true;
          this.bus.emit('audio:sfx', { name: 'switch', volume: 0.9 });
        } else if (this.toastReady && !this.plateHasToast && held === 'serving_plate') {
          this.plateHasToast = true;
          this.plateToastMesh.visible = true;
          this.worldRefs.toasterBreadVisual.visible = false;
          this.particles.emitBurst(-1.55, 1.35, -4.1, '#f59e0b', 10, 2.0, 0.8);
          this.bus.emit('audio:sfx', { name: 'pickup', volume: 1 });
          this.bus.emit('player:reaction', { playerId, kind: 'happy' });
        }
      },
    };
    this.interactionSystem.register(toasterStation);

    // 3. Coffee Maker Station
    const coffeeStation: StationInteractable = {
      id: 'station_coffee',
      label: 'Coffee Maker',
      priority: 4,
      getPosition: () => ({ x: -0.25, y: 0.95, z: -3.45 }),
      canInteract: (playerId) => {
        const held = this.getHeldId(playerId);
        return !this.coffeeBrewed && (held === 'milk_carton' || held === null);
      },
      getPrompt: (playerId) => {
        const held = this.getHeldId(playerId);
        return held === 'milk_carton' ? 'Brew Latte with Milk' : 'Brew Coffee (Add Milk for Bonus!)';
      },
      interact: (playerId) => {
        const held = this.getHeldId(playerId);
        if (held === 'milk_carton') {
          this.carrySystem.releaseProp(playerId, false);
          this.milkCarton.mesh.visible = false;
          this.milkCarton.lockedStation = 'consumed';
          this.milkCarton.body.setTranslation({ x: -7, y: -6, z: -5 }, true);
          this.milkCarton.setCarriedState(true);
        }
        this.coffeeBrewed = true;
        this.coffeeReadyOnCounter = true;
        this.mugCoffeeMesh.visible = true;
        this.worldRefs.coffeeLiquidVisual.visible = true;
        this.particles.emitBurst(-0.25, 1.35, -4.1, '#fde68a', 12, 1.4, 0.7);
        this.bus.emit('audio:sfx', { name: 'ding', volume: 0.9 });
        this.bus.emit('dialogue:show', {
          id: 'coffee-done',
          speaker: playerId === 'loki' ? 'Loki' : 'Manar',
          text: 'Coffee is piping hot! Grab the blue mug and take it to the table!',
          duration: 2.6,
        });
      },
    };
    this.interactionSystem.register(coffeeStation);

    // 4. Dining Table Serve Station
    const diningStation: StationInteractable = {
      id: 'station_dining_table',
      label: 'Dining Table',
      priority: 5,
      getPosition: () => ({ x: 5.1, y: 0.92, z: 0.4 }),
      canInteract: (playerId) => {
        const held = this.getHeldId(playerId);
        if (held === 'serving_plate' && this.plateHasEggs && this.plateHasToast && !this.plateServed) {
          return true;
        }
        if (held === 'coffee_mug' && this.coffeeBrewed && !this.coffeeServed) {
          return true;
        }
        return false;
      },
      getPrompt: (playerId) => {
        const held = this.getHeldId(playerId);
        if (held === 'serving_plate') return 'Serve Breakfast Plate!';
        if (held === 'coffee_mug') return 'Serve Coffee Mug!';
        return 'Serve Breakfast';
      },
      interact: (playerId) => {
        const held = this.getHeldId(playerId);
        if (held === 'serving_plate') {
          this.carrySystem.releaseProp(playerId, false);
          this.servingPlate.lockedStation = 'served';
          this.servingPlate.setCarriedState(true);
          this.servingPlate.body.setNextKinematicTranslation({ x: 4.65, y: 0.96, z: 0.4 });
          this.servingPlate.mesh.position.set(4.65, 0.96, 0.4);
          this.servingPlate.mesh.rotation.set(0, 0, 0);
          this.plateServed = true;
          this.particles.emitBurst(4.65, 1.1, 0.4, '#fbbf24', 14, 2.2, 0.9);
          this.bus.emit('audio:sfx', { name: 'coop', volume: 1 });
          this.bus.emit('player:reaction', { playerId, kind: 'happy' });
        } else if (held === 'coffee_mug') {
          this.carrySystem.releaseProp(playerId, false);
          this.coffeeMug.lockedStation = 'served';
          this.coffeeMug.setCarriedState(true);
          this.coffeeMug.body.setNextKinematicTranslation({ x: 5.55, y: 1.05, z: 0.4 });
          this.coffeeMug.mesh.position.set(5.55, 1.05, 0.4);
          this.coffeeMug.mesh.rotation.set(0, 0, 0);
          this.coffeeServed = true;
          this.particles.emitBurst(5.55, 1.2, 0.4, '#38bdf8', 14, 2.2, 0.9);
          this.bus.emit('audio:sfx', { name: 'coop', volume: 1 });
          this.bus.emit('player:reaction', { playerId, kind: 'happy' });
        }
      },
    };
    this.interactionSystem.register(diningStation);
  }

  private playersRef: Record<PlayerId, Player> | null = null;
  setPlayersRef(players: Record<PlayerId, Player>): void {
    this.playersRef = players;
  }

  private getHeldId(playerId: PlayerId): string | null {
    return this.playersRef?.[playerId]?.getCarryProp()?.id ?? null;
  }

  update(
    dt: number,
    loki: Player,
    manar: Player,
    lokiContextHeld: boolean,
    manarContextHeld: boolean,
  ): {
    isVictory: boolean;
    objectives: ObjectiveItem[];
    contextPromptLoki: string | null;
    contextPromptManar: string | null;
  } {
    this.time += dt;

    // --- Cooperative Hold 1: Spring-Loaded Pantry Cupboard ---
    const lPos = loki.getPosition();
    const mPos = manar.getPosition();
    const hPos = this.worldRefs.pantryHandlePos;

    const lokiNearPantry = Math.hypot(lPos.x - hPos.x, lPos.z - hPos.z) < 1.45;
    const manarNearPantry = Math.hypot(mPos.x - hPos.x, mPos.z - hPos.z) < 1.45;

    let lokiHoldingPantry = false;
    let manarHoldingPantry = false;

    if (lokiNearPantry && lokiContextHeld) lokiHoldingPantry = true;
    if (manarNearPantry && manarContextHeld) manarHoldingPantry = true;

    this.pantryHeldBy = lokiHoldingPantry ? 'loki' : manarHoldingPantry ? 'manar' : null;
    const targetDoorAngle = this.pantryHeldBy ? 1.75 : 0; // Swings wide open when held!
    this.pantryOpenAngle = damp(this.pantryOpenAngle, targetDoorAngle, this.pantryHeldBy ? 9 : 14, dt);
    this.worldRefs.pantryDoorPivot.rotation.y = -this.pantryOpenAngle;

    if (this.pantryOpenAngle > 1.0 && !this.coopHoldRecorded.pantry) {
      this.coopHoldRecorded.pantry = true;
      this.bus.emit('audio:sfx', { name: 'coop', volume: 0.9 });
      this.bus.emit('chaos:bump', { type: 'coop' });
    }

    // Once both Eggs & Bread have been picked up from pantry, keep pantry permanently unlocked
    if (
      this.eggCarton.heldBy !== null ||
      this.eggCarton.lockedStation !== null
    ) {
      if (this.breadLoaf.heldBy !== null || this.breadLoaf.lockedStation !== null) {
        this.pantryUnlockedOnce = true;
      }
    }

    // --- Cooperative Hold 2: Stove Burner Dial ---
    const dPos = this.worldRefs.stoveDialPos;
    const lokiNearStove = Math.hypot(lPos.x - dPos.x, lPos.z - dPos.z) < 1.35;
    const manarNearStove = Math.hypot(mPos.x - dPos.x, mPos.z - dPos.z) < 1.35;

    const lokiHoldingDial = lokiNearStove && lokiContextHeld;
    const manarHoldingDial = manarNearStove && manarContextHeld;
    this.stoveDialHeldBy = lokiHoldingDial ? 'loki' : manarHoldingDial ? 'manar' : null;

    loki.isHoldingAction = lokiHoldingPantry || lokiHoldingDial;
    manar.isHoldingAction = manarHoldingPantry || manarHoldingDial;

    if (this.stovePilotTimer > 0) {
      this.stovePilotTimer = Math.max(0, this.stovePilotTimer - dt);
    }

    const burnerActive = this.stoveDialHeldBy !== null || this.stovePilotTimer > 0;
    for (const b of this.worldRefs.burnerGlows) {
      const mat = b.material as THREE.MeshStandardMaterial;
      const targetGlow = this.stoveDialHeldBy ? 1.8 : burnerActive ? 0.9 : 0.0;
      mat.emissiveIntensity = damp(mat.emissiveIntensity, targetGlow, 10, dt);
    }

    if (this.panOnStove && this.eggsInPan && !this.eggsCooked && burnerActive) {
      const rate = this.stoveDialHeldBy ? 0.34 : 0.14;
      this.eggCookProgress = Math.min(1, this.eggCookProgress + rate * dt);

      if (this.stoveDialHeldBy && !this.coopHoldRecorded.stove) {
        this.coopHoldRecorded.stove = true;
        this.bus.emit('chaos:bump', { type: 'coop' });
      }

      this.sizzleSoundTimer += dt;
      if (this.sizzleSoundTimer > 0.55) {
        this.sizzleSoundTimer = 0;
        this.bus.emit('audio:sfx', { name: 'sizzle', volume: 0.65 });
        this.particles.emitBurst(-3.4, 1.15, -3.98, '#ffffff', 4, 0.9, 0.65, 1.8);
      }

      if (this.eggCookProgress >= 1) {
        this.eggsCooked = true;
        this.bus.emit('audio:sfx', { name: 'ding', volume: 1 });
        this.particles.emitBurst(-3.4, 1.25, -3.98, '#fbbf24', 16, 2.2, 0.9);
        this.bus.emit('dialogue:show', {
          id: 'eggs-done',
          speaker: 'Loki',
          text: 'Eggs are sizzling perfection! Bring the Serving Plate over!',
          duration: 2.8,
        });
      }
    }

    // --- Toaster update ---
    if (this.breadToasting && !this.toastReady) {
      this.toastProgress = Math.min(1, this.toastProgress + dt * 0.32);
      this.worldRefs.toasterBreadVisual.position.y =
        this.worldRefs.toasterPos.y + 0.24 + (this.toastProgress < 0.95 ? 0 : 0.16);
      if (this.toastProgress >= 1) {
        this.toastReady = true;
        this.breadToasting = false;
        this.worldRefs.toasterBreadVisual.position.y = this.worldRefs.toasterPos.y + 0.42;
        this.particles.emitBurst(this.worldRefs.toasterPos.x, 1.4, this.worldRefs.toasterPos.z, '#f59e0b', 10, 1.8, 0.8);
        this.bus.emit('audio:sfx', { name: 'ding', volume: 1 });
      }
    }

    // --- Check Heavy Crate clearance ---
    const crateT = this.heavyCrate.body.translation();
    if (!this.crateMoved) {
      const clearArchway = crateT.x > 2.55 || Math.abs(crateT.z - 0.4) > 1.75;
      if (clearArchway && this.heavyCrate.coopHolders.size === 0) {
        this.crateMoved = true;
        this.bus.emit('audio:sfx', { name: 'coop', volume: 1 });
        this.particles.emitBurst(crateT.x, 0.9, crateT.z, '#34d399', 16, 2.5, 1.0);
        this.bus.emit('dialogue:show', {
          id: 'crate-cleared',
          speaker: 'Manar',
          text: 'Archway is clear! Now let us serve breakfast at the dining table!',
          duration: 3.0,
        });
      }
    }

    // Update Serving Plate label dynamically
    const obj1Done = this.pantryUnlockedOnce;
    const obj2Done =
      this.eggsCooked && this.toastReady && this.coffeeBrewed && this.plateHasEggs && this.plateHasToast;
    const obj3Done = this.crateMoved && this.plateServed && this.coffeeServed;

    // Position floating beacon above the most relevant next target!
    this.updateBeacon(obj1Done, obj2Done);

    // Victory check!
    if (this.plateServed && this.coffeeServed && !this.victoryTriggered) {
      this.victoryTriggered = true;
      this.bus.emit('audio:sfx', { name: 'victory', volume: 1 });
      this.particles.emitBurst(5.1, 1.5, 0.4, '#f59e0b', 22, 3.6, 1.1, 3.6);
      this.particles.emitBurst(4.8, 1.5, 0.2, '#38bdf8', 22, 3.6, 1.1, 3.6);
      this.bus.emit('dialogue:show', {
        id: 'victory-quip',
        speaker: 'Loki',
        text: 'Breakfast is served! And only mild kitchen collateral damage!',
        duration: 4.0,
      });
    }

    // Sync all physics props visuals
    for (const p of this.props) {
      p.syncVisual();
    }

    const objectives: ObjectiveItem[] = [
      {
        id: 'obj_pantry',
        title: 'Raid the Spring Pantry',
        detail: 'One partner holds the Cupboard open while the other grabs Eggs & Bread.',
        completed: obj1Done,
        active: !obj1Done,
        coopHint: 'Hold Space / B at Cupboard',
      },
      {
        id: 'obj_cook',
        title: 'Cook Eggs, Toast & Coffee',
        detail: `Pan + Eggs (${Math.round(this.eggCookProgress * 100)}%) · Toast (${this.toastReady ? 'Done' : this.breadToasting ? 'Toasting' : 'Waiting'}) · Coffee (${this.coffeeBrewed ? 'Brewed' : 'Brew'}) · Plate both!`,
        completed: obj2Done,
        active: obj1Done && !obj2Done,
        progress:
          ((this.eggsCooked ? 1 : this.eggCookProgress) +
            (this.toastReady ? 1 : this.toastProgress) +
            (this.coffeeBrewed ? 1 : 0) +
            (this.plateHasEggs ? 0.5 : 0) +
            (this.plateHasToast ? 0.5 : 0)) /
          4,
        coopHint: 'Hold Space / B at Stove Dial for Turbo Heat',
      },
      {
        id: 'obj_serve',
        title: 'Clear Crate & Serve Breakfast',
        detail: 'Team up to move the Heavy Crate from the doorway, then serve Plate + Coffee Mug on the Dining Table.',
        completed: obj3Done,
        active: obj1Done && obj2Done && !obj3Done,
        coopHint: 'Both press E / A on Heavy Crate',
      },
    ];

    const contextPromptLoki = lokiNearPantry
      ? 'Hold Cupboard Door'
      : lokiNearStove && this.eggsInPan && !this.eggsCooked
        ? 'Hold Stove Turbo Dial'
        : null;

    const contextPromptManar = manarNearPantry
      ? 'Hold Cupboard Door'
      : manarNearStove && this.eggsInPan && !this.eggsCooked
        ? 'Hold Stove Turbo Dial'
        : null;

    return {
      isVictory: this.victoryTriggered,
      objectives,
      contextPromptLoki,
      contextPromptManar,
    };
  }

  private updateBeacon(obj1Done: boolean, obj2Done: boolean): void {
    const bobY = Math.sin(this.time * 4.2) * 0.14;
    if (!obj1Done) {
      this.worldRefs.beaconGroup.position.set(-5.8, 2.3 + bobY, -3.55);
    } else if (!obj2Done) {
      if (!this.panOnStove || !this.eggsCooked) {
        this.worldRefs.beaconGroup.position.set(-3.4, 2.1 + bobY, -3.8);
      } else if (!this.toastReady) {
        this.worldRefs.beaconGroup.position.set(-1.55, 1.9 + bobY, -4.1);
      } else if (!this.coffeeBrewed) {
        this.worldRefs.beaconGroup.position.set(-0.25, 1.9 + bobY, -4.1);
      } else {
        const pt = this.servingPlate.body.translation();
        this.worldRefs.beaconGroup.position.set(pt.x, pt.y + 1.1 + bobY, pt.z);
      }
    } else if (!this.crateMoved) {
      const ct = this.heavyCrate.body.translation();
      this.worldRefs.beaconGroup.position.set(ct.x, ct.y + 1.3 + bobY, ct.z);
    } else if (!this.plateServed || !this.coffeeServed) {
      this.worldRefs.beaconGroup.position.set(5.1, 2.0 + bobY, 0.4);
    } else {
      this.worldRefs.beaconGroup.visible = false;
      return;
    }
    this.worldRefs.beaconGroup.visible = true;
  }

  getDebugSummary(): { coffeeReady: boolean } {
    return { coffeeReady: this.coffeeReadyOnCounter };
  }

  reset(): void {
    this.pantryOpenAngle = 0;
    this.pantryHeldBy = null;
    this.pantryUnlockedOnce = false;
    this.panOnStove = false;
    this.eggsInPan = false;
    this.stovePilotTimer = 0;
    this.stoveDialHeldBy = null;
    this.eggCookProgress = 0;
    this.eggsCooked = false;
    this.breadToasting = false;
    this.toastProgress = 0;
    this.toastReady = false;
    this.coffeeBrewed = false;
    this.coffeeReadyOnCounter = false;
    this.plateHasEggs = false;
    this.plateHasToast = false;
    this.plateServed = false;
    this.coffeeServed = false;
    this.crateMoved = false;
    this.victoryTriggered = false;
    this.coopHoldRecorded = { pantry: false, stove: false };

    this.worldRefs.pantryDoorPivot.rotation.y = 0;
    this.worldRefs.stovePanVisual.visible = false;
    this.worldRefs.stoveEggVisual.visible = false;
    this.worldRefs.toasterBreadVisual.visible = false;
    this.worldRefs.coffeeLiquidVisual.visible = false;
    this.worldRefs.beaconGroup.visible = true;
    this.plateEggsMesh.visible = false;
    this.plateToastMesh.visible = false;
    this.mugCoffeeMesh.visible = false;

    for (const prop of this.props) {
      prop.mesh.visible = true;
      prop.resetToSpawn();
    }
  }
}
