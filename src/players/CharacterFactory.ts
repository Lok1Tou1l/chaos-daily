import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { PlayerId } from '../core/types';
import { createContactShadowTexture } from '../rendering/ProceduralTextures';

export interface BoneBinding {
  bone: THREE.Object3D;
  restLocalQuat: THREE.Quaternion;
  restLocalPos: THREE.Vector3;
  restWorldQuat: THREE.Quaternion;
  invRestWorldQuat: THREE.Quaternion;
}

export type MixamoRigMap = Partial<
  Record<
    | 'hips'
    | 'spine'
    | 'spine1'
    | 'spine2'
    | 'neck'
    | 'head'
    | 'leftShoulder'
    | 'leftArm'
    | 'leftForeArm'
    | 'rightShoulder'
    | 'rightArm'
    | 'rightForeArm'
    | 'leftUpLeg'
    | 'leftLeg'
    | 'leftFoot'
    | 'rightUpLeg'
    | 'rightLeg'
    | 'rightFoot',
    BoneBinding
  >
>;

export interface CharacterRig {
  playerId: PlayerId;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  modelRoot: THREE.Object3D;
  bones: MixamoRigMap;
  mixer: THREE.AnimationMixer | null;
  clips: THREE.AnimationClip[];
  playerRing: THREE.Mesh;
  contactShadow: THREE.Mesh;
}

interface LoadedAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

const MODEL_FILES: Record<PlayerId, string> = {
  loki: '/assets/loki.glb',
  manar: '/assets/manar.glb',
};

const loadedCache = new Map<PlayerId, LoadedAsset>();

function loadGLB(url: string): Promise<LoadedAsset> {
  const loader = new GLTFLoader();
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (gltf) => resolve({ scene: gltf.scene, animations: gltf.animations ?? [] }),
      undefined,
      (err) => reject(err),
    );
  });
}

export async function preloadCharacterModels(): Promise<void> {
  await Promise.all(
    (['loki', 'manar'] as const).map(async (id) => {
      if (loadedCache.has(id)) return;
      try {
        const asset = await loadGLB(MODEL_FILES[id]);
        loadedCache.set(id, asset);
      } catch (err) {
        console.warn(`Failed to load GLB for ${id}, using fallback mesh:`, err);
      }
    }),
  );
}

const BONE_NAME_MAP: Array<[keyof MixamoRigMap, string[]]> = [
  ['hips', ['mixamorig:Hips', 'mixamorigHips', 'Hips']],
  ['spine', ['mixamorig:Spine', 'mixamorigSpine', 'Spine']],
  ['spine1', ['mixamorig:Spine1', 'mixamorigSpine1', 'Spine1']],
  ['spine2', ['mixamorig:Spine2', 'mixamorigSpine2', 'Spine2']],
  ['neck', ['mixamorig:Neck', 'mixamorigNeck', 'Neck']],
  ['head', ['mixamorig:Head', 'mixamorigHead', 'Head']],
  ['leftShoulder', ['mixamorig:LeftShoulder', 'mixamorigLeftShoulder', 'LeftShoulder']],
  ['leftArm', ['mixamorig:LeftArm', 'mixamorigLeftArm', 'LeftArm']],
  ['leftForeArm', ['mixamorig:LeftForeArm', 'mixamorigLeftForeArm', 'LeftForeArm']],
  ['rightShoulder', ['mixamorig:RightShoulder', 'mixamorigRightShoulder', 'RightShoulder']],
  ['rightArm', ['mixamorig:RightArm', 'mixamorigRightArm', 'RightArm']],
  ['rightForeArm', ['mixamorig:RightForeArm', 'mixamorigRightForeArm', 'RightForeArm']],
  ['leftUpLeg', ['mixamorig:LeftUpLeg', 'mixamorigLeftUpLeg', 'LeftUpLeg']],
  ['leftLeg', ['mixamorig:LeftLeg', 'mixamorigLeftLeg', 'LeftLeg']],
  ['leftFoot', ['mixamorig:LeftFoot', 'mixamorigLeftFoot', 'LeftFoot']],
  ['rightUpLeg', ['mixamorig:RightUpLeg', 'mixamorigRightUpLeg', 'RightUpLeg']],
  ['rightLeg', ['mixamorig:RightLeg', 'mixamorigRightLeg', 'RightLeg']],
  ['rightFoot', ['mixamorig:RightFoot', 'mixamorigRightFoot', 'RightFoot']],
];

