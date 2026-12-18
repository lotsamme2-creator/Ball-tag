import * as THREE from 'three';
import {
  CosmeticState,
  CosmeticsRig,
  createCosmeticsRig,
} from '../engine/cosmetics';
import { createFlameHammerRig, FlameHammerRig } from '../engine/FlameHammer';
import { createModStickRig, ModStickRig } from '../engine/ModStick';
import {
  CampingStickRig,
  createCampingStickRig,
} from '../engine/CampingRoastGear';
import {
  createPurpleMonkeyHandRig,
  PurpleMonkeyHandRig,
} from '../engine/PurpleMonkeyHandRig';
import {
  createTurkeyLegHandRig,
  TurkeyLegHandRig,
} from '../engine/TurkeyLegHandRig';
import {
  createRevolverHandRig,
  RevolverHandRig,
  RevolverParticleManager,
} from '../engine/RevolverHandRig';
import {
  createModBadgeRig,
  createRainbowFaceTextRig,
  ModBadgeRig,
  OverheadRankMode,
  RainbowFaceTextRig,
} from '../engine/ModTextEffect';

export interface RoomDirectoryEntry {
  code: string;
  players: number;
  isPublic: boolean;
  sampleNames: string[];
  zones: string[];
}

export type NetCosmeticState = CosmeticState & {
  flameHammer?: boolean;
  modStick?: boolean;
};

export interface NetPlayerState {
  id: string;
  name: string;
  colorHex: number;
  vip: boolean;
  mod?: boolean;
  owner?: boolean;
  faceRainbowText?: boolean;
  reportVotes?: number;
  banned?: boolean;
  cosmetics: NetCosmeticState;
  zone: string;
  pvpTags: number;
  rocks: number;
  headPos: [number, number, number];
  headQuat: [number, number, number, number];
  leftPos: [number, number, number];
  leftActive: boolean;
  rightPos: [number, number, number];
  rightActive: boolean;
}

export interface LocalJoinPayload {
  code: string;
  playerId: string;
  name: string;
  colorHex: number;
  vip: boolean;
  cosmetics: NetCosmeticState;
  rocks: number;
  zone: string;
}

export interface RemoteAvatar {
  id: string;
  group: THREE.Group;
  headMesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
  leftHand: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
  rightHand: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
  cosmeticsRig: CosmeticsRig;
  flameHammerRig: FlameHammerRig;
  modStickRig: ModStickRig;
  campingStickRig: CampingStickRig;
  purpleMonkeyHandRig: PurpleMonkeyHandRig;
  turkeyLegHandRig: TurkeyLegHandRig;
  revolverHandRig: RevolverHandRig;
  modBadgeRig: ModBadgeRig;
  rainbowFaceRig: RainbowFaceTextRig;
  nameplateSprite: THREE.Sprite;
  nameplateCanvas: HTMLCanvasElement;
  nameplateTex: THREE.CanvasTexture;
  targetHeadPos: THREE.Vector3;
  targetHeadQuat: THREE.Quaternion;
  targetLeftPos: THREE.Vector3;
  targetRightPos: THREE.Vector3;
  leftActive: boolean;
  rightActive: boolean;
  state: NetPlayerState;
}

export interface MultiplayerCallbacks {
  onRoomChange: (
    roomCode: string,
    selfId: string | null,
    players: NetPlayerState[],
    connected: boolean,
  ) => void;
  onPvpTagged: (
    attackerId: string,
    attackerName: string,
    targetId: string,
    targetName: string,
    impulse: [number, number, number],
    flamed: boolean,
    impactPos?: THREE.Vector3,
  ) => void;
  onModKicked?: (
    kickerName: string,
    impulse: [number, number, number],
  ) => void;
  onModKickNotice?: (kickerName: string, targetName: string) => void;
  onModAccessChange?: (granted: boolean) => void;
  onOwnerAccessChange?: (granted: boolean) => void;
  onFaceRainbowChange?: (granted: boolean) => void;
  onModerationStateChange?: (banned: boolean, reportVotes: number, showAlert?: boolean) => void;
  onBanRoomBlocked?: (requestedCode: string, reportVotes: number) => void;
  onReportFeedback?: (message: string) => void;
  onReportNotice?: (
    targetId: string,
    targetName: string,
    reporterName: string,
    reportVotes: number,
    banned: boolean,
  ) => void;
  onRoomsDirectoryChange?: (totalOnline: number, rooms: RoomDirectoryEntry[]) => void;
  onRemoteRevolverShoot?: (muzzlePos: THREE.Vector3, dir: THREE.Vector3) => void;
}

export class MultiplayerClient {
  private readonly scene: THREE.Scene;
  private readonly callbacks: MultiplayerCallbacks;
  private ws: WebSocket | null = null;
  private disposed = false;
  private connected = false;
  private reconnectTimer = 0;
  private pingTimer = 0;

  private selfId: string | null = null;
  private desiredCode = 'PUBLIC';
  private activeRoomCode = 'PUBLIC';
  private lastJoinPayload: LocalJoinPayload;

