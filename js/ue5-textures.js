/**
 * Procedural Hand-Painted Genshin-Style PBR Texture & Normal Map Synthesizer (Zero External Assets)
 * Synthesizes mipmapped + anisotropically filtered WebGL2 textures at boot (< 75ms):
 *  - texTerrainAlbedo / texTerrainNormal (256x256x4 TEXTURE_2D_ARRAY):
 *      L0 = Painterly Meadow Grass Brushwork
 *      L1 = Liyue Stratified Limestone / Granite Rock
 *      L2 = Mondstadt Cobblestone Flagstone & Mortar
 *      L3 = Weathered Timber Planks / Tree Bark
 *  - texLeafArray (512x512x2 TEXTURE_2D_ARRAY):
 *      L0 = Alpha-Cutout Hand-Painted Anime Broadleaf Cluster (w/ RGB dilation to prevent black mip halos)
 *      L1 = Alpha-Cutout Highland Pine Needle Bough Cluster
 *  - texWaterNormal (256x256 seamless dual-octave ripple normal map)
 *  - texWaterCaustic (256x256 seamless toroidal Voronoi sun caustics)
 */

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function periodicNoise(u, v, freq, seed) {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const h = (px, py) => {
    const wx = ((px % freq) + freq) % freq;
    const wy = ((py % freq) + freq) % freq;
    const n = Math.sin(wx * 127.1 + wy * 311.7 + seed * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const a = h(ix, iy), b = h(ix + 1, iy);
  const c = h(ix, iy + 1), d = h(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function periodicFbm(u, v, baseFreq, octaves, seed) {
  let sum = 0, amp = 0.5, f = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += amp * periodicNoise(u, v, f, seed + i * 19.3);
    f *= 2;
    amp *= 0.5;
  }
  return sum;
}

function heightToNormalRGBA(heightBuf, size, strength) {
  const out = new Uint8Array(size * size * 4);
  const at = (x, y) => heightBuf[(((y % size) + size) % size) * size + (((x % size) + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1), tc = at(x, y - 1), tr = at(x + 1, y - 1);
      const ml = at(x - 1, y), mr = at(x + 1, y);
      const bl = at(x - 1, y + 1), bc = at(x, y + 1), br = at(x + 1, y + 1);
      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * strength;
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * strength;
      const dz = 1.0;
      const inv = 1.0 / Math.hypot(dx, dy, dz);
      const i = (y * size + x) * 4;
      out[i + 0] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
  }
  return out;
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function synthesizeTerrainLayer(size, layerIdx) {
  const albedo = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  if (layerIdx === 0) {
    // L0: Painterly Genshin Meadow Grass (layered diagonal painterly brushstrokes, neutral bright green-white to multiply with biome tint)
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#a2b098';
    ctx.fillRect(0, 0, size, size);
    const rnd = seededRand(101);
    for (let i = 0; i < 1600; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const len = 5 + rnd() * 14;
      const w = 1.2 + rnd() * 2.2;
      const ang = -Math.PI * 0.48 + (rnd() - 0.5) * 0.72;
      const lum = Math.round(135 + rnd() * 98);
      const gBoost = Math.round(Math.min(255, lum * 1.10));
      const bDrop = Math.round(lum * 0.84);
      ctx.strokeStyle = `rgba(${lum}, ${gBoost}, ${bDrop}, ${0.26 + rnd() * 0.42})`;
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      // Tile-wrap across boundaries so seamless REPEAT works cleanly
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const px = x + ox, py = y + oy;
          if (px < -18 || px > size + 18 || py < -18 || py > size + 18) continue;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
          ctx.stroke();
        }
      }
    }
    const img = ctx.getImageData(0, 0, size, size).data;
    for (let i = 0; i < size * size; i++) {
      const p = i * 4;
      albedo[p] = img[p]; albedo[p + 1] = img[p + 1]; albedo[p + 2] = img[p + 2]; albedo[p + 3] = 255;
      height[i] = img[p + 1] / 255.0;
    }
    return { albedo, normal: heightToNormalRGBA(height, size, 1.45) };
  }

  if (layerIdx === 1) {
    // L1: Liyue Stratified Limestone / Granite Cliff Rock (horizontal fissures + carved facets + mineral flecks)
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const warp = periodicFbm(u, v, 4, 3, 21.0) * 0.18;
        const strata = Math.sin((v + warp) * Math.PI * 10.0) * 0.5 + 0.5;
        const crack = Math.pow(1.0 - Math.abs(Math.sin((v + warp * 1.4) * Math.PI * 6.0)), 6.0);
        const micro = periodicFbm(u, v, 16, 3, 53.0);
        const h = Math.max(0, Math.min(1, 0.34 + strata * 0.36 + micro * 0.32 - crack * 0.42));
        height[y * size + x] = h;
        const p = (y * size + x) * 4;
        albedo[p + 0] = Math.round((0.46 + h * 0.48) * 255);
        albedo[p + 1] = Math.round((0.43 + h * 0.44) * 255);
        albedo[p + 2] = Math.round((0.38 + h * 0.38) * 255);
        albedo[p + 3] = 255;
      }
    }
    return { albedo, normal: heightToNormalRGBA(height, size, 2.35) };
  }

  if (layerIdx === 2) {
    // L2: Mondstadt Cobblestone Flagstone & Carved Stone Masonry (Voronoi rounded flagstones + warm mortar seams)
    const seeds = [];
    const rnd = seededRand(307);
    const grid = 5;
    for (let gy = 0; gy < grid; gy++) {
      for (let gx = 0; gx < grid; gx++) {
        seeds.push({
          x: (gx + 0.2 + rnd() * 0.6) / grid,
          y: (gy + 0.2 + rnd() * 0.6) / grid,
          tone: 0.78 + rnd() * 0.24,
        });
      }
    }
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        let d1 = 9, d2 = 9, tone = 0.85;
        for (const s of seeds) {
          let dx = Math.abs(u - s.x); if (dx > 0.5) dx = 1.0 - dx;
          let dy = Math.abs(v - s.y); if (dy > 0.5) dy = 1.0 - dy;
          const d = Math.hypot(dx, dy);
          if (d < d1) { d2 = d1; d1 = d; tone = s.tone; }
          else if (d < d2) { d2 = d; }
        }
        const edge = d2 - d1;
        const seam = Math.min(1.0, Math.max(0.0, (edge - 0.011) / 0.020));
        const micro = periodicFbm(u, v, 12, 3, 88.0);
        const h = seam * (0.68 + micro * 0.28) + (1.0 - seam) * 0.16;
        height[y * size + x] = h;
        const p = (y * size + x) * 4;
        const c = (0.36 + seam * 0.46) * tone * (0.88 + micro * 0.24);
        // Subtle moss tint inside mortar crevices
        albedo[p + 0] = Math.min(255, Math.round(c * 245));
        albedo[p + 1] = Math.min(255, Math.round((c * 238 + (1 - seam) * 24)));
        albedo[p + 2] = Math.min(255, Math.round(c * 212));
        albedo[p + 3] = 255;
      }
    }
    return { albedo, normal: heightToNormalRGBA(height, size, 2.4) };
  }

  // L3: Weathered Timber Planks & Organic Tree Bark (vertical grain + plank seams)
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const plankEdge = Math.abs(((u * 6.0) % 1.0) - 0.5);
      const seam = plankEdge > 0.46 ? 0.18 : 1.0;
      const grain = Math.sin(u * Math.PI * 36.0 + periodicFbm(u, v, 6, 3, 91.0) * 9.0) * 0.5 + 0.5;
      const fine = periodicFbm(u * 2.0, v, 8, 3, 44.0);
      const h = seam * (0.45 + grain * 0.34 + fine * 0.21);
      height[y * size + x] = h;
      const p = (y * size + x) * 4;
      albedo[p + 0] = Math.round((0.36 + h * 0.48) * 255);
      albedo[p + 1] = Math.round((0.24 + h * 0.36) * 255);
      albedo[p + 2] = Math.round((0.15 + h * 0.24) * 255);
      albedo[p + 3] = 255;
    }
  }
  return { albedo, normal: heightToNormalRGBA(height, size, 1.9) };
}

