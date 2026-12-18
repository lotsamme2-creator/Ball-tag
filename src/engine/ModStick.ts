import * as THREE from 'three';

export interface ModStickRig {
  group: THREE.Group;
  setVisible: (visible: boolean) => void;
  triggerPoke: () => void;
  getShaftSegmentWorldPos: (
    baseOut: THREE.Vector3,
    tipOut: THREE.Vector3,
  ) => void;
  update: (dt: number, elapsedSec: number) => void;
  dispose: () => void;
}

function createDarkBarkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#24140d';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle dark bark vertical striations & wood grain ridges
    for (let i = 0; i < 64; i++) {
      const x = (i * 19) % 256;
      const w = 2 + (i % 4);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(18, 9, 5, 0.7)' : 'rgba(58, 33, 20, 0.45)';
      ctx.fillRect(x, 0, w, 256);
    }
    for (let k = 0; k < 22; k++) {
      const kx = (k * 53) % 240 + 8;
      const ky = (k * 71) % 236 + 10;
      ctx.fillStyle = 'rgba(12, 6, 3, 0.65)';
      ctx.beginPath();
      ctx.ellipse(kx, ky, 4 + (k % 4), 10 + (k % 8), 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  return tex;
}

function createModeratorLabelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Rich dark oak / obsidian plaque with gold & crimson border
    ctx.fillStyle = '#180d08';
    ctx.fillRect(0, 0, 512, 128);

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 8;
    ctx.strokeRect(5, 5, 502, 118);

    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 4;
    ctx.strokeRect(13, 13, 486, 102);

    // Bold engraved "MODERATOR" text
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 58px system-ui, sans-serif';
    ctx.fillText('MODERATOR', 256, 66);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Helper to build a seamless 3D cylinder segment from pA to pB with end-caps
 * so the crooked dark wooden stick has real 3D thickness from all angles.
 */
function addBranchSegment(
  parent: THREE.Group,
  pA: THREE.Vector3,
  pB: THREE.Vector3,
  radiusBottom: number,
  radiusTop: number,
  mat: THREE.Material,
  geos: THREE.BufferGeometry[],
): void {
  const dir = new THREE.Vector3().subVectors(pB, pA);
  const len = dir.length();
  if (len < 1e-4) return;

  const cylGeo = new THREE.CylinderGeometry(radiusTop, radiusBottom, len, 10);
  geos.push(cylGeo);
  const cyl = new THREE.Mesh(cylGeo, mat);
  cyl.position.copy(pA).addScaledVector(dir, 0.5);
  cyl.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.clone().normalize(),
  );
  cyl.castShadow = true;
  parent.add(cyl);

  const jointGeo = new THREE.SphereGeometry(radiusTop * 1.02, 8, 8);
  geos.push(jointGeo);
  const joint = new THREE.Mesh(jointGeo, mat);
  joint.position.copy(pB);
  joint.castShadow = true;
  parent.add(joint);
}

