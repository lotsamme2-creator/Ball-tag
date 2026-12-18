import * as THREE from 'three';
import { OrientedCollider } from './GoldBundleStatue';

export type AtmAction = 'buy_rocks_5' | 'buy_rocks_15';

const BUTTON_TOUCH_RADIUS = 0.24;

export class ShopAtmKiosk {
  public readonly group = new THREE.Group();
  private readonly colliders: OrientedCollider[] = [];

  private readonly screenCanvas: HTMLCanvasElement;
  private readonly screenTex: THREE.CanvasTexture;
  private readonly buy5ButtonMesh: THREE.Mesh<
    THREE.BoxGeometry,
    THREE.MeshStandardMaterial
  >;
  private readonly buy15ButtonMesh: THREE.Mesh<
    THREE.BoxGeometry,
    THREE.MeshStandardMaterial
  >;
  private readonly buy5HitMesh: THREE.Mesh;
  private readonly buy15HitMesh: THREE.Mesh;

  private readonly worldBuy5Center = new THREE.Vector3();
  private readonly worldBuy15Center = new THREE.Vector3();
  private readonly handCooldown = { left: false, right: false };
  private readonly _raycaster = new THREE.Raycaster();

  private buy5Bounce = 0;
  private buy15Bounce = 0;
  private money = 25;
  private rocks = 0;
  private bundleUnlocked = false;
  private goldSuitEquipped = false;

  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];
  private readonly extraTextures: THREE.CanvasTexture[] = [];

  constructor(position: THREE.Vector3, yaw: number) {
    this.group.position.copy(position);
    this.group.rotation.y = yaw;

    const cabinetMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.42,
      metalness: 0.35,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.3,
      metalness: 0.45,
    });
    const emeraldTrimMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x047857,
      emissiveIntensity: 0.55,
      roughness: 0.24,
      metalness: 0.55,
    });
    this.sharedMats.push(cabinetMat, trimMat, emeraldTrimMat);

    // Kiosk main cabinet
    const bodyW = 1.32;
    const bodyH = 1.78;
    const bodyD = 0.34;
    const bodyGeo = new THREE.BoxGeometry(bodyW, bodyH, bodyD);
    const body = new THREE.Mesh(bodyGeo, cabinetMat);
    body.position.set(0, bodyH * 0.5, -0.06);
    body.receiveShadow = true;
    this.group.add(body);
    this.sharedGeos.push(bodyGeo);

    // Side glowing currency rails
    const railGeo = new THREE.BoxGeometry(0.05, bodyH + 0.04, 0.06);
    this.sharedGeos.push(railGeo);
    for (const sx of [-bodyW * 0.5, bodyW * 0.5]) {
      const rail = new THREE.Mesh(railGeo, emeraldTrimMat);
      rail.position.set(sx, bodyH * 0.5, bodyD * 0.5 - 0.06);
      this.group.add(rail);
    }

    // Flush console ledge
    const shelfGeo = new THREE.BoxGeometry(bodyW - 0.06, 0.08, 0.15);
    const shelf = new THREE.Mesh(shelfGeo, trimMat);
    shelf.position.set(0, 0.78, bodyD * 0.5 + 0.01);
    this.group.add(shelf);
    this.sharedGeos.push(shelfGeo);

    // Upper display screen ("MONEY ($) -> BUY ROCKS ATM")
    this.screenCanvas = document.createElement('canvas');
    this.screenCanvas.width = 768;
    this.screenCanvas.height = 512;
    this.screenTex = new THREE.CanvasTexture(this.screenCanvas);
    this.screenTex.colorSpace = THREE.SRGBColorSpace;
    const screenGeo = new THREE.PlaneGeometry(1.16, 0.74);
    const screenMat = new THREE.MeshBasicMaterial({ map: this.screenTex });
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.set(0, 1.3, bodyD * 0.5 - 0.056);
    this.group.add(screenMesh);
    this.sharedGeos.push(screenGeo);
    this.sharedMats.push(screenMat);

    // Two paid Rock purchase buttons on console
    const btnGeo = new THREE.BoxGeometry(0.42, 0.05, 0.12);
    const labelGeo = new THREE.PlaneGeometry(0.5, 0.14);
    this.sharedGeos.push(btnGeo, labelGeo);

    // Left button: BUY 5 ROCKS (PAY $5)
    const buy5Mat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x047857,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.35,
    });
    this.buy5ButtonMesh = new THREE.Mesh(btnGeo, buy5Mat);
    this.buy5ButtonMesh.position.set(-0.34, 0.845, bodyD * 0.5 + 0.015);
    this.buy5ButtonMesh.userData.atmAction = 'buy_rocks_5';
    this.group.add(this.buy5ButtonMesh);
    this.sharedMats.push(buy5Mat);

    const buy5Label = this.createButtonLabel(
      'BUY +5 ROCKS',
      '#022c22',
      '#34d399',
      'PAY $5.00',
    );
    const buy5LabelMesh = new THREE.Mesh(
      labelGeo,
      new THREE.MeshBasicMaterial({ map: buy5Label }),
    );
    buy5LabelMesh.position.set(-0.34, 0.64, bodyD * 0.5 - 0.055);
    buy5LabelMesh.userData.atmAction = 'buy_rocks_5';
    this.group.add(buy5LabelMesh);
    this.extraTextures.push(buy5Label);
    this.sharedMats.push(buy5LabelMesh.material as THREE.Material);

    // Right button: BUY 15 ROCKS (PAY $12)
    const buy15Mat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.65,
      roughness: 0.24,
      metalness: 0.4,
    });
    this.buy15ButtonMesh = new THREE.Mesh(btnGeo, buy15Mat);
    this.buy15ButtonMesh.position.set(0.34, 0.845, bodyD * 0.5 + 0.015);
    this.buy15ButtonMesh.userData.atmAction = 'buy_rocks_15';
    this.group.add(this.buy15ButtonMesh);
    this.sharedMats.push(buy15Mat);

    const buy15Label = this.createButtonLabel(
      'BUY +15 ROCKS',
      '#451a03',
      '#facc15',
      'PAY $12.00',
    );
    const buy15LabelMesh = new THREE.Mesh(
      labelGeo,
      new THREE.MeshBasicMaterial({ map: buy15Label }),
    );
    buy15LabelMesh.position.set(0.34, 0.64, bodyD * 0.5 - 0.055);
    buy15LabelMesh.userData.atmAction = 'buy_rocks_15';
    this.group.add(buy15LabelMesh);
    this.extraTextures.push(buy15Label);
    this.sharedMats.push(buy15LabelMesh.material as THREE.Material);

    // Invisible raycast hit spheres tightly wrapping both buttons
    const hitGeo = new THREE.SphereGeometry(0.21, 10, 8);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.buy5HitMesh = new THREE.Mesh(hitGeo, hitMat);
    this.buy5HitMesh.position.copy(this.buy5ButtonMesh.position);
    this.buy5HitMesh.userData.atmAction = 'buy_rocks_5';
    this.group.add(this.buy5HitMesh);

    this.buy15HitMesh = new THREE.Mesh(hitGeo, hitMat);
    this.buy15HitMesh.position.copy(this.buy15ButtonMesh.position);
    this.buy15HitMesh.userData.atmAction = 'buy_rocks_15';
    this.group.add(this.buy15HitMesh);
    this.sharedGeos.push(hitGeo);
    this.sharedMats.push(hitMat);

    // Collider only covers recessed cabinet body
    this.group.updateMatrixWorld(true);
    const bodyCenter = new THREE.Vector3(0, bodyH * 0.5, -0.06);
    this.group.localToWorld(bodyCenter);
    this.colliders.push({
      center: bodyCenter,
      halfExtents: new THREE.Vector3(bodyW * 0.5, bodyH * 0.5, bodyD * 0.5),
      yaw,
      slipPercentage: 0.03,
    });

    this.worldBuy5Center.copy(this.buy5ButtonMesh.position);
    this.group.localToWorld(this.worldBuy5Center);
    this.worldBuy15Center.copy(this.buy15ButtonMesh.position);
    this.group.localToWorld(this.worldBuy15Center);

    this.redrawScreen();
  }

  private createButtonLabel(
    title: string,
    bg: string,
    border: string,
    sub: string,
  ): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 96;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 320, 96);
      ctx.strokeStyle = border;
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, 314, 90);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillText(title, 160, 40);
      ctx.fillStyle = border;
      ctx.font = 'bold 24px monospace';
      ctx.fillText(sub, 160, 74);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public getColliders(): OrientedCollider[] {
    return this.colliders;
  }

  public syncState(
    rocks: number,
    bundleUnlocked: boolean,
    goldSuitEquipped: boolean,
    money = this.money,
  ): void {
    this.rocks = rocks;
    this.money = money;
    this.bundleUnlocked = bundleUnlocked;
    this.goldSuitEquipped = goldSuitEquipped;

    if (money >= 5) {
      this.buy5ButtonMesh.material.color.setHex(0x10b981);
      this.buy5ButtonMesh.material.emissive.setHex(0x047857);
    } else {
      this.buy5ButtonMesh.material.color.setHex(0x475569);
      this.buy5ButtonMesh.material.emissive.setHex(0x1e293b);
    }

    if (money >= 12) {
      this.buy15ButtonMesh.material.color.setHex(0xf59e0b);
      this.buy15ButtonMesh.material.emissive.setHex(0xb45309);
    } else {
      this.buy15ButtonMesh.material.color.setHex(0x475569);
      this.buy15ButtonMesh.material.emissive.setHex(0x1e293b);
    }

    this.redrawScreen();
  }

  private redrawScreen(): void {
    const c = this.screenCanvas.getContext('2d');
    if (!c) return;
    const W = 768;
    const H = 512;

    c.fillStyle = '#06141a';
    c.fillRect(0, 0, W, H);
    c.strokeStyle = '#10b981';
    c.lineWidth = 8;
    c.strokeRect(6, 6, W - 12, H - 12);

    // Header
    c.fillStyle = '#092d2a';
    c.fillRect(14, 14, W - 28, 76);
    c.textAlign = 'center';
    c.fillStyle = '#f8fafc';
    c.font = 'bold 38px system-ui, sans-serif';
    c.fillText('BANK ATM  •  BUY ROCKS WITH MONEY ($)', W / 2, 64);

    // Side-by-side Money ($) & Rocks balances
    c.fillStyle = '#042f2e';
    c.fillRect(36, 114, 336, 152);
    c.strokeStyle = '#34d399';
    c.lineWidth = 4;
    c.strokeRect(36, 114, 336, 152);

    c.fillStyle = '#a7f3d0';
    c.font = 'bold 24px monospace';
    c.fillText('YOUR MONEY ($)', 204, 154);
    c.fillStyle = '#4ade80';
    c.font = 'bold 64px monospace';
    c.fillText(`$${this.money}`, 204, 232);

    c.fillStyle = '#1e1b08';
    c.fillRect(396, 114, 336, 152);
    c.strokeStyle = '#fbbf24';
    c.lineWidth = 4;
    c.strokeRect(396, 114, 336, 152);

    c.fillStyle = '#fde68a';
    c.font = 'bold 24px monospace';
    c.fillText('YOUR ROCKS', 564, 154);
    c.fillStyle = '#fde047';
    c.font = 'bold 64px monospace';
    c.fillText(`${this.rocks}`, 564, 232);

    // Purchase Rates Banner
    c.fillStyle = '#0c1f33';
    c.fillRect(36, 290, W - 72, 134);
    c.strokeStyle = '#38bdf8';
    c.lineWidth = 4;
    c.strokeRect(36, 290, W - 72, 134);

    c.fillStyle = '#ffffff';
    c.font = 'bold 28px system-ui, sans-serif';
    c.fillText('COSMETICS REQUIRE ROCKS — PAY WITH $ HERE!', W / 2, 336);

    c.fillStyle = '#7dd3fc';
    c.font = 'bold 26px monospace';
    c.fillText(
      'LEFT: PAY $5 = +5 ROCKS   |   RIGHT: PAY $12 = +15 ROCKS',
      W / 2,
      390,
    );

    c.fillStyle = '#6ee7b7';
    c.font = 'bold 21px monospace';
    c.fillText(
      this.goldSuitEquipped
        ? 'GOLDEN SUIT: EQUIPPED ✓  •  COLLECT $ IN FOREST OR PVP!'
        : this.bundleUnlocked
          ? 'GOLDEN SUIT: OWNED  •  COLLECT $ IN FOREST OR PVP!'
          : 'EARN MORE $ MONEY IN THE BIG FOREST & LAVA PVP ARENA!',
      W / 2,
      472,
    );

    this.screenTex.needsUpdate = true;
  }

  public update(
    dt: number,
    _elapsedSec: number,
    leftHand: { active: boolean; worldPos: THREE.Vector3 },
    rightHand: { active: boolean; worldPos: THREE.Vector3 },
    onAction: (action: AtmAction, side: 'left' | 'right') => void,
  ): void {
    if (this.buy5Bounce > 0) {
      this.buy5Bounce = Math.max(0, this.buy5Bounce - dt * 3.5);
      this.buy5ButtonMesh.position.y = 0.845 - this.buy5Bounce * 0.02;
    }
    if (this.buy15Bounce > 0) {
      this.buy15Bounce = Math.max(0, this.buy15Bounce - dt * 3.5);
      this.buy15ButtonMesh.position.y = 0.845 - this.buy15Bounce * 0.02;
    }

    const checkHand = (
      side: 'left' | 'right',
      hand: { active: boolean; worldPos: THREE.Vector3 },
    ) => {
      if (!hand.active) {
        this.handCooldown[side] = false;
        return;
      }

      const d5 = hand.worldPos.distanceTo(this.worldBuy5Center);
      const d15 = hand.worldPos.distanceTo(this.worldBuy15Center);

      if (d5 <= BUTTON_TOUCH_RADIUS) {
        if (!this.handCooldown[side]) {
          this.handCooldown[side] = true;
          this.buy5Bounce = 1.0;
          onAction('buy_rocks_5', side);
        }
      } else if (d15 <= BUTTON_TOUCH_RADIUS) {
        if (!this.handCooldown[side]) {
          this.handCooldown[side] = true;
          this.buy15Bounce = 1.0;
          onAction('buy_rocks_15', side);
        }
      } else if (
        d5 > BUTTON_TOUCH_RADIUS + 0.06 &&
        d15 > BUTTON_TOUCH_RADIUS + 0.06
      ) {
        this.handCooldown[side] = false;
      }
    };

    checkHand('left', leftHand);
    checkHand('right', rightHand);
  }

  public raycastHit(origin: THREE.Vector3, dir: THREE.Vector3): AtmAction | null {
    this._raycaster.set(origin, dir);
    const hits = this._raycaster.intersectObjects(
      [
        this.buy5ButtonMesh,
        this.buy15ButtonMesh,
        this.buy5HitMesh,
        this.buy15HitMesh,
      ],
      false,
    );
    if (hits.length > 0 && hits[0].distance < 12.0) {
      const action = hits[0].object.userData.atmAction as AtmAction | undefined;
      if (action === 'buy_rocks_5') {
        this.buy5Bounce = 1.0;
        return 'buy_rocks_5';
      }
      if (action === 'buy_rocks_15') {
        this.buy15Bounce = 1.0;
        return 'buy_rocks_15';
      }
    }
    return null;
  }

  public dispose(): void {
    this.screenTex.dispose();
    for (const t of this.extraTextures) t.dispose();
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
  }
}
