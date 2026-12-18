import * as THREE from 'three';
import { createCosmeticsRig, CosmeticsRig } from './cosmetics';

export interface OrientedCollider {
  center: THREE.Vector3;
  halfExtents: THREE.Vector3;
  yaw: number;
  slipPercentage: number;
}

interface SparkleParticle {
  angle: number;
  radius: number;
  y: number;
  speed: number;
  ySpeed: number;
}

const BUTTON_TOUCH_RADIUS = 0.24;
const PARTICLE_COUNT = 42;

function createSparkleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255, 255, 230, 1)');
    grad.addColorStop(0.3, 'rgba(250, 204, 21, 0.95)');
    grad.addColorStop(0.65, 'rgba(245, 158, 11, 0.35)');
    grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);

    // Subtle 4-point star flare
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.moveTo(32, 4);
    ctx.lineTo(36, 28);
    ctx.lineTo(60, 32);
    ctx.lineTo(36, 36);
    ctx.lineTo(32, 60);
    ctx.lineTo(28, 36);
    ctx.lineTo(4, 32);
    ctx.lineTo(28, 28);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class GoldBundleStatue {
  public readonly group = new THREE.Group();
  private readonly colliders: OrientedCollider[] = [];
  private readonly statueRig: CosmeticsRig;
  private readonly statuePivot = new THREE.Group();

  private readonly buttonMesh: THREE.Mesh<
    THREE.BoxGeometry,
    THREE.MeshStandardMaterial
  >;
  private readonly ringMesh: THREE.Mesh<
    THREE.TorusGeometry,
    THREE.MeshStandardMaterial
  >;
  private readonly plinthHitMesh: THREE.Mesh;
  private readonly statueHitMesh: THREE.Mesh;
  private readonly labelMesh: THREE.Mesh;
  private readonly labelCanvas: HTMLCanvasElement;
  private readonly labelTex: THREE.CanvasTexture;
  private readonly headerTex: THREE.CanvasTexture;

  private readonly sparkleTex: THREE.CanvasTexture;
  private readonly particleGeo: THREE.BufferGeometry;
  private readonly particlePositions: Float32Array;
  private readonly particles: SparkleParticle[] = [];

  private readonly handCooldown = { left: false, right: false };
  private readonly worldButtonCenter = new THREE.Vector3();
  private readonly _raycaster = new THREE.Raycaster();
  private readonly _tmpPos = new THREE.Vector3();
  private bounceOffset = 0;

  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];

  constructor(position: THREE.Vector3, yaw: number) {
    this.group.position.copy(position);
    this.group.rotation.y = yaw;

    const onyxMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.42,
      metalness: 0.25,
    });
    const darkMarbleMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.28,
      metalness: 0.38,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0x713f12,
      emissiveIntensity: 0.24,
      roughness: 0.16,
      metalness: 0.92,
    });
    const trimGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xa16207,
      emissiveIntensity: 0.2,
      roughness: 0.14,
      metalness: 0.95,
    });
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.sharedMats.push(
      onyxMat,
      darkMarbleMat,
      goldMat,
      trimGoldMat,
      hitMat,
    );

    // -------------------------------------------------------------------------
    // 1. Solid Marble & Gold Plinth
    // -------------------------------------------------------------------------
    const plinthW = 0.82;
    const plinthH = 0.6;
    const plinthD = 0.78;

    const plinthBaseGeo = new THREE.BoxGeometry(plinthW + 0.08, 0.09, plinthD + 0.08);
    const plinthBase = new THREE.Mesh(plinthBaseGeo, onyxMat);
    plinthBase.position.set(0, 0.045, 0);
    plinthBase.castShadow = true;
    plinthBase.receiveShadow = true;
    this.group.add(plinthBase);

    const plinthBodyGeo = new THREE.BoxGeometry(plinthW, plinthH - 0.14, plinthD);
    const plinthBody = new THREE.Mesh(plinthBodyGeo, darkMarbleMat);
    plinthBody.position.set(0, 0.09 + (plinthH - 0.14) * 0.5, 0);
    plinthBody.castShadow = true;
    plinthBody.receiveShadow = true;
    plinthBody.userData.goldBundleTrigger = true;
    this.group.add(plinthBody);

    const plinthCapGeo = new THREE.BoxGeometry(plinthW + 0.06, 0.06, plinthD + 0.06);
    const plinthCap = new THREE.Mesh(plinthCapGeo, trimGoldMat);
    plinthCap.position.set(0, plinthH - 0.03, 0);
    plinthCap.castShadow = true;
    plinthCap.receiveShadow = true;
    this.group.add(plinthCap);

    const ringGeo = new THREE.TorusGeometry(0.32, 0.016, 12, 32);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.75,
      roughness: 0.2,
      metalness: 0.88,
    });
    this.ringMesh = new THREE.Mesh(ringGeo, ringMat);
    this.ringMesh.rotation.x = Math.PI * 0.5;
    this.ringMesh.position.set(0, plinthH + 0.012, 0);
    this.group.add(this.ringMesh);

    this.plinthHitMesh = plinthBody;
    this.sharedGeos.push(plinthBaseGeo, plinthBodyGeo, plinthCapGeo, ringGeo);
    this.sharedMats.push(ringMat);

    // -------------------------------------------------------------------------
    // 2. Top Signboard ("GOLDEN SUIT BUNDLE")
    // -------------------------------------------------------------------------
    const signPostGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.85, 10);
    for (const px of [-0.34, 0.34]) {
      const post = new THREE.Mesh(signPostGeo, onyxMat);
      post.position.set(px, plinthH + 0.425, -0.32);
      this.group.add(post);
    }

    const signBackGeo = new THREE.BoxGeometry(0.92, 0.24, 0.04);
    const signBack = new THREE.Mesh(signBackGeo, onyxMat);
    signBack.position.set(0, plinthH + 0.92, -0.32);
    signBack.castShadow = true;
    this.group.add(signBack);

    const headerCanvas = document.createElement('canvas');
    headerCanvas.width = 768;
    headerCanvas.height = 192;
    const hctx = headerCanvas.getContext('2d');
    if (hctx) {
      hctx.fillStyle = '#1c1204';
      hctx.fillRect(0, 0, 768, 192);
      hctx.strokeStyle = '#facc15';
      hctx.lineWidth = 10;
      hctx.strokeRect(5, 5, 758, 182);
      hctx.textAlign = 'center';
      hctx.fillStyle = '#fde047';
      hctx.font = 'bold 48px system-ui, sans-serif';
      hctx.fillText('GOLDEN SUIT BUNDLE', 384, 72);
      hctx.fillStyle = '#fef3c7';
      hctx.font = 'bold 26px system-ui, sans-serif';
      hctx.fillText('SUIT + GOLD SHADES + CROWN + [VIP]', 384, 122);
      hctx.fillStyle = '#4ade80';
      hctx.font = 'bold 28px monospace';
      hctx.fillText('COST: 5 ROCKS  •  PRESS TO BUY', 384, 164);
    }
    this.headerTex = new THREE.CanvasTexture(headerCanvas);
    this.headerTex.colorSpace = THREE.SRGBColorSpace;
    const headerGeo = new THREE.PlaneGeometry(0.86, 0.2);
    const headerMat = new THREE.MeshBasicMaterial({ map: this.headerTex });
    const headerMesh = new THREE.Mesh(headerGeo, headerMat);
    headerMesh.position.set(0, plinthH + 0.92, -0.296);
    headerMesh.userData.goldBundleTrigger = true;
    this.group.add(headerMesh);
    this.sharedGeos.push(signPostGeo, signBackGeo, headerGeo);
    this.sharedMats.push(headerMat);

    // -------------------------------------------------------------------------
    // 3. Posing Golden Gorilla Statue (Suit + Crown + Gold Shades + Gorilla Stance)
    // -------------------------------------------------------------------------
    this.statuePivot.position.set(0, plinthH + 0.44, 0.02);
    this.group.add(this.statuePivot);

    const headGeo = new THREE.SphereGeometry(0.145, 24, 18);
    const statueHead = new THREE.Mesh(headGeo, goldMat);
    statueHead.castShadow = true;
    statueHead.userData.goldBundleTrigger = true;
    this.statuePivot.add(statueHead);

    // Attach Gold Suit + Gold Crown + Gold Shades to statue head
    this.statueRig = createCosmeticsRig(0.145);
    this.statueRig.setVisible({
      topHat: false,
      shades: false,
      goldShades: true,
      crown: true,
      propellerCap: false,
      goldSuit: true,
      campingStick: false,
      fez: false,
      purpleMonkey: false,
      turkeyLeg: false,
      cowboyHat: false,
      cowboySuit: false,
      revolver: false,
    });
    // Face the statue forward (+Z in local group -> cosmetics face -Z, so flip Y by PI)
    this.statuePivot.rotation.y = Math.PI;
    this.statuePivot.add(this.statueRig.group);

    // Sculpted Gorilla Tag statue arms & golden fists in a heroic flexing pose
    const armGeo = new THREE.CylinderGeometry(0.038, 0.032, 0.24, 12);
    const forearmGeo = new THREE.CylinderGeometry(0.034, 0.042, 0.22, 12);
    const handGeo = new THREE.SphereGeometry(0.072, 16, 14);
    this.sharedGeos.push(headGeo, armGeo, forearmGeo, handGeo);

    // Right Statue Arm (raised forward-outward flexing)
    const rightArmGroup = new THREE.Group();
    rightArmGroup.position.set(-0.2, -0.17, 0.0);
    rightArmGroup.rotation.set(0.45, 0.15, -0.72);
    const rUpper = new THREE.Mesh(armGeo, goldMat);
    rUpper.position.set(0, -0.1, 0);
    const rForearmGroup = new THREE.Group();
    rForearmGroup.position.set(0, -0.21, 0);
    rForearmGroup.rotation.set(0.95, 0, 0.35);
    const rFore = new THREE.Mesh(forearmGeo, goldMat);
    rFore.position.set(0, -0.09, 0);
    const rHand = new THREE.Mesh(handGeo, trimGoldMat);
    rHand.position.set(0, -0.21, 0);
    rForearmGroup.add(rFore, rHand);
    rightArmGroup.add(rUpper, rForearmGroup);
    this.statuePivot.add(rightArmGroup);

    // Left Statue Arm (planted heroically forward/down on plinth like Gorilla Tag idle)
    const leftArmGroup = new THREE.Group();
    leftArmGroup.position.set(0.2, -0.17, 0.0);
    leftArmGroup.rotation.set(0.65, -0.2, 0.52);
    const lUpper = new THREE.Mesh(armGeo, goldMat);
    lUpper.position.set(0, -0.1, 0);
    const lForearmGroup = new THREE.Group();
    lForearmGroup.position.set(0, -0.21, 0);
    lForearmGroup.rotation.set(0.48, 0, -0.28);
    const lFore = new THREE.Mesh(forearmGeo, goldMat);
    lFore.position.set(0, -0.09, 0);
    const lHand = new THREE.Mesh(handGeo, trimGoldMat);
    lHand.position.set(0, -0.21, 0);
    lForearmGroup.add(lFore, lHand);
    leftArmGroup.add(lUpper, lForearmGroup);
    this.statuePivot.add(leftArmGroup);

    const statueHitGeo = new THREE.CylinderGeometry(0.28, 0.3, 0.68, 12);
    this.statueHitMesh = new THREE.Mesh(statueHitGeo, hitMat);
    this.statueHitMesh.position.set(0, plinthH + 0.36, 0.02);
    this.statueHitMesh.userData.goldBundleTrigger = true;
    this.group.add(this.statueHitMesh);
    this.sharedGeos.push(statueHitGeo);

    // -------------------------------------------------------------------------
    // 4. Animated Golden Sparkle Particles swirling around the Statue
    // -------------------------------------------------------------------------
    this.sparkleTex = createSparkleTexture();
    this.particlePositions = new Float32Array(PARTICLE_COUNT * 3);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this.particles.push({
        angle: (i / PARTICLE_COUNT) * Math.PI * 2 + Math.random() * 0.4,
        radius: 0.24 + (i % 5) * 0.045,
        y: plinthH + 0.05 + Math.random() * 0.85,
        speed: 0.85 + (i % 4) * 0.22,
        ySpeed: 0.24 + (i % 3) * 0.08,
      });
    }
    this.particleGeo = new THREE.BufferGeometry();
    this.particleGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.particlePositions, 3),
    );
    const particleMat = new THREE.PointsMaterial({
      map: this.sparkleTex,
      color: 0xfde047,
      size: 0.075,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sparklePoints = new THREE.Points(this.particleGeo, particleMat);
    this.group.add(sparklePoints);
    this.sharedMats.push(particleMat);

    // -------------------------------------------------------------------------
    // 5. Front Proud Touch Button + Bundle Label Pedestal (outside collider)
    // -------------------------------------------------------------------------
    const btnPedestalGeo = new THREE.BoxGeometry(0.32, 0.08, 0.18);
    const btnPedestal = new THREE.Mesh(btnPedestalGeo, onyxMat);
    btnPedestal.position.set(0, plinthH - 0.04, plinthD * 0.5 + 0.07);
    btnPedestal.castShadow = true;
    this.group.add(btnPedestal);

    const btnGeo = new THREE.BoxGeometry(0.24, 0.045, 0.12);
    const btnMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.65,
      roughness: 0.22,
      metalness: 0.4,
    });
    this.buttonMesh = new THREE.Mesh(btnGeo, btnMat);
    this.buttonMesh.position.set(0, plinthH + 0.015, plinthD * 0.5 + 0.075);
    this.buttonMesh.userData.goldBundleTrigger = true;
    this.group.add(this.buttonMesh);

    this.labelCanvas = document.createElement('canvas');
    this.labelCanvas.width = 512;
    this.labelCanvas.height = 128;
    this.labelTex = new THREE.CanvasTexture(this.labelCanvas);
    this.labelTex.colorSpace = THREE.SRGBColorSpace;
    const labelGeo = new THREE.PlaneGeometry(0.56, 0.14);
    const labelMat = new THREE.MeshBasicMaterial({ map: this.labelTex });
    this.labelMesh = new THREE.Mesh(labelGeo, labelMat);
    this.labelMesh.position.set(0, plinthH - 0.2, plinthD * 0.5 + 0.015);
    this.labelMesh.rotation.x = -0.18;
    this.labelMesh.userData.goldBundleTrigger = true;
    this.group.add(this.labelMesh);

    this.sharedGeos.push(btnPedestalGeo, btnGeo, labelGeo);
    this.sharedMats.push(btnMat, labelMat);

    // -------------------------------------------------------------------------
    // 6. Tight Solid Oriented Box Colliders (Plinth + Statue Core, Button Free!)
    // -------------------------------------------------------------------------
    this.group.updateMatrixWorld(true);
    const addLocalOBB = (
      lx: number,
      ly: number,
      lz: number,
      w: number,
      h: number,
      d: number,
    ) => {
      const center = new THREE.Vector3(lx, ly, lz);
      this.group.localToWorld(center);
      this.colliders.push({
        center,
        halfExtents: new THREE.Vector3(w * 0.5, h * 0.5, d * 0.5),
        yaw,
        slipPercentage: 0.03,
      });
    };
    // Plinth barrier (stops players/hands from walking through base while front button sits proud at +Z)
    addLocalOBB(0, plinthH * 0.5, -0.01, plinthW + 0.06, plinthH, plinthD + 0.04);
    // Statue torso/head barrier
    addLocalOBB(0, plinthH + 0.36, 0.0, 0.44, 0.68, 0.36);

    this.syncState(false, false);
  }

  public getColliders(): OrientedCollider[] {
    return this.colliders;
  }

  public syncState(unlocked: boolean, goldSuitEquipped: boolean): void {
    if (goldSuitEquipped) {
      this.ringMesh.material.color.setHex(0x22c55e);
      this.ringMesh.material.emissive.setHex(0x16a34a);
      this.buttonMesh.material.color.setHex(0x22c55e);
      this.buttonMesh.material.emissive.setHex(0x15803d);
    } else if (unlocked) {
      this.ringMesh.material.color.setHex(0x38bdf8);
      this.ringMesh.material.emissive.setHex(0x0284c7);
      this.buttonMesh.material.color.setHex(0x0ea5e9);
      this.buttonMesh.material.emissive.setHex(0x0369a1);
    } else {
      this.ringMesh.material.color.setHex(0xfacc15);
      this.ringMesh.material.emissive.setHex(0xca8a04);
      this.buttonMesh.material.color.setHex(0xf59e0b);
      this.buttonMesh.material.emissive.setHex(0xb45309);
    }

    const ctx = this.labelCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = goldSuitEquipped
        ? '#064e3b'
        : unlocked
          ? '#0f172a'
          : '#451a03';
      ctx.fillRect(0, 0, 512, 128);
      ctx.strokeStyle = goldSuitEquipped
        ? '#34d399'
        : unlocked
          ? '#38bdf8'
          : '#facc15';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, 506, 122);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.fillText('GOLDEN SUIT BUNDLE', 256, 50);
      ctx.fillStyle = goldSuitEquipped
        ? '#6ee7b7'
        : unlocked
          ? '#38bdf8'
          : '#fde047';
      ctx.font = 'bold 28px monospace';
      ctx.fillText(
        goldSuitEquipped
          ? 'VIP BUNDLE EQUIPPED ✓'
          : unlocked
            ? 'OWNED • PRESS TO EQUIP'
            : 'BUY: 5 ROCKS • PRESS TO PAY',
        256,
        96,
      );
    }
    this.labelTex.needsUpdate = true;
  }

  public update(
    dt: number,
    elapsedSec: number,
    leftHand: { active: boolean; worldPos: THREE.Vector3 },
    rightHand: { active: boolean; worldPos: THREE.Vector3 },
    onActivate: (side: 'left' | 'right') => void,
  ): void {
    this.bounceOffset = Math.max(0, this.bounceOffset - dt * 3.5);
    this.statuePivot.position.y =
      0.6 + 0.44 + Math.sin(elapsedSec * 1.8) * 0.015 + this.bounceOffset * 0.03;
    this.statuePivot.rotation.y =
      Math.PI + Math.sin(elapsedSec * 0.9) * 0.16;

    this.buttonMesh.position.y = 0.615 - this.bounceOffset * 0.022;

    // Animate golden sparkles helixing upward around statue
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = this.particles[i];
      p.angle += dt * p.speed;
      p.y += dt * p.ySpeed;
      if (p.y > 1.52) {
        p.y = 0.65;
      }
      const idx = i * 3;
      this.particlePositions[idx] = Math.cos(p.angle) * p.radius;
      this.particlePositions[idx + 1] = p.y;
      this.particlePositions[idx + 2] = Math.sin(p.angle) * p.radius;
    }
    const attr = this.particleGeo.getAttribute(
      'position',
    ) as THREE.BufferAttribute;
    attr.needsUpdate = true;

    this.worldButtonCenter.copy(this.buttonMesh.position);
    this.group.localToWorld(this.worldButtonCenter);

    const checkHand = (
      side: 'left' | 'right',
      hand: { active: boolean; worldPos: THREE.Vector3 },
    ) => {
      if (!hand.active) {
        this.handCooldown[side] = false;
        return;
      }
      const dist = hand.worldPos.distanceTo(this.worldButtonCenter);
      if (dist <= BUTTON_TOUCH_RADIUS) {
        if (!this.handCooldown[side]) {
          this.handCooldown[side] = true;
          this.bounceOffset = 1.0;
          onActivate(side);
        }
      } else if (dist > BUTTON_TOUCH_RADIUS + 0.06) {
        this.handCooldown[side] = false;
      }
    };

    checkHand('left', leftHand);
    checkHand('right', rightHand);
  }

  public raycastHit(origin: THREE.Vector3, dir: THREE.Vector3): boolean {
    this._raycaster.set(origin, dir);
    const hits = this._raycaster.intersectObjects(
      [
        this.buttonMesh,
        this.statueHitMesh,
        this.plinthHitMesh,
        this.labelMesh,
      ],
      false,
    );
    if (hits.length > 0 && hits[0].distance < 12.0) {
      this.bounceOffset = 1.0;
      return true;
    }
    return false;
  }

  public dispose(): void {
    this.statueRig.dispose();
    this.labelTex.dispose();
    this.headerTex.dispose();
    this.sparkleTex.dispose();
    this.particleGeo.dispose();
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
  }
}
