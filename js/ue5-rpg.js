/**
 * Third-Person 3D Open-World RPG Exploration Controller (Genshin x UE5)
 * - 260m x 260m Living World across 6 Natural Biomes (537 blog posts mapped & cyclable via Shrines / [R])
 * - Spawn on South Stone Bridge Overlook facing Blossom Island, Starfell Lake & Northern Waterfall
 * - Articulated 3D Character (WASD/Arrows, Shift Sprint w/ Stamina, Space Jump + Coyote Time, Surface Footsteps)
 * - Full Collision against 240 Trees, 72 Boulders/Karst, Landmarks, 5 Shrines, 72 Monoliths & Bridge Railings
 * - Proximity [E] Interaction, World-Space Label Projection, Dynamic Water Proximity & Biome Discovery
 */

import {
  mat4Create, mat4FromTranslation, mat4RotateX, mat4RotateY, mat4RotateZ, mat4Scale, mat4Multiply, clamp,
} from './ue5-math.js';

import {
  PLAYABLE_RADIUS, WATER_Y, SPAWN_POS, DISTRICT_ANCHORS, ANEMO_UPDRAFTS, ANEMO_BOOST_RINGS,
  EVEREST_CX, EVEREST_CZ, FISHING_DOCKS,
  sampleTerrainHeight, sampleStructureDeck, sampleWalkableHeight, sampleSupportHeight,
  sampleRoadAndPlazaMask, getSurfaceType, isNearBridgeOrPier, hash2, PickSpawnPoint, IsValidSpawnPoint,
} from './ue5-geometry.js?v=v40';

export const MC_NPC_ID = 'everest_mc_kid';

export const RPG_ZONES = [
  {
    id: 0,
    name: '星落湖心岛',
    shortName: '星落湖心岛',
    sub: '中央花岛亭台 · 里程碑 · 图形学 · 归档枢纽',
    x: DISTRICT_ANCHORS[0].x,
    z: DISTRICT_ANCHORS[0].z,
    radius: 17,
    color: '#f59e0b',
    rgb: [0.96, 0.62, 0.04],
    slotCount: 7,
    fastTravel: [0.0, 10.2],
  },
  {
    id: 1,
    name: '翠松林海',
    shortName: '翠松林海',
    sub: '北岭飞瀑松林 · C++ 核心 · 系统底层',
    x: DISTRICT_ANCHORS[1].x,
    z: DISTRICT_ANCHORS[1].z,
    radius: 40,
    color: '#34d399',
    rgb: [0.20, 0.83, 0.60],
    slotCount: 17,
    fastTravel: [0.0, -68.5],
  },
  {
    id: 2,
    name: '青岚草甸',
    shortName: '青岚草甸',
    sub: '风车高坡花田 · STL 容器与算法',
    x: DISTRICT_ANCHORS[2].x,
    z: DISTRICT_ANCHORS[2].z,
    radius: 38,
    color: '#38bdf8',
    rgb: [0.22, 0.74, 0.97],
    slotCount: 15,
    fastTravel: [65.2, -21.0],
  },
  {
    id: 3,
    name: '丹枫古道',
    shortName: '丹枫古道',
    sub: '银杏红枫山丘 · 算法题解与数据结构',
    x: DISTRICT_ANCHORS[3].x,
    z: DISTRICT_ANCHORS[3].z,
    radius: 38,
    color: '#fb923c',
    rgb: [0.98, 0.57, 0.24],
    slotCount: 10,
    fastTravel: [40.2, 55.2],
  },
  {
    id: 4,
    name: '苍竹云崖',
    shortName: '苍竹云崖',
    sub: '石林竹海云台 · 随笔 · 吐槽 · 成长感悟',
    x: DISTRICT_ANCHORS[4].x,
    z: DISTRICT_ANCHORS[4].z,
    radius: 38,
    color: '#c084fc',
    rgb: [0.75, 0.52, 0.99],
    slotCount: 13,
    fastTravel: [-40.2, 55.2],
  },
  {
    id: 5,
    name: '碧波水岸',
    shortName: '碧波水岸',
    sub: '星落西湾栈道 · Unix · Go · 数据库 · 网络',
    x: DISTRICT_ANCHORS[5].x,
    z: DISTRICT_ANCHORS[5].z,
    radius: 38,
    color: '#60a5fa',
    rgb: [0.38, 0.65, 0.98],
    slotCount: 10,
    fastTravel: [-65.2, -21.0],
  },
];

const STORAGE_KEY = 'royalchen_rpg_explored_v1';

function classifyPostZone(post) {
  const c0 = (post.categories?.[0] || '').toLowerCase();
  if (c0.includes('c++') || c0.includes('c/c++')) return 1;
  if (c0.includes('stl')) return 2;
  if (c0.includes('算法') || c0.includes('acm') || c0.includes('数据结构')) return 3;
  if (c0.includes('心情') || c0.includes('吐槽') || c0.includes('鸡汤')) return 4;
  if (
    c0.includes('unix') || c0 === 'go' || c0.includes('数据库') || c0.includes('linux') ||
    c0.includes('软件') || c0.includes('c#') || c0.includes('java') || c0.includes('网站') ||
    c0.includes('shell') || c0.includes('网络')
  ) {
    return 5;
  }
  return 0;
}

function shortestAngleDiff(from, to) {
  let d = (to - from + Math.PI) % (Math.PI * 2);
  if (d < 0) d += Math.PI * 2;
  return d - Math.PI;
}

/**
 * Shared Articulated Genshin Traveler Kinematics (used by BOTH local player AND all remote online visitors!)
 */
export function computeAvatarMatrices(p, elapsed = 0) {
  const inWater = p.y <= WATER_Y + 0.08 && !p.gliding;
  const moving = p.grounded && p.speed > 0.65;
  const swingAmp = moving ? clamp(p.speed / 11.0, 0.25, 1.0) * 0.84 : 0.0;
  const legSwing = Math.sin(p.gaitPhase) * swingAmp;
  const armSwing = -legSwing * 0.88;
  const idleBreath = Math.sin(elapsed * 2.3) * 0.022;
  const bob = p.gliding
    ? Math.sin(elapsed * 3.4) * 0.05
    : (moving ? Math.abs(Math.sin(p.gaitPhase)) * 0.095 : idleBreath);
  const sy = 1.0 - (p.landSquash || 0);
  const sxz = 1.0 + (p.landSquash || 0) * 0.45;
  const bodyPitch = p.gliding ? 0.34 : (inWater && moving ? 0.42 : (p.sprintTilt || 0));

  const root = mat4Create();
  mat4FromTranslation(root, p.x, p.y + 0.88 + bob, p.z);
  mat4RotateY(root, root, p.yaw);
  mat4RotateX(root, root, bodyPitch);
  mat4RotateZ(root, root, p.bankRoll || 0);
  mat4Scale(root, root, sxz, sy, sxz);

  const child = (ox, oy, oz, rx, rz = 0, ry = 0) => {
    const loc = mat4Create();
    mat4FromTranslation(loc, ox, oy, oz);
    if (ry) mat4RotateY(loc, loc, ry);
    if (rx) mat4RotateX(loc, loc, rx);
    if (rz) mat4RotateZ(loc, loc, rz);
    const out = mat4Create();
    mat4Multiply(root, loc, out);
    return out;
  };

  // Floating Celestial Fairy / Seelie companion gently orbiting & bobbing beside Traveler's right shoulder!
  const compBob = Math.sin(elapsed * 2.9) * 0.14;
  const compOrbitX = 0.56 + Math.cos(elapsed * 1.35) * 0.11;
  const compOrbitZ = -0.16 + Math.sin(elapsed * 1.35) * 0.13;
  const compLoc = mat4Create();
  mat4FromTranslation(compLoc, compOrbitX, 0.78 + compBob, compOrbitZ);
  mat4RotateY(compLoc, compLoc, elapsed * 1.5);
  mat4RotateZ(compLoc, compLoc, Math.sin(elapsed * 2.4) * 0.12);
  const companion = mat4Create();
  mat4Multiply(root, compLoc, companion);

  // Deployable Solid 3D Wind Glider matrix (unfolds smoothly from dorsal clasp!)
  let glider = null;
  if ((p.gliderOpen || 0) > 0.02) {
    const gLoc = mat4Create();
    mat4FromTranslation(gLoc, 0, 0.54, -0.16);
    mat4RotateX(gLoc, gLoc, -0.18 + Math.sin(elapsed * 4.5) * 0.04);
    mat4Scale(gLoc, gLoc, p.gliderOpen, 0.5 + 0.5 * p.gliderOpen, p.gliderOpen);
    glider = mat4Create();
    mat4Multiply(root, gLoc, glider);
  }

  const idleArmOut = moving ? 0.10 : 0.16 + Math.sin(elapsed * 2.3) * 0.025;
  const headLookYaw = moving ? 0 : Math.sin(elapsed * 0.85) * 0.12;
  let armLRx = armSwing, armRRx = -armSwing;
  let armLRz = idleArmOut, armRRz = -idleArmOut;
  let legLRx = legSwing, legRRx = -legSwing;

  if (p.fishingPose > 0.01) {
    const fp = clamp(p.fishingPose, 0, 1);
    const pull = clamp(p.fishingPull || 0, 0, 1);
    armLRx = (-1.15 - pull * 0.42) * fp;
    armRRx = (-1.22 - pull * 0.46) * fp;
    armLRz = -0.22 * fp;
    armRRz = 0.16 * fp;
    legLRx = 0.05;
    legRRx = -0.05;
  } else if (p.gliding) {
    armLRx = -2.45; armRRx = -2.45;
    armLRz = 0.42; armRRz = -0.42;
    legLRx = 0.28 + Math.sin(elapsed * 3.0) * 0.08;
    legRRx = 0.14 - Math.sin(elapsed * 3.0) * 0.08;
  } else if (inWater && moving) {
    const sw = Math.sin(elapsed * 5.2);
    armLRx = -1.25 + sw * 0.55; armRRx = -1.25 - sw * 0.55;
    armLRz = 0.48 + Math.cos(elapsed * 5.2) * 0.25;
    armRRz = -0.48 - Math.cos(elapsed * 5.2) * 0.25;
    legLRx = 0.35 + sw * 0.35; legRRx = 0.35 - sw * 0.35;
  } else if (!p.grounded) {
    armLRx = -0.52; armRRx = -0.42;
    armLRz = 0.28; armRRz = -0.28;
    legLRx = 0.36; legRRx = -0.18;
  } else if ((p.waveAmount || 0) > 0.01) {
    const w = clamp(p.waveAmount, 0, 1);
    const waveOsc = Math.sin(elapsed * 8.6) * 0.44;
    armRRx = armRRx * (1 - w) + (-2.38) * w;
    armRRz = armRRz * (1 - w) + (-0.36 + waveOsc) * w;
  }

  return {
    torso: root,
    head: child(0, 0.50, 0, -bodyPitch * 0.48, 0, headLookYaw),
    armL: child(-0.22, 0.41, 0, armLRx, armLRz),
    armR: child(0.22, 0.41, 0, armRRx, armRRz),
    legL: child(-0.095, -0.10, 0, legLRx, 0.03),
    legR: child(0.095, -0.10, 0, legRRx, -0.03),
    companion,
    glider,
  };
}

