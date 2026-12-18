import * as THREE from 'three';

import { OrientedCollider } from './GoldBundleStatue';

export type ComputerBoxCollider = OrientedCollider;

export type ComputerTab = 'NAME' | 'COLOR' | 'TURN' | 'ROOM' | 'ID' | 'SETTINGS';
export type MirrorSetting = 'ON' | 'ECO' | 'OFF';

export interface ComputerProfile {
  name: string;
  colorR: number; // 0..9
  colorG: number; // 0..9
  colorB: number; // 0..9
  turnDegrees: number; // 30, 45, 60, 90
  showNameplate: boolean;
  smoothMode: boolean;
  shadowsEnabled: boolean;
  mirrorMode: MirrorSetting;
}

export interface ComputerCallbacks {
  onProfileChange: (profile: ComputerProfile) => void;
  onRoomJoin?: (code: string) => void;
  onBannedRoomBlocked?: (attemptedCode: string) => void;
  onKeyPressSound: () => void;
  onHaptic?: (side: 'left' | 'right') => void;
}

interface KeyDef {
  code: string;
  label: string;
  col: number;
  row: number;
  widthCols?: number;
  tintHex?: number;
}

interface PhysicalKey {
  def: KeyDef;
  mesh: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  baseY: number;
  pressAnim: number;
  worldCenter: THREE.Vector3;
}

const STORAGE_KEY = 'gorilla_webxr_computer_profile_v1';

const DEFAULT_PROFILE: ComputerProfile = {
  name: 'GORILLA',
  colorR: 2,
  colorG: 5,
  colorB: 9,
  turnDegrees: 45,
  showNameplate: true,
  smoothMode: false,
  shadowsEnabled: true,
  mirrorMode: 'ON',
};

function sanitizeMirrorSetting(raw: unknown): MirrorSetting {
  return raw === 'ECO' || raw === 'OFF' ? raw : 'ON';
}

function loadSavedProfile(): ComputerProfile {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE };
    const parsed = JSON.parse(raw) as Partial<ComputerProfile>;
    return {
      name:
        typeof parsed.name === 'string' && parsed.name.trim().length > 0
          ? parsed.name.toUpperCase().slice(0, 12)
          : DEFAULT_PROFILE.name,
      colorR:
        typeof parsed.colorR === 'number'
          ? THREE.MathUtils.clamp(Math.round(parsed.colorR), 0, 9)
          : DEFAULT_PROFILE.colorR,
      colorG:
        typeof parsed.colorG === 'number'
          ? THREE.MathUtils.clamp(Math.round(parsed.colorG), 0, 9)
          : DEFAULT_PROFILE.colorG,
      colorB:
        typeof parsed.colorB === 'number'
          ? THREE.MathUtils.clamp(Math.round(parsed.colorB), 0, 9)
          : DEFAULT_PROFILE.colorB,
      turnDegrees:
        typeof parsed.turnDegrees === 'number' &&
        [30, 45, 60, 90].includes(parsed.turnDegrees)
          ? parsed.turnDegrees
          : DEFAULT_PROFILE.turnDegrees,
      showNameplate:
        typeof parsed.showNameplate === 'boolean'
          ? parsed.showNameplate
          : DEFAULT_PROFILE.showNameplate,
      smoothMode:
        typeof parsed.smoothMode === 'boolean'
          ? parsed.smoothMode
          : DEFAULT_PROFILE.smoothMode,
      shadowsEnabled:
        typeof parsed.shadowsEnabled === 'boolean'
          ? parsed.shadowsEnabled
          : DEFAULT_PROFILE.shadowsEnabled,
      mirrorMode: sanitizeMirrorSetting(parsed.mirrorMode),
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

function saveProfile(profile: ComputerProfile): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota / restricted iframe errors
  }
}

export function profileToThreeColor(profile: ComputerProfile): number {
  const r = Math.round((profile.colorR / 9) * 235 + 20);
  const g = Math.round((profile.colorG / 9) * 235 + 20);
  const b = Math.round((profile.colorB / 9) * 235 + 20);
  return (r << 16) | (g << 8) | b;
}

const KEY_LAYOUT: KeyDef[] = [
  // Row 0: Function / Tab strip
  { code: 'TAB_NAME', label: 'NAME', col: 0, row: 0, widthCols: 1.25, tintHex: 0x166534 },
  { code: 'TAB_COLOR', label: 'COLOR', col: 1.32, row: 0, widthCols: 1.32, tintHex: 0x1e40af },
  { code: 'TAB_TURN', label: 'TURN', col: 2.71, row: 0, widthCols: 1.18, tintHex: 0x6b21a8 },
  { code: 'TAB_ROOM', label: 'ROOM', col: 3.96, row: 0, widthCols: 1.18, tintHex: 0x0e7490 },
  { code: 'TAB_ID', label: 'ID', col: 5.21, row: 0, widthCols: 0.92, tintHex: 0x047857 },
  { code: 'TAB_SETTINGS', label: 'SET', col: 6.2, row: 0, widthCols: 1.48, tintHex: 0xb45309 },
  { code: 'UP', label: '▲', col: 7.76, row: 0, widthCols: 1.08, tintHex: 0x334155 },
  { code: 'DOWN', label: '▼', col: 8.92, row: 0, widthCols: 1.08, tintHex: 0x334155 },

  // Row 1: 1-0
  ...['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((k, i) => ({
    code: k,
    label: k,
    col: i,
    row: 1,
  })),

  // Row 2: Q-P
  ...['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'].map((k, i) => ({
    code: k,
    label: k,
    col: i,
    row: 2,
  })),

  // Row 3: A-L + BACK
  ...['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'].map((k, i) => ({
    code: k,
    label: k,
    col: i,
    row: 3,
  })),
  { code: 'BACK', label: 'DEL', col: 9, row: 3, widthCols: 1.15, tintHex: 0x991b1b },

  // Row 4: Z-M + SPACE + ENTER
  ...['Z', 'X', 'C', 'V', 'B', 'N', 'M'].map((k, i) => ({
    code: k,
    label: k,
    col: i,
    row: 4,
  })),
  { code: 'SPACE', label: 'SPC', col: 7, row: 4, widthCols: 1.45, tintHex: 0x334155 },
  { code: 'ENTER', label: 'OK', col: 8.55, row: 4, widthCols: 1.6, tintHex: 0x0f766e },
];

