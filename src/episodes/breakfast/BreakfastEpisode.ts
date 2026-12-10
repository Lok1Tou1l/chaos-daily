import * as THREE from 'three';
import type { GameEpisode } from '../../core/Episode';
import type { EventBus } from '../../core/EventBus';
import type { EpisodeId, Interactable, ObjectiveItem, PlayerId } from '../../core/types';
import type { ParticleSystem } from '../../gameplay/ParticleSystem';
import type { InteractionSystem } from '../../interaction/InteractionSystem';
import type { CarrySystem } from '../../physics/CarrySystem';
import { PhysicsProp } from '../../physics/PhysicsObject';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import type { Player } from '../../players/Player';
import type { CameraManager } from '../../rendering/CameraManager';
import { APARTMENT_CAMERA_ZONES } from '../../rendering/CameraZone';
import { instantiateKenneyModel } from '../../rendering/KenneyAssets';
import { createLabelTexture } from '../../rendering/ProceduralTextures';
import { damp } from '../../utils/MathUtils';
import { buildKitchenWorld, type KitchenWorldRefs } from './KitchenWorld';

interface StationInteractable extends Interactable {
  id: string;
  label: string;
  priority: number;
}

function distToRectXZ(
  x: number,
  z: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): number {
  const dx = Math.max(minX - x, 0, x - maxX);
  const dz = Math.max(minZ - z, 0, z - maxZ);
  return Math.hypot(dx, dz);
}

export class BreakfastEpisode implements GameEpisode {
  readonly id: EpisodeId = 'breakfast';
  readonly title = 'Breakfast Disaster';
  readonly subtitle = 'Raid the spring cupboard, cook eggs, toast & coffee, and clear the hallway crate!';
  readonly bounds = { minX: -6.05, maxX: 8.2, minZ: -4.15, maxZ: 3.95 };
  readonly spawnLoki = new THREE.Vector3(-2.9, 0, -0.4);
  readonly spawnManar = new THREE.Vector3(-1.3, 0, -0.3);

  private scene: THREE.Scene;
  private physics: PhysicsWorld;
  private bus: EventBus;
  private carrySystem: CarrySystem;
  private interactionSystem: InteractionSystem;
  private particles: ParticleSystem;
  private cameraMgr: CameraManager;
  readonly worldRefs: KitchenWorldRefs;

  readonly props: PhysicsProp[] = [];
  private eggCarton!: PhysicsProp;
  private breadLoaf!: PhysicsProp;
  private milkCarton!: PhysicsProp;
  private fryingPan!: PhysicsProp;
  private servingPlate!: PhysicsProp;
  private coffeeMug!: PhysicsProp;
  private heavyCrate!: PhysicsProp;

  private plateEggsMesh!: THREE.Group;
  private plateToastMesh!: THREE.Group;
  private mugCoffeeMesh!: THREE.Mesh;

  private pantryOpenAngle = 0;
  private pantryHeldBy: PlayerId | null = null;
  private eggsFreed = false;
  private breadFreed = false;
  private pantryUnlockedOnce = false;

  private panOnStove = false;
  private eggsInPan = false;
  private stovePilotTimer = 0;
  private stoveDialHeldBy: PlayerId | null = null;
  private eggCookProgress = 0;
  private eggsCooked = false;
  private sizzleSoundTimer = 0;

  private breadToasting = false;
  private toastProgress = 0;
  private toastReady = false;

  private coffeeBrewed = false;
  private coffeeReadyOnCounter = false;

  private plateHasEggs = false;
  private plateHasToast = false;
  private plateServed = false;
  private coffeeServed = false;
  private crateMoved = false;

  private victoryTriggered = false;
  private serveReminderShown = false;
  private time = 0;
  private coopHoldRecorded = { pantry: false, stove: false };

  private playersRef: Record<PlayerId, Player> | null = null;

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
    this.cameraMgr = cameraMgr;