/**
 * Minecraft-Style Blocky Mini NPC Kinematics (630m Everest Peak Gliding Deck)
 * - Cute pixel bounce + celebratory jump, Diamond Sword wave & emerald Elytra flap when liked!
 */
export function computeMinecraftNpcMatrices(npc, elapsed = 0) {
  const celeb = clamp((npc.celebrateTimer || 0) / 1.35, 0, 1);
  const jumpHop = celeb > 0
    ? Math.abs(Math.sin(celeb * Math.PI * 2.0)) * 0.46
    : Math.max(0, Math.sin(elapsed * 3.1)) * 0.038;
  const tilt = celeb > 0 ? Math.sin(elapsed * 14.0) * 0.08 : Math.sin(elapsed * 1.9) * 0.025;

  const root = mat4Create();
  mat4FromTranslation(root, npc.x, npc.y + 0.43 + jumpHop, npc.z);
  mat4RotateY(root, root, npc.yaw);
  mat4RotateZ(root, root, tilt);

  const child = (ox, oy, oz, rx = 0, rz = 0, ry = 0) => {
    const loc = mat4Create();
    mat4FromTranslation(loc, ox, oy, oz);
    if (ry) mat4RotateY(loc, loc, ry);
    if (rx) mat4RotateX(loc, loc, rx);
    if (rz) mat4RotateZ(loc, loc, rz);
    const out = mat4Create();
    mat4Multiply(root, loc, out);
    return out;
  };

  const headYaw = clamp(npc.headLookYaw || 0, -0.65, 0.65) + Math.sin(elapsed * 1.2) * 0.07;
  const headPitch = celeb > 0 ? -0.16 : Math.sin(elapsed * 2.2) * 0.04;
  const armLRx = celeb > 0 ? -2.25 + Math.sin(elapsed * 16.0) * 0.32 : -0.14 + Math.sin(elapsed * 2.6) * 0.14;
  const armRRx = celeb > 0 ? -2.05 + Math.cos(elapsed * 16.0) * 0.36 : -0.52 + Math.sin(elapsed * 3.1) * 0.16;
  const armLRz = celeb > 0 ? 0.38 : 0.12;
  const armRRz = celeb > 0 ? -0.34 : -0.12;
  const legSwing = celeb > 0 ? Math.sin(elapsed * 14.0) * 0.42 : 0.0;

  // Voxel Elytra wings gently breathe at idle and spread/flap enthusiastically on Like!
  const flap = celeb > 0
    ? 0.58 + Math.sin(elapsed * 20.0) * 0.34
    : 0.18 + Math.sin(elapsed * 3.4) * 0.09;

  return {
    torso: root,
    head: child(0, 0.44, 0, headPitch, 0, headYaw),
    armL: child(-0.295, 0.40, 0, armLRx, armLRz),
    armR: child(0.295, 0.40, 0, armRRx, armRRz),
    legL: child(-0.105, 0.0, 0, legSwing, 0.02),
    legR: child(0.105, 0.0, 0, -legSwing, -0.02),
    elytraL: child(-0.08, 0.36, -0.13, 0.18, -flap, 0.22 + flap * 0.35),
    elytraR: child(0.08, 0.36, -0.13, 0.18, flap, -(0.22 + flap * 0.35)),
  };
}

