/**
 * UE5 x Genshin Impact Max-Settings WebGL2 Open-World Engine
 * - Pass 0: Real-Time 2048x2048 Texel-Snapped Directional Sun Shadow Map w/ Alpha-Cutout Dappled Leaf Shadows
 * - Procedural 256px/512px Mipmapped Hand-Painted Albedo + Normal Maps (Terrain, Rock, Cobble, Timber, Leaves, Water)
 * - 240 Alpha-Cutout Leaf-Card Trees + 16,000 Slender Ground-Blended Grass Tufts + Rotating Windmill Sails
 * - Screen-Space Volumetric Sun God-Rays + Split-Tone Genshin ACES Filmic Bloom + FXAA 3.11 Edge Smoothing
 */

import {
  mat4Create, mat4Ortho, mat4Perspective, mat4LookAt, mat4Multiply, mat4Invert,
  mat4TRS, mat4FromTranslation, mat4RotateY, mat4RotateX, mat4RotateZ,
  vec3Lerp, clamp,
} from './ue5-math.js';

import { createProceduralTextures } from './ue5-textures.js';

import {
  SHADOW_DEPTH_VERT, SHADOW_DEPTH_FRAG, BOULDER_SHADOW_VERT,
  TREE_SHADOW_VERT, TREE_SHADOW_FRAG, MONOLITH_SHADOW_VERT,
  SKY_FRAG, FULLSCREEN_VERT, SCENE_VERT, BOULDER_VERT, SCENE_FRAG,
  OUTLINE_VERT, OUTLINE_FRAG,
  WATER_VERT, WATER_FRAG, TREE_VERT, TREE_FRAG, GRASS_VERT, GRASS_FRAG,
  MONOLITH_VERT, MONOLITH_FRAG, BEAM_VERT, BEAM_FRAG, UPDRAFT_VERT, UPDRAFT_FRAG,
  LIGHTSHAFT_VERT, LIGHTSHAFT_FRAG,
  SHADOW_VERT, SHADOW_FRAG, TRAIL_VERT, TRAIL_FRAG,
  WILDLIFE_VERT, WILDLIFE_FRAG, KOI_VERT, KOI_FRAG, FISHLINE_VERT, FISHLINE_FRAG,
  NIAGARA_VERT, NIAGARA_FRAG, BRIGHTPASS_FRAG, BLUR_FRAG, COMPOSITE_FRAG, FXAA_FRAG,
} from './ue5-shaders.js?v=v40';

import {
  WATER_Y, getWindmillHub, getBoatAnchor, sampleSupportHeight,
  buildCanyonWorld, buildWaterMesh, buildWorldLandmarksMesh, buildWindmillSailsMesh, buildBoatMesh,
  buildBroadleafTreeMesh, buildPineTreeMesh, buildTreeInstances,
  buildShrubMesh, buildShrubInstances, buildReedMesh, buildReedInstances,
  buildBoulderMesh, buildBoulderInstances,
  buildGrassMesh, buildGrassInstances,
  buildWildlifeMesh, buildWildlifeInstances, buildKoiMesh, buildKoiInstances,
  buildServerCore, buildGyroRing, buildOrbitalShards, buildClusterSatellites,
  buildCharacterRig, buildMinecraftNpcRig, buildFishingGearMesh, buildMonolithMesh, buildSkyBeamMesh, buildUpdraftsMesh, buildRainbowAndShaftsMesh, buildContactShadowMesh,
  buildNiagaraParticles,
} from './ue5-geometry.js?v=v40';
import { computeAvatarMatrices } from './ue5-rpg.js?v=v40';

export const QUALITY_PRESETS = {
  epic: { maxDpr: 2.0, bloomScale: 0.50, shadowSize: 2048, msaa: 4, particleRatio: 1.0, grassRatio: 1.0, grassFade: [56.0, 86.0], treeRatio: 1.0 },
  high: { maxDpr: 2.0, bloomScale: 0.45, shadowSize: 2048, msaa: 4, particleRatio: 0.80, grassRatio: 0.85, grassFade: [48.0, 76.0], treeRatio: 1.0 },
  balanced: { maxDpr: 1.0, bloomScale: 0.35, shadowSize: 1024, msaa: 0, particleRatio: 0.50, grassRatio: 0.45, grassFade: [36.0, 58.0], treeRatio: 0.75 },
};

