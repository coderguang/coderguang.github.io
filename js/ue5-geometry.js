/**
 * Procedural Genshin-Inspired UE5 Open-World 3D Geometry Generators (260m x 260m)
 * Zero external assets; deterministic heightfield, Starfell Lake, waterfall, 3 arched bridges,
 * wooden pier, pavilion, windmill, ruin arches, stone lanterns, 240 instanced trees,
 * 72 mossy boulders & karst pillars, and 8,400 wind-swaying grass & wildflower tufts.
 *
 * Vertex layout across static/character/monolith meshes:
 *   loc 0: positions (vec3)
 *   loc 1: normals   (vec3)
 *   loc 2: uvs       (vec2)
 *   loc 3: meta      (vec4: x=partId/seed, y=materialId, z=emissiveMask/t, w=cavityAO)
 *
 * Material IDs:
 *   0 = Multi-Biome Open-World Terrain (grass/sand/cliffs/flagstone roads)
 *   1 = Floating Obsidian Armor Shards & Satellite Nodes
 *   2 = Brushed Titanium / Gold Gyroscope Rings
 *   3 = Central Incandescent Server Core
 *   4 = District Waypoint Shrines & Carved Stone
 *   7 = Playable RPG Character Armor
 *   8 = Playable RPG Character Energy Cape
 *   9 = Article Monolith Pedestals & Crystals
 *  10 = Mossy Boulders & Liyue Karst Pillars (instanced)
 *  11 = Warm Weathered Wood (Bridges, Pier, Windmill Blades)
 *  12 = Carved Pale Mondstadt Stone & Pavilion Roofs
 *  13 = Warm Amber Stone Lantern Core (emissive)
 */

export const WORLD_SIZE = 2600.0;
export const PLAYABLE_RADIUS = 1140.0;
export const PLAYER_HEIGHT = 1.80; // Traveler rig height: 300x = 540.0m (Everest Peak), 350x = 630.0m (Summit Deck!)
export const EVEREST_CX = -420.0;
export const EVEREST_CZ = -560.0;
export const EVEREST_PEAK_Y = 540.0; // 300 * 1.80m
export const EVEREST_DECK_Y = 630.0; // 350 * 1.80m
export const WATER_Y = -0.80;
export const POND_Y = 3.80;
export const WADE_FLOOR_Y = -1.62;
export const SPAWN_POS = { x: 0.0, z: 33.5 };

export const BRIDGE_DEFS = [
  // Bridge 0: South Stone Arch Bridge (Spawn overlook -> Central Blossom Island)
  { id: 0, name: '南岸石拱桥', ax: 0.0, az: 11.4, bx: 0.0, bz: 36.2, halfW: 2.35, arch: 2.35, mat: 'stone', flatY: null },
  // Bridge 1: NE Timber Arch Footbridge -> Qinglan Meadow
  { id: 1, name: '青岚木栈桥', ax: 11.0, az: -3.55, bx: 35.4, bz: -11.5, halfW: 2.05, arch: 1.45, mat: 'wood', flatY: null },
  // Bridge 2: NW Timber Arch Footbridge -> Lakeside Cove
  { id: 2, name: '碧波曲木桥', ax: -9.3, az: -6.75, bx: -32.2, bz: -23.4, halfW: 2.05, arch: 1.45, mat: 'wood', flatY: null },
  // Pier 3: NW Flat Wooden Pier jutting over Starfell Lake (Fishing Dock #3)
  { id: 3, name: '碧波木栈钓台', ax: -39.2, az: -13.5, bx: -24.4, bz: -8.9, halfW: 2.05, arch: 0.0, mat: 'wood', flatY: WATER_Y + 0.56, isFishingDock: true },
  // Flight 1 (id 4): Lower Stone Mountain Stairway (Northern Ring Trail y=5.2m -> Mid-Landing 1 y=20.0m)
  { id: 4, name: '摘星初阶', ax: 44.0, az: -64.0, bx: 62.6, bz: -77.5, halfW: 2.35, arch: 0.0, mat: 'stone', yA: 5.2, yB: 20.0, linear: true },
  // Mid-Landing 1 (id 5): Lakeview Stone Switchback Terrace (y=20.0m)
  { id: 5, name: '望湖石台', ax: 65.8, az: -77.0, bx: 60.2, bz: -84.4, halfW: 3.35, arch: 0.0, mat: 'stone', flatY: 20.0, isLanding: true },
  // Flight 2 (id 6): Mid Cloud-Mist Mountain Skyway (y=20.0m -> Mid-Landing 2 y=35.0m)
  { id: 6, name: '云岚中阶', ax: 60.0, az: -84.2, bx: 40.2, bz: -97.2, halfW: 2.35, arch: 0.0, mat: 'stone', yA: 20.0, yB: 35.0, linear: true },
  // Mid-Landing 2 (id 7): Cloud-Mist Overlook Switchback Terrace (y=35.0m)
  { id: 7, name: '云岚观景台', ax: 40.8, az: -96.8, bx: 34.4, bz: -102.2, halfW: 3.35, arch: 0.0, mat: 'stone', flatY: 35.0, isLanding: true },
  // Flight 3 (id 8): Upper Celestial Summit Stairway (y=35.0m -> Skyward Gliding Sanctuary East Edge y=50.0m)
  { id: 8, name: '凌云天阶', ax: 34.6, az: -101.8, bx: 16.5, bz: -103.5, halfW: 2.35, arch: 0.0, mat: 'stone', yA: 35.0, yB: 50.0, linear: true },
  // Lakeside Summit Sanctuary (id 9): y=50.0m (50.8m above Starfell Lake!)
  { id: 9, name: '摘星凌云高台', ax: 12.0, az: -105.5, bx: 5.0, bz: -83.5, halfW: 4.75, arch: 0.0, mat: 'wood', flatY: 50.0, openTip: true, customArch: true },
  // 10x World-Edge Panoramic Overlook Sanctuary (id 10): y=285.0m overlooking the ENTIRE 2600m continent & Everest!
  { id: 10, name: '天际边缘高台', ax: 0.0, az: 960.0, bx: 0.0, bz: 924.0, halfW: 7.4, arch: 0.0, mat: 'wood', flatY: 285.0, openTip: true, customArch: true },
  // Walkable Edge Rim Stairway (id 11): South Ridge Slope (256m) -> Edge Overlook Sanctuary (285m)
  { id: 11, name: '天际登山石阶', ax: 28.0, az: 976.0, bx: 7.4, bz: 956.0, halfW: 2.8, arch: 0.0, mat: 'stone', yA: 256.0, yB: 285.0, linear: true },
  // Mount Everest 540m (300x) -> 630m (350x) 3-Flight Walkable Cloud-Spire Skyway + Supreme Summit Deck!
  { id: 12, name: '珠峰天梯初阶', ax: -432.0, az: -560.0, bx: -454.0, bz: -580.0, halfW: 2.6, arch: 0.0, mat: 'stone', yA: 540.0, yB: 570.0, linear: true },
  { id: 13, name: '珠峰云亭一阶', ax: -457.0, az: -579.0, bx: -451.0, bz: -587.0, halfW: 3.8, arch: 0.0, mat: 'stone', flatY: 570.0, isLanding: true },
  { id: 14, name: '珠峰天梯中阶', ax: -451.0, az: -587.0, bx: -424.0, bz: -600.0, halfW: 2.6, arch: 0.0, mat: 'stone', yA: 570.0, yB: 600.0, linear: true },
  { id: 15, name: '珠峰云亭二阶', ax: -425.0, az: -602.0, bx: -416.0, bz: -598.0, halfW: 3.8, arch: 0.0, mat: 'stone', flatY: 600.0, isLanding: true },
  { id: 16, name: '珠峰凌霄终阶', ax: -417.0, az: -598.0, bx: -420.5, bz: -562.5, halfW: 2.6, arch: 0.0, mat: 'stone', yA: 600.0, yB: 630.0, linear: true },
  { id: 17, name: '珠峰350层云巅台', ax: -420.0, az: -562.0, bx: -400.0, bz: -535.0, halfW: 7.2, arch: 0.0, mat: 'wood', flatY: 630.0, openTip: true, customArch: true },
  // 3 Additional Scenic Wooden Lakeside Fishing Docks ringing Central Starfell Lake!
  { id: 18, name: '樱岛南湾钓台', ax: 6.4, az: 7.7, bx: 10.6, bz: 12.7, halfW: 2.15, arch: 0.0, mat: 'wood', flatY: WATER_Y + 0.56, isFishingDock: true },
  { id: 19, name: '北岸观瀑钓台', ax: 3.4, az: -10.5, bx: 5.7, bz: -17.6, halfW: 2.15, arch: 0.0, mat: 'wood', flatY: WATER_Y + 0.56, isFishingDock: true },
  { id: 20, name: '落霞西湾钓台', ax: -20.8, az: 26.6, bx: -16.4, bz: 21.0, halfW: 2.15, arch: 0.0, mat: 'wood', flatY: WATER_Y + 0.56, isFishingDock: true },
];

/**
 * 4 Walkable Scenic Fishing Docks ringing the Central River (Starfell Lake)
 * Each dock provides a wooden casting deck, lantern, creel basket, and rich fish schools directly ahead.
 */
export const FISHING_DOCKS = [
  { id: 'dock_south_island', bridgeId: 18, name: '樱岛南湾钓台', desc: '星落湖心岛东南岸 · 锦鲤云集' },
  { id: 'dock_north_falls',  bridgeId: 19, name: '北岸观瀑钓台', desc: '遥望北岭飞瀑彩虹 · 碧玉仙鱼出没' },
  { id: 'dock_nw_pier',      bridgeId: 3,  name: '碧波木栈钓台', desc: '扁舟木屋旁长栈桥 · 鱼群跃水频频' },
  { id: 'dock_sw_sunset',    bridgeId: 20, name: '落霞西湾钓台', desc: '星落西南静谧水湾 · 晚霞星辉龙鱼' },
].map((meta) => {
  const b = BRIDGE_DEFS.find((item) => item.id === meta.bridgeId);
  const dx = b.bx - b.ax;
  const dz = b.bz - b.az;
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len;
  const uz = dz / len;
  const standX = b.bx - ux * 1.15;
  const standZ = b.bz - uz * 1.15;
  const waterX = b.bx + ux * 5.2;
  const waterZ = b.bz + uz * 5.2;
  return {
    ...meta,
    x: b.bx,
    y: WATER_Y + 0.56,
    z: b.bz,
    standX,
    standY: WATER_Y + 0.56,
    standZ,
    tpX: b.bx - ux * 2.5,
    tpZ: b.bz - uz * 2.5,
    waterX,
    waterZ,
    dirX: ux,
    dirZ: uz,
    yaw: Math.atan2(ux, uz),
  };
});

export const DISTRICT_ANCHORS = [
  { id: 0, x: 0.0, z: 0.0 },
  { id: 1, x: 0.0, z: -76.0 },
  { id: 2, x: 72.28, z: -23.48 },
  { id: 3, x: 44.67, z: 61.49 },
  { id: 4, x: -44.67, z: 61.49 },
  { id: 5, x: -72.28, z: -23.48 },
];

// 5 Interactive Swirling Genshin Anemo Updraft Wind Currents (walk in -> launch skyward & auto-glide!)
export const ANEMO_UPDRAFTS = [
  { x: 10.6, z: 4.4, radius: 2.5, height: 12.5 },      // Blossom Island SE overlook (-> Sanctuary Crown Ring!)
  { x: 69.5, z: -24.5, radius: 2.6, height: 16.5 },    // Qinglan Windmill Hill (-> Windmill Roof!)
  { x: -14.5, z: -75.0, radius: 2.5, height: 14.5 },   // Northern Waterfall Overlook (-> Gazebo Roof!)
  { x: -39.5, z: -9.5, radius: 2.5, height: 15.0 },    // Lakeside Cottage Lawn (-> Cottage Pitched Roof!)
  { x: -421.5, z: -541.0, radius: 3.6, height: 104.0 },// Mount Everest 540m Peak (-> Rides straight up to 630m 350x Deck!)
];

// Floating Genshin Aerial Anemo Boost Rings arcing down from 50m Lakeside Deck, 220m Edge Deck & 630m Everest!
export const ANEMO_BOOST_RINGS = [
  // Starfell 50m Deck -> Blossom Island
  { id: 0, x: 3.4,  y: 47.0, z: -74.0, r: 3.3, yaw: Math.atan2(-2.0, 18.0) },
  { id: 1, x: 1.4,  y: 40.5, z: -56.0, r: 3.4, yaw: Math.atan2(-2.2, 19.0) },
  { id: 2, x: -0.8, y: 31.8, z: -37.0, r: 3.5, yaw: Math.atan2(-1.4, 18.5) },
  { id: 3, x: -1.8, y: 21.5, z: -18.5, r: 3.6, yaw: Math.atan2(-0.8, 18.5) },
  // 285m Edge Overlook Sanctuary -> North toward Starfell Lake
  { id: 4, x: 0.0,  y: 274.0, z: 896.0, r: 5.4, yaw: Math.PI },
  { id: 5, x: 0.0,  y: 242.0, z: 812.0, r: 5.8, yaw: Math.PI },
  { id: 6, x: 0.0,  y: 195.0, z: 690.0, r: 6.2, yaw: Math.PI },
  // 630m Mount Everest 350x Supreme Sky-Deck -> SE across snow massif & cloud sea toward Starfell Lake!
  { id: 7,  x: -385.0, y: 616.0, z: -514.0, r: 5.6, yaw: Math.atan2(20.0, 27.0) },
  { id: 8,  x: -342.0, y: 562.0, z: -456.0, r: 6.2, yaw: Math.atan2(20.0, 27.0) },
  { id: 9,  x: -285.0, y: 478.0, z: -380.0, r: 6.8, yaw: Math.atan2(20.0, 27.0) },
  { id: 10, x: -215.0, y: 368.0, z: -285.0, r: 7.2, yaw: Math.atan2(20.0, 27.0) },
  { id: 11, x: -140.0, y: 245.0, z: -185.0, r: 7.5, yaw: Math.atan2(20.0, 27.0) },
];

function smoothstep(e0, e1, v) {
  const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0)));
  return t * t * (3.0 - 2.0 * t);
}

export function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function noise2(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x, y) {
  let val = 0, amp = 0.5, freq = 1.0;
  for (let i = 0; i < 4; i++) {
    val += amp * noise2(x * freq, y * freq);
    freq *= 2.04;
    amp *= 0.48;
  }
  return val;
}

function ridgedFbm(x, y) {
  let val = 0, amp = 0.55, freq = 1.0;
  for (let i = 0; i < 4; i++) {
    const n = 1.0 - Math.abs(noise2(x * freq, y * freq) * 2.0 - 1.0);
    val += amp * n * n;
    freq *= 2.08;
    amp *= 0.46;
  }
  return val;
}

export function sampleRoadAndPlazaMask(x, z) {
  const r = Math.hypot(x, z);
  const ang = Math.atan2(z, x);

  const islandR = 14.2 + 1.6 * Math.cos(ang * 3.0 + 0.4) + 0.9 * Math.sin(ang * 5.0);
  const lakeR = 31.2 + 6.5 * Math.cos(ang * 2.0 + 0.75) + 4.2 * Math.sin(ang * 3.0 - 0.35) + 4.6 * (fbm(x * 0.042, z * 0.042) - 0.5);
  const islandMask = 1.0 - smoothstep(islandR - 3.2, islandR + 2.6, r);
  const outerShoreMask = smoothstep(lakeR - 4.2, lakeR + 5.2, r);

  // 5 Winding radial trails leading to outer District Shrines
  let trailMask = 0.0;
  for (let k = 0; k < 5; k++) {
    const tk = -Math.PI * 0.5 + k * ((Math.PI * 2) / 5);
    const sway = Math.sin(r * 0.11 + k * 1.7) * 0.072 * smoothstep(38.0, 76.0, r);
    const dAng = Math.abs(Math.atan2(Math.sin(ang - (tk + sway)), Math.cos(ang - (tk + sway))));
    const perp = r * Math.sin(Math.min(dAng, Math.PI * 0.5));
    const m = (1.0 - smoothstep(2.4, 5.1, perp)) * smoothstep(34.0, 42.0, r) * (1.0 - smoothstep(82.0, 92.0, r));
    if (m > trailMask) trailMask = m;
  }

  // South Spawn Promenade connecting Bridge 0 to the South Ring Road
  const spawnProm = (1.0 - smoothstep(2.5, 5.4, Math.abs(x))) * smoothstep(33.0, 38.0, z) * (1.0 - smoothstep(68.0, 82.0, z));
  if (spawnProm > trailMask) trailMask = spawnProm;

  // Scenic circumferential ring trail at r ~ 76m
  const ringR = 76.0 + 3.8 * Math.sin(ang * 5.0);
  const ringTrail = (1.0 - smoothstep(2.7, 5.8, Math.abs(r - ringR))) * outerShoreMask;
  if (ringTrail > trailMask) trailMask = ringTrail;

  // 6 Biome Plazas
  let plazaMask = islandMask * 0.92;
  for (let k = 1; k < DISTRICT_ANCHORS.length; k++) {
    const a = DISTRICT_ANCHORS[k];
    const dZ = Math.hypot(x - a.x, z - a.z);
    const pm = 1.0 - smoothstep(9.5, 16.5, dZ);
    if (pm > plazaMask) plazaMask = pm;
  }

  return {
    roadMask: Math.min(1.0, Math.max(trailMask, plazaMask * 0.72)),
    flatMask: Math.min(1.0, Math.max(trailMask, plazaMask)),
    islandMask,
    outerShoreMask,
    islandR,
    lakeR,
  };
}

/**
 * Natural Genshin-style Open-World heightfield:
 * - Central Blossom Island surrounded by organic Starfell Emerald Lake
 * - Rolling sunlit meadows, wooded hills, Northern Waterfall Cliff & Plunge Pool
 * - Layered Liyue-inspired terraced karst mountain perimeter
 */
export function sampleTerrainHeight(x, z) {
  const r = Math.hypot(x, z);
  const { flatMask, islandMask, outerShoreMask, islandR, lakeR } = sampleRoadAndPlazaMask(x, z);
  const inLakeChannel = Math.max(0.0, 1.0 - islandMask) * (1.0 - outerShoreMask);

  // Lakebed: gentle sandy shallows near shores -> -3.45m deep turquoise basin
  const channelMid = smoothstep(islandR, islandR + 6.0, r) * (1.0 - smoothstep(lakeR - 6.5, lakeR, r));
  const lakeBedY = -0.58 - 1.12 * inLakeChannel - 1.75 * channelMid;
  const islandY = 0.82 * islandMask * (1.0 - smoothstep(islandR - 4.8, islandR, r) * 0.62);

  // Basin rolling hills (+0.42m .. +12.5m, walkable slopes <= 23 deg inside r <= 94m)
  const hillBase = outerShoreMask * (0.42 + 4.4 * smoothstep(36.0, 92.0, r));
  const warpX = fbm(x * 0.028 + 5.1, z * 0.028 - 3.4) * 5.0;
  const warpZ = fbm(x * 0.028 - 8.2, z * 0.028 + 6.7) * 5.0;
  const hills =
    (fbm((x + warpX) * 0.026, (z + warpZ) * 0.026) * 8.8 + ridgedFbm(x * 0.022, z * 0.022) * 3.4) *
    outerShoreMask *
    (1.0 - 0.86 * flatMask);

  // Northern Highland Plunge Pool (-8, -86) & winding creek feeding Starfell Lake + Waterfall Cliff
  const dPool = Math.hypot(x + 9.0, z + 86.0);
  const poolCarve = (1.0 - smoothstep(5.5, 12.5, dPool)) * 2.8;
  let creekCarve = 0.0;
  if (z < -30.0 && z > -86.0) {
    const cx = -9.0 * ((z + 31.0) / -55.0) + 4.8 * Math.sin((z + 31.0) * 0.095);
    creekCarve = (1.0 - smoothstep(1.6, 4.5, Math.abs(x - cx))) * 1.15 * (1.0 - flatMask * 0.75);
  }
  const wfCliff = Math.exp(-Math.pow(Math.hypot((x + 9.5) * 0.072, (z + 106.0) * 0.11), 2)) * 17.5;

  // Towering Starsnatch Peak (摘星峰) karst spire behind the y=50m Lakeside Gliding Sanctuary!
  const dPeak = Math.hypot((x - 16.0) * 0.056, (z + 121.0) * 0.064);
  const starsnatchPeak = Math.exp(-dPeak * dPeak) * 26.0;

  // Inner scenic valley foothill ring (r = 92..195m) gently cradling Starfell Valley before opening into 10x continent!
  const innerRim = smoothstep(92.0, 126.0, r) * (1.0 - smoothstep(140.0, 225.0, r));
  let rimH = innerRim * (17.5 + ridgedFbm(x * 0.03, z * 0.03) * 21.0) + starsnatchPeak;
  if (innerRim > 0.0) {
    const step = 3.2;
    const t = rimH / step;
    const fl = Math.floor(t);
    const fr = t - fl;
    const ss =
      fr < 0.28
        ? (fr / 0.28) * 0.16
        : fr > 0.78
          ? 0.84 + ((fr - 0.78) / 0.22) * 0.16
          : 0.16 + ((fr - 0.28) / 0.50) * 0.68;
    rimH = (fl + ss) * step;
  }

  // 10x Expanded Continental Basin (r = 160..1300m): sweeping sunlit alpine valleys, karst ranges & outer horizon rim!
  const macroMask = smoothstep(155.0, 285.0, r);
  const macroHills = macroMask * (
    12.0 +
    fbm(x * 0.0028 + 3.1, z * 0.0028 - 4.7) * 58.0 +
    ridgedFbm(x * 0.0042 - 1.4, z * 0.0042 + 2.3) * 76.0 * smoothstep(260.0, 740.0, r)
  );
  const outerWall = smoothstep(970.0, 1280.0, r) * (115.0 + ridgedFbm(x * 0.006, z * 0.006) * 145.0);

  // Far-South Panoramic Edge Promontory (天际边缘峰, (0, 985)) supporting the y=220m World-Edge Gliding Sanctuary!
  const dEdge = Math.hypot((x - 0.0) * 0.0048, (z - 985.0) * 0.0062);
  const edgePeak = Math.exp(-dEdge * dEdge) * 168.0;

  // Two carved 10x outer-continent glacial alpine lake basins (visible sparkling from 630m Everest & 285m Edge Deck!)
  const dLk1 = Math.hypot((x + 210.0) / 72.0, (z + 250.0) / 52.0);
  const dLk2 = Math.hypot((x - 230.0) / 86.0, (z - 440.0) / 60.0);
  const lk1Mask = 1.0 - smoothstep(0.62, 1.18, dLk1);
  const lk2Mask = 1.0 - smoothstep(0.62, 1.18, dLk2);

  let landY = hillBase + hills + wfCliff + rimH + macroHills + outerWall + edgePeak - poolCarve - creekCarve;
  if (lk1Mask > 0.0) landY = landY * (1.0 - lk1Mask) + (40.5 - lk1Mask * 2.5) * lk1Mask;
  if (lk2Mask > 0.0) landY = landY * (1.0 - lk2Mask) + (42.5 - lk2Mask * 2.5) * lk2Mask;

  // COLOSSAL SNOW-CAPPED MOUNT EVEREST (珠穆朗玛峰, (-420, -560)): EXACTLY 540.0m PEAK = 300x PLAYER HEIGHT!
  const dEv = Math.hypot(x - EVEREST_CX, z - EVEREST_CZ);
  if (dEv < 490.0) {
    const evAng = Math.atan2(z - EVEREST_CZ, x - EVEREST_CX);
    const evRidge = 1.0 + 0.14 * Math.cos(evAng * 3.0 + 0.45) + 0.055 * Math.sin(evAng * 5.0 - 0.7);
    const evNorm = Math.max(0.0, 1.0 - dEv / (440.0 * evRidge));
    const evBody = Math.pow(evNorm, 1.45) * 535.0 + Math.pow(evNorm, 1.12) * ridgedFbm(x * 0.0095, z * 0.0095) * 52.0;
    const evBlend = smoothstep(470.0, 260.0, dEv);
    landY = Math.max(landY, landY * (1.0 - evBlend * 0.75) + evBody);
    // Crisp flat snowy Everest Summit Plateau (radius ~22m) pinned at EXACTLY 540.0m (300x player height!)
    const summitFlat = 1.0 - smoothstep(21.0, 50.0, dEv);
    if (summitFlat > 0.0) {
      landY = landY * (1.0 - summitFlat) + EVEREST_PEAK_Y * summitFlat;
    }
  }

  return islandY + inLakeChannel * lakeBedY + outerShoreMask * landY;
}

export function sampleStructureDeck(x, z) {
  let bestY = null;
  let surface = null;
  let bridgeRef = null;
  let tVal = 0;
  let perpSigned = 0;

  for (const b of BRIDGE_DEFS) {
    const dx = b.bx - b.ax;
    const dz = b.bz - b.az;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len;
    const uz = dz / len;
    const relX = x - b.ax;
    const relZ = z - b.az;
    const t = (relX * ux + relZ * uz) / len;
    const signedPerp = relX * -uz + relZ * ux;
    const dPerp = Math.abs(signedPerp);
    if (t >= -0.03 && t <= 1.03 && dPerp <= b.halfW + 0.18) {
      const tc = Math.max(0, Math.min(1, t));
      const yA = b.yA ?? b.flatY ?? Math.max(sampleTerrainHeight(b.ax, b.az), WATER_Y + 0.56);
      const yB = b.yB ?? b.flatY ?? Math.max(sampleTerrainHeight(b.bx, b.bz), WATER_Y + 0.56);
      const blendT = b.linear ? tc : smoothstep(0, 1, tc);
      const deckY = yA + (yB - yA) * blendT + b.arch * Math.sin(tc * Math.PI);
      if (bestY === null || deckY > bestY) {
        bestY = deckY;
        surface = b.mat;
        bridgeRef = b;
        tVal = tc;
        perpSigned = signedPerp;
      }
    }
  }
  return { deckY: bestY, surface, bridge: bridgeRef, t: tVal, perpSigned };
}

export const WORLD_ROOFS = [];

/**
 * 3D Multi-Floor Walkable Support Height (Terrain + Bridges/Decks + Solid Building Rooftops!)
 * - Respects curY so players walk cleanly UNDERNEATH arches/gates/gazebos when below them,
 *   AND land solidly ON TOP OF every roof, eaves, pavilion, archway, windmill & spire when gliding/jumping onto them!
 */
export function sampleSupportHeight(x, z, curY = Infinity) {
  let bestY = sampleTerrainHeight(x, z);
  const r = Math.hypot(x, z);
  if (r < 46.0) bestY = Math.max(bestY, WADE_FLOOR_Y);

  // Bridges, switchback stairs & overhanging high-altitude gliding decks (respecting curY for overhangs!)
  for (const b of BRIDGE_DEFS) {
    const dx = b.bx - b.ax;
    const dz = b.bz - b.az;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len, uz = dz / len;
    const relX = x - b.ax, relZ = z - b.az;
    const t = (relX * ux + relZ * uz) / len;
    const dPerp = Math.abs(relX * -uz + relZ * ux);
    if (t >= -0.03 && t <= 1.03 && dPerp <= b.halfW + 0.18) {
      const tc = Math.max(0, Math.min(1, t));
      const yA = b.yA ?? b.flatY ?? Math.max(sampleTerrainHeight(b.ax, b.az), WATER_Y + 0.56);
      const yB = b.yB ?? b.flatY ?? Math.max(sampleTerrainHeight(b.bx, b.bz), WATER_Y + 0.56);
      const blendT = b.linear ? tc : smoothstep(0, 1, tc);
      const deckY = yA + (yB - yA) * blendT + b.arch * Math.sin(tc * Math.PI);
      if (deckY <= curY + 1.65 && deckY > bestY) {
        bestY = deckY;
      }
    }
  }

  // Solid 3D Building Rooftops, Pitched Gables, Conical Pavilion Roofs, Arch Lintels & Spire Crowns!
  for (const rf of WORLD_ROOFS) {
    let roofY = null;
    if (rf.kind === 'box') {
      const dx = x - rf.cx, dz = z - rf.cz;
      // Inverse of addRotatedBox(yaw): x = lx*c - lz*s, z = lx*s + lz*c => lx = dx*c + dz*s, lz = -dx*s + dz*c
      const c = Math.cos(rf.yaw), s = Math.sin(rf.yaw);
      const lx = dx * c + dz * s;
      const lz = -dx * s + dz * c;
      if (Math.abs(lx) <= rf.hx && Math.abs(lz) <= rf.hz) {
        const gable = rf.gableH ? rf.gableH * (1.0 - Math.abs(lz) / Math.max(rf.hz, 0.01)) : 0.0;
        roofY = rf.topY + gable;
      }
    } else if (rf.kind === 'cone') {
      const d = Math.hypot(x - rf.cx, z - rf.cz);
      if (d <= rf.r) {
        const flatR = rf.flatTopR || 0.0;
        const frac = d <= flatR ? 1.0 : Math.max(0.0, 1.0 - (d - flatR) / Math.max(rf.r - flatR, 0.01));
        roofY = rf.baseY + (rf.peakY - rf.baseY) * frac;
      }
    } else if (rf.kind === 'ring') {
      const d = Math.hypot(x - rf.cx, z - rf.cz);
      if (d >= rf.rIn && d <= rf.rOut) {
        roofY = rf.topY;
      }
    }
    if (roofY !== null && roofY <= curY + 1.45 && roofY > bestY) {
      bestY = roofY;
    }
  }
  return bestY;
}

export function sampleWalkableHeight(x, z) {
  const h = sampleTerrainHeight(x, z);
  const { deckY } = sampleStructureDeck(x, z);
  if (deckY !== null) return Math.max(h, deckY);
  // Gentle waist-deep buoyancy floor in Starfell Lake so explorer never drowns or gets stuck
  const r = Math.hypot(x, z);
  return r < 46.0 ? Math.max(h, WADE_FLOOR_Y) : h;
}

/**
 * Randomized Spawn Sector on the South Stone Arch Bridge Overlook (shared rules with blog WorldSyncHub)
 * - Sector centred on SPAWN_POS, radius 1.2..4.5m, opening toward -Z (north) +-70 deg
 * - Rejects points within 1.6m of the Blogger Host NPC, off the bridge deck / outside railings, or near water level
 * - Up to 12 rejection-sampling tries, then falls back to SPAWN_POS; yaw = PI +- 0.35 rad
 */
export const HOST_NPC_POS = { x: 2.35, z: 29.8 };
const SPAWN_SECTOR = { rMin: 1.2, rMax: 4.5, halfAngle: (70 * Math.PI) / 180, npcMinDist: 1.6, tries: 12 };
const SPAWN_BRIDGE = BRIDGE_DEFS[0];

export function IsValidSpawnPoint(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  if (Math.abs(x - SPAWN_BRIDGE.ax) > 1.95) return false;
  if (z < SPAWN_BRIDGE.az || z > SPAWN_BRIDGE.bz) return false;
  if (Math.hypot(x - HOST_NPC_POS.x, z - HOST_NPC_POS.z) < SPAWN_SECTOR.npcMinDist) return false;
  return sampleWalkableHeight(x, z) > WATER_Y + 0.3;
}

export function PickSpawnPoint(rng = Math.random) {
  const yaw = Math.PI + (rng() * 2 - 1) * 0.35;
  for (let i = 0; i < SPAWN_SECTOR.tries; i++) {
    // Area-uniform radius inside the annulus sector
    const r2min = SPAWN_SECTOR.rMin * SPAWN_SECTOR.rMin;
    const r2max = SPAWN_SECTOR.rMax * SPAWN_SECTOR.rMax;
    const r = Math.sqrt(r2min + rng() * (r2max - r2min));
    const a = (rng() * 2 - 1) * SPAWN_SECTOR.halfAngle;
    const x = SPAWN_POS.x + Math.sin(a) * r;
    const z = SPAWN_POS.z - Math.cos(a) * r;
    if (IsValidSpawnPoint(x, z)) {
      return { x, y: sampleWalkableHeight(x, z), z, yaw };
    }
  }
  return { x: SPAWN_POS.x, y: sampleWalkableHeight(SPAWN_POS.x, SPAWN_POS.z), z: SPAWN_POS.z, yaw };
}

/** Deterministic mulberry32 RNG seeded from any string (e.g. a peer id) so every client agrees on fallbacks */
export function MakeSeededRng(seedText = '') {
  let h = 2166136261 >>> 0;
  const s = String(seedText);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  let t = h || 0x9e3779b9;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let v = t;
    v = Math.imul(v ^ (v >>> 15), v | 1);
    v ^= v + Math.imul(v ^ (v >>> 7), v | 61);
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}

