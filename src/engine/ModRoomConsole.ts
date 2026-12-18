import * as THREE from 'three';
import { OrientedCollider } from './GoldBundleStatue';

export type ModRoomAction =
  | 'flameHammer'
  | 'modStick'
  | 'reset'
  | 'saveData';

interface ModButtonDef {
  id: ModRoomAction;
  label: string;
  col: number;
  row: number;
}

const MOD_BUTTONS: ModButtonDef[] = [
  { id: 'flameHammer', label: 'FLAME HAMMER', col: 0, row: 0 },
  { id: 'modStick', label: 'THE STICK (KICK)', col: 1, row: 0 },
  { id: 'reset', label: 'UNEQUIP GEAR', col: 0, row: 1 },
  { id: 'saveData', label: 'SAVE GAME DATA', col: 1, row: 1 },
];

interface PhysicalModButton {
  def: ModButtonDef;
  mesh: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  labelCanvas: HTMLCanvasElement;
  labelTex: THREE.CanvasTexture;
  worldCenter: THREE.Vector3;
  bounce: number;
}

const TOUCH_RADIUS = 0.23;

export class ModRoomConsole {
  public readonly group = new THREE.Group();
  private readonly colliders: OrientedCollider[] = [];
  private readonly buttons: PhysicalModButton[] = [];
  private readonly showcaseOrb: THREE.Mesh;
  private readonly showcaseRing: THREE.Mesh;

