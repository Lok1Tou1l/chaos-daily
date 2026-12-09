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
  private activeZone: CameraZone = APARTMENT_CAMERA_ZONES[0];
  private currentPos = new THREE.Vector3();
  private currentLook = new THREE.Vector3();
  private occludables: OccludableMesh[] = [];
  private shakeTime = 0;
  private shakeDuration = 0;
  private shakeIntensity = 0;

  // Title screen gentle orbit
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

  update(
    dt: number,
    lokiPos: THREE.Vector3,
    manarPos: THREE.Vector3,
  ): void {
    if (this.titleMode) {
      this.titleTime += dt;
      const swayX = Math.sin(this.titleTime * 0.35) * 1.4;
      const swayZ = Math.cos(this.titleTime * 0.25) * 0.65;
      _camPos.set(-0.5 + swayX, 8.8, 11.2 + swayZ);
      _targetLook.set(-0.4, 0.85, 0.1);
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

    // Room-based anti-ping-pong transition:
    // Only switch camera zone when BOTH players cross into the other room!
    const kitchenZone = APARTMENT_CAMERA_ZONES[0];
    const diningZone = APARTMENT_CAMERA_ZONES[1];
    const margin = 0.25;

    if (
      this.activeZone.id === 'kitchen' &&
      this.isInsideZone(lokiPos, diningZone, margin) &&
      this.isInsideZone(manarPos, diningZone, margin)
    ) {
      this.activeZone = diningZone;
    } else if (
      this.activeZone.id === 'dining' &&
      this.isInsideZone(lokiPos, kitchenZone, margin) &&
      this.isInsideZone(manarPos, kitchenZone, margin)
    ) {
      this.activeZone = kitchenZone;
    }

    // Gentle framing nudge when players split across rooms so both stay visible in frame!
    const midX = (lokiPos.x + manarPos.x) * 0.5;
    const spreadX = Math.abs(lokiPos.x - manarPos.x);
    const zone = this.activeZone;

    let desiredCamX = zone.cameraPosition.x;
    let desiredLookX = zone.lookAt.x;
    let desiredCamY = zone.cameraPosition.y;
    let desiredCamZ = zone.cameraPosition.z;

    if (spreadX > 5.5) {
      // Pull back subtly and bias toward midpoint so split players stay comfortably inside useful frame
      const extraPull = clamp((spreadX - 5.5) * 0.45, 0, 2.8);
      desiredCamX = clamp(midX, -1.8, 3.2);
      desiredLookX = desiredCamX;
      desiredCamY += extraPull * 0.7;
      desiredCamZ += extraPull * 0.9;
    } else {
      // Subtle horizontal bias within current room bounds
      desiredCamX = clamp(
        zone.cameraPosition.x + (midX - zone.lookAt.x) * 0.18,
        zone.cameraPosition.x - 1.1,
        zone.cameraPosition.x + 1.1,
      );
      desiredLookX = clamp(
        zone.lookAt.x + (midX - zone.lookAt.x) * 0.18,
        zone.lookAt.x - 1.1,
        zone.lookAt.x + 1.1,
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

    // Camera-aware occlusion fade for foreground counters/dividers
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
      const targetOpacity = occludedMeshes.has(item.mesh) ? 0.25 : item.baseOpacity;
      item.material.opacity = damp(item.material.opacity, targetOpacity, 10, dt);
    }
  }

  reset(): void {
    this.activeZone = APARTMENT_CAMERA_ZONES[0];
    this.currentPos.copy(this.activeZone.cameraPosition);
    this.currentLook.copy(this.activeZone.lookAt);
    this.shakeTime = 0;
  }
}
