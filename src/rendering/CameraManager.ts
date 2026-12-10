import * as THREE from 'three';
import { clamp, damp } from '../utils/MathUtils';
import { APARTMENT_CAMERA_ZONES, type CameraZone } from './CameraZone';

export interface OccludableMesh {
  mesh: THREE.Mesh;
  baseOpacity: number;
  material: THREE.MeshStandardMaterial;
}

const _camPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _playerCenter = new THREE.Vector3();

export class CameraManager {
  readonly camera: THREE.PerspectiveCamera;
  private zones: CameraZone[] = APARTMENT_CAMERA_ZONES;
  private activeZone: CameraZone = APARTMENT_CAMERA_ZONES[0];
  private currentPos = new THREE.Vector3();
  private currentLook = new THREE.Vector3();
  private occludables: OccludableMesh[] = [];
  private shakeTime = 0;
  private shakeDuration = 0;
  private shakeIntensity = 0;

  private titleMode = true;
  private titleTime = 0;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(40, aspect, 0.2, 80);
    this.currentPos.copy(this.activeZone.cameraPosition);
    this.currentLook.copy(this.activeZone.lookAt);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  setTitleMode(enabled: boolean): void {
    this.titleMode = enabled;
  }

  getActiveZone(): CameraZone {
    return this.activeZone;
  }

  setZones(zones: CameraZone[]): void {
    this.zones = zones.length > 0 ? zones : APARTMENT_CAMERA_ZONES;
    this.reset();
  }

  clearOccludables(): void {
    this.occludables = [];
  }

  registerOccludable(mesh: THREE.Mesh): void {
    const mat = mesh.material as THREE.MeshStandardMaterial;
    mat.transparent = true;
    this.occludables.push({
      mesh,
      baseOpacity: mat.opacity ?? 1,
      material: mat,
    });
  }