export function getBiomeIdAt(x, z) {
  const r = Math.hypot(x, z);
  if (r < 22.0) return 0;
  let best = 1;
  let bestD = Infinity;
  for (let i = 1; i < DISTRICT_ANCHORS.length; i++) {
    const d = Math.hypot(x - DISTRICT_ANCHORS[i].x, z - DISTRICT_ANCHORS[i].z);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

export function getSurfaceType(x, z, y) {
  const { deckY, surface } = sampleStructureDeck(x, z);
  if (deckY !== null && Math.abs(y - deckY) < 0.34) return surface;
  for (const rf of WORLD_ROOFS) {
    if (rf.kind === 'box') {
      const c = Math.cos(rf.yaw), s = Math.sin(rf.yaw);
      const dx = x - rf.cx, dz = z - rf.cz;
      const lx = dx * c + dz * s, lz = -dx * s + dz * c;
      if (Math.abs(lx) <= rf.hx && Math.abs(lz) <= rf.hz) {
        const ry = rf.topY + (rf.gableH ? rf.gableH * (1.0 - Math.abs(lz) / Math.max(rf.hz, 0.01)) : 0.0);
        if (Math.abs(y - ry) < 0.42) return rf.surface || 'stone';
      }
    } else if (rf.kind === 'cone') {
      const d = Math.hypot(x - rf.cx, z - rf.cz);
      if (d <= rf.r) {
        const flatR = rf.flatTopR || 0.0;
        const ry = rf.baseY + (rf.peakY - rf.baseY) * (d <= flatR ? 1.0 : Math.max(0.0, 1.0 - (d - flatR) / Math.max(rf.r - flatR, 0.01)));
        if (Math.abs(y - ry) < 0.42) return rf.surface || 'stone';
      }
    } else if (rf.kind === 'ring') {
      const d = Math.hypot(x - rf.cx, z - rf.cz);
      if (d >= rf.rIn && d <= rf.rOut && Math.abs(y - rf.topY) < 0.42) return rf.surface || 'stone';
    }
  }
  if (y <= WATER_Y + 0.08) return 'water';
  const { roadMask, islandMask } = sampleRoadAndPlazaMask(x, z);
  if (roadMask > 0.56 || islandMask > 0.78) return 'stone';
  return 'grass';
}

export function isNearBridgeOrPier(x, z, margin = 4.2) {
  for (const b of BRIDGE_DEFS) {
    const dx = b.bx - b.ax;
    const dz = b.bz - b.az;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len;
    const uz = dz / len;
    const t = ((x - b.ax) * ux + (z - b.az) * uz) / len;
    if (t < -0.08 || t > 1.08) continue;
    const dPerp = Math.abs((x - b.ax) * -uz + (z - b.az) * ux);
    if (dPerp <= b.halfW + margin) return true;
  }
  return false;
}

class MeshBuilder {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.uvs = [];
    this.meta = [];
  }

  addTriangle(p0, p1, p2, n0, n1, n2, uv0, uv1, uv2, partId, materialId, em0, em1, em2, ao0 = 1, ao1 = 1, ao2 = 1) {
    this.positions.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
    this.normals.push(n0[0], n0[1], n0[2], n1[0], n1[1], n1[2], n2[0], n2[1], n2[2]);
    this.uvs.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1]);
    this.meta.push(
      partId, materialId, em0, ao0,
      partId, materialId, em1, ao1,
      partId, materialId, em2, ao2
    );
  }

  addFlatTriangle(p0, p1, p2, partId, materialId, emissive = 0, ao = 1, uv0 = [0, 0], uv1 = [1, 0], uv2 = [1, 1]) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    const n = [nx / len, ny / len, nz / len];
    this.addTriangle(p0, p1, p2, n, n, n, uv0, uv1, uv2, partId, materialId, emissive, emissive, emissive, ao, ao, ao);
  }

  addBox(cx, cy, cz, sx, sy, sz, partId, matId, em = 0, ao = 0.95) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const v = [
      [cx - hx, cy - hy, cz - hz], [cx + hx, cy - hy, cz - hz],
      [cx + hx, cy + hy, cz - hz], [cx - hx, cy + hy, cz - hz],
      [cx - hx, cy - hy, cz + hz], [cx + hx, cy - hy, cz + hz],
      [cx + hx, cy + hy, cz + hz], [cx - hx, cy + hy, cz + hz],
    ];
    const q = (a, b, c, d, faceEm = em) => {
      this.addFlatTriangle(v[a], v[b], v[c], partId, matId, faceEm, ao);
      this.addFlatTriangle(v[a], v[c], v[d], partId, matId, faceEm, ao);
    };
    q(4, 5, 6, 7); // +Z front
    q(1, 0, 3, 2); // -Z back
    q(0, 4, 7, 3); // -X left
    q(5, 1, 2, 6); // +X right
    q(7, 6, 2, 3); // +Y top
    q(0, 1, 5, 4); // -Y bottom
  }

  addRotatedBox(cx, cy, cz, sx, sy, sz, yaw, partId, matId, em = 0, ao = 0.95) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const xf = (lx, ly, lz) => [cx + lx * c - lz * s, cy + ly, cz + lx * s + lz * c];
    const v = [
      xf(-hx, -hy, -hz), xf(hx, -hy, -hz), xf(hx, hy, -hz), xf(-hx, hy, -hz),
      xf(-hx, -hy, hz), xf(hx, -hy, hz), xf(hx, hy, hz), xf(-hx, hy, hz),
    ];
    const q = (a, b, cI, d) => {
      this.addFlatTriangle(v[a], v[b], v[cI], partId, matId, em, ao);
      this.addFlatTriangle(v[a], v[cI], v[d], partId, matId, em, ao);
    };
    q(4, 5, 6, 7);
    q(1, 0, 3, 2);
    q(0, 4, 7, 3);
    q(5, 1, 2, 6);
    q(7, 6, 2, 3);
    q(0, 1, 5, 4);
  }

  addPrism(cx, by, cz, rBot, rTop, h, sides, partId, matId, em = 0, ao = 0.95) {
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const b0 = [cx + Math.cos(a0) * rBot, by, cz + Math.sin(a0) * rBot];
      const b1 = [cx + Math.cos(a1) * rBot, by, cz + Math.sin(a1) * rBot];
      const t0 = [cx + Math.cos(a0) * rTop, by + h, cz + Math.sin(a0) * rTop];
      const t1 = [cx + Math.cos(a1) * rTop, by + h, cz + Math.sin(a1) * rTop];
      const u0 = i / sides, u1 = (i + 1) / sides;
      this.addFlatTriangle(b0, t1, b1, partId, matId, em, ao, [u0, 0], [u1, 1], [u1, 0]);
      this.addFlatTriangle(b0, t0, t1, partId, matId, em, ao, [u0, 0], [u0, 1], [u1, 1]);
      if (rTop > 0.001) {
        this.addFlatTriangle([cx, by + h, cz], t1, t0, partId, matId, em * 0.4, ao);
      }
      if (rBot > 0.001) {
        this.addFlatTriangle([cx, by, cz], b0, b1, partId, matId, 0, ao * 0.8);
      }
    }
  }

  addSphereCluster(cx, cy, cz, rx, ry, rz, partId, matId, windWeight, ao = 0.95, sub = 1) {
    // Subdivided octahedron blob with smooth radial normals for fluffy Genshin canopy shading
    let faces = [
      [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
      [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
      [[0, 1, 0], [0, 0, -1], [-1, 0, 0]],
      [[0, 1, 0], [-1, 0, 0], [0, 0, 1]],
      [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
      [[0, -1, 0], [0, 0, -1], [1, 0, 0]],
      [[0, -1, 0], [-1, 0, 0], [0, 0, -1]],
      [[0, -1, 0], [0, 0, 1], [-1, 0, 0]],
    ];
    for (let s = 0; s < sub; s++) {
      const next = [];
      for (const [a, b, c] of faces) {
        const ab = normalizeVec([(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5]);
        const bc = normalizeVec([(b[0] + c[0]) * 0.5, (b[1] + c[1]) * 0.5, (b[2] + c[2]) * 0.5]);
        const ca = normalizeVec([(c[0] + a[0]) * 0.5, (c[1] + a[1]) * 0.5, (c[2] + a[2]) * 0.5]);
        next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
      }
      faces = next;
    }
    for (const [a, b, c] of faces) {
      const toW = (v) => {
        const j = 1.0 + 0.10 * Math.sin(v[0] * 5.2 + v[2] * 4.3 + cx);
        return [cx + v[0] * rx * j, cy + v[1] * ry * j, cz + v[2] * rz * j];
      };
      const pa = toW(a), pb = toW(b), pc = toW(c);
      // Soft upward-biased fluffy normals so anime lighting wraps smoothly across foliage
      const softN = (v) => normalizeVec([v[0] * 0.78, v[1] * 0.82 + 0.34, v[2] * 0.78]);
      const shadeA = Math.max(0.22, Math.min(1.0, 0.58 + a[1] * 0.42));
      const shadeB = Math.max(0.22, Math.min(1.0, 0.58 + b[1] * 0.42));
      const shadeC = Math.max(0.22, Math.min(1.0, 0.58 + c[1] * 0.42));
      this.addTriangle(
        pa, pb, pc,
        softN(a), softN(b), softN(c),
        [shadeA, windWeight], [shadeB, windWeight], [shadeC, windWeight],
        partId, matId, windWeight, windWeight, windWeight, ao * shadeA, ao * shadeB, ao * shadeC
      );
    }
  }

  addSmoothSphere(cx, cy, cz, rx, ry, rz, partId, matId, em = 0, ao = 0.98, sub = 2) {
    let faces = [
      [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
      [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
      [[0, 1, 0], [0, 0, -1], [-1, 0, 0]],
      [[0, 1, 0], [-1, 0, 0], [0, 0, 1]],
      [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
      [[0, -1, 0], [0, 0, -1], [1, 0, 0]],
      [[0, -1, 0], [-1, 0, 0], [0, 0, -1]],
      [[0, -1, 0], [0, 0, 1], [-1, 0, 0]],
    ];
    for (let s = 0; s < sub; s++) {
      const next = [];
      for (const [a, b, c] of faces) {
        const ab = normalizeVec([(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5]);
        const bc = normalizeVec([(b[0] + c[0]) * 0.5, (b[1] + c[1]) * 0.5, (b[2] + c[2]) * 0.5]);
        const ca = normalizeVec([(c[0] + a[0]) * 0.5, (c[1] + a[1]) * 0.5, (c[2] + a[2]) * 0.5]);
        next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
      }
      faces = next;
    }
    for (const [a, b, c] of faces) {
      const toW = (v) => [cx + v[0] * rx, cy + v[1] * ry, cz + v[2] * rz];
      const isFront = (a[2] + b[2] + c[2]) > 0.25;
      const toUv = (v) => (isFront ? [0.5 + v[0] * 0.5, 0.5 + v[1] * 0.5] : [-2.0, -2.0]);
      this.addTriangle(
        toW(a), toW(b), toW(c),
        a, b, c,
        toUv(a), toUv(b), toUv(c),
        partId, matId, em, em, em, ao, ao, ao
      );
    }
  }

  addTorusRing(cx, cy, cz, majorR, minorR, segs, tubeSegs, partId, matId, em = 0, ao = 1.0) {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const am = (a0 + a1) * 0.5;
      const segLen = 2 * majorR * Math.sin(Math.PI / segs) * 1.08;
      this.addRotatedBox(
        cx + Math.cos(am) * majorR,
        cy,
        cz + Math.sin(am) * majorR,
        minorR * 2.0,
        minorR * 1.4,
        segLen,
        am,
        partId,
        matId,
        em,
        ao
      );
    }
  }

  build() {
    return {
      positions: new Float32Array(this.positions),
      normals: new Float32Array(this.normals),
      uvs: new Float32Array(this.uvs),
      meta: new Float32Array(this.meta),
      vertexCount: this.positions.length / 3,
      triangleCount: this.positions.length / 9,
    };
  }
}

/**
 * 2600m x 2600m (10x Scale!) Dual-Resolution Non-Linear Multi-Biome Terrain + Mount Everest + 5 District Shrines
 * Non-linear coordinate warp keeps ~2.4m precision around Starfell Lake while spanning all 2600m with ZERO cracks!
 */
export function buildCanyonWorld(gridRes = 216, size = WORLD_SIZE) {
  const mb = new MeshBuilder();
  const half = size * 0.5;
  const stride = gridRes + 1;

  const coords = new Float32Array(stride);
  for (let i = 0; i <= gridRes; i++) {
    const u = (i / gridRes) * 2.0 - 1.0; // -1..+1
    const au = Math.abs(u);
    const s = Math.sign(u);
    // Crisp high-res inner valley + sweeping 10x outer continent reaching exact +/- half (1300m)
    coords[i] = s * (au * 280.0 + Math.pow(au, 2.55) * (half - 280.0));
  }

  const heights = new Float32Array(stride * stride);
  const roadMasks = new Float32Array(stride * stride);
  const biomeSeeds = new Float32Array(stride * stride);
  const normals = new Array(stride * stride);
  const aos = new Float32Array(stride * stride);
  const idx = (ix, iz) => iz * stride + ix;

  for (let iz = 0; iz <= gridRes; iz++) {
    const z = coords[iz];
    for (let ix = 0; ix <= gridRes; ix++) {
      const x = coords[ix];
      const i = idx(ix, iz);
      heights[i] = sampleTerrainHeight(x, z);
      const { roadMask } = sampleRoadAndPlazaMask(x, z);
      roadMasks[i] = roadMask;
      biomeSeeds[i] = getBiomeIdAt(x, z) / 5.0;
    }
  }

  for (let iz = 0; iz <= gridRes; iz++) {
    const izD = Math.max(0, iz - 1), izU = Math.min(gridRes, iz + 1);
    const dzSpan = Math.max(0.5, coords[izU] - coords[izD]);
    for (let ix = 0; ix <= gridRes; ix++) {
      const ixL = Math.max(0, ix - 1), ixR = Math.min(gridRes, ix + 1);
      const dxSpan = Math.max(0.5, coords[ixR] - coords[ixL]);
      const hL = heights[idx(ixL, iz)], hR = heights[idx(ixR, iz)];
      const hD = heights[idx(ix, izD)], hU = heights[idx(ix, izU)];
      const hC = heights[idx(ix, iz)];

      let nx = (hL - hR) / dxSpan, ny = 1.0, nz = (hD - hU) / dzSpan;
      const len = Math.hypot(nx, ny, nz) || 1;
      normals[idx(ix, iz)] = [nx / len, ny / len, nz / len];

      const avg = (hL + hR + hD + hU) * 0.25;
      aos[idx(ix, iz)] = Math.max(0.45, Math.min(1.0, 0.80 + Math.max(-1, Math.min(1, (hC - avg) * 0.75)) * 0.24));
    }
  }

  for (let iz = 0; iz < gridRes; iz++) {
    const z0 = coords[iz], z1 = coords[iz + 1];
    for (let ix = 0; ix < gridRes; ix++) {
      const x0 = coords[ix], x1 = coords[ix + 1];
      const i00 = idx(ix, iz), i10 = idx(ix + 1, iz), i01 = idx(ix, iz + 1), i11 = idx(ix + 1, iz + 1);
      const p00 = [x0, heights[i00], z0], p10 = [x1, heights[i10], z0];
      const p01 = [x0, heights[i01], z1], p11 = [x1, heights[i11], z1];
      const uv00 = [roadMasks[i00], biomeSeeds[i00]];
      const uv10 = [roadMasks[i10], biomeSeeds[i10]];
      const uv01 = [roadMasks[i01], biomeSeeds[i01]];
      const uv11 = [roadMasks[i11], biomeSeeds[i11]];
      mb.addTriangle(p00, p01, p10, normals[i00], normals[i01], normals[i10], uv00, uv01, uv10, 0, 0, 0, 0, 0, aos[i00], aos[i01], aos[i10]);
      mb.addTriangle(p10, p01, p11, normals[i10], normals[i01], normals[i11], uv10, uv01, uv11, 0, 0, 0, 0, 0, aos[i10], aos[i01], aos[i11]);
    }
  }

  // 5 Genshin Teleport Waypoint / Statue-style District Shrines at outer anchors (r = 76m)
  for (let k = 1; k < DISTRICT_ANCHORS.length; k++) {
    const a = DISTRICT_ANCHORS[k];
    const sy = sampleTerrainHeight(a.x, a.z);
    // Stepped pale stone circular dais (embedded smoothly with no coplanar z-fighting)
    mb.addPrism(a.x, sy - 0.45, a.z, 3.2, 2.7, 0.72, 8, 2000 + k, 12, 0.0, 0.94);
    mb.addPrism(a.x, sy + 0.22, a.z, 2.1, 1.8, 0.44, 8, 2010 + k, 12, 0.0, 0.96);
    // Central Waypoint Spire + Glowing Cyan-Gold Resonance Core
    mb.addPrism(a.x, sy + 0.60, a.z, 0.65, 0.34, 3.2, 6, 2020 + k, 4, 0.15, 0.98);
    mb.addPrism(a.x, sy + 3.72, a.z, 0.48, 0.02, 1.15, 6, 2030 + k, 4, 1.0, 1.0);
    // 4 low ceremonial corner obelisks
    for (let c = 0; c < 4; c++) {
      const ca = (c / 4) * Math.PI * 2 + Math.PI * 0.25;
      mb.addPrism(a.x + Math.cos(ca) * 2.25, sy + 0.20, a.z + Math.sin(ca) * 2.25, 0.22, 0.14, 1.15, 4, 2040 + k, 12, 0.25, 0.95);
    }
  }

  const mesh = mb.build();
  mesh.pylons = [];
  return mesh;
}

/**
 * Transparent Crystal Lake, Highland Plunge Pool & Northern Waterfall Mesh
 * Vertex attributes:
 *   loc 0: positions (vec3)
 *   loc 1: uvs (vec2)
 *   loc 2: waterData (vec2: x = waterDepth, y = foamMask / waterfallFlow)
 */
export function buildWaterMesh() {
  const positions = [];
  const uvs = [];
  const waterData = [];

  const pushVert = (x, y, z, u, v, depth, foam) => {
    positions.push(x, y, z);
    uvs.push(u, v);
    waterData.push(depth, foam);
  };

  // 1. Starfell Emerald Lake Grid (covering -48..+48, skipping completely dry cells)
  const lakeExtent = 48.0;
  const cells = 76;
  const step = (lakeExtent * 2) / cells;
  for (let iz = 0; iz < cells; iz++) {
    const z0 = -lakeExtent + iz * step;
    const z1 = z0 + step;
    for (let ix = 0; ix < cells; ix++) {
      const x0 = -lakeExtent + ix * step;
      const x1 = x0 + step;
      const d00 = WATER_Y - sampleTerrainHeight(x0, z0);
      const d10 = WATER_Y - sampleTerrainHeight(x1, z0);
      const d01 = WATER_Y - sampleTerrainHeight(x0, z1);
      const d11 = WATER_Y - sampleTerrainHeight(x1, z1);
      if (Math.max(d00, d10, d01, d11) < -0.15) continue;

      const c00 = Math.max(0.0, d00);
      const c10 = Math.max(0.0, d10);
      const c01 = Math.max(0.0, d01);
      const c11 = Math.max(0.0, d11);
      const f00 = 0.0, f10 = 0.0, f01 = 0.0, f11 = 0.0;

      pushVert(x0, WATER_Y, z0, x0 * 0.08, z0 * 0.08, c00, f00);
      pushVert(x0, WATER_Y, z1, x0 * 0.08, z1 * 0.08, c01, f01);
      pushVert(x1, WATER_Y, z0, x1 * 0.08, z0 * 0.08, c10, f10);

      pushVert(x1, WATER_Y, z0, x1 * 0.08, z0 * 0.08, c10, f10);
      pushVert(x0, WATER_Y, z1, x0 * 0.08, z1 * 0.08, c01, f01);
      pushVert(x1, WATER_Y, z1, x1 * 0.08, z1 * 0.08, c11, f11);
    }
  }

  // 2. Highland Plunge Pool at (-9, -86)
  const poolCx = -9.0, poolCz = -86.0, poolR = 11.5;
  const pSegs = 28, pRings = 6;
  for (let ri = 0; ri < pRings; ri++) {
    const r0 = (ri / pRings) * poolR;
    const r1 = ((ri + 1) / pRings) * poolR;
    for (let si = 0; si < pSegs; si++) {
      const a0 = (si / pSegs) * Math.PI * 2;
      const a1 = ((si + 1) / pSegs) * Math.PI * 2;
      const x00 = poolCx + Math.cos(a0) * r0, z00 = poolCz + Math.sin(a0) * r0;
      const x10 = poolCx + Math.cos(a0) * r1, z10 = poolCz + Math.sin(a0) * r1;
      const x11 = poolCx + Math.cos(a1) * r1, z11 = poolCz + Math.sin(a1) * r1;
      const x01 = poolCx + Math.cos(a1) * r0, z01 = poolCz + Math.sin(a1) * r0;
      const d00 = Math.max(0.05, POND_Y - sampleTerrainHeight(x00, z00));
      const d10 = Math.max(0.05, POND_Y - sampleTerrainHeight(x10, z10));
      const d11 = Math.max(0.05, POND_Y - sampleTerrainHeight(x11, z11));
      const d01 = Math.max(0.05, POND_Y - sampleTerrainHeight(x01, z01));
      const fSplash = ri === 0 ? 0.65 : 0.0;

      pushVert(x00, POND_Y, z00, x00 * 0.1, z00 * 0.1, d00, fSplash);
      pushVert(x11, POND_Y, z11, x11 * 0.1, z11 * 0.1, d11, 0.0);
      pushVert(x10, POND_Y, z10, x10 * 0.1, z10 * 0.1, d10, 0.0);
      if (ri > 0) {
        pushVert(x00, POND_Y, z00, x00 * 0.1, z00 * 0.1, d00, 0.0);
        pushVert(x01, POND_Y, z01, x01 * 0.1, z01 * 0.1, d01, 0.0);
        pushVert(x11, POND_Y, z11, x11 * 0.1, z11 * 0.1, d11, 0.0);
      }
    }
  }

  // 3. Northern Waterfall Cascade Ribbon dropping from cliff (-9.5, -101) into Plunge Pool
  const wfSegs = 12;
  const wfW = 3.2;
  for (let i = 0; i < wfSegs; i++) {
    const v0 = i / wfSegs;
    const v1 = (i + 1) / wfSegs;
    const y0 = 18.8 - v0 * (18.8 - POND_Y + 0.3);
    const y1 = 18.8 - v1 * (18.8 - POND_Y + 0.3);
    const z0 = -100.8 + v0 * v0 * 7.8;
    const z1 = -100.8 + v1 * v1 * 7.8;
    const w0 = wfW * (0.75 + v0 * 0.45);
    const w1 = wfW * (0.75 + v1 * 0.45);
    // foam > 1.0 signals waterfall mode in WATER_FRAG
    pushVert(-9.5 - w0, y0, z0, 0, v0 * 3.0, 0.2, 2.0);
    pushVert(-9.5 - w1, y1, z1, 0, v1 * 3.0, 0.2, 2.0);
    pushVert(-9.5 + w0, y0, z0, 1, v0 * 3.0, 0.2, 2.0);

    pushVert(-9.5 + w0, y0, z0, 1, v0 * 3.0, 0.2, 2.0);
    pushVert(-9.5 - w1, y1, z1, 0, v1 * 3.0, 0.2, 2.0);
    pushVert(-9.5 + w1, y1, z1, 1, v1 * 3.0, 0.2, 2.0);
  }

  // 4. Two Shimmering 10x Outer-Continent Glacial Alpine Lakes visible from 630m Everest & 285m Edge Sanctuary!
  const alpineLakes = [
    { cx: -210.0, cz: -250.0, rx: 68.0, rz: 49.0, y: 44.0 }, // Everest East Glacial Emerald Tarn (冰川翡翠湖)
    { cx: 230.0,  cz: 440.0,  rx: 82.0, rz: 57.0, y: 46.0 }, // Southern Mirror Alpine Basin (南岭碧瑶湖)
  ];
  for (const lk of alpineLakes) {
    const segs = 28, rings = 5;
    for (let ri = 0; ri < rings; ri++) {
      const f0 = ri / rings, f1 = (ri + 1) / rings;
      for (let si = 0; si < segs; si++) {
        const a0 = (si / segs) * Math.PI * 2, a1 = ((si + 1) / segs) * Math.PI * 2;
        const wob0 = 1.0 + 0.14 * Math.sin(a0 * 3.0 + lk.cx) + 0.08 * Math.cos(a0 * 5.0);
        const wob1 = 1.0 + 0.14 * Math.sin(a1 * 3.0 + lk.cx) + 0.08 * Math.cos(a1 * 5.0);
        const x00 = lk.cx + Math.cos(a0) * lk.rx * f0 * wob0, z00 = lk.cz + Math.sin(a0) * lk.rz * f0 * wob0;
        const x10 = lk.cx + Math.cos(a0) * lk.rx * f1 * wob0, z10 = lk.cz + Math.sin(a0) * lk.rz * f1 * wob0;
        const x11 = lk.cx + Math.cos(a1) * lk.rx * f1 * wob1, z11 = lk.cz + Math.sin(a1) * lk.rz * f1 * wob1;
        const x01 = lk.cx + Math.cos(a1) * lk.rx * f0 * wob1, z01 = lk.cz + Math.sin(a1) * lk.rz * f0 * wob1;
        const dep0 = Math.max(0.25, (1.0 - f0 * 0.85) * 3.2);
        const dep1 = Math.max(0.18, (1.0 - f1 * 0.85) * 3.2);
        pushVert(x00, lk.y, z00, x00 * 0.04, z00 * 0.04, dep0, 0.0);
        pushVert(x11, lk.y, z11, x11 * 0.04, z11 * 0.04, dep1, 0.0);
        pushVert(x10, lk.y, z10, x10 * 0.04, z10 * 0.04, dep1, 0.0);
        if (ri > 0) {
          pushVert(x00, lk.y, z00, x00 * 0.04, z00 * 0.04, dep0, 0.0);
          pushVert(x01, lk.y, z01, x01 * 0.04, z01 * 0.04, dep0, 0.0);
          pushVert(x11, lk.y, z11, x11 * 0.04, z11 * 0.04, dep1, 0.0);
        }
      }
    }
  }

  return {
    positions: new Float32Array(positions),
    uvs: new Float32Array(uvs),
    waterData: new Float32Array(waterData),
    vertexCount: positions.length / 3,
    triangleCount: positions.length / 9,
  };
}

/**
 * Batched Architectural Landmarks:
 * - 3 Arched Bridges + NW Wooden Pier (exact deck height synced with sampleStructureDeck)
 * - Central Blossom Island Stone Pavilion (open 4-pillar sanctuary framing the Server Core)
 * - Mondstadt Windmill Tower in Qinglan Meadow
 * - 4 Mossy Ruined Stone Arches along trails
 * - 18 Glowing Stone Lanterns lining South Bridge & Maple Path
 */
export function buildWorldLandmarksMesh() {
  const mb = new MeshBuilder();
  const colliders = [];
  WORLD_ROOFS.length = 0;
  // Register solid walkable Lake Boat deck (-20.5, -9.5) so players can stand on the boat without sinking!
  WORLD_ROOFS.push({ kind: 'box', cx: -20.5, cz: -9.5, hx: 1.15, hz: 2.45, yaw: 0.42, topY: WATER_Y + 0.36, surface: 'wood' });
  // Register 5 District Waypoint Shrines solid stepped dais & spire cap physics
  for (let k = 1; k < DISTRICT_ANCHORS.length; k++) {
    const a = DISTRICT_ANCHORS[k];
    const sy = sampleTerrainHeight(a.x, a.z);
    WORLD_ROOFS.push({ kind: 'cone', cx: a.x, cz: a.z, r: 2.95, baseY: sy + 0.28, peakY: sy + 0.68, flatTopR: 1.9, surface: 'stone' });
    WORLD_ROOFS.push({ kind: 'cone', cx: a.x, cz: a.z, r: 0.78, baseY: sy + 3.75, peakY: sy + 4.88, flatTopR: 0.35, surface: 'stone' });
  }

  // 1. Bridges & Pier (smooth continuous extruded arch decks & railings — zero stair-stepping!)
  for (const b of BRIDGE_DEFS) {
    const dx = b.bx - b.ax;
    const dz = b.bz - b.az;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len, uz = dz / len;
    const rx = -uz, rz = ux; // perpendicular right
    const yA = b.yA ?? b.flatY ?? Math.max(sampleTerrainHeight(b.ax, b.az), WATER_Y + 0.56);
    const yB = b.yB ?? b.flatY ?? Math.max(sampleTerrainHeight(b.bx, b.bz), WATER_Y + 0.56);
    const deckMat = b.mat === 'stone' ? 12 : 11;
    const segs = b.arch > 0 || b.linear ? 22 : b.customArch ? 16 : 10;
    const deckThick = b.customArch ? 0.78 : b.isLanding ? 0.62 : 0.34;
    const deckYAt = (t) => yA + (yB - yA) * (b.linear ? t : smoothstep(0, 1, t)) + b.arch * Math.sin(t * Math.PI);

    const addExtrudedQuad = (a, bPt, c, d, partId, matId, ao = 0.94) => {
      mb.addFlatTriangle(a, bPt, c, partId, matId, 0.0, ao);
      mb.addFlatTriangle(a, c, d, partId, matId, 0.0, ao);
    };

    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const x0 = b.ax + dx * t0, z0 = b.az + dz * t0, y0 = deckYAt(t0);
      const x1 = b.ax + dx * t1, z1 = b.az + dz * t1, y1 = deckYAt(t1);
      // Tapered royal sky-prow width for Summit Gliding Sanctuary (wider rear plaza -> sleek runway prow!)
      const hw0 = b.customArch ? b.halfW * (t0 > 0.42 ? 1.0 - (t0 - 0.42) * 0.24 : 1.0) : b.halfW;
      const hw1 = b.customArch ? b.halfW * (t1 > 0.42 ? 1.0 - (t1 - 0.42) * 0.24 : 1.0) : b.halfW;

      // Top & side deck faces extruded smoothly along arch tangent
      const tl0 = [x0 - rx * hw0, y0, z0 - rz * hw0];
      const tr0 = [x0 + rx * hw0, y0, z0 + rz * hw0];
      const tl1 = [x1 - rx * hw1, y1, z1 - rz * hw1];
      const tr1 = [x1 + rx * hw1, y1, z1 + rz * hw1];
      const bl0 = [tl0[0], y0 - deckThick, tl0[2]];
      const br0 = [tr0[0], y0 - deckThick, tr0[2]];
      const bl1 = [tl1[0], y1 - deckThick, tl1[2]];
      const br1 = [tr1[0], y1 - deckThick, tr1[2]];

      addExtrudedQuad(tl0, tl1, tr1, tr0, 3000 + b.id, deckMat, 0.95); // top deck
      addExtrudedQuad(bl0, br0, br1, bl1, 3000 + b.id, deckMat, 0.78); // underside
      addExtrudedQuad(bl0, bl1, tl1, tl0, 3000 + b.id, b.customArch ? 12 : deckMat, 0.88); // left stone apron
      addExtrudedQuad(br0, tr0, tr1, br1, 3000 + b.id, b.customArch ? 12 : deckMat, 0.88); // right stone apron

      // Carved stone stair tread risers along all 3 mountain stairway flights (real Genshin mountain steps!)
      if (b.linear && i > 0 && i < segs) {
        const stYaw = Math.atan2(ux, uz);
        const smX = (x0 + x1) * 0.5, smZ = (z0 + z1) * 0.5, smY = (y0 + y1) * 0.5;
        mb.addRotatedBox(smX, smY + 0.05, smZ, hw0 * 1.88, 0.14, 0.32, -stYaw, 3005 + b.id, 14, 0.0, 0.96);
      }

      // Continuous handrails & posts (skip customArch & switchback junction tips so zero posts poke through landings!)
      const wantsRails = !b.customArch && !b.isLanding && (b.arch > 0 || (b.linear && i >= 1 && i < segs - 1) || (!b.linear && i < segs - 2));
      if (wantsRails) {
        for (const side of [-1, 1]) {
          const off = side * (hw0 - 0.14);
          const p0x = x0 + rx * off, p0z = z0 + rz * off;
          const p1x = x1 + rx * off, p1z = z1 + rz * off;
          const rw = 0.09, rh = 0.13, ry = 0.78;
          const rL0 = [p0x - rx * rw, y0 + ry, p0z - rz * rw];
          const rR0 = [p0x + rx * rw, y0 + ry, p0z + rz * rw];
          const rL1 = [p1x - rx * rw, y1 + ry, p1z - rz * rw];
          const rR1 = [p1x + rx * rw, y1 + ry, p1z + rz * rw];
          addExtrudedQuad(rL0, rL1, rR1, rR0, 3010 + b.id, deckMat, 0.96);
          addExtrudedQuad([rL0[0], rL0[1] - rh, rL0[2]], [rL1[0], rL1[1] - rh, rL1[2]], rL1, rL0, 3010 + b.id, deckMat, 0.90);
          addExtrudedQuad([rR0[0], rR0[1] - rh, rR0[2]], rR0, rR1, [rR1[0], rR1[1] - rh, rR1[2]], 3010 + b.id, deckMat, 0.90);
          if (i % 2 === 0) {
            mb.addPrism(p0x, y0 - 0.05, p0z, 0.12, 0.10, 0.92, 6, 3020 + b.id, deckMat, 0.0, 0.96);
            if (b.linear && i % 4 === 0) {
              mb.addSmoothSphere(p0x, y0 + 0.90, p0z, 0.12, 0.10, 0.12, 2, 18, 0.18, 1.0, 1); // gold rail finial
            }
          }
        }
      }

      // Support pilings / massive cliff-anchored stone piers descending cleanly into lakebed or mountain rock!
      const isPierSeg = b.customArch
        ? (i === 1 || i === 5 || i === 10)
        : (i === 2 || i === Math.floor(segs / 3) || i === Math.floor((segs * 2) / 3) || i === segs - 2);
      if (isPierSeg) {
        for (const side of [-1, 1]) {
          const px = x0 + rx * side * (hw0 - 0.35);
          const pz = z0 + rz * side * (hw0 - 0.35);
          const isMountainBridge = b.id >= 4 && !b.isFishingDock;
          const bedY = isMountainBridge
            ? sampleTerrainHeight(px, pz) - 2.6
            : Math.min(sampleTerrainHeight(px, pz) - 0.6, WATER_Y - 2.4);
          const ph = Math.max(0.8, y0 - deckThick * 0.85 - bedY);
          const pierMat = isMountainBridge ? 12 : deckMat;
          const rBot = b.customArch ? 1.15 : (pierMat === 12 ? 0.62 : 0.22);
          const rTop = b.customArch ? 0.72 : (pierMat === 12 ? 0.44 : 0.18);
          mb.addPrism(px, bedY, pz, rBot, rTop, ph, 8, 3030 + b.id, pierMat, 0.0, 0.86);
        }
      }
    }

    // Bridge entrance lanterns on South Stone Bridge
    if (b.id === 0) {
      for (const endT of [0.06, 0.94]) {
        const ex = b.ax + dx * endT, ez = b.az + dz * endT;
        const ey = yA + (yB - yA) * smoothstep(0, 1, endT) + b.arch * Math.sin(endT * Math.PI);
        for (const side of [-1, 1]) {
          addStoneLantern(mb, ex + rx * side * (b.halfW + 0.18), ey - 0.05, ez + rz * side * (b.halfW + 0.18), 3100);
        }
      }
    }

    // Scenic Lakeside Fishing Dock Props (mooring bollards, warm hanging lantern, creel basket, stool & rod rack!)
    if (b.isFishingDock) {
      const tipY = yB;
      const dockYaw = Math.atan2(ux, uz);
      // Slight wider casting apron plank border at water tip
      mb.addRotatedBox(b.bx - ux * 0.45, tipY - 0.06, b.bz - uz * 0.45, b.halfW * 2.18, 0.16, 1.35, -dockYaw, 3110 + b.id, 11, 0.0, 0.96);
      // Twin front corner wooden mooring bollards
      for (const side of [-1, 1]) {
        const bx = b.bx - ux * 0.25 + rx * side * (b.halfW - 0.12);
        const bz = b.bz - uz * 0.25 + rz * side * (b.halfW - 0.12);
        mb.addPrism(bx, tipY - 0.05, bz, 0.16, 0.14, 0.68, 8, 3115 + b.id, 11, 0.0, 0.94);
        mb.addPrism(bx, tipY + 0.60, bz, 0.18, 0.12, 0.10, 8, 3116 + b.id, 2, 0.12, 0.98);
      }
      // Left-front warm hanging lakeside fishing lantern post
      const lx = b.bx - ux * 1.15 - rx * (b.halfW - 0.22);
      const lz = b.bz - uz * 1.15 - rz * (b.halfW - 0.22);
      mb.addPrism(lx, tipY, lz, 0.08, 0.06, 2.25, 6, 3120 + b.id, 11, 0.0, 0.95);
      const armX = lx + (rx * 0.42 + ux * 0.15);
      const armZ = lz + (rz * 0.42 + uz * 0.15);
      mb.addRotatedBox((lx + armX) * 0.5, tipY + 2.18, (lz + armZ) * 0.5, 0.07, 0.07, 0.56, -Math.atan2(armX - lx, armZ - lz), 3121 + b.id, 11, 0.0, 0.95);
      mb.addPrism(armX, tipY + 1.88, armZ, 0.14, 0.08, 0.12, 6, 3122 + b.id, 12, 0.0, 0.96);
      mb.addSmoothSphere(armX, tipY + 1.74, armZ, 0.15, 0.20, 0.15, 2, 18, 0.95, 1.0, 1); // glowing amber lantern core
      // Right-front woven bamboo fish creel basket + cozy wooden stool + resting spare bamboo rod
      const cx = b.bx - ux * 1.35 + rx * (b.halfW - 0.48);
      const cz = b.bz - uz * 1.35 + rz * (b.halfW - 0.48);
      mb.addPrism(cx, tipY, cz, 0.26, 0.30, 0.44, 10, 3125 + b.id, 11, 0.0, 0.92); // bamboo fish creel
      mb.addPrism(cx, tipY + 0.42, cz, 0.24, 0.20, 0.08, 10, 3126 + b.id, 2, 0.08, 0.96); // brass rim
      const sx = b.bx - ux * 2.15 + rx * (b.halfW - 0.62);
      const sz = b.bz - uz * 2.15 + rz * (b.halfW - 0.62);
      mb.addPrism(sx, tipY, sz, 0.22, 0.26, 0.38, 8, 3127 + b.id, 11, 0.0, 0.94); // fishing stool
      // Subtle turquoise-gold glowing ripple ring on water directly ahead marking active fishing spot!
      const fx = b.bx + ux * 5.2;
      const fz = b.bz + uz * 5.2;
      mb.addTorusRing(fx, WATER_Y + 0.04, fz, 1.65, 0.055, 28, 6, 3130 + b.id, 4, 0.72, 1.0);
    }
  }

  // 2. Central Starfell Lake Anemo Sanctuary (Statue of the Seven inspired alabaster-gold pavilion)
  const islY = sampleTerrainHeight(0, 0);
  mb.addPrism(0, islY - 0.55, 0, 8.2, 7.6, 0.55, 16, 3200, 14, 0.0, 0.94); // lower alabaster terrace
  mb.addPrism(0, islY - 0.04, 0, 6.8, 6.5, 0.36, 16, 3201, 14, 0.0, 0.96); // upper sanctuary dais
  mb.addPrism(0, islY + 0.28, 0, 4.9, 4.8, 0.07, 24, 3202, 4, 0.85, 1.0);  // glowing Anemo floor rune ring
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const px = Math.cos(a) * 5.6;
    const pz = Math.sin(a) * 5.6;
    mb.addPrism(px, islY + 0.26, pz, 0.56, 0.44, 0.52, 10, 3210 + i, 14, 0.0, 0.95); // alabaster plinth
    mb.addPrism(px, islY + 0.74, pz, 0.42, 0.42, 0.16, 10, 3215 + i, 2, 0.0, 0.98);  // gold collar
    mb.addPrism(px, islY + 0.86, pz, 0.33, 0.27, 6.0, 10, 3220 + i, 14, 0.0, 0.96);  // fluted alabaster column
    mb.addPrism(px, islY + 6.80, pz, 0.50, 0.38, 0.38, 10, 3230 + i, 2, 0.20, 1.0);  // antique gold capital
    colliders.push({ x: px, z: pz, r: 0.62, bottomY: islY, topY: islY + 7.45 });
  }
  // Ornate Alabaster & Gold celestial crown ring beam above pillars
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2;
    const a1 = ((i + 1) / 8) * Math.PI * 2;
    const mx = (Math.cos(a0) + Math.cos(a1)) * 2.85;
    const mz = (Math.sin(a0) + Math.sin(a1)) * 2.85;
    mb.addRotatedBox(mx, islY + 7.18, mz, 4.55, 0.38, 0.54, -a0 - Math.PI * 0.125, 3240 + i, 14, 0.0, 0.96);
    mb.addRotatedBox(mx, islY + 7.42, mz, 4.45, 0.14, 0.62, -a0 - Math.PI * 0.125, 3248 + i, 2, 0.15, 0.98);
  }
  // Solid walkable Sanctuary Terrace & Overhead Crown Ring Roof Physics!
  WORLD_ROOFS.push({ kind: 'cone', cx: 0, cz: 0, r: 7.75, baseY: islY + 0.0, peakY: islY + 0.34, flatTopR: 6.5, surface: 'stone' });
  WORLD_ROOFS.push({ kind: 'ring', cx: 0, cz: 0, rIn: 4.95, rOut: 6.35, topY: islY + 7.50, surface: 'stone' });

  // 3. Authentic Mondstadt Windmill Tower (Stone Base + Cream Stucco + Tudor Timber Beams + Terracotta Red Roof!)
  const wmX = 84.0, wmZ = -34.0;
  const wmY = sampleTerrainHeight(wmX, wmZ);
  mb.addPrism(wmX, wmY - 3.6, wmZ, 4.35, 3.25, 6.4, 12, 3300, 12, 0.0, 0.92);   // deep grounded cobblestone foundation
  mb.addPrism(wmX, wmY + 2.7, wmZ, 3.10, 2.35, 9.4, 12, 3301, 14, 0.0, 0.97);  // warm cream stucco plaster wall
  mb.addPrism(wmX, wmY + 2.75, wmZ, 3.18, 3.15, 0.28, 12, 3304, 11, 0.0, 0.95); // lower timber belt
  mb.addPrism(wmX, wmY + 7.40, wmZ, 2.82, 2.78, 0.28, 12, 3305, 11, 0.0, 0.95); // mid Tudor timber belt
  mb.addPrism(wmX, wmY + 11.85, wmZ, 2.50, 2.48, 0.34, 12, 3306, 11, 0.0, 0.95);// upper timber eaves ring
  mb.addPrism(wmX, wmY + 12.10, wmZ, 3.25, 0.18, 4.6, 12, 3302, 15, 0.0, 0.95); // Mondstadt terracotta-red shingle roof!
  mb.addPrism(wmX, wmY + 16.55, wmZ, 0.18, 0.04, 0.95, 8, 3307, 2, 0.15, 1.0);  // golden weathervane finial
  const wmYaw = Math.atan2(-wmX, -wmZ);
  // Warm glowing Mondstadt arched windows & timber vertical ribs
  for (let wi = 0; wi < 4; wi++) {
    const wa = wmYaw + wi * Math.PI * 0.5;
    const wx = wmX + Math.sin(wa) * 2.76;
    const wz = wmZ + Math.cos(wa) * 2.76;
    mb.addRotatedBox(wx, wmY + 5.6, wz, 0.85, 1.35, 0.22, -wa, 3308 + wi, 13, 0.92, 1.0); // warm amber window
    mb.addRotatedBox(wx, wmY + 5.6, wz, 1.02, 0.16, 0.30, -wa, 3312 + wi, 11, 0.0, 0.95); // timber lintel
  }
  const hubX = wmX + Math.sin(wmYaw) * 2.72;
  const hubZ = wmZ + Math.cos(wmYaw) * 2.72;
  const hubY = wmY + 10.6;
  mb.addBox(hubX, hubY, hubZ, 0.78, 0.78, 0.78, 3303, 11, 0.0, 0.95);
  colliders.push({ x: wmX, z: wmZ, r: 3.45, bottomY: wmY - 4.0, topY: wmY + 12.05 });
  WORLD_ROOFS.push({ kind: 'cone', cx: wmX, cz: wmZ, r: 3.50, baseY: wmY + 12.10, peakY: wmY + 16.65, flatTopR: 0.45, surface: 'stone' });

  // 4. 4 Mossy Ruined Stone Arches framing scenic trail entries (walk cleanly underneath, grounded deep on slopes!)
  const archAngles = [-Math.PI * 0.5, -Math.PI * 0.1, Math.PI * 0.3, Math.PI * 0.7];
  archAngles.forEach((ang, idx) => {
    const r = 51.0;
    const ax = Math.cos(ang) * r;
    const az = Math.sin(ang) * r;
    const rx = -Math.sin(ang), rz = Math.cos(ang);
    const halfSpan = 3.2;
    const pLx = ax - rx * halfSpan, pLz = az - rz * halfSpan;
    const pRx = ax + rx * halfSpan, pRz = az + rz * halfSpan;
    const topY = Math.max(sampleTerrainHeight(pLx, pLz), sampleTerrainHeight(pRx, pRz), sampleTerrainHeight(ax, az)) + 4.9;
    for (const [px, pz] of [[pLx, pLz], [pRx, pRz]]) {
      const baseY = sampleTerrainHeight(px, pz) - 1.8;
      mb.addPrism(px, baseY, pz, 0.74, 0.56, Math.max(2.0, topY - baseY), 6, 3400 + idx, 12, 0.0, 0.90);
      colliders.push({ x: px, z: pz, r: 0.78, bottomY: baseY, topY: topY + 0.5 });
    }
    // Align local +X across (rx, rz) = (-sin(ang), cos(ang)) -> yaw = -(ang + PI/2)
    const archYaw = -(ang + Math.PI * 0.5);
    mb.addRotatedBox(ax, topY + 0.32, az, halfSpan * 2.35, 0.72, 0.95, archYaw, 3410 + idx, 12, 0.0, 0.94);
    mb.addRotatedBox(ax, topY + 0.88, az, halfSpan * 1.65, 0.42, 0.68, archYaw, 3420 + idx, 4, 0.32, 0.98);
    WORLD_ROOFS.push({ kind: 'box', cx: ax, cz: az, hx: halfSpan * 1.18, hz: 0.58, yaw: archYaw, topY: topY + 0.72, gableH: 0.35, surface: 'stone' });
  });

  // 5. Mondstadt Half-Timbered Lakeside Cottage (NW Starfell Shore facing Blossom Island!)
  const cotX = -46.5, cotZ = -6.0;
  const cotY = sampleTerrainHeight(cotX, cotZ);
  const cotYaw = Math.atan2(-cotX, -cotZ); // face directly toward central lake
  const cCos = Math.cos(cotYaw), cSin = Math.sin(cotYaw);
  const cotP = (lx, ly, lz) => [cotX + lx * cCos - lz * cSin, cotY + ly, cotZ + lx * cSin + lz * cCos];
  const cotBox = (lx, ly, lz, sx, sy, sz, matId, em = 0, ao = 0.95) => {
    const p = cotP(lx, ly, lz);
    mb.addRotatedBox(p[0], p[1], p[2], sx, sy, sz, -cotYaw, 3600, matId, em, ao);
  };
  // Deep grounded stone plinth so cottage NEVER overhangs shore slope
  cotBox(0, -0.8, 0, 7.6, 3.6, 6.0, 12, 0.0, 0.90);
  // Warm cream stucco walls + dark Tudor timber corner posts & crossbeams
  cotBox(0, 2.8, 0, 6.8, 3.8, 5.2, 14, 0.0, 0.96);
  for (const sx of [-3.42, 0.0, 3.42]) {
    for (const sz of [-2.62, 2.62]) {
      cotBox(sx, 2.8, sz, 0.28, 3.9, 0.28, 11, 0.0, 0.94);
    }
  }
  cotBox(0, 1.05, 0, 7.12, 0.26, 5.52, 11, 0.0, 0.94);
  cotBox(0, 4.68, 0, 7.18, 0.30, 5.58, 11, 0.0, 0.94);
  // Steep terracotta-red Mondstadt pitched gable roof (two overhanging sloped planes + ridge beam!)
  const addCottageRoofSlope = (sideSign) => {
    const r0 = cotP(-4.1, 4.55, sideSign * 3.35);
    const r1 = cotP(4.1, 4.55, sideSign * 3.35);
    const r2 = cotP(4.1, 7.65, 0.0);
    const r3 = cotP(-4.1, 7.65, 0.0);
    if (sideSign > 0) {
      mb.addFlatTriangle(r0, r1, r2, 3601, 15, 0.0, 0.96);
      mb.addFlatTriangle(r0, r2, r3, 3601, 15, 0.0, 0.96);
      mb.addFlatTriangle(r1, r0, r2, 3601, 11, 0.0, 0.85);
      mb.addFlatTriangle(r2, r0, r3, 3601, 11, 0.0, 0.85);
    } else {
      mb.addFlatTriangle(r1, r0, r3, 3601, 15, 0.0, 0.96);
      mb.addFlatTriangle(r1, r3, r2, 3601, 15, 0.0, 0.96);
      mb.addFlatTriangle(r0, r1, r3, 3601, 11, 0.0, 0.85);
      mb.addFlatTriangle(r3, r1, r2, 3601, 11, 0.0, 0.85);
    }
  };
  addCottageRoofSlope(1);
  addCottageRoofSlope(-1);
  // Stucco gable end triangles
  for (const gx of [-3.38, 3.38]) {
    const a = cotP(gx, 4.68, -2.58), b = cotP(gx, 4.68, 2.58), c = cotP(gx, 7.52, 0.0);
    if (gx > 0) mb.addFlatTriangle(a, c, b, 3602, 14, 0.0, 0.95);
    else mb.addFlatTriangle(a, b, c, 3602, 14, 0.0, 0.95);
  }
  cotBox(0, 7.72, 0, 8.35, 0.28, 0.32, 11, 0.0, 0.96); // roof ridge timber
  // Stone hearth chimney on left roof slope (with solid walkable chimney cap physics!)
  const chP = cotP(-2.2, 5.4, -1.35);
  mb.addPrism(chP[0], chP[1], chP[2], 0.62, 0.50, 3.4, 8, 3603, 12, 0.0, 0.93);
  WORLD_ROOFS.push({ kind: 'cone', cx: chP[0], cz: chP[2], r: 0.64, baseY: chP[1] + 3.4, peakY: chP[1] + 3.4, flatTopR: 0.64, surface: 'stone' });
  // Arched dark-wood front door + porch steps + 4 warm amber Mondstadt windows!
  cotBox(0, 2.05, 2.66, 1.32, 2.10, 0.20, 11, 0.0, 0.95);
  cotBox(0, 0.82, 3.32, 2.05, 0.42, 1.20, 12, 0.0, 0.94);
  for (const wx of [-2.05, 2.05]) {
    cotBox(wx, 2.85, 2.65, 1.05, 1.18, 0.18, 13, 0.95, 1.0); // front warm glowing windows
    cotBox(wx, 3.50, 2.70, 1.25, 0.16, 0.28, 11, 0.0, 0.95);
    // Window flowerbox & vibrant red-gold Mondstadt blooms beneath each front window!
    cotBox(wx, 2.12, 2.84, 1.24, 0.26, 0.36, 11, 0.0, 0.92);
    for (let fl = -1; fl <= 1; fl++) {
      const fp = cotP(wx + fl * 0.34, 2.34, 2.86);
      mb.addSmoothSphere(fp[0], fp[1], fp[2], 0.18, 0.16, 0.18, fl === 0 ? 2 : 0, fl === 0 ? 18 : 15, 0.0, 0.98, 1);
    }
    cotBox(wx, 2.85, -2.65, 1.05, 1.18, 0.18, 13, 0.95, 1.0); // back warm windows
    cotBox(wx, 3.50, -2.70, 1.25, 0.16, 0.28, 11, 0.0, 0.95);
    cotBox(wx, 2.12, -2.84, 1.24, 0.26, 0.36, 11, 0.0, 0.92);
    for (let fl = -1; fl <= 1; fl++) {
      const fp = cotP(wx + fl * 0.34, 2.34, -2.86);
      mb.addSmoothSphere(fp[0], fp[1], fp[2], 0.18, 0.16, 0.18, fl === 0 ? 2 : 0, fl === 0 ? 18 : 15, 0.0, 0.98, 1);
    }
  }
  // Dawn Winery style wooden oak wine barrels & split-rail fence beside Lakeside Cottage!
  for (const [bx, bz] of [[4.2, 1.8], [4.95, 1.25], [4.55, 2.45]]) {
    const bp = cotP(bx, 0, bz);
    const by0 = sampleTerrainHeight(bp[0], bp[2]) - 0.10;
    mb.addPrism(bp[0], by0, bp[2], 0.38, 0.42, 0.46, 10, 3610, 11, 0.0, 0.93);
    mb.addPrism(bp[0], by0 + 0.44, bp[2], 0.42, 0.37, 0.46, 10, 3611, 11, 0.0, 0.95);
    mb.addPrism(bp[0], by0 + 0.24, bp[2], 0.42, 0.42, 0.06, 10, 1, 18, 0.0, 0.96);
    mb.addPrism(bp[0], by0 + 0.66, bp[2], 0.42, 0.42, 0.06, 10, 1, 18, 0.0, 0.96);
    colliders.push({ x: bp[0], z: bp[2], r: 0.48 });
  }
  colliders.push({ x: cotX, z: cotZ, r: 4.35, bottomY: cotY - 3.0, topY: cotY + 4.45 });
  // Walkable Pitched Terracotta Gable Roof on Mondstadt Lakeside Cottage (stand & walk up the roof ridge!)
  WORLD_ROOFS.push({ kind: 'box', cx: cotX, cz: cotZ, hx: 4.18, hz: 3.42, yaw: -cotYaw, topY: cotY + 4.55, gableH: 3.18, surface: 'wood' });

  // 6. Liyue Crimson-Gold Archway Gate (璃月古牌坊 framing SE Autumn Maple Path!)
  const gX = 25.5, gZ = 44.5;
  const gYaw = Math.atan2(44.67 - gX, 61.49 - gZ); // perpendicular to maple trail
  const gCos = Math.cos(gYaw), gSin = Math.sin(gYaw);
  const gP = (lx, ly, lz) => [gX + lx * gCos - lz * gSin, sampleTerrainHeight(gX, gZ) + ly, gZ + lx * gSin + lz * gCos];
  const gBaseY = sampleTerrainHeight(gX, gZ);
  for (const pxOff of [-3.9, -2.15, 2.15, 3.9]) {
    const pp = gP(pxOff, 0, 0);
    const py0 = sampleTerrainHeight(pp[0], pp[2]) - 1.6;
    const isInner = Math.abs(pxOff) < 2.6;
    const hCol = isInner ? 6.9 : 5.5;
    mb.addPrism(pp[0], py0, pp[2], 0.48, 0.36, Math.max(2.0, gBaseY + 0.6 - py0), 8, 3650, 12, 0.0, 0.92);
    mb.addPrism(pp[0], gBaseY + 0.55, pp[2], 0.26, 0.22, hCol, 10, 3651, 15, 0.0, 0.96); // crimson pillar
    colliders.push({ x: pp[0], z: pp[2], r: 0.55, bottomY: py0, topY: gBaseY + hCol + 0.4 });
  }
  const gBox = (lx, ly, lz, sx, sy, sz, matId, em = 0, pId = 3652) => {
    const p = gP(lx, ly, lz);
    mb.addRotatedBox(p[0], p[1], p[2], sx, sy, sz, -gYaw, pId, matId, em, 0.96);
  };
  gBox(0, 6.25, 0, 8.8, 0.48, 0.56, 11); // main crossbeam
  gBox(0, 6.95, 0, 5.2, 0.72, 0.48, 18, 0.25, 2); // central imperial antique-gold plaque!
  // Tiered terracotta Liyue eaves roofs (central high roof + twin side wing roofs)
  gBox(0, 7.62, 0, 5.9, 0.46, 1.95, 15);
  gBox(0, 8.05, 0, 5.4, 0.18, 0.42, 18, 0.22, 2);
  gBox(-3.15, 5.92, 0, 2.55, 0.38, 1.55, 15);
  gBox(3.15, 5.92, 0, 2.55, 0.38, 1.55, 15);
  // Walkable Liyue Archway Tiered Roofs (walk underneath OR land cleanly on top!)
  WORLD_ROOFS.push({ kind: 'box', cx: gX, cz: gZ, hx: 3.05, hz: 1.05, yaw: -gYaw, topY: gBaseY + 7.90, surface: 'stone' });
  for (const wx of [-3.15, 3.15]) {
    const wp = gP(wx, 0, 0);
    WORLD_ROOFS.push({ kind: 'box', cx: wp[0], cz: wp[2], hx: 1.35, hz: 0.85, yaw: -gYaw, topY: gBaseY + 6.14, surface: 'stone' });
  }
  // Twin hanging warm amber Liyue lanterns underneath archway
  for (const lx of [-1.45, 1.45]) {
    gBox(lx, 5.48, 0, 0.40, 0.54, 0.40, 13, 1.0);
  }

  // 7. Northern Highland Waterfall Overlook Pavilion (飞瀑观景亭)
  const gazX = -21.5, gazZ = -74.0;
  const gazY = sampleTerrainHeight(gazX, gazZ);
  mb.addPrism(gazX, gazY - 2.4, gazZ, 3.6, 3.3, 2.9, 8, 3700, 12, 0.0, 0.92);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const cx = gazX + Math.cos(a) * 2.55, cz = gazZ + Math.sin(a) * 2.55;
    mb.addPrism(cx, gazY + 0.45, cz, 0.18, 0.16, 3.85, 8, 3701 + i, 11, 0.0, 0.95);
    colliders.push({ x: cx, z: cz, r: 0.35, bottomY: gazY, topY: gazY + 4.25 });
  }
  mb.addPrism(gazX, gazY + 4.25, gazZ, 3.85, 0.20, 2.35, 8, 3710, 15, 0.0, 0.96); // terracotta octagonal roof
  mb.addPrism(gazX, gazY + 6.55, gazZ, 0.22, 0.05, 0.65, 8, 3711, 2, 0.25, 1.0);  // gold finial
  mb.addBox(gazX, gazY + 3.65, gazZ, 0.45, 0.52, 0.45, 3712, 13, 1.0, 1.0);       // hanging pavilion lantern
  WORLD_ROOFS.push({ kind: 'cone', cx: gazX, cz: gazZ, r: 3.45, baseY: gazY + 0.50, peakY: gazY + 0.50, flatTopR: 3.45, surface: 'stone' });
  WORLD_ROOFS.push({ kind: 'cone', cx: gazX, cz: gazZ, r: 4.00, baseY: gazY + 4.25, peakY: gazY + 6.62, flatTopR: 0.45, surface: 'stone' });

  // 8. 3 Cozy Adventurer Campfires & Rustic Timber Benches at Scenic Overlooks
  const campSpots = [
    [7.4, 42.6, 0.55],
    [73.5, -30.5, -0.8],
    [-41.2, -16.8, 0.95],
  ];
  campSpots.forEach(([fx, fz, bYaw], idx) => {
    const fy = sampleTerrainHeight(fx, fz);
    if (fy < WATER_Y + 0.35) return;
    // Stone hearth ring
    for (let s = 0; s < 8; s++) {
      const a = (s / 8) * Math.PI * 2;
      mb.addSmoothSphere(fx + Math.cos(a) * 0.68, fy + 0.08, fz + Math.sin(a) * 0.68, 0.20, 0.14, 0.18, 3750 + idx, 12, 0.0, 0.90, 1);
    }
    // Crossed firewood logs & warm glowing amber ember flame core
    mb.addRotatedBox(fx, fy + 0.16, fz, 0.95, 0.14, 0.16, 0.4, 3760 + idx, 11, 0.0, 0.88);
    mb.addRotatedBox(fx, fy + 0.18, fz, 0.95, 0.14, 0.16, -0.8, 3761 + idx, 11, 0.0, 0.88);
    mb.addPrism(fx, fy + 0.18, fz, 0.32, 0.04, 0.72, 6, 3762 + idx, 13, 1.0, 1.0);
    // Rustic log bench beside the campfire
    const bx = fx + Math.cos(bYaw) * 2.15, bz = fz + Math.sin(bYaw) * 2.15;
    const by = sampleTerrainHeight(bx, bz);
    mb.addRotatedBox(bx, by + 0.44, bz, 1.85, 0.14, 0.46, -bYaw + Math.PI * 0.5, 3770 + idx, 11, 0.0, 0.94);
    mb.addPrism(bx - Math.sin(bYaw) * 0.65, by - 0.15, bz + Math.cos(bYaw) * 0.65, 0.14, 0.12, 0.60, 6, 3771 + idx, 11, 0.0, 0.90);
    mb.addPrism(bx + Math.sin(bYaw) * 0.65, by - 0.15, bz - Math.cos(bYaw) * 0.65, 0.14, 0.12, 0.60, 6, 3772 + idx, 11, 0.0, 0.90);
    WORLD_ROOFS.push({ kind: 'box', cx: bx, cz: bz, hx: 0.98, hz: 0.30, yaw: -bYaw + Math.PI * 0.5, topY: by + 0.52, surface: 'wood' });
    colliders.push({ x: fx, z: fz, r: 0.95, bottomY: fy - 1.0, topY: fy + 1.0 });
    colliders.push({ x: bx, z: bz, r: 0.55, bottomY: by - 1.0, topY: by + 0.42 });
  });

  // 9. South Bridge Overlook Stone Terrace Planters & Wind-Animated Mondstadt Banner Flags!
  const addBannerFlag = (fx, fz, yaw, customY = null, addCol = true) => {
    const fy = customY !== null ? customY : sampleTerrainHeight(fx, fz);
    // Carved sandstone pedestal + tall timber flagpole + antique-gold finial
    mb.addPrism(fx, fy - (customY !== null ? 0.08 : 0.55), fz, 0.52, 0.40, customY !== null ? 0.42 : 0.85, 8, 3820, 12, 0.0, 0.94);
    mb.addPrism(fx, fy + 0.28, fz, 0.09, 0.06, 5.4, 8, 3821, 11, 0.0, 0.95);
    mb.addSmoothSphere(fx, fy + 5.75, fz, 0.13, 0.15, 0.13, 2, 18, 0.3, 1.0, 1);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const armX = fx + c * 0.62, armZ = fz + s * 0.62;
    mb.addRotatedBox((fx + armX) * 0.5, fy + 5.32, (fz + armZ) * 0.5, 1.28, 0.09, 0.09, -yaw, 3822, 11, 0.0, 0.96);
    // Flowing double-sided cloth banner (matId = 8 -> GPU wind-animated billow & flutter!)
    const rows = 7, cols = 2, bw = 1.06, bh = 2.65;
    for (let r = 0; r < rows; r++) {
      const v0 = r / rows, v1 = (r + 1) / rows;
      const y0 = fy + 5.26 - v0 * bh, y1 = fy + 5.26 - v1 * bh;
      const taper0 = 1.0 - Math.max(0, v0 - 0.72) * 1.4;
      const taper1 = 1.0 - Math.max(0, v1 - 0.72) * 1.4;
      for (let col = 0; col < cols; col++) {
        const u0 = col / cols, u1 = (col + 1) / cols;
        const d00 = 0.12 + (0.5 + (u0 - 0.5) * taper0) * bw;
        const d10 = 0.12 + (0.5 + (u1 - 0.5) * taper0) * bw;
        const d01 = 0.12 + (0.5 + (u0 - 0.5) * taper1) * bw;
        const d11 = 0.12 + (0.5 + (u1 - 0.5) * taper1) * bw;
        const p00 = [fx + c * d00, y0, fz + s * d00];
        const p10 = [fx + c * d10, y0, fz + s * d10];
        const p01 = [fx + c * d01, y1, fz + s * d01];
        const p11 = [fx + c * d11, y1, fz + s * d11];
        const nF = [-s, 0.08, c], nB = [s, 0.08, -c];
        mb.addTriangle(p00, p01, p10, nF, nF, nF, [u0, v0], [u0, v1], [u1, v0], 0, 8, v0, v1, v0, 1, 1, 1);
        mb.addTriangle(p10, p01, p11, nF, nF, nF, [u1, v0], [u0, v1], [u1, v1], 0, 8, v0, v1, v1, 1, 1, 1);
        mb.addTriangle(p10, p01, p00, nB, nB, nB, [u1, v0], [u0, v1], [u0, v0], 0, 8, v0, v1, v0, 0.92, 0.92, 0.92);
        mb.addTriangle(p11, p01, p10, nB, nB, nB, [u1, v1], [u0, v1], [u1, v0], 0, 8, v1, v1, v0, 0.92, 0.92, 0.92);
      }
    }
    if (addCol) colliders.push({ x: fx, z: fz, r: 0.58 });
  };
  // Twin welcoming Mondstadt banners flanking South Overlook Bridge Head + Blossom Island!
  addBannerFlag(-3.8, 35.5, 0.0);
  addBannerFlag(3.8, 35.5, Math.PI);
  addBannerFlag(-4.6, 11.2, 0.25);
  addBannerFlag(4.6, 11.2, Math.PI - 0.25);

  // =================================================================================================
  // 9B. GRAND SKYWARD GLIDING SANCTUARY (摘星凌云高台, y = 50.0m, 50.8m above Starfell Lake!)
  //     V19 Imperial Antique-Gold & Alabaster Craftsmanship:
  //     - Multi-tiered Octagonal Stone-Gold Sanctuary Dais & Razor-Sharp Wind-Compass Medallion
  //     - 4 Ornate Gilded Sanctuary Flame Braziers (鎏金火盆)
  //     - Double-Tiered Imperial Wind-God Launch Gate (重檐飞阁风神门) w/ Brackets, Chiwen Finials & Keystone
  //     - Recessed Stone & Gold Runway w/ 5 Glowing Anemo Directional Chevrons (> > > > >) & Prow Wing Finials
  //     - 4 High-Altitude GPU-Wind-Animated Silk Banners + Mid-Landing Switchback Torii Gates
  //     - 4 Floating Golden-Anemo Aerial Boost Rings (高空风环加速圈) arcing down to Starfell Lake!
  // =================================================================================================
  const gdAx = 12.0, gdAz = -105.5, gdBx = 5.0, gdBz = -83.5, gdY = 50.0;
  const gdDx = gdBx - gdAx, gdDz = gdBz - gdAz;
  const gdLen = Math.hypot(gdDx, gdDz);
  const gdUx = gdDx / gdLen, gdUz = gdDz / gdLen; // forward along launch runway toward Starfell Lake
  const gdRx = -gdUz, gdRz = gdUx;               // right perpendicular
  const gdYaw = Math.atan2(gdUx, gdUz);          // yaw aligning local +Z along forward runway!
  const gdPt = (lat, up, fwd) => [
    gdAx + gdUx * fwd + gdRx * lat,
    gdY + up,
    gdAz + gdUz * fwd + gdRz * lat,
  ];
  const gdBox = (lat, up, fwd, sx, sy, sz, matId, em = 0.0, partId = 3840, ao = 0.96) => {
    const p = gdPt(lat, up, fwd);
    mb.addRotatedBox(p[0], p[1], p[2], sx, sy, sz, -gdYaw, partId, matId, em, ao);
  };

  // (a) Rear Octagonal Carved Alabaster-Gold Sanctuary Dais & Razor-Sharp Inlaid Wind-Compass (fwd = 3.2m)
  const daisP = gdPt(0, 0, 3.2);
  mb.addPrism(daisP[0], gdY - 1.38, daisP[2], 6.45, 5.95, 1.34, 8, 3841, 12, 0.0, 0.91); // heavy carved stone plinth
  mb.addPrism(daisP[0], gdY - 0.10, daisP[2], 5.65, 5.55, 0.14, 8, 3842, 14, 0.0, 0.97); // alabaster sanctuary inlay
  mb.addPrism(daisP[0], gdY + 0.02, daisP[2], 3.45, 3.42, 0.045, 16, 2, 18, 0.16, 0.99); // TRUE imperial gold outer ring
  mb.addPrism(daisP[0], gdY + 0.04, daisP[2], 2.98, 2.96, 0.035, 16, 3844, 12, 0.0, 0.95); // recessed stone compass floor
  mb.addPrism(daisP[0], gdY + 0.065, daisP[2], 1.24, 1.20, 0.04, 8, 2, 18, 0.22, 1.0);   // golden star collar
  mb.addPrism(daisP[0], gdY + 0.085, daisP[2], 0.96, 0.92, 0.045, 8, 3845, 4, 0.95, 1.0); // glowing Anemo center star
  for (let k = 0; k < 8; k++) {
    const ca = (k / 8) * Math.PI * 2;
    // Raised above inner stone top (gdY + 0.075) so ZERO Z-clipping!
    mb.addRotatedBox(
      daisP[0] + Math.cos(ca) * 2.02, gdY + 0.095, daisP[2] + Math.sin(ca) * 2.02,
      1.68, 0.036, k % 2 === 0 ? 0.18 : 0.11, -ca, 2, 18, 0.20, 1.0
    );
  }

  // (a2) 4 Ornate Gilded Sanctuary Flame Braziers (鎏金火盆) framing the Octagonal Arrival Dais!
  for (const [bLat, bFwd] of [[-4.15, 0.65], [4.15, 0.65], [-4.35, 6.45], [4.35, 6.45]]) {
    const bp = gdPt(bLat, 0.02, bFwd);
    mb.addPrism(bp[0], bp[1], bp[2], 0.56, 0.42, 0.56, 8, 3846, 12, 0.0, 0.94);         // carved stone pedestal
    mb.addPrism(bp[0], bp[1] + 0.54, bp[2], 0.36, 0.58, 0.42, 8, 2, 18, 0.20, 0.98);    // flared antique-gold lotus bowl
    mb.addPrism(bp[0], bp[1] + 0.94, bp[2], 0.60, 0.56, 0.08, 8, 2, 18, 0.25, 1.0);     // gilded rim lip
    mb.addPrism(bp[0], bp[1] + 0.92, bp[2], 0.36, 0.04, 0.68, 6, 3847, 13, 1.0, 1.0);   // warm glowing sacred amber flame
    mb.addSmoothSphere(bp[0], bp[1] + 1.05, bp[2], 0.26, 0.22, 0.26, 3848, 13, 1.0, 1.0, 1);
  }

  // (b) Recessed Carved Stone & Imperial Gold Launch Runway + 5 Luminous Anemo Directional Chevrons (> > > > >)!
  gdBox(0, 0.03, 14.5, 2.75, 0.05, 14.8, 12, 0.0, 3850, 0.94);     // dark carved stone runway track
  gdBox(-1.44, 0.06, 14.5, 0.16, 0.08, 15.0, 18, 0.22, 2, 1.0);    // left antique-gold border trim
  gdBox(1.44, 0.06, 14.5, 0.16, 0.08, 15.0, 18, 0.22, 2, 1.0);     // right antique-gold border trim
  for (let ci = 0; ci < 5; ci++) {
    const cf = 9.0 + ci * 2.85;
    for (const side of [-1, 1]) {
      const cp = gdPt(side * 0.48, 0.085, cf);
      mb.addRotatedBox(cp[0], cp[1], cp[2], 1.28, 0.05, 0.24, -gdYaw + side * 0.62, 3855 + ci, 4, 0.98, 1.0);
      const gp = gdPt(side * 0.56, 0.072, cf - 0.16);
      mb.addRotatedBox(gp[0], gp[1], gp[2], 1.10, 0.035, 0.10, -gdYaw + side * 0.62, 2, 18, 0.24, 1.0);
    }
  }
  // Full-width flush Imperial Gold & Anemo Open Cliff Takeoff Sill + Symmetric Upturned Dragon-Scroll Prow Finials (fwd = 22.8m)
  gdBox(0, 0.055, 22.85, 7.90, 0.11, 0.34, 18, 0.25, 2, 1.0);
  gdBox(0, 0.045, 22.52, 7.65, 0.08, 0.18, 4, 0.98, 3862, 1.0);
  for (const side of [-1, 1]) {
    // Symmetric upturned antique-gold dragon-scroll prow wing finials curving smoothly from the open deck corners!
    const w0 = gdPt(side * 3.72, 0.04, 22.45);
    const w1 = gdPt(side * 4.25, 0.52, 23.15);
    const w2 = gdPt(side * 4.48, 0.98, 23.58);
    addTaperedLimb(mb, w0, w1, 0.20, 0.12, 6, 18, 0.98, 2);
    addTaperedLimb(mb, w1, w2, 0.12, 0.04, 6, 18, 1.0, 2);
    mb.addSmoothSphere(w2[0], w2[1] + 0.06, w2[2], 0.11, 0.11, 0.11, 3, 18, 1.0, 1.0, 1);
  }

  // (c) Ornate Carved Alabaster & Imperial Gold Balustrade + Stepped Side Curbs (leave East entry from Flight 3 open!)
  for (const side of [-1, 1]) {
    const startF = side === -1 ? 6.0 : 1.0;
    const latAt = (f) => {
      const t = f / gdLen;
      const hw = 4.75 * (t > 0.42 ? 1.0 - (t - 0.42) * 0.24 : 1.0);
      return side * (hw - 0.28);
    };
    const pStart = gdPt(latAt(startF), 0, startF);
    const pEnd = gdPt(latAt(19.2), 0, 19.2);
    const rYaw = Math.atan2(pEnd[0] - pStart[0], pEnd[2] - pStart[2]);
    const rLen = Math.hypot(pEnd[0] - pStart[0], pEnd[2] - pStart[2]);
    const rMid = [(pStart[0] + pEnd[0]) * 0.5, gdY, (pStart[2] + pEnd[2]) * 0.5];
    mb.addRotatedBox(rMid[0], gdY + 0.18, rMid[2], 0.42, 0.36, rLen, -rYaw, 3865, 12, 0.0, 0.95);
    mb.addRotatedBox(rMid[0], gdY + 0.92, rMid[2], 0.24, 0.14, rLen, -rYaw, 3866, 14, 0.0, 0.97);
    mb.addRotatedBox(rMid[0], gdY + 1.02, rMid[2], 0.15, 0.075, rLen, -rYaw, 2, 18, 0.22, 0.99); // antique-gold top rail
    mb.addRotatedBox(rMid[0], gdY + 0.56, rMid[2], 0.16, 0.10, rLen, -rYaw, 3868, 11, 0.0, 0.94);
    for (let f = startF; f <= 19.3; f += 2.6) {
      const pp = gdPt(latAt(f), 0, f);
      mb.addPrism(pp[0], gdY + 0.02, pp[2], 0.26, 0.20, 1.12, 8, 3870, 14, 0.0, 0.97);
      mb.addPrism(pp[0], gdY + 1.12, pp[2], 0.22, 0.07, 0.26, 8, 2, 18, 0.25, 1.0); // TRUE gold lotus cap
      mb.addSmoothSphere(pp[0], gdY + 1.40, pp[2], 0.08, 0.09, 0.08, 2, 18, 0.30, 1.0, 1);
    }
    // Rear parapet balustrade behind the dais (fwd = -0.35) with antique-gold cap & central emblem
    gdBox(side * 2.35, 0.54, -0.25, 4.4, 0.95, 0.34, 12, 0.0, 3872, 0.94);
    gdBox(side * 2.35, 1.05, -0.25, 4.5, 0.12, 0.42, 18, 0.22, 2, 0.99);
  }
  // Sacred Rear Anemo Summit Wind Monument (摘星风神碑) + Flanked Cloud-Wing Fin Screens behind the Octagonal Dais!
  const rearP = gdPt(0, 0, -0.30);
  mb.addPrism(rearP[0], gdY + 0.02, rearP[2], 1.15, 0.92, 0.55, 8, 3874, 12, 0.0, 0.95);        // carved stepped stele base
  mb.addPrism(rearP[0], gdY + 0.56, rearP[2], 0.72, 0.42, 3.85, 8, 3874, 14, 0.0, 0.98);        // fluted alabaster Wind Stele
  mb.addPrism(rearP[0], gdY + 1.85, rearP[2], 0.62, 0.62, 0.18, 8, 2, 18, 0.26, 1.0);           // imperial gold waist collar
  mb.addPrism(rearP[0], gdY + 4.35, rearP[2], 0.52, 0.06, 0.82, 8, 2, 18, 0.32, 1.0);           // gilded stele crown spire
  colliders.push({ x: rearP[0], z: rearP[2], r: 0.95, bottomY: gdY - 0.5, topY: gdY + 5.1 });
  WORLD_ROOFS.push({ kind: 'cone', cx: rearP[0], cz: rearP[2], r: 0.85, baseY: gdY + 4.4, peakY: gdY + 5.2, flatTopR: 0.2, surface: 'stone' });
  // Glowing floating Anemo crest diamond + concentric gold halo crowning the Wind Monument!
  const crP = gdPt(0, 5.45, -0.30);
  mb.addPrism(crP[0], crP[1], crP[2], 0.36, 0.02, 0.62, 6, 3874, 4, 1.0, 1.0);
  mb.addPrism(crP[0], crP[1] - 0.62, crP[2], 0.02, 0.36, 0.62, 6, 3874, 4, 1.0, 1.0);
  for (const side of [-1, 1]) {
    // Twin sculpted sweeping golden-alabaster wing fins flanking the Wind Monument!
    addTaperedLimb(mb, gdPt(side * 0.75, 0.85, -0.30), gdPt(side * 1.95, 3.25, -0.30), 0.22, 0.07, 6, 14, 0.97, 3874);
    addTaperedLimb(mb, gdPt(side * 0.85, 1.55, -0.30), gdPt(side * 2.45, 2.75, -0.30), 0.14, 0.04, 6, 18, 1.0, 2);
  }

  // (d) Cantilevered Timber Under-Deck Corbel Brackets (斗拱飞梁) seated cleanly BELOW deck underside (up <= -0.92)!
  for (const side of [-1, 1]) {
    const a1 = gdPt(side * 3.45, -6.2, 14.5);
    const b1 = gdPt(side * 3.05, -0.98, 21.8);
    addTaperedLimb(mb, a1, b1, 0.34, 0.22, 6, 11, 0.88, 3875);
    const a2 = gdPt(side * 3.55, -3.9, 14.5);
    const b2 = gdPt(side * 3.15, -0.98, 18.6);
    addTaperedLimb(mb, a2, b2, 0.28, 0.19, 6, 11, 0.90, 3876);
  }
  gdBox(0, -1.04, 17.5, 6.4, 0.36, 0.46, 11, 0.0, 3877, 0.85);
  gdBox(0, -1.04, 21.6, 6.0, 0.34, 0.44, 11, 0.0, 3878, 0.85);

  // (e) Double-Tiered Imperial Wind-God Launch Gate (重檐飞阁风神门, fwd = 11.4m)!
  const gateF = 11.4;
  for (const side of [-1, 1]) {
    const gp = gdPt(side * 3.55, 0, gateF);
    mb.addPrism(gp[0], gdY, gp[2], 0.76, 0.58, 0.98, 8, 3880, 12, 0.0, 0.95);        // carved sandstone plinth
    mb.addPrism(gp[0], gdY + 0.94, gp[2], 0.54, 0.50, 0.18, 10, 2, 18, 0.22, 0.99);  // gilded base collar
    mb.addPrism(gp[0], gdY + 1.10, gp[2], 0.45, 0.38, 5.48, 10, 3881, 14, 0.0, 0.97);// tall fluted alabaster column
    mb.addPrism(gp[0], gdY + 2.55, gp[2], 0.48, 0.48, 0.18, 10, 2, 18, 0.24, 1.0);   // lower imperial gold ring
    mb.addPrism(gp[0], gdY + 5.15, gp[2], 0.44, 0.44, 0.18, 10, 2, 18, 0.24, 1.0);   // upper imperial gold ring
    mb.addPrism(gp[0], gdY + 6.50, gp[2], 0.68, 0.48, 0.46, 10, 2, 18, 0.28, 1.0);   // ornate antique-gold capital
    // Glowing Anemo vertical rune strip inlaid on inner column face
    gdBox(side * 3.10, 3.72, gateF, 0.10, 3.5, 0.24, 4, 0.95, 3885, 1.0);
    // Carved Liyue-Mondstadt diagonal wooden corbel brackets (雀替) bracing column to crossbeam
    addTaperedLimb(mb, gdPt(side * 3.18, 5.55, gateF), gdPt(side * 1.95, 6.68, gateF), 0.16, 0.12, 6, 11, 0.94, 3886);
    // Hanging warm amber palace lantern suspended from gilded chain below eaves
    const lp = gdPt(side * 2.18, 5.42, gateF);
    addTaperedLimb(mb, [lp[0], gdY + 6.65, lp[2]], [lp[0], lp[1] + 0.36, lp[2]], 0.04, 0.04, 5, 18, 0.96, 2);
    mb.addBox(lp[0], lp[1], lp[2], 0.48, 0.64, 0.48, 3887, 13, 1.0, 1.0);
    mb.addPrism(lp[0], lp[1] + 0.32, lp[2], 0.46, 0.08, 0.24, 6, 2, 18, 0.26, 1.0);
    mb.addPrism(lp[0], lp[1] - 0.36, lp[2], 0.22, 0.06, 0.16, 6, 2, 18, 0.26, 1.0);
    // Sweeping upturned terracotta wing eaves + golden corner finial tips
    const ep = gdPt(side * 4.85, 7.22, gateF);
    mb.addRotatedBox(ep[0], ep[1], ep[2], 2.7, 0.34, 2.05, -gdYaw, 3889, 15, 0.0, 0.97);
    const tipP = gdPt(side * 6.25, 7.52, gateF);
    mb.addSmoothSphere(tipP[0], tipP[1], tipP[2], 0.16, 0.20, 0.16, 2, 18, 0.30, 1.0, 1);
    // Upper tier chiwen gold finials (鸱吻) crowning the double-eave roof ridge!
    const cwP = gdPt(side * 3.15, 9.25, gateF);
    mb.addPrism(cwP[0], cwP[1], cwP[2], 0.24, 0.07, 0.72, 6, 2, 18, 0.32, 1.0);
  }
  // Lower beam, gold imperial plaque & lower wide terracotta eaves
  gdBox(0, 6.82, gateF, 8.8, 0.56, 0.74, 11, 0.0, 3890, 0.96);
  gdBox(0, 7.06, gateF + 0.40, 3.3, 0.68, 0.16, 18, 0.28, 2, 1.0); // glowing antique-gold imperial plaque
  gdBox(0, 7.06, gateF - 0.40, 3.3, 0.68, 0.16, 18, 0.28, 2, 1.0); // back-side imperial gold plaque too!
  gdBox(0, 7.42, gateF, 9.8, 0.46, 2.25, 15, 0.0, 3891, 0.97);     // Tier-1 grand terracotta eaves
  // Tier-2 raised crimson clerestory + upper imperial pavilion roof + antique-gold ridge crest!
  gdBox(0, 8.02, gateF, 6.0, 0.78, 1.15, 14, 0.0, 3892, 0.97);     // alabaster upper clerestory drum
  gdBox(0, 8.68, gateF, 7.4, 0.56, 1.85, 15, 0.0, 3893, 0.98);     // Tier-2 imperial terracotta crown roof
  gdBox(0, 9.08, gateF, 6.8, 0.28, 0.46, 18, 0.30, 2, 1.0);        // imperial antique-gold roof ridge
  // Solid Walkable Roof Physics on 50m Wind-God Launch Gate (both Tier-1 & Tier-2 roofs!) + gate column colliders
  const g50P = gdPt(0, 0, gateF);
  WORLD_ROOFS.push({ kind: 'box', cx: g50P[0], cz: g50P[2], hx: 5.05, hz: 1.25, yaw: -gdYaw, topY: gdY + 7.66, surface: 'stone' });
  WORLD_ROOFS.push({ kind: 'box', cx: g50P[0], cz: g50P[2], hx: 3.78, hz: 1.02, yaw: -gdYaw, topY: gdY + 9.02, surface: 'stone' });
  for (const side of [-1, 1]) {
    const gcp = gdPt(side * 3.55, 0, gateF);
    colliders.push({ x: gcp[0], z: gcp[2], r: 0.62, bottomY: gdY - 0.5, topY: gdY + 7.2 });
  }
  // Central floating golden-collared Anemo Diamond Keystone suspended inside the Wind Gate!
  const ksP = gdPt(0, 5.75, gateF);
  mb.addPrism(ksP[0], ksP[1], ksP[2], 0.46, 0.02, 0.78, 6, 3894, 4, 1.0, 1.0);
  mb.addPrism(ksP[0], ksP[1] - 0.78, ksP[2], 0.02, 0.46, 0.78, 6, 3895, 4, 1.0, 1.0);
  mb.addPrism(ksP[0], ksP[1] - 0.06, ksP[2], 0.54, 0.54, 0.10, 6, 2, 18, 0.28, 1.0);

  // (f) 4 High-Altitude GPU-Wind-Animated Silk Banners & Twin Prow Launch Beacons!
  for (const side of [-1, 1]) {
    const bp = gdPt(side * 3.18, 0.02, 21.8);
    addStoneLantern(mb, bp[0], bp[1], bp[2], 3896 + (side > 0 ? 1 : 0));
    const bRear = gdPt(side * 4.35, 0.02, 1.6);
    addBannerFlag(bRear[0], bRear[2], gdYaw + (side > 0 ? Math.PI : 0), gdY, false);
    const bFwd = gdPt(side * 3.42, 0.02, 17.6);
    addBannerFlag(bFwd[0], bFwd[2], gdYaw + (side > 0 ? Math.PI : 0), gdY, false);
    // Festive Prayer-Flag Garlands uniting the 50m Wind-God Gate eaves with all 4 banner poles!
    const gEave = gdPt(side * 4.85, 7.22, gateF);
    for (const [endP, segsG] of [[gdPt(side * 4.35, 5.25, 1.6), 6], [gdPt(side * 3.42, 5.25, 17.6), 5]]) {
      for (let gi = 0; gi < segsG; gi++) {
        const t0 = gi / segsG, t1 = (gi + 1) / segsG, tm = (t0 + t1) * 0.5;
        const lP = (t) => [gEave[0] + (endP[0] - gEave[0]) * t, gEave[1] + (endP[1] - gEave[1]) * t - Math.sin(t * Math.PI) * 1.05, gEave[2] + (endP[2] - gEave[2]) * t];
        addTaperedLimb(mb, lP(t0), lP(t1), 0.03, 0.03, 4, 18, 0.96, 2);
        const m = lP(tm);
        const pm = gi % 3 === 0 ? 15 : gi % 3 === 1 ? 18 : 4;
        mb.addPrism(m[0], m[1] - 0.44, m[2], 0.02, 0.19, 0.42, 4, pm === 18 ? 2 : 3898 + gi, pm, pm === 4 ? 0.9 : 0.15, 0.98);
      }
    }
  }

  // (g) Switchback Mountain Skyway Entrance, Scenic Mid-Landing Torii Gates & Lanterns!
  addStoneLantern(mb, 41.2, sampleTerrainHeight(41.2, -65.2) - 0.1, -65.2, 3900);
  addStoneLantern(mb, 46.8, sampleTerrainHeight(46.8, -62.5) - 0.1, -62.5, 3901);
  const addLandingTorii = (lx, ly, lz, yaw, seed) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const side of [-1, 1]) {
      const px = lx + c * side * 2.15, pz = lz + s * side * 2.15;
      mb.addPrism(px, ly, pz, 0.34, 0.28, 0.55, 8, seed, 12, 0.0, 0.94);
      mb.addPrism(px, ly + 0.52, pz, 0.20, 0.17, 4.15, 8, seed + 1, 15, 0.0, 0.96);
    }
    mb.addRotatedBox(lx, ly + 4.45, lz, 5.4, 0.36, 0.44, -yaw, seed + 2, 11, 0.0, 0.96);
    mb.addRotatedBox(lx, ly + 4.92, lz, 6.2, 0.36, 1.25, -yaw, seed + 3, 15, 0.0, 0.97);
    mb.addRotatedBox(lx, ly + 5.20, lz, 5.6, 0.16, 0.32, -yaw, 2, 18, 0.26, 1.0);
    WORLD_ROOFS.push({ kind: 'box', cx: lx, cz: lz, hx: 3.20, hz: 0.72, yaw: -yaw, topY: ly + 5.14, surface: 'stone' });
    for (const side of [-1, 1]) {
      colliders.push({ x: lx + c * side * 2.15, z: lz + s * side * 2.15, r: 0.36, bottomY: ly - 0.5, topY: ly + 4.9 });
    }
  };
  // Mid-Landing 1 (望湖石台, y=20.0m) Torii & beacons
  addLandingTorii(63.2, 20.0, -80.4, 0.72, 3902);
  addStoneLantern(mb, 65.5, 20.0, -80.2, 3906);
  addStoneLantern(mb, 62.6, 20.0, -84.0, 3907);
  // Mid-Landing 2 (云岚观景台, y=35.0m) Torii & beacons
  addLandingTorii(37.6, 35.0, -99.4, 0.58, 3910);
  addStoneLantern(mb, 39.8, 35.0, -99.8, 3914);
  addStoneLantern(mb, 36.2, 35.0, -102.6, 3915);

  // (h) 10x EDGE OVERLOOK SANCTUARY (天际边缘高台, y=220m) & MOUNT EVEREST 350x SUPREME SANCTUARY (珠峰350层云巅台, y=630m)!
  const addTeleportAnchorSpire = (ax, ay, az, seed) => {
    mb.addPrism(ax, ay + 0.02, az, 1.05, 0.82, 0.36, 8, seed, 12, 0.0, 0.96);
    mb.addPrism(ax, ay + 0.38, az, 0.42, 0.22, 2.35, 6, seed + 1, 14, 0.0, 0.98);
    mb.addPrism(ax, ay + 1.45, az, 0.46, 0.46, 0.14, 6, 2, 18, 0.28, 1.0);
    mb.addPrism(ax, ay + 2.85, az, 0.42, 0.02, 0.95, 6, seed + 2, 4, 1.0, 1.0);
    mb.addPrism(ax, ay + 2.85 - 0.95, az, 0.02, 0.42, 0.95, 6, seed + 3, 4, 1.0, 1.0);
  };

  const addGrandSkySanctuary = (ax, az, bx, bz, deckY, halfW, scaleK, openSide, seedBase) => {
    const sDx = bx - ax, sDz = bz - az;
    const sLen = Math.hypot(sDx, sDz) || 1;
    const sUx = sDx / sLen, sUz = sDz / sLen;
    const sRx = -sUz, sRz = sUx;
    const sYaw = Math.atan2(sUx, sUz);
    const sPt = (lat, up, fwd) => [ax + sUx * fwd + sRx * lat, deckY + up, az + sUz * fwd + sRz * lat];
    const sBox = (lat, up, fwd, sx, sy, sz, matId, em = 0.0, pId = seedBase, ao = 0.96) => {
      const p = sPt(lat, up, fwd);
      mb.addRotatedBox(p[0], p[1], p[2], sx, sy, sz, -sYaw, pId, matId, em, ao);
    };

    // 1. Grand Octagonal Sun-Gold Wind-Compass Dais (rear arrival plaza)
    const dP = sPt(0, 0, 5.2);
    mb.addPrism(dP[0], deckY - 1.6, dP[2], halfW * 1.12, halfW * 1.05, 1.56, 8, seedBase, 12, 0.0, 0.92);
    mb.addPrism(dP[0], deckY - 0.10, dP[2], halfW * 0.96, halfW * 0.94, 0.14, 8, seedBase + 1, 14, 0.0, 0.97);
    mb.addPrism(dP[0], deckY + 0.02, dP[2], 4.8, 4.76, 0.05, 16, 2, 18, 0.22, 1.0);
    mb.addPrism(dP[0], deckY + 0.04, dP[2], 4.2, 4.18, 0.04, 16, seedBase + 2, 12, 0.0, 0.95);
    mb.addPrism(dP[0], deckY + 0.08, dP[2], 1.55, 1.50, 0.05, 8, seedBase + 3, 4, 0.98, 1.0);
    for (let k = 0; k < 8; k++) {
      const ca = (k / 8) * Math.PI * 2;
      mb.addRotatedBox(dP[0] + Math.cos(ca) * 2.85, deckY + 0.10, dP[2] + Math.sin(ca) * 2.85, 2.35, 0.04, 0.22, -ca, 2, 18, 0.24, 1.0);
    }

    // 2. Glowing Teleport Waypoint Anchor Spire (传送锚点) right beside the arrival dais!
    const wpP = sPt(-halfW * 0.56, 0.02, 4.2);
    addTeleportAnchorSpire(wpP[0], wpP[1], wpP[2], seedBase + 10);

    // 3. 4 Gilded Sanctuary Flame Braziers framing the Dais
    for (const [bl, bf] of [[-halfW * 0.78, 1.5], [halfW * 0.78, 1.5], [-halfW * 0.78, 9.2], [halfW * 0.78, 9.2]]) {
      const bp = sPt(bl, 0.02, bf);
      mb.addPrism(bp[0], bp[1], bp[2], 0.68, 0.50, 0.68, 8, seedBase + 15, 12, 0.0, 0.95);
      mb.addPrism(bp[0], bp[1] + 0.66, bp[2], 0.44, 0.70, 0.50, 8, 2, 18, 0.22, 0.99);
      mb.addPrism(bp[0], bp[1] + 1.12, bp[2], 0.44, 0.04, 0.85, 6, seedBase + 16, 13, 1.0, 1.0);
    }

    // 4. Recessed Stone & Sun-Gold Launch Runway + 6 Glowing Anemo Directional Chevrons (> > >)
    const runStart = 10.5, runEnd = sLen - 1.2, runMid = (runStart + runEnd) * 0.5, runL = runEnd - runStart;
    sBox(0, 0.03, runMid, 3.6, 0.06, runL, 12, 0.0, seedBase + 20, 0.95);
    sBox(-1.90, 0.06, runMid, 0.20, 0.09, runL + 0.2, 18, 0.24, 2, 1.0);
    sBox(1.90, 0.06, runMid, 0.20, 0.09, runL + 0.2, 18, 0.24, 2, 1.0);
    for (let ci = 0; ci < 6; ci++) {
      const cf = runStart + 1.8 + ci * ((runL - 3.2) / 5);
      for (const side of [-1, 1]) {
        const cp = sPt(side * 0.62, 0.09, cf);
        mb.addRotatedBox(cp[0], cp[1], cp[2], 1.65, 0.06, 0.30, -sYaw + side * 0.62, seedBase + 22 + ci, 4, 1.0, 1.0);
      }
    }
    // Flush full-width Sun-Gold Takeoff Sill + Symmetric Upturned Dragon-Scroll Prow Finials
    const tipHw = halfW * (1.0 - 0.58 * 0.24);
    sBox(0, 0.06, sLen - 0.25, tipHw * 1.96, 0.14, 0.42, 18, 0.28, 2, 1.0);
    sBox(0, 0.05, sLen - 0.65, tipHw * 1.90, 0.09, 0.22, 4, 1.0, seedBase + 30, 1.0);
    for (const side of [-1, 1]) {
      const w0 = sPt(side * (tipHw - 0.25), 0.05, sLen - 0.5);
      const w1 = sPt(side * (tipHw + 0.75), 1.15, sLen + 0.95);
      addTaperedLimb(mb, w0, w1, 0.26, 0.05, 6, 18, 1.0, 2);
      mb.addSmoothSphere(w1[0], w1[1] + 0.08, w1[2], 0.16, 0.16, 0.16, 3, 18, 1.0, 1.0, 1);
      const lbP = sPt(side * (tipHw - 0.75), 0.02, sLen - 1.4);
      addStoneLantern(mb, lbP[0], lbP[1], lbP[2], seedBase + 31 + (side > 0 ? 1 : 0));
    }

    // 5. Ornate Alabaster & Sun-Gold Side Balustrades (respecting open stair entry!)
    for (const side of [-1, 1]) {
      const startF = side === openSide ? 8.5 : 1.2;
      const endF = sLen - 3.6;
      const latAt = (f) => {
        const t = f / sLen;
        return side * (halfW * (t > 0.42 ? 1.0 - (t - 0.42) * 0.24 : 1.0) - 0.34);
      };
      const p0 = sPt(latAt(startF), 0, startF), p1 = sPt(latAt(endF), 0, endF);
      const rYaw = Math.atan2(p1[0] - p0[0], p1[2] - p0[2]);
      const rLen = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
      const rMid = [(p0[0] + p1[0]) * 0.5, deckY, (p0[2] + p1[2]) * 0.5];
      mb.addRotatedBox(rMid[0], deckY + 0.20, rMid[2], 0.48, 0.40, rLen, -rYaw, seedBase + 34, 12, 0.0, 0.95);
      mb.addRotatedBox(rMid[0], deckY + 1.02, rMid[2], 0.28, 0.16, rLen, -rYaw, seedBase + 35, 14, 0.0, 0.97);
      mb.addRotatedBox(rMid[0], deckY + 1.14, rMid[2], 0.18, 0.09, rLen, -rYaw, 2, 18, 0.24, 1.0);
      for (let f = startF; f <= endF + 0.2; f += 3.4) {
        const pp = sPt(latAt(f), 0, f);
        mb.addPrism(pp[0], deckY + 0.02, pp[2], 0.30, 0.22, 1.24, 8, seedBase + 36, 14, 0.0, 0.97);
        mb.addPrism(pp[0], deckY + 1.24, pp[2], 0.26, 0.07, 0.30, 8, 2, 18, 0.28, 1.0);
      }
      // Rear parapet (leave central rear gap if openSide === 0 for rear stair arrival!)
      if (openSide !== 0) {
        sBox(side * halfW * 0.50, 0.58, -0.30, halfW * 0.94, 1.05, 0.40, 12, 0.0, seedBase + 38, 0.95);
        sBox(side * halfW * 0.50, 1.14, -0.30, halfW * 0.96, 0.14, 0.48, 18, 0.24, 2, 1.0);
      } else {
        sBox(side * halfW * 0.68, 0.58, -0.30, halfW * 0.54, 1.05, 0.40, 12, 0.0, seedBase + 38, 0.95);
        sBox(side * halfW * 0.68, 1.14, -0.30, halfW * 0.56, 0.14, 0.48, 18, 0.24, 2, 1.0);
      }
    }

    // 6. Grand Double-Tiered Imperial Wind-God Launch Gate (重檐飞阁风神门) + 4 Waving Banners!
    const gateF = sLen * 0.50;
    const gSpan = halfW * 0.72;
    for (const side of [-1, 1]) {
      const gp = sPt(side * gSpan, 0, gateF);
      mb.addPrism(gp[0], deckY, gp[2], 0.92, 0.70, 1.15, 8, seedBase + 40, 12, 0.0, 0.95);
      mb.addPrism(gp[0], deckY + 1.12, gp[2], 0.58, 0.48, 6.8 * scaleK, 10, seedBase + 41, 14, 0.0, 0.97);
      mb.addPrism(gp[0], deckY + 3.2 * scaleK, gp[2], 0.62, 0.62, 0.22, 10, 2, 18, 0.26, 1.0);
      mb.addPrism(gp[0], deckY + 6.4 * scaleK, gp[2], 0.56, 0.56, 0.22, 10, 2, 18, 0.26, 1.0);
      mb.addPrism(gp[0], deckY + 7.8 * scaleK, gp[2], 0.86, 0.60, 0.56, 10, 2, 18, 0.30, 1.0);
      sBox(side * (gSpan - 0.52), 4.4 * scaleK, gateF, 0.14, 4.4 * scaleK, 0.30, 4, 0.98, seedBase + 42, 1.0);
      addTaperedLimb(mb, sPt(side * (gSpan - 0.45), 6.6 * scaleK, gateF), sPt(side * (gSpan * 0.52), 7.9 * scaleK, gateF), 0.20, 0.14, 6, 11, 0.94, seedBase + 43);
      const lp = sPt(side * (gSpan * 0.58), 6.3 * scaleK, gateF);
      addTaperedLimb(mb, [lp[0], deckY + 7.9 * scaleK, lp[2]], [lp[0], lp[1] + 0.42, lp[2]], 0.05, 0.05, 5, 18, 0.98, 2);
      mb.addBox(lp[0], lp[1], lp[2], 0.60, 0.80, 0.60, seedBase + 44, 13, 1.0, 1.0);
      // 4 Waving High-Altitude Silk Banners
      const bR = sPt(side * (halfW - 0.6), 0.02, 2.2);
      addBannerFlag(bR[0], bR[2], sYaw + (side > 0 ? Math.PI : 0), deckY, false);
      const bF = sPt(side * (tipHw - 0.5), 0.02, sLen - 5.5);
      addBannerFlag(bF[0], bF[2], sYaw + (side > 0 ? Math.PI : 0), deckY, false);
      // Warm embedded gilded deck floor lanterns lining both timber walkways + pier-anchored under-prow corbel trusses!
      for (const flFwd of [11.5, 16.5, 21.5]) {
        if (flFwd < sLen - 2.5) {
          const flP = sPt(side * 2.75, 0.04, flFwd);
          mb.addPrism(flP[0], flP[1], flP[2], 0.36, 0.32, 0.08, 6, 2, 18, 0.25, 1.0);
          mb.addPrism(flP[0], flP[1] + 0.06, flP[2], 0.24, 0.22, 0.07, 6, seedBase + 52, 13, 1.0, 1.0);
        }
      }
      // Exact stone pier #10 coordinate (i=10 of segs=16 => t=0.625) so diagonal corbels anchor 100% INSIDE the solid stone pier!
      const pierF = sLen * 0.625;
      const pierHw = halfW * (1.0 - (0.625 - 0.42) * 0.24) - 0.35;
      addTaperedLimb(mb, sPt(side * pierHw, -9.2, pierF), sPt(side * (tipHw - 0.55), -0.95, sLen - 1.2), 0.52, 0.30, 6, 11, 0.88, seedBase + 53);
      addTaperedLimb(mb, sPt(side * pierHw, -5.2, pierF), sPt(side * (tipHw - 0.50), -0.95, sLen * 0.82), 0.42, 0.26, 6, 11, 0.90, seedBase + 54);
      // Secondary mid-span pier #5 (t=0.3125) bracing forward toward pier #10!
      const midPierF = sLen * 0.3125;
      const midPierHw = halfW - 0.35;
      addTaperedLimb(mb, sPt(side * midPierHw, -7.8, midPierF), sPt(side * pierHw, -1.0, pierF), 0.46, 0.30, 6, 11, 0.88, seedBase + 55);
    }
    // Horizontal carved timber & stone cross-tie beams uniting left/right piers underneath the 285m & 630m decks!
    const p10F = sLen * 0.625;
    const p10Span = (halfW * (1.0 - (0.625 - 0.42) * 0.24) - 0.35) * 2.0;
    sBox(0, -1.05, sLen - 1.2, tipHw * 1.85, 0.44, 0.58, 11, 0.0, seedBase + 56, 0.86);
    sBox(0, -5.2, p10F, p10Span + 0.6, 0.55, 0.65, 12, 0.0, seedBase + 57, 0.88);
    sBox(0, -9.2, p10F, p10Span + 0.8, 0.62, 0.72, 12, 0.0, seedBase + 58, 0.86);
    sBox(0, -7.8, sLen * 0.3125, (halfW - 0.35) * 2.0 + 0.6, 0.58, 0.68, 12, 0.0, seedBase + 59, 0.86);
    sBox(0, 8.2 * scaleK, gateF, gSpan * 2.45, 0.68, 0.88, 11, 0.0, seedBase + 45, 0.96);
    sBox(0, 8.45 * scaleK, gateF + 0.48, 4.2, 0.85, 0.20, 18, 0.30, 2, 1.0);
    sBox(0, 8.45 * scaleK, gateF - 0.48, 4.2, 0.85, 0.20, 18, 0.30, 2, 1.0);
    sBox(0, 8.92 * scaleK, gateF, gSpan * 2.85, 0.58, 2.75, 15, 0.0, seedBase + 46, 0.97);
    sBox(0, 9.68 * scaleK, gateF, gSpan * 1.75, 0.95, 1.45, 14, 0.0, seedBase + 47, 0.97);
    sBox(0, 10.45 * scaleK, gateF, gSpan * 2.20, 0.66, 2.25, 15, 0.0, seedBase + 48, 0.98);
    sBox(0, 10.95 * scaleK, gateF, gSpan * 2.05, 0.34, 0.54, 18, 0.32, 2, 1.0);
    // Solid Walkable Roof Physics on 285m & 630m Double-Tiered Imperial Wind-God Gates!
    const gsP = sPt(0, 0, gateF);
    WORLD_ROOFS.push({ kind: 'box', cx: gsP[0], cz: gsP[2], hx: gSpan * 1.46, hz: 1.48, yaw: -sYaw, topY: deckY + 8.92 * scaleK + 0.32, surface: 'stone' });
    WORLD_ROOFS.push({ kind: 'box', cx: gsP[0], cz: gsP[2], hx: gSpan * 1.14, hz: 1.22, yaw: -sYaw, topY: deckY + 10.45 * scaleK + 0.36, surface: 'stone' });
    for (const side of [-1, 1]) {
      const gcp = sPt(side * gSpan, 0, gateF);
      colliders.push({ x: gcp[0], z: gcp[2], r: 0.78, bottomY: deckY - 0.5, topY: deckY + 8.8 * scaleK });
    }
    const ks = sPt(0, 6.8 * scaleK, gateF);
    mb.addPrism(ks[0], ks[1], ks[2], 0.58, 0.02, 0.98, 6, seedBase + 49, 4, 1.0, 1.0);
    mb.addPrism(ks[0], ks[1] - 0.98, ks[2], 0.02, 0.58, 0.98, 6, seedBase + 50, 4, 1.0, 1.0);

    // 7. Festive Himalayan-Liyue Hanging Prayer-Flag Garlands (悬链祈福彩旗绳) strung between Gate & Banner Poles!
    const addGarland = (pA, pB, sag, count) => {
      for (let gi = 0; gi < count; gi++) {
        const t0 = gi / count, t1 = (gi + 1) / count, tm = (t0 + t1) * 0.5;
        const lerpS = (t) => [
          pA[0] + (pB[0] - pA[0]) * t,
          pA[1] + (pB[1] - pA[1]) * t - Math.sin(t * Math.PI) * sag,
          pA[2] + (pB[2] - pA[2]) * t,
        ];
        const a = lerpS(t0), b = lerpS(t1), m = lerpS(tm);
        addTaperedLimb(mb, a, b, 0.035, 0.035, 4, 18, 0.95, 2);
        // Alternating crimson, sun-gold & glowing Anemo diamond prayer pennants!
        const penMat = gi % 3 === 0 ? 15 : gi % 3 === 1 ? 18 : 4;
        const penPart = gi % 3 === 1 ? 2 : seedBase + 60 + gi;
        mb.addPrism(m[0], m[1] - 0.52, m[2], 0.02, 0.22, 0.50, 4, penPart, penMat, penMat === 4 ? 0.9 : 0.15, 0.98);
      }
    };
    for (const side of [-1, 1]) {
      const eavePt = sPt(side * (gSpan * 1.18), 8.6 * scaleK, gateF);
      const rearPoleTop = sPt(side * (halfW - 0.6), 5.3, 2.2);
      const fwdPoleTop = sPt(side * (tipHw - 0.5), 5.3, sLen - 5.5);
      addGarland(eavePt, rearPoleTop, 1.45, 7);
      addGarland(eavePt, fwdPoleTop, 1.25, 6);
    }

    // 8. Rear Guardian Stele / Welcoming Arch crowning the back of the Sanctuary Dais!
    if (openSide === 0) {
      // Rear stair arrival (Everest 630m): twin ornate golden-alabaster guardian obelisks flanking stair entrance!
      for (const side of [-1, 1]) {
        const ob = sPt(side * 3.15, 0.02, -0.25);
        mb.addPrism(ob[0], ob[1], ob[2], 0.65, 0.44, 4.4, 8, seedBase + 70, 14, 0.0, 0.97);
        mb.addPrism(ob[0], ob[1] + 4.35, ob[2], 0.52, 0.05, 0.95, 8, 2, 18, 0.30, 1.0);
        mb.addBox(ob[0], ob[1] + 3.2, ob[2], 0.46, 0.55, 0.46, seedBase + 71, 13, 1.0, 1.0);
        colliders.push({ x: ob[0], z: ob[2], r: 0.62, bottomY: deckY - 0.5, topY: deckY + 4.5 });
        WORLD_ROOFS.push({ kind: 'cone', cx: ob[0], cz: ob[2], r: 0.62, baseY: deckY + 4.35, peakY: deckY + 5.25, flatTopR: 0.2, surface: 'stone' });
      }
    } else {
      // Solid rear parapet (Edge Deck 285m): grand Sacred Edge Wind Monument (天际凌云碑)!
      const mP = sPt(0, 0.02, -0.35);
      mb.addPrism(mP[0], mP[1], mP[2], 1.45, 1.15, 0.72, 8, seedBase + 72, 12, 0.0, 0.95);
      mb.addPrism(mP[0], mP[1] + 0.70, mP[2], 0.88, 0.52, 4.8, 8, seedBase + 73, 14, 0.0, 0.98);
      mb.addPrism(mP[0], mP[1] + 5.45, mP[2], 0.62, 0.06, 1.15, 8, 2, 18, 0.32, 1.0);
      colliders.push({ x: mP[0], z: mP[2], r: 1.15, bottomY: deckY - 0.5, topY: deckY + 5.5 });
      WORLD_ROOFS.push({ kind: 'cone', cx: mP[0], cz: mP[2], r: 1.0, baseY: deckY + 5.45, peakY: deckY + 6.55, flatTopR: 0.25, surface: 'stone' });
      for (const side of [-1, 1]) {
        addTaperedLimb(mb, sPt(side * 0.95, 1.1, -0.35), sPt(side * 2.8, 4.2, -0.35), 0.26, 0.07, 6, 18, 1.0, 2);
      }
    }
  };

  // Build 10x South World-Edge Panoramic Sanctuary (天际边缘高台, y = 285.0m, openSide = -1 East stair entry!)
  addGrandSkySanctuary(0.0, 960.0, 0.0, 924.0, 285.0, 7.4, 1.08, -1, 4100);
  // Build Mount Everest 350x Supreme Sky-Sanctuary (珠峰350层云巅台, y = 630.0m, openSide = 0 Rear stair entry!)
  addGrandSkySanctuary(-420.0, -562.0, -400.0, -535.0, EVEREST_DECK_Y, 7.2, 1.15, 0, 4200);
  // Glowing Teleport Anchor Spire on 50m Lakeside Gliding Sanctuary too (all 4 summit decks unified!)
  const wp50 = gdPt(-2.95, 0.02, 2.8);
  addTeleportAnchorSpire(wp50[0], wp50[1], wp50[2], 4090);
  // Scenic Crimson-Gold Mountain Torii Gates & Warm Lanterns on Everest 570m & 600m Switchback Cloud Landings!
  addLandingTorii(-454.0, 570.0, -583.0, -0.78, 4260);
  addStoneLantern(mb, -456.5, 570.0, -580.5, 4264);
  addStoneLantern(mb, -451.5, 570.0, -586.0, 4265);
  addLandingTorii(-420.5, 600.0, -600.0, 0.32, 4270);
  addStoneLantern(mb, -424.0, 600.0, -601.5, 4274);
  addStoneLantern(mb, -417.0, 600.0, -598.5, 4275);

  // Colossal Mount Everest Central Celestial Spire Core anchoring 540.0m snow peak -> 630.0m (90m tall!)
  mb.addPrism(EVEREST_CX, EVEREST_PEAK_Y - 12.0, EVEREST_CZ, 12.5, 6.8, 92.0, 12, 4280, 12, 0.0, 0.90);
  colliders.push({ x: EVEREST_CX, z: EVEREST_CZ, r: 11.4, bottomY: EVEREST_PEAK_Y - 14.0, topY: EVEREST_DECK_Y - 1.5 });
  mb.addPrism(EVEREST_CX, EVEREST_PEAK_Y + 26.0, EVEREST_CZ, 10.6, 10.6, 1.4, 12, 2, 18, 0.25, 1.0);
  mb.addPrism(EVEREST_CX, EVEREST_PEAK_Y + 58.0, EVEREST_CZ, 8.8, 8.8, 1.4, 12, 2, 18, 0.25, 1.0);
  // Everest 540.0m (300x player height) Open SW Snow Balcony Base Camp (clear of 630m deck overhang!):
  const evBcX = -429.0, evBcZ = -545.5;
  mb.addPrism(evBcX, EVEREST_PEAK_Y - 0.12, evBcZ, 5.2, 4.9, 0.18, 8, 4284, 14, 0.0, 0.96);
  mb.addPrism(evBcX, EVEREST_PEAK_Y + 0.05, evBcZ, 3.1, 3.05, 0.04, 12, 2, 18, 0.22, 1.0);
  addTeleportAnchorSpire(evBcX - 3.6, EVEREST_PEAK_Y, evBcZ - 1.5, 4285);
  addStoneLantern(mb, evBcX - 2.8, EVEREST_PEAK_Y, evBcZ + 3.4, 4290);
  addStoneLantern(mb, evBcX + 3.2, EVEREST_PEAK_Y, evBcZ + 2.8, 4291);
  addBannerFlag(evBcX - 4.4, evBcZ + 1.8, 0.45, EVEREST_PEAK_Y, false);
  addBannerFlag(evBcX + 4.4, evBcZ - 1.2, -1.15, EVEREST_PEAK_Y, false);
  // Sculpted Everest 540m Summit Crimson-Gold Memorial Torii Arch flanking the balcony edge!
  addLandingTorii(evBcX + 0.4, EVEREST_PEAK_Y, evBcZ + 4.1, 0.62, 4294);

  // 8 Monumental Jueyun-Karst Stone Spires (绝云间巨型喀斯特峰林) dotting the 10x continent vista!
  const karstSpires = [
    [-280, 180, 18, 6.5, 108],
    [340, -290, 22, 8.0, 128],
    [420, 240, 20, 7.2, 118],
    [-360, 440, 21, 7.5, 122],
    [160, -520, 24, 8.5, 138],
    [-140, 560, 19, 6.8, 104],
    [560, -80, 23, 8.2, 134],
    [-580, 140, 22, 7.8, 126],
  ];
  karstSpires.forEach(([kx, kz, rB, rT, h], idx) => {
    const ky = sampleTerrainHeight(kx, kz) - 12.0;
    mb.addPrism(kx, ky, kz, rB, rT, h, 7, 4350 + idx, 10, 0.0, 0.90);
    mb.addPrism(kx + rB * 0.55, ky, kz - rB * 0.35, rB * 0.62, rT * 0.55, h * 0.68, 7, 4360 + idx, 10, 0.0, 0.88);
    // Gleaming antique-gold sky-pavilion finial atop tallest karst spires!
    mb.addPrism(kx, ky + h - 0.5, kz, rT * 0.65, 0.35, 4.8, 8, 4370 + idx, 15, 0.0, 0.96);
    mb.addPrism(kx, ky + h + 4.1, kz, 0.55, 0.05, 1.8, 6, 2, 18, 0.28, 1.0);
    // Solid Karst Spire Shaft & Walkable Summit Pavilion Roof Physics!
    colliders.push({ x: kx, z: kz, r: (rB + rT) * 0.44, bottomY: ky, topY: ky + h - 0.8 });
    WORLD_ROOFS.push({ kind: 'cone', cx: kx, cz: kz, r: rT * 1.08, baseY: ky + h - 0.45, peakY: ky + h + 4.4, flatTopR: 0.55, surface: 'stone' });
    WORLD_ROOFS.push({ kind: 'cone', cx: kx + rB * 0.55, cz: kz - rB * 0.35, r: rT * 0.65, baseY: ky + h * 0.68, peakY: ky + h * 0.68, flatTopR: rT * 0.55, surface: 'stone' });
  });

  // (i) Floating Genshin Golden-Anemo Aerial Boost Rings (50m Lakeside + 220m Edge Deck + 630m Mount Everest!)
  for (const ring of ANEMO_BOOST_RINGS) {
    const segs = 20;
    const rc = Math.cos(ring.yaw), rs = Math.sin(ring.yaw);
    const toW = (lx, ly, lz) => [ring.x + lx * rc + lz * rs, ring.y + ly, ring.z - lx * rs + lz * rc];
    const thickG = ring.r > 4.5 ? 0.26 : 0.16;
    const thickE = ring.r > 4.5 ? 0.14 : 0.085;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const g0 = toW(Math.cos(a0) * ring.r, Math.sin(a0) * ring.r, 0);
      const g1 = toW(Math.cos(a1) * ring.r, Math.sin(a1) * ring.r, 0);
      addTaperedLimb(mb, g0, g1, thickG, thickG, 6, 18, 0.98, 2);
      const e0 = toW(Math.cos(a0) * (ring.r - thickG * 2.0), Math.sin(a0) * (ring.r - thickG * 2.0), 0);
      const e1 = toW(Math.cos(a1) * (ring.r - thickG * 2.0), Math.sin(a1) * (ring.r - thickG * 2.0), 0);
      addTaperedLimb(mb, e0, e1, thickE, thickE, 5, 4, 1.0, 3920 + ring.id);
    }
    for (let k = 0; k < 4; k++) {
      const ca = k * Math.PI * 0.5;
      const s0 = toW(Math.cos(ca) * (ring.r + 0.08), Math.sin(ca) * (ring.r + 0.08), 0);
      const s1 = toW(Math.cos(ca) * (ring.r + ring.r * 0.24), Math.sin(ca) * (ring.r + ring.r * 0.24), 0);
      addTaperedLimb(mb, s0, s1, thickG * 1.15, 0.02, 5, 18, 1.0, 2);
    }
  }

  // Wooden Trail Signpost beside South Overlook crossroad + Barrels by Windmill
  const sgX = 4.6, sgZ = 39.2;
  const sgY = sampleTerrainHeight(sgX, sgZ);
  mb.addPrism(sgX, sgY - 0.3, sgZ, 0.11, 0.09, 2.55, 6, 3830, 11, 0.0, 0.94);
  mb.addRotatedBox(sgX + 0.32, sgY + 1.98, sgZ, 0.95, 0.24, 0.08, 0.35, 3831, 11, 0.0, 0.96);
  mb.addRotatedBox(sgX - 0.28, sgY + 1.62, sgZ, 0.88, 0.24, 0.08, -0.55, 3832, 11, 0.0, 0.96);
  colliders.push({ x: sgX, z: sgZ, r: 0.35 });

  // 10. 14 Trailside Stone Lanterns (lining South Promenade & Autumn Maple Path)
  const lanternSpots = [
    [-3.8, 43.0], [3.8, 43.0], [-4.2, 54.0], [4.2, 54.0],
    [28.0, 44.0], [36.0, 52.0], [52.0, 58.0], [58.0, 48.0],
    [48.0, -14.0], [60.0, -20.0],
    [-44.0, -18.0], [-58.0, -22.0],
    [-26.0, 46.0], [-36.0, 54.0],
  ];
  lanternSpots.forEach(([lx, lz], idx) => {
    const ly = sampleTerrainHeight(lx, lz);
    if (ly < WATER_Y + 0.3) return;
    addStoneLantern(mb, lx, ly - 0.15, lz, 3500 + idx);
    colliders.push({ x: lx, z: lz, r: 0.46 });
  });

  return { mesh: mb.build(), colliders };
}