export class GorillaComputer {
  public readonly group = new THREE.Group();
  private readonly callbacks: ComputerCallbacks;
  private profile: ComputerProfile;
  private activeTab: ComputerTab = 'NAME';
  private draftName: string;
  private draftRoomCode = 'PUBLIC';
  private activeRoomCode = 'PUBLIC';
  private playerId = '100000';
  private modRoomUnlocked = false;
  private ownerGranted = false;
  private roomOnlineCount = 1;
  private roomConnected = false;
  private currentZone = 'YOUR ROOM';
  private rocksBalance = 0;
  private moneyBalance = 25;
  private colorChannel: 0 | 1 | 2 = 0; // 0=R, 1=G, 2=B
  private settingsRow: 0 | 1 | 2 = 0; // 0=Smooth Lag Fix, 1=Shadows, 2=Mirrors
  private savedFlashTimer = 0;
  private desktopTypingActive = false;
  private vipUnlocked = false;
  private banned = false;
  private reportVotes = 0;

  private readonly keys: PhysicalKey[] = [];
  private readonly colliders: OrientedCollider[] = [];
  private readonly handPressedKey: { left: string | null; right: string | null } = {
    left: null,
    right: null,
  };

  private readonly screenCanvas: HTMLCanvasElement;
  private readonly screenTex: THREE.CanvasTexture;
  private readonly screenMesh: THREE.Mesh;
  private readonly keyboardGroup = new THREE.Group();