export class UE5RpgWorld {
  constructor({ sound, pylons = [], onOpenPost, onNotify }) {
    this.sound = sound;
    this.worldColliders = pylons;
    this.onOpenPost = onOpenPost;
    this.onNotify = onNotify;

    this.active = false;
    this.paused = false;

    // Player physics & Genshin-style stamina (randomized spawn inside the South Bridge Overlook sector)
    const spawn = PickSpawnPoint();
    this.initialSpawn = spawn;
    this._enteredOnce = false;
    this.player = {
      x: spawn.x,
      y: spawn.y,
      z: spawn.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: spawn.yaw, // Facing roughly North (-Z) across South Stone Arch Bridge toward Blossom Island & Waterfall
      speed: 0,
      grounded: true,
      coyoteTimer: 0,
      gaitPhase: 0,
      landSquash: 0,
      bankRoll: 0,
      sprintTilt: 0,
      stamina: 1.0,
      staminaExhausted: false,
      staminaRegenDelay: 0,
      gliding: false,
      gliderOpen: 0,
      manualFolded: false,
      boostTimer: 0,
      surface: 'stone',
      fishingPose: 0,
      fishingPull: 0,
    };
    this.fishing = null;

    // Permanent Blogger Host NPC ("博主 · royalchen") standing at Spawn Point to greet every arriving visitor!
    const npcX = 2.35;
    const npcZ = 29.8;
    const npcY = sampleWalkableHeight(npcX, npcZ);
    const npcBaseYaw = Math.atan2(SPAWN_POS.x - npcX, SPAWN_POS.z - npcZ);
    this.hostNpc = {
      id: 'HOST_ROYALCHEN',
      name: '博主 · royalchen',
      role: '博客主人',
      x: npcX,
      y: npcY,
      z: npcZ,
      yaw: npcBaseYaw,
      baseYaw: npcBaseYaw,
      speed: 0,
      grounded: true,
      gliding: false,
      gliderOpen: 0,
      gaitPhase: 0,
      landSquash: 0,
      bankRoll: 0,
      sprintTilt: 0,
      waveTimer: 0,
      waveAmount: 0,
      bubbleText: '',
      bubbleTimer: 0,
      chatIdx: 0,
    };
    this._hostChatLines = [
      '嗨，欢迎来到 royalchen 的个人博客！我是博主本人，这里是一个 3D 开放世界 Blog，收录了 537 篇技术文章与随笔，欢迎游玩~',
      '沿着石桥走向星落湖心岛，靠近发光的水晶石碑按 E 就能直接阅读博客文章，按 R 可随时换一批！',
      '按 M 打开大地图，可以直接传送到 50m 摘星高台、285m 天际边缘，或者 630m 珠穆朗玛峰顶展开风之翼俯瞰全图！',
      '顶部显示的是实时在线访客，大家都会一起出现在这个 3D 博客世界里，祝你在本站玩得开心~',
    ];
    this.onHostGreet = null;

    // Minecraft-Style Voxel Mini NPC stationed beside the 630m Mount Everest Summit Teleport Anchor!
    const mcX = -412.0;
    const mcZ = -555.8;
    const mcY = sampleWalkableHeight(mcX, mcZ);
    const mcBaseYaw = Math.atan2(-417.0 - mcX, -557.8 - mcZ);
    this._mcChatLines = [
      '嘿！为什么珠峰顶上会有这个 630m 超高滑翔台？因为家里有个爱玩《我的世界》的小屁孩，最喜欢从这里飞来飞去啦~',
      '背上鞘翅、拿好钻石剑！从 350 倍身高的云巅一跃而下按空格滑翔，整座星落湖和风车尽收眼底，超酷的！',
      '如果你也喜欢这座专门为小屁孩建的云巅高台，就点我头顶的 👍（或按 F）给我点个赞吧！',
    ];
    this.mcNpc = {
      id: MC_NPC_ID,
      name: '爱飞的小方块',
      role: '我的世界迷',
      x: mcX,
      y: mcY,
      z: mcZ,
      yaw: mcBaseYaw,
      baseYaw: mcBaseYaw,
      headLookYaw: 0,
      likes: 0,
      celebrateTimer: 0,
      bubbleText: this._mcChatLines[0],
      chatIdx: 0,
    };
    this.onLikeMcNpc = null;
    this._ringCooldowns = new Map();

    // Third-person orbit camera (genshin-style horizon framing showing bridge, lake, island & blue sky)
    this.cam = {
      yaw: 0.0,
      pitch: 0.24,
      dist: 8.6,
      targetDist: 8.6,
      eye: [0, 0, 0],
      target: [0, 0, 0],
      fov: 50,
    };
    this._snapCameraBehindPlayer();

    this.keys = new Set();
    this.touchMove = { x: 0, y: 0 };
    this.touchSprint = false;
    this.dragging = false;
    this.dragPointerId = null;
    this.lastDrag = [0, 0];

    this.totalPosts = 537;
    this.zonePosts = RPG_ZONES.map(() => []);
    this.zoneBatch = RPG_ZONES.map(() => 0);
    this.exploredSlugs = this._loadExplored();
    this.monoliths = [];
    this._packedMono = new Float32Array(80 * 10);

    this.activeTarget = null;
    this._lastNearSlug = null;
    this.currentZoneId = 0;
    this.zoneDiscoverySeq = 0;
    this.projectedLabels = [];
    this._waterProxTick = 0;

    this.trailData = new Float32Array(48 * 4);
    this.trailCount = 0;
    this._trailParticles = [];
    this._trailSpawnAcc = 0;

    this._generateMonolithSlots();
    this._bindInputs();
  }

  setWorldData({ colliders = [] }) {
    this.worldColliders = colliders;
    // Re-generate monolith slots cleanly avoiding all newly built trees, boulders & landmarks
    this._generateMonolithSlots();
    if (this.zonePosts.some((b) => b.length > 0)) {
      this._assignMonolithPosts();
    }
  }