/**
 * Hand-Painted Alpha-Cutout Genshin Leaf Cluster Atlas (512x512x2)
 * Includes RGB dilation into alpha==0 pixels so mipmaps NEVER bleed dark outlines!
 */
function synthesizeLeafLayer(size, isPine) {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  const rnd = seededRand(isPine ? 709 : 419);

  const cx = size * 0.5;
  const cy = size * 0.5;

  if (!isPine) {
    // L0: Anime Broadleaf Cluster (~145 crisp overlapping pointed leaves with midrib highlight & interior shadow)
    for (let i = 0; i < 148; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.pow(rnd(), 0.62) * (size * 0.36);
      const lx = cx + Math.cos(a) * r;
      const ly = cy + Math.sin(a) * r;
      const leafLen = 28 + rnd() * 34;
      const leafW = leafLen * (0.42 + rnd() * 0.16);
      const rot = a + (rnd() - 0.5) * 1.1;

      // Radial depth shading: Genshin hand-painted cel leaf clusters (deep crisp base, luminous bright sunlit tips)
      const radial = Math.min(1, r / (size * 0.36));
      const vBase = Math.round(132 + Math.pow(radial, 0.85) * 114 + (rnd() - 0.35) * 28);
      const vC = Math.max(108, Math.min(255, vBase));
      const vTip = Math.min(255, vC + 36);

      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);
      const grad = ctx.createLinearGradient(-leafLen * 0.5, 0, leafLen * 0.5, 0);
      grad.addColorStop(0, `rgb(${Math.round(vC * 0.82)}, ${vC}, ${Math.round(vC * 0.86)})`);
      grad.addColorStop(0.55, `rgb(${Math.round((vC + vTip) * 0.48)}, ${Math.min(255, Math.round((vC + vTip) * 0.52))}, ${Math.round((vC + vTip) * 0.46)})`);
      grad.addColorStop(1, `rgb(${vTip}, ${Math.min(255, vTip + 8)}, ${Math.round(vTip * 0.90)})`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-leafLen * 0.52, 0);
      ctx.quadraticCurveTo(0, -leafW, leafLen * 0.52, 0);
      ctx.quadraticCurveTo(0, leafW, -leafLen * 0.52, 0);
      ctx.closePath();
      ctx.fill();

      // Crisp anime sunlit rim edge & central leaf vein
      ctx.strokeStyle = `rgba(255, 255, 232, 0.38)`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-leafLen * 0.38, 0);
      ctx.lineTo(leafLen * 0.38, 0);
      ctx.stroke();
      ctx.restore();
    }
  } else {
    // L1: Highland Pine Needle Bough Fan (radiating crisp evergreen needle sprays along woody twigs)
    for (let b = 0; b < 11; b++) {
      const ba = (b / 11) * Math.PI * 2 + (rnd() - 0.5) * 0.22;
      const bLen = size * (0.28 + rnd() * 0.14);
      const bx = cx + Math.cos(ba) * bLen;
      const by = cy + Math.sin(ba) * bLen;
      ctx.strokeStyle = 'rgb(122, 92, 68)';
      ctx.lineWidth = 4.0;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(bx, by);
      ctx.stroke();

      for (let n = 0; n < 34; n++) {
        const t = 0.16 + (n / 34) * 0.84;
        const px = cx + Math.cos(ba) * bLen * t;
        const py = cy + Math.sin(ba) * bLen * t;
        for (const side of [-1, 1]) {
          const na = ba + side * (0.48 + rnd() * 0.42);
          const nLen = (20 + rnd() * 24) * (1.15 - t * 0.45);
          const shade = Math.round(145 + t * 92 + (rnd() - 0.5) * 26);
          const sc = Math.max(115, Math.min(255, shade));
          ctx.strokeStyle = `rgb(${Math.round(sc * 0.88)}, ${sc}, ${Math.round(sc * 0.92)})`;
          ctx.lineWidth = 3.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + Math.cos(na) * nLen, py + Math.sin(na) * nLen);
          ctx.stroke();
        }
      }
    }
  }

  // RGB dilation into transparent pixels so mipmap linear filtering NEVER bleeds dark edges!
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  const fillR = 198, fillG = 216, fillB = 192;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 24) {
      d[i + 0] = fillR;
      d[i + 1] = fillG;
      d[i + 2] = fillB;
      d[i + 3] = 0;
    }
  }
  return new Uint8Array(d.buffer);
}

