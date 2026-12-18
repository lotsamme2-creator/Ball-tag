import * as THREE from 'three';
import {
  createBodyNameTagTexture,
  createFezMesh,
  getFingerPainterTexture,
} from './fingerPainterAsset';
import { OrientedCollider } from './GoldBundleStatue';

const BUTTON_TOUCH_RADIUS = 0.25;

/**
 * Interactive upright Showcase Stand inside The Shop featuring the
 * Purple Cosmetic Monkey ("moneymoneyGT") wearing:
 * - Fez Cosmetic on his head
 * - Finger Painter badge on the LEFT of his body
 * - "moneymoneyGT" name tag on the RIGHT of his body
 * Touching or clicking the button/monkey equips or unequips it on your hand!
 */
export class PurpleMonkeyShowcase {
  public readonly group = new THREE.Group();
  private readonly colliders: OrientedCollider[] = [];
  private readonly monkeyPivot = new THREE.Group();
  private readonly fezTasselPivot: THREE.Group;
  private readonly leftArmGroup: THREE.Group;
  private readonly rightArmGroup: THREE.Group;

  private readonly buttonMesh: THREE.Mesh<
    THREE.BoxGeometry,
    THREE.MeshStandardMaterial
  >;
  private readonly hitBodyMesh: THREE.Mesh;
  private readonly plinthMesh: THREE.Mesh;
  private readonly headerTex: THREE.CanvasTexture;
  private readonly footerCanvas: HTMLCanvasElement;
  private readonly footerTex: THREE.CanvasTexture;
  private readonly footerMesh: THREE.Mesh;
  private equippedState = false;