  _loadExplored() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return new Set();
      return new Set(JSON.parse(raw));
    } catch {
      return new Set();
    }
  }

  _saveExplored() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...this.exploredSlugs]));
    } catch {}
  }

  markExplored(slug) {
    if (!slug || this.exploredSlugs.has(slug)) return;
    this.exploredSlugs.add(slug);
    this._saveExplored();
  }

  getExploredCount() {
    return this.exploredSlugs.size;
  }

  setPosts(posts) {
    this.totalPosts = posts.length || 537;
    this.zonePosts = RPG_ZONES.map(() => []);
    for (const p of posts) {
      this.zonePosts[classifyPostZone(p)].push(p);
    }
    this._assignMonolithPosts();
  }

  _generateMonolithSlots() {
    this.monoliths = [];
    const placed = [];
    const reserved = [
      { x: SPAWN_POS.x, z: SPAWN_POS.z, r: 6.2 },
      ...RPG_ZONES.map((z) => ({ x: z.fastTravel[0], z: z.fastTravel[1], r: 5.0 })),
      ...RPG_ZONES.slice(1).map((z) => ({ x: z.x, z: z.z, r: 7.2 })),
    ];

    const fits = (x, z, minDist) => {
      const r = Math.hypot(x, z);
      if (r > PLAYABLE_RADIUS - 6.0) return false;
      const y = sampleTerrainHeight(x, z);
      if (y < WATER_Y + 0.35) return false;
      // Reject steep cliff walls so Article Monolith pedestals never protrude from rock faces!
      const maxSlope = Math.max(
        Math.abs(sampleTerrainHeight(x + 1.2, z) - y),
        Math.abs(sampleTerrainHeight(x - 1.2, z) - y),
        Math.abs(sampleTerrainHeight(x, z + 1.2) - y),
        Math.abs(sampleTerrainHeight(x, z - 1.2) - y)
      );
      if (maxSlope > 0.62) return false;
      if (r < 6.4) return false; // Keep central pavilion clear
      if (isNearBridgeOrPier(x, z, 3.6)) return false;
      for (const spot of reserved) {
        if (Math.hypot(x - spot.x, z - spot.z) < spot.r) return false;
      }
      for (const c of this.worldColliders) {
        if (Math.hypot(x - c.x, z - c.z) < c.r + 2.3) return false;
      }
      for (const p of placed) {
        if (Math.hypot(x - p.x, z - p.z) < minDist) return false;
      }
      return true;
    };

    let id = 0;
    for (const zone of RPG_ZONES) {
      for (let i = 0; i < zone.slotCount; i++) {
        let px = zone.x, pz = zone.z;
        let ok = false;
        for (let attempt = 0; attempt < 90; attempt++) {
          const seedA = hash2(zone.id * 31 + i, attempt * 1.7 + 3.1);
          const seedR = hash2(zone.id * 17 + i, attempt * 2.3 + 9.4);
          let angle, dist;
          if (zone.id === 0) {
            // Central Blossom Island ring (r = 7.6..12.8m)
            angle = (i / zone.slotCount) * Math.PI * 2 + seedA * 0.52;
            dist = 7.6 + seedR * 4.8;
          } else {
            angle = (i / zone.slotCount) * Math.PI * 2 + seedA * 0.78;
            dist = 10.0 + Math.sqrt(seedR) * (zone.radius - 10.5);
          }
          const cx = zone.x + Math.cos(angle) * dist;
          const cz = zone.z + Math.sin(angle) * dist;
          if (fits(cx, cz, zone.id === 0 ? 4.4 : 6.4)) {
            px = cx;
            pz = cz;
            ok = true;
            break;
          }
        }
        if (!ok) {
          for (let step = 0; step < 96; step++) {
            const ang = step * 0.618034 * Math.PI * 2 + zone.id;
            const rad = (zone.id === 0 ? 7.8 : 10.5) + step * (zone.id === 0 ? 0.05 : 0.34);
            const cx = zone.x + Math.cos(ang) * rad;
            const cz = zone.z + Math.sin(ang) * rad;
            if (fits(cx, cz, 3.6)) {
              px = cx;
              pz = cz;
              ok = true;
              break;
            }
          }
        }
        if (!ok) continue;

        const py = sampleWalkableHeight(px, pz);
        placed.push({ x: px, z: pz });
        this.monoliths.push({
          id: id++,
          zoneId: zone.id,
          slotIndex: i,
          x: px,
          y: py,
          z: pz,
          scale: 0.94 + hash2(id, 4.2) * 0.16,
          phase: hash2(id, 8.8),
          highlight: 0,
          post: null,
        });
      }
    }
  }

  _assignMonolithPosts() {
    for (const m of this.monoliths) {
      const bucket = this.zonePosts[m.zoneId];
      if (!bucket || bucket.length === 0) {
        m.post = null;
        continue;
      }
      const zone = RPG_ZONES[m.zoneId];
      const batchOffset = (this.zoneBatch[m.zoneId] * zone.slotCount) % bucket.length;
      m.post = bucket[(batchOffset + m.slotIndex) % bucket.length];
    }
  }

  cycleZoneBatch(zoneId) {
    const zone = RPG_ZONES[zoneId];
    const bucket = this.zonePosts[zoneId];
    if (!zone || !bucket || bucket.length <= zone.slotCount) {
      this.onNotify?.(`${zone?.name || '该区域'}的全部文章已全部展示`);
      return;
    }
    const totalBatches = Math.ceil(bucket.length / zone.slotCount);
    this.zoneBatch[zoneId] = (this.zoneBatch[zoneId] + 1) % totalBatches;
    this._assignMonolithPosts();
    this.sound?.playTeleport();
    this.onNotify?.(`${zone.name} · 已切换至第 ${this.zoneBatch[zoneId] + 1} / ${totalBatches} 批文章（共 ${bucket.length} 篇）`);
  }

  cycleAllBatches() {
    for (const z of RPG_ZONES) {
      const bucket = this.zonePosts[z.id];
      if (bucket && bucket.length > z.slotCount) {
        const totalBatches = Math.ceil(bucket.length / z.slotCount);
        this.zoneBatch[z.id] = (this.zoneBatch[z.id] + 1) % totalBatches;
      }
    }
    this._assignMonolithPosts();
    this.sound?.playTeleport();
    this.onNotify?.('已刷新全图 72 座文章水晶，探索更多归档文章');
  }

  teleportToZone(zoneId) {
    const z = RPG_ZONES[zoneId];
    if (!z) return;
    const tx = z.fastTravel[0];
    const tz = z.fastTravel[1];
    this.player.x = tx;
    this.player.z = tz;
    this.player.y = sampleWalkableHeight(tx, tz);
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.vz = 0;
    this.player.grounded = true;
    this.player.stamina = 1.0;
    this.player.staminaExhausted = false;
    this.cam.yaw = Math.atan2(tx - z.x, tz - z.z);
    this.player.yaw = this.cam.yaw + Math.PI;
    this.currentZoneId = zoneId;
    this.zoneDiscoverySeq++;
    this.sound?.playTeleport();
    this._spawnResonanceBurst(tx, this.player.y + 0.85, tz, 14);
    this.onNotify?.(`已传送至：${z.name}`);
  }

  teleportToPoint(tx, tz, label = '目标点位', lookX = 0, lookZ = 0) {
    const r = Math.hypot(tx, tz);
    if (r > PLAYABLE_RADIUS - 3.0) {
      const s = (PLAYABLE_RADIUS - 3.0) / r;
      tx *= s;
      tz *= s;
    }
    this.player.x = tx;
    this.player.z = tz;
    this.player.y = Math.max(sampleWalkableHeight(tx, tz), WATER_Y + 0.02);
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.vz = 0;
    this.player.grounded = true;
    this.player.gliding = false;
    this.player.stamina = 1.0;
    this.player.staminaExhausted = false;
    this.cam.yaw = Math.atan2(tx - lookX, tz - lookZ);
    this.player.yaw = this.cam.yaw + Math.PI;
    this.currentZoneId = this._detectZoneId(tx, tz);
    this.zoneDiscoverySeq++;
    this.sound?.playTeleport();
    this._spawnResonanceBurst(tx, this.player.y + 0.9, tz, 16);
    this.onNotify?.(`已传送至：${label}`);
  }

  _snapCameraBehindPlayer() {
    const p = this.player;
    const c = this.cam;
    c.yaw = p.yaw - Math.PI;
    const cp = Math.cos(c.pitch);
    c.target[0] = p.x;
    c.target[1] = p.y + 1.55;
    c.target[2] = p.z;
    c.eye[0] = p.x + Math.sin(c.yaw) * cp * c.dist;
    c.eye[1] = p.y + 1.55 + Math.sin(c.pitch) * c.dist;
    c.eye[2] = p.z + Math.cos(c.yaw) * cp * c.dist;
  }

  _placeAtSpawn(spawn) {
    const p = this.player;
    p.x = spawn.x;
    p.z = spawn.z;
    p.y = sampleWalkableHeight(spawn.x, spawn.z);
    p.yaw = spawn.yaw;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.speed = 0;
    p.grounded = true;
    p.gliding = false;
    p.gliderOpen = 0;
    p.boostTimer = 0;
    p.stamina = 1.0;
    p.staminaExhausted = false;
    this._snapCameraBehindPlayer();
  }

  /** Adopt an externally provided spawn (e.g. the server-assigned welcome x/z) before the visitor first enters 3D */
  setInitialSpawn(x, z, yaw = null) {
    if (this._enteredOnce || !IsValidSpawnPoint(x, z)) return false;
    const spawn = {
      x,
      y: sampleWalkableHeight(x, z),
      z,
      yaw: Number.isFinite(yaw) ? yaw : this.initialSpawn.yaw,
    };
    this.initialSpawn = spawn;
    this._placeAtSpawn(spawn);
    return true;
  }

  /** "Back to spawn" teleport: re-rolls a random point in the South Bridge Overlook sector */
  teleportToSpawn() {
    const spawn = PickSpawnPoint();
    this._placeAtSpawn(spawn);
    this.currentZoneId = this._detectZoneId(spawn.x, spawn.z);
    this.zoneDiscoverySeq++;
    this.sound?.playTeleport();
    this._spawnResonanceBurst(spawn.x, this.player.y + 0.9, spawn.z, 16);
    this.onNotify?.('已传送至：出生点 · 南桥观景台');
  }

  setActive(active) {
    this.active = Boolean(active);
    if (this.active && !this._enteredOnce) {
      this._enteredOnce = true;
      this._placeAtSpawn(this.initialSpawn);
    }
    if (!this.active) {
      this.fishing?.exit?.();
      this.keys.clear();
      this.touchMove.x = 0;
      this.touchMove.y = 0;
      this.touchSprint = false;
      this.dragging = false;
      this.dragPointerId = null;
      this.activeTarget = null;
      this.sound?.setWaterProximity?.(0);
    } else {
      this.paused = false;
      if (document.activeElement && document.activeElement !== document.body) {
        try { document.activeElement.blur(); } catch {}
      }
      this.currentZoneId = this._detectZoneId(this.player.x, this.player.z);
      this.zoneDiscoverySeq++;
      this.sound?.playTeleport();
      if (!this._greetedInRpg) {
        this._greetedInRpg = true;
        this.triggerHostGreeting(
          '嗨，欢迎来到 royalchen 的 3D 个人博客！我就站在出生点旁，这里是一个可以自由漫游的 Blog，靠近水晶按 E 读文章，欢迎游玩~',
          { duration: 8.0 }
        );
      }
    }
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    if (this.paused) {
      this.fishing?.exit?.();
      this.keys.clear();
      this.touchMove.x = 0;
      this.touchMove.y = 0;
      this.dragging = false;
      this.dragPointerId = null;
    }
  }

  triggerJump() {
    if (!this.active || this.paused || this.fishing?.active) return;
    const p = this.player;
    const groundY = sampleSupportHeight(p.x, p.z, p.y);
    const highDrop = p.y - groundY > 2.0;
    if ((p.grounded || (p.coyoteTimer > 0 && !highDrop)) && !p.gliding) {
      p.vy = 9.4;
      p.grounded = false;
      p.gliding = false;
      p.coyoteTimer = 0;
      p.stamina = Math.max(0, p.stamina - 0.08);
      p.staminaRegenDelay = 0.60;
      this.sound?.playJump();
    } else if (!p.gliding && p.stamina > 0.05 && p.y > WATER_Y + 0.45) {
      // Genshin Wind Glider deploy in mid-air (single Space press works even right off a 630m cliff!)
      p.gliding = true;
      p.manualFolded = false;
      p.coyoteTimer = 0;
      p.vy = Math.max(p.vy, -1.6);
      this._spawnResonanceBurst(p.x, p.y + 1.1, p.z, 10);
      this.sound?.playGliderOpen ? this.sound.playGliderOpen() : this.sound?.playJump();
    } else if (p.gliding) {
      p.gliding = false;
      p.manualFolded = true;
    }
  }

  triggerInteract() {
    if (!this.active || this.paused || this.fishing?.active || !this.activeTarget) return;
    if (this.activeTarget.type === 'post' && this.activeTarget.monolith?.post) {
      const slug = this.activeTarget.monolith.post.slug;
      this.markExplored(slug);
      this._spawnResonanceBurst(this.activeTarget.monolith.x, this.activeTarget.monolith.y + 1.9, this.activeTarget.monolith.z, 16);
      this.sound?.playCrystalOpen();
      this.onOpenPost?.(slug);
    } else if (this.activeTarget.type === 'shrine') {
      this._spawnResonanceBurst(this.activeTarget.zone.x, this.player.y + 1.2, this.activeTarget.zone.z, 14);
      this.cycleZoneBatch(this.activeTarget.zone.id);
    } else if (this.activeTarget.type === 'npc') {
      const npc = this.hostNpc;
      const line = this._hostChatLines[npc.chatIdx % this._hostChatLines.length];
      npc.chatIdx++;
      this._spawnResonanceBurst(npc.x, npc.y + 1.35, npc.z, 14);
      this.sound?.playCrystalNear?.();
      this.triggerHostGreeting(line, { isInteractive: true });
    } else if (this.activeTarget.type === 'mc_npc') {
      const mc = this.mcNpc;
      mc.chatIdx = (mc.chatIdx + 1) % this._mcChatLines.length;
      mc.bubbleText = this._mcChatLines[mc.chatIdx];
      mc.celebrateTimer = 1.05;
      this._spawnResonanceBurst(mc.x, mc.y + 1.15, mc.z, 14);
      this.sound?.playCrystalNear?.();
    } else if (this.activeTarget.type === 'fishing_dock' && this.activeTarget.dock) {
      this.fishing?.enter?.(this.activeTarget.dock);
    }
  }

  triggerHostGreeting(text, { duration = 7.5, isInteractive = false } = {}) {
    const npc = this.hostNpc;
    if (!npc) return;
    npc.waveTimer = 4.2;
    npc.bubbleText = text;
    npc.bubbleTimer = duration;
    this.onHostGreet?.({ text, duration, isInteractive, npc });
  }

  updateHostNpc(dt) {
    const npc = this.hostNpc;
    if (!npc) return;
    if (npc.waveTimer > 0) npc.waveTimer = Math.max(0, npc.waveTimer - dt);
    if (npc.bubbleTimer > 0) npc.bubbleTimer = Math.max(0, npc.bubbleTimer - dt);
    const tgtWave = npc.waveTimer > 0 ? 1.0 : 0.0;
    npc.waveAmount += (tgtWave - npc.waveAmount) * Math.min(1, dt * 8.0);
    // Gently turn toward the local visitor when nearby at South Bridge Overlook
    let targetYaw = npc.baseYaw;
    if (this.active && this.player) {
      const dx = this.player.x - npc.x;
      const dz = this.player.z - npc.z;
      if (dx * dx + dz * dz < 16.0 * 16.0) {
        targetYaw = Math.atan2(dx, dz);
      }
    }
    npc.yaw += shortestAngleDiff(npc.yaw, targetYaw) * Math.min(1, dt * 5.0);
  }

  getHostNpcMatrices(elapsed = 0) {
    return this.hostNpc ? computeAvatarMatrices(this.hostNpc, elapsed) : null;
  }

  setMcNpcLikes(likes) {
    if (!this.mcNpc) return;
    const v = Math.max(0, Math.floor(Number(likes) || 0));
    this.mcNpc.likes = v;
  }

  triggerMcNpcLikeCelebrate(newLikes = null) {
    const mc = this.mcNpc;
    if (!mc) return;
    if (Number.isFinite(Number(newLikes))) mc.likes = Math.max(0, Math.floor(Number(newLikes)));
    mc.celebrateTimer = 1.35;
    this._spawnResonanceBurst(mc.x, mc.y + 1.25, mc.z, 18);
    this.sound?.playSelect?.();
  }

  updateMcNpc(dt) {
    const mc = this.mcNpc;
    if (!mc) return;
    if (mc.celebrateTimer > 0) mc.celebrateTimer = Math.max(0, mc.celebrateTimer - dt);
    let targetYaw = mc.baseYaw;
    let targetHead = 0;
    if (this.active && this.player) {
      const dx = this.player.x - mc.x;
      const dy = this.player.y - mc.y;
      const dz = this.player.z - mc.z;
      if (dx * dx + dz * dz < 22.0 * 22.0 && Math.abs(dy) < 12.0) {
        targetYaw = Math.atan2(dx, dz);
        targetHead = clamp(shortestAngleDiff(mc.yaw, targetYaw), -0.5, 0.5);
      }
    }
    mc.yaw += shortestAngleDiff(mc.yaw, targetYaw) * Math.min(1, dt * 5.5);
    mc.headLookYaw += (targetHead - mc.headLookYaw) * Math.min(1, dt * 8.0);
  }

  getMcNpcMatrices(elapsed = 0) {
    return this.mcNpc ? computeMinecraftNpcMatrices(this.mcNpc, elapsed) : null;
  }

  _spawnResonanceBurst(cx, cy, cz, count = 14) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.35;
      const spd = 1.6 + Math.random() * 2.2;
      this._trailParticles.push({
        x: cx + Math.cos(a) * 0.35,
        y: cy + (Math.random() - 0.5) * 0.4,
        z: cz + Math.sin(a) * 0.35,
        vx: Math.cos(a) * spd,
        vy: 0.7 + Math.random() * 1.4,
        vz: Math.sin(a) * spd,
        age: 0,
      });
      if (this._trailParticles.length > 46) this._trailParticles.shift();
    }
  }

  _bindInputs() {
    window.addEventListener('keydown', (e) => {
      if (!this.active || this.paused || this.fishing?.active) return;
      if (e.target?.matches?.('input, textarea, [contenteditable]')) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
        this.keys.add(k);
        if (k.startsWith('arrow')) e.preventDefault();
      } else if (e.code === 'Space') {
        e.preventDefault();
        this.triggerJump();
      } else if (k === 'e') {
        e.preventDefault();
        this.triggerInteract();
      } else if (k === 'f' && this.activeTarget?.type === 'mc_npc') {
        e.preventDefault();
        this.onLikeMcNpc?.();
      } else if (k === 'r') {
        e.preventDefault();
        this.cycleAllBatches();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.dragging = false;
      this.dragPointerId = null;
    });

    const viewport = document.getElementById('ue5-viewport');
    if (viewport) {
      viewport.addEventListener('pointerdown', (e) => {
        if (!this.active || this.paused) return;
        if (this.dragging && this.dragPointerId !== null) return;
        this.dragging = true;
        this.dragPointerId = e.pointerId;
        this.lastDrag = [e.clientX, e.clientY];
        try { viewport.setPointerCapture(e.pointerId); } catch {}
      });
      viewport.addEventListener('pointermove', (e) => {
        if (!this.active || this.paused || !this.dragging || e.pointerId !== this.dragPointerId) return;
        const dx = e.clientX - this.lastDrag[0];
        const dy = e.clientY - this.lastDrag[1];
        this.lastDrag = [e.clientX, e.clientY];
        this.cam.yaw -= dx * 0.0055;
        this.cam.pitch = clamp(this.cam.pitch + dy * 0.0045, -0.12, 1.05);
      });
      const endDrag = (e) => {
        if (this.dragPointerId !== null && e.pointerId !== this.dragPointerId) return;
        this.dragging = false;
        this.dragPointerId = null;
      };
      viewport.addEventListener('pointerup', endDrag);
      viewport.addEventListener('pointercancel', endDrag);
      viewport.addEventListener('wheel', (e) => {
        if (!this.active || this.paused) return;
        e.preventDefault();
        this.cam.targetDist = clamp(this.cam.targetDist + e.deltaY * 0.006, 4.6, 16.5);
      }, { passive: false });
    }
  }

  _detectZoneId(x, z) {
    // Dedicated High-Altitude Continental Region Discovery IDs (6=Mount Everest, 7=10x World-Edge Rim!)
    if (Math.hypot(x - EVEREST_CX, z - EVEREST_CZ) < 340.0) return 6;
    if (z > 760.0 && Math.abs(x) < 320.0) return 7;
    if (Math.hypot(x, z) < 20.0) return 0;
    let bestId = 1;
    let bestD = Infinity;
    for (let i = 1; i < RPG_ZONES.length; i++) {
      const d = Math.hypot(x - RPG_ZONES[i].x, z - RPG_ZONES[i].z);
      if (d < bestD) {
        bestD = d;
        bestId = RPG_ZONES[i].id;
      }
    }
    return bestId;
  }

  update(dt, elapsed) {
    const p = this.player;

    if (this.fishing?.active) {
      this.fishing.update(dt, elapsed);
      this.activeTarget = null;
      for (let i = this._trailParticles.length - 1; i >= 0; i--) {
        const tp = this._trailParticles[i];
        tp.age += dt * 1.45;
        tp.x += (tp.vx || 0) * dt;
        tp.y += (tp.vy !== undefined ? tp.vy : 0.32) * dt;
        tp.z += (tp.vz || 0) * dt;
        if (tp.age >= 1.0) this._trailParticles.splice(i, 1);
      }
      this.trailCount = this._trailParticles.length;
      for (let i = 0; i < this.trailCount; i++) {
        const tp = this._trailParticles[i];
        this.trailData[i * 4 + 0] = tp.x;
        this.trailData[i * 4 + 1] = tp.y;
        this.trailData[i * 4 + 2] = tp.z;
        this.trailData[i * 4 + 3] = tp.age;
      }
      return;
    }

    if (!this.paused) {
      let inX = this.touchMove.x;
      let inZ = this.touchMove.y;
      if (this.keys.has('w') || this.keys.has('arrowup')) inZ += 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) inZ -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) inX += 1;
      if (this.keys.has('a') || this.keys.has('arrowleft')) inX -= 1;

      const inLen = Math.hypot(inX, inZ);
      const wantsSprint = this.keys.has('shift') || this.touchSprint;

      // Genshin Stamina drain & recovery (Sprint + Wind Gliding)
      if (p.staminaExhausted && p.stamina > 0.22) p.staminaExhausted = false;
      const canSprint = wantsSprint && inLen > 0.05 && p.grounded && !p.staminaExhausted && p.stamina > 0.02;
      if (canSprint) {
        p.stamina = Math.max(0, p.stamina - dt * 0.24);
        p.staminaRegenDelay = 0.70;
        if (p.stamina <= 0.01) p.staminaExhausted = true;
      } else if (p.gliding) {
        // High-altitude alpine jetstream reduces stamina drain so 630m Everest flights soar across the 10x map!
        const altDrain = p.y > 140.0 ? 0.011 : p.y > 40.0 ? 0.028 : 0.042;
        p.stamina = Math.max(0, p.stamina - dt * altDrain);
        p.staminaRegenDelay = 0.45;
        if (p.stamina <= 0.01) {
          p.gliding = false;
          p.staminaExhausted = true;
        }
      } else {
        if (p.staminaRegenDelay > 0) p.staminaRegenDelay = Math.max(0, p.staminaRegenDelay - dt);
        else if (p.grounded) p.stamina = Math.min(1.0, p.stamina + dt * 0.36);
      }

      if (p.boostTimer > 0) p.boostTimer = Math.max(0, p.boostTimer - dt);
      const inWater = p.y <= WATER_Y + 0.06;
      const altJet = p.y > 60.0 ? Math.min(24.0, (p.y - 60.0) * 0.052) : 0.0;
      const glideBase = 10.4 + altJet;
      const targetSpeed = p.gliding
        ? (p.boostTimer > 0 ? glideBase * 1.55 : glideBase)
        : (canSprint ? 13.4 : 7.2) * (inWater ? 0.68 : 1.0);

      let wishX = 0, wishZ = 0;
      if (inLen > 0.02) {
        const nx = inX / Math.max(1, inLen);
        const nz = inZ / Math.max(1, inLen);
        const fwdX = -Math.sin(this.cam.yaw), fwdZ = -Math.cos(this.cam.yaw);
        const rightX = Math.cos(this.cam.yaw), rightZ = -Math.sin(this.cam.yaw);
        wishX = (fwdX * nz + rightX * nx) * targetSpeed;
        wishZ = (fwdZ * nz + rightZ * nx) * targetSpeed;

        const targetYaw = Math.atan2(wishX, wishZ);
        const diff = shortestAngleDiff(p.yaw, targetYaw);
        p.yaw += diff * Math.min(1, dt * 11.5);
        p.bankRoll += (clamp(-diff * 0.38, -0.24, 0.24) - p.bankRoll) * Math.min(1, dt * 10);
      } else {
        p.bankRoll *= Math.max(0, 1 - dt * 10);
      }

      const accel = p.grounded ? 13.5 : 4.5;
      p.vx += (wishX - p.vx) * Math.min(1, dt * accel);
      p.vz += (wishZ - p.vz) * Math.min(1, dt * accel);

      p.x += p.vx * dt;
      p.z += p.vz * dt;

      // Soft circular cliff perimeter containment
      const rad = Math.hypot(p.x, p.z);
      if (rad > PLAYABLE_RADIUS) {
        const s = PLAYABLE_RADIUS / rad;
        p.x *= s;
        p.z *= s;
      }

      // Smooth bridge railing glide when walking over bridges
      const deckInfo = sampleStructureDeck(p.x, p.z);
      if (deckInfo.bridge && deckInfo.bridge.arch > 0 && deckInfo.t > 0.05 && deckInfo.t < 0.95) {
        if (p.y > WATER_Y + 0.15 && p.y < deckInfo.deckY + 0.95) {
          const maxOff = deckInfo.bridge.halfW - 0.36;
          if (Math.abs(deckInfo.perpSigned) > maxOff) {
            const b = deckInfo.bridge;
            const len = Math.hypot(b.bx - b.ax, b.bz - b.az) || 1;
            const rx = -(b.bz - b.az) / len;
            const rz = (b.bx - b.ax) / len;
            const excess = Math.abs(deckInfo.perpSigned) - maxOff;
            const sgn = Math.sign(deckInfo.perpSigned);
            p.x -= rx * sgn * excess;
            p.z -= rz * sgn * excess;
          }
        }
      }

      // 3D height-aware push-out collision (lets players glide cleanly OVER walls & land solidly on roofs!)
      const pushOut = (cx, cz, minDist, bottomY = -999, topY = 9999) => {
        if (p.y >= topY - 0.35 || p.y + 1.65 <= bottomY) return;
        const dx = p.x - cx, dz = p.z - cz;
        const d = Math.hypot(dx, dz);
        if (d < minDist && d > 0.001) {
          const nx = dx / d, nz = dz / d;
          p.x = cx + nx * minDist;
          p.z = cz + nz * minDist;
          const vn = p.vx * nx + p.vz * nz;
          if (vn < 0) {
            p.vx -= nx * vn;
            p.vz -= nz * vn;
          }
        }
      };

      for (const c of this.worldColliders) {
        const cTop = c.topY !== undefined ? c.topY : sampleTerrainHeight(c.x, c.z) + 5.2;
        const cBot = c.bottomY !== undefined ? c.bottomY : -999;
        pushOut(c.x, c.z, c.r + 0.42, cBot, cTop);
      }
      for (const m of this.monoliths) pushOut(m.x, m.z, 1.02 * m.scale + 0.36, m.y - 1.0, m.y + 3.2);
      for (let i = 1; i < RPG_ZONES.length; i++) {
        const sy = sampleTerrainHeight(RPG_ZONES[i].x, RPG_ZONES[i].z);
        pushOut(RPG_ZONES[i].x, RPG_ZONES[i].z, 2.35, sy - 1.0, sy + 4.2);
      }
      if (this.hostNpc) {
        pushOut(this.hostNpc.x, this.hostNpc.z, 0.85, this.hostNpc.y - 0.5, this.hostNpc.y + 2.2);
      }
      if (this.mcNpc) {
        pushOut(this.mcNpc.x, this.mcNpc.z, 0.72, this.mcNpc.y - 0.5, this.mcNpc.y + 1.8);
      }

      const groundY = sampleSupportHeight(p.x, p.z, p.y);
      const wasGrounded = p.grounded;
      // Interactive Swirling Anemo Updraft Wind Currents -> lift skyward & auto-deploy Wind Glider!
      let inUpdraft = false;
      for (const u of ANEMO_UPDRAFTS) {
        if (Math.hypot(p.x - u.x, p.z - u.z) < u.radius + 0.55) {
          const ceilY = sampleTerrainHeight(u.x, u.z) + u.height;
          if (p.y < ceilY) {
            inUpdraft = true;
            if (!p.gliding) {
              p.gliding = true;
              p.grounded = false;
              this._spawnResonanceBurst(p.x, p.y + 0.8, p.z, 10);
              this.sound?.playGliderOpen ? this.sound.playGliderOpen() : this.sound?.playJump();
            }
            const maxLift = u.height > 40.0 ? 24.0 : 9.2;
            p.vy = Math.min(maxLift, p.vy + (u.height > 40.0 ? 48.0 : 24.0) * dt);
            p.stamina = Math.min(1.0, p.stamina + dt * 0.45);
            break;
          }
        }
      }
      // Interactive Floating Anemo Aerial Boost Rings (glide through -> exhilarating speed burst + lift + stamina!)
      for (const ring of ANEMO_BOOST_RINGS) {
        const lastT = this._ringCooldowns.get(ring.id) ?? -99;
        if (elapsed - lastT < 2.2) continue;
        const dRing = Math.hypot(p.x - ring.x, (p.y + 0.9) - ring.y, p.z - ring.z);
        if (dRing < ring.r + 1.05 && !p.grounded) {
          this._ringCooldowns.set(ring.id, elapsed);
          p.gliding = true;
          p.boostTimer = 1.65;
          p.vy = Math.max(p.vy, 1.35);
          p.stamina = Math.min(1.0, p.stamina + 0.28);
          p.staminaExhausted = false;
          const bDirX = Math.sin(p.yaw), bDirZ = Math.cos(p.yaw);
          const boostSpd = Math.max(16.8, glideBase * 1.55);
          p.vx = bDirX * boostSpd;
          p.vz = bDirZ * boostSpd;
          this._spawnResonanceBurst(ring.x, ring.y, ring.z, 18);
          this.sound?.playGliderOpen ? this.sound.playGliderOpen() : this.sound?.playJump();
          this.onNotify?.('风环加速 · 乘风破云！');
        }
      }

      // High-altitude cliff launch updraft auto-glide safety (running straight off 50m/285m/630m deck spreads wings smoothly!)
      if (!p.grounded && !p.gliding && !p.manualFolded && !inUpdraft && p.vy < -6.2 && p.y - groundY > 12.0 && p.stamina > 0.12) {
        p.gliding = true;
        p.vy = Math.max(p.vy, -1.8);
        this._spawnResonanceBurst(p.x, p.y + 1.1, p.z, 10);
        this.sound?.playGliderOpen ? this.sound.playGliderOpen() : this.sound?.playJump();
      }

      if (!inUpdraft) {
        if (p.fishingPose > 0.01) {
    const fp = clamp(p.fishingPose, 0, 1);
    const pull = clamp(p.fishingPull || 0, 0, 1);
    armLRx = (-1.15 - pull * 0.42) * fp;
    armRRx = (-1.22 - pull * 0.46) * fp;
    armLRz = -0.22 * fp;
    armRRz = 0.16 * fp;
    legLRx = 0.05;
    legRRx = -0.05;
  } else if (p.gliding) {
          p.vy = Math.max(-2.12, p.vy - 9.0 * dt);
        } else {
          p.vy -= 22.0 * dt;
        }
      }
      p.y += p.vy * dt;

      const snapTol = (deckInfo.bridge?.linear || groundY > sampleTerrainHeight(p.x, p.z) + 1.5) ? 0.62 : 0.36;
      if (p.y <= groundY) {
        if (!wasGrounded && p.vy < -4.0) {
          p.landSquash = 0.24;
          this.sound?.playLand(clamp(-p.vy / 12.0, 0.3, 1.0));
        }
        p.y = groundY;
        p.vy = 0;
        p.grounded = true;
        p.gliding = false;
        p.manualFolded = false;
        p.coyoteTimer = 0.14;
      } else {
        if (wasGrounded && p.y - groundY < snapTol && p.vy <= 0) {
          p.y = groundY;
          p.vy = 0;
          p.grounded = true;
          p.gliding = false;
          p.coyoteTimer = 0.14;
        } else {
          p.grounded = false;
          p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
        }
      }
      p.gliderOpen += ((p.gliding ? 1.0 : 0.0) - p.gliderOpen) * Math.min(1, dt * 11.0);

      p.speed = Math.hypot(p.vx, p.vz);
      p.surface = getSurfaceType(p.x, p.z, p.y);
      p.landSquash *= Math.max(0, 1 - dt * 11);
      const targetTilt = p.grounded ? clamp(p.speed / 13.5, 0, 1) * (canSprint ? 0.22 : 0.10) : 0.05;
      p.sprintTilt += (targetTilt - p.sprintTilt) * Math.min(1, dt * 8);

      if (p.grounded && p.speed > 0.65) {
        p.gaitPhase += dt * (p.speed * 1.48);
        this.sound?.playFootstep(canSprint, p.surface);
      } else {
        p.gaitPhase += dt * 1.2;
      }

      // Dynamic lakeside water shimmer proximity audio (throttled every ~6 frames)
      this._waterProxTick = (this._waterProxTick + 1) % 6;
      if (this._waterProxTick === 0 && this.sound?.setWaterProximity) {
        const dLake = Math.abs(Math.hypot(p.x, p.z) - 24.0);
        const dWaterfall = Math.hypot(p.x + 9.0, p.z + 86.0);
        const proxLake = clamp(1.0 - Math.max(0, dLake - 12.0) / 24.0, 0, 1);
        const proxWf = clamp(1.0 - dWaterfall / 26.0, 0, 1);
        this.sound.setWaterProximity(Math.max(proxLake, proxWf));
      }

      // Footstep energy dust, wading splashes & Symmetrical Dual Wingtip Anemo Glide Contrails!
      if ((p.grounded && (p.speed > 8.2 || (p.surface === 'water' && p.speed > 2.0))) || p.gliding) {
        this._trailSpawnAcc += dt;
        const interval = p.gliding ? (p.boostTimer > 0 ? 0.025 : 0.042) : 0.05;
        if (this._trailSpawnAcc >= interval) {
          this._trailSpawnAcc = 0;
          if (p.fishingPose > 0.01) {
    const fp = clamp(p.fishingPose, 0, 1);
    const pull = clamp(p.fishingPull || 0, 0, 1);
    armLRx = (-1.15 - pull * 0.42) * fp;
    armRRx = (-1.22 - pull * 0.46) * fp;
    armLRz = -0.22 * fp;
    armRRz = 0.16 * fp;
    legLRx = 0.05;
    legRRx = -0.05;
  } else if (p.gliding) {
            // Spawn twin Anemo breeze contrails streaming off LEFT & RIGHT solid Wind Glider wingtips!
            const wx = Math.cos(p.yaw) * 1.32, wz = -Math.sin(p.yaw) * 1.32;
            const bx = -Math.sin(p.yaw) * 0.55, bz = -Math.cos(p.yaw) * 0.55;
            for (const s of [-1, 1]) {
              this._trailParticles.push({
                x: p.x + wx * s + bx,
                y: p.y + 1.32 + (Math.random() - 0.5) * 0.08,
                z: p.z + wz * s + bz,
                vx: -p.vx * 0.08,
                vy: 0.12,
                vz: -p.vz * 0.08,
                age: 0,
              });
              if (this._trailParticles.length > 46) this._trailParticles.shift();
            }
          } else {
            this._trailParticles.push({
              x: p.x + (Math.random() - 0.5) * 0.36,
              y: p.y + 0.12,
              z: p.z + (Math.random() - 0.5) * 0.36,
              vx: -p.vx * 0.12,
              vy: 0.34,
              vz: -p.vz * 0.12,
              age: 0,
            });
            if (this._trailParticles.length > 46) this._trailParticles.shift();
          }
        }
      }
    }

    for (let i = this._trailParticles.length - 1; i >= 0; i--) {
      const tp = this._trailParticles[i];
      tp.age += dt * 1.45;
      tp.x += (tp.vx || 0) * dt;
      tp.y += (tp.vy !== undefined ? tp.vy : 0.32) * dt;
      tp.z += (tp.vz || 0) * dt;
      if (tp.age >= 1.0) this._trailParticles.splice(i, 1);
    }
    this.trailCount = this._trailParticles.length;
    for (let i = 0; i < this.trailCount; i++) {
      const tp = this._trailParticles[i];
      this.trailData[i * 4 + 0] = tp.x;
      this.trailData[i * 4 + 1] = tp.y;
      this.trailData[i * 4 + 2] = tp.z;
      this.trailData[i * 4 + 3] = tp.age;
    }

    // Biome detection & Genshin-style Biome Discovery banner + stinger
    const newZone = this._detectZoneId(p.x, p.z);
    if (newZone !== this.currentZoneId) {
      this.currentZoneId = newZone;
      this.zoneDiscoverySeq++;
      this.sound?.playBiomeDiscover?.();
    }

    // Proximity detection: 72 Article Monoliths + 5 District Shrines (3D altitude-aware so flying 45m above never triggers!)
    let bestTarget = null;
    let bestDist = 4.9;
    for (const m of this.monoliths) {
      const d = Math.hypot(p.x - m.x, p.z - m.z);
      const dy = Math.abs(p.y - m.y);
      const wantsHl = d < 6.5 && dy < 5.5 ? 1.0 : 0.0;
      m.highlight += (wantsHl - m.highlight) * Math.min(1, dt * 8);
      if (d < bestDist && dy < 4.2 && m.post) {
        bestDist = d;
        bestTarget = { type: 'post', monolith: m, dist: d };
      }
    }
    if (!bestTarget && this.hostNpc) {
      const npc = this.hostNpc;
      const d = Math.hypot(p.x - npc.x, p.z - npc.z);
      if (d < 4.5 && Math.abs(p.y - npc.y) < 3.5) {
        bestTarget = { type: 'npc', npc, dist: d };
      }
    }
    if (!bestTarget && this.mcNpc) {
      const mc = this.mcNpc;
      const d = Math.hypot(p.x - mc.x, p.z - mc.z);
      if (d < 6.5 && Math.abs(p.y - mc.y) < 4.0) {
        bestTarget = { type: 'mc_npc', npc: mc, dist: d };
      }
    }
    if (!bestTarget) {
      for (const dock of FISHING_DOCKS) {
        const d = Math.hypot(p.x - dock.standX, p.z - dock.standZ);
        if (d < 4.6 && Math.abs(p.y - dock.standY) < 2.6) {
          bestTarget = { type: 'fishing_dock', dock, dist: d };
          break;
        }
      }
    }
    if (!bestTarget) {
      for (let i = 1; i < RPG_ZONES.length; i++) {
        const z = RPG_ZONES[i];
        const d = Math.hypot(p.x - z.x, p.z - z.z);
        const sy = sampleTerrainHeight(z.x, z.z);
        if (d < 5.4 && Math.abs(p.y - sy) < 4.8) {
          bestTarget = { type: 'shrine', zone: z, dist: d };
          break;
        }
      }
    }
    this.activeTarget = bestTarget;
    if (bestTarget?.type === 'post') {
      const slug = bestTarget.monolith.post.slug;
      if (slug !== this._lastNearSlug) {
        this._lastNearSlug = slug;
        this.sound?.playCrystalNear();
      }
    } else {
      this._lastNearSlug = null;
    }

    // Smooth Spring-Arm Orbit Camera with terrain, landmark & monolith occlusion pull-in
    const c = this.cam;
    c.dist += (c.targetDist - c.dist) * Math.min(1, dt * 8.0);
    const lookT = [p.x, p.y + 1.55, p.z];
    const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    const dirX = Math.sin(c.yaw) * cp, dirY = sp, dirZ = Math.cos(c.yaw) * cp;

    let safeDist = c.dist;
    for (let s = 1; s <= 10; s++) {
      const frac = s / 10;
      const dTry = c.dist * frac;
      const sx = lookT[0] + dirX * dTry;
      const sy = lookT[1] + dirY * dTry;
      const sz = lookT[2] + dirZ * dTry;
      const minCamY = Math.max(sampleWalkableHeight(sx, sz), WATER_Y) + 0.85;
      if (sy < minCamY) {
        safeDist = Math.min(safeDist, Math.max(2.6, dTry - 0.50));
        break;
      }
      // Pull spring-arm forward if ray hits a monolith pedestal or large landmark pillar!
      let hitSolid = false;
      for (const m of this.monoliths) {
        if (Math.hypot(sx - m.x, sz - m.z) < 1.25 * m.scale && sy < m.y + 3.2) {
          hitSolid = true;
          break;
        }
      }
      if (!hitSolid) {
        for (const col of this.worldColliders) {
          if (col.r >= 1.5 && Math.hypot(sx - col.x, sz - col.z) < col.r + 0.45) {
            hitSolid = true;
            break;
          }
        }
      }
      if (hitSolid) {
        safeDist = Math.min(safeDist, Math.max(2.8, dTry - 0.55));
        break;
      }
    }

    const desiredEye = [
      lookT[0] + dirX * safeDist,
      Math.max(lookT[1] + dirY * safeDist, Math.max(sampleWalkableHeight(lookT[0] + dirX * safeDist, lookT[2] + dirZ * safeDist), WATER_Y) + 0.72),
      lookT[2] + dirZ * safeDist,
    ];
    const damp = Math.min(1, dt * 11.5);
    c.eye[0] += (desiredEye[0] - c.eye[0]) * damp;
    c.eye[1] += (desiredEye[1] - c.eye[1]) * damp;
    c.eye[2] += (desiredEye[2] - c.eye[2]) * damp;
    c.eye[1] = Math.max(c.eye[1], Math.max(sampleWalkableHeight(c.eye[0], c.eye[2]), WATER_Y) + 0.65);
    c.target[0] += (lookT[0] - c.target[0]) * damp;
    c.target[1] += (lookT[1] - c.target[1]) * damp;
    c.target[2] += (lookT[2] - c.target[2]) * damp;
    const targetFov = p.boostTimer > 0 ? 68 : (p.gliding && p.y > 100.0 ? 61 : (p.speed > 9.5 ? 56 : 50));
    c.fov += (targetFov - c.fov) * Math.min(1, dt * 5.0);
  }

  getCamera() {
    if (this.fishing?.active) return this.fishing.getCamera();
    return this.cam;
  }

  getShadowData() {
    const p = this.player;
    const gy = sampleSupportHeight(p.x, p.z, p.y);
    const height = Math.max(0, p.y - gy);
    return {
      pos: [p.x, gy + 0.04, p.z],
      scale: clamp(0.95 - height * 0.14, 0.35, 0.95),
      alpha: clamp(0.55 - height * 0.12, 0.08, 0.55),
    };
  }

  getCharacterMatrices(elapsed = 0) {
    return computeAvatarMatrices(this.player, elapsed);
  }

  getPackedMonolithBuffer() {
    const out = this._packedMono;
    for (let i = 0; i < this.monoliths.length; i++) {
      const m = this.monoliths[i];
      const z = RPG_ZONES[m.zoneId] || RPG_ZONES[0];
      const isRead = m.post && this.exploredSlugs.has(m.post.slug) ? 1.0 : 0.0;
      const base = i * 10;
      out[base + 0] = m.x;
      out[base + 1] = m.y;
      out[base + 2] = m.z;
      out[base + 3] = m.scale;
      out[base + 4] = z.rgb[0];
      out[base + 5] = z.rgb[1];
      out[base + 6] = z.rgb[2];
      out[base + 7] = isRead;
      out[base + 8] = m.highlight;
      out[base + 9] = m.phase;
    }
    return out;
  }

  projectWorldLabels(viewProj, viewportW, viewportH) {
    const p = this.player;
    const activePostId = this.activeTarget?.type === 'post' ? this.activeTarget.monolith.id : -1;
    const candidates = [];
    for (const m of this.monoliths) {
      if (!m.post || m.id === activePostId) continue;
      const dist = Math.hypot(p.x - m.x, p.z - m.z);
      if (dist > 24.0) continue;

      const wx = m.x, wy = m.y + 4.05 * m.scale, wz = m.z;
      const cx = viewProj[0] * wx + viewProj[4] * wy + viewProj[8] * wz + viewProj[12];
      const cy = viewProj[1] * wx + viewProj[5] * wy + viewProj[9] * wz + viewProj[13];
      const cz = viewProj[2] * wx + viewProj[6] * wy + viewProj[10] * wz + viewProj[14];
      const cw = viewProj[3] * wx + viewProj[7] * wy + viewProj[11] * wz + viewProj[15];
      if (cw <= 0.25) continue;

      const ndcX = cx / cw, ndcY = cy / cw, ndcZ = cz / cw;
      if (ndcX < -0.90 || ndcX > 0.90 || ndcY < -0.82 || ndcY > 0.82 || ndcZ < -1 || ndcZ > 1) continue;

      candidates.push({
        monolith: m,
        dist,
        x: (ndcX * 0.5 + 0.5) * viewportW,
        y: (0.5 - ndcY * 0.5) * viewportH,
        isTarget: false,
        isExplored: this.exploredSlugs.has(m.post.slug),
      });
    }
    candidates.sort((a, b) => a.dist - b.dist);
    this.projectedLabels = candidates.slice(0, 3);
  }
}
