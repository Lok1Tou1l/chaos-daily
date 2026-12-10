import type RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import type { CameraManager } from '../../rendering/CameraManager';
import { instantiateKenneyModel, type KenneyModelName } from '../../rendering/KenneyAssets';
import { createKitchenTileTexture, createStripedRugTexture, createWoodFloorTexture } from '../../rendering/ProceduralTextures';

export interface MiniShopWorldRefs {
  worldRoot: THREE.Group;
  staticBodies: RAPIER.RigidBody[];
  freezerLidPivot: THREE.Group;
  freezerHandlePos: THREE.Vector3;
  checkoutPos: THREE.Vector3;
  registerPos: THREE.Vector3;
  gachaPos: THREE.Vector3;
  palletDropZonePos: THREE.Vector3;
  palletTargetPad: THREE.Mesh;
  registerLedMat: THREE.MeshStandardMaterial;
  beaconGroup: THREE.Group;
  scannedCounterGroup: THREE.Group;
}

function addStaticCollider(
  staticBodies: RAPIER.RigidBody[],
  physics: PhysicsWorld,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
): void {
  const { body } = physics.createStaticBox(w * 0.5, h * 0.5, d * 0.5, x, y, z);
  staticBodies.push(body);
}

function placeKenneyFixture(
  root: THREE.Group,
  staticBodies: RAPIER.RigidBody[],
  physics: PhysicsWorld,
  name: KenneyModelName,
  x: number,
  y: number,
  z: number,
  rotY: number,
  targetHeight: number,
  colliderSize?: [number, number, number],
): THREE.Group {
  const model = instantiateKenneyModel(name, { targetHeight, centerXZ: true });
  model.position.set(x, y, z);
  model.rotation.y = rotY;
  root.add(model);
  if (colliderSize) {
    addStaticCollider(
      staticBodies,
      physics,
      colliderSize[0],
      colliderSize[1],
      colliderSize[2],
      x,
      y + colliderSize[1] * 0.5,
      z,
    );
  }
  return model;
}

