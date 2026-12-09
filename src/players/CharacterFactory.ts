import * as THREE from 'three';
import type { PlayerId } from '../core/types';
import { createContactShadowTexture } from '../rendering/ProceduralTextures';

export interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  playerRing: THREE.Mesh;
  contactShadow: THREE.Mesh;
}

function makeMat(
  color: string | number,
  roughness = 0.65,
  metalness = 0.04,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function buildVinylHeadBase(skinColor: string): {
  headGroup: THREE.Group;
  leftEye: THREE.Mesh;
  rightEye: THREE.Mesh;
} {
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.92, 0);

  const skinMat = makeMat(skinColor, 0.6, 0.02);

  // Soft slightly-squircle vinyl head
  const headGeo = new THREE.SphereGeometry(0.31, 28, 22);
  headGeo.scale(1.12, 0.94, 0.98);
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.position.y = 0.25;
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  // Ears
  const earGeo = new THREE.SphereGeometry(0.055, 14, 12);
  earGeo.scale(0.55, 1.0, 0.75);
  const leftEar = new THREE.Mesh(earGeo, skinMat);
  leftEar.position.set(-0.34, 0.24, -0.02);
  const rightEar = new THREE.Mesh(earGeo, skinMat);
  rightEar.position.set(0.34, 0.24, -0.02);
  headGroup.add(leftEar, rightEar);

  // Sculpted cute small nose
  const noseGeo = new THREE.ConeGeometry(0.028, 0.055, 12);
  const nose = new THREE.Mesh(noseGeo, skinMat);
  nose.rotation.x = Math.PI * 0.12;
  nose.position.set(0, 0.22, 0.305);
  headGroup.add(nose);

  // Big glossy vinyl eyes
  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: '#0b0c10',
    roughness: 0.08,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const eyeGeo = new THREE.SphereGeometry(0.068, 18, 16);
  eyeGeo.scale(0.95, 1.05, 0.52);

  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.13, 0.25, 0.275);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.13, 0.25, 0.275);
  headGroup.add(leftEye, rightEye);

  // Tiny crisp specular catchlight dots
  const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const glintGeo = new THREE.SphereGeometry(0.015, 8, 8);
  const leftGlint = new THREE.Mesh(glintGeo, glintMat);
  leftGlint.position.set(-0.11, 0.275, 0.308);
  const rightGlint = new THREE.Mesh(glintGeo, glintMat);
  rightGlint.position.set(0.15, 0.275, 0.308);
  headGroup.add(leftGlint, rightGlint);

  return { headGroup, leftEye, rightEye };
}

function buildGlasses(frameColor = '#14151a'): THREE.Group {
  const glasses = new THREE.Group();
  glasses.position.set(0, 0.25, 0.302);

  const frameMat = makeMat(frameColor, 0.26, 0.15);
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: '#e8f4ff',
    roughness: 0.08,
    metalness: 0.0,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });

  const addFrameSide = (xSign: number) => {
    const cx = xSign * 0.135;
    // Top bar
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.024, 0.022), frameMat);
    top.position.set(cx, 0.068, 0);
    // Bottom bar
    const bot = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.018, 0.02), frameMat);
    bot.position.set(cx, -0.068, 0);
    // Outer vertical
    const out = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.15, 0.02), frameMat);
    out.position.set(cx + xSign * 0.084, 0, 0);
    // Inner vertical
    const inn = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.14, 0.02), frameMat);
    inn.position.set(cx - xSign * 0.08, 0, 0);
    // Lens pane
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.155, 0.125), lensMat);
    lens.position.set(cx, 0, 0.002);
    // Temple arm going back toward ear
    const temple = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.018, 0.24), frameMat);
    temple.position.set(xSign * 0.22, 0.04, -0.11);

    glasses.add(top, bot, out, inn, lens, temple);
  };

  addFrameSide(-1);
  addFrameSide(1);

  // Nose bridge
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.02), frameMat);
  bridge.position.set(0, 0.04, 0.004);
  glasses.add(bridge);

  return glasses;
}

