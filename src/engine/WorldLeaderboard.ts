import * as THREE from 'three';
import { OrientedCollider } from './GoldBundleStatue';
import { NetPlayerState } from '../net/MultiplayerClient';

export type LeaderboardActionType = 'mute' | 'hide' | 'report';

export interface LeaderboardActionEvent {
  type: LeaderboardActionType;
  playerId: string;
  playerName: string;
}

interface ButtonHitZone {
  type: LeaderboardActionType;
  playerId: string;
  playerName: string;
  // Canvas coords (0..768, 0..700)
  cx: number;
  cy: number;
  cw: number;
  ch: number;
  worldCenter: THREE.Vector3;
}

const BOARD_W_PX = 768;
const BOARD_H_PX = 700;
const FACE_W = 1.52;
const FACE_H = 1.38;
const TOUCH_RADIUS = 0.145;

export class WorldLeaderboard {
  public readonly group = new THREE.Group();
  private readonly colliders: OrientedCollider[] = [];
  private readonly boardCanvas: HTMLCanvasElement;
  private readonly boardTex: THREE.CanvasTexture;
  private readonly faceMesh: THREE.Mesh;
  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];

  private roomCode = 'PUBLIC';
  private connected = false;
  private currentZone = 'YOUR ROOM';
  private selfId: string | null = null;
  private players: NetPlayerState[] = [];
  private mutedIds = new Set<string>();
  private hiddenIds = new Set<string>();
  private reportedIds = new Set<string>();

  private readonly hitZones: ButtonHitZone[] = [];
  private readonly handCooldown = { left: false, right: false };
  private readonly _raycaster = new THREE.Raycaster();
  private readonly _tmpLocal = new THREE.Vector3();

  constructor(position: THREE.Vector3, yaw: number) {
    this.group.position.copy(position);
    this.group.rotation.y = yaw;

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.5,
      metalness: 0.25,
    });
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.65,
      metalness: 0.2,
    });
    this.sharedMats.push(frameMat, postMat);

    // Timber / steel floor stand
    const postGeo = new THREE.BoxGeometry(0.1, 1.85, 0.1);
    const footGeo = new THREE.BoxGeometry(0.16, 0.08, 0.44);
    this.sharedGeos.push(postGeo, footGeo);

    for (const px of [-0.74, 0.74]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(px, 0.925, -0.02);
      post.castShadow = true;
      post.receiveShadow = true;
      this.group.add(post);

      const foot = new THREE.Mesh(footGeo, frameMat);
      foot.position.set(px, 0.04, -0.02);
      foot.castShadow = true;
      foot.receiveShadow = true;
      this.group.add(foot);
    }

    // Backing board
    const backW = 1.62;
    const backH = 1.48;
    const backGeo = new THREE.BoxGeometry(backW, backH, 0.08);
    const backMesh = new THREE.Mesh(backGeo, frameMat);
    backMesh.position.set(0, 1.12, 0.02);
    backMesh.castShadow = true;
    backMesh.receiveShadow = true;
    this.group.add(backMesh);
    this.sharedGeos.push(backGeo);

    // Canvas display
    this.boardCanvas = document.createElement('canvas');
    this.boardCanvas.width = BOARD_W_PX;
    this.boardCanvas.height = BOARD_H_PX;
    this.boardTex = new THREE.CanvasTexture(this.boardCanvas);
    this.boardTex.colorSpace = THREE.SRGBColorSpace;
    const faceGeo = new THREE.PlaneGeometry(FACE_W, FACE_H);
    const faceMat = new THREE.MeshBasicMaterial({ map: this.boardTex });
    this.faceMesh = new THREE.Mesh(faceGeo, faceMat);
    this.faceMesh.position.set(0, 1.12, 0.063);
    this.group.add(this.faceMesh);
    this.sharedGeos.push(faceGeo);
    this.sharedMats.push(faceMat);

    // Tight OBB collider for board + stand
    this.group.updateMatrixWorld(true);
    const center = new THREE.Vector3(0, 0.94, 0.0);
    this.group.localToWorld(center);
    this.colliders.push({
      center,
      halfExtents: new THREE.Vector3(backW * 0.5, 0.94, 0.14),
      yaw,
      slipPercentage: 0.03,
    });

    this.redraw();
  }

  public getColliders(): OrientedCollider[] {
    return this.colliders;
  }

  public updateData(params: {
    roomCode: string;
    connected: boolean;
    currentZone: string;
    selfId: string | null;
    players: NetPlayerState[];
    mutedIds?: Set<string>;
    hiddenIds?: Set<string>;
    reportedIds?: Set<string>;
  }): void {
    this.roomCode = params.roomCode;
    this.connected = params.connected;
    this.currentZone = params.currentZone;
    this.selfId = params.selfId;
    this.players = params.players;
    if (params.mutedIds) this.mutedIds = new Set(params.mutedIds);
    if (params.hiddenIds) this.hiddenIds = new Set(params.hiddenIds);
    if (params.reportedIds) this.reportedIds = new Set(params.reportedIds);
    this.redraw();
  }

  public setCurrentZone(zone: string): void {
    if (this.currentZone !== zone) {
      this.currentZone = zone;
      this.redraw();
    }
  }

  private canvasToWorld(pxX: number, pxY: number, out: THREE.Vector3): void {
    const u = pxX / BOARD_W_PX;
    const v = 1 - pxY / BOARD_H_PX;
    out.set((u - 0.5) * FACE_W, (v - 0.5) * FACE_H, 0.03);
    this.faceMesh.localToWorld(out);
  }

  private redraw(): void {
    const c = this.boardCanvas.getContext('2d');
    if (!c) return;
    const W = BOARD_W_PX;
    const H = BOARD_H_PX;
    this.hitZones.length = 0;
    this.group.updateMatrixWorld(true);

    c.fillStyle = '#07101f';
    c.fillRect(0, 0, W, H);
    c.strokeStyle = '#38bdf8';
    c.lineWidth = 8;
    c.strokeRect(6, 6, W - 12, H - 12);

    // Header
    c.fillStyle = '#0f2544';
    c.fillRect(14, 14, W - 28, 72);
    c.textAlign = 'left';
    c.fillStyle = '#f8fafc';
    c.font = 'bold 36px system-ui, sans-serif';
    c.fillText('LOBBY LEADERBOARD', 30, 62);

    // Connection / Online count
    c.textAlign = 'right';
    c.fillStyle = this.connected ? '#4ade80' : '#fbbf24';
    c.font = 'bold 24px monospace';
    const count = Math.max(1, this.players.length);
    c.fillText(
      this.connected ? `ONLINE: ${count}` : 'LOCAL MODE',
      W - 30,
      58,
    );

    // Room Code + Current Zone Banner
    c.fillStyle = '#0c1c36';
    c.fillRect(24, 98, W - 48, 84);
    c.strokeStyle = '#22d3ee';
    c.lineWidth = 3;
    c.strokeRect(24, 98, W - 48, 84);

    c.textAlign = 'left';
    c.fillStyle = '#94a3b8';
    c.font = 'bold 21px monospace';
    c.fillText('LOBBY CODE:', 40, 132);
    c.fillStyle = '#fde047';
    c.font = 'bold 28px monospace';
    c.fillText(this.roomCode, 194, 134);

    c.fillStyle = '#94a3b8';
    c.font = 'bold 21px monospace';
    c.fillText('YOU ARE IN:', 40, 168);
    c.fillStyle = '#4ade80';
    c.font = 'bold 26px monospace';
    c.fillText(this.currentZone, 194, 169);

    c.textAlign = 'right';
    c.fillStyle = '#f87171';
    c.font = 'bold 18px monospace';
    c.fillText('10 VOTES = BAN', W - 40, 168);

    // Table header
    c.fillStyle = '#64748b';
    c.font = 'bold 18px monospace';
    c.textAlign = 'left';
    c.fillText('PLAYER (ZONE · KOs)', 36, 212);
    c.textAlign = 'right';
    c.fillText('MUTE   HIDE   REPORT', W - 36, 212);

    // Player rows (self first if tied, sort by KOs)
    const sorted = [...this.players].sort((a, b) => {
      if (a.id === this.selfId) return -1;
      if (b.id === this.selfId) return 1;
      if (b.pvpTags !== a.pvpTags) return b.pvpTags - a.pvpTags;
      return a.name.localeCompare(b.name);
    });

    const visibleRows = sorted.slice(0, 6);
    visibleRows.forEach((p, idx) => {
      const y = 224 + idx * 70;
      const rowH = 62;
      const isSelf = p.id === this.selfId;
      const isMuted = this.mutedIds.has(p.id);
      const isHidden = this.hiddenIds.has(p.id);
      const hasReported = this.reportedIds.has(p.id);
      const votes = p.reportVotes ?? 0;

      c.fillStyle = isSelf ? '#0f2d46' : idx % 2 === 0 ? '#0b1629' : '#081222';
      c.fillRect(24, y, W - 48, rowH);
      c.strokeStyle = p.banned ? '#ef4444' : isSelf ? '#38bdf8' : '#1e293b';
      c.lineWidth = isSelf || p.banned ? 3 : 2;
      c.strokeRect(24, y, W - 48, rowH);

      // Fur color swatch
      const hex = p.cosmetics.goldSuit
        ? '#facc15'
        : `#${(p.colorHex >>> 0).toString(16).padStart(6, '0')}`;
      c.fillStyle = hex;
      c.beginPath();
      c.arc(50, y + 31, 13, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#ffffff';
      c.lineWidth = 2;
      c.stroke();

      // Player Name + OWNER / MOD / VIP / BAN
      c.textAlign = 'left';
      const ownerPrefix = p.owner ? '[OWNER]' : '';
      const modPrefix = p.mod ? '[MOD]' : '';
      const rankPrefix = `${ownerPrefix}${modPrefix}${ownerPrefix || modPrefix ? ' ' : ''}`;
      const vipPrefix = p.vip ? '[VIP] ' : '';
      const selfSuffix = isSelf ? ' (YOU)' : '';
      c.fillStyle = p.banned
        ? '#fca5a5'
        : p.owner
          ? '#fde047'
          : p.mod
            ? '#ff4d6d'
            : p.vip
              ? '#facc15'
              : '#f8fafc';
      c.font = 'bold 21px monospace';
      c.fillText(
        `${rankPrefix}${vipPrefix}${p.name}${selfSuffix}`.slice(0, 24),
        74,
        y + 26,
      );

      // Zone + PvP Score + Votes
      c.fillStyle = '#38bdf8';
      c.font = 'bold 17px monospace';
      const voteLabel = votes > 0 ? ` · V:${votes}/10` : '';
      c.fillText(`${p.zone || 'YOUR ROOM'} · KO:${p.pvpTags}${voteLabel}`, 74, y + 50);

      if (isSelf) {
        c.textAlign = 'right';
        c.fillStyle = p.banned ? '#f87171' : '#4ade80';
        c.font = 'bold 19px monospace';
        c.fillText(
          p.banned ? `BANNED (${votes}/10)` : 'LOCAL PLAYER',
          W - 38,
          y + 38,
        );
        return;
      }

      // Interactive MUTE / HIDE / REPORT buttons
      const drawBtn = (
        type: LeaderboardActionType,
        bx: number,
        bw: number,
        label: string,
        fill: string,
        stroke: string,
        textColor: string,
      ) => {
        const by = y + 10;
        const bh = 42;
        c.fillStyle = fill;
        c.fillRect(bx, by, bw, bh);
        c.strokeStyle = stroke;
        c.lineWidth = 2.5;
        c.strokeRect(bx, by, bw, bh);

        c.textAlign = 'center';
        c.fillStyle = textColor;
        c.font = 'bold 17px monospace';
        c.fillText(label, bx + bw * 0.5, by + 27);

        const worldCenter = new THREE.Vector3();
        this.canvasToWorld(bx + bw * 0.5, by + bh * 0.5, worldCenter);
        this.hitZones.push({
          type,
          playerId: p.id,
          playerName: p.name,
          cx: bx,
          cy: by,
          cw: bw,
          ch: bh,
          worldCenter,
        });
      };

      drawBtn(
        'mute',
        420,
        92,
        isMuted ? 'MUTED' : 'MUTE',
        isMuted ? '#475569' : '#0f172a',
        isMuted ? '#f8fafc' : '#38bdf8',
        isMuted ? '#ffffff' : '#7dd3fc',
      );

      drawBtn(
        'hide',
        522,
        88,
        isHidden ? 'HIDDEN' : 'HIDE',
        isHidden ? '#3b0764' : '#0f172a',
        isHidden ? '#e879f9' : '#a855f7',
        isHidden ? '#f5d0fe' : '#d8b4fe',
      );

      const repLabel = p.banned
        ? 'BANNED'
        : hasReported
          ? `V:${votes}/10`
          : 'REPORT';
      drawBtn(
        'report',
        620,
        112,
        repLabel,
        p.banned || hasReported ? '#7f1d1d' : '#1f080a',
        '#ef4444',
        '#fecaca',
      );
    });

    c.textAlign = 'center';
    c.fillStyle = '#94a3b8';
    c.font = 'bold 17px monospace';
    c.fillText(
      'CLICK OR TOUCH MUTE / HIDE / REPORT · 10 VOTES = BAN (NO PUB & NO COSMETICS)',
      W / 2,
      H - 22,
    );

    this.boardTex.needsUpdate = true;
  }

  public raycastAction(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
  ): LeaderboardActionEvent | null {
    this._raycaster.set(origin, dir);
    const hits = this._raycaster.intersectObject(this.faceMesh, false);
    if (hits.length === 0 || hits[0].distance > 12.0 || !hits[0].uv) {
      return null;
    }
    const pxX = hits[0].uv.x * BOARD_W_PX;
    const pxY = (1 - hits[0].uv.y) * BOARD_H_PX;

    for (const z of this.hitZones) {
      if (
        pxX >= z.cx &&
        pxX <= z.cx + z.cw &&
        pxY >= z.cy &&
        pxY <= z.cy + z.ch
      ) {
        return {
          type: z.type,
          playerId: z.playerId,
          playerName: z.playerName,
        };
      }
    }
    return null;
  }

  public update(
    leftHand: { active: boolean; worldPos: THREE.Vector3 },
    rightHand: { active: boolean; worldPos: THREE.Vector3 },
    onAction: (ev: LeaderboardActionEvent, side: 'left' | 'right') => void,
  ): void {
    const checkHand = (
      side: 'left' | 'right',
      hand: { active: boolean; worldPos: THREE.Vector3 },
    ) => {
      if (!hand.active) {
        this.handCooldown[side] = false;
        return;
      }

      let nearest: ButtonHitZone | null = null;
      let nearestDist = TOUCH_RADIUS;
      for (const hz of this.hitZones) {
        const d = hand.worldPos.distanceTo(hz.worldCenter);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = hz;
        }
      }

      if (nearest) {
        if (!this.handCooldown[side]) {
          this.handCooldown[side] = true;
          onAction(
            {
              type: nearest.type,
              playerId: nearest.playerId,
              playerName: nearest.playerName,
            },
            side,
          );
        }
      } else {
        // Ensure cooldown clears once hand pulls back from board
        this._tmpLocal.copy(hand.worldPos);
        this.faceMesh.worldToLocal(this._tmpLocal);
        if (Math.abs(this._tmpLocal.z) > TOUCH_RADIUS + 0.06) {
          this.handCooldown[side] = false;
        }
      }
    };

    checkHand('left', leftHand);
    checkHand('right', rightHand);
  }

  public dispose(): void {
    this.boardTex.dispose();
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
  }
}
