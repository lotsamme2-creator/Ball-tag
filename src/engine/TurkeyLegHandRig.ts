import * as THREE from 'three';

export const TURKEY_HAND_TOTAL_BITES = 3;
export const TURKEY_HAND_REGEN_SECONDS = 3.0;
const BITE_COOLDOWN_SEC = 0.3;
const MAX_WORLD_CRUMBS = 140;

const BROWN_PALETTE: ReadonlyArray<readonly [number, number, number]> = [
  [0.36, 0.18, 0.08], // Deep roast chestnut (#5c2e14)
  [0.44, 0.22, 0.1], // Rich brown (#703819)
  [0.29, 0.14, 0.06], // Dark roast (#4a240f)
  [0.54, 0.31, 0.14], // Golden roast crumb (#8a4f24)
  [0.4, 0.25, 0.12], // Earthy meat brown (#66401f)
];

export interface TurkeyHandBiteEvent {
  biteIndex: number;
  bitesRemaining: number;
  isLastBite: boolean;
  worldPos: THREE.Vector3;
}

export interface TurkeyLegHandRig {
  group: THREE.Group;
  setVisible: (visible: boolean) => void;
  getTipWorldPos: (out: THREE.Vector3) => THREE.Vector3;
  getHitTargets: () => THREE.Object3D[];
  canEat: () => boolean;
  getBitesRemaining: () => number;
  getRegenSecondsLeft: () => number;
  takeBite: () => TurkeyHandBiteEvent | null;
  update: (
    dt: number,
    elapsedSec: number,
    onBoom?: (worldPos: THREE.Vector3) => void,
  ) => void;
  dispose: () => void;
}

function createBrownCrumbTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 64, 64);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.beginPath();
    ctx.arc(32, 32, 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(235, 235, 235, 0.9)';
    ctx.beginPath();
    ctx.arc(20, 25, 11, 0, Math.PI * 2);
    ctx.arc(43, 27, 10, 0, Math.PI * 2);
    ctx.arc(28, 43, 11, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class BrownCrumbBurstManager {
  private readonly points: THREE.Points;
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.PointsMaterial;
  private readonly tex: THREE.CanvasTexture;
  private readonly positions = new Float32Array(MAX_WORLD_CRUMBS * 3);
  private readonly colors = new Float32Array(MAX_WORLD_CRUMBS * 3);
  private readonly velocities = new Float32Array(MAX_WORLD_CRUMBS * 3);
  private readonly ages = new Float32Array(MAX_WORLD_CRUMBS);
  private readonly lifetimes = new Float32Array(MAX_WORLD_CRUMBS);
  private cursor = 0;

  constructor(scene: THREE.Scene) {
    this.tex = createBrownCrumbTexture();
    for (let i = 0; i < MAX_WORLD_CRUMBS; i++) {
      this.positions[i * 3 + 1] = -9999;
      this.ages[i] = 999;
      this.lifetimes[i] = 1;
    }

    this.geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const colAttr = new THREE.BufferAttribute(this.colors, 3);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', posAttr);
    this.geo.setAttribute('color', colAttr);

    this.mat = new THREE.PointsMaterial({
      size: 0.085,
      map: this.tex,
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      blending: THREE.NormalBlending,
      sizeAttenuation: true,
    });

    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  public triggerBurst(
    worldPos: THREE.Vector3,
    count = 30,
    speedScale = 1.0,
  ): void {
    for (let i = 0; i < count; i++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % MAX_WORLD_CRUMBS;
      const idx3 = idx * 3;
      this.positions[idx3] = worldPos.x + (Math.random() - 0.5) * 0.1;
      this.positions[idx3 + 1] = worldPos.y + (Math.random() - 0.5) * 0.08;
      this.positions[idx3 + 2] = worldPos.z + (Math.random() - 0.5) * 0.1;

      const angle = Math.random() * Math.PI * 2;
      const horiz = (0.65 + Math.random() * 1.65) * speedScale;
      this.velocities[idx3] = Math.cos(angle) * horiz;
      this.velocities[idx3 + 1] = (0.8 + Math.random() * 1.9) * speedScale;
      this.velocities[idx3 + 2] = Math.sin(angle) * horiz;

      const shade =
        BROWN_PALETTE[Math.floor(Math.random() * BROWN_PALETTE.length)];
      this.colors[idx3] = shade[0];
      this.colors[idx3 + 1] = shade[1];
      this.colors[idx3 + 2] = shade[2];

      this.ages[idx] = 0;
      this.lifetimes[idx] = 0.45 + Math.random() * 0.42;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }

  public update(dt: number): void {
    let anyActive = false;
    for (let i = 0; i < MAX_WORLD_CRUMBS; i++) {
      const age = this.ages[i];
      const life = this.lifetimes[i];
      if (age < life) {
        anyActive = true;
        this.ages[i] = age + dt;
        if (this.ages[i] >= life) {
          this.positions[i * 3 + 1] = -9999;
          continue;
        }
        const i3 = i * 3;
        this.velocities[i3 + 1] -= 7.4 * dt;
        this.positions[i3] += this.velocities[i3] * dt;
        this.positions[i3 + 1] += this.velocities[i3 + 1] * dt;
        this.positions[i3 + 2] += this.velocities[i3 + 2] * dt;
        if (this.positions[i3 + 1] < 0.03) {
          this.positions[i3 + 1] = 0.03;
          this.velocities[i3 + 1] *= -0.22;
          this.velocities[i3] *= 0.65;
          this.velocities[i3 + 2] *= 0.65;
        }
      }
    }
    if (anyActive) {
      this.geo.attributes.position.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.tex.dispose();
    this.geo.dispose();
    this.mat.dispose();
  }
}

/**
 * Hand-held Roasted Turkey Leg Cosmetic worn on the right gorilla hand.
 * Supports 3 bites (revealing bare bone), brown crumb bursts, 3s regeneration,
 * and a shockwave BOOM when the meat pops back onto the bone.
 */
export function createTurkeyLegHandRig(scale = 1.0): TurkeyLegHandRig {
  const group = new THREE.Group();
  group.visible = false;
  group.scale.setScalar(scale);

  const gripAnchor = new THREE.Group();
  gripAnchor.position.set(0.015, 0.035, -0.045);
  gripAnchor.rotation.set(-0.62, 0.14, -0.18);
  group.add(gripAnchor);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    roughness: 0.44,
    metalness: 0.04,
  });
  const roastSkinMat = new THREE.MeshStandardMaterial({
    color: 0x8b4513,
    roughness: 0.44,
    metalness: 0.05,
  });
  const crispGlazeMat = new THREE.MeshStandardMaterial({
    color: 0x9a4a1a,
    roughness: 0.36,
    metalness: 0.08,
  });
  const darkRoastMat = new THREE.MeshStandardMaterial({
    color: 0x5c2c0e,
    roughness: 0.56,
    metalness: 0.03,
  });
  const innerMeatMat = new THREE.MeshStandardMaterial({
    color: 0xa16227,
    roughness: 0.64,
    metalness: 0.02,
  });
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });

  mats.push(
    boneMat,
    roastSkinMat,
    crispGlazeMat,
    darkRoastMat,
    innerMeatMat,
    hitMat,
  );

  const legPivot = new THREE.Group();
  gripAnchor.add(legPivot);

  // Ivory Bone Core held vertically along +Y (handle at y=-0.04, drumstick up to y=+0.34)
  const boneGeo = new THREE.CylinderGeometry(0.02, 0.024, 0.38, 12);
  const boneShaft = new THREE.Mesh(boneGeo, boneMat);
  boneShaft.position.set(0, 0.14, 0);
  legPivot.add(boneShaft);

  const knobGeo = new THREE.SphereGeometry(0.034, 12, 10);
  const knobA = new THREE.Mesh(knobGeo, boneMat);
  knobA.position.set(-0.018, -0.055, 0.014);
  const knobB = new THREE.Mesh(knobGeo, boneMat);
  knobB.position.set(0.018, -0.055, -0.014);
  const tipCapGeo = new THREE.SphereGeometry(0.022, 10, 8);
  const tipCap = new THREE.Mesh(tipCapGeo, boneMat);
  tipCap.position.set(0, 0.32, 0);
  legPivot.add(knobA, knobB, tipCap);

  // Bite Segment [2]: Base Drumstick Cuff (removed on 3rd & very last bite)
  const seg3Group = new THREE.Group();
  const cuffGeo = new THREE.CylinderGeometry(0.064, 0.034, 0.105, 14);
  const cuffMesh = new THREE.Mesh(cuffGeo, roastSkinMat);
  cuffMesh.position.set(0, 0.125, 0);
  const collarGeo = new THREE.SphereGeometry(0.066, 12, 10);
  const cuffCollar = new THREE.Mesh(collarGeo, innerMeatMat);
  cuffCollar.scale.set(1, 0.5, 1);
  cuffCollar.position.set(0, 0.175, 0);
  seg3Group.add(cuffMesh, cuffCollar);

  // Bite Segment [1]: Plump Center Belly (removed on 2nd bite)
  const seg2Group = new THREE.Group();
  const bellyGeo = new THREE.SphereGeometry(0.09, 16, 12);
  const bellyMesh = new THREE.Mesh(bellyGeo, crispGlazeMat);
  bellyMesh.scale.set(0.92, 1.08, 0.92);
  bellyMesh.position.set(0, 0.22, 0);
  const grillBandGeo = new THREE.TorusGeometry(0.082, 0.0085, 8, 16);
  const grillBand = new THREE.Mesh(grillBandGeo, darkRoastMat);
  grillBand.rotation.x = Math.PI / 2;
  grillBand.position.set(0, 0.215, 0);
  const bellySlice = new THREE.Mesh(collarGeo, innerMeatMat);
  bellySlice.scale.set(1.02, 0.45, 1.02);
  bellySlice.position.set(0, 0.268, 0);
  seg2Group.add(bellyMesh, grillBand, bellySlice);

  // Bite Segment [0]: Rounded Outer Tip (removed on 1st bite)
  const seg1Group = new THREE.Group();
  const tipMeatGeo = new THREE.SphereGeometry(0.08, 16, 12);
  const tipMeat = new THREE.Mesh(tipMeatGeo, roastSkinMat);
  tipMeat.scale.set(0.9, 1.12, 0.9);
  tipMeat.position.set(0, 0.298, 0);
  const searTipGeo = new THREE.TorusGeometry(0.064, 0.008, 8, 16);
  const searTip = new THREE.Mesh(searTipGeo, darkRoastMat);
  searTip.rotation.x = Math.PI / 2;
  searTip.position.set(0, 0.305, 0);
  seg1Group.add(tipMeat, searTip);

  const meatSegments = [seg1Group, seg2Group, seg3Group];
  legPivot.add(seg3Group, seg2Group, seg1Group);

  // Invisible generous hit collider for clicking
  const hitGeo = new THREE.SphereGeometry(0.14, 10, 8);
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.position.set(0, 0.23, 0);
  hitMesh.userData.turkeyLegHandHit = true;
  legPivot.add(hitMesh);

  // Tip anchor for mouth distance & crumb burst position
  const tipAnchor = new THREE.Object3D();
  tipAnchor.position.set(0, 0.27, 0);
  legPivot.add(tipAnchor);

  // Local Boom Shockwave Ring & Smoke Puff (NormalBlending, non-lava)
  const shockGeo = new THREE.TorusGeometry(0.11, 0.015, 8, 24);
  const shockMat = new THREE.MeshBasicMaterial({
    color: 0xe7d2b5,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const shockwaveRing = new THREE.Mesh(shockGeo, shockMat);
  shockwaveRing.rotation.x = Math.PI / 2;
  shockwaveRing.position.set(0, 0.24, 0);
  shockwaveRing.visible = false;
  legPivot.add(shockwaveRing);

  const puffGeo = new THREE.SphereGeometry(0.1, 12, 10);
  const puffMat = new THREE.MeshBasicMaterial({
    color: 0x7c5333,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const boomPuff = new THREE.Mesh(puffGeo, puffMat);
  boomPuff.position.set(0, 0.24, 0);
  boomPuff.visible = false;
  legPivot.add(boomPuff);

  geos.push(
    boneGeo,
    knobGeo,
    tipCapGeo,
    cuffGeo,
    collarGeo,
    bellyGeo,
    grillBandGeo,
    tipMeatGeo,
    searTipGeo,
    hitGeo,
    shockGeo,
    puffGeo,
  );
  mats.push(shockMat, puffMat);

  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj !== hitMesh && obj !== shockwaveRing && obj !== boomPuff) {
      obj.castShadow = true;
      obj.receiveShadow = false;
    }
  });

  let bitesRemaining = TURKEY_HAND_TOTAL_BITES;
  let regenTimer = 0;
  let biteCooldownTimer = 0;
  let popScale = 1.0;
  let boomAnimTimer = 0;
  const _worldPosTmp = new THREE.Vector3();

  const restoreFull = () => {
    bitesRemaining = TURKEY_HAND_TOTAL_BITES;
    regenTimer = 0;
    for (const seg of meatSegments) {
      seg.visible = true;
    }
  };

  return {
    group,
    setVisible: (visible: boolean) => {
      group.visible = visible;
      if (!visible) {
        restoreFull();
        shockwaveRing.visible = false;
        boomPuff.visible = false;
        boomAnimTimer = 0;
        popScale = 1.0;
        legPivot.scale.setScalar(1.0);
        legPivot.rotation.set(0, 0, 0);
      }
    },
    getTipWorldPos: (out: THREE.Vector3) => {
      tipAnchor.getWorldPosition(out);
      return out;
    },
    getHitTargets: () => [hitMesh, tipMeat, bellyMesh, cuffMesh, boneShaft],
    canEat: () => group.visible && bitesRemaining > 0 && biteCooldownTimer <= 0,
    getBitesRemaining: () => bitesRemaining,
    getRegenSecondsLeft: () => Math.max(0, regenTimer),
    takeBite: () => {
      if (!group.visible || bitesRemaining <= 0 || biteCooldownTimer > 0) {
        return null;
      }
      const biteIndex = TURKEY_HAND_TOTAL_BITES - bitesRemaining;
      bitesRemaining = Math.max(0, bitesRemaining - 1);
      const isLastBite = bitesRemaining === 0;
      biteCooldownTimer = BITE_COOLDOWN_SEC;
      popScale = 0.76;

      if (meatSegments[biteIndex]) {
        meatSegments[biteIndex].visible = false;
      }
      if (isLastBite) {
        regenTimer = TURKEY_HAND_REGEN_SECONDS;
      }
      tipAnchor.getWorldPosition(_worldPosTmp);
      return {
        biteIndex,
        bitesRemaining,
        isLastBite,
        worldPos: _worldPosTmp.clone(),
      };
    },
    update: (
      dt: number,
      elapsedSec: number,
      onBoom?: (worldPos: THREE.Vector3) => void,
    ) => {
      if (!group.visible) return;
      if (biteCooldownTimer > 0) {
        biteCooldownTimer = Math.max(0, biteCooldownTimer - dt);
      }
      if (Math.abs(popScale - 1.0) > 0.002) {
        popScale += (1.0 - popScale) * Math.min(1, dt * 14);
      } else {
        popScale = 1.0;
      }

      if (bitesRemaining === 0 && regenTimer > 0) {
        regenTimer = Math.max(0, regenTimer - dt);
        const progress = 1 - regenTimer / TURKEY_HAND_REGEN_SECONDS;
        const rattle =
          progress > 0.55 ? Math.sin(elapsedSec * 44) * 0.1 * progress : 0;
        legPivot.rotation.z = rattle;

        if (regenTimer <= 0) {
          restoreFull();
          popScale = 1.46;
          boomAnimTimer = 0.52;
          shockwaveRing.visible = true;
          shockwaveRing.scale.setScalar(0.35);
          shockwaveRing.material.opacity = 0.9;
          boomPuff.visible = true;
          boomPuff.scale.setScalar(0.4);
          boomPuff.material.opacity = 0.68;
          legPivot.rotation.z = 0;

          if (onBoom) {
            tipAnchor.getWorldPosition(_worldPosTmp);
            onBoom(_worldPosTmp);
          }
        }
      } else {
        legPivot.rotation.z = Math.sin(elapsedSec * 2.4) * 0.04;
      }

      legPivot.scale.setScalar(popScale);

      if (boomAnimTimer > 0) {
        boomAnimTimer = Math.max(0, boomAnimTimer - dt);
        const t = 1 - boomAnimTimer / 0.52;
        shockwaveRing.scale.setScalar(0.35 + t * 4.2);
        shockwaveRing.material.opacity = Math.max(0, (1 - t) * 0.88);
        if (t < 0.72) {
          const pt = t / 0.72;
          boomPuff.scale.setScalar(0.4 + pt * 3.0);
          boomPuff.material.opacity = Math.max(0, (1 - pt) * 0.68);
        } else {
          boomPuff.visible = false;
        }
        if (boomAnimTimer <= 0) {
          shockwaveRing.visible = false;
          boomPuff.visible = false;
        }
      }
    },
    dispose: () => {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}