  private readonly players = new Map<string, NetPlayerState>();
  private readonly avatars = new Map<string, RemoteAvatar>();
  private roomDirectory: RoomDirectoryEntry[] = [];
  private totalOnlineCount = 1;
  private readonly remoteGunParticles: RevolverParticleManager;
  private readonly mutedIds = new Set<string>();
  private readonly hiddenIds = new Set<string>();
  private readonly reportedIds = new Set<string>();
  private readonly sharedHeadGeo = new THREE.SphereGeometry(0.14, 24, 18);
  private readonly sharedHandGeo = new THREE.SphereGeometry(0.08, 18, 14);
  private readonly _tmpImpulse = new THREE.Vector3();
  private readonly _segAb = new THREE.Vector3();
  private readonly _segAp = new THREE.Vector3();
  private readonly _closestPt = new THREE.Vector3();
  private readonly _pokeRay = new THREE.Ray();
  private readonly _remoteShotOrigin = new THREE.Vector3();
  private readonly _remoteShotDir = new THREE.Vector3();
  private readonly _remoteSpinSparklePos = new THREE.Vector3();

  private lastPoseSentMs = 0;
  private localHitCooldown = new Map<string, number>();
  private kickedOut = false;

  constructor(
    scene: THREE.Scene,
    initialJoin: LocalJoinPayload,
    callbacks: MultiplayerCallbacks,
  ) {
    this.scene = scene;
    this.lastJoinPayload = { ...initialJoin };
    this.desiredCode = initialJoin.code || 'PUBLIC';
    this.callbacks = callbacks;
    this.remoteGunParticles = new RevolverParticleManager(scene);
    this.connect();
  }

