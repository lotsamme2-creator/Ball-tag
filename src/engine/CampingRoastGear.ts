import * as THREE from 'three';

export type MarshmallowState = 'empty' | 'raw' | 'cooking' | 'cooked';

export interface CampingStickRig {
  group: THREE.Group;
  setVisible: (visible: boolean) => void;
  setMarshmallowState: (state: MarshmallowState, cookProgress: number) => void;
  getTipWorldPos: (out: THREE.Vector3) => THREE.Vector3;
  getHitTargets: () => THREE.Object3D[];
  update: (dt: number, elapsedSec: number) => void;
  dispose: () => void;
}

export interface CampfireRig {
  group: THREE.Group;
  placeAt: (x: number, y: number, z: number) => void;
  extinguish: () => void;
  isActive: () => boolean;
  getFireCenterWorld: (out: THREE.Vector3) => THREE.Vector3;
  update: (dt: number, elapsedSec: number) => void;
  dispose: () => void;
}

const RAW_MARSHMALLOW_COLOR = new THREE.Color(0xfffdf7);
const WARM_MARSHMALLOW_COLOR = new THREE.Color(0xfde68a);
const COOKED_MARSHMALLOW_COLOR = new THREE.Color(0xc26d27);
const TMP_COLOR = new THREE.Color();

