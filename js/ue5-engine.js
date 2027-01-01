/**
 * UE5 x Genshin Impact Real-Time WebGL2 Open-World Renderer
 * - Sunlit Teyvat Time-of-Day Engine (Dawn / Noon [Default] / Golden Hour / Starlight)
 * - 260m x 260m Multi-Biome Terrain + Starfell Emerald Lake + Northern Waterfall + 3 Bridges + Pavilion + Windmill
 * - 240 GPU-Instanced Multi-Species Trees + 72 Mossy Boulders/Karst Pillars + 8,400 Wind-Swaying Grass & Wildflowers
 * - 72 GPU-Instanced Article Monoliths & Sky-Beams + Articulated Playable RPG Character
 * - Daylight-Calibrated HDR ACES Filmic Bloom Pipeline
 */

import {
  mat4Create, mat4Perspective, mat4LookAt, mat4Multiply, mat4Invert,
  mat4TRS, mat4FromTranslation, mat4RotateY, mat4RotateX, mat4RotateZ,
  vec3Lerp, clamp,
} from './ue5-math.js';

import {
  SKY_FRAG, FULLSCREEN_VERT, SCENE_VERT, BOULDER_VERT, SCENE_FRAG,
  WATER_VERT, WATER_FRAG, TREE_VERT, TREE_FRAG, GRASS_VERT, GRASS_FRAG,
  MONOLITH_VERT, MONOLITH_FRAG, BEAM_VERT, BEAM_FRAG,
  SHADOW_VERT, SHADOW_FRAG, TRAIL_VERT, TRAIL_FRAG,
  NIAGARA_VERT, NIAGARA_FRAG, BRIGHTPASS_FRAG, BLUR_FRAG, COMPOSITE_FRAG,
} from './ue5-shaders.js';

import {
  WATER_Y,
  buildCanyonWorld, buildWaterMesh, buildWorldLandmarksMesh,
  buildBroadleafTreeMesh, buildPineTreeMesh, buildTreeInstances,
  buildBoulderMesh, buildBoulderInstances,
  buildGrassMesh, buildGrassInstances,
  buildServerCore, buildGyroRing, buildOrbitalShards, buildClusterSatellites,
  buildCharacterRig, buildMonolithMesh, buildSkyBeamMesh, buildContactShadowMesh,
  buildNiagaraParticles,
} from './ue5-geometry.js';

export const QUALITY_PRESETS = {
  epic: { maxDpr: 2.0, bloomScale: 0.50, particleRatio: 1.0, grassRatio: 1.0, grassFade: [52.0, 82.0], treeRatio: 1.0 },
  high: { maxDpr: 1.5, bloomScale: 0.45, particleRatio: 0.78, grassRatio: 0.82, grassFade: [46.0, 74.0], treeRatio: 1.0 },
  balanced: { maxDpr: 1.0, bloomScale: 0.35, particleRatio: 0.50, grassRatio: 0.48, grassFade: [36.0, 58.0], treeRatio: 0.72 },
};

export const TOD_PRESETS = {
  dawn: {
    label: '晨曦',
    sunElevation: 0.24,
    sunAzimuth: 1.12,
    exposure: 1.08,
    bloomIntensity: 0.80,
    nightFactor: 0.0,
    skyZenith: [0.14, 0.40, 0.82],
    skyMid: [0.42, 0.64, 0.90],
    skyHorizon: [0.94, 0.78, 0.68],
    sunColor: [2.75, 2.05, 1.48],
    ambientSky: [0.34, 0.46, 0.68],
    ambientGround: [0.24, 0.28, 0.18],
    fogColor: [0.84, 0.75, 0.70],
  },
  noon: {
    label: '晴昼',
    sunElevation: 0.76,
    sunAzimuth: 0.62,
    exposure: 1.02,
    bloomIntensity: 0.45,
    nightFactor: 0.0,
    skyZenith: [0.04, 0.28, 0.82],
    skyMid: [0.16, 0.54, 0.94],
    skyHorizon: [0.56, 0.82, 0.97],
    sunColor: [2.85, 2.55, 2.02],
    ambientSky: [0.24, 0.46, 0.78],
    ambientGround: [0.18, 0.28, 0.14],
    fogColor: [0.46, 0.74, 0.94],
  },
  golden: {
    label: '落日',
    sunElevation: 0.14,
    sunAzimuth: -1.08,
    exposure: 1.18,
    bloomIntensity: 0.96,
    nightFactor: 0.16,
    skyZenith: [0.09, 0.18, 0.46],
    skyMid: [0.44, 0.34, 0.52],
    skyHorizon: [1.02, 0.54, 0.28],
    sunColor: [3.15, 1.42, 0.56],
    ambientSky: [0.38, 0.30, 0.46],
    ambientGround: [0.24, 0.18, 0.12],
    fogColor: [0.88, 0.52, 0.34],
  },
  starlight: {
    label: '星夜',
    sunElevation: 0.52,
    sunAzimuth: 0.68,
    exposure: 1.06,
    bloomIntensity: 1.15,
    nightFactor: 1.0,
    skyZenith: [0.012, 0.025, 0.068],
    skyMid: [0.036, 0.080, 0.160],
    skyHorizon: [0.090, 0.155, 0.260],
    sunColor: [0.46, 0.68, 1.18],
    ambientSky: [0.10, 0.18, 0.34],
    ambientGround: [0.06, 0.10, 0.12],
    fogColor: [0.075, 0.130, 0.220],
  },
};