function addStoneLantern(mb, x, y, z, seed) {
  mb.addPrism(x, y, z, 0.38, 0.28, 0.35, 6, seed, 12, 0.0, 0.92);
  mb.addPrism(x, y + 0.30, z, 0.16, 0.14, 1.05, 6, seed, 12, 0.0, 0.94);
  mb.addBox(x, y + 1.55, z, 0.34, 0.38, 0.34, seed, 13, 1.0, 1.0); // warm glowing amber lantern core
  mb.addPrism(x, y + 1.72, z, 0.50, 0.06, 0.38, 6, seed, 12, 0.0, 0.95);
}

export function getWindmillHub() {
  const wmX = 84.0, wmZ = -34.0;
  const wmY = sampleTerrainHeight(wmX, wmZ);
  const yaw = Math.atan2(-wmX, -wmZ);
  return {
    x: wmX + Math.sin(yaw) * 2.95,
    y: wmY + 10.6,
    z: wmZ + Math.cos(yaw) * 2.95,
    yaw,
  };
}

/**
 * Separate Rotating Mondstadt Windmill Sails (centered at local origin, spins in XY plane around +Z)
 */
export function buildWindmillSailsMesh() {
  const mb = new MeshBuilder();
  mb.addBox(0, 0, 0, 0.65, 0.65, 0.65, 3350, 11, 0.0, 0.95);
  for (let b = 0; b < 4; b++) {
    const ang = b * Math.PI * 0.5;
    const c = Math.cos(ang), s = Math.sin(ang);
    const xf = (lx, ly, lz) => [lx * c - ly * s, lx * s + ly * c, lz];
    const pushQuad = (a, bPt, cPt, d, matId) => {
      mb.addFlatTriangle(a, bPt, cPt, 3351 + b, matId, 0.0, 0.96);
      mb.addFlatTriangle(a, cPt, d, 3351 + b, matId, 0.0, 0.96);
    };
    // Main timber spar (length 5.6m)
    const s0 = xf(0.25, -0.10, 0.14), s1 = xf(5.6, -0.07, 0.14), s2 = xf(5.6, 0.07, 0.14), s3 = xf(0.25, 0.10, 0.14);
    const sb0 = xf(0.25, -0.10, -0.14), sb1 = xf(5.6, -0.07, -0.14), sb2 = xf(5.6, 0.07, -0.14), sb3 = xf(0.25, 0.10, -0.14);
    pushQuad(s0, s1, s2, s3, 11);
    pushQuad(sb1, sb0, sb3, sb2, 11);
    pushQuad(s3, s2, sb2, sb3, 11);
    pushQuad(sb0, sb1, s1, s0, 11);

    // Cream cloth lattice sail panel attached along timber spar (Mondstadt white canvas!)
    const c0 = xf(1.15, 0.08, 0.06), c1 = xf(5.65, 0.06, 0.06), c2 = xf(5.65, 1.48, -0.18), c3 = xf(1.15, 1.32, -0.18);
    pushQuad(c0, c1, c2, c3, 14);
    pushQuad(c1, c0, c3, c2, 14);
  }
  return mb.build();
}

