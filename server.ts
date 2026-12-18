import http from 'http';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SAVE_DIR = path.resolve(__dirname, '.data');
const SAVE_FILE = path.join(SAVE_DIR, 'saves.json');
const MOD_GRANTS_FILE = path.join(SAVE_DIR, 'mod_grants.json');
const BANS_FILE = path.join(SAVE_DIR, 'bans.json');

const BAN_VOTE_THRESHOLD = 10;
const PUBLIC_LOBBY_CODES = new Set(['PUBLIC', 'PVP', 'SHOP', 'TAG1']);

function isPublicLobbyCode(code: string): boolean {
  const clean = sanitizeCode(code);
  return PUBLIC_LOBBY_CODES.has(clean) || clean.startsWith('PUB');
}

// Strict Owner-only allowlist (ONLY this ID can enter Owner Vent & get Owner text!)
const OWNER_ONLY_IDS: string[] = ['119356'];
const ownerOnlyIds = new Set<string>(OWNER_ONLY_IDS);

// Owner-approved Player IDs that have Mod access (add IDs sent by the owner here!)
const INITIAL_OWNER_MOD_IDS: string[] = ['119356', '679306'];
const grantedModIds = new Set<string>([...OWNER_ONLY_IDS, ...INITIAL_OWNER_MOD_IDS]);
const RAINBOW_FACE_IDS = new Set<string>(['679306']);

export interface NetCosmeticState {
  topHat: boolean;
  shades: boolean;
  goldShades: boolean;
  crown: boolean;
  propellerCap: boolean;
  goldSuit: boolean;
  campingStick?: boolean;
  fez?: boolean;
  purpleMonkey?: boolean;
  turkeyLeg?: boolean;
  cowboyHat?: boolean;
  cowboySuit?: boolean;
  revolver?: boolean;
  flameHammer?: boolean;
  modStick?: boolean;
}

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

interface ClientConn {
  id: string;
  playerId: string;
  ws: WebSocket;
  isAlive: boolean;
  roomCode: string | null;
  player: NetPlayerState;
  lastTaggedAt: number;
}

export interface RoomDirectoryEntry {
  code: string;
  players: number;
  isPublic: boolean;
  sampleNames: string[];
  zones: string[];
}

const rooms = new Map<string, Map<string, ClientConn>>();
let nextClientNum = 1;

function sanitizeCode(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
  return s.slice(0, 10) || 'PUBLIC';
}

function sanitizeName(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.toUpperCase().replace(/[^A-Z0-9 _-]/g, '').trim() : '';
  return s.slice(0, 12) || 'GORILLA';
}

function sanitizeCosmetics(raw: unknown): NetCosmeticState {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<NetCosmeticState>;
  return {
    topHat: !!obj.topHat,
    shades: !!obj.shades,
    goldShades: !!obj.goldShades,
    crown: !!obj.crown,
    propellerCap: !!obj.propellerCap,
    goldSuit: !!obj.goldSuit,
    campingStick: !!obj.campingStick,
    fez: !!obj.fez,
    purpleMonkey: !!obj.purpleMonkey,
    turkeyLeg: !!obj.turkeyLeg,
    cowboyHat: !!obj.cowboyHat,
    cowboySuit: !!obj.cowboySuit,
    revolver: !!obj.revolver,
    flameHammer: !!obj.flameHammer,
    modStick: !!obj.modStick,
  };
}

interface PersistedPlayerSave {
  playerId?: string;
  profile: {
    name: string;
    colorR: number;
    colorG: number;
    colorB: number;
    turnDegrees: number;
    showNameplate: boolean;
  };
  cosmetics: NetCosmeticState;
  unlockedCosmetics?: Partial<NetCosmeticState>;
  goldBundleUnlocked: boolean;
  cowboyBundleUnlocked?: boolean;
  rocks: number;
  money?: number;
  pvpTags: number;
  roomCode: string;
  hackState: {
    speed: boolean;
    superJump: boolean;
    lowGrav: boolean;
    longArms: boolean;
  };
  flameHammerUnlocked: boolean;
  modRoomUnlocked?: boolean;
  updatedAt: number;
}

interface ModerationRecord {
  reportVotes: number;
  voters: string[];
  reasons: Record<string, number>;
  banned: boolean;
  bannedAt?: number;
}

