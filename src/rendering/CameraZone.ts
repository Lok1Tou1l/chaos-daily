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
    label: 'Kitchen',
    // Fixed 3/4 isometric-inspired perspective (height ~10.8, distance ~11.8, ~40 deg downward)
    cameraPosition: new THREE.Vector3(-2.1, 9.6, 10.6),
    lookAt: new THREE.Vector3(-2.1, 0.65, 0.25),
    bounds: {
      minX: -8.2,
      maxX: 1.6,
      minZ: -4.8,
      maxZ: 4.8,
    },
    blendSpeed: 4.2,
  },
  {
    id: 'dining',
    label: 'Dining Nook',
    cameraPosition: new THREE.Vector3(3.6, 9.6, 10.6),
    lookAt: new THREE.Vector3(3.6, 0.65, 0.35),
    bounds: {
      minX: 1.8,
      maxX: 8.2,
      minZ: -4.8,
      maxZ: 4.8,
    },
    blendSpeed: 4.2,
  },
];