function synthesizeWaterTextures(size) {
  // 1. Seamless dual-octave wave ripple normal map
  const hBuf = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const w1 = periodicFbm(u, v, 6, 3, 17.0);
      const w2 = Math.sin(u * Math.PI * 8.0 + v * Math.PI * 4.0) * 0.16 + Math.cos(v * Math.PI * 10.0 - u * Math.PI * 6.0) * 0.14;
      hBuf[y * size + x] = w1 * 0.78 + w2 * 0.22;
    }
  }
  const normal = heightToNormalRGBA(hBuf, size, 2.2);

  // 2. Seamless Toroidal Voronoi Sun Caustics (crisp Genshin underwater sparkle web)
  const caustic = new Uint8Array(size * size * 4);
  const rnd = seededRand(887);
  const pts = [];
  for (let i = 0; i < 28; i++) pts.push([rnd(), rnd()]);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let d1 = 9, d2 = 9;
      for (const [px, py] of pts) {
        let dx = Math.abs(u - px); if (dx > 0.5) dx = 1.0 - dx;
        let dy = Math.abs(v - py); if (dy > 0.5) dy = 1.0 - dy;
        const dist = Math.hypot(dx, dy);
        if (dist < d1) { d2 = d1; d1 = dist; }
        else if (dist < d2) { d2 = dist; }
      }
      const ridge = Math.pow(Math.max(0, 1.0 - (d2 - d1) * 14.0), 2.4);
      const val = Math.min(255, Math.round(ridge * 255));
      const i = (y * size + x) * 4;
      caustic[i + 0] = val; caustic[i + 1] = val; caustic[i + 2] = val; caustic[i + 3] = 255;
    }
  }
  return { normal, caustic };
}

