import * as THREE from 'three';

export type ActiveForestMode = 'NONE' | 'CASUAL' | 'INFECTION';

interface TreeNode {
  x: number;
  z: number;
  scale: number;
}

interface DeckNode {
  x: number;
  z: number;
  halfW: number;
  topY: number;
}

const FOREST_TREES: TreeNode[] = [
  { x: 2.2, z: -9.8, scale: 1.05 },
  { x: 11.4, z: -10.0, scale: 1.15 },
  { x: -4.2, z: -10.6, scale: 1.2 },
  { x: 17.6, z: -10.2, scale: 1.1 },
  { x: -12.5, z: -13.5, scale: 1.25 },
  { x: -17.2, z: -21.5, scale: 1.3 },
  { x: -8.0, z: -25.8, scale: 1.15 },
  { x: -15.8, z: -33.8, scale: 1.35 },
  { x: -11.2, z: -44.2, scale: 1.25 },
  { x: -17.5, z: -49.5, scale: 1.2 },
  { x: 0.4, z: -19.5, scale: 1.1 },
  { x: 11.2, z: -22.0, scale: 1.2 },
  { x: -2.8, z: -33.5, scale: 1.28 },
  { x: 12.8, z: -35.8, scale: 1.32 },
  { x: 1.2, z: -47.5, scale: 1.35 },
  { x: 11.8, z: -48.2, scale: 1.25 },
  { x: 24.5, z: -14.8, scale: 1.2 },
  { x: 26.8, z: -28.0, scale: 1.35 },
  { x: 23.2, z: -41.5, scale: 1.28 },
];

const FOREST_DECKS: DeckNode[] = [
  { x: 4.5, z: -31.5, halfW: 1.75, topY: 1.65 },
  { x: -11.5, z: -22.0, halfW: 1.45, topY: 1.55 },
  { x: 20.5, z: -24.5, halfW: 1.55, topY: 1.72 },
  { x: 5.0, z: -45.5, halfW: 1.85, topY: 2.2 },
];

const BOT_NAMES = [
  'JUKES',
  'PINCH',
  'BRANCHY',
  'WALLPRO',
  'LUCIO',
  'BARK',
  'ZOOM',
  'APEX',
];

const BOT_COLORS = [
  0x22d3ee,
  0x4ade80,
  0xa855f7,
  0xfacc15,
  0x38bdf8,
  0xf472b6,
];

type BotBehaviorState =
  | 'RUN'
  | 'JUKE'
  | 'TREE_CLIMB'
  | 'WALL_CLIMB'
  | 'DECK_HOP';

interface SmartBot {
  id: number;
  name: string;
  baseColor: number;
  group: THREE.Group;
  headMesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
  torsoMesh: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftHandMesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
  rightHandMesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
  hitProxy: THREE.Mesh;
  badgeSprite: THREE.Sprite;
  badgeTex: THREE.CanvasTexture;
  badgeCanvas: HTMLCanvasElement;
  ringMesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;

  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  targetYaw: number;
  gaitPhase: number;
  tagged: boolean;
  taggedFadeTimer: number;

  behavior: BotBehaviorState;
  behaviorTimer: number;
  jukeCooldown: number;
  climbTargetTree: TreeNode | null;
  climbTargetY: number;
  wallTargetSide: 'WEST' | 'EAST' | 'NORTH' | 'SOUTH' | null;
  waypoint: THREE.Vector3;
  hitCenterWorld: THREE.Vector3;
}

export interface BotTagEvent {
  botName: string;
  botPos: THREE.Vector3;
  remainingInRound: number;
  round: number;
  roundCleared: boolean;
  victory: boolean;
}

export class ForestBotManager {
  public readonly group = new THREE.Group();
  private bots: SmartBot[] = [];

