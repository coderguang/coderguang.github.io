/**
 * Procedural UE5-Inspired 3D Geometry Generators
 * Material IDs:
 *  0 = Nanite Basalt Canyon Terrain
 *  1 = Floating Obsidian Armor Shards
 *  2 = Brushed Titanium Gyroscope Rings
 *  3 = Central Incandescent Server Core
 *  4 = Monumental Brutalist Monolith Pylons
 *  5 = Lumen Reflective Obsidian Mirror Pool
 *  6 = Distributed Game Server Cluster Satellite Nodes & RPC Energy Conduits
 */

function hash2(x, y) {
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
  for (let i = 0; i < 5; i++) {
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

export function sampleTerrainHeight(x, z) {
  const dist = Math.hypot(x, z);
  const warpX = fbm(x * 0.045 + 11.2, z * 0.045 - 4.7) * 5.0;
  const warpZ = fbm(x * 0.045 - 7.3, z * 0.045 + 9.1) * 5.0;

  const ridge = ridgedFbm((x + warpX) * 0.036, (z + warpZ) * 0.036);
  const detail = fbm(x * 0.16, z * 0.16) * 0.85;

  // Sunken obsidian mirror-pool basin (r < 9.5) surrounded by rising Valley of the Ancient ridges
  const basin = Math.min(1.0, Math.max(0.0, (dist - 9.2) / 22.0));
  const basinSmooth = basin * basin * (3.0 - 2.0 * basin);
  const altarLip = Math.exp(-Math.pow((dist - 9.6) * 0.55, 2)) * 0.92;
  const corridor = Math.exp(-Math.pow(x * 0.11, 2)) * Math.max(0, Math.min(1, (z - 5.0) / 14.0));

  let h = (ridge * 13.0 + detail) * (0.12 + 0.96 * basinSmooth) * (1.0 - 0.52 * corridor) + altarLip - 3.95;

  if (h > -1.2) {
    const step = 1.65;
    const t = h / step;
    const fl = Math.floor(t);
    const fr = t - fl;
    const smoothStep =
      fr < 0.25 ? (fr / 0.25) * 0.18 : fr > 0.78 ? 0.82 + ((fr - 0.78) / 0.22) * 0.18 : 0.18 + ((fr - 0.25) / 0.53) * 0.64;
    h = (fl + smoothStep) * step;
  }
  return h;
}

class MeshBuilder {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.barycentric = [];
    this.meta = [];
  }

  addTriangle(p0, p1, p2, n0, n1, n2, clusterId, materialId, em0, em1, em2, ao0 = 1, ao1 = 1, ao2 = 1) {
    this.positions.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
    this.normals.push(n0[0], n0[1], n0[2], n1[0], n1[1], n1[2], n2[0], n2[1], n2[2]);
    this.barycentric.push(1, 0, 0, 0, 1, 0, 0, 0, 1);
    this.meta.push(
      clusterId, materialId, em0, ao0,
      clusterId, materialId, em1, ao1,
      clusterId, materialId, em2, ao2
    );
  }

  addFlatTriangle(p0, p1, p2, clusterId, materialId, emissive = 0, ao = 1) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    const n = [nx / len, ny / len, nz / len];
    this.addTriangle(p0, p1, p2, n, n, n, clusterId, materialId, emissive, emissive, emissive, ao, ao, ao);
  }

  build() {
    return {
      positions: new Float32Array(this.positions),
      normals: new Float32Array(this.normals),
      barycentric: new Float32Array(this.barycentric),
      meta: new Float32Array(this.meta),
      vertexCount: this.positions.length / 3,
      triangleCount: this.positions.length / 9,
    };
  }
}

