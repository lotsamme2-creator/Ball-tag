import { CosmeticState } from '../engine/cosmetics';
import { ComputerProfile } from '../engine/GorillaComputer';

export interface PersistedSaveData {
  playerId?: string;
  profile: ComputerProfile;
  cosmetics: CosmeticState & { flameHammer?: boolean; modStick?: boolean };
  unlockedCosmetics?: Partial<CosmeticState>;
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
  updatedAt?: number;
}

const SAVE_ID_KEY = 'gorilla_webxr_save_id_v1';
const PLAYER_ID_KEY = 'gorilla_webxr_player_id_v1';

export function getOrCreateSaveId(): string {
  try {
    const existing = window.localStorage.getItem(SAVE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{6,48}$/.test(existing)) {
      return existing;
    }
    const generated = `g_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
    window.localStorage.setItem(SAVE_ID_KEY, generated);
    return generated;
  } catch {
    return 'default_player';
  }
}

export function getOrCreatePlayerId(): string {
  try {
    const existing = window.localStorage.getItem(PLAYER_ID_KEY);
    if (existing && /^[A-Z0-9]{6,10}$/.test(existing)) {
      return existing;
    }
    const num = Math.floor(100000 + Math.random() * 900000);
    const generated = String(num);
    window.localStorage.setItem(PLAYER_ID_KEY, generated);
    return generated;
  } catch {
    return '100001';
  }
}

export class SaveManager {
  private readonly saveId: string;
  private readonly playerId: string;
  private flushTimer = 0;
  private pendingData: PersistedSaveData | null = null;

  constructor() {
    this.saveId = getOrCreateSaveId();
    this.playerId = getOrCreatePlayerId();
  }

  public getSaveId(): string {
    return this.saveId;
  }

  public getPlayerId(): string {
    return this.playerId;
  }

  public async fetchServerSave(): Promise<{
    data: PersistedSaveData | null;
    modGranted: boolean;
    ownerGranted: boolean;
    banned: boolean;
    reportVotes: number;
  } | null> {
    try {
      const res = await fetch(
        `/api/save/${encodeURIComponent(this.saveId)}?playerId=${encodeURIComponent(this.playerId)}`,
      );
      if (!res.ok) return null;
      const body = (await res.json()) as {
        ok?: boolean;
        modGranted?: boolean;
        ownerGranted?: boolean;
        banned?: boolean;
        reportVotes?: number;
        data?: PersistedSaveData | null;
      };
      if (!body.ok) return null;
      return {
        data: body.data ?? null,
        modGranted: !!body.modGranted,
        ownerGranted: !!body.ownerGranted,
        banned: !!body.banned,
        reportVotes: typeof body.reportVotes === 'number' ? body.reportVotes : 0,
      };
    } catch {
      return null;
    }
  }

  public scheduleSave(data: PersistedSaveData, immediate = false): Promise<boolean> {
    this.pendingData = { ...data, playerId: this.playerId };
    if (this.flushTimer) {
      window.clearTimeout(this.flushTimer);
      this.flushTimer = 0;
    }

    if (immediate) {
      return this.flushNow();
    }

    return new Promise((resolve) => {
      this.flushTimer = window.setTimeout(() => {
        this.flushTimer = 0;
        void this.flushNow().then(resolve);
      }, 300);
    });
  }

  public async flushNow(): Promise<boolean> {
    const payload = this.pendingData;
    if (!payload) return false;
    try {
      const res = await fetch(`/api/save/${encodeURIComponent(this.saveId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  public dispose(): void {
    if (this.flushTimer) {
      window.clearTimeout(this.flushTimer);
      this.flushTimer = 0;
    }
  }
}
