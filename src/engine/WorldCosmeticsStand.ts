import * as THREE from 'three';
import {
  CosmeticId,
  CosmeticState,
  createCosmeticsRig,
  CosmeticsRig,
} from './cosmetics';
import { OrientedCollider } from './GoldBundleStatue';

import { createCampingStickRig } from './CampingRoastGear';
import {
  createPurpleMonkeyHandRig,
  PurpleMonkeyHandRig,
} from './PurpleMonkeyHandRig';
import {
  createTurkeyLegHandRig,
  TurkeyLegHandRig,
} from './TurkeyLegHandRig';

export type StandBoxCollider = OrientedCollider;

const STAND_COSMETICS: Array<{ id: CosmeticId; label: string; cost: number }> = [
  { id: 'shades', label: 'SHADES', cost: 2 },
  { id: 'propellerCap', label: 'PROPELLER CAP', cost: 4 },
  { id: 'topHat', label: 'TOP HAT', cost: 5 },
  { id: 'fez', label: 'FEZ HAT', cost: 5 },
  { id: 'campingStick', label: 'CAMPING STICK', cost: 6 },
  { id: 'turkeyLeg', label: 'TURKEY LEG', cost: 7 },
  { id: 'purpleMonkey', label: 'PURPLE MONKEY', cost: 10 },
];

interface PedestalSlot {
  id: CosmeticId;
  label: string;
  cost: number;
  slotGroup: THREE.Group;
  hitMesh: THREE.Mesh;
  padMesh: THREE.Mesh;
  labelMesh: THREE.Mesh;
  buttonMesh: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  ringMesh: THREE.Mesh<THREE.TorusGeometry, THREE.MeshStandardMaterial>;
  displayRig: CosmeticsRig;
  previewMonkeyRig?: PurpleMonkeyHandRig;
  previewTurkeyRig?: TurkeyLegHandRig;
  labelCanvas: HTMLCanvasElement;
  labelTex: THREE.CanvasTexture;
  worldTouchCenter: THREE.Vector3;
  worldButtonCenter: THREE.Vector3;
  bounceOffset: number;
}

const ITEM_TOUCH_RADIUS = 0.28;
const BUTTON_TOUCH_RADIUS = 0.23;

