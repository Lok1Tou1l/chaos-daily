import * as THREE from 'three';
import type { EpisodeUpdateResult, GameEpisode } from '../../core/Episode';
import type { EventBus } from '../../core/EventBus';
import type { EpisodeId, Interactable, ObjectiveItem, PlayerId } from '../../core/types';
import type { ParticleSystem } from '../../gameplay/ParticleSystem';
import type { InteractionSystem } from '../../interaction/InteractionSystem';
import type { CarrySystem } from '../../physics/CarrySystem';
import { PhysicsProp } from '../../physics/PhysicsObject';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import type { Player } from '../../players/Player';
import type { CameraManager } from '../../rendering/CameraManager';
import { MINISHOP_CAMERA_ZONES } from '../../rendering/CameraZone';
import { instantiateKenneyModel } from '../../rendering/KenneyAssets';
import { createLabelTexture } from '../../rendering/ProceduralTextures';
import { damp } from '../../utils/MathUtils';
import { buildMiniShopWorld, type MiniShopWorldRefs } from './MiniShopWorld';

interface ShopStationInteractable extends Interactable {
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

const GROCERY_IDS = new Set(['bread_item', 'fruit_item', 'cans_item', 'icecream_tub']);

export class MiniShopEpisode implements GameEpisode {
  readonly id: EpisodeId = 'minishop';
  readonly title = 'Mini-Shop Mayhem';
  readonly subtitle = 'Rescue frozen ice cream, haul the heavy restock pallet, and ring up your groceries!';
  readonly bounds = { minX: -6.05, maxX: 8.1, minZ: -4.15, maxZ: 3.95 };
  readonly spawnLoki = new THREE.Vector3(-2.8, 0, -0.5);
  readonly spawnManar = new THREE.Vector3(-0.2, 0, -0.5);

  private scene: THREE.Scene;
  private physics: PhysicsWorld;
  private bus: EventBus;
  private carrySystem: CarrySystem;
  private interactionSystem: InteractionSystem;
  private particles: ParticleSystem;
  private cameraMgr: CameraManager;
  readonly worldRefs: MiniShopWorldRefs;

  readonly props: PhysicsProp[] = [];
  private breadProp!: PhysicsProp;
  private fruitProp!: PhysicsProp;
  private cansProp!: PhysicsProp;
  private iceCreamProp!: PhysicsProp;
  private heavyPallet!: PhysicsProp;

  private freezerOpenAngle = 0;
  private freezerHeldBy: PlayerId | null = null;
  private iceCreamFreed = false;

  private deliveredItems = new Set<string>();
  private scanProgress = 0;
  private registerHeldBy: PlayerId | null = null;
  private orderScanned = false;
  private palletMoved = false;

  private victoryTriggered = false;
  private palletReminderShown = false;
  private time = 0;
  private coopHoldRecorded = { freezer: false, register: false };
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

