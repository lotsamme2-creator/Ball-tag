import * as THREE from 'three';

const FINGER_PAINTER_IMAGE_URL = '/assets/aistudio/images__6__bc0b9bc5.jpeg';

let cachedFingerPainterTex: THREE.CanvasTexture | null = null;
const cachedNameTagTextures = new Map<string, THREE.CanvasTexture>();

/**
 * Strips the solid white exterior background from the Finger Painter JPEG
 * using an edge-seeded flood fill so interior grey hand pixels remain opaque.
 */
function stripExteriorWhiteBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): void {
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const visited = new Uint8Array(w * h);
  const stack: number[] = [];

  const isBgWhite = (idx: number) => {
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    return r >= 220 && g >= 220 && b >= 220 && maxC - minC <= 26;
  };

  const pushIfWhite = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const idx = y * w + x;
    if (visited[idx]) return;
    visited[idx] = 1;
    if (isBgWhite(idx)) {
      stack.push(idx);
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfWhite(x, 0);
    pushIfWhite(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushIfWhite(0, y);
    pushIfWhite(w - 1, y);
  }

  while (stack.length > 0) {
    const idx = stack.pop()!;
    data[idx * 4 + 3] = 0;
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) pushIfWhite(x - 1, y);
    if (x + 1 < w) pushIfWhite(x + 1, y);
    if (y > 0) pushIfWhite(x, y - 1);
    if (y + 1 < h) pushIfWhite(x, y + 1);
  }

  ctx.putImageData(imgData, 0, 0);
}

function drawFallbackFingerPainter(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): void {
  ctx.clearRect(0, 0, w, h);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Palm & 3 cartoon Gorilla Tag fingers (left index, middle, right thumb)
  ctx.fillStyle = '#b6b6b6';
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(w * 0.25, h * 0.82);
  ctx.lineTo(w * 0.2, h * 0.22);
  ctx.lineTo(w * 0.34, h * 0.22);
  ctx.lineTo(w * 0.4, h * 0.46);
  ctx.lineTo(w * 0.45, h * 0.12);
  ctx.lineTo(w * 0.58, h * 0.14);
  ctx.lineTo(w * 0.56, h * 0.56);
  ctx.lineTo(w * 0.78, h * 0.52);
  ctx.lineTo(w * 0.82, h * 0.66);
  ctx.lineTo(w * 0.64, h * 0.82);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Dripping red, green, cyan paint tips
  const drawPaintTip = (
    cx: number,
    cy: number,
    rw: number,
    rh: number,
    color: string,
  ) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.stroke();
  };
  drawPaintTip(w * 0.27, h * 0.24, 18, 22, '#ef4444');
  drawPaintTip(w * 0.51, h * 0.16, 18, 22, '#22c55e');
  drawPaintTip(w * 0.77, h * 0.59, 18, 20, '#06b6d4');
}

export function getFingerPainterTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  if (cachedFingerPainterTex) return cachedFingerPainterTex;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    drawFallbackFingerPainter(ctx, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  cachedFingerPainterTex = tex;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const c = canvas.getContext('2d');
    if (!c) return;
    c.clearRect(0, 0, size, size);
    c.drawImage(img, 0, 0, size, size);
    stripExteriorWhiteBackground(c, size, size);
    tex.needsUpdate = true;
  };
  img.src = FINGER_PAINTER_IMAGE_URL;

  return tex;
}

export function createBodyNameTagTexture(
  name: string,
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const cached = cachedNameTagTextures.get(name);
  if (cached) return cached;

  const W = 512;
  const H = 176;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Classic crisp white/ivory Gorilla Tag chest name tag with dark border & purple trim
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(10, 10, W - 20, H - 20);

    ctx.strokeStyle = '#7c3aed';
    ctx.lineWidth = 8;
    ctx.strokeRect(18, 18, W - 36, H - 36);

    // Subtle lanyard clip grommet dot at top-center
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(W * 0.5, 34, 9, 0, Math.PI * 2);
    ctx.fill();

    // Bold readable nametag lettering
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#09090b';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.fillText(name, W * 0.5, H * 0.58, W - 56);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  cachedNameTagTextures.set(name, tex);
  return tex;
}

export interface FezRig {
  group: THREE.Group;
  tasselPivot: THREE.Group;
}

/**
 * Multi-part crimson felt Fez Cosmetic with braided dark trim band,
 * gold top stud, and curved gold cord + fringe tassel.
 */
export function createFezMesh(headRadius: number): FezRig {
  const group = new THREE.Group();

  const feltMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.78,
    metalness: 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.65,
    metalness: 0.1,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0x713f12,
    emissiveIntensity: 0.18,
    roughness: 0.24,
    metalness: 0.85,
  });

  const bottomR = headRadius * 0.72;
  const topR = headRadius * 0.52;
  const h = headRadius * 0.92;

  const hatBody = new THREE.Mesh(
    new THREE.CylinderGeometry(topR, bottomR, h, 24),
    feltMat,
  );
  hatBody.position.y = h * 0.5;
  group.add(hatBody);

  const lowerBand = new THREE.Mesh(
    new THREE.CylinderGeometry(
      bottomR * 0.985,
      bottomR * 1.02,
      h * 0.16,
      24,
    ),
    trimMat,
  );
  lowerBand.position.y = h * 0.08;
  group.add(lowerBand);

  const topButton = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.016, 0.012, 12),
    goldMat,
  );
  topButton.position.y = h + 0.004;
  group.add(topButton);

  // Curved cord draping from top button down the side + swinging gold tassel
  const tasselPivot = new THREE.Group();
  tasselPivot.position.set(0, h + 0.005, 0);
  group.add(tasselPivot);

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(topR * 0.82, -0.004, 0.01),
    new THREE.Vector3(bottomR * 0.96, -h * 0.34, 0.02),
    new THREE.Vector3(bottomR * 1.06, -h * 0.58, 0.024),
  ]);
  const cord = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.0055, 8, false), goldMat);
  tasselPivot.add(cord);

  const tasselCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.011, 10, 8),
    goldMat,
  );
  tasselCap.position.set(bottomR * 1.06, -h * 0.58, 0.024);
  tasselPivot.add(tasselCap);

  const tasselFringe = new THREE.Mesh(
    new THREE.ConeGeometry(0.02, 0.048, 12),
    goldMat,
  );
  tasselFringe.position.set(bottomR * 1.07, -h * 0.77, 0.024);
  tasselPivot.add(tasselFringe);

  group.position.set(0, headRadius * 0.72, -0.004);
  group.rotation.set(-0.08, 0.15, -0.1);

  return { group, tasselPivot };
}