export function buildMiniShopWorld(
  parentScene: THREE.Scene,
  physics: PhysicsWorld,
  maxAnisotropy: number,
  cameraMgr: CameraManager,
): MiniShopWorldRefs {
  const scene = new THREE.Group();
  parentScene.add(scene);
  const staticBodies: RAPIER.RigidBody[] = [];

  const tileTex = createKitchenTileTexture(maxAnisotropy);
  const woodTex = createWoodFloorTexture(maxAnisotropy);
  const welcomeMatTex = createStripedRugTexture('#0ea5e9', '#0369a1', maxAnisotropy);

  // Diorama cutaway plinth
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(13.6, 0.55, 9.6),
    new THREE.MeshStandardMaterial({ color: '#24223b', roughness: 0.78 }),
  );
  plinth.position.set(0.2, -0.375, -0.1);
  scene.add(plinth);

  // Main Shop Tile Floor
  const shopFloor = new THREE.Mesh(
    new THREE.BoxGeometry(12.8, 0.2, 8.8),
    new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.42, metalness: 0.04 }),
  );
  shopFloor.position.set(0, -0.1, -0.1);
  shopFloor.receiveShadow = true;
  scene.add(shopFloor);

  // Bakery / Produce Warm Wood Floor Corner
  const bakeryWood = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.02, 3.8),
    new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.6 }),
  );
  bakeryWood.position.set(-4.1, 0.01, -2.55);
  bakeryWood.receiveShadow = true;
  scene.add(bakeryWood);

  // Storage & Bottle Return Bay on right side
  const storageFloor = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.2, 3.2),
    new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.55 }),
  );
  storageFloor.position.set(7.4, -0.1, -1.6);
  storageFloor.receiveShadow = true;
  scene.add(storageFloor);

  // Unified physics ground plane
  addStaticCollider(staticBodies, physics, 15.6, 0.4, 9.6, 0.8, -0.2, -0.1);

  // Sunlit Floor Patch & Welcome Mat
  const sunPatch = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 2.3),
    new THREE.MeshBasicMaterial({
      color: '#ffd280',
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
    }),
  );
  sunPatch.rotation.x = -Math.PI / 2;
  sunPatch.rotation.z = -0.12;
  sunPatch.position.set(-2.5, 0.015, -0.9);
  scene.add(sunPatch);

  const welcomeMat = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.02, 1.1),
    new THREE.MeshStandardMaterial({ map: welcomeMatTex, roughness: 0.88 }),
  );
  welcomeMat.position.set(5.4, 0.014, 1.85);
  welcomeMat.receiveShadow = true;
  scene.add(welcomeMat);

  // Cutaway Perimeter Walls
  const wallMat = new THREE.MeshStandardMaterial({ color: '#ece3d5', roughness: 0.84 });
  const wallCapMat = new THREE.MeshStandardMaterial({ color: '#5c4e6b', roughness: 0.6 });
  const oakMat = new THREE.MeshStandardMaterial({ color: '#c47b3f', roughness: 0.6 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#24222f', roughness: 0.4, metalness: 0.5 });

  // Back wall
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(13.0, 3.25, 0.28), wallMat);
  backWall.position.set(0, 1.625, -4.62);
  backWall.receiveShadow = true;
  const backCap = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.14, 0.34), wallCapMat);
  backCap.position.set(0, 3.3, -4.62);
  scene.add(backWall, backCap);
  addStaticCollider(staticBodies, physics, 13.0, 3.25, 0.28, 0, 1.625, -4.62);

  // Left wall with sunny window
  const lw1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.25, 2.4), wallMat);
  lw1.position.set(-6.52, 1.625, -3.45);
  const lw2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.25, 3.6), wallMat);
  lw2.position.set(-6.52, 1.625, 2.55);
  const lwLow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.95, 2.6), wallMat);
  lwLow.position.set(-6.52, 0.475, -1.25);
  const lwTop = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 2.6), wallMat);
  lwTop.position.set(-6.52, 2.89, -1.25);
  const winGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.35, 1.55),
    new THREE.MeshBasicMaterial({ color: '#ffe099' }),
  );
  winGlow.rotation.y = Math.PI / 2;
  winGlow.position.set(-6.52, 1.72, -1.25);
  const leftCap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 9.2), wallCapMat);
  leftCap.position.set(-6.52, 3.3, -0.1);
  scene.add(lw1, lw2, lwLow, lwTop, winGlow, leftCap);
  addStaticCollider(staticBodies, physics, 0.28, 3.25, 9.0, -6.52, 1.625, -0.1);

  // Right wall with open storage bay doorway
  const rwTop = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.25, 1.3), wallMat);
  rwTop.position.set(6.45, 1.625, -4.05);
  const rwBot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.25, 4.7), wallMat);
  rwBot.position.set(6.45, 1.625, 2.05);
  const bayBack = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.25, 0.24), wallMat);
  bayBack.position.set(7.5, 1.625, -3.25);
  const bayFront = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.25, 0.24), wallMat);
  bayFront.position.set(7.5, 1.625, -0.05);
  const bayEnd = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.25, 3.4), oakMat);
  bayEnd.position.set(8.5, 1.625, -1.65);
  scene.add(rwTop, rwBot, bayBack, bayFront, bayEnd);
  addStaticCollider(staticBodies, physics, 0.28, 3.25, 1.3, 6.45, 1.625, -4.05);
  addStaticCollider(staticBodies, physics, 0.28, 3.25, 4.7, 6.45, 1.625, 2.05);
  addStaticCollider(staticBodies, physics, 2.2, 3.25, 0.24, 7.5, 1.625, -3.25);
  addStaticCollider(staticBodies, physics, 2.2, 3.25, 0.24, 7.5, 1.625, -0.05);
  addStaticCollider(staticBodies, physics, 0.24, 3.25, 3.4, 8.5, 1.625, -1.65);

  // Front Cutaway Low Wall
  const frontCutaway = new THREE.Mesh(
    new THREE.BoxGeometry(13.0, 0.56, 0.26),
    new THREE.MeshStandardMaterial({ color: '#39324c', roughness: 0.75 }),
  );
  frontCutaway.position.set(0, 0.28, 4.35);
  scene.add(frontCutaway);
  addStaticCollider(staticBodies, physics, 13.6, 2.4, 0.35, 0.2, 1.2, 4.42);

  // --- Kenney Mini-Shop Aisles & Fixtures ---

  // 1. Bakery Display (Back Left)
  placeKenneyFixture(scene, staticBodies, physics, 'display-bread', -4.75, 0, -3.65, 0, 1.45, [1.5, 1.4, 1.15]);

  // 2. Fruit Stand (Back Mid-Left)
  placeKenneyFixture(scene, staticBodies, physics, 'display-fruit', -2.35, 0, -3.65, 0, 1.35, [1.25, 1.3, 1.1]);

  // 3. Canned Goods & Snacks Shelves (Back Center)
  placeKenneyFixture(scene, staticBodies, physics, 'shelf-boxes', 0.15, 0, -3.85, 0, 1.65, [1.3, 1.6, 1.05]);
  placeKenneyFixture(scene, staticBodies, physics, 'display-cans', -0.95, 0.0, -2.55, 0, 0.68, [0.95, 0.7, 0.9]);

  // 4. Standing Coolers + Bottle Return along Back-Right
  placeKenneyFixture(scene, staticBodies, physics, 'freezers-standing', 1.85, 0, -3.85, 0, 1.85, [1.35, 1.8, 1.05]);
  placeKenneyFixture(scene, staticBodies, physics, 'bottle-return', 5.55, 0, -3.75, 0, 1.75, [1.2, 1.7, 1.1]);

  // 5. Spring-Loaded Deep Freezer (Front-Left) with Hinged Lid
  placeKenneyFixture(scene, staticBodies, physics, 'freezer', -4.85, 0, 1.95, 0, 0.92, [1.7, 0.9, 1.2]);
  const freezerLidPivot = new THREE.Group();
  freezerLidPivot.position.set(-4.85, 0.93, 1.4);
  const lidFrame = new THREE.Mesh(
    new THREE.BoxGeometry(1.52, 0.08, 1.05),
    new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      roughness: 0.15,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  lidFrame.position.set(0, 0, 0.52);
  const lidHandle = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.07, 0.09),
    new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.35 }),
  );
  lidHandle.position.set(0, 0.05, 0.98);
  freezerLidPivot.add(lidFrame, lidHandle);
  scene.add(freezerLidPivot);
  const freezerHandlePos = new THREE.Vector3(-4.85, 0, 2.85);

  // 6. Center Aisle Display (Flowers + Shelf Bags — with wide lanes around it)
  const centerIsland = placeKenneyFixture(
    scene,
    staticBodies,
    physics,
    'shelf-bags',
    -1.25,
    0,
    0.85,
    Math.PI / 2,
    1.5,
    [1.1, 1.45, 1.25],
  );
  centerIsland.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      cameraMgr.registerOccludable(obj as THREE.Mesh);
    }
  });
  placeKenneyFixture(scene, staticBodies, physics, 'display-flowers', -5.75, 0, -0.45, Math.PI / 2, 0.85, [0.9, 0.85, 0.9]);

  // 7. Checkout Counter + Cash Register + Gacha Machine (Right Side)
  const checkoutCounter = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.88, 1.15), oakMat);
  checkoutCounter.position.set(3.45, 0.44, -0.65);
  checkoutCounter.castShadow = true;
  checkoutCounter.receiveShadow = true;
  scene.add(checkoutCounter);
  addStaticCollider(staticBodies, physics, 2.4, 0.88, 1.15, 3.45, 0.44, -0.65);
  cameraMgr.registerOccludable(checkoutCounter);

  placeKenneyFixture(scene, staticBodies, physics, 'cash-register', 3.95, 0.88, -0.7, Math.PI, 0.72);
  const registerLedMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#ef4444',
    emissiveIntensity: 0.6,
    roughness: 0.3,
  });
  const registerLed = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.14), registerLedMat);
  registerLed.position.set(3.95, 1.62, -0.68);
  scene.add(registerLed);

  const checkoutPos = new THREE.Vector3(2.9, 0.92, -0.65);
  const registerPos = new THREE.Vector3(4.0, 0, 0.35);

  // Scanned items visual stack on checkout counter
  const scannedCounterGroup = new THREE.Group();
  scannedCounterGroup.position.set(2.9, 0.9, -0.65);
  scene.add(scannedCounterGroup);

  // Gacha Machine beside entrance
  const gachaPos = new THREE.Vector3(5.65, 0, 2.95);
  placeKenneyFixture(scene, staticBodies, physics, 'gacha-machine', gachaPos.x, 0, gachaPos.z, -Math.PI * 0.75, 1.6, [0.8, 1.5, 0.8]);

  // 8. Storage Pallet Drop Pad (Inside Right Storage Bay)
  const palletDropZonePos = new THREE.Vector3(7.35, 0.025, -1.65);
  const palletTargetPad = new THREE.Mesh(
    new THREE.BoxGeometry(1.55, 0.03, 1.45),
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      roughness: 0.5,
      emissive: '#0284c7',
      emissiveIntensity: 0.32,
    }),
  );
  palletTargetPad.position.copy(palletDropZonePos);
  palletTargetPad.receiveShadow = true;
  scene.add(palletTargetPad);

  // Hanging store pendant cord/lamp over checkout
  const lampCord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.1, 8), darkMetalMat);
  lampCord.position.set(3.45, 3.65, -0.65);
  const lampShade = new THREE.Mesh(
    new THREE.ConeGeometry(0.36, 0.28, 16, 1, true),
    new THREE.MeshStandardMaterial({ color: '#272333', roughness: 0.45, side: THREE.DoubleSide }),
  );
  lampShade.position.set(3.45, 3.05, -0.65);
  const lampBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 10, 8),
    new THREE.MeshBasicMaterial({ color: '#ffe49e' }),
  );
  lampBulb.position.set(3.45, 2.94, -0.65);
  scene.add(lampCord, lampShade, lampBulb);

  // Objective Beacon Arrow
  const beaconGroup = new THREE.Group();
  const arrowCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.34, 12),
    new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 0.7,
      roughness: 0.2,
    }),
  );
  arrowCone.rotation.x = Math.PI;
  beaconGroup.add(arrowCone);
  beaconGroup.position.set(-4.85, 2.2, 1.95);
  scene.add(beaconGroup);

  return {
    worldRoot: scene,
    staticBodies,
    freezerLidPivot,
    freezerHandlePos,
    checkoutPos,
    registerPos,
    gachaPos,
    palletDropZonePos,
    palletTargetPad,
    registerLedMat,
    beaconGroup,
    scannedCounterGroup,
  };
}
