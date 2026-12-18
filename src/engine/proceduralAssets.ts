import * as THREE from 'three';

function makeCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy || 4);
  return tex;
}

export function createGroundTexture(maxAnisotropy: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#3b4f3a';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 420; i++) {
        const x = (i * 73) % s;
        const y = (i * 137) % s;
        const r = 4 + (i % 9);
        ctx.fillStyle =
          i % 3 === 0
            ? 'rgba(74, 112, 68, 0.35)'
            : i % 3 === 1
              ? 'rgba(42, 61, 41, 0.42)'
              : 'rgba(101, 134, 82, 0.25)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    68,
    68,
    maxAnisotropy,
  );
}

export function createWoodPlankTexture(maxAnisotropy: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#5c3a21';
      ctx.fillRect(0, 0, s, s);
      const planks = 4;
      const pw = s / planks;
      for (let p = 0; p < planks; p++) {
        const x = p * pw;
        ctx.fillStyle = p % 2 === 0 ? '#694326' : '#57361e';
        ctx.fillRect(x + 2, 0, pw - 4, s);

        // Wood grain streaks
        for (let g = 0; g < 18; g++) {
          const gx = x + 4 + ((g * 19 + p * 7) % (pw - 8));
          ctx.fillStyle =
            g % 2 === 0 ? 'rgba(40, 22, 10, 0.22)' : 'rgba(135, 92, 54, 0.16)';
          ctx.fillRect(gx, 0, 2, s);
        }
        // Plank seams & nails
        ctx.fillStyle = '#2d190b';
        ctx.fillRect(x, 0, 3, s);
        const jointY = ((p * 97 + 44) % (s - 32)) + 16;
        ctx.fillRect(x, jointY, pw, 3);
      }
    },
    3,
    3,
    maxAnisotropy,
  );
}

export function createWoodBarkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#4b2a14';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 64; i++) {
        const x = (i * 29) % s;
        const w = 3 + (i % 7);
        ctx.fillStyle =
          i % 3 === 0
            ? '#2d1709'
            : i % 3 === 1
              ? '#6b3e1e'
              : '#3b200e';
        ctx.fillRect(x, 0, w, s);
      }
      for (let i = 0; i < 40; i++) {
        const x = (i * 53) % s;
        const y = (i * 89) % s;
        ctx.fillStyle = 'rgba(20, 10, 4, 0.45)';
        ctx.fillRect(x, y, 4, 22 + (i % 24));
      }
    },
    2,
    3,
    maxAnisotropy,
  );
}

export function createForestGrassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#265322';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 520; i++) {
        const x = (i * 47) % s;
        const y = (i * 113) % s;
        ctx.fillStyle =
          i % 4 === 0
            ? 'rgba(74, 173, 62, 0.34)'
            : i % 4 === 1
              ? 'rgba(22, 56, 20, 0.45)'
              : i % 4 === 2
                ? 'rgba(112, 168, 56, 0.25)'
                : 'rgba(92, 68, 36, 0.18)';
        ctx.fillRect(x, y, 3 + (i % 4), 7 + (i % 6));
      }
    },
    6,
    6,
    maxAnisotropy,
  );
}

export function createPlazaStoneTexture(maxAnisotropy: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, 0, s, s);
      const rows = 4;
      const cols = 4;
      const cw = s / cols;
      const ch = s / rows;
      for (let r = 0; r < rows; r++) {
        const offset = r % 2 === 1 ? cw * 0.5 : 0;
        for (let c = -1; c <= cols; c++) {
          const x = c * cw + offset + 3;
          const y = r * ch + 3;
          const shade = 78 + ((r * 13 + c * 29) % 24);
          ctx.fillStyle = `rgb(${shade}, ${shade + 9}, ${shade + 22})`;
          ctx.fillRect(x, y, cw - 6, ch - 6);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 1, y + 1, cw - 8, ch - 8);
        }
      }
    },
    5,
    5,
    maxAnisotropy,
  );
}

export function createCliffStoneTexture(maxAnisotropy: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#3c4654';
      ctx.fillRect(0, 0, s, s);
      // Horizontal geological cliff strata + cracks
      for (let y = 0; y < s; y += 16) {
        const v = 54 + ((y * 7) % 24);
        ctx.fillStyle = `rgb(${v}, ${v + 8}, ${v + 18})`;
        ctx.fillRect(0, y, s, 14);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
        ctx.fillRect(0, y + 13, s, 3);
      }
      for (let i = 0; i < 90; i++) {
        const x = (i * 67) % s;
        const y = (i * 41) % s;
        ctx.fillStyle =
          i % 2 === 0 ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.28)';
        ctx.fillRect(x, y, 16 + (i % 20), 6);
      }
    },
    3,
    2,
    maxAnisotropy,
  );
}

export function createShopMarbleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#12172a';
      ctx.fillRect(0, 0, s, s);
      // Subtle marble veins
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.12)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(0, i * 44);
        ctx.bezierCurveTo(85, i * 44 + 18, 170, i * 44 - 16, s, i * 44 + 8);
        ctx.stroke();
      }
      // Luxury brushed gold tile borders
      ctx.strokeStyle = 'rgba(234, 179, 8, 0.48)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, s - 4, s - 4);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 2;
      ctx.strokeRect(128, 0, 128, 128);
      ctx.strokeRect(0, 128, 128, 128);
    },
    4,
    4,
    maxAnisotropy,
  );
}