    cameraMgr.setZones(MINISHOP_CAMERA_ZONES);
    this.worldRefs = buildMiniShopWorld(scene, physics, maxAnisotropy, cameraMgr);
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
    mass = 1.0,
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
        throwStrength: heavyCoop ? 2.4 : 8.4,
      },
      (p, playerId) => {
        if (p.id === 'icecream_tub' && !this.iceCreamFreed) {
          // Freezer lid opens toward negative X rotation (0 -> -1.35 rad), so use Math.abs!
          if (Math.abs(this.freezerOpenAngle) < 0.7) {
            this.bus.emit('audio:sfx', { name: 'error', volume: 0.8 });
            this.bus.emit('dialogue:show', {
              id: `freezer-locked-${Date.now()}`,
              speaker: playerId === 'loki' ? 'Loki' : 'Manar',
              text: 'The freezer lid is jammed shut! Hold Space / B on it for me!',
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

  private lockPropAt(prop: PhysicsProp, stationName: string, x: number, y: number, z: number): void {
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
    prop.body.setTranslation({ x, y, z }, true);
    prop.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    prop.body.setNextKinematicTranslation({ x, y, z });
    prop.body.setNextKinematicRotation({ x: 0, y: 0, z: 0, w: 1 });
    prop.mesh.position.set(x, y, z);
    prop.mesh.rotation.set(0, 0, 0);
  }

  private placeGroceryOnBelt(prop: PhysicsProp, playerId: PlayerId | null): void {
    if (this.deliveredItems.has(prop.id)) return;
    if (prop.id === 'icecream_tub') {
      this.iceCreamFreed = true;
    }

    const checkoutPos = this.worldRefs.checkoutPos;
    const slotIdx = this.deliveredItems.size;
    const offsets = [
      [-0.45, 0.08, -0.2],
      [-0.05, 0.08, 0.18],
      [0.32, 0.08, -0.18],
      [0.05, 0.08, -0.28],
    ];
    const [ox, oy, oz] = offsets[slotIdx % offsets.length];
    const tx = checkoutPos.x + ox;
    const ty = checkoutPos.y + oy;
    const tz = checkoutPos.z + oz;

    this.lockPropAt(prop, 'checkout', tx, ty, tz);
    this.deliveredItems.add(prop.id);

    this.particles.emitBurst(tx, ty + 0.25, tz, '#fbbf24', 12, 2.0, 0.8);
    this.bus.emit('audio:sfx', { name: 'ding', volume: 0.95 });
    if (playerId) {
      this.bus.emit('player:reaction', { playerId, kind: 'happy' });
    }

    if (this.deliveredItems.size === 4) {
      this.bus.emit('dialogue:show', {
        id: 'all-groceries-belt',
        speaker: 'Manar',
        text: 'All 4 groceries are on the belt! Ring up the Cash Register!',
        duration: 3.0,
      });
    }
  }

  private spawnProps(): void {
    // 1. Fresh Baguette Loaf (in front of Bakery display)
    const breadGroup = new THREE.Group();
    const baguette = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.11, 0.24, 6, 10),
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.78 }),
    );
    baguette.rotation.z = Math.PI / 2;
    baguette.castShadow = true;
    breadGroup.add(baguette);
    this.breadProp = this.createProp('bread_item', 'Fresh Baguette', breadGroup, 0.23, 0.11, 0.12, -4.75, 0.65, -2.85, 0.75);

    // 2. Juicy Fruit Crate (by Produce display)
    const fruitTex = createLabelTexture('FRUIT', '#dcfce7', '#22c55e', '#14532d');
    const fruitBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.22, 0.3),
      new THREE.MeshStandardMaterial({ map: fruitTex, roughness: 0.65 }),
    );
    fruitBox.castShadow = true;
    this.fruitProp = this.createProp('fruit_item', 'Fruit Basket', fruitBox, 0.19, 0.11, 0.15, -2.35, 0.65, -2.85, 0.9);

