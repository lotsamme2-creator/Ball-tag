import * as THREE from 'three';

export type OverheadRankMode = 'NONE' | 'MOD' | 'OWNER' | 'OWNER_MOD';

export interface ModBadgeRig {
  sprite: THREE.Sprite;
  setRank: (mode: OverheadRankMode) => void;
  setVisible: (visible: boolean) => void;
  setPositionAboveHead: (x: number, headY: number, z: number, elapsedSec: number) => void;
  setLowCostMode: (lowCost: boolean) => void;
  update: (elapsedSec: number) => void;
  dispose: () => void;
}

const MOD_W = 1.32;
const MOD_H = 0.54;
const OWNER_W = 1.56;
const OWNER_H = 0.62;
const OWNER_MOD_W = 1.62;
const OWNER_MOD_H = 0.84;

export function createModBadgeRig(initialMode: OverheadRankMode = 'NONE'): ModBadgeRig {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 300;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });

  const sprite = new THREE.Sprite(mat);
  const getDims = (m: OverheadRankMode): [number, number] => {
    if (m === 'OWNER_MOD') return [OWNER_MOD_W, OWNER_MOD_H];
    if (m === 'OWNER') return [OWNER_W, OWNER_H];
    return [MOD_W, MOD_H];
  };
  const [initW, initH] = getDims(initialMode);
  sprite.scale.set(initW, initH, 1);
  sprite.visible = initialMode !== 'NONE';
  sprite.renderOrder = 25;

  let mode: OverheadRankMode = initialMode;
  let lastDrawSec = -10;
  let lowCostMode = false;

  const drawStyledWord = (
    ctx: CanvasRenderingContext2D,
    label: 'OWNER' | 'MOD',
    cx: number,
    cy: number,
    fontCss: string,
    isOwnerStyle: boolean,
    pulse: number,
    sweep: number,
    W: number,
    H: number,
  ) => {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = fontCss;

    ctx.shadowBlur = lowCostMode ? 0 : 8 + pulse * 14;
    ctx.shadowColor = isOwnerStyle
      ? 'rgba(250, 204, 21, 0.72)'
      : 'rgba(255, 42, 95, 0.68)';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#050208';
    ctx.lineWidth = 20;
    ctx.strokeText(label, cx, cy);

    const grad = ctx.createLinearGradient(50, 30, W - 50, H - 30);
    const s0 = Math.max(0, Math.min(1, sweep - 0.28));
    const sMid = Math.max(0, Math.min(1, sweep));
    const s1 = Math.max(0, Math.min(1, sweep + 0.28));

    if (isOwnerStyle) {
      grad.addColorStop(0, '#07040a');
      if (s0 > 0.02) grad.addColorStop(s0, '#2a1205');
      grad.addColorStop(sMid, pulse > 0.45 ? '#fef08a' : '#f97316');
      if (s1 < 0.98) grad.addColorStop(s1, '#450a0a');
      grad.addColorStop(1, '#060309');
    } else {
      grad.addColorStop(0, '#09050e');
      if (s0 > 0.02) grad.addColorStop(s0, '#1e0818');
      grad.addColorStop(sMid, pulse > 0.45 ? '#fde047' : '#ff3366');
      if (s1 < 0.98) grad.addColorStop(s1, '#3b071e');
      grad.addColorStop(1, '#08040c');
    }

    ctx.shadowBlur = 0;
    ctx.fillStyle = grad;
    ctx.fillText(label, cx, cy);

    ctx.strokeStyle = isOwnerStyle
      ? pulse > 0.5
        ? 'rgba(253, 224, 71, 0.9)'
        : 'rgba(180, 83, 9, 0.8)'
      : pulse > 0.55
        ? 'rgba(255, 92, 122, 0.88)'
        : 'rgba(127, 29, 29, 0.78)';
    ctx.lineWidth = 4;
    ctx.strokeText(label, cx, cy);
    ctx.restore();
  };

  const drawFrame = (t: number) => {
    if (mode === 'NONE') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    const isOwnerAny = mode === 'OWNER' || mode === 'OWNER_MOD';
    const pulse = 0.5 + 0.5 * Math.sin(t * (isOwnerAny ? 3.8 : 3.4));
    const sweep = (t * (isOwnerAny ? 0.85 : 0.72)) % 1;

    // Deep obsidian dark energy aura behind the big text
    const aura = ctx.createRadialGradient(
      W * 0.5,
      H * 0.5,
      24,
      W * 0.5,
      H * 0.5,
      W * 0.48,
    );
    aura.addColorStop(0, `rgba(4, 2, 8, ${(0.92 - pulse * 0.14).toFixed(3)})`);
    aura.addColorStop(
      0.56,
      isOwnerAny
        ? `rgba(45, 16, 4, ${(0.62 + pulse * 0.25).toFixed(3)})`
        : `rgba(28, 6, 18, ${(0.58 + pulse * 0.25).toFixed(3)})`,
    );
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, W, H);

    if (mode === 'OWNER_MOD') {
      drawStyledWord(
        ctx,
        'OWNER',
        W * 0.5,
        H * 0.31,
        '900 92px Impact, "Arial Black", system-ui, sans-serif',
        true,
        pulse,
        sweep,
        W,
        H,
      );
      drawStyledWord(
        ctx,
        'MOD',
        W * 0.5,
        H * 0.72,
        '900 108px Impact, "Arial Black", system-ui, sans-serif',
        false,
        pulse,
        (sweep + 0.35) % 1,
        W,
        H,
      );
    } else if (mode === 'OWNER') {
      drawStyledWord(
        ctx,
        'OWNER',
        W * 0.5,
        H * 0.52,
        '900 128px Impact, "Arial Black", system-ui, sans-serif',
        true,
        pulse,
        sweep,
        W,
        H,
      );
    } else {
      drawStyledWord(
        ctx,
        'MOD',
        W * 0.5,
        H * 0.52,
        '900 144px Impact, "Arial Black", system-ui, sans-serif',
        false,
        pulse,
        sweep,
        W,
        H,
      );
    }

    tex.needsUpdate = true;
  };

  drawFrame(0);

  return {
    sprite,
    setRank(nextMode: OverheadRankMode) {
      if (mode !== nextMode) {
        mode = nextMode;
        sprite.visible = nextMode !== 'NONE';
        const [w, h] = getDims(nextMode);
        sprite.scale.set(w, h, 1);
        lastDrawSec = -10;
        drawFrame(0);
      }
    },
    setVisible(next: boolean) {
      if (!next) {
        mode = 'NONE';
        sprite.visible = false;
      } else if (mode === 'NONE') {
        mode = 'MOD';
        sprite.visible = true;
        sprite.scale.set(MOD_W, MOD_H, 1);
        lastDrawSec = -10;
        drawFrame(0);
      }
    },
    setPositionAboveHead(x: number, headY: number, z: number, elapsedSec: number) {
      const bob = Math.sin(elapsedSec * 2.8) * 0.04;
      const offsetY = mode === 'OWNER_MOD' ? 0.84 : 0.74;
      sprite.position.set(x, headY + offsetY + bob, z);
    },
    setLowCostMode(lowCost: boolean) {
      lowCostMode = lowCost;
    },
    update(elapsedSec: number) {
      if (mode === 'NONE') return;
      const [w, h] = getDims(mode);
      const scalePulse = 1 + Math.sin(elapsedSec * (mode === 'MOD' ? 3.4 : 3.8)) * 0.07;
      sprite.scale.set(w * scalePulse, h * scalePulse, 1);

      const minInterval = lowCostMode ? 0.16 : 0.08;
      if (elapsedSec - lastDrawSec >= minInterval) {
        lastDrawSec = elapsedSec;
        drawFrame(elapsedSec);
      }
    },
    dispose() {
      tex.dispose();
      mat.dispose();
    },
  };
}

