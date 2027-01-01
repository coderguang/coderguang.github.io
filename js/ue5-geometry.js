/**
 * Procedural UE5 Open-World 3D Geometry Generators (Full-Lit Pipeline)
 * Vertex layout across all static/character/monolith meshes:
 *   loc 0: positions (vec3)
 *   loc 1: normals   (vec3)
 *   loc 2: uvs       (vec2)
 *   loc 3: meta      (vec4: x=partId/seed, y=materialId, z=emissiveMask/t, w=cavityAO)
 *
 * Material IDs:
 *  0 = Open-World Basalt Canyon Terrain (240m x 240m)
 *  1 = Floating Obsidian Armor Shards & Satellite Nodes
 *  2 = Brushed Titanium Gyroscope Rings
 *  3 = Central Incandescent Server Core
 *  4 = Monumental Brutalist Monolith Pylons & District Shrine Rings
 *  5 = Lumen Reflective Obsidian Mirror Pool
 *  6 = Live 3D RPC Energy Conduits
 *  7 = Playable RPG Character Armor (Obsidian-Titanium + Glowing Cyan Reactor/Visor)
 *  8 = Playable RPG Character GPU-Simulated Energy Cape
 */

export const WORLD_SIZE = 240;
export const PLAYABLE_RADIUS = 104.0;
export const POOL_Y = -2.85;
export const POOL_RADIUS = 10.6;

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

/**
 * Road-carved, slope-capped 240m x 240m Open-World heightfield
 * Ensures smooth walkable roads & plazas across all 6 districts with outer UE5 cliffs
 */
export function sampleTerrainHeight(x, z) {
  const r = Math.hypot(x, z);
  const ang = Math.atan2(z, x);

  // Macro elevation: -2.85m mirror pool -> +0.95m district ring -> +2.1m outer hills
  const hMacro = -2.85 + 3.80 * smoothstep(10.5, 68.0, r) + 1.15 * smoothstep(68.0, 98.0, r);
  const altarLip = Math.exp(-Math.pow((r - 10.2) * 0.72, 2)) * 0.52;

  // 5 radial spokes aligned to the 5 outer district anchors (theta_k = -PI/2 + k*2PI/5)
  let spokeMask = 0.0;
  for (let k = 0; k < 5; k++) {
    const tk = -Math.PI * 0.5 + k * ((Math.PI * 2) / 5);
    const dAng = Math.abs(Math.atan2(Math.sin(ang - tk), Math.cos(ang - tk)));
    const perpDist = r * Math.sin(Math.min(dAng, Math.PI * 0.5));
    const m = (1.0 - smoothstep(3.6, 7.2, perpDist)) * smoothstep(10.0, 14.0, r) * (1.0 - smoothstep(72.0, 82.0, r));
    if (m > spokeMask) spokeMask = m;
  }

  // South Spawn Promenade (+Z)
  const spawnMask = (1.0 - smoothstep(3.8, 7.5, Math.abs(x))) * smoothstep(9.5, 13.0, z) * (1.0 - smoothstep(22.0, 28.0, z));

  // Circumferential Ring Road at r = 68m + 6 District Plazas
  const ringMask = 1.0 - smoothstep(4.2, 8.2, Math.abs(r - 68.0));
  let plazaMask = 1.0 - smoothstep(12.0, 21.0, r);
  for (let k = 0; k < 5; k++) {
    const tk = -Math.PI * 0.5 + k * ((Math.PI * 2) / 5);
    const dZone = Math.hypot(x - Math.cos(tk) * 68.0, z - Math.sin(tk) * 68.0);
    const pm = 1.0 - smoothstep(12.5, 18.5, dZone);
    if (pm > plazaMask) plazaMask = pm;
  }

  const flatMask = Math.min(1.0, Math.max(spokeMask, spawnMask, ringMask, plazaMask));

  // Gentle off-road basalt rolling hills (worst-case slope <= 26 deg inside playable basin)
  const warpX = fbm(x * 0.032 + 11.2, z * 0.032 - 4.7) * 4.5;
  const warpZ = fbm(x * 0.032 - 7.3, z * 0.032 + 9.1) * 4.5;
  const ridge = ridgedFbm((x + warpX) * 0.024, (z + warpZ) * 0.024);
  const detail = fbm(x * 0.12, z * 0.12) * 0.45;
  const offRoadRelief = (ridge * 4.5 + detail) * smoothstep(12.0, 28.0, r) * (1.0 - 0.92 * flatMask);

  // Outer UE5 terraced framing cliffs (r = 95m..120m) — smooth continuous terracing with no jump at threshold
  const rim = smoothstep(95.0, 118.0, r);
  let rimH = rim * (22.0 + ridge * 10.0);
  if (rim > 0.0) {
    const step = 2.2;
    const t = rimH / step, fl = Math.floor(t), fr = t - fl;
    const ss = fr < 0.28 ? (fr / 0.28) * 0.16 : fr > 0.78 ? 0.84 + ((fr - 0.78) / 0.22) * 0.16 : 0.16 + ((fr - 0.28) / 0.50) * 0.68;
    rimH = (fl + ss) * step;
  }

  return hMacro + altarLip + offRoadRelief + rimH;
}