  private readonly _raycaster = new THREE.Raycaster();
  private readonly _tmpPos = new THREE.Vector3();
  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];
  private readonly keyTextures: THREE.CanvasTexture[] = [];

  constructor(
    position: THREE.Vector3,
    yaw: number,
    callbacks: ComputerCallbacks,
  ) {
    this.callbacks = callbacks;
    this.profile = loadSavedProfile();
    this.draftName = this.profile.name;

    this.group.position.copy(position);
    this.group.rotation.y = yaw;

    const deskMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.72,
      metalness: 0.14,
    });
    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0xd6d3d1,
      roughness: 0.52,
      metalness: 0.12,
    });
    const darkBezelMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.42,
      metalness: 0.25,
    });
    this.sharedMats.push(deskMat, chassisMat, darkBezelMat);

    // Desk top (1.18m wide x 0.08m thick x 0.76m deep, top surface at y = 0.50)
    const deskW = 1.18;
    const deskH = 0.08;
    const deskD = 0.76;
    const surfaceY = 0.5;

    const deskTopGeo = new THREE.BoxGeometry(deskW, deskH, deskD);
    const deskTop = new THREE.Mesh(deskTopGeo, deskMat);
    deskTop.position.set(0, surfaceY - deskH * 0.5, 0);
    deskTop.castShadow = false;
    deskTop.receiveShadow = true;
    this.group.add(deskTop);
    this.sharedGeos.push(deskTopGeo);

    const legGeo = new THREE.BoxGeometry(0.08, surfaceY - deskH, 0.08);
    this.sharedGeos.push(legGeo);
    for (const [lx, lz] of [
      [-deskW * 0.43, -deskD * 0.4],
      [deskW * 0.43, -deskD * 0.4],
      [-deskW * 0.43, deskD * 0.4],
      [deskW * 0.43, deskD * 0.4],
    ]) {
      const leg = new THREE.Mesh(legGeo, darkBezelMat);
      leg.position.set(lx, (surfaceY - deskH) * 0.5, lz);
      leg.castShadow = false;
      leg.receiveShadow = true;
      this.group.add(leg);
    }

    // Retro CRT Monitor Housing (recessed back at z = -0.26 so keyboard is completely unobstructed!)
    const monBaseGeo = new THREE.BoxGeometry(0.42, 0.06, 0.30);
    const monBase = new THREE.Mesh(monBaseGeo, chassisMat);
    monBase.position.set(0, surfaceY + 0.03, -0.24);
    this.group.add(monBase);
    this.sharedGeos.push(monBaseGeo);

    const monBodyGeo = new THREE.BoxGeometry(0.76, 0.54, 0.32);
    const monBody = new THREE.Mesh(monBodyGeo, chassisMat);
    monBody.position.set(0, surfaceY + 0.33, -0.25);
    monBody.receiveShadow = true;
    this.group.add(monBody);
    this.sharedGeos.push(monBodyGeo);

    const bezelGeo = new THREE.BoxGeometry(0.68, 0.46, 0.03);
    const bezel = new THREE.Mesh(bezelGeo, darkBezelMat);
    bezel.position.set(0, surfaceY + 0.34, -0.095);
    this.group.add(bezel);
    this.sharedGeos.push(bezelGeo);

    // Monitor Screen (flush front of bezel at z = -0.078, well behind Row 0 keys at z = +0.08!)
    this.screenCanvas = document.createElement('canvas');
    this.screenCanvas.width = 768;
    this.screenCanvas.height = 512;
    this.screenTex = new THREE.CanvasTexture(this.screenCanvas);
    this.screenTex.colorSpace = THREE.SRGBColorSpace;
    const screenGeo = new THREE.PlaneGeometry(0.62, 0.41);
    const screenMat = new THREE.MeshBasicMaterial({ map: this.screenTex });
    this.screenMesh = new THREE.Mesh(screenGeo, screenMat);
    this.screenMesh.position.set(0, surfaceY + 0.34, -0.078);
    this.screenMesh.userData.computerScreen = true;
    this.group.add(this.screenMesh);
    this.sharedGeos.push(screenGeo);
    this.sharedMats.push(screenMat);

    // Angled Keyboard Tray positioned cleanly forward at z = +0.20 (zero monitor overhang!)
    this.keyboardGroup.position.set(0, surfaceY + 0.024, 0.2);
    this.keyboardGroup.rotation.x = 0.16;
    this.group.add(this.keyboardGroup);

    const kbPlateGeo = new THREE.BoxGeometry(0.92, 0.03, 0.34);
    const kbPlate = new THREE.Mesh(kbPlateGeo, darkBezelMat);
    kbPlate.position.set(0, -0.008, 0);
    kbPlate.receiveShadow = true;
    this.keyboardGroup.add(kbPlate);
    this.sharedGeos.push(kbPlateGeo);

    const keyPitchX = 0.084;
    const keyPitchZ = 0.062;
    const originX = -((10 - 1) * keyPitchX) * 0.5;
    const originZ = -((5 - 1) * keyPitchZ) * 0.5;

    for (const def of KEY_LAYOUT) {
      const cols = def.widthCols ?? 1;
      const w = cols * 0.074 + (cols - 1) * 0.008;
      const h = def.row === 0 ? 0.034 : 0.028;
      const d = 0.054;
      const keyGeo = new THREE.BoxGeometry(w, h, d);
      this.sharedGeos.push(keyGeo);

      const tex = this.createKeyCapTexture(
        def.label,
        def.tintHex ?? 0x1f2937,
      );
      this.keyTextures.push(tex);
      const topMat = new THREE.MeshBasicMaterial({ map: tex });
      const sideMat = new THREE.MeshStandardMaterial({
        color: def.tintHex ?? 0x334155,
        roughness: 0.45,
        metalness: 0.18,
      });
      this.sharedMats.push(topMat, sideMat);

      // BoxGeometry face order: +x, -x, +y (top), -y, +z, -z
      const keyMesh = new THREE.Mesh(keyGeo, [
        sideMat,
        sideMat,
        topMat,
        sideMat,
        sideMat,
        sideMat,
      ] as unknown as THREE.Material);
      const centerCol = def.col + (cols - 1) * 0.5;
      const keyBaseY = def.row === 0 ? 0.022 : 0.018;
      keyMesh.position.set(
        originX + centerCol * keyPitchX,
        keyBaseY,
        originZ + def.row * keyPitchZ,
      );
      keyMesh.userData.computerKeyCode = def.code;
      this.keyboardGroup.add(keyMesh);

      this.keys.push({
        def,
        mesh: keyMesh as unknown as THREE.Mesh<
          THREE.BoxGeometry,
          THREE.MeshStandardMaterial
        >,
        baseY: keyBaseY,
        pressAnim: 0,
        worldCenter: new THREE.Vector3(),
      });
    }

    // Recessed solid OBB colliders so hands never get pushed away from Row 0 or keycaps!
    this.group.updateMatrixWorld(true);
    for (const key of this.keys) {
      this._tmpPos.copy(key.mesh.position);
      this.keyboardGroup.localToWorld(this._tmpPos);
      key.worldCenter.copy(this._tmpPos);
    }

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
    addLocalOBB(0, 0.215, 0, deskW, 0.43, deskD);
    addLocalOBB(0, surfaceY + 0.31, -0.27, 0.74, 0.58, 0.28);

    this.redrawScreen();
  }

  private createKeyCapTexture(
    label: string,
    bgHex: number,
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = `#${bgHex.toString(16).padStart(6, '0')}`;
      ctx.fillRect(0, 0, 128, 96);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, 122, 90);
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font =
        label.length > 2
          ? 'bold 28px monospace'
          : 'bold 42px monospace';
      ctx.fillText(label, 64, 50);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public getProfile(): ComputerProfile {
    return { ...this.profile };
  }

  public applySavedProfile(saved: Partial<ComputerProfile>): void {
    this.profile = {
      name:
        typeof saved.name === 'string' && saved.name.trim().length > 0
          ? saved.name.toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim().slice(0, 12) || 'GORILLA'
          : this.profile.name,
      colorR:
        typeof saved.colorR === 'number'
          ? THREE.MathUtils.clamp(Math.round(saved.colorR), 0, 9)
          : this.profile.colorR,
      colorG:
        typeof saved.colorG === 'number'
          ? THREE.MathUtils.clamp(Math.round(saved.colorG), 0, 9)
          : this.profile.colorG,
      colorB:
        typeof saved.colorB === 'number'
          ? THREE.MathUtils.clamp(Math.round(saved.colorB), 0, 9)
          : this.profile.colorB,
      turnDegrees:
        typeof saved.turnDegrees === 'number' && [30, 45, 60, 90].includes(saved.turnDegrees)
          ? saved.turnDegrees
          : this.profile.turnDegrees,
      showNameplate:
        typeof saved.showNameplate === 'boolean'
          ? saved.showNameplate
          : this.profile.showNameplate,
      smoothMode:
        typeof saved.smoothMode === 'boolean'
          ? saved.smoothMode
          : this.profile.smoothMode,
      shadowsEnabled:
        typeof saved.shadowsEnabled === 'boolean'
          ? saved.shadowsEnabled
          : this.profile.shadowsEnabled,
      mirrorMode:
        saved.mirrorMode !== undefined
          ? sanitizeMirrorSetting(saved.mirrorMode)
          : this.profile.mirrorMode,
    };
    this.draftName = this.profile.name;
    saveProfile(this.profile);
    this.redrawScreen();
  }

  public getColliders(): OrientedCollider[] {
    return this.colliders;
  }

  public setVipUnlocked(vip: boolean): void {
    if (this.vipUnlocked !== vip) {
      this.vipUnlocked = vip;
      this.redrawScreen();
    }
  }

  public getPlayerId(): string {
    return this.playerId;
  }

  public setModRoomAccess(
    playerId: string,
    unlocked: boolean,
    ownerGranted = this.ownerGranted,
  ): void {
    const clean =
      playerId.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || '100000';
    if (
      this.playerId !== clean ||
      this.modRoomUnlocked !== unlocked ||
      this.ownerGranted !== ownerGranted
    ) {
      this.playerId = clean;
      this.modRoomUnlocked = unlocked;
      this.ownerGranted = ownerGranted;
      this.redrawScreen();
    }
  }

  public setBanStatus(banned: boolean, reportVotes: number): void {
    if (this.banned !== banned || this.reportVotes !== reportVotes) {
      this.banned = banned;
      this.reportVotes = reportVotes;
      this.redrawScreen();
    }
  }

  public setRoomStatus(status: {
    roomCode: string;
    onlineCount: number;
    connected: boolean;
    zone: string;
    rocks: number;
    money?: number;
  }): void {
    const nextMoney = status.money ?? this.moneyBalance;
    const changed =
      this.activeRoomCode !== status.roomCode ||
      this.roomOnlineCount !== status.onlineCount ||
      this.roomConnected !== status.connected ||
      this.currentZone !== status.zone ||
      this.rocksBalance !== status.rocks ||
      this.moneyBalance !== nextMoney;
    this.activeRoomCode = status.roomCode;
    this.roomOnlineCount = status.onlineCount;
    this.roomConnected = status.connected;
    this.currentZone = status.zone;
    this.rocksBalance = status.rocks;
    this.moneyBalance = nextMoney;
    if (changed) {
      this.redrawScreen();
    }
  }

  public isDesktopTypingActive(): boolean {
    return this.desktopTypingActive;
  }

  public setDesktopTypingActive(active: boolean): void {
    if (this.desktopTypingActive !== active) {
      this.desktopTypingActive = active;
      this.redrawScreen();
    }
  }

  public triggerKeyCode(code: string, side?: 'left' | 'right'): void {
    const upper = code.toUpperCase();
    const keyObj = this.keys.find((k) => k.def.code === upper);
    if (keyObj) {
      keyObj.pressAnim = 1.0;
    }

    this.callbacks.onKeyPressSound();
    if (side && this.callbacks.onHaptic) {
      this.callbacks.onHaptic(side);
    }

    if (upper === 'TAB_NAME') {
      this.activeTab = 'NAME';
      this.redrawScreen();
      return;
    }
    if (upper === 'TAB_COLOR') {
      this.activeTab = 'COLOR';
      this.redrawScreen();
      return;
    }
    if (upper === 'TAB_TURN') {
      this.activeTab = 'TURN';
      this.redrawScreen();
      return;
    }
    if (upper === 'TAB_ROOM') {
      this.activeTab = 'ROOM';
      this.draftRoomCode = this.activeRoomCode;
      this.redrawScreen();
      return;
    }
    if (upper === 'TAB_ID') {
      this.activeTab = 'ID';
      this.redrawScreen();
      return;
    }
    if (upper === 'TAB_SETTINGS') {
      this.activeTab = 'SETTINGS';
      this.redrawScreen();
      return;
    }

    if (this.activeTab === 'NAME') {
      if (upper === 'BACK') {
        this.draftName = this.draftName.slice(0, -1);
      } else if (upper === 'SPACE') {
        if (this.draftName.length < 12 && this.draftName.length > 0) {
          this.draftName += ' ';
        }
      } else if (upper === 'ENTER') {
        const clean = this.draftName.trim() || 'GORILLA';
        this.draftName = clean;
        this.profile = { ...this.profile, name: clean };
        saveProfile(this.profile);
        this.savedFlashTimer = 1.2;
        this.callbacks.onProfileChange(this.getProfile());
      } else if (upper === 'UP') {
        this.profile = {
          ...this.profile,
          showNameplate: !this.profile.showNameplate,
        };
        saveProfile(this.profile);
        this.callbacks.onProfileChange(this.getProfile());
      } else if (/^[A-Z0-9]$/.test(upper)) {
        if (this.draftName.length < 12) {
          this.draftName += upper;
          // Auto-apply live so mirror updates immediately as you type!
          const liveName = this.draftName.trim() || 'GORILLA';
          this.profile = { ...this.profile, name: liveName };
          saveProfile(this.profile);
          this.callbacks.onProfileChange(this.getProfile());
        }
      }
      // Also update profile immediately on Backspace
      if (upper === 'BACK') {
        const liveName = this.draftName.trim() || 'GORILLA';
        this.profile = { ...this.profile, name: liveName };
        saveProfile(this.profile);
        this.callbacks.onProfileChange(this.getProfile());
      }
    } else if (this.activeTab === 'COLOR') {
      if (upper === 'UP') {
        this.colorChannel = ((this.colorChannel + 2) % 3) as 0 | 1 | 2;
      } else if (upper === 'DOWN' || upper === 'ENTER') {
        this.colorChannel = ((this.colorChannel + 1) % 3) as 0 | 1 | 2;
      } else if (/^[0-9]$/.test(upper)) {
        const val = Number(upper);
        const next = { ...this.profile };
        if (this.colorChannel === 0) next.colorR = val;
        else if (this.colorChannel === 1) next.colorG = val;
        else next.colorB = val;
        this.profile = next;
        saveProfile(this.profile);
        this.savedFlashTimer = 0.8;
        this.callbacks.onProfileChange(this.getProfile());
      }
    } else if (this.activeTab === 'TURN') {
      const angles = [30, 45, 60, 90];
      if (upper === 'UP' || upper === 'DOWN' || upper === 'ENTER') {
        const idx = angles.indexOf(this.profile.turnDegrees);
        const step = upper === 'UP' ? -1 : 1;
        const nextAngle =
          angles[(idx + step + angles.length) % angles.length];
        this.profile = { ...this.profile, turnDegrees: nextAngle };
        saveProfile(this.profile);
        this.savedFlashTimer = 0.8;
        this.callbacks.onProfileChange(this.getProfile());
      } else if (upper === '1') {
        this.profile = { ...this.profile, turnDegrees: 30 };
        saveProfile(this.profile);
        this.callbacks.onProfileChange(this.getProfile());
      } else if (upper === '2') {
        this.profile = { ...this.profile, turnDegrees: 45 };
        saveProfile(this.profile);
        this.callbacks.onProfileChange(this.getProfile());
      } else if (upper === '3') {
        this.profile = { ...this.profile, turnDegrees: 60 };
        saveProfile(this.profile);
        this.callbacks.onProfileChange(this.getProfile());
      } else if (upper === '4') {
        this.profile = { ...this.profile, turnDegrees: 90 };
        saveProfile(this.profile);
        this.callbacks.onProfileChange(this.getProfile());
      }
    } else if (this.activeTab === 'ROOM') {
      const presets = ['PUBLIC', 'PVP', 'SHOP', 'TAG1'];
      const isPub = (c: string) => presets.includes(c) || c.startsWith('PUB');
      if (upper === 'BACK') {
        this.draftRoomCode = this.draftRoomCode.slice(0, -1);
      } else if (upper === 'SPACE') {
        if (this.banned) {
          this.callbacks.onBannedRoomBlocked?.('PUBLIC');
        } else {
          this.draftRoomCode = 'PUBLIC';
          this.activeRoomCode = 'PUBLIC';
          this.savedFlashTimer = 1.0;
          this.callbacks.onRoomJoin?.('PUBLIC');
        }
      } else if (upper === 'ENTER') {
        const clean =
          this.draftRoomCode.replace(/[^A-Z0-9]/g, '').slice(0, 10) ||
          'PUBLIC';
        if (this.banned && isPub(clean)) {
          this.callbacks.onBannedRoomBlocked?.(clean);
        } else {
          this.draftRoomCode = clean;
          this.activeRoomCode = clean;
          this.savedFlashTimer = 1.2;
          this.callbacks.onRoomJoin?.(clean);
        }
      } else if (upper === 'UP' || upper === 'DOWN') {
        const idx = Math.max(0, presets.indexOf(this.draftRoomCode));
        const step = upper === 'UP' ? -1 : 1;
        this.draftRoomCode =
          presets[(idx + step + presets.length) % presets.length];
      } else if (/^[A-Z0-9]$/.test(upper)) {
        if (this.draftRoomCode.length < 10) {
          this.draftRoomCode += upper;
        }
      }
    } else if (this.activeTab === 'SETTINGS') {
      const toggleSmooth = (forceValue?: boolean) => {
        const nextSmooth =
          forceValue !== undefined ? forceValue : !this.profile.smoothMode;
        this.profile = {
          ...this.profile,
          smoothMode: nextSmooth,
          shadowsEnabled: nextSmooth ? false : true,
          mirrorMode: nextSmooth ? 'ECO' : 'ON',
        };
        saveProfile(this.profile);
        this.savedFlashTimer = 1.1;
        this.callbacks.onProfileChange(this.getProfile());
      };
      const toggleShadows = () => {
        const nextShadows = !this.profile.shadowsEnabled;
        this.profile = {
          ...this.profile,
          shadowsEnabled: nextShadows,
          smoothMode: nextShadows ? false : this.profile.smoothMode,
        };
        saveProfile(this.profile);
        this.savedFlashTimer = 0.8;
        this.callbacks.onProfileChange(this.getProfile());
      };
      const cycleMirror = () => {
        const order: MirrorSetting[] = ['ON', 'ECO', 'OFF'];
        const nextMirror =
          order[(order.indexOf(this.profile.mirrorMode) + 1) % order.length];
        this.profile = {
          ...this.profile,
          mirrorMode: nextMirror,
        };
        saveProfile(this.profile);
        this.savedFlashTimer = 0.8;
        this.callbacks.onProfileChange(this.getProfile());
      };

      if (upper === 'UP') {
        this.settingsRow = ((this.settingsRow + 2) % 3) as 0 | 1 | 2;
      } else if (upper === 'DOWN') {
        this.settingsRow = ((this.settingsRow + 1) % 3) as 0 | 1 | 2;
      } else if (upper === '1' || upper === 'SPACE') {
        this.settingsRow = 0;
        toggleSmooth();
      } else if (upper === '2') {
        this.settingsRow = 1;
        toggleShadows();
      } else if (upper === '3') {
        this.settingsRow = 2;
        cycleMirror();
      } else if (upper === 'ENTER') {
        if (this.settingsRow === 0) toggleSmooth();
        else if (this.settingsRow === 1) toggleShadows();
        else cycleMirror();
      }
    }

    this.redrawScreen();
  }

  public handleDesktopKeyboardEvent(e: KeyboardEvent): boolean {
    if (!this.desktopTypingActive) return false;
    if (e.code === 'Escape') {
      this.setDesktopTypingActive(false);
      return true;
    }
    if (e.code === 'Backspace') {
      e.preventDefault();
      this.triggerKeyCode('BACK');
      return true;
    }
    if (e.code === 'Enter') {
      e.preventDefault();
      this.triggerKeyCode('ENTER');
      return true;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      this.triggerKeyCode('SPACE');
      return true;
    }
    if (e.code === 'ArrowUp') {
      e.preventDefault();
      this.triggerKeyCode('UP');
      return true;
    }
    if (e.code === 'ArrowDown') {
      e.preventDefault();
      this.triggerKeyCode('DOWN');
      return true;
    }
    if (e.code === 'Tab') {
      e.preventDefault();
      const next =
        this.activeTab === 'NAME'
          ? 'TAB_COLOR'
          : this.activeTab === 'COLOR'
            ? 'TAB_TURN'
            : this.activeTab === 'TURN'
              ? 'TAB_ROOM'
              : this.activeTab === 'ROOM'
                ? 'TAB_ID'
                : this.activeTab === 'ID'
                  ? 'TAB_SETTINGS'
                  : 'TAB_NAME';
      this.triggerKeyCode(next);
      return true;
    }
    if (/^[a-zA-Z0-9]$/.test(e.key)) {
      e.preventDefault();
      this.triggerKeyCode(e.key.toUpperCase());
      return true;
    }
    return true;
  }

  public raycastClick(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    side?: 'left' | 'right',
  ): { hitScreen: boolean; hitKey: string | null } {
    this._raycaster.set(origin, dir);
    const targets: THREE.Object3D[] = [
      this.screenMesh,
      ...this.keys.map((k) => k.mesh),
    ];
    const hits = this._raycaster.intersectObjects(targets, false);
    if (hits.length === 0 || hits[0].distance > 12.0) {
      return { hitScreen: false, hitKey: null };
    }
    const obj = hits[0].object;
    if (obj.userData.computerScreen) {
      const uv = hits[0].uv;
      if (uv) {
        const xPx = uv.x * 768;
        const yPx = (1 - uv.y) * 512;
        if (yPx >= 14 && yPx <= 82) {
          if (xPx >= 158 && xPx <= 254) {
            this.triggerKeyCode('TAB_NAME', side);
            return { hitScreen: false, hitKey: 'TAB_NAME' };
          }
          if (xPx >= 256 && xPx <= 352) {
            this.triggerKeyCode('TAB_COLOR', side);
            return { hitScreen: false, hitKey: 'TAB_COLOR' };
          }
          if (xPx >= 354 && xPx <= 450) {
            this.triggerKeyCode('TAB_TURN', side);
            return { hitScreen: false, hitKey: 'TAB_TURN' };
          }
          if (xPx >= 452 && xPx <= 548) {
            this.triggerKeyCode('TAB_ROOM', side);
            return { hitScreen: false, hitKey: 'TAB_ROOM' };
          }
          if (xPx >= 550 && xPx <= 616) {
            this.triggerKeyCode('TAB_ID', side);
            return { hitScreen: false, hitKey: 'TAB_ID' };
          }
          if (xPx >= 618 && xPx <= 748) {
            this.triggerKeyCode('TAB_SETTINGS', side);
            return { hitScreen: false, hitKey: 'TAB_SETTINGS' };
          }
        }
        if (this.activeTab === 'SETTINGS' && xPx >= 30 && xPx <= 738) {
          if (yPx >= 152 && yPx <= 212) {
            this.triggerKeyCode('1', side);
            return { hitScreen: false, hitKey: '1' };
          }
          if (yPx >= 218 && yPx <= 278) {
            this.triggerKeyCode('2', side);
            return { hitScreen: false, hitKey: '2' };
          }
          if (yPx >= 284 && yPx <= 344) {
            this.triggerKeyCode('3', side);
            return { hitScreen: false, hitKey: '3' };
          }
          if (yPx >= 354 && yPx <= 426) {
            this.triggerKeyCode('1', side);
            return { hitScreen: false, hitKey: '1' };
          }
        }
      }
      return { hitScreen: true, hitKey: null };
    }
    const keyCode = obj.userData.computerKeyCode as string | undefined;
    if (keyCode) {
      this.triggerKeyCode(keyCode, side);
      return { hitScreen: false, hitKey: keyCode };
    }
    return { hitScreen: false, hitKey: null };
  }

  public update(
    dt: number,
    leftHand: { active: boolean; worldPos: THREE.Vector3 },
    rightHand: { active: boolean; worldPos: THREE.Vector3 },
  ): void {
    let dirtyScreen = false;
    if (this.savedFlashTimer > 0) {
      this.savedFlashTimer = Math.max(0, this.savedFlashTimer - dt);
      if (this.savedFlashTimer === 0) dirtyScreen = true;
    }
    if (dirtyScreen) {
      this.redrawScreen();
    }

    // Animate only keys with active bounce animation
    for (const key of this.keys) {
      if (key.pressAnim > 0) {
        key.pressAnim = Math.max(0, key.pressAnim - dt * 5.5);
        key.mesh.position.y = key.baseY - key.pressAnim * 0.012;
      }
    }

    // Physical hand proximity typing (tap 3D keys with VR or Desktop hand)
    const checkHand = (
      side: 'left' | 'right',
      hand: { active: boolean; worldPos: THREE.Vector3 },
    ) => {
      if (!hand.active) {
        this.handPressedKey[side] = null;
        return;
      }

      let closestKey: PhysicalKey | null = null;
      let closestDist = 0.135;
      for (const key of this.keys) {
        const d = hand.worldPos.distanceTo(key.worldCenter);
        if (d < closestDist) {
          closestDist = d;
          closestKey = key;
        }
      }

      if (closestKey) {
        if (this.handPressedKey[side] !== closestKey.def.code) {
          this.handPressedKey[side] = closestKey.def.code;
          this.triggerKeyCode(closestKey.def.code, side);
        }
      } else {
        this.handPressedKey[side] = null;
      }
    };

    checkHand('left', leftHand);
    checkHand('right', rightHand);
  }

  private redrawScreen(): void {
    const c = this.screenCanvas.getContext('2d');
    if (!c) return;
    const W = 768;
    const H = 512;

    c.fillStyle = '#041208';
    c.fillRect(0, 0, W, H);

    // Subtle CRT scanlines
    c.fillStyle = 'rgba(34, 255, 102, 0.04)';
    for (let y = 0; y < H; y += 6) {
      c.fillRect(0, y, W, 2);
    }

    c.strokeStyle = '#22ff66';
    c.lineWidth = 6;
    c.strokeRect(8, 8, W - 16, H - 16);

    // Header bar
    c.fillStyle = '#0a2e16';
    c.fillRect(14, 14, W - 28, 66);
    c.font = 'bold 20px monospace';
    c.textAlign = 'left';
    c.fillStyle = '#4ade80';
    c.fillText('GORILLA OS', 22, 54);

    // Tabs indicator
    const tabs: ComputerTab[] = ['NAME', 'COLOR', 'TURN', 'ROOM', 'ID', 'SETTINGS'];
    let tabX = 160;
    for (const t of tabs) {
      const active = t === this.activeTab;
      const tw = t === 'ID' ? 58 : t === 'SETTINGS' ? 122 : 90;
      c.fillStyle = active ? '#22ff66' : '#062010';
      c.fillRect(tabX, 24, tw, 44);
      c.strokeStyle = '#22ff66';
      c.lineWidth = 2;
      c.strokeRect(tabX, 24, tw, 44);
      c.fillStyle = active ? '#021a0a' : '#22ff66';
      c.font = t === 'SETTINGS' ? 'bold 18px monospace' : 'bold 19px monospace';
      c.textAlign = 'center';
      c.fillText(t, tabX + tw * 0.5, 52);
      tabX += tw + 8;
    }

    c.textAlign = 'left';

    if (this.activeTab === 'NAME') {
      c.fillStyle = '#86efac';
      c.font = 'bold 28px monospace';
      c.fillText('TYPE YOUR GORILLA NAME:', 36, 136);

      // Input box
      c.fillStyle = '#022c14';
      c.fillRect(36, 162, W - 72, 86);
      c.strokeStyle = '#4ade80';
      c.lineWidth = 4;
      c.strokeRect(36, 162, W - 72, 86);

      c.fillStyle = '#fef08a';
      c.font = 'bold 52px monospace';
      c.fillText(`${this.draftName}_`, 58, 224);

      c.fillStyle = '#cbd5e1';
      c.font = '24px monospace';
      c.fillText(`CURRENT NAME: ${this.profile.name}`, 36, 300);
      c.fillText(
        `NAME TAG ABOVE HEAD (▲ TOGGLE): ${this.profile.showNameplate ? 'ON' : 'OFF'}`,
        36,
        340,
      );
      c.fillStyle = '#4ade80';
      c.font = '22px monospace';
      c.fillText(
        this.desktopTypingActive
          ? 'KEYBOARD ACTIVE: TYPE NOW • ESC TO EXIT'
          : 'TAP KEYS WITH HAND OR CLICK KEYS / SCREEN',
        36,
        408,
      );
    } else if (this.activeTab === 'COLOR') {
      c.fillStyle = '#86efac';
      c.font = 'bold 28px monospace';
      c.fillText('FUR COLOR (0-9 KEYS / ▲▼ CHANNEL):', 36, 136);

      const channels = [
        { label: 'RED', val: this.profile.colorR, color: '#f87171' },
        { label: 'GREEN', val: this.profile.colorG, color: '#4ade80' },
        { label: 'BLUE', val: this.profile.colorB, color: '#60a5fa' },
      ];
      channels.forEach((ch, idx) => {
        const y = 172 + idx * 72;
        const selected = idx === this.colorChannel;
        c.fillStyle = selected ? '#0d3b1e' : '#03170b';
        c.fillRect(36, y, 470, 56);
        c.strokeStyle = selected ? '#fde047' : '#22ff66';
        c.lineWidth = selected ? 4 : 2;
        c.strokeRect(36, y, 470, 56);

        c.fillStyle = ch.color;
        c.font = 'bold 30px monospace';
        c.fillText(`${selected ? '>' : ' '} ${ch.label}: ${ch.val}/9`, 54, y + 39);
      });

      // Live Color Swatch
      const hex = `#${profileToThreeColor(this.profile).toString(16).padStart(6, '0')}`;
      c.fillStyle = hex;
      c.fillRect(540, 174, 180, 198);
      c.strokeStyle = '#f8fafc';
      c.lineWidth = 4;
      c.strokeRect(540, 174, 180, 198);
    } else if (this.activeTab === 'TURN') {
      c.fillStyle = '#86efac';
      c.font = 'bold 28px monospace';
      c.fillText('VR SNAP TURN ANGLE (▲▼ OR 1-4):', 36, 136);

      const opts = [
        { key: '1', deg: 30 },
        { key: '2', deg: 45 },
        { key: '3', deg: 60 },
        { key: '4', deg: 90 },
      ];
      opts.forEach((o, i) => {
        const y = 172 + i * 56;
        const active = this.profile.turnDegrees === o.deg;
        c.fillStyle = active ? '#22ff66' : '#03170b';
        c.fillRect(36, y, W - 72, 46);
        c.strokeStyle = '#22ff66';
        c.lineWidth = 2;
        c.strokeRect(36, y, W - 72, 46);
        c.fillStyle = active ? '#021a0a' : '#86efac';
        c.font = 'bold 26px monospace';
        c.fillText(
          `[${o.key}] SNAP TURN ${o.deg}° ${active ? '◀ ACTIVE' : ''}`,
          56,
          y + 32,
        );
      });
    } else if (this.activeTab === 'ID') {
      c.fillStyle = this.ownerGranted ? '#fde047' : '#4ade80';
      c.font = 'bold 26px monospace';
      c.fillText('YOUR PLAYER ID (TELL OWNER FOR MOD):', 36, 132);

      c.fillStyle = this.ownerGranted ? '#160b04' : '#022c14';
      c.fillRect(36, 154, W - 72, 90);
      c.strokeStyle = this.ownerGranted
        ? '#fde047'
        : this.modRoomUnlocked
          ? '#4ade80'
          : '#38bdf8';
      c.lineWidth = 4;
      c.strokeRect(36, 154, W - 72, 90);

      c.fillStyle = '#fde047';
      c.font = 'bold 54px monospace';
      c.fillText(`ID: ${this.playerId}`, 56, 218);

      c.fillStyle = this.ownerGranted
        ? '#fde047'
        : this.modRoomUnlocked
          ? '#4ade80'
          : '#fbbf24';
      c.font = 'bold 24px monospace';
      c.fillText(
        this.ownerGranted
          ? 'OWNER ACCESS: VERIFIED (OWNER VENT UNLOCKED ✓)'
          : this.modRoomUnlocked
            ? 'MOD STATUS: GRANTED BY OWNER ✓ (OWNER VENT LOCKED)'
            : 'MOD STATUS: LOCKED (TELL OWNER YOUR ID)',
        36,
        292,
      );

      c.fillStyle = '#e2e8f0';
      c.font = '21px monospace';
      c.fillText(
        this.ownerGranted
          ? 'ONLY OWNER ID 119356 CAN OPEN THE OWNER VENT ON WEST WALL!'
          : `TO GET MOD: TELL YOUR ID (${this.playerId}) TO THE OWNER.`,
        36,
        344,
      );
      c.fillStyle = '#86efac';
      c.font = '21px monospace';
      c.fillText(
        'OWNER VENT: YOUR ROOM WEST WALL • MOD ROOM: NEXT TO PVP ARENA',
        36,
        388,
      );
    } else if (this.activeTab === 'SETTINGS') {
      c.fillStyle = '#fde047';
      c.font = 'bold 27px monospace';
      c.fillText('SETTINGS  •  FIX LAG & SMOOTH FPS:', 36, 128);

      const rows = [
        {
          key: '1',
          label: 'FIX LAG (SMOOTH MODE)',
          val: this.profile.smoothMode ? 'SMOOTH ON ✓' : 'OFF (HIGH)',
          on: this.profile.smoothMode,
        },
        {
          key: '2',
          label: 'DYNAMIC SHADOWS',
          val: this.profile.shadowsEnabled && !this.profile.smoothMode ? 'ON' : 'OFF (FAST)',
          on: !this.profile.shadowsEnabled || this.profile.smoothMode,
        },
        {
          key: '3',
          label: 'MIRRORS QUALITY',
          val:
            this.profile.mirrorMode === 'ECO'
              ? 'SHARP (512P)'
              : this.profile.mirrorMode === 'OFF'
                ? 'OFF (MAX FPS)'
                : 'HD (1024P)',
          on: this.profile.mirrorMode !== 'ON',
        },
      ];

      rows.forEach((r, idx) => {
        const y = 152 + idx * 66;
        const selected = this.settingsRow === idx;
        c.fillStyle = r.on ? '#063b1e' : '#03170b';
        c.fillRect(36, y, W - 72, 56);
        c.strokeStyle = selected ? '#fde047' : r.on ? '#4ade80' : '#22ff66';
        c.lineWidth = selected ? 4 : 2;
        c.strokeRect(36, y, W - 72, 56);

        c.textAlign = 'left';
        c.fillStyle = '#f8fafc';
        c.font = 'bold 24px monospace';
        c.fillText(`${selected ? '>' : ' '} [${r.key}] ${r.label}`, 52, y + 36);

        c.textAlign = 'right';
        c.fillStyle = r.on ? '#4ade80' : '#94a3b8';
        c.font = 'bold 24px monospace';
        c.fillText(r.val, W - 54, y + 36);
      });

      // Prominent one-tap FIX LAG SMOOTH banner button
      c.fillStyle = this.profile.smoothMode ? '#16a34a' : '#d97706';
      c.fillRect(36, 358, W - 72, 62);
      c.strokeStyle = '#fde047';
      c.lineWidth = 4;
      c.strokeRect(36, 358, W - 72, 62);
      c.textAlign = 'center';
      c.fillStyle = '#021a0a';
      c.font = 'bold 27px monospace';
      c.fillText(
        this.profile.smoothMode
          ? 'SMOOTH MODE ACTIVE ✓  (CLICK OR PRESS 1)'
          : 'CLICK HERE OR PRESS 1: FIX LAG SMOOTH!',
        W * 0.5,
        398,
      );
      c.textAlign = 'left';
    } else {
      c.fillStyle = this.banned ? '#f87171' : '#38bdf8';
      c.font = 'bold 28px monospace';
      c.fillText(
        this.banned
          ? `BANNED (${this.reportVotes}/10 VOTES) — PUB LOCKED!`
          : 'ENTER ROOM CODE (PRESS OK TO JOIN):',
        36,
        136,
      );

      c.fillStyle = this.banned ? '#2a080a' : '#031e2c';
      c.fillRect(36, 160, W - 72, 82);
      c.strokeStyle = this.banned ? '#ef4444' : '#38bdf8';
      c.lineWidth = 4;
      c.strokeRect(36, 160, W - 72, 82);

      c.fillStyle = this.banned ? '#fca5a5' : '#fde047';
      c.font = 'bold 50px monospace';
      c.fillText(`${this.draftRoomCode}_`, 58, 218);

      c.fillStyle = this.banned
        ? '#f87171'
        : this.roomConnected
          ? '#4ade80'
          : '#fbbf24';
      c.font = 'bold 24px monospace';
      c.fillText(
        this.banned
          ? `STATUS: BANNED • CANNOT JOIN PUB OR EQUIP COSMETICS`
          : `ROOM: ${this.activeRoomCode}  •  PLAYERS: ${this.roomOnlineCount} (${this.roomConnected ? 'LIVE' : 'OFFLINE'})`,
        36,
        290,
      );

      c.fillStyle = '#e2e8f0';
      c.font = '21px monospace';
      c.fillText(
        `ZONE: ${this.currentZone}  |  $${this.moneyBalance}  |  ${this.rocksBalance} ROCKS`,
        36,
        332,
      );

      c.fillStyle = this.banned ? '#fca5a5' : '#86efac';
      c.font = '21px monospace';
      c.fillText('▲▼ CYCLE CODES (PUBLIC / PVP / SHOP / TAG1)', 36, 384);
      c.fillText(
        this.banned
          ? 'PUBLIC LOBBIES DISABLED WHILE BANNED (10+ REPORTS)'
          : 'OK = JOIN ENTERED CODE   •   SPC = JOIN PUBLIC',
        36,
        418,
      );
    }

    if (this.savedFlashTimer > 0) {
      c.fillStyle = '#fde047';
      c.font = 'bold 24px monospace';
      c.textAlign = 'right';
      c.fillText('SAVED / JOINED ✓', W - 36, H - 30);
    } else {
      c.fillStyle = this.banned ? '#f87171' : this.vipUnlocked ? '#fde047' : '#94a3b8';
      c.font = this.vipUnlocked || this.banned ? 'bold 20px monospace' : '19px monospace';
      c.textAlign = 'left';
      const statusTag = this.banned ? '[BANNED] ' : this.vipUnlocked ? '[VIP] ' : '';
      c.fillText(
        `${statusTag}${this.profile.name} • $${this.moneyBalance} • ${this.rocksBalance} ROCKS`,
        36,
        H - 30,
      );
      c.textAlign = 'right';
      c.fillStyle = '#38bdf8';
      c.fillText(`ROOM: ${this.activeRoomCode} (${this.currentZone})`, W - 36, H - 30);
    }

    this.screenTex.needsUpdate = true;
  }

  public dispose(): void {
    this.screenTex.dispose();
    for (const t of this.keyTextures) t.dispose();
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
  }
}
