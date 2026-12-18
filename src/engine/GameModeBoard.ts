import * as THREE from 'three';
import { OrientedCollider } from './GoldBundleStatue';

export type GameModeId = 'CASUAL' | 'INFECTION' | 'HUNT' | 'PAINTBRAWL';

const ALL_MODES: Array<{
  id: GameModeId;
  label: string;
  comingSoon: boolean;
  subtitle: string;
}> = [
  {
    id: 'CASUAL',
    label: 'CASUAL',
    comingSoon: false,
    subtitle: 'WALL CLIMB & EXPLORE FOREST',
  },
  {
    id: 'INFECTION',
    label: 'INFECTION',
    comingSoon: false,
    subtitle: 'TAG SMART BOTS (3 ROUNDS)',
  },
  {
    id: 'HUNT',
    label: 'HUNT',
    comingSoon: true,
    subtitle: 'COMING SOON',
  },
  {
    id: 'PAINTBRAWL',
    label: 'PAINTBRAWL',
    comingSoon: true,
    subtitle: 'COMING SOON',
  },
];

const BUTTON_TOUCH_RADIUS = 0.22;

export class GameModeBoard {
  public readonly group = new THREE.Group();
  private readonly colliders: OrientedCollider[] = [];

  private selectedMode: GameModeId = 'CASUAL';
  private activePlayMode: 'CASUAL' | 'INFECTION' | null = null;

  private readonly topCanvas: HTMLCanvasElement;
  private readonly topTex: THREE.CanvasTexture;
  private readonly bottomCanvas: HTMLCanvasElement;
  private readonly bottomTex: THREE.CanvasTexture;

  private readonly modeBtnMeshes: Record<
    GameModeId,
    THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>
  >;
  private readonly prevBtnMesh: THREE.Mesh<
    THREE.BoxGeometry,
    THREE.MeshStandardMaterial
  >;
  private readonly nextBtnMesh: THREE.Mesh<
    THREE.BoxGeometry,
    THREE.MeshStandardMaterial
  >;
  private readonly hitTargets: THREE.Object3D[] = [];

  private readonly worldBtnPositions: Array<{
    key: GameModeId | 'PREV' | 'NEXT';
    pos: THREE.Vector3;
    mesh: THREE.Mesh;
    baseZ: number;
    bounce: number;
  }> = [];

