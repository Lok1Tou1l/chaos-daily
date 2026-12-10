import type RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import type { CameraManager } from '../../rendering/CameraManager';
import { instantiateKenneyModel } from '../../rendering/KenneyAssets';
import {
  createBacksplashTexture,
  createChalkboardPosterTexture,
  createGameOnPosterTexture,
  createKitchenTileTexture,
  createPizzaBoxTexture,
  createRugTexture,
  createStripedRugTexture,
  createWoodFloorTexture,
} from '../../rendering/ProceduralTextures';

export interface KitchenWorldRefs {
  worldRoot: THREE.Group;
  staticBodies: RAPIER.RigidBody[];
  pantryDoorPivot: THREE.Group;
  burnerGlows: THREE.Mesh[];
  stovePanVisual: THREE.Group;
  stoveEggVisual: THREE.Group;
  toasterBreadVisual: THREE.Group;
  coffeeLiquidVisual: THREE.Mesh;
  beaconGroup: THREE.Group;
  crateTargetPad: THREE.Mesh;
  catGroup: THREE.Group;
  diningTableTopPos: THREE.Vector3;
  panAnchorPos: THREE.Vector3;
  toasterPos: THREE.Vector3;
  coffeeMakerPos: THREE.Vector3;
  pantryHandlePos: THREE.Vector3;
  stoveDialPos: THREE.Vector3;
  crateDropZonePos: THREE.Vector3;
}

function addStaticBox(
  root: THREE.Group,
  staticBodies: RAPIER.RigidBody[],
  physics: PhysicsWorld,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  material: THREE.Material,
  castShadow = true,
  receiveShadow = true,
  cameraMgr?: CameraManager,
  occludable = false,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  root.add(mesh);
  const { body } = physics.createStaticBox(w * 0.5, h * 0.5, d * 0.5, x, y, z);
  staticBodies.push(body);
  if (occludable && cameraMgr) {
    cameraMgr.registerOccludable(mesh);
  }
  return mesh;
}

function buildPottedPlant(scale = 1, trailing = false): THREE.Group {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16 * scale, 0.12 * scale, 0.24 * scale, 12),
    new THREE.MeshStandardMaterial({ color: '#d49a6a', roughness: 0.72 }),
  );
  pot.position.y = 0.12 * scale;
  pot.castShadow = true;
  g.add(pot);

  const leafMat = new THREE.MeshStandardMaterial({ color: '#65a338', roughness: 0.58 });
  const leafDarkMat = new THREE.MeshStandardMaterial({ color: '#4d7c2b', roughness: 0.62 });

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const leaf = new THREE.Mesh(
      new THREE.SphereGeometry(0.11 * scale, 10, 8),
      i % 2 === 0 ? leafMat : leafDarkMat,
    );
    leaf.scale.set(1.2, 0.55, 0.8);
    leaf.position.set(
      Math.cos(a) * 0.12 * scale,
      0.27 * scale + (i % 2) * 0.05 * scale,
      Math.sin(a) * 0.12 * scale,
    );
    leaf.castShadow = true;
    g.add(leaf);
  }

  if (trailing) {
    for (let v = 0; v < 4; v++) {
      const vine = new THREE.Mesh(
        new THREE.SphereGeometry(0.065 * scale, 8, 6),
        v % 2 === 0 ? leafMat : leafDarkMat,
      );
      vine.position.set(
        0.13 * scale + (v % 2) * 0.04,
        (0.14 - v * 0.11) * scale,
        0.08 * scale,
      );
      g.add(vine);
    }
  }
  return g;
}