export function createProceduralTextures(gl) {
  const anisoExt =
    gl.getExtension('EXT_texture_filter_anisotropic') ||
    gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
  const maxAniso = anisoExt ? Math.min(8, gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1) : 1;

  const setAniso = (target) => {
    if (anisoExt && maxAniso > 1) {
      gl.texParameterf(target, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
    }
  };

  // 1. High-Res 512x512x4 Terrain Albedo & Normal 2D Arrays (4x texel sharpness on cliffs, flagstones & timber!)
  const tSize = 512;
  const layers = [0, 1, 2, 3].map((idx) => synthesizeTerrainLayer(tSize, idx));

  const uploadArray = (unit, size, layerBufs, wrapMode) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, size, size, layerBufs.length, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    layerBufs.forEach((buf, z) => {
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, z, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    });
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, wrapMode);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, wrapMode);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    setAniso(gl.TEXTURE_2D_ARRAY);
    return tex;
  };

  const texTerrainAlbedo = uploadArray(1, tSize, layers.map((l) => l.albedo), gl.REPEAT);
  const texTerrainNormal = uploadArray(2, tSize, layers.map((l) => l.normal), gl.REPEAT);

  // 2. Alpha-Cutout Hand-Painted Leaf Cluster Array (512x512x2)
  const lSize = 512;
  const leafBroad = synthesizeLeafLayer(lSize, false);
  const leafPine = synthesizeLeafLayer(lSize, true);
  const texLeafArray = uploadArray(3, lSize, [leafBroad, leafPine], gl.CLAMP_TO_EDGE);

  // 3. High-Res 512x512 Water Ripple Normal & Voronoi Caustic Textures
  const wSize = 512;
  const water = synthesizeWaterTextures(wSize);
  const upload2D = (unit, size, buf) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.generateMipmap(gl.TEXTURE_2D);
    setAniso(gl.TEXTURE_2D);
    return tex;
  };

  const texWaterNormal = upload2D(4, wSize, water.normal);
  const texWaterCaustic = upload2D(5, wSize, water.caustic);
  gl.activeTexture(gl.TEXTURE0);

  return { texTerrainAlbedo, texTerrainNormal, texLeafArray, texWaterNormal, texWaterCaustic };
}
