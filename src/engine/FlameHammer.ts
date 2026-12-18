import * as THREE from 'three';

export interface FlameHammerRig {
  group: THREE.Group;
  setVisible: (visible: boolean) => void;
  update: (dt: number, elapsedSec: number) => void;
  dispose: () => void;
}

const HAMMER_EMBER_COUNT = 16;

function createEmberTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255, 255, 210, 1)');
    g.addColorStop(0.35, 'rgba(251, 146, 60, 0.95)');
    g.addColorStop(0.75, 'rgba(239, 68, 68, 0.45)');
    g.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFlameHammerRig(): FlameHammerRig {
  const group = new THREE.Group();
  group.visible = false;

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const handleMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    roughness: 0.78,
    metalness: 0.25,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.85,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0x78350f,
    emissiveIntensity: 0.25,
    roughness: 0.22,
    metalness: 0.92,
  });
  const magmaMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 1.35,
    roughness: 0.2,
    metalness: 0.15,
  });
  const coreFlameMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfbbf24,
    emissiveIntensity: 1.6,
    roughness: 0.15,
    metalness: 0.1,
  });
  mats.push(handleMat, ironMat, goldTrimMat, magmaMat, coreFlameMat);

  // Pivot shifted forward/up slightly from grip center so ground hand-pushes never snag
  const shaftGeo = new THREE.CylinderGeometry(0.017, 0.02, 0.3, 10);
  const pommelGeo = new THREE.SphereGeometry(0.024, 10, 8);
  const guardGeo = new THREE.TorusGeometry(0.028, 0.007, 6, 14);
  const headGeo = new THREE.BoxGeometry(0.1, 0.105, 0.19);
  const plateGeo = new THREE.BoxGeometry(0.086, 0.086, 0.02);
  const strapGeo = new THREE.BoxGeometry(0.112, 0.116, 0.028);
  const crystalGeo = new THREE.OctahedronGeometry(0.032, 0);
  geos.push(
    shaftGeo,
    pommelGeo,
    guardGeo,
    headGeo,
    plateGeo,
    strapGeo,
    crystalGeo,
  );

  const shaft = new THREE.Mesh(shaftGeo, handleMat);
  shaft.position.set(0, 0.11, -0.055);
  shaft.rotation.x = -0.5;
  group.add(shaft);

  const pommel = new THREE.Mesh(pommelGeo, goldTrimMat);
  pommel.position.set(0, -0.02, 0.01);
  group.add(pommel);

  const hammerHeadPivot = new THREE.Group();
  hammerHeadPivot.position.set(0, 0.25, -0.125);
  hammerHeadPivot.rotation.x = -0.5;
  group.add(hammerHeadPivot);

  const guard = new THREE.Mesh(guardGeo, goldTrimMat);
  guard.rotation.x = Math.PI * 0.5;
  guard.position.set(0, -0.062, 0);
  hammerHeadPivot.add(guard);

  const head = new THREE.Mesh(headGeo, ironMat);
  hammerHeadPivot.add(head);

  // Fiery glowing strike faces (+Z front and -Z back)
  for (const sz of [-0.096, 0.096]) {
    const face = new THREE.Mesh(plateGeo, magmaMat);
    face.position.set(0, 0, sz);
    hammerHeadPivot.add(face);
  }

  // Gold rune bands
  for (const bz of [-0.048, 0.048]) {
    const band = new THREE.Mesh(strapGeo, goldTrimMat);
    band.position.set(0, 0, bz);
    hammerHeadPivot.add(band);
  }

  // Top Flame Crystal Crown
  const crown = new THREE.Mesh(crystalGeo, coreFlameMat);
  crown.position.set(0, 0.085, 0);
  crown.scale.set(0.9, 1.35, 0.9);
  hammerHeadPivot.add(crown);

  // Swirling fiery ember particles around hammerhead
  const emberTex = createEmberTexture();
  const emberPositions = new Float32Array(HAMMER_EMBER_COUNT * 3);
  const emberSeeds = Array.from({ length: HAMMER_EMBER_COUNT }, (_, i) => ({
    angle: (i / HAMMER_EMBER_COUNT) * Math.PI * 2,
    radius: 0.07 + (i % 3) * 0.03,
    y: (i % 4) * 0.04,
    speed: 2.2 + (i % 4) * 0.45,
  }));
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(emberPositions, 3),
  );
  const emberMat = new THREE.PointsMaterial({
    map: emberTex,
    size: 0.055,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const embers = new THREE.Points(emberGeo, emberMat);
  hammerHeadPivot.add(embers);
  geos.push(emberGeo);
  mats.push(emberMat);

  return {
    group,
    setVisible: (visible: boolean) => {
      group.visible = visible;
    },
    update: (dt: number, elapsedSec: number) => {
      if (!group.visible) return;
      crown.rotation.y += dt * 3.2;
      magmaMat.emissiveIntensity = 1.15 + Math.sin(elapsedSec * 9) * 0.3;

      for (let i = 0; i < HAMMER_EMBER_COUNT; i++) {
        const s = emberSeeds[i];
        s.angle += dt * s.speed;
        s.y += dt * 0.24;
        if (s.y > 0.16) s.y = -0.06;
        const idx = i * 3;
        emberPositions[idx] = Math.cos(s.angle) * s.radius;
        emberPositions[idx + 1] = s.y;
        emberPositions[idx + 2] = Math.sin(s.angle) * s.radius * 1.4;
      }
      const attr = emberGeo.getAttribute('position') as THREE.BufferAttribute;
      attr.needsUpdate = true;
    },
    dispose: () => {
      emberTex.dispose();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

interface BurstParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
}

const BURST_POOL_SIZE = 72;

export class FlameBurstManager {
  private readonly points: THREE.Points;
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.PointsMaterial;
  private readonly tex: THREE.CanvasTexture;
  private readonly positions = new Float32Array(BURST_POOL_SIZE * 3);
  private readonly particles: BurstParticle[] = [];
  private cursor = 0;

  constructor(scene: THREE.Scene) {
    this.tex = createEmberTexture();
    for (let i = 0; i < BURST_POOL_SIZE; i++) {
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
      size: 0.22,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  public triggerBurst(worldPos: THREE.Vector3, count = 24): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.cursor];
      this.cursor = (this.cursor + 1) % BURST_POOL_SIZE;
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.6 + Math.random() * 3.8;
      p.pos.copy(worldPos);
      p.vel.set(
        Math.cos(angle) * speed,
        1.8 + Math.random() * 3.5,
        Math.sin(angle) * speed,
      );
      p.life = 0.45 + Math.random() * 0.35;
    }
  }

  public update(dt: number): void {
    let anyActive = false;
    for (let i = 0; i < BURST_POOL_SIZE; i++) {
      const p = this.particles[i];
      const idx = i * 3;
      if (p.life > 0) {
        anyActive = true;
        p.life -= dt;
        p.vel.y -= 7.5 * dt;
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