  private readonly handCooldown = { left: false, right: false };
  private readonly _raycaster = new THREE.Raycaster();

  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];
  private readonly extraTextures: THREE.CanvasTexture[] = [];

  constructor(position: THREE.Vector3, yaw: number) {
    this.group.position.copy(position);
    this.group.rotation.y = yaw;

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.42,
      metalness: 0.35,
    });
    const neonMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.4,
    });
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.55,
      metalness: 0.25,
    });
    this.sharedMats.push(frameMat, neonMat, plinthMat);

    // Main Cyberpunk Mod Console Desk
    const wallW = 2.05;
    const wallH = 1.95;
    const wallD = 0.42;

    const deskGeo = new THREE.BoxGeometry(wallW, 0.52, 0.54);
    const desk = new THREE.Mesh(deskGeo, plinthMat);
    desk.position.set(-0.55, 0.26, 0);
    desk.receiveShadow = true;
    this.group.add(desk);

    const backGeo = new THREE.BoxGeometry(wallW, wallH, wallD);
    const back = new THREE.Mesh(backGeo, frameMat);
    back.position.set(-0.55, wallH * 0.5, -0.2);
    back.receiveShadow = true;
    this.group.add(back);
    this.sharedGeos.push(deskGeo, backGeo);

    // Header Sign
    const headerCanvas = document.createElement('canvas');
    headerCanvas.width = 768;
    headerCanvas.height = 144;
    const hctx = headerCanvas.getContext('2d');
    if (hctx) {
      hctx.fillStyle = '#021508';
      hctx.fillRect(0, 0, 768, 144);
      hctx.strokeStyle = '#22ff66';
      hctx.lineWidth = 8;
      hctx.strokeRect(4, 4, 760, 136);
      hctx.textAlign = 'center';
      hctx.fillStyle = '#4ade80';
      hctx.font = 'bold 42px monospace';
      hctx.fillText('MOD ROOM TERMINAL', 384, 64);
      hctx.fillStyle = '#bbf7d0';
      hctx.font = 'bold 22px monospace';
      hctx.fillText('MOD STICK, FLAME HAMMER & SAVE TERMINAL', 384, 110);
    }
    const headerTex = new THREE.CanvasTexture(headerCanvas);
    headerTex.colorSpace = THREE.SRGBColorSpace;
    this.extraTextures.push(headerTex);
    const headerGeo = new THREE.PlaneGeometry(1.88, 0.34);
    const headerMat = new THREE.MeshBasicMaterial({ map: headerTex });
    const headerMesh = new THREE.Mesh(headerGeo, headerMat);
    headerMesh.position.set(-0.55, 1.72, 0.02);
    this.group.add(headerMesh);
    this.sharedGeos.push(headerGeo);
    this.sharedMats.push(headerMat);

    // 8 Physical Touch Buttons arranged cleanly in 2x4 grid
    const btnGeo = new THREE.BoxGeometry(0.76, 0.14, 0.1);
    const labelGeo = new THREE.PlaneGeometry(0.72, 0.12);
    this.sharedGeos.push(btnGeo, labelGeo);

    this.group.updateMatrixWorld(true);
    for (const def of MOD_BUTTONS) {
      const bx = -0.55 + (def.col - 0.5) * 0.92;
      const by = 1.38 - def.row * 0.21;
      const bz = 0.09;

      const btnMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x064e3b,
        emissiveIntensity: 0.45,
        roughness: 0.3,
        metalness: 0.35,
      });
      const mesh = new THREE.Mesh(btnGeo, btnMat);
      mesh.position.set(bx, by, bz);
      mesh.userData.modRoomAction = def.id;
      this.group.add(mesh);
      this.sharedMats.push(btnMat);

      const labelCanvas = document.createElement('canvas');
      labelCanvas.width = 384;
      labelCanvas.height = 72;
      const labelTex = new THREE.CanvasTexture(labelCanvas);
      labelTex.colorSpace = THREE.SRGBColorSpace;
      this.extraTextures.push(labelTex);
      const labelMat = new THREE.MeshBasicMaterial({ map: labelTex });
      const labelMesh = new THREE.Mesh(labelGeo, labelMat);
      labelMesh.position.set(bx, by, bz + 0.053);
      labelMesh.userData.modRoomAction = def.id;
      this.group.add(labelMesh);
      this.sharedMats.push(labelMat);

      const worldCenter = new THREE.Vector3(bx, by, bz);
      this.group.localToWorld(worldCenter);

      this.buttons.push({
        def,
        mesh,
        labelCanvas,
        labelTex,
        worldCenter,
        bounce: 0,
      });
    }

    // Holographic Custom Model / Kick Stick Showcase Pedestal beside console
    const pedX = 1.35;
    const pedGeo = new THREE.CylinderGeometry(0.45, 0.52, 0.72, 12);
    const ped = new THREE.Mesh(pedGeo, plinthMat);
    ped.position.set(pedX, 0.36, 0);
    ped.receiveShadow = true;
    this.group.add(ped);

    const orbGeo = new THREE.IcosahedronGeometry(0.22, 0);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.75,
    });
    this.showcaseOrb = new THREE.Mesh(orbGeo, orbMat);
    this.showcaseOrb.position.set(pedX, 1.16, 0);
    this.group.add(this.showcaseOrb);

    const ringGeo = new THREE.TorusGeometry(0.35, 0.018, 8, 20);
    this.showcaseRing = new THREE.Mesh(ringGeo, neonMat);
    this.showcaseRing.position.set(pedX, 1.16, 0);
    this.group.add(this.showcaseRing);

    const pedCanvas = document.createElement('canvas');
    pedCanvas.width = 384;
    pedCanvas.height = 112;
    const pctx = pedCanvas.getContext('2d');
    if (pctx) {
      pctx.fillStyle = '#04140a';
      pctx.fillRect(0, 0, 384, 112);
      pctx.strokeStyle = '#38bdf8';
      pctx.lineWidth = 6;
      pctx.strokeRect(3, 3, 378, 106);
      pctx.textAlign = 'center';
      pctx.fillStyle = '#38bdf8';
      pctx.font = 'bold 26px monospace';
      pctx.fillText('MOD STICK SLOT', 192, 46);
      pctx.fillStyle = '#e2e8f0';
      pctx.font = 'bold 19px monospace';
      pctx.fillText('SWING STICK TO KICK PLAYERS!', 192, 84);
    }
    const pedTex = new THREE.CanvasTexture(pedCanvas);
    pedTex.colorSpace = THREE.SRGBColorSpace;
    this.extraTextures.push(pedTex);
    const pedLabelGeo = new THREE.PlaneGeometry(0.76, 0.22);
    const pedLabelMat = new THREE.MeshBasicMaterial({ map: pedTex });
    const pedLabel = new THREE.Mesh(pedLabelGeo, pedLabelMat);
    pedLabel.position.set(pedX, 0.42, 0.5);
    this.group.add(pedLabel);
    this.sharedGeos.push(pedGeo, orbGeo, ringGeo, pedLabelGeo);
    this.sharedMats.push(orbMat, pedLabelMat);

    // Colliders for cabinet rear + showcase pedestal (front buttons stay completely clear)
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
    addLocalOBB(-0.55, wallH * 0.5, -0.22, wallW, wallH, wallD);
    addLocalOBB(-0.55, 0.26, -0.04, wallW, 0.52, 0.36);
    addLocalOBB(pedX, 0.36, 0, 0.96, 0.72, 0.96);

    this.syncState({
      flameHammer: false,
      modStick: false,
    });
  }

  public getColliders(): OrientedCollider[] {
    return this.colliders;
  }

  public syncState(state: {
    flameHammer: boolean;
    modStick: boolean;
  }): void {
    for (const btn of this.buttons) {
      let active = false;
      let badge = '[RUN]';
      if (btn.def.id === 'flameHammer') {
        active = state.flameHammer;
        badge = active ? '[ON]' : '[EQUIP]';
      } else if (btn.def.id === 'modStick') {
        active = state.modStick;
        badge = active ? '[ON]' : '[EQUIP]';
      } else if (btn.def.id === 'saveData') {
        badge = '[SAVE]';
      }

      if (btn.def.id === 'flameHammer' && active) {
        btn.mesh.material.color.setHex(0xf97316);
        btn.mesh.material.emissive.setHex(0xc2410c);
      } else if (btn.def.id === 'modStick' && active) {
        btn.mesh.material.color.setHex(0x0ea5e9);
        btn.mesh.material.emissive.setHex(0x0369a1);
      } else if (active) {
        btn.mesh.material.color.setHex(0x22c55e);
        btn.mesh.material.emissive.setHex(0x15803d);
      } else {
        btn.mesh.material.color.setHex(0x0f172a);
        btn.mesh.material.emissive.setHex(0x064e3b);
      }

      const ctx = btn.labelCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle =
          btn.def.id === 'flameHammer' && active
            ? '#431407'
            : btn.def.id === 'modStick' && active
              ? '#082f49'
              : active
                ? '#052e16'
                : '#04120a';
        ctx.fillRect(0, 0, 384, 72);
        ctx.strokeStyle =
          btn.def.id === 'flameHammer'
            ? '#fb923c'
            : btn.def.id === 'modStick' || btn.def.id === 'saveData'
              ? '#38bdf8'
              : '#22ff66';
        ctx.lineWidth = 5;
        ctx.strokeRect(2, 2, 380, 68);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 22px monospace';
        ctx.fillText(btn.def.label, 16, 44);
        ctx.textAlign = 'right';
        ctx.fillStyle = active ? '#fde047' : '#86efac';
        ctx.font = 'bold 21px monospace';
        ctx.fillText(badge, 368, 44);
      }
      btn.labelTex.needsUpdate = true;
    }
  }

  public update(
    dt: number,
    elapsedSec: number,
    leftHand: { active: boolean; worldPos: THREE.Vector3 },
    rightHand: { active: boolean; worldPos: THREE.Vector3 },
    onAction: (action: ModRoomAction, side: 'left' | 'right') => void,
  ): void {
    this.showcaseOrb.rotation.y += dt * 1.1;
    this.showcaseOrb.position.y = 1.16 + Math.sin(elapsedSec * 2.1) * 0.06;
    this.showcaseRing.rotation.x += dt * 1.4;
    this.showcaseRing.rotation.y -= dt * 0.9;

    for (const btn of this.buttons) {
      if (btn.bounce > 0) {
        btn.bounce = Math.max(0, btn.bounce - dt * 4.0);
        btn.mesh.position.z = 0.09 - btn.bounce * 0.03;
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
      let touched: PhysicalModButton | null = null;
      for (const btn of this.buttons) {
        if (hand.worldPos.distanceTo(btn.worldCenter) <= TOUCH_RADIUS) {
          touched = btn;
          break;
        }
      }
      if (touched) {
        if (!this.handCooldown[side]) {
          this.handCooldown[side] = true;
          touched.bounce = 1.0;
          onAction(touched.def.id, side);
        }
      } else {
        let nearAny = false;
        for (const btn of this.buttons) {
          if (hand.worldPos.distanceTo(btn.worldCenter) <= TOUCH_RADIUS + 0.06) {
            nearAny = true;
            break;
          }
        }
        if (!nearAny) this.handCooldown[side] = false;
      }
    };

    checkHand('left', leftHand);
    checkHand('right', rightHand);
  }

  public raycastHit(origin: THREE.Vector3, dir: THREE.Vector3): ModRoomAction | null {
    this._raycaster.set(origin, dir);
    const hits = this._raycaster.intersectObjects(
      this.buttons.map((b) => b.mesh),
      false,
    );
    if (hits.length > 0 && hits[0].distance < 12.0) {
      const action = hits[0].object.userData.modRoomAction as ModRoomAction | undefined;
      if (action) {
        const found = this.buttons.find((b) => b.def.id === action);
        if (found) found.bounce = 1.0;
        return action;
      }
    }
    return null;
  }

  public dispose(): void {
    for (const t of this.extraTextures) t.dispose();
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
  }
}