/**
 * Helper: Organic tapered limb connecting point A to point B cleanly
 */
function addTaperedLimb(mb, a, b, rA, rB, sides, matId, ao = 0.90, partId = 0) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  const dir = [dx / len, dy / len, dz / len];
  const up = Math.abs(dir[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
  let ux = up[1] * dir[2] - up[2] * dir[1];
  let uy = up[2] * dir[0] - up[0] * dir[2];
  let uz = up[0] * dir[1] - up[1] * dir[0];
  const uLen = Math.hypot(ux, uy, uz) || 1;
  ux /= uLen; uy /= uLen; uz /= uLen;
  const vx = dir[1] * uz - dir[2] * uy;
  const vy = dir[2] * ux - dir[0] * uz;
  const vz = dir[0] * uy - dir[1] * ux;

  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);
    const p00 = [a[0] + (ux * c0 + vx * s0) * rA, a[1] + (uy * c0 + vy * s0) * rA, a[2] + (uz * c0 + vz * s0) * rA];
    const p10 = [a[0] + (ux * c1 + vx * s1) * rA, a[1] + (uy * c1 + vy * s1) * rA, a[2] + (uz * c1 + vz * s1) * rA];
    const p01 = [b[0] + (ux * c0 + vx * s0) * rB, b[1] + (uy * c0 + vy * s0) * rB, b[2] + (uz * c0 + vz * s0) * rB];
    const p11 = [b[0] + (ux * c1 + vx * s1) * rB, b[1] + (uy * c1 + vy * s1) * rB, b[2] + (uz * c1 + vz * s1) * rB];
    const u0 = i / sides, u1 = (i + 1) / sides;
    mb.addFlatTriangle(p00, p11, p10, partId, matId, 0.0, ao, [u0, 0], [u1, 1], [u1, 0]);
    mb.addFlatTriangle(p00, p01, p11, partId, matId, 0.0, ao, [u0, 0], [u0, 1], [u1, 1]);
  }
}

