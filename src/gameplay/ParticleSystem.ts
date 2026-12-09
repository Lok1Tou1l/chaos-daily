import * as THREE from 'three';

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
}

const POOL_SIZE = 140;

export class ParticleSystem {
  private instanced: THREE.InstancedMesh;
  private pool: Particle[] = [];
  private dummy = new THREE.Object3D();

  constructor(scene: THREE.Scene) {
    const geo = new THREE.SphereGeometry(0.08, 8, 6);
    const mat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.4,
      metalness: 0.05,
    });
    this.instanced = new THREE.InstancedMesh(geo, mat, POOL_SIZE);
    this.instanced.frustumCulled = false;

    for (let i = 0; i < POOL_SIZE; i++) {
      this.pool.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        size: 1,
        color: new THREE.Color('#ffffff'),
      });
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.instanced.setMatrixAt(i, this.dummy.matrix);
      this.instanced.setColorAt(i, new THREE.Color('#ffffff'));
    }
    this.instanced.instanceMatrix.needsUpdate = true;
    if (this.instanced.instanceColor) {
      this.instanced.instanceColor.needsUpdate = true;
    }
    scene.add(this.instanced);
  }

  emitBurst(
    x: number,
    y: number,
    z: number,
    colorHex: string,
    count = 10,
    speed = 2.4,
    size = 1.0,
    upBias = 2.2,
  ): void {
    let spawned = 0;
    for (let i = 0; i < POOL_SIZE && spawned < count; i++) {
      const p = this.pool[i];
      if (p.active) continue;
      p.active = true;
      p.pos.set(
        x + (Math.random() - 0.5) * 0.25,
        y + (Math.random() - 0.5) * 0.15,
        z + (Math.random() - 0.5) * 0.25,
      );
      const angle = Math.random() * Math.PI * 2;
      const r = Math.random() * speed;
      p.vel.set(Math.cos(angle) * r, upBias + Math.random() * 1.4, Math.sin(angle) * r);
      p.maxLife = 0.45 + Math.random() * 0.45;
      p.life = p.maxLife;
      p.size = size * (0.7 + Math.random() * 0.6);
      p.color.set(colorHex);
      this.instanced.setColorAt(i, p.color);
      spawned++;
    }
    if (this.instanced.instanceColor) {
      this.instanced.instanceColor.needsUpdate = true;
    }
  }

  update(dt: number): void {
    let dirty = false;
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.instanced.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      p.vel.y -= 3.2 * dt;
      p.pos.addScaledVector(p.vel, dt);
      const t = p.life / p.maxLife;
      this.dummy.position.copy(p.pos);
      this.dummy.scale.setScalar(p.size * t);
      this.dummy.updateMatrix();
      this.instanced.setMatrixAt(i, this.dummy.matrix);
    }

    if (dirty) {
      this.instanced.instanceMatrix.needsUpdate = true;
    }
  }
}