  private readonly worldButtonCenter = new THREE.Vector3();
  private readonly handCooldown = { left: false, right: false };
  private readonly _raycaster = new THREE.Raycaster();
  private bounceOffset = 0;

  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];

  constructor(position: THREE.Vector3, yaw: number) {
    this.group.position.copy(position);
    this.group.rotation.y = yaw;

    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x1e1b4b,
      roughness: 0.42,
      metalness: 0.28,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0x581c87,
      emissiveIntensity: 0.45,
      roughness: 0.26,
      metalness: 0.65,
    });
    const purpleFurMat = new THREE.MeshStandardMaterial({
      color: 0x7c3aed,
      roughness: 0.78,
      metalness: 0.04,
    });
    const lavenderChestMat = new THREE.MeshStandardMaterial({
      color: 0xc4b5fd,
      roughness: 0.58,
      metalness: 0.06,
    });
    const purpleHandMat = new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      roughness: 0.42,
      metalness: 0.08,
    });
    const footMat = new THREE.MeshStandardMaterial({
      color: 0x3b0764,
      roughness: 0.45,
      metalness: 0.1,
    });
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    this.sharedMats.push(
      plinthMat,
      trimMat,
      purpleFurMat,
      lavenderChestMat,
      purpleHandMat,
      footMat,
      hitMat,
    );

    // -----------------------------------------------------------------------
    // 1. Plinth & Header Sign
    // -----------------------------------------------------------------------
    const plinthW = 0.78;
    const plinthH = 0.52;
    const plinthD = 0.72;

    const baseGeo = new THREE.BoxGeometry(plinthW + 0.08, 0.08, plinthD + 0.08);
    const baseMesh = new THREE.Mesh(baseGeo, plinthMat);
    baseMesh.position.set(0, 0.04, 0);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    this.group.add(baseMesh);

    const bodyGeo = new THREE.BoxGeometry(plinthW, plinthH - 0.12, plinthD);
    this.plinthMesh = new THREE.Mesh(bodyGeo, plinthMat);
    this.plinthMesh.position.set(0, 0.08 + (plinthH - 0.12) * 0.5, 0);
    this.plinthMesh.castShadow = true;
    this.plinthMesh.receiveShadow = true;
    this.plinthMesh.userData.purpleMonkeyTrigger = true;
    this.group.add(this.plinthMesh);

    const capGeo = new THREE.BoxGeometry(plinthW + 0.06, 0.05, plinthD + 0.06);
    const capMesh = new THREE.Mesh(capGeo, trimMat);
    capMesh.position.set(0, plinthH - 0.02, 0);
    capMesh.castShadow = true;
    this.group.add(capMesh);

    const postGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.92, 10);
    for (const px of [-0.33, 0.33]) {
      const post = new THREE.Mesh(postGeo, plinthMat);
      post.position.set(px, plinthH + 0.46, -0.3);
      this.group.add(post);
    }

    const headerBackGeo = new THREE.BoxGeometry(0.9, 0.24, 0.04);
    const headerBack = new THREE.Mesh(headerBackGeo, plinthMat);
    headerBack.position.set(0, plinthH + 0.98, -0.3);
    this.group.add(headerBack);

    const headerCanvas = document.createElement('canvas');
    headerCanvas.width = 768;
    headerCanvas.height = 192;
    const hctx = headerCanvas.getContext('2d');
    if (hctx) {
      hctx.fillStyle = '#1e1b4b';
      hctx.fillRect(0, 0, 768, 192);
      hctx.strokeStyle = '#c084fc';
      hctx.lineWidth = 10;
      hctx.strokeRect(5, 5, 758, 182);
      hctx.textAlign = 'center';
      hctx.fillStyle = '#f5d0fe';
      hctx.font = 'bold 44px system-ui, sans-serif';
      hctx.fillText('PURPLE COSMETIC MONKEY', 384, 72);
      hctx.fillStyle = '#e9d5ff';
      hctx.font = 'bold 26px monospace';
      hctx.fillText('FEZ HAT • FINGER PAINTER • moneymoneyGT', 384, 124);
      hctx.fillStyle = '#fde047';
      hctx.font = 'bold 24px monospace';
      hctx.fillText('EQUIP ON YOUR BLUE HAND', 384, 165);
    }
    this.headerTex = new THREE.CanvasTexture(headerCanvas);
    this.headerTex.colorSpace = THREE.SRGBColorSpace;
    const headerGeo = new THREE.PlaneGeometry(0.84, 0.2);
    const headerMat = new THREE.MeshBasicMaterial({ map: this.headerTex });
    const headerPlane = new THREE.Mesh(headerGeo, headerMat);
    headerPlane.position.set(0, plinthH + 0.98, -0.276);
    headerPlane.userData.purpleMonkeyTrigger = true;
    this.group.add(headerPlane);

    this.sharedGeos.push(baseGeo, bodyGeo, capGeo, postGeo, headerBackGeo, headerGeo);
    this.sharedMats.push(headerMat);

    // -----------------------------------------------------------------------
    // 2. Upright Articulated Purple Gorilla (+Z faces the front viewer!)
    // -----------------------------------------------------------------------
    this.monkeyPivot.position.set(0, plinthH + 0.01, 0.02);
    this.group.add(this.monkeyPivot);

    const legGeo = new THREE.CapsuleGeometry(0.055, 0.14, 6, 12);
    const legL = new THREE.Mesh(legGeo, purpleFurMat);
    legL.position.set(-0.11, 0.14, 0);
    const legR = new THREE.Mesh(legGeo, purpleFurMat);
    legR.position.set(0.11, 0.14, 0);
    const shoeGeo = new THREE.SphereGeometry(0.058, 12, 10);
    const footL = new THREE.Mesh(shoeGeo, footMat);
    footL.position.set(-0.115, 0.05, 0.02);
    const footR = new THREE.Mesh(shoeGeo, footMat);
    footR.position.set(0.115, 0.05, 0.02);
    this.monkeyPivot.add(legL, legR, footL, footR);

    const torsoGeo = new THREE.CapsuleGeometry(0.148, 0.22, 8, 16);
    const torso = new THREE.Mesh(torsoGeo, purpleFurMat);
    torso.position.set(0, 0.44, 0);
    this.monkeyPivot.add(torso);

    const chestGeo = new THREE.SphereGeometry(0.128, 16, 12);
    const chestPatch = new THREE.Mesh(chestGeo, lavenderChestMat);
    chestPatch.position.set(0, 0.44, 0.082);
    chestPatch.scale.set(1.0, 1.15, 0.55);
    this.monkeyPivot.add(chestPatch);

    // Finger Painter Badge on body TO THE LEFT (-X when facing viewer's +Z)
    const fpTex = getFingerPainterTexture();
    const fpMat = new THREE.MeshStandardMaterial({
      map: fpTex,
      transparent: true,
      alphaTest: 0.26,
      roughness: 0.42,
      metalness: 0.06,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const fpGeo = new THREE.PlaneGeometry(0.115, 0.115);
    const fpBadge = new THREE.Mesh(fpGeo, fpMat);
    fpBadge.position.set(-0.074, 0.485, 0.148);
    fpBadge.rotation.y = -0.26;
    this.monkeyPivot.add(fpBadge);

    // "moneymoneyGT" Name Tag on body TO THE RIGHT (+X when facing viewer's +Z)
    const tagBackGeo = new THREE.BoxGeometry(0.138, 0.05, 0.008);
    const tagBackMat = new THREE.MeshStandardMaterial({
      color: 0x1e1b4b,
      roughness: 0.4,
      metalness: 0.25,
    });
    const tagBack = new THREE.Mesh(tagBackGeo, tagBackMat);
    tagBack.position.set(0.078, 0.482, 0.146);
    tagBack.rotation.y = 0.26;
    this.monkeyPivot.add(tagBack);

    const tagTex = createBodyNameTagTexture('moneymoneyGT');
    const tagFrontGeo = new THREE.PlaneGeometry(0.132, 0.045);
    const tagFrontMat = new THREE.MeshBasicMaterial({
      map: tagTex,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const tagFront = new THREE.Mesh(tagFrontGeo, tagFrontMat);
    tagFront.position.set(0, 0, 0.0046);
    tagBack.add(tagFront);

    // Head + Fez Cosmetic (No Face)
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.74, 0.02);
    const headGeo = new THREE.SphereGeometry(0.134, 22, 16);
    const headMesh = new THREE.Mesh(headGeo, purpleFurMat);
    headPivot.add(headMesh);
    const fez = createFezMesh(0.134);
    headPivot.add(fez.group);
    this.fezTasselPivot = fez.tasselPivot;
    this.monkeyPivot.add(headPivot);

    // Arms + Purple Hands
    const armGeo = new THREE.CylinderGeometry(0.046, 0.04, 0.28, 12);
    const handGeo = new THREE.SphereGeometry(0.07, 14, 12);

    this.leftArmGroup = new THREE.Group();
    this.leftArmGroup.position.set(-0.2, 0.56, 0.01);
    this.leftArmGroup.rotation.set(-0.25, 0, 0.28);
    const lArmMesh = new THREE.Mesh(armGeo, purpleFurMat);
    lArmMesh.position.set(0, -0.14, 0);
    const lHandMesh = new THREE.Mesh(handGeo, purpleHandMat);
    lHandMesh.position.set(0, -0.29, 0.02);
    this.leftArmGroup.add(lArmMesh, lHandMesh);

    this.rightArmGroup = new THREE.Group();
    this.rightArmGroup.position.set(0.2, 0.56, 0.01);
    this.rightArmGroup.rotation.set(-0.55, 0, -0.34);
    const rArmMesh = new THREE.Mesh(armGeo, purpleFurMat);
    rArmMesh.position.set(0, -0.14, 0);
    const rHandMesh = new THREE.Mesh(handGeo, purpleHandMat);
    rHandMesh.position.set(0, -0.29, 0.02);
    this.rightArmGroup.add(rArmMesh, rHandMesh);

    this.monkeyPivot.add(this.leftArmGroup, this.rightArmGroup);

    this.monkeyPivot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.userData.purpleMonkeyTrigger = true;
      }
    });

    const hitGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.85, 12);
    this.hitBodyMesh = new THREE.Mesh(hitGeo, hitMat);
    this.hitBodyMesh.position.set(0, plinthH + 0.45, 0.02);
    this.hitBodyMesh.userData.purpleMonkeyTrigger = true;
    this.group.add(this.hitBodyMesh);

    this.sharedGeos.push(
      legGeo,
      shoeGeo,
      torsoGeo,
      chestGeo,
      fpGeo,
      tagBackGeo,
      tagFrontGeo,
      headGeo,
      armGeo,
      handGeo,
      hitGeo,
    );
    this.sharedMats.push(fpMat, tagBackMat, tagFrontMat);

    // -----------------------------------------------------------------------
    // 3. Front Button ("EQUIP moneymoneyGT")
    // -----------------------------------------------------------------------
    const btnPedGeo = new THREE.BoxGeometry(0.32, 0.08, 0.18);
    const btnPed = new THREE.Mesh(btnPedGeo, plinthMat);
    btnPed.position.set(0, plinthH - 0.04, plinthD * 0.5 + 0.07);
    this.group.add(btnPed);

    const btnGeo = new THREE.BoxGeometry(0.24, 0.045, 0.12);
    const btnMat = new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0x6b21a8,
      emissiveIntensity: 0.7,
      roughness: 0.24,
      metalness: 0.35,
    });
    this.buttonMesh = new THREE.Mesh(btnGeo, btnMat);
    this.buttonMesh.position.set(0, plinthH + 0.015, plinthD * 0.5 + 0.075);
    this.buttonMesh.userData.purpleMonkeyTrigger = true;
    this.group.add(this.buttonMesh);

    this.footerCanvas = document.createElement('canvas');
    this.footerCanvas.width = 512;
    this.footerCanvas.height = 128;
    this.footerTex = new THREE.CanvasTexture(this.footerCanvas);
    this.footerTex.colorSpace = THREE.SRGBColorSpace;
    const footerGeo = new THREE.PlaneGeometry(0.56, 0.14);
    const footerMat = new THREE.MeshBasicMaterial({ map: this.footerTex });
    this.footerMesh = new THREE.Mesh(footerGeo, footerMat);
    this.footerMesh.position.set(0, plinthH - 0.18, plinthD * 0.5 + 0.015);
    this.footerMesh.rotation.x = -0.18;
    this.footerMesh.userData.purpleMonkeyTrigger = true;
    this.group.add(this.footerMesh);
    this.redrawFooter();

    this.sharedGeos.push(btnPedGeo, btnGeo, footerGeo);
    this.sharedMats.push(btnMat, footerMat);

    // -----------------------------------------------------------------------
    // 4. Solid Oriented Box Colliders
    // -----------------------------------------------------------------------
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
    addLocalOBB(0, plinthH * 0.5, 0, plinthW + 0.06, plinthH, plinthD + 0.04);
    addLocalOBB(0, plinthH + 0.44, 0.02, 0.46, 0.85, 0.36);
  }

  private redrawFooter(): void {
    const fctx = this.footerCanvas.getContext('2d');
    if (!fctx) return;
    fctx.fillStyle = '#1e1b4b';
    fctx.fillRect(0, 0, 512, 128);
    fctx.strokeStyle = this.equippedState ? '#4ade80' : '#c084fc';
    fctx.lineWidth = 6;
    fctx.strokeRect(3, 3, 506, 122);
    fctx.textAlign = 'center';
    fctx.fillStyle = '#f5d0fe';
    fctx.font = 'bold 34px system-ui, sans-serif';
    fctx.fillText('moneymoneyGT', 256, 52);
    fctx.fillStyle = this.equippedState ? '#86efac' : '#fde047';
    fctx.font = 'bold 26px monospace';
    fctx.fillText(
      this.equippedState ? 'EQUIPPED ON HAND' : 'EQUIP ON HAND',
      256,
      98,
    );
    this.footerTex.needsUpdate = true;
  }

  public syncState(equipped: boolean): void {
    if (this.equippedState === equipped) return;
    this.equippedState = equipped;
    this.buttonMesh.material.color.setHex(equipped ? 0x22c55e : 0xa855f7);
    this.buttonMesh.material.emissive.setHex(equipped ? 0x166534 : 0x6b21a8);
    this.redrawFooter();
  }

  public getColliders(): OrientedCollider[] {
    return this.colliders;
  }

  public update(
    dt: number,
    elapsedSec: number,
    leftHand: { active: boolean; worldPos: THREE.Vector3 },
    rightHand: { active: boolean; worldPos: THREE.Vector3 },
    onInteract: (side: 'left' | 'right') => void,
  ): void {
    this.bounceOffset = Math.max(0, this.bounceOffset - dt * 3.5);
    this.monkeyPivot.position.y =
      0.53 + Math.sin(elapsedSec * 2.1) * 0.01 + this.bounceOffset * 0.025;
    this.fezTasselPivot.rotation.z = Math.sin(elapsedSec * 2.8) * 0.14;
    this.rightArmGroup.rotation.x = -0.55 + Math.sin(elapsedSec * 3.2) * 0.12;
    this.buttonMesh.position.y = 0.535 - this.bounceOffset * 0.02;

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
          onInteract(side);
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
        this.hitBodyMesh,
        this.plinthMesh,
        this.footerMesh,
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
    this.headerTex.dispose();
    this.footerTex.dispose();
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
    this.monkeyPivot.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !this.sharedGeos.includes(mesh.geometry)) {
        mesh.geometry.dispose();
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material)
          ? mesh.material
          : [mesh.material];
        for (const m of mats) {
          if (!this.sharedMats.includes(m)) m.dispose();
        }
      }
    });
  }
}