/**
 * Helper: Curved 2-segment Alpha-Cutout Foliage Card with Bent Canopy-Sphere Normals (Genshin / BotW secret!)
 */
function addFoliageCard(mb, cx, cy, cz, width, height, yaw, pitch, crownCenter, windWeight, ao) {
  const cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const xf = (lx, ly, lz) => {
    const py = ly * cp - lz * sp;
    const pz = ly * sp + lz * cp;
    return [cx + lx * cyaw - pz * syaw, cy + py, cz + lx * syaw + pz * cyaw];
  };
  const hw = width * 0.5, hh = height * 0.5, bow = -0.22 * width;
  const v = [
    xf(-hw, -hh, bow), xf(0, -hh, 0), xf(hw, -hh, bow),
    xf(-hw, hh, bow), xf(0, hh, 0), xf(hw, hh, bow),
  ];
  const uvs = [
    [0.0, 0.0], [0.5, 0.0], [1.0, 0.0],
    [0.0, 1.0], [0.5, 1.0], [1.0, 1.0],
  ];
  // Bent canopy-sphere normals so light wraps seamlessly across the entire foliage crown!
  const norms = v.map((p) => {
    const dx = p[0] - crownCenter[0];
    const dy = p[1] - crownCenter[1];
    const dz = p[2] - crownCenter[2];
    const dLen = Math.hypot(dx, dy, dz) || 1;
    return normalizeVec([(dx / dLen) * 0.80, (dy / dLen) * 0.72 + 0.36, (dz / dLen) * 0.80]);
  });
  const radialShade = v.map((p) => {
    const hNorm = Math.max(0.28, Math.min(1.0, 0.52 + (p[1] - crownCenter[1]) * 0.24));
    return hNorm;
  });
  const tri = (i0, i1, i2) => {
    mb.addTriangle(
      v[i0], v[i1], v[i2],
      norms[i0], norms[i1], norms[i2],
      uvs[i0], uvs[i1], uvs[i2],
      1, radialShade[i0], windWeight, windWeight, windWeight,
      ao * radialShade[i0], ao * radialShade[i1], ao * radialShade[i2]
    );
  };
  tri(0, 1, 4); tri(0, 4, 3);
  tri(1, 2, 5); tri(1, 5, 4);
}

/**
 * Instanced Genshin Alpha-Cutout Broadleaf / Maple / Ginkgo / Sakura Tree Mesh
 * - Organic curved trunk + 3 tilted forked boughs
 * - 32 intersecting bowed alpha-cutout foliage cards with bent canopy-sphere normals!
 */
export function buildBroadleafTreeMesh() {
  const mb = new MeshBuilder();
  // Organic flared curved trunk + 3 gnarled root buttresses + 3 continuous angled branches extending cleanly into crown lobes
  addTaperedLimb(mb, [0, -1.05, 0], [0.06, 1.35, -0.04], 0.46, 0.25, 7, 11, 0.86);
  addTaperedLimb(mb, [0.02, 0.35, 0.0], [0.58, -0.65, 0.32], 0.18, 0.08, 5, 11, 0.82);
  addTaperedLimb(mb, [-0.02, 0.32, 0.0], [-0.54, -0.65, 0.38], 0.17, 0.08, 5, 11, 0.82);
  addTaperedLimb(mb, [0.0, 0.30, -0.02], [-0.08, -0.65, -0.60], 0.17, 0.08, 5, 11, 0.82);
  addTaperedLimb(mb, [0.06, 1.30, -0.04], [-0.04, 3.05, 0.04], 0.25, 0.14, 6, 11, 0.90);
  addTaperedLimb(mb, [0.02, 2.25, 0.0], [-1.25, 3.65, 0.65], 0.16, 0.07, 5, 11, 0.90);
  addTaperedLimb(mb, [0.02, 2.40, 0.0], [1.30, 3.80, -0.52], 0.15, 0.07, 5, 11, 0.90);
  addTaperedLimb(mb, [-0.02, 2.65, 0.02], [0.22, 3.65, 1.18], 0.14, 0.06, 5, 11, 0.90);

  const crownCenter = [0.0, 4.18, 0.0];
  const lobes = [
    { x: 0.0, y: 4.55, z: 0.0, r: 1.42, s: 2.75, n: 10, w: 1.05, ao: 0.98 },
    { x: -1.40, y: 3.75, z: 0.70, r: 0.98, s: 2.25, n: 7, w: 0.85, ao: 0.90 },
    { x: 1.42, y: 3.92, z: -0.58, r: 1.00, s: 2.28, n: 7, w: 0.90, ao: 0.92 },
    { x: 0.25, y: 3.65, z: 1.36, r: 0.94, s: 2.15, n: 7, w: 0.78, ao: 0.88 },
    { x: -0.35, y: 5.42, z: -0.30, r: 0.92, s: 2.12, n: 7, w: 1.18, ao: 1.00 },
  ];
  let idx = 0;
  for (const lb of lobes) {
    for (let k = 0; k < lb.n; k++) {
      idx++;
      const a = (k / lb.n) * Math.PI * 2 + hash2(idx, 2.1) * 0.9;
      const dist = lb.r * (0.25 + hash2(idx, 5.7) * 0.62);
      const px = lb.x + Math.cos(a) * dist;
      const py = lb.y + (hash2(idx, 8.3) - 0.45) * lb.r * 0.9;
      const pz = lb.z + Math.sin(a) * dist;
      const yaw = a + Math.PI * 0.5 + (hash2(idx, 3.9) - 0.5) * 1.2;
      const pitch = (hash2(idx, 6.4) - 0.5) * 1.15;
      const cardSz = lb.s * (0.84 + hash2(idx, 1.7) * 0.34);
      addFoliageCard(mb, px, py, pz, cardSz, cardSz * 0.92, yaw, pitch, crownCenter, lb.w, lb.ao);
    }
  }
  return mb.build();
}

/**
 * Instanced Genshin Alpha-Cutout Highland Pine Tree Mesh
 * - Tapered evergreen trunk + 30 angled pine-bough foliage cards in 5 descending radial whorls!
 */
export function buildPineTreeMesh() {
  const mb = new MeshBuilder();
  addTaperedLimb(mb, [0, -0.90, 0], [0.04, 3.4, -0.03], 0.34, 0.14, 6, 11, 0.85);
  addTaperedLimb(mb, [0.04, 3.35, -0.03], [0, 7.1, 0], 0.14, 0.03, 5, 11, 0.92);

  const crownCenter = [0.0, 4.4, 0.0];
  const whorls = [
    { y: 2.05, r: 1.45, sz: 2.35, count: 7, pitch: 0.42, w: 0.45, ao: 0.82 },
    { y: 3.35, r: 1.22, sz: 2.10, count: 7, pitch: 0.48, w: 0.68, ao: 0.88 },
    { y: 4.55, r: 0.95, sz: 1.80, count: 6, pitch: 0.54, w: 0.88, ao: 0.94 },
    { y: 5.75, r: 0.65, sz: 1.45, count: 5, pitch: 0.60, w: 1.05, ao: 0.98 },
    { y: 6.75, r: 0.28, sz: 1.15, count: 5, pitch: 0.72, w: 1.20, ao: 1.00 },
  ];
  let idx = 100;
  for (const wh of whorls) {
    for (let k = 0; k < wh.count; k++) {
      idx++;
      const a = (k / wh.count) * Math.PI * 2 + wh.y * 0.85;
      const px = Math.cos(a) * wh.r;
      const pz = Math.sin(a) * wh.r;
      const py = wh.y + (hash2(idx, 4.4) - 0.5) * 0.35;
      addFoliageCard(mb, px, py, pz, wh.sz, wh.sz * 0.88, -a + Math.PI * 0.5, wh.pitch, crownCenter, wh.w, wh.ao);
    }
  }
  return mb.build();
}

