import * as THREE from 'three';
import { OrientedCollider } from './GoldBundleStatue';

export const TURKEY_TOTAL_BITES = 3;
export const TURKEY_REGEN_SECONDS = 3.0;
const TURKEY_TOUCH_RADIUS = 0.36;
const BITE_COOLDOWN_SEC = 0.26;
const MAX_CRUMB_PARTICLES = 160;

const BROWN_PALETTE: ReadonlyArray<readonly [number, number, number]> = [
  [0.36, 0.18, 0.08], // Deep roast chestnut (#5c2e14)
  [0.44, 0.22, 0.1], // Rich brown (#703819)
  [0.29, 0.14, 0.06], // Charred dark brown (#4a240f)
  [0.54, 0.31, 0.14], // Golden roast crumb (#8a4f24)
  [0.4, 0.25, 0.12], // Earthy meat brown (#66401f)
];

export interface TurkeyBiteEvent {
  biteIndex: number; // 0 = first bite, 1 = second bite, 2 = very last bite
  bitesRemaining: number;
  isLastBite: boolean;
  worldPos: THREE.Vector3;
}

function createBrownCrumbTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 64, 64);
    // Chunky matte brown crumb cluster (no white/orange glow)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.beginPath();
    ctx.arc(32, 32, 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(235, 235, 235, 0.92)';
    ctx.beginPath();
    ctx.arc(20, 25, 11, 0, Math.PI * 2);
    ctx.arc(43, 27, 10, 0, Math.PI * 2);
    ctx.arc(28, 43, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(205, 205, 205, 0.8)';
    ctx.beginPath();
    ctx.arc(39, 41, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ShopTurkeyLeg {
  public readonly group = new THREE.Group();
  private readonly colliders: OrientedCollider[] = [];

  private readonly legPivot = new THREE.Group();
  private readonly meatSegments: THREE.Group[] = []; // [0]=tip(1st bite), [1]=belly(2nd bite), [2]=base(3rd/last bite)
  private readonly hitMeshes: THREE.Mesh[] = [];

  private readonly signCanvas: HTMLCanvasElement;
  private readonly signTex: THREE.CanvasTexture;
  private lastSignKey = '';

  private readonly regenRingMat: THREE.MeshBasicMaterial;
  private readonly regenRingMesh: THREE.Mesh;

  private readonly shockwaveRing: THREE.Mesh<
    THREE.TorusGeometry,
    THREE.MeshBasicMaterial
  >;
  private readonly boomPuff: THREE.Mesh<
    THREE.SphereGeometry,
    THREE.MeshBasicMaterial
  >;
  private boomAnimTimer = 0;

  // Pre-allocated brown crumb particle pool
  private readonly particlePositions = new Float32Array(MAX_CRUMB_PARTICLES * 3);
  private readonly particleColors = new Float32Array(MAX_CRUMB_PARTICLES * 3);
  private readonly particleVelocities = new Float32Array(MAX_CRUMB_PARTICLES * 3);
  private readonly particleAges = new Float32Array(MAX_CRUMB_PARTICLES);
  private readonly particleLifetimes = new Float32Array(MAX_CRUMB_PARTICLES);
  private readonly particleGeom: THREE.BufferGeometry;
  private readonly particleMat: THREE.PointsMaterial;
  private readonly particlePoints: THREE.Points;
  private readonly crumbTex: THREE.CanvasTexture;
  private particleCursor = 0;

  private bitesRemaining = TURKEY_TOTAL_BITES;
  private regenTimer = 0;
  private biteCooldownTimer = 0;
  private popScale = 1.0;
  private boomFlashTimer = 0;

  private readonly worldLegCenter = new THREE.Vector3();
  private readonly _biteWorldPos = new THREE.Vector3();
  private readonly _localBurstPos = new THREE.Vector3();
  private readonly handCooldown = { left: false, right: false };
  private readonly _raycaster = new THREE.Raycaster();

  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];
  private readonly extraTextures: THREE.CanvasTexture[] = [];

  constructor(position: THREE.Vector3, yaw: number) {
    this.group.position.copy(position);
    this.group.rotation.y = yaw;

    // Materials (varied roughness >= 0.28, crisp stylized contrast)
    const darkBaseMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.38,
      metalness: 0.45,
    });
    const oakPedestalMat = new THREE.MeshStandardMaterial({
      color: 0x5c341b,
      roughness: 0.62,
      metalness: 0.08,
    });
    const brassTrimMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0x713f12,
      emissiveIntensity: 0.22,
      roughness: 0.28,
      metalness: 0.82,
    });
    const platterMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.28,
      metalness: 0.1,
    });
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

    this.sharedMats.push(
      darkBaseMat,
      oakPedestalMat,
      brassTrimMat,
      platterMat,
      boneMat,
      roastSkinMat,
      crispGlazeMat,
      darkRoastMat,
      innerMeatMat,
    );

    // 1. Pedestal Stand
    const pedW = 0.84;
    const pedH = 0.74;
    const pedD = 0.6;

    const baseGeo = new THREE.BoxGeometry(pedW + 0.08, 0.08, pedD + 0.08);
    const base = new THREE.Mesh(baseGeo, darkBaseMat);
    base.position.set(0, 0.04, 0);
    base.receiveShadow = true;
    this.group.add(base);

    const colGeo = new THREE.BoxGeometry(pedW - 0.16, pedH - 0.14, pedD - 0.14);
    const col = new THREE.Mesh(colGeo, oakPedestalMat);
    col.position.set(0, pedH * 0.5, 0);
    col.castShadow = true;
    col.receiveShadow = true;
    this.group.add(col);

    const topGeo = new THREE.BoxGeometry(pedW, 0.07, pedD);
    const top = new THREE.Mesh(topGeo, brassTrimMat);
    top.position.set(0, pedH - 0.035, 0);
    top.receiveShadow = true;
    this.group.add(top);

    // 2. Serving Platter
    const platterGeo = new THREE.CylinderGeometry(0.28, 0.23, 0.04, 24);
    const platter = new THREE.Mesh(platterGeo, platterMat);
    platter.position.set(0, pedH + 0.02, 0.02);
    platter.receiveShadow = true;
    platter.castShadow = true;
    this.group.add(platter);
    this.hitMeshes.push(platter);

    const platterRimGeo = new THREE.TorusGeometry(0.275, 0.014, 10, 28);
    const platterRim = new THREE.Mesh(platterRimGeo, brassTrimMat);
    platterRim.rotation.x = Math.PI / 2;
    platterRim.position.set(0, pedH + 0.038, 0.02);
    this.group.add(platterRim);

    // Platter countdown pulse ring (visible during 3s regen)
    const regenRingGeo = new THREE.RingGeometry(0.21, 0.265, 32);
    this.regenRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    });
    this.regenRingMesh = new THREE.Mesh(regenRingGeo, this.regenRingMat);
    this.regenRingMesh.rotation.x = -Math.PI / 2;
    this.regenRingMesh.position.set(0, pedH + 0.043, 0.02);
    this.group.add(this.regenRingMesh);

    this.sharedGeos.push(
      baseGeo,
      colGeo,
      topGeo,
      platterGeo,
      platterRimGeo,
      regenRingGeo,
    );
    this.sharedMats.push(this.regenRingMat);

    // 3. Turkey Leg Pivot centered above the platter
    this.legPivot.position.set(0, pedH + 0.16, 0.02);
    this.legPivot.rotation.z = 0.18;
    this.group.add(this.legPivot);

    // Bone Shaft (exposed as bites are eaten!)
    const boneShaftGeo = new THREE.CylinderGeometry(0.03, 0.036, 0.56, 14);
    const boneShaft = new THREE.Mesh(boneShaftGeo, boneMat);
    boneShaft.rotation.z = Math.PI / 2;
    boneShaft.position.set(-0.02, 0, 0);
    boneShaft.castShadow = true;
    this.legPivot.add(boneShaft);
    this.hitMeshes.push(boneShaft);

    const knobGeo = new THREE.SphereGeometry(0.05, 14, 12);
    const knobA = new THREE.Mesh(knobGeo, boneMat);
    knobA.position.set(-0.3, 0.026, 0.026);
    knobA.castShadow = true;
    const knobB = new THREE.Mesh(knobGeo, boneMat);
    knobB.position.set(-0.3, -0.024, -0.026);
    knobB.castShadow = true;
    const tipCapGeo = new THREE.SphereGeometry(0.034, 12, 10);
    const tipCap = new THREE.Mesh(tipCapGeo, boneMat);
    tipCap.position.set(0.25, 0, 0);
    this.legPivot.add(knobA, knobB, tipCap);

    // Meat Segment [2]: Base Drumstick Cuff (removed on 3rd & very last bite)
    const seg3Group = new THREE.Group();
    const cuffGeo = new THREE.CylinderGeometry(0.092, 0.048, 0.15, 16);
    const cuffMesh = new THREE.Mesh(cuffGeo, roastSkinMat);
    cuffMesh.rotation.z = -Math.PI / 2;
    cuffMesh.position.set(-0.09, 0, 0);
    cuffMesh.castShadow = true;
    const cuffCollarGeo = new THREE.SphereGeometry(0.096, 14, 12);
    const cuffCollar = new THREE.Mesh(cuffCollarGeo, innerMeatMat);
    cuffCollar.scale.set(0.55, 1.0, 1.0);
    cuffCollar.position.set(-0.015, 0, 0);
    seg3Group.add(cuffMesh, cuffCollar);
    this.hitMeshes.push(cuffMesh);

    // Meat Segment [1]: Plump Center Belly (removed on 2nd bite)
    const seg2Group = new THREE.Group();
    const bellyGeo = new THREE.SphereGeometry(0.132, 18, 14);
    const bellyMesh = new THREE.Mesh(bellyGeo, crispGlazeMat);
    bellyMesh.scale.set(1.08, 0.92, 0.92);
    bellyMesh.position.set(0.045, 0, 0);
    bellyMesh.castShadow = true;
    const grillBandGeo = new THREE.TorusGeometry(0.118, 0.012, 8, 20);
    const grillBand = new THREE.Mesh(grillBandGeo, darkRoastMat);
    grillBand.rotation.y = Math.PI / 2;
    grillBand.position.set(0.04, 0, 0);
    const bellySlice = new THREE.Mesh(cuffCollarGeo, innerMeatMat);
    bellySlice.scale.set(0.5, 1.05, 1.05);
    bellySlice.position.set(0.115, 0, 0);
    seg2Group.add(bellyMesh, grillBand, bellySlice);
    this.hitMeshes.push(bellyMesh);

    // Meat Segment [0]: Rounded Outer Tip (removed on 1st bite)
    const seg1Group = new THREE.Group();
    const tipMeatGeo = new THREE.SphereGeometry(0.118, 18, 14);
    const tipMeat = new THREE.Mesh(tipMeatGeo, roastSkinMat);
    tipMeat.scale.set(1.12, 0.9, 0.9);
    tipMeat.position.set(0.165, 0, 0);
    tipMeat.castShadow = true;
    const searTipGeo = new THREE.TorusGeometry(0.095, 0.011, 8, 18);
    const searTip = new THREE.Mesh(searTipGeo, darkRoastMat);
    searTip.rotation.y = Math.PI / 2;
    searTip.position.set(0.175, 0, 0);
    seg1Group.add(tipMeat, searTip);
    this.hitMeshes.push(tipMeat);

    // Order [0]=1st bite (tip), [1]=2nd bite (belly), [2]=3rd/last bite (base)
    this.meatSegments.push(seg1Group, seg2Group, seg3Group);
    this.legPivot.add(seg3Group, seg2Group, seg1Group);

    this.sharedGeos.push(
      boneShaftGeo,
      knobGeo,
      tipCapGeo,
      cuffGeo,
      cuffCollarGeo,
      bellyGeo,
      grillBandGeo,
      tipMeatGeo,
      searTipGeo,
    );

    // 4. Generous invisible hit sphere for easy clicking & VR raycast
    const hitGeo = new THREE.SphereGeometry(0.36, 12, 10);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitSphere = new THREE.Mesh(hitGeo, hitMat);
    hitSphere.position.set(0, pedH + 0.17, 0.02);
    this.group.add(hitSphere);
    this.hitMeshes.push(hitSphere);
    this.sharedGeos.push(hitGeo);
    this.sharedMats.push(hitMat);

    // 5. Overhead Status Sign Plaque above pedestal
    this.signCanvas = document.createElement('canvas');
    this.signCanvas.width = 640;
    this.signCanvas.height = 220;
    this.signTex = new THREE.CanvasTexture(this.signCanvas);
    this.signTex.colorSpace = THREE.SRGBColorSpace;
    this.extraTextures.push(this.signTex);

    const signBackGeo = new THREE.BoxGeometry(0.96, 0.34, 0.05);
    const signBack = new THREE.Mesh(signBackGeo, darkBaseMat);
    signBack.position.set(0, pedH + 0.62, -0.1);
    const signFaceGeo = new THREE.PlaneGeometry(0.9, 0.29);
    const signFaceMat = new THREE.MeshBasicMaterial({ map: this.signTex });
    const signFace = new THREE.Mesh(signFaceGeo, signFaceMat);
    signFace.position.set(0, pedH + 0.62, -0.072);
    this.group.add(signBack, signFace);
    this.hitMeshes.push(signFace);

    // Sign support poles
    const poleGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.52, 10);
    for (const sx of [-0.34, 0.34]) {
      const pole = new THREE.Mesh(poleGeo, brassTrimMat);
      pole.position.set(sx, pedH + 0.26, -0.12);
      this.group.add(pole);
    }
    this.sharedGeos.push(signBackGeo, signFaceGeo, poleGeo);
    this.sharedMats.push(signFaceMat);

    // 6. Boom Shockwave Ring & Brown-Tan Smoke Puff (NormalBlending, non-lava)
    const shockGeo = new THREE.TorusGeometry(0.24, 0.028, 10, 32);
    const shockMat = new THREE.MeshBasicMaterial({
      color: 0xe7d2b5,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.shockwaveRing = new THREE.Mesh(shockGeo, shockMat);
    this.shockwaveRing.rotation.x = Math.PI / 2;
    this.shockwaveRing.position.set(0, pedH + 0.14, 0.02);
    this.shockwaveRing.visible = false;
    this.group.add(this.shockwaveRing);

    const puffGeo = new THREE.SphereGeometry(0.22, 16, 12);
    const puffMat = new THREE.MeshBasicMaterial({
      color: 0x7c5333,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.boomPuff = new THREE.Mesh(puffGeo, puffMat);
    this.boomPuff.position.set(0, pedH + 0.16, 0.02);
    this.boomPuff.visible = false;
    this.group.add(this.boomPuff);

    this.sharedGeos.push(shockGeo, puffGeo);
    this.sharedMats.push(shockMat, puffMat);

    // 7. Brown Crumb Particle System (NormalBlending so brown never turns into lava!)
    this.crumbTex = createBrownCrumbTexture();
    this.extraTextures.push(this.crumbTex);

    for (let i = 0; i < MAX_CRUMB_PARTICLES; i++) {
      this.particlePositions[i * 3 + 1] = -9999;
      this.particleAges[i] = 999;
      this.particleLifetimes[i] = 1;
    }

    this.particleGeom = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.particlePositions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const colAttr = new THREE.BufferAttribute(this.particleColors, 3);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    this.particleGeom.setAttribute('position', posAttr);
    this.particleGeom.setAttribute('color', colAttr);

    this.particleMat = new THREE.PointsMaterial({
      size: 0.095,
      map: this.crumbTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      blending: THREE.NormalBlending,
      sizeAttenuation: true,
    });

    this.particlePoints = new THREE.Points(this.particleGeom, this.particleMat);
    this.particlePoints.frustumCulled = false;
    this.group.add(this.particlePoints);

    // 8. Solid Pedestal Collider + World Interaction Center
    this.group.updateMatrixWorld(true);
    const bodyCenter = new THREE.Vector3(0, 0.44, 0);
    this.group.localToWorld(bodyCenter);
    this.colliders.push({
      center: bodyCenter,
      halfExtents: new THREE.Vector3(pedW * 0.5, 0.44, pedD * 0.5),
      yaw,
      slipPercentage: 0.03,
    });

    this.worldLegCenter.copy(this.legPivot.position);
    this.group.localToWorld(this.worldLegCenter);

    this.redrawSign();
  }

  public getColliders(): OrientedCollider[] {
    return this.colliders;
  }

  public getWorldCenter(): THREE.Vector3 {
    return this.worldLegCenter;
  }

  public canEat(): boolean {
    return this.bitesRemaining > 0 && this.biteCooldownTimer <= 0;
  }

  public raycastHit(origin: THREE.Vector3, dir: THREE.Vector3): boolean {
    this._raycaster.set(origin, dir);
    const hits = this._raycaster.intersectObjects(this.hitMeshes, false);
    return hits.length > 0 && hits[0].distance < 10.5;
  }

  public takeBite(): TurkeyBiteEvent | null {
    if (this.bitesRemaining <= 0 || this.biteCooldownTimer > 0) {
      return null;
    }

    const biteIndex = TURKEY_TOTAL_BITES - this.bitesRemaining; // 0, 1, 2
    this.bitesRemaining = Math.max(0, this.bitesRemaining - 1);
    const isLastBite = this.bitesRemaining === 0;
    this.biteCooldownTimer = BITE_COOLDOWN_SEC;
    this.popScale = 0.78;

    // Hide the bitten meat chunk
    if (this.meatSegments[biteIndex]) {
      this.meatSegments[biteIndex].visible = false;
    }

    // Spawn brown crumb particles at the bitten region of the turkey leg
    const localX = biteIndex === 0 ? 0.16 : biteIndex === 1 ? 0.04 : -0.09;
    this._localBurstPos.set(localX, this.legPivot.position.y + 0.02, 0.02);
    this.spawnBrownCrumbs(this._localBurstPos, isLastBite ? 44 : 30, 1.0);

    if (isLastBite) {
      this.regenTimer = TURKEY_REGEN_SECONDS;
    }

    this._biteWorldPos.copy(this._localBurstPos);
    this.group.localToWorld(this._biteWorldPos);
    this.redrawSign();

    return {
      biteIndex,
      bitesRemaining: this.bitesRemaining,
      isLastBite,
      worldPos: this._biteWorldPos.clone(),
    };
  }

  private spawnBrownCrumbs(
    localOrigin: THREE.Vector3,
    count: number,
    speedScale: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const idx = this.particleCursor;
      this.particleCursor = (this.particleCursor + 1) % MAX_CRUMB_PARTICLES;

      const idx3 = idx * 3;
      this.particlePositions[idx3] =
        localOrigin.x + (Math.random() - 0.5) * 0.14;
      this.particlePositions[idx3 + 1] =
        localOrigin.y + (Math.random() - 0.5) * 0.1;
      this.particlePositions[idx3 + 2] =
        localOrigin.z + (Math.random() - 0.5) * 0.14;

      const angle = Math.random() * Math.PI * 2;
      const horizSpeed = (0.7 + Math.random() * 1.9) * speedScale;
      this.particleVelocities[idx3] = Math.cos(angle) * horizSpeed;
      this.particleVelocities[idx3 + 1] =
        (1.0 + Math.random() * 2.1) * speedScale;
      this.particleVelocities[idx3 + 2] = Math.sin(angle) * horizSpeed;

      const shade =
        BROWN_PALETTE[Math.floor(Math.random() * BROWN_PALETTE.length)];
      this.particleColors[idx3] = shade[0];
      this.particleColors[idx3 + 1] = shade[1];
      this.particleColors[idx3 + 2] = shade[2];

      this.particleAges[idx] = 0;
      this.particleLifetimes[idx] = 0.5 + Math.random() * 0.45;
    }
    this.particleGeom.attributes.position.needsUpdate = true;
    this.particleGeom.attributes.color.needsUpdate = true;
  }

  private triggerRegenBoom(onBoom?: (worldPos: THREE.Vector3) => void): void {
    this.bitesRemaining = TURKEY_TOTAL_BITES;
    this.regenTimer = 0;
    this.popScale = 1.48;
    this.boomAnimTimer = 0.58;
    this.boomFlashTimer = 1.25;

    for (const seg of this.meatSegments) {
      seg.visible = true;
    }

    this.regenRingMat.opacity = 0;
    this.shockwaveRing.visible = true;
    this.shockwaveRing.scale.setScalar(0.35);
    this.shockwaveRing.material.opacity = 0.92;

    this.boomPuff.visible = true;
    this.boomPuff.scale.setScalar(0.4);
    this.boomPuff.material.opacity = 0.72;

    this._localBurstPos.set(0, this.legPivot.position.y + 0.04, 0.02);
    this.spawnBrownCrumbs(this._localBurstPos, 68, 1.9);

    this.redrawSign();
    if (onBoom) {
      onBoom(this.worldLegCenter);
    }
  }

  private redrawSign(): void {
    const tenths = Math.max(0, Math.ceil(this.regenTimer * 10));
    const key = `${this.bitesRemaining}|${tenths > 0 ? Math.ceil(this.regenTimer) : 0}|${this.boomFlashTimer > 0 ? 1 : 0}`;
    if (key === this.lastSignKey) return;
    this.lastSignKey = key;

    const ctx = this.signCanvas.getContext('2d');
    if (!ctx) return;
    const W = 640;
    const H = 220;

    ctx.fillStyle = this.bitesRemaining === 0 ? '#271409' : '#18110b';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle =
      this.boomFlashTimer > 0
        ? '#facc15'
        : this.bitesRemaining === 0
          ? '#fb923c'
          : '#d97706';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, W - 10, H - 10);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 42px system-ui, sans-serif';
    ctx.fillText('ROASTED TURKEY LEG', W / 2, 66);

    if (this.bitesRemaining === 0) {
      const secsLeft = Math.max(1, Math.ceil(this.regenTimer));
      ctx.fillStyle = '#fdba74';
      ctx.font = 'bold 34px monospace';
      ctx.fillText(`ALL EATEN! BOOM IN ${secsLeft}s`, W / 2, 130);

      // Countdown progress bar
      const progress = Math.max(
        0,
        Math.min(1, 1 - this.regenTimer / TURKEY_REGEN_SECONDS),
      );
      ctx.fillStyle = '#3b2110';
      ctx.fillRect(70, 158, W - 140, 26);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(70, 158, (W - 140) * progress, 26);
    } else if (this.boomFlashTimer > 0) {
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.fillText('BOOM!! FRESH TURKEY!', W / 2, 134);
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 26px monospace';
      ctx.fillText('TOUCH OR CLICK TO EAT', W / 2, 184);
    } else {
      ctx.fillStyle = this.bitesRemaining === 1 ? '#fbbf24' : '#86efac';
      ctx.font = 'bold 34px monospace';
      ctx.fillText(
        this.bitesRemaining === 1
          ? 'LAST BITE LEFT!'
          : `BITES LEFT: ${this.bitesRemaining} / ${TURKEY_TOTAL_BITES}`,
        W / 2,
        130,
      );
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 26px monospace';
      ctx.fillText('TOUCH OR CLICK TO TAKE A BITE', W / 2, 182);
    }

    this.signTex.needsUpdate = true;
  }

  public update(
    dt: number,
    elapsedSec: number,
    leftHand: { active: boolean; worldPos: THREE.Vector3 },
    rightHand: { active: boolean; worldPos: THREE.Vector3 },
    onBite: (ev: TurkeyBiteEvent, side?: 'left' | 'right') => void,
    onBoom: (worldPos: THREE.Vector3) => void,
  ): void {
    if (this.biteCooldownTimer > 0) {
      this.biteCooldownTimer = Math.max(0, this.biteCooldownTimer - dt);
    }
    if (this.boomFlashTimer > 0) {
      this.boomFlashTimer = Math.max(0, this.boomFlashTimer - dt);
      if (this.boomFlashTimer <= 0) {
        this.redrawSign();
      }
    }

    // Pop spring animation back to 1.0
    if (Math.abs(this.popScale - 1.0) > 0.002) {
      this.popScale += (1.0 - this.popScale) * Math.min(1, dt * 14);
    } else {
      this.popScale = 1.0;
    }

    // Handle 3-second regeneration countdown & BOOM
    if (this.bitesRemaining === 0 && this.regenTimer > 0) {
      this.regenTimer = Math.max(0, this.regenTimer - dt);
      const progress = 1 - this.regenTimer / TURKEY_REGEN_SECONDS;
      this.regenRingMat.opacity = 0.25 + progress * 0.7;
      this.regenRingMesh.scale.setScalar(0.85 + progress * 0.25);

      // Subtle rattle on bare bone right before it booms back
      const shake = progress > 0.65 ? Math.sin(elapsedSec * 46) * 0.08 * progress : 0;
      this.legPivot.rotation.y = shake;
      this.legPivot.position.y = 0.74 + 0.16;

      this.redrawSign();
      if (this.regenTimer <= 0) {
        this.triggerRegenBoom(onBoom);
      }
    } else {
      // Gentle showcase hover & turn while meat is available
      this.regenRingMat.opacity = 0;
      this.legPivot.rotation.y = Math.sin(elapsedSec * 1.4) * 0.35;
      this.legPivot.position.y = 0.74 + 0.16 + Math.sin(elapsedSec * 2.2) * 0.015;
    }

    this.legPivot.scale.setScalar(this.popScale);

    // Update expanding boom ring + puff
    if (this.boomAnimTimer > 0) {
      this.boomAnimTimer = Math.max(0, this.boomAnimTimer - dt);
      const t = 1 - this.boomAnimTimer / 0.58;
      this.shockwaveRing.scale.setScalar(0.35 + t * 5.2);
      this.shockwaveRing.material.opacity = Math.max(0, (1 - t) * 0.9);
      if (t < 0.75) {
        const pt = t / 0.75;
        this.boomPuff.scale.setScalar(0.4 + pt * 3.8);
        this.boomPuff.material.opacity = Math.max(0, (1 - pt) * 0.7);
      } else {
        this.boomPuff.visible = false;
      }
      if (this.boomAnimTimer <= 0) {
        this.shockwaveRing.visible = false;
        this.boomPuff.visible = false;
      }
    }

    // Update brown crumb particles in local space
    let anyParticleActive = false;
    for (let i = 0; i < MAX_CRUMB_PARTICLES; i++) {
      const age = this.particleAges[i];
      const life = this.particleLifetimes[i];
      if (age < life) {
        anyParticleActive = true;
        this.particleAges[i] = age + dt;
        if (this.particleAges[i] >= life) {
          this.particlePositions[i * 3 + 1] = -9999;
          continue;
        }
        const i3 = i * 3;
        this.particleVelocities[i3 + 1] -= 7.8 * dt;
        this.particlePositions[i3] += this.particleVelocities[i3] * dt;
        this.particlePositions[i3 + 1] += this.particleVelocities[i3 + 1] * dt;
        this.particlePositions[i3 + 2] += this.particleVelocities[i3 + 2] * dt;
        // Stop falling below floor
        if (this.particlePositions[i3 + 1] < 0.03) {
          this.particlePositions[i3 + 1] = 0.03;
          this.particleVelocities[i3 + 1] *= -0.25;
          this.particleVelocities[i3] *= 0.65;
          this.particleVelocities[i3 + 2] *= 0.65;
        }
      }
    }
    if (anyParticleActive) {
      this.particleGeom.attributes.position.needsUpdate = true;
    }

    // Hand touch detection (both hands, with enter/exit hysteresis)
    const checkHand = (
      side: 'left' | 'right',
      hand: { active: boolean; worldPos: THREE.Vector3 },
    ) => {
      if (!hand.active) {
        this.handCooldown[side] = false;
        return;
      }
      const dist = hand.worldPos.distanceTo(this.worldLegCenter);
      if (dist <= TURKEY_TOUCH_RADIUS) {
        if (!this.handCooldown[side] && this.canEat()) {
          this.handCooldown[side] = true;
          const ev = this.takeBite();
          if (ev) {
            onBite(ev, side);
          }
        }
      } else if (dist > TURKEY_TOUCH_RADIUS + 0.08) {
        this.handCooldown[side] = false;
      }
    };

    checkHand('left', leftHand);
    checkHand('right', rightHand);
  }

  public dispose(): void {
    this.signTex.dispose();
    this.particleGeom.dispose();
    this.particleMat.dispose();
    for (const t of this.extraTextures) t.dispose();
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
  }
}
