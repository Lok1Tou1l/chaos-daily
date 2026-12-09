import * as THREE from 'three';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { APARTMENT_CAMERA_ZONES } from '../rendering/CameraZone';

export class DebugOverlay {
  private lines: THREE.LineSegments;
  private zoneLines: THREE.LineSegments;
  private enabled = false;

  constructor(scene: THREE.Scene) {
    const mat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.75,
    });
    this.lines = new THREE.LineSegments(new THREE.BufferGeometry(), mat);
    this.lines.visible = false;
    this.lines.frustumCulled = false;
    scene.add(this.lines);

    // Camera zone bounds outlines
    const pts: number[] = [];
    for (const z of APARTMENT_CAMERA_ZONES) {
      const y = 0.08;
      const { minX, maxX, minZ, maxZ } = z.bounds;
      pts.push(
        minX, y, minZ, maxX, y, minZ,
        maxX, y, minZ, maxX, y, maxZ,
        maxX, y, maxZ, minX, y, maxZ,
        minX, y, maxZ, minX, y, minZ,
      );
    }
    const zoneGeo = new THREE.BufferGeometry();
    zoneGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.zoneLines = new THREE.LineSegments(
      zoneGeo,
      new THREE.LineBasicMaterial({ color: '#38bdf8' }),
    );
    this.zoneLines.visible = false;
    scene.add(this.zoneLines);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.lines.visible = enabled;
    this.zoneLines.visible = enabled;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  toggle(): boolean {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  update(physics: PhysicsWorld): void {
    if (!this.enabled) return;
    const buffers = physics.world.debugRender();
    this.lines.geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(buffers.vertices, 3),
    );
    this.lines.geometry.setAttribute(
      'color',
      new THREE.BufferAttribute(buffers.colors, 4),
    );
  }

  dispose(): void {
    this.lines.geometry.dispose();
    (this.lines.material as THREE.Material).dispose();
    this.zoneLines.geometry.dispose();
    (this.zoneLines.material as THREE.Material).dispose();
  }
}