  private mode: ActiveForestMode = 'NONE';
  private round = 1;
  private roundTransitionTimer = 0;
  private pendingNextRound = 0;

  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];
  private readonly _raycaster = new THREE.Raycaster();
  private readonly _toPlayer = new THREE.Vector3();
  private readonly _tmpDir = new THREE.Vector3();

  private readonly headGeo: THREE.SphereGeometry;
  private readonly torsoGeo: THREE.BoxGeometry;
  private readonly armGeo: THREE.CapsuleGeometry;
  private readonly handGeo: THREE.SphereGeometry;
  private readonly hitGeo: THREE.SphereGeometry;
  private readonly ringGeo: THREE.RingGeometry;
  private readonly hitMat: THREE.MeshBasicMaterial;
  private readonly visorMat: THREE.MeshStandardMaterial;

  constructor() {
    this.headGeo = new THREE.SphereGeometry(0.17, 14, 12);
    this.torsoGeo = new THREE.BoxGeometry(0.32, 0.38, 0.22);
    this.armGeo = new THREE.CapsuleGeometry(0.058, 0.28, 4, 8);
    this.handGeo = new THREE.SphereGeometry(0.085, 10, 8);
    this.hitGeo = new THREE.SphereGeometry(0.55, 8, 8);
    this.ringGeo = new THREE.RingGeometry(0.34, 0.44, 24);
    this.ringGeo.rotateX(-Math.PI / 2);

    this.hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.visorMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x1e293b,
      roughness: 0.25,
      metalness: 0.65,
    });

    this.sharedGeos.push(
      this.headGeo,
      this.torsoGeo,
      this.armGeo,
      this.handGeo,
      this.hitGeo,
      this.ringGeo,
    );
    this.sharedMats.push(this.hitMat, this.visorMat);
  }

  public getMode(): ActiveForestMode {
    return this.mode;
  }

  public getRound(): number {
    return this.round;
  }

  public getRemainingCount(): number {
    if (this.mode !== 'INFECTION') return 0;
    let count = 0;
    for (const b of this.bots) {
      if (!b.tagged) count++;
    }
    return count;
  }

  public getTotalCount(): number {
    return this.bots.length;
  }

  public stop(): void {
    this.mode = 'NONE';
    this.round = 1;
    this.roundTransitionTimer = 0;
    this.pendingNextRound = 0;
    this.clearBots();
  }

  public startCasual(): void {
    this.mode = 'CASUAL';
    this.round = 1;
    this.roundTransitionTimer = 0;
    this.pendingNextRound = 0;
    this.spawnWave(3, false);
  }

  public startInfection(roundNum = 1): void {
    this.mode = 'INFECTION';
    this.round = Math.max(1, Math.min(3, roundNum));
    this.roundTransitionTimer = 0;
    this.pendingNextRound = 0;
    const count = this.round === 1 ? 4 : this.round === 2 ? 5 : 6;
    this.spawnWave(count, true);
  }

  private clearBots(): void {
    for (const b of this.bots) {
      this.group.remove(b.group);
      b.badgeTex.dispose();
      b.headMesh.material.dispose();
      b.torsoMesh.material.dispose();
      b.ringMesh.material.dispose();
      (b.badgeSprite.material as THREE.SpriteMaterial).dispose();
    }
    this.bots = [];
  }

  private spawnWave(count: number, isInfection: boolean): void {
    this.clearBots();

    const spawnPoints: Array<[number, number, number]> = [
      [-6.5, 0, -18.0],
      [14.5, 0, -21.0],
      [4.5, 1.65, -31.5],
      [-12.5, 0, -33.0],
      [20.5, 1.72, -24.5],
      [5.0, 2.2, -45.5],
      [-14.5, 0, -45.0],
      [24.0, 0, -38.0],
    ];

    for (let i = 0; i < count; i++) {
      const sp = spawnPoints[i % spawnPoints.length];
      const baseColor = BOT_COLORS[i % BOT_COLORS.length];
      const name = isInfection
        ? `${BOT_NAMES[i % BOT_NAMES.length]} R${this.round}`
        : `${BOT_NAMES[(i + 3) % BOT_NAMES.length]} (CHILL)`;
      const bot = this.createBot(i, name, baseColor, sp[0], sp[1], sp[2]);
      // Give each bot varied initial parkour state
      if (i % 3 === 1) {
        bot.behavior = 'TREE_CLIMB';
        bot.climbTargetTree =
          FOREST_TREES[(i * 4 + this.round) % FOREST_TREES.length];
        bot.climbTargetY = 2.6 + (i % 3) * 0.7;
        bot.behaviorTimer = 3.2;
      } else if (i % 3 === 2) {
        bot.behavior = 'WALL_CLIMB';
        bot.wallTargetSide = i % 2 === 0 ? 'WEST' : 'EAST';
        bot.climbTargetY = 3.0 + (i % 2) * 1.1;
        bot.behaviorTimer = 3.0;
      } else {
        bot.behavior = 'RUN';
        bot.behaviorTimer = 2.4;
      }
      this.bots.push(bot);
      this.group.add(bot.group);
    }
  }

  private createBot(
    id: number,
    name: string,
    baseColor: number,
    x: number,
    y: number,
    z: number,
  ): SmartBot {
    const botGroup = new THREE.Group();
    botGroup.position.set(x, y, z);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: baseColor,
      roughness: 0.62,
      metalness: 0.08,
    });
    const torsoMat = new THREE.MeshStandardMaterial({
      color: baseColor,
      roughness: 0.68,
      metalness: 0.06,
    });

    const torsoMesh = new THREE.Mesh(this.torsoGeo, torsoMat);
    torsoMesh.position.set(0, 0.34, 0);
    torsoMesh.castShadow = true;
    botGroup.add(torsoMesh);

    const headMesh = new THREE.Mesh(this.headGeo, bodyMat);
    headMesh.position.set(0, 0.66, 0);
    headMesh.castShadow = true;
    botGroup.add(headMesh);

    // Visor eyes facing +Z in bot local space
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.08, 0.08),
      this.visorMat,
    );
    visor.position.set(0, 0.03, 0.14);
    headMesh.add(visor);
    this.sharedGeos.push(visor.geometry);

    const makeArm = (sideX: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(sideX, 0.48, 0);
      const limb = new THREE.Mesh(this.armGeo, bodyMat);
      limb.position.set(0, -0.2, 0.04);
      limb.rotation.x = 0.25;
      pivot.add(limb);
      const hand = new THREE.Mesh(this.handGeo, bodyMat);
      hand.position.set(0, -0.42, 0.1);
      pivot.add(hand);
      botGroup.add(pivot);
      return { pivot, hand };
    };

    const leftArm = makeArm(-0.22);
    const rightArm = makeArm(0.22);

    const hitProxy = new THREE.Mesh(this.hitGeo, this.hitMat);
    hitProxy.position.set(0, 0.48, 0);
    hitProxy.userData.forestBotId = id;
    botGroup.add(hitProxy);

    const ringMat = new THREE.MeshBasicMaterial({
      color: this.mode === 'INFECTION' ? 0x38bdf8 : 0x4ade80,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(this.ringGeo, ringMat);
    ringMesh.position.set(0, 0.04, 0);
    botGroup.add(ringMesh);

    const badgeCanvas = document.createElement('canvas');
    badgeCanvas.width = 320;
    badgeCanvas.height = 96;
    const badgeTex = new THREE.CanvasTexture(badgeCanvas);
    badgeTex.colorSpace = THREE.SRGBColorSpace;
    const badgeMat = new THREE.SpriteMaterial({
      map: badgeTex,
      depthTest: false,
      transparent: true,
    });
    const badgeSprite = new THREE.Sprite(badgeMat);
    badgeSprite.position.set(0, 1.06, 0);
    badgeSprite.scale.set(1.05, 0.32, 1);
    botGroup.add(badgeSprite);

    const bot: SmartBot = {
      id,
      name,
      baseColor,
      group: botGroup,
      headMesh,
      torsoMesh,
      leftArmPivot: leftArm.pivot,
      rightArmPivot: rightArm.pivot,
      leftHandMesh: leftArm.hand,
      rightHandMesh: rightArm.hand,
      hitProxy,
      badgeSprite,
      badgeTex,
      badgeCanvas,
      ringMesh,
      pos: new THREE.Vector3(x, y, z),
      vel: new THREE.Vector3(),
      yaw: Math.random() * Math.PI * 2,
      targetYaw: Math.random() * Math.PI * 2,
      gaitPhase: Math.random() * Math.PI * 2,
      tagged: false,
      taggedFadeTimer: 0,
      behavior: 'RUN',
      behaviorTimer: 2.0,
      jukeCooldown: 0,
      climbTargetTree: null,
      climbTargetY: 3.2,
      wallTargetSide: null,
      waypoint: new THREE.Vector3(x, y, z),
      hitCenterWorld: new THREE.Vector3(x, y + 0.48, z),
    };

    this.drawBotBadge(bot);
    return bot;
  }

  private drawBotBadge(bot: SmartBot): void {
    const ctx = bot.badgeCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 320, 96);
    ctx.fillStyle = bot.tagged
      ? 'rgba(124, 45, 18, 0.92)'
      : 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(6, 10, 308, 76);
    ctx.strokeStyle = bot.tagged
      ? '#fb923c'
      : this.mode === 'INFECTION'
        ? '#38bdf8'
        : '#4ade80';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 10, 308, 76);
    ctx.textAlign = 'center';
    ctx.fillStyle = bot.tagged ? '#fed7aa' : '#ffffff';
    ctx.font = 'bold 28px monospace';
    ctx.fillText(bot.name, 160, 44);
    ctx.fillStyle = bot.tagged
      ? '#facc15'
      : this.mode === 'INFECTION'
        ? '#7dd3fc'
        : '#86efac';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(
      bot.tagged
        ? 'TAGGED ✓'
        : this.mode === 'INFECTION'
          ? 'RUNNER • TAG ME!'
          : 'CHILL MONKEY',
      160,
      72,
    );
    bot.badgeTex.needsUpdate = true;
  }

  private getFloorHeightAt(x: number, z: number): number {
    let h = 0;
    for (const d of FOREST_DECKS) {
      if (
        Math.abs(x - d.x) <= d.halfW &&
        Math.abs(z - d.z) <= d.halfW
      ) {
        h = Math.max(h, d.topY);
      }
    }
    return h;
  }

  private pickNearestTree(x: number, z: number): TreeNode {
    let best = FOREST_TREES[0];
    let bestD = Infinity;
    for (const t of FOREST_TREES) {
      const d = (t.x - x) * (t.x - x) + (t.z - z) * (t.z - z);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  }

  private pickNearestWallSide(
    x: number,
    z: number,
  ): 'WEST' | 'EAST' | 'NORTH' | 'SOUTH' {
    const dWest = Math.abs(x - -21.2);
    const dEast = Math.abs(x - 31.2);
    const dNorth = Math.abs(z - -55.2);
    const dSouth = Math.abs(z - -6.4);
    const minD = Math.min(dWest, dEast, dNorth, dSouth);
    if (minD === dWest) return 'WEST';
    if (minD === dEast) return 'EAST';
    if (minD === dNorth) return 'NORTH';
    return 'SOUTH';
  }

  private tagBot(bot: SmartBot): BotTagEvent {
    bot.tagged = true;
    bot.taggedFadeTimer = 1.6;
    bot.vel.y = 4.6;
    bot.headMesh.material.color.setHex(0xff4d00);
    bot.headMesh.material.emissive.setHex(0xea580c);
    bot.headMesh.material.emissiveIntensity = 0.65;
    bot.torsoMesh.material.color.setHex(0xff5500);
    bot.torsoMesh.material.emissive.setHex(0xc2410c);
    bot.torsoMesh.material.emissiveIntensity = 0.55;
    bot.ringMesh.material.color.setHex(0xf97316);
    this.drawBotBadge(bot);

    const remaining = this.getRemainingCount();
    const roundCleared = remaining === 0;
    const victory = roundCleared && this.round >= 3;

    if (roundCleared && !victory) {
      this.pendingNextRound = this.round + 1;
      this.roundTransitionTimer = 2.0;
    }

    return {
      botName: bot.name,
      botPos: bot.hitCenterWorld.clone(),
      remainingInRound: remaining,
      round: this.round,
      roundCleared,
      victory,
    };
  }

  public raycastTag(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist = 2.6,
  ): BotTagEvent | null {
    if (this.mode !== 'INFECTION') return null;
    const proxies: THREE.Object3D[] = [];
    for (const b of this.bots) {
      if (!b.tagged) proxies.push(b.hitProxy);
    }
    if (proxies.length === 0) return null;

    this._raycaster.set(origin, dir);
    const hits = this._raycaster.intersectObjects(proxies, false);
    if (hits.length > 0 && hits[0].distance <= maxDist) {
      const id = hits[0].object.userData.forestBotId as number | undefined;
      const bot = this.bots.find((b) => b.id === id && !b.tagged);
      if (bot) {
        return this.tagBot(bot);
      }
    }
    return null;
  }

  public update(
    dt: number,
    elapsedSec: number,
    playerHead: THREE.Vector3,
    leftHand: { active: boolean; worldPos: THREE.Vector3 },
    rightHand: { active: boolean; worldPos: THREE.Vector3 },
    onRoundStart: (roundNum: number) => void,
    onBotTagged: (ev: BotTagEvent) => void,
  ): void {
    if (this.mode === 'NONE') return;

    if (this.roundTransitionTimer > 0 && this.pendingNextRound > 0) {
      this.roundTransitionTimer = Math.max(0, this.roundTransitionTimer - dt);
      if (this.roundTransitionTimer === 0) {
        const nextR = this.pendingNextRound;
        this.pendingNextRound = 0;
        this.startInfection(nextR);
        onRoundStart(nextR);
        return;
      }
    }

    const roundSpeedBoost =
      this.mode === 'CASUAL'
        ? 4.6
        : this.round === 1
          ? 5.6
          : this.round === 2
            ? 6.6
            : 7.7;

    for (const bot of this.bots) {
      if (bot.tagged) {
        bot.vel.y -= 12.0 * dt;
        bot.pos.y += bot.vel.y * dt;
        const floorY = this.getFloorHeightAt(bot.pos.x, bot.pos.z);
        if (bot.pos.y < floorY) {
          bot.pos.y = floorY;
          bot.vel.y = Math.abs(bot.vel.y) * 0.45;
        }
        bot.yaw += dt * 7.5;
        bot.leftArmPivot.rotation.x = -2.4;
        bot.rightArmPivot.rotation.x = -2.4;
        bot.group.position.copy(bot.pos);
        bot.group.rotation.y = bot.yaw;
        if (bot.taggedFadeTimer > 0) {
          bot.taggedFadeTimer = Math.max(0, bot.taggedFadeTimer - dt);
          if (bot.taggedFadeTimer === 0) {
            bot.group.visible = false;
          }
        }
        continue;
      }

      bot.behaviorTimer -= dt;
      bot.jukeCooldown = Math.max(0, bot.jukeCooldown - dt);

      this._toPlayer.set(
        bot.pos.x - playerHead.x,
        0,
        bot.pos.z - playerHead.z,
      );
      const distSqToPlayer = this._toPlayer.lengthSq();

      // Trigger smart juke or parkour escape when player closes in
      if (
        this.mode === 'INFECTION' &&
        distSqToPlayer < 8.5 * 8.5 &&
        bot.jukeCooldown <= 0 &&
        bot.behavior !== 'TREE_CLIMB' &&
        bot.behavior !== 'WALL_CLIMB'
      ) {
        const roll = Math.random();
        bot.jukeCooldown = this.round === 3 ? 1.15 : 1.7;
        if (roll < 0.34) {
          // Climb nearest tree to escape!
          bot.behavior = 'TREE_CLIMB';
          bot.climbTargetTree = this.pickNearestTree(bot.pos.x, bot.pos.z);
          bot.climbTargetY = 2.8 + Math.random() * 1.9;
          bot.behaviorTimer = 3.2;
        } else if (roll < 0.62) {
          // Sprint to nearest canyon cliff and wall-climb up!
          bot.behavior = 'WALL_CLIMB';
          bot.wallTargetSide = this.pickNearestWallSide(bot.pos.x, bot.pos.z);
          bot.climbTargetY = 3.2 + Math.random() * 1.8;
          bot.behaviorTimer = 3.2;
        } else {
          // Ankle-breaker lateral juke + vault hop!
          bot.behavior = 'JUKE';
          bot.behaviorTimer = 1.05;
          const awayAngle = Math.atan2(this._toPlayer.x, this._toPlayer.z);
          const sideSign = Math.random() < 0.5 ? -1 : 1;
          bot.targetYaw = awayAngle + sideSign * (0.95 + Math.random() * 0.55);
          if (bot.pos.y <= this.getFloorHeightAt(bot.pos.x, bot.pos.z) + 0.08) {
            bot.vel.y = 4.9 + this.round * 0.45;
          }
        }
      }

      // Cycle parkour behaviors smoothly
      if (bot.behaviorTimer <= 0) {
        const pick = Math.random();
        if (pick < 0.32) {
          bot.behavior = 'TREE_CLIMB';
          bot.climbTargetTree =
            FOREST_TREES[Math.floor(Math.random() * FOREST_TREES.length)];
          bot.climbTargetY = 2.5 + Math.random() * 2.0;
          bot.behaviorTimer = 3.4;
        } else if (pick < 0.56) {
          bot.behavior = 'WALL_CLIMB';
          const sides: Array<'WEST' | 'EAST' | 'NORTH' | 'SOUTH'> = [
            'WEST',
            'EAST',
            'NORTH',
            'SOUTH',
          ];
          bot.wallTargetSide = sides[Math.floor(Math.random() * sides.length)];
          bot.climbTargetY = 2.8 + Math.random() * 2.2;
          bot.behaviorTimer = 3.3;
        } else if (pick < 0.76) {
          bot.behavior = 'DECK_HOP';
          const deck =
            FOREST_DECKS[Math.floor(Math.random() * FOREST_DECKS.length)];
          bot.waypoint.set(
            deck.x + (Math.random() - 0.5) * 1.4,
            deck.topY,
            deck.z + (Math.random() - 0.5) * 1.4,
          );
          bot.behaviorTimer = 3.2;
        } else {
          bot.behavior = 'RUN';
          bot.waypoint.set(
            -18 + Math.random() * 46,
            0,
            -53 + Math.random() * 43,
          );
          bot.behaviorTimer = 2.6;
        }
      }

      // Compute steering & vertical climb physics
      let targetSpeed = roundSpeedBoost;
      let climbing = false;

      if (bot.behavior === 'TREE_CLIMB' && bot.climbTargetTree) {
        const dx = bot.climbTargetTree.x - bot.pos.x;
        const dz = bot.climbTargetTree.z - bot.pos.z;
        const dist = Math.hypot(dx, dz);
        const grabRadius = 0.72 * bot.climbTargetTree.scale + 0.38;
        if (dist > grabRadius + 0.25) {
          bot.targetYaw = Math.atan2(dx, dz);
          targetSpeed = roundSpeedBoost * 1.05;
        } else {
          // Latch onto tree trunk & vertical climb!
          climbing = true;
          targetSpeed = 1.6;
          const angleAround =
            Math.atan2(bot.pos.z - bot.climbTargetTree.z, bot.pos.x - bot.climbTargetTree.x) +
            dt * 1.5;
          bot.pos.x =
            bot.climbTargetTree.x + Math.cos(angleAround) * grabRadius;
          bot.pos.z =
            bot.climbTargetTree.z + Math.sin(angleAround) * grabRadius;
          bot.targetYaw = Math.atan2(-dx, -dz);
          if (bot.pos.y < bot.climbTargetY) {
            bot.vel.y = 3.4 + this.round * 0.45;
          } else {
            bot.vel.y = Math.sin(elapsedSec * 6.0) * 0.5;
            // After reaching branch height, leap away!
            if (bot.behaviorTimer < 0.7) {
              bot.behavior = 'RUN';
              bot.vel.y = 5.4;
              bot.targetYaw += Math.PI;
            }
          }
        }
      } else if (bot.behavior === 'WALL_CLIMB' && bot.wallTargetSide) {
        let wx = bot.pos.x;
        let wz = bot.pos.z;
        let wallNormalYaw = 0;
        if (bot.wallTargetSide === 'WEST') {
          wx = -21.25;
          wz = THREE.MathUtils.clamp(bot.pos.z, -52, -9);
          wallNormalYaw = -Math.PI / 2;
        } else if (bot.wallTargetSide === 'EAST') {
          wx = 31.25;
          wz = THREE.MathUtils.clamp(bot.pos.z, -52, -9);
          wallNormalYaw = Math.PI / 2;
        } else if (bot.wallTargetSide === 'NORTH') {
          wx = THREE.MathUtils.clamp(bot.pos.x, -18, 28);
          wz = -55.2;
          wallNormalYaw = Math.PI;
        } else {
          wx = THREE.MathUtils.clamp(bot.pos.x, -18, 1);
          wz = -6.3;
          wallNormalYaw = 0;
        }

        const dx = wx - bot.pos.x;
        const dz = wz - bot.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.75) {
          bot.targetYaw = Math.atan2(dx, dz);
          targetSpeed = roundSpeedBoost * 1.08;
        } else {
          // Wall-climb straight up the cliff!
          climbing = true;
          targetSpeed = 1.9;
          bot.targetYaw = wallNormalYaw;
          if (bot.pos.y < bot.climbTargetY) {
            bot.vel.y = 3.8 + this.round * 0.5;
          } else {
            // Kick off wall back into Forest!
            bot.behavior = 'JUKE';
            bot.behaviorTimer = 1.1;
            bot.targetYaw = wallNormalYaw + Math.PI;
            bot.vel.y = 5.2;
          }
        }
      } else if (bot.behavior === 'DECK_HOP') {
        const dx = bot.waypoint.x - bot.pos.x;
        const dz = bot.waypoint.z - bot.pos.z;
        bot.targetYaw = Math.atan2(dx, dz);
        if (
          bot.pos.y < bot.waypoint.y - 0.15 &&
          Math.hypot(dx, dz) < 3.5 &&
          bot.pos.y <= this.getFloorHeightAt(bot.pos.x, bot.pos.z) + 0.1
        ) {
          bot.vel.y = 5.8;
        }
      } else if (bot.behavior === 'JUKE') {
        targetSpeed = roundSpeedBoost * 1.24;
      } else {
        // RUN / evade
        if (this.mode === 'INFECTION' && distSqToPlayer < 13 * 13) {
          const awayAngle = Math.atan2(this._toPlayer.x, this._toPlayer.z);
          bot.targetYaw = awayAngle + Math.sin(elapsedSec * 2.2 + bot.id) * 0.45;
        } else {
          const dx = bot.waypoint.x - bot.pos.x;
          const dz = bot.waypoint.z - bot.pos.z;
          if (dx * dx + dz * dz < 2.2) {
            bot.waypoint.set(
              -18 + Math.random() * 46,
              0,
              -53 + Math.random() * 43,
            );
          }
          bot.targetYaw = Math.atan2(
            bot.waypoint.x - bot.pos.x,
            bot.waypoint.z - bot.pos.z,
          );
        }
      }

      // Smoothly turn yaw
      let angleDiff = bot.targetYaw - bot.yaw;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      bot.yaw += angleDiff * Math.min(1, dt * 8.5);

      if (!climbing) {
        bot.vel.x = Math.sin(bot.yaw) * targetSpeed;
        bot.vel.z = Math.cos(bot.yaw) * targetSpeed;
        bot.vel.y -= 13.5 * dt;
      } else {
        bot.vel.x *= 0.65;
        bot.vel.z *= 0.65;
      }

      bot.pos.x += bot.vel.x * dt;
      bot.pos.z += bot.vel.z * dt;
      bot.pos.y += bot.vel.y * dt;

      // Stay cleanly inside Forest Canyon bounds
      if (bot.pos.x < -21.2) {
        bot.pos.x = -21.2;
        bot.targetYaw = Math.PI / 2;
      } else if (bot.pos.x > 31.2) {
        bot.pos.x = 31.2;
        bot.targetYaw = -Math.PI / 2;
      }
      if (bot.pos.z < -55.2) {
        bot.pos.z = -55.2;
        bot.targetYaw = 0;
      } else if (bot.pos.z > -6.5) {
        bot.pos.z = -6.5;
        bot.targetYaw = Math.PI;
      }

      const floorY = this.getFloorHeightAt(bot.pos.x, bot.pos.z);
      if (bot.pos.y <= floorY) {
        bot.pos.y = floorY;
        bot.vel.y = 0;
      }
      if (bot.pos.y > 5.4) {
        bot.pos.y = 5.4;
        bot.vel.y = Math.min(0, bot.vel.y);
      }

      // Expressive Gorilla arm swing & climbing animation
      const animRate = climbing ? 13.5 : 8.5;
      bot.gaitPhase += dt * animRate;
      if (climbing) {
        bot.leftArmPivot.rotation.x = -2.2 + Math.sin(bot.gaitPhase) * 0.85;
        bot.rightArmPivot.rotation.x =
          -2.2 + Math.sin(bot.gaitPhase + Math.PI) * 0.85;
        bot.torsoMesh.rotation.x = 0.08;
      } else {
        bot.leftArmPivot.rotation.x = -0.35 + Math.sin(bot.gaitPhase) * 0.95;
        bot.rightArmPivot.rotation.x =
          -0.35 + Math.sin(bot.gaitPhase + Math.PI) * 0.95;
        bot.torsoMesh.rotation.x = 0.24;
      }

      bot.group.position.copy(bot.pos);
      bot.group.rotation.y = bot.yaw;
      bot.hitCenterWorld.set(bot.pos.x, bot.pos.y + 0.48, bot.pos.z);

      // Proximity tag check in INFECTION mode (hand reach or body touch)
      if (this.mode === 'INFECTION') {
        const hitLeft =
          leftHand.active &&
          leftHand.worldPos.distanceToSquared(bot.hitCenterWorld) <= 0.78 * 0.78;
        const hitRight =
          rightHand.active &&
          rightHand.worldPos.distanceToSquared(bot.hitCenterWorld) <=
            0.78 * 0.78;
        const hitBody =
          playerHead.distanceToSquared(bot.hitCenterWorld) <= 0.74 * 0.74;

        if (hitLeft || hitRight || hitBody) {
          onBotTagged(this.tagBot(bot));
        }
      }
    }
  }

  public dispose(): void {
    this.clearBots();
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
  }
}