export function buildCanyonWorld(gridRes = 112, size = 128) {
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
      const altarGlow = Math.exp(-Math.pow((r - 9.6) * 1.15, 2)) * 0.95;
      const radialAngle = Math.atan2(z, x);
      const busLines =
        Math.pow(Math.max(0, Math.cos(radialAngle * 6.0)), 22.0) *
        Math.exp(-Math.abs(h + 2.4) * 0.78) *
        (r > 8.5 && r < 38.0 ? 0.85 : 0.0);
      emissives[idx(ix, iz)] = Math.min(1.0, altarGlow + busLines);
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
      aos[idx(ix, iz)] = Math.max(0.28, Math.min(1.0, 0.72 + Math.max(-1, Math.min(1, (hC - avg) * 1.4)) * 0.32));
    }
  }

  const clusterCell = 6;
  for (let iz = 0; iz < gridRes; iz++) {
    const z0 = -half + iz * step, z1 = z0 + step;
    for (let ix = 0; ix < gridRes; ix++) {
      const x0 = -half + ix * step, x1 = x0 + step;
      const i00 = idx(ix, iz), i10 = idx(ix + 1, iz), i01 = idx(ix, iz + 1), i11 = idx(ix + 1, iz + 1);
      const p00 = [x0, heights[i00], z0], p10 = [x1, heights[i10], z0];
      const p01 = [x0, heights[i01], z1], p11 = [x1, heights[i11], z1];
      const cid = ((Math.floor(ix / clusterCell) * 73 + Math.floor(iz / clusterCell) * 199) % 997);

      mb.addTriangle(p00, p01, p10, normals[i00], normals[i01], normals[i10], cid + 0.1, 0, emissives[i00], emissives[i01], emissives[i10], aos[i00], aos[i01], aos[i10]);
      mb.addTriangle(p10, p01, p11, normals[i10], normals[i01], normals[i11], cid + 0.6, 0, emissives[i10], emissives[i01], emissives[i11], aos[i10], aos[i01], aos[i11]);
    }
  }

  // 14 Monumental Brutalist Monolith Pylons framing the canyon
  for (let k = 0; k < 14; k++) {
    const angle = (k / 14) * Math.PI * 2 + 0.24;
    if (Math.abs(Math.sin(angle) - 1.0) < 0.18 && Math.abs(Math.cos(angle)) < 0.45) continue;
    const radius = 16.2 + (k % 3) * 7.4 + hash2(k, 3.1) * 4.2;
    const px = Math.cos(angle) * radius, pz = Math.sin(angle) * radius;
    const baseY = sampleTerrainHeight(px, pz) - 1.8;
    const h = 8.8 + hash2(k, 8.7) * 11.2;
    const w = 1.15 + hash2(k, 2.2) * 0.85;
    addMonolithPylon(mb, px, baseY, pz, w, h, angle + Math.PI * 0.5, (hash2(k, 5.5) - 0.5) * 0.18, 1200 + k * 17);
  }

  // Lumen Reflective Obsidian Mirror Pool filling the sunken central altar (materialId = 5)
  const poolY = -2.85;
  const poolR = 10.6;
  const poolRings = 10;
  const poolSegs = 48;
  const upN = [0, 1, 0];
  for (let ri = 0; ri < poolRings; ri++) {
    const r0 = (ri / poolRings) * poolR;
    const r1 = ((ri + 1) / poolRings) * poolR;
    for (let si = 0; si < poolSegs; si++) {
      const a0 = (si / poolSegs) * Math.PI * 2;
      const a1 = ((si + 1) / poolSegs) * Math.PI * 2;
      const p00 = [Math.cos(a0) * r0, poolY, Math.sin(a0) * r0];
      const p10 = [Math.cos(a0) * r1, poolY, Math.sin(a0) * r1];
      const p11 = [Math.cos(a1) * r1, poolY, Math.sin(a1) * r1];
      const p01 = [Math.cos(a1) * r0, poolY, Math.sin(a1) * r0];
      const cid = 2400 + ri * 11 + Math.floor(si / 4);
      if (ri > 0) {
        mb.addTriangle(p00, p11, p10, upN, upN, upN, cid, 5, 0, 0, 0, 1, 1, 1);
        mb.addTriangle(p00, p01, p11, upN, upN, upN, cid + 0.5, 5, 0, 0, 0, 1, 1, 1);
      } else {
        mb.addTriangle(p00, p11, p10, upN, upN, upN, cid, 5, 0, 0, 0, 1, 1, 1);
      }
    }
  }

  return mb.build();
}