/**
 * Deterministic placement for 240 Multi-Species Trees across all 6 Biomes
 * Returns { broadleafData, broadleafCount, pineData, pineCount, colliders, mapPoints }
 * Per-instance layout (8 floats = 2 vec4s):
 *   aInstPosScale  (x, y, z, scale)
 *   aInstTreeStyle (yaw, speciesId [0=Emerald, 1=Ginkgo Gold, 2=Crimson Maple, 3=Sakura Pink, 4=Pine, 5=Jade Bamboo], hueJitter, seed)
 */
export function buildTreeInstances(landmarkColliders = []) {
  const broadleaf = [];
  const pine = [];
  const colliders = [];
  const mapPoints = [];

  const isValid = (x, z, minClear = 3.2) => {
    const r = Math.hypot(x, z);
    if (r > PLAYABLE_RADIUS - 4.0) return false;
    const y = sampleTerrainHeight(x, z);
    if (y < WATER_Y + 0.42) return false;
    // Reject steep cliff walls and lake embankments so tree trunks never protrude from rock faces
    const hRx = sampleTerrainHeight(x + 1.4, z);
    const hDz = sampleTerrainHeight(x, z + 1.4);
    const hLx = sampleTerrainHeight(x - 1.4, z);
    const hUz = sampleTerrainHeight(x, z - 1.4);
    const maxSlope = Math.max(Math.abs(hRx - y), Math.abs(hDz - y), Math.abs(hLx - y), Math.abs(hUz - y));
    if (maxSlope > 0.65) return false;
    const { flatMask } = sampleRoadAndPlazaMask(x, z);
    if (r > 15.0 && flatMask > 0.44) return false;
    if (r <= 15.0 && r < 6.8) return false; // keep central pavilion clear
    if (isNearBridgeOrPier(x, z, 3.8)) return false;
    if (Math.hypot(x - SPAWN_POS.x, z - SPAWN_POS.z) < 9.5) return false;
    // Keep Hero camera foreground sightline (south-east shore) open for an unobstructed lake vista
    if (z > 32.0 && z < 56.0 && x > -8.0 && x < 24.0) return false;
    for (let k = 1; k < DISTRICT_ANCHORS.length; k++) {
      if (Math.hypot(x - DISTRICT_ANCHORS[k].x, z - DISTRICT_ANCHORS[k].z) < 8.5) return false;
    }
    for (const c of landmarkColliders) {
      if (Math.hypot(x - c.x, z - c.z) < c.r + minClear) return false;
    }
    for (const c of colliders) {
      if (Math.hypot(x - c.x, z - c.z) < c.r + minClear) return false;
    }
    return true;
  };

  // 1. Hand-curated 7 Sakura & Golden Osmanthus trees framing Starfell Blossom Island!
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.42;
    const rr = 8.4 + hash2(i, 7.1) * 3.0;
    const x = Math.cos(a) * rr;
    const z = Math.sin(a) * rr;
    if (!isValid(x, z, 2.2)) continue;
    const y = sampleTerrainHeight(x, z);
    const sc = 0.78 + hash2(i, 3.3) * 0.30;
    const species = i % 3 === 0 ? 1 : 3; // Golden Osmanthus + Sakura Blossom
    broadleaf.push(x, y, z, sc, hash2(i, 9.2) * Math.PI * 2, species, hash2(i, 1.4), hash2(i, 4.9));
    colliders.push({ x, z, r: 0.56 * sc });
    mapPoints.push({ x, z, r: 2.8 * sc, species });
  }

  // 2. Scatter ~235 Biome-Themed Trees across the 5 outer realms
  let attempts = 0;
  while (broadleaf.length / 8 + pine.length / 8 < 242 && attempts < 2800) {
    attempts++;
    const ang = hash2(attempts * 1.37, 2.91) * Math.PI * 2;
    const rad = 35.0 + Math.pow(hash2(attempts * 2.13, 8.47), 0.72) * 74.0;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    if (!isValid(x, z, 3.5)) continue;

    const y = sampleTerrainHeight(x, z);
    const biome = getBiomeIdAt(x, z);
    const hRand = hash2(attempts * 3.1, 6.2);
    const yaw = hash2(attempts * 5.7, 1.9) * Math.PI * 2;
    const jitter = hash2(attempts * 7.3, 4.1);
    const seed = hash2(attempts * 9.1, 3.7);

    let usePine = false;
    let species = 0; // Emerald Broadleaf
    let sc = 0.90 + hRand * 0.55;

    if (biome === 1) {
      // Zone 1: Highland Pine & Waterfall Ridge
      usePine = hRand < 0.78;
      species = usePine ? 4 : 0;
      sc = usePine ? 0.95 + hRand * 0.65 : 0.85 + hRand * 0.45;
    } else if (biome === 2) {
      // Zone 2: Qinglan Sunlit Meadow (Emerald Oaks + sparse Blossom/Pine)
      usePine = hRand > 0.84;
      species = usePine ? 4 : hRand < 0.14 ? 3 : 0;
    } else if (biome === 3) {
      // Zone 3: Danfeng Autumn Maple & Golden Ginkgo Hills
      usePine = false;
      species = hRand < 0.52 ? 2 : hRand < 0.88 ? 1 : 0; // Crimson Maple + Golden Ginkgo
      sc = 0.92 + hRand * 0.58;
    } else if (biome === 4) {
      // Zone 4: Cangzhu Karst & Jade Bamboo / Cliff Pines
      usePine = hRand < 0.68;
      species = usePine ? 5 : hRand < 0.85 ? 0 : 1; // Jade Pine/Bamboo + Emerald
      sc = usePine ? 0.90 + hRand * 0.62 : 0.88 + hRand * 0.42;
    } else {
      // Zone 5: Lakeside Willows, Broadleafs & Sakura
      usePine = hRand > 0.82;
      species = usePine ? 4 : hRand < 0.22 ? 3 : 0;
    }

    if (usePine) {
      pine.push(x, y, z, sc, yaw, species, jitter, seed);
    } else {
      broadleaf.push(x, y, z, sc, yaw, species, jitter, seed);
    }
    colliders.push({ x, z, r: 0.58 * sc });
    mapPoints.push({ x, z, r: 2.9 * sc, species });
  }

  // 3. Scatter +340 Grand Continental Forests across the 10x expanded outer alpine valleys (r = 150..940m, below snowline!)
  let macroAttempts = 0;
  let macroAdded = 0;
  while (macroAdded < 340 && macroAttempts < 2400) {
    macroAttempts++;
    const ang = hash2(macroAttempts * 1.91, 4.37) * Math.PI * 2;
    const rad = 155.0 + Math.sqrt(hash2(macroAttempts * 2.73, 7.11)) * 790.0;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    const y = sampleTerrainHeight(x, z);
    if (y < WATER_Y + 2.0 || y > 138.0) continue; // Keep alpine snowfields above 140m pure white!
    const slope = Math.max(
      Math.abs(sampleTerrainHeight(x + 4.0, z) - y),
      Math.abs(sampleTerrainHeight(x, z + 4.0) - y)
    ) / 4.0;
    if (slope > 0.42) continue;
    if (isNearBridgeOrPier(x, z, 10.0)) continue;
    const biome = getBiomeIdAt(x, z);
    const hRand = hash2(macroAttempts * 3.7, 8.2);
    const sc = 2.1 + hRand * 2.1; // Grand monumental trees visible from 220m & 630m high-altitude vistas!
    const yaw = hash2(macroAttempts * 5.3, 2.7) * Math.PI * 2;
    const jitter = hash2(macroAttempts * 6.1, 4.9);
    const seed = hash2(macroAttempts * 7.9, 1.3);
    const usePine = y > 68.0 || biome === 1 || biome === 4 || hRand > 0.52;
    const species = usePine ? (biome === 4 ? 5 : 4) : (biome === 3 ? (hRand < 0.5 ? 2 : 1) : (hRand < 0.16 ? 3 : 0));
    if (usePine) pine.push(x, y - 0.3, z, sc, yaw, species, jitter, seed);
    else broadleaf.push(x, y - 0.3, z, sc, yaw, species, jitter, seed);
    mapPoints.push({ x, z, r: 5.5 * sc, species });
    macroAdded++;
  }

  return {
    broadleafData: new Float32Array(broadleaf),
    broadleafCount: broadleaf.length / 8,
    pineData: new Float32Array(pine),
    pineCount: pine.length / 8,
    colliders,
    mapPoints,
  };
}

/**
 * Instanced Mid-Canopy Genshin Flowering Shrub & Forest Fern Mesh (10 bowed alpha-cutout cards + woody base!)
 */
export function buildShrubMesh() {
  const mb = new MeshBuilder();
  // Grounded woody root stems so shrubs never float on gentle meadow slopes
  addTaperedLimb(mb, [0, -0.35, 0], [0.16, 0.42, 0.10], 0.09, 0.03, 5, 11, 0.80);
  addTaperedLimb(mb, [0, -0.35, 0], [-0.18, 0.38, -0.08], 0.08, 0.03, 5, 11, 0.80);

  const domeCenter = [0.0, 0.62, 0.0];
  for (let i = 0; i < 10; i++) {
    const isTop = i >= 7;
    const a = (i / (isTop ? 3 : 7)) * Math.PI * 2 + hash2(i, 4.7) * 0.6;
    const rad = isTop ? 0.18 : 0.48 + hash2(i, 8.2) * 0.24;
    const px = Math.cos(a) * rad;
    const pz = Math.sin(a) * rad;
    const py = isTop ? 0.94 + hash2(i, 3.1) * 0.18 : 0.56 + hash2(i, 6.5) * 0.26;
    const sz = isTop ? 1.18 : 1.28 + hash2(i, 1.9) * 0.28;
    const pitch = isTop ? 0.95 : (hash2(i, 2.4) - 0.35) * 0.72;
    addFoliageCard(mb, px, py, pz, sz, sz * 0.88, a + Math.PI * 0.5, pitch, domeCenter, isTop ? 0.75 : 0.55, isTop ? 1.0 : 0.88);
  }
  return mb.build();
}

/**
 * 460 GPU-Instanced Mid-Canopy Flowering Shrubs & Forest Ferns bridging grass and tall trees!
 */
export function buildShrubInstances(existingColliders = []) {
  const data = [];
  let attempts = 0;
  const maxCount = 460;

  while (data.length / 8 < maxCount && attempts < 4200) {
    attempts++;
    const u = hash2(attempts * 1.43, 5.19);
    const ang = hash2(attempts * 2.71, 8.63) * Math.PI * 2;
    let x, z;
    if (u < 0.08) {
      // Blossom Island hydrangea & sakura flower bushes
      const rad = 7.4 + hash2(attempts, 3.4) * 5.2;
      x = Math.cos(ang) * rad;
      z = Math.sin(ang) * rad;
    } else if (u < 0.24) {
      // Lush bushes framing South Spawn Overlook & trail edges!
      const rad = 4.2 + hash2(attempts, 6.1) * 20.0;
      x = SPAWN_POS.x + Math.cos(ang) * rad;
      z = SPAWN_POS.z + Math.sin(ang) * rad;
    } else {
      const rad = 32.0 + Math.pow(hash2(attempts * 3.17, 1.93), 0.74) * 70.0;
      x = Math.cos(ang) * rad;
      z = Math.sin(ang) * rad;
    }

    const r = Math.hypot(x, z);
    if (r > PLAYABLE_RADIUS - 3.0) continue;
    const y = sampleTerrainHeight(x, z);
    if (y < WATER_Y + 0.32) continue;
    const maxSlope = Math.max(
      Math.abs(sampleTerrainHeight(x + 1.0, z) - y),
      Math.abs(sampleTerrainHeight(x - 1.0, z) - y),
      Math.abs(sampleTerrainHeight(x, z + 1.0) - y),
      Math.abs(sampleTerrainHeight(x, z - 1.0) - y)
    );
    if (maxSlope > 0.56) continue;
    const { roadMask } = sampleRoadAndPlazaMask(x, z);
    if (roadMask > 0.56) continue;
    if (isNearBridgeOrPier(x, z, 2.2)) continue;
    if (Math.hypot(x - SPAWN_POS.x, z - SPAWN_POS.z) < 4.2) continue;
    let blocked = false;
    for (const c of existingColliders) {
      if (Math.hypot(x - c.x, z - c.z) < c.r + 0.75) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    const biome = getBiomeIdAt(x, z);
    const hRand = hash2(attempts * 4.3, 9.7);
    let species = 6; // Lush Valberry Emerald Shrub
    if (biome === 0) species = hRand < 0.45 ? 3 : hRand < 0.78 ? 7 : 6;      // Sakura + Hydrangea + Emerald
    else if (biome === 1) species = hRand < 0.55 ? 4 : 6;                    // Forest Fern + Emerald Bush
    else if (biome === 2) species = hRand < 0.32 ? 7 : 6;                    // Hydrangea Blue + Mondstadt Bush
    else if (biome === 3) species = hRand < 0.38 ? 2 : hRand < 0.72 ? 1 : 6; // Crimson + Golden + Emerald
    else if (biome === 4) species = hRand < 0.45 ? 5 : 7;                    // Jade Fern + Hydrangea
    else species = hRand < 0.40 ? 7 : 6;

    const sc = 0.68 + hash2(attempts * 5.1, 2.8) * 0.64;
    const yaw = hash2(attempts * 6.9, 4.2) * Math.PI * 2;
    data.push(x, y - 0.06, z, sc, yaw, species, hash2(attempts, 7.3), hash2(attempts, 1.5));
  }

  return { instanceData: new Float32Array(data), count: data.length / 8 };
}

/**
 * Instanced Tall Arching Lakeside Cattail Reed Clump Mesh (aMeta.x = 2 reed blades, 3 brown cattail heads!)
 */
export function buildReedMesh() {
  const mb = new MeshBuilder();
  const reedCount = 9;
  for (let i = 0; i < reedCount; i++) {
    const a = (i / reedCount) * Math.PI * 2 + hash2(i, 3.1) * 0.5;
    const ox = Math.cos(a) * (0.08 + hash2(i, 5.2) * 0.28);
    const oz = Math.sin(a) * (0.08 + hash2(i, 7.4) * 0.28);
    const h = 1.15 + hash2(i, 2.9) * 0.80;
    const lean = 0.24 + hash2(i, 6.1) * 0.32;
    const c = Math.cos(a), s = Math.sin(a);
    const w = 0.048;
    const pt = (u, yFrac, bendFrac) => [
      ox + (-s * u + c * lean * bendFrac),
      -0.15 + yFrac * h,
      oz + (c * u + s * lean * bendFrac),
    ];
    const n = normalizeVec([c * 0.5, 0.82, s * 0.5]);
    const p0L = pt(-w, 0.0, 0.0), p0R = pt(w, 0.0, 0.0);
    const p1L = pt(-w * 0.72, 0.45, 0.24), p1R = pt(w * 0.72, 0.45, 0.24);
    const p2L = pt(-w * 0.36, 0.82, 0.65), p2R = pt(w * 0.36, 0.82, 0.65);
    const tip = pt(0.0, 1.0, 1.0);

    const tri = (pA, pB, pC, vA, vB, vC) => {
      mb.addTriangle(pA, pB, pC, n, n, n, [0, vA], [1, vB], [0.5, vC], 2, 0, vA, vB, vC, 0.72 + vA * 0.28, 0.72 + vB * 0.28, 0.72 + vC * 0.28);
    };
    tri(p0L, p0R, p1R, 0.0, 0.0, 0.45); tri(p0L, p1R, p1L, 0.0, 0.45, 0.45);
    tri(p1L, p1R, p2R, 0.45, 0.45, 0.82); tri(p1L, p2R, p2L, 0.45, 0.82, 0.82);
    tri(p2L, p2R, tip, 0.82, 0.82, 1.0);

    // Every 3rd tall reed sports a velvety brown cattail head near the top!
    if (i % 3 === 0) {
      const ch = pt(0.0, 0.84, 0.68);
      mb.addPrism(ch[0], ch[1] - 0.14, ch[2], 0.044, 0.042, 0.28, 6, 3, 0, 0.82, 0.96);
    }
  }
  return mb.build();
}

/**
 * 320 GPU-Instanced Lakeside Cattail Reed Clumps ringing Starfell Lake, Blossom Island & Waterfall Plunge Pool!
 */
export function buildReedInstances() {
  const data = [];
  let attempts = 0;
  const maxCount = 320;

  while (data.length / 8 < maxCount && attempts < 7000) {
    attempts++;
    const u = hash2(attempts * 1.61, 4.23);
    const ang = hash2(attempts * 2.39, 9.11) * Math.PI * 2;
    let x, z;
    if (u < 0.24) {
      // Blossom Island shoreline ring
      const rad = 11.5 + hash2(attempts, 3.7) * 5.5;
      x = Math.cos(ang) * rad;
      z = Math.sin(ang) * rad;
    } else if (u < 0.84) {
      // Outer Starfell Lake shoreline ring
      const rad = 26.0 + hash2(attempts, 6.9) * 16.5;
      x = Math.cos(ang) * rad;
      z = Math.sin(ang) * rad;
    } else {
      // Northern Waterfall Plunge Pool shore
      const rad = 7.5 + hash2(attempts, 8.2) * 5.8;
      x = -9.0 + Math.cos(ang) * rad;
      z = -86.0 + Math.sin(ang) * rad;
    }

    const targetWater = u >= 0.84 ? POND_Y : WATER_Y;
    const y = sampleTerrainHeight(x, z);
    if (y < targetWater - 0.22 || y > targetWater + 0.42) continue;
    if (isNearBridgeOrPier(x, z, 2.4)) continue;

    const sc = 0.78 + hash2(attempts * 4.1, 7.2) * 0.56;
    const yaw = hash2(attempts * 5.7, 2.3) * Math.PI * 2;
    data.push(x, y, z, sc, yaw, 0.0, hash2(attempts, 8.8), hash2(attempts, 1.9));
  }

  return { instanceData: new Float32Array(data), count: data.length / 8 };
}

/**
 * Instanced Mossy Boulder / Liyue Karst Rock Mesh (faceted polyhedron with flat top terrace)
 */
export function buildBoulderMesh() {
  const mb = new MeshBuilder();
  // Faceted irregular boulder (radius ~1.0, height ~1.0) scaled non-uniformly per instance
  mb.addPrism(0, -0.35, 0, 1.05, 0.86, 0.68, 7, 0, 10, 0.0, 0.88);
  mb.addPrism(0.06, 0.28, -0.05, 0.84, 0.52, 0.48, 7, 0, 10, 0.0, 0.96);
  return mb.build();
}

/**
 * 72 Mossy Shoreline Boulders & Towering Liyue Karst Stone Spires
 * Per-instance layout (8 floats):
 *   aInstPosScale (x, y, z, scaleXZ)
 *   aInstStyle    (scaleY, yaw, isKarstPillar, seed)
 */
export function buildBoulderInstances(existingColliders = []) {
  const data = [];
  const colliders = [];

  const fits = (x, z, rad) => {
    const r = Math.hypot(x, z);
    if (r > PLAYABLE_RADIUS + 4.0) return false;
    const by = sampleTerrainHeight(x, z);
    const maxSlope = Math.max(
      Math.abs(sampleTerrainHeight(x + 1.4, z) - by),
      Math.abs(sampleTerrainHeight(x - 1.4, z) - by),
      Math.abs(sampleTerrainHeight(x, z + 1.4) - by),
      Math.abs(sampleTerrainHeight(x, z - 1.4) - by)
    );
    if (maxSlope > 0.65) return false;
    const { flatMask } = sampleRoadAndPlazaMask(x, z);
    if (flatMask > 0.48) return false;
    if (isNearBridgeOrPier(x, z, 3.6)) return false;
    if (Math.hypot(x - SPAWN_POS.x, z - SPAWN_POS.z) < 9.5) return false;
    // Keep Hero camera foreground sightline (south-east shore) open for an unobstructed lake vista
    if (z > 32.0 && z < 56.0 && x > -8.0 && x < 24.0) return false;
    for (let k = 0; k < DISTRICT_ANCHORS.length; k++) {
      if (Math.hypot(x - DISTRICT_ANCHORS[k].x, z - DISTRICT_ANCHORS[k].z) < (k === 0 ? 13.0 : 9.0)) return false;
    }
    for (const c of existingColliders) {
      if (Math.hypot(x - c.x, z - c.z) < c.r + rad + 1.2) return false;
    }
    for (const c of colliders) {
      if (Math.hypot(x - c.x, z - c.z) < c.r + rad + 1.2) return false;
    }
    return true;
  };

  // 1. 18 Dramatic Liyue Karst Stone Spires framing Zone 4 & outer cliffs
  for (let i = 0; i < 40 && colliders.length < 18; i++) {
    const ang = i < 18
      ? Math.PI * 0.56 + (hash2(i, 4.1) - 0.5) * 0.95 // Concentrated in Zone 4 Karst Realm
      : hash2(i, 8.7) * Math.PI * 2;
    const dist = 80.0 + hash2(i, 2.3) * 32.0;
    const x = Math.cos(ang) * dist;
    const z = Math.sin(ang) * dist;
    const scXZ = 2.4 + hash2(i, 5.5) * 2.1;
    if (!fits(x, z, scXZ)) continue;
    const y = sampleTerrainHeight(x, z) - 0.6;
    const scY = 10.0 + hash2(i, 9.1) * 14.0;
    data.push(x, y, z, scXZ, scY, hash2(i, 6.6) * Math.PI * 2, 1.0, hash2(i, 1.2));
    colliders.push({ x, z, r: scXZ * 0.88 });
  }

  // 2. 54 Mossy Shoreline & Meadow Boulders
  for (let i = 0; i < 360 && data.length / 8 < 72; i++) {
    const isShore = i % 2 === 0;
    const ang = hash2(i * 1.9, 3.4) * Math.PI * 2;
    const dist = isShore ? 27.0 + hash2(i * 2.7, 7.2) * 17.0 : 42.0 + hash2(i * 3.1, 5.8) * 58.0;
    const x = Math.cos(ang) * dist;
    const z = Math.sin(ang) * dist;
    const scXZ = 1.1 + hash2(i, 8.3) * 1.65;
    if (!fits(x, z, scXZ)) continue;
    const y = sampleTerrainHeight(x, z) - 0.15;
    if (y < WATER_Y - 0.65) continue;
    const scY = scXZ * (0.65 + hash2(i, 4.9) * 0.55);
    data.push(x, y, z, scXZ, scY, hash2(i, 2.1) * Math.PI * 2, 0.0, hash2(i, 9.4));
    colliders.push({ x, z, r: scXZ * 0.84 });
  }

  return {
    instanceData: new Float32Array(data),
    count: data.length / 8,
    colliders,
  };
}

/**
 * GPU-Instanced Wind-Swaying Grass & Wildflower Clump Mesh (3 crossed tapered blades + wildflower head)
 * Per-vertex layout:
 *   loc 0: aPosition (vec3)
 *   loc 1: aUv       (vec2: x=side, y=0 root .. 1 tip)
 *   loc 2: aMeta     (vec2: x=isFlower [0 grass, 1 flower], y=bladePhase)
 */
export function buildGrassMesh() {
  const positions = [];
  const uvs = [];
  const meta = [];

  const pushTri = (p0, p1, p2, uv0, uv1, uv2, isFlower, phase) => {
    positions.push(...p0, ...p1, ...p2);
    uvs.push(...uv0, ...uv1, ...uv2);
    meta.push(isFlower, phase, isFlower, phase, isFlower, phase);
  };

  // 5 slender gracefully curved 3-segment Genshin grass blades per tuft (fine painterly silhouette!)
  const blades = [
    { ang: 0.00, ox: 0.00, oz: 0.00, w: 0.044, h: 0.68, lean: 0.24, ph: 0.0 },
    { ang: 1.26, ox: 0.14, oz: 0.07, w: 0.040, h: 0.58, lean: 0.26, ph: 1.3 },
    { ang: 2.48, ox: -0.13, oz: 0.10, w: 0.042, h: 0.64, lean: 0.25, ph: 2.7 },
    { ang: 3.74, ox: 0.05, oz: -0.14, w: 0.038, h: 0.54, lean: 0.22, ph: 4.1 },
    { ang: 5.02, ox: -0.11, oz: -0.10, w: 0.036, h: 0.50, lean: 0.20, ph: 5.5 },
  ];
  for (const b of blades) {
    const c = Math.cos(b.ang), s = Math.sin(b.ang);
    const lx = (u, y, bend) => [b.ox + u * c - bend * s, y, b.oz + u * s + bend * c];
    const p0L = lx(-b.w, 0.0, 0.0), p0R = lx(b.w, 0.0, 0.0);
    const p1L = lx(-b.w * 0.62, b.h * 0.36, b.lean * 0.18), p1R = lx(b.w * 0.62, b.h * 0.36, b.lean * 0.18);
    const p2L = lx(-b.w * 0.28, b.h * 0.72, b.lean * 0.56), p2R = lx(b.w * 0.28, b.h * 0.72, b.lean * 0.56);
    const tip = lx(0.0, b.h, b.lean);

    pushTri(p0L, p0R, p1R, [0, 0.0], [1, 0.0], [1, 0.36], 0.0, b.ph);
    pushTri(p0L, p1R, p1L, [0, 0.0], [1, 0.36], [0, 0.36], 0.0, b.ph);
    pushTri(p1L, p1R, p2R, [0, 0.36], [1, 0.36], [1, 0.72], 0.0, b.ph);
    pushTri(p1L, p2R, p2L, [0, 0.36], [1, 0.72], [0, 0.72], 0.0, b.ph);
    pushTri(p2L, p2R, tip, [0, 0.72], [1, 0.72], [0.5, 1.0], 0.0, b.ph);
  }

  // Delicate small wildflower blossom bud (4-petal crossed diamond, NOT chunky pyramid!)
  const fy = 0.66, fr = 0.068;
  pushTri([-fr, fy, 0], [0, fy - fr * 0.55, 0], [0, fy + fr * 0.75, 0.02], [0, 0.9], [0.5, 0.85], [0.5, 1.0], 1.0, 0.5);
  pushTri([0, fy - fr * 0.55, 0], [fr, fy, 0], [0, fy + fr * 0.75, 0.02], [0.5, 0.85], [1, 0.9], [0.5, 1.0], 1.0, 0.5);
  pushTri([0, fy, -fr], [0, fy - fr * 0.55, 0], [0.02, fy + fr * 0.75, 0], [0, 0.9], [0.5, 0.85], [0.5, 1.0], 1.0, 0.5);
  pushTri([0, fy - fr * 0.55, 0], [0, fy, fr], [0.02, fy + fr * 0.75, 0], [0.5, 0.85], [1, 0.9], [0.5, 1.0], 1.0, 0.5);

  return {
    positions: new Float32Array(positions),
    uvs: new Float32Array(uvs),
    meta: new Float32Array(meta),
    vertexCount: positions.length / 3,
    triangleCount: positions.length / 9,
  };
}

/**
 * 24,000 GPU-Instanced Dense Genshin Grass & Teyvat Wildflower Carpet (120,000 wind-rippled blades!)
 */
export function buildGrassInstances(maxCount = 24000) {
  const data = new Float32Array(maxCount * 8);
  let count = 0;
  let iter = 0;

  while (count < maxCount && iter < maxCount * 5) {
    iter++;
    const u = hash2(iter * 1.17, 4.31);
    const ang = hash2(iter * 2.53, 9.17) * Math.PI * 2;
    let x, z;
    if (u < 0.14) {
      const rad = 5.8 + hash2(iter, 1.7) * 8.4;
      x = Math.cos(ang) * rad;
      z = Math.sin(ang) * rad;
    } else if (u < 0.28) {
      // Lush meadow grass & wildflowers framing the spawn overlook hilltop (no bare patch!)
      const rad = 2.6 + hash2(iter * 1.6, 3.7) * 16.0;
      x = SPAWN_POS.x + Math.cos(ang) * rad;
      z = SPAWN_POS.z + Math.sin(ang) * rad;
    } else if (u < 0.56) {
      // Extra dense lush foreground lakefront & south meadow carpet
      const rad = 25.0 + hash2(iter * 1.9, 5.3) * 30.0;
      x = Math.cos(ang) * rad;
      z = Math.sin(ang) * rad;
    } else {
      const rad = 32.0 + Math.pow(hash2(iter * 3.11, 2.71), 0.72) * 72.0;
      x = Math.cos(ang) * rad;
      z = Math.sin(ang) * rad;
    }

    const y = sampleTerrainHeight(x, z);
    if (y < WATER_Y + 0.16) continue;

    const { roadMask } = sampleRoadAndPlazaMask(x, z);
    if (roadMask > 0.76) continue;
    const hR = sampleTerrainHeight(x + 0.8, z);
    const hU = sampleTerrainHeight(x, z + 0.8);
    if (Math.hypot(hR - y, hU - y) > 0.48) continue;
    if (isNearBridgeOrPier(x, z, 0.7)) continue;

    const biome = getBiomeIdAt(x, z);
    const sc = 0.76 + hash2(iter * 4.7, 6.1) * 0.66;
    const yaw = hash2(iter * 5.9, 1.3) * Math.PI * 2;
    const flRand = hash2(iter * 7.1, 8.9);
    let flowerType = 0;
    // 1=Cecilia White, 2=Sweet Flower Gold, 3=Small Lamp Grass (glowing cyan!), 4=Windwheel Aster Crimson-Orange
    if (flRand < 0.24) {
      if (biome === 0) flowerType = flRand < 0.08 ? 1 : flRand < 0.17 ? 3 : 2;
      else if (biome === 2) flowerType = flRand < 0.07 ? 4 : flRand < 0.15 ? 3 : flRand < 0.20 ? 1 : 2;
      else if (biome === 3) flowerType = flRand < 0.10 ? 4 : flRand < 0.17 ? 3 : 2;
      else if (biome === 4) flowerType = flRand < 0.14 ? 3 : 1;
      else flowerType = flRand < 0.14 ? 3 : 1;
    }

    const base = count * 8;
    data[base + 0] = x;
    data[base + 1] = y - 0.04;
    data[base + 2] = z;
    data[base + 3] = sc;
    data[base + 4] = yaw;
    data[base + 5] = biome;
    data[base + 6] = flowerType;
    data[base + 7] = hash2(iter * 8.3, 2.9);
    count++;
  }

  return { instanceData: data.subarray(0, count * 8), count };
}

export function buildServerCore(radius = 2.05, subdivisions = 3) {
  const t = (1 + Math.sqrt(5)) / 2;
  let verts = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ].map(normalizeVec);

  let faces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];

  const midCache = new Map();
  const getMid = (i1, i2) => {
    const key = i1 < i2 ? `${i1}_${i2}` : `${i2}_${i1}`;
    if (midCache.has(key)) return midCache.get(key);
    const a = verts[i1], b = verts[i2];
    const id = verts.length;
    verts.push(normalizeVec([(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5]));
    midCache.set(key, id);
    return id;
  };

  for (let s = 0; s < subdivisions; s++) {
    const next = [];
    for (const [a, b, c] of faces) {
      const ab = getMid(a, b), bc = getMid(b, c), ca = getMid(c, a);
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    faces = next;
  }

  const mb = new MeshBuilder();
  const zUv = [0, 0];
  faces.forEach(([ia, ib, ic]) => {
    const a = verts[ia], b = verts[ib], c = verts[ic];
    mb.addTriangle(
      [a[0] * radius, a[1] * radius, a[2] * radius],
      [b[0] * radius, b[1] * radius, b[2] * radius],
      [c[0] * radius, c[1] * radius, c[2] * radius],
      a, b, c, zUv, zUv, zUv, 0, 3, 1, 1, 1, 1, 1, 1
    );
  });
  return mb.build();
}

export function buildGyroRing(majorR = 4.0, minorR = 0.13, majorSegs = 72, minorSegs = 6) {
  const mb = new MeshBuilder();
  const pts = [];
  for (let i = 0; i <= majorSegs; i++) {
    const u = (i / majorSegs) * Math.PI * 2;
    const cu = Math.cos(u), su = Math.sin(u);
    const col = [];
    for (let j = 0; j <= minorSegs; j++) {
      const v = (j / minorSegs) * Math.PI * 2 + Math.PI / minorSegs;
      const rx = majorR + Math.cos(v) * minorR * 1.45;
      const ry = Math.sin(v) * minorR * 0.72;
      col.push([rx * cu, ry, rx * su]);
    }
    pts.push(col);
  }
  for (let i = 0; i < majorSegs; i++) {
    const isBeacon = i % 12 === 0 || i % 12 === 1;
    for (let j = 0; j < minorSegs; j++) {
      const em = isBeacon && (j === 0 || j === 3) ? 1.0 : 0.0;
      mb.addFlatTriangle(pts[i][j], pts[i + 1][j + 1], pts[i + 1][j], 0, 2, em, 0.95);
      mb.addFlatTriangle(pts[i][j], pts[i][j + 1], pts[i + 1][j + 1], 0, 2, em, 0.95);
    }
  }
  return mb.build();
}

export function buildOrbitalShards(count = 14, orbitR = 3.25) {
  const mb = new MeshBuilder();
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const layer = i % 2 === 0 ? 1 : -1;
    const r = orbitR + (i % 3) * 0.40;
    const yOff = layer * (0.65 + (i % 4) * 0.25);
    const sx = 0.24 + (i % 3) * 0.07, sy = 0.88 + (i % 4) * 0.30, sz = 0.20 + (i % 2) * 0.08;
    const cx = Math.cos(angle) * r, cz = Math.sin(angle) * r;
    const rotY = -angle + Math.PI * 0.5;
    const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
    const pitch = layer * 0.34;
    const cosP = Math.cos(pitch), sinP = Math.sin(pitch);

    const xform = (lx, ly, lz) => {
      const py = ly * cosP - lz * sinP, pz = ly * sinP + lz * cosP;
      return [cx + lx * cosY - pz * sinY, yOff + py, cz + lx * sinY + pz * cosY];
    };
    const top = xform(0, sy, 0), bot = xform(0, -sy * 0.85, 0);
    const p0 = xform(-sx, 0, -sz), p1 = xform(sx, 0, -sz), p2 = xform(sx, 0, sz), p3 = xform(-sx, 0, sz);
    const em = i % 3 === 0 ? 0.95 : 0.15;
    mb.addFlatTriangle(top, p1, p0, 0, 1, em, 1);
    mb.addFlatTriangle(top, p2, p1, 0, 1, 0, 0.95);
    mb.addFlatTriangle(top, p3, p2, 0, 1, 0, 0.9);
    mb.addFlatTriangle(top, p0, p3, 0, 1, em * 0.6, 0.95);
    mb.addFlatTriangle(bot, p0, p1, 0, 1, 0, 0.8);
    mb.addFlatTriangle(bot, p1, p2, 0, 1, 0, 0.8);
    mb.addFlatTriangle(bot, p2, p3, 0, 1, 0, 0.8);
    mb.addFlatTriangle(bot, p3, p0, 0, 1, 0, 0.8);
  }
  return mb.build();
}