export const TOD_PRESETS = {
  dawn: {
    label: '晨曦',
    sunElevation: 0.24,
    sunAzimuth: 1.12,
    exposure: 1.04,
    bloomIntensity: 0.75,
    nightFactor: 0.0,
    skyZenith: [0.12, 0.38, 0.82],
    skyMid: [0.40, 0.62, 0.90],
    skyHorizon: [0.94, 0.78, 0.68],
    sunColor: [2.75, 2.05, 1.48],
    ambientSky: [0.30, 0.44, 0.68],
    ambientGround: [0.22, 0.26, 0.16],
    fogColor: [0.80, 0.72, 0.68],
  },
  noon: {
    label: '晴昼',
    sunElevation: 0.72,
    sunAzimuth: 0.62,
    exposure: 1.02,
    bloomIntensity: 0.46,
    nightFactor: 0.0,
    skyZenith: [0.04, 0.26, 0.84],
    skyMid: [0.14, 0.52, 0.94],
    skyHorizon: [0.54, 0.82, 0.98],
    sunColor: [2.90, 2.60, 2.04],
    ambientSky: [0.25, 0.48, 0.82],
    ambientGround: [0.18, 0.28, 0.14],
    fogColor: [0.46, 0.75, 0.95],
  },
  golden: {
    label: '落日',
    sunElevation: 0.15,
    sunAzimuth: -1.08,
    exposure: 1.12,
    bloomIntensity: 0.92,
    nightFactor: 0.15,
    skyZenith: [0.08, 0.17, 0.46],
    skyMid: [0.44, 0.33, 0.52],
    skyHorizon: [1.02, 0.54, 0.28],
    sunColor: [3.20, 1.42, 0.54],
    ambientSky: [0.36, 0.28, 0.46],
    ambientGround: [0.22, 0.17, 0.11],
    fogColor: [0.86, 0.52, 0.34],
  },
  starlight: {
    label: '星夜',
    sunElevation: 0.54,
    sunAzimuth: 0.68,
    exposure: 1.06,
    bloomIntensity: 1.12,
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

const CAMERA_KEYFRAMES = [
  { pos: [16.5, 9.2, 42.0], target: [-3.0, 5.2, -6.0], fov: 50 },
  { pos: [42.0, 14.0, 26.0], target: [2.0, 3.8, -6.0], fov: 46 },
  { pos: [-44.0, 16.0, 24.0], target: [0.0, 3.5, -10.0], fov: 48 },
  { pos: [26.0, 22.0, -48.0], target: [0.0, 2.5, 4.0], fov: 50 },
  { pos: [-16.0, 11.5, 44.0], target: [0.0, 4.6, 0.0], fov: 46 },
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
    this.net = null;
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
    this.lightView = mat4Create();
    this.lightProj = mat4Create();
    this.lightViewProj = mat4Create();
    this.reflView = mat4Create();
    this.reflViewProj = mat4Create();
    this.reflInvViewProj = mat4Create();
    this.clipPlaneY = -999.0;
    this.cameraPos = [18.0, 12.0, 46.0];
    this.cameraTarget = [-2.0, 3.8, -2.0];
    this.currentFov = 48;
    this.windmillHub = getWindmillHub();
    this.boatAnchor = getBoatAnchor();

    this.textures = createProceduralTextures(this.gl);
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
    if (this.net) this.rpgHud?.setNet?.(this.net);
  }

  attachNet(net) {
    this.net = net;
    this.rpgHud?.setNet?.(net);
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
    this.progShadowDepth = this._createProgram(SHADOW_DEPTH_VERT, SHADOW_DEPTH_FRAG);
    this.progBoulderShadow = this._createProgram(BOULDER_SHADOW_VERT, SHADOW_DEPTH_FRAG);
    this.progTreeShadow = this._createProgram(TREE_SHADOW_VERT, TREE_SHADOW_FRAG);
    this.progMonoShadow = this._createProgram(MONOLITH_SHADOW_VERT, SHADOW_DEPTH_FRAG);

    this.progSky = this._createProgram(FULLSCREEN_VERT, SKY_FRAG);
    this.progScene = this._createProgram(SCENE_VERT, SCENE_FRAG);
    this.progOutline = this._createProgram(OUTLINE_VERT, OUTLINE_FRAG);
    this.progBoulder = this._createProgram(BOULDER_VERT, SCENE_FRAG);
    this.progWater = this._createProgram(WATER_VERT, WATER_FRAG);
    this.progTree = this._createProgram(TREE_VERT, TREE_FRAG);
    this.progGrass = this._createProgram(GRASS_VERT, GRASS_FRAG);
    this.progMonolith = this._createProgram(MONOLITH_VERT, MONOLITH_FRAG);
    this.progBeam = this._createProgram(BEAM_VERT, BEAM_FRAG);
    this.progUpdraft = this._createProgram(UPDRAFT_VERT, UPDRAFT_FRAG);
    this.progLightShaft = this._createProgram(LIGHTSHAFT_VERT, LIGHTSHAFT_FRAG);
    this.progShadow = this._createProgram(SHADOW_VERT, SHADOW_FRAG);
    this.progTrail = this._createProgram(TRAIL_VERT, TRAIL_FRAG);
    this.progWildlife = this._createProgram(WILDLIFE_VERT, WILDLIFE_FRAG);
    this.progKoi = this._createProgram(KOI_VERT, KOI_FRAG);
    this.progFishLine = this._createProgram(FISHLINE_VERT, FISHLINE_FRAG);
    this.progNiagara = this._createProgram(NIAGARA_VERT, NIAGARA_FRAG);
    this.progBright = this._createProgram(FULLSCREEN_VERT, BRIGHTPASS_FRAG);
    this.progBlur = this._createProgram(FULLSCREEN_VERT, BLUR_FRAG);
    this.progComposite = this._createProgram(FULLSCREEN_VERT, COMPOSITE_FRAG);
    this.progFxaa = this._createProgram(FULLSCREEN_VERT, FXAA_FRAG);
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
    this.meshTerrain = this._uploadMesh(buildCanyonWorld(176));

    const landmarks = buildWorldLandmarksMesh();
    this.meshLandmarks = this._uploadMesh(landmarks.mesh);
    this.meshWindmillSails = this._uploadMesh(buildWindmillSailsMesh());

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

    const treeInst = buildTreeInstances(landmarks.colliders);
    this.treeMapPoints = treeInst.mapPoints;
    this.instBroadleaf = this._uploadStaticInstancedMesh(buildBroadleafTreeMesh(), treeInst.broadleafData, treeInst.broadleafCount);
    this.instPine = this._uploadStaticInstancedMesh(buildPineTreeMesh(), treeInst.pineData, treeInst.pineCount);

    const allPreColliders = [...landmarks.colliders, ...treeInst.colliders];
    const boulderInst = buildBoulderInstances(allPreColliders);
    this.instBoulders = this._uploadStaticInstancedMesh(buildBoulderMesh(), boulderInst.instanceData, boulderInst.count);

    this.worldColliders = [...landmarks.colliders, ...treeInst.colliders, ...boulderInst.colliders];
    this.pylons = this.worldColliders;

    const shrubInst = buildShrubInstances(this.worldColliders);
    this.instShrubs = this._uploadStaticInstancedMesh(buildShrubMesh(), shrubInst.instanceData, shrubInst.count);
    const reedInst = buildReedInstances();
    this.instReeds = this._uploadStaticInstancedMesh(buildReedMesh(), reedInst.instanceData, reedInst.count);

    const grassInst = buildGrassInstances(24000);
    this.instGrass = this._uploadStaticInstancedMesh(buildGrassMesh(), grassInst.instanceData, grassInst.count, true);

    const wildlifeInst = buildWildlifeInstances();
    this.instWildlife = this._uploadStaticInstancedMesh(buildWildlifeMesh(), wildlifeInst.instanceData, wildlifeInst.count, true);
    const koiInst = buildKoiInstances();
    this.instKoi = this._uploadStaticInstancedMesh(buildKoiMesh(), koiInst.instanceData, koiInst.count, true);
    this.meshBoat = this._uploadMesh(buildBoatMesh());

    this.meshCore = this._uploadMesh(buildServerCore(2.05, 3));
    this.meshRing1 = this._uploadMesh(buildGyroRing(3.9, 0.13, 64, 6));
    this.meshRing2 = this._uploadMesh(buildGyroRing(5.1, 0.11, 64, 6));
    this.meshRing3 = this._uploadMesh(buildGyroRing(6.3, 0.09, 64, 6));
    this.meshShards = this._uploadMesh(buildOrbitalShards(14, 3.2));
    this.meshSatellites = this._uploadMesh(buildClusterSatellites(5, 8.8));
    this.meshChar = this._uploadMesh(buildCharacterRig());
    this.meshMcNpc = this._uploadMesh(buildMinecraftNpcRig());
    this.meshFishGear = this._uploadMesh(buildFishingGearMesh());
    this.fishLineBuf = gl.createBuffer();
    this.fishLineVao = gl.createVertexArray();
    gl.bindVertexArray(this.fishLineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fishLineBuf);
    gl.bufferData(gl.ARRAY_BUFFER, 16 * 3 * 4, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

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

    const sh = buildContactShadowMesh();
    this.shadowVao = gl.createVertexArray();
    gl.bindVertexArray(this.shadowVao);
    const shPos = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, shPos); gl.bufferData(gl.ARRAY_BUFFER, sh.positions, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const shUv = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, shUv); gl.bufferData(gl.ARRAY_BUFFER, sh.uvs, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    const upd = buildUpdraftsMesh();
    this.updraftCount = upd.vertexCount;
    this.updraftVao = gl.createVertexArray();
    gl.bindVertexArray(this.updraftVao);
    const uPos = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, uPos); gl.bufferData(gl.ARRAY_BUFFER, upd.positions, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const uUv = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, uUv); gl.bufferData(gl.ARRAY_BUFFER, upd.uvs, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    const rbs = buildRainbowAndShaftsMesh();
    this.lightShaftCount = rbs.vertexCount;
    this.lightShaftVao = gl.createVertexArray();
    gl.bindVertexArray(this.lightShaftVao);
    const lPos = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, lPos); gl.bufferData(gl.ARRAY_BUFFER, rbs.positions, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const lUv = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, lUv); gl.bufferData(gl.ARRAY_BUFFER, rbs.uvKinds, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    this.trailVao = gl.createVertexArray();
    gl.bindVertexArray(this.trailVao);
    this.trailBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.trailBuf);
    gl.bufferData(gl.ARRAY_BUFFER, 48 * 4 * 4, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 16, 12);
    gl.bindVertexArray(null);

    const particles = buildNiagaraParticles(3800);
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
      this.meshWindmillSails.triangleCount +
      this.meshBoat.triangleCount +
      this.meshWater.triangleCount +
      this.instBroadleaf.triangleCount * this.instBroadleaf.count +
      this.instPine.triangleCount * this.instPine.count +
      this.instShrubs.triangleCount * this.instShrubs.count +
      this.instReeds.triangleCount * this.instReeds.count +
      this.instBoulders.triangleCount * this.instBoulders.count +
      this.instGrass.triangleCount * this.instGrass.count +
      this.instWildlife.triangleCount * this.instWildlife.count +
      this.meshCore.triangleCount +
      this.meshRing1.triangleCount +
      this.meshRing2.triangleCount +
      this.meshRing3.triangleCount +
      this.meshShards.triangleCount +
      this.meshSatellites.triangleCount +
      this.meshChar.triangleCount +
      (this.meshMonolith.triangleCount + this.meshBeam.triangleCount) * 72;
  }

  _createColorTarget(w, h, withDepth = false, ldrOnly = false) {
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
    let internalFmt = ldrOnly ? gl.RGBA8 : gl.RGBA16F;
    let tex = ldrOnly ? createTex(gl.RGBA8, gl.UNSIGNED_BYTE) : createTex(gl.RGBA16F, gl.HALF_FLOAT);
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
      internalFmt = gl.RGBA8;
      tex = createTex(gl.RGBA8, gl.UNSIGNED_BYTE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return { fbo, tex, depthRb, w, h, internalFmt };
  }

  _createShadowTarget(size) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE7);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0);
    return { fbo, tex, size };
  }

  _createMsaaTarget(w, h, samples, internalFmt) {
    if (samples <= 0) return null;
    const gl = this.gl;
    const maxS = gl.getParameter(gl.MAX_SAMPLES) || 0;
    const s = Math.min(samples, maxS);
    if (s < 2) return null;
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const colorRb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, colorRb);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, internalFmt || gl.RGBA8, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, colorRb);

    const depthRb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depthRb);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb);

    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      gl.deleteRenderbuffer(colorRb);
      gl.deleteRenderbuffer(depthRb);
      gl.deleteFramebuffer(fbo);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return null;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, colorRb, depthRb, w, h, samples: s };
  }

  _disposeTargets() {
    const gl = this.gl;
    for (const t of [this.hdrTarget, this.bloomA, this.bloomB, this.ldrTarget, this.reflTarget]) {
      if (!t) continue;
      if (t.fbo) gl.deleteFramebuffer(t.fbo);
      if (t.tex) gl.deleteTexture(t.tex);
      if (t.depthRb) gl.deleteRenderbuffer(t.depthRb);
    }
    if (this.msaaTarget) {
      gl.deleteFramebuffer(this.msaaTarget.fbo);
      gl.deleteRenderbuffer(this.msaaTarget.colorRb);
      gl.deleteRenderbuffer(this.msaaTarget.depthRb);
    }
    if (this.shadowTarget) {
      gl.deleteFramebuffer(this.shadowTarget.fbo);
      gl.deleteTexture(this.shadowTarget.tex);
    }
    this.hdrTarget = this.bloomA = this.bloomB = this.ldrTarget = this.msaaTarget = this.shadowTarget = this.reflTarget = null;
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
    this.hdrTarget = this._createColorTarget(w, h, true, false);
    this.msaaTarget = this._createMsaaTarget(w, h, preset.msaa || 0, this.hdrTarget.internalFmt);
    this.ldrTarget = this._createColorTarget(w, h, false, true);
    const bw = Math.max(64, Math.floor(w * preset.bloomScale));
    const bh = Math.max(64, Math.floor(h * preset.bloomScale));
    this.bloomA = this._createColorTarget(bw, bh, false, false);
    this.bloomB = this._createColorTarget(bw, bh, false, false);
    this.shadowTarget = this._createShadowTarget(preset.shadowSize);
    this.reflTarget = preset.msaa > 0 ? this._createColorTarget(512, 512, true, false) : null;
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

  _updateLightMatrix(sunDir) {
    // Texel-snapped directional shadow frustum centered around active explorer / vista focus
    const focus = this.rpg?.active
      ? [this.rpg.player.x, this.rpg.player.y, this.rpg.player.z]
      : [this.cameraTarget[0], this.cameraTarget[1], this.cameraTarget[2]];
    const halfExt = this.rpg?.active ? 72.0 : 82.0;
    const eye = [focus[0] + sunDir[0] * 195.0, focus[1] + sunDir[1] * 195.0, focus[2] + sunDir[2] * 195.0];
    const up = Math.abs(sunDir[1]) > 0.98 ? [0, 0, 1] : [0, 1, 0];
    mat4LookAt(eye, focus, up, this.lightView);

    const texelWorld = (halfExt * 2.0) / this.shadowTarget.size;
    const lx = this.lightView[0] * focus[0] + this.lightView[4] * focus[1] + this.lightView[8] * focus[2] + this.lightView[12];
    const ly = this.lightView[1] * focus[0] + this.lightView[5] * focus[1] + this.lightView[9] * focus[2] + this.lightView[13];
    this.lightView[12] += Math.floor(lx / texelWorld) * texelWorld - lx;
    this.lightView[13] += Math.floor(ly / texelWorld) * texelWorld - ly;

    mat4Ortho(-halfExt, halfExt, -halfExt, halfExt, 1.0, 440.0, this.lightProj);
    mat4Multiply(this.lightProj, this.lightView, this.lightViewProj);
  }

  _updateCamera(dt, elapsed) {
    const aspect = this.canvas.width / Math.max(1, this.canvas.height);

    if (this.rpg?.active) {
      this.rpg.update(dt, elapsed);
      const cam = this.rpg.getCamera();
      this.cameraPos = cam.eye;
      this.cameraTarget = cam.target;
      this.currentFov = cam.fov;
      mat4Perspective((cam.fov * Math.PI) / 180, aspect, 0.30, 4200.0, this.proj);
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
    this.cameraTarget = target;
    this.currentFov = fov;
    mat4Perspective((fov * Math.PI) / 180, aspect, 0.35, 4200.0, this.proj);
    mat4LookAt(pos, target, [0, 1, 0], this.view);
    mat4Multiply(this.proj, this.view, this.viewProj);
    mat4Invert(this.viewProj, this.invViewProj);
  }

  _bindSharedTextures() {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.textures.texTerrainAlbedo);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.textures.texTerrainNormal);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.textures.texLeafArray);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.textures.texWaterNormal);
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, this.textures.texWaterCaustic);
    if (this.reflTarget) { gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, this.reflTarget.tex); }
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, this.shadowTarget.tex);
    gl.activeTexture(gl.TEXTURE0);
  }

  _bindLightingUniforms(u, sunDir, elapsed) {
    const gl = this.gl;
    const pal = this.palette;
    if (u.uTexTerrainAlbedo) gl.uniform1i(u.uTexTerrainAlbedo, 1);
    if (u.uTexTerrainNormal) gl.uniform1i(u.uTexTerrainNormal, 2);
    if (u.uTexLeafArray) gl.uniform1i(u.uTexLeafArray, 3);
    if (u.uTexWaterNormal) gl.uniform1i(u.uTexWaterNormal, 4);
    if (u.uTexWaterCaustic) gl.uniform1i(u.uTexWaterCaustic, 5);
    if (u.uTexReflection) gl.uniform1i(u.uTexReflection, 6);
    if (u.uTexShadow) gl.uniform1i(u.uTexShadow, 7);
    if (u.uClipPlaneY) gl.uniform1f(u.uClipPlaneY, this.clipPlaneY);
    if (u.uLightViewProj) gl.uniformMatrix4fv(u.uLightViewProj, false, this.lightViewProj);
    if (u.uShadowTexel) gl.uniform1f(u.uShadowTexel, 1.0 / this.shadowTarget.size);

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

  _drawMeshRange(prog, mesh, modelMat, start = 0, count = mesh.vertexCount) {
    const gl = this.gl;
    gl.uniformMatrix4fv(prog.u.uModel, false, modelMat);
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
    this.rpg?.updateHostNpc?.(dt);
    this.rpg?.updateMcNpc?.(dt);
    this.net?.update(dt, elapsed, this.rpg);

    const gl = this.gl;
    const sunDir = this._computeSunDir();
    this._updateLightMatrix(sunDir);
    const preset = QUALITY_PRESETS[this.quality] || QUALITY_PRESETS.high;
    const identity = mat4Create();

    // Shared animated world matrices
    const bob = Math.sin(elapsed * 1.15) * 0.26;
    const mCore = mat4TRS([CORE_POS[0], CORE_POS[1] + bob, CORE_POS[2]], [elapsed * 0.20, elapsed * 0.36, 0], [1, 1, 1]);
    const mR1 = mat4Create(); mat4FromTranslation(mR1, CORE_POS[0], CORE_POS[1] + bob, CORE_POS[2]); mat4RotateY(mR1, mR1, elapsed * 0.26); mat4RotateX(mR1, mR1, 0.38);
    const mR2 = mat4Create(); mat4FromTranslation(mR2, CORE_POS[0], CORE_POS[1] + bob, CORE_POS[2]); mat4RotateY(mR2, mR2, -elapsed * 0.19); mat4RotateZ(mR2, mR2, 0.56);
    const mR3 = mat4Create(); mat4FromTranslation(mR3, CORE_POS[0], CORE_POS[1] + bob, CORE_POS[2]); mat4RotateX(mR3, mR3, 1.08 + Math.sin(elapsed * 0.22) * 0.16); mat4RotateY(mR3, mR3, elapsed * 0.14);
    const mShards = mat4TRS([CORE_POS[0], CORE_POS[1] + bob * 0.6, CORE_POS[2]], [0, -elapsed * 0.12, 0], [1, 1, 1]);
    const mSat = mat4TRS([CORE_POS[0], CORE_POS[1] + 2.4, CORE_POS[2]], [0, elapsed * 0.06, 0], [1, 1, 1]);

    // Real-time rotating Mondstadt Windmill Sails & Gently Bobbing Lakeside Rowing Boat!
    const mSails = mat4Create();
    mat4FromTranslation(mSails, this.windmillHub.x, this.windmillHub.y, this.windmillHub.z);
    mat4RotateY(mSails, mSails, this.windmillHub.yaw);
    mat4RotateZ(mSails, mSails, -elapsed * 0.42);

    const mBoat = mat4Create();
    const boatBob = Math.sin(elapsed * 1.45) * 0.055;
    mat4FromTranslation(mBoat, this.boatAnchor.x, this.boatAnchor.y + boatBob, this.boatAnchor.z);
    mat4RotateY(mBoat, mBoat, this.boatAnchor.yaw + Math.sin(elapsed * 0.65) * 0.03);
    mat4RotateX(mBoat, mBoat, Math.sin(elapsed * 1.15) * 0.035);
    mat4RotateZ(mBoat, mBoat, Math.cos(elapsed * 1.35) * 0.045);

    const pMats = this.rpg?.active ? this.rpg.getCharacterMatrices(elapsed) : null;
    const hostNpc = this.rpg?.hostNpc || null;
    const mcNpc = this.rpg?.mcNpc || null;
    const mcMats = mcNpc ? this.rpg.getMcNpcMatrices(elapsed) : null;
    const remotePeers = this.net ? this.net.getRemotePeers(this.cameraPos, 48) : [];
    const allAvatars = [];
    if (pMats) {
      allAvatars.push({ mats: pMats, speed: this.rpg.player.speed, isLocal: true });
    }
    if (hostNpc) {
      allAvatars.push({
        mats: this.rpg.getHostNpcMatrices(elapsed),
        speed: 0,
        isLocal: false,
        isHostNpc: true,
        peer: hostNpc,
      });
    }
    for (let i = 0; i < remotePeers.length; i++) {
      const rp = remotePeers[i];
      allAvatars.push({
        mats: computeAvatarMatrices(rp, elapsed + (rp.colorIdx || 0) * 0.7),
        speed: rp.speed || 0,
        isLocal: false,
        peer: rp,
      });
    }
    this.rpgHud?.syncPeerLabels?.(remotePeers, this.viewProj, window.innerWidth, window.innerHeight, hostNpc, mcNpc);
    const broadCount = Math.max(1, Math.floor(this.instBroadleaf.count * preset.treeRatio));
    const pineCount = Math.max(1, Math.floor(this.instPine.count * preset.treeRatio));

    let monoCount = 0;
    if (this.rpg && this.rpg.monoliths.length > 0) {
      monoCount = Math.min(this.rpg.monoliths.length, this.monoInstanceCapacity);
      const packed = this.rpg.getPackedMonolithBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.monoInstanceBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, packed.subarray(0, monoCount * 10));
    }

    // ==================== PASS 0: 2048x2048 REAL-TIME SUN SHADOW MAP ====================
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.textures.texLeafArray);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowTarget.fbo);
    gl.viewport(0, 0, this.shadowTarget.size, this.shadowTarget.size);
    gl.colorMask(false, false, false, false);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(2.2, 4.0);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    // 0A. Static Terrain, Landmarks, Rotating Windmill, Core & Character into Shadow Map
    gl.useProgram(this.progShadowDepth.program);
    gl.uniformMatrix4fv(this.progShadowDepth.u.uLightViewProj, false, this.lightViewProj);
    this._drawMeshRange(this.progShadowDepth, this.meshTerrain, identity);
    this._drawMeshRange(this.progShadowDepth, this.meshLandmarks, identity);
    this._drawMeshRange(this.progShadowDepth, this.meshWindmillSails, mSails);
    this._drawMeshRange(this.progShadowDepth, this.meshBoat, mBoat);
    this._drawMeshRange(this.progShadowDepth, this.meshCore, mCore);
    this._drawMeshRange(this.progShadowDepth, this.meshRing1, mR1);
    this._drawMeshRange(this.progShadowDepth, this.meshRing2, mR2);
    this._drawMeshRange(this.progShadowDepth, this.meshRing3, mR3);
    if (allAvatars.length > 0) {
      const r = this.meshChar.ranges;
      for (let i = 0; i < allAvatars.length; i++) {
        const avMats = allAvatars[i].mats;
        this._drawMeshRange(this.progShadowDepth, this.meshChar, avMats.torso, r.torso.start, r.torso.count);
        this._drawMeshRange(this.progShadowDepth, this.meshChar, avMats.head, r.head.start, r.head.count);
        this._drawMeshRange(this.progShadowDepth, this.meshChar, avMats.armL, r.armL.start, r.armL.count);
        this._drawMeshRange(this.progShadowDepth, this.meshChar, avMats.armR, r.armR.start, r.armR.count);
        this._drawMeshRange(this.progShadowDepth, this.meshChar, avMats.legL, r.legL.start, r.legL.count);
        this._drawMeshRange(this.progShadowDepth, this.meshChar, avMats.legR, r.legR.start, r.legR.count);
        if (r.glider && avMats.glider) {
          this._drawMeshRange(this.progShadowDepth, this.meshChar, avMats.glider, r.glider.start, r.glider.count);
        }
      }
    }
    if (mcMats && this.meshMcNpc) {
      const mr = this.meshMcNpc.ranges;
      this._drawMeshRange(this.progShadowDepth, this.meshMcNpc, mcMats.torso, mr.torso.start, mr.torso.count);
      this._drawMeshRange(this.progShadowDepth, this.meshMcNpc, mcMats.head, mr.head.start, mr.head.count);
      this._drawMeshRange(this.progShadowDepth, this.meshMcNpc, mcMats.armL, mr.armL.start, mr.armL.count);
      this._drawMeshRange(this.progShadowDepth, this.meshMcNpc, mcMats.armR, mr.armR.start, mr.armR.count);
      this._drawMeshRange(this.progShadowDepth, this.meshMcNpc, mcMats.legL, mr.legL.start, mr.legL.count);
      this._drawMeshRange(this.progShadowDepth, this.meshMcNpc, mcMats.legR, mr.legR.start, mr.legR.count);
      this._drawMeshRange(this.progShadowDepth, this.meshMcNpc, mcMats.elytraL, mr.elytraL.start, mr.elytraL.count);
      this._drawMeshRange(this.progShadowDepth, this.meshMcNpc, mcMats.elytraR, mr.elytraR.start, mr.elytraR.count);
    }

    // 0B. Instanced Boulders & Karst Pillars
    gl.useProgram(this.progBoulderShadow.program);
    gl.uniformMatrix4fv(this.progBoulderShadow.u.uLightViewProj, false, this.lightViewProj);
    gl.bindVertexArray(this.instBoulders.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, this.instBoulders.vertexCount, this.instBoulders.count);

    // 0C. Alpha-Cutout Dappled Leaf Shadows for all 240 Trees!
    gl.disable(gl.CULL_FACE);
    gl.useProgram(this.progTreeShadow.program);
    gl.uniformMatrix4fv(this.progTreeShadow.u.uLightViewProj, false, this.lightViewProj);
    gl.uniform1f(this.progTreeShadow.u.uTime, elapsed);
    gl.uniform1i(this.progTreeShadow.u.uTexLeafArray, 3);
    gl.bindVertexArray(this.instBroadleaf.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, this.instBroadleaf.vertexCount, broadCount);
    gl.bindVertexArray(this.instPine.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, this.instPine.vertexCount, pineCount);
    const shrubCount = Math.max(1, Math.floor(this.instShrubs.count * preset.treeRatio));
    if (this.quality !== 'balanced') {
      gl.bindVertexArray(this.instShrubs.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.instShrubs.vertexCount, shrubCount);
    }
    gl.enable(gl.CULL_FACE);

    // 0D. Instanced Article Monoliths
    if (monoCount > 0) {
      gl.useProgram(this.progMonoShadow.program);
      gl.uniformMatrix4fv(this.progMonoShadow.u.uLightViewProj, false, this.lightViewProj);
      gl.uniform1f(this.progMonoShadow.u.uTime, elapsed);
      gl.bindVertexArray(this.meshMonolith.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.meshMonolith.vertexCount, monoCount);
    }

    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.colorMask(true, true, true, true);

    // ==================== PASS 0R: REAL-TIME STARFELL LAKE PLANAR MIRROR REFLECTION ====================
    let hasReflection = false;
    if (this.reflTarget && this.cameraPos[1] > WATER_Y + 0.15) {
      hasReflection = true;
      const savedCam = this.cameraPos;
      const reflEye = [savedCam[0], 2.0 * WATER_Y - savedCam[1], savedCam[2]];
      const reflTgt = [this.cameraTarget[0], 2.0 * WATER_Y - this.cameraTarget[1], this.cameraTarget[2]];
      mat4LookAt(reflEye, reflTgt, [0, 1, 0], this.reflView);
      mat4Multiply(this.proj, this.reflView, this.reflViewProj);
      mat4Invert(this.reflViewProj, this.reflInvViewProj);

      this.cameraPos = reflEye;
      this.clipPlaneY = WATER_Y - 0.12;
      this._bindSharedTextures();
      // Unbind reflTarget.tex from TEXTURE6 during Pass 0R to prevent WebGL2 feedback loop!
      gl.activeTexture(gl.TEXTURE6);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.reflTarget.fbo);
      gl.viewport(0, 0, this.reflTarget.w, this.reflTarget.h);
      gl.clearColor(0.05, 0.14, 0.28, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // 0R-A. Mirrored Sky Dome
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.useProgram(this.progSky.program);
      gl.uniformMatrix4fv(this.progSky.u.uInvViewProj, false, this.reflInvViewProj);
      this._bindLightingUniforms(this.progSky.u, sunDir, elapsed);
      gl.bindVertexArray(this.emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // 0R-B. Mirrored Above-Water Terrain, Landmarks, Windmill, Boat, Core & Traveler
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.useProgram(this.progScene.program);
      gl.uniformMatrix4fv(this.progScene.u.uViewProj, false, this.reflViewProj);
      gl.uniform1f(this.progScene.u.uCharSpeed, this.rpg ? this.rpg.player.speed : 0.0);
      this._bindLightingUniforms(this.progScene.u, sunDir, elapsed);
      this._drawMeshRange(this.progScene, this.meshTerrain, identity);
      this._drawMeshRange(this.progScene, this.meshLandmarks, identity);
      this._drawMeshRange(this.progScene, this.meshWindmillSails, mSails);
      this._drawMeshRange(this.progScene, this.meshBoat, mBoat);
      this._drawMeshRange(this.progScene, this.meshCore, mCore);
      this._drawMeshRange(this.progScene, this.meshRing1, mR1);
      this._drawMeshRange(this.progScene, this.meshRing2, mR2);
      if (allAvatars.length > 0) {
        const r = this.meshChar.ranges;
        for (let i = 0; i < allAvatars.length; i++) {
          const avMats = allAvatars[i].mats;
          this._drawMeshRange(this.progScene, this.meshChar, avMats.torso, r.torso.start, r.torso.count);
          this._drawMeshRange(this.progScene, this.meshChar, avMats.head, r.head.start, r.head.count);
          this._drawMeshRange(this.progScene, this.meshChar, avMats.armL, r.armL.start, r.armL.count);
          this._drawMeshRange(this.progScene, this.meshChar, avMats.armR, r.armR.start, r.armR.count);
          this._drawMeshRange(this.progScene, this.meshChar, avMats.legL, r.legL.start, r.legL.count);
          this._drawMeshRange(this.progScene, this.meshChar, avMats.legR, r.legR.start, r.legR.count);
          if (r.glider && avMats.glider) {
            this._drawMeshRange(this.progScene, this.meshChar, avMats.glider, r.glider.start, r.glider.count);
          }
        }
      }
      // 0R-C. Mirrored Trees (Sakura, Ginkgo, Emerald, Maple, Pine!)
      gl.disable(gl.CULL_FACE);
      gl.useProgram(this.progTree.program);
      gl.uniformMatrix4fv(this.progTree.u.uViewProj, false, this.reflViewProj);
      this._bindLightingUniforms(this.progTree.u, sunDir, elapsed);
      gl.bindVertexArray(this.instBroadleaf.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.instBroadleaf.vertexCount, broadCount);
      gl.bindVertexArray(this.instPine.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.instPine.vertexCount, pineCount);
      gl.enable(gl.CULL_FACE);

      this.cameraPos = savedCam;
      this.clipPlaneY = -999.0;
    }

    // ==================== PASS 1: HDR 3D OPEN-WORLD SCENE (4x HARDWARE MSAA!) ====================
    this._bindSharedTextures();
    const sceneTarget = this.msaaTarget || this.hdrTarget;
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneTarget.fbo);
    gl.viewport(0, 0, sceneTarget.w, sceneTarget.h);
    gl.clearColor(0.05, 0.14, 0.28, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 1A. Teyvat Atmospheric Sky Dome & Volumetric Cumulus Clouds
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(this.progSky.program);
    gl.uniformMatrix4fv(this.progSky.u.uInvViewProj, false, this.invViewProj);
    this._bindLightingUniforms(this.progSky.u, sunDir, elapsed);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 1B. Opaque World Geometry (Textured Terrain, Landmarks, Windmill Sails, Core, Character)
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    gl.useProgram(this.progScene.program);
    gl.uniformMatrix4fv(this.progScene.u.uViewProj, false, this.viewProj);
    gl.uniform1f(this.progScene.u.uCharSpeed, this.rpg ? this.rpg.player.speed : 0.0);
    this._bindLightingUniforms(this.progScene.u, sunDir, elapsed);

    this._drawMeshRange(this.progScene, this.meshTerrain, identity);
    this._drawMeshRange(this.progScene, this.meshLandmarks, identity);
    this._drawMeshRange(this.progScene, this.meshWindmillSails, mSails);
    this._drawMeshRange(this.progScene, this.meshBoat, mBoat);
    this._drawMeshRange(this.progScene, this.meshCore, mCore);
    this._drawMeshRange(this.progScene, this.meshRing1, mR1);
    this._drawMeshRange(this.progScene, this.meshRing2, mR2);
    this._drawMeshRange(this.progScene, this.meshRing3, mR3);
    this._drawMeshRange(this.progScene, this.meshShards, mShards);
    this._drawMeshRange(this.progScene, this.meshSatellites, mSat);

    if (allAvatars.length > 0) {
      const r = this.meshChar.ranges;
      for (let i = 0; i < allAvatars.length; i++) {
        const av = allAvatars[i];
        const avMats = av.mats;
        gl.uniform1f(this.progScene.u.uCharSpeed, av.speed);
        this._drawMeshRange(this.progScene, this.meshChar, avMats.torso, r.torso.start, r.torso.count);
        this._drawMeshRange(this.progScene, this.meshChar, avMats.head, r.head.start, r.head.count);
        this._drawMeshRange(this.progScene, this.meshChar, avMats.armL, r.armL.start, r.armL.count);
        this._drawMeshRange(this.progScene, this.meshChar, avMats.armR, r.armR.start, r.armR.count);
        this._drawMeshRange(this.progScene, this.meshChar, avMats.legL, r.legL.start, r.legL.count);
        this._drawMeshRange(this.progScene, this.meshChar, avMats.legR, r.legR.start, r.legR.count);
        if (r.companion && avMats.companion) {
          this._drawMeshRange(this.progScene, this.meshChar, avMats.companion, r.companion.start, r.companion.count);
        }
        // Solid 3D Wind Glider feathers rendered with back-face culling enabled -> ZERO Z-fighting flicker!
        if (r.glider && avMats.glider) {
          this._drawMeshRange(this.progScene, this.meshChar, avMats.glider, r.glider.start, r.glider.count);
        }
        gl.disable(gl.CULL_FACE);
        this._drawMeshRange(this.progScene, this.meshChar, avMats.torso, r.cape.start, r.cape.count);
        gl.enable(gl.CULL_FACE);
      }

      // 1B-1. Genshin Inverted-Hull Stylized Anime Ink Contour Pass on Local & Remote Online Travelers!
      gl.cullFace(gl.FRONT);
      gl.useProgram(this.progOutline.program);
      gl.uniformMatrix4fv(this.progOutline.u.uViewProj, false, this.viewProj);
      gl.uniform3fv(this.progOutline.u.uCameraPos, this.cameraPos);
      gl.uniform3fv(this.progOutline.u.uFogColor, this.palette.fogColor);
      gl.uniform1f(this.progOutline.u.uNightFactor, this.nightFactor);
      gl.uniform1f(this.progOutline.u.uOutlineWidth, 0.0140);
      for (let i = 0; i < allAvatars.length; i++) {
        const avMats = allAvatars[i].mats;
        this._drawMeshRange(this.progOutline, this.meshChar, avMats.torso, r.torso.start, r.torso.count);
        this._drawMeshRange(this.progOutline, this.meshChar, avMats.head, r.head.start, r.head.count);
        this._drawMeshRange(this.progOutline, this.meshChar, avMats.armL, r.armL.start, r.armL.count);
        this._drawMeshRange(this.progOutline, this.meshChar, avMats.armR, r.armR.start, r.armR.count);
        this._drawMeshRange(this.progOutline, this.meshChar, avMats.legL, r.legL.start, r.legL.count);
        this._drawMeshRange(this.progOutline, this.meshChar, avMats.legR, r.legR.start, r.legR.count);
        if (r.companion && avMats.companion) {
          this._drawMeshRange(this.progOutline, this.meshChar, avMats.companion, r.companion.start, r.companion.count);
        }
      }
      gl.cullFace(gl.BACK);
    }

    // 1B-1B. Minecraft Voxel Mini NPC on 630m Mount Everest Peak Deck + Crisp Pixel Contour!
    if (mcMats && this.meshMcNpc) {
      const mr = this.meshMcNpc.ranges;
      gl.useProgram(this.progScene.program);
      gl.uniform1f(this.progScene.u.uCharSpeed, 0.0);
      this._drawMeshRange(this.progScene, this.meshMcNpc, mcMats.torso, mr.torso.start, mr.torso.count);
      this._drawMeshRange(this.progScene, this.meshMcNpc, mcMats.head, mr.head.start, mr.head.count);
      this._drawMeshRange(this.progScene, this.meshMcNpc, mcMats.armL, mr.armL.start, mr.armL.count);
      this._drawMeshRange(this.progScene, this.meshMcNpc, mcMats.armR, mr.armR.start, mr.armR.count);
      this._drawMeshRange(this.progScene, this.meshMcNpc, mcMats.legL, mr.legL.start, mr.legL.count);
      this._drawMeshRange(this.progScene, this.meshMcNpc, mcMats.legR, mr.legR.start, mr.legR.count);
      this._drawMeshRange(this.progScene, this.meshMcNpc, mcMats.elytraL, mr.elytraL.start, mr.elytraL.count);
      this._drawMeshRange(this.progScene, this.meshMcNpc, mcMats.elytraR, mr.elytraR.start, mr.elytraR.count);

      gl.cullFace(gl.FRONT);
      gl.useProgram(this.progOutline.program);
      gl.uniformMatrix4fv(this.progOutline.u.uViewProj, false, this.viewProj);
      gl.uniform3fv(this.progOutline.u.uCameraPos, this.cameraPos);
      gl.uniform3fv(this.progOutline.u.uFogColor, this.palette.fogColor);
      gl.uniform1f(this.progOutline.u.uNightFactor, this.nightFactor);
      gl.uniform1f(this.progOutline.u.uOutlineWidth, 0.0110);
      this._drawMeshRange(this.progOutline, this.meshMcNpc, mcMats.torso, mr.torso.start, mr.torso.count);
      this._drawMeshRange(this.progOutline, this.meshMcNpc, mcMats.head, mr.head.start, mr.head.count);
      this._drawMeshRange(this.progOutline, this.meshMcNpc, mcMats.armL, mr.armL.start, mr.armL.count);
      this._drawMeshRange(this.progOutline, this.meshMcNpc, mcMats.armR, mr.armR.start, mr.armR.count);
      this._drawMeshRange(this.progOutline, this.meshMcNpc, mcMats.legL, mr.legL.start, mr.legL.count);
      this._drawMeshRange(this.progOutline, this.meshMcNpc, mcMats.legR, mr.legR.start, mr.legR.count);
      gl.cullFace(gl.BACK);
    }

    // 1B-1C. 3D Held Bamboo Fishing Rod & Floating Bobber (when fishing on any central river dock!)
    const fishState = this.rpg?.fishing?.getRenderState?.(elapsed) || null;
    if (fishState && this.meshFishGear) {
      const fr = this.meshFishGear.ranges;
      gl.useProgram(this.progScene.program);
      gl.uniform1f(this.progScene.u.uCharSpeed, 0.0);
      this._drawMeshRange(this.progScene, this.meshFishGear, fishState.rodMatrix, fr.rod.start, fr.rod.count);
      if (fishState.bobberMatrix) {
        this._drawMeshRange(this.progScene, this.meshFishGear, fishState.bobberMatrix, fr.bobber.start, fr.bobber.count);
      }
    }

    // 1B-2. Instanced Triplanar-Textured Mossy Boulders & Karst Pillars
    gl.useProgram(this.progBoulder.program);
    gl.uniformMatrix4fv(this.progBoulder.u.uViewProj, false, this.viewProj);
    this._bindLightingUniforms(this.progBoulder.u, sunDir, elapsed);
    gl.bindVertexArray(this.instBoulders.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, this.instBoulders.vertexCount, this.instBoulders.count);

    // 1B-3. 240 Alpha-Cutout Hand-Painted Leaf-Card Trees (double-sided cards!)
    gl.disable(gl.CULL_FACE);
    gl.useProgram(this.progTree.program);
    gl.uniformMatrix4fv(this.progTree.u.uViewProj, false, this.viewProj);
    this._bindLightingUniforms(this.progTree.u, sunDir, elapsed);
    gl.bindVertexArray(this.instBroadleaf.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, this.instBroadleaf.vertexCount, broadCount);
    gl.bindVertexArray(this.instPine.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, this.instPine.vertexCount, pineCount);
    gl.bindVertexArray(this.instShrubs.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, this.instShrubs.vertexCount, shrubCount);
    const reedCount = Math.max(1, Math.floor(this.instReeds.count * preset.treeRatio));
    gl.bindVertexArray(this.instReeds.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, this.instReeds.vertexCount, reedCount);

    // 1B-4. 16,000 Slender Ground-Blended Grass & Wildflower Tufts Receiving Sun Shadows
    const grassCount = Math.floor(this.instGrass.count * preset.grassRatio);
    if (grassCount > 0) {
      gl.useProgram(this.progGrass.program);
      gl.uniformMatrix4fv(this.progGrass.u.uViewProj, false, this.viewProj);
      const pPos = this.rpg?.active ? [this.rpg.player.x, this.rpg.player.y, this.rpg.player.z] : [9999, 0, 9999];
      gl.uniform3fv(this.progGrass.u.uPlayerPos, pPos);
      gl.uniform1f(this.progGrass.u.uFadeStart, preset.grassFade[0]);
      gl.uniform1f(this.progGrass.u.uFadeEnd, preset.grassFade[1]);
      this._bindLightingUniforms(this.progGrass.u, sunDir, elapsed);
      gl.bindVertexArray(this.instGrass.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.instGrass.vertexCount, grassCount);
    }

    // 1B-4B. Living GPU-Animated Soaring Birds & Fluttering Teyvat Butterflies!
    gl.useProgram(this.progWildlife.program);
    gl.uniformMatrix4fv(this.progWildlife.u.uViewProj, false, this.viewProj);
    gl.uniform3fv(this.progWildlife.u.uCameraPos, this.cameraPos);
    gl.uniform3fv(this.progWildlife.u.uSunColor, this.palette.sunColor);
    gl.uniform3fv(this.progWildlife.u.uFogColor, this.palette.fogColor);
    gl.uniform1f(this.progWildlife.u.uNightFactor, this.nightFactor);
    gl.uniform1f(this.progWildlife.u.uTime, elapsed);
    gl.bindVertexArray(this.instWildlife.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, this.instWildlife.vertexCount, this.instWildlife.count);

    // 1B-4C. 18 Underwater Swimming Koi Fish (drawn before transparent water so caustics refract over them!)
    gl.useProgram(this.progKoi.program);
    gl.uniformMatrix4fv(this.progKoi.u.uViewProj, false, this.viewProj);
    gl.uniform1f(this.progKoi.u.uTime, elapsed);
    gl.uniform1f(this.progKoi.u.uNightFactor, this.nightFactor);
    gl.bindVertexArray(this.instKoi.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, this.instKoi.vertexCount, this.instKoi.count);
    gl.enable(gl.CULL_FACE);

    // 1B-5. 72 Article Waypoint Monoliths
    if (monoCount > 0) {
      gl.useProgram(this.progMonolith.program);
      gl.uniformMatrix4fv(this.progMonolith.u.uViewProj, false, this.viewProj);
      this._bindLightingUniforms(this.progMonolith.u, sunDir, elapsed);
      gl.bindVertexArray(this.meshMonolith.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.meshMonolith.vertexCount, monoCount);
    }

    // ==================== PASS 1C: CRYSTAL LAKE WATER & FX ====================
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);

    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.progWater.program);
    gl.uniformMatrix4fv(this.progWater.u.uViewProj, false, this.viewProj);
    if (this.progWater.u.uHasReflection) gl.uniform1f(this.progWater.u.uHasReflection, hasReflection ? 1.0 : 0.0);
    const waterPlayerPos = this.rpg?.active ? [this.rpg.player.x, this.rpg.player.y, this.rpg.player.z] : [9999, 99, 9999];
    if (this.progWater.u.uPlayerPos) gl.uniform3fv(this.progWater.u.uPlayerPos, waterPlayerPos);
    if (this.progWater.u.uBobberPos) {
      gl.uniform4fv(this.progWater.u.uBobberPos, fishState ? fishState.bobberRipple : [0, 0, 0, 0]);
    }
    this._bindLightingUniforms(this.progWater.u, sunDir, elapsed);
    gl.bindVertexArray(this.meshWater.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.meshWater.vertexCount);

    // 1C-1B. 3D Curved Taut Fishing Line (rod tip -> floating bobber over Starfell Lake!)
    if (fishState && fishState.lineOut && this.progFishLine) {
      gl.useProgram(this.progFishLine.program);
      gl.uniformMatrix4fv(this.progFishLine.u.uViewProj, false, this.viewProj);
      gl.uniform4fv(
        this.progFishLine.u.uColor,
        fishState.taut ? [1.0, 0.92, 0.55, 0.95] : [0.92, 0.97, 1.0, 0.82]
      );
      gl.bindVertexArray(this.fishLineVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.fishLineBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, fishState.lineVerts);
      gl.drawArrays(gl.LINE_STRIP, 0, 16);
      gl.bindVertexArray(null);
    }

    if (allAvatars.length > 0) {
      gl.useProgram(this.progShadow.program);
      gl.uniformMatrix4fv(this.progShadow.u.uViewProj, false, this.viewProj);
      gl.bindVertexArray(this.shadowVao);
      if (this.rpg?.active) {
        const sh = this.rpg.getShadowData();
        gl.uniform3fv(this.progShadow.u.uShadowPos, sh.pos);
        gl.uniform1f(this.progShadow.u.uShadowScale, sh.scale);
        gl.uniform1f(this.progShadow.u.uShadowAlpha, sh.alpha);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
      if (hostNpc) {
        gl.uniform3fv(this.progShadow.u.uShadowPos, [hostNpc.x, hostNpc.y + 0.04, hostNpc.z]);
        gl.uniform1f(this.progShadow.u.uShadowScale, 0.95);
        gl.uniform1f(this.progShadow.u.uShadowAlpha, 0.55);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
      if (mcNpc) {
        gl.uniform3fv(this.progShadow.u.uShadowPos, [mcNpc.x, mcNpc.y + 0.04, mcNpc.z]);
        gl.uniform1f(this.progShadow.u.uShadowScale, 0.72);
        gl.uniform1f(this.progShadow.u.uShadowAlpha, 0.52);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
      for (let i = 0; i < remotePeers.length; i++) {
        const rp = remotePeers[i];
        const gy = sampleSupportHeight(rp.x, rp.z, rp.y);
        const h = Math.max(0, rp.y - gy);
        if (h > 24.0) continue;
        gl.uniform3fv(this.progShadow.u.uShadowPos, [rp.x, gy + 0.04, rp.z]);
        gl.uniform1f(this.progShadow.u.uShadowScale, clamp(0.95 - h * 0.14, 0.35, 0.95));
        gl.uniform1f(this.progShadow.u.uShadowAlpha, clamp(0.55 - h * 0.12, 0.08, 0.55));
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
    }

    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    if (this.updraftCount > 0) {
      gl.useProgram(this.progUpdraft.program);
      gl.uniformMatrix4fv(this.progUpdraft.u.uViewProj, false, this.viewProj);
      gl.uniform1f(this.progUpdraft.u.uTime, elapsed);
      gl.uniform1f(this.progUpdraft.u.uNightFactor, this.nightFactor);
      gl.bindVertexArray(this.updraftVao);
      gl.drawArrays(gl.TRIANGLES, 0, this.updraftCount);
    }
    if (this.lightShaftCount > 0) {
      gl.useProgram(this.progLightShaft.program);
      gl.uniformMatrix4fv(this.progLightShaft.u.uViewProj, false, this.viewProj);
      gl.uniform3fv(this.progLightShaft.u.uCameraPos, this.cameraPos);
      gl.uniform3fv(this.progLightShaft.u.uSunColor, this.palette.sunColor);
      gl.uniform1f(this.progLightShaft.u.uTime, elapsed);
      gl.uniform1f(this.progLightShaft.u.uNightFactor, this.nightFactor);
      gl.bindVertexArray(this.lightShaftVao);
      gl.drawArrays(gl.TRIANGLES, 0, this.lightShaftCount);
    }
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

    gl.useProgram(this.progNiagara.program);
    gl.uniformMatrix4fv(this.progNiagara.u.uViewProj, false, this.viewProj);
    gl.uniform3fv(this.progNiagara.u.uCameraPos, this.cameraPos);
    gl.uniform1f(this.progNiagara.u.uTime, elapsed);
    gl.uniform1f(this.progNiagara.u.uNightFactor, this.nightFactor);
    gl.bindVertexArray(this.particleVao);
    gl.drawArrays(gl.POINTS, 0, Math.floor(this.particleCount * preset.particleRatio));

    gl.depthMask(true);
    gl.disable(gl.BLEND);

    // Resolve 4x Hardware MSAA Renderbuffer into hdrTarget texture (razor-sharp zero-blur edges!)
    if (this.msaaTarget) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msaaTarget.fbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.hdrTarget.fbo);
      gl.blitFramebuffer(0, 0, this.msaaTarget.w, this.msaaTarget.h, 0, 0, this.hdrTarget.w, this.hdrTarget.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    }

    // ==================== PASS 2-5: BLOOM -> GOD-RAYS + ACES -> FXAA 3.11 ====================
    gl.disable(gl.DEPTH_TEST);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fbo);
    gl.viewport(0, 0, this.bloomA.w, this.bloomA.h);
    gl.useProgram(this.progBright.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.hdrTarget.tex);
    gl.uniform1i(this.progBright.u.uScene, 0);
    gl.uniform1f(this.progBright.u.uThreshold, 1.32 - 0.48 * this.nightFactor);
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

    // Project Sun position to screen UV for crepuscular volumetric God-Rays
    const swx = this.cameraPos[0] + sunDir[0] * 220.0;
    const swy = this.cameraPos[1] + sunDir[1] * 220.0;
    const swz = this.cameraPos[2] + sunDir[2] * 220.0;
    const scx = this.viewProj[0] * swx + this.viewProj[4] * swy + this.viewProj[8] * swz + this.viewProj[12];
    const scy = this.viewProj[1] * swx + this.viewProj[5] * swy + this.viewProj[9] * swz + this.viewProj[13];
    const scw = this.viewProj[3] * swx + this.viewProj[7] * swy + this.viewProj[11] * swz + this.viewProj[15];
    const camFwdX = this.cameraTarget[0] - this.cameraPos[0];
    const camFwdY = this.cameraTarget[1] - this.cameraPos[1];
    const camFwdZ = this.cameraTarget[2] - this.cameraPos[2];
    const camLen = Math.hypot(camFwdX, camFwdY, camFwdZ) || 1;
    const sunForward = clamp((camFwdX * sunDir[0] + camFwdY * sunDir[1] + camFwdZ * sunDir[2]) / camLen, 0.0, 1.0);
    const sunScreenU = scw > 0.01 ? (scx / scw) * 0.5 + 0.5 : 0.5;
    const sunScreenV = scw > 0.01 ? (scy / scw) * 0.5 + 0.5 : 0.5;

    // Pass 4: Composite (Bloom + Volumetric Sun God-Rays + Split-Tone Genshin ACES) -> ldrTarget
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ldrTarget.fbo);
    gl.viewport(0, 0, this.ldrTarget.w, this.ldrTarget.h);
    gl.useProgram(this.progComposite.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.hdrTarget.tex);
    gl.uniform1i(this.progComposite.u.uScene, 0);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomA.tex);
    gl.uniform1i(this.progComposite.u.uBloom, 6);
    gl.uniform3fv(this.progComposite.u.uSunColor, this.palette.sunColor);
    gl.uniform2f(this.progComposite.u.uSunScreenUv, sunScreenU, sunScreenV);
    gl.uniform1f(this.progComposite.u.uSunForward, sunForward);
    gl.uniform1f(this.progComposite.u.uExposure, this.exposure);
    gl.uniform1f(this.progComposite.u.uBloomIntensity, this.bloomIntensity);
    gl.uniform1f(this.progComposite.u.uNightFactor, this.nightFactor);
    gl.uniform1f(this.progComposite.u.uReaderDim, this.readerDim);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Pass 5: Crisp FXAA 3.11 Edge Smoothing -> Default Screen Framebuffer!
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.progFxaa.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.ldrTarget.tex);
    gl.uniform1i(this.progFxaa.u.uLdr, 0);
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