function addMonolithPylon(mb, cx, by, cz, w, h, yaw, tilt, clusterBase) {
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

  const addQuad = (a, b, c, d, cid, em = 0) => {
    mb.addFlatTriangle(a, b, c, cid, 4, em, 0.92);
    mb.addFlatTriangle(a, c, d, cid + 1, 4, em, 0.92);
  };
  addQuad(b0, b1, t1, t0, clusterBase + 1, 0);
  addQuad(b1, b2, t2, t1, clusterBase + 3, 0);
  addQuad(b2, b3, t3, t2, clusterBase + 5, 0);
  addQuad(b3, b0, t0, t3, clusterBase + 7, 0);
  addQuad(t0, t1, t2, t3, clusterBase + 9, 0.18);

  const sw = w * 0.12;
  addQuad(
    xform(-sw, h * 0.16, -w * 0.68),
    xform(sw, h * 0.16, -w * 0.68),
    xform(sw * topScale, h * 0.94, -w * 0.68 * topScale),
    xform(-sw * topScale, h * 0.94, -w * 0.68 * topScale),
    clusterBase + 11,
    1.0
  );
}

export function buildServerCore(radius = 1.92, subdivisions = 3) {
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
  faces.forEach(([ia, ib, ic], fIdx) => {
    const a = verts[ia], b = verts[ib], c = verts[ic];
    mb.addTriangle(
      [a[0] * radius, a[1] * radius, a[2] * radius],
      [b[0] * radius, b[1] * radius, b[2] * radius],
      [c[0] * radius, c[1] * radius, c[2] * radius],
      a, b, c, 3000 + Math.floor(fIdx / 4), 3, 1, 1, 1, 1, 1, 1
    );
  });
  return mb.build();
}

export function buildGyroRing(majorR = 4.2, minorR = 0.14, majorSegs = 72, minorSegs = 6, clusterOffset = 4000) {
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
    const cid = clusterOffset + Math.floor(i / 3);
    for (let j = 0; j < minorSegs; j++) {
      const em = isBeacon && (j === 0 || j === 3) ? 1.0 : 0.0;
      mb.addFlatTriangle(pts[i][j], pts[i + 1][j], pts[i + 1][j + 1], cid, 2, em, 0.95);
      mb.addFlatTriangle(pts[i][j], pts[i + 1][j + 1], pts[i][j + 1], cid, 2, em, 0.95);
    }
  }
  return mb.build();
}

export function buildOrbitalShards(count = 16, orbitR = 3.15) {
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
    const cid = 5000 + i * 7;
    const emInner = i % 3 === 0 ? 0.85 : 0.15;

    mb.addFlatTriangle(top, m0, m1, cid + 1, 1, 0, 0.95);
    mb.addFlatTriangle(top, m1, m2, cid + 2, 1, 0, 0.95);
    mb.addFlatTriangle(top, m2, m3, cid + 3, 1, emInner, 0.95);
    mb.addFlatTriangle(top, m3, m0, cid + 4, 1, emInner, 0.95);
    mb.addFlatTriangle(bot, m1, m0, cid + 5, 1, 0, 0.85);
    mb.addFlatTriangle(bot, m2, m1, cid + 6, 1, 0, 0.85);
    mb.addFlatTriangle(bot, m3, m2, cid + 7, 1, emInner, 0.85);
    mb.addFlatTriangle(bot, m0, m3, cid + 8, 1, emInner, 0.85);
  }
  return mb.build();
}

/**
 * 5 Distributed Game Server Cluster Nodes (Gate, World, Battle, Raft, DB) + Curved 3D RPC Energy Conduits
 * Material ID 6: emissiveMask encodes parametric t (0..1) along conduit for animated packet pulses!
 */