function createSparkTexture(warmColor: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    if (warmColor) {
      g.addColorStop(0, 'rgba(255, 250, 210, 1)');
      g.addColorStop(0.38, 'rgba(251, 146, 60, 0.92)');
      g.addColorStop(0.75, 'rgba(239, 68, 68, 0.42)');
      g.addColorStop(1, 'rgba(239, 68, 68, 0)');
    } else {
      g.addColorStop(0, 'rgba(255, 253, 245, 1)');
      g.addColorStop(0.45, 'rgba(245, 208, 138, 0.95)');
      g.addColorStop(0.8, 'rgba(194, 109, 39, 0.55)');
      g.addColorStop(1, 'rgba(194, 109, 39, 0)');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCampingStickRig(): CampingStickRig {
  const group = new THREE.Group();
  group.visible = false;

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x6b3e1b,
    roughness: 0.78,
    metalness: 0.06,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x3b2210,
    roughness: 0.85,
    metalness: 0.04,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.25,
    metalness: 0.88,
  });
  const marshmallowMat = new THREE.MeshStandardMaterial({
    color: 0xfffdf7,
    emissive: 0x000000,
    emissiveIntensity: 0,
    roughness: 0.62,
    metalness: 0.02,
  });
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  mats.push(woodMat, gripMat, metalMat, marshmallowMat, hitMat);

  const stickPivot = new THREE.Group();
  stickPivot.position.set(0, 0.04, -0.04);
  stickPivot.rotation.x = -0.58;
  group.add(stickPivot);

  const shaftGeo = new THREE.CylinderGeometry(0.011, 0.015, 0.52, 10);
  const gripGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.13, 10);
  const collarGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.026, 10);
  const prongGeo = new THREE.CylinderGeometry(0.0038, 0.0045, 0.16, 8);
  const mallowBodyGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.056, 16);
  const mallowCapGeo = new THREE.SphereGeometry(0.032, 14, 10);
  const hitGeo = new THREE.SphereGeometry(0.11, 10, 8);
  geos.push(
    shaftGeo,
    gripGeo,
    collarGeo,
    prongGeo,
    mallowBodyGeo,
    mallowCapGeo,
    hitGeo,
  );

  const shaft = new THREE.Mesh(shaftGeo, woodMat);
  shaft.position.set(0, 0.22, 0);
  stickPivot.add(shaft);

  const grip = new THREE.Mesh(gripGeo, gripMat);
  grip.position.set(0, -0.01, 0);
  stickPivot.add(grip);

  const collar = new THREE.Mesh(collarGeo, metalMat);
  collar.position.set(0, 0.48, 0);
  stickPivot.add(collar);

  // Twin steel roasting fork prongs
  for (const sx of [-0.018, 0.018]) {
    const prong = new THREE.Mesh(prongGeo, metalMat);
    prong.position.set(sx, 0.565, 0);
    prong.rotation.z = sx > 0 ? -0.14 : 0.14;
    stickPivot.add(prong);
  }

  // Skewered Marshmallow at prong tip
  const marshmallowGroup = new THREE.Group();
  marshmallowGroup.position.set(0, 0.59, 0);
  marshmallowGroup.visible = false;

  const mallowBody = new THREE.Mesh(mallowBodyGeo, marshmallowMat);
  const mallowTop = new THREE.Mesh(mallowCapGeo, marshmallowMat);
  mallowTop.position.y = 0.026;
  mallowTop.scale.set(1, 0.45, 1);
  const mallowBot = new THREE.Mesh(mallowCapGeo, marshmallowMat);
  mallowBot.position.y = -0.026;
  mallowBot.scale.set(1, 0.45, 1);
  marshmallowGroup.add(mallowBody, mallowTop, mallowBot);
  stickPivot.add(marshmallowGroup);

  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.position.set(0, 0.58, 0);
  hitMesh.userData.campingMarshmallowHit = true;
  stickPivot.add(hitMesh);

  let currentState: MarshmallowState = 'empty';
  let currentProgress = 0;

  return {
    group,
    setVisible: (visible: boolean) => {
      group.visible = visible;
    },
    setMarshmallowState: (state: MarshmallowState, cookProgress: number) => {
      currentState = state;
      currentProgress = Math.max(0, Math.min(1, cookProgress));
      if (state === 'empty') {
        marshmallowGroup.visible = false;
        return;
      }
      marshmallowGroup.visible = true;
      if (state === 'raw') {
        marshmallowMat.color.copy(RAW_MARSHMALLOW_COLOR);
        marshmallowMat.emissive.setHex(0x000000);
        marshmallowMat.emissiveIntensity = 0;
        marshmallowGroup.scale.setScalar(1.0);
      } else if (state === 'cooking') {
        if (currentProgress < 0.5) {
          TMP_COLOR.lerpColors(
            RAW_MARSHMALLOW_COLOR,
            WARM_MARSHMALLOW_COLOR,
            currentProgress * 2,
          );
        } else {
          TMP_COLOR.lerpColors(
            WARM_MARSHMALLOW_COLOR,
            COOKED_MARSHMALLOW_COLOR,
            (currentProgress - 0.5) * 2,
          );
        }
        marshmallowMat.color.copy(TMP_COLOR);
        marshmallowMat.emissive.setHex(0xea580c);
        marshmallowMat.emissiveIntensity = 0.12 + currentProgress * 0.28;
        marshmallowGroup.scale.setScalar(1.0 + currentProgress * 0.16);
      } else {
        marshmallowMat.color.copy(COOKED_MARSHMALLOW_COLOR);
        marshmallowMat.emissive.setHex(0xd97706);
        marshmallowMat.emissiveIntensity = 0.3;
        marshmallowGroup.scale.setScalar(1.16);
      }
    },
    getTipWorldPos: (out: THREE.Vector3) => {
      marshmallowGroup.getWorldPosition(out);
      return out;
    },
    getHitTargets: () => [hitMesh, mallowBody],
    update: (_dt: number, elapsedSec: number) => {
      if (!group.visible || currentState === 'empty') return;
      if (currentState === 'cooking') {
        const wobble = Math.sin(elapsedSec * 22) * 0.03;
        marshmallowGroup.rotation.z = wobble;
        marshmallowMat.emissiveIntensity =
          0.18 + currentProgress * 0.25 + Math.sin(elapsedSec * 14) * 0.08;
      } else if (currentState === 'cooked') {
        marshmallowGroup.rotation.z = 0;
        marshmallowMat.emissiveIntensity = 0.26 + Math.sin(elapsedSec * 5) * 0.08;
      } else {
        marshmallowGroup.rotation.z = 0;
      }
    },
    dispose: () => {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

const CAMPFIRE_SPARK_COUNT = 22;

export function createCampfireRig(scene: THREE.Scene): CampfireRig {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.9,
    metalness: 0.06,
  });
  const charredLogMat = new THREE.MeshStandardMaterial({
    color: 0x451a03,
    roughness: 0.88,
    metalness: 0.04,
  });
  const coalMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xea580c,
    emissiveIntensity: 1.4,
    roughness: 0.6,
  });
  const outerFlameMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.9,
  });
  const innerFlameMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.95,
  });
  mats.push(stoneMat, charredLogMat, coalMat, outerFlameMat, innerFlameMat);

  // Ring of 10 river stones
  const stoneGeo = new THREE.DodecahedronGeometry(0.095, 0);
  geos.push(stoneGeo);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const stone = new THREE.Mesh(stoneGeo, stoneMat);
    stone.position.set(Math.cos(a) * 0.34, 0.055, Math.sin(a) * 0.34);
    stone.scale.set(1.15, 0.72, 0.95);
    stone.rotation.set(i * 0.4, a, i * 0.25);
    stone.castShadow = true;
    stone.receiveShadow = true;
    group.add(stone);
  }

  // Hot ember bed
  const coalGeo = new THREE.CylinderGeometry(0.26, 0.29, 0.04, 14);
  const coals = new THREE.Mesh(coalGeo, coalMat);
  coals.position.set(0, 0.025, 0);
  group.add(coals);
  geos.push(coalGeo);

  // Stacked firewood logs
  const logGeo = new THREE.CylinderGeometry(0.042, 0.048, 0.46, 8);
  geos.push(logGeo);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const log = new THREE.Mesh(logGeo, charredLogMat);
    log.position.set(Math.cos(a) * 0.09, 0.11, Math.sin(a) * 0.09);
    log.rotation.z = Math.cos(a) * 0.85;
    log.rotation.x = Math.sin(a) * 0.85;
    log.rotation.y = a;
    group.add(log);
  }

  // Multi-tongue animated flames
  const outerConeGeo = new THREE.ConeGeometry(0.14, 0.38, 10);
  const innerConeGeo = new THREE.ConeGeometry(0.085, 0.26, 9);
  geos.push(outerConeGeo, innerConeGeo);

  const flames: Array<{
    mesh: THREE.Mesh;
    baseY: number;
    speed: number;
    phase: number;
  }> = [];
  const outerOffsets: Array<[number, number, number, number]> = [
    [0, 0.24, 0, 1.05],
    [-0.08, 0.21, 0.06, 0.85],
    [0.08, 0.21, -0.05, 0.88],
  ];
  outerOffsets.forEach(([fx, fy, fz, sc], i) => {
    const m = new THREE.Mesh(outerConeGeo, outerFlameMat);
    m.position.set(fx, fy, fz);
    m.scale.setScalar(sc);
    group.add(m);
    flames.push({ mesh: m, baseY: fy, speed: 9.5 + i * 2.2, phase: i * 1.7 });
  });

  const innerOffsets: Array<[number, number, number, number]> = [
    [0, 0.2, 0.02, 1.0],
    [0.04, 0.18, -0.03, 0.8],
  ];
  innerOffsets.forEach(([fx, fy, fz, sc], i) => {
    const m = new THREE.Mesh(innerConeGeo, innerFlameMat);
    m.position.set(fx, fy, fz);
    m.scale.setScalar(sc);
    group.add(m);
    flames.push({ mesh: m, baseY: fy, speed: 12.5 + i * 2.5, phase: i * 2.3 });
  });

  // Warm Campfire Glow Light
  const light = new THREE.PointLight(0xff7b1c, 2.1, 6.2, 1.6);
  light.position.set(0, 0.42, 0);
  group.add(light);

  // Rising Sparks
  const sparkTex = createSparkTexture(true);
  const sparkPositions = new Float32Array(CAMPFIRE_SPARK_COUNT * 3);
  const sparkSeeds = Array.from({ length: CAMPFIRE_SPARK_COUNT }, (_, i) => ({
    angle: (i / CAMPFIRE_SPARK_COUNT) * Math.PI * 2,
    radius: 0.04 + (i % 5) * 0.045,
    y: (i % 6) * 0.14,
    speed: 0.45 + (i % 4) * 0.18,
  }));
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(sparkPositions, 3),
  );
  const sparkMat = new THREE.PointsMaterial({
    map: sparkTex,
    size: 0.075,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  group.add(sparks);
  geos.push(sparkGeo);
  mats.push(sparkMat);

  let active = false;
  let popScale = 1;

  return {
    group,
    placeAt: (x: number, y: number, z: number) => {
      group.position.set(x, y, z);
      group.visible = true;
      active = true;
      popScale = 0.25;
      group.scale.setScalar(popScale);
    },
    extinguish: () => {
      active = false;
      group.visible = false;
    },
    isActive: () => active,
    getFireCenterWorld: (out: THREE.Vector3) => {
      out.set(group.position.x, group.position.y + 0.28, group.position.z);
      return out;
    },
    update: (dt: number, elapsedSec: number) => {
      if (!active) return;
      if (popScale < 1) {
        popScale = Math.min(1, popScale + dt * 5.2);
        group.scale.setScalar(popScale);
      }
      coalMat.emissiveIntensity = 1.2 + Math.sin(elapsedSec * 7.5) * 0.3;
      light.intensity = 1.85 + Math.sin(elapsedSec * 14) * 0.35;

      for (const f of flames) {
        const flicker = Math.sin(elapsedSec * f.speed + f.phase);
        f.mesh.scale.y = 0.9 + flicker * 0.22;
        f.mesh.rotation.z = flicker * 0.1;
        f.mesh.position.y = f.baseY + flicker * 0.02;
      }

      for (let i = 0; i < CAMPFIRE_SPARK_COUNT; i++) {
        const s = sparkSeeds[i];
        s.y += dt * s.speed;
        s.angle += dt * 1.4;
        if (s.y > 1.05) s.y = 0.08;
        const idx = i * 3;
        sparkPositions[idx] = Math.cos(s.angle) * s.radius;
        sparkPositions[idx + 1] = s.y;
        sparkPositions[idx + 2] = Math.sin(s.angle) * s.radius;
      }
      const attr = sparkGeo.getAttribute('position') as THREE.BufferAttribute;
      attr.needsUpdate = true;
    },
    dispose: () => {
      sparkTex.dispose();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

interface CrumbParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
}

const CRUMB_POOL_SIZE = 64;

export class MarshmallowBurstManager {
  private readonly points: THREE.Points;
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.PointsMaterial;
  private readonly tex: THREE.CanvasTexture;
  private readonly positions = new Float32Array(CRUMB_POOL_SIZE * 3);
  private readonly particles: CrumbParticle[] = [];
  private cursor = 0;

  constructor(scene: THREE.Scene) {
    this.tex = createSparkTexture(false);
    for (let i = 0; i < CRUMB_POOL_SIZE; i++) {
      this.particles.push({
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        life: 0,
      });
      this.positions[i * 3 + 1] = -100;
    }

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.positions, 3),
    );
    this.mat = new THREE.PointsMaterial({
      map: this.tex,
      size: 0.11,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  public triggerEatBurst(worldPos: THREE.Vector3, count = 28): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.cursor];
      this.cursor = (this.cursor + 1) % CRUMB_POOL_SIZE;
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.8 + Math.random() * 2.1;
      p.pos.set(
        worldPos.x + (Math.random() - 0.5) * 0.12,
        worldPos.y + (Math.random() - 0.5) * 0.08,
        worldPos.z + (Math.random() - 0.5) * 0.12,
      );
      p.vel.set(
        Math.cos(angle) * speed,
        0.9 + Math.random() * 2.1,
        Math.sin(angle) * speed,
      );
      p.life = 0.55 + Math.random() * 0.4;
    }
  }

  public triggerCookSpark(worldPos: THREE.Vector3, count = 2): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.cursor];
      this.cursor = (this.cursor + 1) % CRUMB_POOL_SIZE;
      p.pos.set(
        worldPos.x + (Math.random() - 0.5) * 0.06,
        worldPos.y + 0.02,
        worldPos.z + (Math.random() - 0.5) * 0.06,
      );
      p.vel.set(
        (Math.random() - 0.5) * 0.45,
        0.75 + Math.random() * 0.8,
        (Math.random() - 0.5) * 0.45,
      );
      p.life = 0.35 + Math.random() * 0.2;
    }
  }

  public update(dt: number): void {
    let anyActive = false;
    for (let i = 0; i < CRUMB_POOL_SIZE; i++) {
      const p = this.particles[i];
      const idx = i * 3;
      if (p.life > 0) {
        anyActive = true;
        p.life -= dt;
        p.vel.y -= 5.8 * dt;
        p.pos.addScaledVector(p.vel, dt);
        this.positions[idx] = p.pos.x;
        this.positions[idx + 1] = p.pos.y;
        this.positions[idx + 2] = p.pos.z;
      } else {
        this.positions[idx + 1] = -100;
      }
    }
    if (anyActive) {
      const attr = this.geo.getAttribute('position') as THREE.BufferAttribute;
      attr.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.tex.dispose();
    this.geo.dispose();
    this.mat.dispose();
  }
}
