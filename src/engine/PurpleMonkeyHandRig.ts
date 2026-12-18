import * as THREE from 'three';
import {
  createBodyNameTagTexture,
  createFezMesh,
  getFingerPainterTexture,
} from './fingerPainterAsset';

export interface PurpleMonkeyHandRig {
  group: THREE.Group;
  setVisible: (visible: boolean) => void;
  update: (
    dt: number,
    elapsedSec: number,
    handWorldPos?: THREE.Vector3,
    handWorldQuat?: THREE.Quaternion,
    playerVel?: THREE.Vector3,
  ) => void;
  dispose: () => void;
}

/**
 * Miniature articulated Purple Cosmetic Monkey ("moneymoneyGT") worn directly on
 * the player's blue sphere hand. Keeps the player's blue hand visible and swings,
 * bounces, and flops its head, limbs, and Fez tassel dynamically when running.
 */
export function createPurpleMonkeyHandRig(scale = 1.0): PurpleMonkeyHandRig {
  const group = new THREE.Group();
  group.visible = false;
  group.scale.setScalar(scale);

  // Offset slightly forward/up of the blue hand sphere (r = 0.08m) so the blue
  // monkey hand stays clearly visible gripping the ragdoll monkey.
  const gripAnchor = new THREE.Group();
  gripAnchor.position.set(0.01, 0.035, -0.055);
  gripAnchor.rotation.y = -0.22;
  group.add(gripAnchor);

  const strapMat = new THREE.MeshStandardMaterial({
    color: 0x3b0764,
    roughness: 0.7,
    metalness: 0.12,
  });
  const purpleFurMat = new THREE.MeshStandardMaterial({
    color: 0x7c3aed,
    roughness: 0.78,
    metalness: 0.04,
  });
  const lavenderChestMat = new THREE.MeshStandardMaterial({
    color: 0xc4b5fd,
    roughness: 0.56,
    metalness: 0.06,
  });
  const purpleHandMat = new THREE.MeshStandardMaterial({
    color: 0xa855f7,
    roughness: 0.4,
    metalness: 0.08,
  });
  const footMat = new THREE.MeshStandardMaterial({
    color: 0x3b0764,
    roughness: 0.45,
    metalness: 0.1,
  });
  const tagBackMat = new THREE.MeshStandardMaterial({
    color: 0x1e1b4b,
    roughness: 0.42,
    metalness: 0.25,
  });

  // Waist cord connecting monkey snugly to the player's blue hand
  const strapRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.056, 0.008, 8, 18),
    strapMat,
  );
  strapRing.rotation.x = Math.PI * 0.5;
  strapRing.position.set(0, -0.015, 0.01);
  gripAnchor.add(strapRing);

  // Main ragdoll spring pivot (anchored at waist/chest grip)
  const ragdollPivot = new THREE.Group();
  gripAnchor.add(ragdollPivot);

  // Torso + Lavender Belly
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.054, 0.084, 6, 14),
    purpleFurMat,
  );
  torso.position.set(0, 0.025, 0);
  ragdollPivot.add(torso);

  const chestPatch = new THREE.Mesh(
    new THREE.SphereGeometry(0.047, 14, 10),
    lavenderChestMat,
  );
  chestPatch.position.set(0, 0.028, 0.031);
  chestPatch.scale.set(1.0, 1.15, 0.55);
  ragdollPivot.add(chestPatch);

  // Finger Painter Badge on body TO THE LEFT (-X when facing +Z)
  const fpTex = getFingerPainterTexture();
  const fpMat = new THREE.MeshStandardMaterial({
    map: fpTex,
    transparent: true,
    alphaTest: 0.26,
    roughness: 0.42,
    metalness: 0.06,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const fpBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.046, 0.046), fpMat);
  fpBadge.position.set(-0.028, 0.042, 0.056);
  fpBadge.rotation.y = -0.28;
  ragdollPivot.add(fpBadge);

  // "moneymoneyGT" Name Tag on body TO THE RIGHT (+X when facing +Z)
  const tagBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.054, 0.021, 0.004),
    tagBackMat,
  );
  tagBack.position.set(0.03, 0.041, 0.055);
  tagBack.rotation.y = 0.28;
  ragdollPivot.add(tagBack);

  const tagTex = createBodyNameTagTexture('moneymoneyGT');
  const tagFrontMat = new THREE.MeshBasicMaterial({
    map: tagTex,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const tagFront = new THREE.Mesh(
    new THREE.PlaneGeometry(0.05, 0.018),
    tagFrontMat,
  );
  tagFront.position.set(0, 0, 0.0024);
  tagBack.add(tagFront);

  // Head + Fez Cosmetic
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.125, 0.008);
  ragdollPivot.add(headPivot);

  const headMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 16, 12),
    purpleFurMat,
  );
  headPivot.add(headMesh);

  const fez = createFezMesh(0.05);
  headPivot.add(fez.group);
  const fezTasselPivot = fez.tasselPivot;

  // Floppy Arms (pivoted from shoulders)
  const armGeo = new THREE.CylinderGeometry(0.018, 0.015, 0.105, 10);
  const handGeo = new THREE.SphereGeometry(0.026, 10, 8);

  const armLPivot = new THREE.Group();
  armLPivot.position.set(-0.072, 0.068, 0.005);
  const armLMesh = new THREE.Mesh(armGeo, purpleFurMat);
  armLMesh.position.set(0, -0.052, 0);
  const handLMesh = new THREE.Mesh(handGeo, purpleHandMat);
  handLMesh.position.set(0, -0.108, 0.005);
  armLPivot.add(armLMesh, handLMesh);
  ragdollPivot.add(armLPivot);

  const armRPivot = new THREE.Group();
  armRPivot.position.set(0.072, 0.068, 0.005);
  const armRMesh = new THREE.Mesh(armGeo, purpleFurMat);
  armRMesh.position.set(0, -0.052, 0);
  const handRMesh = new THREE.Mesh(handGeo, purpleHandMat);
  handRMesh.position.set(0, -0.108, 0.005);
  armRPivot.add(armRMesh, handRMesh);
  ragdollPivot.add(armRPivot);

  // Floppy Legs (pivoted from pelvis)
  const legGeo = new THREE.CylinderGeometry(0.021, 0.017, 0.095, 10);
  const footGeo = new THREE.SphereGeometry(0.023, 10, 8);

  const legLPivot = new THREE.Group();
  legLPivot.position.set(-0.038, -0.038, 0);
  const legLMesh = new THREE.Mesh(legGeo, purpleFurMat);
  legLMesh.position.set(0, -0.046, 0);
  const footLMesh = new THREE.Mesh(footGeo, footMat);
  footLMesh.position.set(0, -0.095, 0.008);
  legLPivot.add(legLMesh, footLMesh);
  ragdollPivot.add(legLPivot);

  const legRPivot = new THREE.Group();
  legRPivot.position.set(0.038, -0.038, 0);
  const legRMesh = new THREE.Mesh(legGeo, purpleFurMat);
  legRMesh.position.set(0, -0.046, 0);
  const footRMesh = new THREE.Mesh(footGeo, footMat);
  footRMesh.position.set(0, -0.095, 0.008);
  legRPivot.add(legRMesh, footRMesh);
  ragdollPivot.add(legRPivot);

  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = false;
    }
  });

  // Spring state & pre-allocated scratch math (zero GC)
  let hasPrevPos = false;
  const prevHandPos = new THREE.Vector3();
  const smoothedWorldVel = new THREE.Vector3();
  const _rawVel = new THREE.Vector3();
  const _invQuat = new THREE.Quaternion();
  const _localLag = new THREE.Vector3();

  let runPhase = 0;
  let pitch = 0;
  let pitchVel = 0;
  let roll = 0;
  let rollVel = 0;
  let bounceY = 0;
  let bounceVel = 0;
  let armSwing = 0;
  let legSwing = 0;

  return {
    group,
    setVisible: (visible: boolean) => {
      group.visible = visible;
      if (!visible) {
        hasPrevPos = false;
        smoothedWorldVel.set(0, 0, 0);
      }
    },
    update: (
      dt: number,
      elapsedSec: number,
      handWorldPos?: THREE.Vector3,
      handWorldQuat?: THREE.Quaternion,
      playerVel?: THREE.Vector3,
    ) => {
      if (!group.visible) return;
      const safeDt = Math.min(Math.max(dt, 0.001), 0.05);

      if (handWorldPos) {
        if (hasPrevPos) {
          _rawVel
            .copy(handWorldPos)
            .sub(prevHandPos)
            .divideScalar(safeDt);
          // Clamp teleport spikes
          if (_rawVel.lengthSq() > 144) {
            _rawVel.setLength(12);
          }
          if (playerVel) {
            _rawVel.addScaledVector(playerVel, 0.35);
          }
          const smooth = 1 - Math.exp(-14 * safeDt);
          smoothedWorldVel.lerp(_rawVel, smooth);
        } else {
          hasPrevPos = true;
        }
        prevHandPos.copy(handWorldPos);
      } else {
        smoothedWorldVel.multiplyScalar(Math.exp(-6 * safeDt));
      }

      if (handWorldQuat) {
        _invQuat.copy(handWorldQuat).invert();
        _localLag.copy(smoothedWorldVel).multiplyScalar(-1).applyQuaternion(_invQuat);
      } else {
        _localLag.copy(smoothedWorldVel).multiplyScalar(-1);
      }

      const speed = smoothedWorldVel.length();
      const moveFactor = Math.min(speed, 7.5);
      runPhase += safeDt * (3.2 + moveFactor * 3.4);

      // Spring targets from inertial lag + dynamic running stride bounce
      const runBob = Math.sin(runPhase * 2) * (0.012 + moveFactor * 0.022);
      const strideWave = Math.sin(runPhase) * (0.04 + moveFactor * 0.14);

      const targetPitch = THREE.MathUtils.clamp(
        _localLag.z * 0.16 + Math.cos(runPhase) * moveFactor * 0.055,
        -0.78,
        0.78,
      );
      const targetRoll = THREE.MathUtils.clamp(
        -_localLag.x * 0.18 + Math.sin(runPhase * 0.8) * moveFactor * 0.04,
        -0.78,
        0.78,
      );
      const targetBounceY = THREE.MathUtils.clamp(
        _localLag.y * 0.01 + runBob * 0.35,
        -0.045,
        0.045,
      );

      // Damped harmonic spring integration
      const k = 95;
      const d = 11;
      pitchVel += ((targetPitch - pitch) * k - pitchVel * d) * safeDt;
      pitch += pitchVel * safeDt;
      rollVel += ((targetRoll - roll) * k - rollVel * d) * safeDt;
      roll += rollVel * safeDt;
      bounceVel += ((targetBounceY - bounceY) * k - bounceVel * d) * safeDt;
      bounceY += bounceVel * safeDt;

      ragdollPivot.position.y = bounceY;
      ragdollPivot.rotation.set(pitch, 0, roll);

      // Dangling arms & legs flop opposite in phase when running
      const targetArmSwing = strideWave * 1.15 + pitch * 0.55;
      const targetLegSwing = strideWave * 1.35 - pitch * 0.65;
      armSwing = THREE.MathUtils.damp(armSwing, targetArmSwing, 14, safeDt);
      legSwing = THREE.MathUtils.damp(legSwing, targetLegSwing, 14, safeDt);

      armLPivot.rotation.x = -0.15 + armSwing;
      armLPivot.rotation.z = 0.28 + roll * 0.6 + Math.abs(strideWave) * 0.28;
      armRPivot.rotation.x = -0.15 - armSwing;
      armRPivot.rotation.z = -0.28 + roll * 0.6 - Math.abs(strideWave) * 0.28;

      legLPivot.rotation.x = legSwing;
      legLPivot.rotation.z = 0.12 + roll * 0.5 + strideWave * 0.15;
      legRPivot.rotation.x = -legSwing;
      legRPivot.rotation.z = -0.12 + roll * 0.5 - strideWave * 0.15;

      // Secondary head wobble & Fez tassel whip
      headPivot.rotation.x = THREE.MathUtils.clamp(
        pitch * 0.45 + Math.cos(runPhase) * moveFactor * 0.045,
        -0.55,
        0.55,
      );
      headPivot.rotation.z = THREE.MathUtils.clamp(
        roll * 0.55 + Math.sin(elapsedSec * 2.5) * 0.05,
        -0.55,
        0.55,
      );
      fezTasselPivot.rotation.z = THREE.MathUtils.clamp(
        -roll * 0.85 + Math.sin(elapsedSec * 3.8 + runPhase * 0.5) * (0.14 + moveFactor * 0.08),
        -0.8,
        0.8,
      );
      fezTasselPivot.rotation.x = THREE.MathUtils.clamp(
        pitch * 0.85,
        -0.8,
        0.8,
      );
    },
    dispose: () => {
      const geos = new Set<THREE.BufferGeometry>();
      const mats = new Set<THREE.Material>();
      group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) geos.add(mesh.geometry);
        if (mesh.material) {
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => mats.add(m));
          } else {
            mats.add(mesh.material);
          }
        }
      });
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
