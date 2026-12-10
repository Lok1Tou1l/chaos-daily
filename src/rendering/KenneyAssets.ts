import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export type KenneyModelName =
  | 'bottle-return'
  | 'cash-register'
  | 'cash-register-self'
  | 'column'
  | 'display-bread'
  | 'display-cans'
  | 'display-flowers'
  | 'display-fruit'
  | 'display-small'
  | 'fence'
  | 'fence-door-rotate'
  | 'floor'
  | 'floor-wood'
  | 'freezer'
  | 'freezers-standing'
  | 'gacha-machine'
  | 'hand-truck'
  | 'shelf-bags'
  | 'shelf-boxes'
  | 'shelf-end'
  | 'shopping-basket'
  | 'shopping-cart'
  | 'wall'
  | 'wall-corner'
  | 'wall-door-rotate'
  | 'wall-window';

const MODEL_LIST: KenneyModelName[] = [
  'bottle-return',
  'cash-register',
  'cash-register-self',
  'column',
  'display-bread',
  'display-cans',
  'display-flowers',
  'display-fruit',
  'display-small',
  'fence',
  'fence-door-rotate',
  'floor',
  'floor-wood',
  'freezer',
  'freezers-standing',
  'gacha-machine',
  'hand-truck',
  'shelf-bags',
  'shelf-boxes',
  'shelf-end',
  'shopping-basket',
  'shopping-cart',
  'wall',
  'wall-corner',
  'wall-door-rotate',
  'wall-window',
];

const cache = new Map<KenneyModelName, THREE.Group>();
const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();

export async function preloadKenneyAssets(): Promise<void> {
  const loader = new GLTFLoader();
  await Promise.all(
    MODEL_LIST.map(
      (name) =>
        new Promise<void>((resolve) => {
          if (cache.has(name)) {
            resolve();
            return;
          }
          loader.load(
            `/assets/kenney/${name}.glb`,
            (gltf) => {
              gltf.scene.traverse((obj) => {
                if ((obj as THREE.Mesh).isMesh) {
                  const mesh = obj as THREE.Mesh;
                  mesh.castShadow = true;
                  mesh.receiveShadow = true;
                }
              });
              cache.set(name, gltf.scene);
              resolve();
            },
            undefined,
            (err) => {
              console.warn(`Kenney asset "${name}" failed to load:`, err);
              resolve();
            },
          );
        }),
    ),
  );
}

export interface KenneySpawnOptions {
  /** Uniform scale multiplier (applied when targetHeight is not specified) */
  scale?: number;
  /** Scales the model uniformly so its bounding height equals targetHeight */
  targetHeight?: number;
  /** Shifts inner mesh so X/Z center sits at origin and bottom sits at y=0 (or centered at origin if centerY=true) */
  centerXZ?: boolean;
  centerY?: boolean;
}

/**
 * Returns a fresh cloned THREE.Group wrapping the requested Kenney Mini-Shop model.
 * Falls back to a small colored block if the asset is not yet cached.
 */
export function instantiateKenneyModel(
  name: KenneyModelName,
  opts: KenneySpawnOptions = {},
): THREE.Group {
  const wrapper = new THREE.Group();
  const base = cache.get(name);
  if (!base) {
    const fallback = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.4, 0.4),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.7 }),
    );
    fallback.position.y = opts.centerY ? 0 : 0.2;
    wrapper.add(fallback);
    return wrapper;
  }

  const clone = base.clone(true);
  clone.updateMatrixWorld(true);
  _box.setFromObject(clone);
  _box.getSize(_size);
  _box.getCenter(_center);

  let s = opts.scale ?? 1;
  if (opts.targetHeight && _size.y > 0.001) {
    s = opts.targetHeight / _size.y;
  }
  clone.scale.setScalar(s);

  const offsetX = opts.centerXZ ? -_center.x * s : 0;
  const offsetZ = opts.centerXZ ? -_center.z * s : 0;
  const offsetY = opts.centerY ? -_center.y * s : -_box.min.y * s;
  clone.position.set(offsetX, offsetY, offsetZ);

  wrapper.add(clone);
  return wrapper;
}
