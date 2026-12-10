import * as THREE from 'three';

export interface CameraZone {
  id: string;
  label: string;
  cameraPosition: THREE.Vector3;
  lookAt: THREE.Vector3;
  bounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
  blendSpeed: number;
}

export const APARTMENT_CAMERA_ZONES: CameraZone[] = [
  {
    id: 'kitchen',
    label: 'Kitchen & Dining',
    // 3/4 isometric cutaway matching the diorama reference composition
    cameraPosition: new THREE.Vector3(-1.35, 9.7, 10.65),
    lookAt: new THREE.Vector3(0.05, 0.72, -0.35),
    bounds: {
      minX: -6.4,
      maxX: 3.1,
      minZ: -4.5,
      maxZ: 4.3,
    },
    blendSpeed: 4.0,
  },
  {
    id: 'hallway',
    label: 'Cat Corner & Hallway',
    cameraPosition: new THREE.Vector3(2.45, 9.5, 10.45),
    lookAt: new THREE.Vector3(2.55, 0.72, -0.45),
    bounds: {
      minX: 3.15,
      maxX: 8.6,
      minZ: -4.5,
      maxZ: 4.3,
    },
    blendSpeed: 4.0,
  },
];

export const MINISHOP_CAMERA_ZONES: CameraZone[] = [
  {
    id: 'aisles',
    label: 'Aisles & Freezer',
    cameraPosition: new THREE.Vector3(-1.35, 9.7, 10.65),
    lookAt: new THREE.Vector3(0.05, 0.72, -0.35),
    bounds: {
      minX: -6.4,
      maxX: 2.6,
      minZ: -4.5,
      maxZ: 4.3,
    },
    blendSpeed: 4.0,
  },
  {
    id: 'checkout',
    label: 'Checkout & Gacha Corner',
    cameraPosition: new THREE.Vector3(2.25, 9.5, 10.45),
    lookAt: new THREE.Vector3(2.35, 0.72, -0.4),
    bounds: {
      minX: 2.65,
      maxX: 8.4,
      minZ: -4.5,
      maxZ: 4.3,
    },
    blendSpeed: 4.0,
  },
];
