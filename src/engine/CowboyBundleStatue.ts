import * as THREE from 'three';
import { createCosmeticsRig, CosmeticsRig } from './cosmetics';
import { OrientedCollider } from './GoldBundleStatue';
import {
  createRevolverHandRig,
  RevolverHandRig,
  RevolverParticleManager,
} from './RevolverHandRig';

const BUTTON_TOUCH_RADIUS = 0.24;

export class CowboyBundleStatue {
  public readonly group = new THREE.Group();
  private readonly colliders: OrientedCollider[] = [];
  private readonly statueRig: CosmeticsRig;
  private readonly statueRevolverRig: RevolverHandRig;
  private readonly statuePivot = new THREE.Group();
  private readonly particleManager: RevolverParticleManager;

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

  private readonly handCooldown = { left: false, right: false };
  private readonly worldButtonCenter = new THREE.Vector3();
  private readonly _raycaster = new THREE.Raycaster();
  private readonly _sparklePos = new THREE.Vector3();
  private bounceOffset = 0;
  private spinDemoTimer = 1.6;

  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];

  constructor(scene: THREE.Scene, position: THREE.Vector3, yaw: number) {
    this.group.position.copy(position);
    this.group.rotation.y = yaw;
    this.particleManager = new RevolverParticleManager(scene);

    const oakMat = new THREE.MeshStandardMaterial({
      color: 0x451a03,
      roughness: 0.72,
      metalness: 0.12,
    });
    const leatherDarkMat = new THREE.MeshStandardMaterial({
      color: 0x291509,
      roughness: 0.58,
      metalness: 0.18,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0x78350f,
      emissiveIntensity: 0.18,
      roughness: 0.28,
      metalness: 0.85,
    });
    const furMat = new THREE.MeshStandardMaterial({
      color: 0x8c552b,
      roughness: 0.55,
      metalness: 0.06,
    });
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.sharedMats.push(oakMat, leatherDarkMat, bronzeMat, furMat, hitMat);

    // -------------------------------------------------------------------------
    // 1. Western Mahogany & Bronze Plinth
    // -------------------------------------------------------------------------
    const plinthW = 0.84;
    const plinthH = 0.58;
    const plinthD = 0.78;

    const plinthBaseGeo = new THREE.BoxGeometry(plinthW + 0.08, 0.09, plinthD + 0.08);
    const plinthBase = new THREE.Mesh(plinthBaseGeo, leatherDarkMat);
    plinthBase.position.set(0, 0.045, 0);
    plinthBase.castShadow = true;
    plinthBase.receiveShadow = true;
    this.group.add(plinthBase);

    const plinthBodyGeo = new THREE.BoxGeometry(plinthW, plinthH - 0.14, plinthD);
    const plinthBody = new THREE.Mesh(plinthBodyGeo, oakMat);
    plinthBody.position.set(0, 0.09 + (plinthH - 0.14) * 0.5, 0);
    plinthBody.castShadow = true;
    plinthBody.receiveShadow = true;
    plinthBody.userData.cowboyBundleTrigger = true;
    this.group.add(plinthBody);

    const plinthCapGeo = new THREE.BoxGeometry(plinthW + 0.06, 0.06, plinthD + 0.06);
    const plinthCap = new THREE.Mesh(plinthCapGeo, bronzeMat);
    plinthCap.position.set(0, plinthH - 0.03, 0);
    plinthCap.castShadow = true;
    plinthCap.receiveShadow = true;
    this.group.add(plinthCap);

    const ringGeo = new THREE.TorusGeometry(0.32, 0.016, 12, 32);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.72,
      roughness: 0.25,
      metalness: 0.82,
    });
    this.ringMesh = new THREE.Mesh(ringGeo, ringMat);
    this.ringMesh.rotation.x = Math.PI * 0.5;
    this.ringMesh.position.set(0, plinthH + 0.012, 0);
    this.group.add(this.ringMesh);

    this.plinthHitMesh = plinthBody;
    this.sharedGeos.push(plinthBaseGeo, plinthBodyGeo, plinthCapGeo, ringGeo);
    this.sharedMats.push(ringMat);

    // -------------------------------------------------------------------------
    // 2. Top Western Signboard ("COWBOY BUNDLE")
    // -------------------------------------------------------------------------
    const signPostGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.88, 10);
    for (const px of [-0.36, 0.36]) {
      const post = new THREE.Mesh(signPostGeo, leatherDarkMat);
      post.position.set(px, plinthH + 0.44, -0.32);
      this.group.add(post);
    }

    const signBackGeo = new THREE.BoxGeometry(0.96, 0.25, 0.04);
    const signBack = new THREE.Mesh(signBackGeo, leatherDarkMat);
    signBack.position.set(0, plinthH + 0.94, -0.32);
    signBack.castShadow = true;
    this.group.add(signBack);

    const headerCanvas = document.createElement('canvas');
    headerCanvas.width = 768;
    headerCanvas.height = 192;
    const hctx = headerCanvas.getContext('2d');
    if (hctx) {
      hctx.fillStyle = '#241106';
      hctx.fillRect(0, 0, 768, 192);
      hctx.strokeStyle = '#f59e0b';
      hctx.lineWidth = 10;
      hctx.strokeRect(5, 5, 758, 182);
      hctx.textAlign = 'center';
      hctx.fillStyle = '#fde68a';
      hctx.font = 'bold 48px system-ui, sans-serif';
      hctx.fillText('COWBOY BUNDLE', 384, 68);
      hctx.fillStyle = '#fed7aa';
      hctx.font = 'bold 25px system-ui, sans-serif';
      hctx.fillText('COWBOY HAT + COWBOY SUIT + 3D REVOLVER', 384, 118);
      hctx.fillStyle = '#4ade80';
      hctx.font = 'bold 26px monospace';
      hctx.fillText('8 ROCKS  •  SPIN W/ [B] · SHOOT PARTICLES', 384, 162);
    }
    this.headerTex = new THREE.CanvasTexture(headerCanvas);
    this.headerTex.colorSpace = THREE.SRGBColorSpace;
    const headerGeo = new THREE.PlaneGeometry(0.9, 0.21);
    const headerMat = new THREE.MeshBasicMaterial({ map: this.headerTex });
    const headerMesh = new THREE.Mesh(headerGeo, headerMat);
    headerMesh.position.set(0, plinthH + 0.94, -0.296);
    headerMesh.userData.cowboyBundleTrigger = true;
    this.group.add(headerMesh);
    this.sharedGeos.push(signPostGeo, signBackGeo, headerGeo);
    this.sharedMats.push(headerMat);

    // -------------------------------------------------------------------------
    // 3. Posing Cowboy Gorilla Figurine (Cowboy Hat + Cowboy Suit + Spinning 3D Revolver)
    // -------------------------------------------------------------------------
    this.statuePivot.position.set(0, plinthH + 0.44, 0.02);
    this.statuePivot.rotation.y = Math.PI;
    this.group.add(this.statuePivot);

    const headGeo = new THREE.SphereGeometry(0.145, 24, 18);
    const statueHead = new THREE.Mesh(headGeo, furMat);
    statueHead.castShadow = true;
    statueHead.userData.cowboyBundleTrigger = true;
    this.statuePivot.add(statueHead);

    this.statueRig = createCosmeticsRig(0.145);
    this.statueRig.setVisible({
      topHat: false,
      shades: false,
      goldShades: false,
      crown: false,
      propellerCap: false,
      goldSuit: false,
      campingStick: false,
      fez: false,
      purpleMonkey: false,
      turkeyLeg: false,
      cowboyHat: true,
      cowboySuit: true,
      revolver: true,
    });
    this.statuePivot.add(this.statueRig.group);

    // Gorilla statue arms (right hand aims 3D Colt Anaconda forward and spins it every few seconds!)
    const armGeo = new THREE.CylinderGeometry(0.036, 0.031, 0.23, 12);
    const forearmGeo = new THREE.CylinderGeometry(0.033, 0.04, 0.21, 12);
    const handGeo = new THREE.SphereGeometry(0.07, 14, 12);
    this.sharedGeos.push(headGeo, armGeo, forearmGeo, handGeo);

    // Gorilla's Right Arm (Viewer's left since rotated Y=PI -> -X is right side of statue looking forward -Z)
    const rightArmGroup = new THREE.Group();
    rightArmGroup.position.set(-0.2, -0.17, 0.0);
    rightArmGroup.rotation.set(0.75, 0.05, -0.45);
    const rUpper = new THREE.Mesh(armGeo, furMat);
    rUpper.position.set(0, -0.1, 0);
    const rForearmGroup = new THREE.Group();
    rForearmGroup.position.set(0, -0.2, 0);
    rForearmGroup.rotation.set(0.85, 0, 0.28);
    const rFore = new THREE.Mesh(forearmGeo, furMat);
    rFore.position.set(0, -0.09, 0);
    const rHand = new THREE.Mesh(handGeo, furMat);
    rHand.position.set(0, -0.2, 0);

    // Attach 3D Colt Anaconda Revolver aiming outward from the pedestal!
    this.statueRevolverRig = createRevolverHandRig(1.05);
    this.statueRevolverRig.setVisible(true);
    this.statueRevolverRig.group.rotation.set(-0.78, -0.1, 0.1);
    rHand.add(this.statueRevolverRig.group);

    rForearmGroup.add(rFore, rHand);
    rightArmGroup.add(rUpper, rForearmGroup);
    this.statuePivot.add(rightArmGroup);

    // Left Arm planted calmly at side
    const leftArmGroup = new THREE.Group();
    leftArmGroup.position.set(0.2, -0.17, 0.0);
    leftArmGroup.rotation.set(0.55, -0.2, 0.45);
    const lUpper = new THREE.Mesh(armGeo, furMat);
    lUpper.position.set(0, -0.1, 0);
    const lForearmGroup = new THREE.Group();
    lForearmGroup.position.set(0, -0.2, 0);
    lForearmGroup.rotation.set(0.45, 0, -0.25);
    const lFore = new THREE.Mesh(forearmGeo, furMat);
    lFore.position.set(0, -0.09, 0);
    const lHand = new THREE.Mesh(handGeo, furMat);
    lHand.position.set(0, -0.2, 0);
    lForearmGroup.add(lFore, lHand);
    leftArmGroup.add(lUpper, lForearmGroup);
    this.statuePivot.add(leftArmGroup);

    const statueHitGeo = new THREE.CylinderGeometry(0.3, 0.32, 0.72, 12);
    this.statueHitMesh = new THREE.Mesh(statueHitGeo, hitMat);
    this.statueHitMesh.position.set(0, plinthH + 0.38, 0.02);
    this.statueHitMesh.userData.cowboyBundleTrigger = true;
    this.group.add(this.statueHitMesh);
    this.sharedGeos.push(statueHitGeo);

    // -------------------------------------------------------------------------
    // 4. Front Proud Touch Button + Bundle Price Label
    // -------------------------------------------------------------------------
    const btnPedestalGeo = new THREE.BoxGeometry(0.32, 0.08, 0.18);
    const btnPedestal = new THREE.Mesh(btnPedestalGeo, leatherDarkMat);
    btnPedestal.position.set(0, plinthH - 0.04, plinthD * 0.5 + 0.07);
    btnPedestal.castShadow = true;
    this.group.add(btnPedestal);

    const btnGeo = new THREE.BoxGeometry(0.24, 0.045, 0.12);
    const btnMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0x92400e,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.35,
    });
    this.buttonMesh = new THREE.Mesh(btnGeo, btnMat);
    this.buttonMesh.position.set(0, plinthH + 0.015, plinthD * 0.5 + 0.075);
    this.buttonMesh.userData.cowboyBundleTrigger = true;
    this.group.add(this.buttonMesh);

    this.labelCanvas = document.createElement('canvas');
    this.labelCanvas.width = 512;
    this.labelCanvas.height = 128;
    this.labelTex = new THREE.CanvasTexture(this.labelCanvas);
    this.labelTex.colorSpace = THREE.SRGBColorSpace;
    const labelGeo = new THREE.PlaneGeometry(0.58, 0.145);
    const labelMat = new THREE.MeshBasicMaterial({ map: this.labelTex });
    this.labelMesh = new THREE.Mesh(labelGeo, labelMat);
    this.labelMesh.position.set(0, plinthH - 0.19, plinthD * 0.5 + 0.015);
    this.labelMesh.rotation.x = -0.18;
    this.labelMesh.userData.cowboyBundleTrigger = true;
    this.group.add(this.labelMesh);

    this.sharedGeos.push(btnPedestalGeo, btnGeo, labelGeo);
    this.sharedMats.push(btnMat, labelMat);

    // -------------------------------------------------------------------------
    // 5. Tight Solid Oriented Box Colliders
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
    addLocalOBB(0, plinthH * 0.5, -0.01, plinthW + 0.06, plinthH, plinthD + 0.04);
    addLocalOBB(0, plinthH + 0.36, 0.0, 0.44, 0.68, 0.36);

    this.syncState(false, false);
  }

  public getColliders(): OrientedCollider[] {
    return this.colliders;
  }

  public syncState(unlocked: boolean, equipped: boolean): void {
    if (equipped) {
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
      this.ringMesh.material.color.setHex(0xf59e0b);
      this.ringMesh.material.emissive.setHex(0xb45309);
      this.buttonMesh.material.color.setHex(0xd97706);
      this.buttonMesh.material.emissive.setHex(0x92400e);
    }

    const ctx = this.labelCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = equipped
        ? '#064e3b'
        : unlocked
          ? '#0f172a'
          : '#3b1806';
      ctx.fillRect(0, 0, 512, 128);
      ctx.strokeStyle = equipped
        ? '#34d399'
        : unlocked
          ? '#38bdf8'
          : '#f59e0b';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, 506, 122);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.fillText('COWBOY BUNDLE', 256, 50);
      ctx.fillStyle = equipped
        ? '#6ee7b7'
        : unlocked
          ? '#38bdf8'
          : '#fde047';
      ctx.font = 'bold 26px monospace';
      ctx.fillText(
        equipped
          ? 'COWBOY BUNDLE EQUIPPED ✓'
          : unlocked
            ? 'OWNED • PRESS TO EQUIP'
            : 'BUY: 8 ROCKS • PRESS TO PAY',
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
      0.58 + 0.44 + Math.sin(elapsedSec * 1.9) * 0.015 + this.bounceOffset * 0.03;
    this.statuePivot.rotation.y =
      Math.PI + Math.sin(elapsedSec * 0.85) * 0.14;
    this.buttonMesh.position.y = 0.595 - this.bounceOffset * 0.022;

    // Periodic 2-second revolver spin showcase on the Shop pedestal
    this.spinDemoTimer -= dt;
    if (this.spinDemoTimer <= 0) {
      this.spinDemoTimer = 4.4;
      this.statueRevolverRig.triggerSpin();
    }
    this.statueRevolverRig.update(dt, elapsedSec, (wPos) => {
      this._sparklePos.copy(wPos);
      this.particleManager.triggerSpinSparkle(this._sparklePos);
    });
    this.particleManager.update(dt);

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
    this.statueRevolverRig.dispose();
    this.particleManager.dispose();
    this.labelTex.dispose();
    this.headerTex.dispose();
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
  }
}