export function createModStickRig(): ModStickRig {
  const group = new THREE.Group();
  group.visible = false;

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const textures: THREE.CanvasTexture[] = [];

  const barkTex = createDarkBarkTexture();
  const labelTex = createModeratorLabelTexture();
  textures.push(barkTex, labelTex);

  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x3b2114,
    map: barkTex,
    roughness: 0.86,
    metalness: 0.04,
  });
  const cutEndMat = new THREE.MeshStandardMaterial({
    color: 0x5c3a21,
    roughness: 0.78,
    metalness: 0.04,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0x713f12,
    emissiveIntensity: 0.25,
    roughness: 0.26,
    metalness: 0.88,
  });
  const plaqueBackMat = new THREE.MeshStandardMaterial({
    color: 0x1a0e09,
    roughness: 0.48,
    metalness: 0.25,
  });
  const plaqueFaceMat = new THREE.MeshBasicMaterial({
    map: labelTex,
  });
  mats.push(barkMat, cutEndMat, goldTrimMat, plaqueBackMat, plaqueFaceMat);

  // Offset from hand grip angled forward-upward like the Gorilla Tag Mod Stick
  const stickPivot = new THREE.Group();
  stickPivot.position.set(0, 0.04, -0.04);
  stickPivot.rotation.set(-0.68, 0.04, -0.08);
  group.add(stickPivot);

  // Main crooked 3D branch spine matching the reference branch silhouette
  const p0 = new THREE.Vector3(0, -0.08, 0);
  const p1 = new THREE.Vector3(0.0, 0.22, -0.01);
  const p2 = new THREE.Vector3(0.025, 0.46, -0.015);
  const p3 = new THREE.Vector3(0.035, 0.68, -0.01);
  const p4 = new THREE.Vector3(0.075, 0.86, -0.015);

  // Base pommel cap
  const baseCapGeo = new THREE.SphereGeometry(0.028, 10, 8);
  geos.push(baseCapGeo);
  const baseCap = new THREE.Mesh(baseCapGeo, cutEndMat);
  baseCap.position.copy(p0);
  stickPivot.add(baseCap);

  addBranchSegment(stickPivot, p0, p1, 0.028, 0.026, barkMat, geos);
  addBranchSegment(stickPivot, p1, p2, 0.026, 0.024, barkMat, geos);
  addBranchSegment(stickPivot, p2, p3, 0.024, 0.021, barkMat, geos);
  addBranchSegment(stickPivot, p3, p4, 0.021, 0.017, barkMat, geos);

  // Lower-right forked twig (splits outward from p1/p2 area and bends upward)
  const lowerForkStart = new THREE.Vector3(0.01, 0.34, -0.012);
  const lowerForkMid = new THREE.Vector3(0.11, 0.38, 0.01);
  const lowerForkTip = new THREE.Vector3(0.19, 0.46, 0.022);
  addBranchSegment(
    stickPivot,
    lowerForkStart,
    lowerForkMid,
    0.018,
    0.014,
    barkMat,
    geos,
  );
  addBranchSegment(
    stickPivot,
    lowerForkMid,
    lowerForkTip,
    0.014,
    0.009,
    barkMat,
    geos,
  );

  // Upper-left forked twig (splits near p3 and bends upward cleanly)
  const upperForkStart = new THREE.Vector3(0.032, 0.64, -0.01);
  const upperForkMid = new THREE.Vector3(-0.045, 0.76, -0.025);
  const upperForkTip = new THREE.Vector3(-0.085, 0.91, -0.03);
  addBranchSegment(
    stickPivot,
    upperForkStart,
    upperForkMid,
    0.017,
    0.014,
    barkMat,
    geos,
  );
  addBranchSegment(
    stickPivot,
    upperForkMid,
    upperForkTip,
    0.014,
    0.009,
    barkMat,
    geos,
  );

  // Double-sided 3D "MODERATOR" Nameplate mounted directly ON the stick shaft
  const plaqueGroup = new THREE.Group();
  plaqueGroup.position.set(0.01, 0.24, -0.012);
  plaqueGroup.rotation.y = Math.PI * 0.5; // Readable from left/right & front/back angles
  stickPivot.add(plaqueGroup);

  const plaqueBoxGeo = new THREE.BoxGeometry(0.24, 0.068, 0.042);
  const plaqueTrimGeo = new THREE.BoxGeometry(0.252, 0.076, 0.034);
  const plaqueFaceGeo = new THREE.PlaneGeometry(0.228, 0.058);
  geos.push(plaqueBoxGeo, plaqueTrimGeo, plaqueFaceGeo);

  const plaqueBody = new THREE.Mesh(plaqueBoxGeo, plaqueBackMat);
  const plaqueTrim = new THREE.Mesh(plaqueTrimGeo, goldTrimMat);
  plaqueGroup.add(plaqueTrim, plaqueBody);

  const frontFace = new THREE.Mesh(plaqueFaceGeo, plaqueFaceMat);
  frontFace.position.z = 0.022;
  const backFace = new THREE.Mesh(plaqueFaceGeo, plaqueFaceMat);
  backFace.position.z = -0.022;
  backFace.rotation.y = Math.PI;
  plaqueGroup.add(frontFace, backFace);

  // Anchor points along the 3D stick for accurate head-touch kick collision
  const baseAnchor = new THREE.Object3D();
  baseAnchor.position.copy(p0);
  const tipAnchor = new THREE.Object3D();
  tipAnchor.position.set(0.02, 0.88, -0.02);
  stickPivot.add(baseAnchor, tipAnchor);

  let pokeTimer = 0;

  return {
    group,
    setVisible: (visible: boolean) => {
      group.visible = visible;
    },
    triggerPoke: () => {
      pokeTimer = 0.26;
    },
    getShaftSegmentWorldPos: (
      baseOut: THREE.Vector3,
      tipOut: THREE.Vector3,
    ) => {
      baseAnchor.getWorldPosition(baseOut);
      tipAnchor.getWorldPosition(tipOut);
    },
    update: (dt: number, _elapsedSec: number) => {
      if (!group.visible) return;
      if (pokeTimer > 0) {
        pokeTimer = Math.max(0, pokeTimer - dt);
        const phase = Math.sin((pokeTimer / 0.26) * Math.PI);
        stickPivot.position.set(0, 0.04 + phase * 0.03, -0.04 - phase * 0.22);
        stickPivot.rotation.set(-0.68 - phase * 0.42, 0.04, -0.08);
      } else {
        stickPivot.position.set(0, 0.04, -0.04);
        stickPivot.rotation.set(-0.68, 0.04, -0.08);
      }
    },
    dispose: () => {
      for (const t of textures) t.dispose();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}