const saveStore = new Map<string, PersistedPlayerSave>();
const moderationStore = new Map<string, ModerationRecord>();
let saveFlushTimer: ReturnType<typeof setTimeout> | null = null;
let bansFlushTimer: ReturnType<typeof setTimeout> | null = null;

function sanitizeSaveId(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.replace(/[^a-zA-Z0-9_-]/g, '') : '';
  return s.slice(0, 48);
}

function sanitizePlayerId(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
  return s.slice(0, 12);
}

function getBanState(playerId: string): { banned: boolean; reportVotes: number } {
  if (!playerId || ownerOnlyIds.has(playerId)) {
    return { banned: false, reportVotes: 0 };
  }
  const rec = moderationStore.get(playerId);
  if (!rec) return { banned: false, reportVotes: 0 };
  return {
    banned: !!rec.banned || rec.reportVotes >= BAN_VOTE_THRESHOLD,
    reportVotes: rec.reportVotes,
  };
}

function scheduleModGrantsFlush(): void {
  try {
    fs.mkdirSync(SAVE_DIR, { recursive: true });
    fs.writeFileSync(
      MOD_GRANTS_FILE,
      JSON.stringify(Array.from(grantedModIds.values()), null, 2),
      'utf8',
    );
  } catch {
    // Ignore write failures
  }
}

function applyModGrantLive(targetPlayerId: string, granted: boolean): void {
  const pid = sanitizePlayerId(targetPlayerId);
  if (!pid) return;
  const shouldHaveMod = granted || ownerOnlyIds.has(pid);
  if (shouldHaveMod) {
    grantedModIds.add(pid);
  } else {
    grantedModIds.delete(pid);
  }
  scheduleModGrantsFlush();

  for (const [roomCode, room] of rooms.entries()) {
    for (const conn of room.values()) {
      if (conn.playerId === pid) {
        conn.player.mod = shouldHaveMod;
        if (!shouldHaveMod) {
          conn.player.cosmetics.modStick = false;
        }
        sendJson(conn.ws, {
          type: 'mod:access_updated',
          modGranted: shouldHaveMod,
        });
        broadcastRoom(roomCode, {
          type: 'player:updated',
          id: conn.id,
          name: conn.player.name,
          colorHex: conn.player.colorHex,
          vip: conn.player.vip,
          mod: conn.player.mod,
          owner: conn.player.owner,
          faceRainbowText: conn.player.faceRainbowText,
          reportVotes: conn.player.reportVotes,
          banned: conn.player.banned,
          cosmetics: conn.player.cosmetics,
          zone: conn.player.zone,
          pvpTags: conn.player.pvpTags,
          rocks: conn.player.rocks,
        });
      }
    }
  }
}

