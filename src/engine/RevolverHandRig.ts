import * as THREE from 'three';

export const REVOLVER_SPIN_DURATION = 2.0;

export interface RevolverHandRig {
  group: THREE.Group;
  setVisible: (visible: boolean) => void;
  isVisible: () => boolean;
  triggerShoot: () => void;
  triggerSpin: () => boolean;
  isSpinning: () => boolean;
  getMuzzleWorldPosAndDir: (
    outPos: THREE.Vector3,
    outDir: THREE.Vector3,
  ) => void;
  getSpinOriginWorldPos: (outPos: THREE.Vector3) => void;
  update: (
    dt: number,
    elapsedSec: number,
    onSpinSparkle?: (worldPos: THREE.Vector3) => void,
  ) => void;
  dispose: () => void;
}

/**
 * 3D Colt Anaconda style silver revolver held on the player's right hand (-Z forward aim).
 * Supports firing particle-only shots and a 2.0-second finger spin animation around the trigger guard.
 */
export function createRevolverHandRig(scale = 1.0): RevolverHandRig {
  const group = new THREE.Group();
  group.visible = false;
  group.scale.setScalar(scale);

  // Trigger guard pivot so spinning around X flips cleanly around the index finger
  const spinPivot = new THREE.Group();
  spinPivot.position.set(0, 0.018, -0.048);
  group.add(spinPivot);

  const recoilGroup = new THREE.Group();
  recoilGroup.position.set(0, -0.018, 0.048);
  spinPivot.add(recoilGroup);

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xe5e7eb,
    metalness: 0.92,
    roughness: 0.18,
  });
  const brushedSteelMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.88,
    roughness: 0.28,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.72,
    roughness: 0.42,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    metalness: 0.08,
    roughness: 0.86,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    metalness: 0.85,
    roughness: 0.28,
  });
  const orangeSightMat = new THREE.MeshStandardMaterial({
    color: 0xff4500,
    emissive: 0xea580c,
    emissiveIntensity: 0.42,
    roughness: 0.3,
    metalness: 0.1,
  });
  const muzzleFlashMat = new THREE.MeshBasicMaterial({
    color: 0xfff0a8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  // ---------------------------------------------------------------------------
  // 1. Ergonomic Black Rubber Grip (matching Colt Anaconda silhouette)
  // ---------------------------------------------------------------------------
  const gripPivot = new THREE.Group();
  gripPivot.position.set(0, -0.038, 0.008);
  gripPivot.rotation.x = -0.34;
  recoilGroup.add(gripPivot);

  const gripUpper = new THREE.Mesh(
    new THREE.BoxGeometry(0.031, 0.072, 0.044),
    gripMat,
  );
  gripUpper.position.set(0, 0.014, 0.0);

  const gripLower = new THREE.Mesh(
    new THREE.BoxGeometry(0.034, 0.056, 0.052),
    gripMat,
  );
  gripLower.position.set(0, -0.034, 0.008);

  const gripSpine = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.018, 0.11, 10),
    gripMat,
  );
  gripSpine.position.set(0, -0.008, 0.024);

  // Subtle finger groove ribs along front of grip
  const grooveGeo = new THREE.BoxGeometry(0.032, 0.009, 0.01);
  for (let i = 0; i < 3; i++) {
    const groove = new THREE.Mesh(grooveGeo, gripMat);
    groove.position.set(0, 0.015 - i * 0.024, -0.023 + i * 0.002);
    gripPivot.add(groove);
  }
  gripPivot.add(gripUpper, gripLower, gripSpine);

  // ---------------------------------------------------------------------------
  // 2. Main Stainless Frame, Trigger Guard, Trigger & Hammer
  // ---------------------------------------------------------------------------
  const frameMain = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 0.056, 0.095),
    steelMat,
  );
  frameMain.position.set(0, 0.048, -0.036);
  recoilGroup.add(frameMain);

  // Top strap over cylinder
  const topStrap = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.014, 0.092),
    steelMat,
  );
  topStrap.position.set(0, 0.098, -0.052);
  recoilGroup.add(topStrap);

  // Rear sight notch housing
  const rearSight = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.012, 0.022),
    darkMetalMat,
  );
  rearSight.position.set(0, 0.106, -0.008);
  recoilGroup.add(rearSight);

  // Frame back tang & Spur Hammer
  const backTang = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.058, 0.03),
    brushedSteelMat,
  );
  backTang.position.set(0, 0.056, 0.018);
  backTang.rotation.x = 0.28;
  recoilGroup.add(backTang);

  const hammerPivot = new THREE.Group();
  hammerPivot.position.set(0, 0.088, 0.006);
  const hammerBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.028, 0.026),
    brushedSteelMat,
  );
  hammerBody.position.set(0, 0.008, 0.012);
  hammerBody.rotation.x = 0.45;
  hammerPivot.add(hammerBody);
  recoilGroup.add(hammerPivot);

  // Cylinder latch on left side of frame
  const latch = new THREE.Mesh(
    new THREE.BoxGeometry(0.006, 0.014, 0.022),
    brushedSteelMat,
  );
  latch.position.set(-0.016, 0.068, -0.008);
  recoilGroup.add(latch);

  // Trigger guard ring & curved trigger
  const guardRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.022, 0.0042, 8, 18),
    steelMat,
  );
  guardRing.rotation.y = Math.PI * 0.5;
  guardRing.position.set(0, 0.018, -0.048);
  recoilGroup.add(guardRing);

  const triggerMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.006, 0.022, 0.008),
    brushedSteelMat,
  );
  triggerMesh.position.set(0, 0.021, -0.043);
  triggerMesh.rotation.x = 0.35;
  recoilGroup.add(triggerMesh);

  // ---------------------------------------------------------------------------
  // 3. Revolving 6-Shot Fluted Cylinder
  // ---------------------------------------------------------------------------
  const cylinderGroup = new THREE.Group();
  cylinderGroup.position.set(0, 0.066, -0.056);
  recoilGroup.add(cylinderGroup);

  const cylCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.029, 0.029, 0.066, 18),
    steelMat,
  );
  cylCore.rotation.x = Math.PI * 0.5;
  cylinderGroup.add(cylCore);

  const fluteGeo = new THREE.BoxGeometry(0.007, 0.008, 0.05);
  const chamberGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.068, 8);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const fluteAngle = a + Math.PI / 6;
    const flute = new THREE.Mesh(fluteGeo, darkMetalMat);
    flute.position.set(
      Math.cos(fluteAngle) * 0.0275,
      Math.sin(fluteAngle) * 0.0275,
      0,
    );
    flute.rotation.z = fluteAngle;
    cylinderGroup.add(flute);

    const chamber = new THREE.Mesh(chamberGeo, brassMat);
    chamber.rotation.x = Math.PI * 0.5;
    chamber.position.set(Math.cos(a) * 0.017, Math.sin(a) * 0.017, 0);
    cylinderGroup.add(chamber);
  }

  // ---------------------------------------------------------------------------
  // 4. Long Stainless Barrel with Heavy Underlug & 3-Slot Vented Top Rib
  // ---------------------------------------------------------------------------
  const barrelLength = 0.215;
  const barrelCenterZ = -0.095 - barrelLength * 0.5;

  const mainBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0145, 0.0145, barrelLength, 16),
    steelMat,
  );
  mainBarrel.rotation.x = Math.PI * 0.5;
  mainBarrel.position.set(0, 0.074, barrelCenterZ);
  recoilGroup.add(mainBarrel);

  // Dark recessed bore face at muzzle
  const boreHole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0085, 0.0085, 0.008, 12),
    darkMetalMat,
  );
  boreHole.rotation.x = Math.PI * 0.5;
  boreHole.position.set(0, 0.074, -0.095 - barrelLength + 0.002);
  recoilGroup.add(boreHole);

  // Full-length heavy underlug shroud
  const underlug = new THREE.Mesh(
    new THREE.BoxGeometry(0.023, 0.024, barrelLength * 0.96),
    steelMat,
  );
  underlug.position.set(0, 0.056, barrelCenterZ + 0.004);
  recoilGroup.add(underlug);

  // Ejector rod under barrel shroud
  const ejectorRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0048, 0.0048, 0.1, 8),
    darkMetalMat,
  );
  ejectorRod.rotation.x = Math.PI * 0.5;
  ejectorRod.position.set(0, 0.053, -0.142);
  recoilGroup.add(ejectorRod);

  // Vented top rib & signature 3 rectangular rib cutouts
  const topRib = new THREE.Mesh(
    new THREE.BoxGeometry(0.0155, 0.016, barrelLength * 0.98),
    steelMat,
  );
  topRib.position.set(0, 0.094, barrelCenterZ);
  recoilGroup.add(topRib);

  const ventGeo = new THREE.BoxGeometry(0.0168, 0.0085, 0.036);
  for (let i = 0; i < 3; i++) {
    const vent = new THREE.Mesh(ventGeo, darkMetalMat);
    vent.position.set(0, 0.092, -0.135 - i * 0.058);
    recoilGroup.add(vent);
  }

  // Bright Orange Ramp Front Sight (matching Colt Anaconda ref image)
  const frontSight = new THREE.Mesh(
    new THREE.BoxGeometry(0.007, 0.012, 0.022),
    orangeSightMat,
  );
  frontSight.position.set(0, 0.105, -0.095 - barrelLength + 0.016);
  recoilGroup.add(frontSight);

  // ---------------------------------------------------------------------------
  // 5. Muzzle Anchor & Additive Flash Star
  // ---------------------------------------------------------------------------
  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.position.set(0, 0.074, -0.095 - barrelLength - 0.005);
  recoilGroup.add(muzzleAnchor);

  const flashGroup = new THREE.Group();
  flashGroup.position.copy(muzzleAnchor.position);
  flashGroup.visible = false;
  const flashPlaneA = new THREE.Mesh(
    new THREE.PlaneGeometry(0.11, 0.11),
    muzzleFlashMat,
  );
  const flashPlaneB = new THREE.Mesh(
    new THREE.PlaneGeometry(0.11, 0.11),
    muzzleFlashMat,
  );
  flashPlaneB.rotation.z = Math.PI * 0.25;
  const flashCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.024, 10, 8),
    muzzleFlashMat,
  );
  flashGroup.add(flashPlaneA, flashPlaneB, flashCore);
  recoilGroup.add(flashGroup);

  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj !== flashPlaneA && obj !== flashPlaneB && obj !== flashCore) {
      obj.castShadow = true;
    }
  });

  // ---------------------------------------------------------------------------
  // Runtime Animation State
  // ---------------------------------------------------------------------------
  let spinTimer = 0;
  let flashTimer = 0;
  let recoilAmount = 0;
  let cylinderBaseAngle = 0;
  let spinSparkleAccum = 0;

  const _tmpWorldPos = new THREE.Vector3();
  const _tmpWorldQuat = new THREE.Quaternion();

  const easeInOutCubic = (t: number): number =>
    t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  return {
    group,
    setVisible: (visible: boolean) => {
      group.visible = visible;
      if (!visible) {
        spinTimer = 0;
        flashTimer = 0;
        recoilAmount = 0;
        flashGroup.visible = false;
        spinPivot.rotation.set(0, 0, 0);
        recoilGroup.position.set(0, -0.018, 0.048);
        recoilGroup.rotation.set(0, 0, 0);
      }
    },
    isVisible: () => group.visible,
    triggerShoot: () => {
      flashTimer = 0.095;
      recoilAmount = 1.0;
      cylinderBaseAngle += Math.PI / 3;
      flashGroup.visible = true;
      flashGroup.rotation.z = Math.random() * Math.PI * 2;
      flashGroup.scale.setScalar(0.85 + Math.random() * 0.45);
      muzzleFlashMat.opacity = 0.95;
    },
    triggerSpin: () => {
      if (!group.visible) return false;
      spinTimer = REVOLVER_SPIN_DURATION;
      spinSparkleAccum = 0;
      return true;
    },
    isSpinning: () => spinTimer > 0,
    getMuzzleWorldPosAndDir: (outPos: THREE.Vector3, outDir: THREE.Vector3) => {
      group.updateMatrixWorld(true);
      muzzleAnchor.getWorldPosition(outPos);
      muzzleAnchor.getWorldQuaternion(_tmpWorldQuat);
      outDir.set(0, 0, -1).applyQuaternion(_tmpWorldQuat).normalize();
    },
    getSpinOriginWorldPos: (outPos: THREE.Vector3) => {
      group.updateMatrixWorld(true);
      spinPivot.getWorldPosition(outPos);
    },
    update: (
      dt: number,
      _elapsedSec: number,
      onSpinSparkle?: (worldPos: THREE.Vector3) => void,
    ) => {
      if (!group.visible) return;

      // 2.0-second 3D gun-spin flourish around the trigger guard
      if (spinTimer > 0) {
        spinTimer = Math.max(0, spinTimer - dt);
        const u = 1 - spinTimer / REVOLVER_SPIN_DURATION;
        const eased = easeInOutCubic(u);
        // 4 crisp forward rotations across the 2.0s animation + stylish cant
        spinPivot.rotation.x = eased * Math.PI * 2 * 4;
        spinPivot.rotation.z = Math.sin(u * Math.PI) * 0.24;
        spinPivot.rotation.y = Math.sin(u * Math.PI * 2) * 0.09;
        cylinderGroup.rotation.z = cylinderBaseAngle + eased * Math.PI * 8;

        if (onSpinSparkle) {
          spinSparkleAccum += dt;
          if (spinSparkleAccum >= 0.045) {
            spinSparkleAccum = 0;
            muzzleAnchor.getWorldPosition(_tmpWorldPos);
            onSpinSparkle(_tmpWorldPos);
          }
        }
      } else {
        spinPivot.rotation.set(0, 0, 0);
        cylinderGroup.rotation.z += (cylinderBaseAngle - cylinderGroup.rotation.z) * Math.min(1, dt * 16);
      }

      // Crisp upward barrel kick + quick hammer snap on fire
      if (recoilAmount > 0) {
        recoilAmount = Math.max(0, recoilAmount - dt * 7.2);
      }
      recoilGroup.rotation.x = recoilAmount * 0.38;
      recoilGroup.position.set(0, -0.018 + recoilAmount * 0.008, 0.048 + recoilAmount * 0.026);
      hammerPivot.rotation.x = recoilAmount * -0.55;

      if (flashTimer > 0) {
        flashTimer = Math.max(0, flashTimer - dt);
        if (flashTimer <= 0) {
          flashGroup.visible = false;
          muzzleFlashMat.opacity = 0;
        } else {
          muzzleFlashMat.opacity = Math.min(0.95, (flashTimer / 0.095) * 0.95);
        }
      }
    },
    dispose: () => {
      const geos = new Set<THREE.BufferGeometry>();
      const mats = new Set<THREE.Material>();
      group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) geos.add(mesh.geometry);
        if (mesh.material) {
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => mats.add(m));
          else mats.add(mesh.material);
        }
      });
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