  private readonly handCooldown = { left: false, right: false };
  private readonly _raycaster = new THREE.Raycaster();
  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];
  private readonly extraTextures: THREE.CanvasTexture[] = [];

  constructor(position: THREE.Vector3, yaw: number) {
    this.group.position.copy(position);
    this.group.rotation.y = yaw;

    // Warm dark wood cabinet matching Gorilla Tag "GAME MODES" board
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x4b2a14,
      roughness: 0.78,
      metalness: 0.06,
    });
    const trimWoodMat = new THREE.MeshStandardMaterial({
      color: 0x361d0c,
      roughness: 0.82,
      metalness: 0.05,
    });
    const screenBgMat = new THREE.MeshStandardMaterial({
      color: 0x050505,
      roughness: 0.45,
      metalness: 0.1,
    });
    this.sharedMats.push(woodMat, trimWoodMat, screenBgMat);

    const boardW = 1.66;
    const boardH = 1.92;
    const boardD = 0.16;

    // Wooden Pedestal Base + Main Board Cabinet
    const cabinetGeo = new THREE.BoxGeometry(boardW, boardH, boardD);
    const cabinet = new THREE.Mesh(cabinetGeo, woodMat);
    cabinet.position.set(0, boardH * 0.5, 0);
    cabinet.castShadow = true;
    cabinet.receiveShadow = true;
    this.group.add(cabinet);
    this.sharedGeos.push(cabinetGeo);

    const baseTrimGeo = new THREE.BoxGeometry(boardW + 0.1, 0.14, boardD + 0.08);
    const baseTrim = new THREE.Mesh(baseTrimGeo, trimWoodMat);
    baseTrim.position.set(0, 0.07, 0);
    this.group.add(baseTrim);
    this.sharedGeos.push(baseTrimGeo);

    // Top Screen Canvas ("GAME MODES" + CASUAL / INFECTION / HUNT / PAINTBRAWL)
    this.topCanvas = document.createElement('canvas');
    this.topCanvas.width = 768;
    this.topCanvas.height = 640;
    this.topTex = new THREE.CanvasTexture(this.topCanvas);
    this.topTex.colorSpace = THREE.SRGBColorSpace;
    this.topTex.magFilter = THREE.NearestFilter;

    const topPlaneGeo = new THREE.PlaneGeometry(1.42, 1.18);
    const topMat = new THREE.MeshBasicMaterial({ map: this.topTex });
    const topScreen = new THREE.Mesh(topPlaneGeo, topMat);
    topScreen.position.set(0, 1.24, boardD * 0.5 + 0.008);
    this.group.add(topScreen);
    this.sharedGeos.push(topPlaneGeo);
    this.sharedMats.push(topMat);

    // Bottom Strip Screen ("<--  CURRENT MODE  -->")
    this.bottomCanvas = document.createElement('canvas');
    this.bottomCanvas.width = 768;
    this.bottomCanvas.height = 200;
    this.bottomTex = new THREE.CanvasTexture(this.bottomCanvas);
    this.bottomTex.colorSpace = THREE.SRGBColorSpace;
    this.bottomTex.magFilter = THREE.NearestFilter;

    const botPlaneGeo = new THREE.PlaneGeometry(1.42, 0.36);
    const botMat = new THREE.MeshBasicMaterial({ map: this.bottomTex });
    const botScreen = new THREE.Mesh(botPlaneGeo, botMat);
    botScreen.position.set(0, 0.39, boardD * 0.5 + 0.008);
    this.group.add(botScreen);
    this.sharedGeos.push(botPlaneGeo);
    this.sharedMats.push(botMat);

    // Physical 3D Square Buttons on right side of top screen (Red when selected, Light Grey otherwise)
    const sqBtnGeo = new THREE.BoxGeometry(0.18, 0.17, 0.06);
    const sqHitGeo = new THREE.SphereGeometry(0.16, 8, 8);
    const arrowBtnGeo = new THREE.BoxGeometry(0.24, 0.24, 0.06);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.sharedGeos.push(sqBtnGeo, sqHitGeo, arrowBtnGeo);
    this.sharedMats.push(hitMat);

    const rowYPositions: Record<GameModeId, number> = {
      CASUAL: 1.44,
      INFECTION: 1.23,
      HUNT: 1.02,
      PAINTBRAWL: 0.81,
    };

    const btnZ = boardD * 0.5 + 0.032;
    const btns = {} as Record<
      GameModeId,
      THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>
    >;

    for (const mode of ALL_MODES) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        emissive: 0x1e293b,
        emissiveIntensity: 0.25,
        roughness: 0.35,
        metalness: 0.1,
      });
      this.sharedMats.push(mat);

      const mesh = new THREE.Mesh(sqBtnGeo, mat);
      mesh.position.set(0.49, rowYPositions[mode.id], btnZ);
      mesh.userData.gameModeKey = mode.id;
      this.group.add(mesh);
      this.hitTargets.push(mesh);

      const rowHit = new THREE.Mesh(
        new THREE.BoxGeometry(1.36, 0.19, 0.06),
        hitMat,
      );
      rowHit.position.set(0, rowYPositions[mode.id], btnZ);
      rowHit.userData.gameModeKey = mode.id;
      this.group.add(rowHit);
      this.sharedGeos.push(rowHit.geometry);
      this.hitTargets.push(rowHit);

      btns[mode.id] = mesh;
      this.worldBtnPositions.push({
        key: mode.id,
        pos: new THREE.Vector3(0.49, rowYPositions[mode.id], btnZ),
        mesh,
        baseZ: btnZ,
        bounce: 0,
      });
    }
    this.modeBtnMeshes = btns;

    // Arrow buttons <-- and --> on bottom strip
    const makeArrowButton = (
      key: 'PREV' | 'NEXT',
      x: number,
      arrowText: string,
    ) => {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        emissive: 0x334155,
        emissiveIntensity: 0.2,
        roughness: 0.38,
      });
      this.sharedMats.push(mat);

      const mesh = new THREE.Mesh(arrowBtnGeo, mat);
      mesh.position.set(x, 0.39, btnZ);
      mesh.userData.gameModeKey = key;
      this.group.add(mesh);
      this.hitTargets.push(mesh);

      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#e5e7eb';
        ctx.fillRect(0, 0, 128, 128);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, 122, 122);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 48px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(arrowText, 64, 66);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.extraTextures.push(tex);

      const lblPlane = new THREE.PlaneGeometry(0.21, 0.21);
      const lblMat = new THREE.MeshBasicMaterial({ map: tex });
      this.sharedGeos.push(lblPlane);
      this.sharedMats.push(lblMat);
      const lblMesh = new THREE.Mesh(lblPlane, lblMat);
      lblMesh.position.set(0, 0, 0.032);
      lblMesh.userData.gameModeKey = key;
      mesh.add(lblMesh);

      this.worldBtnPositions.push({
        key,
        pos: new THREE.Vector3(x, 0.39, btnZ),
        mesh,
        baseZ: btnZ,
        bounce: 0,
      });
      return mesh;
    };

    this.prevBtnMesh = makeArrowButton('PREV', -0.49, '<--');
    this.nextBtnMesh = makeArrowButton('NEXT', 0.49, '-->');

    // Compute world coordinates for colliders and hand touch checks
    this.group.updateMatrixWorld(true);
    for (const item of this.worldBtnPositions) {
      this.group.localToWorld(item.pos);
    }

    const bodyCenter = new THREE.Vector3(0, boardH * 0.5, 0);
    this.group.localToWorld(bodyCenter);
    this.colliders.push({
      center: bodyCenter,
      halfExtents: new THREE.Vector3(boardW * 0.5, boardH * 0.5, boardD * 0.5),
      yaw,
      slipPercentage: 0.03,
    });

    this.syncVisualState();
  }

  public getColliders(): OrientedCollider[] {
    return this.colliders;
  }

  public setState(
    selectedMode: GameModeId,
    activePlayMode: 'CASUAL' | 'INFECTION' | null,
  ): void {
    if (
      this.selectedMode !== selectedMode ||
      this.activePlayMode !== activePlayMode
    ) {
      this.selectedMode = selectedMode;
      this.activePlayMode = activePlayMode;
      this.syncVisualState();
    }
  }

  private syncVisualState(): void {
    for (const m of ALL_MODES) {
      const mesh = this.modeBtnMeshes[m.id];
      const isSelected = this.selectedMode === m.id;
      if (isSelected) {
        mesh.material.color.setHex(0xff1e1e);
        mesh.material.emissive.setHex(0xdc2626);
        mesh.material.emissiveIntensity = 0.85;
      } else if (m.comingSoon) {
        mesh.material.color.setHex(0x94a3b8);
        mesh.material.emissive.setHex(0x1e293b);
        mesh.material.emissiveIntensity = 0.15;
      } else {
        mesh.material.color.setHex(0xe5e7eb);
        mesh.material.emissive.setHex(0x334155);
        mesh.material.emissiveIntensity = 0.2;
      }
    }
    this.redrawScreens();
  }

  private redrawScreens(): void {
    const tc = this.topCanvas.getContext('2d');
    if (tc) {
      const W = 768;
      const H = 640;
      tc.fillStyle = '#050505';
      tc.fillRect(0, 0, W, H);
      tc.strokeStyle = '#1f2937';
      tc.lineWidth = 8;
      tc.strokeRect(4, 4, W - 8, H - 8);

      tc.textAlign = 'center';
      tc.fillStyle = '#ffffff';
      tc.font = 'bold 62px monospace';
      tc.fillText('GAME MODES', W * 0.5, 86);

      tc.fillStyle = '#9ca3af';
      tc.font = 'bold 20px monospace';
      tc.fillText(
        'CLICK OR TOUCH A MODE TO PLAY IN FOREST',
        W * 0.5,
        124,
      );

      ALL_MODES.forEach((m, idx) => {
        const rowY = 188 + idx * 108;
        const selected = this.selectedMode === m.id;

        tc.textAlign = 'left';
        tc.fillStyle = m.comingSoon
          ? '#94a3b8'
          : selected
            ? '#fde047'
            : '#f8fafc';
        tc.font = 'bold 46px monospace';
        tc.fillText(m.label, 42, rowY);

        tc.fillStyle = m.comingSoon
          ? '#f59e0b'
          : selected
            ? '#4ade80'
            : '#94a3b8';
        tc.font = 'bold 21px monospace';
        tc.fillText(m.subtitle, 44, rowY + 30);
      });
    }
    this.topTex.needsUpdate = true;

    const bc = this.bottomCanvas.getContext('2d');
    if (bc) {
      const W = 768;
      const H = 200;
      bc.fillStyle = '#050505';
      bc.fillRect(0, 0, W, H);
      bc.strokeStyle = '#1f2937';
      bc.lineWidth = 6;
      bc.strokeRect(3, 3, W - 6, H - 6);

      const meta = ALL_MODES.find((m) => m.id === this.selectedMode);
      bc.textAlign = 'center';
      bc.fillStyle = '#ffffff';
      bc.font = 'bold 34px monospace';
      bc.fillText('CURRENT MODE', W * 0.5, 68);

      bc.fillStyle = meta?.comingSoon
        ? '#fbbf24'
        : this.selectedMode === 'INFECTION'
          ? '#f87171'
          : '#4ade80';
      bc.font = 'bold 42px monospace';
      bc.fillText(
        meta?.comingSoon ? `${this.selectedMode} (SOON)` : this.selectedMode,
        W * 0.5,
        132,
      );

      if (this.activePlayMode) {
        bc.fillStyle = '#38bdf8';
        bc.font = 'bold 20px monospace';
        bc.fillText(`ACTIVE: ${this.activePlayMode} IN FOREST`, W * 0.5, 174);
      }
    }
    this.bottomTex.needsUpdate = true;
  }

  public update(
    dt: number,
    leftHand: { active: boolean; worldPos: THREE.Vector3 },
    rightHand: { active: boolean; worldPos: THREE.Vector3 },
    onPress: (key: GameModeId | 'PREV' | 'NEXT', side: 'left' | 'right') => void,
  ): void {
    for (const item of this.worldBtnPositions) {
      if (item.bounce > 0) {
        item.bounce = Math.max(0, item.bounce - dt * 4.5);
        item.mesh.position.z = item.baseZ - item.bounce * 0.022;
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
      let hitItem: (typeof this.worldBtnPositions)[number] | null = null;
      let minDist = BUTTON_TOUCH_RADIUS;
      for (const item of this.worldBtnPositions) {
        const d = hand.worldPos.distanceTo(item.pos);
        if (d < minDist) {
          minDist = d;
          hitItem = item;
        }
      }
      if (hitItem) {
        if (!this.handCooldown[side]) {
          this.handCooldown[side] = true;
          hitItem.bounce = 1.0;
          onPress(hitItem.key, side);
        }
      } else {
        this.handCooldown[side] = false;
      }
    };

    checkHand('left', leftHand);
    checkHand('right', rightHand);
  }

  public raycastHit(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
  ): GameModeId | 'PREV' | 'NEXT' | null {
    this._raycaster.set(origin, dir);
    const hits = this._raycaster.intersectObjects(this.hitTargets, false);
    if (hits.length > 0 && hits[0].distance < 12.0) {
      const key = hits[0].object.userData.gameModeKey as
        | GameModeId
        | 'PREV'
        | 'NEXT'
        | undefined;
      if (key) {
        const item = this.worldBtnPositions.find((b) => b.key === key);
        if (item) item.bounce = 1.0;
        return key;
      }
    }
    return null;
  }

  public dispose(): void {
    this.topTex.dispose();
    this.bottomTex.dispose();
    for (const t of this.extraTextures) t.dispose();
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
  }
}