export interface RainbowFaceTextRig {
  group: THREE.Group;
  setVisible: (visible: boolean) => void;
  setFirstPersonHidden: (hidden: boolean) => void;
  setLowCostMode: (lowCost: boolean) => void;
  update: (elapsedSec: number) => void;
  dispose: () => void;
}

const RAINBOW_FACE_LINES = [
  'sub for MoneyMoneyGT',
  'or else I will tickle your toes',
  "forever while you're sleeping tonight",
];

/**
 * Animated rainbow text placed across the front ("face", -Z) of player 679306's head.
 */
export function createRainbowFaceTextRig(
  headRadius = 0.14,
): RainbowFaceTextRig {
  const group = new THREE.Group();
  group.visible = false;

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 420;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const geo = new THREE.PlaneGeometry(0.64, 0.26);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.03,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  // Front of gorilla head faces local -Z; rotate PI around Y so front text reads left-to-right from the front.
  mesh.position.set(0, 0.035, -(headRadius + 0.025));
  mesh.rotation.y = Math.PI;
  mesh.renderOrder = 24;
  group.add(mesh);

  let enabled = false;
  let firstPersonHidden = false;
  let lastDrawSec = -10;

  let lowCostMode = false;
  const backdropCanvas = document.createElement('canvas');
  backdropCanvas.width = canvas.width;
  backdropCanvas.height = canvas.height;
  {
    const bctx = backdropCanvas.getContext('2d');
    if (bctx) {
      const bgGrad = bctx.createRadialGradient(
        canvas.width * 0.5,
        canvas.height * 0.5,
        45,
        canvas.width * 0.5,
        canvas.height * 0.5,
        canvas.width * 0.5,
      );
      bgGrad.addColorStop(0, 'rgba(5, 3, 12, 0.78)');
      bgGrad.addColorStop(0.75, 'rgba(5, 3, 12, 0.45)');
      bgGrad.addColorStop(1, 'rgba(5, 3, 12, 0)');
      bctx.fillStyle = bgGrad;
      bctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  const applyVisibility = () => {
    group.visible = enabled && !firstPersonHidden;
  };

  const drawFrame = (t: number) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(backdropCanvas, 0, 0);

    const baseHue = (t * 175) % 360;
    const yPositions = [92, 210, 328];
    const fonts = [
      '900 76px Impact, "Arial Black", system-ui, sans-serif',
      '900 66px Impact, "Arial Black", system-ui, sans-serif',
      '900 58px Impact, "Arial Black", system-ui, sans-serif',
    ];

    for (let i = 0; i < RAINBOW_FACE_LINES.length; i++) {
      const line = RAINBOW_FACE_LINES[i];
      const y = yPositions[i];

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = fonts[i];
      ctx.lineJoin = 'round';

      const lineHue = (baseHue + i * 52) % 360;
      const grad = ctx.createLinearGradient(40, y, W - 40, y);
      for (let stop = 0; stop <= 6; stop++) {
        const frac = stop / 6;
        const hue = (lineHue + frac * 360) % 360;
        grad.addColorStop(frac, `hsl(${hue.toFixed(1)}, 100%, 62%)`);
      }

      ctx.shadowColor = `hsla(${lineHue.toFixed(1)}, 100%, 60%, 0.88)`;
      ctx.shadowBlur = lowCostMode ? 0 : 12;
      ctx.strokeStyle = '#030108';
      ctx.lineWidth = 18;
      ctx.strokeText(line, W * 0.5, y);

      ctx.shadowBlur = 0;
      ctx.fillStyle = grad;
      ctx.fillText(line, W * 0.5, y);
      ctx.restore();
    }

    tex.needsUpdate = true;
  };

  return {
    group,
    setVisible(next: boolean) {
      if (enabled === next) return;
      enabled = next;
      applyVisibility();
      if (enabled) {
        lastDrawSec = -10;
        drawFrame(0);
      }
    },
    setFirstPersonHidden(hidden: boolean) {
      if (firstPersonHidden !== hidden) {
        firstPersonHidden = hidden;
        applyVisibility();
      }
    },
    setLowCostMode(lowCost: boolean) {
      lowCostMode = lowCost;
    },
    update(elapsedSec: number) {
      if (!enabled || firstPersonHidden) return;
      const minInterval = lowCostMode ? 0.16 : 0.08;
      if (elapsedSec - lastDrawSec >= minInterval) {
        lastDrawSec = elapsedSec;
        drawFrame(elapsedSec);
      }
    },
    dispose() {
      tex.dispose();
      geo.dispose();
      mat.dispose();
    },
  };
}

