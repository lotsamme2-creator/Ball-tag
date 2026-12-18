import * as THREE from 'three';
import { createFezMesh } from './fingerPainterAsset';

export type CosmeticId =
  | 'topHat'
  | 'shades'
  | 'goldShades'
  | 'crown'
  | 'propellerCap'
  | 'goldSuit'
  | 'campingStick'
  | 'fez'
  | 'purpleMonkey'
  | 'turkeyLeg'
  | 'cowboyHat'
  | 'cowboySuit'
  | 'revolver';

export interface CosmeticDef {
  id: CosmeticId;
  label: string;
  cost?: number;
  isBundle?: boolean;
  bundleMember?: boolean;
}

export const COSMETIC_DEFS: CosmeticDef[] = [
  { id: 'topHat', label: 'TOP HAT', cost: 5 },
  { id: 'shades', label: 'SHADES', cost: 2 },
  { id: 'goldShades', label: 'GOLD SHADES', cost: 5, bundleMember: true },
  { id: 'crown', label: 'GOLD CROWN', cost: 5, bundleMember: true },
  { id: 'propellerCap', label: 'PROPELLER CAP', cost: 4 },
  { id: 'goldSuit', label: 'GOLD SUIT', cost: 5, isBundle: true },
  { id: 'campingStick', label: 'CAMPING STICK', cost: 6 },
  { id: 'fez', label: 'FEZ HAT', cost: 5 },
  { id: 'purpleMonkey', label: 'PURPLE MONKEY', cost: 10 },
  { id: 'turkeyLeg', label: 'TURKEY LEG', cost: 7 },
  { id: 'cowboyHat', label: 'COWBOY HAT', cost: 8, bundleMember: true },
  { id: 'cowboySuit', label: 'COWBOY SUIT', cost: 8, isBundle: true },
  { id: 'revolver', label: '3D REVOLVER', cost: 8, bundleMember: true },
];

export type CosmeticState = Record<CosmeticId, boolean>;

export interface CosmeticsRig {
  group: THREE.Group;
  items: Record<CosmeticId, THREE.Group>;
  setVisible: (state: CosmeticState) => void;
  setFirstPersonHidden: (hidden: boolean) => void;
  getBackpackBowlWorldPos: (out: THREE.Vector3) => THREE.Vector3;
  getBackpackBowlHitTargets: () => THREE.Object3D[];
  update: (dt: number) => void;
  dispose: () => void;
}

function buildSunglassesGroup(
  headRadius: number,
  frameMat: THREE.Material,
  lensMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();

  const bridge = new THREE.Mesh(
    new THREE.BoxGeometry(0.036, 0.012, 0.014),
    frameMat,
  );
  bridge.position.set(0, 0.022, -headRadius * 0.96);

  const browBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.195, 0.011, 0.014),
    frameMat,
  );
  browBar.position.set(0, 0.042, -headRadius * 0.96);

  const lensGeo = new THREE.BoxGeometry(0.074, 0.038, 0.008);
  const leftLens = new THREE.Mesh(lensGeo, lensMat);
  leftLens.position.set(-0.052, 0.019, -headRadius * 0.97);
  const rightLens = new THREE.Mesh(lensGeo, lensMat);
  rightLens.position.set(0.052, 0.019, -headRadius * 0.97);

  const bottomRimGeo = new THREE.BoxGeometry(0.082, 0.008, 0.012);
  const leftBottomRim = new THREE.Mesh(bottomRimGeo, frameMat);
  leftBottomRim.position.set(-0.052, -0.003, -headRadius * 0.96);
  const rightBottomRim = new THREE.Mesh(bottomRimGeo, frameMat);
  rightBottomRim.position.set(0.052, -0.003, -headRadius * 0.96);

  const sideRimGeo = new THREE.BoxGeometry(0.008, 0.052, 0.012);
  const leftOuterRim = new THREE.Mesh(sideRimGeo, frameMat);
  leftOuterRim.position.set(-0.093, 0.019, -headRadius * 0.96);
  const leftInnerRim = new THREE.Mesh(sideRimGeo, frameMat);
  leftInnerRim.position.set(-0.013, 0.019, -headRadius * 0.96);
  const rightInnerRim = new THREE.Mesh(sideRimGeo, frameMat);
  rightInnerRim.position.set(0.013, 0.019, -headRadius * 0.96);
  const rightOuterRim = new THREE.Mesh(sideRimGeo, frameMat);
  rightOuterRim.position.set(0.093, 0.019, -headRadius * 0.96);

  const armGeo = new THREE.BoxGeometry(0.012, 0.012, headRadius * 1.15);
  const leftArm = new THREE.Mesh(armGeo, frameMat);
  leftArm.position.set(-0.095, 0.022, -headRadius * 0.36);
  const rightArm = new THREE.Mesh(armGeo, frameMat);
  rightArm.position.set(0.095, 0.022, -headRadius * 0.36);

  g.add(
    bridge,
    browBar,
    leftBottomRim,
    rightBottomRim,
    leftOuterRim,
    leftInnerRim,
    rightInnerRim,
    rightOuterRim,
    leftLens,
    rightLens,
    leftArm,
    rightArm,
  );
  return g;
}

