import * as THREE from 'three';
import { OrientedCollider } from './GoldBundleStatue';

const BUTTON_TOUCH_RADIUS = 0.28;

export class ShopBoombox {
  public readonly group = new THREE.Group();
  private readonly colliders: OrientedCollider[] = [];

  private readonly screenCanvas: HTMLCanvasElement;
  private readonly screenTex: THREE.CanvasTexture;
  private readonly buttonMesh: THREE.Mesh<
    THREE.BoxGeometry,
    THREE.MeshStandardMaterial
  >;
  private readonly hitMeshes: THREE.Mesh[] = [];
  private readonly woofers: THREE.Mesh[] = [];
  private readonly speakerRings: THREE.Mesh<
    THREE.TorusGeometry,
    THREE.MeshStandardMaterial
  >[] = [];

  private readonly worldButtonCenter = new THREE.Vector3();
  private readonly handCooldown = { left: false, right: false };
  private readonly _raycaster = new THREE.Raycaster();

  private bounceOffset = 0;
  private muted = false;
  private playing = false;

  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];
  private readonly extraTextures: THREE.CanvasTexture[] = [];

  constructor(position: THREE.Vector3, yaw: number) {
    this.group.position.copy(position);
    this.group.rotation.y = yaw;

    const pedestalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.44,
      metalness: 0.3,
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.35,
      metalness: 0.45,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0x713f12,
      emissiveIntensity: 0.25,
      roughness: 0.24,
      metalness: 0.85,
    });
    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x1e1b4b,
      roughness: 0.36,
      metalness: 0.42,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.18,
      metalness: 0.9,
    });
    const speakerConeMat = new THREE.MeshStandardMaterial({
      color: 0x090d16,
      roughness: 0.65,
      metalness: 0.2,
    });
    const dustCapMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.35,
      metalness: 0.6,
    });
    this.sharedMats.push(
      pedestalMat,
      darkTrimMat,
      goldMat,
      chassisMat,
      chromeMat,
      speakerConeMat,
      dustCapMat,
    );

    // Pedestal stand
    const pedW = 0.98;
    const pedH = 0.56;
    const pedD = 0.46;

    const baseGeo = new THREE.BoxGeometry(pedW + 0.08, 0.08, pedD + 0.08);
    const base = new THREE.Mesh(baseGeo, darkTrimMat);
    base.position.set(0, 0.04, 0);
    base.receiveShadow = true;
    this.group.add(base);

    const colGeo = new THREE.BoxGeometry(pedW - 0.1, pedH - 0.14, pedD - 0.1);
    const col = new THREE.Mesh(colGeo, pedestalMat);
    col.position.set(0, pedH * 0.5, 0);
    col.receiveShadow = true;
    this.group.add(col);

    const topGeo = new THREE.BoxGeometry(pedW, 0.07, pedD);
    const top = new THREE.Mesh(topGeo, goldMat);
    top.position.set(0, pedH - 0.035, 0);
    top.receiveShadow = true;
    this.group.add(top);

    this.sharedGeos.push(baseGeo, colGeo, topGeo);

    // Boombox main chassis sitting on pedestal top (y = pedH)
    const boxY = pedH + 0.19;
    const boxGeo = new THREE.BoxGeometry(0.84, 0.38, 0.26);
    const boxBody = new THREE.Mesh(boxGeo, chassisMat);
    boxBody.position.set(0, boxY, -0.02);
    boxBody.castShadow = true;
    boxBody.receiveShadow = true;
    boxBody.userData.boomboxTrigger = true;
    this.group.add(boxBody);
    this.hitMeshes.push(boxBody);

    // Top gold trim bezel on boombox
    const bezelGeo = new THREE.BoxGeometry(0.86, 0.035, 0.28);
    const bezel = new THREE.Mesh(bezelGeo, goldMat);
    bezel.position.set(0, boxY + 0.19, -0.02);
    this.group.add(bezel);
    this.sharedGeos.push(boxGeo, bezelGeo);

    // Carrying handle on top
    const handlePostGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.12, 10);
    const handleBarGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.52, 12);
    this.sharedGeos.push(handlePostGeo, handleBarGeo);

    for (const sx of [-0.24, 0.24]) {
      const post = new THREE.Mesh(handlePostGeo, chromeMat);
      post.position.set(sx, boxY + 0.26, -0.02);
      this.group.add(post);
    }
    const handleBar = new THREE.Mesh(handleBarGeo, chromeMat);
    handleBar.rotation.z = Math.PI / 2;
    handleBar.position.set(0, boxY + 0.32, -0.02);
    this.group.add(handleBar);

    // Dual pulsing Subwoofer Speakers (Left & Right)
    const ringGeo = new THREE.TorusGeometry(0.125, 0.018, 10, 28);
    const coneGeo = new THREE.CylinderGeometry(0.115, 0.06, 0.035, 24);
    const capGeo = new THREE.SphereGeometry(0.042, 14, 10);
    this.sharedGeos.push(ringGeo, coneGeo, capGeo);

    for (const sx of [-0.26, 0.26]) {
      const ringMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.9,
        roughness: 0.2,
        metalness: 0.5,
      });
      this.sharedMats.push(ringMat);

      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(sx, boxY - 0.01, 0.115);
      this.group.add(ring);
      this.speakerRings.push(ring);

      const coneGroup = new THREE.Mesh(coneGeo, speakerConeMat);
      coneGroup.rotation.x = Math.PI / 2;
      coneGroup.position.set(sx, boxY - 0.01, 0.102);

      const cap = new THREE.Mesh(capGeo, dustCapMat);
      cap.position.set(0, 0.018, 0);
      cap.scale.set(1, 0.55, 1);
      coneGroup.add(cap);

      this.group.add(coneGroup);
      this.woofers.push(coneGroup);
    }

    // Center LED Display Screen on front of Boombox
    this.screenCanvas = document.createElement('canvas');
    this.screenCanvas.width = 512;
    this.screenCanvas.height = 256;
    this.screenTex = new THREE.CanvasTexture(this.screenCanvas);
    this.screenTex.colorSpace = THREE.SRGBColorSpace;
    const screenGeo = new THREE.PlaneGeometry(0.24, 0.15);
    const screenMat = new THREE.MeshBasicMaterial({ map: this.screenTex });
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.set(0, boxY + 0.035, 0.114);
    screenMesh.userData.boomboxTrigger = true;
    this.group.add(screenMesh);
    this.hitMeshes.push(screenMesh);
    this.sharedGeos.push(screenGeo);
    this.sharedMats.push(screenMat);

    // Front-top physical MUTE / UNMUTE Button on pedestal ledge in front of boombox
    const btnMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x15803d,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.35,
    });
    const btnGeo = new THREE.BoxGeometry(0.24, 0.055, 0.11);
    this.buttonMesh = new THREE.Mesh(btnGeo, btnMat);
    this.buttonMesh.position.set(0, pedH + 0.03, 0.165);
    this.buttonMesh.userData.boomboxTrigger = true;
    this.group.add(this.buttonMesh);
    this.hitMeshes.push(this.buttonMesh);
    this.sharedGeos.push(btnGeo);
    this.sharedMats.push(btnMat);

    // Floating header sign right above Boombox handle
    const signTex = this.createBannerTexture();
    const signGeo = new THREE.PlaneGeometry(0.96, 0.24);
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    const signMesh = new THREE.Mesh(signGeo, signMat);
    signMesh.position.set(0, boxY + 0.49, -0.02);
    signMesh.userData.boomboxTrigger = true;
    this.group.add(signMesh);
    this.hitMeshes.push(signMesh);
    this.extraTextures.push(signTex);
    this.sharedGeos.push(signGeo);
    this.sharedMats.push(signMat);

    // Large invisible hit sphere for easy clicking & trigger raycasting
    const hitGeo = new THREE.SphereGeometry(0.32, 10, 8);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitSphere = new THREE.Mesh(hitGeo, hitMat);
    hitSphere.position.set(0, boxY, 0.08);
    hitSphere.userData.boomboxTrigger = true;
    this.group.add(hitSphere);
    this.hitMeshes.push(hitSphere);
    this.sharedGeos.push(hitGeo);
    this.sharedMats.push(hitMat);

    // Collider covers pedestal & boombox chassis
    this.group.updateMatrixWorld(true);
    const bodyCenter = new THREE.Vector3(0, 0.5, 0);
    this.group.localToWorld(bodyCenter);
    this.colliders.push({
      center: bodyCenter,
      halfExtents: new THREE.Vector3(pedW * 0.5, 0.5, pedD * 0.5),
      yaw,
      slipPercentage: 0.03,
    });

    this.worldButtonCenter.copy(this.buttonMesh.position);
    this.group.localToWorld(this.worldButtonCenter);

    this.redrawScreen();
  }

  private createBannerTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 160;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 640, 160);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, 632, 152);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 42px system-ui, sans-serif';
      ctx.fillText('SHOP BOOMBOX', 320, 68);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 26px monospace';
      ctx.fillText('CLICK OR TOUCH TO MUTE / UNMUTE', 320, 122);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public getColliders(): OrientedCollider[] {
    return this.colliders;
  }

  public syncState(muted: boolean, playing: boolean): void {
    const changed = this.muted !== muted || this.playing !== playing;
    this.muted = muted;
    this.playing = playing;

    if (muted) {
      this.buttonMesh.material.color.setHex(0xef4444);
      this.buttonMesh.material.emissive.setHex(0x991b1b);
      for (const ring of this.speakerRings) {
        ring.material.color.setHex(0x64748b);
        ring.material.emissive.setHex(0x1e293b);
        ring.material.emissiveIntensity = 0.25;
      }
    } else {
      this.buttonMesh.material.color.setHex(0x22c55e);
      this.buttonMesh.material.emissive.setHex(0x15803d);
      for (const ring of this.speakerRings) {
        ring.material.color.setHex(0x38bdf8);
        ring.material.emissive.setHex(0x0284c7);
        ring.material.emissiveIntensity = playing ? 1.1 : 0.45;
      }
    }

    if (changed) {
      this.redrawScreen();
    }
  }

  private redrawScreen(): void {
    const ctx = this.screenCanvas.getContext('2d');
    if (!ctx) return;
    const W = 512;
    const H = 256;

    ctx.fillStyle = this.muted ? '#1e090c' : '#061529';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = this.muted ? '#ef4444' : '#38bdf8';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, W - 8, H - 8);

    ctx.textAlign = 'center';
    ctx.fillStyle = this.muted ? '#fca5a5' : '#7dd3fc';
    ctx.font = 'bold 26px monospace';
    ctx.fillText('CHILL SHOP RADIO', W / 2, 46);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText('THROUGH THE CROWN', W / 2, 102);

    // Equalizer bars
    const bars = 12;
    const barW = 24;
    const gap = 10;
    const totalW = bars * barW + (bars - 1) * gap;
    const startX = (W - totalW) / 2;
    for (let i = 0; i < bars; i++) {
      const barH = this.muted ? 10 : 18 + ((i * 29) % 44);
      ctx.fillStyle = this.muted
        ? '#7f1d1d'
        : i % 2 === 0
          ? '#38bdf8'
          : '#facc15';
      ctx.fillRect(startX + i * (barW + gap), 188 - barH, barW, barH);
    }

    ctx.fillStyle = this.muted ? '#f87171' : '#4ade80';
    ctx.font = 'bold 28px monospace';
    ctx.fillText(
      this.muted ? 'MUTED (PRESS TO PLAY)' : 'SOUND ON (PRESS TO MUTE)',
      W / 2,
      232,
    );

    this.screenTex.needsUpdate = true;
  }

  public update(
    dt: number,
    elapsedSec: number,
    leftHand: { active: boolean; worldPos: THREE.Vector3 },
    rightHand: { active: boolean; worldPos: THREE.Vector3 },
    onToggleMute: (side: 'left' | 'right') => void,
  ): void {
    if (this.bounceOffset > 0) {
      this.bounceOffset = Math.max(0, this.bounceOffset - dt * 3.8);
      this.buttonMesh.position.y = 0.59 - this.bounceOffset * 0.022;
    }

    // Subtle subwoofer beat pulse when unmuted and audible
    const beat =
      !this.muted && this.playing
        ? 0.5 + 0.5 * Math.sin(elapsedSec * 9.5)
        : 0;
    const coneScale = 1 + beat * 0.06;
    const coneZ = 0.102 + beat * 0.014;
    for (const woofer of this.woofers) {
      woofer.scale.set(coneScale, 1, coneScale);
      woofer.position.z = coneZ;
    }
    if (!this.muted && this.playing) {
      for (const ring of this.speakerRings) {
        ring.material.emissiveIntensity = 0.75 + beat * 0.7;
      }
    }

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
          onToggleMute(side);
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
    const hits = this._raycaster.intersectObjects(this.hitMeshes, false);
    if (hits.length > 0 && hits[0].distance < 12.0) {
      this.bounceOffset = 1.0;
      return true;
    }
    return false;
  }

  public dispose(): void {
    this.screenTex.dispose();
    for (const t of this.extraTextures) t.dispose();
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
  }
}