// =============================================================================
// Particle-Only Revolver Effects (Muzzle Sparks, Smoke & Spin Glitter — Zero Damage)
// =============================================================================
interface GunParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  life: number;
  color: THREE.Color;
  kind: 'spark' | 'smoke' | 'glitter';
}

function createSoftParticleTex(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.78)');
    grad.addColorStop(0.75, 'rgba(255, 255, 255, 0.22)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class RevolverParticleManager {
  private readonly points: THREE.Points;
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.PointsMaterial;
  private readonly tex: THREE.CanvasTexture;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly pool: GunParticle[] = [];
  private cursor = 0;
  private static readonly MAX_PARTICLES = 180;

  private readonly _right = new THREE.Vector3();
  private readonly _up = new THREE.Vector3();
  private readonly _worldUp = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene) {
    this.positions = new Float32Array(RevolverParticleManager.MAX_PARTICLES * 3);
    this.colors = new Float32Array(RevolverParticleManager.MAX_PARTICLES * 3);

    for (let i = 0; i < RevolverParticleManager.MAX_PARTICLES; i++) {
      this.pool.push({
        active: false,
        pos: new THREE.Vector3(0, -999, 0),
        vel: new THREE.Vector3(),
        age: 0,
        life: 0.6,
        color: new THREE.Color(0xfbbf24),
        kind: 'spark',
      });
      this.positions[i * 3 + 1] = -999;
    }

    this.tex = createSoftParticleTex();
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));

    this.mat = new THREE.PointsMaterial({
      map: this.tex,
      size: 0.085,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });

    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  private alloc(): GunParticle {
    const p = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % RevolverParticleManager.MAX_PARTICLES;
    return p;
  }

  public triggerShotBurst(muzzlePos: THREE.Vector3, dir: THREE.Vector3): void {
    const d = dir.clone().normalize();
    if (Math.abs(d.dot(this._worldUp)) > 0.94) {
      this._right.set(1, 0, 0);
    } else {
      this._right.crossVectors(d, this._worldUp).normalize();
    }
    this._up.crossVectors(this._right, d).normalize();

    // Forward tracer & orange/gold sparks (particles only, zero damage)
    for (let i = 0; i < 24; i++) {
      const p = this.alloc();
      p.active = true;
      p.kind = 'spark';
      p.age = 0;
      p.life = 0.28 + Math.random() * 0.34;
      p.pos.copy(muzzlePos).addScaledVector(d, Math.random() * 0.08);
      const speed = 5.5 + Math.random() * 8.5;
      const spreadX = (Math.random() - 0.5) * 1.45;
      const spreadY = (Math.random() - 0.5) * 1.45;
      p.vel
        .copy(d)
        .multiplyScalar(speed)
        .addScaledVector(this._right, spreadX)
        .addScaledVector(this._up, spreadY);
      const roll = Math.random();
      p.color.setHex(roll < 0.45 ? 0xfef08a : roll < 0.8 ? 0xf97316 : 0xffffff);
    }

    // Drifting light gray gunpowder smoke puffs
    for (let i = 0; i < 10; i++) {
      const p = this.alloc();
      p.active = true;
      p.kind = 'smoke';
      p.age = 0;
      p.life = 0.55 + Math.random() * 0.45;
      p.pos.copy(muzzlePos).addScaledVector(d, 0.04 + Math.random() * 0.08);
      p.vel
        .copy(d)
        .multiplyScalar(0.9 + Math.random() * 1.5)
        .addScaledVector(this._right, (Math.random() - 0.5) * 0.65)
        .addScaledVector(this._up, 0.35 + Math.random() * 0.65);
      p.color.setHex(0xd1d5db);
    }
  }

  public triggerSpinSparkle(worldPos: THREE.Vector3): void {
    for (let i = 0; i < 2; i++) {
      const p = this.alloc();
      p.active = true;
      p.kind = 'glitter';
      p.age = 0;
      p.life = 0.25 + Math.random() * 0.2;
      p.pos.copy(worldPos);
      p.vel.set(
        (Math.random() - 0.5) * 0.9,
        0.25 + Math.random() * 0.7,
        (Math.random() - 0.5) * 0.9,
      );
      p.color.setHex(Math.random() < 0.5 ? 0xe2e8f0 : 0xfacc15);
    }
  }

  public update(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < RevolverParticleManager.MAX_PARTICLES; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      anyChanged = true;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        this.positions[i * 3 + 1] = -999;
        continue;
      }

      if (p.kind === 'smoke') {
        p.vel.multiplyScalar(Math.exp(-3.2 * dt));
        p.vel.y += 0.85 * dt;
      } else if (p.kind === 'spark') {
        p.vel.multiplyScalar(Math.exp(-2.4 * dt));
        p.vel.y -= 4.2 * dt;
      } else {
        p.vel.multiplyScalar(Math.exp(-3.0 * dt));
      }

      p.pos.addScaledVector(p.vel, dt);
      const fade = 1 - p.age / p.life;
      this.positions[i * 3] = p.pos.x;
      this.positions[i * 3 + 1] = p.pos.y;
      this.positions[i * 3 + 2] = p.pos.z;

      this.colors[i * 3] = p.color.r * fade;
      this.colors[i * 3 + 1] = p.color.g * fade;
      this.colors[i * 3 + 2] = p.color.b * fade;
    }

    if (anyChanged) {
      (this.geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (this.geo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  public dispose(): void {
    this.points.parent?.remove(this.points);
    this.tex.dispose();
    this.geo.dispose();
    this.mat.dispose();
  }
}