// Scenic webpage camera keyframes orbiting Starfell Lake, Blossom Island, Stone Bridge & Mountains
const CAMERA_KEYFRAMES = [
  { pos: [18.0, 12.0, 46.0], target: [-2.0, 3.8, -2.0], fov: 48 },  // 01 Hero: Clear lake, bridge, blossom island & sky vista
  { pos: [42.0, 14.0, 26.0], target: [2.0, 3.8, -6.0], fov: 46 },  // 02 About: Qinglan Meadow & Windmill overlook
  { pos: [-44.0, 16.0, 24.0], target: [0.0, 3.5, -10.0], fov: 48 },// 03 Projects: Lakeside Cove & Bridges vista
  { pos: [26.0, 22.0, -48.0], target: [0.0, 2.5, 4.0], fov: 50 },  // 04 Articles: Highland Pine & Waterfall panoramic
  { pos: [-16.0, 11.5, 44.0], target: [0.0, 4.6, 0.0], fov: 46 },  // 05 Contact: Golden Lakefront framing
];

const CORE_POS = [0.0, 4.6, 0.0];

export class UE5Engine {
  constructor(canvas, onTelemetry) {
    this.canvas = canvas;
    this.onTelemetry = onTelemetry;
    this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: true, powerPreference: 'high-performance' });
    if (!this.gl) throw new Error('WebGL2 unavailable');

    this.gl.getExtension('EXT_color_buffer_float');
    this.gl.getExtension('OES_texture_float_linear');

    // Default to bright sunlit Genshin afternoon ("晴昼")
    this.todKey = 'noon';
    const d = TOD_PRESETS.noon;
    this.quality = window.innerWidth < 820 ? 'balanced' : 'high';
    this.exposure = d.exposure;
    this.bloomIntensity = d.bloomIntensity;
    this.sunElevation = d.sunElevation;
    this.sunAzimuth = d.sunAzimuth;
    this.nightFactor = d.nightFactor;
    this.palette = {
      skyZenith: [...d.skyZenith],
      skyMid: [...d.skyMid],
      skyHorizon: [...d.skyHorizon],
      sunColor: [...d.sunColor],
      ambientSky: [...d.ambientSky],
      ambientGround: [...d.ambientGround],
      fogColor: [...d.fogColor],
    };
    this.readerDim = 0.0;
    this.scrollProgress = 0.0;
    this.scrollSmooth = 0.0;
    this.mouseTarget = [0, 0];
    this.mouseSmooth = [0, 0];

    this.rpg = null;
    this.rpgHud = null;
    this.running = false;
    this.startTime = performance.now();
    this.lastFrame = this.startTime;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.fpsValue = 60;
    this.frameMs = 16.6;
    this.totalTriangles = 0;

    this.viewProj = mat4Create();
    this.invViewProj = mat4Create();
    this.proj = mat4Create();
    this.view = mat4Create();
    this.cameraPos = [14.0, 12.5, 48.0];
    this.currentFov = 48;

    this._initPrograms();
    this._initGeometry();
    this._initTargets();
    this._bindEvents();
  }

  setTimeOfDay(key) {
    const p = TOD_PRESETS[key];
    if (!p) return null;
    this.todKey = key;
    this.sunElevation = p.sunElevation;
    this.sunAzimuth = p.sunAzimuth;
    this.exposure = p.exposure;
    this.bloomIntensity = p.bloomIntensity;
    this.nightFactor = p.nightFactor;
    this.palette = {
      skyZenith: [...p.skyZenith],
      skyMid: [...p.skyMid],
      skyHorizon: [...p.skyHorizon],
      sunColor: [...p.sunColor],
      ambientSky: [...p.ambientSky],
      ambientGround: [...p.ambientGround],
      fogColor: [...p.fogColor],
    };
    return p;
  }

  attachRpg(rpg, rpgHud) {
    this.rpg = rpg;
    this.rpgHud = rpgHud;
    this.rpg?.setWorldData({
      colliders: this.worldColliders,
      treeMapPoints: this.treeMapPoints,
    });
    this.rpgHud?.setTreeMapPoints?.(this.treeMapPoints);
  }

  _compileShader(type, source) {
    const gl = this.gl;
    const sh = gl.createShader(type);
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error(`Shader compile error: ${info}`);
    }
    return sh;
  }

  _createProgram(vsSrc, fsSrc) {
    const gl = this.gl;
    const p = gl.createProgram();
    const vs = this._compileShader(gl.VERTEX_SHADER, vsSrc);
    const fs = this._compileShader(gl.FRAGMENT_SHADER, fsSrc);
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(`Program link error: ${gl.getProgramInfoLog(p)}`);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    const uniforms = {};
    const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(p, i);
      uniforms[info.name] = gl.getUniformLocation(p, info.name);
    }
    return { program: p, u: uniforms };
  }

  _initPrograms() {
    this.progSky = this._createProgram(FULLSCREEN_VERT, SKY_FRAG);
    this.progScene = this._createProgram(SCENE_VERT, SCENE_FRAG);
    this.progBoulder = this._createProgram(BOULDER_VERT, SCENE_FRAG);
    this.progWater = this._createProgram(WATER_VERT, WATER_FRAG);
    this.progTree = this._createProgram(TREE_VERT, TREE_FRAG);
    this.progGrass = this._createProgram(GRASS_VERT, GRASS_FRAG);
    this.progMonolith = this._createProgram(MONOLITH_VERT, MONOLITH_FRAG);
    this.progBeam = this._createProgram(BEAM_VERT, BEAM_FRAG);
    this.progShadow = this._createProgram(SHADOW_VERT, SHADOW_FRAG);
    this.progTrail = this._createProgram(TRAIL_VERT, TRAIL_FRAG);
    this.progNiagara = this._createProgram(NIAGARA_VERT, NIAGARA_FRAG);
    this.progBright = this._createProgram(FULLSCREEN_VERT, BRIGHTPASS_FRAG);
    this.progBlur = this._createProgram(FULLSCREEN_VERT, BLUR_FRAG);
    this.progComposite = this._createProgram(FULLSCREEN_VERT, COMPOSITE_FRAG);
  }

  _uploadMesh(mesh) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const bindBuf = (loc, data, size) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      return buf;
    };
    bindBuf(0, mesh.positions, 3);
    bindBuf(1, mesh.normals, 3);
    bindBuf(2, mesh.uvs, 2);
    bindBuf(3, mesh.meta, 4);
    gl.bindVertexArray(null);
    return { vao, vertexCount: mesh.vertexCount, triangleCount: mesh.triangleCount, ranges: mesh.ranges };
  }

  _uploadStaticInstancedMesh(mesh, instData, count, is2FloatAttr = false) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const bindBuf = (loc, data, size) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      return buf;
    };
    bindBuf(0, mesh.positions, 3);
    if (!is2FloatAttr) {
      bindBuf(1, mesh.normals, 3);
      bindBuf(2, mesh.uvs, 2);
      bindBuf(3, mesh.meta, 4);
    } else {
      bindBuf(1, mesh.uvs, 2);
      bindBuf(2, mesh.meta, 2);
    }

    const instBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
    gl.bufferData(gl.ARRAY_BUFFER, instData, gl.STATIC_DRAW);
    const stride = 8 * 4;
    const locA = is2FloatAttr ? 3 : 4;
    const locB = is2FloatAttr ? 4 : 5;
    gl.enableVertexAttribArray(locA);
    gl.vertexAttribPointer(locA, 4, gl.FLOAT, false, stride, 0);
    gl.vertexAttribDivisor(locA, 1);
    gl.enableVertexAttribArray(locB);
    gl.vertexAttribPointer(locB, 4, gl.FLOAT, false, stride, 4 * 4);
    gl.vertexAttribDivisor(locB, 1);
    gl.bindVertexArray(null);
    return { vao, vertexCount: mesh.vertexCount, triangleCount: mesh.triangleCount, count };
  }

  _initGeometry() {
    const gl = this.gl;
    const terrainMesh = buildCanyonWorld(176);
    this.meshTerrain = this._uploadMesh(terrainMesh);

    // Architectural Landmarks (3 Arched Bridges, NW Pier, Central Pavilion, Windmill, 4 Ruin Arches, 18 Lanterns)
    const landmarks = buildWorldLandmarksMesh();
    this.meshLandmarks = this._uploadMesh(landmarks.mesh);

    // Crystal Lake Water + Highland Plunge Pool + Waterfall Cascade
    const waterMesh = buildWaterMesh();
    const waterVao = gl.createVertexArray();
    gl.bindVertexArray(waterVao);
    const bindW = (loc, data, size) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    };
    bindW(0, waterMesh.positions, 3);
    bindW(1, waterMesh.uvs, 2);
    bindW(2, waterMesh.waterData, 2);
    gl.bindVertexArray(null);
    this.meshWater = { vao: waterVao, vertexCount: waterMesh.vertexCount, triangleCount: waterMesh.triangleCount };

    // 240 Multi-Species GPU-Instanced Trees (Broadleaf / Maple / Ginkgo / Sakura + Alpine Pine)
    const treeInst = buildTreeInstances(landmarks.colliders);
    this.treeMapPoints = treeInst.mapPoints;
    this.instBroadleaf = this._uploadStaticInstancedMesh(buildBroadleafTreeMesh(), treeInst.broadleafData, treeInst.broadleafCount);
    this.instPine = this._uploadStaticInstancedMesh(buildPineTreeMesh(), treeInst.pineData, treeInst.pineCount);

    // 72 Mossy Boulders & Liyue Karst Stone Spires
    const allPreColliders = [...landmarks.colliders, ...treeInst.colliders];
    const boulderInst = buildBoulderInstances(allPreColliders);
    this.instBoulders = this._uploadStaticInstancedMesh(buildBoulderMesh(), boulderInst.instanceData, boulderInst.count);

    // Export unified physical colliders to UE5RpgWorld
    this.worldColliders = [...landmarks.colliders, ...treeInst.colliders, ...boulderInst.colliders];
    this.pylons = this.worldColliders;

    // 12,000 GPU-Instanced Wind-Swaying Grass & Wildflower Clumps
    const grassInst = buildGrassInstances(12000);
    this.instGrass = this._uploadStaticInstancedMesh(buildGrassMesh(), grassInst.instanceData, grassInst.count, true);

    // Central Island Server Core, Gyro Rings, Shards & Satellites
    this.meshCore = this._uploadMesh(buildServerCore(2.05, 3));
    this.meshRing1 = this._uploadMesh(buildGyroRing(3.9, 0.13, 64, 6));
    this.meshRing2 = this._uploadMesh(buildGyroRing(5.1, 0.11, 64, 6));
    this.meshRing3 = this._uploadMesh(buildGyroRing(6.3, 0.09, 64, 6));
    this.meshShards = this._uploadMesh(buildOrbitalShards(14, 3.2));
    this.meshSatellites = this._uploadMesh(buildClusterSatellites(5, 8.8));
    this.meshChar = this._uploadMesh(buildCharacterRig());

    // GPU-Instanced Article Monoliths & Sky-Beams (72 instances)
    const monoMesh = buildMonolithMesh();
    const beamMesh = buildSkyBeamMesh();
    this.monoInstanceCapacity = 80;
    this.monoInstanceBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.monoInstanceBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.monoInstanceCapacity * 10 * 4, gl.DYNAMIC_DRAW);

    const makeDynamicInstVao = (m) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const bindBuf = (loc, data, size) => {
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      };
      bindBuf(0, m.positions, 3);
      bindBuf(1, m.normals, 3);
      bindBuf(2, m.uvs, 2);
      bindBuf(3, m.meta, 4);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.monoInstanceBuf);
      const stride = 10 * 4;
      gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, stride, 0); gl.vertexAttribDivisor(4, 1);
      gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 4, gl.FLOAT, false, stride, 16); gl.vertexAttribDivisor(5, 1);
      gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 2, gl.FLOAT, false, stride, 32); gl.vertexAttribDivisor(6, 1);
      gl.bindVertexArray(null);
      return { vao, vertexCount: m.vertexCount, triangleCount: m.triangleCount };
    };
    this.meshMonolith = makeDynamicInstVao(monoMesh);
    this.meshBeam = makeDynamicInstVao(beamMesh);

    // Character Contact Shadow Quad
    const sh = buildContactShadowMesh();
    this.shadowVao = gl.createVertexArray();
    gl.bindVertexArray(this.shadowVao);
    const shPos = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, shPos); gl.bufferData(gl.ARRAY_BUFFER, sh.positions, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const shUv = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, shUv); gl.bufferData(gl.ARRAY_BUFFER, sh.uvs, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    // Sprint Footstep Energy Trail Points
    this.trailVao = gl.createVertexArray();
    gl.bindVertexArray(this.trailVao);
    this.trailBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.trailBuf);
    gl.bufferData(gl.ARRAY_BUFFER, 32 * 4 * 4, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 16, 12);
    gl.bindVertexArray(null);

    // Nature Particles (Dandelions, Sakura/Maple Petals & Elemental Wisps)
    const particles = buildNiagaraParticles(3400);
    this.particleCount = particles.count;
    this.particleVao = gl.createVertexArray();
    gl.bindVertexArray(this.particleVao);
    const pBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pBuf);
    gl.bufferData(gl.ARRAY_BUFFER, particles.seeds, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.emptyVao = gl.createVertexArray();

    this.totalTriangles =
      this.meshTerrain.triangleCount +
      this.meshLandmarks.triangleCount +
      this.meshWater.triangleCount +
      this.instBroadleaf.triangleCount * this.instBroadleaf.count +
      this.instPine.triangleCount * this.instPine.count +
      this.instBoulders.triangleCount * this.instBoulders.count +
      this.instGrass.triangleCount * this.instGrass.count +
      this.meshCore.triangleCount +
      this.meshRing1.triangleCount +
      this.meshRing2.triangleCount +
      this.meshRing3.triangleCount +
      this.meshShards.triangleCount +
      this.meshSatellites.triangleCount +
      this.meshChar.triangleCount +
      (this.meshMonolith.triangleCount + this.meshBeam.triangleCount) * 72;
  }

  _createColorTarget(w, h, withDepth = false) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    const createTex = (internalFmt, type) => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, w, h, 0, gl.RGBA, type, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return tex;
    };

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    let tex = createTex(gl.RGBA16F, gl.HALF_FLOAT);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

    let depthRb = null;
    if (withDepth) {
      depthRb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, depthRb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb);
    }

    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      gl.deleteTexture(tex);
      tex = createTex(gl.RGBA8, gl.UNSIGNED_BYTE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return { fbo, tex, depthRb, w, h };
  }

  _disposeTargets() {
    const gl = this.gl;
    for (const t of [this.hdrTarget, this.bloomA, this.bloomB]) {
      if (!t) continue;
      if (t.fbo) gl.deleteFramebuffer(t.fbo);
      if (t.tex) gl.deleteTexture(t.tex);
      if (t.depthRb) gl.deleteRenderbuffer(t.depthRb);
    }
    this.hdrTarget = this.bloomA = this.bloomB = null;
  }

  _initTargets() {
    this.resize(true);
  }

  resize(force = false) {
    const preset = QUALITY_PRESETS[this.quality] || QUALITY_PRESETS.high;
    const dpr = Math.min(window.devicePixelRatio || 1, preset.maxDpr);
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (!force && this.canvas.width === w && this.canvas.height === h && this.hdrTarget) return;
    this.canvas.width = w;
    this.canvas.height = h;
    this._disposeTargets();
    this.hdrTarget = this._createColorTarget(w, h, true);
    const bw = Math.max(64, Math.floor(w * preset.bloomScale));
    const bh = Math.max(64, Math.floor(h * preset.bloomScale));
    this.bloomA = this._createColorTarget(bw, bh, false);
    this.bloomB = this._createColorTarget(bw, bh, false);
  }

  setQuality(q) {
    if (!QUALITY_PRESETS[q]) return;
    this.quality = q;
    this.resize(true);
  }

  setScrollProgress(p) {
    this.scrollProgress = clamp(p, 0, 1);
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('pointermove', (e) => {
      if (this.rpg?.active) return;
      this.mouseTarget[0] = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouseTarget[1] = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.lastFrame = performance.now();
    });
  }

  _computeSunDir() {
    const ce = Math.cos(this.sunElevation);
    return [ce * Math.cos(this.sunAzimuth), Math.sin(this.sunElevation), ce * Math.sin(this.sunAzimuth)];
  }

  _updateCamera(dt, elapsed) {
    const aspect = this.canvas.width / Math.max(1, this.canvas.height);

    if (this.rpg?.active) {
      this.rpg.update(dt, elapsed);
      const cam = this.rpg.getCamera();
      this.cameraPos = cam.eye;
      this.currentFov = cam.fov;
      mat4Perspective((cam.fov * Math.PI) / 180, aspect, 0.25, 360.0, this.proj);
      mat4LookAt(cam.eye, cam.target, [0, 1, 0], this.view);
      mat4Multiply(this.proj, this.view, this.viewProj);
      mat4Invert(this.viewProj, this.invViewProj);
      this.rpg.projectWorldLabels(this.viewProj, window.innerWidth, window.innerHeight);
      return;
    }

    this.scrollSmooth += (this.scrollProgress - this.scrollSmooth) * Math.min(1, dt * 4.5);
    this.mouseSmooth[0] += (this.mouseTarget[0] - this.mouseSmooth[0]) * Math.min(1, dt * 3.8);
    this.mouseSmooth[1] += (this.mouseTarget[1] - this.mouseSmooth[1]) * Math.min(1, dt * 3.8);

    const n = CAMERA_KEYFRAMES.length - 1;
    const f = this.scrollSmooth * n;
    const i0 = Math.min(n, Math.floor(f));
    const i1 = Math.min(n, i0 + 1);
    const localT = f - i0;
    const smoothT = localT * localT * (3 - 2 * localT);
    const k0 = CAMERA_KEYFRAMES[i0];
    const k1 = CAMERA_KEYFRAMES[i1];

    const pos = vec3Lerp(k0.pos, k1.pos, smoothT);
    const target = vec3Lerp(k0.target, k1.target, smoothT);
    const fov = k0.fov + (k1.fov - k0.fov) * smoothT;

    pos[0] += Math.sin(elapsed * 0.22) * 1.1 + this.mouseSmooth[0] * 1.8;
    pos[1] += Math.cos(elapsed * 0.30) * 0.45 - this.mouseSmooth[1] * 0.9;

    this.cameraPos = pos;
    this.currentFov = fov;
    mat4Perspective((fov * Math.PI) / 180, aspect, 0.3, 360.0, this.proj);
    mat4LookAt(pos, target, [0, 1, 0], this.view);
    mat4Multiply(this.proj, this.view, this.viewProj);
    mat4Invert(this.viewProj, this.invViewProj);
  }

  _bindLightingUniforms(u, sunDir, elapsed) {
    const gl = this.gl;
    const pal = this.palette;
    if (u.uCameraPos) gl.uniform3fv(u.uCameraPos, this.cameraPos);
    if (u.uSunDir) gl.uniform3fv(u.uSunDir, sunDir);
    if (u.uSunColor) gl.uniform3fv(u.uSunColor, pal.sunColor);
    if (u.uSkyZenith) gl.uniform3fv(u.uSkyZenith, pal.skyZenith);
    if (u.uSkyMid) gl.uniform3fv(u.uSkyMid, pal.skyMid);
    if (u.uSkyHorizon) gl.uniform3fv(u.uSkyHorizon, pal.skyHorizon);
    if (u.uAmbientSky) gl.uniform3fv(u.uAmbientSky, pal.ambientSky);
    if (u.uAmbientGround) gl.uniform3fv(u.uAmbientGround, pal.ambientGround);
    if (u.uFogColor) gl.uniform3fv(u.uFogColor, pal.fogColor);
    if (u.uNightFactor) gl.uniform1f(u.uNightFactor, this.nightFactor);
    if (u.uCorePos) gl.uniform3fv(u.uCorePos, CORE_POS);
    if (u.uWaterY) gl.uniform1f(u.uWaterY, WATER_Y);
    if (u.uTime) gl.uniform1f(u.uTime, elapsed);
  }

  _drawMeshRange(mesh, modelMat, start = 0, count = mesh.vertexCount) {
    const gl = this.gl;
    gl.uniformMatrix4fv(this.progScene.u.uModel, false, modelMat);
    gl.bindVertexArray(mesh.vao);
    gl.drawArrays(gl.TRIANGLES, start, count);
  }

  _renderFrame(now) {
    if (!this.running) return;
    requestAnimationFrame((t) => this._renderFrame(t));
    if (document.hidden) return;

    const dt = clamp((now - this.lastFrame) / 1000, 0.0, 0.06);
    this.lastFrame = now;
    const elapsed = (now - this.startTime) / 1000;

    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.45) {
      this.fpsValue = Math.round(this.fpsFrames / this.fpsAccum);
      this.frameMs = Number(((this.fpsAccum / this.fpsFrames) * 1000).toFixed(1));
      this.fpsAccum = 0;
      this.fpsFrames = 0;
      this.onTelemetry?.({
        fps: this.fpsValue,
        frameMs: this.frameMs,
        triangles: this.totalTriangles,
        altitude: (this.cameraPos[1] * 8 + 18).toFixed(1),
        fov: Math.round(this.currentFov),
        tod: this.todKey,
      });
    }

    this._updateCamera(dt, elapsed);

    const gl = this.gl;
    const sunDir = this._computeSunDir();
    const preset = QUALITY_PRESETS[this.quality] || QUALITY_PRESETS.high;
    const identity = mat4Create();

    // ==================== PASS 1: HDR 3D OPEN-WORLD SCENE ====================
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.hdrTarget.fbo);
    gl.viewport(0, 0, this.hdrTarget.w, this.hdrTarget.h);
    gl.clearColor(0.05, 0.12, 0.24, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 1A. Teyvat Sky Dome & Volumetric Cumulus Clouds
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(this.progSky.program);
    gl.uniformMatrix4fv(this.progSky.u.uInvViewProj, false, this.invViewProj);
    this._bindLightingUniforms(this.progSky.u, sunDir, elapsed);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 1B. Opaque World Geometry (Terrain, Landmarks, Core, Rings, Satellites, Character)
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    gl.useProgram(this.progScene.program);
    gl.uniformMatrix4fv(this.progScene.u.uViewProj, false, this.viewProj);
    gl.uniform1f(this.progScene.u.uCharSpeed, this.rpg ? this.rpg.player.speed : 0.0);
    this._bindLightingUniforms(this.progScene.u, sunDir, elapsed);

    this._drawMeshRange(this.meshTerrain, identity);
    this._drawMeshRange(this.meshLandmarks, identity);

    // Central Sanctuary Floating Core & Gyroscope Rings above the Blossom Island Pavilion
    const bob = Math.sin(elapsed * 1.15) * 0.26;
    const mCore = mat4TRS([CORE_POS[0], CORE_POS[1] + bob, CORE_POS[2]], [elapsed * 0.20, elapsed * 0.36, 0], [1, 1, 1]);
    this._drawMeshRange(this.meshCore, mCore);

    const mR1 = mat4Create(); mat4FromTranslation(mR1, CORE_POS[0], CORE_POS[1] + bob, CORE_POS[2]);
    mat4RotateY(mR1, mR1, elapsed * 0.26); mat4RotateX(mR1, mR1, 0.38);
    this._drawMeshRange(this.meshRing1, mR1);

    const mR2 = mat4Create(); mat4FromTranslation(mR2, CORE_POS[0], CORE_POS[1] + bob, CORE_POS[2]);
    mat4RotateY(mR2, mR2, -elapsed * 0.19); mat4RotateZ(mR2, mR2, 0.56);
    this._drawMeshRange(this.meshRing2, mR2);

    const mR3 = mat4Create(); mat4FromTranslation(mR3, CORE_POS[0], CORE_POS[1] + bob, CORE_POS[2]);
    mat4RotateX(mR3, mR3, 1.08 + Math.sin(elapsed * 0.22) * 0.16); mat4RotateY(mR3, mR3, elapsed * 0.14);
    this._drawMeshRange(this.meshRing3, mR3);

    const mShards = mat4TRS([CORE_POS[0], CORE_POS[1] + bob * 0.6, CORE_POS[2]], [0, -elapsed * 0.12, 0], [1, 1, 1]);
    this._drawMeshRange(this.meshShards, mShards);

    const mSat = mat4TRS([CORE_POS[0], CORE_POS[1] + 2.4, CORE_POS[2]], [0, elapsed * 0.06, 0], [1, 1, 1]);
    this._drawMeshRange(this.meshSatellites, mSat);

    // Playable Articulated RPG Character (in 3D RPG Mode)
    if (this.rpg?.active) {
      const pMats = this.rpg.getCharacterMatrices();
      const r = this.meshChar.ranges;
      this._drawMeshRange(this.meshChar, pMats.torso, r.torso.start, r.torso.count);
      this._drawMeshRange(this.meshChar, pMats.head, r.head.start, r.head.count);
      this._drawMeshRange(this.meshChar, pMats.armL, r.armL.start, r.armL.count);
      this._drawMeshRange(this.meshChar, pMats.armR, r.armR.start, r.armR.count);
      this._drawMeshRange(this.meshChar, pMats.legL, r.legL.start, r.legL.count);
      this._drawMeshRange(this.meshChar, pMats.legR, r.legR.start, r.legR.count);
      gl.disable(gl.CULL_FACE);
      this._drawMeshRange(this.meshChar, pMats.torso, r.cape.start, r.cape.count);
      gl.enable(gl.CULL_FACE);
    }

    // 1B-2. Instanced Mossy Boulders & Towering Liyue Karst Pillars (1 draw call)
    gl.useProgram(this.progBoulder.program);
    gl.uniformMatrix4fv(this.progBoulder.u.uViewProj, false, this.viewProj);
    this._bindLightingUniforms(this.progBoulder.u, sunDir, elapsed);
    gl.bindVertexArray(this.instBoulders.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, this.instBoulders.vertexCount, this.instBoulders.count);

    // 1B-3. 240 GPU-Instanced Multi-Species Trees (2 draw calls: Broadleaf/Maple/Sakura + Pine)
    gl.useProgram(this.progTree.program);
    gl.uniformMatrix4fv(this.progTree.u.uViewProj, false, this.viewProj);
    this._bindLightingUniforms(this.progTree.u, sunDir, elapsed);

    const broadCount = Math.max(1, Math.floor(this.instBroadleaf.count * preset.treeRatio));
    gl.bindVertexArray(this.instBroadleaf.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, this.instBroadleaf.vertexCount, broadCount);

    const pineCount = Math.max(1, Math.floor(this.instPine.count * preset.treeRatio));
    gl.bindVertexArray(this.instPine.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, this.instPine.vertexCount, pineCount);

    // 1B-4. 8,400 GPU-Instanced Wind-Swaying Grass & Wildflowers (1 draw call, double-sided)
    const grassCount = Math.floor(this.instGrass.count * preset.grassRatio);
    if (grassCount > 0) {
      gl.disable(gl.CULL_FACE);
      gl.useProgram(this.progGrass.program);
      gl.uniformMatrix4fv(this.progGrass.u.uViewProj, false, this.viewProj);
      const pPos = this.rpg?.active ? [this.rpg.player.x, this.rpg.player.y, this.rpg.player.z] : [9999, 0, 9999];
      gl.uniform3fv(this.progGrass.u.uPlayerPos, pPos);
      gl.uniform1f(this.progGrass.u.uFadeStart, preset.grassFade[0]);
      gl.uniform1f(this.progGrass.u.uFadeEnd, preset.grassFade[1]);
      this._bindLightingUniforms(this.progGrass.u, sunDir, elapsed);
      gl.bindVertexArray(this.instGrass.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.instGrass.vertexCount, grassCount);
      gl.enable(gl.CULL_FACE);
    }

    // 1B-5. 72 GPU-Instanced Article Waypoint Monoliths (1 draw call)
    let monoCount = 0;
    if (this.rpg && this.rpg.monoliths.length > 0) {
      monoCount = Math.min(this.rpg.monoliths.length, this.monoInstanceCapacity);
      const packed = this.rpg.getPackedMonolithBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.monoInstanceBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, packed.subarray(0, monoCount * 10));

      gl.useProgram(this.progMonolith.program);
      gl.uniformMatrix4fv(this.progMonolith.u.uViewProj, false, this.viewProj);
      this._bindLightingUniforms(this.progMonolith.u, sunDir, elapsed);
      gl.bindVertexArray(this.meshMonolith.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.meshMonolith.vertexCount, monoCount);
    }

    // ==================== PASS 1C: CRYSTAL LAKE WATER & TRANSPARENT FX ====================
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);

    // 1C-1. Starfell Emerald Lake, Highland Plunge Pool & Waterfall Cascade
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.progWater.program);
    gl.uniformMatrix4fv(this.progWater.u.uViewProj, false, this.viewProj);
    this._bindLightingUniforms(this.progWater.u, sunDir, elapsed);
    gl.bindVertexArray(this.meshWater.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.meshWater.vertexCount);

    // 1C-2. Grounded Contact Shadow under RPG Character
    if (this.rpg?.active) {
      const sh = this.rpg.getShadowData();
      gl.useProgram(this.progShadow.program);
      gl.uniformMatrix4fv(this.progShadow.u.uViewProj, false, this.viewProj);
      gl.uniform3fv(this.progShadow.u.uShadowPos, sh.pos);
      gl.uniform1f(this.progShadow.u.uShadowScale, sh.scale);
      gl.uniform1f(this.progShadow.u.uShadowAlpha, sh.alpha);
      gl.bindVertexArray(this.shadowVao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // 1C-3. Additive Sky-Beams, Sprint Trails & Nature Particles
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);

    if (monoCount > 0) {
      gl.useProgram(this.progBeam.program);
      gl.uniformMatrix4fv(this.progBeam.u.uViewProj, false, this.viewProj);
      gl.uniform1f(this.progBeam.u.uTime, elapsed);
      gl.uniform1f(this.progBeam.u.uNightFactor, this.nightFactor);
      gl.bindVertexArray(this.meshBeam.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.meshBeam.vertexCount, monoCount);
    }

    if (this.rpg?.active && this.rpg.trailCount > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.trailBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.rpg.trailData.subarray(0, this.rpg.trailCount * 4));
      gl.useProgram(this.progTrail.program);
      gl.uniformMatrix4fv(this.progTrail.u.uViewProj, false, this.viewProj);
      gl.bindVertexArray(this.trailVao);
      gl.drawArrays(gl.POINTS, 0, this.rpg.trailCount);
    }

    // Dandelions, Sakura/Maple Petals & Elemental Wisps
    gl.useProgram(this.progNiagara.program);
    gl.uniformMatrix4fv(this.progNiagara.u.uViewProj, false, this.viewProj);
    gl.uniform3fv(this.progNiagara.u.uCameraPos, this.cameraPos);
    gl.uniform1f(this.progNiagara.u.uTime, elapsed);
    gl.uniform1f(this.progNiagara.u.uNightFactor, this.nightFactor);
    gl.bindVertexArray(this.particleVao);
    gl.drawArrays(gl.POINTS, 0, Math.floor(this.particleCount * preset.particleRatio));

    gl.depthMask(true);
    gl.disable(gl.BLEND);

    // ==================== PASS 2-4: DAYLIGHT-CALIBRATED HDR BLOOM & ACES ====================
    gl.disable(gl.DEPTH_TEST);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fbo);
    gl.viewport(0, 0, this.bloomA.w, this.bloomA.h);
    gl.useProgram(this.progBright.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.hdrTarget.tex);
    gl.uniform1i(this.progBright.u.uScene, 0);
    gl.uniform1f(this.progBright.u.uThreshold, 1.38 - 0.50 * this.nightFactor);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.useProgram(this.progBlur.program);
    gl.uniform1i(this.progBlur.u.uTex, 0);
    for (let pass = 0; pass < 2; pass++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomB.fbo);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomA.tex);
      gl.uniform2f(this.progBlur.u.uDir, 1.0, 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fbo);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomB.tex);
      gl.uniform2f(this.progBlur.u.uDir, 0.0, 1.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.progComposite.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.hdrTarget.tex);
    gl.uniform1i(this.progComposite.u.uScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomA.tex);
    gl.uniform1i(this.progComposite.u.uBloom, 1);
    gl.uniform1f(this.progComposite.u.uExposure, this.exposure);
    gl.uniform1f(this.progComposite.u.uBloomIntensity, this.bloomIntensity);
    gl.uniform1f(this.progComposite.u.uNightFactor, this.nightFactor);
    gl.uniform1f(this.progComposite.u.uReaderDim, this.readerDim);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (this.rpg?.active && this.rpgHud) {
      this.rpgHud.renderFrame(this.rpg);
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastFrame = performance.now();
    requestAnimationFrame((t) => this._renderFrame(t));
  }
}
