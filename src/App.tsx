import { useEffect, useRef, useState } from 'react';
import {
  Glasses,
  RefreshCw,
  ExternalLink,
  RotateCcw,
  RotateCw,
  HelpCircle,
  Keyboard,
  Bell,
  X,
  Save,
  Crown,
  Users,
  VolumeX,
  Volume2,
  EyeOff,
  Eye,
  Flag,
  ShieldAlert,
  Flame,
  Utensils,
  Gamepad2,
  Home,
  Crosshair,
  Globe,
  Copy,
  Check,
  Plus,
} from 'lucide-react';
import {
  GorillaLocomotionEngine,
  HudSnapshot,
} from './engine/GorillaLocomotionEngine';
import { WebXRStatus } from './xr/webxrController';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GorillaLocomotionEngine | null>(null);

  const [xrStatus, setXrStatus] = useState<WebXRStatus>({
    state: 'checking',
    label: 'CHECKING VR…',
    message: '',
    canClick: false,
  });

  const [hud, setHud] = useState<HudSnapshot>({
    modeText: 'Desktop Preview',
    eyeToFloor: 0.5,
    handTouching: false,
    inVR: false,
    playerName: 'GORILLA',
    roomCode: 'PUBLIC',
    zone: 'YOUR ROOM',
    money: 25,
    rocks: 0,
    onlineCount: 1,
    totalOnlineCount: 1,
    onlineRooms: [],
    mpConnected: false,
    isMod: false,
    isOwner: false,
    ownerPulseCount: 0,
    isBanned: false,
    reportVotes: 0,
    selfId: null,
    lobbyPlayers: [],
    mutedIds: [],
    hiddenIds: [],
    reportedIds: [],
    shopMusicMuted: false,
    campingStickEquipped: false,
    marshmallowState: 'empty',
    marshmallowCookProgress: 0,
    campfireActive: false,
    cowboyBundleUnlocked: false,
    revolverEquipped: false,
    revolverSpinning: false,
    smoothMode: false,
    kickedBy: null,
    gameMode: 'NONE',
    infectionRound: 1,
    botsRemaining: 0,
    totalBots: 0,
    selectedBoardMode: 'CASUAL',
  });

  const [computerTyping, setComputerTyping] = useState(false);
  const [lobbyOpen, setLobbyOpen] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [modRevealOpen, setModRevealOpen] = useState(false);
  const [ownerRevealOpen, setOwnerRevealOpen] = useState(false);
  const prevIsModRef = useRef(false);
  const prevOwnerPulseRef = useRef(0);
  const [initError, setInitError] = useState<string | null>(null);

  useEffect(() => {
    if (!notification) return;
    const timer = window.setTimeout(() => {
      setNotification(null);
    }, 5200);
    return () => window.clearTimeout(timer);
  }, [notification]);

  useEffect(() => {
    if (hud.isMod && !prevIsModRef.current) {
      prevIsModRef.current = true;
      setModRevealOpen(true);
      const timer = window.setTimeout(() => {
        setModRevealOpen(false);
      }, 5200);
      return () => window.clearTimeout(timer);
    }
    if (!hud.isMod) {
      prevIsModRef.current = false;
      setModRevealOpen(false);
    }
  }, [hud.isMod]);

  useEffect(() => {
    if (!hud.isOwner) {
      prevOwnerPulseRef.current = hud.ownerPulseCount;
      setOwnerRevealOpen(false);
      return;
    }
    if (hud.ownerPulseCount > prevOwnerPulseRef.current || prevOwnerPulseRef.current === 0) {
      prevOwnerPulseRef.current = Math.max(1, hud.ownerPulseCount);
      setOwnerRevealOpen(true);
      const timer = window.setTimeout(() => {
        setOwnerRevealOpen(false);
      }, 5600);
      return () => window.clearTimeout(timer);
    }
  }, [hud.isOwner, hud.ownerPulseCount]);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    let engine: GorillaLocomotionEngine | null = null;
    try {
      engine = new GorillaLocomotionEngine(mount, {
        onXRStatusChange: (status) => setXrStatus(status),
        onHudChange: (snapshot) => setHud(snapshot),
        onComputerTypingChange: (active) => setComputerTyping(active),
        onNotification: (message) => setNotification(message),
      });
      engineRef.current = engine;
    } catch (err) {
      setInitError(
        err instanceof Error ? err.message : 'Could not initialize 3D WebGL viewport.',
      );
    }

    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleXRClick = () => {
    engineRef.current?.handleXRButtonClick();
  };

  const handleReset = () => {
    engineRef.current?.resetPlayer();
  };

  const handleSaveData = () => {
    engineRef.current?.saveGameData(true);
  };

  const handleHostFriendRoom = () => {
    const code = engineRef.current?.hostFriendRoom();
    if (code) {
      setCopiedInvite(false);
    }
  };

  const handleCopyInviteLink = () => {
    const url = `${window.location.origin}/?room=${encodeURIComponent(hud.roomCode)}`;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard
        .writeText(url)
        .then(() => {
          setCopiedInvite(true);
          window.setTimeout(() => setCopiedInvite(false), 2600);
        })
        .catch(() => {
          setNotification(`Share room code ${hud.roomCode} with friends: ${url}`);
        });
    } else {
      setNotification(`Share room code ${hud.roomCode} with friends: ${url}`);
    }
  };

  const handleJoinCustomRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCodeInput.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    if (!cleaned) return;
    engineRef.current?.joinRoomCode(cleaned);
    setJoinCodeInput('');
  };

  const isPresenting = xrStatus.state === 'presenting' || hud.inVR;

  return (
    <div className="relative w-full h-full overflow-hidden">
      {/* Isolated WebGL Mount Container */}
      <div ref={canvasMountRef} className="w-full h-full" />

      {initError && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-zinc-950/92 p-6 text-center text-slate-100">
          <div className="max-w-md rounded-xl border border-rose-500/40 bg-zinc-900 p-5 shadow-2xl">
            <h2 className="text-base font-semibold text-rose-300">
              3D Viewport Unavailable
            </h2>
            <p className="mt-2 text-sm text-slate-300">{initError}</p>
          </div>
        </div>
      )}

      {/* Big Glowing & Dark Animated OWNER + MOD Reveal & Persistent Emblem */}
      {!isPresenting && (hud.isOwner || hud.isMod) && (ownerRevealOpen || modRevealOpen) && (
        <div
          aria-live="polite"
          className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-30 flex flex-col items-center px-9 py-4 rounded-2xl bg-zinc-950/92 border ${
            hud.isOwner
              ? 'border-amber-400/55 shadow-[0_0_60px_rgba(250,204,21,0.38)]'
              : 'border-rose-500/45 shadow-[0_0_50px_rgba(255,46,99,0.35)]'
          } ${notification || computerTyping ? 'top-28' : 'top-5'}`}
        >
          <div className="flex flex-wrap items-center justify-center gap-4">
            {hud.isOwner && (
              <div className="text-5xl sm:text-7xl font-black tracking-[0.22em] leading-none owner-big-text select-none">
                OWNER
              </div>
            )}
            {hud.isMod && (
              <div className="text-5xl sm:text-7xl font-black tracking-[0.24em] leading-none mod-big-text select-none">
                MOD
              </div>
            )}
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px] font-bold tracking-[0.28em] text-amber-200/95 uppercase">
            {hud.isOwner && <Crown className="w-3.5 h-3.5 text-amber-400" />}
            <span>
              {hud.isOwner && hud.isMod
                ? 'OWNER & MOD ACCESS VERIFIED'
                : hud.isOwner
                  ? 'OWNER VENT ACCESS VERIFIED'
                  : 'MOD ACCESS GRANTED'}
            </span>
          </div>
        </div>
      )}

      {!isPresenting &&
        (hud.isOwner || hud.isMod) &&
        !ownerRevealOpen &&
        !modRevealOpen &&
        !notification &&
        !computerTyping && (
          <div
            className={`pointer-events-none fixed top-3.5 left-1/2 -translate-x-1/2 z-20 flex items-center justify-center gap-3 px-5 py-1.5 rounded-xl bg-zinc-950/88 border ${
              hud.isOwner
                ? 'border-amber-400/45 shadow-[0_0_28px_rgba(250,204,21,0.28)]'
                : 'border-rose-500/35 shadow-[0_0_24px_rgba(255,46,99,0.25)]'
            }`}
          >
            {hud.isOwner && (
              <span className="text-2xl font-black tracking-[0.26em] leading-none owner-big-text select-none">
                OWNER
              </span>
            )}
            {hud.isMod && (
              <span className="text-2xl font-black tracking-[0.26em] leading-none mod-big-text select-none">
                MOD
              </span>
            )}
          </div>
        )}

      {/* Top-Center Notifications Toast */}
      {!isPresenting && notification && (
        <div
          role="status"
          className={`fixed left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 px-4 py-2.5 rounded-xl bg-zinc-950/92 border border-amber-400/75 text-slate-50 shadow-2xl max-w-[92vw] ${
            computerTyping ? 'top-16' : 'top-3.5'
          }`}
        >
          <div className="p-1.5 rounded-lg bg-amber-400/15 border border-amber-400/40 text-amber-300 shrink-0">
            <Bell className="w-4 h-4" />
          </div>
          <div className="min-w-0 text-sm font-medium text-white truncate sm:whitespace-normal">
            {notification}
          </div>
          <button
            type="button"
            onClick={() => setNotification(null)}
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top-Center Banner when Desktop Computer Typing Mode is active */}
      {!isPresenting && computerTyping && (
        <div className="fixed top-3.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-emerald-950/95 border border-emerald-400/70 text-emerald-100 text-xs font-mono shadow-xl">
          <Keyboard className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            COMPUTER ACTIVE — Type on keyboard (Tab = tab, Esc = exit)
          </span>
          <button
            type="button"
            onClick={() => engineRef.current?.setDesktopComputerTyping(false)}
            className="px-2 py-0.5 rounded bg-emerald-400 text-zinc-950 font-bold hover:bg-emerald-300 cursor-pointer"
          >
            Done
          </button>
        </div>
      )}

      {/* Top-Left Compact Obsidian HUD */}
      {!isPresenting && (
        <div className="fixed top-3.5 left-3.5 z-10 max-w-[470px] rounded-xl bg-zinc-950/88 text-slate-50 border border-white/15 shadow-2xl">
          <div className="flex items-center justify-between gap-2.5 px-3.5 py-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <strong className="text-sm font-bold tracking-tight text-white">
                  Gorilla Arena VR
                </strong>
                <span className="text-[11px] font-mono text-emerald-300 truncate">
                  {hud.zone}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] font-mono text-zinc-300 tabular-nums">
                <span className="text-sky-300 font-semibold">{hud.playerName}</span>
                {hud.isBanned && (
                  <>
                    <span className="text-zinc-600">·</span>
                    <span className="text-rose-400 font-bold">
                      BANNED ({hud.reportVotes}/10)
                    </span>
                  </>
                )}
                <span className="text-zinc-600">·</span>
                <span className="text-emerald-300 font-semibold">${hud.money}</span>
                <span className="text-zinc-600">·</span>
                <span className="text-amber-300 font-semibold">{hud.rocks} Rocks</span>
                <span className="text-zinc-600">·</span>
                <span>
                  {hud.roomCode} ({hud.onlineCount})
                </span>
                {hud.handTouching && (
                  <>
                    <span className="text-zinc-600">·</span>
                    <span className="text-emerald-300">Touch</span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {hud.zone === 'THE SHOP' && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleShopMusicMute()}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-mono border cursor-pointer transition-colors ${
                    hud.shopMusicMuted
                      ? 'bg-rose-950/90 text-rose-300 border-rose-500/45 hover:bg-rose-900'
                      : 'bg-sky-950/90 text-sky-300 border-sky-500/45 hover:bg-sky-900'
                  }`}
                  title={
                    hud.shopMusicMuted
                      ? 'Unmute Shop Boombox'
                      : 'Mute Shop Boombox'
                  }
                >
                  {hud.shopMusicMuted ? (
                    <VolumeX className="w-3.5 h-3.5" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {hud.shopMusicMuted ? 'Muted' : 'Music'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const next = !lobbyOpen;
                  setLobbyOpen(next);
                  if (next) {
                    engineRef.current?.refreshRoomDirectory();
                  }
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-mono border transition-colors cursor-pointer ${
                  lobbyOpen
                    ? 'bg-sky-400 text-zinc-950 border-sky-300 font-bold'
                    : 'bg-zinc-900 text-sky-300 border-sky-500/40 hover:border-sky-400'
                }`}
                title="Online Multiplayer, Friends Rooms & Lobby Players"
              >
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      hud.mpConnected ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                  <Users className="w-3 h-3" />
                  <span>
                    {hud.onlineCount}/{hud.totalOnlineCount} Online
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={handleSaveData}
                className="p-1.5 rounded-lg bg-zinc-900 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-white/10 cursor-pointer transition-colors"
                title="Save Progress"
              >
                <Save className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-white/10 cursor-pointer transition-colors"
                title="Reset Position (R)"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setControlsOpen((v) => !v)}
                className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                  controlsOpen
                    ? 'bg-zinc-800 text-amber-300 border-amber-400/50'
                    : 'bg-zinc-900 text-zinc-300 hover:text-white border-white/10'
                }`}
                title="Controls & World Guide"
              >
                <HelpCircle className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {hud.gameMode !== 'NONE' && (
            <div className="px-3.5 py-2 border-t border-white/10 bg-zinc-900/80 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0 font-mono">
                <Gamepad2
                  className={`w-3.5 h-3.5 shrink-0 ${
                    hud.gameMode === 'INFECTION'
                      ? 'text-rose-400'
                      : 'text-emerald-400'
                  }`}
                />
                {hud.gameMode === 'INFECTION' ? (
                  <span className="truncate font-bold text-rose-200">
                    INFECTION ·{' '}
                    {hud.infectionRound === 3
                      ? 'FINAL ROUND 3/3'
                      : `ROUND ${hud.infectionRound}/3`}{' '}
                    ·{' '}
                    <span className="text-amber-300">
                      {hud.botsRemaining}/{hud.totalBots} BOTS LEFT
                    </span>
                  </span>
                ) : (
                  <span className="truncate font-bold text-emerald-200">
                    CASUAL · FOREST WALL CLIMB
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => engineRef.current?.teleportToMonkeyRoom()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-zinc-950 font-mono font-bold text-[11px] cursor-pointer shrink-0 transition-colors"
                title="Teleport back to Monkey Room (Your Room)"
              >
                <Home className="w-3 h-3" />
                <span>Monkey Room</span>
              </button>
            </div>
          )}

          {hud.campingStickEquipped && (
            <div className="px-3.5 py-2 border-t border-amber-400/25 bg-zinc-900/75 text-xs">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="inline-flex items-center gap-1.5 font-mono font-bold text-amber-200 tracking-wide">
                  <Flame className="w-3.5 h-3.5 text-orange-400" />
                  CAMPING STICK
                </span>
                <span className="text-[10px] font-mono text-amber-300/90 uppercase">
                  {hud.marshmallowState === 'cooked'
                    ? 'GOLDEN & READY'
                    : hud.marshmallowState === 'cooking'
                      ? `TOASTING ${Math.round(hud.marshmallowCookProgress * 100)}%`
                      : hud.marshmallowState === 'raw'
                        ? 'RAW ON STICK'
                        : 'EMPTY STICK'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.loadMarshmallowOnStick()}
                  className={`px-2 py-1.5 rounded-lg border text-[11px] font-mono font-semibold cursor-pointer transition-colors ${
                    hud.marshmallowState === 'empty'
                      ? 'bg-amber-400 text-zinc-950 border-amber-300 hover:bg-amber-300'
                      : 'bg-zinc-950 text-amber-200 border-white/15 hover:border-amber-400/60'
                  }`}
                  title="Put marshmallow from backpack bowl onto stick (E)"
                >
                  Bowl (E)
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleCampfire()}
                  className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-mono font-semibold cursor-pointer transition-colors ${
                    hud.campfireActive
                      ? 'bg-orange-500 text-zinc-950 border-orange-300 hover:bg-orange-400 font-bold'
                      : 'bg-zinc-950 text-orange-300 border-orange-500/40 hover:border-orange-400'
                  }`}
                  title="Spawn or pack campfire (VR A / Desktop C or Shift+A)"
                >
                  <Flame className="w-3 h-3" />
                  <span>{hud.campfireActive ? 'A · Lit' : 'A · Fire'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.eatMarshmallow()}
                  disabled={hud.marshmallowState === 'empty'}
                  className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-mono font-semibold transition-colors ${
                    hud.marshmallowState === 'cooked'
                      ? 'bg-emerald-400 text-zinc-950 border-emerald-300 hover:bg-emerald-300 font-bold cursor-pointer'
                      : hud.marshmallowState === 'empty'
                        ? 'bg-zinc-950/60 text-zinc-500 border-white/10 cursor-default'
                        : 'bg-zinc-950 text-amber-200 border-amber-400/40 hover:border-amber-300 cursor-pointer'
                  }`}
                  title="Eat marshmallow (Bring to mouth or press E)"
                >
                  <Utensils className="w-3 h-3" />
                  <span>
                    {hud.marshmallowState === 'cooked' ? 'Eat!' : 'Eat'}
                  </span>
                </button>
              </div>
              <div className="mt-1.5 text-[10px] font-mono text-zinc-400">
                Take from backpack bowl · Press A (VR) or C for Campfire · Roast tip in flames · Eat!
              </div>
            </div>
          )}

          {hud.revolverEquipped && (
            <div className="px-3.5 py-2 border-t border-amber-400/25 bg-zinc-900/80 text-xs">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="inline-flex items-center gap-1.5 font-mono font-bold text-amber-200 tracking-wide">
                  <Crosshair className="w-3.5 h-3.5 text-amber-400" />
                  3D REVOLVER
                </span>
                <span className="text-[10px] font-mono text-zinc-400 uppercase">
                  PARTICLES ONLY
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.shootRevolver()}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-orange-400/60 bg-orange-500 hover:bg-orange-400 text-zinc-950 font-mono font-bold text-[11px] cursor-pointer transition-colors"
                  title="Shoot particle burst (F / Click / VR Trigger)"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>Shoot (F / Click)</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.spinRevolver()}
                  className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-mono font-bold text-[11px] cursor-pointer transition-colors ${
                    hud.revolverSpinning
                      ? 'bg-amber-300 text-zinc-950 border-amber-200'
                      : 'bg-zinc-950 text-amber-300 border-amber-400/50 hover:border-amber-300'
                  }`}
                  title="Spin 3D revolver for 2 seconds (B / VR B)"
                >
                  <RotateCw
                    className={`w-3.5 h-3.5 ${hud.revolverSpinning ? 'animate-spin' : ''}`}
                  />
                  <span>
                    {hud.revolverSpinning ? 'Spinning 2s…' : 'Spin 2s (B)'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {hud.isBanned && (
            <div className="px-3.5 py-2 border-t border-rose-500/40 bg-rose-950/75 text-[11px] font-mono text-rose-200 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
              <span>
                BANNED ({hud.reportVotes}/10 votes) — Cosmetics &amp; Public
                lobbies are locked. Private room codes still work.
              </span>
            </div>
          )}

          {lobbyOpen && (
            <div className="px-3.5 pb-3 pt-2.5 border-t border-white/10 text-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-mono font-bold text-sky-300 tracking-wide">
                  <Globe className="w-3.5 h-3.5 text-emerald-400" />
                  <span>
                    ONLINE · {hud.roomCode} ({hud.mpConnected ? 'LIVE' : 'CONNECTING'})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => engineRef.current?.refreshRoomDirectory()}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-[10px] font-mono text-zinc-300 cursor-pointer"
                  title="Refresh Live Server Rooms"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Refresh</span>
                </button>
              </div>

              {/* Friend Room Hosting & Invite Link Sharing */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleHostFriendRoom}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-mono font-bold text-[11px] cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Host Friend Room</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyInviteLink}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/50 text-sky-200 font-mono font-bold text-[11px] cursor-pointer transition-colors"
                >
                  {copiedInvite ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                      <span className="text-emerald-200">Invite Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Invite Link</span>
                    </>
                  )}
                </button>
              </div>

              {/* Join Room by Code */}
              <form onSubmit={handleJoinCustomRoom} className="flex gap-1.5">
                <input
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  placeholder="ENTER FRIEND ROOM CODE..."
                  maxLength={10}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-white/15 text-[11px] font-mono text-white placeholder:text-zinc-500 focus:outline-none focus:border-sky-400 uppercase"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-sky-400 hover:bg-sky-300 text-zinc-950 font-mono font-bold text-[11px] cursor-pointer transition-colors"
                >
                  Join
                </button>
              </form>

              {/* Live Online Server Rooms Directory */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-mono font-bold text-zinc-400 uppercase tracking-wider">
                    Live Online Rooms ({hud.totalOnlineCount} Online Total)
                  </span>
                </div>
                <div className="space-y-1 max-h-28 overflow-y-auto pr-0.5">
                  {hud.onlineRooms.map((rm) => {
                    const isCurrent = rm.code === hud.roomCode;
                    return (
                      <div
                        key={rm.code}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-zinc-900/90 border border-white/10"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-white truncate">
                            <span>{rm.code}</span>
                            <span
                              className={`text-[9px] px-1 rounded ${
                                rm.isPublic
                                  ? 'bg-sky-500/20 text-sky-300'
                                  : 'bg-emerald-500/20 text-emerald-300'
                              }`}
                            >
                              {rm.isPublic ? 'PUBLIC' : 'FRIENDS'}
                            </span>
                            <span className="text-amber-300 text-[10px]">
                              {rm.players} online
                            </span>
                          </div>
                          {rm.sampleNames.length > 0 && (
                            <div className="text-[10px] font-mono text-zinc-400 truncate">
                              {rm.sampleNames.join(', ')}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={isCurrent}
                          onClick={() => engineRef.current?.joinRoomCode(rm.code)}
                          className={`px-2 py-1 rounded text-[10px] font-mono font-bold shrink-0 ${
                            isCurrent
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 cursor-default'
                              : 'bg-sky-500 hover:bg-sky-400 text-zinc-950 cursor-pointer'
                          }`}
                        >
                          {isCurrent ? 'Joined' : 'Join'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Players Currently in Room */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-mono font-bold text-zinc-400 uppercase tracking-wider">
                    Players In {hud.roomCode} ({hud.onlineCount})
                  </span>
                  <span className="text-[10px] font-mono text-zinc-500">
                    10 votes = Ban
                  </span>
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                  {(hud.lobbyPlayers.length > 0
                    ? hud.lobbyPlayers
                    : [
                        {
                          id: 'local',
                          name: hud.playerName,
                          zone: hud.zone,
                          pvpTags: 0,
                          owner: hud.isOwner,
                          mod: hud.isMod,
                          vip: false,
                          banned: hud.isBanned,
                          reportVotes: hud.reportVotes,
                        },
                      ]
                  ).map((p) => {
                    const isSelf = p.id === hud.selfId || p.id === 'local';
                    const isMuted = hud.mutedIds.includes(p.id);
                    const isHidden = hud.hiddenIds.includes(p.id);
                    const hasReported = hud.reportedIds.includes(p.id);
                    const votes = p.reportVotes ?? 0;

                    return (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-zinc-900/90 border border-white/10"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-white truncate">
                            <span className="truncate">
                              {p.name}
                              {isSelf ? ' (YOU)' : ''}
                            </span>
                            {p.owner && (
                              <span className="text-amber-300 text-[10px]">
                                OWNER
                              </span>
                            )}
                            {p.mod && (
                              <span className="text-rose-400 text-[10px]">
                                MOD
                              </span>
                            )}
                            {p.banned && (
                              <span className="text-rose-400 text-[10px]">
                                BANNED
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-mono text-zinc-400 truncate">
                            {p.zone} · KOs:{p.pvpTags} · Votes:{votes}/10
                          </div>
                        </div>

                        {!isSelf && (
                          <div className="flex items-center gap-1 shrink-0">
                            {hud.isOwner && (
                              <button
                                type="button"
                                onClick={() =>
                                  engineRef.current?.ownerTogglePlayerMod(
                                    p.id,
                                    p.name,
                                    !p.mod,
                                  )
                                }
                                className={`px-1.5 py-1 rounded border text-[10px] font-mono cursor-pointer transition-colors ${
                                  p.mod
                                    ? 'bg-rose-600 border-rose-400 text-white font-bold'
                                    : 'bg-zinc-950 border-rose-500/40 text-rose-300 hover:border-rose-400'
                                }`}
                                title={
                                  p.mod
                                    ? 'Revoke Mod (Owner Only)'
                                    : 'Give Mod (Owner Only)'
                                }
                              >
                                {p.mod ? 'MOD' : '+MOD'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                engineRef.current?.toggleMutePlayer(p.id, p.name)
                              }
                              className={`p-1 rounded border text-[10px] cursor-pointer transition-colors ${
                                isMuted
                                  ? 'bg-amber-900/70 border-amber-400 text-amber-200'
                                  : 'bg-zinc-950 border-white/15 text-zinc-300 hover:border-amber-400'
                              }`}
                              title={isMuted ? 'Unmute Player' : 'Mute Player'}
                            >
                              {isMuted ? (
                                <VolumeX className="w-3.5 h-3.5" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                engineRef.current?.toggleHidePlayer(p.id, p.name)
                              }
                              className={`p-1 rounded border text-[10px] cursor-pointer transition-colors ${
                                isHidden
                                  ? 'bg-indigo-900/70 border-indigo-400 text-indigo-200'
                                  : 'bg-zinc-950 border-white/15 text-zinc-300 hover:border-indigo-400'
                              }`}
                              title={isHidden ? 'Show Player' : 'Hide Player'}
                            >
                              {isHidden ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={hasReported || p.banned}
                              onClick={() =>
                                engineRef.current?.reportLobbyPlayer(p.id, p.name)
                              }
                              className={`inline-flex items-center gap-1 px-1.5 py-1 rounded border text-[10px] font-mono transition-colors ${
                                p.banned || hasReported
                                  ? 'bg-rose-950 border-rose-500/60 text-rose-300 opacity-85 cursor-default'
                                  : 'bg-zinc-950 border-rose-500/50 text-rose-300 hover:bg-rose-600 hover:text-white cursor-pointer'
                              }`}
                              title="Vote-Report Player (10 votes = Ban)"
                            >
                              <Flag className="w-3 h-3" />
                              <span>
                                {p.banned
                                  ? 'BAN'
                                  : hasReported
                                    ? `${votes}/10`
                                    : 'RPT'}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {controlsOpen && (
            <div className="px-3.5 pb-3 pt-2 border-t border-white/10 text-[12px] leading-relaxed text-zinc-300 space-y-1.5">
              <div>
                <span className="text-white font-semibold">Desktop &amp; VR:</span> WASD
                stride · Space jump · Left-drag reach hand (+Shift = right) ·
                Right-drag orbit · F/Click/Trigger shoot Revolver (particles) · B
                spin Revolver (2s) · E bowl/eat · C (or VR A) campfire · R reset
              </div>
              <div>
                <span className="text-white font-semibold">Zones:</span> Your
                Room (Computer, Mirror, Game Modes &amp; Leaderboard) · Plaza ·
                Big Forest · Shop (Cosmetics, Gold &amp; Cowboy Bundles, ATM) ·
                Lava PvP Arena · Mod Room
              </div>
            </div>
          )}
        </div>
      )}

      {/* WebXR Status Message + Action Button (Bottom Center) */}
      {!isPresenting && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 max-w-[92vw]">
          {xrStatus.message && (
            <div className="px-3.5 py-1.5 rounded-lg bg-zinc-950/90 border border-white/15 text-xs text-amber-200 text-center shadow-lg max-w-md">
              {xrStatus.message}
            </div>
          )}

          {xrStatus.state === 'blocked_iframe' && xrStatus.openInNewTabUrl ? (
            <div className="flex items-center gap-2">
              <a
                href={xrStatus.openInNewTabUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-sky-400/75 bg-zinc-950/92 hover:bg-zinc-900 text-white font-semibold text-sm tracking-wide shadow-xl transition-colors cursor-pointer no-underline"
              >
                <ExternalLink className="w-4 h-4 text-sky-300" />
                {xrStatus.label}
              </a>
              <button
                type="button"
                onClick={() => engineRef.current?.refreshXRSupport()}
                className="p-2.5 rounded-xl border border-white/15 bg-zinc-950/90 hover:bg-zinc-900 text-zinc-200 shadow-xl transition-colors cursor-pointer"
                title="Re-check WebXR availability"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              id="xrBtn"
              disabled={!xrStatus.canClick}
              onClick={handleXRClick}
              className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-xl border font-semibold text-sm tracking-wide shadow-xl transition-colors ${
                xrStatus.state === 'ready'
                  ? 'border-white/80 bg-zinc-950/92 hover:bg-sky-600 text-white cursor-pointer'
                  : xrStatus.canClick
                    ? 'border-amber-300/60 bg-zinc-950/90 hover:bg-zinc-900 text-amber-100 cursor-pointer'
                    : 'border-white/15 bg-zinc-950/75 text-zinc-400 opacity-80 cursor-default'
              }`}
            >
              {xrStatus.state === 'unsupported' || xrStatus.state === 'error' ? (
                <RefreshCw className="w-4 h-4 text-amber-300" />
              ) : (
                <Glasses className="w-4 h-4 text-sky-300" />
              )}
              {xrStatus.label}
            </button>
          )}
        </div>
      )}

      {/* Kicked Out of the Game Full-Screen Modal (triggered when touched on head by Moderator Stick) */}
      {hud.kickedBy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
          <div className="max-w-md w-full rounded-2xl bg-zinc-900 border-2 border-red-500 shadow-2xl p-6 text-center text-white">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-red-500/20 border border-red-400/50 mb-4">
              <ShieldAlert className="w-8 h-8 text-red-400" />
            </div>
            <h2 className="text-xl font-black tracking-wide text-red-400 uppercase">
              Kicked Out Of The Game
            </h2>
            <p className="mt-2.5 text-sm text-zinc-200 leading-relaxed">
              You were touched on the head by{' '}
              <span className="font-bold text-amber-300">{hud.kickedBy}</span>
              &apos;s <span className="font-bold text-yellow-400">MODERATOR</span> stick and disconnected from the lobby.
            </p>
            <button
              type="button"
              onClick={() => engineRef.current?.rejoinAfterKick()}
              className="mt-5 w-full py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-extrabold text-sm tracking-wide transition-colors cursor-pointer"
            >
              Rejoin Public Lobby
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