export function buildKitchenWorld(
  parentScene: THREE.Scene,
  physics: PhysicsWorld,
  maxAnisotropy: number,
  cameraMgr: CameraManager,
): KitchenWorldRefs {
  const scene = new THREE.Group();
  parentScene.add(scene);
  const staticBodies: RAPIER.RigidBody[] = [];

  const tileTex = createKitchenTileTexture(maxAnisotropy);
  const woodTex = createWoodFloorTexture(maxAnisotropy);
  const backsplashTex = createBacksplashTexture(maxAnisotropy);
  const rugTex = createRugTexture(maxAnisotropy);
  const purpleRugTex = createStripedRugTexture('#7c5295', '#5b3975', maxAnisotropy);
  const pinkRugTex = createStripedRugTexture('#c06c84', '#8e44ad', maxAnisotropy);

  // Outer cutaway diorama base plinth
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#2b2640', roughness: 0.78 });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.55, 9.6), plinthMat);
  plinth.position.set(0, -0.375, -0.1);
  scene.add(plinth);

  // Main warm peach-cream tiled apartment floor (x: -6.4 to 6.4, z: -4.5 to 4.3)
  const mainFloor = new THREE.Mesh(
    new THREE.BoxGeometry(12.8, 0.2, 8.8),
    new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.45, metalness: 0.04 }),
  );
  mainFloor.position.set(0, -0.1, -0.1);
  mainFloor.receiveShadow = true;
  scene.add(mainFloor);

  // Entry Hallway floor extension on the right (x: 6.4 to 8.6, z: -3.2 to -0.6)
  const hallFloor = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 0.2, 2.7),
    new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.58 }),
  );
  hallFloor.position.set(7.5, -0.1, -1.9);
  hallFloor.receiveShadow = true;
  scene.add(hallFloor);

  // Unified physics floor collider
  staticBodies.push(physics.createStaticBox(7.8, 0.2, 4.8, 0.8, -0.2, -0.1, 0.2, 0.8).body);

  // Golden sunbeam floor light patch streaming from left window
  const sunPatch = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 2.5),
    new THREE.MeshBasicMaterial({
      color: '#ffd280',
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
    }),
  );
  sunPatch.rotation.x = -Math.PI / 2;
  sunPatch.rotation.z = -0.14;
  sunPatch.position.set(-2.6, 0.014, -1.0);
  scene.add(sunPatch);

  // Floor Rugs matching reference layout
  const diningRug = new THREE.Mesh(
    new THREE.BoxGeometry(4.1, 0.02, 3.5),
    new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.92 }),
  );
  diningRug.position.set(1.15, 0.015, 0.65);
  diningRug.receiveShadow = true;
  scene.add(diningRug);

  const leftRunner = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.018, 0.88),
    new THREE.MeshStandardMaterial({ map: purpleRugTex, roughness: 0.9 }),
  );
  leftRunner.position.set(-4.35, 0.014, -1.6);
  leftRunner.receiveShadow = true;
  scene.add(leftRunner);

  const stoveMat = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 0.018, 0.72),
    new THREE.MeshStandardMaterial({ map: pinkRugTex, roughness: 0.9 }),
  );
  stoveMat.position.set(-1.35, 0.014, -1.85);
  stoveMat.receiveShadow = true;
  scene.add(stoveMat);

  const hallRunner = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 0.018, 0.95),
    new THREE.MeshStandardMaterial({ map: purpleRugTex, roughness: 0.9 }),
  );
  hallRunner.position.set(7.4, 0.014, -1.9);
  hallRunner.receiveShadow = true;
  scene.add(hallRunner);

  // Crate Drop-Zone floor pad inside the Entry Hallway / Doorway
  const crateDropZonePos = new THREE.Vector3(7.35, 0.025, -1.9);
  const crateTargetPad = new THREE.Mesh(
    new THREE.BoxGeometry(1.55, 0.03, 1.35),
    new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.55,
      emissive: '#f59e0b',
      emissiveIntensity: 0.22,
    }),
  );
  crateTargetPad.position.copy(crateDropZonePos);
  crateTargetPad.receiveShadow = true;
  scene.add(crateTargetPad);

  // Cutaway Wall Materials
  const wallMat = new THREE.MeshStandardMaterial({ color: '#ebe0d2', roughness: 0.85 });
  const outerWallMat = new THREE.MeshStandardMaterial({ color: '#39324c', roughness: 0.75 });
  const wallCapMat = new THREE.MeshStandardMaterial({ color: '#5c4e6b', roughness: 0.6 });
  const oakMat = new THREE.MeshStandardMaterial({ color: '#c47b3f', roughness: 0.62 });
  const darkOakMat = new THREE.MeshStandardMaterial({ color: '#8f5228', roughness: 0.68 });
  const sageMat = new THREE.MeshStandardMaterial({ color: '#5d7d74', roughness: 0.56 });
  const counterTopMat = new THREE.MeshStandardMaterial({ color: '#d48b4b', roughness: 0.45 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.28, metalness: 0.82 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#24222f', roughness: 0.4, metalness: 0.55 });
  const creamMat = new THREE.MeshStandardMaterial({ color: '#f3ece4', roughness: 0.4 });

  // Back Wall (z = -4.6)
  addStaticBox(scene, staticBodies, physics, 13.0, 3.25, 0.28, 0, 1.625, -4.62, wallMat, false, true);
  const backCap = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.14, 0.34), wallCapMat);
  backCap.position.set(0, 3.3, -4.62);
  scene.add(backCap);

  // Left Wall with Window Cutout (x = -6.52)
  addStaticBox(scene, staticBodies, physics, 0.28, 3.25, 2.2, -6.52, 1.625, -3.55, wallMat, false, true);
  addStaticBox(scene, staticBodies, physics, 0.28, 3.25, 3.6, -6.52, 1.625, 2.55, wallMat, false, true);
  // Below & above window
  addStaticBox(scene, staticBodies, physics, 0.28, 0.95, 2.6, -6.52, 0.475, -1.25, wallMat, false, true);
  const aboveWin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 2.6), wallMat);
  aboveWin.position.set(-6.52, 2.89, -1.25);
  scene.add(aboveWin);
  const leftCap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 9.2), wallCapMat);
  leftCap.position.set(-6.52, 3.3, -0.1);
  scene.add(leftCap);

  // Sunlit Left Window Frame, Blinds & Glowing Sunset Glass
  const winGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.35, 1.55),
    new THREE.MeshBasicMaterial({ color: '#ffe099' }),
  );
  winGlow.rotation.y = Math.PI / 2;
  winGlow.position.set(-6.52, 1.72, -1.25);
  scene.add(winGlow);

  const winSill = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 2.55), oakMat);
  winSill.position.set(-6.45, 0.97, -1.25);
  scene.add(winSill);
  // Window blinds (top 4 slats)
  for (let s = 0; s < 4; s++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 2.28), oakMat);
    slat.position.set(-6.44, 2.38 - s * 0.11, -1.25);
    slat.rotation.z = 0.22;
    scene.add(slat);
  }
  const sillPlant = buildPottedPlant(0.75, false);
  sillPlant.position.set(-6.42, 1.01, -0.45);
  scene.add(sillPlant);

  // Floating Oak Shelves above Left Window & Chalkboard
  const shelf1 = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 3.2), oakMat);
  shelf1.position.set(-6.18, 2.65, -0.2);
  shelf1.castShadow = true;
  scene.add(shelf1);
  const shelfPlantL = buildPottedPlant(0.95, true);
  shelfPlantL.position.set(-6.18, 2.69, 0.9);
  const shelfPlantR = buildPottedPlant(0.85, true);
  shelfPlantR.position.set(-6.18, 2.69, -0.95);
  scene.add(shelfPlantL, shelfPlantR);

  // "GOOD VIBES ONLY" Chalkboard Poster on Left Wall
  const vibesPoster = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 1.05, 0.85),
    new THREE.MeshStandardMaterial({ map: createChalkboardPosterTexture(), roughness: 0.7 }),
  );
  vibesPoster.position.set(-6.34, 1.95, 0.85);
  scene.add(vibesPoster);

  // Coffee Station Wooden Rack on Left Wall (x = -5.9, z = 0.85)
  addStaticBox(scene, staticBodies, physics, 0.85, 0.92, 1.6, -5.92, 0.46, 0.85, oakMat);
  const coffeeMakerPos = new THREE.Vector3(-5.85, 0.92, 0.55);
  const coffeeMachine = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.36), darkMetalMat);
  coffeeMachine.position.set(coffeeMakerPos.x, coffeeMakerPos.y + 0.24, coffeeMakerPos.z);
  coffeeMachine.castShadow = true;
  const carafe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 0.2, 16),
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.1,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );
  carafe.position.set(coffeeMakerPos.x + 0.08, coffeeMakerPos.y + 0.14, coffeeMakerPos.z);
  const coffeeLiquidVisual = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.11, 0.14, 16),
    new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.25 }),
  );
  coffeeLiquidVisual.position.set(coffeeMakerPos.x + 0.08, coffeeMakerPos.y + 0.11, coffeeMakerPos.z);
  coffeeLiquidVisual.visible = false;
  scene.add(coffeeMachine, carafe, coffeeLiquidVisual);

  // Front-Left Peninsula Breakfast Bar (x = -4.65, z = 2.85)
  addStaticBox(scene, staticBodies, physics, 3.2, 0.84, 0.92, -4.65, 0.42, 2.85, creamMat, true, true, cameraMgr, true);
  const penTop = new THREE.Mesh(new THREE.BoxGeometry(3.32, 0.1, 1.04), counterTopMat);
  penTop.position.set(-4.65, 0.88, 2.85);
  penTop.castShadow = true;
  penTop.receiveShadow = true;
  scene.add(penTop);
  cameraMgr.registerOccludable(penTop);

  // Decorative blue book & trailing corner plant on peninsula
  const blueBook = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.07, 0.24),
    new THREE.MeshStandardMaterial({ color: '#4338ca', roughness: 0.6 }),
  );
  blueBook.position.set(-3.45, 0.96, 2.82);
  const cornerPlant = buildPottedPlant(1.1, true);
  cornerPlant.position.set(-5.95, 0.93, 2.85);
  scene.add(blueBook, cornerPlant);

  // Foreground Cutaway Low Wall & Metal Railing (z = 4.35)
  const frontCutaway = new THREE.Mesh(new THREE.BoxGeometry(13.0, 0.58, 0.26), outerWallMat);
  frontCutaway.position.set(0, 0.29, 4.35);
  scene.add(frontCutaway);
  staticBodies.push(physics.createStaticBox(6.8, 1.6, 0.25, 0.2, 1.2, 4.42).body);
  const railBar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 5.4, 10), darkMetalMat);
  railBar.rotation.z = Math.PI / 2;
  railBar.position.set(-3.7, 0.82, 4.35);
  scene.add(railBar);

  // Right Wall with Hallway Doorway (x = 6.45)
  addStaticBox(scene, staticBodies, physics, 0.28, 3.25, 1.6, 6.45, 1.625, -3.9, wallMat, false, true);
  addStaticBox(scene, staticBodies, physics, 0.28, 3.25, 5.1, 6.45, 1.625, 1.9, wallMat, false, true);
  const doorLintel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 2.4), wallMat);
  doorLintel.position.set(6.45, 2.89, -1.9);
  const doorFrameOak = new THREE.Mesh(new THREE.BoxGeometry(0.34, 2.52, 0.12), oakMat);
  doorFrameOak.position.set(6.45, 1.26, -3.05);
  const doorFrameOak2 = doorFrameOak.clone();
  doorFrameOak2.position.set(6.45, 1.26, -0.75);
  scene.add(doorLintel, doorFrameOak, doorFrameOak2);

  // Entry Hallway walls & front door
  addStaticBox(scene, staticBodies, physics, 2.3, 3.25, 0.24, 7.55, 1.625, -3.25, wallMat, false, true);
  addStaticBox(scene, staticBodies, physics, 2.3, 3.25, 0.24, 7.55, 1.625, -0.55, wallMat, false, true);
  addStaticBox(scene, staticBodies, physics, 0.24, 3.25, 2.8, 8.62, 1.625, -1.9, darkOakMat, false, true);

  // Subway Tile Backsplash behind back kitchen counter
  const backsplash = new THREE.Mesh(
    new THREE.PlaneGeometry(7.3, 1.2),
    new THREE.MeshStandardMaterial({ map: backsplashTex, roughness: 0.35 }),
  );
  backsplash.position.set(-0.5, 1.5, -4.46);
  backsplash.receiveShadow = true;
  scene.add(backsplash);

  // 1. White Retro Fridge (x = -5.15, z = -3.85) + sticky notes + boxes on top
  addStaticBox(scene, staticBodies, physics, 1.15, 2.25, 1.05, -5.15, 1.125, -3.88, creamMat);
  const fHandle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.48, 0.07), steelMat);
  fHandle.position.set(-4.72, 1.45, -3.33);
  const noteColors = ['#fde047', '#f472b6', '#60a5fa', '#4ade80'];
  for (let n = 0; n < 4; n++) {
    const note = new THREE.Mesh(
      new THREE.PlaneGeometry(0.16, 0.16),
      new THREE.MeshBasicMaterial({ color: noteColors[n] }),
    );
    note.position.set(-5.3 + (n % 2) * 0.24, 1.72 - Math.floor(n / 2) * 0.26, -3.345);
    scene.add(note);
  }
  const topBox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.56), oakMat);
  topBox.position.set(-5.25, 2.44, -3.9);
  topBox.castShadow = true;
  scene.add(fHandle, topBox);

  // 2. Spring-Loaded Sage Pantry Cupboard (x = -3.4, z = -3.95)
  const cupBack = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.05, 0.2), sageMat);
  cupBack.position.set(-3.4, 1.4, -4.38);
  const cupL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.05, 0.92), sageMat);
  cupL.position.set(-4.04, 1.4, -3.95);
  const cupR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.05, 0.92), sageMat);
  cupR.position.set(-2.76, 1.4, -3.95);
  const cupBase = addStaticBox(scene, staticBodies, physics, 1.4, 0.88, 0.96, -3.4, 0.44, -3.95, sageMat);
  void cupBase;
  const cupCounter = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 1.02), counterTopMat);
  cupCounter.position.set(-3.4, 0.91, -3.95);
  const cupTop = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 0.94), sageMat);
  cupTop.position.set(-3.4, 1.9, -3.95);
  scene.add(cupBack, cupL, cupR, cupCounter, cupTop);

  // Hinged Sage Pantry Door Pivot (hinge at x = -3.98, z = -3.46)
  const pantryDoorPivot = new THREE.Group();
  pantryDoorPivot.position.set(-3.98, 1.4, -3.46);
  const doorPanel = new THREE.Mesh(
    new THREE.BoxGeometry(1.22, 0.92, 0.07),
    new THREE.MeshStandardMaterial({ color: '#6b9488', roughness: 0.46 }),
  );
  doorPanel.position.set(0.61, 0, 0);
  doorPanel.castShadow = true;
  const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.08), steelMat);
  doorHandle.position.set(1.08, 0, 0.05);
  const springTag = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.12, 0.025),
    new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.4 }),
  );
  springTag.position.set(0.61, 0.25, 0.045);
  pantryDoorPivot.add(doorPanel, doorHandle, springTag);
  scene.add(pantryDoorPivot);
  const pantryHandlePos = new THREE.Vector3(-3.1, 0, -2.95);

  // 3. Stove & Oven (x = -1.65, z = -3.95) with Checkered Dish Towel & Range Hood
  addStaticBox(scene, staticBodies, physics, 1.45, 0.9, 1.02, -1.65, 0.45, -3.95, steelMat);
  const ovenDoor = new THREE.Mesh(
    new THREE.BoxGeometry(1.02, 0.48, 0.05),
    new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.2 }),
  );
  ovenDoor.position.set(-1.65, 0.45, -3.42);
  const dishTowel = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.34, 0.04),
    new THREE.MeshStandardMaterial({ color: '#fda4af', roughness: 0.8 }),
  );
  dishTowel.position.set(-1.65, 0.5, -3.38);
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.8, 0.5, 4), steelMat);
  hood.rotation.y = Math.PI / 4;
  hood.position.set(-1.65, 2.38, -3.95);
  scene.add(ovenDoor, dishTowel, hood);

  // Red decorative soup pot on back-right burner
  const redPot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.16, 0.2, 16),
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.3, metalness: 0.25 }),
  );
  redPot.position.set(-1.28, 1.02, -4.15);
  redPot.castShadow = true;
  scene.add(redPot);

  const burnerGlows: THREE.Mesh[] = [];
  for (const [bx, bz] of [
    [-1.95, -4.15],
    [-1.28, -4.15],
    [-1.95, -3.72],
    [-1.28, -3.72],
  ] as const) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.15, 0.024, 8, 20),
      new THREE.MeshStandardMaterial({
        color: '#27272a',
        emissive: '#ff4500',
        emissiveIntensity: 0,
        roughness: 0.35,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(bx, 0.915, bz);
    scene.add(ring);
    burnerGlows.push(ring);
  }

  const stoveDial = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.1, 0.08, 14),
    new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.35 }),
  );
  stoveDial.rotation.x = Math.PI / 2;
  stoveDial.position.set(-2.15, 0.8, -3.4);
  scene.add(stoveDial);
  const stoveDialPos = new THREE.Vector3(-2.1, 0, -2.95);

  const panAnchorPos = new THREE.Vector3(-1.95, 0.94, -3.72);
  const stovePanVisual = new THREE.Group();
  stovePanVisual.position.copy(panAnchorPos);
  const sPanBase = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.08, 20), darkMetalMat);
  const sPanHandle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.065), darkMetalMat);
  sPanHandle.position.set(0.32, 0.03, 0);
  stovePanVisual.add(sPanBase, sPanHandle);
  stovePanVisual.visible = false;
  scene.add(stovePanVisual);

  const stoveEggVisual = new THREE.Group();
  stoveEggVisual.position.set(panAnchorPos.x, panAnchorPos.y + 0.05, panAnchorPos.z);
  const ew = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.15, 0.025, 16),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 }),
  );
  const ey1 = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.25 }),
  );
  ey1.scale.y = 0.6;
  ey1.position.set(-0.04, 0.02, 0.02);
  stoveEggVisual.add(ew, ey1);
  stoveEggVisual.visible = false;
  scene.add(stoveEggVisual);

  // 4. Right Countertop Run: Sink + Dish Rack + Toaster + Microwave (x = 1.05, z = -3.95)
  addStaticBox(scene, staticBodies, physics, 3.85, 0.88, 1.02, 1.05, 0.44, -3.95, sageMat);
  const rightTop = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.08, 1.06), counterTopMat);
  rightTop.position.set(1.05, 0.91, -3.95);
  rightTop.receiveShadow = true;
  scene.add(rightTop);

  // Sink basin + faucet + purple-plate dish rack
  const sinkBasin = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.04, 0.62), steelMat);
  sinkBasin.position.set(0.05, 0.945, -3.95);
  const faucetPost = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 10), steelMat);
  faucetPost.position.set(0.05, 1.13, -4.3);
  const dishRack = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.48), oakMat);
  dishRack.position.set(0.95, 0.97, -3.95);
  scene.add(sinkBasin, faucetPost, dishRack);

  const plateRackMat = new THREE.MeshStandardMaterial({ color: '#a78bfa', roughness: 0.35 });
  for (let i = 0; i < 4; i++) {
    const dp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.025, 14), plateRackMat);
    dp.rotation.z = Math.PI / 2;
    dp.position.set(0.75 + i * 0.12, 1.12, -3.95);
    scene.add(dp);
  }

  // Toaster (x = 1.72, z = -3.95)
  const toasterPos = new THREE.Vector3(1.72, 0.95, -3.95);
  const toasterBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.28, 0.3),
    new THREE.MeshStandardMaterial({ color: '#fb7185', roughness: 0.3, metalness: 0.3 }),
  );
  toasterBody.position.set(toasterPos.x, toasterPos.y + 0.14, toasterPos.z);
  toasterBody.castShadow = true;
  scene.add(toasterBody);

  const toasterBreadVisual = new THREE.Group();
  toasterBreadVisual.position.set(toasterPos.x, toasterPos.y + 0.32, toasterPos.z);
  const toastSlice = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.18, 0.06),
    new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.78 }),
  );
  toasterBreadVisual.add(toastSlice);
  toasterBreadVisual.visible = false;
  scene.add(toasterBreadVisual);

  // Microwave (x = 2.52, z = -3.95)
  const microwave = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.42, 0.52), creamMat);
  microwave.position.set(2.52, 1.15, -3.95);
  microwave.castShadow = true;
  const microWin = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.28, 0.03),
    new THREE.MeshStandardMaterial({ color: '#1e1b2e', roughness: 0.2 }),
  );
  microWin.position.set(2.44, 1.15, -3.68);
  scene.add(microwave, microWin);

  // Upper Sage Wall Cabinets + Glowing Warm Under-Cabinet Strip Lights
  for (const ux of [-2.9, -0.35]) {
    const upperCab = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 0.55), sageMat);
    upperCab.position.set(ux, 2.5, -4.22);
    upperCab.castShadow = true;
    const ledStrip = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 0.03, 0.08),
      new THREE.MeshBasicMaterial({ color: '#ffd480' }),
    );
    ledStrip.position.set(ux, 2.06, -4.15);
    scene.add(upperCab, ledStrip);
  }
  const upperShelfRight = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.07, 0.48), oakMat);
  upperShelfRight.position.set(1.5, 2.25, -4.25);
  const shelfPlantTop = buildPottedPlant(0.95, true);
  shelfPlantTop.position.set(1.9, 2.29, -4.2);
  scene.add(upperShelfRight, shelfPlantTop);

  // "GAME ON" Poster & Mini Bookcase with Chibi Figurine (x = 3.85)
  const gameOnPoster = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.92, 0.04),
    new THREE.MeshStandardMaterial({ map: createGameOnPosterTexture(), roughness: 0.7 }),
  );
  gameOnPoster.position.set(3.85, 2.15, -4.46);
  scene.add(gameOnPoster);

  addStaticBox(scene, staticBodies, physics, 0.82, 0.76, 0.54, 3.85, 0.38, -4.12, oakMat);
  const miniFig = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.1, 0.24, 10),
    new THREE.MeshStandardMaterial({ color: '#6366f1', roughness: 0.4 }),
  );
  miniFig.position.set(3.85, 0.88, -4.12);
  scene.add(miniFig);

  // Kenney Mini-Shop 3D pantry & apartment detail props (shelf cans, flower stand, hand truck)
  const shelfCans = instantiateKenneyModel('display-cans', { targetHeight: 0.35, centerXZ: true });
  shelfCans.position.set(1.48, 2.29, -4.22);
  const flowerRack = instantiateKenneyModel('display-flowers', { targetHeight: 0.72, centerXZ: true });
  flowerRack.position.set(5.65, 0.58, 3.35);
  const handTruckDecor = instantiateKenneyModel('hand-truck', { targetHeight: 1.05, centerXZ: true });
  handTruckDecor.position.set(5.1, 0, -0.75);
  handTruckDecor.rotation.y = Math.PI * 0.65;
  scene.add(shelfCans, flowerRack, handTruckDecor);

  // Sleeping Black Cat in Tan Pet Bed (x = 5.1, z = -3.65)
  const catGroup = new THREE.Group();
  catGroup.position.set(5.1, 0, -3.65);
  const catBed = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.13, 10, 22),
    new THREE.MeshStandardMaterial({ color: '#d49a6a', roughness: 0.85 }),
  );
  catBed.rotation.x = Math.PI / 2;
  catBed.position.y = 0.12;
  const catCushion = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.38, 0.08, 18),
    new THREE.MeshStandardMaterial({ color: '#b47846', roughness: 0.85 }),
  );
  catCushion.position.y = 0.06;
  const catMat = new THREE.MeshStandardMaterial({ color: '#14131a', roughness: 0.7 });
  const catBody = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), catMat);
  catBody.scale.set(1.2, 0.7, 0.95);
  catBody.position.set(0, 0.2, 0);
  const catHead = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), catMat);
  catHead.position.set(-0.2, 0.24, 0.08);
  const earGeo = new THREE.ConeGeometry(0.05, 0.1, 6);
  const ear1 = new THREE.Mesh(earGeo, catMat);
  ear1.position.set(-0.26, 0.38, 0.02);
  const ear2 = new THREE.Mesh(earGeo, catMat);
  ear2.position.set(-0.15, 0.38, 0.15);
  catGroup.add(catBed, catCushion, catBody, catHead, ear1, ear2);
  scene.add(catGroup);

  const catBowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.16, 0.07, 14),
    new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.5 }),
  );
  catBowl.position.set(5.78, 0.035, -3.45);
  const catBall = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.4 }),
  );
  catBall.position.set(5.38, 0.09, -3.0);
  scene.add(catBowl, catBall);

  // Right Wall Retro TV Console + Potted Pedestal Stand
  addStaticBox(scene, staticBodies, physics, 0.65, 0.78, 2.1, 5.95, 0.39, 1.3, oakMat);
  const tvScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.44, 0.65),
    new THREE.MeshStandardMaterial({ color: '#1e1b2e', emissive: '#38bdf8', emissiveIntensity: 0.35 }),
  );
  tvScreen.position.set(5.95, 1.0, 1.05);
  const pedBox = addStaticBox(scene, staticBodies, physics, 0.62, 0.58, 0.62, 5.65, 0.29, 3.35, creamMat);
  void pedBox;
  scene.add(tvScreen);

  // Center-Right Wooden Dining Table + 4 Chairs + Pizza Box + Fruit Display + Hoodie + Backpack + Pendant Lamp
  const diningTableTopPos = new THREE.Vector3(1.15, 0.9, 0.65);
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.11, 1.65), oakMat);
  tableTop.position.set(1.15, 0.84, 0.65);
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  scene.add(tableTop);
  staticBodies.push(physics.createStaticBox(1.02, 0.45, 0.82, 1.15, 0.45, 0.65).body);
  cameraMgr.registerOccludable(tableTop);

  const tableFruit = instantiateKenneyModel('display-fruit', { targetHeight: 0.32, centerXZ: true });
  tableFruit.position.set(1.62, 0.895, 0.24);
  scene.add(tableFruit);

  for (const [lx, lz] of [
    [-0.86, -0.66],
    [0.86, -0.66],
    [-0.86, 0.66],
    [0.86, 0.66],
  ] as const) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.82, 0.1), darkOakMat);
    leg.position.set(1.15 + lx, 0.41, 0.65 + lz);
    leg.castShadow = true;
    scene.add(leg);
  }

  // 4 Wooden Chairs around table (with purple hoodie on front-left chair + backpack beside it)
  const chairSpecs: [number, number, number, boolean][] = [
    [-0.08, 0.55, Math.PI / 2, false],
    [2.38, 0.75, -Math.PI / 2, false],
    [1.15, -0.45, 0, false],
    [0.85, 1.75, Math.PI, true],
  ];
  for (const [cx, cz, ry, hasHoodie] of chairSpecs) {
    const cg = new THREE.Group();
    cg.position.set(cx, 0, cz);
    cg.rotation.y = ry;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.5), oakMat);
    seat.position.y = 0.46;
    seat.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.54, 0.07), oakMat);
    back.position.set(0, 0.74, -0.22);
    back.castShadow = true;
    cg.add(seat, back);

    if (hasHoodie) {
      const hoodie = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.46, 0.16),
        new THREE.MeshStandardMaterial({ color: '#3b3363', roughness: 0.8 }),
      );
      hoodie.position.set(0, 0.66, -0.25);
      cg.add(hoodie);
    }
    scene.add(cg);
    staticBodies.push(physics.createStaticBox(0.25, 0.44, 0.25, cx, 0.44, cz).body);
  }

  // Blue Backpack leaning against front chair
  const backpack = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.46, 0.24),
    new THREE.MeshStandardMaterial({ color: '#27345a', roughness: 0.78 }),
  );
  backpack.position.set(1.42, 0.23, 1.98);
  backpack.rotation.x = -0.22;
  backpack.castShadow = true;
  scene.add(backpack);

  // Pizza Box tucked on front-left corner of Dining Table (leaving room for Breakfast Plate & Coffee Mug!)
  const pizzaBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.08, 0.66),
    new THREE.MeshStandardMaterial({ map: createPizzaBoxTexture(), roughness: 0.72 }),
  );
  pizzaBox.position.set(0.62, 0.94, 0.92);
  pizzaBox.rotation.y = 0.2;
  pizzaBox.castShadow = true;
  scene.add(pizzaBox);

  // Hanging Pendant Lamp centered over Dining Table
  const pendantCord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.2, 8), darkMetalMat);
  pendantCord.position.set(1.0, 3.65, 0.7);
  const pendantShade = new THREE.Mesh(
    new THREE.ConeGeometry(0.36, 0.28, 18, 1, true),
    new THREE.MeshStandardMaterial({ color: '#272333', roughness: 0.45, side: THREE.DoubleSide }),
  );
  pendantShade.position.set(1.0, 3.05, 0.7);
  const pendantBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 12, 10),
    new THREE.MeshBasicMaterial({ color: '#ffe49e' }),
  );
  pendantBulb.position.set(1.0, 2.94, 0.7);
  scene.add(pendantCord, pendantShade, pendantBulb);

  // Floating Objective Beacon Arrow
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
  beaconGroup.position.set(-3.4, 2.4, -3.5);
  scene.add(beaconGroup);

  return {
    worldRoot: scene,
    staticBodies,
    pantryDoorPivot,
    burnerGlows,
    stovePanVisual,
    stoveEggVisual,
    toasterBreadVisual,
    coffeeLiquidVisual,
    beaconGroup,
    crateTargetPad,
    catGroup,
    diningTableTopPos,
    panAnchorPos,
    toasterPos,
    coffeeMakerPos,
    pantryHandlePos,
    stoveDialPos,
    crateDropZonePos,
  };
}