function buildLokiCharacter(): CharacterRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinColor = '#ebbc96';
  const { headGroup } = buildVinylHeadBase(skinColor);
  bodyGroup.add(headGroup);

  // Eyebrows
  const browMat = makeMat('#2e2018', 0.75);
  const browGeo = new THREE.BoxGeometry(0.11, 0.026, 0.025);
  const leftBrow = new THREE.Mesh(browGeo, browMat);
  leftBrow.position.set(-0.135, 0.375, 0.285);
  leftBrow.rotation.z = 0.08;
  const rightBrow = new THREE.Mesh(browGeo, browMat);
  rightBrow.position.set(0.135, 0.375, 0.285);
  rightBrow.rotation.z = -0.08;
  headGroup.add(leftBrow, rightBrow);

  // Glasses
  headGroup.add(buildGlasses('#14151a'));

  // Mustache & neat goatee matching reference photo
  const facialHairMat = makeMat('#33231a', 0.8);
  const stacheLeft = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.022, 0.026), facialHairMat);
  stacheLeft.position.set(-0.04, 0.135, 0.305);
  stacheLeft.rotation.z = 0.18;
  const stacheRight = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.022, 0.026), facialHairMat);
  stacheRight.position.set(0.04, 0.135, 0.305);
  stacheRight.rotation.z = -0.18;
  const goatee = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), facialHairMat);
  goatee.scale.set(1.3, 0.65, 0.55);
  goatee.position.set(0, 0.048, 0.275);
  headGroup.add(stacheLeft, stacheRight, goatee);

  // Curly brown hair cluster (voluminous curls on top & sides)
  const hairMat = makeMat('#3b291f', 0.82);
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.325, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
    hairMat,
  );
  hairCap.scale.set(1.1, 0.92, 1.0);
  hairCap.position.set(0, 0.29, -0.02);
  hairCap.castShadow = true;
  headGroup.add(hairCap);

  const curlPositions: [number, number, number, number][] = [
    [-0.18, 0.52, 0.14, 0.095],
    [-0.06, 0.56, 0.17, 0.105],
    [0.08, 0.55, 0.16, 0.1],
    [0.2, 0.5, 0.12, 0.09],
    [-0.26, 0.45, 0.02, 0.095],
    [0.26, 0.45, 0.02, 0.095],
    [-0.14, 0.56, -0.04, 0.11],
    [0.02, 0.58, -0.05, 0.115],
    [0.16, 0.55, -0.04, 0.105],
    [-0.25, 0.36, -0.14, 0.09],
    [0.25, 0.36, -0.14, 0.09],
    [0.0, 0.48, -0.22, 0.115],
    [-0.15, 0.44, -0.2, 0.1],
    [0.15, 0.44, -0.2, 0.1],
    [-0.1, 0.47, 0.24, 0.075],
    [0.11, 0.48, 0.23, 0.075],
  ];
  for (const [cx, cy, cz, r] of curlPositions) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), hairMat);
    puff.position.set(cx, cy, cz);
    puff.castShadow = true;
    headGroup.add(puff);
  }

  // Torso: Black polo shirt with white collar trim & 2 white buttons
  const poloMat = makeMat('#1c1d22', 0.78);
  const trimMat = makeMat('#eceef2', 0.5);
  const torsoMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.17, 0.4, 18),
    poloMat,
  );
  torsoMesh.scale.set(1.22, 1, 0.88);
  torsoMesh.position.set(0, 0.68, 0);
  torsoMesh.castShadow = true;
  bodyGroup.add(torsoMesh);

  // Polo collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.024, 8, 20), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.875, 0.01);
  bodyGroup.add(collar);

  // Two tiny white polo buttons
  const btnGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.012, 10);
  btnGeo.rotateX(Math.PI / 2);
  const btn1 = new THREE.Mesh(btnGeo, trimMat);
  btn1.position.set(0, 0.81, 0.152);
  const btn2 = new THREE.Mesh(btnGeo, trimMat);
  btn2.position.set(0, 0.755, 0.155);
  bodyGroup.add(btn1, btn2);

  // Articulated Arms
  const skinMat = makeMat(skinColor, 0.6);
  const watchMat = makeMat('#111216', 0.3, 0.5);

  const makeArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.23, 0.82, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.068, 0.14, 12), poloMat);
    sleeve.position.y = -0.05;
    sleeve.castShadow = true;
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.04, 0.22, 12), skinMat);
    forearm.position.y = -0.2;
    forearm.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), skinMat);
    hand.position.y = -0.32;
    arm.add(sleeve, forearm, hand);

    if (side === -1) {
      // Wristwatch on left wrist (matching photo)
      const watch = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.012, 8, 16), watchMat);
      watch.rotation.x = Math.PI / 2;
      watch.position.y = -0.27;
      arm.add(watch);
    }
    return arm;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyGroup.add(leftArm, rightArm);

  // Articulated Legs: Black cargo pants + black/white sneakers
  const pantsMat = makeMat('#16171c', 0.82);
  const soleMat = makeMat('#f3f4f6', 0.45);
  const shoeMat = makeMat('#18191e', 0.55);

  const makeLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.1, 0.47, 0);

    const pant = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.068, 0.34, 14), pantsMat);
    pant.position.y = -0.17;
    pant.castShadow = true;

    const cargoPocket = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.11, 0.09), pantsMat);
    cargoPocket.position.set(side * 0.072, -0.15, 0);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.07, 0.19), shoeMat);
    shoe.position.set(0, -0.39, 0.03);
    shoe.castShadow = true;

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.122, 0.032, 0.2), soleMat);
    sole.position.set(0, -0.44, 0.03);

    const laceStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.08), soleMat);
    laceStripe.position.set(0, -0.355, 0.05);

    leg.add(pant, cargoPocket, shoe, sole, laceStripe);
    return leg;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyGroup.add(leftLeg, rightLeg);

  const { playerRing, contactShadow } = buildFloorMarkers('#f59e0b');
  root.add(playerRing, contactShadow);

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    playerRing,
    contactShadow,
  };
}