function extractBoneMap(modelRoot: THREE.Object3D): MixamoRigMap {
  modelRoot.updateMatrixWorld(true);
  const map: MixamoRigMap = {};

  for (const [key, candidates] of BONE_NAME_MAP) {
    let found: THREE.Object3D | undefined;
    for (const c of candidates) {
      found = modelRoot.getObjectByName(c);
      if (found) break;
    }
    if (!found) continue;

    const restWorldQuat = new THREE.Quaternion();
    found.getWorldQuaternion(restWorldQuat);

    map[key] = {
      bone: found,
      restLocalQuat: found.quaternion.clone(),
      restLocalPos: found.position.clone(),
      restWorldQuat,
      invRestWorldQuat: restWorldQuat.clone().invert(),
    };
  }

  return map;
}

function buildFallbackModel(playerId: PlayerId): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.24, 0.52, 8, 12),
    new THREE.MeshStandardMaterial({
      color: playerId === 'loki' ? '#1e293b' : '#252d44',
      roughness: 0.7,
    }),
  );
  body.position.y = 0.55;
  body.castShadow = true;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 18, 14),
    new THREE.MeshStandardMaterial({ color: '#eec099', roughness: 0.6 }),
  );
  head.position.y = 1.15;
  head.castShadow = true;
  g.add(body, head);
  return g;
}

function buildFloorMarkers(ringColor: string): {
  playerRing: THREE.Mesh;
  contactShadow: THREE.Mesh;
} {
  const ringGeo = new THREE.RingGeometry(0.32, 0.41, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: ringColor,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  const playerRing = new THREE.Mesh(ringGeo, ringMat);
  playerRing.position.y = 0.025;

  const shadowTex = createContactShadowTexture();
  const shadowGeo = new THREE.PlaneGeometry(0.96, 0.96);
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
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const cached = loadedCache.get(playerId);
  let modelRoot: THREE.Object3D;
  let mixer: THREE.AnimationMixer | null = null;
  let clips: THREE.AnimationClip[] = [];

  if (cached) {
    // Clone via SkeletonUtils so cached rest pose remains untouched across remounts
    modelRoot = cloneSkinned(cached.scene);

    // Enable crisp PBR shadows and ensure bright, clean environment response
    modelRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
      }
    });

    // Normalize height to ~1.44m and ground bottom-center to y=0
    modelRoot.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(modelRoot);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const targetHeight = 1.44;
    const scaleFactor = size.y > 0.01 ? targetHeight / size.y : 1.45;
    modelRoot.scale.setScalar(scaleFactor);
    modelRoot.position.set(
      -center.x * scaleFactor,
      -box.min.y * scaleFactor,
      -center.z * scaleFactor,
    );

    bodyGroup.add(modelRoot);

    if (cached.animations.length > 0) {
      mixer = new THREE.AnimationMixer(modelRoot);
      clips = cached.animations;
    }
  } else {
    modelRoot = buildFallbackModel(playerId);
    bodyGroup.add(modelRoot);
  }

  // Extract Mixamo bone bindings AFTER scaling & centering so restWorldQuat is accurate!
  const bones = extractBoneMap(modelRoot);
  const ringColor = playerId === 'loki' ? '#f59e0b' : '#38bdf8';
  const { playerRing, contactShadow } = buildFloorMarkers(ringColor);
  root.add(playerRing, contactShadow);

  return {
    playerId,
    root,
    bodyGroup,
    modelRoot,
    bones,
    mixer,
    clips,
    playerRing,
    contactShadow,
  };
}
