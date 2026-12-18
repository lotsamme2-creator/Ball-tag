import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { OrientedCollider } from './GoldBundleStatue';
import {
  createCliffStoneTexture,
  createForestGrassTexture,
  createPlazaStoneTexture,
  createShopMarbleTexture,
  createTechPanelTexture,
  createVentGrateTexture,
  createWoodBarkTexture,
  createWoodPlankTexture,
} from './proceduralAssets';

export type WorldZoneName =
  | 'YOUR ROOM'
  | 'OWNER VAULT'
  | 'PLAZA'
  | 'THE SHOP'
  | 'FOREST'
  | 'PVP ARENA'
  | 'MOD ROOM';

interface SafeRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface CashPickup {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  amount: number;
  cooldown: number;
  baseY: number;
}

const GATE_TOUCH_RADIUS = 0.28;
const SHOP_MIRROR_POS = new THREE.Vector3(19.6, 1.15, -5.18);
const SHOP_MIRROR_MAX_DIST_SQ = 72.0; // 8.5m radius across big Shop

export class WorldMap {
  public readonly group = new THREE.Group();
  public readonly shopMirrorReflector: Reflector;
  private mirrorMode: 'ON' | 'ECO' | 'OFF' = 'ON';
  private readonly colliders: OrientedCollider[] = [];
  private readonly pvpSafeRects: SafeRect[] = [];
  private readonly cashPickups: CashPickup[] = [];

  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];
  private readonly textures: THREE.CanvasTexture[] = [];

  private readonly lavaTex: THREE.CanvasTexture;
  private readonly pvpBarrierMesh: THREE.Mesh;
  private readonly pvpBarrierCollider: OrientedCollider;
  private readonly outerGateBtn: THREE.Mesh<
    THREE.BoxGeometry,
    THREE.MeshStandardMaterial
  >;
  private readonly innerGateBtn: THREE.Mesh<
    THREE.BoxGeometry,
    THREE.MeshStandardMaterial
  >;
  private readonly outerGateWorldPos = new THREE.Vector3(6.6, 1.05, 6.45);
  private readonly innerGateWorldPos = new THREE.Vector3(6.6, 1.05, 7.35);

  private readonly pvpEntryPortalPos = new THREE.Vector3(9.0, 0.03, 5.55);
  private readonly pvpEntryRing: THREE.Mesh;
  private readonly pvpExitPortalPos = new THREE.Vector3(9.0, 0.59, 7.35);
  private readonly pvpExitRing: THREE.Mesh;

  // Forest -> Monkey Room (Your Room) Teleporter Button & Pad
  private readonly forestReturnPadPos = new THREE.Vector3(9.6, 0.03, -8.1);
  private readonly forestReturnRing: THREE.Mesh;
  private readonly forestReturnBtn: THREE.Mesh<
    THREE.BoxGeometry,
    THREE.MeshStandardMaterial
  >;
  private readonly forestReturnBtnWorldPos = new THREE.Vector3(9.6, 1.05, -7.15);

  private readonly modDoorMesh: THREE.Mesh;
  private readonly modDoorCollider: OrientedCollider;
  private readonly modDoorBtn: THREE.Mesh<
    THREE.BoxGeometry,
    THREE.MeshStandardMaterial
  >;
  private readonly modDoorBtnWorldPos = new THREE.Vector3(16.12, 1.05, 6.45);
  private modRoomUnlocked = false;

  // Secret Owner Vent & Vault (Strictly locked to Owner ID 119356!)
  private readonly ownerVentDoorMesh: THREE.Mesh;
  private readonly ownerVentCollider: OrientedCollider;
  private readonly ownerVentBtn: THREE.Mesh<
    THREE.BoxGeometry,
    THREE.MeshStandardMaterial
  >;
  private readonly ownerVentBtnWorldPos = new THREE.Vector3(-3.36, 1.05, 0.42);
  private readonly ownerAuraBtn: THREE.Mesh<
    THREE.BoxGeometry,
    THREE.MeshStandardMaterial
  >;
  private readonly ownerAuraBtnWorldPos = new THREE.Vector3(-6.2, 1.05, 1.0);
  private readonly ownerCoreCrystal: THREE.Mesh;
  private readonly ownerCoreRing: THREE.Mesh;
  private ownerUnlocked = false;
  private ownerVentOpen = false;

  private pvpBarrierOpenTimer = 0;
  private readonly gateHandCooldown = { left: false, right: false };
  private readonly forestReturnCooldown = { left: false, right: false };
  private readonly modDoorCooldown = { left: false, right: false };
  private readonly ownerVentCooldown = { left: false, right: false };
  private readonly ownerAuraCooldown = { left: false, right: false };
  private readonly _raycaster = new THREE.Raycaster();

  constructor(
    _isSoftwareGl: boolean,
    onBeforeMirrorRender: () => void,
    onAfterMirrorRender: () => void,
    getPlayerHeadPos: () => THREE.Vector3,
    maxAnisotropy = 4,
  ) {
    // -------------------------------------------------------------------------
    // Procedural PBR Textures & Rich Materials
    // -------------------------------------------------------------------------
    const woodPlankTex = createWoodPlankTexture(maxAnisotropy);
    const woodBarkTex = createWoodBarkTexture(maxAnisotropy);
    const forestGrassTex = createForestGrassTexture(maxAnisotropy);
    const plazaStoneTex = createPlazaStoneTexture(maxAnisotropy);
    const cliffStoneTex = createCliffStoneTexture(maxAnisotropy);
    const shopMarbleTex = createShopMarbleTexture(maxAnisotropy);
    const modTechTex = createTechPanelTexture('#22ff66', '#06140d', maxAnisotropy);
    const ownerTechTex = createTechPanelTexture('#fde047', '#0e0712', maxAnisotropy);
    const ventGrateTex = createVentGrateTexture();

    this.textures.push(
      woodPlankTex,
      woodBarkTex,
      forestGrassTex,
      plazaStoneTex,
      cliffStoneTex,
      shopMarbleTex,
      modTechTex,
      ownerTechTex,
      ventGrateTex,
    );

    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x3f4c5e,
      map: cliffStoneTex,
      roughness: 0.78,
      metalness: 0.12,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.42,
      metalness: 0.45,
    });
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      emissive: 0x713f12,
      emissiveIntensity: 0.25,
      roughness: 0.26,
      metalness: 0.85,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      color: 0x172030,
      roughness: 0.78,
      metalness: 0.18,
    });
    const cliffMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      map: cliffStoneTex,
      roughness: 0.9,
      metalness: 0.05,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x9c663b,
      map: woodBarkTex,
      roughness: 0.88,
      metalness: 0.03,
    });
    const plankMat = new THREE.MeshStandardMaterial({
      color: 0xc29368,
      map: woodPlankTex,
      roughness: 0.72,
      metalness: 0.06,
    });
    const pineMat = new THREE.MeshStandardMaterial({
      color: 0x15803d,
      roughness: 0.82,
      metalness: 0.02,
    });
    const foliageLightMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      roughness: 0.78,
      metalness: 0.02,
    });
    const forestFloorMat = new THREE.MeshStandardMaterial({
      color: 0x86efac,
      map: forestGrassTex,
      roughness: 0.94,
      metalness: 0.0,
    });
    const plazaFloorMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      map: plazaStoneTex,
      roughness: 0.86,
      metalness: 0.06,
    });
    const roomFloorMat = new THREE.MeshStandardMaterial({
      color: 0xd6a67c,
      map: woodPlankTex,
      roughness: 0.68,
      metalness: 0.08,
    });
    const rugMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a5f,
      roughness: 0.92,
      metalness: 0.02,
    });
    const shopFloorMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      map: shopMarbleTex,
      roughness: 0.34,
      metalness: 0.35,
    });
    const shopWallMat = new THREE.MeshStandardMaterial({
      color: 0x263147,
      map: cliffStoneTex,
      roughness: 0.65,
      metalness: 0.2,
    });
    const modWallMat = new THREE.MeshStandardMaterial({
      color: 0xbef264,
      map: modTechTex,
      roughness: 0.56,
      metalness: 0.35,
    });
    const modFloorMat = new THREE.MeshStandardMaterial({
      color: 0x86efac,
      map: modTechTex,
      roughness: 0.52,
      metalness: 0.32,
    });
    const ownerWallMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      map: ownerTechTex,
      roughness: 0.42,
      metalness: 0.52,
    });
    const ownerFloorMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      map: shopMarbleTex,
      roughness: 0.25,
      metalness: 0.55,
    });
    const pvpWallMat = new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      map: cliffStoneTex,
      roughness: 0.76,
      metalness: 0.2,
    });
    const obsidianDeckMat = new THREE.MeshStandardMaterial({
      color: 0x3f3f46,
      map: cliffStoneTex,
      roughness: 0.62,
      metalness: 0.28,
    });
    const magmaRockMat = new THREE.MeshStandardMaterial({
      color: 0xea580c,
      emissive: 0x9a3412,
      emissiveIntensity: 0.55,
      roughness: 0.48,
      metalness: 0.22,
    });
    const warmGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.25,
      roughness: 0.2,
    });
    const cyanGlowMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.15,
      roughness: 0.2,
    });
    const emeraldGlowMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x16a34a,
      emissiveIntensity: 1.1,
      roughness: 0.2,
    });

    this.sharedMats.push(
      wallMat,
      trimMat,
      goldTrimMat,
      ceilingMat,
      cliffMat,
      woodMat,
      plankMat,
      pineMat,
      foliageLightMat,
      forestFloorMat,
      plazaFloorMat,
      roomFloorMat,
      rugMat,
      shopFloorMat,
      shopWallMat,
      modWallMat,
      modFloorMat,
      ownerWallMat,
      ownerFloorMat,
      pvpWallMat,
      obsidianDeckMat,
      magmaRockMat,
      warmGlowMat,
      cyanGlowMat,
      emeraldGlowMat,
    );

    const WALL_H = 7.5;
    const WALL_Y = WALL_H * 0.5;

    // Invisible Sky Ceiling Collider covering entire compound (incl. Owner Vault on West!)
    this.addWall(7.5, 7.7, 3.7, 37.5, 3.0, 50.8, ceilingMat, false);

    // Distant Scenic Mountain Range Ring beyond playable walls (prevents void feel!)
    const ridgeGeo = new THREE.ConeGeometry(8.5, 16.0, 6);
    const ridgeMat = new THREE.MeshStandardMaterial({
      color: 0x2c3e55,
      roughness: 0.94,
      metalness: 0.04,
    });
    this.sharedGeos.push(ridgeGeo);
    this.sharedMats.push(ridgeMat);
    const ridgeCount = 18;
    const ridges = new THREE.InstancedMesh(ridgeGeo, ridgeMat, ridgeCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < ridgeCount; i++) {
      const ang = (i / ridgeCount) * Math.PI * 2;
      const rad = 42 + (i % 3) * 8;
      dummy.position.set(8 + Math.cos(ang) * rad, 6.5, 4 + Math.sin(ang) * rad);
      dummy.rotation.y = ang * 1.7;
      const sc = 0.85 + (i % 4) * 0.28;
      dummy.scale.set(sc * 1.4, sc, sc * 1.2);
      dummy.updateMatrix();
      ridges.setMatrixAt(i, dummy.matrix);
    }
    ridges.computeBoundingSphere();
    this.group.add(ridges);

    // =========================================================================
    // 1. YOUR ROOM (x: -3.65 .. +3.65, z: -3.55 .. +2.85) + Cozy Cabin Styling
    // =========================================================================
    this.addFloorAccent(0, -0.35, 7.3, 6.4, 0.006, roomFloorMat);
    // Woven centerpiece rug + trim border under spawn
    this.addFloorAccent(0, -0.2, 3.4, 2.7, 0.011, goldTrimMat);
    this.addFloorAccent(0, -0.2, 3.22, 2.52, 0.015, rugMat);

    this.addWall(0, WALL_Y, -3.55, 7.5, WALL_H, 0.28, wallMat);
    this.addWall(0, WALL_Y, 2.85, 7.5, WALL_H, 0.28, wallMat);
    this.addWall(0, 4.9, -0.35, 7.6, 0.24, 6.7, ceilingMat);

    // Recessed glowing ceiling beams & skylight frame inside Your Room
    for (const bz of [-2.4, -0.35, 1.7]) {
      this.addDecorBox(0, 4.72, bz, 7.1, 0.16, 0.22, woodMat);
    }
    this.addDecorBox(0, 4.75, -0.35, 2.4, 0.06, 1.8, cyanGlowMat);
    // Warm golden baseboard trim along North & South walls
    this.addDecorBox(0, 0.14, -3.39, 7.1, 0.28, 0.06, trimMat);
    this.addDecorBox(0, 0.14, 2.69, 7.1, 0.28, 0.06, trimMat);
    this.addDecorBox(0, 1.55, -3.4, 7.1, 0.05, 0.04, cyanGlowMat);

    // West wall split cleanly around the SECRET OWNER VENT (z: +0.65 .. +2.25, y: 0 .. 1.95)
    this.addWall(-3.65, WALL_Y, -1.45, 0.28, WALL_H, 4.2, wallMat);
    this.addWall(-3.65, WALL_Y, 2.55, 0.28, WALL_H, 0.65, wallMat);
    this.addWall(-3.65, 4.725, 1.45, 0.34, 5.55, 1.7, trimMat); // Lintel 1.95..7.5m

    // East wall split around Exit Doorway (z: -1.9 .. +1.7)
    this.addWall(3.65, WALL_Y, -2.72, 0.28, WALL_H, 1.72, wallMat);
    this.addWall(3.65, WALL_Y, 2.28, 0.28, WALL_H, 1.2, wallMat);
    this.addWall(3.65, 5.0, -0.1, 0.32, 5.0, 3.7, trimMat);

    // Framed Doorway Trim Pillars & Lanterns for Exit
    this.addDecorBox(3.65, 1.35, -1.9, 0.42, 2.7, 0.22, goldTrimMat);
    this.addDecorBox(3.65, 1.35, 1.7, 0.42, 2.7, 0.22, goldTrimMat);
    this.addDecorBox(3.65, 2.58, -0.1, 0.44, 0.14, 3.8, cyanGlowMat);

    const exitSign = this.createSignMesh(
      2.6,
      0.46,
      'EXIT TO PLAZA ->',
      'FOREST (NORTH)  •  SHOP (EAST)  •  PVP & MOD ROOM',
      '#09101f',
      '#38bdf8',
    );
    exitSign.position.set(3.47, 2.86, -0.1);
    exitSign.rotation.y = -Math.PI / 2;
    this.group.add(exitSign);

    const homeSign = this.createSignMesh(
      2.4,
      0.46,
      'YOUR ROOM (HOME)',
      'MIRROR  •  COMPUTER (ID)  •  LEADERBOARD',
      '#09101f',
      '#4ade80',
    );
    homeSign.position.set(3.84, 2.86, -0.1);
    homeSign.rotation.y = Math.PI / 2;
    this.group.add(homeSign);

    // =========================================================================
    // 1B. SECRET OWNER VENT & OWNER VAULT (x: -9.8 .. -3.65, z: -1.6 .. +3.6)
    //     ONLY ID 119356 CAN OPEN & ENTER!
    // =========================================================================
    this.addFloorAccent(-6.72, 1.0, 6.15, 5.2, 0.008, ownerFloorMat);
    this.addFloorAccent(-6.72, 1.0, 2.6, 2.6, 0.013, goldTrimMat);

    this.addWall(-9.8, WALL_Y, 1.0, 0.3, WALL_H, 5.4, ownerWallMat);
    this.addWall(-6.72, WALL_Y, -1.6, 6.3, WALL_H, 0.3, ownerWallMat);
    this.addWall(-6.72, WALL_Y, 3.6, 6.3, WALL_H, 0.3, ownerWallMat);
    this.addWall(-6.72, 4.9, 1.0, 6.4, 0.26, 5.4, ceilingMat);
    this.addDecorBox(-6.72, 4.74, 1.0, 2.8, 0.08, 2.2, warmGlowMat);

    // Owner Vent Frame on West Wall of Your Room
    this.addDecorBox(-3.65, 0.98, 0.62, 0.44, 1.96, 0.16, goldTrimMat);
    this.addDecorBox(-3.65, 0.98, 2.28, 0.44, 1.96, 0.16, goldTrimMat);
    this.addDecorBox(-3.65, 1.98, 1.45, 0.46, 0.16, 1.82, goldTrimMat);

    const ownerVentGeo = new THREE.BoxGeometry(0.14, 1.92, 1.56);
    const ownerVentMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: ventGrateTex,
      roughness: 0.38,
      metalness: 0.72,
    });
    this.ownerVentDoorMesh = new THREE.Mesh(ownerVentGeo, ownerVentMat);
    this.ownerVentDoorMesh.position.set(-3.65, 0.96, 1.45);
    this.group.add(this.ownerVentDoorMesh);
    this.sharedGeos.push(ownerVentGeo);
    this.sharedMats.push(ownerVentMat);

    this.ownerVentCollider = {
      center: new THREE.Vector3(-3.65, 0.96, 1.45),
      halfExtents: new THREE.Vector3(0.18, 0.96, 0.8),
      yaw: 0,
      slipPercentage: 0.02,
    };
    this.colliders.push(this.ownerVentCollider);

    // Interactive Owner Vent Control Post inside Your Room (x=-3.36, z=0.42)
    const gatePostGeo = new THREE.BoxGeometry(0.24, 1.15, 0.24);
    const gateBtnGeo = new THREE.BoxGeometry(0.26, 0.18, 0.18);
    this.sharedGeos.push(gatePostGeo, gateBtnGeo);

    const ventPost = new THREE.Mesh(gatePostGeo, trimMat);
    ventPost.position.set(-3.36, 0.575, 0.42);
    this.group.add(ventPost);

    this.ownerVentBtn = new THREE.Mesh(
      gateBtnGeo,
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xb91c1c,
        emissiveIntensity: 0.85,
        roughness: 0.25,
      }),
    );
    this.ownerVentBtn.position.copy(this.ownerVentBtnWorldPos);
    this.group.add(this.ownerVentBtn);
    this.sharedMats.push(this.ownerVentBtn.material);

    const ventSign = this.createSignMesh(
      1.68,
      0.42,
      'OWNER VENT',
      'OWNER ONLY (ID 119356)',
      '#12060c',
      '#fde047',
    );
    ventSign.position.set(-3.46, 2.34, 1.45);
    ventSign.rotation.y = Math.PI / 2;
    this.group.add(ventSign);

    const ventBtnSign = this.createSignMesh(
      0.94,
      0.28,
      'VENT ACCESS',
      'TAP TO OPEN / SCAN',
      '#12060c',
      '#fde047',
    );
    ventBtnSign.position.set(-3.36, 1.32, 0.42);
    ventBtnSign.rotation.y = Math.PI / 2;
    this.group.add(ventBtnSign);

    // Owner Vault Pedestal + Rotating Obsidian/Gold Crystal + Aura Pulse Button
    const ownerPedGeo = new THREE.CylinderGeometry(0.55, 0.68, 0.78, 12);
    const ownerPed = new THREE.Mesh(ownerPedGeo, trimMat);
    ownerPed.position.set(-7.6, 0.39, 1.0);
    this.group.add(ownerPed);
    this.sharedGeos.push(ownerPedGeo);
    this.colliders.push({
      center: new THREE.Vector3(-7.6, 0.39, 1.0),
      halfExtents: new THREE.Vector3(0.62, 0.39, 0.62),
      yaw: 0,
      slipPercentage: 0.03,
    });

    const crystalGeo = new THREE.OctahedronGeometry(0.32, 0);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xd97706,
      emissiveIntensity: 0.95,
      roughness: 0.16,
      metalness: 0.88,
    });
    this.ownerCoreCrystal = new THREE.Mesh(crystalGeo, crystalMat);
    this.ownerCoreCrystal.position.set(-7.6, 1.32, 1.0);
    this.group.add(this.ownerCoreCrystal);

    const coreRingGeo = new THREE.TorusGeometry(0.52, 0.024, 8, 24);
    this.ownerCoreRing = new THREE.Mesh(coreRingGeo, goldTrimMat);
    this.ownerCoreRing.position.set(-7.6, 1.32, 1.0);
    this.group.add(this.ownerCoreRing);
    this.sharedGeos.push(crystalGeo, coreRingGeo);
    this.sharedMats.push(crystalMat);

    const auraPost = new THREE.Mesh(gatePostGeo, trimMat);
    auraPost.position.set(-6.2, 0.575, 1.0);
    this.group.add(auraPost);

    this.ownerAuraBtn = new THREE.Mesh(
      gateBtnGeo,
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xd97706,
        emissiveIntensity: 0.95,
        roughness: 0.2,
      }),
    );
    this.ownerAuraBtn.position.copy(this.ownerAuraBtnWorldPos);
    this.group.add(this.ownerAuraBtn);
    this.sharedMats.push(this.ownerAuraBtn.material);

    const auraSign = this.createSignMesh(
      1.65,
      0.42,
      'OWNER VAULT THRONE',
      'TAP GOLD BUTTON TO PULSE OWNER AURA',
      '#120804',
      '#fde047',
    );
    auraSign.position.set(-7.6, 2.28, 1.0);
    auraSign.rotation.y = Math.PI / 2;
    this.group.add(auraSign);

    // =========================================================================
    // 2. OUTDOOR HUB PLAZA & STONE ARCHES (No Escape Gaps!)
    // =========================================================================
    this.addFloorAccent(6.6, 0.65, 6.0, 12.4, 0.005, plazaFloorMat);
    this.addFloorAccent(13.0, 5.1, 7.0, 3.4, 0.005, plazaFloorMat);
    this.addFloorAccent(2.6, 4.85, 2.3, 4.0, 0.005, plazaFloorMat);
    // Stylish Compass Star Medallion on Plaza floor
    this.addFloorAccent(6.6, 1.2, 1.9, 1.9, 0.009, trimMat);
    this.addFloorAccent(6.6, 1.2, 1.5, 1.5, 0.012, cyanGlowMat);
    this.addFloorAccent(6.6, 1.2, 1.28, 1.28, 0.015, shopFloorMat);

    // Plaza Warm Lantern Posts
    this.addLanternPost(4.15, -4.85, trimMat, warmGlowMat);
    this.addLanternPost(9.1, -4.85, trimMat, warmGlowMat);
    this.addLanternPost(4.15, 6.1, trimMat, warmGlowMat);
    this.addLanternPost(9.1, 3.1, trimMat, warmGlowMat);

    // Seals: North connector (x = 3.65, z: -3.55..-5.5) and SW connector (x = 1.5, z: 2.85..6.8)
    this.addWall(3.65, WALL_Y, -4.55, 0.28, WALL_H, 2.1, cliffMat);
    this.addWall(1.5, WALL_Y, 4.85, 0.32, WALL_H, 4.2, cliffMat);

    // Center Wayfinding Signpost
    this.addWall(6.2, 0.9, -2.5, 0.18, 1.8, 0.18, trimMat);
    const wayfinder = this.createSignMesh(
      2.2,
      0.74,
      'GORILLA HUB MAP',
      'NORTH: FOREST  |  EAST: SHOP & MOD ROOM  |  SOUTH: LAVA PVP',
      '#09101f',
      '#fbbf24',
    );
    wayfinder.position.set(6.2, 1.85, -2.38);
    this.group.add(wayfinder);

    // =========================================================================
    // 3. MASSIVE FOREST MAP — LUSH CANYON WOODS (x: -22 .. +32, z: -56 .. -5.5)
    // =========================================================================
    this.addFloorAccent(5.0, -30.75, 54.0, 50.5, 0.006, forestFloorMat);
    // Winding wooden stepping boardwalks & Forest trails
    this.addFloorAccent(6.6, -9.2, 2.2, 7.2, 0.012, plankMat);
    this.addFloorAccent(5.6, -21.5, 2.4, 17.5, 0.012, plankMat);
    this.addFloorAccent(-3.0, -17.5, 16.0, 2.0, 0.012, plankMat);
    this.addFloorAccent(14.0, -19.0, 14.0, 2.0, 0.012, plankMat);
    this.addFloorAccent(5.0, -38.5, 2.4, 14.5, 0.012, plankMat);

    // Tall 7.5m Textured Canyon Cliff Walls sealing the 54m x 50.5m Forest
    this.addWall(-22.0, WALL_Y, -30.75, 0.4, WALL_H, 50.8, cliffMat);
    this.addWall(32.0, WALL_Y, -30.75, 0.4, WALL_H, 50.8, cliffMat);
    this.addWall(5.0, WALL_Y, -56.0, 54.4, WALL_H, 0.4, cliffMat);
    // South Forest borders (West of Arch & East of Arch / North wall of Shop)
    this.addWall(-8.9, WALL_Y, -5.5, 26.2, WALL_H, 0.34, cliffMat);
    this.addWall(20.5, WALL_Y, -5.5, 23.2, WALL_H, 0.34, shopWallMat);

    // Open Forest Entrance Timber Arch (x: 3.8..9.2 at z = -5.5)
    this.addWall(4.2, 1.85, -5.5, 0.45, 3.7, 0.45, woodMat);
    this.addWall(9.0, 1.85, -5.5, 0.45, 3.7, 0.45, woodMat);
    this.addWall(6.6, 5.4, -5.5, 5.4, 4.2, 0.45, woodMat);
    this.addDecorBox(6.6, 3.36, -5.45, 5.2, 0.12, 0.52, emeraldGlowMat);

    const forestBanner = this.createSignMesh(
      3.8,
      0.76,
      'BIG FOREST CANYON  •  54M WOODS',
      'CLIMB 18 TREES, 4 TREEHOUSES & FIND $ CASH STACKS!',
      '#052e16',
      '#4ade80',
    );
    forestBanner.position.set(6.6, 3.68, -5.22);
    this.group.add(forestBanner);

    // 18 Composite Multi-Part Climbable Trees across the Big Forest
    const treePlacements: Array<[number, number, number]> = [
      // Near Entry Woods
      [2.2, -9.8, 1.05],
      [11.4, -10.0, 1.15],
      [-4.2, -10.6, 1.2],
      [17.6, -10.2, 1.1],
      // West Grove
      [-12.5, -13.5, 1.25],
      [-17.2, -21.5, 1.3],
      [-8.0, -25.8, 1.15],
      [-15.8, -33.8, 1.35],
      [-11.2, -44.2, 1.25],
      [-17.5, -49.5, 1.2],
      // Central Hollow & Deep North Woods
      [0.4, -19.5, 1.1],
      [11.2, -22.0, 1.2],
      [-2.8, -33.5, 1.28],
      [12.8, -35.8, 1.32],
      [1.2, -47.5, 1.35],
      [11.8, -48.2, 1.25],
      // East Ridge Woods
      [24.5, -14.8, 1.2],
      [26.8, -28.0, 1.35],
      [23.2, -41.5, 1.28],
    ];
    for (const [tx, tz, sc] of treePlacements) {
      this.addCompositeForestTree(tx, tz, sc, woodMat, pineMat, foliageLightMat, warmGlowMat);
    }

    // 1) Central Elder Treehouse Fort (4.5, 0, -31.5)
    this.addTreehouseDeck(4.5, -31.5, 3.6, 1.65, woodMat, plankMat, warmGlowMat);
    this.addWall(4.5, 0.42, -28.2, 1.6, 0.84, 1.3, plankMat);
    this.addWall(4.5, 0.72, -29.3, 1.6, 1.44, 1.1, plankMat);

    // 2) West Grove Lookout Deck (-11.5, 0, -22.0)
    this.addTreehouseDeck(-11.5, -22.0, 3.0, 1.55, woodMat, plankMat, warmGlowMat);
    this.addWall(-11.5, 0.4, -19.2, 1.4, 0.8, 1.2, plankMat);
    this.addWall(-11.5, 0.68, -20.2, 1.4, 1.36, 1.1, plankMat);

    // 3) East Ridge Canopy Fort (20.5, 0, -24.5)
    this.addTreehouseDeck(20.5, -24.5, 3.2, 1.72, woodMat, plankMat, warmGlowMat);
    this.addWall(20.5, 0.42, -21.5, 1.4, 0.84, 1.2, plankMat);
    this.addWall(20.5, 0.74, -22.6, 1.4, 1.48, 1.1, plankMat);

    // 4) North High Watchtower (5.0, 0, -45.5)
    this.addTreehouseDeck(5.0, -45.5, 3.8, 2.2, woodMat, plankMat, emeraldGlowMat);
    this.addWall(5.0, 0.48, -41.5, 1.5, 0.96, 1.3, plankMat);
    this.addWall(5.0, 0.92, -42.7, 1.5, 1.84, 1.2, plankMat);
    this.addWall(5.0, 1.35, -43.7, 1.5, 2.0, 0.9, plankMat);

    // Scenic Stepping Boulders & Trail Lanterns across Big Forest
    this.addWall(-4.5, 0.45, -14.5, 1.5, 0.9, 1.5, cliffMat);
    this.addWall(15.2, 0.55, -15.5, 1.6, 1.1, 1.6, cliffMat);
    this.addWall(-5.2, 0.55, -40.5, 1.7, 1.1, 1.7, cliffMat);
    this.addWall(17.2, 0.65, -36.5, 1.8, 1.3, 1.8, cliffMat);
    this.addLanternPost(6.6, -12.0, woodMat, warmGlowMat);
    this.addLanternPost(-7.5, -19.0, woodMat, warmGlowMat);
    this.addLanternPost(15.5, -20.5, woodMat, warmGlowMat);
    this.addLanternPost(6.6, -34.5, woodMat, warmGlowMat);
    this.addLanternPost(3.2, -42.0, woodMat, warmGlowMat);

    // Collectible $ Cash Pickups (Earn Money $ in Big Forest & Plaza to buy Rocks at ATM!)
    const cashSpawns: Array<[number, number, number, number]> = [
      [6.6, 0.55, -8.8, 2],
      [4.5, 2.2, -31.5, 5],
      [-11.5, 2.1, -22.0, 4],
      [20.5, 2.25, -24.5, 4],
      [5.0, 2.75, -45.5, 5],
      [-4.5, 1.3, -14.5, 2],
      [15.2, 1.5, -15.5, 2],
      [6.6, 0.55, 1.2, 2],
    ];
    for (const [cx, cy, cz, amount] of cashSpawns) {
      this.addCashPickup(cx, cy, cz, amount);
    }

    // Forest Teleporter Pad & Button Back to Monkey Room (Your Room)
    const frPadGeo = new THREE.CylinderGeometry(0.66, 0.72, 0.05, 24);
    const frPadMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.9,
      roughness: 0.22,
    });
    const frPad = new THREE.Mesh(frPadGeo, frPadMat);
    frPad.position.copy(this.forestReturnPadPos);
    this.group.add(frPad);

    const frRingGeo = new THREE.TorusGeometry(0.64, 0.045, 8, 28);
    this.forestReturnRing = new THREE.Mesh(frRingGeo, frPadMat);
    this.forestReturnRing.rotation.x = Math.PI / 2;
    this.forestReturnRing.position.set(
      this.forestReturnPadPos.x,
      this.forestReturnPadPos.y + 0.09,
      this.forestReturnPadPos.z,
    );
    this.group.add(this.forestReturnRing);
    this.sharedGeos.push(frPadGeo, frRingGeo);
    this.sharedMats.push(frPadMat);

    const frPost = new THREE.Mesh(gatePostGeo, trimMat);
    frPost.position.set(9.6, 0.575, -7.15);
    this.group.add(frPost);
    this.colliders.push({
      center: new THREE.Vector3(9.6, 0.575, -7.15),
      halfExtents: new THREE.Vector3(0.14, 0.575, 0.14),
      yaw: 0,
      slipPercentage: 0.02,
    });

    this.forestReturnBtn = new THREE.Mesh(
      gateBtnGeo,
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x0891b2,
        emissiveIntensity: 0.95,
        roughness: 0.22,
      }),
    );
    this.forestReturnBtn.position.copy(this.forestReturnBtnWorldPos);
    this.forestReturnBtn.userData.forestReturnTrigger = true;
    this.group.add(this.forestReturnBtn);
    this.sharedMats.push(this.forestReturnBtn.material);

    const frSign = this.createSignMesh(
      1.5,
      0.42,
      'MONKEY ROOM TELEPORTER',
      'TOUCH BUTTON OR STEP ON PAD',
      '#061c2e',
      '#38bdf8',
    );
    frSign.position.set(9.6, 1.42, -7.15);
    frSign.rotation.y = Math.PI;
    this.group.add(frSign);

    // =========================================================================
    // 4. GRAND EXPANDED SHOP (x: +9.6 .. +27.5, z: -5.5 .. +3.45 — 17.9m WIDE!)
    // =========================================================================
    this.addFloorAccent(18.55, -1.02, 17.9, 8.95, 0.006, shopFloorMat);

    this.addWall(27.5, WALL_Y, -1.02, 0.28, WALL_H, 9.2, shopWallMat);
    this.addWall(18.55, WALL_Y, 3.45, 18.2, WALL_H, 0.28, shopWallMat);
    this.addWall(18.55, 5.4, -1.02, 18.2, 0.24, 9.2, ceilingMat);

    // Twin Shop Ceiling Skylight Glow Rings & Luxury Molding
    for (const ringX of [14.5, 22.8]) {
      this.addDecorBox(ringX, 5.24, -1.02, 5.2, 0.08, 4.4, warmGlowMat);
      this.addDecorBox(ringX, 5.22, -1.02, 4.8, 0.1, 4.0, ceilingMat);
    }
    this.addDecorBox(18.55, 0.16, 3.28, 17.4, 0.26, 0.08, goldTrimMat);

    // Shop Entrance Pillars & Marquee facing Plaza (-X)
    this.addWall(9.6, WALL_Y, -4.45, 0.36, WALL_H, 1.9, trimMat);
    this.addWall(9.6, WALL_Y, 2.45, 0.36, WALL_H, 1.9, trimMat);
    this.addWall(9.6, 5.15, -1.0, 0.36, 4.7, 5.2, trimMat);
    this.addDecorBox(9.6, 1.38, -3.52, 0.48, 2.75, 0.2, goldTrimMat);
    this.addDecorBox(9.6, 1.38, 1.52, 0.48, 2.75, 0.2, goldTrimMat);
    this.addDecorBox(9.6, 2.76, -1.0, 0.48, 0.12, 5.2, warmGlowMat);

    const shopBanner = this.createSignMesh(
      4.4,
      0.56,
      'GRAND COSMETIC EMPORIUM',
      'MIRROR LOUNGE  |  COSMETICS  |  GOLD BUNDLE  |  MONEY-TO-ROCKS ATM',
      '#14102e',
      '#facc15',
    );
    shopBanner.position.set(9.38, 3.04, -1.0);
    shopBanner.rotation.y = -Math.PI / 2;
    this.group.add(shopBanner);

    // Crisp HD Shop Vanity Mirror (1024x1024 ON / 512x512 Smooth Mode)
    this.shopMirrorReflector = new Reflector(
      new THREE.PlaneGeometry(2.7, 2.15),
      {
        clipBias: 0.003,
        textureWidth: 1024,
        textureHeight: 1024,
        multisample: 0,
        color: 0xdbe4ef,
      },
    );
    const shopMirTex = this.shopMirrorReflector.getRenderTarget().texture;
    shopMirTex.generateMipmaps = false;
    shopMirTex.minFilter = THREE.LinearFilter;
    shopMirTex.magFilter = THREE.LinearFilter;
    this.shopMirrorReflector.position.copy(SHOP_MIRROR_POS);
    const baseShopMirrorRender = this.shopMirrorReflector.onBeforeRender;
    this.shopMirrorReflector.onBeforeRender = (
      renderer,
      scene,
      camera,
      geometry,
      material,
      group,
    ) => {
      if (this.mirrorMode === 'OFF') {
        return;
      }
      const maxDistSq =
        this.mirrorMode === 'ECO' ? 56.0 : SHOP_MIRROR_MAX_DIST_SQ;
      if (getPlayerHeadPos().distanceToSquared(SHOP_MIRROR_POS) > maxDistSq) {
        return;
      }
      onBeforeMirrorRender();
      baseShopMirrorRender.call(
        this.shopMirrorReflector,
        renderer,
        scene,
        camera,
        geometry,
        material,
        group,
      );
      onAfterMirrorRender();
    };
    this.group.add(this.shopMirrorReflector);

    const shopMirrorFrame = new THREE.Mesh(
      new THREE.BoxGeometry(2.92, 2.34, 0.06),
      goldTrimMat,
    );
    shopMirrorFrame.position.set(19.6, 1.15, -5.27);
    this.group.add(shopMirrorFrame);
    this.sharedGeos.push(shopMirrorFrame.geometry);
    this.addDecorBox(18.02, 1.16, -5.21, 0.1, 1.95, 0.08, warmGlowMat);
    this.addDecorBox(21.18, 1.16, -5.21, 0.1, 1.95, 0.08, warmGlowMat);
    this.addWall(19.6, 1.15, -5.28, 2.86, 2.32, 0.07, trimMat, false);

    // =========================================================================
    // 5. HUGE LAVA PVP ARENA (x: +1.5 .. +16.5, z: +6.8 .. +28.5)
    // =========================================================================
    this.addWall(4.35, WALL_Y, 6.8, 5.7, WALL_H, 0.3, pvpWallMat);
    this.addWall(13.65, WALL_Y, 6.8, 5.7, WALL_H, 0.3, pvpWallMat);
    this.addWall(9.0, WALL_Y, 28.5, 15.3, WALL_H, 0.34, pvpWallMat);
    this.addWall(1.5, WALL_Y, 17.65, 0.34, WALL_H, 21.9, pvpWallMat);
    this.addWall(16.5, WALL_Y, 17.65, 0.34, WALL_H, 21.9, pvpWallMat);
    this.addWall(9.0, 5.1, 6.8, 3.8, 4.8, 0.34, trimMat);

    // Gate Frame Trim
    this.addDecorBox(7.12, 1.35, 6.8, 0.24, 2.7, 0.44, magmaRockMat);
    this.addDecorBox(10.88, 1.35, 6.8, 0.24, 2.7, 0.44, magmaRockMat);

    const barrierGeo = new THREE.BoxGeometry(3.6, 2.7, 0.14);
    const barrierMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
    });
    this.pvpBarrierMesh = new THREE.Mesh(barrierGeo, barrierMat);
    this.pvpBarrierMesh.position.set(9.0, 1.35, 6.8);
    this.group.add(this.pvpBarrierMesh);
    this.sharedGeos.push(barrierGeo);
    this.sharedMats.push(barrierMat);

    this.pvpBarrierCollider = {
      center: new THREE.Vector3(9.0, 1.35, 6.8),
      halfExtents: new THREE.Vector3(1.8, 1.35, 0.14),
      yaw: 0,
      slipPercentage: 0.02,
    };
    this.colliders.push(this.pvpBarrierCollider);

    const pvpBanner = this.createSignMesh(
      3.7,
      0.62,
      'LAVA PVP ARENA  —  MEGA',
      'PRESS BUTTON OR STEP ON TELEPORT PAD TO ENTER + FLAME HAMMER',
      '#3a0808',
      '#fb923c',
    );
    pvpBanner.position.set(9.0, 2.98, 6.58);
    pvpBanner.rotation.y = Math.PI;
    this.group.add(pvpBanner);

    // Outer & Inner Gate Toggle Buttons
    const outerPost = new THREE.Mesh(gatePostGeo, trimMat);
    outerPost.position.set(6.6, 0.575, 6.45);
    this.group.add(outerPost);
    this.outerGateBtn = new THREE.Mesh(
      gateBtnGeo,
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xea580c,
        emissiveIntensity: 0.85,
        roughness: 0.25,
      }),
    );
    this.outerGateBtn.position.copy(this.outerGateWorldPos);
    this.outerGateBtn.userData.pvpGateTrigger = true;
    this.group.add(this.outerGateBtn);
    this.sharedMats.push(this.outerGateBtn.material);

    const outerLbl = this.createSignMesh(
      0.92,
      0.28,
      'TELEPORT TO PVP',
      '+ FLAME HAMMER',
      '#3a0f05',
      '#fb923c',
    );
    outerLbl.position.set(6.6, 1.32, 6.45);
    outerLbl.rotation.y = Math.PI;
    this.group.add(outerLbl);

    const innerPost = new THREE.Mesh(gatePostGeo, trimMat);
    innerPost.position.set(6.6, 0.575, 7.35);
    this.group.add(innerPost);
    this.innerGateBtn = new THREE.Mesh(
      gateBtnGeo,
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.85,
        roughness: 0.25,
      }),
    );
    this.innerGateBtn.position.copy(this.innerGateWorldPos);
    this.innerGateBtn.userData.pvpInnerTrigger = true;
    this.group.add(this.innerGateBtn);
    this.sharedMats.push(this.innerGateBtn.material);

    const innerLbl = this.createSignMesh(
      0.92,
      0.28,
      'TELEPORT TO PLAZA',
      'UNEQUIP HAMMER',
      '#082f49',
      '#38bdf8',
    );
    innerLbl.position.set(6.6, 1.32, 7.35);
    this.group.add(innerLbl);

    // Molten Scrolling Lava Sea
    this.lavaTex = this.createLavaTexture();
    this.lavaTex.repeat.set(4.8, 6.2);
    const lavaMat = new THREE.MeshBasicMaterial({ map: this.lavaTex });
    this.sharedMats.push(lavaMat);
    this.addFloorAccent(9.0, 17.65, 14.8, 21.5, 0.04, lavaMat);

    // Volcanic Basalt Corner Spires (visual height framing the huge lava arena)
    this.addDecorBox(2.4, 2.4, 27.6, 1.1, 4.8, 1.1, obsidianDeckMat);
    this.addDecorBox(15.6, 2.4, 27.6, 1.1, 4.8, 1.1, obsidianDeckMat);
    this.addDecorBox(2.4, 4.85, 27.6, 0.7, 0.3, 0.7, magmaRockMat);
    this.addDecorBox(15.6, 4.85, 27.6, 0.7, 0.3, 0.7, magmaRockMat);

    const addPvpDeck = (
      x: number,
      z: number,
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
    ) => {
      this.addWall(x, h * 0.5, z, w, h, d, mat);
      // Glowing magma rim trim around top edge of platform
      this.addDecorBox(x, h - 0.04, z, w + 0.08, 0.07, d + 0.08, magmaRockMat);
      this.pvpSafeRects.push({
        minX: x - w * 0.5 - 0.32,
        maxX: x + w * 0.5 + 0.32,
        minZ: z - d * 0.5 - 0.32,
        maxZ: z + d * 0.5 + 0.32,
      });
    };

    addPvpDeck(9.0, 8.2, 7.2, 0.56, 2.8, obsidianDeckMat);
    addPvpDeck(9.0, 11.4, 2.4, 0.6, 3.8, obsidianDeckMat);
    addPvpDeck(9.0, 17.6, 6.2, 0.94, 5.2, magmaRockMat);
    addPvpDeck(4.4, 17.6, 3.0, 0.8, 3.6, obsidianDeckMat);
    addPvpDeck(13.6, 17.6, 3.0, 0.8, 3.6, obsidianDeckMat);
    addPvpDeck(5.2, 14.0, 2.2, 0.7, 2.2, obsidianDeckMat);
    addPvpDeck(12.8, 14.0, 2.2, 0.7, 2.2, obsidianDeckMat);
    addPvpDeck(5.2, 21.2, 2.2, 0.7, 2.2, obsidianDeckMat);
    addPvpDeck(12.8, 21.2, 2.2, 0.7, 2.2, obsidianDeckMat);
    addPvpDeck(9.0, 24.4, 5.6, 0.78, 3.8, obsidianDeckMat);
    addPvpDeck(9.0, 21.4, 2.3, 0.78, 3.0, obsidianDeckMat);
    addPvpDeck(4.2, 11.8, 2.3, 0.64, 2.3, obsidianDeckMat);
    addPvpDeck(13.8, 11.8, 2.3, 0.64, 2.3, obsidianDeckMat);
    addPvpDeck(4.2, 23.8, 2.4, 0.68, 2.4, obsidianDeckMat);
    addPvpDeck(13.8, 23.8, 2.4, 0.68, 2.4, obsidianDeckMat);

    // ENTRY TELEPORT PAD in South Plaza outside PvP Gate
    const entryDiscGeo = new THREE.CylinderGeometry(0.68, 0.74, 0.05, 24);
    const entryDiscMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.95,
      roughness: 0.2,
    });
    const entryDisc = new THREE.Mesh(entryDiscGeo, entryDiscMat);
    entryDisc.position.copy(this.pvpEntryPortalPos);
    this.group.add(entryDisc);

    const entryRingGeo = new THREE.TorusGeometry(0.66, 0.045, 8, 28);
    const entryRingMat = new THREE.MeshBasicMaterial({ color: 0xfdba74 });
    this.pvpEntryRing = new THREE.Mesh(entryRingGeo, entryRingMat);
    this.pvpEntryRing.rotation.x = Math.PI * 0.5;
    this.pvpEntryRing.position.set(
      this.pvpEntryPortalPos.x,
      this.pvpEntryPortalPos.y + 0.08,
      this.pvpEntryPortalPos.z,
    );
    this.group.add(this.pvpEntryRing);
    this.sharedGeos.push(entryDiscGeo, entryRingGeo);
    this.sharedMats.push(entryDiscMat, entryRingMat);

    const entryPadSign = this.createSignMesh(
      1.45,
      0.36,
      'ENTER PVP TELEPORT PAD',
      'STEP ON PAD -> TELEPORT + HAMMER',
      '#3a0f05',
      '#fb923c',
    );
    entryPadSign.position.set(11.1, 1.28, 6.25);
    entryPadSign.rotation.y = Math.PI;
    this.group.add(entryPadSign);

    // EXIT TELEPORT PAD inside PvP Entry Deck
    const padDiscGeo = new THREE.CylinderGeometry(0.68, 0.74, 0.05, 24);
    const padDiscMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 0.95,
      roughness: 0.2,
    });
    const padDisc = new THREE.Mesh(padDiscGeo, padDiscMat);
    padDisc.position.copy(this.pvpExitPortalPos);
    this.group.add(padDisc);

    const ringGeo = new THREE.TorusGeometry(0.66, 0.045, 8, 28);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
    this.pvpExitRing = new THREE.Mesh(ringGeo, ringMat);
    this.pvpExitRing.rotation.x = Math.PI * 0.5;
    this.pvpExitRing.position.set(
      this.pvpExitPortalPos.x,
      this.pvpExitPortalPos.y + 0.08,
      this.pvpExitPortalPos.z,
    );
    this.group.add(this.pvpExitRing);
    this.sharedGeos.push(padDiscGeo, ringGeo);
    this.sharedMats.push(padDiscMat, ringMat);

    const exitPadSign = this.createSignMesh(
      1.6,
      0.38,
      'EXIT TELEPORT PAD',
      'STEP ON PAD -> RETURN TO PLAZA',
      '#083344',
      '#67e8f9',
    );
    exitPadSign.position.set(9.0, 1.55, 7.35);
    this.group.add(exitPadSign);

    // =========================================================================
    // 6. LOCKED MOD ROOM (x: +16.5..+24.8, z: +3.45..+17.5)
    // =========================================================================
    this.addFloorAccent(20.65, 10.48, 8.3, 14.05, 0.006, modFloorMat);

    this.addWall(21.2, WALL_Y, 3.45, 7.4, WALL_H, 0.28, modWallMat);
    this.addWall(24.8, WALL_Y, 10.48, 0.28, WALL_H, 14.2, modWallMat);
    this.addWall(20.65, WALL_Y, 17.5, 8.5, WALL_H, 0.28, modWallMat);
    this.addWall(20.65, 4.9, 10.48, 8.5, 0.24, 14.2, ceilingMat);
    this.addDecorBox(20.65, 4.74, 10.48, 0.24, 0.08, 12.2, emeraldGlowMat);

    this.addWall(16.5, WALL_Y, 12.1, 0.28, WALL_H, 11.1, modWallMat);
    this.addWall(16.5, 5.1, 5.1, 0.32, 4.8, 3.2, trimMat);
    this.addDecorBox(16.5, 1.35, 3.55, 0.42, 2.7, 0.18, emeraldGlowMat);
    this.addDecorBox(16.5, 1.35, 6.65, 0.42, 2.7, 0.18, emeraldGlowMat);

    const modDoorGeo = new THREE.BoxGeometry(0.14, 2.7, 3.0);
    const modDoorMat = new THREE.MeshBasicMaterial({
      color: 0x22ff66,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
    });
    this.modDoorMesh = new THREE.Mesh(modDoorGeo, modDoorMat);
    this.modDoorMesh.position.set(16.5, 1.35, 5.1);
    this.group.add(this.modDoorMesh);
    this.sharedGeos.push(modDoorGeo);
    this.sharedMats.push(modDoorMat);

    this.modDoorCollider = {
      center: new THREE.Vector3(16.5, 1.35, 5.1),
      halfExtents: new THREE.Vector3(0.16, 1.35, 1.5),
      yaw: 0,
      slipPercentage: 0.02,
    };
    this.colliders.push(this.modDoorCollider);

    const modPost = new THREE.Mesh(gatePostGeo, trimMat);
    modPost.position.set(16.12, 0.575, 6.45);
    this.group.add(modPost);
    this.modDoorBtn = new THREE.Mesh(
      gateBtnGeo,
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xb91c1c,
        emissiveIntensity: 0.8,
        roughness: 0.25,
      }),
    );
    this.modDoorBtn.position.copy(this.modDoorBtnWorldPos);
    this.group.add(this.modDoorBtn);
    this.sharedMats.push(this.modDoorBtn.material);

    const keypadSign = this.createSignMesh(
      1.05,
      0.3,
      'MOD ACCESS',
      'CHECK ID ON COMPUTER',
      '#02180b',
      '#22ff66',
    );
    keypadSign.position.set(16.12, 1.32, 6.45);
    keypadSign.rotation.y = -Math.PI / 2;
    this.group.add(keypadSign);

    const modBanner = this.createSignMesh(
      3.1,
      0.56,
      'MOD ROOM  •  OWNER ONLY',
      'SEND YOUR COMPUTER ID TO THE OWNER FOR MOD',
      '#02180b',
      '#22ff66',
    );
    modBanner.position.set(16.32, 2.95, 5.1);
    modBanner.rotation.y = -Math.PI / 2;
    this.group.add(modBanner);
  }

  private addDecorBox(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
  ): void {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.sharedGeos.push(geo);
  }

  private addLanternPost(
    x: number,
    z: number,
    postMat: THREE.Material,
    glowMat: THREE.Material,
  ): void {
    const postGeo = new THREE.CylinderGeometry(0.06, 0.08, 2.15, 8);
    const capGeo = new THREE.BoxGeometry(0.24, 0.06, 0.24);
    const bulbGeo = new THREE.BoxGeometry(0.16, 0.22, 0.16);
    this.sharedGeos.push(postGeo, capGeo, bulbGeo);

    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(x, 1.075, z);
    const bulb = new THREE.Mesh(bulbGeo, glowMat);
    bulb.position.set(x, 2.24, z);
    const cap = new THREE.Mesh(capGeo, postMat);
    cap.position.set(x, 2.38, z);
    this.group.add(post, bulb, cap);
  }

  private addTreehouseDeck(
    x: number,
    z: number,
    size: number,
    deckY: number,
    woodMat: THREE.Material,
    plankMat: THREE.Material,
    glowMat: THREE.Material,
  ): void {
    this.addWall(x, deckY * 0.5, z, size * 0.65, deckY, size * 0.65, woodMat);
    this.addWall(x, deckY + 0.09, z, size, 0.18, size, plankMat);
    const half = size * 0.46;
    this.addDecorBox(x, deckY + 0.24, z - half, size - 0.1, 0.14, 0.14, woodMat);
    this.addDecorBox(x, deckY + 0.24, z + half, size - 0.1, 0.14, 0.14, woodMat);
    this.addLanternPost(x + half - 0.2, z - half + 0.2, woodMat, glowMat);
  }

  private addCashPickup(x: number, y: number, z: number, amount: number): void {
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const billMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x15803d,
      emissiveIntensity: 0.75,
      roughness: 0.3,
      metalness: 0.2,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.25,
      metalness: 0.8,
    });
    const billGeo = new THREE.BoxGeometry(0.32, 0.09, 0.17);
    const bandGeo = new THREE.BoxGeometry(0.08, 0.1, 0.18);
    this.sharedGeos.push(billGeo, bandGeo);
    this.sharedMats.push(billMat, bandMat);

    const stack = new THREE.Mesh(billGeo, billMat);
    const strap = new THREE.Mesh(bandGeo, bandMat);
    g.add(stack, strap);
    this.group.add(g);

    this.cashPickups.push({
      mesh: g,
      pos: new THREE.Vector3(x, y, z),
      amount,
      cooldown: 0,
      baseY: y,
    });
  }

  private addCompositeForestTree(
    x: number,
    z: number,
    scale: number,
    woodMat: THREE.Material,
    pineMat: THREE.Material,
    foliageLightMat: THREE.Material,
    glowMat: THREE.Material,
  ): void {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);

    const rootGeo = new THREE.CylinderGeometry(0.32 * scale, 0.56 * scale, 0.6 * scale, 9);
    const trunkGeo = new THREE.CylinderGeometry(0.25 * scale, 0.35 * scale, 3.6 * scale, 10);
    const branchGeo = new THREE.BoxGeometry(1.45 * scale, 0.24 * scale, 0.28 * scale);
    const clusterGeo1 = new THREE.DodecahedronGeometry(1.38 * scale, 1);
    const clusterGeo2 = new THREE.DodecahedronGeometry(1.08 * scale, 1);
    const clusterGeo3 = new THREE.DodecahedronGeometry(0.84 * scale, 1);
    const berryGeo = new THREE.SphereGeometry(0.09 * scale, 8, 6);
    this.sharedGeos.push(
      rootGeo,
      trunkGeo,
      branchGeo,
      clusterGeo1,
      clusterGeo2,
      clusterGeo3,
      berryGeo,
    );

    const root = new THREE.Mesh(rootGeo, woodMat);
    root.position.y = 0.3 * scale;
    tree.add(root);

    const trunk = new THREE.Mesh(trunkGeo, woodMat);
    trunk.position.y = 1.8 * scale;
    tree.add(trunk);

    this.colliders.push(
      {
        center: new THREE.Vector3(x, 0.3 * scale, z),
        halfExtents: new THREE.Vector3(0.46 * scale, 0.3 * scale, 0.46 * scale),
        yaw: 0,
        slipPercentage: 0.03,
      },
      {
        center: new THREE.Vector3(x, 1.8 * scale, z),
        halfExtents: new THREE.Vector3(0.32 * scale, 1.8 * scale, 0.32 * scale),
        yaw: 0,
        slipPercentage: 0.03,
      },
    );

    // Two solid climbable horizontal wooden limbs + firefly lantern under first limb
    for (let b = 0; b < 2; b++) {
      const ang = b === 0 ? 0.5 : 3.6;
      const dist = 0.72 * scale;
      const by = (1.65 + b * 0.65) * scale;
      const bx = Math.cos(ang) * dist;
      const bz = Math.sin(ang) * dist;

      const branch = new THREE.Mesh(branchGeo, woodMat);
      branch.position.set(bx, by, bz);
      branch.rotation.y = -ang;
      tree.add(branch);

      if (b === 0) {
        const firefly = new THREE.Mesh(berryGeo, glowMat);
        firefly.position.set(bx * 1.35, by - 0.18 * scale, bz * 1.35);
        tree.add(firefly);
      }

      this.colliders.push({
        center: new THREE.Vector3(x + bx, by, z + bz),
        halfExtents: new THREE.Vector3(0.72 * scale, 0.14 * scale, 0.16 * scale),
        yaw: -ang,
        slipPercentage: 0.02,
      });
    }

    // Lush layered foliage puffs above climb height
    const c1 = new THREE.Mesh(clusterGeo1, pineMat);
    c1.position.set(0, 3.85 * scale, 0);
    c1.scale.set(1.15, 0.72, 1.15);
    const c2 = new THREE.Mesh(clusterGeo2, foliageLightMat);
    c2.position.set(0.45 * scale, 4.45 * scale, -0.35 * scale);
    c2.scale.set(1.05, 0.78, 1.05);
    const c3 = new THREE.Mesh(clusterGeo3, pineMat);
    c3.position.set(-0.4 * scale, 4.95 * scale, 0.25 * scale);
    c3.scale.set(1.0, 0.85, 1.0);
    tree.add(c1, c2, c3);

    this.group.add(tree);
  }

  private addFloorAccent(
    x: number,
    z: number,
    w: number,
    d: number,
    y: number,
    mat: THREE.Material,
  ): void {
    const geo = new THREE.PlaneGeometry(w, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.sharedGeos.push(geo);
  }

  private addWall(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    material: THREE.Material,
    createMesh = true,
  ): void {
    if (createMesh) {
      const geo = new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geo, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.sharedGeos.push(geo);
    }

    this.colliders.push({
      center: new THREE.Vector3(x, y, z),
      halfExtents: new THREE.Vector3(w * 0.5, h * 0.5, d * 0.5),
      yaw: 0,
      slipPercentage: 0.03,
    });
  }

  private createLavaTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#9a1b04';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 65; i++) {
        const cx = (i * 79) % 512;
        const cy = (i * 137) % 512;
        const r = 30 + (i % 5) * 18;
        const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
        grad.addColorStop(0, '#fef08a');
        grad.addColorStop(0.35, '#f97316');
        grad.addColorStop(0.75, '#dc2626');
        grad.addColorStop(1, 'rgba(154, 27, 4, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 512, 512);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    this.textures.push(tex);
    return tex;
  }

  private createSignMesh(
    width: number,
    height: number,
    title: string,
    subtitle: string,
    bg: string,
    accent: string,
  ): THREE.Mesh {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 224;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const bgGrad = ctx.createLinearGradient(0, 0, 0, 224);
      bgGrad.addColorStop(0, bg);
      bgGrad.addColorStop(1, '#050811');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, 1024, 224);

      ctx.strokeStyle = accent;
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, 1014, 214);
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 2;
      ctx.strokeRect(18, 18, 988, 188);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 54px system-ui, sans-serif';
      ctx.fillText(title, 512, 100);
      ctx.fillStyle = accent;
      ctx.font = 'bold 26px monospace';
      ctx.fillText(subtitle, 512, 168);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(tex);

    const geo = new THREE.PlaneGeometry(width, height);
    const mat = new THREE.MeshBasicMaterial({ map: tex });
    this.sharedGeos.push(geo);
    this.sharedMats.push(mat);
    return new THREE.Mesh(geo, mat);
  }

  public setModRoomUnlocked(unlocked: boolean): void {
    this.modRoomUnlocked = unlocked;
    this.modDoorMesh.visible = !unlocked;
    if (unlocked) {
      this.modDoorCollider.center.set(16.5, -20, 5.1);
      this.modDoorCollider.halfExtents.set(0.01, 0.01, 0.01);
      this.modDoorBtn.material.color.setHex(0x22c55e);
      this.modDoorBtn.material.emissive.setHex(0x16a34a);
    } else {
      this.modDoorCollider.center.set(16.5, 1.35, 5.1);
      this.modDoorCollider.halfExtents.set(0.16, 1.35, 1.5);
      this.modDoorBtn.material.color.setHex(0xef4444);
      this.modDoorBtn.material.emissive.setHex(0xb91c1c);
    }
  }

  public isModRoomUnlocked(): boolean {
    return this.modRoomUnlocked;
  }

  public setOwnerUnlocked(unlocked: boolean): void {
    this.ownerUnlocked = unlocked;
    this.ownerVentOpen = unlocked;
    this.syncOwnerVentDoor();
  }

  public toggleOwnerVent(): boolean {
    if (!this.ownerUnlocked) {
      this.ownerVentOpen = false;
      this.syncOwnerVentDoor();
      return false;
    }
    this.ownerVentOpen = !this.ownerVentOpen;
    this.syncOwnerVentDoor();
    return true;
  }

  private syncOwnerVentDoor(): void {
    const open = this.ownerUnlocked && this.ownerVentOpen;
    this.ownerVentDoorMesh.visible = !open;
    if (open) {
      this.ownerVentCollider.center.set(-3.65, -20, 1.45);
      this.ownerVentCollider.halfExtents.set(0.01, 0.01, 0.01);
      this.ownerVentBtn.material.color.setHex(0xfacc15);
      this.ownerVentBtn.material.emissive.setHex(0xd97706);
    } else {
      this.ownerVentCollider.center.set(-3.65, 0.96, 1.45);
      this.ownerVentCollider.halfExtents.set(0.18, 0.96, 0.8);
      this.ownerVentBtn.material.color.setHex(0xef4444);
      this.ownerVentBtn.material.emissive.setHex(0xb91c1c);
    }
  }

  public isOwnerUnlocked(): boolean {
    return this.ownerUnlocked;
  }

  public openPvpBarrier(): void {
    this.pvpBarrierOpenTimer = 8.0;
  }

  public isPvpBarrierOpen(): boolean {
    return this.pvpBarrierOpenTimer > 0;
  }

  public update(
    dt: number,
    elapsedSec: number,
    leftHand: { active: boolean; worldPos: THREE.Vector3 },
    rightHand: { active: boolean; worldPos: THREE.Vector3 },
    onGatePressed: (side: 'left' | 'right', fromOutside: boolean) => void,
    onModDoorPressed?: (side: 'left' | 'right') => void,
    onOwnerVentPressed?: (side: 'left' | 'right') => void,
    onOwnerAuraPressed?: (side: 'left' | 'right') => void,
    onForestReturnPressed?: (side: 'left' | 'right') => void,
  ): void {
    this.lavaTex.offset.x = (elapsedSec * 0.04) % 1;
    this.lavaTex.offset.y = (elapsedSec * 0.025) % 1;
    this.pvpEntryRing.position.y =
      this.pvpEntryPortalPos.y + 0.09 + Math.sin(elapsedSec * 3.5 + 1.2) * 0.03;
    this.pvpEntryRing.rotation.z += dt * 0.8;
    this.pvpExitRing.position.y =
      this.pvpExitPortalPos.y + 0.09 + Math.sin(elapsedSec * 3.5) * 0.03;
    this.pvpExitRing.rotation.z -= dt * 0.8;
    this.forestReturnRing.position.y =
      this.forestReturnPadPos.y + 0.09 + Math.sin(elapsedSec * 3.8 + 0.6) * 0.03;
    this.forestReturnRing.rotation.z += dt * 1.1;

    this.ownerCoreCrystal.rotation.y += dt * 1.4;
    this.ownerCoreCrystal.position.y = 1.32 + Math.sin(elapsedSec * 2.4) * 0.07;
    this.ownerCoreRing.rotation.x += dt * 1.1;
    this.ownerCoreRing.rotation.z -= dt * 0.9;

    if (this.pvpBarrierOpenTimer > 0) {
      this.pvpBarrierOpenTimer = Math.max(0, this.pvpBarrierOpenTimer - dt);
    }

    const open = this.pvpBarrierOpenTimer > 0;
    this.pvpBarrierMesh.visible = !open;
    if (open) {
      this.pvpBarrierCollider.center.set(9.0, -20, 6.8);
      this.pvpBarrierCollider.halfExtents.set(0.01, 0.01, 0.01);
      this.outerGateBtn.material.color.setHex(0x22c55e);
      this.outerGateBtn.material.emissive.setHex(0x16a34a);
    } else {
      this.pvpBarrierCollider.center.set(9.0, 1.35, 6.8);
      this.pvpBarrierCollider.halfExtents.set(1.8, 1.35, 0.14);
      this.outerGateBtn.material.color.setHex(0xf97316);
      this.outerGateBtn.material.emissive.setHex(0xea580c);
    }

    const checkHand = (
      side: 'left' | 'right',
      hand: { active: boolean; worldPos: THREE.Vector3 },
    ) => {
      if (!hand.active) {
        this.gateHandCooldown[side] = false;
        this.forestReturnCooldown[side] = false;
        this.modDoorCooldown[side] = false;
        this.ownerVentCooldown[side] = false;
        this.ownerAuraCooldown[side] = false;
        return;
      }
      const dOuter = hand.worldPos.distanceTo(this.outerGateWorldPos);
      const dInner = hand.worldPos.distanceTo(this.innerGateWorldPos);
      if (dOuter <= GATE_TOUCH_RADIUS) {
        if (!this.gateHandCooldown[side]) {
          this.gateHandCooldown[side] = true;
          this.openPvpBarrier();
          onGatePressed(side, true);
        }
      } else if (dInner <= GATE_TOUCH_RADIUS) {
        if (!this.gateHandCooldown[side]) {
          this.gateHandCooldown[side] = true;
          this.openPvpBarrier();
          onGatePressed(side, false);
        }
      } else if (
        dOuter > GATE_TOUCH_RADIUS + 0.08 &&
        dInner > GATE_TOUCH_RADIUS + 0.08
      ) {
        this.gateHandCooldown[side] = false;
      }

      const dMod = hand.worldPos.distanceTo(this.modDoorBtnWorldPos);
      if (dMod <= GATE_TOUCH_RADIUS) {
        if (!this.modDoorCooldown[side]) {
          this.modDoorCooldown[side] = true;
          onModDoorPressed?.(side);
        }
      } else if (dMod > GATE_TOUCH_RADIUS + 0.08) {
        this.modDoorCooldown[side] = false;
      }

      const dVent = hand.worldPos.distanceTo(this.ownerVentBtnWorldPos);
      if (dVent <= GATE_TOUCH_RADIUS) {
        if (!this.ownerVentCooldown[side]) {
          this.ownerVentCooldown[side] = true;
          onOwnerVentPressed?.(side);
        }
      } else if (dVent > GATE_TOUCH_RADIUS + 0.08) {
        this.ownerVentCooldown[side] = false;
      }

      const dAura = hand.worldPos.distanceTo(this.ownerAuraBtnWorldPos);
      if (dAura <= GATE_TOUCH_RADIUS) {
        if (!this.ownerAuraCooldown[side]) {
          this.ownerAuraCooldown[side] = true;
          onOwnerAuraPressed?.(side);
        }
      } else if (dAura > GATE_TOUCH_RADIUS + 0.08) {
        this.ownerAuraCooldown[side] = false;
      }

      const dForestRet = hand.worldPos.distanceTo(this.forestReturnBtnWorldPos);
      if (dForestRet <= GATE_TOUCH_RADIUS) {
        if (!this.forestReturnCooldown[side]) {
          this.forestReturnCooldown[side] = true;
          onForestReturnPressed?.(side);
        }
      } else if (dForestRet > GATE_TOUCH_RADIUS + 0.08) {
        this.forestReturnCooldown[side] = false;
      }
    };

    checkHand('left', leftHand);
    checkHand('right', rightHand);
  }

  public raycastGateHit(origin: THREE.Vector3, dir: THREE.Vector3): 'outer' | 'inner' | null {
    this._raycaster.set(origin, dir);
    const hits = this._raycaster.intersectObjects(
      [this.outerGateBtn, this.innerGateBtn],
      false,
    );
    if (hits.length > 0 && hits[0].distance < 12.0) {
      const isOuter = hits[0].object === this.outerGateBtn;
      this.openPvpBarrier();
      return isOuter ? 'outer' : 'inner';
    }
    return null;
  }

  public raycastModDoorHit(origin: THREE.Vector3, dir: THREE.Vector3): boolean {
    this._raycaster.set(origin, dir);
    const hits = this._raycaster.intersectObject(this.modDoorBtn, false);
    return hits.length > 0 && hits[0].distance < 12.0;
  }

  public raycastOwnerVentHit(origin: THREE.Vector3, dir: THREE.Vector3): 'vent' | 'aura' | null {
    this._raycaster.set(origin, dir);
    const hits = this._raycaster.intersectObjects(
      [this.ownerVentBtn, this.ownerAuraBtn],
      false,
    );
    if (hits.length > 0 && hits[0].distance < 12.0) {
      return hits[0].object === this.ownerAuraBtn ? 'aura' : 'vent';
    }
    return null;
  }

  public raycastForestReturnHit(origin: THREE.Vector3, dir: THREE.Vector3): boolean {
    this._raycaster.set(origin, dir);
    const hits = this._raycaster.intersectObject(this.forestReturnBtn, false);
    return hits.length > 0 && hits[0].distance < 12.0;
  }

  public isPointInForestReturnPad(x: number, y: number, z: number): boolean {
    if (y > 1.35) return false;
    const dx = x - this.forestReturnPadPos.x;
    const dz = z - this.forestReturnPadPos.z;
    return dx * dx + dz * dz <= 0.72 * 0.72;
  }

  public isPointInPvpEntryPortal(x: number, y: number, z: number): boolean {
    if (y > 1.35) return false;
    const dx = x - this.pvpEntryPortalPos.x;
    const dz = z - this.pvpEntryPortalPos.z;
    return dx * dx + dz * dz <= 0.85 * 0.85;
  }

  public isPointInPvpExitPortal(x: number, y: number, z: number): boolean {
    if (y > 1.65) return false;
    const dx = x - this.pvpExitPortalPos.x;
    const dz = z - this.pvpExitPortalPos.z;
    return dx * dx + dz * dz <= 0.85 * 0.85;
  }

  public isPointInExposedLava(x: number, y: number, z: number): boolean {
    if (x < 1.6 || x > 16.4 || z < 6.95 || z > 28.4) return false;
    if (y > 0.72) return false;
    for (const r of this.pvpSafeRects) {
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
        return false;
      }
    }
    return true;
  }

  public getColliders(): OrientedCollider[] {
    return this.colliders;
  }

  public getZoneAt(x: number, z: number): WorldZoneName {
    if (x < -3.65 && z >= -1.8 && z <= 3.7) {
      return 'OWNER VAULT';
    }
    if (x <= 3.7 && x >= -3.8 && z >= -3.7 && z <= 3.0) {
      return 'YOUR ROOM';
    }
    if (z <= -5.55) {
      return 'FOREST';
    }
    if (x >= 9.5 && x <= 27.6 && z >= -5.55 && z <= 3.55) {
      return 'THE SHOP';
    }
    if (x >= 16.5 && z >= 3.45) {
      return 'MOD ROOM';
    }
    if (x >= 1.5 && x <= 16.5 && z >= 6.8) {
      return 'PVP ARENA';
    }
    return 'PLAZA';
  }

  public updateCashPickups(
    dt: number,
    elapsedSec: number,
    headPos: THREE.Vector3,
    leftPos: THREE.Vector3,
    rightPos: THREE.Vector3,
    onCollect: (amount: number) => void,
  ): void {
    for (const item of this.cashPickups) {
      if (item.cooldown > 0) {
        item.cooldown = Math.max(0, item.cooldown - dt);
        item.mesh.visible = item.cooldown === 0;
        continue;
      }
      item.mesh.rotation.y += dt * 1.9;
      item.mesh.position.y = item.baseY + Math.sin(elapsedSec * 2.8 + item.pos.x) * 0.08;
      const distSq = Math.min(
        headPos.distanceToSquared(item.pos),
        leftPos.distanceToSquared(item.pos),
        rightPos.distanceToSquared(item.pos),
      );
      if (distSq <= 0.65 * 0.65) {
        item.cooldown = 22.0;
        item.mesh.visible = false;
        onCollect(item.amount);
      }
    }
  }

  public setMirrorPerformanceMode(mode: 'ON' | 'ECO' | 'OFF'): void {
    if (this.mirrorMode === mode) return;
    this.mirrorMode = mode;
    this.shopMirrorReflector.visible = mode !== 'OFF';
    if (mode !== 'OFF') {
      const size = mode === 'ECO' ? 512 : 1024;
      this.shopMirrorReflector.getRenderTarget().setSize(size, size);
    }
  }

  public updateMirrorVisibility(headPos: THREE.Vector3): void {
    if (this.mirrorMode === 'OFF') {
      this.shopMirrorReflector.visible = false;
      return;
    }
    const maxDistSq =
      this.mirrorMode === 'ECO' ? 56.0 : SHOP_MIRROR_MAX_DIST_SQ;
    this.shopMirrorReflector.visible =
      headPos.distanceToSquared(SHOP_MIRROR_POS) <= maxDistSq;
  }

  public dispose(): void {
    this.shopMirrorReflector.dispose();
    for (const t of this.textures) t.dispose();
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
  }
}