function loadSaveStoreSync(): void {
  try {
    if (fs.existsSync(MOD_GRANTS_FILE)) {
      const grantsRaw = fs.readFileSync(MOD_GRANTS_FILE, 'utf8');
      const list = JSON.parse(grantsRaw) as unknown;
      if (Array.isArray(list)) {
        for (const item of list) {
          const pid = sanitizePlayerId(item);
          if (pid) grantedModIds.add(pid);
        }
      }
    }
    scheduleModGrantsFlush();
  } catch {
    // Ignore corrupt grants file
  }
  try {
    if (fs.existsSync(BANS_FILE)) {
      const bansRaw = fs.readFileSync(BANS_FILE, 'utf8');
      const parsedBans = JSON.parse(bansRaw) as Record<string, ModerationRecord>;
      for (const [k, v] of Object.entries(parsedBans)) {
        const pid = sanitizePlayerId(k);
        if (pid && !ownerOnlyIds.has(pid) && v && typeof v === 'object') {
          const voters = Array.isArray(v.voters)
            ? Array.from(new Set(v.voters.map((item) => sanitizePlayerId(item)).filter(Boolean)))
            : [];
          const reportVotes = Math.max(
            voters.length,
            typeof v.reportVotes === 'number' && Number.isFinite(v.reportVotes) ? Math.max(0, Math.round(v.reportVotes)) : 0,
          );
          moderationStore.set(pid, {
            reportVotes,
            voters,
            reasons: v.reasons && typeof v.reasons === 'object' ? v.reasons : {},
            banned: !!v.banned || reportVotes >= BAN_VOTE_THRESHOLD,
            bannedAt: typeof v.bannedAt === 'number' ? v.bannedAt : undefined,
          });
        }
      }
    }
  } catch {
    // Ignore corrupt bans file
  }
  try {
    if (!fs.existsSync(SAVE_FILE)) return;
    const raw = fs.readFileSync(SAVE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, PersistedPlayerSave>;
    for (const [k, v] of Object.entries(parsed)) {
      const id = sanitizeSaveId(k);
      if (id && v && typeof v === 'object') {
        saveStore.set(id, v);
      }
    }
  } catch {
    // Start with empty store if corrupt
  }
}

function scheduleSaveFlush(): void {
  if (saveFlushTimer) return;
  saveFlushTimer = setTimeout(async () => {
    saveFlushTimer = null;
    try {
      await fsp.mkdir(SAVE_DIR, { recursive: true });
      const obj = Object.fromEntries(saveStore.entries());
      await fsp.writeFile(SAVE_FILE, JSON.stringify(obj, null, 2), 'utf8');
    } catch {
      // Ignore write failures
    }
  }, 250);
}

function scheduleBansFlush(): void {
  if (bansFlushTimer) return;
  bansFlushTimer = setTimeout(async () => {
    bansFlushTimer = null;
    try {
      await fsp.mkdir(SAVE_DIR, { recursive: true });
      const obj = Object.fromEntries(moderationStore.entries());
      await fsp.writeFile(BANS_FILE, JSON.stringify(obj, null, 2), 'utf8');
    } catch {
      // Ignore write failures
    }
  }, 200);
}

function sanitizeSavePayload(raw: unknown): PersistedPlayerSave | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Record<string, unknown>;
  const prof = (src.profile && typeof src.profile === 'object' ? src.profile : {}) as Record<string, unknown>;
  const hacks = (src.hackState && typeof src.hackState === 'object' ? src.hackState : {}) as Record<string, unknown>;
  const clampInt = (val: unknown, min: number, max: number, fallback: number) => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
  };
  const turn = clampInt(prof.turnDegrees, 30, 90, 45);
  const playerId = sanitizePlayerId(src.playerId);
  const modGranted = playerId ? grantedModIds.has(playerId) : false;
  const { banned } = getBanState(playerId);
  const rawCosmetics = banned ? sanitizeCosmetics({}) : sanitizeCosmetics(src.cosmetics);
  if (!modGranted) {
    rawCosmetics.modStick = false;
  }
  const cleanRoom = sanitizeCode(src.roomCode);
  return {
    playerId: playerId || undefined,
    profile: {
      name: sanitizeName(prof.name),
      colorR: clampInt(prof.colorR, 0, 9, 2),
      colorG: clampInt(prof.colorG, 0, 9, 5),
      colorB: clampInt(prof.colorB, 0, 9, 9),
      turnDegrees: [30, 45, 60, 90].includes(turn) ? turn : 45,
      showNameplate: prof.showNameplate !== false,
    },
    cosmetics: rawCosmetics,
    unlockedCosmetics: sanitizeCosmetics(src.unlockedCosmetics),
    goldBundleUnlocked: !!src.goldBundleUnlocked,
    cowboyBundleUnlocked: !!src.cowboyBundleUnlocked,
    rocks: clampInt(src.rocks, 0, 999999, 0),
    money: clampInt(src.money, 0, 9999999, 25),
    pvpTags: clampInt(src.pvpTags, 0, 999999, 0),
    roomCode: banned && isPublicLobbyCode(cleanRoom) ? `BAN_${(playerId || 'PLAYER').slice(0, 6)}` : cleanRoom,
    hackState: {
      speed: false,
      superJump: false,
      lowGrav: false,
      longArms: false,
    },
    flameHammerUnlocked: !!src.flameHammerUnlocked,
    modRoomUnlocked: modGranted,
    updatedAt: Date.now(),
  };
}

function safeVec3(raw: unknown, fallback: [number, number, number]): [number, number, number] {
  if (!Array.isArray(raw) || raw.length < 3) return fallback;
  const x = Number(raw[0]);
  const y = Number(raw[1]);
  const z = Number(raw[2]);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return fallback;
  return [x, y, z];
}