    // 3. Fizzy Soda Pack (by Cans shelf)
    const sodaTex = createLabelTexture('SODA', '#ffe4e6', '#fb7185', '#881337');
    const sodaBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.24, 0.26),
      new THREE.MeshStandardMaterial({ map: sodaTex, roughness: 0.45 }),
    );
    sodaBox.castShadow = true;
    this.cansProp = this.createProp('cans_item', 'Soda Six-Pack', sodaBox, 0.17, 0.12, 0.13, -0.95, 0.78, -2.55, 1.0);

    // 4. Ice Cream Tub (inside the Spring-Loaded Glass Freezer!)
    const iceTex = createLabelTexture('GELATO', '#e0f2fe', '#38bdf8', '#0c4a6e');
    const iceTub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.13, 0.22, 16),
      new THREE.MeshStandardMaterial({ map: iceTex, roughness: 0.4 }),
    );
    iceTub.castShadow = true;
    this.iceCreamProp = this.createProp('icecream_tub', 'Gelato Tub', iceTub, 0.16, 0.11, 0.16, -4.85, 0.55, 1.95, 0.85);

    // 5. Heavy 2-Player Restock Pallet (middle shop aisle)
    const palletGroup = new THREE.Group();
    const palletBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.18, 0.95),
      new THREE.MeshStandardMaterial({ color: '#a16207', roughness: 0.8 }),
    );
    palletBase.position.y = -0.22;
    palletBase.castShadow = true;
    const stackBoxes = instantiateKenneyModel('display-small', { targetHeight: 0.62, centerXZ: true });
    stackBoxes.position.y = -0.13;
    const handleL = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.16, 0.42),
      new THREE.MeshStandardMaterial({ color: '#0284c7' }),
    );
    handleL.position.set(-0.56, 0.04, 0);
    const handleR = handleL.clone();
    handleR.position.set(0.56, 0.04, 0);
    palletGroup.add(palletBase, stackBoxes, handleL, handleR);
    this.heavyPallet = this.createProp('heavy_pallet', 'Restock Pallet', palletGroup, 0.55, 0.38, 0.48, 1.45, 0.42, 2.35, 8.5, true);

    // 6. Slapstick Kenney Mini-Shop Props (Shopping Cart & Shopping Basket)
    const cartMesh = instantiateKenneyModel('shopping-cart', { targetHeight: 0.85, centerXZ: true, centerY: true });
    this.createProp('shop_cart', 'Mini Cart', cartMesh, 0.25, 0.42, 0.34, 4.65, 0.44, 2.65, 2.2);

    const basketMesh = instantiateKenneyModel('shopping-basket', { targetHeight: 0.34, centerXZ: true, centerY: true });
    this.createProp('shop_basket', 'Shop Basket', basketMesh, 0.22, 0.17, 0.22, -3.15, 0.22, 2.55, 0.85);
  }

  private registerStations(): void {
    const checkoutPos = this.worldRefs.checkoutPos;
    const checkoutStation: ShopStationInteractable = {
      id: 'station_checkout',
      label: 'Checkout Belt',
      priority: 5,
      getPosition: () => ({ x: checkoutPos.x, y: checkoutPos.y, z: checkoutPos.z }),
      canInteract: (playerId) => {
        const held = this.getHeldId(playerId);
        return held !== null && GROCERY_IDS.has(held);
      },
      getPrompt: (playerId) => {
        const held = this.getHeldId(playerId);
        if (held === 'bread_item') return 'Place Baguette on Belt';
        if (held === 'fruit_item') return 'Place Fruit Basket on Belt';
        if (held === 'cans_item') return 'Place Soda Pack on Belt';
        if (held === 'icecream_tub') return 'Place Gelato on Belt';
        return 'Drop Grocery on Counter';
      },
      interact: (playerId) => {
        const prop = this.playersRef?.[playerId]?.getCarryProp();
        if (!prop || !GROCERY_IDS.has(prop.id)) return;
        this.placeGroceryOnBelt(prop, playerId);
      },
    };
    this.interactionSystem.register(checkoutStation);
  }

  setPlayersRef(players: Record<PlayerId, Player>): void {
    this.playersRef = players;
  }

  private getHeldId(playerId: PlayerId): string | null {
    return this.playersRef?.[playerId]?.getCarryProp()?.id ?? null;
  }

  private processAutomaticPlacements(): void {
    // Checkout counter spans x: 2.25..4.65, z: -1.225..-0.075
    const groceries = [this.breadProp, this.fruitProp, this.cansProp, this.iceCreamProp];
    for (const prop of groceries) {
      if (this.deliveredItems.has(prop.id) || prop.lockedStation === 'checkout') continue;
      const t = prop.body.translation();
      const dist = distToRectXZ(t.x, t.z, 2.25, 4.65, -1.225, -0.075);
      const carriedNear = prop.heldBy !== null && dist < 0.85;
      const droppedOnCounter = prop.heldBy === null && t.y > 0.45 && dist < 0.55;
      if (carriedNear || droppedOnCounter) {
        this.placeGroceryOnBelt(prop, prop.heldBy);
      }
    }
  }

  update(
    dt: number,
    loki: Player,
    manar: Player,
    lokiContextHeld: boolean,
    manarContextHeld: boolean,
  ): EpisodeUpdateResult {
    this.time += dt;

    const lPos = loki.getPosition();
    const mPos = manar.getPosition();

    // 1. Co-op Spring Freezer Lid Hold
    const fPos = this.worldRefs.freezerHandlePos;
    const lokiNearFreezer = Math.hypot(lPos.x - fPos.x, lPos.z - fPos.z) < 1.5;
    const manarNearFreezer = Math.hypot(mPos.x - fPos.x, mPos.z - fPos.z) < 1.5;

    const lokiHoldingFreezer = lokiNearFreezer && lokiContextHeld;
    const manarHoldingFreezer = manarNearFreezer && manarContextHeld;
    this.freezerHeldBy = lokiHoldingFreezer ? 'loki' : manarHoldingFreezer ? 'manar' : null;

    const targetLid = this.freezerHeldBy ? -1.35 : 0;
    this.freezerOpenAngle = damp(this.freezerOpenAngle, targetLid, this.freezerHeldBy ? 10 : 14, dt);
    this.worldRefs.freezerLidPivot.rotation.x = this.freezerOpenAngle;

    if (Math.abs(this.freezerOpenAngle) > 0.8 && !this.coopHoldRecorded.freezer) {
      this.coopHoldRecorded.freezer = true;
      this.bus.emit('audio:sfx', { name: 'coop', volume: 0.9 });
      this.bus.emit('chaos:bump', { type: 'coop' });
    }

    const iceT = this.iceCreamProp.body.translation();
    if (
      this.iceCreamProp.heldBy !== null ||
      this.iceCreamProp.lockedStation !== null ||
      Math.hypot(iceT.x - -4.85, iceT.z - 1.95) > 1.0
    ) {
      this.iceCreamFreed = true;
    }

    // Automatic placement for groceries onto the Checkout Belt
    this.processAutomaticPlacements();

    // 2. Heavy Restock Pallet Co-op Delivery (automatic snap onto the Storage Bay blue pad)
    const palletT = this.heavyPallet.body.translation();
    const dropZ = this.worldRefs.palletDropZonePos;
    if (!this.palletMoved) {
      const inStoragePad =
        Math.hypot(palletT.x - dropZ.x, palletT.z - dropZ.z) < 1.4 ||
        (palletT.x >= 6.55 && palletT.z >= -3.1 && palletT.z <= -0.15);
      if (inStoragePad) {
        this.lockPropAt(this.heavyPallet, 'storage_pad', dropZ.x, 0.42, dropZ.z);
        this.palletMoved = true;
        this.bus.emit('audio:sfx', { name: 'coop', volume: 1 });
        this.particles.emitBurst(dropZ.x, 0.9, dropZ.z, '#38bdf8', 18, 2.6, 1.0);
        this.bus.emit('dialogue:show', {
          id: 'pallet-stored',
          speaker: 'Loki',
          text: 'Restock pallet parked on the bay! Zero shelves harmed... mostly!',
          duration: 3.0,
        });
      }
    }

    // 3. Cash Register Hold Scan
    const rPos = this.worldRefs.registerPos;
    const lokiNearRegister = Math.hypot(lPos.x - rPos.x, lPos.z - rPos.z) < 1.5;
    const manarNearRegister = Math.hypot(mPos.x - rPos.x, mPos.z - rPos.z) < 1.5;

    const lokiHoldingRegister = lokiNearRegister && lokiContextHeld;
    const manarHoldingRegister = manarNearRegister && manarContextHeld;
    this.registerHeldBy = lokiHoldingRegister ? 'loki' : manarHoldingRegister ? 'manar' : null;

    loki.isHoldingAction = lokiHoldingFreezer || lokiHoldingRegister;
    manar.isHoldingAction = manarHoldingFreezer || manarHoldingRegister;

    if (this.deliveredItems.size === 4 && !this.orderScanned && this.registerHeldBy) {
      this.scanProgress = Math.min(1, this.scanProgress + dt * 0.45);
      if (!this.coopHoldRecorded.register) {
        this.coopHoldRecorded.register = true;
        this.bus.emit('chaos:bump', { type: 'coop' });
      }
      if (Math.random() < dt * 3.5) {
        this.bus.emit('audio:sfx', { name: 'switch', volume: 0.7 });
      }
      if (this.scanProgress >= 1) {
        this.orderScanned = true;
        this.worldRefs.registerLedMat.color.set('#22c55e');
        this.worldRefs.registerLedMat.emissive.set('#22c55e');
        this.bus.emit('audio:sfx', { name: 'ding', volume: 1 });
        this.particles.emitBurst(3.95, 1.5, -0.7, '#34d399', 18, 2.6, 1.0);
        if (!this.palletMoved && !this.palletReminderShown) {
          this.palletReminderShown = true;
          this.bus.emit('dialogue:show', {
            id: 'pallet-reminder',
            speaker: 'Manar',
            text: 'Register is rung up! Park the Restock Pallet on the blue pad to finish!',
            duration: 3.2,
          });
        }
      }
    }

    // Objectives
    const obj1Done = this.deliveredItems.size === 4;
    const obj2Done = this.palletMoved;
    const obj3Done = this.orderScanned && obj1Done && obj2Done;

    this.updateBeacon(obj1Done, obj2Done, obj3Done);

    if (obj1Done && obj2Done && obj3Done && !this.victoryTriggered) {
      this.victoryTriggered = true;
      this.bus.emit('audio:sfx', { name: 'victory', volume: 1 });
      this.particles.emitBurst(this.worldRefs.gachaPos.x, 1.6, this.worldRefs.gachaPos.z, '#f59e0b', 22, 3.6, 1.1, 3.6);
      this.particles.emitBurst(3.95, 1.7, -0.65, '#f472b6', 22, 3.6, 1.1, 3.6);
      this.bus.emit('dialogue:show', {
        id: 'shop-victory',
        speaker: 'Manar',
        text: 'Groceries bagged, freezer survived, AND we scored a gacha prize!',
        duration: 4.0,
      });
    }

    for (const p of this.props) {
      p.syncVisual();
    }

    const objectives: ObjectiveItem[] = [
      {
        id: 'obj_groceries',
        title: `Collect All 4 Groceries (${this.deliveredItems.size}/4)`,
        detail: 'Hold Freezer Lid open for Gelato, grab Baguette, Fruit & Soda, and bring all 4 to the Checkout Counter.',
        completed: obj1Done,
        active: !obj1Done,
        coopHint: 'Hold Space / B at Glass Freezer',
      },
      {
        id: 'obj_pallet',
        title: 'Park Heavy Restock Pallet',
        detail: 'Both grab the Restock Pallet together and carry it to the blue Storage Bay pad on the right.',
        completed: obj2Done,
        active: obj1Done && !obj2Done,
        coopHint: 'Both press E / Enter on Pallet',
      },
      {
        id: 'obj_checkout',
        title: `Ring Up Cash Register (${Math.round(this.scanProgress * 100)}%)`,
        detail: 'Hold Space / B beside the Cash Register to scan the groceries and pop the Gacha bonus!',
        completed: obj3Done,
        active: obj1Done && obj2Done && !obj3Done,
        coopHint: 'Hold Space / B at Register',
      },
    ];

    const contextPromptLoki = lokiNearFreezer
      ? 'Hold Freezer Lid Open'
      : lokiNearRegister && this.deliveredItems.size === 4 && !this.orderScanned
        ? 'Hold to Scan Groceries'
        : null;

    const contextPromptManar = manarNearFreezer
      ? 'Hold Freezer Lid Open'
      : manarNearRegister && this.deliveredItems.size === 4 && !this.orderScanned
        ? 'Hold to Scan Groceries'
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
      if (!this.iceCreamFreed) {
        this.worldRefs.beaconGroup.position.set(-4.85, 2.0 + bobY, 1.95);
      } else {
        this.worldRefs.beaconGroup.position.set(
          this.worldRefs.checkoutPos.x,
          2.0 + bobY,
          this.worldRefs.checkoutPos.z,
        );
      }
    } else if (!obj2Done) {
      const pt = this.heavyPallet.body.translation();
      this.worldRefs.beaconGroup.position.set(pt.x, pt.y + 1.3 + bobY, pt.z);
    } else if (!obj3Done) {
      this.worldRefs.beaconGroup.position.set(3.95, 2.25 + bobY, -0.7);
    } else {
      this.worldRefs.beaconGroup.visible = false;
      return;
    }
    this.worldRefs.beaconGroup.visible = true;
  }

  reset(): void {
    this.freezerOpenAngle = 0;
    this.freezerHeldBy = null;
    this.iceCreamFreed = false;
    this.deliveredItems.clear();
    this.scanProgress = 0;
    this.registerHeldBy = null;
    this.orderScanned = false;
    this.palletMoved = false;
    this.victoryTriggered = false;
    this.palletReminderShown = false;
    this.coopHoldRecorded = { freezer: false, register: false };

    this.worldRefs.freezerLidPivot.rotation.x = 0;
    this.worldRefs.registerLedMat.color.set('#ef4444');
    this.worldRefs.registerLedMat.emissive.set('#ef4444');
    this.worldRefs.beaconGroup.visible = true;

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