export function buildClusterSatellites(nodeCount = 5) {
  const mb = new MeshBuilder();
  for (let k = 0; k < nodeCount; k++) {
    const ang = (k / nodeCount) * Math.PI * 2 + 0.4;
    const r = 7.4 + (k % 2) * 1.45;
    const y = (k % 2 === 0 ? 1.25 : -1.05);
    const cx = Math.cos(ang) * r, cz = Math.sin(ang) * r;
    const cid = 6000 + k * 23;

    // Octahedral Server Satellite Node
    const s = 0.56;
    const top = [cx, y + s * 1.35, cz], bot = [cx, y - s * 1.35, cz];
    const p0 = [cx + s, y, cz], p1 = [cx, y, cz + s], p2 = [cx - s, y, cz], p3 = [cx, y, cz - s];
    mb.addFlatTriangle(top, p0, p1, cid + 1, 1, 0.75, 1);
    mb.addFlatTriangle(top, p1, p2, cid + 2, 1, 0.75, 1);
    mb.addFlatTriangle(top, p2, p3, cid + 3, 1, 0.75, 1);
    mb.addFlatTriangle(top, p3, p0, cid + 4, 1, 0.75, 1);
    mb.addFlatTriangle(bot, p1, p0, cid + 5, 1, 0.45, 0.9);
    mb.addFlatTriangle(bot, p2, p1, cid + 6, 1, 0.45, 0.9);
    mb.addFlatTriangle(bot, p3, p2, cid + 7, 1, 0.45, 0.9);
    mb.addFlatTriangle(bot, p0, p3, cid + 8, 1, 0.45, 0.9);

    // Curved 3D RPC Energy Conduit Ribbon from Core (0,0,0) to Satellite (cx, y, cz)
    const segs = 18;
    const perpX = -Math.sin(ang) * 0.045;
    const perpZ = Math.cos(ang) * 0.045;
    const arcLift = (k % 2 === 0 ? 1.4 : -1.1);

    for (let sIdx = 0; sIdx < segs; sIdx++) {
      const t0 = sIdx / segs, t1 = (sIdx + 1) / segs;
      const pt = (t) => [
        cx * t,
        y * t + Math.sin(t * Math.PI) * arcLift,
        cz * t,
      ];
      const a = pt(t0), b = pt(t1);
      const aL = [a[0] - perpX, a[1], a[2] - perpZ];
      const aR = [a[0] + perpX, a[1], a[2] + perpZ];
      const bL = [b[0] - perpX, b[1], b[2] - perpZ];
      const bR = [b[0] + perpX, b[1], b[2] + perpZ];
      const n = [0, 1, 0];
      mb.addTriangle(aL, bL, bR, n, n, n, cid + 10 + sIdx, 6, t0, t1, t1, 1, 1, 1);
      mb.addTriangle(aL, bR, aR, n, n, n, cid + 10 + sIdx, 6, t0, t1, t0, 1, 1, 1);
      // Double-sided so visible from below too
      mb.addTriangle(aL, bR, bL, n, n, n, cid + 10 + sIdx, 6, t0, t1, t1, 1, 1, 1);
      mb.addTriangle(aL, aR, bR, n, n, n, cid + 10 + sIdx, 6, t0, t1, t0, 1, 1, 1);
    }
  }
  return mb.build();
}

export function buildNiagaraParticles(count = 3600) {
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const isCoreSwarm = i < count * 0.35;
    seeds[i * 4 + 0] = isCoreSwarm ? 2.4 + Math.random() * 6.8 : 4.0 + Math.random() * 44.0;
    seeds[i * 4 + 1] = Math.random() * Math.PI * 2;
    seeds[i * 4 + 2] = isCoreSwarm ? 1.5 + Math.random() * 10.5 : -2.8 + Math.random() * 18.0;
    seeds[i * 4 + 3] = Math.random();
  }
  return { seeds, count };
}

function normalizeVec(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}
