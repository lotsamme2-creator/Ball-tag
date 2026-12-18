import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createGroundTexture,
  createSkyDomeMesh,
} from './proceduralAssets';
import {
  COSMETIC_DEFS,
  CosmeticId,
  CosmeticState,
  CosmeticsRig,
  createCosmeticsRig,
} from './cosmetics';
import { WorldCosmeticsStand } from './WorldCosmeticsStand';
import { CowboyBundleStatue } from './CowboyBundleStatue';
import { GoldBundleStatue, OrientedCollider } from './GoldBundleStatue';
import { PurpleMonkeyShowcase } from './PurpleMonkeyShowcase';
import { AtmAction, ShopAtmKiosk } from './ShopAtmKiosk';
import { ShopBoombox } from './ShopBoombox';
import { ShopTurkeyLeg, TurkeyBiteEvent } from './ShopTurkeyLeg';
import { GameModeBoard, GameModeId } from './GameModeBoard';
import {
  ActiveForestMode,
  BotTagEvent,
  ForestBotManager,
} from './ForestBotManager';
import {
  LeaderboardActionEvent,
  WorldLeaderboard,
} from './WorldLeaderboard';
import { WorldMap, WorldZoneName } from './WorldMap';
import {
  createFlameHammerRig,
  FlameBurstManager,
  FlameHammerRig,
} from './FlameHammer';
import { createModStickRig, ModStickRig } from './ModStick';
import {
  CampfireRig,
  CampingStickRig,
  createCampfireRig,
  createCampingStickRig,
  MarshmallowBurstManager,
  MarshmallowState,
} from './CampingRoastGear';
import {
  createModBadgeRig,
  createRainbowFaceTextRig,
  ModBadgeRig,
  OverheadRankMode,
  RainbowFaceTextRig,
} from './ModTextEffect';
import { ModRoomAction, ModRoomConsole } from './ModRoomConsole';
import {
  ComputerProfile,
  GorillaComputer,
  MirrorSetting,
  profileToThreeColor,
} from './GorillaComputer';
import {
  createPurpleMonkeyHandRig,
  PurpleMonkeyHandRig,
} from './PurpleMonkeyHandRig';
import {
  createRevolverHandRig,
  RevolverHandRig,
  RevolverParticleManager,
} from './RevolverHandRig';
import {
  BrownCrumbBurstManager,
  createTurkeyLegHandRig,
  TurkeyHandBiteEvent,
  TurkeyLegHandRig,
} from './TurkeyLegHandRig';
import {
  MultiplayerClient,
  NetPlayerState,
  RoomDirectoryEntry,
} from '../net/MultiplayerClient';
import { PersistedSaveData, SaveManager } from '../net/SaveManager';
import { WebXRController, WebXRStatus } from '../xr/webxrController';

export interface HudSnapshot {
  modeText: string;
  eyeToFloor: number;
  handTouching: boolean;
  inVR: boolean;
  playerName: string;
  roomCode: string;
  zone: WorldZoneName;
  money: number;
  rocks: number;
  onlineCount: number;
  totalOnlineCount: number;
  onlineRooms: RoomDirectoryEntry[];
  mpConnected: boolean;
  isMod: boolean;
  isOwner: boolean;
  ownerPulseCount: number;
  isBanned: boolean;
  reportVotes: number;
  selfId: string | null;
  lobbyPlayers: NetPlayerState[];
  mutedIds: string[];
  hiddenIds: string[];
  reportedIds: string[];
  shopMusicMuted: boolean;
  campingStickEquipped: boolean;
  marshmallowState: MarshmallowState;
  marshmallowCookProgress: number;
  campfireActive: boolean;
  cowboyBundleUnlocked: boolean;
  revolverEquipped: boolean;
  revolverSpinning: boolean;
  smoothMode: boolean;
  kickedBy: string | null;
  gameMode: ActiveForestMode;
  infectionRound: number;
  botsRemaining: number;
  totalBots: number;
  selectedBoardMode: GameModeId;
}

interface HandVelSample {
  t: number;
  vx: number;
  vy: number;
  vz: number;
}

interface RigVelSample {
  t: number;
  dt: number;
  vx: number;
  vy: number;
  vz: number;
}

interface HandState {
  side: 'left' | 'right';
  active: boolean;
  initialized: boolean;
  grounded: boolean;
  trackingLostTimer: number;
  ctrlLocalPos: THREE.Vector3;
  ctrlLocalQuat: THREE.Quaternion;
  rayActive: boolean;
  rayLocalPos: THREE.Vector3;
  rayLocalQuat: THREE.Quaternion;
  rayWorldOrigin: THREE.Vector3;
  rayWorldDir: THREE.Vector3;
  prevRelLocalPos: THREE.Vector3;
  plantedWorldPos: THREE.Vector3;
  surfaceNormal: THREE.Vector3;
  worldPos: THREE.Vector3;
  prevWorldPos: THREE.Vector3;
  worldVel: THREE.Vector3;
  hasPrevWorldPos: boolean;
  gripPressed: boolean;
  prevGripPressed: boolean;
  velHistory: HandVelSample[];
  mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
}

interface SweepHit {
  hit: boolean;
  distance: number;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  slipPercentage: number;
}

type ColliderBox = OrientedCollider;

// =============================================================================
// Official GorillaLocomotion Constants (Another-Axiom Player.cs)
// =============================================================================
const GROUND_Y = 0;
const HAND_RADIUS = 0.08;
const HEAD_RADIUS = 0.14;
const DEFAULT_EYE_TO_FLOOR = 0.5;
const UNSTICK_DISTANCE = 1.0;
const RIG_VEL_WINDOW_SEC = 0.138;
const HAND_VEL_WINDOW_SEC = 0.055;
const VELOCITY_LIMIT = 0.4;
const HAND_SLIP_FACTOR = 0.001;
const HEAD_SLIP_FACTOR = 0.03;
const GROUND_TILE_SIZE = 2.0;

const MIRROR_WIDTH = 2.2;
const MIRROR_HEIGHT = 1.95;
const MIRROR_POS = new THREE.Vector3(0, 1.03, -2.8);
const HOME_MIRROR_MAX_DIST_SQ = 42.0;

const COSMETICS_STORAGE_KEY = 'gorilla_webxr_cosmetics_v1';
const UNLOCKED_COSMETICS_STORAGE_KEY = 'gorilla_webxr_unlocked_cosmetics_v1';
const GOLD_BUNDLE_STORAGE_KEY = 'gorilla_webxr_gold_bundle_v1';
const COWBOY_BUNDLE_STORAGE_KEY = 'gorilla_webxr_cowboy_bundle_v1';
const ROCKS_STORAGE_KEY = 'gorilla_webxr_rocks_v1';
const MONEY_STORAGE_KEY = 'gorilla_webxr_money_v1';
const ROOM_CODE_STORAGE_KEY = 'gorilla_webxr_room_v1';
const SHOP_MUSIC_MUTED_KEY = 'gorilla_webxr_shop_music_muted_v1';
const FOOTSTEP_AUDIO_URL = '/assets/aistudio/gorilla-tag-footstep-concrete_0d9163cf.mp3';
const COSMETIC_BUTTON_AUDIO_URL = '/assets/aistudio/tf2-button-click_e7363c19.mp3';
const COMPUTER_KEY_AUDIO_URL = '/assets/aistudio/gtag-click_f73d0855.mp3';
const TURKEY_EAT_AUDIO_URL = '/assets/aistudio/nom-nom-nom_gPJiWn4_1b0a6942.mp3';
const SHOP_MUSIC_URL = '/assets/aistudio/Through_The_Crown_d4799790.mp4';

function createEmptyCosmeticState(): CosmeticState {
  return {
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
  };
}