  private connect(): void {
    if (this.disposed) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.addEventListener('open', () => {
        if (this.disposed) {
          ws.close();
          return;
        }
        this.connected = true;
        this.send({
          type: 'join',
          ...this.lastJoinPayload,
          code: this.desiredCode,
        });
        this.send({ type: 'rooms:request' });
        if (this.pingTimer) window.clearInterval(this.pingTimer);
        this.pingTimer = window.setInterval(() => {
          this.send({ type: 'ping' });
        }, 18000);
      });

      ws.addEventListener('message', (ev) => {
        if (this.disposed) return;
        this.handleMessage(String(ev.data));
      });

      ws.addEventListener('close', (ev) => {
        this.connected = false;
        this.selfId = null;
        if (this.pingTimer) {
          window.clearInterval(this.pingTimer);
          this.pingTimer = 0;
        }
        this.clearRemoteAvatars();
        this.players.clear();
        this.emitRoomState();
        if (ev.code === 4001) {
          this.kickedOut = true;
        }
        if (!this.disposed && !this.kickedOut) {
          this.scheduleReconnect();
        }
      });

      ws.addEventListener('error', () => {
        // Error handler prevents noisy unhandled errors; close will schedule reconnect
      });
    } catch {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.kickedOut || this.reconnectTimer) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = 0;
      this.connect();
    }, 1400);
  }

  public rejoinAfterKick(code = 'PUBLIC'): void {
    if (this.disposed) return;
    this.kickedOut = false;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = 0;
    }
    this.desiredCode = code;
    this.connect();
  }

  private send(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private handleMessage(raw: string): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = msg.type;

    if (type === 'room:init') {
      this.selfId = typeof msg.selfId === 'string' ? msg.selfId : null;
      this.activeRoomCode = typeof msg.code === 'string' ? msg.code : this.desiredCode;
      this.clearRemoteAvatars();
      this.players.clear();
      const list = Array.isArray(msg.players) ? (msg.players as NetPlayerState[]) : [];
      for (const p of list) {
        this.players.set(p.id, p);
        if (p.id !== this.selfId) {
          this.ensureAvatar(p);
        }
      }
      if (typeof msg.modGranted === 'boolean') {
        if (this.selfId && this.players.has(this.selfId)) {
          this.players.get(this.selfId)!.mod = msg.modGranted;
        }
        this.callbacks.onModAccessChange?.(msg.modGranted);
      }
      if (typeof msg.ownerGranted === 'boolean') {
        if (this.selfId && this.players.has(this.selfId)) {
          this.players.get(this.selfId)!.owner = msg.ownerGranted;
        }
        this.callbacks.onOwnerAccessChange?.(msg.ownerGranted);
      }
      if (typeof msg.faceRainbowGranted === 'boolean') {
        if (this.selfId && this.players.has(this.selfId)) {
          this.players.get(this.selfId)!.faceRainbowText = msg.faceRainbowGranted;
        }
        this.callbacks.onFaceRainbowChange?.(msg.faceRainbowGranted);
      }
      if (typeof msg.banned === 'boolean') {
        const votes = typeof msg.reportVotes === 'number' ? msg.reportVotes : 0;
        if (this.selfId && this.players.has(this.selfId)) {
          this.players.get(this.selfId)!.banned = msg.banned;
          this.players.get(this.selfId)!.reportVotes = votes;
        }
        this.callbacks.onModerationStateChange?.(msg.banned, votes, false);
      }
      this.emitRoomState();
      return;
    }

    if (type === 'player:joined') {
      const p = msg.player as NetPlayerState | undefined;
      if (!p || typeof p.id !== 'string') return;
      this.players.set(p.id, p);
      if (p.id !== this.selfId) {
        this.ensureAvatar(p);
      }
      this.emitRoomState();
      return;
    }

    if (type === 'player:left') {
      const id = typeof msg.id === 'string' ? msg.id : '';
      if (!id) return;
      this.players.delete(id);
      this.removeAvatar(id);
      this.emitRoomState();
      return;
    }

    if (type === 'player:pose') {
      const id = typeof msg.id === 'string' ? msg.id : '';
      if (!id || id === this.selfId) return;
      const existing = this.players.get(id);
      const avatar = this.avatars.get(id);
      if (!existing || !avatar) return;

      const hp = msg.headPos as [number, number, number];
      const hq = msg.headQuat as [number, number, number, number];
      const lp = msg.leftPos as [number, number, number];
      const rp = msg.rightPos as [number, number, number];
      const prevZone = existing.zone;
      const nextZone = typeof msg.zone === 'string' ? msg.zone : existing.zone;

      existing.headPos = hp;
      existing.headQuat = hq;
      existing.leftPos = lp;
      existing.leftActive = !!msg.leftActive;
      existing.rightPos = rp;
      existing.rightActive = !!msg.rightActive;
      existing.zone = nextZone;

      avatar.targetHeadPos.set(hp[0], hp[1], hp[2]);
      avatar.targetHeadQuat.set(hq[0], hq[1], hq[2], hq[3]);
      avatar.targetLeftPos.set(lp[0], lp[1], lp[2]);
      avatar.leftActive = existing.leftActive;
      avatar.targetRightPos.set(rp[0], rp[1], rp[2]);
      avatar.rightActive = existing.rightActive;

      if (prevZone !== nextZone) {
        this.emitRoomState();
      }
      return;
    }

    if (type === 'player:updated') {
      const id = typeof msg.id === 'string' ? msg.id : '';
      const existing = this.players.get(id);
      if (!existing) return;
      if (typeof msg.name === 'string') existing.name = msg.name;
      if (typeof msg.colorHex === 'number') existing.colorHex = msg.colorHex;
      if (typeof msg.vip === 'boolean') existing.vip = msg.vip;
      if (typeof msg.mod === 'boolean') existing.mod = msg.mod;
      if (typeof msg.owner === 'boolean') existing.owner = msg.owner;
      if (typeof msg.faceRainbowText === 'boolean') {
        existing.faceRainbowText = msg.faceRainbowText;
      }
      if (typeof msg.reportVotes === 'number') existing.reportVotes = msg.reportVotes;
      if (typeof msg.banned === 'boolean') existing.banned = msg.banned;
      if (msg.cosmetics && typeof msg.cosmetics === 'object') {
        existing.cosmetics = msg.cosmetics as CosmeticState;
      }
      if (typeof msg.zone === 'string') existing.zone = msg.zone;
      if (typeof msg.pvpTags === 'number') existing.pvpTags = msg.pvpTags;
      if (typeof msg.rocks === 'number') existing.rocks = msg.rocks;

      const avatar = this.avatars.get(id);
      if (avatar) {
        this.applyAvatarAppearance(avatar, existing);
      }
      this.emitRoomState();
      return;
    }

    if (type === 'pvp:tagged') {
      const attackerId = typeof msg.attackerId === 'string' ? msg.attackerId : '';
      const attackerName = typeof msg.attackerName === 'string' ? msg.attackerName : 'GORILLA';
      const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
      const targetName = typeof msg.targetName === 'string' ? msg.targetName : 'GORILLA';
      const impulse = Array.isArray(msg.impulse)
        ? (msg.impulse as [number, number, number])
        : ([0, 3.2, 3.2] as [number, number, number]);
      const flamed = !!msg.flamed;

      const attacker = this.players.get(attackerId);
      if (attacker && typeof msg.attackerTags === 'number') {
        attacker.pvpTags = msg.attackerTags;
      }
      const targetAvatar = this.avatars.get(targetId);
      this.callbacks.onPvpTagged(
        attackerId,
        attackerName,
        targetId,
        targetName,
        impulse,
        flamed,
        targetAvatar?.headMesh.position,
      );
      this.emitRoomState();
      return;
    }

    if (type === 'mod:kicked') {
      this.kickedOut = true;
      if (this.reconnectTimer) {
        window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = 0;
      }
      this.clearRemoteAvatars();
      this.players.clear();
      this.emitRoomState();
      const kickerName = typeof msg.kickerName === 'string' ? msg.kickerName : 'MOD';
      const impulse = Array.isArray(msg.impulse)
        ? (msg.impulse as [number, number, number])
        : ([0, 7.5, 10.5] as [number, number, number]);
      this.callbacks.onModKicked?.(kickerName, impulse);
      return;
    }

    if (type === 'mod:kick_notice') {
      const kickerName = typeof msg.kickerName === 'string' ? msg.kickerName : 'MOD';
      const targetName = typeof msg.targetName === 'string' ? msg.targetName : 'PLAYER';
      this.callbacks.onModKickNotice?.(kickerName, targetName);
      return;
    }

    if (type === 'mod:access_updated') {
      const granted = !!msg.modGranted;
      if (this.selfId && this.players.has(this.selfId)) {
        this.players.get(this.selfId)!.mod = granted;
      }
      this.callbacks.onModAccessChange?.(granted);
      this.emitRoomState();
      return;
    }

    if (type === 'leaderboard:report_feedback') {
      const message = typeof msg.message === 'string' ? msg.message : 'Report failed.';
      this.callbacks.onReportFeedback?.(message);
      return;
    }

    if (type === 'leaderboard:report_notice') {
      const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
      const targetName = typeof msg.targetName === 'string' ? msg.targetName : 'PLAYER';
      const reporterName = typeof msg.reporterName === 'string' ? msg.reporterName : 'PLAYER';
      const reportVotes = typeof msg.reportVotes === 'number' ? msg.reportVotes : 0;
      const banned = !!msg.banned;
      const target = this.players.get(targetId);
      if (target) {
        target.reportVotes = reportVotes;
        target.banned = banned;
        const avatar = this.avatars.get(targetId);
        if (avatar) this.applyAvatarAppearance(avatar, target);
      }
      this.emitRoomState();
      this.callbacks.onReportNotice?.(targetId, targetName, reporterName, reportVotes, banned);
      return;
    }

    if (type === 'moderation:banned') {
      const reportVotes = typeof msg.reportVotes === 'number' ? msg.reportVotes : 10;
      if (this.selfId && this.players.has(this.selfId)) {
        const self = this.players.get(this.selfId)!;
        self.banned = true;
        self.reportVotes = reportVotes;
      }
      this.callbacks.onModerationStateChange?.(true, reportVotes, true);
      this.emitRoomState();
      return;
    }

    if (type === 'moderation:ban_blocked') {
      const requestedCode = typeof msg.requestedCode === 'string' ? msg.requestedCode : 'PUBLIC';
      const reportVotes = typeof msg.reportVotes === 'number' ? msg.reportVotes : 10;
      this.callbacks.onBanRoomBlocked?.(requestedCode, reportVotes);
      return;
    }

    if (type === 'rooms:list') {
      const list = Array.isArray(msg.rooms) ? (msg.rooms as RoomDirectoryEntry[]) : [];
      this.roomDirectory = list;
      this.totalOnlineCount =
        typeof msg.totalOnline === 'number' ? Math.max(1, msg.totalOnline) : Math.max(1, this.players.size);
      this.callbacks.onRoomsDirectoryChange?.(this.totalOnlineCount, list);
      return;
    }

    if (type === 'revolver:shoot') {
      const id = typeof msg.id === 'string' ? msg.id : '';
      const avatar = this.avatars.get(id);
      if (avatar && !this.hiddenIds.has(id)) {
        avatar.revolverHandRig.triggerShoot();
        const mp = Array.isArray(msg.muzzlePos) ? (msg.muzzlePos as number[]) : [0, 0.5, 0];
        const dr = Array.isArray(msg.dir) ? (msg.dir as number[]) : [0, 0, -1];
        this._remoteShotOrigin.set(Number(mp[0]) || 0, Number(mp[1]) || 0.5, Number(mp[2]) || 0);
        this._remoteShotDir.set(Number(dr[0]) || 0, Number(dr[1]) || 0, Number(dr[2]) || -1);
        this.remoteGunParticles.triggerShotBurst(this._remoteShotOrigin, this._remoteShotDir);
        if (!this.mutedIds.has(id)) {
          this.callbacks.onRemoteRevolverShoot?.(this._remoteShotOrigin, this._remoteShotDir);
        }
      }
      return;
    }

    if (type === 'revolver:spin') {
      const id = typeof msg.id === 'string' ? msg.id : '';
      const avatar = this.avatars.get(id);
      if (avatar && !this.hiddenIds.has(id)) {
        avatar.revolverHandRig.triggerSpin();
      }
    }
  }

  private ensureAvatar(player: NetPlayerState): RemoteAvatar {
    const existing = this.avatars.get(player.id);
    if (existing) {
      this.applyAvatarAppearance(existing, player);
      return existing;
    }

    const group = new THREE.Group();

    const headMat = new THREE.MeshStandardMaterial({
      color: player.colorHex,
      roughness: 0.45,
      metalness: 0.05,
    });
    const headMesh = new THREE.Mesh(this.sharedHeadGeo, headMat);
    headMesh.castShadow = true;
    headMesh.position.set(...player.headPos);

    const cosmeticsRig = createCosmeticsRig(0.14);
    headMesh.add(cosmeticsRig.group);
    const rainbowFaceRig = createRainbowFaceTextRig(0.14);
    headMesh.add(rainbowFaceRig.group);
    group.add(headMesh);

    const makeHandMat = () =>
      new THREE.MeshStandardMaterial({
        color: player.colorHex,
        roughness: 0.38,
        metalness: 0.05,
      });

    const leftHand = new THREE.Mesh(this.sharedHandGeo, makeHandMat());
    leftHand.castShadow = true;
    leftHand.position.set(...player.leftPos);
    leftHand.visible = player.leftActive;
    group.add(leftHand);

    const rightHand = new THREE.Mesh(this.sharedHandGeo, makeHandMat());
    rightHand.castShadow = true;
    rightHand.position.set(...player.rightPos);
    rightHand.visible = player.rightActive;
    const flameHammerRig = createFlameHammerRig();
    rightHand.add(flameHammerRig.group);
    const modStickRig = createModStickRig();
    rightHand.add(modStickRig.group);
    const campingStickRig = createCampingStickRig();
    campingStickRig.setMarshmallowState('raw', 0);
    rightHand.add(campingStickRig.group);
    const purpleMonkeyHandRig = createPurpleMonkeyHandRig(1.0);
    rightHand.add(purpleMonkeyHandRig.group);
    const turkeyLegHandRig = createTurkeyLegHandRig(1.0);
    rightHand.add(turkeyLegHandRig.group);
    const revolverHandRig = createRevolverHandRig(1.0);
    rightHand.add(revolverHandRig.group);
    group.add(rightHand);

    const nameplateCanvas = document.createElement('canvas');
    nameplateCanvas.width = 512;
    nameplateCanvas.height = 128;
    const nameplateTex = new THREE.CanvasTexture(nameplateCanvas);
    nameplateTex.colorSpace = THREE.SRGBColorSpace;
    const nameplateSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: nameplateTex,
        transparent: true,
        depthTest: true,
      }),
    );
    nameplateSprite.position.set(
      player.headPos[0],
      player.headPos[1] + 0.44,
      player.headPos[2],
    );
    group.add(nameplateSprite);

    const initialRank: OverheadRankMode =
      player.owner && player.mod
        ? 'OWNER_MOD'
        : player.owner
          ? 'OWNER'
          : player.mod
            ? 'MOD'
            : 'NONE';
    const modBadgeRig = createModBadgeRig(initialRank);
    modBadgeRig.setPositionAboveHead(
      player.headPos[0],
      player.headPos[1],
      player.headPos[2],
      0,
    );
    group.add(modBadgeRig.sprite);

    this.scene.add(group);

    const avatar: RemoteAvatar = {
      id: player.id,
      group,
      headMesh,
      leftHand,
      rightHand,
      cosmeticsRig,
      flameHammerRig,
      modStickRig,
      campingStickRig,
      purpleMonkeyHandRig,
      turkeyLegHandRig,
      revolverHandRig,
      modBadgeRig,
      rainbowFaceRig,
      nameplateSprite,
      nameplateCanvas,
      nameplateTex,
      targetHeadPos: new THREE.Vector3(...player.headPos),
      targetHeadQuat: new THREE.Quaternion(...player.headQuat),
      targetLeftPos: new THREE.Vector3(...player.leftPos),
      targetRightPos: new THREE.Vector3(...player.rightPos),
      leftActive: player.leftActive,
      rightActive: player.rightActive,
      state: player,
    };

    this.applyAvatarAppearance(avatar, player);
    this.avatars.set(player.id, avatar);
    return avatar;
  }

  private applyAvatarAppearance(avatar: RemoteAvatar, player: NetPlayerState): void {
    avatar.state = player;
    avatar.cosmeticsRig.setVisible(player.cosmetics);
    avatar.flameHammerRig.setVisible(!!player.cosmetics.flameHammer);
    avatar.modStickRig.setVisible(!!player.cosmetics.modStick);
    avatar.campingStickRig.setVisible(
      !!player.cosmetics.campingStick &&
        !player.cosmetics.flameHammer &&
        !player.cosmetics.modStick,
    );
    avatar.purpleMonkeyHandRig.setVisible(
      !!player.cosmetics.purpleMonkey &&
        !player.cosmetics.flameHammer &&
        !player.cosmetics.modStick &&
        !player.cosmetics.campingStick,
    );
    avatar.turkeyLegHandRig.setVisible(
      !!player.cosmetics.turkeyLeg &&
        !player.cosmetics.flameHammer &&
        !player.cosmetics.modStick &&
        !player.cosmetics.campingStick &&
        !player.cosmetics.purpleMonkey,
    );
    avatar.revolverHandRig.setVisible(
      !!player.cosmetics.revolver &&
        !player.cosmetics.flameHammer &&
        !player.cosmetics.modStick &&
        !player.cosmetics.campingStick &&
        !player.cosmetics.purpleMonkey &&
        !player.cosmetics.turkeyLeg,
    );
    avatar.modBadgeRig.setRank(
      player.owner && player.mod
        ? 'OWNER_MOD'
        : player.owner
          ? 'OWNER'
          : player.mod
            ? 'MOD'
            : 'NONE',
    );
    avatar.rainbowFaceRig.setVisible(!!player.faceRainbowText);

    if (player.cosmetics.goldSuit) {
      avatar.headMesh.material.color.setHex(0xfacc15);
      avatar.headMesh.material.metalness = 0.88;
      avatar.headMesh.material.roughness = 0.18;
      avatar.leftHand.material.color.setHex(0xfacc15);
      avatar.leftHand.material.metalness = 0.88;
      avatar.leftHand.material.roughness = 0.18;
      avatar.rightHand.material.color.setHex(0xfacc15);
      avatar.rightHand.material.metalness = 0.88;
      avatar.rightHand.material.roughness = 0.18;
    } else {
      avatar.headMesh.material.color.setHex(player.colorHex);
      avatar.headMesh.material.metalness = 0.05;
      avatar.headMesh.material.roughness = 0.45;
      avatar.leftHand.material.color.setHex(player.colorHex);
      avatar.leftHand.material.metalness = 0.05;
      avatar.leftHand.material.roughness = 0.38;
      avatar.rightHand.material.color.setHex(player.colorHex);
      avatar.rightHand.material.metalness = 0.05;
      avatar.rightHand.material.roughness = 0.38;
    }

    const isOwner = !!player.owner;
    const isMod = !!player.mod;
    const isMuted = this.mutedIds.has(player.id);
    const isHidden = this.hiddenIds.has(player.id);
    const isBanned = !!player.banned;
    avatar.group.visible = !isHidden;

    avatar.nameplateSprite.scale.set(
      isOwner || isMod || player.vip || isMuted || isBanned ? 0.84 : 0.68,
      isOwner || isMod || player.vip || isMuted || isBanned ? 0.21 : 0.17,
      1,
    );

    const ctx = avatar.nameplateCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 512, 128);
      ctx.fillStyle = isBanned
        ? 'rgba(42, 6, 8, 0.94)'
        : isOwner
          ? 'rgba(14, 6, 4, 0.94)'
          : isMod
            ? 'rgba(12, 4, 14, 0.92)'
            : player.vip
              ? 'rgba(30, 20, 4, 0.9)'
              : 'rgba(15, 23, 42, 0.82)';
      ctx.strokeStyle = isBanned
        ? '#ef4444'
        : isMuted
          ? '#94a3b8'
          : isOwner
            ? '#fde047'
            : isMod
              ? '#ff2e63'
              : player.vip
                ? '#facc15'
                : '#38bdf8';
      ctx.lineWidth = isOwner || isMod || player.vip || isMuted || isBanned ? 6 : 4;
      ctx.fillRect(18, 16, 476, 96);
      ctx.strokeRect(18, 16, 476, 96);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (isOwner || isMod || player.vip || isMuted || isBanned) {
        ctx.fillStyle = isBanned
          ? '#fca5a5'
          : isMuted
            ? '#cbd5e1'
            : isOwner
              ? '#fde047'
              : isMod
                ? '#ff4d6d'
                : '#fde047';
        ctx.font = 'bold 25px monospace';
        const rankTag = isBanned
          ? 'BANNED'
          : isOwner && isMod
            ? '♛ OWNER • MOD ♛'
            : isOwner
              ? '♛ OWNER ♛'
              : isMod && player.vip
                ? '★ MOD • VIP ★'
                : isMod
                  ? '★ MOD ★'
                  : player.vip
                    ? '★ VIP ★'
                    : '';
        const tag = [isMuted ? 'MUTED' : '', rankTag].filter(Boolean).join(' • ');
        ctx.fillText(tag, 256, 40);
        ctx.fillStyle = isMuted ? '#94a3b8' : '#ffffff';
        ctx.font = 'bold 40px monospace';
        ctx.fillText(player.name, 256, 82);
      } else {
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 48px monospace';
        ctx.fillText(player.name, 256, 65);
      }
    }
    avatar.nameplateTex.needsUpdate = true;
  }

  private removeAvatar(id: string): void {
    const avatar = this.avatars.get(id);
    if (!avatar) return;
    this.scene.remove(avatar.group);
    avatar.cosmeticsRig.dispose();
    avatar.flameHammerRig.dispose();
    avatar.modStickRig.dispose();
    avatar.campingStickRig.dispose();
    avatar.purpleMonkeyHandRig.dispose();
    avatar.turkeyLegHandRig.dispose();
    avatar.revolverHandRig.dispose();
    avatar.modBadgeRig.dispose();
    avatar.rainbowFaceRig.dispose();
    avatar.nameplateTex.dispose();
    avatar.group.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry && m.geometry !== this.sharedHeadGeo && m.geometry !== this.sharedHandGeo) {
        m.geometry.dispose();
      }
      if (m.material) {
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material.dispose();
      }
    });
    this.avatars.delete(id);
  }

  private clearRemoteAvatars(): void {
    for (const id of Array.from(this.avatars.keys())) {
      this.removeAvatar(id);
    }
  }

  private emitRoomState(): void {
    this.callbacks.onRoomChange(
      this.activeRoomCode,
      this.selfId,
      Array.from(this.players.values()),
      this.connected,
    );
  }

  public getRoomCode(): string {
    return this.activeRoomCode;
  }

  public isConnected(): boolean {
    return this.connected;
  }

  public getPlayers(): NetPlayerState[] {
    return Array.from(this.players.values());
  }

  public isMuted(id: string): boolean {
    return this.mutedIds.has(id);
  }

  public isHidden(id: string): boolean {
    return this.hiddenIds.has(id);
  }

  public hasReported(id: string): boolean {
    return this.reportedIds.has(id);
  }

  public getMutedIds(): Set<string> {
    return new Set(this.mutedIds);
  }

  public getHiddenIds(): Set<string> {
    return new Set(this.hiddenIds);
  }

  public getReportedIds(): Set<string> {
    return new Set(this.reportedIds);
  }

  public toggleMute(id: string): boolean {
    if (!id || id === this.selfId) return false;
    const next = !this.mutedIds.has(id);
    if (next) this.mutedIds.add(id);
    else this.mutedIds.delete(id);
    const p = this.players.get(id);
    const av = this.avatars.get(id);
    if (p && av) this.applyAvatarAppearance(av, p);
    return next;
  }

  public toggleHide(id: string): boolean {
    if (!id || id === this.selfId) return false;
    const next = !this.hiddenIds.has(id);
    if (next) this.hiddenIds.add(id);
    else this.hiddenIds.delete(id);
    const p = this.players.get(id);
    const av = this.avatars.get(id);
    if (p && av) this.applyAvatarAppearance(av, p);
    return next;
  }

  public reportPlayer(id: string, reason = 'TOXIC'): boolean {
    if (!id || id === this.selfId || !this.connected) return false;
    if (this.reportedIds.has(id)) return false;
    this.reportedIds.add(id);
    this.send({
      type: 'leaderboard:report',
      targetId: id,
      reason,
    });
    return true;
  }

  public sendOwnerGrantMod(targetId: string, granted: boolean): boolean {
    if (!targetId || targetId === this.selfId || !this.connected) return false;
    this.send({
      type: 'owner:grant_mod',
      targetId,
      granted,
    });
    return true;
  }

  public joinRoom(code: string, payload: Omit<LocalJoinPayload, 'code'>): void {
    const cleanCode = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'PUBLIC';
    this.desiredCode = cleanCode;
    this.activeRoomCode = cleanCode;
    this.lastJoinPayload = { ...payload, code: cleanCode };
    if (this.connected) {
      this.send({
        type: 'join',
        ...this.lastJoinPayload,
      });
    } else {
      this.emitRoomState();
      this.connect();
    }
  }

  public updateProfile(payload: Omit<LocalJoinPayload, 'code'>): void {
    this.lastJoinPayload = { ...payload, code: this.desiredCode };
    if (this.connected) {
      this.send({
        type: 'profile',
        name: payload.name,
        colorHex: payload.colorHex,
        vip: payload.vip,
        cosmetics: payload.cosmetics,
        rocks: payload.rocks,
        zone: payload.zone,
      });
    }
    if (this.selfId && this.players.has(this.selfId)) {
      const self = this.players.get(this.selfId)!;
      self.name = payload.name;
      self.colorHex = payload.colorHex;
      self.vip = payload.vip;
      self.cosmetics = payload.cosmetics;
      self.rocks = payload.rocks;
      self.zone = payload.zone;
      this.emitRoomState();
    }
  }

  public sendPoseIfDue(
    nowMs: number,
    headPos: THREE.Vector3,
    headQuat: THREE.Quaternion,
    leftPos: THREE.Vector3,
    leftActive: boolean,
    rightPos: THREE.Vector3,
    rightActive: boolean,
    zone: string,
  ): void {
    if (nowMs - this.lastPoseSentMs < 40) return;
    this.lastPoseSentMs = nowMs;

    if (this.selfId && this.players.has(this.selfId)) {
      const self = this.players.get(this.selfId)!;
      if (self.zone !== zone) {
        self.zone = zone;
        this.emitRoomState();
      }
    }

    if (!this.connected) return;
    this.send({
      type: 'pose',
      headPos: [headPos.x, headPos.y, headPos.z],
      headQuat: [headQuat.x, headQuat.y, headQuat.z, headQuat.w],
      leftPos: [leftPos.x, leftPos.y, leftPos.z],
      leftActive,
      rightPos: [rightPos.x, rightPos.y, rightPos.z],
      rightActive,
      zone,
    });
  }

  public requestRoomDirectory(): void {
    if (this.connected) {
      this.send({ type: 'rooms:request' });
    }
  }

  public getRoomDirectory(): { totalOnline: number; rooms: RoomDirectoryEntry[] } {
    return { totalOnline: this.totalOnlineCount, rooms: [...this.roomDirectory] };
  }

  public sendRevolverShoot(muzzlePos: THREE.Vector3, dir: THREE.Vector3): void {
    if (!this.connected) return;
    this.send({
      type: 'revolver:shoot',
      muzzlePos: [muzzlePos.x, muzzlePos.y, muzzlePos.z],
      dir: [dir.x, dir.y, dir.z],
    });
  }

  public sendRevolverSpin(): void {
    if (!this.connected) return;
    this.send({ type: 'revolver:spin' });
  }

  public checkPvpHits(
    nowMs: number,
    leftHand: { active: boolean; worldPos: THREE.Vector3; worldVel: THREE.Vector3 },
    rightHand: { active: boolean; worldPos: THREE.Vector3; worldVel: THREE.Vector3 },
    hasFlameHammer: boolean,
    onHitFeedback?: (
      side: 'left' | 'right',
      targetName: string,
      targetPos: THREE.Vector3,
      flamed: boolean,
    ) => void,
  ): void {
    if (!this.connected) return;
    for (const [id, avatar] of this.avatars.entries()) {
      const lastHit = this.localHitCooldown.get(id) ?? 0;
      if (nowMs - lastHit < 1500) continue;

      for (const [side, hand] of [
        ['left', leftHand] as const,
        ['right', rightHand] as const,
      ]) {
        if (!hand.active) continue;
        const useHammer = side === 'right' && hasFlameHammer;
        const reach = useHammer ? 0.56 : 0.34;
        const dist = hand.worldPos.distanceTo(avatar.headMesh.position);
        const swingSpeed = hand.worldVel.length();
        if (dist <= reach && swingSpeed >= 0.4) {
          this.localHitCooldown.set(id, nowMs);
          this._tmpImpulse
            .copy(avatar.headMesh.position)
            .sub(hand.worldPos)
            .setY(0);
          if (this._tmpImpulse.lengthSq() < 1e-4) {
            this._tmpImpulse.set(0, 0, 1);
          } else {
            this._tmpImpulse.normalize();
          }
          const knock = useHammer
            ? Math.min(10.5, Math.max(5.6, swingSpeed * 1.9))
            : Math.min(7.5, Math.max(3.6, swingSpeed * 1.4));
          const upVel = useHammer ? 4.4 : 3.4;
          this.send({
            type: 'pvp:hit',
            targetId: id,
            flamed: useHammer,
            impulse: [
              this._tmpImpulse.x * knock,
              upVel,
              this._tmpImpulse.z * knock,
            ],
          });
          onHitFeedback?.(
            side,
            avatar.state.name,
            avatar.headMesh.position,
            useHammer,
          );
          break;
        }
      }
    }
  }

  public checkStickKicks(
    nowMs: number,
    stickBaseWorld: THREE.Vector3,
    stickTipWorld: THREE.Vector3,
    handActive: boolean,
    hasModStick: boolean,
    onKickSent?: (targetName: string, targetPos: THREE.Vector3) => void,
  ): void {
    if (!this.connected || !hasModStick || !handActive) return;

    this._segAb.subVectors(stickTipWorld, stickBaseWorld);
    const abLenSq = Math.max(1e-6, this._segAb.lengthSq());

    for (const [id, avatar] of this.avatars.entries()) {
      const lastHit = this.localHitCooldown.get(id) ?? 0;
      if (nowMs - lastHit < 1500) continue;

      this._segAp.subVectors(avatar.headMesh.position, stickBaseWorld);
      const t = Math.max(0, Math.min(1, this._segAp.dot(this._segAb) / abLenSq));
      this._closestPt.copy(stickBaseWorld).addScaledVector(this._segAb, t);

      const dist = this._closestPt.distanceTo(avatar.headMesh.position);
      if (dist <= 0.36) {
        this.localHitCooldown.set(id, nowMs);
        this._tmpImpulse
          .copy(avatar.headMesh.position)
          .sub(stickBaseWorld)
          .setY(0);
        if (this._tmpImpulse.lengthSq() < 1e-4) {
          this._tmpImpulse.set(0, 0, 1);
        } else {
          this._tmpImpulse.normalize();
        }
        this.send({
          type: 'mod:kick',
          targetId: id,
          impulse: [
            this._tmpImpulse.x * 12.0,
            8.0,
            this._tmpImpulse.z * 12.0,
          ],
        });
        onKickSent?.(avatar.state.name, avatar.headMesh.position);
        break;
      }
    }
  }

  public raycastModStickHead(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    nowMs: number,
    maxReach = 2.85,
  ): { targetName: string; targetPos: THREE.Vector3 } | null {
    if (!this.connected) return null;
    this._pokeRay.origin.copy(origin);
    this._pokeRay.direction.copy(dir).normalize();

    let bestId: string | null = null;
    let bestAvatar: RemoteAvatar | null = null;
    let bestDistSq = maxReach * maxReach;

    for (const [id, avatar] of this.avatars.entries()) {
      const lastHit = this.localHitCooldown.get(id) ?? 0;
      if (nowMs - lastHit < 1500) continue;

      const toHeadDistSq = origin.distanceToSquared(avatar.headMesh.position);
      if (toHeadDistSq > bestDistSq) continue;

      const rayDistSq = this._pokeRay.distanceSqToPoint(avatar.headMesh.position);
      if (rayDistSq <= 0.28 * 0.28) {
        bestDistSq = toHeadDistSq;
        bestId = id;
        bestAvatar = avatar;
      }
    }

    if (!bestId || !bestAvatar) return null;
    this.localHitCooldown.set(bestId, nowMs);
    this._tmpImpulse
      .copy(bestAvatar.headMesh.position)
      .sub(origin)
      .setY(0);
    if (this._tmpImpulse.lengthSq() < 1e-4) {
      this._tmpImpulse.set(0, 0, 1);
    } else {
      this._tmpImpulse.normalize();
    }
    this.send({
      type: 'mod:kick',
      targetId: bestId,
      impulse: [
        this._tmpImpulse.x * 12.0,
        8.0,
        this._tmpImpulse.z * 12.0,
      ],
    });
    return {
      targetName: bestAvatar.state.name,
      targetPos: bestAvatar.headMesh.position,
    };
  }

  public updateAvatars(dt: number, elapsedSec: number): void {
    const t = 1 - Math.exp(-16 * dt);
    for (const avatar of this.avatars.values()) {
      avatar.headMesh.position.lerp(avatar.targetHeadPos, t);
      avatar.headMesh.quaternion.slerp(avatar.targetHeadQuat, t);
      avatar.leftHand.visible = avatar.leftActive;
      avatar.rightHand.visible = avatar.rightActive;
      if (avatar.leftActive) {
        avatar.leftHand.position.lerp(avatar.targetLeftPos, t);
      }
      if (avatar.rightActive) {
        avatar.rightHand.position.lerp(avatar.targetRightPos, t);
      }
      avatar.nameplateSprite.position.set(
        avatar.headMesh.position.x,
        avatar.headMesh.position.y + 0.44,
        avatar.headMesh.position.z,
      );
      avatar.modBadgeRig.setPositionAboveHead(
        avatar.headMesh.position.x,
        avatar.headMesh.position.y,
        avatar.headMesh.position.z,
        elapsedSec,
      );
      avatar.modBadgeRig.update(elapsedSec);
      avatar.rainbowFaceRig.update(elapsedSec);
      avatar.cosmeticsRig.update(dt);
      avatar.flameHammerRig.update(dt, elapsedSec);
      avatar.modStickRig.update(dt, elapsedSec);
      avatar.campingStickRig.update(dt, elapsedSec);
      avatar.purpleMonkeyHandRig.update(
        dt,
        elapsedSec,
        avatar.rightHand.position,
        avatar.rightHand.quaternion,
      );
      avatar.turkeyLegHandRig.update(dt, elapsedSec);
      avatar.revolverHandRig.update(dt, elapsedSec, (wPos) => {
        this._remoteSpinSparklePos.copy(wPos);
        this.remoteGunParticles.triggerSpinSparkle(this._remoteSpinSparklePos);
      });
    }
    this.remoteGunParticles.update(dt);
  }

  public setLowCostMode(lowCost: boolean): void {
    for (const avatar of this.avatars.values()) {
      avatar.modBadgeRig.setLowCostMode(lowCost);
      avatar.rainbowFaceRig.setLowCostMode(lowCost);
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = 0;
    }
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = 0;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.remoteGunParticles.dispose();
    this.clearRemoteAvatars();
    this.sharedHeadGeo.dispose();
    this.sharedHandGeo.dispose();
  }
}
