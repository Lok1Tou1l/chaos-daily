import * as THREE from 'three';
import type { CameraManager } from '../../rendering/CameraManager';
import {
  createBacksplashTexture,
  createKitchenTileTexture,
  createLabelTexture,
  createRugTexture,
  createWoodFloorTexture,
} from '../../rendering/ProceduralTextures';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';

export interface KitchenWorldRefs {
  pantryDoorPivot: THREE.Group;
  burnerGlows: THREE.Mesh[];
  stovePanVisual: THREE.Group;
  stoveEggVisual: THREE.Group;
  toasterBreadVisual: THREE.Group;
  coffeeLiquidVisual: THREE.Mesh;
  beaconGroup: THREE.Group;
  crateTargetPad: THREE.Mesh;
  diningTableTopPos: THREE.Vector3;
  panAnchorPos: THREE.Vector3;
  toasterPos: THREE.Vector3;
  coffeeMakerPos: THREE.Vector3;
  pantryHandlePos: THREE.Vector3;
  stoveDialPos: THREE.Vector3;
  crateDropZonePos: THREE.Vector3;
}

function addStaticBoxVisualAndPhysics(
  scene: THREE.Scene,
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
  scene.add(mesh);
  physics.createStaticBox(w * 0.5, h * 0.5, d * 0.5, x, y, z);
  if (occludable && cameraMgr) {
    cameraMgr.registerOccludable(mesh);
  }
  return mesh;
}