function loadSavedCosmetics(): CosmeticState {
  const defaults = createEmptyCosmeticState();
  try {
    const raw = window.localStorage.getItem(COSMETICS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<CosmeticState>;
    return {
      topHat: !!parsed.topHat,
      shades: !!parsed.shades,
      goldShades: !!parsed.goldShades,
      crown: !!parsed.crown,
      propellerCap: !!parsed.propellerCap,
      goldSuit: !!parsed.goldSuit,
      campingStick: !!parsed.campingStick,
      fez: !!parsed.fez,
      purpleMonkey: !!parsed.purpleMonkey,
      turkeyLeg: !!parsed.turkeyLeg,
      cowboyHat: !!parsed.cowboyHat,
      cowboySuit: !!parsed.cowboySuit,
      revolver: !!parsed.revolver,
    };
  } catch {
    return defaults;
  }
}

function saveCosmetics(state: CosmeticState): void {
  try {
    window.localStorage.setItem(COSMETICS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

function loadSavedUnlockedCosmetics(): CosmeticState {
  const defaults = createEmptyCosmeticState();
  try {
    const raw = window.localStorage.getItem(UNLOCKED_COSMETICS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<CosmeticState>;
    return {
      topHat: !!parsed.topHat,
      shades: !!parsed.shades,
      goldShades: !!parsed.goldShades,
      crown: !!parsed.crown,
      propellerCap: !!parsed.propellerCap,
      goldSuit: !!parsed.goldSuit,
      campingStick: !!parsed.campingStick,
      fez: !!parsed.fez,
      purpleMonkey: !!parsed.purpleMonkey,
      turkeyLeg: !!parsed.turkeyLeg,
      cowboyHat: !!parsed.cowboyHat,
      cowboySuit: !!parsed.cowboySuit,
      revolver: !!parsed.revolver,
    };
  } catch {
    return defaults;
  }
}

function saveUnlockedCosmetics(state: CosmeticState): void {
  try {
    window.localStorage.setItem(
      UNLOCKED_COSMETICS_STORAGE_KEY,
      JSON.stringify(state),
    );
  } catch {
    // Ignore storage errors
  }
}

function loadGoldBundleUnlocked(): boolean {
  try {
    return window.localStorage.getItem(GOLD_BUNDLE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveGoldBundleUnlocked(unlocked: boolean): void {
  try {
    window.localStorage.setItem(GOLD_BUNDLE_STORAGE_KEY, unlocked ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

function loadCowboyBundleUnlocked(): boolean {
  try {
    return window.localStorage.getItem(COWBOY_BUNDLE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveCowboyBundleUnlocked(unlocked: boolean): void {
  try {
    window.localStorage.setItem(COWBOY_BUNDLE_STORAGE_KEY, unlocked ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

function loadRocks(): number {
  try {
    const raw = window.localStorage.getItem(ROCKS_STORAGE_KEY);
    if (raw === null) return 0;
    const val = Number(raw);
    return Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
  } catch {
    return 0;
  }
}

function saveRocks(rocks: number): void {
  try {
    window.localStorage.setItem(ROCKS_STORAGE_KEY, String(Math.max(0, Math.floor(rocks))));
  } catch {
    // Ignore storage errors
  }
}

function loadMoney(): number {
  try {
    const raw = window.localStorage.getItem(MONEY_STORAGE_KEY);
    if (raw === null) return 25;
    const val = Number(raw);
    return Number.isFinite(val) && val >= 0 ? Math.floor(val) : 25;
  } catch {
    return 25;
  }
}

function saveMoney(money: number): void {
  try {
    window.localStorage.setItem(MONEY_STORAGE_KEY, String(Math.max(0, Math.floor(money))));
  } catch {
    // Ignore storage errors
  }
}

function loadUrlInviteRoomCode(): string | null {
  try {
    const urlCode = new URLSearchParams(window.location.search).get('room');
    if (!urlCode) return null;
    const clean = urlCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    return clean || null;
  } catch {
    return null;
  }
}

function loadSavedRoomCode(): string {
  const invited = loadUrlInviteRoomCode();
  if (invited) {
    return invited;
  }
  try {
    const raw = window.localStorage.getItem(ROOM_CODE_STORAGE_KEY);
    const clean = (raw || 'PUBLIC').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    return clean || 'PUBLIC';
  } catch {
    return 'PUBLIC';
  }
}

function saveRoomCode(code: string): void {
  try {
    window.localStorage.setItem(ROOM_CODE_STORAGE_KEY, code);
  } catch {
    // Ignore storage errors
  }
}

function loadShopMusicMuted(): boolean {
  try {
    return window.localStorage.getItem(SHOP_MUSIC_MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

function saveShopMusicMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(SHOP_MUSIC_MUTED_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

function isContextSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext | null): boolean {
  try {
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export interface EngineCallbacks {
  onXRStatusChange: (status: WebXRStatus) => void;
  onHudChange: (hud: HudSnapshot) => void;
  onComputerTypingChange: (active: boolean) => void;
  onNotification: (message: string) => void;
}

export class GorillaLocomotionEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private xrController: WebXRController;
  private scene: THREE.Scene;
  private playerRig: THREE.Group;
  private vrCamera: THREE.PerspectiveCamera;
  private desktopCamera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private skyDome: { mesh: THREE.Mesh; texture: THREE.CanvasTexture };
  private groundMesh: THREE.Mesh;
  private groundTexture: THREE.CanvasTexture;
  private mirrorReflector: Reflector;
  private worldColliders: ColliderBox[] = [];
  private headMesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
  private cosmeticsRig: CosmeticsRig;
  private worldMap: WorldMap;
  private cosmeticsStand: WorldCosmeticsStand;
  private goldBundleStatue: GoldBundleStatue;
  private cowboyBundleStatue: CowboyBundleStatue;
  private purpleMonkeyShowcase: PurpleMonkeyShowcase;
  private shopAtmKiosk: ShopAtmKiosk;
  private shopBoombox: ShopBoombox;
  private shopTurkeyLeg: ShopTurkeyLeg;
  private modRoomConsole: ModRoomConsole;
  private gameModeBoard: GameModeBoard;
  private forestBotManager: ForestBotManager;
  private leaderboard: WorldLeaderboard;
  private plazaLeaderboard: WorldLeaderboard;
  private computer: GorillaComputer;
  private multiplayer: MultiplayerClient;
  private saveManager: SaveManager;
  private readonly playerId: string;
  private flameHammerRig: FlameHammerRig;
  private flameBurstManager: FlameBurstManager;
  private modStickRig: ModStickRig;
  private campingStickRig: CampingStickRig;
  private purpleMonkeyHandRig: PurpleMonkeyHandRig;
  private revolverHandRig: RevolverHandRig;
  private revolverParticleManager: RevolverParticleManager;
  private turkeyLegHandRig: TurkeyLegHandRig;
  private brownCrumbBurstManager: BrownCrumbBurstManager;
  private campfireRig: CampfireRig;
  private marshmallowBurstManager: MarshmallowBurstManager;
  private marshmallowState: MarshmallowState = 'empty';
  private marshmallowCookProgress = 0;
  private marshmallowSizzleCooldown = 0;
  private prevRightAPressed = false;
  private prevRightBPressed = false;
  private campingBowlTouchCooldown = false;
  private turkeyHandMouthCooldown = false;
  private graphicsSmoothMode = false;
  private graphicsShadowsEnabled = true;
  private graphicsMirrorMode: MirrorSetting = 'ON';
  private appliedPixelRatio = 1;
  private hasAppliedGraphicsOnce = false;
  private kickedOutBy: string | null = null;
  private readonly _stickBasePos = new THREE.Vector3();
  private readonly _stickTipPos = new THREE.Vector3();
  private readonly _turkeyTipPos = new THREE.Vector3();
  private readonly _campTipPos = new THREE.Vector3();
  private readonly _campBowlPos = new THREE.Vector3();
  private readonly _campfireCenterPos = new THREE.Vector3();
  private readonly _campForward = new THREE.Vector3();
  private readonly _revolverMuzzlePos = new THREE.Vector3();
  private readonly _revolverMuzzleDir = new THREE.Vector3();
  private readonly _revolverSparklePos = new THREE.Vector3();
  private nameplateSprite: THREE.Sprite;
  private nameplateCanvas: HTMLCanvasElement;
  private nameplateTex: THREE.CanvasTexture;
  private vrNotifSprite: THREE.Sprite;
  private vrNotifCanvas: HTMLCanvasElement;
  private vrNotifTex: THREE.CanvasTexture;
  private vrNotifTimer = 0;
  private modBadgeRig: ModBadgeRig;
  private rainbowFaceRig: RainbowFaceTextRig;
  private handStates: { left: HandState; right: HandState };

  // Physics constants (standard locomotion — cheats removed)
  private readonly gravity = 9.81;
  private readonly armScale = 1.0;
  private readonly maxArmLength = 1.5;
  private readonly jumpMultiplier = 1.1;
  private readonly maxJumpSpeed = 6.5;
  private eyeToFloor = DEFAULT_EYE_TO_FLOOR;
  private jumpHeight = 0;

  private cosmeticState: CosmeticState = loadSavedCosmetics();
  private unlockedCosmetics: CosmeticState = loadSavedUnlockedCosmetics();
  private goldBundleUnlocked = loadGoldBundleUnlocked();
  private cowboyBundleUnlocked = loadCowboyBundleUnlocked();
  private modRoomUnlocked = false;
  private ownerUnlocked = false;
  private ownerPulseCount = 0;
  private banned = false;
  private reportVotes = 0;
  private rocks = loadRocks();
  private money = loadMoney();
  private paycheckTimer = 0;
  private flameHammerUnlocked = false;
  private flameHammerEquipped = false;
  private flameHammerFromMod = false;
  private modStickEquipped = false;
  private localPvpTags = 0;
  private lavaRespawnCooldown = 0;
  private pvpPortalCooldown = 0;
  private forestReturnPadCooldown = 0;
  private infectionVictoryTimer = 0;
  private selectedBoardMode: GameModeId = 'CASUAL';
  private isHydratingSave = false;
  private currentZone: WorldZoneName = 'YOUR ROOM';
  private roomCode = loadSavedRoomCode();
  private mpConnected = false;
  private mpSelfId: string | null = null;
  private mpPlayers: NetPlayerState[] = [];
  private totalOnlineCount = 1;
  private onlineRooms: RoomDirectoryEntry[] = [];

  // Locomotion state
  private headLocalPos = new THREE.Vector3(0, 0, 0);
  private headWorldPos = new THREE.Vector3(0, DEFAULT_EYE_TO_FLOOR, 0);
  private playerVelocity = new THREE.Vector3();
  private rigVelHistory: RigVelSample[] = [];
  private denormalizedVelocityAverage = new THREE.Vector3();

  private prevWorldTriggerR = false;
  private prevWorldTriggerL = false;
  private snapTurnReady = true;

  // Desktop preview controls
  private keys = new Set<string>();
  private orbitYaw = 0;
  private orbitPitch = 0.26;
  private orbitDist = 2.6;
  private isOrbitDragging = false;
  private isHandDragging = false;
  private downPointerX = 0;
  private downPointerY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private dragHandSide: 'left' | 'right' = 'left';
  private stridePhase = 0;
  private desktopJumpTimer = 0;
  private desktopHandTarget = {
    left: new THREE.Vector3(-0.3, -0.26, -0.32),
    right: new THREE.Vector3(0.3, -0.26, -0.32),
  };
  private desktopHandCurrent = {
    left: new THREE.Vector3(-0.3, -0.26, -0.32),
    right: new THREE.Vector3(0.3, -0.26, -0.32),
  };

  // Audio
  private audioCtx: AudioContext | null = null;
  private footstepBytesPromise: Promise<ArrayBuffer | null>;
  private cosmeticButtonBytesPromise: Promise<ArrayBuffer | null>;
  private computerKeyBytesPromise: Promise<ArrayBuffer | null>;
  private turkeyEatBytesPromise: Promise<ArrayBuffer | null>;
  private footstepBuffer: AudioBuffer | null = null;
  private footstepLoading = false;
  private cosmeticButtonBuffer: AudioBuffer | null = null;
  private cosmeticButtonLoading = false;
  private computerKeyBuffer: AudioBuffer | null = null;
  private computerKeyLoading = false;
  private turkeyEatBuffer: AudioBuffer | null = null;
  private turkeyEatLoading = false;
  private turkeyEatSource: AudioBufferSourceNode | null = null;
  private turkeyEatGain: GainNode | null = null;
  private shopMusicEl: HTMLVideoElement | null = null;
  private shopMusicMuted = loadShopMusicMuted();
  private shopMusicVolume = 0;
  private shopMusicPlayAttemptMs = 0;

  // Loop & lifecycle
  private disposed = false;
  private lastTimeMs = performance.now();
  private lastHudEmitMs = 0;
  private softFrameId = 0;
  private envRenderTarget: THREE.WebGLRenderTarget;

  // Pre-allocated scratch math helpers (Zero GC in render loop)
  private readonly _turnQuat = new THREE.Quaternion();
  private readonly _turnPivot = new THREE.Vector3();
  private readonly _sweepDir = new THREE.Vector3();
  private readonly _closestPt = new THREE.Vector3();
  private readonly _hitPos = new THREE.Vector3();
  private readonly _normalTmp = new THREE.Vector3();
  private readonly _sweepHit1: SweepHit = {
    hit: false,
    distance: 0,
    point: new THREE.Vector3(),
    normal: new THREE.Vector3(),
    slipPercentage: 0,
  };
  private readonly _sweepHit2: SweepHit = {
    hit: false,
    distance: 0,
    point: new THREE.Vector3(),
    normal: new THREE.Vector3(),
    slipPercentage: 0,
  };
  private readonly _slideMove = new THREE.Vector3();
  private readonly _firstImpactPos = new THREE.Vector3();
  private readonly _relLocalPos = new THREE.Vector3();
  private readonly _localDelta = new THREE.Vector3();
  private readonly _worldDelta = new THREE.Vector3();
  private readonly _desiredHandWorld = new THREE.Vector3();
  private readonly _relArmVec = new THREE.Vector3();
  private readonly _handMoveVec = new THREE.Vector3();
  private readonly _resolvedHandPos = new THREE.Vector3();
  private readonly _hitNormal = new THREE.Vector3();
  private readonly _pushVel = new THREE.Vector3();
  private readonly _corr0 = new THREE.Vector3();
  private readonly _corr1 = new THREE.Vector3();
  private readonly _prevHeadWorld = new THREE.Vector3();
  private readonly _headMoveVec = new THREE.Vector3();
  private readonly _resolvedHeadPos = new THREE.Vector3();
  private readonly _menuRaycaster = new THREE.Raycaster();
  private readonly _headQuat = new THREE.Quaternion();
  private readonly _turnVecTmp = new THREE.Vector3();
  private readonly _upAxis = new THREE.Vector3(0, 1, 0);
  private readonly _notifForward = new THREE.Vector3();
  private readonly _notifPos = new THREE.Vector3();
  private readonly _obbLocalStart = new THREE.Vector3();
  private readonly _obbLocalDir = new THREE.Vector3();
  private readonly _lavaBurstPos = new THREE.Vector3();

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.saveManager = new SaveManager();
    this.playerId = this.saveManager.getPlayerId();

    this.footstepBytesPromise = fetch(FOOTSTEP_AUDIO_URL)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .catch(() => null);
    this.cosmeticButtonBytesPromise = fetch(COSMETIC_BUTTON_AUDIO_URL)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .catch(() => null);
    this.computerKeyBytesPromise = fetch(COMPUTER_KEY_AUDIO_URL)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .catch(() => null);
    this.turkeyEatBytesPromise = fetch(TURKEY_EAT_AUDIO_URL)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .catch(() => null);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.isSoftwareGl = isContextSoftwareGl(this.renderer.getContext());
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5),
    );
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.xr.enabled = true;
    this.renderer.xr.setReferenceSpaceType('local');
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.addEventListener('webglcontextlost', this.onWebGLContextLost);
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9dc8eb);
    this.scene.fog = new THREE.Fog(0xd8c3a5, 48, 155);

    this.skyDome = createSkyDomeMesh();
    this.scene.add(this.skyDome.mesh);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const aspect = width / Math.max(1, height);

    this.playerRig = new THREE.Group();
    this.scene.add(this.playerRig);

    this.vrCamera = new THREE.PerspectiveCamera(75, aspect, 0.05, 180);
    this.playerRig.add(this.vrCamera);

    this.desktopCamera = new THREE.PerspectiveCamera(65, aspect, 0.05, 180);
    this.scene.add(this.desktopCamera);

    // Lighting — warm key sunlight + natural sky/earth hemisphere + cool fill rim
    const hemiLight = new THREE.HemisphereLight(0x8ec5fc, 0x3b4d36, 0.95);
    this.scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.36);
    rimLight.position.set(-10, 9, -8);
    this.scene.add(rimLight);

    this.sunLight = new THREE.DirectionalLight(0xfff2d6, 1.55);
    this.sunLight.position.set(5, 12, 4);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(512, 512);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 30;
    const shadowExtent = 6;
    this.sunLight.shadow.camera.left = -shadowExtent;
    this.sunLight.shadow.camera.right = shadowExtent;
    this.sunLight.shadow.camera.top = shadowExtent;
    this.sunLight.shadow.camera.bottom = -shadowExtent;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Ground
    this.groundTexture = createGroundTexture(
      this.renderer.capabilities.getMaxAnisotropy(),
    );
    const groundGeo = new THREE.PlaneGeometry(220, 220);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      map: this.groundTexture,
      roughness: 0.92,
      metalness: 0.0,
    });
    this.groundMesh = new THREE.Mesh(groundGeo, groundMat);
    this.groundMesh.position.y = GROUND_Y;
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);

    // Real-time Mirror (Crisp HD 1024P & 0 MSAA)
    this.mirrorReflector = new Reflector(
      new THREE.PlaneGeometry(MIRROR_WIDTH, MIRROR_HEIGHT),
      {
        clipBias: 0.003,
        textureWidth: 1024,
        textureHeight: 1024,
        multisample: 0,
        color: 0xd0d8e2,
      },
    );
    const homeRt = this.mirrorReflector.getRenderTarget();
    homeRt.texture.minFilter = THREE.LinearFilter;
    homeRt.texture.magFilter = THREE.LinearFilter;
    homeRt.texture.generateMipmaps = false;
    this.mirrorReflector.position.copy(MIRROR_POS);
    const baseMirrorRender = this.mirrorReflector.onBeforeRender;
    this.mirrorReflector.onBeforeRender = (
      renderer,
      scene,
      camera,
      geometry,
      material,
      group,
    ) => {
      if (this.graphicsMirrorMode === 'OFF') {
        return;
      }
      const maxDistSq =
        this.graphicsMirrorMode === 'ECO' ? 32.0 : HOME_MIRROR_MAX_DIST_SQ;
      if (this.headWorldPos.distanceToSquared(MIRROR_POS) > maxDistSq) {
        return;
      }
      this.cosmeticsRig.setFirstPersonHidden(false);
      this.rainbowFaceRig.setFirstPersonHidden(false);
      baseMirrorRender.call(
        this.mirrorReflector,
        renderer,
        scene,
        camera,
        geometry,
        material,
        group,
      );
      this.cosmeticsRig.setFirstPersonHidden(this.renderer.xr.isPresenting);
      this.rainbowFaceRig.setFirstPersonHidden(this.renderer.xr.isPresenting);
    };
    this.scene.add(this.mirrorReflector);

    const mirrorFrameMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.45,
      metalness: 0.25,
    });
    const mirrorBacking = new THREE.Mesh(
      new THREE.BoxGeometry(MIRROR_WIDTH + 0.14, MIRROR_HEIGHT + 0.12, 0.06),
      mirrorFrameMat,
    );
    mirrorBacking.position.set(MIRROR_POS.x, MIRROR_POS.y, MIRROR_POS.z - 0.036);
    mirrorBacking.castShadow = true;
    mirrorBacking.receiveShadow = true;
    this.scene.add(mirrorBacking);

    const mirrorTrimMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.35,
      metalness: 0.3,
    });
    const topTrim = new THREE.Mesh(
      new THREE.BoxGeometry(MIRROR_WIDTH + 0.16, 0.04, 0.08),
      mirrorTrimMat,
    );
    topTrim.position.set(
      MIRROR_POS.x,
      MIRROR_POS.y + MIRROR_HEIGHT * 0.5 + 0.04,
      MIRROR_POS.z - 0.03,
    );
    this.scene.add(topTrim);

    const mirrorHalfH = (MIRROR_POS.y + MIRROR_HEIGHT * 0.5 + 0.06) * 0.5;
    this.worldColliders.push({
      center: new THREE.Vector3(MIRROR_POS.x, mirrorHalfH, MIRROR_POS.z - 0.0275),
      halfExtents: new THREE.Vector3(
        (MIRROR_WIDTH + 0.14) * 0.5,
        mirrorHalfH,
        0.0425,
      ),
      yaw: 0,
      slipPercentage: 0.02,
    });

    // Full Multi-Zone Map: Your Room + Owner Vault + Plaza + Shop + Forest + Huge Lava PvP + Locked Mod Room
    this.worldMap = new WorldMap(
      this.isSoftwareGl,
      () => this.cosmeticsRig.setFirstPersonHidden(false),
      () => this.cosmeticsRig.setFirstPersonHidden(this.renderer.xr.isPresenting),
      () => this.headWorldPos,
      this.renderer.capabilities.getMaxAnisotropy(),
    );
    this.worldMap.setModRoomUnlocked(this.modRoomUnlocked);
    this.worldMap.setOwnerUnlocked(this.ownerUnlocked);
    this.scene.add(this.worldMap.group);
    this.worldColliders.push(...this.worldMap.getColliders());

    // Live 3D Leaderboard inside Your Room (right of the Mirror)
    this.leaderboard = new WorldLeaderboard(
      new THREE.Vector3(2.05, GROUND_Y, -1.95),
      -0.45,
    );
    this.scene.add(this.leaderboard.group);
    this.worldColliders.push(...this.leaderboard.getColliders());

    // Live 3D Lobby Leaderboard in SW Plaza (synced with Your Room Leaderboard)
    this.plazaLeaderboard = new WorldLeaderboard(
      new THREE.Vector3(4.35, GROUND_Y, 4.45),
      0.65,
    );
    this.scene.add(this.plazaLeaderboard.group);
    this.worldColliders.push(...this.plazaLeaderboard.getColliders());

    let unlockedChanged = false;
    if (this.goldBundleUnlocked) {
      this.unlockedCosmetics.goldSuit = true;
      this.unlockedCosmetics.goldShades = true;
      this.unlockedCosmetics.crown = true;
      unlockedChanged = true;
    }
    if (this.cowboyBundleUnlocked) {
      this.unlockedCosmetics.cowboyHat = true;
      this.unlockedCosmetics.cowboySuit = true;
      this.unlockedCosmetics.revolver = true;
      unlockedChanged = true;
    }
    if (unlockedChanged) {
      saveUnlockedCosmetics(this.unlockedCosmetics);
    }
    this.sanitizeEquippedCosmetics();

    // Expanded Grand Shop Cosmetics Counter inside The Shop (5.5m wide!)
    this.cosmeticsStand = new WorldCosmeticsStand(
      new THREE.Vector3(14.2, GROUND_Y, -2.65),
      0.0,
    );
    this.cosmeticsStand.syncEquippedState(
      this.cosmeticState,
      this.unlockedCosmetics,
    );
    this.scene.add(this.cosmeticsStand.group);
    this.worldColliders.push(...this.cosmeticsStand.getColliders());

    // Dedicated Cowboy Bundle (Hat + Suit + 3D Revolver) Statue inside The Shop
    this.cowboyBundleStatue = new CowboyBundleStatue(
      this.scene,
      new THREE.Vector3(16.8, GROUND_Y, 2.05),
      Math.PI,
    );
    this.cowboyBundleStatue.syncState(
      this.cowboyBundleUnlocked,
      this.isCowboyBundleEquipped(),
    );
    this.scene.add(this.cowboyBundleStatue.group);
    this.worldColliders.push(...this.cowboyBundleStatue.getColliders());

    // Dedicated Golden Suit Bundle Statue Pedestal inside The Shop
    this.goldBundleStatue = new GoldBundleStatue(
      new THREE.Vector3(22.8, GROUND_Y, -3.2),
      -0.3,
    );
    this.goldBundleStatue.syncState(
      this.goldBundleUnlocked,
      this.cosmeticState.goldSuit,
    );
    this.scene.add(this.goldBundleStatue.group);
    this.worldColliders.push(...this.goldBundleStatue.getColliders());

    // Interactive Purple Cosmetic Monkey ("moneymoneyGT") Showcase inside The Shop
    this.purpleMonkeyShowcase = new PurpleMonkeyShowcase(
      new THREE.Vector3(25.6, GROUND_Y, -1.8),
      -0.78,
    );
    this.purpleMonkeyShowcase.syncState(this.cosmeticState.purpleMonkey);
    this.scene.add(this.purpleMonkeyShowcase.group);
    this.worldColliders.push(...this.purpleMonkeyShowcase.getColliders());

    // Paid Money ($) -> Rocks ATM Kiosk inside expanded East Shop
    this.shopAtmKiosk = new ShopAtmKiosk(
      new THREE.Vector3(24.9, GROUND_Y, 1.9),
      -2.35,
    );
    this.shopAtmKiosk.syncState(
      this.rocks,
      this.goldBundleUnlocked,
      this.cosmeticState.goldSuit,
      this.money,
    );
    this.scene.add(this.shopAtmKiosk.group);
    this.worldColliders.push(...this.shopAtmKiosk.getColliders());

    // Interactive Chill Shop Boombox on South Shop Pedestal (Click or Touch to Mute/Unmute)
    this.shopBoombox = new ShopBoombox(
      new THREE.Vector3(11.4, GROUND_Y, 2.25),
      2.35,
    );
    this.shopBoombox.syncState(this.shopMusicMuted, false);
    this.scene.add(this.shopBoombox.group);
    this.worldColliders.push(...this.shopBoombox.getColliders());

    // Roasted Turkey Leg Display Pedestal in The Shop
    this.shopTurkeyLeg = new ShopTurkeyLeg(
      new THREE.Vector3(21.0, GROUND_Y, 2.05),
      Math.PI,
    );
    this.scene.add(this.shopTurkeyLeg.group);
    this.worldColliders.push(...this.shopTurkeyLeg.getColliders());

    const musicEl = document.createElement('video');
    musicEl.src = SHOP_MUSIC_URL;
    musicEl.loop = true;
    musicEl.playsInline = true;
    musicEl.preload = 'auto';
    musicEl.muted = this.shopMusicMuted;
    musicEl.volume = 0;
    this.shopMusicEl = musicEl;

    // Mod Room Terminal & Showcase Console inside Mod Room (East next to PvP Arena)
    this.modRoomConsole = new ModRoomConsole(
      new THREE.Vector3(21.4, GROUND_Y, 10.6),
      -Math.PI / 2,
    );
    this.scene.add(this.modRoomConsole.group);
    this.worldColliders.push(...this.modRoomConsole.getColliders());

    // Classic Gorilla Tag "GAME MODES" Board inside Your Room ("Monkey Room" South Wall)
    this.gameModeBoard = new GameModeBoard(
      new THREE.Vector3(-0.2, GROUND_Y, 2.48),
      Math.PI,
    );
    this.scene.add(this.gameModeBoard.group);
    this.worldColliders.push(...this.gameModeBoard.getColliders());

    // Smart Climbing & Juking Forest Bots (Casual + 3-Round Infection)
    this.forestBotManager = new ForestBotManager();
    this.scene.add(this.forestBotManager.group);

    // In-world Gorilla Computer inside Your Room (tucked cleanly left of Mirror)
    this.computer = new GorillaComputer(
      new THREE.Vector3(-2.15, GROUND_Y, -1.95),
      0.44,
      {
        onProfileChange: (profile) => this.applyComputerProfile(profile),
        onRoomJoin: (code) => this.joinRoomCode(code),
        onBannedRoomBlocked: (attempted) => {
          this.playKeyClickSound();
          this.showNotification(
            `BANNED (${this.reportVotes}/10 votes): Cannot join public room ${attempted}!`,
          );
        },
        onKeyPressSound: () => this.playKeyClickSound(),
        onHaptic: (side) => {
          if (this.renderer.xr.isPresenting) {
            this.pulseHaptics(side, 0.28, 14);
          }
        },
      },
    );
    this.computer.setVipUnlocked(this.goldBundleUnlocked);
    this.computer.setModRoomAccess(
      this.playerId,
      this.modRoomUnlocked,
      this.ownerUnlocked,
    );
    this.scene.add(this.computer.group);
    this.worldColliders.push(...this.computer.getColliders());

    this.flameBurstManager = new FlameBurstManager(this.scene);

    // Real-Time Multiplayer WebSocket Client (Room Code based)
    const initProfile = this.computer.getProfile();
    this.multiplayer = new MultiplayerClient(
      this.scene,
      {
        code: this.roomCode,
        playerId: this.playerId,
        name: initProfile.name,
        colorHex: profileToThreeColor(initProfile),
        vip: this.goldBundleUnlocked,
        cosmetics: {
          ...this.cosmeticState,
          flameHammer: this.flameHammerEquipped,
          modStick: this.modStickEquipped,
        },
        rocks: this.rocks,
        zone: this.currentZone,
      },
      {
        onRoomChange: (code, selfId, players, connected) => {
          this.roomCode = code;
          this.mpSelfId = selfId;
          this.mpPlayers = players;
          this.mpConnected = connected;
          this.refreshLeaderboardAndComputer();
        },
        onPvpTagged: (
          attackerId,
          attackerName,
          targetId,
          targetName,
          impulse,
          flamed,
          impactPos,
        ) => {
          if (flamed) {
            this.flameBurstManager.triggerBurst(
              impactPos ? impactPos : this.headWorldPos,
              32,
            );
          }
          if (targetId === this.mpSelfId) {
            this.playerVelocity.set(
              impulse[0],
              Math.max(flamed ? 3.8 : 2.6, impulse[1]),
              impulse[2],
            );
            this.jumpHeight = Math.max(this.jumpHeight, 0.12);
            this.handStates.left.grounded = false;
            this.handStates.right.grounded = false;
            this.playTouchThump(flamed ? 5.2 : 4.0);
            if (this.renderer.xr.isPresenting) {
              this.pulseHaptics('left', flamed ? 0.85 : 0.65, 34);
              this.pulseHaptics('right', flamed ? 0.85 : 0.65, 34);
            }
            this.showNotification(
              flamed
                ? `FLAMED by ${attackerName}'s Flame Hammer!`
                : `Tagged in PvP by ${attackerName}!`,
            );
          } else if (!this.multiplayer.isMuted(attackerId)) {
            this.showNotification(
              flamed
                ? `${attackerName} FLAMED ${targetName}!`
                : `${attackerName} tagged ${targetName}!`,
            );
          }
        },
        onModKicked: (kickerName, impulse) => {
          this.kickedOutBy = kickerName;
          this.playerVelocity.set(impulse[0], Math.max(6.5, impulse[1]), impulse[2]);
          this.jumpHeight = Math.max(this.jumpHeight, 0.3);
          this.handStates.left.grounded = false;
          this.handStates.right.grounded = false;
          this.playTouchThump(6.0);
          if (this.renderer.xr.isPresenting) {
            this.pulseHaptics('left', 1.0, 45);
            this.pulseHaptics('right', 1.0, 45);
            this.renderer.xr.getSession()?.end().catch(() => {
              // Ignore XR session end error
            });
          }
          if (document.pointerLockElement) {
            document.exitPointerLock?.();
          }
          this.lastHudEmitMs = 0;
          this.emitHudNow(false);
          this.showNotification(
            `KICKED OUT OF THE GAME by ${kickerName}'s Moderator Stick!`,
          );
        },
        onModKickNotice: (kickerName, targetName) => {
          this.showNotification(
            `${kickerName} KICKED ${targetName} out of the game with the Moderator Stick!`,
          );
        },
        onModAccessChange: (granted) => {
          this.applyModGranted(granted, false);
        },
        onOwnerAccessChange: (granted) => {
          this.applyOwnerGranted(granted, false);
        },
        onFaceRainbowChange: (granted) => {
          this.rainbowFaceRig.setVisible(this.playerId === '679306' || granted);
        },
        onModerationStateChange: (banned, votes, showAlert) => {
          this.applyBanStatus(banned, votes, showAlert);
        },
        onBanRoomBlocked: (attemptedCode, votes) => {
          this.applyBanStatus(true, votes, false);
          this.playKeyClickSound();
          this.showNotification(
            `BANNED (${votes}/10 votes): Public room ${attemptedCode} is locked!`,
          );
        },
        onReportFeedback: (message) => {
          this.playKeyClickSound();
          this.refreshLeaderboardAndComputer();
          this.showNotification(message);
        },
        onReportNotice: (_targetId, targetName, _reporterName, votes, banned) => {
          this.playCosmeticButtonSound();
          this.refreshLeaderboardAndComputer();
          this.showNotification(
            banned
              ? `${targetName} reached ${votes}/10 votes and is BANNED!`
              : `Vote cast on ${targetName} (${votes}/10 votes)`,
          );
        },
        onRoomsDirectoryChange: (totalOnline, rooms) => {
          this.totalOnlineCount = Math.max(1, totalOnline);
          this.onlineRooms = rooms;
        },
        onRemoteRevolverShoot: (muzzlePos) => {
          const dist = this.headWorldPos.distanceTo(muzzlePos);
          this.playRevolverShotSound(dist);
        },
      },
    );
    void this.fetchRoomDirectoryHttp();

    // Player Head + Cosmetics + Floating Nameplate + Hands
    const headGeo = new THREE.SphereGeometry(HEAD_RADIUS, 28, 20);
    const headMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      roughness: 0.45,
      metalness: 0.05,
      side: THREE.FrontSide,
    });
    this.headMesh = new THREE.Mesh(headGeo, headMat);
    this.headMesh.castShadow = true;
    this.headMesh.receiveShadow = false;
    this.scene.add(this.headMesh);

    this.cosmeticsRig = createCosmeticsRig(HEAD_RADIUS);
    this.cosmeticsRig.setVisible(this.cosmeticState);
    this.headMesh.add(this.cosmeticsRig.group);

    this.rainbowFaceRig = createRainbowFaceTextRig(HEAD_RADIUS);
    this.rainbowFaceRig.setVisible(this.playerId === '679306');
    this.headMesh.add(this.rainbowFaceRig.group);

    this.nameplateCanvas = document.createElement('canvas');
    this.nameplateCanvas.width = 512;
    this.nameplateCanvas.height = 128;
    this.nameplateTex = new THREE.CanvasTexture(this.nameplateCanvas);
    this.nameplateTex.colorSpace = THREE.SRGBColorSpace;
    const nameplateMat = new THREE.SpriteMaterial({
      map: this.nameplateTex,
      transparent: true,
      depthTest: true,
    });
    this.nameplateSprite = new THREE.Sprite(nameplateMat);
    this.nameplateSprite.scale.set(0.68, 0.17, 1);
    this.scene.add(this.nameplateSprite);

    this.modBadgeRig = createModBadgeRig('NONE');
    this.scene.add(this.modBadgeRig.sprite);

    this.vrNotifCanvas = document.createElement('canvas');
    this.vrNotifCanvas.width = 1024;
    this.vrNotifCanvas.height = 224;
    this.vrNotifTex = new THREE.CanvasTexture(this.vrNotifCanvas);
    this.vrNotifTex.colorSpace = THREE.SRGBColorSpace;
    const vrNotifMat = new THREE.SpriteMaterial({
      map: this.vrNotifTex,
      transparent: true,
      depthTest: false,
    });
    this.vrNotifSprite = new THREE.Sprite(vrNotifMat);
    this.vrNotifSprite.scale.set(1.05, 0.23, 1);
    this.vrNotifSprite.renderOrder = 99;
    this.vrNotifSprite.visible = false;
    this.scene.add(this.vrNotifSprite);

    const handGeo = new THREE.SphereGeometry(HAND_RADIUS, 24, 18);
    const makeHandState = (side: 'left' | 'right', colorHex: number): HandState => {
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: 0x38bdf8,
        emissiveIntensity: 0,
        roughness: 0.38,
        metalness: 0.05,
      });
      const mesh = new THREE.Mesh(handGeo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);

      return {
        side,
        active: false,
        initialized: false,
        grounded: false,
        trackingLostTimer: 0,
        ctrlLocalPos: new THREE.Vector3(),
        ctrlLocalQuat: new THREE.Quaternion(),
        rayActive: false,
        rayLocalPos: new THREE.Vector3(),
        rayLocalQuat: new THREE.Quaternion(),
        rayWorldOrigin: new THREE.Vector3(),
        rayWorldDir: new THREE.Vector3(0, 0, -1),
        prevRelLocalPos: new THREE.Vector3(),
        plantedWorldPos: new THREE.Vector3(),
        surfaceNormal: new THREE.Vector3(0, 1, 0),
        worldPos: new THREE.Vector3(),
        prevWorldPos: new THREE.Vector3(),
        worldVel: new THREE.Vector3(),
        hasPrevWorldPos: false,
        gripPressed: false,
        prevGripPressed: false,
        velHistory: [],
        mesh,
      };
    };

    this.handStates = {
      left: makeHandState('left', 0xf97316),
      right: makeHandState('right', 0xfb923c),
    };

    this.flameHammerRig = createFlameHammerRig();
    this.flameHammerRig.setVisible(this.flameHammerEquipped);
    this.handStates.right.mesh.add(this.flameHammerRig.group);

    this.modStickRig = createModStickRig();
    this.modStickRig.setVisible(this.modStickEquipped);
    this.handStates.right.mesh.add(this.modStickRig.group);

    this.campingStickRig = createCampingStickRig();
    this.handStates.right.mesh.add(this.campingStickRig.group);
    this.purpleMonkeyHandRig = createPurpleMonkeyHandRig(1.0);
    this.handStates.right.mesh.add(this.purpleMonkeyHandRig.group);
    this.revolverHandRig = createRevolverHandRig(1.0);
    this.handStates.right.mesh.add(this.revolverHandRig.group);
    this.revolverParticleManager = new RevolverParticleManager(this.scene);
    this.turkeyLegHandRig = createTurkeyLegHandRig(1.0);
    this.handStates.right.mesh.add(this.turkeyLegHandRig.group);
    this.campfireRig = createCampfireRig(this.scene);
    this.marshmallowBurstManager = new MarshmallowBurstManager(this.scene);
    this.brownCrumbBurstManager = new BrownCrumbBurstManager(this.scene);
    this.syncCampingStickVisibility();

    // WebXR Session Controller
    this.xrController = new WebXRController(
      this.renderer,
      this.callbacks.onXRStatusChange,
    );

    this.renderer.xr.addEventListener('sessionstart', this.handleXRSessionStart);
    this.renderer.xr.addEventListener('sessionend', this.handleXRSessionEnd);

    this.bindEvents();
    this.applyComputerProfile(this.computer.getProfile());
    this.refreshLeaderboardAndComputer();
    this.resetPlayer();
    void this.hydrateServerSave();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.desktopCamera);
    }

    this.startLoop();
  }

  public handleXRButtonClick(): void {
    this.unlockAudio();
    this.xrController.handleButtonClick();
  }

  public refreshXRSupport(): void {
    void this.xrController.refreshSupport();
  }

  public saveGameData(showToast = false): void {
    const payload: PersistedSaveData = {
      profile: this.computer.getProfile(),
      cosmetics: {
        ...this.cosmeticState,
        flameHammer: this.flameHammerEquipped,
        modStick: this.modStickEquipped,
      },
      unlockedCosmetics: { ...this.unlockedCosmetics },
      goldBundleUnlocked: this.goldBundleUnlocked,
      cowboyBundleUnlocked: this.cowboyBundleUnlocked,
      rocks: this.rocks,
      money: this.money,
      pvpTags: this.localPvpTags,
      roomCode: this.roomCode,
      hackState: {
        speed: false,
        superJump: false,
        lowGrav: false,
        longArms: false,
      },
      flameHammerUnlocked: this.flameHammerUnlocked,
      modRoomUnlocked: this.modRoomUnlocked,
    };

    const p = this.saveManager.scheduleSave(payload, showToast);
    if (showToast) {
      void p.then((ok) => {
        this.showNotification(
          ok
            ? 'Game Data Saved! (Profile, Cosmetics, Rocks & Gear)'
            : 'Saved locally to device storage!',
        );
      });
    }
  }

  private async hydrateServerSave(): Promise<void> {
    const saveRes = await this.saveManager.fetchServerSave();
    if (this.disposed || !saveRes) return;
    const { data, modGranted, ownerGranted, banned, reportVotes } = saveRes;
    this.isHydratingSave = true;
    try {
      this.applyOwnerGranted(ownerGranted, true);
      this.applyModGranted(modGranted, true);
      this.applyBanStatus(banned, reportVotes, false);
      if (!data) {
        this.syncMultiplayerProfile();
        return;
      }

      if (data.profile) {
        this.computer.applySavedProfile(data.profile);
      }
      this.goldBundleUnlocked = !!data.goldBundleUnlocked;
      saveGoldBundleUnlocked(this.goldBundleUnlocked);
      this.computer.setVipUnlocked(this.goldBundleUnlocked);

      this.cowboyBundleUnlocked = !!data.cowboyBundleUnlocked;
      saveCowboyBundleUnlocked(this.cowboyBundleUnlocked);

      if (typeof data.rocks === 'number' && Number.isFinite(data.rocks)) {
        this.rocks = Math.max(0, Math.floor(data.rocks));
        saveRocks(this.rocks);
      }
      if (typeof data.money === 'number' && Number.isFinite(data.money)) {
        this.money = Math.max(0, Math.floor(data.money));
        saveMoney(this.money);
      }
      if (typeof data.pvpTags === 'number' && Number.isFinite(data.pvpTags)) {
        this.localPvpTags = Math.max(0, Math.floor(data.pvpTags));
      }

      if (data.unlockedCosmetics) {
        this.unlockedCosmetics = {
          topHat: !!data.unlockedCosmetics.topHat,
          shades: !!data.unlockedCosmetics.shades,
          goldShades: !!data.unlockedCosmetics.goldShades || this.goldBundleUnlocked,
          crown: !!data.unlockedCosmetics.crown || this.goldBundleUnlocked,
          propellerCap: !!data.unlockedCosmetics.propellerCap,
          goldSuit: !!data.unlockedCosmetics.goldSuit || this.goldBundleUnlocked,
          campingStick: !!data.unlockedCosmetics.campingStick,
          fez: !!data.unlockedCosmetics.fez,
          purpleMonkey: !!data.unlockedCosmetics.purpleMonkey,
          turkeyLeg: !!data.unlockedCosmetics.turkeyLeg,
          cowboyHat: !!data.unlockedCosmetics.cowboyHat || this.cowboyBundleUnlocked,
          cowboySuit: !!data.unlockedCosmetics.cowboySuit || this.cowboyBundleUnlocked,
          revolver: !!data.unlockedCosmetics.revolver || this.cowboyBundleUnlocked,
        };
        saveUnlockedCosmetics(this.unlockedCosmetics);
      }

      this.flameHammerUnlocked = !!data.flameHammerUnlocked;
      const restoreModHammer =
        !this.banned &&
        this.modRoomUnlocked &&
        !!data.cosmetics?.flameHammer;
      this.flameHammerFromMod = restoreModHammer;
      this.flameHammerEquipped =
        restoreModHammer ||
        (!this.banned &&
          this.currentZone === 'PVP ARENA' &&
          !!data.cosmetics?.flameHammer);
      this.modStickEquipped =
        !this.banned &&
        this.modRoomUnlocked &&
        !!data.cosmetics?.modStick &&
        !this.flameHammerEquipped;
      this.flameHammerRig.setVisible(this.flameHammerEquipped);
      this.modStickRig.setVisible(this.modStickEquipped);

      this.cosmeticState = this.banned
        ? createEmptyCosmeticState()
        : {
            topHat: !!data.cosmetics?.topHat,
            shades: !!data.cosmetics?.shades,
            goldShades: !!data.cosmetics?.goldShades,
            crown: !!data.cosmetics?.crown,
            propellerCap: !!data.cosmetics?.propellerCap,
            goldSuit: !!data.cosmetics?.goldSuit,
            campingStick: !!data.cosmetics?.campingStick,
            fez: !!data.cosmetics?.fez,
            purpleMonkey: !!data.cosmetics?.purpleMonkey,
            turkeyLeg: !!data.cosmetics?.turkeyLeg,
            cowboyHat: !!data.cosmetics?.cowboyHat,
            cowboySuit: !!data.cosmetics?.cowboySuit,
            revolver: !!data.cosmetics?.revolver,
          };
      this.sanitizeEquippedCosmetics();
      saveCosmetics(this.cosmeticState);
      this.syncCampingStickVisibility();

      this.modRoomConsole.syncState({
        flameHammer: this.flameHammerEquipped,
        modStick: this.modStickEquipped,
      });

      this.cosmeticsRig.setVisible(this.cosmeticState);
      this.cosmeticsStand.syncEquippedState(
        this.cosmeticState,
        this.unlockedCosmetics,
      );
      this.goldBundleStatue.syncState(
        this.goldBundleUnlocked,
        this.cosmeticState.goldSuit,
      );
      this.cowboyBundleStatue.syncState(
        this.cowboyBundleUnlocked,
        this.isCowboyBundleEquipped(),
      );
      this.shopAtmKiosk.syncState(
        this.rocks,
        this.goldBundleUnlocked,
        this.cosmeticState.goldSuit,
        this.money,
      );

      const urlInviteCode = loadUrlInviteRoomCode();
      if (!urlInviteCode && typeof data.roomCode === 'string' && data.roomCode.trim()) {
        const cleanRoom = data.roomCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'PUBLIC';
        if (cleanRoom !== this.roomCode) {
          this.roomCode = cleanRoom;
          saveRoomCode(cleanRoom);
        }
      }

      this.applyComputerProfile(this.computer.getProfile());
      const prof = this.computer.getProfile();
      this.multiplayer.joinRoom(this.roomCode, {
        playerId: this.playerId,
        name: prof.name,
        colorHex: profileToThreeColor(prof),
        vip: this.goldBundleUnlocked,
        cosmetics: {
          ...this.cosmeticState,
          flameHammer: this.flameHammerEquipped,
          modStick: this.modStickEquipped,
        },
        rocks: this.rocks,
        zone: this.currentZone,
      });
      this.refreshLeaderboardAndComputer();
    } finally {
      this.isHydratingSave = false;
    }
  }

  private syncOverheadRankBadge(): void {
    const mode: OverheadRankMode =
      this.ownerUnlocked && this.modRoomUnlocked
        ? 'OWNER_MOD'
        : this.ownerUnlocked
          ? 'OWNER'
          : this.modRoomUnlocked
            ? 'MOD'
            : 'NONE';
    this.modBadgeRig.setRank(mode);
  }

  private applyOwnerGranted(granted: boolean, silent = false): void {
    const changed = this.ownerUnlocked !== granted;
    this.ownerUnlocked = granted;
    this.worldMap.setOwnerUnlocked(granted);
    this.computer.setModRoomAccess(this.playerId, this.modRoomUnlocked, granted);
    this.syncOverheadRankBadge();
    this.redrawLocalNameplate(this.computer.getProfile());
    this.refreshLeaderboardAndComputer();
    if (changed && granted) {
      this.ownerPulseCount += 1;
      if (!silent) {
        this.playCosmeticButtonSound();
        this.showNotification(
          `OWNER VERIFIED (ID ${this.playerId}) — OWNER VENT UNLOCKED!`,
        );
      }
    }
  }

  private applyModGranted(granted: boolean, silent = false): void {
    const changed = this.modRoomUnlocked !== granted;
    this.modRoomUnlocked = granted;
    this.worldMap.setModRoomUnlocked(granted);
    this.computer.setModRoomAccess(this.playerId, granted, this.ownerUnlocked);
    this.syncOverheadRankBadge();
    this.redrawLocalNameplate(this.computer.getProfile());
    this.refreshLeaderboardAndComputer();
    if (!granted && this.modStickEquipped) {
      this.modStickEquipped = false;
      this.modStickRig.setVisible(false);
      this.syncCampingStickVisibility();
      this.modRoomConsole.syncState({
        flameHammer: this.flameHammerEquipped,
        modStick: false,
      });
      this.syncMultiplayerProfile();
    }
    if (changed && granted && !silent) {
      this.playCosmeticButtonSound();
      this.showNotification('MOD GRANTED! You now have overhead MOD text & The Stick!');
    }
  }

  private applyBanStatus(
    banned: boolean,
    votes: number,
    showAlert = false,
  ): void {
    const newlyBanned = banned && !this.banned;
    this.banned = banned;
    this.reportVotes = Math.max(0, Math.floor(votes));
    this.computer.setBanStatus(this.banned, this.reportVotes);

    if (this.banned) {
      const hadGear =
        this.flameHammerEquipped ||
        this.modStickEquipped;

      this.cosmeticState = createEmptyCosmeticState();
      this.flameHammerEquipped = false;
      this.modStickEquipped = false;
      this.flameHammerRig.setVisible(false);
      this.modStickRig.setVisible(false);
      this.syncCampingStickVisibility();
      saveCosmetics(this.cosmeticState);
      this.cosmeticsRig.setVisible(this.cosmeticState);
      this.cosmeticsStand.syncEquippedState(
        this.cosmeticState,
        this.unlockedCosmetics,
      );
      this.goldBundleStatue.syncState(this.goldBundleUnlocked, false);
      this.cowboyBundleStatue.syncState(this.cowboyBundleUnlocked, false);
      this.shopAtmKiosk.syncState(
        this.rocks,
        this.goldBundleUnlocked,
        false,
        this.money,
      );
      if (hadGear) {
        this.modRoomConsole.syncState({
          flameHammer: false,
          modStick: false,
        });
      }
      this.applyGorillaAppearance();
    }

    this.redrawLocalNameplate(this.computer.getProfile());
    this.refreshLeaderboardAndComputer();

    if ((newlyBanned || showAlert) && this.banned) {
      this.playKeyClickSound();
      this.showNotification(
        `BANNED (${this.reportVotes}/10 votes)! Cosmetics & Public rooms are disabled.`,
      );
    }
  }

  public handleLeaderboardAction(ev: LeaderboardActionEvent): void {
    if (ev.type === 'mute') {
      this.toggleMutePlayer(ev.playerId, ev.playerName);
    } else if (ev.type === 'hide') {
      this.toggleHidePlayer(ev.playerId, ev.playerName);
    } else {
      this.reportLobbyPlayer(ev.playerId, ev.playerName);
    }
  }

  public toggleMutePlayer(playerId: string, playerName?: string): void {
    if (!playerId || playerId === this.mpSelfId || playerId === 'local') return;
    const nowMuted = this.multiplayer.toggleMute(playerId);
    this.playKeyClickSound();
    this.refreshLeaderboardAndComputer();
    this.showNotification(
      `${nowMuted ? 'Muted' : 'Unmuted'} ${playerName || 'Player'}.`,
    );
  }

  public toggleHidePlayer(playerId: string, playerName?: string): void {
    if (!playerId || playerId === this.mpSelfId || playerId === 'local') return;
    const nowHidden = this.multiplayer.toggleHide(playerId);
    this.playKeyClickSound();
    this.refreshLeaderboardAndComputer();
    this.showNotification(
      `${nowHidden ? 'Hid' : 'Showing'} ${playerName || 'Player'} in lobby.`,
    );
  }

  public reportLobbyPlayer(
    playerId: string,
    playerName?: string,
    reason = 'TOXIC',
  ): void {
    if (!playerId || playerId === this.mpSelfId || playerId === 'local') {
      this.playKeyClickSound();
      this.showNotification('Cannot report yourself!');
      return;
    }
    if (!this.mpConnected) {
      this.playKeyClickSound();
      this.showNotification('Offline — connect to report other players.');
      return;
    }
    const ok = this.multiplayer.reportPlayer(playerId, reason);
    this.playKeyClickSound();
    this.refreshLeaderboardAndComputer();
    if (!ok) {
      this.showNotification(
        `Already reported ${playerName || 'this player'}.`,
      );
    }
  }

  public ownerTogglePlayerMod(
    playerId: string,
    playerName?: string,
    granted = true,
  ): void {
    if (!this.ownerUnlocked) return;
    if (!playerId || playerId === this.mpSelfId || playerId === 'local') return;
    const sent = this.multiplayer.sendOwnerGrantMod(playerId, granted);
    if (sent) {
      this.playCosmeticButtonSound();
      this.showNotification(
        granted
          ? `Granted MOD to ${playerName || 'Player'}!`
          : `Removed MOD from ${playerName || 'Player'}.`,
      );
    }
  }

  public toggleFlameHammer(forceOn?: boolean, fromMod = false): void {
    const next = forceOn !== undefined ? forceOn : !this.flameHammerEquipped;
    if (next && this.banned) {
      this.playKeyClickSound();
      this.showNotification(
        `BANNED (${this.reportVotes}/10 votes): Cosmetics & gear are disabled!`,
      );
      return;
    }
    if (next) {
      this.flameHammerUnlocked = true;
      this.flameHammerFromMod = fromMod;
      if (this.modStickEquipped) {
        this.modStickEquipped = false;
        this.modStickRig.setVisible(false);
      }
    } else {
      this.flameHammerFromMod = false;
    }
    this.flameHammerEquipped = next;
    this.flameHammerRig.setVisible(next);
    this.syncCampingStickVisibility();
    this.modRoomConsole.syncState({
      flameHammer: next,
      modStick: this.modStickEquipped,
    });
    this.syncMultiplayerProfile();
    this.saveGameData(false);
  }

  private isRevolverHeld(): boolean {
    return (
      this.cosmeticState.revolver &&
      !this.flameHammerEquipped &&
      !this.modStickEquipped &&
      !this.cosmeticState.campingStick &&
      !this.cosmeticState.purpleMonkey &&
      !this.cosmeticState.turkeyLeg
    );
  }

  private syncCampingStickVisibility(): void {
    const equipped = this.cosmeticState.campingStick;
    if (!equipped) {
      this.marshmallowState = 'empty';
      this.marshmallowCookProgress = 0;
      this.campfireRig.extinguish();
    }
    const visible =
      equipped && !this.flameHammerEquipped && !this.modStickEquipped;
    this.campingStickRig.setVisible(visible);
    this.campingStickRig.setMarshmallowState(
      this.marshmallowState,
      this.marshmallowCookProgress,
    );
    this.purpleMonkeyHandRig.setVisible(
      this.cosmeticState.purpleMonkey &&
        !this.flameHammerEquipped &&
        !this.modStickEquipped &&
        !equipped,
    );
    this.turkeyLegHandRig.setVisible(
      this.cosmeticState.turkeyLeg &&
        !this.flameHammerEquipped &&
        !this.modStickEquipped &&
        !equipped &&
        !this.cosmeticState.purpleMonkey,
    );
    this.revolverHandRig.setVisible(this.isRevolverHeld());
    this.purpleMonkeyShowcase.syncState(this.cosmeticState.purpleMonkey);
  }

  public eatHeldTurkeyLeg(): void {
    if (!this.cosmeticState.turkeyLeg) {
      this.playKeyClickSound();
      this.showNotification(
        'Equip Turkey Leg at The Shop Cosmetics Counter first!',
      );
      return;
    }
    const ev = this.turkeyLegHandRig.takeBite();
    if (ev) {
      this.handleHeldTurkeyBite(ev);
    }
  }

  public rejoinAfterKick(): void {
    if (!this.kickedOutBy) return;
    this.kickedOutBy = null;
    this.playerRig.position.set(0, GROUND_Y, 0.2);
    this.playerVelocity.set(0, 0, 0);
    this.roomCode = 'PUBLIC';
    saveRoomCode('PUBLIC');
    this.multiplayer.rejoinAfterKick('PUBLIC');
    this.refreshLeaderboardAndComputer();
    this.lastHudEmitMs = 0;
    this.emitHudNow(false);
    this.showNotification('Rejoined Public Lobby!');
  }

  public loadMarshmallowOnStick(): void {
    if (!this.cosmeticState.campingStick) {
      this.playKeyClickSound();
      this.showNotification(
        'Equip Camping Stick at The Shop Counter first!',
      );
      return;
    }
    if (this.marshmallowState === 'cooked') {
      this.playKeyClickSound();
      this.showNotification(
        'Your marshmallow is already toasted! Bring it to your face or click Eat!',
      );
      return;
    }
    this.marshmallowState = 'raw';
    this.marshmallowCookProgress = 0;
    this.campingStickRig.setMarshmallowState('raw', 0);
    this.playMarshmallowPopSound(false);
    if (this.renderer.xr.isPresenting) {
      this.pulseHaptics('right', 0.38, 18);
    }
    this.showNotification(
      'Marshmallow skewered! Click A (VR) or Campfire button, then roast it in the fire!',
    );
  }

  public toggleCampfire(): void {
    if (!this.cosmeticState.campingStick) {
      this.playKeyClickSound();
      this.showNotification(
        'Equip Camping Stick at The Shop Counter first!',
      );
      return;
    }
    if (this.renderer.xr.isPresenting) {
      this.vrCamera.getWorldDirection(this._campForward);
      this._campForward.y = 0;
      if (this._campForward.lengthSq() < 1e-4) {
        this._campForward.set(0, 0, -1);
      } else {
        this._campForward.normalize();
      }
    } else {
      this._campForward.set(
        -Math.sin(this.orbitYaw),
        0,
        -Math.cos(this.orbitYaw),
      );
    }

    const targetX = this.headWorldPos.x + this._campForward.x * 0.95;
    const targetZ = this.headWorldPos.z + this._campForward.z * 0.95;
    const floorY = Math.max(GROUND_Y, this.headWorldPos.y - this.eyeToFloor);

    if (this.campfireRig.isActive()) {
      this.campfireRig.getFireCenterWorld(this._campfireCenterPos);
      const dist = Math.hypot(
        this._campfireCenterPos.x - this.headWorldPos.x,
        this._campfireCenterPos.z - this.headWorldPos.z,
      );
      if (dist > 2.2) {
        this.campfireRig.placeAt(targetX, floorY, targetZ);
        this.playMarshmallowPopSound(false);
        this.showNotification('Moved Campfire in front of you!');
      } else {
        this.campfireRig.extinguish();
        this.playKeyClickSound();
        this.showNotification('Campfire packed up!');
      }
    } else {
      this.campfireRig.placeAt(targetX, floorY, targetZ);
      this.playMarshmallowPopSound(false);
      this.showNotification(
        'Campfire lit! Put your Marshmallow Stick into the fire to cook!',
      );
    }
    if (this.renderer.xr.isPresenting) {
      this.pulseHaptics('right', 0.45, 22);
    }
  }

  public eatMarshmallow(): void {
    if (!this.cosmeticState.campingStick || this.marshmallowState === 'empty') {
      this.playKeyClickSound();
      this.showNotification(
        'Grab a marshmallow from your Backpack Bowl onto your stick first!',
      );
      return;
    }
    if (
      this.marshmallowState === 'raw' ||
      (this.marshmallowState === 'cooking' && this.marshmallowCookProgress < 0.99)
    ) {
      this.playKeyClickSound();
      this.showNotification(
        'Hold your marshmallow in the Campfire until it finishes cooking!',
      );
      return;
    }

    if (this.renderer.xr.isPresenting) {
      this.vrCamera.getWorldDirection(this._campForward);
    } else {
      this._campForward.set(
        -Math.sin(this.orbitYaw),
        0,
        -Math.cos(this.orbitYaw),
      );
    }
    this._campForward.y = 0;
    if (this._campForward.lengthSq() < 1e-4) {
      this._campForward.set(0, 0, -1);
    } else {
      this._campForward.normalize();
    }

    this._campTipPos
      .copy(this.headWorldPos)
      .addScaledVector(this._campForward, 0.18);
    this._campTipPos.y -= 0.04;

    this.marshmallowBurstManager.triggerEatBurst(this._campTipPos, 30);
    this.playEatingSound();
    if (this.renderer.xr.isPresenting) {
      this.pulseHaptics('right', 0.65, 32);
    }

    this.marshmallowState = 'empty';
    this.marshmallowCookProgress = 0;
    this.campingStickRig.setMarshmallowState('empty', 0);
    this.showNotification(
      'Mmmm! Ate your toasted marshmallow! Grab another from your Backpack Bowl!',
    );
  }

  private teleportToPvpArena(side?: 'left' | 'right'): void {
    this.pvpPortalCooldown = 1.8;
    this.jumpHeight = 0.62;
    this._headMoveVec
      .copy(this.headLocalPos)
      .applyQuaternion(this.playerRig.quaternion);
    this.playerRig.position.set(
      9.0 - this._headMoveVec.x,
      GROUND_Y + this.eyeToFloor + this.jumpHeight - this._headMoveVec.y,
      9.35 - this._headMoveVec.z,
    );
    this.playerVelocity.set(0, 0, 0);
    this.rigVelHistory.length = 0;
    this.denormalizedVelocityAverage.set(0, 0, 0);
    for (const h of [this.handStates.left, this.handStates.right]) {
      h.grounded = false;
      h.initialized = false;
      h.velHistory.length = 0;
    }
    this.worldMap.openPvpBarrier();
    this.headWorldPos.set(
      9.0,
      GROUND_Y + this.eyeToFloor + this.jumpHeight,
      9.35,
    );
    this.headMesh.position.copy(this.headWorldPos);
    this.currentZone = 'PVP ARENA';
    this.leaderboard.setCurrentZone('PVP ARENA');
    this.plazaLeaderboard.setCurrentZone('PVP ARENA');
    if (!this.banned) {
      this.toggleFlameHammer(true, false);
    }
    this.refreshLeaderboardAndComputer();
    this.playCosmeticButtonSound();
    if (this.renderer.xr.isPresenting) {
      if (side) {
        this.pulseHaptics(side, 0.55, 22);
      } else {
        this.pulseHaptics('left', 0.55, 22);
        this.pulseHaptics('right', 0.55, 22);
      }
    }
    this.showNotification(
      this.banned
        ? 'Teleported to PvP Arena! (Flame Hammer disabled while banned)'
        : 'Teleported to PvP Arena! Flame Hammer Equipped!',
    );
  }

  private teleportToPlazaFromPvp(side?: 'left' | 'right'): void {
    this.pvpPortalCooldown = 1.8;
    this.jumpHeight = 0.2;
    this._headMoveVec
      .copy(this.headLocalPos)
      .applyQuaternion(this.playerRig.quaternion);
    this.playerRig.position.set(
      9.0 - this._headMoveVec.x,
      GROUND_Y + this.eyeToFloor + this.jumpHeight - this._headMoveVec.y,
      4.1 - this._headMoveVec.z,
    );
    this.playerVelocity.set(0, 0, 0);
    this.rigVelHistory.length = 0;
    this.denormalizedVelocityAverage.set(0, 0, 0);
    for (const h of [this.handStates.left, this.handStates.right]) {
      h.grounded = false;
      h.initialized = false;
      h.velHistory.length = 0;
    }
    this.worldMap.openPvpBarrier();
    this.headWorldPos.set(
      9.0,
      GROUND_Y + this.eyeToFloor + this.jumpHeight,
      4.1,
    );
    this.headMesh.position.copy(this.headWorldPos);
    this.currentZone = 'PLAZA';
    this.leaderboard.setCurrentZone('PLAZA');
    this.plazaLeaderboard.setCurrentZone('PLAZA');
    if (this.flameHammerEquipped && !this.flameHammerFromMod) {
      this.toggleFlameHammer(false);
    }
    this.refreshLeaderboardAndComputer();
    this.playCosmeticButtonSound();
    if (this.renderer.xr.isPresenting) {
      if (side) {
        this.pulseHaptics(side, 0.55, 22);
      } else {
        this.pulseHaptics('left', 0.55, 22);
        this.pulseHaptics('right', 0.55, 22);
      }
    }
    this.showNotification('Teleported back to Plaza! (Flame Hammer unequipped)');
  }

  private teleportToForest(side?: 'left' | 'right'): void {
    this.pvpPortalCooldown = 1.6;
    this.forestReturnPadCooldown = 1.8;
    this.jumpHeight = 0.15;
    this._headMoveVec
      .copy(this.headLocalPos)
      .applyQuaternion(this.playerRig.quaternion);
    this.playerRig.position.set(
      6.6 - this._headMoveVec.x,
      GROUND_Y + this.eyeToFloor + this.jumpHeight - this._headMoveVec.y,
      -9.8 - this._headMoveVec.z,
    );
    this.playerVelocity.set(0, 0, 0);
    this.rigVelHistory.length = 0;
    this.denormalizedVelocityAverage.set(0, 0, 0);
    for (const h of [this.handStates.left, this.handStates.right]) {
      h.grounded = false;
      h.initialized = false;
      h.velHistory.length = 0;
    }
    this.headWorldPos.set(
      6.6,
      GROUND_Y + this.eyeToFloor + this.jumpHeight,
      -9.8,
    );
    this.headMesh.position.copy(this.headWorldPos);
    this.currentZone = 'FOREST';
    this.leaderboard.setCurrentZone('FOREST');
    this.plazaLeaderboard.setCurrentZone('FOREST');
    if (this.flameHammerEquipped && !this.flameHammerFromMod) {
      this.toggleFlameHammer(false);
    }
    this.refreshLeaderboardAndComputer();
    this.playCosmeticButtonSound();
    if (this.renderer.xr.isPresenting) {
      if (side) this.pulseHaptics(side, 0.55, 22);
      else {
        this.pulseHaptics('left', 0.55, 22);
        this.pulseHaptics('right', 0.55, 22);
      }
    }
  }

  public teleportToMonkeyRoom(
    side?: 'left' | 'right',
    customMsg?: string,
  ): void {
    this.pvpPortalCooldown = 1.6;
    this.forestReturnPadCooldown = 1.8;
    this.infectionVictoryTimer = 0;
    this.forestBotManager.stop();
    this.gameModeBoard.setState(this.selectedBoardMode, null);

    this.jumpHeight = 0.08;
    this._headMoveVec
      .copy(this.headLocalPos)
      .applyQuaternion(this.playerRig.quaternion);
    this.playerRig.position.set(
      0 - this._headMoveVec.x,
      GROUND_Y + this.eyeToFloor + this.jumpHeight - this._headMoveVec.y,
      0.2 - this._headMoveVec.z,
    );
    this.playerVelocity.set(0, 0, 0);
    this.rigVelHistory.length = 0;
    this.denormalizedVelocityAverage.set(0, 0, 0);
    for (const h of [this.handStates.left, this.handStates.right]) {
      h.grounded = false;
      h.initialized = false;
      h.velHistory.length = 0;
    }
    this.headWorldPos.set(
      0,
      GROUND_Y + this.eyeToFloor + this.jumpHeight,
      0.2,
    );
    this.headMesh.position.copy(this.headWorldPos);
    this.currentZone = 'YOUR ROOM';
    this.leaderboard.setCurrentZone('YOUR ROOM');
    this.plazaLeaderboard.setCurrentZone('YOUR ROOM');
    this.refreshLeaderboardAndComputer();
    this.playCosmeticButtonSound();
    if (this.renderer.xr.isPresenting) {
      if (side) this.pulseHaptics(side, 0.55, 22);
      else {
        this.pulseHaptics('left', 0.55, 22);
        this.pulseHaptics('right', 0.55, 22);
      }
    }
    this.lastHudEmitMs = 0;
    this.emitHudNow(this.renderer.xr.isPresenting);
    this.showNotification(
      customMsg || 'Returned to Monkey Room! Pick CASUAL or INFECTION on the board.',
    );
  }

  public handleGameModeInput(
    key: GameModeId | 'PREV' | 'NEXT',
    side?: 'left' | 'right',
  ): void {
    const order: GameModeId[] = ['CASUAL', 'INFECTION', 'HUNT', 'PAINTBRAWL'];
    let targetMode: GameModeId;
    if (key === 'PREV' || key === 'NEXT') {
      const idx = order.indexOf(this.selectedBoardMode);
      const step = key === 'PREV' ? -1 : 1;
      targetMode = order[(idx + step + order.length) % order.length];
      this.selectedBoardMode = targetMode;
      this.playKeyClickSound();
      if (side && this.renderer.xr.isPresenting) {
        this.pulseHaptics(side, 0.35, 16);
      }
      if (targetMode === 'HUNT' || targetMode === 'PAINTBRAWL') {
        this.gameModeBoard.setState(
          targetMode,
          this.forestBotManager.getMode() === 'NONE'
            ? null
            : this.forestBotManager.getMode() === 'CASUAL'
              ? 'CASUAL'
              : 'INFECTION',
        );
        this.showNotification(`${targetMode} Mode is COMING SOON! Pick CASUAL or INFECTION.`);
        return;
      }
    } else {
      targetMode = key;
      this.selectedBoardMode = targetMode;
    }

    if (targetMode === 'HUNT' || targetMode === 'PAINTBRAWL') {
      this.playKeyClickSound();
      this.gameModeBoard.setState(
        targetMode,
        this.forestBotManager.getMode() === 'NONE'
          ? null
          : this.forestBotManager.getMode() === 'CASUAL'
            ? 'CASUAL'
            : 'INFECTION',
      );
      if (side && this.renderer.xr.isPresenting) {
        this.pulseHaptics(side, 0.3, 14);
      }
      this.showNotification(`${targetMode} Mode is COMING SOON!`);
      return;
    }

    if (targetMode === 'CASUAL') {
      this.infectionVictoryTimer = 0;
      this.forestBotManager.startCasual();
      this.gameModeBoard.setState('CASUAL', 'CASUAL');
      this.teleportToForest(side);
      this.showNotification(
        'CASUAL MODE — Respawned in Forest! Wall climb freely or use the Teleporter to go back.',
      );
    } else {
      this.infectionVictoryTimer = 0;
      this.forestBotManager.startInfection(1);
      this.gameModeBoard.setState('INFECTION', 'INFECTION');
      this.teleportToForest(side);
      this.showNotification(
        'INFECTION ROUND 1/3 — Tag all 4 smart climbing & juking bots!',
      );
    }
    this.lastHudEmitMs = 0;
    this.emitHudNow(this.renderer.xr.isPresenting);
  }

  private handleBotTagged(ev: BotTagEvent, side?: 'left' | 'right'): void {
    this.flameBurstManager.triggerBurst(ev.botPos, ev.victory ? 42 : 24);
    this.playTouchThump(ev.victory ? 5.6 : 4.6);
    if (this.renderer.xr.isPresenting) {
      this.pulseHaptics(side || 'right', ev.victory ? 0.85 : 0.6, 26);
    }

    if (ev.victory) {
      this.money += 10;
      this.rocks += 2;
      saveMoney(this.money);
      saveRocks(this.rocks);
      this.shopAtmKiosk.syncState(
        this.rocks,
        this.goldBundleUnlocked,
        this.cosmeticState.goldSuit,
        this.money,
      );
      this.refreshLeaderboardAndComputer();
      this.saveGameData(false);
      this.infectionVictoryTimer = 2.2;
      this.showNotification(
        'FINAL ROUND 3 CLEARED! Tagged all bots (+$10 & +2 Rocks)! Returning to Monkey Room...',
      );
    } else if (ev.roundCleared) {
      this.playCosmeticButtonSound();
      this.showNotification(
        `ROUND ${ev.round}/3 CLEARED! Get ready for Round ${ev.round + 1}/3...`,
      );
    } else {
      this.showNotification(
        `Tagged ${ev.botName}! (${ev.remainingInRound} left in Round ${ev.round}/3)`,
      );
    }
    this.lastHudEmitMs = 0;
    this.emitHudNow(this.renderer.xr.isPresenting);
  }

  public toggleModStick(forceOn?: boolean): void {
    const next = forceOn !== undefined ? forceOn : !this.modStickEquipped;
    if (next && !this.modRoomUnlocked) {
      this.playKeyClickSound();
      this.showNotification(
        `Mod access required! Tell your ID (${this.playerId}) to the owner.`,
      );
      return;
    }
    if (next && this.flameHammerEquipped) {
      this.flameHammerEquipped = false;
      this.flameHammerRig.setVisible(false);
    }
    this.modStickEquipped = next;
    this.modStickRig.setVisible(next);
    this.syncCampingStickVisibility();
    this.modRoomConsole.syncState({
      flameHammer: this.flameHammerEquipped,
      modStick: next,
    });
    this.syncMultiplayerProfile();
    this.saveGameData(false);
  }

  private handleModRoomAction(action: ModRoomAction): void {
    if (action === 'saveData') {
      this.playCosmeticButtonSound();
      this.saveGameData(true);
      return;
    }
    this.playCosmeticButtonSound();
    if (action === 'flameHammer') {
      this.toggleFlameHammer(undefined, true);
      this.showNotification(
        this.flameHammerEquipped
          ? 'Flame Hammer Equipped on Right Hand!'
          : 'Flame Hammer Unequipped.',
      );
    } else if (action === 'modStick') {
      this.toggleModStick();
      this.showNotification(
        this.modStickEquipped
          ? 'The Stick Equipped! Swing at players to KICK them!'
          : 'The Stick Unequipped.',
      );
    } else if (action === 'reset') {
      this.flameHammerEquipped = false;
      this.flameHammerFromMod = false;
      this.modStickEquipped = false;
      this.flameHammerRig.setVisible(false);
      this.modStickRig.setVisible(false);
      this.syncCampingStickVisibility();
      this.modRoomConsole.syncState({ flameHammer: false, modStick: false });
      this.syncMultiplayerProfile();
      this.saveGameData(false);
      this.showNotification('Unequipped Mod Gear!');
    }
  }

  private handleOwnerVentInteract(
    target: 'vent' | 'aura',
    side?: 'left' | 'right',
  ): void {
    const inVR = this.renderer.xr.isPresenting;
    if (side && inVR) {
      this.pulseHaptics(side, 0.45, 22);
    }
    if (!this.ownerUnlocked) {
      this.playKeyClickSound();
      this.showNotification(
        `OWNER VENT LOCKED! Only Owner ID 119356 can enter (Your ID: ${this.playerId}).`,
      );
      return;
    }

    this.playCosmeticButtonSound();
    if (target === 'vent') {
      this.worldMap.toggleOwnerVent();
      this.ownerPulseCount += 1;
      this.flameBurstManager.triggerBurst(this.headWorldPos, 20);
      this.showNotification('OWNER VENT ACTIVATED — Welcome Owner!');
      return;
    }

    this.ownerPulseCount += 1;
    this.flameBurstManager.triggerBurst(this.headWorldPos, 28);
    this.showNotification('OWNER VAULT AURA ACTIVATED!');
  }

  public joinRoomCode(code: string): void {
    const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'PUBLIC';
    const isPubCode =
      clean === 'PUBLIC' ||
      clean === 'PVP' ||
      clean === 'SHOP' ||
      clean === 'TAG1' ||
      clean.startsWith('PUB');
    if (this.banned && isPubCode) {
      this.playKeyClickSound();
      this.showNotification(
        `BANNED (${this.reportVotes}/10 votes): Cannot join public room ${clean}! Enter a private code.`,
      );
      return;
    }
    this.roomCode = clean;
    saveRoomCode(clean);
    const p = this.computer.getProfile();
    this.multiplayer.joinRoom(clean, {
      playerId: this.playerId,
      name: p.name,
      colorHex: profileToThreeColor(p),
      vip: this.goldBundleUnlocked,
      cosmetics: {
        ...this.cosmeticState,
        flameHammer: this.flameHammerEquipped,
        modStick: this.modStickEquipped,
      },
      rocks: this.rocks,
      zone: this.currentZone,
    });
    this.refreshLeaderboardAndComputer();
    this.refreshRoomDirectory();
    this.saveGameData(false);
    this.showNotification(`Joined Room Code: ${clean}`);
  }

  public hostFriendRoom(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    const code = `FR${suffix}`;
    this.joinRoomCode(code);
    return code;
  }

  public refreshRoomDirectory(): void {
    this.multiplayer.requestRoomDirectory();
    void this.fetchRoomDirectoryHttp();
  }

  private async fetchRoomDirectoryHttp(): Promise<void> {
    try {
      const res = await fetch('/api/rooms');
      if (!res.ok || this.disposed) return;
      const body = (await res.json()) as {
        totalOnline?: number;
        rooms?: RoomDirectoryEntry[];
      };
      if (typeof body.totalOnline === 'number') {
        this.totalOnlineCount = Math.max(1, body.totalOnline);
      }
      if (Array.isArray(body.rooms)) {
        this.onlineRooms = body.rooms;
      }
    } catch {
      // Ignore transient HTTP room directory poll failure
    }
  }

  private sanitizeEquippedCosmetics(): void {
    const keys = Object.keys(this.cosmeticState) as CosmeticId[];
    let changed = false;
    for (const k of keys) {
      if (this.cosmeticState[k] && !this.unlockedCosmetics[k]) {
        this.cosmeticState[k] = false;
        changed = true;
      }
    }
    if (changed) {
      saveCosmetics(this.cosmeticState);
    }
  }

  public handleAtmAction(action: AtmAction): void {
    const price = action === 'buy_rocks_15' ? 12 : 5;
    const rockGain = action === 'buy_rocks_15' ? 15 : 5;

    if (this.money < price) {
      this.playKeyClickSound();
      this.showNotification(
        `Need $${price} to buy +${rockGain} Rocks! Grab Cash ($) in the Big Forest or tag in PvP!`,
      );
      return;
    }

    this.money -= price;
    this.rocks += rockGain;
    saveMoney(this.money);
    saveRocks(this.rocks);
    this.shopAtmKiosk.syncState(
      this.rocks,
      this.goldBundleUnlocked,
      this.cosmeticState.goldSuit,
      this.money,
    );
    this.syncMultiplayerProfile();
    this.refreshLeaderboardAndComputer();
    this.saveGameData(false);
    this.playCosmeticButtonSound();
    this.showNotification(
      `Paid $${price} -> Bought +${rockGain} Rocks! ($${this.money} left | ${this.rocks} Rocks)`,
    );
  }

  private refreshLeaderboardAndComputer(): void {
    const p = this.computer.getProfile();
    const list: NetPlayerState[] =
      this.mpPlayers.length > 0
        ? this.mpPlayers
        : [
            {
              id: 'local',
              name: p.name,
              colorHex: profileToThreeColor(p),
              vip: this.goldBundleUnlocked,
              mod: this.modRoomUnlocked,
              owner: this.ownerUnlocked,
              reportVotes: this.reportVotes,
              banned: this.banned,
              cosmetics: {
                ...this.cosmeticState,
                flameHammer: this.flameHammerEquipped,
                modStick: this.modStickEquipped,
              },
              zone: this.currentZone,
              pvpTags: this.localPvpTags,
              rocks: this.rocks,
              headPos: [this.headWorldPos.x, this.headWorldPos.y, this.headWorldPos.z],
              headQuat: [0, 0, 0, 1],
              leftPos: [0, 0, 0],
              leftActive: false,
              rightPos: [0, 0, 0],
              rightActive: false,
            },
          ];

    const mutedIds = this.multiplayer.getMutedIds();
    const hiddenIds = this.multiplayer.getHiddenIds();
    const reportedIds = this.multiplayer.getReportedIds();
    const resolvedSelfId = this.mpPlayers.length > 0 ? this.mpSelfId : 'local';

    const boardPayload = {
      roomCode: this.roomCode,
      connected: this.mpConnected,
      currentZone: this.currentZone,
      selfId: resolvedSelfId,
      players: list,
      mutedIds,
      hiddenIds,
      reportedIds,
    };

    this.leaderboard.updateData(boardPayload);
    this.plazaLeaderboard.updateData(boardPayload);
    this.computer.setRoomStatus({
      roomCode: this.roomCode,
      onlineCount: Math.max(1, list.length),
      connected: this.mpConnected,
      zone: this.currentZone,
      rocks: this.rocks,
      money: this.money,
    });
  }

  private syncMultiplayerProfile(): void {
    if (!this.multiplayer) return;
    const p = this.computer.getProfile();
    this.multiplayer.updateProfile({
      playerId: this.playerId,
      name: p.name,
      colorHex: profileToThreeColor(p),
      vip: this.goldBundleUnlocked,
      cosmetics: {
        ...this.cosmeticState,
        flameHammer: this.flameHammerEquipped,
        modStick: this.modStickEquipped,
      },
      rocks: this.rocks,
      zone: this.currentZone,
    });
  }

  private isCowboyBundleEquipped(): boolean {
    return (
      this.cosmeticState.cowboyHat &&
      this.cosmeticState.cowboySuit &&
      this.cosmeticState.revolver
    );
  }

  public activateCowboyBundle(): void {
    if (this.banned) {
      this.playKeyClickSound();
      this.showNotification(
        `BANNED (${this.reportVotes}/10 votes): You cannot equip cosmetics!`,
      );
      return;
    }
    const firstUnlock = !this.cowboyBundleUnlocked;
    const bundleCost = 8;
    if (firstUnlock) {
      if (this.rocks < bundleCost) {
        this.playKeyClickSound();
        this.showNotification(
          `Need ${bundleCost} Rocks for Cowboy Bundle! Pay $ at the ATM in The Shop.`,
        );
        return;
      }
      this.rocks -= bundleCost;
      saveRocks(this.rocks);
      this.cowboyBundleUnlocked = true;
      saveCowboyBundleUnlocked(true);
      this.unlockedCosmetics = {
        ...this.unlockedCosmetics,
        cowboyHat: true,
        cowboySuit: true,
        revolver: true,
      };
      saveUnlockedCosmetics(this.unlockedCosmetics);
      this.cosmeticState = {
        ...this.cosmeticState,
        cowboyHat: true,
        cowboySuit: true,
        revolver: true,
        goldSuit: false,
        campingStick: false,
        purpleMonkey: false,
        turkeyLeg: false,
        topHat: false,
        propellerCap: false,
        fez: false,
      };
      this.showNotification(
        `Purchased Cowboy Bundle for ${bundleCost} Rocks! Press F/Trigger to shoot particles & B to spin 2s!`,
      );
    } else {
      const nextOn = !this.isCowboyBundleEquipped();
      this.cosmeticState = {
        ...this.cosmeticState,
        cowboyHat: nextOn,
        cowboySuit: nextOn,
        revolver: nextOn,
        goldSuit: nextOn ? false : this.cosmeticState.goldSuit,
        campingStick: nextOn ? false : this.cosmeticState.campingStick,
        purpleMonkey: nextOn ? false : this.cosmeticState.purpleMonkey,
        turkeyLeg: nextOn ? false : this.cosmeticState.turkeyLeg,
        topHat: nextOn ? false : this.cosmeticState.topHat,
        propellerCap: nextOn ? false : this.cosmeticState.propellerCap,
        fez: nextOn ? false : this.cosmeticState.fez,
      };
      this.showNotification(
        nextOn
          ? 'Equipped Cowboy Bundle (Hat + Suit + 3D Revolver)! Shoot (Trigger/F) · Spin 2s (B)!'
          : 'Unequipped Cowboy Bundle.',
      );
    }
    this.syncCosmeticsAndAppearance(false);
  }

  public shootRevolver(): void {
    if (!this.isRevolverHeld()) {
      this.playKeyClickSound();
      this.showNotification(
        'Equip the Cowboy Bundle at The Shop to hold the 3D Revolver!',
      );
      return;
    }
    this.revolverHandRig.triggerShoot();
    this.revolverHandRig.getMuzzleWorldPosAndDir(
      this._revolverMuzzlePos,
      this._revolverMuzzleDir,
    );
    this.revolverParticleManager.triggerShotBurst(
      this._revolverMuzzlePos,
      this._revolverMuzzleDir,
    );
    this.playRevolverShotSound(0);
    if (this.renderer.xr.isPresenting) {
      this.pulseHaptics('right', 0.45, 22);
    }
    this.multiplayer.sendRevolverShoot(
      this._revolverMuzzlePos,
      this._revolverMuzzleDir,
    );
  }

  public spinRevolver(): void {
    if (!this.isRevolverHeld()) {
      this.playKeyClickSound();
      this.showNotification(
        'Equip the Cowboy Bundle at The Shop to spin the 3D Revolver!',
      );
      return;
    }
    const started = this.revolverHandRig.triggerSpin();
    if (started) {
      this.playRevolverSpinSound();
      if (this.renderer.xr.isPresenting) {
        this.pulseHaptics('right', 0.3, 18);
      }
      this.multiplayer.sendRevolverSpin();
    }
  }

  public activateGoldBundle(): void {
    if (this.banned) {
      this.playKeyClickSound();
      this.showNotification(
        `BANNED (${this.reportVotes}/10 votes): You cannot equip cosmetics!`,
      );
      return;
    }
    const firstUnlock = !this.goldBundleUnlocked;
    const bundleCost = 5;
    if (firstUnlock) {
      if (this.rocks < bundleCost) {
        this.playKeyClickSound();
        this.showNotification(
          `Need ${bundleCost} Rocks for Golden Suit Bundle! Pay $ at the ATM in The Shop.`,
        );
        return;
      }
      this.rocks -= bundleCost;
      saveRocks(this.rocks);
      this.goldBundleUnlocked = true;
      saveGoldBundleUnlocked(true);
      this.unlockedCosmetics = {
        ...this.unlockedCosmetics,
        goldSuit: true,
        crown: true,
        goldShades: true,
      };
      saveUnlockedCosmetics(this.unlockedCosmetics);
      this.computer.setVipUnlocked(true);
      this.cosmeticState = {
        ...this.cosmeticState,
        goldSuit: true,
        crown: true,
        goldShades: true,
        shades: false,
        cowboySuit: false,
      };
      this.showNotification(
        `Purchased Golden Suit Bundle for ${bundleCost} Rocks!`,
      );
    } else {
      const nextOn = !this.cosmeticState.goldSuit;
      this.cosmeticState = {
        ...this.cosmeticState,
        goldSuit: nextOn,
        crown: nextOn,
        goldShades: nextOn,
        shades: nextOn ? false : this.cosmeticState.shades,
        cowboySuit: nextOn ? false : this.cosmeticState.cowboySuit,
      };
    }
    this.syncCosmeticsAndAppearance(firstUnlock);
  }

  public toggleCosmetic(id: CosmeticId): void {
    if (this.banned) {
      this.playKeyClickSound();
      this.showNotification(
        `BANNED (${this.reportVotes}/10 votes): You cannot equip cosmetics!`,
      );
      return;
    }
    if (
      (id === 'goldSuit' || id === 'goldShades' || id === 'crown') &&
      !this.goldBundleUnlocked
    ) {
      this.activateGoldBundle();
      return;
    }
    if (
      (id === 'cowboyHat' || id === 'cowboySuit' || id === 'revolver') &&
      !this.cowboyBundleUnlocked
    ) {
      this.activateCowboyBundle();
      return;
    }

    let justPurchased = false;
    let purchasedLabel = '';
    let purchasedCost = 0;

    if (!this.unlockedCosmetics[id]) {
      const def = COSMETIC_DEFS.find((d) => d.id === id);
      const cost = def?.cost ?? 3;
      const label = def?.label ?? id.toUpperCase();
      if (this.rocks < cost) {
        this.playKeyClickSound();
        this.showNotification(
          `Need ${cost} Rocks to buy ${label}! Pay $ at the ATM or tag in PvP.`,
        );
        return;
      }
      this.rocks -= cost;
      saveRocks(this.rocks);
      this.unlockedCosmetics = {
        ...this.unlockedCosmetics,
        [id]: true,
      };
      saveUnlockedCosmetics(this.unlockedCosmetics);
      justPurchased = true;
      purchasedLabel = label;
      purchasedCost = cost;
    }

    const nextVal = justPurchased ? true : !this.cosmeticState[id];
    const nextState: CosmeticState = {
      ...this.cosmeticState,
      [id]: nextVal,
    };
    if (id === 'goldShades' && nextVal) {
      nextState.shades = false;
    } else if (id === 'shades' && nextVal) {
      nextState.goldShades = false;
    } else if (id === 'cowboySuit' && nextVal) {
      nextState.goldSuit = false;
    } else if (id === 'goldSuit' && nextVal) {
      nextState.cowboySuit = false;
    } else if (id === 'purpleMonkey' && nextVal) {
      nextState.campingStick = false;
      nextState.turkeyLeg = false;
      nextState.revolver = false;
    } else if (id === 'campingStick' && nextVal) {
      nextState.purpleMonkey = false;
      nextState.turkeyLeg = false;
      nextState.revolver = false;
    } else if (id === 'turkeyLeg' && nextVal) {
      nextState.campingStick = false;
      nextState.purpleMonkey = false;
      nextState.revolver = false;
    } else if (id === 'revolver' && nextVal) {
      nextState.campingStick = false;
      nextState.purpleMonkey = false;
      nextState.turkeyLeg = false;
    }

    this.cosmeticState = nextState;
    this.syncCosmeticsAndAppearance(false);
    if (justPurchased) {
      this.showNotification(
        `Purchased ${purchasedLabel} for ${purchasedCost} Rocks! Equipped! (${this.rocks} Rocks left)`,
      );
    } else if (id === 'purpleMonkey' && nextVal) {
      this.showNotification(
        'Equipped Purple Monkey (moneymoneyGT) on your blue hand — run to make it move!',
      );
    } else if (id === 'turkeyLeg' && nextVal) {
      this.showNotification(
        'Equipped Turkey Leg! Bring it to your mouth or press E to eat (regenerates in 3s with BOOM)!',
      );
    } else if (id === 'revolver' && nextVal) {
      this.showNotification(
        'Equipped 3D Revolver! Click/Trigger (F) to shoot particles, press B to spin 2s!',
      );
    }
  }

  private syncCosmeticsAndAppearance(refreshNameplate: boolean): void {
    saveCosmetics(this.cosmeticState);
    this.cosmeticsRig.setVisible(this.cosmeticState);
    this.syncCampingStickVisibility();
    this.cosmeticsStand.syncEquippedState(
      this.cosmeticState,
      this.unlockedCosmetics,
    );
    this.goldBundleStatue.syncState(
      this.goldBundleUnlocked,
      this.cosmeticState.goldSuit,
    );
    this.cowboyBundleStatue.syncState(
      this.cowboyBundleUnlocked,
      this.isCowboyBundleEquipped(),
    );
    this.shopAtmKiosk.syncState(
      this.rocks,
      this.goldBundleUnlocked,
      this.cosmeticState.goldSuit,
      this.money,
    );
    if (refreshNameplate) {
      this.applyComputerProfile(this.computer.getProfile());
    } else {
      this.applyGorillaAppearance();
    }
    this.syncMultiplayerProfile();
    this.refreshLeaderboardAndComputer();
    this.saveGameData(false);
    this.playCosmeticButtonSound();
  }

  public setDesktopComputerTyping(active: boolean): void {
    this.computer.setDesktopTypingActive(active);
    this.callbacks.onComputerTypingChange(active);
  }

  private showNotification(message: string): void {
    const ctx = this.vrNotifCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 1024, 224);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
      if (typeof ctx.roundRect === 'function') {
        ctx.beginPath();
        ctx.roundRect(16, 16, 992, 192, 28);
        ctx.fill();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 6;
        ctx.stroke();
      } else {
        ctx.fillRect(16, 16, 992, 192);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 6;
        ctx.strokeRect(16, 16, 992, 192);
      }
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 30px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('NOTIFICATION • GOLDEN SUIT BUNDLE [VIP]', 512, 74);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 40px sans-serif';
      ctx.fillText(message, 512, 146);
    }
    this.vrNotifTex.needsUpdate = true;
    this.vrNotifTimer = 4.5;
    this.vrNotifSprite.visible = true;
    this.callbacks.onNotification(message);
  }

  private applyGorillaAppearance(): void {
    const profile = this.computer.getProfile();
    if (this.cosmeticState.goldSuit) {
      this.headMesh.material.color.setHex(0xfacc15);
      this.headMesh.material.metalness = 0.88;
      this.headMesh.material.roughness = 0.18;
      this.headMesh.material.emissive.setHex(0x713f12);
      this.headMesh.material.emissiveIntensity = 0.22;

      for (const side of ['left', 'right'] as const) {
        const mat = this.handStates[side].mesh.material;
        mat.color.setHex(0xfacc15);
        mat.metalness = 0.88;
        mat.roughness = 0.18;
      }
    } else {
      const colorHex = profileToThreeColor(profile);
      this.headMesh.material.color.setHex(colorHex);
      this.headMesh.material.metalness = 0.05;
      this.headMesh.material.roughness = 0.45;
      this.headMesh.material.emissive.setHex(0x000000);
      this.headMesh.material.emissiveIntensity = 0;

      for (const side of ['left', 'right'] as const) {
        const mat = this.handStates[side].mesh.material;
        mat.color.setHex(colorHex);
        mat.metalness = 0.05;
        mat.roughness = 0.38;
        mat.emissive.setHex(0x38bdf8);
      }
    }
  }

  private redrawLocalNameplate(profile: ComputerProfile): void {
    this.nameplateSprite.visible = profile.showNameplate;
    const hasVip = this.goldBundleUnlocked;
    const isMod = this.modRoomUnlocked;
    const isOwner = this.ownerUnlocked;
    const isBanned = this.banned;
    const hasTag = isBanned || isOwner || isMod || hasVip;
    this.nameplateSprite.scale.set(
      hasTag ? 0.84 : 0.68,
      hasTag ? 0.21 : 0.17,
      1,
    );
    const ctx = this.nameplateCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 512, 128);
      ctx.fillStyle = isBanned
        ? 'rgba(42, 6, 8, 0.94)'
        : isOwner
          ? 'rgba(8, 5, 10, 0.95)'
          : isMod
            ? 'rgba(12, 4, 14, 0.92)'
            : hasVip
              ? 'rgba(30, 20, 4, 0.9)'
              : 'rgba(15, 23, 42, 0.82)';
      const strokeColor = isBanned
        ? '#ef4444'
        : isOwner
          ? '#fde047'
          : isMod
            ? '#ff2e63'
            : hasVip
              ? '#facc15'
              : '#38bdf8';
      if (typeof ctx.roundRect === 'function') {
        ctx.beginPath();
        ctx.roundRect(18, 16, 476, 96, 22);
        ctx.fill();
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = hasTag ? 6 : 4;
        ctx.stroke();
      } else {
        ctx.fillRect(18, 16, 476, 96);
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = hasTag ? 6 : 4;
        ctx.strokeRect(18, 16, 476, 96);
      }

      if (hasTag) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isBanned
          ? '#fca5a5'
          : isOwner
            ? '#fde047'
            : isMod
              ? '#ff4d6d'
              : '#fde047';
        ctx.font = 'bold 26px monospace';
        const tag = isBanned
          ? `⛔ BANNED (${this.reportVotes}/10)`
          : isOwner && isMod
            ? hasVip
              ? '♛ OWNER • ★ MOD ★ • VIP'
              : '♛ OWNER • ★ MOD ★ ♛'
            : isOwner
              ? hasVip
                ? '♛ OWNER • VIP ♛'
                : '♛ OWNER ♛'
              : isMod && hasVip
                ? '★ MOD • VIP ★'
                : isMod
                  ? '★ MOD ★'
                  : '★ VIP ★';
        ctx.fillText(tag, 256, 40);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 40px monospace';
        ctx.fillText(profile.name, 256, 82);
      } else {
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 48px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(profile.name, 256, 65);
      }
    }
    this.nameplateTex.needsUpdate = true;
  }

  private applyGraphicsSettings(profile: ComputerProfile): void {
    const prevSmooth = this.graphicsSmoothMode;
    this.graphicsSmoothMode = profile.smoothMode;
    this.graphicsShadowsEnabled = profile.shadowsEnabled;
    this.graphicsMirrorMode = profile.mirrorMode;

    const targetDpr = this.isSoftwareGl
      ? 1
      : profile.smoothMode
        ? 0.85
        : Math.min(window.devicePixelRatio || 1, 1.5);
    if (
      !this.renderer.xr.isPresenting &&
      Math.abs(this.appliedPixelRatio - targetDpr) > 0.01
    ) {
      this.appliedPixelRatio = targetDpr;
      this.renderer.setPixelRatio(targetDpr);
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.renderer.setSize(w, h);
    }

    const shadowsOn =
      !this.isSoftwareGl && profile.shadowsEnabled && !profile.smoothMode;
    this.renderer.shadowMap.enabled = shadowsOn;
    this.sunLight.castShadow = shadowsOn;
    this.renderer.shadowMap.needsUpdate = true;

    this.mirrorReflector.visible = profile.mirrorMode !== 'OFF';
    if (profile.mirrorMode !== 'OFF') {
      const mSize = profile.mirrorMode === 'ECO' ? 512 : 1024;
      const rt = this.mirrorReflector.getRenderTarget();
      rt.setSize(mSize, mSize);
      rt.texture.minFilter = THREE.LinearFilter;
      rt.texture.magFilter = THREE.LinearFilter;
      rt.texture.generateMipmaps = false;
    }
    this.worldMap.setMirrorPerformanceMode(profile.mirrorMode);

    this.modBadgeRig.setLowCostMode(profile.smoothMode);
    this.rainbowFaceRig.setLowCostMode(profile.smoothMode);
    this.multiplayer.setLowCostMode(profile.smoothMode);

    if (this.hasAppliedGraphicsOnce && prevSmooth !== profile.smoothMode) {
      this.showNotification(
        profile.smoothMode
          ? 'SMOOTH MODE ON — Lag fixed (shadows off, fast mirrors & smooth scaling)!'
          : 'SMOOTH MODE OFF — High quality visuals restored!',
      );
    }
    this.hasAppliedGraphicsOnce = true;
  }

  private applyComputerProfile(profile: ComputerProfile): void {
    this.applyGraphicsSettings(profile);
    this.applyGorillaAppearance();
    this.redrawLocalNameplate(profile);
    this.syncMultiplayerProfile();
    this.refreshLeaderboardAndComputer();
    if (!this.isHydratingSave) {
      this.saveGameData(false);
    }
  }

  public resetPlayer(): void {
    this.jumpHeight = 0;
    this.playerRig.position.set(
      0,
      GROUND_Y + this.eyeToFloor - this.headLocalPos.y,
      0,
    );
    this.playerRig.rotation.set(0, 0, 0);
    this.playerVelocity.set(0, 0, 0);
    this.rigVelHistory.length = 0;
    this.denormalizedVelocityAverage.set(0, 0, 0);
    for (const h of [this.handStates.left, this.handStates.right]) {
      h.initialized = false;
      h.grounded = false;
      h.hasPrevWorldPos = false;
      h.velHistory.length = 0;
    }
  }

  private updateHandWorldVelocities(dt: number): void {
    for (const h of [this.handStates.left, this.handStates.right]) {
      if (h.active && h.hasPrevWorldPos && dt > 0.0001) {
        h.worldVel
          .copy(h.worldPos)
          .sub(h.prevWorldPos)
          .divideScalar(dt);
      } else {
        h.worldVel.set(0, 0, 0);
      }
      if (h.active) {
        h.prevWorldPos.copy(h.worldPos);
        h.hasPrevWorldPos = true;
      } else {
        h.hasPrevWorldPos = false;
      }
      h.prevGripPressed = h.gripPressed;
    }
  }

  private unlockAudio(): void {
    try {
      if (!this.audioCtx) {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (Ctx) this.audioCtx = new Ctx();
      } else if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }

      if (this.audioCtx && !this.footstepBuffer && !this.footstepLoading) {
        this.footstepLoading = true;
        const ctx = this.audioCtx;
        this.footstepBytesPromise
          .then((buf) => (buf ? ctx.decodeAudioData(buf.slice(0)) : null))
          .then((decoded) => {
            if (decoded && !this.disposed) {
              this.footstepBuffer = decoded;
            }
          })
          .catch(() => {
            // Keep synthesized thump fallback
          });
      }

      if (
        this.audioCtx &&
        !this.cosmeticButtonBuffer &&
        !this.cosmeticButtonLoading
      ) {
        this.cosmeticButtonLoading = true;
        const ctx = this.audioCtx;
        this.cosmeticButtonBytesPromise
          .then((buf) => (buf ? ctx.decodeAudioData(buf.slice(0)) : null))
          .then((decoded) => {
            if (decoded && !this.disposed) {
              this.cosmeticButtonBuffer = decoded;
            }
          })
          .catch(() => {
            // Keep synthesized click fallback
          });
      }

      if (
        this.audioCtx &&
        !this.computerKeyBuffer &&
        !this.computerKeyLoading
      ) {
        this.computerKeyLoading = true;
        const ctx = this.audioCtx;
        this.computerKeyBytesPromise
          .then((buf) => (buf ? ctx.decodeAudioData(buf.slice(0)) : null))
          .then((decoded) => {
            if (decoded && !this.disposed) {
              this.computerKeyBuffer = decoded;
            }
          })
          .catch(() => {
            // Keep synthesized key click fallback
          });
      }

      if (
        this.audioCtx &&
        !this.turkeyEatBuffer &&
        !this.turkeyEatLoading
      ) {
        this.turkeyEatLoading = true;
        const ctx = this.audioCtx;
        this.turkeyEatBytesPromise
          .then((buf) => (buf ? ctx.decodeAudioData(buf.slice(0)) : null))
          .then((decoded) => {
            if (decoded && !this.disposed) {
              this.turkeyEatBuffer = decoded;
            }
          })
          .catch(() => {
            // Keep synthesized eat fallback
          });
      }
      this.syncShopMusicMedia(true);
    } catch {
      // Ignore audio errors
    }
  }

  public toggleShopMusicMute(): void {
    this.shopMusicMuted = !this.shopMusicMuted;
    saveShopMusicMuted(this.shopMusicMuted);
    this.unlockAudio();
    this.playCosmeticButtonSound();
    this.syncShopMusicMedia(true);
    this.showNotification(
      this.shopMusicMuted
        ? 'Shop Boombox MUTED.'
        : 'Shop Boombox UNMUTED — Playing "Through The Crown"!',
    );
  }

  private getShopMusicTargetVolume(): number {
    if (this.shopMusicMuted) return 0;
    const x = this.headWorldPos.x;
    const z = this.headWorldPos.z;
    const dx = Math.max(0, 9.6 - x, x - 17.6);
    const dz = Math.max(0, -5.5 - z, z - 3.45);
    const dist = Math.hypot(dx, dz);
    if (dist <= 0.001 || this.currentZone === 'THE SHOP') {
      return 0.42;
    }
    if (dist >= 6.0) {
      return 0;
    }
    return 0.42 * Math.pow(1 - dist / 6.0, 1.6);
  }

  private syncShopMusicMedia(forcePlayAttempt = false, dt = 0.016): void {
    const el = this.shopMusicEl;
    if (!el || this.disposed) return;

    const targetVol = this.getShopMusicTargetVolume();
    const rate = Math.min(1, Math.max(0.05, dt * 4.5));
    this.shopMusicVolume += (targetVol - this.shopMusicVolume) * rate;
    if (Math.abs(targetVol - this.shopMusicVolume) < 0.003) {
      this.shopMusicVolume = targetVol;
    }

    const shouldPlay = !this.shopMusicMuted && this.shopMusicVolume > 0.003;
    this.shopBoombox.syncState(
      this.shopMusicMuted,
      !this.shopMusicMuted && targetVol > 0.01,
    );

    if (!shouldPlay) {
      el.muted = true;
      el.volume = 0;
      if (!el.paused) {
        el.pause();
      }
      return;
    }

    el.muted = false;
    el.volume = Math.max(0, Math.min(1, this.shopMusicVolume));
    if (el.paused) {
      const nowMs = performance.now();
      if (forcePlayAttempt || nowMs - this.shopMusicPlayAttemptMs > 600) {
        this.shopMusicPlayAttemptMs = nowMs;
        el.play().catch(() => {
          // Will start automatically on next user gesture
        });
      }
    }
  }

  private playCosmeticButtonSound(): void {
    try {
      this.unlockAudio();
      if (!this.audioCtx) return;
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      if (this.cosmeticButtonBuffer) {
        const src = this.audioCtx.createBufferSource();
        const gain = this.audioCtx.createGain();
        src.buffer = this.cosmeticButtonBuffer;
        gain.gain.value = 0.6;
        src.connect(gain);
        gain.connect(this.audioCtx.destination);
        src.start();
        return;
      }
      this.playKeyClickSound();
    } catch {
      // Ignore audio errors
    }
  }

  private playTouchThump(speed: number): void {
    try {
      if (!this.audioCtx) return;
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      if (this.footstepBuffer) {
        const src = this.audioCtx.createBufferSource();
        const gain = this.audioCtx.createGain();
        src.buffer = this.footstepBuffer;
        src.playbackRate.value = 0.92 + Math.random() * 0.22;
        gain.gain.value = Math.min(0.55, 0.14 + speed * 0.06);
        src.connect(gain);
        gain.connect(this.audioCtx.destination);
        src.start();
        return;
      }

      const now = this.audioCtx.currentTime;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      const vol = Math.min(0.1, 0.02 + speed * 0.015);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.06);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    } catch {
      // Ignore audio errors
    }
  }

  private playKeyClickSound(): void {
    try {
      this.unlockAudio();
      if (!this.audioCtx) return;
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      if (this.computerKeyBuffer) {
        const src = this.audioCtx.createBufferSource();
        const gain = this.audioCtx.createGain();
        src.buffer = this.computerKeyBuffer;
        src.playbackRate.value = 0.96 + Math.random() * 0.08;
        gain.gain.value = 0.58;
        src.connect(gain);
        gain.connect(this.audioCtx.destination);
        src.start();
        return;
      }

      const now = this.audioCtx.currentTime;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(680 + Math.random() * 140, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.032);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.04);
    } catch {
      // Ignore audio errors
    }
  }

  private playMarshmallowPopSound(cookedChime = false): void {
    try {
      this.unlockAudio();
      if (!this.audioCtx) return;
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      const now = this.audioCtx.currentTime;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      if (cookedChime) {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(660, now);
        osc.frequency.setValueAtTime(880, now + 0.08);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.3);
      } else {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(640, now + 0.06);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.08);
      }
    } catch {
      // Ignore audio errors
    }
  }

  private playCampfireSizzleSound(): void {
    try {
      if (!this.audioCtx) return;
      if (this.audioCtx.state === 'suspended') return;
      const ctx = this.audioCtx;
      const len = Math.floor(ctx.sampleRate * 0.045);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 3200 + Math.random() * 1400;
      filter.Q.value = 2.2;
      const gain = ctx.createGain();
      gain.gain.value = 0.08;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
    } catch {
      // Ignore audio errors
    }
  }

  private playEatingSound(): void {
    try {
      this.unlockAudio();
      if (!this.audioCtx) return;
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      const ctx = this.audioCtx;
      const baseTime = ctx.currentTime;
      const biteOffsets = [0, 0.14, 0.28];

      for (const offset of biteOffsets) {
        const t = baseTime + offset;
        const len = Math.floor(ctx.sampleRate * 0.085);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          const env = Math.sin((i / len) * Math.PI);
          ch[i] = (Math.random() * 2 - 1) * env;
        }

        const noiseSrc = ctx.createBufferSource();
        noiseSrc.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1450, t);
        bp.frequency.exponentialRampToValueAtTime(680, t + 0.08);
        bp.Q.value = 1.6;
        const noiseGain = ctx.createGain();
        noiseGain.gain.setValueAtTime(0.24, t);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
        noiseSrc.connect(bp);
        bp.connect(noiseGain);
        noiseGain.connect(ctx.destination);
        noiseSrc.start(t);

        const chewOsc = ctx.createOscillator();
        const chewGain = ctx.createGain();
        chewOsc.type = 'triangle';
        chewOsc.frequency.setValueAtTime(220, t);
        chewOsc.frequency.exponentialRampToValueAtTime(115, t + 0.075);
        chewGain.gain.setValueAtTime(0.16, t);
        chewGain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
        chewOsc.connect(chewGain);
        chewGain.connect(ctx.destination);
        chewOsc.start(t);
        chewOsc.stop(t + 0.085);
      }
    } catch {
      // Ignore audio errors
    }
  }

  private stopTurkeyEatAudio(): void {
    try {
      if (this.turkeyEatSource) {
        const src = this.turkeyEatSource;
        const gain = this.turkeyEatGain;
        this.turkeyEatSource = null;
        this.turkeyEatGain = null;
        if (gain && this.audioCtx) {
          const now = this.audioCtx.currentTime;
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.015);
          src.stop(now + 0.02);
        } else {
          src.stop();
        }
      }
    } catch {
      this.turkeyEatSource = null;
      this.turkeyEatGain = null;
    }
  }

  private playTurkeyEatSound(biteIndex: number, isLastBite: boolean): void {
    try {
      this.unlockAudio();
      this.stopTurkeyEatAudio();
      if (!this.audioCtx) return;
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }

      const playDecoded = (buf: AudioBuffer) => {
        if (!this.audioCtx || this.disposed) return;
        this.stopTurkeyEatAudio();
        const ctx = this.audioCtx;
        const now = ctx.currentTime;
        const totalDur = buf.duration;

        // Slice cleanly per bite; cut short cleanly on the very last bite
        let offset = 0.04;
        let playDur = 0.48;
        if (biteIndex === 1) {
          offset = 0.55;
          playDur = 0.44;
        } else if (isLastBite || biteIndex >= 2) {
          offset = 1.04;
          playDur = 0.27;
        }
        offset = Math.min(offset, Math.max(0, totalDur - 0.18));
        playDur = Math.min(playDur, Math.max(0.12, totalDur - offset));

        const src = ctx.createBufferSource();
        src.buffer = buf;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.55, now);
        const fadeStart = Math.max(0.04, playDur - 0.03);
        gain.gain.setValueAtTime(0.55, now + fadeStart);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + playDur);

        src.connect(gain);
        gain.connect(ctx.destination);
        this.turkeyEatSource = src;
        this.turkeyEatGain = gain;

        src.onended = () => {
          if (this.turkeyEatSource === src) {
            this.turkeyEatSource = null;
            this.turkeyEatGain = null;
          }
        };
        src.start(now, offset, playDur + 0.01);
      };

      if (this.turkeyEatBuffer) {
        playDecoded(this.turkeyEatBuffer);
        return;
      }

      const ctx = this.audioCtx;
      this.turkeyEatBytesPromise
        .then((raw) => (raw ? ctx.decodeAudioData(raw.slice(0)) : null))
        .then((decoded) => {
          if (decoded && !this.disposed) {
            this.turkeyEatBuffer = decoded;
            playDecoded(decoded);
          } else {
            this.playEatingSound();
          }
        })
        .catch(() => {
          this.playEatingSound();
        });
    } catch {
      // Ignore audio errors
    }
  }

  private playTurkeyBoomSound(): void {
    try {
      this.unlockAudio();
      this.stopTurkeyEatAudio();
      if (!this.audioCtx) return;
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      const ctx = this.audioCtx;
      const now = ctx.currentTime;

      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(150, now);
      subOsc.frequency.exponentialRampToValueAtTime(34, now + 0.48);
      subGain.gain.setValueAtTime(0.52, now);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
      subOsc.connect(subGain);
      subGain.connect(ctx.destination);
      subOsc.start(now);
      subOsc.stop(now + 0.54);

      const punchOsc = ctx.createOscillator();
      const punchGain = ctx.createGain();
      punchOsc.type = 'triangle';
      punchOsc.frequency.setValueAtTime(220, now);
      punchOsc.frequency.exponentialRampToValueAtTime(48, now + 0.22);
      punchGain.gain.setValueAtTime(0.32, now);
      punchGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      punchOsc.connect(punchGain);
      punchGain.connect(ctx.destination);
      punchOsc.start(now);
      punchOsc.stop(now + 0.26);

      const len = Math.floor(ctx.sampleRate * 0.48);
      const noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.35);
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1750, now);
      lp.frequency.exponentialRampToValueAtTime(210, now + 0.46);
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.45, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
      noiseSrc.connect(lp);
      lp.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noiseSrc.start(now);
    } catch {
      // Ignore audio errors
    }
  }

  private playRevolverShotSound(distance = 0): void {
    try {
      const att = distance <= 1 ? 1 : Math.max(0, 1 - distance / 26);
      if (att <= 0.02) return;
      this.unlockAudio();
      if (!this.audioCtx) return;
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      const ctx = this.audioCtx;
      const now = ctx.currentTime;

      const punch = ctx.createOscillator();
      const punchGain = ctx.createGain();
      punch.type = 'triangle';
      punch.frequency.setValueAtTime(240, now);
      punch.frequency.exponentialRampToValueAtTime(52, now + 0.11);
      punchGain.gain.setValueAtTime(0.32 * att, now);
      punchGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      punch.connect(punchGain);
      punchGain.connect(ctx.destination);
      punch.start(now);
      punch.stop(now + 0.13);

      const len = Math.floor(ctx.sampleRate * 0.16);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1750, now);
      bp.frequency.exponentialRampToValueAtTime(520, now + 0.15);
      bp.Q.value = 1.1;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.45 * att, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      src.connect(bp);
      bp.connect(g);
      g.connect(ctx.destination);
      src.start(now);
    } catch {
      // Ignore audio errors
    }
  }

  private playRevolverSpinSound(): void {
    try {
      this.unlockAudio();
      if (!this.audioCtx) return;
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      const ctx = this.audioCtx;
      const now = ctx.currentTime;
      for (let i = 0; i < 6; i++) {
        const t = now + 0.14 + i * 0.24;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1080 + (i % 3) * 140, t);
        osc.frequency.exponentialRampToValueAtTime(620, t + 0.045);
        g.gain.setValueAtTime(0.085, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.055);
      }
    } catch {
      // Ignore audio errors
    }
  }

  private handleTurkeyBite = (
    ev: TurkeyBiteEvent,
    side?: 'left' | 'right',
  ): void => {
    this.playTurkeyEatSound(ev.biteIndex, ev.isLastBite);
    if (side) {
      this.pulseHaptics(
        side,
        ev.isLastBite ? 0.55 : 0.34,
        ev.isLastBite ? 32 : 20,
      );
    }
    if (ev.isLastBite) {
      this.showNotification(
        'Turkey Leg eaten! Regenerating in 3 seconds...',
      );
    }
  };

  private handleHeldTurkeyBite = (
    ev: TurkeyHandBiteEvent,
    side: 'left' | 'right' = 'right',
  ): void => {
    this.brownCrumbBurstManager.triggerBurst(
      ev.worldPos,
      ev.isLastBite ? 42 : 28,
      1.0,
    );
    this.playTurkeyEatSound(ev.biteIndex, ev.isLastBite);
    if (this.renderer.xr.isPresenting) {
      this.pulseHaptics(
        side,
        ev.isLastBite ? 0.55 : 0.34,
        ev.isLastBite ? 32 : 20,
      );
    }
    if (ev.isLastBite) {
      this.showNotification('Turkey Leg eaten! Regenerating in 3 seconds...');
    }
  };

  private handleHeldTurkeyBoom = (worldPos: THREE.Vector3): void => {
    this.brownCrumbBurstManager.triggerBurst(worldPos, 56, 1.75);
    this.playTurkeyBoomSound();
    if (this.renderer.xr.isPresenting) {
      this.pulseHaptics('right', 0.65, 42);
    }
    this.showNotification('BOOM! Fresh Turkey Leg regenerated!');
  };

  private handleTurkeyBoom = (worldPos: THREE.Vector3): void => {
    this.playTurkeyBoomSound();
    const headPos = this.headWorldPos;
    const dist = headPos.distanceTo(worldPos);
    if (dist < 4.5) {
      this.pulseHaptics('left', 0.65, 45);
      this.pulseHaptics('right', 0.65, 45);
    }
    if (dist < 1.9) {
      this.playerVelocity.y = Math.max(this.playerVelocity.y, 2.4);
      const pushDir = this._pushVel.copy(headPos).sub(worldPos);
      pushDir.y = 0;
      if (pushDir.lengthSq() > 0.0001) {
        pushDir.normalize().multiplyScalar(2.6);
        this.playerVelocity.x += pushDir.x;
        this.playerVelocity.z += pushDir.z;
      }
      this.showNotification('BOOM! Fresh Turkey Leg regenerated!');
    }
  };

  private pulseHaptics(
    side: 'left' | 'right',
    strength = 0.25,
    durationMs = 18,
  ): void {
    try {
      const session = this.renderer.xr.getSession();
      if (!session) return;
      for (const source of session.inputSources) {
        if (source.handedness === side && source.gamepad) {
          const actuators = (
            source.gamepad as Gamepad & {
              hapticActuators?: Array<{
                pulse: (v: number, d: number) => Promise<boolean>;
              }>;
            }
          ).hapticActuators;
          if (actuators && actuators.length > 0) {
            Promise.resolve(actuators[0].pulse(strength, durationMs)).catch(
              () => {},
            );
          }
        }
      }
    } catch {
      // Ignore haptic errors
    }
  }

  private handleXRSessionStart = (): void => {
    this.unlockAudio();
    this.setDesktopComputerTyping(false);
    this.eyeToFloor = DEFAULT_EYE_TO_FLOOR;
    this.resetPlayer();
    try {
      const xrAny = this.renderer.xr as unknown as { setFoveation?: (level: number) => void };
      xrAny.setFoveation?.(1);
    } catch {
      // Ignore unsupported foveation on desktop polyfills
    }
    if (this.isSoftwareGl) {
      if (this.softFrameId) {
        clearTimeout(this.softFrameId);
        this.softFrameId = 0;
      }
      this.renderer.setAnimationLoop(this.onXRAnimationFrame);
    }
  };

  private handleXRSessionEnd = (): void => {
    this.prevRightBPressed = false;
    this.prevWorldTriggerR = false;
    this.prevWorldTriggerL = false;
    this.handStates.left.gripPressed = false;
    this.handStates.left.prevGripPressed = false;
    this.handStates.right.gripPressed = false;
    this.handStates.right.prevGripPressed = false;
    this.eyeToFloor = DEFAULT_EYE_TO_FLOOR;
    this.resetPlayer();
    if (this.isSoftwareGl) {
      this.renderer.setAnimationLoop(null);
      this.scheduleSoftwareTick();
    }
  };

  // ===========================================================================
  // Event Binding (Desktop Input + Resize)
  // ===========================================================================
  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.renderer.xr.isPresenting) return;
    this.unlockAudio();

    if (this.computer.isDesktopTypingActive()) {
      const wasActive = this.computer.handleDesktopKeyboardEvent(e);
      if (wasActive && !this.computer.isDesktopTypingActive()) {
        this.callbacks.onComputerTypingChange(false);
      }
      return;
    }

    const code = e.code;
    this.keys.add(code);
    if (code === 'Space' && this.desktopJumpTimer <= 0 && !e.repeat) {
      this.desktopJumpTimer = 0.18;
    }
    if (code === 'KeyR') {
      this.eyeToFloor = DEFAULT_EYE_TO_FLOOR;
      this.resetPlayer();
    }
    if (code === 'KeyB' && !e.repeat && this.isRevolverHeld()) {
      this.spinRevolver();
      return;
    }
    if (code === 'KeyF' && !e.repeat && this.isRevolverHeld()) {
      this.shootRevolver();
      return;
    }
    if (code === 'KeyE' && !e.repeat) {
      if (
        this.shopTurkeyLeg.canEat() &&
        this.headWorldPos.distanceTo(this.shopTurkeyLeg.getWorldCenter()) <
          2.4
      ) {
        const ev = this.shopTurkeyLeg.takeBite();
        if (ev) {
          this.handleTurkeyBite(ev);
          return;
        }
      }
      if (
        this.cosmeticState.turkeyLeg &&
        !this.flameHammerEquipped &&
        !this.modStickEquipped &&
        this.turkeyLegHandRig.canEat()
      ) {
        this.eatHeldTurkeyLeg();
        return;
      }
    }
    if (this.cosmeticState.campingStick && !e.repeat) {
      if (code === 'KeyC' || (code === 'KeyA' && e.shiftKey)) {
        this.toggleCampfire();
      } else if (code === 'KeyE') {
        if (this.marshmallowState === 'cooked') {
          this.eatMarshmallow();
        } else {
          this.loadMarshmallowOnStick();
        }
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onWebGLContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.renderer.xr.isPresenting) return;
    this.unlockAudio();
    this.downPointerX = e.clientX;
    this.downPointerY = e.clientY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    if (e.button === 2 || e.button === 1) {
      this.isOrbitDragging = true;
    } else if (e.button === 0) {
      this.isHandDragging = true;
      this.dragHandSide = e.shiftKey ? 'right' : 'left';
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.renderer.xr.isPresenting) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    if (this.isOrbitDragging) {
      this.orbitYaw -= dx * 0.006;
      this.orbitPitch = THREE.MathUtils.clamp(
        this.orbitPitch + dy * 0.006,
        -0.15,
        1.25,
      );
    } else if (this.isHandDragging) {
      const target = this.desktopHandTarget[this.dragHandSide];
      const cosY = Math.cos(this.orbitYaw);
      const sinY = Math.sin(this.orbitYaw);
      const moveScale = 0.0045;
      target.x += dx * cosY * moveScale;
      target.z += -dx * sinY * moveScale;
      target.y = THREE.MathUtils.clamp(
        target.y - dy * moveScale,
        -this.eyeToFloor - 0.25,
        0.35,
      );
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    const moved = Math.hypot(
      e.clientX - this.downPointerX,
      e.clientY - this.downPointerY,
    );
    const wasLeftClick = e.button === 0 && this.isHandDragging && moved < 12;
    this.isOrbitDragging = false;
    this.isHandDragging = false;

    if (wasLeftClick && !this.renderer.xr.isPresenting) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        this._menuRaycaster.setFromCamera(
          new THREE.Vector2(ndcX, ndcY),
          this.desktopCamera,
        );
        const ray = this._menuRaycaster.ray;

        const gateHit = this.worldMap.raycastGateHit(ray.origin, ray.direction);
        if (gateHit === 'outer') {
          this.teleportToPvpArena();
          return;
        }
        if (gateHit === 'inner') {
          this.teleportToPlazaFromPvp();
          return;
        }

        if (this.worldMap.raycastModDoorHit(ray.origin, ray.direction)) {
          this.playCosmeticButtonSound();
          this.showNotification(
            this.modRoomUnlocked
              ? 'Mod Room Unlocked! Walk right in!'
              : `Mod Room LOCKED! Check ID (${this.playerId}) on Computer & send to owner.`,
          );
          return;
        }

        const ownerHit = this.worldMap.raycastOwnerVentHit(
          ray.origin,
          ray.direction,
        );
        if (ownerHit) {
          this.handleOwnerVentInteract(ownerHit);
          return;
        }

        const forestRetHit = this.worldMap.raycastForestReturnHit(
          ray.origin,
          ray.direction,
        );
        if (forestRetHit) {
          this.teleportToMonkeyRoom();
          return;
        }

        const modeHit = this.gameModeBoard.raycastHit(ray.origin, ray.direction);
        if (modeHit) {
          this.handleGameModeInput(modeHit);
          return;
        }

        const botTagHit = this.forestBotManager.raycastTag(
          ray.origin,
          ray.direction,
          3.1,
        );
        if (botTagHit) {
          this.handleBotTagged(botTagHit);
          return;
        }

        const modHit = this.modRoomConsole.raycastHit(ray.origin, ray.direction);
        if (modHit) {
          this.handleModRoomAction(modHit);
          return;
        }

        const atmHit = this.shopAtmKiosk.raycastHit(ray.origin, ray.direction);
        if (atmHit) {
          this.handleAtmAction(atmHit);
          return;
        }

        if (this.goldBundleStatue.raycastHit(ray.origin, ray.direction)) {
          this.activateGoldBundle();
          return;
        }

        if (this.cowboyBundleStatue.raycastHit(ray.origin, ray.direction)) {
          this.activateCowboyBundle();
          return;
        }

        if (this.purpleMonkeyShowcase.raycastHit(ray.origin, ray.direction)) {
          this.toggleCosmetic('purpleMonkey');
          return;
        }

        const cosHit = this.cosmeticsStand.raycastHit(ray.origin, ray.direction);
        if (cosHit) {
          this.toggleCosmetic(cosHit);
          return;
        }

        if (this.shopBoombox.raycastHit(ray.origin, ray.direction)) {
          this.toggleShopMusicMute();
          return;
        }

        if (this.shopTurkeyLeg.raycastHit(ray.origin, ray.direction)) {
          const ev = this.shopTurkeyLeg.takeBite();
          if (ev) {
            this.handleTurkeyBite(ev);
          }
          return;
        }

        if (this.cosmeticState.campingStick) {
          const bowlHits = this._menuRaycaster.intersectObjects(
            this.cosmeticsRig.getBackpackBowlHitTargets(),
            false,
          );
          if (bowlHits.length > 0 && bowlHits[0].distance < 10.0) {
            this.loadMarshmallowOnStick();
            return;
          }
          const stickHits = this._menuRaycaster.intersectObjects(
            this.campingStickRig.getHitTargets(),
            false,
          );
          if (stickHits.length > 0 && stickHits[0].distance < 10.0) {
            this.eatMarshmallow();
            return;
          }
        }

        if (this.modStickEquipped) {
          const stickHit = this.multiplayer.raycastModStickHead(
            ray.origin,
            ray.direction,
            performance.now(),
            2.85,
          );
          if (stickHit) {
            this.modStickRig.triggerPoke();
            this.playTouchThump(5.6);
            this.showNotification(
              `STICK KICK! Touched ${stickHit.targetName}'s head — Kicked out of the game!`,
            );
            return;
          }
        }

        const lbHit =
          this.leaderboard.raycastAction(ray.origin, ray.direction) ||
          this.plazaLeaderboard.raycastAction(ray.origin, ray.direction);
        if (lbHit) {
          this.handleLeaderboardAction(lbHit);
          return;
        }

        const compHit = this.computer.raycastClick(ray.origin, ray.direction);
        if (compHit.hitScreen || compHit.hitKey) {
          this.setDesktopComputerTyping(true);
          return;
        }

        if (this.computer.isDesktopTypingActive()) {
          this.setDesktopComputerTyping(false);
        }

        if (this.isRevolverHeld()) {
          this.shootRevolver();
        }
      }
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.renderer.xr.isPresenting) return;
    this.orbitDist = THREE.MathUtils.clamp(
      this.orbitDist + e.deltaY * 0.0025,
      1.4,
      8.5,
    );
  };

  private onResize = (): void => {
    if (this.renderer.xr.isPresenting) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.desktopCamera.aspect = w / Math.max(1, h);
    this.desktopCamera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
  }

  private unbindEvents(): void {
    const dom = this.renderer.domElement;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    dom.removeEventListener('webglcontextlost', this.onWebGLContextLost);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('wheel', this.onWheel);
  }

  // ===========================================================================
  // Desktop Preview Input & Hand Simulation
  // ===========================================================================
  private updateDesktopSimulation(dt: number): void {
    if (this.keys.has('BracketRight')) {
      this.eyeToFloor = THREE.MathUtils.clamp(
        this.eyeToFloor - 0.35 * dt,
        0.25,
        1.5,
      );
    }
    if (this.keys.has('BracketLeft')) {
      this.eyeToFloor = THREE.MathUtils.clamp(
        this.eyeToFloor + 0.35 * dt,
        0.25,
        1.5,
      );
    }

    this.headLocalPos.set(0, 0, 0);

    let moveForward = 0;
    let moveRight = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveForward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveForward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;

    const hasMove = moveForward !== 0 || moveRight !== 0;
    const floorRelY = -this.eyeToFloor;
    const restY = Math.min(0.05, floorRelY + HAND_RADIUS + 0.16);

    if (!this.isHandDragging) {
      this.desktopHandTarget.left.set(-0.3, restY, -0.32);
      this.desktopHandTarget.right.set(0.3, restY, -0.32);
    }

    if (this.desktopJumpTimer > 0) {
      this.desktopJumpTimer -= dt;
      const phase = 1 - Math.max(0, this.desktopJumpTimer) / 0.18;
      const slamOffset = -0.32;
      const y =
        phase < 0.7
          ? THREE.MathUtils.lerp(restY, floorRelY + slamOffset, phase / 0.7)
          : restY;
      this.desktopHandTarget.left.set(-0.3, y, -0.25);
      this.desktopHandTarget.right.set(0.3, y, -0.25);
    } else if (hasMove) {
      this.stridePhase += dt * 7.5;
      const len = Math.hypot(moveForward, moveRight);
      const nf = moveForward / len;
      const nr = moveRight / len;
      const sinY = Math.sin(this.orbitYaw);
      const cosY = Math.cos(this.orbitYaw);
      const dirX = nr * cosY - nf * sinY;
      const dirZ = -nr * sinY - nf * cosY;

      const applyStride = (side: 'left' | 'right', phaseOffset: number) => {
        const p = this.stridePhase + phaseOffset;
        const sweep = Math.sin(p);
        const lift = Math.cos(p);
        const handY =
          lift < 0
            ? floorRelY + 0.02
            : Math.min(0.1, floorRelY + HAND_RADIUS + lift * 0.2);
        const reach = 0.32;
        const baseSideX = side === 'left' ? -0.3 : 0.3;
        this.desktopHandTarget[side].set(
          baseSideX + dirX * sweep * reach,
          handY,
          -0.18 + dirZ * sweep * reach,
        );
      };
      applyStride('left', 0);
      applyStride('right', Math.PI);
    }

    const blend = 1 - Math.exp(-32 * dt);
    this.desktopHandCurrent.left.lerp(this.desktopHandTarget.left, blend);
    this.desktopHandCurrent.right.lerp(this.desktopHandTarget.right, blend);

    this.handStates.left.active = true;
    this.handStates.left.gripPressed = false;
    this.handStates.left.ctrlLocalPos.copy(this.desktopHandCurrent.left);
    this.handStates.left.ctrlLocalQuat.identity();

    this.handStates.right.active = true;
    this.handStates.right.gripPressed = false;
    this.handStates.right.ctrlLocalPos.copy(this.desktopHandCurrent.right);
    this.handStates.right.ctrlLocalQuat.identity();
  }

  // ===========================================================================
  // WebXR Pose Extraction, Snap Turn & VR Wrist Menus
  // ===========================================================================
  private turnPlayer(degrees: number): void {
    const rad = THREE.MathUtils.degToRad(degrees);
    this._turnQuat.setFromAxisAngle(this._upAxis, rad);

    this._turnPivot
      .copy(this.headLocalPos)
      .applyQuaternion(this.playerRig.quaternion)
      .add(this.playerRig.position);
    this.playerRig.position
      .sub(this._turnPivot)
      .applyQuaternion(this._turnQuat)
      .add(this._turnPivot);
    this.playerRig.quaternion.premultiply(this._turnQuat);

    this.playerVelocity.applyQuaternion(this._turnQuat);
    this.denormalizedVelocityAverage.applyQuaternion(this._turnQuat);
    for (const s of this.rigVelHistory) {
      this._turnVecTmp.set(s.vx, s.vy, s.vz).applyQuaternion(this._turnQuat);
      s.vx = this._turnVecTmp.x;
      s.vy = this._turnVecTmp.y;
      s.vz = this._turnVecTmp.z;
    }
    for (const h of [this.handStates.left, this.handStates.right]) {
      h.grounded = false;
      h.velHistory.length = 0;
    }
  }

  private updateVRMenusAndRays(): void {
    const session = this.renderer.xr.getSession();
    if (!session) return;

    let left: XRInputSource | undefined;
    let right: XRInputSource | undefined;
    for (const s of session.inputSources) {
      if (s.handedness === 'left') left = s;
      else if (s.handedness === 'right') right = s;
    }

    const lb = left?.gamepad?.buttons;
    const rb = right?.gamepad?.buttons;

    // Transform targetRaySpace poses into final world space (after stepGorillaLocomotion)
    for (const hand of [this.handStates.left, this.handStates.right]) {
      if (hand.rayActive) {
        hand.rayWorldOrigin
          .copy(hand.rayLocalPos)
          .applyQuaternion(this.playerRig.quaternion)
          .add(this.playerRig.position);
        hand.rayWorldDir
          .set(0, 0, -1)
          .applyQuaternion(hand.rayLocalQuat)
          .applyQuaternion(this.playerRig.quaternion)
          .normalize();
      }
    }

    const rTrig = !!(rb && rb.length > 0 && rb[0].pressed);
    const lTrig = !!(lb && lb.length > 0 && lb[0].pressed);

    // VR trigger raycast clicks on world terminals, portals, bundles & cosmetics
    const triggerWorldRay = (
      origin: THREE.Vector3,
      dir: THREE.Vector3,
      side: 'left' | 'right',
    ): boolean => {
      const gateHit = this.worldMap.raycastGateHit(origin, dir);
      if (gateHit === 'outer') {
        this.teleportToPvpArena(side);
        return true;
      }
      if (gateHit === 'inner') {
        this.teleportToPlazaFromPvp(side);
        return true;
      }

      if (this.worldMap.raycastModDoorHit(origin, dir)) {
        this.playCosmeticButtonSound();
        this.showNotification(
          this.modRoomUnlocked
            ? 'Mod Room Unlocked! Walk right in!'
            : `Mod Room LOCKED! Check ID (${this.playerId}) on Computer & send to owner.`,
        );
        return true;
      }

      const ownerHit = this.worldMap.raycastOwnerVentHit(origin, dir);
      if (ownerHit) {
        this.handleOwnerVentInteract(ownerHit, side);
        return true;
      }

      const forestRetHit = this.worldMap.raycastForestReturnHit(origin, dir);
      if (forestRetHit) {
        this.teleportToMonkeyRoom(side);
        return true;
      }

      const modeHit = this.gameModeBoard.raycastHit(origin, dir);
      if (modeHit) {
        this.handleGameModeInput(modeHit, side);
        return true;
      }

      const botTagHit = this.forestBotManager.raycastTag(origin, dir, 2.8);
      if (botTagHit) {
        this.handleBotTagged(botTagHit, side);
        return true;
      }

      const modHit = this.modRoomConsole.raycastHit(origin, dir);
      if (modHit) {
        this.handleModRoomAction(modHit);
        return true;
      }

      const atmHit = this.shopAtmKiosk.raycastHit(origin, dir);
      if (atmHit) {
        this.handleAtmAction(atmHit);
        this.pulseHaptics(side, 0.38, 18);
        return true;
      }
      if (this.goldBundleStatue.raycastHit(origin, dir)) {
        this.activateGoldBundle();
        return true;
      }
      if (this.cowboyBundleStatue.raycastHit(origin, dir)) {
        this.activateCowboyBundle();
        this.pulseHaptics(side, 0.42, 20);
        return true;
      }
      if (this.purpleMonkeyShowcase.raycastHit(origin, dir)) {
        this.toggleCosmetic('purpleMonkey');
        this.pulseHaptics(side, 0.42, 20);
        return true;
      }
      const cosHit = this.cosmeticsStand.raycastHit(origin, dir);
      if (cosHit) {
        this.toggleCosmetic(cosHit);
        return true;
      }
      if (this.shopBoombox.raycastHit(origin, dir)) {
        this.toggleShopMusicMute();
        this.pulseHaptics(side, 0.35, 18);
        return true;
      }
      if (this.shopTurkeyLeg.raycastHit(origin, dir)) {
        const ev = this.shopTurkeyLeg.takeBite();
        if (ev) {
          this.handleTurkeyBite(ev, side);
        }
        return true;
      }

      this._menuRaycaster.set(origin, dir);
      const bowlHits = this.cosmeticState.campingStick
        ? this._menuRaycaster.intersectObjects(
            this.cosmeticsRig.getBackpackBowlHitTargets(),
            false,
          )
        : [];
      if (bowlHits.length > 0 && bowlHits[0].distance < 10.0) {
        this.loadMarshmallowOnStick();
        return true;
      }
      const lbHit =
        this.leaderboard.raycastAction(origin, dir) ||
        this.plazaLeaderboard.raycastAction(origin, dir);
      if (lbHit) {
        this.handleLeaderboardAction(lbHit);
        this.pulseHaptics(side, 0.35, 18);
        return true;
      }
      const compHit = this.computer.raycastClick(origin, dir, side);
      return Boolean(compHit.hitScreen || compHit.hitKey);
    };

    if (lTrig && !this.prevWorldTriggerL && this.handStates.left.rayActive) {
      triggerWorldRay(
        this.handStates.left.rayWorldOrigin,
        this.handStates.left.rayWorldDir,
        'left',
      );
    }
    if (rTrig && !this.prevWorldTriggerR) {
      let hitUi = false;
      if (this.handStates.right.rayActive) {
        hitUi = triggerWorldRay(
          this.handStates.right.rayWorldOrigin,
          this.handStates.right.rayWorldDir,
          'right',
        );
      }
      if (!hitUi && this.isRevolverHeld()) {
        this.shootRevolver();
      }
    }

    this.prevWorldTriggerL = lTrig;
    this.prevWorldTriggerR = rTrig;
  }

  private handleXRInputs(xrFrame: XRFrame | undefined, dt: number): void {
    const session = this.renderer.xr.getSession();
    const refSpace = this.renderer.xr.getReferenceSpace();

    if (xrFrame && refSpace) {
      try {
        const viewerPose = xrFrame.getViewerPose(refSpace);
        if (viewerPose) {
          const p = viewerPose.transform.position;
          this.headLocalPos.set(p.x, p.y, p.z);
        }
      } catch {
        // Ignore transient reference space pose errors
      }
    }

    let seenLeft = false;
    let seenRight = false;

    if (session) {
      for (const source of session.inputSources) {
        const side = source.handedness;
        if (side !== 'left' && side !== 'right') continue;
        if (side === 'left') seenLeft = true;
        else seenRight = true;

        const target = this.handStates[side];
        const gp = source.gamepad;

        if (gp) {
          target.gripPressed = !!(
            gp.buttons &&
            gp.buttons.length > 1 &&
            gp.buttons[1].pressed
          );

          if (side === 'left' && gp.axes && gp.axes.length >= 2) {
            const stickY = gp.axes.length >= 4 ? gp.axes[3] : gp.axes[1];
            if (Math.abs(stickY) > 0.35) {
              this.eyeToFloor = THREE.MathUtils.clamp(
                this.eyeToFloor + stickY * 0.35 * dt,
                0.25,
                1.5,
              );
            }
          }

          if (side === 'right') {
            const aPressed = !!(
              gp.buttons &&
              gp.buttons.length > 4 &&
              gp.buttons[4].pressed
            );
            if (aPressed && !this.prevRightAPressed) {
              if (this.cosmeticState.campingStick) {
                this.toggleCampfire();
              } else {
                this.resetPlayer();
              }
            }
            this.prevRightAPressed = aPressed;

            const bPressed = !!(
              gp.buttons &&
              gp.buttons.length > 5 &&
              gp.buttons[5].pressed
            );
            if (bPressed && !this.prevRightBPressed && this.isRevolverHeld()) {
              this.spinRevolver();
            }
            this.prevRightBPressed = bPressed;

            if (gp.axes && gp.axes.length >= 2) {
              const stickX = gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0];
              if (Math.abs(stickX) > 0.68 && this.snapTurnReady) {
                this.snapTurnReady = false;
                const turnDeg = this.computer.getProfile().turnDegrees;
                this.turnPlayer(stickX > 0 ? -turnDeg : turnDeg);
              } else if (Math.abs(stickX) < 0.3) {
                this.snapTurnReady = true;
              }
            }
          }
        } else {
          target.gripPressed = false;
        }

        let pose: XRPose | undefined | null = null;
        let rayPose: XRPose | undefined | null = null;
        if (xrFrame && refSpace) {
          try {
            if (source.gripSpace) {
              pose = xrFrame.getPose(source.gripSpace, refSpace);
            }
            if (!pose && source.hand && xrFrame.getJointPose) {
              const joint =
                source.hand.get('middle-finger-metacarpal') ||
                source.hand.get('wrist');
              if (joint) {
                pose = xrFrame.getJointPose(joint, refSpace);
              }
            }
            if (source.targetRaySpace) {
              rayPose = xrFrame.getPose(source.targetRaySpace, refSpace);
              if (!pose) pose = rayPose;
            }
          } catch {
            // Ignore transient XR pose errors
          }
        }

        if (rayPose) {
          const rp = rayPose.transform.position;
          const ro = rayPose.transform.orientation;
          target.rayLocalPos.set(rp.x, rp.y, rp.z);
          target.rayLocalQuat.set(ro.x, ro.y, ro.z, ro.w);
          target.rayActive = true;
        } else {
          target.rayActive = false;
        }

        if (pose) {
          const p = pose.transform.position;
          const o = pose.transform.orientation;
          target.ctrlLocalPos.set(p.x, p.y, p.z);
          target.ctrlLocalQuat.set(o.x, o.y, o.z, o.w);
          target.active = true;
          target.trackingLostTimer = 0;
        } else if (target.active) {
          target.trackingLostTimer += dt;
          if (target.trackingLostTimer > 0.25) {
            target.active = false;
          }
        }
      }
    }

    if (!seenLeft) {
      this.handStates.left.active = false;
      this.handStates.left.rayActive = false;
      this.handStates.left.gripPressed = false;
    }
    if (!seenRight) {
      this.handStates.right.active = false;
      this.handStates.right.rayActive = false;
      this.handStates.right.gripPressed = false;
    }
  }

  // ===========================================================================
  // Swept Sphere-vs-World Colliders (Ground + Mirror)
  // ===========================================================================
  private sphereCastBox(
    startPos: THREE.Vector3,
    radius: number,
    dir: THREE.Vector3,
    maxDist: number,
    box: ColliderBox,
    bestHit: SweepHit,
  ): void {
    const c = box.yaw === 0 ? 1 : Math.cos(box.yaw);
    const s = box.yaw === 0 ? 0 : Math.sin(box.yaw);

    const wdx = startPos.x - box.center.x;
    const wdy = startPos.y - box.center.y;
    const wdz = startPos.z - box.center.z;

    this._obbLocalStart.set(wdx * c - wdz * s, wdy, wdx * s + wdz * c);
    this._obbLocalDir.set(dir.x * c - dir.z * s, dir.y, dir.x * s + dir.z * c);

    const ls = this._obbLocalStart;
    const ld = this._obbLocalDir;
    const hx = box.halfExtents.x;
    const hy = box.halfExtents.y;
    const hz = box.halfExtents.z;

    const cx = THREE.MathUtils.clamp(ls.x, -hx, hx);
    const cy = THREE.MathUtils.clamp(ls.y, -hy, hy);
    const cz = THREE.MathUtils.clamp(ls.z, -hz, hz);

    const dx0 = ls.x - cx;
    const dy0 = ls.y - cy;
    const dz0 = ls.z - cz;
    const distSq = dx0 * dx0 + dy0 * dy0 + dz0 * dz0;

    if (distSq <= radius * radius) {
      let nlx = 0;
      let nly = 0;
      let nlz = 0;
      if (distSq > 1e-10) {
        const d = Math.sqrt(distSq);
        nlx = dx0 / d;
        nly = dy0 / d;
        nlz = dz0 / d;
      } else {
        const px0 = ls.x + hx;
        const px1 = hx - ls.x;
        const py0 = ls.y + hy;
        const py1 = hy - ls.y;
        const pz0 = ls.z + hz;
        const pz1 = hz - ls.z;
        const minPen = Math.min(px0, px1, py0, py1, pz0, pz1);
        if (minPen === py1) nly = 1;
        else if (minPen === py0) nly = -1;
        else if (minPen === px0) nlx = -1;
        else if (minPen === px1) nlx = 1;
        else if (minPen === pz0) nlz = -1;
        else nlz = 1;
      }
      if (
        ld.x * nlx + ld.y * nly + ld.z * nlz <= 0.02 &&
        0 < bestHit.distance
      ) {
        bestHit.hit = true;
        bestHit.distance = 0;
        bestHit.point.set(
          box.center.x + cx * c + cz * s,
          box.center.y + cy,
          box.center.z - cx * s + cz * c,
        );
        bestHit.normal.set(nlx * c + nlz * s, nly, -nlx * s + nlz * c);
        bestHit.slipPercentage = box.slipPercentage;
      }
      return;
    }

    const minX = -hx - radius;
    const maxX = hx + radius;
    const minY = -hy - radius;
    const maxY = hy + radius;
    const minZ = -hz - radius;
    const maxZ = hz + radius;

    let tMin = 0;
    let tMax = maxDist;
    let nx = 0;
    let ny = 0;
    let nz = 0;

    if (Math.abs(ld.x) < 1e-8) {
      if (ls.x < minX || ls.x > maxX) return;
    } else {
      const inv = 1 / ld.x;
      let t1 = (minX - ls.x) * inv;
      let t2 = (maxX - ls.x) * inv;
      let sign = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        sign = 1;
      }
      if (t1 > tMin) {
        tMin = t1;
        nx = sign;
        ny = 0;
        nz = 0;
      }
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) return;
    }

    if (Math.abs(ld.y) < 1e-8) {
      if (ls.y < minY || ls.y > maxY) return;
    } else {
      const inv = 1 / ld.y;
      let t1 = (minY - ls.y) * inv;
      let t2 = (maxY - ls.y) * inv;
      let sign = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        sign = 1;
      }
      if (t1 > tMin) {
        tMin = t1;
        nx = 0;
        ny = sign;
        nz = 0;
      }
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) return;
    }

    if (Math.abs(ld.z) < 1e-8) {
      if (ls.z < minZ || ls.z > maxZ) return;
    } else {
      const inv = 1 / ld.z;
      let t1 = (minZ - ls.z) * inv;
      let t2 = (maxZ - ls.z) * inv;
      let sign = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        sign = 1;
      }
      if (t1 > tMin) {
        tMin = t1;
        nx = 0;
        ny = 0;
        nz = sign;
      }
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) return;
    }

    if (tMin >= 0 && tMin <= maxDist && tMin < bestHit.distance) {
      const hxLocal = ls.x + ld.x * tMin;
      const hyLocal = ls.y + ld.y * tMin;
      const hzLocal = ls.z + ld.z * tMin;
      const pcx = THREE.MathUtils.clamp(hxLocal, -hx, hx);
      const pcy = THREE.MathUtils.clamp(hyLocal, -hy, hy);
      const pcz = THREE.MathUtils.clamp(hzLocal, -hz, hz);

      bestHit.hit = true;
      bestHit.distance = tMin;
      bestHit.point.set(
        box.center.x + pcx * c + pcz * s,
        box.center.y + pcy,
        box.center.z - pcx * s + pcz * c,
      );

      const ex = hxLocal - pcx;
      const ey = hyLocal - pcy;
      const ez = hzLocal - pcz;
      const len = Math.hypot(ex, ey, ez);
      let nlx = nx;
      let nly = ny;
      let nlz = nz;
      if (len > 1e-5) {
        nlx = ex / len;
        nly = ey / len;
        nlz = ez / len;
      }
      bestHit.normal.set(nlx * c + nlz * s, nly, -nlx * s + nlz * c);
      bestHit.slipPercentage = box.slipPercentage;
    }
  }

  private sweepWorldSphere(
    startPos: THREE.Vector3,
    radius: number,
    moveVec: THREE.Vector3,
    outHit: SweepHit,
    defaultSlip: number,
  ): boolean {
    outHit.hit = false;
    outHit.distance = Infinity;
    outHit.slipPercentage = defaultSlip;

    const maxDist = moveVec.length();
    if (maxDist > 1e-7) {
      this._sweepDir.copy(moveVec).divideScalar(maxDist);
    } else {
      this._sweepDir.set(0, -1, 0);
    }

    if (startPos.y <= GROUND_Y + radius) {
      if (this._sweepDir.y <= 0.02) {
        outHit.hit = true;
        outHit.distance = 0;
        outHit.point.set(startPos.x, GROUND_Y, startPos.z);
        outHit.normal.set(0, 1, 0);
        outHit.slipPercentage = defaultSlip;
      }
    } else if (this._sweepDir.y < -1e-6) {
      const t = (GROUND_Y + radius - startPos.y) / this._sweepDir.y;
      if (t >= 0 && t <= maxDist && t < outHit.distance) {
        outHit.hit = true;
        outHit.distance = t;
        outHit.point.set(
          startPos.x + this._sweepDir.x * t,
          GROUND_Y,
          startPos.z + this._sweepDir.z * t,
        );
        outHit.normal.set(0, 1, 0);
        outHit.slipPercentage = defaultSlip;
      }
    }

    for (let i = 0; i < this.worldColliders.length; i++) {
      this.sphereCastBox(
        startPos,
        radius,
        this._sweepDir,
        maxDist,
        this.worldColliders[i],
        outHit,
      );
    }
    return outHit.hit;
  }

  private moveSphereWithCollisions(
    startPos: THREE.Vector3,
    radius: number,
    moveVec: THREE.Vector3,
    defaultSlip: number,
    outPos: THREE.Vector3,
    outNormal: THREE.Vector3,
  ): boolean {
    if (
      !this.sweepWorldSphere(
        startPos,
        radius,
        moveVec,
        this._sweepHit1,
        defaultSlip,
      )
    ) {
      outPos.copy(startPos).add(moveVec);
      return false;
    }

    outNormal.copy(this._sweepHit1.normal);
    const slip = this._sweepHit1.slipPercentage ?? defaultSlip;

    this._firstImpactPos
      .copy(this._sweepHit1.point)
      .addScaledVector(this._sweepHit1.normal, radius + 0.0002);

    const moveLen = moveVec.length();
    const remainingFrac =
      moveLen > 1e-7 ? Math.max(0, 1 - this._sweepHit1.distance / moveLen) : 0;
    this._slideMove.copy(moveVec).multiplyScalar(remainingFrac);
    const dotN = this._slideMove.dot(this._sweepHit1.normal);
    if (dotN < 0) {
      this._slideMove.addScaledVector(this._sweepHit1.normal, -dotN);
    }
    this._slideMove.multiplyScalar(slip);

    if (this._slideMove.lengthSq() > 1e-10) {
      if (
        this.sweepWorldSphere(
          this._firstImpactPos,
          radius,
          this._slideMove,
          this._sweepHit2,
          defaultSlip,
        )
      ) {
        outPos
          .copy(this._sweepHit2.point)
          .addScaledVector(this._sweepHit2.normal, radius + 0.0002);
      } else {
        outPos.copy(this._firstImpactPos).add(this._slideMove);
      }
    } else {
      outPos.copy(this._firstImpactPos);
    }

    return true;
  }

  // ===========================================================================
  // Core Gorilla Tag Locomotion Step
  // ===========================================================================
  private computeHandLocalPushVel(hand: HandState, outVec: THREE.Vector3): void {
    const hist = hand.velHistory;
    if (hist.length === 0) {
      outVec.set(0, 0, 0);
      return;
    }
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (let i = 0; i < hist.length; i++) {
      sx += hist[i].vx;
      sy += hist[i].vy;
      sz += hist[i].vz;
    }
    outVec.set(sx / hist.length, sy / hist.length, sz / hist.length);
  }

  private computeDesiredHandWorld(
    hand: HandState,
    outVec: THREE.Vector3,
  ): void {
    outVec
      .copy(hand.ctrlLocalPos)
      .applyQuaternion(this.playerRig.quaternion)
      .add(this.playerRig.position);
    this._relArmVec.copy(outVec).sub(this.headWorldPos);
    if (this.armScale !== 1.0) {
      this._relArmVec.multiplyScalar(this.armScale);
    }
    if (this._relArmVec.length() > this.maxArmLength) {
      this._relArmVec.setLength(this.maxArmLength);
    }
    outVec.copy(this.headWorldPos).add(this._relArmVec);
  }

  private recordRigVelocity(
    dt: number,
    elapsedSec: number,
    startRigX: number,
    startJumpHeight: number,
    startRigZ: number,
  ): void {
    if (dt > 0.0001) {
      const vx = (this.playerRig.position.x - startRigX) / dt;
      const vy = (this.jumpHeight - startJumpHeight) / dt;
      const vz = (this.playerRig.position.z - startRigZ) / dt;
      this.rigVelHistory.push({ t: elapsedSec, dt, vx, vy, vz });
    }
    while (
      this.rigVelHistory.length > 0 &&
      elapsedSec - this.rigVelHistory[0].t > RIG_VEL_WINDOW_SEC
    ) {
      this.rigVelHistory.shift();
    }

    let dxSum = 0;
    let dySum = 0;
    let dzSum = 0;
    for (let i = 0; i < this.rigVelHistory.length; i++) {
      const s = this.rigVelHistory[i];
      dxSum += s.vx * s.dt;
      dySum += s.vy * s.dt;
      dzSum += s.vz * s.dt;
    }
    this.denormalizedVelocityAverage.set(
      dxSum / RIG_VEL_WINDOW_SEC,
      dySum / RIG_VEL_WINDOW_SEC,
      dzSum / RIG_VEL_WINDOW_SEC,
    );
  }

  private stepGorillaLocomotion(dt: number, elapsedSec: number): void {
    const left = this.handStates.left;
    const right = this.handStates.right;
    const handsArr: [HandState, HandState] = [left, right];

    for (let i = 0; i < 2; i++) {
      const h = handsArr[i];
      if (!h.active) {
        h.initialized = false;
        h.grounded = false;
        h.velHistory.length = 0;
        continue;
      }

      this._relLocalPos.set(
        h.ctrlLocalPos.x,
        h.ctrlLocalPos.y - this.headLocalPos.y,
        h.ctrlLocalPos.z,
      );

      if (!h.initialized) {
        h.prevRelLocalPos.copy(this._relLocalPos);
        h.initialized = true;
        h.velHistory.length = 0;
      } else if (dt > 0.0001) {
        this._localDelta.copy(this._relLocalPos).sub(h.prevRelLocalPos);
        if (this._localDelta.lengthSq() > 0.36) {
          this._localDelta.setLength(0.6);
        }
        this._worldDelta
          .copy(this._localDelta)
          .applyQuaternion(this.playerRig.quaternion);

        h.velHistory.push({
          t: elapsedSec,
          vx: -this._worldDelta.x / dt,
          vy: -this._worldDelta.y / dt,
          vz: -this._worldDelta.z / dt,
        });
        h.prevRelLocalPos.copy(this._relLocalPos);
      }

      while (
        h.velHistory.length > 0 &&
        elapsedSec - h.velHistory[0].t > HAND_VEL_WINDOW_SEC
      ) {
        h.velHistory.shift();
      }
    }

    const startRigX = this.playerRig.position.x;
    const startJumpHeight = this.jumpHeight;
    const startRigZ = this.playerRig.position.z;

    const wasAnyGrounded = left.grounded || right.grounded;
    if (!wasAnyGrounded || this.playerVelocity.y > 0) {
      this.playerVelocity.y -= this.gravity * dt;
    }

    this._prevHeadWorld
      .copy(this.headLocalPos)
      .applyQuaternion(this.playerRig.quaternion)
      .add(this.playerRig.position);

    this.playerRig.position.x += this.playerVelocity.x * dt;
    this.playerRig.position.z += this.playerVelocity.z * dt;
    this.jumpHeight += this.playerVelocity.y * dt;
    if (this.jumpHeight <= 0) {
      this.jumpHeight = 0;
      if (this.playerVelocity.y < 0) this.playerVelocity.y = 0;
    }
    this.playerRig.position.y =
      GROUND_Y + this.eyeToFloor + this.jumpHeight - this.headLocalPos.y;
    this.headWorldPos
      .copy(this.headLocalPos)
      .applyQuaternion(this.playerRig.quaternion)
      .add(this.playerRig.position);

    let groundedCount = 0;
    let groundedHand0: HandState | null = null;
    let groundedHand1: HandState | null = null;

    for (let i = 0; i < 2; i++) {
      const h = handsArr[i];
      if (!h.active) continue;

      this.computeDesiredHandWorld(h, this._desiredHandWorld);
      this.computeHandLocalPushVel(h, this._pushVel);

      if (
        h.grounded &&
        this.playerVelocity.y > 0.5 &&
        this._desiredHandWorld.y > h.plantedWorldPos.y + 0.004
      ) {
        h.grounded = false;
      }

      let startPos: THREE.Vector3;
      if (h.grounded) {
        startPos = h.plantedWorldPos;
        if (this._desiredHandWorld.distanceTo(startPos) > UNSTICK_DISTANCE) {
          h.grounded = false;
          startPos = this._desiredHandWorld;
        }
      } else {
        startPos =
          h.worldPos.lengthSq() > 0 && h.initialized
            ? h.worldPos
            : this._desiredHandWorld;
        if (startPos.distanceTo(this._desiredHandWorld) > 0.6) {
          startPos = this._desiredHandWorld;
        }
      }

      this._handMoveVec.copy(this._desiredHandWorld).sub(startPos);
      if (h.grounded && h.surfaceNormal.y > 0.5) {
        this._handMoveVec.y -= 0.002;
      }

      const hitSurface = this.moveSphereWithCollisions(
        startPos,
        HAND_RADIUS,
        this._handMoveVec,
        HAND_SLIP_FACTOR,
        this._resolvedHandPos,
        this._hitNormal,
      );

      let stillGrounded = hitSurface;
      if (h.grounded && hitSurface) {
        const pullAway = this._handMoveVec.dot(this._hitNormal);
        if (
          pullAway > 0.006 ||
          (this._hitNormal.y > 0.5 &&
            this._desiredHandWorld.y > this._resolvedHandPos.y + 0.006)
        ) {
          stillGrounded = false;
        }
      }

      if (stillGrounded) {
        if (!h.grounded) {
          h.grounded = true;
          const impactSpeed = this._pushVel.length();
          if (impactSpeed > 0.3) {
            this.playTouchThump(impactSpeed);
          }
          if (this.renderer.xr.isPresenting) {
            this.pulseHaptics(
              h.side,
              Math.min(0.4, 0.12 + impactSpeed * 0.04),
              16,
            );
          }
        }

        this.playerVelocity.set(0, 0, 0);
        h.plantedWorldPos.copy(this._resolvedHandPos);
        h.surfaceNormal.copy(this._hitNormal);

        const corr = groundedCount === 0 ? this._corr0 : this._corr1;
        corr.copy(this._resolvedHandPos).sub(this._desiredHandWorld);

        if (this._hitNormal.y > 0.5) {
          if (corr.y < 0) corr.y = 0;
          if (
            this.jumpHeight <= 0.005 &&
            this._pushVel.y <= 0.35 &&
            corr.y > 0
          ) {
            corr.y = 0;
          }
        }

        if (groundedCount === 0) groundedHand0 = h;
        else groundedHand1 = h;
        groundedCount += 1;
      } else {
        h.grounded = false;
      }
    }

    if (groundedCount === 1) {
      this.playerRig.position.x += this._corr0.x;
      this.playerRig.position.z += this._corr0.z;
      this.jumpHeight = Math.max(0, this.jumpHeight + this._corr0.y);
    } else if (groundedCount === 2) {
      this.playerRig.position.x += (this._corr0.x + this._corr1.x) * 0.5;
      this.playerRig.position.z += (this._corr0.z + this._corr1.z) * 0.5;
      this.jumpHeight = Math.max(
        0,
        this.jumpHeight + Math.max(this._corr0.y, this._corr1.y),
      );
    }

    this.playerRig.position.y =
      GROUND_Y + this.eyeToFloor + this.jumpHeight - this.headLocalPos.y;
    this.headWorldPos
      .copy(this.headLocalPos)
      .applyQuaternion(this.playerRig.quaternion)
      .add(this.playerRig.position);

    if (groundedCount === 2 && groundedHand0 && groundedHand1) {
      this.computeDesiredHandWorld(groundedHand0, this._desiredHandWorld);
      groundedHand0.plantedWorldPos.set(
        this._desiredHandWorld.x,
        Math.max(GROUND_Y + HAND_RADIUS, this._desiredHandWorld.y),
        this._desiredHandWorld.z,
      );
      this.computeDesiredHandWorld(groundedHand1, this._desiredHandWorld);
      groundedHand1.plantedWorldPos.set(
        this._desiredHandWorld.x,
        Math.max(GROUND_Y + HAND_RADIUS, this._desiredHandWorld.y),
        this._desiredHandWorld.z,
      );
    }

    this._headMoveVec.copy(this.headWorldPos).sub(this._prevHeadWorld);
    if (this._headMoveVec.lengthSq() > 1e-10) {
      if (
        this.moveSphereWithCollisions(
          this._prevHeadWorld,
          HEAD_RADIUS,
          this._headMoveVec,
          HEAD_SLIP_FACTOR,
          this._resolvedHeadPos,
          this._hitNormal,
        )
      ) {
        this.playerRig.position.x +=
          this._resolvedHeadPos.x - this.headWorldPos.x;
        this.playerRig.position.z +=
          this._resolvedHeadPos.z - this.headWorldPos.z;
        this.jumpHeight = Math.max(
          0,
          this.jumpHeight + (this._resolvedHeadPos.y - this.headWorldPos.y),
        );
        this.playerRig.position.y =
          GROUND_Y + this.eyeToFloor + this.jumpHeight - this.headLocalPos.y;
        this.headWorldPos
          .copy(this.headLocalPos)
          .applyQuaternion(this.playerRig.quaternion)
          .add(this.playerRig.position);
      }
    }

    this.recordRigVelocity(
      dt,
      elapsedSec,
      startRigX,
      startJumpHeight,
      startRigZ,
    );

    if (groundedCount > 0) {
      const avgMag = this.denormalizedVelocityAverage.length();
      if (avgMag > VELOCITY_LIMIT) {
        if (avgMag * this.jumpMultiplier > this.maxJumpSpeed) {
          this.playerVelocity
            .copy(this.denormalizedVelocityAverage)
            .normalize()
            .multiplyScalar(this.maxJumpSpeed);
        } else {
          this.playerVelocity
            .copy(this.denormalizedVelocityAverage)
            .multiplyScalar(this.jumpMultiplier);
        }
      }
    } else if (this.jumpHeight <= 0) {
      const damp = Math.exp(-5.0 * dt);
      this.playerVelocity.x *= damp;
      this.playerVelocity.z *= damp;
      if (Math.hypot(this.playerVelocity.x, this.playerVelocity.z) < 0.02) {
        this.playerVelocity.x = 0;
        this.playerVelocity.z = 0;
      }
    }

    this.headWorldPos.y = Math.max(
      this.headWorldPos.y,
      GROUND_Y + HEAD_RADIUS,
    );
    this.headMesh.position.copy(this.headWorldPos);

    for (let i = 0; i < 2; i++) {
      const h = handsArr[i];
      if (h.active) {
        h.mesh.visible = true;
        if (h.grounded) {
          h.worldPos.copy(h.plantedWorldPos);
        } else {
          this.computeDesiredHandWorld(h, h.worldPos);
        }
        h.worldPos.y = Math.max(h.worldPos.y, GROUND_Y + HAND_RADIUS);
        h.mesh.position.copy(h.worldPos);
        h.mesh.quaternion.copy(this.playerRig.quaternion).multiply(h.ctrlLocalQuat);
        h.mesh.material.emissiveIntensity = h.grounded ? 0.35 : 0.0;
      } else {
        h.mesh.visible = false;
      }
    }
  }

  // ===========================================================================
  // Render Loop (GPU setAnimationLoop + Software WebGL pacing)
  // ===========================================================================
  private onXRAnimationFrame = (_timeMs: number, xrFrame?: XRFrame): void => {
    if (this.disposed) return;
    this.tickFrame(xrFrame);
  };

  private tickFrame(xrFrame?: XRFrame): void {
    const nowMs = performance.now();
    const dt = Math.min(Math.max((nowMs - this.lastTimeMs) / 1000, 0), 0.05);
    this.lastTimeMs = nowMs;
    const elapsedSec = nowMs / 1000;

    const inVR = this.renderer.xr.isPresenting;

    if (inVR) {
      this.handleXRInputs(xrFrame, dt);
    } else {
      this.updateDesktopSimulation(dt);
    }

    this.stepGorillaLocomotion(dt, elapsedSec);

    // Outer compound failsafe containment clamp inside Big Forest, Shop, Owner Vault & PvP Arena
    if (
      this.headWorldPos.x < -21.85 ||
      this.headWorldPos.x > 31.85 ||
      this.headWorldPos.z < -55.85 ||
      this.headWorldPos.z > 28.35 ||
      this.headWorldPos.y > 7.2
    ) {
      const clampedX = THREE.MathUtils.clamp(this.headWorldPos.x, -21.85, 31.85);
      const clampedZ = THREE.MathUtils.clamp(this.headWorldPos.z, -55.85, 28.35);
      const clampedY = Math.min(this.headWorldPos.y, 7.2);
      this.playerRig.position.x += clampedX - this.headWorldPos.x;
      this.playerRig.position.z += clampedZ - this.headWorldPos.z;
      if (clampedY < this.headWorldPos.y) {
        const dy = this.headWorldPos.y - clampedY;
        this.jumpHeight = Math.max(0, this.jumpHeight - dy);
        this.playerRig.position.y -= dy;
        if (this.playerVelocity.y > 0) this.playerVelocity.y = 0;
      }
      this.headWorldPos.set(clampedX, clampedY, clampedZ);
      this.headMesh.position.copy(this.headWorldPos);
    }

    if (this.lavaRespawnCooldown > 0) {
      this.lavaRespawnCooldown = Math.max(0, this.lavaRespawnCooldown - dt);
    }
    if (this.pvpPortalCooldown > 0) {
      this.pvpPortalCooldown = Math.max(0, this.pvpPortalCooldown - dt);
    }
    if (this.forestReturnPadCooldown > 0) {
      this.forestReturnPadCooldown = Math.max(
        0,
        this.forestReturnPadCooldown - dt,
      );
    }

    // Forest -> Monkey Room Teleporter Pad
    if (
      this.forestReturnPadCooldown <= 0 &&
      this.worldMap.isPointInForestReturnPad(
        this.headWorldPos.x,
        this.headWorldPos.y,
        this.headWorldPos.z,
      )
    ) {
      this.teleportToMonkeyRoom();
    }

    // PvP Entry Teleport Pad in Plaza: warps player straight into PvP Arena & equips Flame Hammer
    if (
      this.pvpPortalCooldown <= 0 &&
      this.worldMap.isPointInPvpEntryPortal(
        this.headWorldPos.x,
        this.headWorldPos.y,
        this.headWorldPos.z,
      )
    ) {
      this.teleportToPvpArena();
    }

    // PvP Exit Teleport Pad: warps player directly back into Plaza & unequips Flame Hammer
    if (
      this.pvpPortalCooldown <= 0 &&
      this.worldMap.isPointInPvpExitPortal(
        this.headWorldPos.x,
        this.headWorldPos.y,
        this.headWorldPos.z,
      )
    ) {
      this.teleportToPlazaFromPvp();
    }

    // Lava pit check in PvP Arena -> fiery respawn back on PvP Safe Entry Deck
    if (
      this.lavaRespawnCooldown <= 0 &&
      this.worldMap.isPointInExposedLava(
        this.headWorldPos.x,
        this.headWorldPos.y,
        this.headWorldPos.z,
      )
    ) {
      this.lavaRespawnCooldown = 1.25;
      this._lavaBurstPos.copy(this.headWorldPos);
      this.flameBurstManager.triggerBurst(this._lavaBurstPos, 32);
      this.jumpHeight = 0.62;
      this.playerRig.position.set(
        9.0 - this.headLocalPos.x,
        GROUND_Y + this.eyeToFloor + this.jumpHeight - this.headLocalPos.y,
        8.9 - this.headLocalPos.z,
      );
      this.playerVelocity.set(0, 0, 0);
      for (const h of [this.handStates.left, this.handStates.right]) {
        h.grounded = false;
        h.initialized = false;
        h.velHistory.length = 0;
      }
      this.playTouchThump(4.8);
      if (inVR) {
        this.pulseHaptics('left', 0.8, 30);
        this.pulseHaptics('right', 0.8, 30);
      }
      this.showNotification('FELL IN LAVA! Respawned on PvP Safe Deck.');
    }

    if (inVR) {
      this.vrCamera.getWorldQuaternion(this._headQuat);
      this.headMesh.quaternion.copy(this._headQuat);
    } else {
      this.headMesh.quaternion.setFromAxisAngle(this._upAxis, this.orbitYaw);
    }
    this.nameplateSprite.position.set(
      this.headWorldPos.x,
      this.headWorldPos.y + 0.44,
      this.headWorldPos.z,
    );
    this.modBadgeRig.setPositionAboveHead(
      this.headWorldPos.x,
      this.headWorldPos.y,
      this.headWorldPos.z,
      elapsedSec,
    );
    this.modBadgeRig.update(elapsedSec);
    this.rainbowFaceRig.update(elapsedSec);

    if (this.vrNotifTimer > 0) {
      this.vrNotifTimer = Math.max(0, this.vrNotifTimer - dt);
      if (this.vrNotifTimer <= 0) {
        this.vrNotifSprite.visible = false;
      } else {
        this.vrNotifSprite.visible = inVR;
        if (inVR) {
          this._notifForward
            .set(0, 0, -1)
            .applyQuaternion(this._headQuat);
          this._notifForward.y = 0;
          if (this._notifForward.lengthSq() < 1e-4) {
            this._notifForward.set(0, 0, -1);
          } else {
            this._notifForward.normalize();
          }
          this._notifPos
            .copy(this.headWorldPos)
            .addScaledVector(this._notifForward, 1.15);
          this._notifPos.y = Math.max(
            GROUND_Y + 0.55,
            this.headWorldPos.y + 0.24,
          );
          this.vrNotifSprite.position.lerp(
            this._notifPos,
            Math.min(1, dt * 10),
          );
        }
      }
    }

    this.cosmeticsRig.update(dt);
    this.flameHammerRig.update(dt, elapsedSec);
    this.modStickRig.update(dt, elapsedSec);
    this.campingStickRig.update(dt, elapsedSec);
    this.purpleMonkeyHandRig.update(
      dt,
      elapsedSec,
      this.handStates.right.worldPos,
      this.handStates.right.mesh.quaternion,
      this.playerVelocity,
    );
    this.revolverHandRig.update(dt, elapsedSec, (wPos) => {
      this._revolverSparklePos.copy(wPos);
      this.revolverParticleManager.triggerSpinSparkle(this._revolverSparklePos);
    });
    this.turkeyLegHandRig.update(
      dt,
      elapsedSec,
      this.handleHeldTurkeyBoom,
    );
    this.campfireRig.update(dt, elapsedSec);
    this.flameBurstManager.update(dt);
    this.revolverParticleManager.update(dt);
    this.marshmallowBurstManager.update(dt);
    this.brownCrumbBurstManager.update(dt);

    if (
      this.cosmeticState.turkeyLeg &&
      !this.flameHammerEquipped &&
      !this.modStickEquipped
    ) {
      this.turkeyLegHandRig.getTipWorldPos(this._turkeyTipPos);
      const nearMouth =
        this._turkeyTipPos.distanceTo(this.headWorldPos) <= 0.34;
      if (nearMouth) {
        if (!this.turkeyHandMouthCooldown && this.turkeyLegHandRig.canEat()) {
          this.turkeyHandMouthCooldown = true;
          this.eatHeldTurkeyLeg();
        }
      } else {
        this.turkeyHandMouthCooldown = false;
      }
    }

    if (
      this.cosmeticState.campingStick &&
      !this.flameHammerEquipped &&
      !this.modStickEquipped
    ) {
      this.cosmeticsRig.getBackpackBowlWorldPos(this._campBowlPos);
      this.campingStickRig.getTipWorldPos(this._campTipPos);

      const leftNearBowl =
        this.handStates.left.active &&
        this.handStates.left.worldPos.distanceTo(this._campBowlPos) <= 0.34;
      const rightNearBowl =
        this.handStates.right.active &&
        (this.handStates.right.worldPos.distanceTo(this._campBowlPos) <= 0.34 ||
          this._campTipPos.distanceTo(this._campBowlPos) <= 0.32);

      if (leftNearBowl || rightNearBowl) {
        if (!this.campingBowlTouchCooldown && this.marshmallowState === 'empty') {
          this.campingBowlTouchCooldown = true;
          this.loadMarshmallowOnStick();
        }
      } else {
        this.campingBowlTouchCooldown = false;
      }

      if (this.marshmallowSizzleCooldown > 0) {
        this.marshmallowSizzleCooldown = Math.max(
          0,
          this.marshmallowSizzleCooldown - dt,
        );
      }

      if (
        this.campfireRig.isActive() &&
        (this.marshmallowState === 'raw' || this.marshmallowState === 'cooking')
      ) {
        this.campfireRig.getFireCenterWorld(this._campfireCenterPos);
        if (this._campTipPos.distanceTo(this._campfireCenterPos) <= 0.65) {
          this.marshmallowState = 'cooking';
          this.marshmallowCookProgress = Math.min(
            1,
            this.marshmallowCookProgress + dt / 3.0,
          );
          this.campingStickRig.setMarshmallowState(
            'cooking',
            this.marshmallowCookProgress,
          );
          if (Math.random() < 0.35) {
            this.marshmallowBurstManager.triggerCookSpark(this._campTipPos, 1);
          }
          if (this.marshmallowSizzleCooldown <= 0) {
            this.marshmallowSizzleCooldown = 0.36;
            this.playCampfireSizzleSound();
            if (inVR) this.pulseHaptics('right', 0.14, 10);
          }
          if (this.marshmallowCookProgress >= 1) {
            this.marshmallowState = 'cooked';
            this.campingStickRig.setMarshmallowState('cooked', 1);
            this.playMarshmallowPopSound(true);
            if (inVR) this.pulseHaptics('right', 0.55, 24);
            this.showNotification(
              'Marshmallow is COOKED! Bring it to your mouth (or click Eat) to eat it!',
            );
          }
        }
      }

      if (
        this.marshmallowState === 'cooked' &&
        this._campTipPos.distanceTo(this.headWorldPos) <= 0.35
      ) {
        this.eatMarshmallow();
      }
    }

    this.worldMap.update(
      dt,
      elapsedSec,
      this.handStates.left,
      this.handStates.right,
      (side, fromOutside) => {
        if (fromOutside) {
          this.teleportToPvpArena(side);
        } else {
          this.teleportToPlazaFromPvp(side);
        }
      },
      (side) => {
        this.playCosmeticButtonSound();
        if (inVR) this.pulseHaptics(side, 0.35, 16);
        this.showNotification(
          this.modRoomUnlocked
            ? 'Mod Room Unlocked! Walk inside!'
            : `Mod Room LOCKED! Check ID (${this.playerId}) on Computer & send to owner.`,
        );
      },
      (side) => {
        this.handleOwnerVentInteract('vent', side);
      },
      (side) => {
        this.handleOwnerVentInteract('aura', side);
      },
      (side) => {
        this.teleportToMonkeyRoom(side);
      },
    );

    this.gameModeBoard.update(
      dt,
      this.handStates.left,
      this.handStates.right,
      (key, side) => {
        this.handleGameModeInput(key, side);
      },
    );

    this.forestBotManager.update(
      dt,
      elapsedSec,
      this.headWorldPos,
      this.handStates.left,
      this.handStates.right,
      (roundNum) => {
        this.playCosmeticButtonSound();
        this.showNotification(
          roundNum === 3
            ? 'FINAL ROUND 3/3 — 6 Pro Wall-Climbing & Juking Bots!'
            : 'INFECTION ROUND 2/3 — 5 Faster Climbing & Juking Bots!',
        );
      },
      (ev) => {
        this.handleBotTagged(ev);
      },
    );

    if (this.infectionVictoryTimer > 0) {
      this.infectionVictoryTimer = Math.max(0, this.infectionVictoryTimer - dt);
      if (this.infectionVictoryTimer === 0) {
        this.teleportToMonkeyRoom(
          undefined,
          'INFECTION COMPLETE! Cleared Round 3 and returned to Monkey Room!',
        );
      }
    }

    this.modRoomConsole.update(
      dt,
      elapsedSec,
      this.handStates.left,
      this.handStates.right,
      (action, side) => {
        this.handleModRoomAction(action);
        if (inVR) this.pulseHaptics(side, 0.38, 18);
      },
    );

    this.cosmeticsStand.update(
      dt,
      elapsedSec,
      this.handStates.left,
      this.handStates.right,
      (id, side) => {
        this.toggleCosmetic(id);
        if (inVR) this.pulseHaptics(side, 0.35, 18);
      },
    );

    this.goldBundleStatue.update(
      dt,
      elapsedSec,
      this.handStates.left,
      this.handStates.right,
      (side) => {
        this.activateGoldBundle();
        if (inVR) this.pulseHaptics(side, 0.42, 22);
      },
    );

    this.cowboyBundleStatue.update(
      dt,
      elapsedSec,
      this.handStates.left,
      this.handStates.right,
      (side) => {
        this.activateCowboyBundle();
        if (inVR) this.pulseHaptics(side, 0.42, 22);
      },
    );

    this.purpleMonkeyShowcase.update(
      dt,
      elapsedSec,
      this.handStates.left,
      this.handStates.right,
      (side) => {
        this.toggleCosmetic('purpleMonkey');
        if (inVR) this.pulseHaptics(side, 0.42, 22);
      },
    );

    this.shopAtmKiosk.update(
      dt,
      elapsedSec,
      this.handStates.left,
      this.handStates.right,
      (action, side) => {
        this.handleAtmAction(action);
        if (inVR) this.pulseHaptics(side, 0.38, 18);
      },
    );

    this.worldMap.updateCashPickups(
      dt,
      elapsedSec,
      this.headWorldPos,
      this.handStates.left.worldPos,
      this.handStates.right.worldPos,
      (amount) => {
        this.money += amount;
        saveMoney(this.money);
        this.shopAtmKiosk.syncState(
          this.rocks,
          this.goldBundleUnlocked,
          this.cosmeticState.goldSuit,
          this.money,
        );
        this.refreshLeaderboardAndComputer();
        this.saveGameData(false);
        this.playCosmeticButtonSound();
        if (inVR) {
          this.pulseHaptics('left', 0.4, 18);
          this.pulseHaptics('right', 0.4, 18);
        }
        this.showNotification(
          `Picked up +$${amount} Cash! (Money: $${this.money} — Buy Rocks at Shop ATM!)`,
        );
      },
    );

    if (!this.banned) {
      this.paycheckTimer += dt;
      if (this.paycheckTimer >= 25.0) {
        this.paycheckTimer = 0;
        this.money += 1;
        saveMoney(this.money);
        this.shopAtmKiosk.syncState(
          this.rocks,
          this.goldBundleUnlocked,
          this.cosmeticState.goldSuit,
          this.money,
        );
        this.refreshLeaderboardAndComputer();
        this.saveGameData(false);
      }
    }

    this.syncShopMusicMedia(false, dt);
    this.shopBoombox.update(
      dt,
      elapsedSec,
      this.handStates.left,
      this.handStates.right,
      (side) => {
        this.toggleShopMusicMute();
        if (inVR) this.pulseHaptics(side, 0.38, 18);
      },
    );

    this.shopTurkeyLeg.update(
      dt,
      elapsedSec,
      this.handStates.left,
      this.handStates.right,
      this.handleTurkeyBite,
      this.handleTurkeyBoom,
    );

    this.computer.update(
      dt,
      this.handStates.left,
      this.handStates.right,
    );

    const onBoardTouch = (ev: LeaderboardActionEvent, side: 'left' | 'right') => {
      this.handleLeaderboardAction(ev);
      if (inVR) this.pulseHaptics(side, 0.36, 18);
    };
    this.leaderboard.update(
      this.handStates.left,
      this.handStates.right,
      onBoardTouch,
    );
    this.plazaLeaderboard.update(
      this.handStates.left,
      this.handStates.right,
      onBoardTouch,
    );

    if (inVR) {
      this.updateVRMenusAndRays();
    }
    this.updateHandWorldVelocities(dt);

    // Zone / Room Detection, Flame Hammer Auto-Unequip & Live Multiplayer Sync
    const nextZone = this.worldMap.getZoneAt(
      this.headWorldPos.x,
      this.headWorldPos.z,
    );
    if (nextZone !== this.currentZone) {
      this.currentZone = nextZone;
      this.leaderboard.setCurrentZone(nextZone);
      this.plazaLeaderboard.setCurrentZone(nextZone);
      this.refreshLeaderboardAndComputer();
      if (nextZone === 'OWNER VAULT' && this.ownerUnlocked) {
        this.ownerPulseCount += 1;
        this.showNotification('Entered Secret OWNER VAULT!');
      }
    }
    if (
      this.currentZone !== 'PVP ARENA' &&
      this.flameHammerEquipped &&
      !this.flameHammerFromMod
    ) {
      this.toggleFlameHammer(false);
      this.showNotification('Left PvP Arena — Flame Hammer unequipped.');
    }

    this.multiplayer.updateAvatars(dt, elapsedSec);
    this.multiplayer.sendPoseIfDue(
      nowMs,
      this.headWorldPos,
      this.headMesh.quaternion,
      this.handStates.left.worldPos,
      this.handStates.left.active,
      this.handStates.right.worldPos,
      this.handStates.right.active,
      this.currentZone,
    );

    if (this.modStickEquipped) {
      this.modStickRig.getShaftSegmentWorldPos(
        this._stickBasePos,
        this._stickTipPos,
      );
      this.multiplayer.checkStickKicks(
        nowMs,
        this._stickBasePos,
        this._stickTipPos,
        this.handStates.right.active,
        true,
        (targetName) => {
          this.modStickRig.triggerPoke();
          this.playTouchThump(5.6);
          if (inVR) this.pulseHaptics('right', 0.85, 30);
          this.showNotification(
            `STICK KICK! Touched ${targetName}'s head — Kicked out of the game!`,
          );
        },
      );
    }

    if (this.currentZone === 'PVP ARENA') {
      this.multiplayer.checkPvpHits(
        nowMs,
        this.handStates.left,
        this.handStates.right,
        this.flameHammerEquipped,
        (side, targetName, targetPos, flamed) => {
          this.localPvpTags += 1;
          this.rocks += 1;
          this.money += 3;
          saveRocks(this.rocks);
          saveMoney(this.money);
          this.shopAtmKiosk.syncState(
            this.rocks,
            this.goldBundleUnlocked,
            this.cosmeticState.goldSuit,
            this.money,
          );
          if (flamed) {
            this.flameBurstManager.triggerBurst(targetPos, 30);
          }
          this.syncMultiplayerProfile();
          this.refreshLeaderboardAndComputer();
          this.saveGameData(false);
          this.playTouchThump(flamed ? 5.2 : 4.2);
          if (inVR) this.pulseHaptics(side, flamed ? 0.72 : 0.5, 26);
          this.showNotification(
            flamed
              ? `FLAME HAMMER! Flamed ${targetName} (+1 Rock, +$3)`
              : `PVP HIT! Tagged ${targetName} (+1 Rock, +$3)`,
          );
        },
      );
    }

    this.skyDome.mesh.position.set(
      this.headWorldPos.x,
      0,
      this.headWorldPos.z,
    );

    this.groundMesh.position.x =
      Math.floor(this.playerRig.position.x / GROUND_TILE_SIZE) *
      GROUND_TILE_SIZE;
    this.groundMesh.position.y = GROUND_Y;
    this.groundMesh.position.z =
      Math.floor(this.playerRig.position.z / GROUND_TILE_SIZE) *
      GROUND_TILE_SIZE;

    this.sunLight.target.position.set(
      this.headWorldPos.x,
      GROUND_Y,
      this.headWorldPos.z,
    );
    this.sunLight.position.set(
      this.headWorldPos.x + 5,
      12,
      this.headWorldPos.z + 4,
    );

    if (!inVR) {
      const horizDist = Math.cos(this.orbitPitch) * this.orbitDist;
      this.desktopCamera.position.set(
        this.headWorldPos.x + Math.sin(this.orbitYaw) * horizDist,
        Math.max(
          GROUND_Y + 0.18,
          this.headWorldPos.y + Math.sin(this.orbitPitch) * this.orbitDist,
        ),
        this.headWorldPos.z + Math.cos(this.orbitYaw) * horizDist,
      );
      this.desktopCamera.lookAt(
        this.headWorldPos.x,
        this.headWorldPos.y - 0.22,
        this.headWorldPos.z,
      );

      const hudIntervalMs = this.graphicsSmoothMode ? 220 : 100;
      if (nowMs - this.lastHudEmitMs > hudIntervalMs) {
        this.lastHudEmitMs = nowMs;
        this.emitHudNow(false);
      }
    }

    // Distance-gate reflectors BEFORE rendering so out-of-range mirrors cleanly display dark backing (no stale matrix glitch)
    const homeMirrorMaxDistSq =
      this.graphicsMirrorMode === 'ECO' ? 32.0 : HOME_MIRROR_MAX_DIST_SQ;
    this.mirrorReflector.visible =
      this.graphicsMirrorMode !== 'OFF' &&
      this.headWorldPos.distanceToSquared(MIRROR_POS) <= homeMirrorMaxDistSq;
    this.worldMap.updateMirrorVisibility(this.headWorldPos);

    this.cosmeticsRig.setFirstPersonHidden(inVR);
    this.rainbowFaceRig.setFirstPersonHidden(inVR);
    this.renderer.render(
      this.scene,
      inVR ? this.vrCamera : this.desktopCamera,
    );
  }

  private emitHudNow(inVR: boolean): void {
    this.callbacks.onHudChange({
      modeText: inVR ? 'WebXR VR' : 'Desktop Preview',
      eyeToFloor: this.eyeToFloor,
      handTouching:
        this.handStates.left.grounded || this.handStates.right.grounded,
      inVR,
      playerName: this.computer.getProfile().name,
      roomCode: this.roomCode,
      zone: this.currentZone,
      money: this.money,
      rocks: this.rocks,
      onlineCount: Math.max(1, this.mpPlayers.length),
      totalOnlineCount: this.totalOnlineCount,
      onlineRooms: [...this.onlineRooms],
      mpConnected: this.mpConnected,
      isMod: this.modRoomUnlocked,
      isOwner: this.ownerUnlocked,
      ownerPulseCount: this.ownerPulseCount,
      isBanned: this.banned,
      reportVotes: this.reportVotes,
      selfId: this.mpPlayers.length > 0 ? this.mpSelfId : 'local',
      lobbyPlayers: [...this.mpPlayers],
      mutedIds: Array.from(this.multiplayer.getMutedIds()),
      hiddenIds: Array.from(this.multiplayer.getHiddenIds()),
      reportedIds: Array.from(this.multiplayer.getReportedIds()),
      shopMusicMuted: this.shopMusicMuted,
      campingStickEquipped: this.cosmeticState.campingStick,
      marshmallowState: this.marshmallowState,
      marshmallowCookProgress: this.marshmallowCookProgress,
      campfireActive: this.campfireRig.isActive(),
      cowboyBundleUnlocked: this.cowboyBundleUnlocked,
      revolverEquipped: this.isRevolverHeld(),
      revolverSpinning: this.revolverHandRig.isSpinning(),
      smoothMode: this.graphicsSmoothMode,
      kickedBy: this.kickedOutBy,
      gameMode: this.forestBotManager.getMode(),
      infectionRound: this.forestBotManager.getRound(),
      botsRemaining: this.forestBotManager.getRemainingCount(),
      totalBots: this.forestBotManager.getTotalCount(),
      selectedBoardMode: this.selectedBoardMode,
    });
  }

  private scheduleSoftwareTick(): void {
    if (this.disposed || this.renderer.xr.isPresenting) return;
    this.tickFrame(undefined);
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        if (sync) {
          const poll = () => {
            if (this.disposed || this.renderer.xr.isPresenting) {
              gl.deleteSync(sync);
              return;
            }
            const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (state === gl.UNSIGNALED) {
              this.softFrameId = window.setTimeout(poll, 5);
            } else {
              gl.deleteSync(sync);
              this.softFrameId = window.setTimeout(() => {
                this.scheduleSoftwareTick();
              }, 80);
            }
          };
          this.softFrameId = window.setTimeout(poll, 5);
          return;
        }
      }
    } catch {
      // Fallback to paced timeout if fenceSync is unavailable
    }
    this.softFrameId = window.setTimeout(() => {
      this.scheduleSoftwareTick();
    }, 80);
  }

  private startLoop(): void {
    if (this.isSoftwareGl) {
      this.scheduleSoftwareTick();
    } else {
      this.renderer.setAnimationLoop(this.onXRAnimationFrame);
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.softFrameId) {
      clearTimeout(this.softFrameId);
      this.softFrameId = 0;
    }
    this.renderer.setAnimationLoop(null);
    this.renderer.xr.removeEventListener(
      'sessionstart',
      this.handleXRSessionStart,
    );
    this.renderer.xr.removeEventListener('sessionend', this.handleXRSessionEnd);

    this.unbindEvents();
    this.xrController.dispose();

    this.saveManager.dispose();
    this.multiplayer.dispose();
    this.worldMap.dispose();
    this.modRoomConsole.dispose();
    this.gameModeBoard.dispose();
    this.forestBotManager.dispose();
    this.flameHammerRig.dispose();
    this.modStickRig.dispose();
    this.campingStickRig.dispose();
    this.purpleMonkeyHandRig.dispose();
    this.revolverHandRig.dispose();
    this.revolverParticleManager.dispose();
    this.turkeyLegHandRig.dispose();
    this.campfireRig.dispose();
    this.marshmallowBurstManager.dispose();
    this.brownCrumbBurstManager.dispose();
    this.flameBurstManager.dispose();
    this.leaderboard.dispose();
    this.plazaLeaderboard.dispose();
    this.cosmeticsRig.dispose();
    this.cosmeticsStand.dispose();
    this.goldBundleStatue.dispose();
    this.cowboyBundleStatue.dispose();
    this.purpleMonkeyShowcase.dispose();
    this.shopAtmKiosk.dispose();
    this.shopBoombox.dispose();
    this.stopTurkeyEatAudio();
    this.shopTurkeyLeg.dispose();
    if (this.shopMusicEl) {
      this.shopMusicEl.pause();
      this.shopMusicEl.removeAttribute('src');
      this.shopMusicEl.load();
      this.shopMusicEl = null;
    }
    this.computer.dispose();
    this.modBadgeRig.dispose();
    this.rainbowFaceRig.dispose();
    this.nameplateTex.dispose();
    this.vrNotifTex.dispose();

    this.groundTexture.dispose();
    this.skyDome.texture.dispose();
    this.envRenderTarget.dispose();
    this.mirrorReflector.dispose();

    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) {
        mesh.geometry.dispose();
      }
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material.dispose();
        }
      }
    });

    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