export function sampleWalkableHeight(x, z) {
  const r = Math.hypot(x, z);
  const h = sampleTerrainHeight(x, z);
  return r <= POOL_RADIUS ? Math.max(h, POOL_Y) : h;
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

  addPrism(cx, by, cz, rBot, rTop, h, sides, partId, matId, em = 0, ao = 0.95) {
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const b0 = [cx + Math.cos(a0) * rBot, by, cz + Math.sin(a0) * rBot];
      const b1 = [cx + Math.cos(a1) * rBot, by, cz + Math.sin(a1) * rBot];
      const t0 = [cx + Math.cos(a0) * rTop, by + h, cz + Math.sin(a0) * rTop];
      const t1 = [cx + Math.cos(a1) * rTop, by + h, cz + Math.sin(a1) * rTop];
      const u0 = i / sides, u1 = (i + 1) / sides;
      // Outward-facing CCW winding for +X->+Z sweep around +Y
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

export function buildCanyonWorld(gridRes = 152, size = WORLD_SIZE) {
  const mb = new MeshBuilder();
  const half = size * 0.5;
  const step = size / gridRes;
  const stride = gridRes + 1;

  const heights = new Float32Array(stride * stride);
  const normals = new Array(stride * stride);
  const emissives = new Float32Array(stride * stride);
  const aos = new Float32Array(stride * stride);
  const idx = (ix, iz) => iz * stride + ix;

  for (let iz = 0; iz <= gridRes; iz++) {
    const z = -half + iz * step;
    for (let ix = 0; ix <= gridRes; ix++) {
      const x = -half + ix * step;
      const h = sampleTerrainHeight(x, z);
      heights[idx(ix, iz)] = h;

      const r = Math.hypot(x, z);
      const ang = Math.atan2(z, x);

      // Luminous guiding energy veins along the 5 radial causeway spokes & r = 68m ring road
      const altarGlow = Math.exp(-Math.pow((r - 10.2) * 1.1, 2)) * 0.95;
      const ringGlow = Math.exp(-Math.pow((r - 68.0) * 0.85, 2)) * 0.55;
      let spokeGlow = 0.0;
      for (let k = 0; k < 5; k++) {
        const tk = -Math.PI * 0.5 + k * ((Math.PI * 2) / 5);
        const dAng = Math.abs(Math.atan2(Math.sin(ang - tk), Math.cos(ang - tk)));
        const perp = r * Math.sin(Math.min(dAng, Math.PI * 0.5));
        if (r > 10.5 && r < 72.0) {
          spokeGlow = Math.max(spokeGlow, Math.exp(-Math.pow(perp * 1.35, 2)) * 0.72);
        }
      }
      emissives[idx(ix, iz)] = Math.min(1.0, altarGlow + ringGlow + spokeGlow);
    }
  }

  for (let iz = 0; iz <= gridRes; iz++) {
    for (let ix = 0; ix <= gridRes; ix++) {
      const ixL = Math.max(0, ix - 1), ixR = Math.min(gridRes, ix + 1);
      const izD = Math.max(0, iz - 1), izU = Math.min(gridRes, iz + 1);
      const hL = heights[idx(ixL, iz)], hR = heights[idx(ixR, iz)];
      const hD = heights[idx(ix, izD)], hU = heights[idx(ix, izU)];
      const hC = heights[idx(ix, iz)];

      let nx = (hL - hR) / (2 * step), ny = 1.0, nz = (hD - hU) / (2 * step);
      const len = Math.hypot(nx, ny, nz) || 1;
      normals[idx(ix, iz)] = [nx / len, ny / len, nz / len];

      const avg = (hL + hR + hD + hU) * 0.25;
      aos[idx(ix, iz)] = Math.max(0.32, Math.min(1.0, 0.74 + Math.max(-1, Math.min(1, (hC - avg) * 1.4)) * 0.30));
    }
  }

  const zUv = [0, 0];
  for (let iz = 0; iz < gridRes; iz++) {
    const z0 = -half + iz * step, z1 = z0 + step;
    for (let ix = 0; ix < gridRes; ix++) {
      const x0 = -half + ix * step, x1 = x0 + step;
      const i00 = idx(ix, iz), i10 = idx(ix + 1, iz), i01 = idx(ix, iz + 1), i11 = idx(ix + 1, iz + 1);
      const p00 = [x0, heights[i00], z0], p10 = [x1, heights[i10], z0];
      const p01 = [x0, heights[i01], z1], p11 = [x1, heights[i11], z1];
      mb.addTriangle(p00, p01, p10, normals[i00], normals[i01], normals[i10], zUv, zUv, zUv, 0, 0, emissives[i00], emissives[i01], emissives[i10], aos[i00], aos[i01], aos[i10]);
      mb.addTriangle(p10, p01, p11, normals[i10], normals[i01], normals[i11], zUv, zUv, zUv, 0, 0, emissives[i10], emissives[i01], emissives[i11], aos[i10], aos[i01], aos[i11]);
    }
  }

  // 15 Monumental Perimeter Pylons framing the 240m open world (placed cleanly off roads)
  const pylons = [];
  for (let k = 0; k < 15; k++) {
    const angle = -Math.PI * 0.5 + (k / 15) * Math.PI * 2 + 0.21;
    const radius = k % 3 === 0 ? 34.0 + hash2(k, 1.3) * 6.0 : 84.0 + hash2(k, 3.1) * 14.0;
    const px = Math.cos(angle) * radius, pz = Math.sin(angle) * radius;
    const baseY = sampleTerrainHeight(px, pz) - 1.8;
    const h = 11.5 + hash2(k, 8.7) * 14.5;
    const w = 1.45 + hash2(k, 2.2) * 0.95;
    addMonolithPylon(mb, px, baseY, pz, w, h, angle + Math.PI * 0.5, (hash2(k, 5.5) - 0.5) * 0.16, 1200 + k * 17);
    pylons.push({ x: px, z: pz, r: w + 0.7 });
  }

  // 5 District Shrine Resonance Pedestals at outer anchors (r = 68m)
  for (let k = 0; k < 5; k++) {
    const tk = -Math.PI * 0.5 + k * ((Math.PI * 2) / 5);
    const sx = Math.cos(tk) * 68.0, sz = Math.sin(tk) * 68.0;
    const sy = sampleTerrainHeight(sx, sz);
    mb.addPrism(sx, sy - 0.3, sz, 2.9, 2.2, 0.7, 8, 2000 + k, 4, 0.35, 0.95);
    mb.addPrism(sx, sy + 0.36, sz, 1.25, 0.85, 0.49, 8, 2010 + k, 4, 0.95, 1.0);
  }

  // Lumen Reflective Obsidian Mirror Pool filling the sunken central altar (materialId = 5)
  const poolRings = 10, poolSegs = 48, upN = [0, 1, 0];
  for (let ri = 0; ri < poolRings; ri++) {
    const r0 = (ri / poolRings) * POOL_RADIUS;
    const r1 = ((ri + 1) / poolRings) * POOL_RADIUS;
    for (let si = 0; si < poolSegs; si++) {
      const a0 = (si / poolSegs) * Math.PI * 2;
      const a1 = ((si + 1) / poolSegs) * Math.PI * 2;
      const p00 = [Math.cos(a0) * r0, POOL_Y, Math.sin(a0) * r0];
      const p10 = [Math.cos(a0) * r1, POOL_Y, Math.sin(a0) * r1];
      const p11 = [Math.cos(a1) * r1, POOL_Y, Math.sin(a1) * r1];
      const p01 = [Math.cos(a1) * r0, POOL_Y, Math.sin(a1) * r0];
      if (ri > 0) {
        mb.addTriangle(p00, p11, p10, upN, upN, upN, zUv, zUv, zUv, 0, 5, 0, 0, 0, 1, 1, 1);
        mb.addTriangle(p00, p01, p11, upN, upN, upN, zUv, zUv, zUv, 0, 5, 0, 0, 0, 1, 1, 1);
      } else {
        mb.addTriangle(p00, p11, p10, upN, upN, upN, zUv, zUv, zUv, 0, 5, 0, 0, 0, 1, 1, 1);
      }
    }
  }

  const mesh = mb.build();
  mesh.pylons = pylons;
  return mesh;
}

function addMonolithPylon(mb, cx, by, cz, w, h, yaw, tilt, seed) {
  const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
  const topScale = 0.62;
  const leanX = Math.sin(tilt) * h * 0.4;
  const xform = (lx, ly, lz) => {
    const sx = lx + (ly / h) * leanX;
    return [cx + sx * cosY - lz * sinY, by + ly, cz + sx * sinY + lz * cosY];
  };
  const b0 = xform(-w, 0, -w * 0.65), b1 = xform(w, 0, -w * 0.65);
  const b2 = xform(w, 0, w * 0.65), b3 = xform(-w, 0, w * 0.65);
  const t0 = xform(-w * topScale, h, -w * 0.65 * topScale), t1 = xform(w * topScale, h * 1.08, -w * 0.65 * topScale);
  const t2 = xform(w * topScale, h * 1.08, w * 0.65 * topScale), t3 = xform(-w * topScale, h, w * 0.65 * topScale);

  const addQuad = (a, b, c, d, em = 0) => {
    mb.addFlatTriangle(a, c, b, seed, 4, em, 0.92);
    mb.addFlatTriangle(a, d, c, seed, 4, em, 0.92);
  };
  addQuad(b0, b1, t1, t0, 0);
  addQuad(b1, b2, t2, t1, 0);
  addQuad(b2, b3, t3, t2, 0);
  addQuad(b3, b0, t0, t3, 0);
  addQuad(t0, t1, t2, t3, 0.18);

  const sw = w * 0.12;
  addQuad(
    xform(-sw, h * 0.16, -w * 0.68),
    xform(sw, h * 0.16, -w * 0.68),
    xform(sw * topScale, h * 0.94, -w * 0.68 * topScale),
    xform(-sw * topScale, h * 0.94, -w * 0.68 * topScale),
    1.0
  );
}

export function buildServerCore(radius = 2.15, subdivisions = 3) {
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

export function buildGyroRing(majorR = 4.2, minorR = 0.14, majorSegs = 72, minorSegs = 6) {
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

export function buildOrbitalShards(count = 16, orbitR = 3.35) {
  const mb = new MeshBuilder();
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const layer = i % 2 === 0 ? 1 : -1;
    const r = orbitR + (i % 3) * 0.42;
    const yOff = layer * (0.65 + (i % 4) * 0.28);
    const sx = 0.26 + (i % 3) * 0.08, sy = 0.95 + (i % 4) * 0.34, sz = 0.22 + (i % 2) * 0.09;
    const cx = Math.cos(angle) * r, cz = Math.sin(angle) * r;
    const rotY = -angle + Math.PI * 0.5;
    const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
    const pitch = layer * 0.36;
    const cosP = Math.cos(pitch), sinP = Math.sin(pitch);

    const xform = (lx, ly, lz) => {
      const py = ly * cosP - lz * sinP, pz = ly * sinP + lz * cosP;
      return [cx + lx * cosY - pz * sinY, yOff + py, cz + lx * sinY + pz * cosY];
    };
    const top = xform(0, sy, 0), bot = xform(0, -sy * 0.72, 0);
    const m0 = xform(-sx, 0.12, 0), m1 = xform(0, 0.18, sz), m2 = xform(sx, 0.12, 0), m3 = xform(0, 0.05, -sz);
    const emInner = i % 3 === 0 ? 0.85 : 0.15;

    mb.addFlatTriangle(top, m0, m1, i, 1, 0, 0.95);
    mb.addFlatTriangle(top, m1, m2, i, 1, 0, 0.95);
    mb.addFlatTriangle(top, m2, m3, i, 1, emInner, 0.95);
    mb.addFlatTriangle(top, m3, m0, i, 1, emInner, 0.95);
    mb.addFlatTriangle(bot, m1, m0, i, 1, 0, 0.85);
    mb.addFlatTriangle(bot, m2, m1, i, 1, 0, 0.85);
    mb.addFlatTriangle(bot, m3, m2, i, 1, emInner, 0.85);
    mb.addFlatTriangle(bot, m0, m3, i, 1, emInner, 0.85);
  }
  return mb.build();
}

export function buildClusterSatellites(nodeCount = 5) {
  const mb = new MeshBuilder();
  for (let k = 0; k < nodeCount; k++) {
    // Aligned to the 5 district radial spokes
    const ang = -Math.PI * 0.5 + k * ((Math.PI * 2) / nodeCount);
    const r = 8.4 + (k % 2) * 1.4;
    const y = k % 2 === 0 ? 1.35 : -0.95;
    const cx = Math.cos(ang) * r, cz = Math.sin(ang) * r;
    const s = 0.58;
    const top = [cx, y + s * 1.35, cz], bot = [cx, y - s * 1.35, cz];
    const p0 = [cx + s, y, cz], p1 = [cx, y, cz + s], p2 = [cx - s, y, cz], p3 = [cx, y, cz - s];

    mb.addFlatTriangle(top, p1, p0, k, 1, 0.75, 1);
    mb.addFlatTriangle(top, p2, p1, k, 1, 0.75, 1);
    mb.addFlatTriangle(top, p3, p2, k, 1, 0.75, 1);
    mb.addFlatTriangle(top, p0, p3, k, 1, 0.75, 1);
    mb.addFlatTriangle(bot, p0, p1, k, 1, 0.45, 0.9);
    mb.addFlatTriangle(bot, p1, p2, k, 1, 0.45, 0.9);
    mb.addFlatTriangle(bot, p2, p3, k, 1, 0.45, 0.9);
    mb.addFlatTriangle(bot, p3, p0, k, 1, 0.45, 0.9);

    const segs = 18;
    const perpX = -Math.sin(ang) * 0.05, perpZ = Math.cos(ang) * 0.05;
    const arcLift = k % 2 === 0 ? 1.5 : -1.1;
    const n = [0, 1, 0], zUv = [0, 0];
    for (let sIdx = 0; sIdx < segs; sIdx++) {
      const t0 = sIdx / segs, t1 = (sIdx + 1) / segs;
      const pt = (t) => [cx * t, y * t + Math.sin(t * Math.PI) * arcLift, cz * t];
      const a = pt(t0), b = pt(t1);
      const aL = [a[0] - perpX, a[1], a[2] - perpZ], aR = [a[0] + perpX, a[1], a[2] + perpZ];
      const bL = [b[0] - perpX, b[1], b[2] - perpZ], bR = [b[0] + perpX, b[1], b[2] + perpZ];
      mb.addTriangle(aL, bL, bR, n, n, n, zUv, zUv, zUv, k * 13 + sIdx, 6, t0, t1, t1, 1, 1, 1);
      mb.addTriangle(aL, bR, aR, n, n, n, zUv, zUv, zUv, k * 13 + sIdx, 6, t0, t1, t0, 1, 1, 1);
      mb.addTriangle(aL, bR, bL, n, n, n, zUv, zUv, zUv, k * 13 + sIdx, 6, t0, t1, t1, 1, 1, 1);
      mb.addTriangle(aL, aR, bR, n, n, n, zUv, zUv, zUv, k * 13 + sIdx, 6, t0, t1, t0, 1, 1, 1);
    }
  }
  return mb.build();
}

/**
 * Articulated Third-Person Playable Character (~650 tris total across 1 shared VAO)
 * Parts stored with vertex ranges: torso, head, armL, armR, legL, legR, cape
 */
export function buildCharacterRig() {
  const mb = new MeshBuilder();
  const ranges = {};
  const record = (name, fn) => {
    const start = mb.positions.length / 3;
    fn();
    ranges[name] = { offset: start, count: mb.positions.length / 3 - start };
  };

  // 1. Torso + Pauldrons + Glowing Chest Reactor & Spine Strip (origin at hips/chest pivot)
  record('torso', () => {
    mb.addPrism(0, -0.08, 0, 0.21, 0.28, 0.56, 8, 0, 7, 0.0, 0.95);
    mb.addBox(0, -0.14, 0, 0.34, 0.16, 0.24, 0, 7, 0.0, 0.9);
    // Pauldrons (left & right shoulder armor)
    mb.addBox(-0.34, 0.38, 0, 0.22, 0.16, 0.26, 0, 7, 0.12, 1.0);
    mb.addBox(0.34, 0.38, 0, 0.22, 0.16, 0.26, 0, 7, 0.12, 1.0);
    // Glowing front reactor diamond + back spine strip (faces +Z forward)
    mb.addBox(0, 0.24, 0.24, 0.13, 0.15, 0.06, 0, 7, 1.0, 1.0);
    mb.addBox(0, 0.18, -0.23, 0.07, 0.36, 0.05, 0, 7, 0.95, 1.0);
  });

  // 2. Stylized Sci-Fi Helmet + Glowing Cyan Visor + Swept Fins
  record('head', () => {
    mb.addPrism(0, 0.0, 0, 0.14, 0.17, 0.28, 8, 0, 7, 0.0, 1.0);
    mb.addPrism(0, 0.28, 0, 0.17, 0.08, 0.09, 8, 0, 7, 0.0, 1.0);
    // Glowing visor band (+Z)
    mb.addBox(0, 0.17, 0.145, 0.23, 0.075, 0.07, 0, 7, 1.0, 1.0);
    // Side ear-fins
    mb.addBox(-0.17, 0.20, -0.02, 0.04, 0.12, 0.18, 0, 7, 0.65, 1.0);
    mb.addBox(0.17, 0.20, -0.02, 0.04, 0.12, 0.18, 0, 7, 0.65, 1.0);
  });

  // 3. Arms (pivot at shoulder, hanging downward along -Y)
  const buildArm = () => {
    mb.addPrism(0, -0.34, 0, 0.065, 0.085, 0.34, 6, 0, 7, 0.0, 0.95);
    mb.addPrism(0, -0.66, 0, 0.06, 0.085, 0.32, 6, 0, 7, 0.0, 0.95);
    mb.addBox(0, -0.58, 0, 0.12, 0.06, 0.12, 0, 7, 0.9, 1.0); // glowing gauntlet cuff
  };
  record('armL', buildArm);
  record('armR', buildArm);

  // 4. Legs (pivot at hip, extending downward along -Y to foot at -0.78)
  const buildLeg = () => {
    mb.addPrism(0, -0.38, 0, 0.085, 0.105, 0.38, 6, 0, 7, 0.0, 0.95);
    mb.addPrism(0, -0.72, 0, 0.075, 0.095, 0.34, 6, 0, 7, 0.0, 0.95);
    mb.addBox(0, -0.38, 0.075, 0.11, 0.10, 0.06, 0, 7, 0.75, 1.0); // knee accent
    mb.addBox(0, -0.74, 0.05, 0.14, 0.10, 0.24, 0, 7, 0.15, 0.95); // boot
  };
  record('legL', buildLeg);
  record('legR', buildLeg);

  // 5. GPU-Simulated Flowing Energy Cape (5x10 grid ribbon pinned at shoulders, drapes along -Z/-Y)
  record('cape', () => {
    const cols = 4, rows = 9;
    const widthTop = 0.44, widthBot = 0.74, length = 1.18;
    for (let r = 0; r < rows; r++) {
      const v0 = r / rows, v1 = (r + 1) / rows;
      const w0 = widthTop + (widthBot - widthTop) * v0;
      const w1 = widthTop + (widthBot - widthTop) * v1;
      const y0 = 0.40 - v0 * length, y1 = 0.40 - v1 * length;
      const z0 = -0.22 - v0 * 0.16, z1 = -0.22 - v1 * 0.16;
      for (let c = 0; c < cols; c++) {
        const u0 = c / cols, u1 = (c + 1) / cols;
        const x00 = (u0 - 0.5) * w0, x10 = (u1 - 0.5) * w0;
        const x01 = (u0 - 0.5) * w1, x11 = (u1 - 0.5) * w1;
        const n = [0, 0.15, -0.98];
        mb.addTriangle([x00, y0, z0], [x01, y1, z1], [x10, y0, z0], n, n, n, [u0, v0], [u0, v1], [u1, v0], 0, 8, v0, v1, v0, 1, 1, 1);
        mb.addTriangle([x10, y0, z0], [x01, y1, z1], [x11, y1, z1], n, n, n, [u1, v0], [u0, v1], [u1, v1], 0, 8, v0, v1, v1, 1, 1, 1);
      }
    }
  });

  const mesh = mb.build();
  mesh.ranges = ranges;
  return mesh;
}

/**
 * Shared Instanced Article Monolith Mesh (Pedestal + Floating Crystal Obelisk + Already-Read Halo)
 * partId in aMeta.x: 0 = Pedestal, 1 = Floating Crystal, 2 = Already-Read Golden Halo
 */
export function buildMonolithMesh() {
  const mb = new MeshBuilder();

  // Part 0: Stepped Basalt Pedestal + Glowing Rune Band
  mb.addPrism(0, -0.25, 0, 1.05, 0.85, 0.55, 8, 0, 9, 0.0, 0.92);
  mb.addPrism(0, 0.27, 0, 0.72, 0.62, 0.21, 8, 0, 9, 0.95, 1.0);

  // Part 1: Double-Terminated Faceted Floating Crystal Obelisk (centered at local origin -> lifted in VS)
  const sides = 6, rMid = 0.42, hTop = 1.05, hBot = -0.82;
  const topPt = [0, hTop, 0], botPt = [0, hBot, 0];
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const m0 = [Math.cos(a0) * rMid, 0.12, Math.sin(a0) * rMid];
    const m1 = [Math.cos(a1) * rMid, 0.12, Math.sin(a1) * rMid];
    mb.addFlatTriangle(topPt, m1, m0, 1, 9, 0.95, 1.0, [i / sides, 1], [(i + 1) / sides, 0.5], [i / sides, 0.5]);
    mb.addFlatTriangle(botPt, m0, m1, 1, 9, 0.65, 0.95, [i / sides, 0], [i / sides, 0.5], [(i + 1) / sides, 0.5]);
  }
  // 2 small flanking orbiting crystal slivers
  for (const sign of [-1, 1]) {
    const ox = sign * 0.72;
    const st = [ox, 0.42, 0], sb = [ox, -0.35, 0];
    const p0 = [ox - 0.11, 0.05, 0], p1 = [ox, 0.05, 0.11], p2 = [ox + 0.11, 0.05, 0], p3 = [ox, 0.05, -0.11];
    mb.addFlatTriangle(st, p0, p1, 1, 9, 0.85, 1);
    mb.addFlatTriangle(st, p1, p2, 1, 9, 0.85, 1);
    mb.addFlatTriangle(st, p2, p3, 1, 9, 0.85, 1);
    mb.addFlatTriangle(st, p3, p0, 1, 9, 0.85, 1);
    mb.addFlatTriangle(sb, p1, p0, 1, 9, 0.55, 0.9);
    mb.addFlatTriangle(sb, p2, p1, 1, 9, 0.55, 0.9);
    mb.addFlatTriangle(sb, p3, p2, 1, 9, 0.55, 0.9);
    mb.addFlatTriangle(sb, p0, p3, 1, 9, 0.55, 0.9);
  }

  // Part 2: Already-Read Golden Halo Ring (collapsed in VS when readState < 0.5)
  const hSegs = 16, rMaj = 0.78, rMin = 0.055;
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

/**
 * Shared Instanced Sky-Beam Mesh (6-sided hollow tapered cylinder, height 0..1 scaled in VS)
 */
export function buildSkyBeamMesh() {
  const mb = new MeshBuilder();
  const sides = 6, rBot = 0.20, rTop = 0.58;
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

export function buildContactShadowMesh() {
  const s = 0.95;
  const positions = new Float32Array([-s, 0, -s, s, 0, -s, s, 0, s, -s, 0, -s, s, 0, s, -s, 0, s]);
  const uvs = new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]);
  return { positions, uvs, vertexCount: 6 };
}

export function buildNiagaraParticles(count = 3600) {
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const isCoreSwarm = i < count * 0.30;
    seeds[i * 4 + 0] = isCoreSwarm ? 2.4 + Math.random() * 8.0 : 8.0 + Math.random() * 88.0;
    seeds[i * 4 + 1] = Math.random() * Math.PI * 2;
    seeds[i * 4 + 2] = isCoreSwarm ? 1.5 + Math.random() * 10.5 : -2.2 + Math.random() * 20.0;
    seeds[i * 4 + 3] = Math.random();
  }
  return { seeds, count };
}

function normalizeVec(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}