function safeQuat(raw: unknown): [number, number, number, number] {
  if (!Array.isArray(raw) || raw.length < 4) return [0, 0, 0, 1];
  const x = Number(raw[0]);
  const y = Number(raw[1]);
  const z = Number(raw[2]);
  const w = Number(raw[3]);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(w)) {
    return [0, 0, 0, 1];
  }
  return [x, y, z, w];
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(code: string, payload: unknown, excludeId?: string): void {
  const room = rooms.get(code);
  if (!room) return;
  const raw = JSON.stringify(payload);
  for (const [cid, conn] of room.entries()) {
    if (excludeId && cid === excludeId) continue;
    if (conn.ws.readyState === WebSocket.OPEN) {
      conn.ws.send(raw);
    }
  }
}

function getRoomDirectory(): { totalOnline: number; rooms: RoomDirectoryEntry[] } {
  const resultMap = new Map<string, RoomDirectoryEntry>();
  for (const code of PUBLIC_LOBBY_CODES) {
    resultMap.set(code, {
      code,
      players: 0,
      isPublic: true,
      sampleNames: [],
      zones: [],
    });
  }
  let totalOnline = 0;
  for (const [code, room] of rooms.entries()) {
    if (code.startsWith('BAN_')) continue;
    totalOnline += room.size;
    const names: string[] = [];
    const zoneSet = new Set<string>();
    for (const c of room.values()) {
      if (names.length < 4) names.push(c.player.name);
      zoneSet.add(c.player.zone);
    }
    resultMap.set(code, {
      code,
      players: room.size,
      isPublic: isPublicLobbyCode(code),
      sampleNames: names,
      zones: Array.from(zoneSet),
    });
  }
  const list = Array.from(resultMap.values()).sort((a, b) => {
    if (b.players !== a.players) return b.players - a.players;
    if (a.isPublic !== b.isPublic) return a.isPublic ? -1 : 1;
    return a.code.localeCompare(b.code);
  });
  return { totalOnline, rooms: list };
}

function broadcastRoomDirectory(wss: WebSocketServer): void {
  const dir = getRoomDirectory();
  const raw = JSON.stringify({
    type: 'rooms:list',
    totalOnline: dir.totalOnline,
    rooms: dir.rooms,
  });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(raw);
    }
  }
}

function leaveCurrentRoom(conn: ClientConn): void {
  if (!conn.roomCode) return;
  const oldRoom = rooms.get(conn.roomCode);
  if (oldRoom) {
    oldRoom.delete(conn.id);
    if (oldRoom.size === 0) {
      rooms.delete(conn.roomCode);
    } else {
      broadcastRoom(conn.roomCode, { type: 'player:left', id: conn.id });
    }
  }
  conn.roomCode = null;
}