    cameraMgr.setZones(APARTMENT_CAMERA_ZONES);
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
        if (p.id === 'egg_carton' && !this.eggsFreed && this.pantryOpenAngle < 0.7) {
          this.emitPantryLockedFeedback(playerId);
          return;
        }
        if (p.id === 'bread_loaf' && !this.breadFreed && this.pantryOpenAngle < 0.7) {
          this.emitPantryLockedFeedback(playerId);
          return;
        }
        this.carrySystem.tryPickUp(p, playerId);
      },
    );
    this.props.push(prop);
    this.interactionSystem.register(prop);
    return prop;
  }

  private emitPantryLockedFeedback(playerId: PlayerId): void {
    this.bus.emit('audio:sfx', { name: 'error', volume: 0.8 });
    this.bus.emit('dialogue:show', {
      id: `pantry-locked-${Date.now()}`,
      speaker: playerId === 'loki' ? 'Loki' : 'Manar',
      text: 'The sage cupboard snapped shut! Hold Space / B on it for me!',
      duration: 2.8,
    });
  }

  private lockPropAt(
    prop: PhysicsProp,
    stationName: string,
    x: number,
    y: number,
    z: number,
    visible = true,
  ): void {
    if (prop.heldBy) {
      this.carrySystem.releaseProp(prop.heldBy, false);
    }
    if (prop.coopHolders.size > 0) {
      for (const holder of Array.from(prop.coopHolders)) {
        this.carrySystem.releaseProp(holder, false);
      }
    }
    prop.lockedStation = stationName;
    prop.setCarriedState(true);
    prop.mesh.visible = visible;
    prop.body.setTranslation({ x, y, z }, true);
    prop.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    prop.body.setNextKinematicTranslation({ x, y, z });
    prop.body.setNextKinematicRotation({ x: 0, y: 0, z: 0, w: 1 });
    prop.mesh.position.set(x, y, z);
    prop.mesh.rotation.set(0, 0, 0);
  }

  private placePanOnStove(): void {
    if (this.panOnStove) return;
    const holder = this.fryingPan.heldBy;
    this.lockPropAt(this.fryingPan, 'stove', -1.95, -6, -3.72, false);
    this.panOnStove = true;
    this.worldRefs.stovePanVisual.visible = true;
    this.particles.emitBurst(
      this.worldRefs.panAnchorPos.x,
      1.1,
      this.worldRefs.panAnchorPos.z,
      '#cbd5e1',
      8,
      1.4,
      0.7,
    );
    this.bus.emit('audio:sfx', { name: 'clatter', volume: 0.9 });
    this.bus.emit('dialogue:show', {
      id: 'pan-placed',
      speaker: holder === 'manar' ? 'Manar' : 'Loki',
      text: 'Pan is on the burner! Bring the eggs and hold Space / B on the dial!',
      duration: 2.5,
    });
  }

  private crackEggsInPan(): void {
    if (!this.panOnStove || this.eggsInPan) return;
    this.eggsFreed = true;
    this.lockPropAt(this.eggCarton, 'consumed', -3.6, -6, -5, false);
    this.eggsInPan = true;
    this.stovePilotTimer = 4.5;
    this.worldRefs.stoveEggVisual.visible = true;
    this.particles.emitBurst(
      this.worldRefs.panAnchorPos.x,
      1.15,
      this.worldRefs.panAnchorPos.z,
      '#fef08a',
      12,
      1.8,
      0.9,
    );
    this.bus.emit('audio:sfx', { name: 'sizzle', volume: 1 });
  }

  private plateEggsFromStove(playerId: PlayerId | null): void {
    if (!this.eggsCooked || this.plateHasEggs) return;
    this.plateHasEggs = true;
    this.plateEggsMesh.visible = true;
    this.worldRefs.stoveEggVisual.visible = false;
    this.particles.emitBurst(
      this.worldRefs.panAnchorPos.x,
      1.2,
      this.worldRefs.panAnchorPos.z,
      '#fbbf24',
      10,
      2.0,
      0.8,
    );
    this.bus.emit('audio:sfx', { name: 'ding', volume: 0.95 });
    if (playerId) {
      this.bus.emit('player:reaction', { playerId, kind: 'happy' });
    }
  }

  private startBreadToasting(): void {
    if (this.breadToasting || this.toastReady) return;
    this.breadFreed = true;
    this.lockPropAt(this.breadLoaf, 'consumed', -3.1, -6, -5, false);
    this.breadToasting = true;
    this.toastProgress = 0;
    this.worldRefs.toasterBreadVisual.visible = true;
    this.particles.emitBurst(
      this.worldRefs.toasterPos.x,
      1.25,
      this.worldRefs.toasterPos.z,
      '#fde68a',
      8,
      1.4,
      0.7,
    );
    this.bus.emit('audio:sfx', { name: 'switch', volume: 0.9 });
  }

  private plateToastFromToaster(playerId: PlayerId | null): void {
    if (!this.toastReady || this.plateHasToast) return;
    const toasterPos = this.worldRefs.toasterPos;
    this.plateHasToast = true;
    this.plateToastMesh.visible = true;
    this.worldRefs.toasterBreadVisual.visible = false;
    this.particles.emitBurst(toasterPos.x, 1.35, toasterPos.z, '#f59e0b', 10, 2.0, 0.8);
    this.bus.emit('audio:sfx', { name: 'pickup', volume: 1 });
    if (playerId) {
      this.bus.emit('player:reaction', { playerId, kind: 'happy' });
    }
  }

  private brewCoffeeAtStation(playerId: PlayerId | null, consumeMilk: boolean): void {
    if (this.coffeeBrewed) return;
    const coffeePos = this.worldRefs.coffeeMakerPos;
    if (consumeMilk) {
      this.lockPropAt(this.milkCarton, 'consumed', -5, -6, 2, false);
    }
    this.coffeeBrewed = true;
    this.coffeeReadyOnCounter = true;
    this.mugCoffeeMesh.visible = true;
    this.worldRefs.coffeeLiquidVisual.visible = true;
    this.particles.emitBurst(coffeePos.x, 1.35, coffeePos.z, '#fde68a', 12, 1.4, 0.7);
    this.bus.emit('audio:sfx', { name: 'ding', volume: 0.9 });
    this.bus.emit('dialogue:show', {
      id: 'coffee-done',
      speaker: playerId === 'manar' ? 'Manar' : 'Loki',
      text: 'Coffee is brewed! Take the yellow mug to the dining table!',
      duration: 2.6,
    });
  }

  private serveItemAtDiningTable(kind: 'serving_plate' | 'coffee_mug', playerId: PlayerId | null): void {
    if (kind === 'serving_plate') {
      if (!this.plateHasEggs || !this.plateHasToast || this.plateServed) return;
      this.lockPropAt(this.servingPlate, 'served', 1.42, 0.94, 0.4, true);
      this.plateServed = true;
      this.particles.emitBurst(1.42, 1.1, 0.4, '#fbbf24', 14, 2.2, 0.9);
    } else {
      if (!this.coffeeBrewed || this.coffeeServed) return;
      this.lockPropAt(this.coffeeMug, 'served', 1.55, 1.03, 0.95, true);
      this.coffeeServed = true;
      this.particles.emitBurst(1.55, 1.2, 0.95, '#eab308', 14, 2.2, 0.9);
    }
    this.bus.emit('audio:sfx', { name: 'coop', volume: 1 });
    if (playerId) {
      this.bus.emit('player:reaction', { playerId, kind: 'happy' });
    }
  }

  private spawnProps(): void {
    // 1. Egg Carton (inside Spring-Loaded Sage Pantry Cupboard x=-3.4, z=-3.95)
    const eggGroup = new THREE.Group();
    const cartonTex = createLabelTexture('EGGS', '#fef08a', '#f59e0b', '#78350f');
    const cartonMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.18, 0.28),
      new THREE.MeshStandardMaterial({ map: cartonTex, roughness: 0.7 }),
    );
    cartonMesh.castShadow = true;
    eggGroup.add(cartonMesh);
    this.eggCarton = this.createProp('egg_carton', 'Egg Carton', eggGroup, 0.21, 0.09, 0.14, -3.66, 1.08, -3.95, 0.8);

    // 2. Bread Loaf (inside Spring-Loaded Sage Pantry Cupboard)
    const breadGroup = new THREE.Group();
    const breadMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.19, 0.24),
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.82 }),
    );
    breadMesh.castShadow = true;
    const breadWrap = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.2, 0.25),
      new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.6 }),
    );
    breadGroup.add(breadMesh, breadWrap);
    this.breadLoaf = this.createProp('bread_loaf', 'Bread Loaf', breadGroup, 0.18, 0.095, 0.12, -3.14, 1.08, -3.95, 0.7);

    // 3. Milk Carton (on Peninsula Counter near Coffee Station)
    const milkGroup = new THREE.Group();
    const milkTex = createLabelTexture('MILK', '#f8fafc', '#38bdf8', '#0f172a');
    const milkBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.38, 0.24),
      new THREE.MeshStandardMaterial({ map: milkTex, roughness: 0.45 }),
    );
    milkBody.castShadow = true;
    const milkRoof = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.14, 4),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.45 }),
    );
    milkRoof.rotation.y = Math.PI / 4;
    milkRoof.position.y = 0.25;
    milkGroup.add(milkBody, milkRoof);
    this.milkCarton = this.createProp('milk_carton', 'Milk Carton', milkGroup, 0.12, 0.21, 0.12, -5.2, 1.15, 2.85, 1.05);

    // 4. Frying Pan (on Peninsula Breakfast Bar)
    const panGroup = new THREE.Group();
    const panMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.7 });
    const panDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.23, 0.08, 20), panMat);
    panDisc.castShadow = true;
    const panHandle = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.07), panMat);
    panHandle.position.set(0.32, 0.02, 0);
    panGroup.add(panDisc, panHandle);
    this.fryingPan = this.createProp('frying_pan', 'Frying Pan', panGroup, 0.27, 0.06, 0.27, -4.45, 1.02, 2.85, 1.25);

    // 5. Serving Plate (on Peninsula Counter)
    const plateGroup = new THREE.Group();
    const plateMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2, metalness: 0.08 });
    const plateBase = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.23, 0.05, 24), plateMat);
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
    this.servingPlate = this.createProp('serving_plate', 'Serving Plate', plateGroup, 0.29, 0.06, 0.29, -3.75, 1.02, 2.85, 0.9);

    // 6. Coffee Mug (on Left Coffee Station Oak Rack beside Coffee Maker)
    const mugGroup = new THREE.Group();
    const mugBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.125, 0.105, 0.23, 16),
      new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.28 }),
    );
    mugBody.castShadow = true;
    this.mugCoffeeMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.105, 0.02, 16),
      new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.2 }),
    );
    this.mugCoffeeMesh.position.y = 0.11;
    this.mugCoffeeMesh.visible = false;
    mugGroup.add(mugBody, this.mugCoffeeMesh);
    this.coffeeMug = this.createProp('coffee_mug', 'Coffee Mug', mugGroup, 0.125, 0.125, 0.125, -5.85, 1.08, 1.25, 0.75);

    // 7. Heavy 2-Player Moving Crate blocking the Hallway Doorway (x=5.65, z=-1.9)
    const crateGroup = new THREE.Group();
    const crateBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 0.85, 1.0),
      new THREE.MeshStandardMaterial({ color: '#c2854b', roughness: 0.78 }),
    );
    crateBox.castShadow = true;
    crateBox.receiveShadow = true;
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.5 });
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.15, 1.03), stripeMat);
    const handleL = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.14, 0.42),
      new THREE.MeshStandardMaterial({ color: '#1e293b' }),
    );
    handleL.position.set(-0.54, 0.08, 0);
    const handleR = handleL.clone();
    handleR.position.set(0.54, 0.08, 0);
    crateGroup.add(crateBox, stripe, handleL, handleR);
    this.heavyCrate = this.createProp('heavy_crate', 'Heavy Crate', crateGroup, 0.53, 0.43, 0.5, 5.65, 0.46, -1.9, 8.5, true);

    // Extra reference-matched physics props: 2 wooden Peninsula Stools, Banana Peel, Step Stool, Grocery Basket
    const woodMat = new THREE.MeshStandardMaterial({ color: '#b87038', roughness: 0.65 });
    for (const [sx, sz, idx] of [[-5.05, 1.95, 1], [-4.05, 1.95, 2]] as const) {
      const stool = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.42), woodMat);
      seat.position.y = 0.25;
      seat.castShadow = true;
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.16, 0.46, 10),
        new THREE.MeshStandardMaterial({ color: '#39324c', roughness: 0.6 }),
      );
      post.castShadow = true;
      stool.add(seat, post);
      this.createProp(`stool_${idx}`, 'Barstool', stool, 0.21, 0.26, 0.21, sx, 0.3, sz, 2.0);
    }

    const banana = new THREE.Mesh(
      new THREE.ConeGeometry(0.13, 0.2, 6),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.45 }),
    );
    banana.scale.set(1.3, 0.4, 1.1);
    banana.castShadow = true;
    this.createProp('banana_peel', 'Banana Peel', banana, 0.14, 0.08, 0.14, -2.75, 0.12, -1.35, 0.35);

    const stepStool = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.26, 0.34), woodMat);
    stepStool.castShadow = true;
    this.createProp('step_stool', 'Step Stool', stepStool, 0.22, 0.13, 0.17, -4.35, 0.18, -3.15, 1.5);

    const basketMesh = instantiateKenneyModel('shopping-basket', { targetHeight: 0.32, centerXZ: true, centerY: true });
    this.createProp('kitchen_basket', 'Grocery Basket', basketMesh, 0.22, 0.16, 0.22, 4.1, 0.2, 2.2, 0.9);
  }

  private registerStations(): void {
    const stovePos = { x: -1.65, y: 0.9, z: -3.25 };
    const stoveStation: StationInteractable = {
      id: 'station_stove',
      label: 'Stove',
      priority: 4,
      getPosition: () => stovePos,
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
          this.placePanOnStove();
        } else if (this.panOnStove && !this.eggsInPan && held === 'egg_carton') {
          this.crackEggsInPan();
        } else if (this.panOnStove && this.eggsInPan && !this.eggsCooked) {
          this.stovePilotTimer = 4.5;
          this.bus.emit('audio:sfx', { name: 'switch', volume: 0.9 });
        } else if (this.eggsCooked && !this.plateHasEggs && held === 'serving_plate') {
          this.plateEggsFromStove(playerId);
        }
      },
    };
    this.interactionSystem.register(stoveStation);

    const toasterPos = this.worldRefs.toasterPos;
    const toasterStation: StationInteractable = {
      id: 'station_toaster',
      label: 'Toaster',
      priority: 4,
      getPosition: () => ({ x: toasterPos.x, y: 0.95, z: -3.3 }),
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
          this.startBreadToasting();
        } else if (this.toastReady && !this.plateHasToast && held === 'serving_plate') {
          this.plateToastFromToaster(playerId);
        }
      },
    };
    this.interactionSystem.register(toasterStation);

    const coffeePos = this.worldRefs.coffeeMakerPos;
    const coffeeStation: StationInteractable = {
      id: 'station_coffee',
      label: 'Coffee Maker',
      priority: 4,
      getPosition: () => ({ x: coffeePos.x + 0.55, y: 0.95, z: coffeePos.z }),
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
        this.brewCoffeeAtStation(playerId, held === 'milk_carton');
      },
    };
    this.interactionSystem.register(coffeeStation);

    const tablePos = this.worldRefs.diningTableTopPos;
    const diningStation: StationInteractable = {
      id: 'station_dining_table',
      label: 'Dining Table',
      priority: 5,
      getPosition: () => ({ x: tablePos.x, y: tablePos.y, z: tablePos.z }),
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
          this.serveItemAtDiningTable('serving_plate', playerId);
        } else if (held === 'coffee_mug') {
          this.serveItemAtDiningTable('coffee_mug', playerId);
        }
      },
    };
    this.interactionSystem.register(diningStation);
  }

  setPlayersRef(players: Record<PlayerId, Player>): void {
    this.playersRef = players;
  }

  private getHeldId(playerId: PlayerId): string | null {
    return this.playersRef?.[playerId]?.getCarryProp()?.id ?? null;
  }

  private processAutomaticPlacements(): void {
    // 1. Frying Pan -> Stove (carried near stove front OR dropped/tossed on stove top)
    if (!this.panOnStove) {
      const panT = this.fryingPan.body.translation();
      const carriedNearStove =
        this.fryingPan.heldBy !== null &&
        Math.hypot(panT.x - -1.65, panT.z - -3.25) < 1.35;
      const droppedOnStove =
        this.fryingPan.heldBy === null &&
        panT.y > 0.45 &&
        Math.hypot(panT.x - -1.65, panT.z - -3.72) < 1.1;
      if (carriedNearStove || droppedOnStove) {
        this.placePanOnStove();
      }
    }

    // 2. Egg Carton -> Stove (once pan is placed)
    if (this.panOnStove && !this.eggsInPan) {
      const eggT = this.eggCarton.body.translation();
      const carriedNearStove =
        this.eggCarton.heldBy !== null &&
        Math.hypot(eggT.x - -1.65, eggT.z - -3.25) < 1.35;
      const droppedOnStove =
        this.eggCarton.heldBy === null &&
        eggT.y > 0.45 &&
        Math.hypot(eggT.x - -1.65, eggT.z - -3.72) < 1.1;
      if (carriedNearStove || droppedOnStove) {
        this.crackEggsInPan();
      }
    }

    // 3. Bread Loaf -> Toaster
    const toasterPos = this.worldRefs.toasterPos;
    if (!this.breadToasting && !this.toastReady) {
      const breadT = this.breadLoaf.body.translation();
      const carriedNearToaster =
        this.breadLoaf.heldBy !== null &&
        Math.hypot(breadT.x - toasterPos.x, breadT.z - -3.3) < 1.3;
      const droppedOnToaster =
        this.breadLoaf.heldBy === null &&
        breadT.y > 0.45 &&
        Math.hypot(breadT.x - toasterPos.x, breadT.z - toasterPos.z) < 1.05;
      if (carriedNearToaster || droppedOnToaster) {
        this.startBreadToasting();
      }
    }

    // 4. Milk Carton -> Coffee Maker
    const coffeePos = this.worldRefs.coffeeMakerPos;
    if (!this.coffeeBrewed) {
      const milkT = this.milkCarton.body.translation();
      const carriedNearCoffee =
        this.milkCarton.heldBy !== null &&
        Math.hypot(milkT.x - (coffeePos.x + 0.55), milkT.z - coffeePos.z) < 1.3;
      const droppedOnCoffee =
        this.milkCarton.heldBy === null &&
        milkT.y > 0.45 &&
        Math.hypot(milkT.x - coffeePos.x, milkT.z - coffeePos.z) < 1.05;
      if (carriedNearCoffee || droppedOnCoffee) {
        this.brewCoffeeAtStation(this.milkCarton.heldBy, true);
      }
    }

    // 5. Auto-plating when carrying (or placing) Serving Plate near Stove / Toaster
    if (!this.plateServed) {
      const plateT = this.servingPlate.body.translation();
      const holder = this.servingPlate.heldBy;
      if (this.eggsCooked && !this.plateHasEggs) {
        const nearStove =
          holder !== null
            ? Math.hypot(plateT.x - -1.65, plateT.z - -3.25) < 1.35
            : plateT.y > 0.45 && Math.hypot(plateT.x - -1.65, plateT.z - -3.72) < 1.1;
        if (nearStove) {
          this.plateEggsFromStove(holder);
        }
      }
      if (this.toastReady && !this.plateHasToast) {
        const nearToaster =
          holder !== null
            ? Math.hypot(plateT.x - toasterPos.x, plateT.z - -3.3) < 1.35
            : plateT.y > 0.45 && Math.hypot(plateT.x - toasterPos.x, plateT.z - toasterPos.z) < 1.05;
        if (nearToaster) {
          this.plateToastFromToaster(holder);
        }
      }
    }

    // 6. Auto-serving onto Dining Table rectangle (0.13..2.17 x -0.17..1.47)
    if (this.plateHasEggs && this.plateHasToast && !this.plateServed) {
      const plateT = this.servingPlate.body.translation();
      const dist = distToRectXZ(plateT.x, plateT.z, 0.13, 2.17, -0.17, 1.47);
      const carriedNear = this.servingPlate.heldBy !== null && dist < 0.78;
      const droppedOnTable = this.servingPlate.heldBy === null && plateT.y > 0.55 && dist < 0.55;
      if (carriedNear || droppedOnTable) {
        this.serveItemAtDiningTable('serving_plate', this.servingPlate.heldBy);
      }
    }

    if (this.coffeeBrewed && !this.coffeeServed) {
      const mugT = this.coffeeMug.body.translation();
      const dist = distToRectXZ(mugT.x, mugT.z, 0.13, 2.17, -0.17, 1.47);
      const carriedNear = this.coffeeMug.heldBy !== null && dist < 0.78;
      const droppedOnTable = this.coffeeMug.heldBy === null && mugT.y > 0.55 && dist < 0.55;
      if (carriedNear || droppedOnTable) {
        this.serveItemAtDiningTable('coffee_mug', this.coffeeMug.heldBy);
      }
    }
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

    // Gentle sleeping black cat breathing animation
    this.worldRefs.catGroup.scale.y = 1 + Math.sin(this.time * 2.2) * 0.04;

    const lPos = loki.getPosition();
    const mPos = manar.getPosition();
    const hPos = this.worldRefs.pantryHandlePos;

    const lokiNearPantry = Math.hypot(lPos.x - hPos.x, lPos.z - hPos.z) < 1.45;
    const manarNearPantry = Math.hypot(mPos.x - hPos.x, mPos.z - hPos.z) < 1.45;

    const lokiHoldingPantry = lokiNearPantry && lokiContextHeld;
    const manarHoldingPantry = manarNearPantry && manarContextHeld;

    this.pantryHeldBy = lokiHoldingPantry ? 'loki' : manarHoldingPantry ? 'manar' : null;
    const targetDoorAngle = this.pantryHeldBy ? 1.75 : 0;
    this.pantryOpenAngle = damp(this.pantryOpenAngle, targetDoorAngle, this.pantryHeldBy ? 9 : 14, dt);
    this.worldRefs.pantryDoorPivot.rotation.y = -this.pantryOpenAngle;

    if (this.pantryOpenAngle > 1.0 && !this.coopHoldRecorded.pantry) {
      this.coopHoldRecorded.pantry = true;
      this.bus.emit('audio:sfx', { name: 'coop', volume: 0.9 });
      this.bus.emit('chaos:bump', { type: 'coop' });
    }

    // Track each pantry item independently so dropping one on the floor never re-locks Objective 1
    const eggT = this.eggCarton.body.translation();
    if (this.eggCarton.heldBy !== null || this.eggCarton.lockedStation !== null || eggT.z > -3.4) {
      this.eggsFreed = true;
    }
    const breadT = this.breadLoaf.body.translation();
    if (this.breadLoaf.heldBy !== null || this.breadLoaf.lockedStation !== null || breadT.z > -3.4) {
      this.breadFreed = true;
    }
    if (this.eggsFreed && this.breadFreed) {
      this.pantryUnlockedOnce = true;
    }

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
        this.particles.emitBurst(
          this.worldRefs.panAnchorPos.x,
          1.15,
          this.worldRefs.panAnchorPos.z,
          '#ffffff',
          4,
          0.9,
          0.65,
          1.8,
        );
      }

      if (this.eggCookProgress >= 1) {
        this.eggsCooked = true;
        this.bus.emit('audio:sfx', { name: 'ding', volume: 1 });
        this.particles.emitBurst(
          this.worldRefs.panAnchorPos.x,
          1.25,
          this.worldRefs.panAnchorPos.z,
          '#fbbf24',
          16,
          2.2,
          0.9,
        );
        this.bus.emit('dialogue:show', {
          id: 'eggs-done',
          speaker: 'Loki',
          text: 'Eggs are ready! Bring the Serving Plate over to the stove!',
          duration: 2.8,
        });
      }
    }

    if (this.breadToasting && !this.toastReady) {
      this.toastProgress = Math.min(1, this.toastProgress + dt * 0.32);
      this.worldRefs.toasterBreadVisual.position.y =
        this.worldRefs.toasterPos.y + 0.24 + (this.toastProgress < 0.95 ? 0 : 0.16);
      if (this.toastProgress >= 1) {
        this.toastReady = true;
        this.breadToasting = false;
        this.worldRefs.toasterBreadVisual.position.y = this.worldRefs.toasterPos.y + 0.4;
        this.particles.emitBurst(
          this.worldRefs.toasterPos.x,
          1.38,
          this.worldRefs.toasterPos.z,
          '#f59e0b',
          10,
          1.8,
          0.8,
        );
        this.bus.emit('audio:sfx', { name: 'ding', volume: 1 });
      }
    }

    // Automatic object placement on key appliances, serving table, and hallway pad
    this.processAutomaticPlacements();

    const crateT = this.heavyCrate.body.translation();
    const dropZ = this.worldRefs.crateDropZonePos;
    if (!this.crateMoved) {
      const inHallwayPad =
        Math.hypot(crateT.x - dropZ.x, crateT.z - dropZ.z) < 1.35 ||
        (crateT.x >= 6.65 && Math.abs(crateT.z - dropZ.z) < 1.2);
      if (inHallwayPad) {
        this.lockPropAt(this.heavyCrate, 'hallway_pad', dropZ.x, 0.45, dropZ.z, true);
        this.crateMoved = true;
        this.bus.emit('audio:sfx', { name: 'coop', volume: 1 });
        this.particles.emitBurst(dropZ.x, 0.9, dropZ.z, '#34d399', 18, 2.5, 1.0);
        this.bus.emit('dialogue:show', {
          id: 'crate-cleared',
          speaker: 'Manar',
          text: 'Hallway is clear! Crate parked right on the pad!',
          duration: 3.0,
        });
      }
    }

    const obj1Done = this.pantryUnlockedOnce;
    const obj2Done =
      this.eggsCooked && this.toastReady && this.coffeeBrewed && this.plateHasEggs && this.plateHasToast;
    const obj3Done = this.crateMoved && this.plateServed && this.coffeeServed;

    this.updateBeacon(obj1Done, obj2Done, obj3Done);

    if (this.plateServed && this.coffeeServed && !this.crateMoved && !this.serveReminderShown) {
      this.serveReminderShown = true;
      this.bus.emit('dialogue:show', {
        id: 'crate-reminder',
        speaker: 'Loki',
        text: 'Table is set! Carry the Heavy Crate onto the orange hallway pad to finish!',
        duration: 3.2,
      });
    }

    if (obj1Done && obj2Done && obj3Done && !this.victoryTriggered) {
      this.victoryTriggered = true;
      this.bus.emit('audio:sfx', { name: 'victory', volume: 1 });
      this.particles.emitBurst(1.15, 1.5, 0.65, '#f59e0b', 22, 3.6, 1.1, 3.6);
      this.particles.emitBurst(1.0, 1.5, 0.5, '#f472b6', 22, 3.6, 1.1, 3.6);
      this.bus.emit('dialogue:show', {
        id: 'victory-quip',
        speaker: 'Loki',
        text: 'Breakfast is served—and the cat did not even wake up!',
        duration: 4.0,
      });
    }

    for (const p of this.props) {
      p.syncVisual();
    }

    const objectives: ObjectiveItem[] = [
      {
        id: 'obj_pantry',
        title: 'Raid the Spring Cupboard',
        detail: `Hold the sage cupboard open while your partner grabs Eggs (${this.eggsFreed ? 'Done' : 'Inside'}) & Bread (${this.breadFreed ? 'Done' : 'Inside'}).`,
        completed: obj1Done,
        active: !obj1Done,
        coopHint: 'Hold Space / B at Cupboard',
      },
      {
        id: 'obj_cook',
        title: 'Cook Eggs, Toast & Coffee',
        detail: `Eggs (${Math.round(this.eggCookProgress * 100)}%) · Toast (${this.toastReady ? 'Done' : this.breadToasting ? 'Toasting' : 'Waiting'}) · Coffee (${this.coffeeBrewed ? 'Brewed' : 'Brew'}) · Plate both!`,
        completed: obj2Done,
        active: obj1Done && !obj2Done,
        coopHint: 'Hold Space / B at Stove Dial for Turbo Heat',
      },
      {
        id: 'obj_serve',
        title: 'Move Crate & Serve Table',
        detail: `Crate (${this.crateMoved ? 'Parked' : 'Move'}) · Plate (${this.plateServed ? 'Served' : 'Serve'}) · Coffee (${this.coffeeServed ? 'Served' : 'Serve'})`,
        completed: obj3Done,
        active: obj1Done && obj2Done && !obj3Done,
        coopHint: 'Both press E / Enter on Heavy Crate',
      },
    ];

    const contextPromptLoki = lokiNearPantry
      ? 'Hold Cupboard Open'
      : lokiNearStove && this.eggsInPan && !this.eggsCooked
        ? 'Hold Stove Turbo Dial'
        : null;

    const contextPromptManar = manarNearPantry
      ? 'Hold Cupboard Open'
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

  private updateBeacon(obj1Done: boolean, obj2Done: boolean, obj3Done: boolean): void {
    const bobY = Math.sin(this.time * 4.2) * 0.14;
    if (!obj1Done) {
      this.worldRefs.beaconGroup.position.set(-3.4, 2.45 + bobY, -3.65);
    } else if (!obj2Done) {
      if (!this.panOnStove || !this.eggsCooked) {
        this.worldRefs.beaconGroup.position.set(-1.65, 2.2 + bobY, -3.75);
      } else if (!this.toastReady) {
        this.worldRefs.beaconGroup.position.set(this.worldRefs.toasterPos.x, 1.9 + bobY, this.worldRefs.toasterPos.z);
      } else if (!this.coffeeBrewed) {
        this.worldRefs.beaconGroup.position.set(
          this.worldRefs.coffeeMakerPos.x,
          1.9 + bobY,
          this.worldRefs.coffeeMakerPos.z,
        );
      } else {
        const pt = this.servingPlate.body.translation();
        this.worldRefs.beaconGroup.position.set(pt.x, pt.y + 1.1 + bobY, pt.z);
      }
    } else if (!obj3Done) {
      if (!this.crateMoved) {
        const ct = this.heavyCrate.body.translation();
        this.worldRefs.beaconGroup.position.set(ct.x, ct.y + 1.3 + bobY, ct.z);
      } else {
        this.worldRefs.beaconGroup.position.set(
          this.worldRefs.diningTableTopPos.x,
          2.1 + bobY,
          this.worldRefs.diningTableTopPos.z,
        );
      }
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
    this.eggsFreed = false;
    this.breadFreed = false;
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
    this.serveReminderShown = false;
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

  dispose(): void {
    this.scene.remove(this.worldRefs.worldRoot);
    for (const body of this.worldRefs.staticBodies) {
      this.physics.world.removeRigidBody(body);
    }
    for (const prop of this.props) {
      this.scene.remove(prop.mesh);
      this.physics.world.removeRigidBody(prop.body);
    }
    this.interactionSystem.clear();
    this.cameraMgr.clearOccludables();
  }
}