  triggerShake(intensity: number, duration: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = Math.max(this.shakeDuration, duration);
    this.shakeTime = this.shakeDuration;
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  private isInsideZone(pos: THREE.Vector3, zone: CameraZone, margin = 0): boolean {
    return (
      pos.x >= zone.bounds.minX + margin &&
      pos.x <= zone.bounds.maxX - margin &&
      pos.z >= zone.bounds.minZ + margin &&
      pos.z <= zone.bounds.maxZ - margin
    );
  }

  update(dt: number, lokiPos: THREE.Vector3, manarPos: THREE.Vector3): void {
    if (this.titleMode) {
      this.titleTime += dt;
      const swayX = Math.sin(this.titleTime * 0.35) * 1.1;
      const swayZ = Math.cos(this.titleTime * 0.25) * 0.5;
      _camPos.set(-0.9 + swayX, 9.3, 10.8 + swayZ);
      _targetLook.set(-0.2, 0.8, -0.35);
      this.currentPos.x = damp(this.currentPos.x, _camPos.x, 3, dt);
      this.currentPos.y = damp(this.currentPos.y, _camPos.y, 3, dt);
      this.currentPos.z = damp(this.currentPos.z, _camPos.z, 3, dt);
      this.currentLook.x = damp(this.currentLook.x, _targetLook.x, 3, dt);
      this.currentLook.y = damp(this.currentLook.y, _targetLook.y, 3, dt);
      this.currentLook.z = damp(this.currentLook.z, _targetLook.z, 3, dt);
      this.camera.position.copy(this.currentPos);
      this.camera.lookAt(this.currentLook);
      return;
    }

    const kitchenZone = this.zones[0];
    const hallZone = this.zones[1] ?? this.zones[0];
    const margin = 0.2;

    if (
      this.activeZone.id === kitchenZone.id &&
      hallZone !== kitchenZone &&
      this.isInsideZone(lokiPos, hallZone, margin) &&
      this.isInsideZone(manarPos, hallZone, margin)
    ) {
      this.activeZone = hallZone;
    } else if (
      this.activeZone.id === hallZone.id &&
      hallZone !== kitchenZone &&
      this.isInsideZone(lokiPos, kitchenZone, margin) &&
      this.isInsideZone(manarPos, kitchenZone, margin)
    ) {
      this.activeZone = kitchenZone;
    }

    const midX = (lokiPos.x + manarPos.x) * 0.5;
    const spreadX = Math.abs(lokiPos.x - manarPos.x);
    const zone = this.activeZone;

    let desiredCamX = zone.cameraPosition.x;
    let desiredLookX = zone.lookAt.x;
    let desiredCamY = zone.cameraPosition.y;
    let desiredCamZ = zone.cameraPosition.z;

    if (spreadX > 6.2) {
      const extraPull = clamp((spreadX - 6.2) * 0.45, 0, 2.4);
      desiredCamX = clamp(midX - 0.5, -1.6, 2.6);
      desiredLookX = clamp(midX, -0.5, 2.6);
      desiredCamY += extraPull * 0.65;
      desiredCamZ += extraPull * 0.85;
    } else {
      desiredCamX = clamp(
        zone.cameraPosition.x + (midX - zone.lookAt.x) * 0.14,
        zone.cameraPosition.x - 0.9,
        zone.cameraPosition.x + 0.9,
      );
      desiredLookX = clamp(
        zone.lookAt.x + (midX - zone.lookAt.x) * 0.14,
        zone.lookAt.x - 0.9,
        zone.lookAt.x + 0.9,
      );
    }

    const spd = zone.blendSpeed;
    this.currentPos.x = damp(this.currentPos.x, desiredCamX, spd, dt);
    this.currentPos.y = damp(this.currentPos.y, desiredCamY, spd, dt);
    this.currentPos.z = damp(this.currentPos.z, desiredCamZ, spd, dt);

    this.currentLook.x = damp(this.currentLook.x, desiredLookX, spd, dt);
    this.currentLook.y = damp(this.currentLook.y, zone.lookAt.y, spd, dt);
    this.currentLook.z = damp(this.currentLook.z, zone.lookAt.z, spd, dt);

    this.camera.position.copy(this.currentPos);

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const decay = this.shakeDuration > 0 ? this.shakeTime / this.shakeDuration : 0;
      const mag = this.shakeIntensity * decay;
      this.camera.position.x += (Math.random() - 0.5) * 2 * mag;
      this.camera.position.y += (Math.random() - 0.5) * 2 * mag;
    }

    this.camera.lookAt(this.currentLook);
    this.updateOcclusion(dt, lokiPos, manarPos);
  }

  private updateOcclusion(dt: number, lokiPos: THREE.Vector3, manarPos: THREE.Vector3): void {
    if (this.occludables.length === 0) return;

    const occludedMeshes = new Set<THREE.Object3D>();
    const targets = [lokiPos, manarPos];
    const meshes = this.occludables.map((o) => o.mesh);

    for (const p of targets) {
      _playerCenter.set(p.x, p.y + 0.85, p.z);
      _rayDir.copy(_playerCenter).sub(this.camera.position);
      const dist = _rayDir.length();
      if (dist < 0.1) continue;
      _rayDir.divideScalar(dist);
      _raycaster.set(this.camera.position, _rayDir);
      _raycaster.far = dist - 0.35;
      const hits = _raycaster.intersectObjects(meshes, false);
      for (const h of hits) {
        occludedMeshes.add(h.object);
      }
    }

    for (const item of this.occludables) {
      const targetOpacity = occludedMeshes.has(item.mesh) ? 0.28 : item.baseOpacity;
      item.material.opacity = damp(item.material.opacity, targetOpacity, 10, dt);
    }
  }

  reset(): void {
    this.activeZone = this.zones[0];
    this.currentPos.copy(this.activeZone.cameraPosition);
    this.currentLook.copy(this.activeZone.lookAt);
    this.shakeTime = 0;
  }
}
