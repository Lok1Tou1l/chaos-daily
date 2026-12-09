import RAPIER from '@dimforge/rapier3d-compat';

export const COLLISION_GROUP_WORLD = 0x0001;
export const COLLISION_GROUP_PLAYER = 0x0002;
export const COLLISION_GROUP_PROP = 0x0004;
export const COLLISION_GROUP_CARRIED = 0x0008;

export function makeCollisionGroups(membership: number, filter: number): number {
  return ((membership & 0xffff) << 16) | (filter & 0xffff);
}

export class PhysicsWorld {
  readonly RAPIER: typeof RAPIER;
  readonly world: RAPIER.World;
  readonly fixedTimestep = 1 / 60;
  private accumulator = 0;

  private constructor(rapierModule: typeof RAPIER) {
    this.RAPIER = rapierModule;
    this.world = new rapierModule.World({ x: 0.0, y: -22.0, z: 0.0 });
  }

  static async create(): Promise<PhysicsWorld> {
    await RAPIER.init();
    return new PhysicsWorld(RAPIER);
  }

  step(frameDt: number): number {
    this.accumulator += frameDt;
    const maxAccumulator = this.fixedTimestep * 4;
    if (this.accumulator > maxAccumulator) {
      this.accumulator = maxAccumulator;
    }

    let steps = 0;
    while (this.accumulator >= this.fixedTimestep) {
      this.world.step();
      this.accumulator -= this.fixedTimestep;
      steps++;
    }
    return steps;
  }

  createStaticBox(
    hx: number,
    hy: number,
    hz: number,
    x: number,
    y: number,
    z: number,
    restitution = 0.2,
    friction = 0.7,
  ): { body: RAPIER.RigidBody; collider: RAPIER.Collider } {
    const bodyDesc = this.RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z);
    const body = this.world.createRigidBody(bodyDesc);
    const colDesc = this.RAPIER.ColliderDesc.cuboid(hx, hy, hz)
      .setRestitution(restitution)
      .setFriction(friction)
      .setCollisionGroups(
        makeCollisionGroups(
          COLLISION_GROUP_WORLD,
          COLLISION_GROUP_WORLD | COLLISION_GROUP_PLAYER | COLLISION_GROUP_PROP,
        ),
      );
    const collider = this.world.createCollider(colDesc, body);
    return { body, collider };
  }

  createDynamicBox(
    hx: number,
    hy: number,
    hz: number,
    x: number,
    y: number,
    z: number,
    mass = 1.2,
    restitution = 0.28,
    friction = 0.65,
  ): { body: RAPIER.RigidBody; collider: RAPIER.Collider } {
    const bodyDesc = this.RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setLinearDamping(0.45)
      .setAngularDamping(0.85)
      .setCcdEnabled(true);
    const body = this.world.createRigidBody(bodyDesc);
    const colDesc = this.RAPIER.ColliderDesc.cuboid(hx, hy, hz)
      .setMass(mass)
      .setRestitution(restitution)
      .setFriction(friction)
      .setCollisionGroups(
        makeCollisionGroups(
          COLLISION_GROUP_PROP,
          COLLISION_GROUP_WORLD | COLLISION_GROUP_PLAYER | COLLISION_GROUP_PROP,
        ),
      );
    const collider = this.world.createCollider(colDesc, body);
    return { body, collider };
  }

  createDynamicCylinder(
    halfHeight: number,
    radius: number,
    x: number,
    y: number,
    z: number,
    mass = 1.0,
    restitution = 0.25,
    friction = 0.65,
  ): { body: RAPIER.RigidBody; collider: RAPIER.Collider } {
    const bodyDesc = this.RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setLinearDamping(0.45)
      .setAngularDamping(0.85)
      .setCcdEnabled(true);
    const body = this.world.createRigidBody(bodyDesc);
    const colDesc = this.RAPIER.ColliderDesc.cylinder(halfHeight, radius)
      .setMass(mass)
      .setRestitution(restitution)
      .setFriction(friction)
      .setCollisionGroups(
        makeCollisionGroups(
          COLLISION_GROUP_PROP,
          COLLISION_GROUP_WORLD | COLLISION_GROUP_PLAYER | COLLISION_GROUP_PROP,
        ),
      );
    const collider = this.world.createCollider(colDesc, body);
    return { body, collider };
  }

  getBodyCount(): number {
    return this.world.bodies.len();
  }

  dispose(): void {
    this.world.free();
  }
}