export function buildClusterSatellites(count = 5, orbitR = 9.2) {
  const mb = new MeshBuilder();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + 0.35;
    const cx = Math.cos(a) * orbitR, cz = Math.sin(a) * orbitR;
    const cy = Math.sin(i * 1.9) * 1.35 + 1.0;
    const s = 0.50;
    const top = [cx, cy + s * 1.5, cz], bot = [cx, cy - s * 1.3, cz];
    const m0 = [cx - s, cy, cz], m1 = [cx, cy, cz + s], m2 = [cx + s, cy, cz], m3 = [cx, cy, cz - s];
    mb.addFlatTriangle(top, m0, m1, 0, 1, 0.95, 1);
    mb.addFlatTriangle(top, m1, m2, 0, 1, 0.25, 0.95);
    mb.addFlatTriangle(top, m2, m3, 0, 1, 0.95, 1);
    mb.addFlatTriangle(top, m3, m0, 0, 1, 0.25, 0.95);
    mb.addFlatTriangle(bot, m1, m0, 0, 1, 0.2, 0.85);
    mb.addFlatTriangle(bot, m2, m1, 0, 1, 0.2, 0.85);
    mb.addFlatTriangle(bot, m3, m2, 0, 1, 0.2, 0.85);
    mb.addFlatTriangle(bot, m0, m3, 0, 1, 0.2, 0.85);
  }
  return mb.build();
}

/**
 * Sculpted Genshin Impact Traveler-Inspired Playable Character Rig (Zero Blocky Robot Parts!)
 * Materials:
 *   16 = Warm anime skin
 *   17 = Sunlit golden-blonde sculpted hair & flowing braid
 *   18 = Traveler ivory-white & charcoal-gold tunic/outfit (partId: 0=ivory, 1=charcoal-brown, 2=antique gold, 3=Anemo-teal gem)
 *    8 = Dual billowing ivory-gold & Anemo-teal scarf ribbons (GPU wind-animated)
 *   19 = Floating luminous Seelie / Celestial Fairy companion orbiting shoulder!
 */
export function buildCharacterRig() {
  const mb = new MeshBuilder();
  const ranges = {};
  const record = (name, fn) => {
    const start = mb.positions.length / 3;
    fn();
    ranges[name] = { start, count: mb.positions.length / 3 - start };
  };

  record('torso', () => {
    // Slender sculpted anime Traveler waist & fitted charcoal-brown vest (matId 18, partId 1)
    mb.addPrism(0, -0.05, 0, 0.132, 0.182, 0.45, 14, 1, 18, 0.0, 0.96);
    // Ivory-white Traveler shoulder mantle & collared chest tunic (partId 0)
    mb.addPrism(0, 0.32, 0, 0.205, 0.142, 0.18, 14, 0, 18, 0.0, 0.98);
    // High Genshin Traveler collar & antique-gold cross chest trim (partId 2)
    mb.addPrism(0, 0.46, 0, 0.088, 0.098, 0.065, 12, 0, 18, 0.0, 0.98);
    mb.addPrism(0, -0.06, 0, 0.152, 0.146, 0.085, 14, 2, 18, 0.0, 0.98);
    mb.addRotatedBox(-0.075, 0.19, 0.155, 0.032, 0.38, 0.024, 0.0, 2, 18, 0.0, 0.98);
    mb.addRotatedBox(0.075, 0.19, 0.155, 0.032, 0.38, 0.024, 0.0, 2, 18, 0.0, 0.98);
    // Sculpted gold-rimmed Traveler epaulettes
    mb.addSmoothSphere(-0.205, 0.44, 0.0, 0.075, 0.052, 0.088, 2, 18, 0.0, 0.98, 1);
    mb.addSmoothSphere(0.205, 0.44, 0.0, 0.075, 0.052, 0.088, 2, 18, 0.0, 0.98, 1);
    // Glowing Anemo-Teal Elemental Vision Gem framed in gold on chest & back clasp (partId 3)
    mb.addSmoothSphere(0, 0.355, 0.175, 0.068, 0.074, 0.024, 2, 18, 0.0, 1.0, 1);
    mb.addSmoothSphere(0, 0.355, 0.188, 0.048, 0.056, 0.026, 3, 18, 1.0, 1.0, 1);
    mb.addSmoothSphere(0, 0.38, -0.178, 0.048, 0.052, 0.028, 3, 18, 1.0, 1.0, 1);
    // Multi-panel flared Traveler tunic coat-tails with antique-gold hem around hips!
    mb.addPrism(0, -0.22, 0, 0.215, 0.152, 0.19, 14, 0, 18, 0.0, 0.95);
    mb.addPrism(0, -0.24, 0, 0.224, 0.215, 0.030, 14, 2, 18, 0.0, 0.98);
    for (const side of [-1, 1]) {
      mb.addRotatedBox(side * 0.185, -0.25, -0.02, 0.12, 0.28, 0.035, side * 0.28, 0, 18, 0.0, 0.96);
      mb.addRotatedBox(side * 0.195, -0.39, -0.02, 0.13, 0.032, 0.040, side * 0.28, 2, 18, 0.0, 0.98);
    }
  });

  record('head', () => {
    // Slender anime neck (skin mat 16, partId 0)
    mb.addPrism(0, -0.02, 0, 0.054, 0.050, 0.115, 10, 0, 16, 0.0, 0.94);
    // Smooth zero-jitter anime head with delicate oval silhouette & front-face UV projection (skin mat 16, partId 1)
    mb.addSmoothSphere(0, 0.225, 0.012, 0.146, 0.162, 0.144, 1, 16, 0.0, 0.99, 3);
    // Subtle sculpted anime chin taper
    mb.addSmoothSphere(0, 0.115, 0.035, 0.072, 0.068, 0.088, 0, 16, 0.0, 0.97, 2);
    // Lush sculpted golden-blonde anime hair crown (hair mat 17)
    mb.addSmoothSphere(0, 0.268, -0.024, 0.166, 0.162, 0.170, 0, 17, 0.0, 0.98, 2);
    // 5 Layered feathery golden anime bangs sweeping across the forehead!
    addTaperedLimb(mb, [0.00, 0.37, 0.07], [-0.01, 0.285, 0.158], 0.042, 0.012, 6, 17, 1.0);
    addTaperedLimb(mb, [-0.045, 0.365, 0.065], [-0.095, 0.265, 0.145], 0.044, 0.013, 6, 17, 0.99);
    addTaperedLimb(mb, [0.045, 0.365, 0.065], [0.095, 0.265, 0.145], 0.044, 0.013, 6, 17, 0.99);
    // Flowing cheek-framing side-locks curving down past the jawline
    addTaperedLimb(mb, [-0.115, 0.31, 0.04], [-0.142, 0.16, 0.085], 0.046, 0.032, 6, 17, 0.97);
    addTaperedLimb(mb, [-0.142, 0.16, 0.085], [-0.125, 0.02, 0.095], 0.032, 0.010, 6, 17, 0.95);
    addTaperedLimb(mb, [0.115, 0.31, 0.04], [0.142, 0.16, 0.085], 0.046, 0.032, 6, 17, 0.97);
    addTaperedLimb(mb, [0.142, 0.16, 0.085], [0.125, 0.02, 0.095], 0.032, 0.010, 6, 17, 0.95);
    // Layered back hair tufts + iconic Genshin Traveler long braided ponytail!
    addTaperedLimb(mb, [-0.09, 0.22, -0.11], [-0.11, 0.05, -0.16], 0.052, 0.020, 6, 17, 0.95);
    addTaperedLimb(mb, [0.09, 0.22, -0.11], [0.11, 0.05, -0.16], 0.052, 0.020, 6, 17, 0.95);
    addTaperedLimb(mb, [0, 0.18, -0.145], [0, -0.06, -0.22], 0.064, 0.048, 8, 17, 0.97);
    addTaperedLimb(mb, [0, -0.06, -0.22], [0, -0.30, -0.26], 0.048, 0.032, 8, 17, 0.95);
    addTaperedLimb(mb, [0, -0.30, -0.26], [0, -0.52, -0.29], 0.032, 0.010, 7, 17, 0.93);
    // Antique-gold hair clasps & glowing Anemo hair ornament
    mb.addSmoothSphere(0, 0.17, -0.155, 0.044, 0.034, 0.044, 2, 18, 0.0, 1.0, 1);
    mb.addSmoothSphere(0, -0.30, -0.26, 0.038, 0.026, 0.038, 2, 18, 0.0, 1.0, 1);
    mb.addSmoothSphere(0.115, 0.285, 0.095, 0.026, 0.026, 0.018, 3, 18, 0.85, 1.0, 1);
  });

  const buildArm = (side) => {
    const out = side * 0.028;
    // Upper sleeve (ivory) tapering gracefully into natural slightly bent elbow
    addTaperedLimb(mb, [0, 0.02, 0], [out, -0.26, -0.015], 0.062, 0.046, 9, 18, 0.96);
    // Forearm dark Traveler bracer curving slightly forward for natural anime pose
    addTaperedLimb(mb, [out, -0.25, -0.015], [out * 0.85, -0.50, 0.035], 0.048, 0.036, 9, 18, 0.96, 1);
    // Gold shoulder cuff & elbow ring
    mb.addPrism(out, -0.28, -0.012, 0.052, 0.052, 0.038, 10, 2, 18, 0.0, 0.98);
    // Delicate sculpted hand
    mb.addSmoothSphere(out * 0.85, -0.535, 0.042, 0.038, 0.046, 0.036, 0, 16, 0.0, 0.96, 1);
  };
  record('armL', () => buildArm(-1));
  record('armR', () => buildArm(1));

  const buildLeg = (side) => {
    const out = side * 0.012;
    // Sculpted thigh -> knee -> slender calf -> Traveler boot
    addTaperedLimb(mb, [0, 0.02, 0], [out, -0.36, 0.015], 0.084, 0.060, 10, 18, 0.95, 1);
    // Ivory-white high traveler boot shaft with gold knee cuff
    mb.addPrism(out, -0.73, 0.005, 0.054, 0.066, 0.37, 10, 0, 18, 0.0, 0.96);
    mb.addPrism(out, -0.39, 0.012, 0.072, 0.070, 0.042, 10, 2, 18, 0.0, 0.98);
    mb.addPrism(out, -0.68, 0.005, 0.062, 0.058, 0.032, 10, 2, 18, 0.0, 0.98);
    // Sleek dark-sole traveler boot foot
    mb.addSmoothSphere(out, -0.755, 0.052, 0.058, 0.044, 0.110, 1, 18, 0.0, 0.95, 1);
  };
  record('legL', () => buildLeg(-1));
  record('legR', () => buildLeg(1));

  // Dual flowing Genshin Traveler golden-trimmed ivory/teal scarf tails (GPU wind-animated!)
  record('cape', () => {
    const cols = 3, rows = 9;
    const length = 1.08;
    for (const side of [-1, 1]) {
      for (let r = 0; r < rows; r++) {
        const v0 = r / rows, v1 = (r + 1) / rows;
        const w0 = 0.13 + v0 * 0.08, w1 = 0.13 + v1 * 0.08;
        const xOff0 = side * (0.11 + v0 * 0.11), xOff1 = side * (0.11 + v1 * 0.11);
        const y0 = 0.42 - v0 * length, y1 = 0.42 - v1 * length;
        const z0 = -0.17 - v0 * 0.14, z1 = -0.17 - v1 * 0.14;
        for (let c = 0; c < cols; c++) {
          const u0 = c / cols, u1 = (c + 1) / cols;
          const x00 = xOff0 + (u0 - 0.5) * w0, x10 = xOff0 + (u1 - 0.5) * w0;
          const x01 = xOff1 + (u0 - 0.5) * w1, x11 = xOff1 + (u1 - 0.5) * w1;
          const n = [0, 0.15, -0.98];
          mb.addTriangle([x00, y0, z0], [x01, y1, z1], [x10, y0, z0], n, n, n, [u0, v0], [u0, v1], [u1, v0], 0, 8, v0, v1, v0, 1, 1, 1);
          mb.addTriangle([x10, y0, z0], [x01, y1, z1], [x11, y1, z1], n, n, n, [u1, v0], [u0, v1], [u1, v1], 0, 8, v0, v1, v1, 1, 1, 1);
        }
      }
    }
  });

  // Deployable Genshin Anemo / Wings of First Flight Wind Glider (unfolds on mid-air Space!)
  record('glider', () => {
    // Antique-gold dorsal clasp & glowing Anemo core crest
    mb.addSmoothSphere(0, 0.04, -0.02, 0.10, 0.09, 0.07, 2, 18, 0.4, 1.0, 1);
    mb.addSmoothSphere(0, 0.04, -0.08, 0.06, 0.06, 0.04, 3, 18, 1.0, 1.0, 1);
    for (const side of [-1, 1]) {
      // Sweeping golden leading wing spar
      addTaperedLimb(mb, [side * 0.08, 0.05, -0.03], [side * 0.72, 0.24, -0.18], 0.042, 0.026, 6, 18, 1.0, 2);
      addTaperedLimb(mb, [side * 0.72, 0.24, -0.18], [side * 1.24, 0.14, -0.44], 0.026, 0.010, 6, 18, 1.0, 2);
      // 5 Solid 3D Sculpted Airfoil Wing Feathers (distinct top/bottom thickness = ZERO Z-fighting flicker!)
      const feathers = [
        { x0: 0.14, y0: 0.05, z0: -0.05, x1: 0.46, y1: -0.34, z1: -0.48, w: 0.16, pId: 0 },
        { x0: 0.34, y0: 0.12, z0: -0.10, x1: 0.74, y1: -0.30, z1: -0.62, w: 0.18, pId: 0 },
        { x0: 0.54, y0: 0.18, z0: -0.15, x1: 0.98, y1: -0.18, z1: -0.72, w: 0.18, pId: 3 },
        { x0: 0.76, y0: 0.22, z0: -0.22, x1: 1.22, y1: -0.04, z1: -0.74, w: 0.17, pId: 3 },
        { x0: 0.96, y0: 0.19, z0: -0.32, x1: 1.38, y1: 0.08, z1: -0.68, w: 0.14, pId: 2 },
      ];
      const halfT = 0.014;
      for (const f of feathers) {
        const aT = [side * f.x0, f.y0 + halfT, f.z0];
        const bT = [side * (f.x0 + f.w * 0.75), f.y0 + 0.04 + halfT, f.z0 - 0.06];
        const cT = [side * f.x1, f.y1 + halfT * 0.4, f.z1];
        const dT = [side * (f.x1 - f.w * 0.55), f.y1 - 0.04 + halfT * 0.4, f.z1 + 0.12];
        const aB = [aT[0], aT[1] - halfT * 2.0, aT[2]];
        const bB = [bT[0], bT[1] - halfT * 2.0, bT[2]];
        const cB = [cT[0], cT[1] - halfT * 0.8, cT[2]];
        const dB = [dT[0], dT[1] - halfT * 0.8, dT[2]];
        const em = f.pId === 3 ? 0.85 : f.pId === 2 ? 0.35 : 0.0;
        // Outward-facing top & bottom surfaces (consistent CCW winding for side = +1 / -1!)
        if (side > 0) {
          mb.addFlatTriangle(aT, cT, bT, f.pId, 18, em, 0.99);
          mb.addFlatTriangle(aT, dT, cT, f.pId, 18, em, 0.99);
          mb.addFlatTriangle(aB, bB, cB, f.pId, 18, em, 0.90);
          mb.addFlatTriangle(aB, cB, dB, f.pId, 18, em, 0.90);
          // Leading & outer feather edge caps
          mb.addFlatTriangle(bT, cT, cB, f.pId, 18, em, 0.95);
          mb.addFlatTriangle(bT, cB, bB, f.pId, 18, em, 0.95);
          mb.addFlatTriangle(aT, aB, dB, f.pId, 18, em, 0.94);
          mb.addFlatTriangle(aT, dB, dT, f.pId, 18, em, 0.94);
        } else {
          mb.addFlatTriangle(aT, bT, cT, f.pId, 18, em, 0.99);
          mb.addFlatTriangle(aT, cT, dT, f.pId, 18, em, 0.99);
          mb.addFlatTriangle(aB, cB, bB, f.pId, 18, em, 0.90);
          mb.addFlatTriangle(aB, dB, cB, f.pId, 18, em, 0.90);
          mb.addFlatTriangle(bT, cB, cT, f.pId, 18, em, 0.95);
          mb.addFlatTriangle(bT, bB, cB, f.pId, 18, em, 0.95);
          mb.addFlatTriangle(aT, dB, aB, f.pId, 18, em, 0.94);
          mb.addFlatTriangle(aT, dT, dB, f.pId, 18, em, 0.94);
        }
      }
    }
  });

  // Floating Luminous Celestial Fairy / Seelie Companion with wispy spirit tail & golden crown halo!
  record('companion', () => {
    mb.addSmoothSphere(0, 0.02, 0, 0.092, 0.102, 0.092, 0, 19, 1.0, 1.0, 2);
    // Graceful curved Seelie wispy spirit tail + tiny ear-wisps
    addTaperedLimb(mb, [0, -0.04, -0.02], [0, -0.18, -0.11], 0.062, 0.028, 8, 19, 1.0);
    addTaperedLimb(mb, [0, -0.18, -0.11], [0, -0.34, -0.22], 0.028, 0.005, 6, 19, 1.0);
    addTaperedLimb(mb, [-0.055, 0.07, -0.02], [-0.13, 0.17, -0.08], 0.024, 0.005, 5, 19, 1.0);
    addTaperedLimb(mb, [0.055, 0.07, -0.02], [0.13, 0.17, -0.08], 0.024, 0.005, 5, 19, 1.0);
    // Orbiting tiny golden star motes beside Seelie
    mb.addSmoothSphere(-0.15, -0.05, 0.06, 0.018, 0.018, 0.018, 2, 18, 0.95, 1.0, 1);
    mb.addSmoothSphere(0.14, 0.09, -0.05, 0.015, 0.015, 0.015, 3, 18, 1.0, 1.0, 1);
    // Delicate antique-gold floating crown ring above Seelie
    mb.addPrism(0, 0.16, 0, 0.105, 0.105, 0.018, 12, 2, 18, 0.72, 1.0);
  });

  const mesh = mb.build();
  mesh.ranges = ranges;
  return mesh;
}

/**
 * Adorable Minecraft Voxel Kid NPC Rig (~1.28m tall blocky Steve kid w/ Diamond Sword & Emerald Elytra!)
 * Uses matId = 20 (Minecraft Voxel Palette: 0=skin, 1=hair/hilt, 2=eye white, 3=pupil, 4=smile,
 * 5=cyan tee, 6=jeans, 7=shoes/clasp, 8=emerald elytra, 9=diamond sword/trim).
 */
export function buildMinecraftNpcRig() {
  const mb = new MeshBuilder();
  const ranges = {};
  const record = (name, fn) => {
    const start = mb.positions.length / 3;
    fn();
    ranges[name] = { start, count: mb.positions.length / 3 - start };
  };

  record('torso', () => {
    // Classic Steve cyan blocky tunic (0.42 x 0.44 x 0.22)
    mb.addRotatedBox(0, 0.22, 0, 0.42, 0.44, 0.22, 0, 5, 20, 0.0, 0.97);
    // Cute blocky emerald grass emblem on chest + golden/diamond collar pixel trim
    mb.addRotatedBox(0, 0.26, 0.116, 0.14, 0.14, 0.022, 0, 8, 20, 0.15, 1.0);
    mb.addRotatedBox(0, 0.425, 0.0, 0.28, 0.045, 0.235, 0, 9, 20, 0.35, 1.0);
    // Blocky Elytra dorsal clasp on back
    mb.addRotatedBox(0, 0.30, -0.125, 0.24, 0.18, 0.055, 0, 7, 20, 0.0, 0.94);
  });

  record('head', () => {
    // Iconic square Minecraft head cube (0.42 x 0.42 x 0.42)
    mb.addRotatedBox(0, 0.21, 0, 0.42, 0.42, 0.42, 0, 0, 20, 0.0, 0.98);
    // Blocky brown hair cap + back + sideburns + front fringe bangs
    mb.addRotatedBox(0, 0.39, -0.01, 0.44, 0.10, 0.44, 0, 1, 20, 0.0, 0.96);
    mb.addRotatedBox(0, 0.22, -0.195, 0.44, 0.34, 0.08, 0, 1, 20, 0.0, 0.94);
    mb.addRotatedBox(-0.205, 0.29, -0.02, 0.045, 0.18, 0.36, 0, 1, 20, 0.0, 0.95);
    mb.addRotatedBox(0.205, 0.29, -0.02, 0.045, 0.18, 0.36, 0, 1, 20, 0.0, 0.95);
    mb.addRotatedBox(-0.14, 0.345, 0.208, 0.13, 0.07, 0.036, 0, 1, 20, 0.0, 0.97);
    mb.addRotatedBox(0.14, 0.345, 0.208, 0.13, 0.07, 0.036, 0, 1, 20, 0.0, 0.97);
    // Crisp 3D pixel eyes (white sclera + indigo pupils)
    mb.addRotatedBox(-0.115, 0.215, 0.214, 0.056, 0.056, 0.016, 0, 2, 20, 0.0, 1.0);
    mb.addRotatedBox(-0.060, 0.215, 0.216, 0.056, 0.056, 0.016, 0, 3, 20, 0.0, 1.0);
    mb.addRotatedBox(0.060, 0.215, 0.216, 0.056, 0.056, 0.016, 0, 3, 20, 0.0, 1.0);
    mb.addRotatedBox(0.115, 0.215, 0.214, 0.056, 0.056, 0.016, 0, 2, 20, 0.0, 1.0);
    // Cute blocky nose + happy pixel smile
    mb.addRotatedBox(0, 0.152, 0.216, 0.078, 0.044, 0.018, 0, 4, 20, 0.0, 0.98);
    mb.addRotatedBox(0, 0.092, 0.215, 0.145, 0.036, 0.016, 0, 4, 20, 0.0, 0.98);
    mb.addRotatedBox(-0.084, 0.112, 0.215, 0.036, 0.036, 0.016, 0, 4, 20, 0.0, 0.98);
    mb.addRotatedBox(0.084, 0.112, 0.215, 0.036, 0.036, 0.016, 0, 4, 20, 0.0, 0.98);
  });

  record('armL', () => {
    mb.addRotatedBox(0, -0.07, 0, 0.155, 0.18, 0.155, 0, 5, 20, 0.0, 0.96);
    mb.addRotatedBox(0, -0.25, 0, 0.148, 0.20, 0.148, 0, 0, 20, 0.0, 0.96);
  });

  record('armR', () => {
    mb.addRotatedBox(0, -0.07, 0, 0.155, 0.18, 0.155, 0, 5, 20, 0.0, 0.96);
    mb.addRotatedBox(0, -0.25, 0, 0.148, 0.20, 0.148, 0, 0, 20, 0.0, 0.96);
    // Iconic Stepped Pixel Minecraft Diamond Sword held in right hand!
    mb.addRotatedBox(0, -0.32, 0.11, 0.052, 0.052, 0.14, 0, 1, 20, 0.0, 0.95);
    mb.addRotatedBox(0, -0.30, 0.20, 0.062, 0.18, 0.052, 0, 5, 20, 0.25, 0.98);
    for (let s = 0; s < 5; s++) {
      mb.addRotatedBox(0, -0.26 + s * 0.055, 0.25 + s * 0.055, 0.056, 0.072, 0.072, 0, 9, 20, 0.85, 1.0);
    }
  });

  const buildMcLeg = () => {
    mb.addRotatedBox(0, -0.17, 0, 0.185, 0.34, 0.185, 0, 6, 20, 0.0, 0.95);
    mb.addRotatedBox(0, -0.38, 0.014, 0.192, 0.10, 0.22, 0, 7, 20, 0.0, 0.92);
  };
  record('legL', buildMcLeg);
  record('legR', buildMcLeg);

  // Twin stepped voxel Minecraft Elytra gliding wings!
  const buildElytraWing = (side) => {
    mb.addRotatedBox(side * 0.14, -0.06, -0.04, 0.24, 0.14, 0.045, 0, 8, 20, 0.2, 0.96);
    mb.addRotatedBox(side * 0.30, -0.16, -0.06, 0.22, 0.24, 0.042, 0, 8, 20, 0.25, 0.96);
    mb.addRotatedBox(side * 0.44, -0.28, -0.08, 0.16, 0.20, 0.038, 0, 9, 20, 0.65, 1.0);
  };
  record('elytraL', () => buildElytraWing(-1));
  record('elytraR', () => buildElytraWing(1));

  const mesh = mb.build();
  mesh.ranges = ranges;
  return mesh;
}

/**
 * Sleek Genshin Teleport Waypoint Inspired Article Spire (Alabaster + Obsidian-Gold + Glowing Core!)
 */
export function buildMonolithMesh() {
  const mb = new MeshBuilder();
  // Part 0: Stepped Alabaster-Obsidian Waypoint Base (deep grounded skirt -1.15)
  mb.addPrism(0, -1.15, 0, 1.08, 0.86, 1.38, 10, 0, 9, 0.0, 0.92);
  mb.addPrism(0, 0.20, 0, 0.72, 0.56, 0.22, 10, 0, 9, 0.92, 1.0);
  // 4 sleek upward-tapering stone framing fins around the base
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    addTaperedLimb(mb, [Math.cos(a) * 0.62, 0.22, Math.sin(a) * 0.62], [Math.cos(a) * 0.40, 1.32, Math.sin(a) * 0.40], 0.12, 0.04, 5, 9, 0.96);
  }

  // Part 1: Sleek Elongated Genshin Waypoint Floating Diamond Spire
  const sides = 6, rMid = 0.28, hTop = 1.28, hBot = -0.92;
  const topPt = [0, hTop, 0], botPt = [0, hBot, 0];
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const m0 = [Math.cos(a0) * rMid, 0.18, Math.sin(a0) * rMid];
    const m1 = [Math.cos(a1) * rMid, 0.18, Math.sin(a1) * rMid];
    mb.addFlatTriangle(topPt, m1, m0, 1, 9, 0.95, 1.0, [i / sides, 1], [(i + 1) / sides, 0.5], [i / sides, 0.5]);
    mb.addFlatTriangle(botPt, m0, m1, 1, 9, 0.65, 0.95, [i / sides, 0], [i / sides, 0.5], [(i + 1) / sides, 0.5]);
  }
  for (const sign of [-1, 1]) {
    const ox = sign * 0.54;
    const st = [ox, 0.44, 0], sb = [ox, -0.34, 0];
    const p0 = [ox - 0.08, 0.06, 0], p1 = [ox, 0.06, 0.08], p2 = [ox + 0.08, 0.06, 0], p3 = [ox, 0.06, -0.08];
    mb.addFlatTriangle(st, p0, p1, 1, 9, 0.85, 1);
    mb.addFlatTriangle(st, p1, p2, 1, 9, 0.85, 1);
    mb.addFlatTriangle(st, p2, p3, 1, 9, 0.85, 1);
    mb.addFlatTriangle(st, p3, p0, 1, 9, 0.85, 1);
    mb.addFlatTriangle(sb, p1, p0, 1, 9, 0.55, 0.9);
    mb.addFlatTriangle(sb, p2, p1, 1, 9, 0.55, 0.9);
    mb.addFlatTriangle(sb, p3, p2, 1, 9, 0.55, 0.9);
    mb.addFlatTriangle(sb, p0, p3, 1, 9, 0.55, 0.9);
  }

  // Part 2: Already-Read Golden Halo Ring
  const hSegs = 16, rMaj = 0.68, rMin = 0.048;
  for (let i = 0; i < hSegs; i++) {
    const u0 = (i / hSegs) * Math.PI * 2, u1 = ((i + 1) / hSegs) * Math.PI * 2;
    const c0 = Math.cos(u0), s0 = Math.sin(u0), c1 = Math.cos(u1), s1 = Math.sin(u1);
    const in0 = [c0 * (rMaj - rMin), 0, s0 * (rMaj - rMin)];
    const out0 = [c0 * (rMaj + rMin), 0, s0 * (rMaj + rMin)];
    const in1 = [c1 * (rMaj - rMin), 0, s1 * (rMaj - rMin)];
    const out1 = [c1 * (rMaj + rMin), 0, s1 * (rMaj + rMin)];
    const top0 = [c0 * rMaj, rMin, s0 * rMaj], top1 = [c1 * rMaj, rMin, s1 * rMaj];
    mb.addFlatTriangle(in0, out0, out1, 2, 9, 1.0, 1.0);
    mb.addFlatTriangle(in0, out1, in1, 2, 9, 1.0, 1.0);
    mb.addFlatTriangle(out0, top0, top1, 2, 9, 1.0, 1.0);
    mb.addFlatTriangle(out0, top1, out1, 2, 9, 1.0, 1.0);
    mb.addFlatTriangle(top0, in0, in1, 2, 9, 1.0, 1.0);
    mb.addFlatTriangle(top0, in1, top1, 2, 9, 1.0, 1.0);
  }
  return mb.build();
}

export function buildSkyBeamMesh() {
  const mb = new MeshBuilder();
  const sides = 6, rBot = 0.20, rTop = 0.56;
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const b0 = [Math.cos(a0) * rBot, 0, Math.sin(a0) * rBot];
    const b1 = [Math.cos(a1) * rBot, 0, Math.sin(a1) * rBot];
    const t0 = [Math.cos(a0) * rTop, 1, Math.sin(a0) * rTop];
    const t1 = [Math.cos(a1) * rTop, 1, Math.sin(a1) * rTop];
    const u0 = i / sides, u1 = (i + 1) / sides;
    mb.addFlatTriangle(b0, b1, t1, 3, 9, 1, 1, [u0, 0], [u1, 0], [u1, 1]);
    mb.addFlatTriangle(b0, t1, t0, 3, 9, 1, 1, [u0, 0], [u1, 1], [u0, 1]);
  }
  return mb.build();
}

/**
 * Swirling Translucent Genshin Anemo Updraft Wind Current Cylinders (3 scenic launch spots!)
 */
export function buildUpdraftsMesh() {
  const positions = [];
  const uvs = [];
  const sides = 24;
  for (const u of ANEMO_UPDRAFTS) {
    const baseY = sampleTerrainHeight(u.x, u.z) - 0.35;
    for (const ring of [{ r0: u.radius * 0.95, r1: u.radius * 1.18, h: u.height }, { r0: u.radius * 0.52, r1: u.radius * 0.68, h: u.height * 0.85 }]) {
      for (let i = 0; i < sides; i++) {
        const a0 = (i / sides) * Math.PI * 2;
        const a1 = ((i + 1) / sides) * Math.PI * 2;
        const u0 = i / sides, u1 = (i + 1) / sides;
        const b0 = [u.x + Math.cos(a0) * ring.r0, baseY, u.z + Math.sin(a0) * ring.r0];
        const b1 = [u.x + Math.cos(a1) * ring.r0, baseY, u.z + Math.sin(a1) * ring.r0];
        const t0 = [u.x + Math.cos(a0) * ring.r1, baseY + ring.h, u.z + Math.sin(a0) * ring.r1];
        const t1 = [u.x + Math.cos(a1) * ring.r1, baseY + ring.h, u.z + Math.sin(a1) * ring.r1];
        positions.push(...b0, ...b1, ...t1, ...b0, ...t1, ...t0);
        uvs.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
      }
    }
  }
  return {
    positions: new Float32Array(positions),
    uvs: new Float32Array(uvs),
    vertexCount: positions.length / 3,
    triangleCount: positions.length / 9,
  };
}