function buildManarCharacter(): CharacterRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinColor = '#f0c5a0';
  const { headGroup } = buildVinylHeadBase(skinColor);
  bodyGroup.add(headGroup);

  // Eyebrows
  const browMat = makeMat('#3c291f', 0.75);
  const browGeo = new THREE.BoxGeometry(0.105, 0.022, 0.022);
  const leftBrow = new THREE.Mesh(browGeo, browMat);
  leftBrow.position.set(-0.13, 0.37, 0.285);
  leftBrow.rotation.z = 0.06;
  const rightBrow = new THREE.Mesh(browGeo, browMat);
  rightBrow.position.set(0.13, 0.37, 0.285);
  rightBrow.rotation.z = -0.06;
  headGroup.add(leftBrow, rightBrow);

  // Cute outer eyelashes matching the reference picture
  const lashMat = makeMat('#111216', 0.4);
  const makeLashes = (xSign: number) => {
    for (let i = 0; i < 2; i++) {
      const lash = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.01, 0.012), lashMat);
      lash.position.set(xSign * 0.195, 0.275 - i * 0.022, 0.282);
      lash.rotation.z = xSign * (0.45 - i * 0.22);
      headGroup.add(lash);
    }
  };
  makeLashes(-1);
  makeLashes(1);

  // Glasses
  headGroup.add(buildGlasses('#16171c'));

  // Deep navy-slate Hijab draped over head and wrapped around neck
  const hijabMat = makeMat('#232c45', 0.75);
  const hijabDome = new THREE.Mesh(new THREE.SphereGeometry(0.355, 26, 20), hijabMat);
  hijabDome.scale.set(1.13, 1.0, 1.06);
  hijabDome.position.set(0, 0.275, -0.045);
  hijabDome.castShadow = true;
  headGroup.add(hijabDome);

  // Inner hijab forehead band
  const underCap = new THREE.Mesh(
    new THREE.TorusGeometry(0.285, 0.04, 10, 24),
    makeMat('#181f33', 0.8),
  );
  underCap.scale.set(1.06, 0.92, 0.85);
  underCap.position.set(0, 0.295, 0.04);
  headGroup.add(underCap);

  // Scarf wrap around neck
  const neckScarf = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.068, 12, 24), hijabMat);
  neckScarf.rotation.x = Math.PI / 2;
  neckScarf.position.set(0, 0.01, 0.0);
  neckScarf.castShadow = true;
  headGroup.add(neckScarf);

  // Back hijab drape tail
  const hijabBack = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.28, 16), hijabMat);
  hijabBack.scale.set(1.1, 1, 0.62);
  hijabBack.position.set(0, -0.06, -0.13);
  hijabBack.castShadow = true;
  headGroup.add(hijabBack);

  // Long dark navy coat / abaya over dark dress
  const coatMat = makeMat('#1e2436', 0.76);
  const innerMat = makeMat('#131722', 0.82);

  const innerDress = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.22, 0.72, 18),
    innerMat,
  );
  innerDress.position.set(0, 0.5, 0);
  innerDress.castShadow = true;
  bodyGroup.add(innerDress);

  // Coat left & right open panels
  const coatBack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.27, 0.73, 18, 1, false, Math.PI * 0.2, Math.PI * 1.6),
    coatMat,
  );
  coatBack.rotation.y = Math.PI;
  coatBack.position.set(0, 0.5, 0);
  coatBack.castShadow = true;
  bodyGroup.add(coatBack);

  // Tan/Caramel crossbody satchel strap & hip pouch (matching reference photo!)
  const strapMat = makeMat('#b5752e', 0.62);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.44, 0.29), strapMat);
  strap.position.set(0.02, 0.66, 0.01);
  strap.rotation.z = 0.56;
  bodyGroup.add(strap);

  const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.19, 0.16), strapMat);
  satchel.position.set(0.19, 0.46, 0.05);
  satchel.rotation.z = -0.15;
  satchel.castShadow = true;
  bodyGroup.add(satchel);

  // Articulated Arms (coat sleeves + skin hands)
  const skinMat = makeMat(skinColor, 0.6);
  const makeArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.21, 0.81, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.28, 12), coatMat);
    sleeve.position.y = -0.13;
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), skinMat);
    hand.position.y = -0.29;
    arm.add(sleeve, hand);
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyGroup.add(leftArm, rightArm);

  // Articulated Legs + Dark Shoes
  const shoeMat = makeMat('#14161c', 0.55);
  const makeLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.09, 0.24, 0);

    const pant = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.06, 0.14, 12), innerMat);
    pant.position.y = -0.07;

    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 12), shoeMat);
    shoe.scale.set(0.95, 0.58, 1.35);
    shoe.position.set(0, -0.19, 0.03);
    shoe.castShadow = true;

    leg.add(pant, shoe);
    return leg;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyGroup.add(leftLeg, rightLeg);

  const { playerRing, contactShadow } = buildFloorMarkers('#38bdf8');
  root.add(playerRing, contactShadow);

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    playerRing,
    contactShadow,
  };
}

function buildFloorMarkers(ringColor: string): {
  playerRing: THREE.Mesh;
  contactShadow: THREE.Mesh;
} {
  const ringGeo = new THREE.RingGeometry(0.32, 0.4, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: ringColor,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const playerRing = new THREE.Mesh(ringGeo, ringMat);
  playerRing.position.y = 0.025;

  const shadowTex = createContactShadowTexture();
  const shadowGeo = new THREE.PlaneGeometry(0.95, 0.95);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.02;

  return { playerRing, contactShadow };
}

export function createCharacterRig(playerId: PlayerId): CharacterRig {
  return playerId === 'loki' ? buildLokiCharacter() : buildManarCharacter();
}