export class WorldCosmeticsStand {
  public readonly group = new THREE.Group();
  private readonly slots: PedestalSlot[] = [];
  private readonly colliders: OrientedCollider[] = [];
  private readonly handCooldown = { left: false, right: false };
  private readonly _raycaster = new THREE.Raycaster();
  private readonly _tmpPos = new THREE.Vector3();

  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];
  private readonly headerTex: THREE.CanvasTexture;

  constructor(position: THREE.Vector3, yaw: number) {
    this.group.position.copy(position);
    this.group.rotation.y = yaw;

    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.72,
      metalness: 0.12,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.28,
    });
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.32,
      metalness: 0.4,
    });
    this.sharedMats.push(woodMat, trimMat, padMat);

    // Spacious Grand Shop Counter (5.5m wide with generous 0.68m pedestal spacing)
    const tableW = 5.5;
    const tableH = 0.08;
    const tableD = 0.62;
    const surfaceY = 0.48;

    const topGeo = new THREE.BoxGeometry(tableW, tableH, tableD);
    const topMesh = new THREE.Mesh(topGeo, woodMat);
    topMesh.position.set(0, surfaceY - tableH * 0.5, 0);
    topMesh.castShadow = true;
    topMesh.receiveShadow = true;
    this.group.add(topMesh);
    this.sharedGeos.push(topGeo);

    const legGeo = new THREE.BoxGeometry(0.085, surfaceY - tableH, 0.085);
    this.sharedGeos.push(legGeo);
    const legOffsets: [number, number][] = [
      [-tableW * 0.45, -tableD * 0.38],
      [tableW * 0.45, -tableD * 0.38],
      [-tableW * 0.45, tableD * 0.38],
      [tableW * 0.45, tableD * 0.38],
    ];
    for (const [lx, lz] of legOffsets) {
      const leg = new THREE.Mesh(legGeo, trimMat);
      leg.position.set(lx, (surfaceY - tableH) * 0.5, lz);
      leg.castShadow = true;
      leg.receiveShadow = true;
      this.group.add(leg);
    }

    // Header sign backboard
    const signBackGeo = new THREE.BoxGeometry(1.66, 0.26, 0.04);
    const signBack = new THREE.Mesh(signBackGeo, trimMat);
    signBack.position.set(0, surfaceY + 0.58, -tableD * 0.42);
    signBack.castShadow = true;
    this.group.add(signBack);
    this.sharedGeos.push(signBackGeo);

    const postGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.6, 10);
    this.sharedGeos.push(postGeo);
    for (const px of [-0.74, 0.74]) {
      const post = new THREE.Mesh(postGeo, trimMat);
      post.position.set(px, surfaceY + 0.3, -tableD * 0.42);
      this.group.add(post);
    }

    const headerCanvas = document.createElement('canvas');
    headerCanvas.width = 896;
    headerCanvas.height = 160;
    const hctx = headerCanvas.getContext('2d');
    if (hctx) {
      hctx.fillStyle = '#0f172a';
      hctx.fillRect(0, 0, 896, 160);
      hctx.strokeStyle = '#38bdf8';
      hctx.lineWidth = 8;
      hctx.strokeRect(4, 4, 888, 152);
      hctx.textAlign = 'center';
      hctx.fillStyle = '#f8fafc';
      hctx.font = 'bold 50px system-ui, sans-serif';
      hctx.fillText('GRAND SHOP COSMETICS COUNTER', 448, 76);
      hctx.fillStyle = '#fde047';
      hctx.font = 'bold 25px system-ui, sans-serif';
      hctx.fillText('BUY WITH ROCKS AT COUNTER · NEED ROCKS? PAY $ AT ATM!', 448, 124);
    }
    this.headerTex = new THREE.CanvasTexture(headerCanvas);
    this.headerTex.colorSpace = THREE.SRGBColorSpace;
    const headerPlaneGeo = new THREE.PlaneGeometry(1.6, 0.22);
    const headerMat = new THREE.MeshBasicMaterial({ map: this.headerTex });
    const headerPlane = new THREE.Mesh(headerPlaneGeo, headerMat);
    headerPlane.position.set(0, surfaceY + 0.58, -tableD * 0.42 + 0.022);
    this.group.add(headerPlane);
    this.sharedGeos.push(headerPlaneGeo);
    this.sharedMats.push(headerMat);

    // 3 Spacious Cosmetic Pedestals across the counter
    const padGeo = new THREE.CylinderGeometry(0.165, 0.18, 0.036, 26);
    const ringGeo = new THREE.TorusGeometry(0.165, 0.013, 10, 28);
    const buttonBaseGeo = new THREE.BoxGeometry(0.22, 0.028, 0.11);
    const buttonCapGeo = new THREE.BoxGeometry(0.19, 0.038, 0.088);
    const hitGeo = new THREE.SphereGeometry(0.24, 14, 12);
    const labelGeo = new THREE.PlaneGeometry(0.38, 0.115);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.sharedGeos.push(
      padGeo,
      ringGeo,
      buttonBaseGeo,
      buttonCapGeo,
      hitGeo,
      labelGeo,
    );
    this.sharedMats.push(hitMat);

    const spacing = 0.66;
    const startX = -((STAND_COSMETICS.length - 1) * spacing) * 0.5;

    STAND_COSMETICS.forEach((def, idx) => {
      const slotGroup = new THREE.Group();
      slotGroup.position.set(startX + idx * spacing, surfaceY, 0.02);
      this.group.add(slotGroup);

      const padMesh = new THREE.Mesh(padGeo, padMat);
      padMesh.position.y = 0.018;
      padMesh.receiveShadow = true;
      padMesh.userData.cosmeticId = def.id;
      slotGroup.add(padMesh);

      const ringMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.5,
        roughness: 0.25,
        metalness: 0.65,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI * 0.5;
      ringMesh.position.y = 0.038;
      slotGroup.add(ringMesh);

      const buttonHousing = new THREE.Mesh(buttonBaseGeo, trimMat);
      buttonHousing.position.set(0, 0.014, 0.22);
      slotGroup.add(buttonHousing);

      const btnMat = new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        emissive: 0x7f1d1d,
        emissiveIntensity: 0.4,
        roughness: 0.3,
        metalness: 0.25,
      });
      const buttonMesh = new THREE.Mesh(buttonCapGeo, btnMat);
      buttonMesh.position.set(0, 0.033, 0.22);
      buttonMesh.userData.cosmeticId = def.id;
      slotGroup.add(buttonMesh);

      const displayRig = createCosmeticsRig(0.14);
      displayRig.setVisible({
        topHat: def.id === 'topHat',
        shades: def.id === 'shades',
        goldShades: false,
        crown: false,
        propellerCap: def.id === 'propellerCap',
        goldSuit: false,
        campingStick: def.id === 'campingStick',
        fez: def.id === 'fez',
        purpleMonkey: def.id === 'purpleMonkey',
        turkeyLeg: def.id === 'turkeyLeg',
        cowboyHat: false,
        cowboySuit: false,
        revolver: false,
      });
      const isGlasses = def.id === 'shades';
      const isCamp = def.id === 'campingStick';
      const isPurpleMonkey = def.id === 'purpleMonkey';
      const isTurkeyLeg = def.id === 'turkeyLeg';
      displayRig.group.position.set(
        0,
        isGlasses
          ? 0.18
          : isCamp
            ? 0.31
            : isPurpleMonkey
              ? 0.2
              : isTurkeyLeg
                ? 0.16
                : 0.095,
        isGlasses ? -0.12 : -0.02,
      );
      let previewMonkeyRig: PurpleMonkeyHandRig | undefined;
      let previewTurkeyRig: TurkeyLegHandRig | undefined;
      if (isGlasses) {
        displayRig.group.rotation.y = Math.PI;
      } else if (isCamp) {
        displayRig.group.scale.setScalar(0.76);
        const stickPreview = createCampingStickRig();
        stickPreview.setVisible(true);
        stickPreview.setMarshmallowState('cooked', 1);
        stickPreview.group.position.set(0.14, -0.22, 0.04);
        stickPreview.group.rotation.set(0.35, 0.2, -0.32);
        stickPreview.group.scale.setScalar(0.62);
        displayRig.group.add(stickPreview.group);
      } else if (isPurpleMonkey) {
        previewMonkeyRig = createPurpleMonkeyHandRig(1.0);
        previewMonkeyRig.setVisible(true);
        previewMonkeyRig.group.position.set(-0.01, -0.03, 0.055);
        displayRig.group.add(previewMonkeyRig.group);
      } else if (isTurkeyLeg) {
        previewTurkeyRig = createTurkeyLegHandRig(0.95);
        previewTurkeyRig.setVisible(true);
        previewTurkeyRig.group.position.set(0, -0.04, 0.02);
        previewTurkeyRig.group.rotation.set(0.35, 0.15, 0.15);
        displayRig.group.add(previewTurkeyRig.group);
      }
      slotGroup.add(displayRig.group);

      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.set(0, 0.19, 0.02);
      hitMesh.userData.cosmeticId = def.id;
      slotGroup.add(hitMesh);

      const labelCanvas = document.createElement('canvas');
      labelCanvas.width = 256;
      labelCanvas.height = 80;
      const labelTex = new THREE.CanvasTexture(labelCanvas);
      labelTex.colorSpace = THREE.SRGBColorSpace;
      const labelMat = new THREE.MeshBasicMaterial({ map: labelTex });
      const labelMesh = new THREE.Mesh(labelGeo, labelMat);
      labelMesh.position.set(0, -0.005, 0.305);
      labelMesh.rotation.x = -0.45;
      labelMesh.userData.cosmeticId = def.id;
      slotGroup.add(labelMesh);
      this.sharedMats.push(labelMat);

      this.slots.push({
        id: def.id,
        label: def.label,
        cost: def.cost,
        slotGroup,
        hitMesh,
        padMesh,
        labelMesh,
        buttonMesh,
        ringMesh,
        displayRig,
        previewMonkeyRig,
        previewTurkeyRig,
        labelCanvas,
        labelTex,
        worldTouchCenter: new THREE.Vector3(),
        worldButtonCenter: new THREE.Vector3(),
        bounceOffset: 0,
      });
    });

    // Tight solid OBB colliders for the table body and rear sign (front buttons stay proud!)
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
    addLocalOBB(0, 0.235, -0.02, tableW, 0.47, 0.46);
    addLocalOBB(0, surfaceY + 0.58, -tableD * 0.42, 1.68, 0.34, 0.06);

    this.syncEquippedState({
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
      cowboyHat: false,
      cowboySuit: false,
      revolver: false,
    });
  }

  public getColliders(): OrientedCollider[] {
    return this.colliders;
  }

  public syncEquippedState(
    state: CosmeticState,
    unlockedState?: CosmeticState,
  ): void {
    for (const slot of this.slots) {
      const unlocked = unlockedState ? !!unlockedState[slot.id] : false;
      const equipped = !!state[slot.id] && (unlocked || !unlockedState);

      if (equipped) {
        slot.ringMesh.material.color.setHex(0x22c55e);
        slot.ringMesh.material.emissive.setHex(0x16a34a);
        slot.ringMesh.material.emissiveIntensity = 0.85;
        slot.buttonMesh.material.color.setHex(0x22c55e);
        slot.buttonMesh.material.emissive.setHex(0x15803d);
        slot.buttonMesh.material.emissiveIntensity = 0.7;
      } else if (unlocked) {
        slot.ringMesh.material.color.setHex(0x38bdf8);
        slot.ringMesh.material.emissive.setHex(0x0284c7);
        slot.ringMesh.material.emissiveIntensity = 0.55;
        slot.buttonMesh.material.color.setHex(0x0ea5e9);
        slot.buttonMesh.material.emissive.setHex(0x0369a1);
        slot.buttonMesh.material.emissiveIntensity = 0.45;
      } else {
        slot.ringMesh.material.color.setHex(0xfacc15);
        slot.ringMesh.material.emissive.setHex(0xb45309);
        slot.ringMesh.material.emissiveIntensity = 0.55;
        slot.buttonMesh.material.color.setHex(0xf59e0b);
        slot.buttonMesh.material.emissive.setHex(0x92400e);
        slot.buttonMesh.material.emissiveIntensity = 0.45;
      }

      slot.displayRig.group.scale.setScalar(equipped ? 0.76 : 1.0);

      const ctx = slot.labelCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = equipped
          ? '#064e3b'
          : unlocked
            ? '#0f172a'
            : '#3b1d06';
        ctx.fillRect(0, 0, 256, 80);
        ctx.strokeStyle = equipped
          ? '#34d399'
          : unlocked
            ? '#38bdf8'
            : '#fbbf24';
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, 252, 76);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 23px system-ui, sans-serif';
        ctx.fillText(slot.label, 128, 34);
        ctx.fillStyle = equipped
          ? '#6ee7b7'
          : unlocked
            ? '#7dd3fc'
            : '#fde047';
        ctx.font = 'bold 20px monospace';
        ctx.fillText(
          equipped
            ? 'EQUIPPED ✓'
            : unlocked
              ? 'OWNED • EQUIP'
              : `BUY: ${slot.cost} ROCKS`,
          128,
          63,
        );
      }
      slot.labelTex.needsUpdate = true;
    }
  }

  public update(
    dt: number,
    elapsedSec: number,
    leftHand: { active: boolean; worldPos: THREE.Vector3 },
    rightHand: { active: boolean; worldPos: THREE.Vector3 },
    onToggle: (id: CosmeticId, side: 'left' | 'right') => void,
  ): void {
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      slot.displayRig.update(dt);
      slot.previewMonkeyRig?.update(dt, elapsedSec);
      slot.bounceOffset = Math.max(0, slot.bounceOffset - dt * 3.5);

      const isGlasses = slot.id === 'shades';
      const isCamp = slot.id === 'campingStick';
      const isPurpleMonkey = slot.id === 'purpleMonkey';
      const isTurkeyLeg = slot.id === 'turkeyLeg';
      const baseHover =
        (isGlasses
          ? 0.18
          : isCamp
            ? 0.31
            : isPurpleMonkey
              ? 0.2
              : isTurkeyLeg
                ? 0.16
                : 0.095) +
        Math.sin(elapsedSec * 2.2 + i * 1.1) * 0.014 +
        slot.bounceOffset * 0.04;
      slot.displayRig.group.position.y = baseHover;
      if (!isGlasses) {
        slot.displayRig.group.rotation.y = elapsedSec * 0.65 + i * 0.5;
      }

      slot.buttonMesh.position.y = 0.033 - slot.bounceOffset * 0.015;

      this._tmpPos.set(0, 0.18, 0);
      slot.slotGroup.localToWorld(this._tmpPos);
      slot.worldTouchCenter.copy(this._tmpPos);

      this._tmpPos.set(0, 0.033, 0.22);
      slot.slotGroup.localToWorld(this._tmpPos);
      slot.worldButtonCenter.copy(this._tmpPos);
    }

    const checkHand = (
      side: 'left' | 'right',
      hand: { active: boolean; worldPos: THREE.Vector3 },
    ) => {
      if (!hand.active) {
        this.handCooldown[side] = false;
        return;
      }

      let touchingAny = false;
      for (const slot of this.slots) {
        const distItem = hand.worldPos.distanceTo(slot.worldTouchCenter);
        const distBtn = hand.worldPos.distanceTo(slot.worldButtonCenter);
        if (distItem <= ITEM_TOUCH_RADIUS || distBtn <= BUTTON_TOUCH_RADIUS) {
          touchingAny = true;
          if (!this.handCooldown[side]) {
            this.handCooldown[side] = true;
            slot.bounceOffset = 1.0;
            onToggle(slot.id, side);
          }
          break;
        }
      }

      if (!touchingAny) {
        let nearAny = false;
        for (const slot of this.slots) {
          if (
            hand.worldPos.distanceTo(slot.worldTouchCenter) <=
              ITEM_TOUCH_RADIUS + 0.05 ||
            hand.worldPos.distanceTo(slot.worldButtonCenter) <=
              BUTTON_TOUCH_RADIUS + 0.05
          ) {
            nearAny = true;
            break;
          }
        }
        if (!nearAny) {
          this.handCooldown[side] = false;
        }
      }
    };

    checkHand('left', leftHand);
    checkHand('right', rightHand);
  }

  public raycastHit(origin: THREE.Vector3, dir: THREE.Vector3): CosmeticId | null {
    this._raycaster.set(origin, dir);
    const targets: THREE.Object3D[] = [
      ...this.slots.map((s) => s.hitMesh),
      ...this.slots.map((s) => s.buttonMesh),
      ...this.slots.map((s) => s.padMesh),
      ...this.slots.map((s) => s.labelMesh),
    ];
    const hits = this._raycaster.intersectObjects(targets, false);
    if (hits.length > 0 && hits[0].distance < 12.0) {
      const id = hits[0].object.userData.cosmeticId as CosmeticId | undefined;
      if (id) {
        const slot = this.slots.find((s) => s.id === id);
        if (slot) slot.bounceOffset = 1.0;
        return id;
      }
    }
    return null;
  }

  public dispose(): void {
    this.headerTex.dispose();
    for (const s of this.slots) {
      s.displayRig.dispose();
      s.previewMonkeyRig?.dispose();
      s.previewTurkeyRig?.dispose();
      s.ringMesh.material.dispose();
      s.buttonMesh.material.dispose();
      s.labelTex.dispose();
    }
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
  }
}