/**
 * Glistening Northern Waterfall Spectral Rainbow Arc (kind=0) + 7 Diagonal Volumetric Sunbeams (kind=1)!
 * Vertex layout: loc 0 aPosition (vec3), loc 1 aUvKind (vec3: u, v, kind [0=rainbow, 1=sunbeam])
 */
export function buildRainbowAndShaftsMesh() {
  const positions = [];
  const uvKinds = [];
  const pushQuad = (a, b, c, d, ua, ub, uc, ud, kind) => {
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    uvKinds.push(ua[0], ua[1], kind, ub[0], ub[1], kind, uc[0], uc[1], kind, ua[0], ua[1], kind, uc[0], uc[1], kind, ud[0], ud[1], kind);
  };

  // 1. Pastel 7-Band Spectral Rainbow arching gracefully over Northern Waterfall Plunge Pool (-9.5, POND_Y, -90.5)
  const rbCx = -9.5, rbCy = POND_Y + 0.4, rbCz = -90.5;
  const rInner = 8.4, rOuter = 11.2, segs = 24;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs;
    const a0 = t0 * Math.PI, a1 = t1 * Math.PI;
    const pIn0 = [rbCx + Math.cos(a0) * rInner, rbCy + Math.sin(a0) * rInner, rbCz + Math.sin(a0) * 1.4];
    const pOut0 = [rbCx + Math.cos(a0) * rOuter, rbCy + Math.sin(a0) * rOuter, rbCz + Math.sin(a0) * 1.4];
    const pIn1 = [rbCx + Math.cos(a1) * rInner, rbCy + Math.sin(a1) * rInner, rbCz + Math.sin(a1) * 1.4];
    const pOut1 = [rbCx + Math.cos(a1) * rOuter, rbCy + Math.sin(a1) * rOuter, rbCz + Math.sin(a1) * 1.4];
    pushQuad(pIn0, pOut0, pOut1, pIn1, [0, t0], [1, t0], [1, t1], [0, t1], 0.0);
  }

  // 2. 7 Diagonal Sun-Dappled Volumetric Crepuscular Light Shafts streaming through Sanctuary, Archway, Woods & Windmill!
  const shafts = [
    { x: 0.0, z: 0.0, r: 3.4, h: 24.0 },    // Starfell Blossom Island Sanctuary
    { x: 25.5, z: 44.5, r: 2.8, h: 20.0 },  // Liyue Crimson Archway Gate
    { x: -16.0, z: -78.0, r: 3.2, h: 22.0 },// Northern Waterfall Pine Gorge
    { x: 76.0, z: -30.0, r: 3.0, h: 22.0 }, // Qinglan Windmill Hill
    { x: -42.0, z: -12.0, r: 2.8, h: 20.0 },// Mondstadt Lakeside Cottage Cove
    { x: 42.0, z: 54.0, r: 2.9, h: 20.0 },  // Autumn Maple Grove
    { x: -36.0, z: 48.0, r: 2.9, h: 20.0 }, // Cangzhu Bamboo Karst
  ];
  const slantX = 0.42, slantZ = 0.28;
  for (const s of shafts) {
    const by = sampleTerrainHeight(s.x, s.z) - 0.5;
    for (const ang of [0.0, Math.PI * 0.5]) {
      const rx = Math.cos(ang) * s.r, rz = Math.sin(ang) * s.r;
      const b0 = [s.x - rx, by, s.z - rz];
      const b1 = [s.x + rx, by, s.z + rz];
      const tx = s.x + s.h * slantX, tz = s.z + s.h * slantZ;
      const t0 = [tx - rx * 1.45, by + s.h, tz - rz * 1.45];
      const t1 = [tx + rx * 1.45, by + s.h, tz + rz * 1.45];
      pushQuad(b0, b1, t1, t0, [0, 0], [1, 0], [1, 1], [0, 1], 1.0);
    }
  }

  // 3. 14 High-Altitude Drifting Cloud-Sea Layers (kind = 2.0) ringing Starsnatch Peak waist (y = 27..43m)!
  const cloudBanks = [
    { x: -16, y: 36.0, z: -86, rx: 22, rz: 15, tilt: 0.18 },
    { x: 26,  y: 34.0, z: -84, rx: 24, rz: 16, tilt: -0.22 },
    { x: 48,  y: 31.0, z: -92, rx: 26, rz: 16, tilt: 0.35 },
    { x: -28, y: 39.0, z: -102, rx: 24, rz: 15, tilt: -0.40 },
    { x: 38,  y: 41.5, z: -108, rx: 22, rz: 14, tilt: 0.12 },
    { x: 4,   y: 28.5, z: -72, rx: 20, rz: 13, tilt: -0.15 },
    { x: -8,  y: 42.0, z: -112, rx: 25, rz: 15, tilt: 0.25 },
    { x: 64,  y: 29.0, z: -72, rx: 22, rz: 14, tilt: -0.30 },
    { x: -46, y: 34.0, z: -76, rx: 24, rz: 16, tilt: 0.42 },
    { x: 18,  y: 26.5, z: -64, rx: 18, rz: 12, tilt: 0.08 },
    { x: 54,  y: 37.5, z: -104, rx: 24, rz: 15, tilt: -0.18 },
    { x: -34, y: 29.5, z: -60, rx: 20, rz: 13, tilt: 0.28 },
    { x: 8,   y: 38.5, z: -92, rx: 19, rz: 12, tilt: -0.08 },
    { x: 32,  y: 43.0, z: -98, rx: 21, rz: 14, tilt: 0.20 },
    // Colossal Himalayan Cloud-Sea flanking Mount Everest's snow ridges (leaving a crystal-clear SE corridor to the glacial lake & Starfell Lake!)
    { x: -240, y: 455, z: -610, rx: 125, rz: 85, tilt: 0.22 },
    { x: -555, y: 445, z: -495, rx: 135, rz: 90, tilt: -0.30 },
    { x: -395, y: 395, z: -710, rx: 150, rz: 95, tilt: 0.15 },
    { x: -560, y: 315, z: -330, rx: 145, rz: 95, tilt: 0.38 },
    { x: -120, y: 380, z: -520, rx: 120, rz: 82, tilt: -0.20 },
    { x: -495, y: 495, z: -405, rx: 110, rz: 78, tilt: -0.18 },
    { x: -305, y: 425, z: -640, rx: 125, rz: 84, tilt: 0.42 },
    // Sweeping Cloud-Sea billowing beneath the 285m South World-Edge Panoramic Sanctuary!
    { x: -110, y: 210, z: 820, rx: 145, rz: 95, tilt: 0.18 },
    { x: 120,  y: 220, z: 810, rx: 150, rz: 95, tilt: -0.22 },
    { x: 0,    y: 185, z: 680, rx: 160, rz: 100, tilt: 0.08 },
    { x: 240,  y: 230, z: 890, rx: 135, rz: 88, tilt: -0.34 },
  ];
  for (const cl of cloudBanks) {
    const cc = Math.cos(cl.tilt), ss = Math.sin(cl.tilt);
    const pt = (lx, lz) => [cl.x + lx * cc - lz * ss, cl.y, cl.z + lx * ss + lz * cc];
    const c0 = pt(-cl.rx, -cl.rz), c1 = pt(cl.rx, -cl.rz), c2 = pt(cl.rx, cl.rz), c3 = pt(-cl.rx, cl.rz);
    // Double-sided horizontal cloud-sea billow sheet (visible from above at 50m AND from below while gliding!)
    pushQuad(c0, c1, c2, c3, [0, 0], [1, 0], [1, 1], [0, 1], 2.0);
    pushQuad(c1, c0, c3, c2, [1, 0], [0, 0], [0, 1], [1, 1], 2.0);
  }

  // 4. 4 Tall Vertical Celestial Sky-Beacons marking ALL High-Altitude Teleport Anchors (visible across the 10x map!)
  const skyBeacons = [
    { x: -414.5, y: 632.0, z: -560.8, r: 1.5, h: 68.0 }, // 630m Everest 350x Summit Beacon
    { x: -432.6, y: 542.0, z: -547.0, r: 1.4, h: 52.0 }, // 540m Everest 300x Peak Beacon
    { x: 4.1,    y: 287.0, z: 955.8,  r: 1.6, h: 62.0 }, // 285m World-Edge Sanctuary Beacon
    { x: 14.0,   y: 52.0,  z: -102.0, r: 1.2, h: 38.0 }, // 50m Lakeside Gliding Sanctuary Beacon
  ];
  for (const sb of skyBeacons) {
    for (const ang of [0.0, Math.PI * 0.5]) {
      const rx = Math.cos(ang) * sb.r, rz = Math.sin(ang) * sb.r;
      pushQuad(
        [sb.x - rx, sb.y, sb.z - rz],
        [sb.x + rx, sb.y, sb.z + rz],
        [sb.x + rx * 1.6, sb.y + sb.h, sb.z + rz * 1.6],
        [sb.x - rx * 1.6, sb.y + sb.h, sb.z - rz * 1.6],
        [0, 0], [1, 0], [1, 1], [0, 1], 1.0
      );
    }
  }

  return {
    positions: new Float32Array(positions),
    uvKinds: new Float32Array(uvKinds),
    vertexCount: positions.length / 3,
    triangleCount: positions.length / 9,
  };
}

export function buildContactShadowMesh() {
  const s = 0.95;
  const positions = new Float32Array([-s, 0, -s, s, 0, -s, s, 0, s, -s, 0, -s, s, 0, s, -s, 0, s]);
  const uvs = new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]);
  return { positions, uvs, vertexCount: 6 };
}

export function getBoatAnchor() {
  return { x: -20.5, y: WATER_Y + 0.08, z: -9.5, yaw: 0.42 };
}

/**
 * Docked Mondstadt Wooden Rowing Boat gently bobbing beside the NW Lakeside Pier!
 */
export function buildBoatMesh() {
  const mb = new MeshBuilder();
  // Tapered hull sides & floor (local Z = bow/stern, local X = port/starboard)
  const hullPts = [
    [-0.02, -0.10, 2.05], // bow tip
    [-0.78, 0.05, 0.85],  // port fore
    [-0.86, 0.05, -0.75], // port aft
    [-0.58, 0.04, -1.72], // port stern
    [0.58, 0.04, -1.72],  // stbd stern
    [0.86, 0.05, -0.75],  // stbd aft
    [0.78, 0.05, 0.85],   // stbd fore
  ];
  const topPts = hullPts.map(([x, y, z], idx) => [x * (idx === 0 ? 1 : 1.14), y + (idx === 0 ? 0.68 : 0.56), z * (idx === 0 ? 1.06 : 1.0)]);
  const botPts = hullPts.map(([x, y, z], idx) => [x * 0.68, y - 0.24, z * 0.84]);
  for (let i = 0; i < hullPts.length; i++) {
    const j = (i + 1) % hullPts.length;
    mb.addFlatTriangle(botPts[i], botPts[j], topPts[j], 3800, 11, 0.0, 0.90);
    mb.addFlatTriangle(botPts[i], topPts[j], topPts[i], 3800, 11, 0.0, 0.90);
    mb.addFlatTriangle(topPts[j], botPts[j], botPts[i], 3800, 11, 0.0, 0.82);
    mb.addFlatTriangle(topPts[i], topPts[j], botPts[i], 3800, 11, 0.0, 0.82);
  }
  // Bottom floorboards & 2 wooden rowing benches
  mb.addBox(0, -0.18, -0.10, 1.05, 0.10, 2.55, 3801, 11, 0.0, 0.85);
  mb.addBox(0, 0.26, 0.35, 1.52, 0.08, 0.34, 3802, 11, 0.0, 0.94);
  mb.addBox(0, 0.26, -0.68, 1.52, 0.08, 0.34, 3803, 11, 0.0, 0.94);
  // Twin wooden oars resting inside boat & glowing brass bow lantern
  mb.addRotatedBox(-0.36, 0.36, -0.10, 0.08, 0.08, 2.45, 0.12, 3804, 11, 0.0, 0.95);
  mb.addRotatedBox(0.36, 0.36, -0.10, 0.08, 0.08, 2.45, -0.12, 3805, 11, 0.0, 0.95);
  mb.addPrism(0, 0.48, 1.92, 0.05, 0.04, 0.55, 6, 3806, 11, 0.0, 0.95);
  mb.addBox(0, 1.08, 1.92, 0.22, 0.26, 0.22, 3807, 13, 1.0, 1.0); // warm glowing bow lantern!
  return mb.build();
}

/**
 * Shared Articulated 2-Wing Creature Mesh for GPU-Animated Soaring Birds & Fluttering Butterflies!
 * Per-vertex layout (2-float meta compatible with _uploadStaticInstancedMesh(..., is2FloatAttr=true)):
 *   loc 0: aPosition (vec3: local wing geometry; x = wing span, z = chord)
 *   loc 1: aUv       (vec2: x = wing side [-1..+1], y = tip factor [0..1])
 *   loc 2: aMeta     (vec2: x = flapWeight [0=body, 1=outer wing], y = shade)
 */
export function buildWildlifeMesh() {
  const positions = [];
  const uvs = [];
  const meta = [];
  const pushTri = (a, b, c, uva, uvb, uvc, fa, fb, fc, shade = 1.0) => {
    positions.push(...a, ...b, ...c);
    uvs.push(...uva, ...uvb, ...uvc);
    meta.push(fa, shade, fb, shade, fc, shade);
  };
  // Sleek central body diamond
  pushTri([0, 0.04, 0.42], [-0.10, 0.0, -0.05], [0.10, 0.0, -0.05], [0, 0], [-0.1, 0.2], [0.1, 0.2], 0, 0, 0, 0.92);
  pushTri([-0.10, 0.0, -0.05], [0, -0.02, -0.45], [0.10, 0.0, -0.05], [-0.1, 0.2], [0, 0.4], [0.1, 0.2], 0, 0, 0, 0.85);
  // Left & Right tapered wings (2 segments per wing for natural curved wing-beat!)
  for (const s of [-1, 1]) {
    const r0 = [s * 0.06, 0.02, 0.26], r1 = [s * 0.06, 0.0, -0.22];
    const m0 = [s * 0.56, 0.06, 0.22], m1 = [s * 0.52, 0.02, -0.28];
    const t0 = [s * 1.08, 0.0, 0.06], t1 = [s * 0.92, -0.02, -0.26];
    pushTri(r0, m0, m1, [s * 0.1, 0.1], [s * 0.6, 0.5], [s * 0.5, 0.6], 0.0, 0.55, 0.50, 1.0);
    pushTri(r0, m1, r1, [s * 0.1, 0.1], [s * 0.5, 0.6], [s * 0.1, 0.3], 0.0, 0.50, 0.0, 0.96);
    pushTri(m0, t0, t1, [s * 0.6, 0.5], [s * 1.0, 1.0], [s * 0.9, 1.0], 0.55, 1.0, 0.95, 1.0);
    pushTri(m0, t1, m1, [s * 0.6, 0.5], [s * 0.9, 1.0], [s * 0.5, 0.6], 0.55, 0.95, 0.50, 0.95);
  }
  return {
    positions: new Float32Array(positions),
    uvs: new Float32Array(uvs),
    meta: new Float32Array(meta),
    vertexCount: positions.length / 3,
    triangleCount: positions.length / 9,
  };
}

/**
 * 72 GPU-Animated Wildlife Instances:
 *   - 20 Soaring White Mondstadt Birds circling above Starfell Lake & Windmill (kind = 0)
 *   - 52 Fluttering Teyvat Butterflies over wildflower meadows & Blossom Island (kind = 1..4)
 * Per-instance layout (8 floats):
 *   aInstA (centerX, baseY, centerZ, orbitRadius)
 *   aInstB (speed, phase, scale, kind)
 */
export function buildWildlifeInstances() {
  const data = [];
  // 20 Soaring White Birds circling high over Starfell Lake, Blossom Island & Windmill
  for (let i = 0; i < 20; i++) {
    const isWindmillFlock = i >= 13;
    const cx = isWindmillFlock ? 72.0 + (hash2(i, 1.1) - 0.5) * 26.0 : (hash2(i, 2.3) - 0.5) * 32.0;
    const cz = isWindmillFlock ? -28.0 + (hash2(i, 3.7) - 0.5) * 26.0 : (hash2(i, 4.9) - 0.5) * 32.0;
    const baseY = 16.0 + hash2(i, 5.5) * 16.0;
    const orbitR = 14.0 + hash2(i, 6.2) * 26.0;
    const speed = (0.16 + hash2(i, 7.4) * 0.14) * (i % 2 === 0 ? 1 : -1);
    const phase = hash2(i, 8.1) * Math.PI * 2;
    const scale = 0.65 + hash2(i, 9.3) * 0.35;
    data.push(cx, baseY, cz, orbitR, speed, phase, scale, 0.0);
  }
  // 52 Fluttering Teyvat Butterflies hovering above wildflower meadows, Spawn Overlook & Blossom Island
  for (let i = 0; i < 52; i++) {
    let cx, cz;
    if (i < 10) {
      // Right around Blossom Island & South Bridge overlook
      const a = (i / 10) * Math.PI * 2;
      const r = 7.5 + hash2(i, 11.2) * 5.0;
      cx = Math.cos(a) * r;
      cz = Math.sin(a) * r;
    } else if (i < 22) {
      // Framing South Spawn Overlook wildflower meadow!
      cx = SPAWN_POS.x + (hash2(i, 12.7) - 0.5) * 24.0;
      cz = SPAWN_POS.z + (hash2(i, 13.4) - 0.5) * 18.0;
    } else {
      const a = hash2(i, 14.1) * Math.PI * 2;
      const r = 34.0 + hash2(i, 15.8) * 54.0;
      cx = Math.cos(a) * r;
      cz = Math.sin(a) * r;
    }
    const gy = Math.max(sampleTerrainHeight(cx, cz), WATER_Y + 0.5);
    const baseY = gy + 0.85 + hash2(i, 16.3) * 1.45;
    const orbitR = 1.6 + hash2(i, 17.9) * 3.8;
    const speed = (0.48 + hash2(i, 18.2) * 0.45) * (i % 2 === 0 ? 1 : -1);
    const phase = hash2(i, 19.6) * Math.PI * 2;
    const scale = 0.16 + hash2(i, 20.1) * 0.09;
    const kind = 1.0 + (i % 4); // 1=Gold, 2=Anemo Cyan, 3=Sakura Pink, 4=Crimson Orange
    data.push(cx, baseY, cz, orbitR, speed, phase, scale, kind);
  }
  return { instanceData: new Float32Array(data), count: data.length / 8 };
}

/**
 * Graceful 3D Swimming Koi Fish Mesh (for Starfell Lake crystal shallows!)
 * Per-vertex layout (2-float meta compatible with _uploadStaticInstancedMesh(..., is2FloatAttr=true)):
 *   loc 0: aPosition (vec3: +Z nose -> -Z forked tail fin)
 *   loc 1: aUv       (vec2: x = lateral [-1..1], y = body length 0=head..1=tail)
 *   loc 2: aMeta     (vec2: x = swimFlexWeight [0=head..1=tail], y = shade)
 */
export function buildKoiMesh() {
  const positions = [];
  const uvs = [];
  const meta = [];
  const pushTri = (a, b, c, uva, uvb, uvc, fa, fb, fc, sh = 1.0) => {
    positions.push(...a, ...b, ...c);
    uvs.push(...uva, ...uvb, ...uvc);
    meta.push(fa, sh, fb, sh, fc, sh);
  };
  // Fuller graceful Koi / River Fish diamond-fuselage + dorsal fin + flowing forked tail!
  const nose = [0, 0.0, 0.56];
  const mTop = [0, 0.15, 0.10], mBot = [0, -0.07, 0.10], mL = [-0.17, 0.0, 0.10], mR = [0.17, 0.0, 0.10];
  const tRoot = [0, 0.02, -0.40];
  const tTipL = [-0.21, 0.06, -0.74], tTipR = [0.21, 0.06, -0.74], tMid = [0, 0.02, -0.56];
  // Upper & side body
  pushTri(nose, mL, mTop, [0, 0], [-1, 0.35], [0, 0.35], 0.05, 0.25, 0.25, 1.0);
  pushTri(nose, mTop, mR, [0, 0], [0, 0.35], [1, 0.35], 0.05, 0.25, 0.25, 1.0);
  pushTri(mTop, mL, tRoot, [0, 0.35], [-1, 0.35], [0, 0.78], 0.25, 0.25, 0.72, 0.96);
  pushTri(mTop, tRoot, mR, [0, 0.35], [0, 0.78], [1, 0.35], 0.25, 0.72, 0.25, 0.96);
  // Lower belly (visible when leaping cleanly above the river surface!)
  pushTri(nose, mBot, mL, [0, 0], [0, 0.35], [-1, 0.35], 0.05, 0.25, 0.25, 0.86);
  pushTri(nose, mR, mBot, [0, 0], [1, 0.35], [0, 0.35], 0.05, 0.25, 0.25, 0.86);
  pushTri(mBot, tRoot, mL, [0, 0.35], [0, 0.78], [-1, 0.35], 0.25, 0.72, 0.25, 0.84);
  pushTri(mBot, mR, tRoot, [0, 0.35], [1, 0.35], [0, 0.78], 0.25, 0.25, 0.72, 0.84);
  // Elegant dorsal ridge fin
  pushTri([0, 0.14, 0.16], [0, 0.27, -0.08], [0, 0.06, -0.24], [0, 0.3], [0, 0.55], [0, 0.7], 0.22, 0.48, 0.65, 1.0);
  // Twin pectoral fins sweeping gracefully outward
  pushTri([mL[0] * 0.8, -0.02, 0.18], [-0.42, -0.03, -0.04], [mL[0] * 0.8, -0.02, -0.08], [-0.6, 0.3], [-1, 0.5], [-0.6, 0.5], 0.2, 0.45, 0.35, 0.95);
  pushTri([mR[0] * 0.8, -0.02, 0.18], [mR[0] * 0.8, -0.02, -0.08], [0.42, -0.03, -0.04], [0.6, 0.3], [0.6, 0.5], [1, 0.5], 0.2, 0.35, 0.45, 0.95);
  // Flowing forked Koi tail fin
  pushTri(tRoot, tTipL, tMid, [0, 0.78], [-1, 1.0], [0, 0.9], 0.72, 1.0, 0.88, 1.0);
  pushTri(tRoot, tMid, tTipR, [0, 0.78], [0, 0.9], [1, 1.0], 0.72, 0.88, 1.0, 1.0);
  return {
    positions: new Float32Array(positions),
    uvs: new Float32Array(uvs),
    meta: new Float32Array(meta),
    vertexCount: positions.length / 3,
    triangleCount: positions.length / 9,
  };
}

/**
 * 52 Lively Multi-Species Swimming & Leaping Fish in Central Starfell Lake!
 * Concentrated right in front of all 4 Fishing Docks + under bridges so the central river teems with life.
 * Layout (8 floats): aInstA (centerX, waterDepthY, centerZ, orbitR), aInstB (speed, phase, scale, patternKind)
 */
export function buildKoiInstances() {
  const data = [];
  const schools = [
    // Right in front of the 4 Fishing Docks (vibrant, close-to-surface fish schools!)
    { cx: 14.0, cz: 16.5, rMin: 1.8, rMax: 4.8, count: 9 },   // Dock 1: 樱岛南湾钓台
    { cx: 7.5,  cz: -22.2, rMin: 1.8, rMax: 5.0, count: 9 },  // Dock 2: 北岸观瀑钓台
    { cx: -18.0, cz: -6.5, rMin: 1.8, rMax: 4.8, count: 9 },  // Dock 3: 碧波木栈钓台
    { cx: -13.2, cz: 17.5, rMin: 1.8, rMax: 5.0, count: 9 },  // Dock 4: 落霞西湾钓台
    // Central River Bridge & Open Channel Schools
    { cx: -5.5, cz: 20.5, rMin: 2.5, rMax: 5.2, count: 6 },   // South Bridge West Lagoon
    { cx: 21.5, cz: 4.5,  rMin: 2.5, rMax: 5.8, count: 5 },   // East Central Channel
    { cx: 20.0, cz: -8.0, rMin: 2.5, rMax: 5.2, count: 5 },   // NE Timber Bridge Cove
  ];
  let idx = 0;
  for (const s of schools) {
    for (let k = 0; k < s.count; k++) {
      idx++;
      const orbitR = s.rMin + hash2(idx, 2.7) * (s.rMax - s.rMin);
      const speed = (0.34 + hash2(idx, 5.1) * 0.34) * (idx % 2 === 0 ? 1 : -1);
      const phase = hash2(idx, 7.9) * Math.PI * 2;
      const scale = 0.92 + hash2(idx, 4.3) * 0.62;
      const depthY = WATER_Y - 0.14 - hash2(idx, 8.5) * 0.24;
      const kind = idx % 6; // 0=绯红锦鲤, 1=金鳞锦鲤, 2=星落青鲈, 3=碧玉仙鱼, 4=落霞红鲷, 5=星辉龙鱼
      data.push(s.cx, depthY, s.cz, orbitR, speed, phase, scale, kind);
    }
  }
  return { instanceData: new Float32Array(data), count: data.length / 8 };
}

/**
 * 3D Held Bamboo Fishing Rod + Glowing Red-White Floating Bobber (used during interactive fishing!)
 * - rod: pivots at handle (0,0,0), extends along +Z / +Y (~2.85m) with cork grip, golden reel & tip ring
 * - bobber: centered at waterline (0,0,0) with red/ivory float body & luminous golden tip antenna
 */
export function buildFishingGearMesh() {
  const mb = new MeshBuilder();
  const ranges = {};
  const record = (name, fn) => {
    const start = mb.positions.length / 3;
    fn();
    ranges[name] = { start, count: mb.positions.length / 3 - start };
  };

  record('rod', () => {
    // Tapered segmented bamboo fishing rod extending forward (+Z) and slightly upward (+Y)
    const segs = [
      [[0, 0.0, 0.0], [0, 0.14, 0.42], 0.036, 0.032, 11],
      [[0, 0.14, 0.42], [0, 0.46, 1.18], 0.030, 0.024, 11],
      [[0, 0.46, 1.18], [0, 0.80, 1.98], 0.023, 0.017, 2],
      [[0, 0.80, 1.98], [0, 1.06, 2.75], 0.016, 0.010, 2],
    ];
    for (const [p0, p1, r0, r1, mat] of segs) {
      addTaperedLimb(mb, p0, p1, r0, r1, 6, mat, 0.96);
    }
    // Golden fishing reel near cork handle + glowing jade tip guide ring
    mb.addSmoothSphere(0.0, 0.06, 0.34, 0.065, 0.065, 0.055, 2, 2, 0.18, 1.0, 1);
    mb.addSmoothSphere(0.0, 1.06, 2.76, 0.026, 0.026, 0.026, 1, 4, 0.85, 1.0, 1);
  });

  record('bobber', () => {
    // Classic red-and-ivory teardrop fishing float + luminous sky-gold antenna stick
    mb.addSmoothSphere(0, -0.02, 0, 0.11, 0.13, 0.11, 2, 14, 0.15, 1.0, 1);  // ivory lower belly
    mb.addSmoothSphere(0, 0.07, 0, 0.115, 0.10, 0.115, 2, 15, 0.35, 1.0, 1); // vermilion crimson top dome
    mb.addPrism(0, 0.14, 0, 0.022, 0.016, 0.28, 6, 3140, 18, 0.90, 1.0);     // glowing golden bobber antenna
    mb.addSmoothSphere(0, 0.43, 0, 0.045, 0.045, 0.045, 1, 4, 1.0, 1.0, 1); // aqua bite beacon tip
  });

  const mesh = mb.build();
  mesh.ranges = ranges;
  return mesh;
}

export function buildNiagaraParticles(count = 3800) {
  const seeds = new Float32Array(count * 4);
  let idx = 0;
  // 1. 140 Chimney Hearth Smoke wisps rising from the Mondstadt Lakeside Cottage chimney (kind = 2.x)
  const cotX = -46.5, cotZ = -6.0;
  const cotY = sampleTerrainHeight(cotX, cotZ);
  const cotYaw = Math.atan2(-cotX, -cotZ);
  const chX = cotX + (-2.2) * Math.cos(cotYaw) - (-1.35) * Math.sin(cotYaw);
  const chZ = cotZ + (-2.2) * Math.sin(cotYaw) + (-1.35) * Math.cos(cotYaw);
  for (let i = 0; i < 140 && idx < count; i++, idx++) {
    seeds[idx * 4 + 0] = chX + (Math.random() - 0.5) * 0.55;
    seeds[idx * 4 + 1] = cotY + 8.95;
    seeds[idx * 4 + 2] = chZ + (Math.random() - 0.5) * 0.55;
    seeds[idx * 4 + 3] = 2.0 + Math.random() * 0.95;
  }
  // 2. 160 Northern Waterfall Plunge-Pool Mist Spray clouds (kind = 3.x)
  for (let i = 0; i < 160 && idx < count; i++, idx++) {
    seeds[idx * 4 + 0] = -9.5 + (Math.random() - 0.5) * 6.8;
    seeds[idx * 4 + 1] = POND_Y + 0.35;
    seeds[idx * 4 + 2] = -93.0 + (Math.random() - 0.5) * 5.2;
    seeds[idx * 4 + 3] = 3.0 + Math.random() * 0.95;
  }
  // 3. 100 Warm Rising Orange Embers from the 3 Adventurer Campfires (kind = 4.x)
  const camps = [[7.4, 42.6], [73.5, -30.5], [-41.2, -16.8]];
  for (let i = 0; i < 100 && idx < count; i++, idx++) {
    const [fx, fz] = camps[i % camps.length];
    const fy = sampleTerrainHeight(fx, fz);
    seeds[idx * 4 + 0] = fx + (Math.random() - 0.5) * 0.65;
    seeds[idx * 4 + 1] = fy + 0.45;
    seeds[idx * 4 + 2] = fz + (Math.random() - 0.5) * 0.65;
    seeds[idx * 4 + 3] = 4.0 + Math.random() * 0.95;
  }
  // 3B. 60 Warm Rising Golden Embers from the 630m Everest & 285m Edge Sanctuary Braziers (kind = 4.x)
  const brazierSpots = [
    [-424.5, 631.5, -558.0], [-414.5, 631.5, -563.5],
    [-5.8, 286.5, 958.5], [5.8, 286.5, 958.5],
  ];
  for (let i = 0; i < 60 && idx < count; i++, idx++) {
    const [bx, by, bz] = brazierSpots[i % brazierSpots.length];
    seeds[idx * 4 + 0] = bx + (Math.random() - 0.5) * 0.6;
    seeds[idx * 4 + 1] = by;
    seeds[idx * 4 + 2] = bz + (Math.random() - 0.5) * 0.6;
    seeds[idx * 4 + 3] = 4.0 + Math.random() * 0.95;
  }
  // 3C. 340 Glistening High-Altitude Mount Everest Snowflakes swirling right around 540m Peak & 630m Cloud Deck (kind = 5.x)!
  for (let i = 0; i < 340 && idx < count; i++, idx++) {
    const isTop = i < 220;
    const spread = i % 3 === 0 ? 34.0 : 72.0; // Dense foreground crystals right across the 630m/540m decks!
    seeds[idx * 4 + 0] = EVEREST_CX + (Math.random() - 0.5) * spread;
    seeds[idx * 4 + 1] = isTop ? EVEREST_DECK_Y + 14.0 + Math.random() * 14.0 : EVEREST_PEAK_Y + 12.0 + Math.random() * 14.0;
    seeds[idx * 4 + 2] = EVEREST_CZ + 12.0 + (Math.random() - 0.5) * spread;
    seeds[idx * 4 + 3] = 5.0 + Math.random() * 0.95;
  }
  // 4. Ambient drifting dandelions, sakura petals & golden/Anemo spirit motes across the open world
  const remain = count - idx;
  for (let i = 0; i < remain; i++, idx++) {
    const isIsland = i < remain * 0.22;
    seeds[idx * 4 + 0] = isIsland ? 2.8 + Math.random() * 14.0 : 16.0 + Math.random() * 88.0;
    seeds[idx * 4 + 1] = Math.random() * Math.PI * 2;
    seeds[idx * 4 + 2] = isIsland ? 1.5 + Math.random() * 9.5 : 0.4 + Math.random() * 18.0;
    seeds[idx * 4 + 3] = Math.random() * 0.99;
  }
  return { seeds, count: idx };
}

function normalizeVec(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}