async function startServer(): Promise<void> {
  loadSaveStoreSync();

  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    let totalPlayers = 0;
    for (const r of rooms.values()) totalPlayers += r.size;
    res.json({ ok: true, rooms: rooms.size, players: totalPlayers, saves: saveStore.size });
  });

  app.get('/api/rooms', (_req, res) => {
    const dir = getRoomDirectory();
    res.json({ ok: true, ...dir });
  });

  app.get('/api/save/:saveId', (req, res) => {
    const id = sanitizeSaveId(req.params.saveId);
    if (!id) {
      res.status(400).json({ ok: false, error: 'Invalid save ID' });
      return;
    }
    const found = saveStore.get(id) ?? null;
    const queryPid = sanitizePlayerId(req.query.playerId);
    const effectivePid = queryPid || sanitizePlayerId(found?.playerId);
    const modGranted = effectivePid ? grantedModIds.has(effectivePid) : false;
    const ownerGranted = effectivePid ? ownerOnlyIds.has(effectivePid) : false;
    const { banned, reportVotes } = getBanState(effectivePid);
    res.json({
      ok: true,
      modGranted,
      ownerGranted,
      banned,
      reportVotes,
      data: found
        ? {
            ...found,
            modRoomUnlocked: modGranted,
            roomCode:
              banned && isPublicLobbyCode(found.roomCode)
                ? `BAN_${(effectivePid || 'PLAYER').slice(0, 6)}`
                : found.roomCode,
            cosmetics: banned
              ? sanitizeCosmetics({})
              : modGranted
                ? found.cosmetics
                : { ...found.cosmetics, modStick: false },
          }
        : null,
    });
  });

  app.post('/api/save/:saveId', (req, res) => {
    const id = sanitizeSaveId(req.params.saveId);
    if (!id) {
      res.status(400).json({ ok: false, error: 'Invalid save ID' });
      return;
    }
    const clean = sanitizeSavePayload(req.body);
    if (!clean) {
      res.status(400).json({ ok: false, error: 'Invalid save payload' });
      return;
    }
    saveStore.set(id, clean);
    scheduleSaveFlush();
    const ownerGranted = clean.playerId ? ownerOnlyIds.has(clean.playerId) : false;
    const { banned, reportVotes } = getBanState(clean.playerId ?? '');
    res.json({
      ok: true,
      updatedAt: clean.updatedAt,
      modGranted: !!clean.modRoomUnlocked,
      ownerGranted,
      banned,
      reportVotes,
    });
  });

  app.post('/api/moderation/unban', (req, res) => {
    const ownerId = sanitizePlayerId(req.body?.ownerId);
    const targetId = sanitizePlayerId(req.body?.targetPlayerId);
    if (!ownerId || !ownerOnlyIds.has(ownerId)) {
      res.status(403).json({ ok: false, error: 'Owner ID required' });
      return;
    }
    if (!targetId) {
      res.status(400).json({ ok: false, error: 'Invalid targetPlayerId' });
      return;
    }
    moderationStore.delete(targetId);
    scheduleBansFlush();
    res.json({ ok: true, targetPlayerId: targetId });
  });

  app.post('/api/moderation/grant-mod', (req, res) => {
    const ownerId = sanitizePlayerId(req.body?.ownerId);
    const targetId = sanitizePlayerId(req.body?.targetPlayerId);
    const granted = req.body?.granted !== false;
    if (!ownerId || !ownerOnlyIds.has(ownerId)) {
      res.status(403).json({ ok: false, error: 'Owner ID required' });
      return;
    }
    if (!targetId) {
      res.status(400).json({ ok: false, error: 'Invalid targetPlayerId' });
      return;
    }
    applyModGrantLive(targetId, granted);
    res.json({
      ok: true,
      targetPlayerId: targetId,
      modGranted: grantedModIds.has(targetId),
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const heartbeatInterval = setInterval(() => {
    for (const client of wss.clients) {
      const sock = client as WebSocket & { isAlive?: boolean };
      if (sock.isAlive === false) {
        sock.terminate();
        continue;
      }
      sock.isAlive = false;
      sock.ping();
    }
  }, 20000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  wss.on('connection', (ws) => {
    const id = `g_${nextClientNum++}`;
    (ws as WebSocket & { isAlive?: boolean }).isAlive = true;
    ws.on('pong', () => {
      (ws as WebSocket & { isAlive?: boolean }).isAlive = true;
    });

    const conn: ClientConn = {
      id,
      playerId: '',
      ws,
      isAlive: true,
      roomCode: null,
      lastTaggedAt: 0,
      player: {
        id,
        name: 'GORILLA',
        colorHex: 0x3b82f6,
        vip: false,
        mod: false,
        owner: false,
        faceRainbowText: false,
        reportVotes: 0,
        banned: false,
        cosmetics: sanitizeCosmetics({}),
        zone: 'YOUR ROOM',
        pvpTags: 0,
        rocks: 3,
        headPos: [0, 0.5, 0],
        headQuat: [0, 0, 0, 1],
        leftPos: [-0.3, 0.25, -0.3],
        leftActive: false,
        rightPos: [0.3, 0.25, -0.3],
        rightActive: false,
      },
    };

    ws.on('message', (data) => {
      (ws as WebSocket & { isAlive?: boolean }).isAlive = true;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(data)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = msg.type;

      if (type === 'ping') {
        sendJson(ws, { type: 'pong' });
        return;
      }

      if (type === 'rooms:request') {
        const dir = getRoomDirectory();
        sendJson(ws, {
          type: 'rooms:list',
          totalOnline: dir.totalOnline,
          rooms: dir.rooms,
        });
        return;
      }

      if (type === 'join') {
        const requestedCode = sanitizeCode(msg.code);
        leaveCurrentRoom(conn);

        conn.playerId = sanitizePlayerId(msg.playerId);
        const ownerGranted = conn.playerId ? ownerOnlyIds.has(conn.playerId) : false;
        const modGranted = conn.playerId ? (grantedModIds.has(conn.playerId) || ownerGranted) : false;
        const { banned, reportVotes } = getBanState(conn.playerId);

        let nextCode = requestedCode;
        let banBlockedPub = false;
        if (banned && isPublicLobbyCode(requestedCode)) {
          nextCode = `BAN_${(conn.playerId || conn.id).replace(/[^A-Z0-9]/g, '').slice(0, 6)}`;
          banBlockedPub = true;
        }

        conn.player.name = sanitizeName(msg.name);
        if (typeof msg.colorHex === 'number' && Number.isFinite(msg.colorHex)) {
          conn.player.colorHex = msg.colorHex & 0xffffff;
        }
        conn.player.vip = !!msg.vip;
        conn.player.mod = modGranted;
        conn.player.owner = ownerGranted;
        conn.player.faceRainbowText = conn.playerId ? RAINBOW_FACE_IDS.has(conn.playerId) : false;
        conn.player.reportVotes = reportVotes;
        conn.player.banned = banned;
        conn.player.cosmetics = banned
          ? sanitizeCosmetics({})
          : sanitizeCosmetics(msg.cosmetics);
        if (!modGranted) {
          conn.player.cosmetics.modStick = false;
        }
        if (typeof msg.zone === 'string') {
          conn.player.zone = msg.zone.slice(0, 20);
        }
        if (typeof msg.rocks === 'number' && Number.isFinite(msg.rocks)) {
          conn.player.rocks = Math.max(0, Math.round(msg.rocks));
        }

        let room = rooms.get(nextCode);
        if (!room) {
          room = new Map();
          rooms.set(nextCode, room);
        }
        conn.roomCode = nextCode;
        room.set(conn.id, conn);

        const existingPlayers = Array.from(room.values()).map((c) => c.player);
        sendJson(ws, {
          type: 'room:init',
          selfId: conn.id,
          code: nextCode,
          modGranted,
          ownerGranted,
          faceRainbowGranted: conn.player.faceRainbowText,
          banned,
          reportVotes,
          players: existingPlayers,
        });

        if (banBlockedPub) {
          sendJson(ws, {
            type: 'moderation:ban_blocked',
            requestedCode,
            reportVotes,
          });
        }

        broadcastRoom(
          nextCode,
          {
            type: 'player:joined',
            player: conn.player,
          },
          conn.id,
        );
        broadcastRoomDirectory(wss);
        return;
      }

      if (!conn.roomCode) return;

      if (type === 'pose') {
        conn.player.headPos = safeVec3(msg.headPos, conn.player.headPos);
        conn.player.headQuat = safeQuat(msg.headQuat);
        conn.player.leftPos = safeVec3(msg.leftPos, conn.player.leftPos);
        conn.player.leftActive = !!msg.leftActive;
        conn.player.rightPos = safeVec3(msg.rightPos, conn.player.rightPos);
        conn.player.rightActive = !!msg.rightActive;
        if (typeof msg.zone === 'string') {
          conn.player.zone = msg.zone.slice(0, 20);
        }

        broadcastRoom(
          conn.roomCode,
          {
            type: 'player:pose',
            id: conn.id,
            headPos: conn.player.headPos,
            headQuat: conn.player.headQuat,
            leftPos: conn.player.leftPos,
            leftActive: conn.player.leftActive,
            rightPos: conn.player.rightPos,
            rightActive: conn.player.rightActive,
            zone: conn.player.zone,
          },
          conn.id,
        );
        return;
      }

      if (type === 'profile') {
        if (msg.name !== undefined) conn.player.name = sanitizeName(msg.name);
        if (typeof msg.colorHex === 'number' && Number.isFinite(msg.colorHex)) {
          conn.player.colorHex = msg.colorHex & 0xffffff;
        }
        if (msg.vip !== undefined) conn.player.vip = !!msg.vip;
        const { banned, reportVotes } = getBanState(conn.playerId);
        conn.player.banned = banned;
        conn.player.reportVotes = reportVotes;
        if (banned) {
          conn.player.cosmetics = sanitizeCosmetics({});
        } else if (msg.cosmetics !== undefined) {
          conn.player.cosmetics = sanitizeCosmetics(msg.cosmetics);
          if (!conn.playerId || !grantedModIds.has(conn.playerId)) {
            conn.player.cosmetics.modStick = false;
          }
        }
        if (typeof msg.rocks === 'number' && Number.isFinite(msg.rocks)) {
          conn.player.rocks = Math.max(0, Math.round(msg.rocks));
        }
        if (typeof msg.zone === 'string') {
          conn.player.zone = msg.zone.slice(0, 20);
        }

        broadcastRoom(conn.roomCode, {
          type: 'player:updated',
          id: conn.id,
          name: conn.player.name,
          colorHex: conn.player.colorHex,
          vip: conn.player.vip,
          mod: conn.player.mod,
          owner: conn.player.owner,
          faceRainbowText: conn.player.faceRainbowText,
          reportVotes: conn.player.reportVotes,
          banned: conn.player.banned,
          cosmetics: conn.player.cosmetics,
          zone: conn.player.zone,
          pvpTags: conn.player.pvpTags,
          rocks: conn.player.rocks,
        });
        return;
      }

      if (type === 'revolver:shoot') {
        const muzzlePos = safeVec3(msg.muzzlePos, conn.player.rightPos);
        const dir = safeVec3(msg.dir, [0, 0, -1]);
        broadcastRoom(
          conn.roomCode,
          {
            type: 'revolver:shoot',
            id: conn.id,
            muzzlePos,
            dir,
          },
          conn.id,
        );
        return;
      }

      if (type === 'revolver:spin') {
        broadcastRoom(
          conn.roomCode,
          {
            type: 'revolver:spin',
            id: conn.id,
          },
          conn.id,
        );
        return;
      }

      if (type === 'pvp:hit') {
        const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
        const room = rooms.get(conn.roomCode);
        const target = room?.get(targetId);
        if (!target || target.id === conn.id) return;

        const now = Date.now();
        if (now - target.lastTaggedAt < 1500) return;
        target.lastTaggedAt = now;

        conn.player.pvpTags += 1;
        conn.player.rocks += 1;
        const impulse = safeVec3(msg.impulse, [0, 3.2, 3.5]);
        const flamed = !!msg.flamed;

        broadcastRoom(conn.roomCode, {
          type: 'pvp:tagged',
          attackerId: conn.id,
          attackerName: conn.player.name,
          targetId: target.id,
          targetName: target.player.name,
          impulse,
          flamed,
          attackerTags: conn.player.pvpTags,
          attackerRocks: conn.player.rocks,
        });
        return;
      }

      if (type === 'leaderboard:report') {
        const targetConnId = typeof msg.targetId === 'string' ? msg.targetId : '';
        const reasonRaw = typeof msg.reason === 'string' ? msg.reason.toUpperCase().replace(/[^A-Z0-9_]/g, '').slice(0, 16) : 'REPORT';
        const reason = reasonRaw || 'REPORT';
        const currentRoomCode = conn.roomCode;
        const room = rooms.get(currentRoomCode);
        const target = room?.get(targetConnId);
        if (!target || target.id === conn.id) return;

        if (target.player.owner || (target.playerId && ownerOnlyIds.has(target.playerId))) {
          sendJson(ws, {
            type: 'leaderboard:report_feedback',
            ok: false,
            targetId: target.id,
            targetName: target.player.name,
            message: 'Cannot report or ban the Owner!',
          });
          return;
        }

        const targetKey = target.playerId || target.id;
        const voterKey = conn.playerId || conn.id;
        let rec = moderationStore.get(targetKey);
        if (!rec) {
          rec = { reportVotes: 0, voters: [], reasons: {}, banned: false };
          moderationStore.set(targetKey, rec);
        }

        if (rec.voters.includes(voterKey)) {
          sendJson(ws, {
            type: 'leaderboard:report_feedback',
            ok: false,
            targetId: target.id,
            targetName: target.player.name,
            reportVotes: rec.reportVotes,
            message: `Already voted against ${target.player.name} (${rec.reportVotes}/${BAN_VOTE_THRESHOLD})`,
          });
          return;
        }

        rec.voters.push(voterKey);
        rec.reportVotes = rec.voters.length;
        rec.reasons[reason] = (rec.reasons[reason] ?? 0) + 1;
        const newlyBanned = rec.reportVotes >= BAN_VOTE_THRESHOLD && !rec.banned;
        if (rec.reportVotes >= BAN_VOTE_THRESHOLD) {
          rec.banned = true;
          if (!rec.bannedAt) rec.bannedAt = Date.now();
        }
        scheduleBansFlush();

        target.player.reportVotes = rec.reportVotes;
        target.player.banned = rec.banned;
        if (rec.banned) {
          target.player.cosmetics = sanitizeCosmetics({});
        }

        broadcastRoom(currentRoomCode, {
          type: 'player:updated',
          id: target.id,
          name: target.player.name,
          colorHex: target.player.colorHex,
          vip: target.player.vip,
          mod: target.player.mod,
          owner: target.player.owner,
          faceRainbowText: target.player.faceRainbowText,
          reportVotes: target.player.reportVotes,
          banned: target.player.banned,
          cosmetics: target.player.cosmetics,
          zone: target.player.zone,
          pvpTags: target.player.pvpTags,
          rocks: target.player.rocks,
        });

        broadcastRoom(currentRoomCode, {
          type: 'leaderboard:report_notice',
          targetId: target.id,
          targetName: target.player.name,
          reporterName: conn.player.name,
          reason,
          reportVotes: rec.reportVotes,
          banned: rec.banned,
        });

        if (rec.banned && newlyBanned) {
          sendJson(target.ws, {
            type: 'moderation:banned',
            reportVotes: rec.reportVotes,
            reason,
          });

          if (isPublicLobbyCode(currentRoomCode)) {
            const targetName = target.player.name;
            leaveCurrentRoom(target);
            const banCode = `BAN_${targetKey.replace(/[^A-Z0-9]/g, '').slice(0, 6)}`;
            const banRoom = new Map<string, ClientConn>();
            banRoom.set(target.id, target);
            rooms.set(banCode, banRoom);
            target.roomCode = banCode;

            sendJson(target.ws, {
              type: 'room:init',
              selfId: target.id,
              code: banCode,
              modGranted: !!target.player.mod,
              ownerGranted: !!target.player.owner,
              banned: true,
              reportVotes: rec.reportVotes,
              players: [target.player],
            });

            broadcastRoom(currentRoomCode, {
              type: 'mod:kick_notice',
              kickerName: 'LOBBY VOTE (10/10)',
              targetName,
            });
          }
        }
        return;
      }

      if (type === 'mod:kick') {
        if (!conn.playerId || !grantedModIds.has(conn.playerId)) return;
        const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
        const oldRoomCode = conn.roomCode;
        const room = rooms.get(oldRoomCode);
        const target = room?.get(targetId);
        if (!target || target.id === conn.id) return;

        const impulse = safeVec3(msg.impulse, [0, 7.5, 11.0]);
        const targetName = target.player.name;

        sendJson(target.ws, {
          type: 'mod:kicked',
          kickerId: conn.id,
          kickerName: conn.player.name,
          impulse,
        });

        // Remove kicked player from current room and disconnect them from the game
        leaveCurrentRoom(target);
        target.roomCode = null;

        broadcastRoom(oldRoomCode, {
          type: 'mod:kick_notice',
          kickerName: conn.player.name,
          targetName,
        });

        setTimeout(() => {
          try {
            if (target.ws.readyState === WebSocket.OPEN || target.ws.readyState === WebSocket.CONNECTING) {
              target.ws.close(4001, 'KICKED_BY_MODERATOR');
            }
          } catch {
            // Ignore close errors
          }
        }, 80);
        return;
      }

      if (type === 'owner:grant_mod') {
        if (!conn.playerId || !ownerOnlyIds.has(conn.playerId)) return;
        const targetConnId = typeof msg.targetId === 'string' ? msg.targetId : '';
        const targetPlayerIdRaw = sanitizePlayerId(msg.targetPlayerId);
        const granted = msg.granted !== false;
        let resolvedPid = targetPlayerIdRaw;
        if (!resolvedPid && targetConnId && conn.roomCode) {
          const targetConn = rooms.get(conn.roomCode)?.get(targetConnId);
          if (targetConn?.playerId) {
            resolvedPid = targetConn.playerId;
          }
        }
        if (resolvedPid) {
          applyModGrantLive(resolvedPid, granted);
        }
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(conn);
      broadcastRoomDirectory(wss);
    });
  });

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