export function buildKitchenWorld(
  scene: THREE.Scene,
  physics: PhysicsWorld,
  maxAnisotropy: number,
  cameraMgr: CameraManager,
): KitchenWorldRefs {
  const tileTex = createKitchenTileTexture(maxAnisotropy);
  const woodTex = createWoodFloorTexture(maxAnisotropy);
  const backsplashTex = createBacksplashTexture(maxAnisotropy);
  const rugTex = createRugTexture(maxAnisotropy);

  // Kitchen floor (x: -8.2 to 1.8, z: -5.0 to 5.0)
  const kitchenFloor = new THREE.Mesh(
    new THREE.BoxGeometry(10.0, 0.2, 10.0),
    new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.55, metalness: 0.04 }),
  );
  kitchenFloor.position.set(-3.2, -0.1, 0);
  kitchenFloor.receiveShadow = true;
  scene.add(kitchenFloor);

  // Dining nook wood floor (x: 1.8 to 8.4, z: -5.0 to 5.0)
  const diningFloor = new THREE.Mesh(
    new THREE.BoxGeometry(6.6, 0.2, 10.0),
    new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.62, metalness: 0.03 }),
  );
  diningFloor.position.set(5.1, -0.1, 0);
  diningFloor.receiveShadow = true;
  scene.add(diningFloor);

  // Single unified physics floor collider
  physics.createStaticBox(9.0, 0.2, 5.5, 0.2, -0.2, 0, 0.2, 0.8);

  // Woven rug under dining table (offset Y >= 0.02 to prevent Z-fighting)
  const rug = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.02, 3.2),
    new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.9 }),
  );
  rug.position.set(5.1, 0.015, 0.4);
  rug.receiveShadow = true;
  scene.add(rug);

  // Crate drop-zone floor pad in Dining Nook
  const crateDropZonePos = new THREE.Vector3(5.6, 0.025, -3.1);
  const crateTargetPad = new THREE.Mesh(
    new THREE.BoxGeometry(1.85, 0.03, 1.5),
    new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.6,
      emissive: '#f59e0b',
      emissiveIntensity: 0.18,
    }),
  );
  crateTargetPad.position.copy(crateDropZonePos);
  crateTargetPad.receiveShadow = true;
  scene.add(crateTargetPad);

  // Walls
  const wallMat = new THREE.MeshStandardMaterial({ color: '#ece5d8', roughness: 0.85 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.6 });

  // Back wall
  addStaticBoxVisualAndPhysics(scene, physics, 16.8, 3.6, 0.3, 0.1, 1.8, -5.05, wallMat, false, true);
  // Left wall
  addStaticBoxVisualAndPhysics(scene, physics, 0.3, 3.6, 10.2, -8.35, 1.8, 0, wallMat, false, true);
  // Right wall
  addStaticBoxVisualAndPhysics(scene, physics, 0.3, 3.6, 10.2, 8.55, 1.8, 0, wallMat, false, true);

  // Invisible front boundary barrier (keeps props & players from falling off front edge)
  physics.createStaticBox(9.0, 2.0, 0.25, 0.2, 1.5, 5.15);

  // Room divider wall at x = 1.8 with wide doorway (z: -1.5 to 2.2)
  addStaticBoxVisualAndPhysics(
    scene,
    physics,
    0.26,
    2.7,
    3.4,
    1.8,
    1.35,
    -3.25,
    wallMat,
    true,
    true,
    cameraMgr,
    true,
  );
  addStaticBoxVisualAndPhysics(
    scene,
    physics,
    0.26,
    2.7,
    2.7,
    1.8,
    1.35,
    3.6,
    wallMat,
    true,
    true,
    cameraMgr,
    true,
  );

  // Subway tile backsplash behind kitchen counters
  const backsplash = new THREE.Mesh(
    new THREE.PlaneGeometry(9.6, 1.35),
    new THREE.MeshStandardMaterial({ map: backsplashTex, roughness: 0.35 }),
  );
  backsplash.position.set(-3.3, 1.55, -4.88);
  backsplash.receiveShadow = true;
  scene.add(backsplash);

  // Kitchen Window on Dining Nook back wall
  const windowFrame = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.55, 0.14),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 }),
  );
  windowFrame.position.set(5.1, 2.05, -4.86);
  const windowGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 1.28),
    new THREE.MeshBasicMaterial({ color: '#bae6fd' }),
  );
  windowGlass.position.set(5.1, 2.05, -4.78);
  scene.add(windowFrame, windowGlass);

  // Wall Poster ("NO COMMON SENSE")
  const posterTex = createLabelTexture('NO COMMON SENSE', '#fef3c7', '#ef4444', '#1e293b');
  const poster = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.72, 0.04),
    new THREE.MeshStandardMaterial({ map: posterTex, roughness: 0.6 }),
  );
  poster.position.set(2.85, 2.15, -4.87);
  scene.add(poster);

  // Materials for cabinets & appliances
  const cabinetMat = new THREE.MeshStandardMaterial({ color: '#3d7a74', roughness: 0.55 });
  const counterTopMat = new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.35 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.25, metalness: 0.85 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.6 });
  const oakMat = new THREE.MeshStandardMaterial({ color: '#b47b48', roughness: 0.65 });

  // 1. Retro Fridge (left back corner x=-7.45, z=-3.8)
  addStaticBoxVisualAndPhysics(
    scene,
    physics,
    1.15,
    2.25,
    1.1,
    -7.45,
    1.125,
    -4.15,
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.28, metalness: 0.15 }),
  );
  const fridgeHandle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.08), steelMat);
  fridgeHandle.position.set(-7.05, 1.35, -3.57);
  scene.add(fridgeHandle);

  // 2. Spring-Loaded Pantry Cupboard (x=-5.8, z=-4.15)
  // Cupboard cabinet frame (hollow visual front so items inside are visible when door swings!)
  const cupboardBack = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.9, 0.25), cabinetMat);
  cupboardBack.position.set(-5.8, 0.95, -4.65);
  const cupboardLeft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.9, 1.0), cabinetMat);
  cupboardLeft.position.set(-6.48, 0.95, -4.15);
  const cupboardRight = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.9, 1.0), cabinetMat);
  cupboardRight.position.set(-5.12, 0.95, -4.15);
  const cupboardTop = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 1.0), cabinetMat);
  cupboardTop.position.set(-5.8, 1.85, -4.15);
  const cupboardShelf = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.12, 0.96), oakMat);
  cupboardShelf.position.set(-5.8, 0.82, -4.15);
  cupboardShelf.receiveShadow = true;
  scene.add(cupboardBack, cupboardLeft, cupboardRight, cupboardTop, cupboardShelf);

  // Physics colliders for cupboard body (shelf + walls)
  physics.createStaticBox(0.75, 0.44, 0.5, -5.8, 0.44, -4.15);
  physics.createStaticBox(0.08, 0.95, 0.5, -6.48, 0.95, -4.15);
  physics.createStaticBox(0.08, 0.95, 0.5, -5.12, 0.95, -4.15);
  physics.createStaticBox(0.75, 0.95, 0.12, -5.8, 0.95, -4.65);

  // Hinged Cupboard Door Pivot (hinge at left x=-6.46, z=-3.63)
  const pantryDoorPivot = new THREE.Group();
  pantryDoorPivot.position.set(-6.46, 0.95, -3.62);
  const doorPanel = new THREE.Mesh(
    new THREE.BoxGeometry(1.32, 1.65, 0.08),
    new THREE.MeshStandardMaterial({ color: '#4f9a92', roughness: 0.48 }),
  );
  doorPanel.position.set(0.66, 0, 0);
  doorPanel.castShadow = true;
  const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.1), steelMat);
  doorHandle.position.set(1.18, 0.05, 0.06);
  const springBadge = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.14, 0.03),
    new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.4 }),
  );
  springBadge.position.set(0.66, 0.45, 0.05);
  pantryDoorPivot.add(doorPanel, doorHandle, springBadge);
  scene.add(pantryDoorPivot);

  const pantryHandlePos = new THREE.Vector3(-5.3, 0.0, -3.15);

  // 3. Stove & Oven Station (x=-3.4, z=-4.15)
  addStaticBoxVisualAndPhysics(scene, physics, 1.5, 0.9, 1.15, -3.4, 0.45, -4.15, steelMat);
  const ovenWindow = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 0.46, 0.05),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.15, metalness: 0.3 }),
  );
  ovenWindow.position.set(-3.4, 0.45, -3.57);
  scene.add(ovenWindow);

  // 4 Stove Burners
  const burnerGlows: THREE.Mesh[] = [];
  const burnerOffsets: [number, number][] = [
    [-3.75, -4.38],
    [-3.05, -4.38],
    [-3.75, -3.92],
    [-3.05, -3.92],
  ];
  for (const [bx, bz] of burnerOffsets) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.025, 8, 20),
      new THREE.MeshStandardMaterial({
        color: '#334155',
        emissive: '#ff4500',
        emissiveIntensity: 0.0,
        roughness: 0.35,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(bx, 0.915, bz);
    scene.add(ring);
    burnerGlows.push(ring);
  }

  // Range hood above stove
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.55, 4), steelMat);
  hood.rotation.y = Math.PI / 4;
  hood.position.set(-3.4, 2.35, -4.15);
  scene.add(hood);

  // Big Red Stove Dial Switch on front-left of stove
  const stoveDial = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.1, 0.08, 14),
    new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.35 }),
  );
  stoveDial.rotation.x = Math.PI / 2;
  stoveDial.position.set(-3.92, 0.8, -3.55);
  scene.add(stoveDial);
  const stoveDialPos = new THREE.Vector3(-3.9, 0.0, -3.2);

  // Visual Pan + Cooking Eggs on Stove (shown when placed on burner)
  const panAnchorPos = new THREE.Vector3(-3.4, 0.94, -3.98);
  const stovePanVisual = new THREE.Group();
  stovePanVisual.position.copy(panAnchorPos);
  const sPanBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.08, 20), darkMetalMat);
  const sPanHandle = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.07), darkMetalMat);
  sPanHandle.position.set(0.36, 0.03, 0);
  stovePanVisual.add(sPanBase, sPanHandle);
  stovePanVisual.visible = false;
  scene.add(stovePanVisual);

  const stoveEggVisual = new THREE.Group();
  stoveEggVisual.position.set(panAnchorPos.x, panAnchorPos.y + 0.05, panAnchorPos.z);
  const eggWhiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 });
  const eggYolkMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.25 });
  const white1 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.025, 16), eggWhiteMat);
  const yolk1 = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), eggYolkMat);
  yolk1.scale.y = 0.6;
  yolk1.position.set(-0.04, 0.02, 0.02);
  const yolk2 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), eggYolkMat);
  yolk2.scale.y = 0.6;
  yolk2.position.set(0.06, 0.02, -0.04);
  stoveEggVisual.add(white1, yolk1, yolk2);
  stoveEggVisual.visible = false;
  scene.add(stoveEggVisual);

  // 4. Countertop for Toaster & Coffee Maker (x=-0.7, z=-4.15)
  addStaticBoxVisualAndPhysics(scene, physics, 3.6, 0.88, 1.15, -0.7, 0.44, -4.15, cabinetMat);
  const rightCounterTop = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.08, 1.2), counterTopMat);
  rightCounterTop.position.set(-0.7, 0.91, -4.15);
  rightCounterTop.receiveShadow = true;
  scene.add(rightCounterTop);

  // Toaster (x=-1.55, z=-4.1)
  const toasterPos = new THREE.Vector3(-1.55, 0.95, -4.1);
  const toasterBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.3, 0.32),
    new THREE.MeshStandardMaterial({ color: '#fb7185', roughness: 0.3, metalness: 0.35 }),
  );
  toasterBody.position.set(toasterPos.x, toasterPos.y + 0.15, toasterPos.z);
  toasterBody.castShadow = true;
  const toasterSlot = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.16), darkMetalMat);
  toasterSlot.position.set(toasterPos.x, toasterPos.y + 0.3, toasterPos.z);
  scene.add(toasterBody, toasterSlot);

  const toasterBreadVisual = new THREE.Group();
  toasterBreadVisual.position.set(toasterPos.x, toasterPos.y + 0.34, toasterPos.z);
  const toastSlice = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.18, 0.06),
    new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.8 }),
  );
  toasterBreadVisual.add(toastSlice);
  toasterBreadVisual.visible = false;
  scene.add(toasterBreadVisual);

  // Coffee Maker (x=-0.25, z=-4.1)
  const coffeeMakerPos = new THREE.Vector3(-0.25, 0.95, -4.1);
  const coffeeBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.38), darkMetalMat);
  coffeeBase.position.set(coffeeMakerPos.x, coffeeMakerPos.y + 0.23, coffeeMakerPos.z);
  coffeeBase.castShadow = true;
  const coffeeCarafe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 0.2, 16),
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.1,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );
  coffeeCarafe.position.set(coffeeMakerPos.x, coffeeMakerPos.y + 0.14, coffeeMakerPos.z + 0.08);
  const coffeeLiquidVisual = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.11, 0.14, 16),
    new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.25 }),
  );
  coffeeLiquidVisual.position.set(coffeeMakerPos.x, coffeeMakerPos.y + 0.11, coffeeMakerPos.z + 0.08);
  coffeeLiquidVisual.visible = false;
  scene.add(coffeeBase, coffeeCarafe, coffeeLiquidVisual);

  // 5. Center Kitchen Prep Island (x=-2.5, z=0.35)
  addStaticBoxVisualAndPhysics(scene, physics, 2.4, 0.82, 1.25, -2.5, 0.41, 0.35, cabinetMat, true, true, cameraMgr, true);
  const islandTop = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.1, 1.38), oakMat);
  islandTop.position.set(-2.5, 0.86, 0.35);
  islandTop.castShadow = true;
  islandTop.receiveShadow = true;
  scene.add(islandTop);
  cameraMgr.registerOccludable(islandTop);

  // 6. Dining Table in Dining Nook (x=5.1, z=0.4)
  const diningTableTopPos = new THREE.Vector3(5.1, 0.92, 0.4);
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 1.45), oakMat);
  tableTop.position.set(5.1, 0.84, 0.4);
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  scene.add(tableTop);
  physics.createStaticBox(1.1, 0.45, 0.72, 5.1, 0.45, 0.4);
  cameraMgr.registerOccludable(tableTop);

  const legOffsets: [number, number][] = [
    [-0.95, -0.58],
    [0.95, -0.58],
    [-0.95, 0.58],
    [0.95, 0.58],
  ];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.82, 10), darkMetalMat);
    leg.position.set(5.1 + lx, 0.41, 0.4 + lz);
    leg.castShadow = true;
    scene.add(leg);
  }

  // Two cute Dining Chairs
  for (const side of [-1, 1]) {
    const cx = 5.1 + side * 1.45;
    const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.52), trimMat);
    chairSeat.position.set(cx, 0.46, 0.4);
    chairSeat.castShadow = true;
    const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.55, 0.52), trimMat);
    chairBack.position.set(cx + side * 0.22, 0.74, 0.4);
    chairBack.castShadow = true;
    scene.add(chairSeat, chairBack);
    physics.createStaticBox(0.25, 0.45, 0.26, cx, 0.45, 0.4);
  }

  // Two Place Mats on Dining Table
  const mat1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.015, 0.42),
    new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.7 }),
  );
  mat1.position.set(4.65, 0.91, 0.4);
  const mat2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.015, 0.42),
    new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.7 }),
  );
  mat2.position.set(5.55, 0.91, 0.4);
  scene.add(mat1, mat2);

  // Floating Objective Beacon Arrow
  const beaconGroup = new THREE.Group();
  const arrowCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.34, 12),
    new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 0.65,
      roughness: 0.2,
    }),
  );
  arrowCone.rotation.x = Math.PI;
  beaconGroup.add(arrowCone);
  beaconGroup.position.set(-5.8, 2.35, -3.5);
  scene.add(beaconGroup);

  return {
    pantryDoorPivot,
    burnerGlows,
    stovePanVisual,
    stoveEggVisual,
    toasterBreadVisual,
    coffeeLiquidVisual,
    beaconGroup,
    crateTargetPad,
    diningTableTopPos,
    panAnchorPos,
    toasterPos,
    coffeeMakerPos,
    pantryHandlePos,
    stoveDialPos,
    crateDropZonePos,
  };
}