export function createTechPanelTexture(
  accentHex: string,
  baseHex = '#0c131d',
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = 2;
      for (let x = 0; x < s; x += 64) {
        for (let y = 0; y < s; y += 64) {
          ctx.strokeRect(x + 3, y + 3, 58, 58);
        }
      }
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 128);
      ctx.lineTo(96, 128);
      ctx.lineTo(128, 96);
      ctx.lineTo(s, 96);
      ctx.stroke();
    },
    3,
    3,
    maxAnisotropy,
  );
}

export function createVentGrateTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#0f1218';
      ctx.fillRect(0, 0, s, s);

      // Gold & Black Owner Hazard Frame
      for (let i = -s; i < s * 2; i += 28) {
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 14, 0);
        ctx.lineTo(i - 14, s);
        ctx.lineTo(i - 28, s);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#14171f';
      ctx.fillRect(22, 22, s - 44, s - 44);

      // Louvered vent slats
      for (let y = 36; y < s - 36; y += 22) {
        ctx.fillStyle = '#050608';
        ctx.fillRect(34, y, s - 68, 12);
        ctx.fillStyle = '#334155';
        ctx.fillRect(34, y + 12, s - 68, 5);
      }
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 6;
      ctx.strokeRect(20, 20, s - 40, s - 40);
    },
    1,
    1,
    4,
  );
}

export function createSkyDomeMesh(): {
  mesh: THREE.Mesh;
  texture: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#0f1e3d');
  grad.addColorStop(0.28, '#23589b');
  grad.addColorStop(0.5, '#68aee3');
  grad.addColorStop(0.64, '#f7d5a3');
  grad.addColorStop(0.75, '#e8a87c');
  grad.addColorStop(1.0, '#36454f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle high stars near zenith
  for (let i = 0; i < 60; i++) {
    const x = (i * 97) % 512;
    const y = (i * 31) % 120;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Glowing golden sun near horizon-east
  const sun = ctx.createRadialGradient(360, 265, 6, 360, 265, 90);
  sun.addColorStop(0, 'rgba(255, 252, 220, 1)');
  sun.addColorStop(0.28, 'rgba(253, 224, 130, 0.72)');
  sun.addColorStop(1, 'rgba(253, 186, 116, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 512, 512);

  // Soft horizon cloud bands
  for (let i = 0; i < 16; i++) {
    const cx = ((i * 64) + 22) % 512;
    const cy = 228 + ((i * 19) % 44);
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, 52);
    cg.addColorStop(0, 'rgba(255, 245, 232, 0.32)');
    cg.addColorStop(1, 'rgba(255, 245, 232, 0)');
    ctx.fillStyle = cg;
    ctx.fillRect(cx - 55, cy - 30, 110, 60);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.SphereGeometry(125, 32, 20);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  return { mesh, texture };
}

export function createMenuTexture(
  lines: string[],
  width = 512,
  height = 256,
  background = '#090e1a',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, width - 8, height - 8);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 38px system-ui, sans-serif';
  ctx.fillText(lines[0], width / 2, 62);
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillStyle = '#cbd5e1';
  for (let i = 1; i < lines.length; i++) {
    ctx.fillText(lines[i], width / 2, 62 + i * 42);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Procedural articulated gorilla-style ragdoll figure (100% zero-404).
 * Bottom-center pivot sits cleanly at y = 0.
 */
export function createProceduralRagdoll(tintHex = 0x3b82f6): THREE.Group {
  const root = new THREE.Group();

  const furMat = new THREE.MeshStandardMaterial({
    color: tintHex,
    roughness: 0.78,
    metalness: 0.04,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.55,
    metalness: 0.08,
  });
  const handMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.38,
    metalness: 0.08,
  });

  // Legs (resting at y = 0)
  const legGeo = new THREE.CapsuleGeometry(0.065, 0.14, 6, 12);
  const leftLeg = new THREE.Mesh(legGeo, furMat);
  leftLeg.position.set(-0.11, 0.135, 0);
  const rightLeg = new THREE.Mesh(legGeo, furMat);
  rightLeg.position.set(0.11, 0.135, 0);
  root.add(leftLeg, rightLeg);

  // Torso (primary silhouette)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.24, 8, 16), furMat);
  torso.position.set(0, 0.44, 0);
  torso.scale.set(1.08, 1.0, 0.85);
  root.add(torso);

  // Chest plate (secondary read)
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), bellyMat);
  chest.position.set(0, 0.46, 0.08);
  chest.scale.set(1.0, 1.15, 0.55);
  root.add(chest);

  // Clean Head Sphere (No Face)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 16), furMat);
  head.position.set(0, 0.77, 0.02);
  root.add(head);

  // Long gorilla arms + hands
  const armGeo = new THREE.CapsuleGeometry(0.055, 0.30, 6, 12);
  const leftArm = new THREE.Mesh(armGeo, furMat);
  leftArm.position.set(-0.25, 0.43, 0.04);
  leftArm.rotation.z = 0.24;
  leftArm.rotation.x = -0.18;

  const rightArm = new THREE.Mesh(armGeo, furMat);
  rightArm.position.set(0.25, 0.43, 0.04);
  rightArm.rotation.z = -0.24;
  rightArm.rotation.x = -0.18;
  root.add(leftArm, rightArm);

  const handGeo = new THREE.SphereGeometry(0.072, 14, 12);
  const leftHand = new THREE.Mesh(handGeo, handMat);
  leftHand.position.set(-0.31, 0.24, 0.08);
  const rightHand = new THREE.Mesh(handGeo, handMat);
  rightHand.position.set(0.31, 0.24, 0.08);
  root.add(leftHand, rightHand);

  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return root;
}