/**
 * Builds procedural PBR test cosmetics scaled to HEAD_RADIUS = 0.14m.
 * Attached to a head-tracked Group so they rotate with the player's head
 * and appear accurately in the real-time mirror.
 */
export function createCosmeticsRig(headRadius: number): CosmeticsRig {
  const group = new THREE.Group();

  // ---------------------------------------------------------------------------
  // 1. Top Hat (brim, tall slightly tapered crown, crimson ribbon, gold buckle)
  // ---------------------------------------------------------------------------
  const topHat = new THREE.Group();
  topHat.visible = false;

  const feltMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.72,
    metalness: 0.06,
  });
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.42,
    metalness: 0.12,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.24,
    metalness: 0.88,
  });

  const brim = new THREE.Mesh(
    new THREE.CylinderGeometry(headRadius * 1.32, headRadius * 1.36, 0.018, 28),
    feltMat,
  );
  brim.position.y = headRadius * 0.86;

  const hatCrown = new THREE.Mesh(
    new THREE.CylinderGeometry(headRadius * 0.92, headRadius * 0.82, 0.21, 28),
    feltMat,
  );
  hatCrown.position.y = headRadius * 0.86 + 0.11;

  const ribbon = new THREE.Mesh(
    new THREE.CylinderGeometry(headRadius * 0.855, headRadius * 0.835, 0.036, 28),
    ribbonMat,
  );
  ribbon.position.y = headRadius * 0.86 + 0.028;

  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.038, 0.036, 0.014),
    brassMat,
  );
  buckle.position.set(0, headRadius * 0.86 + 0.028, -headRadius * 0.845);

  topHat.add(brim, hatCrown, ribbon, buckle);
  topHat.rotation.x = 0.08;
  group.add(topHat);

  // ---------------------------------------------------------------------------
  // 2. Cool Shades (positioned at front of head -Z in Three.js look space)
  // ---------------------------------------------------------------------------
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.3,
    metalness: 0.55,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    emissive: 0x0369a1,
    emissiveIntensity: 0.2,
    roughness: 0.1,
    metalness: 0.85,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const shades = buildSunglassesGroup(headRadius, frameMat, lensMat);
  shades.visible = false;
  group.add(shades);

  // ---------------------------------------------------------------------------
  // 3. 24K Gold Shades (part of the Golden Suit Bundle)
  // ---------------------------------------------------------------------------
  const goldFrameMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0x854d0e,
    emissiveIntensity: 0.22,
    roughness: 0.16,
    metalness: 0.94,
  });
  const goldLensMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xb45309,
    emissiveIntensity: 0.28,
    roughness: 0.08,
    metalness: 0.9,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const goldShades = buildSunglassesGroup(headRadius, goldFrameMat, goldLensMat);
  goldShades.visible = false;
  group.add(goldShades);

  // ---------------------------------------------------------------------------
  // 4. Gold Crown (royal band, 5 spikes, ruby & emerald jewels)
  // ---------------------------------------------------------------------------
  const crown = new THREE.Group();
  crown.visible = false;

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.2,
    metalness: 0.92,
  });
  const rubyMat = new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    emissive: 0x881337,
    emissiveIntensity: 0.35,
    roughness: 0.15,
    metalness: 0.3,
  });
  const emeraldMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x064e3b,
    emissiveIntensity: 0.3,
    roughness: 0.15,
    metalness: 0.3,
  });

  const crownBase = new THREE.Mesh(
    new THREE.CylinderGeometry(
      headRadius * 0.86,
      headRadius * 0.82,
      0.055,
      24,
      1,
      true,
    ),
    goldMat,
  );
  crownBase.material.side = THREE.DoubleSide;
  crownBase.position.y = headRadius * 0.88;
  crown.add(crownBase);

  const spikeGeo = new THREE.ConeGeometry(0.026, 0.075, 4);
  const gemGeo = new THREE.OctahedronGeometry(0.014, 0);
  const numSpikes = 5;
  for (let i = 0; i < numSpikes; i++) {
    const angle = (i / numSpikes) * Math.PI * 2 - Math.PI / 2;
    const r = headRadius * 0.84;
    const spike = new THREE.Mesh(spikeGeo, goldMat);
    spike.position.set(
      Math.cos(angle) * r,
      headRadius * 0.88 + 0.06,
      Math.sin(angle) * r,
    );
    spike.rotation.y = -angle;
    crown.add(spike);

    const gem = new THREE.Mesh(gemGeo, i % 2 === 0 ? rubyMat : emeraldMat);
    gem.position.set(
      Math.cos(angle) * (r + 0.008),
      headRadius * 0.88,
      Math.sin(angle) * (r + 0.008),
    );
    crown.add(gem);
  }
  group.add(crown);

  // ---------------------------------------------------------------------------
  // 5. Propeller Cap (multi-color dome, front bill, spinning propeller)
  // ---------------------------------------------------------------------------
  const propellerCap = new THREE.Group();
  propellerCap.visible = false;

  const capDomeMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.58,
    metalness: 0.05,
  });
  const capBlueMat = new THREE.MeshStandardMaterial({
    color: 0x2563eb,
    roughness: 0.55,
    metalness: 0.05,
  });
  const capYellowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.45,
    metalness: 0.1,
  });

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(
      headRadius * 0.98,
      24,
      14,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.52,
    ),
    capDomeMat,
  );
  dome.position.y = headRadius * 0.16;

  const bill = new THREE.Mesh(
    new THREE.CylinderGeometry(
      headRadius * 0.9,
      headRadius * 0.95,
      0.014,
      18,
      1,
      false,
      -Math.PI * 0.35,
      Math.PI * 0.7,
    ),
    capBlueMat,
  );
  bill.position.set(0, headRadius * 0.42, -headRadius * 0.55);
  bill.rotation.x = 0.25;
  bill.rotation.y = Math.PI;

  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.01, 0.012, 0.045, 10),
    capYellowMat,
  );
  mast.position.y = headRadius * 1.18;

  const rotorGroup = new THREE.Group();
  rotorGroup.position.y = headRadius * 1.28;
  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.006, 0.026),
    capYellowMat,
  );
  const hub = new THREE.Mesh(
    new THREE.SphereGeometry(0.016, 10, 10),
    capBlueMat,
  );
  rotorGroup.add(blade, hub);

  propellerCap.add(dome, bill, mast, rotorGroup);
  group.add(propellerCap);

  // ---------------------------------------------------------------------------
  // 6. Golden Suit Bundle (24K Gold Tuxedo Jacket, Collar, Tie & Pauldrons)
  // ---------------------------------------------------------------------------
  const goldSuit = new THREE.Group();
  goldSuit.visible = false;

  const suitGoldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0x713f12,
    emissiveIntensity: 0.22,
    roughness: 0.18,
    metalness: 0.92,
  });
  const suitTrimMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xa16207,
    emissiveIntensity: 0.2,
    roughness: 0.14,
    metalness: 0.96,
  });
  const tieMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.35,
    metalness: 0.3,
  });
  const gemAccentMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.45,
    roughness: 0.15,
    metalness: 0.35,
  });

  // Torso jacket sits cleanly below the head so it never blocks VR view
  const jacket = new THREE.Mesh(
    new THREE.CylinderGeometry(headRadius * 1.15, headRadius * 0.96, 0.28, 22),
    suitGoldMat,
  );
  jacket.position.set(0, -headRadius * 1.85, 0.01);
  jacket.scale.set(1.12, 1.0, 0.78);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(headRadius * 0.88, 0.022, 10, 24),
    suitTrimMat,
  );
  collar.rotation.x = Math.PI * 0.5;
  collar.position.set(0, -headRadius * 0.96, 0.01);

  const tie = new THREE.Mesh(
    new THREE.BoxGeometry(0.038, 0.17, 0.022),
    tieMat,
  );
  tie.position.set(0, -headRadius * 1.72, -headRadius * 0.86);

  const tiePin = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.015, 0),
    gemAccentMat,
  );
  tiePin.position.set(0, -headRadius * 1.45, -headRadius * 0.92);

  const pauldronGeo = new THREE.SphereGeometry(0.068, 14, 12);
  const leftPauldron = new THREE.Mesh(pauldronGeo, suitTrimMat);
  leftPauldron.scale.set(1.1, 0.65, 0.95);
  leftPauldron.position.set(-headRadius * 1.32, -headRadius * 1.12, 0.0);

  const rightPauldron = new THREE.Mesh(pauldronGeo, suitTrimMat);
  rightPauldron.scale.set(1.1, 0.65, 0.95);
  rightPauldron.position.set(headRadius * 1.32, -headRadius * 1.12, 0.0);

  const buttonGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.012, 10);
  for (let b = 0; b < 3; b++) {
    const btn = new THREE.Mesh(buttonGeo, suitTrimMat);
    btn.rotation.x = Math.PI * 0.5;
    btn.position.set(
      0.036,
      -headRadius * (1.5 + b * 0.35),
      -headRadius * 0.88,
    );
    goldSuit.add(btn);
  }

  goldSuit.add(jacket, collar, tie, tiePin, leftPauldron, rightPauldron);
  group.add(goldSuit);

  // ---------------------------------------------------------------------------
  // 7. Camping Backpack + Bowl of Marshmallows (paired with Camping Stick)
  // ---------------------------------------------------------------------------
  const campingStick = new THREE.Group();
  campingStick.visible = false;

  const packMat = new THREE.MeshStandardMaterial({
    color: 0x4d6b3c,
    roughness: 0.82,
    metalness: 0.05,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x7c4a24,
    roughness: 0.72,
    metalness: 0.08,
  });
  const bedrollMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.75,
    metalness: 0.05,
  });
  const bowlMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.3,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });
  const marshmallowMat = new THREE.MeshStandardMaterial({
    color: 0xfffdf7,
    roughness: 0.58,
    metalness: 0.02,
  });
  const bowlHitMat = new THREE.MeshBasicMaterial({ visible: false });

  const packPivot = new THREE.Group();
  packPivot.position.set(0, -headRadius * 1.72, headRadius * 1.24);
  campingStick.add(packPivot);

  const packBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.26, 0.13),
    packMat,
  );
  packPivot.add(packBody);

  const packFlap = new THREE.Mesh(
    new THREE.BoxGeometry(0.225, 0.06, 0.138),
    leatherMat,
  );
  packFlap.position.set(0, 0.11, 0.005);
  packPivot.add(packFlap);

  const pocket = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.11, 0.045),
    leatherMat,
  );
  pocket.position.set(0, -0.04, 0.078);
  packPivot.add(pocket);

  const strapGeo = new THREE.BoxGeometry(0.032, 0.24, 0.024);
  for (const sx of [-0.075, 0.075]) {
    const strap = new THREE.Mesh(strapGeo, leatherMat);
    strap.position.set(sx, 0.01, -0.072);
    packPivot.add(strap);
  }

  const bedroll = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 0.24, 14),
    bedrollMat,
  );
  bedroll.rotation.z = Math.PI * 0.5;
  bedroll.position.set(0, -0.155, 0.01);
  packPivot.add(bedroll);

  // Open Bowl of Marshmallows seated visibly in top pocket/rack of backpack
  const bowlGroup = new THREE.Group();
  bowlGroup.position.set(0, 0.195, 0.035);
  bowlGroup.rotation.x = 0.28;
  packPivot.add(bowlGroup);

  const bowlRim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.062, 0.07, 18, 1, true),
    bowlMat,
  );
  bowlRim.userData.marshmallowBowlTrigger = true;
  const bowlBase = new THREE.Mesh(
    new THREE.CircleGeometry(0.062, 16),
    bowlMat,
  );
  bowlBase.rotation.x = -Math.PI * 0.5;
  bowlBase.position.y = -0.033;
  bowlBase.userData.marshmallowBowlTrigger = true;
  bowlGroup.add(bowlRim, bowlBase);

  const miniMallowGeo = new THREE.CylinderGeometry(0.019, 0.019, 0.034, 12);
  const mallowOffsets: Array<[number, number, number, number]> = [
    [0, 0.018, 0, 0.1],
    [-0.038, 0.014, 0.022, 0.35],
    [0.038, 0.016, 0.018, -0.3],
    [-0.028, 0.016, -0.032, -0.25],
    [0.03, 0.014, -0.03, 0.25],
    [0.004, 0.042, 0.014, 0.45],
    [-0.014, 0.04, -0.014, -0.4],
  ];
  for (const [mx, my, mz, rot] of mallowOffsets) {
    const mm = new THREE.Mesh(miniMallowGeo, marshmallowMat);
    mm.position.set(mx, my, mz);
    mm.rotation.set(rot, rot * 1.4, -rot * 0.8);
    mm.userData.marshmallowBowlTrigger = true;
    bowlGroup.add(mm);
  }

  const bowlHitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 8),
    bowlHitMat,
  );
  bowlHitMesh.position.set(0, 0.02, 0);
  bowlHitMesh.userData.marshmallowBowlTrigger = true;
  bowlGroup.add(bowlHitMesh);

  group.add(campingStick);

  // ---------------------------------------------------------------------------
  // 8. Fez Hat (burgundy felt crown, black trim band, gold stud & curved tassel)
  // ---------------------------------------------------------------------------
  const fezRig = createFezMesh(headRadius);
  const fez = fezRig.group;
  fez.visible = false;
  group.add(fez);

  // Hand-mounted Purple Monkey, Turkey Leg & 3D Revolver cosmetics attach to the right hand mesh;
  // keep lightweight anchor groups here so CosmeticId maps stay complete.
  const purpleMonkey = new THREE.Group();
  purpleMonkey.visible = false;
  group.add(purpleMonkey);

  const turkeyLeg = new THREE.Group();
  turkeyLeg.visible = false;
  group.add(turkeyLeg);

  const revolver = new THREE.Group();
  revolver.visible = false;
  group.add(revolver);

  // ---------------------------------------------------------------------------
  // 9. Cowboy Suit (Western Shirt + Brown Leather Vest + Red Bandana + Sheriff Star + Holster Belt)
  // ---------------------------------------------------------------------------
  const cowboySuit = new THREE.Group();
  cowboySuit.visible = false;

  const cowboyShirtMat = new THREE.MeshStandardMaterial({
    color: 0xd9cbb8,
    roughness: 0.78,
    metalness: 0.04,
  });
  const cowboyVestMat = new THREE.MeshStandardMaterial({
    color: 0x7c3f1d,
    roughness: 0.68,
    metalness: 0.08,
  });
  const cowboyBandanaMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.62,
    metalness: 0.05,
  });
  const cowboyBeltMat = new THREE.MeshStandardMaterial({
    color: 0x3b1e0a,
    roughness: 0.55,
    metalness: 0.14,
  });
  const sheriffGoldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.22,
    metalness: 0.9,
  });

  // Western long-sleeve shirt torso base (sits below head so VR camera stays clear)
  const westernShirt = new THREE.Mesh(
    new THREE.CylinderGeometry(headRadius * 1.12, headRadius * 0.95, 0.28, 22),
    cowboyShirtMat,
  );
  westernShirt.position.set(0, -headRadius * 1.85, 0.01);
  westernShirt.scale.set(1.1, 1.0, 0.76);
  cowboySuit.add(westernShirt);

  // Leather waistcoat / vest panels wrapping left, right & back
  const vestPanelGeo = new THREE.BoxGeometry(0.11, 0.24, 0.19);
  for (const sx of [-0.072, 0.072]) {
    const panel = new THREE.Mesh(vestPanelGeo, cowboyVestMat);
    panel.position.set(sx, -headRadius * 1.82, 0.005);
    cowboySuit.add(panel);
  }
  const vestBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.24, 0.07),
    cowboyVestMat,
  );
  vestBack.position.set(0, -headRadius * 1.82, 0.07);
  cowboySuit.add(vestBack);

  // Crimson cowboy bandana collar & triangular knot on front chest
  const bandanaNeck = new THREE.Mesh(
    new THREE.TorusGeometry(headRadius * 0.9, 0.024, 10, 24),
    cowboyBandanaMat,
  );
  bandanaNeck.rotation.x = Math.PI * 0.5;
  bandanaNeck.position.set(0, -headRadius * 0.98, 0.005);
  cowboySuit.add(bandanaNeck);

  const bandanaDrop = new THREE.Mesh(
    new THREE.ConeGeometry(0.068, 0.125, 4),
    cowboyBandanaMat,
  );
  bandanaDrop.rotation.x = Math.PI;
  bandanaDrop.rotation.y = Math.PI * 0.25;
  bandanaDrop.position.set(0, -headRadius * 1.42, -headRadius * 0.95);
  cowboySuit.add(bandanaDrop);

  // Gold 6-point Sheriff Star badge on left vest chest (-Z forward)
  const sheriffBadge = new THREE.Group();
  sheriffBadge.position.set(0.075, -headRadius * 1.48, -headRadius * 0.89);
  const starA = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.008, 3),
    sheriffGoldMat,
  );
  starA.rotation.x = Math.PI * 0.5;
  const starB = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.008, 3),
    sheriffGoldMat,
  );
  starB.rotation.x = Math.PI * 0.5;
  starB.rotation.y = Math.PI / 3;
  sheriffBadge.add(starA, starB);
  cowboySuit.add(sheriffBadge);

  // Western gun belt + brass buckle + right-hip leather holster
  const gunBelt = new THREE.Mesh(
    new THREE.CylinderGeometry(headRadius * 1.02, headRadius * 1.02, 0.042, 22),
    cowboyBeltMat,
  );
  gunBelt.position.set(0, -headRadius * 2.52, 0.01);
  gunBelt.scale.set(1.13, 1.0, 0.8);
  cowboySuit.add(gunBelt);

  const beltBuckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.056, 0.044, 0.014),
    sheriffGoldMat,
  );
  beltBuckle.position.set(0, -headRadius * 2.52, -headRadius * 0.84);
  cowboySuit.add(beltBuckle);

  const holster = new THREE.Mesh(
    new THREE.BoxGeometry(0.045, 0.11, 0.058),
    cowboyVestMat,
  );
  holster.position.set(-headRadius * 1.18, -headRadius * 2.65, -0.02);
  holster.rotation.z = -0.18;
  cowboySuit.add(holster);

  group.add(cowboySuit);

  // ---------------------------------------------------------------------------
  // 10. Cowboy Hat (sculpted rolled-side brim, pinched suede crown, leather band & brass buckle)
  // ---------------------------------------------------------------------------
  const cowboyHat = new THREE.Group();
  cowboyHat.visible = false;

  const suedeMat = new THREE.MeshStandardMaterial({
    color: 0xa16227,
    roughness: 0.78,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const cowboyBandMat = new THREE.MeshStandardMaterial({
    color: 0x3b1f0e,
    roughness: 0.52,
    metalness: 0.14,
  });
  const cowboyBuckleMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.22,
    metalness: 0.9,
  });

  // Sculpted Cowboy Brim with iconic upturned left/right roll and front/back dip
  const cowboyBrimGeo = new THREE.CylinderGeometry(
    headRadius * 1.62,
    headRadius * 1.62,
    0.012,
    36,
    1,
    false,
  );
  const brimPos = cowboyBrimGeo.attributes.position;
  for (let i = 0; i < brimPos.count; i++) {
    const vx = brimPos.getX(i);
    const vz = brimPos.getZ(i);
    const rNorm = Math.sqrt(vx * vx + vz * vz) / (headRadius * 1.62);
    const rollUp = Math.pow(Math.abs(vx) / (headRadius * 1.62), 1.8) * 0.068;
    const frontDip =
      (vz < 0 ? Math.pow(-vz / (headRadius * 1.62), 1.6) * -0.022 : Math.pow(vz / (headRadius * 1.62), 1.6) * 0.012);
    brimPos.setY(i, brimPos.getY(i) + (rollUp + frontDip) * Math.min(1, rNorm * 1.1));
  }
  cowboyBrimGeo.computeVertexNormals();
  const cowboyBrim = new THREE.Mesh(cowboyBrimGeo, suedeMat);
  cowboyBrim.position.y = headRadius * 0.85;

  const cowboyCrownGeo = new THREE.CylinderGeometry(
    headRadius * 0.78,
    headRadius * 0.9,
    0.135,
    24,
  );
  const cowboyCrown = new THREE.Mesh(cowboyCrownGeo, suedeMat);
  cowboyCrown.position.y = headRadius * 0.85 + 0.068;
  cowboyCrown.scale.set(0.92, 1.0, 1.08);

  // Classic top crease ridge across crown
  const creaseGeo = new THREE.CylinderGeometry(0.022, 0.028, 0.145, 10);
  const creaseBump = new THREE.Mesh(creaseGeo, suedeMat);
  creaseBump.rotation.x = Math.PI * 0.5;
  creaseBump.position.set(0, headRadius * 0.85 + 0.128, 0);

  const cowboyBand = new THREE.Mesh(
    new THREE.CylinderGeometry(headRadius * 0.88, headRadius * 0.91, 0.024, 24),
    cowboyBandMat,
  );
  cowboyBand.position.y = headRadius * 0.85 + 0.018;
  cowboyBand.scale.set(0.93, 1.0, 1.08);

  const cowboyBuckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.036, 0.028, 0.012),
    cowboyBuckleMat,
  );
  cowboyBuckle.position.set(0, headRadius * 0.85 + 0.019, -headRadius * 0.98);

  cowboyHat.add(cowboyBrim, cowboyCrown, creaseBump, cowboyBand, cowboyBuckle);
  cowboyHat.rotation.x = 0.05;
  group.add(cowboyHat);

  // Enable shadow casting on all cosmetic meshes
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = false;
    }
  });

  const items: Record<CosmeticId, THREE.Group> = {
    topHat,
    shades,
    goldShades,
    crown,
    propellerCap,
    goldSuit,
    campingStick,
    fez,
    purpleMonkey,
    turkeyLeg,
    cowboyHat,
    cowboySuit,
    revolver,
  };

  let equippedState: CosmeticState = {
    topHat: false,
    shades: false,
    goldShades: false,
    crown: false,
    propellerCap: false,
    goldSuit: false,
    campingStick: false,
    fez: false,
    purpleMonkey: false,
    turkeyLeg: false,
    cowboyHat: false,
    cowboySuit: false,
    revolver: false,
  };
  let firstPersonHidden = false;

  const applyVisibility = () => {
    topHat.visible = equippedState.topHat;
    shades.visible = equippedState.shades && !firstPersonHidden;
    goldShades.visible = equippedState.goldShades && !firstPersonHidden;
    crown.visible = equippedState.crown;
    propellerCap.visible = equippedState.propellerCap;
    goldSuit.visible = equippedState.goldSuit;
    campingStick.visible = equippedState.campingStick;
    fez.visible = equippedState.fez;
    purpleMonkey.visible = false;
    turkeyLeg.visible = false;
    cowboyHat.visible = equippedState.cowboyHat;
    cowboySuit.visible = equippedState.cowboySuit;
    revolver.visible = false;
  };

  return {
    group,
    items,
    setVisible: (state: CosmeticState) => {
      equippedState = { ...state };
      applyVisibility();
    },
    setFirstPersonHidden: (hidden: boolean) => {
      if (firstPersonHidden !== hidden) {
        firstPersonHidden = hidden;
        applyVisibility();
      }
    },
    getBackpackBowlWorldPos: (out: THREE.Vector3) => {
      bowlGroup.getWorldPosition(out);
      return out;
    },
    getBackpackBowlHitTargets: () => [bowlHitMesh, bowlRim, packBody],
    update: (dt: number) => {
      if (propellerCap.visible) {
        rotorGroup.rotation.y += dt * 14.0;
      }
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
