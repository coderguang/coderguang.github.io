/**
 * UE5Engine — Real-Time WebGL2 Multi-Pass HDR Renderer
 * Renders: Volumetric Sky, Nanite Canyon + Lumen Mirror Pool, Server Core + Titanium Gyro Rings,
 * 5 Orbiting Distributed Server Cluster Satellites + Animated RPC Energy Conduits, Niagara Particles, Bloom & ACES Filmic.
 */

import {
  vec3, clamp, lerp, damp,
  mat4Identity, mat4Perspective, mat4LookAt, mat4Multiply, mat4TRS, mat4Invert,
} from './ue5-math.js';
import {
  buildCanyonWorld, buildServerCore, buildGyroRing,
  buildOrbitalShards, buildClusterSatellites, buildNiagaraParticles,
} from './ue5-geometry.js';
import {
  FULLSCREEN_VERT, SKY_FRAG, SCENE_VERT, SCENE_FRAG,
  NIAGARA_VERT, NIAGARA_FRAG, BRIGHTPASS_FRAG, BLUR_FRAG, COMPOSITE_FRAG,
} from './ue5-shaders.js';

export const VIEW_MODES = [
  { id: 0, key: 'lit', label: 'LIT · LUMEN PBR', badge: 'LIT' },
  { id: 1, key: 'nanite', label: 'NANITE · CLUSTERS', badge: 'NANITE' },
  { id: 2, key: 'wireframe', label: 'BRUSH · WIREFRAME', badge: 'WIRE' },
  { id: 3, key: 'detail', label: 'DETAIL LIGHTING', badge: 'CLAY' },
  { id: 4, key: 'lumen', label: 'LUMEN · GI BUFFER', badge: 'LUMEN' },
];

export const QUALITY_PRESETS = {
  epic: { label: 'EPIC', maxDpr: 2.0, particleDensity: 1.0, bloomScale: 0.5 },
  high: { label: 'HIGH', maxDpr: 1.5, particleDensity: 0.72, bloomScale: 0.45 },
  balanced: { label: 'BALANCED', maxDpr: 1.0, particleDensity: 0.45, bloomScale: 0.35 },
};

const CAMERA_KEYFRAMES = [
  { t: 0.0,  eye: [-5.6, 3.3, 18.2], target: [-2.4, 4.9, 0.0], fov: 50 },
  { t: 0.26, eye: [11.6, 7.2, 13.0], target: [0.0, 5.2, 0.0],  fov: 46 },
  { t: 0.52, eye: [15.0, 4.2, -8.2], target: [0.4, 4.6, 0.5],  fov: 54 },
  { t: 0.78, eye: [-13.8, 11.4, -13.8], target: [0.0, 4.0, 0.0], fov: 48 },
  { t: 1.0,  eye: [0.0, 14.8, 25.0], target: [0.0, 4.5, 0.0],  fov: 52 },
];

export class UE5Engine {
  constructor(canvas, onTelemetry = null) {
    this.canvas = canvas;
    this.onTelemetry = onTelemetry;
    this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!this.gl) throw new Error('WebGL2 unavailable');

    this.hasFloatFBO = !!this.gl.getExtension('EXT_color_buffer_float');
    this.gl.getExtension('OES_texture_float_linear');

    this.viewMode = 0;
    this.quality = 'high';
    this.exposure = 1.14;
    this.bloomIntensity = 0.74;
    this.sunElevation = 0.25;
    this.sunAzimuth = 0.68;
    this.freeCam = false;
    this.readerDim = 0.0;
    this.scrollProgress = 0;
    this.time = 0;
    this.paused = false;

    this.pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    this.orbit = { yaw: -0.32, pitch: 0.16, radius: 18.5, tyaw: -0.32, tpitch: 0.16, tradius: 18.5 };
    this.orbitTarget = vec3(0, 5.0, 0);
    this.dragging = false;
    this.lastDrag = { x: 0, y: 0 };
    this.keys = new Set();

    this.camEye = vec3(-5.6, 3.3, 18.2);
    this.camTarget = vec3(-2.4, 4.9, 0.0);
    this.camFov = 50;
    this.corePos = vec3(0, 5.4, 0);

    this.matProj = new Float32Array(16);
    this.matView = new Float32Array(16);
    this.matViewProj = new Float32Array(16);
    this.matInvViewProj = new Float32Array(16);
    this.matModel = new Float32Array(16);

    this.triangleCount = 0;
    this.drawCalls = 0;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.lastTime = performance.now();
    this.lastTelemetryPush = performance.now();

    this._initShaders();
    this._initMeshes();
    this._initFBOs();
    this._bindEvents();
    this.resize();
  }

  _compileShader(type, source) {
    const gl = this.gl;
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error(`Shader compile error: ${log}`);
    }
    return s;
  }

  _createProgram(vsSrc, fsSrc) {
    const gl = this.gl;
    const p = gl.createProgram();
    const vs = this._compileShader(gl.VERTEX_SHADER, vsSrc);
    const fs = this._compileShader(gl.FRAGMENT_SHADER, fsSrc);
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(p);
      gl.deleteProgram(p);
      throw new Error(`Program link error: ${log}`);
    }
    return p;
  }

  _getUniforms(prog, names) {
    const u = {};
    for (const n of names) u[n] = this.gl.getUniformLocation(prog, n);
    return u;
  }

  _initShaders() {
    this.progSky = this._createProgram(FULLSCREEN_VERT, SKY_FRAG);
    this.uSky = this._getUniforms(this.progSky, ['uInvViewProj', 'uCameraPos', 'uSunDir', 'uCorePos', 'uTime', 'uViewMode']);

    this.progScene = this._createProgram(SCENE_VERT, SCENE_FRAG);
    this.uScene = this._getUniforms(this.progScene, ['uModel', 'uViewProj', 'uCameraPos', 'uSunDir', 'uCorePos', 'uTime', 'uViewMode']);

    this.progNiagara = this._createProgram(NIAGARA_VERT, NIAGARA_FRAG);
    this.uNiagara = this._getUniforms(this.progNiagara, ['uViewProj', 'uCorePos', 'uPointer', 'uTime', 'uPixelRatio', 'uDensityScale']);

    this.progBright = this._createProgram(FULLSCREEN_VERT, BRIGHTPASS_FRAG);
    this.uBright = this._getUniforms(this.progBright, ['uScene', 'uThreshold']);

    this.progBlur = this._createProgram(FULLSCREEN_VERT, BLUR_FRAG);
    this.uBlur = this._getUniforms(this.progBlur, ['uTex', 'uDirection', 'uTexelSize']);

    this.progComp = this._createProgram(FULLSCREEN_VERT, COMPOSITE_FRAG);
    this.uComp = this._getUniforms(this.progComp, ['uScene', 'uBloom', 'uBloomIntensity', 'uExposure', 'uTime', 'uViewMode']);

    this.emptyVao = this.gl.createVertexArray();
  }

  _uploadMesh(data) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const bindAttr = (loc, arr, size) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    };
    bindAttr(0, data.positions, 3);
    bindAttr(1, data.normals, 3);
    bindAttr(2, data.barycentric, 3);
    bindAttr(3, data.meta, 4);
    gl.bindVertexArray(null);
    return { vao, vertexCount: data.vertexCount, triangleCount: data.triangleCount };
  }

  _initMeshes() {
    const canyonData = buildCanyonWorld(112, 128);
    const coreData = buildServerCore(1.92, 3);
    const ring1Data = buildGyroRing(3.45, 0.11, 72, 6, 4000);
    const ring2Data = buildGyroRing(4.55, 0.13, 80, 6, 4200);
    const ring3Data = buildGyroRing(5.65, 0.095, 88, 6, 4400);
    const shardsData = buildOrbitalShards(16, 3.15);
    const clusterData = buildClusterSatellites(5);

    this.meshes = {
      canyon: this._uploadMesh(canyonData),
      core: this._uploadMesh(coreData),
      ring1: this._uploadMesh(ring1Data),
      ring2: this._uploadMesh(ring2Data),
      ring3: this._uploadMesh(ring3Data),
      shards: this._uploadMesh(shardsData),
      cluster: this._uploadMesh(clusterData),
    };

    this.triangleCount = Object.values(this.meshes).reduce((acc, m) => acc + m.triangleCount, 0);

    const gl = this.gl;
    const pData = buildNiagaraParticles(3600);
    this.niagaraVao = gl.createVertexArray();
    gl.bindVertexArray(this.niagaraVao);
    const pBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pBuf);
    gl.bufferData(gl.ARRAY_BUFFER, pData.seeds, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.niagaraCount = pData.count;
  }

  _createColorTarget(w, h, withDepth = false) {
    const gl = this.gl;
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, this.hasFloatFBO ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, this.hasFloatFBO ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

    let depthRb = null;
    if (withDepth) {
      depthRb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, depthRb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, depthRb, w, h };
  }

  _destroyTarget(t) {
    if (!t) return;
    const gl = this.gl;
    gl.deleteFramebuffer(t.fbo);
    gl.deleteTexture(t.tex);
    if (t.depthRb) gl.deleteRenderbuffer(t.depthRb);
  }

  _initFBOs() { this.sceneTarget = null; this.bloomA = null; this.bloomB = null; }

  resize() {
    const preset = QUALITY_PRESETS[this.quality] || QUALITY_PRESETS.high;
    const dpr = Math.min(window.devicePixelRatio || 1, preset.maxDpr);
    const w = Math.max(2, Math.floor(window.innerWidth * dpr));
    const h = Math.max(2, Math.floor(window.innerHeight * dpr));
    if (this.canvas.width === w && this.canvas.height === h && this.sceneTarget) return;

    this.dpr = dpr;
    this.canvas.width = w;
    this.canvas.height = h;
    this.width = w;
    this.height = h;

    this._destroyTarget(this.sceneTarget);
    this._destroyTarget(this.bloomA);
    this._destroyTarget(this.bloomB);

    const bw = Math.max(2, Math.floor(w * preset.bloomScale));
    const bh = Math.max(2, Math.floor(h * preset.bloomScale));
    this.sceneTarget = this._createColorTarget(w, h, true);
    this.bloomA = this._createColorTarget(bw, bh, false);
    this.bloomB = this._createColorTarget(bw, bh, false);
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('pointermove', (e) => {
      this.pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      this.pointer.ty = -(e.clientY / window.innerHeight) * 2 + 1;
      if (this.freeCam && this.dragging) {
        this.orbit.tyaw -= (e.clientX - this.lastDrag.x) * 0.006;
        this.orbit.tpitch = clamp(this.orbit.tpitch + (e.clientY - this.lastDrag.y) * 0.005, -0.18, 1.15);
        this.lastDrag.x = e.clientX;
        this.lastDrag.y = e.clientY;
      }
    });
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.freeCam) return;
      this.dragging = true;
      this.lastDrag.x = e.clientX;
      this.lastDrag.y = e.clientY;
    });
    window.addEventListener('pointerup', () => { this.dragging = false; });
    this.canvas.addEventListener('wheel', (e) => {
      if (!this.freeCam) return;
      e.preventDefault();
      this.orbit.tradius = clamp(this.orbit.tradius + e.deltaY * 0.015, 7.5, 42.0);
    }, { passive: false });
    window.addEventListener('keydown', (e) => { if (this.freeCam) this.keys.add(e.key.toLowerCase()); });
    window.addEventListener('keyup', (e) => { this.keys.delete(e.key.toLowerCase()); });
    document.addEventListener('visibilitychange', () => {
      this.paused = document.hidden;
      if (!this.paused) this.lastTime = performance.now();
    });
  }

  setViewMode(modeId) { this.viewMode = clamp(modeId, 0, VIEW_MODES.length - 1); }

  setQuality(presetKey) {
    if (!QUALITY_PRESETS[presetKey]) return;
    this.quality = presetKey;
    this.sceneTarget = null;
    this.resize();
  }

  setFreeCam(enabled) {
    this.freeCam = !!enabled;
    if (this.freeCam) {
      const dx = this.camEye[0] - this.orbitTarget[0];
      const dy = this.camEye[1] - this.orbitTarget[1];
      const dz = this.camEye[2] - this.orbitTarget[2];
      const r = Math.hypot(dx, dy, dz);
      this.orbit.radius = this.orbit.tradius = clamp(r, 9, 36);
      this.orbit.yaw = this.orbit.tyaw = Math.atan2(dx, dz);
      this.orbit.pitch = this.orbit.tpitch = clamp(Math.asin(clamp(dy / Math.max(r, 0.01), -1, 1)), -0.1, 1.0);
    }
  }

  setScrollProgress(p) { this.scrollProgress = clamp(p, 0, 1); }

  _sampleCameraKeyframes(p) {
    const kf = CAMERA_KEYFRAMES;
    for (let i = 0; i < kf.length - 1; i++) {
      const a = kf[i], b = kf[i + 1];
      if (p >= a.t && p <= b.t) {
        const u = (p - a.t) / Math.max(b.t - a.t, 0.0001);
        const s = u * u * (3 - 2 * u);
        return {
          eye: [lerp(a.eye[0], b.eye[0], s), lerp(a.eye[1], b.eye[1], s), lerp(a.eye[2], b.eye[2], s)],
          target: [lerp(a.target[0], b.target[0], s), lerp(a.target[1], b.target[1], s), lerp(a.target[2], b.target[2], s)],
          fov: lerp(a.fov, b.fov, s),
        };
      }
    }
    const last = kf[kf.length - 1];
    return { eye: [...last.eye], target: [...last.target], fov: last.fov };
  }

  _updateCamera(dt) {
    this.pointer.x = damp(this.pointer.x, this.pointer.tx, 5.5, dt);
    this.pointer.y = damp(this.pointer.y, this.pointer.ty, 5.5, dt);
    this.corePos[1] = 5.45 + Math.sin(this.time * 1.15) * 0.30;

    if (this.freeCam) {
      const speed = dt * 1.6;
      if (this.keys.has('a')) this.orbit.tyaw -= speed;
      if (this.keys.has('d')) this.orbit.tyaw += speed;
      if (this.keys.has('w')) this.orbit.tradius = clamp(this.orbit.tradius - dt * 12, 7.5, 42);
      if (this.keys.has('s')) this.orbit.tradius = clamp(this.orbit.tradius + dt * 12, 7.5, 42);
      if (this.keys.has('q')) this.orbit.tpitch = clamp(this.orbit.tpitch - speed * 0.6, -0.18, 1.15);
      if (this.keys.has('e')) this.orbit.tpitch = clamp(this.orbit.tpitch + speed * 0.6, -0.18, 1.15);

      this.orbit.yaw = damp(this.orbit.yaw, this.orbit.tyaw, 8, dt);
      this.orbit.pitch = damp(this.orbit.pitch, this.orbit.tpitch, 8, dt);
      this.orbit.radius = damp(this.orbit.radius, this.orbit.tradius, 8, dt);

      const cp = Math.cos(this.orbit.pitch);
      this.camEye[0] = damp(this.camEye[0], this.orbitTarget[0] + Math.sin(this.orbit.yaw) * cp * this.orbit.radius, 10, dt);
      this.camEye[1] = damp(this.camEye[1], Math.max(0.8, this.orbitTarget[1] + Math.sin(this.orbit.pitch) * this.orbit.radius), 10, dt);
      this.camEye[2] = damp(this.camEye[2], this.orbitTarget[2] + Math.cos(this.orbit.yaw) * cp * this.orbit.radius, 10, dt);
      this.camTarget[0] = damp(this.camTarget[0], this.orbitTarget[0], 8, dt);
      this.camTarget[1] = damp(this.camTarget[1], this.orbitTarget[1], 8, dt);
      this.camTarget[2] = damp(this.camTarget[2], this.orbitTarget[2], 8, dt);
      this.camFov = damp(this.camFov, 50, 6, dt);
    } else {
      const sample = this._sampleCameraKeyframes(this.scrollProgress);
      const heroShiftX = window.innerWidth < 960 ? 0.0 : sample.target[0];
      this.camEye[0] = damp(this.camEye[0], sample.eye[0] + Math.sin(this.time * 0.25) * 0.45 + this.pointer.x * 1.45, 3.8, dt);
      this.camEye[1] = damp(this.camEye[1], sample.eye[1] + Math.cos(this.time * 0.31) * 0.22 + this.pointer.y * 0.72, 3.8, dt);
      this.camEye[2] = damp(this.camEye[2], sample.eye[2], 3.8, dt);
      this.camTarget[0] = damp(this.camTarget[0], heroShiftX + this.pointer.x * 0.35, 4.2, dt);
      this.camTarget[1] = damp(this.camTarget[1], sample.target[1] + this.pointer.y * 0.25, 4.2, dt);
      this.camTarget[2] = damp(this.camTarget[2], sample.target[2], 4.2, dt);
      this.camFov = damp(this.camFov, sample.fov, 4.0, dt);
    }

    mat4Perspective((this.camFov * Math.PI) / 180, this.width / Math.max(this.height, 1), 0.2, 220.0, this.matProj);
    mat4LookAt(this.camEye, this.camTarget, [0, 1, 0], this.matView);
    mat4Multiply(this.matProj, this.matView, this.matViewProj);
    mat4Invert(this.matViewProj, this.matInvViewProj);
  }

  _drawMesh(mesh, modelMat) {
    const gl = this.gl;
    gl.uniformMatrix4fv(this.uScene.uModel, false, modelMat);
    gl.bindVertexArray(mesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.vertexCount);
    this.drawCalls++;
  }

  renderFrame(now) {
    const dt = Math.min((now - this.lastTime) * 0.001, 0.05);
    this.lastTime = now;
    if (!this.paused) {
      this.time += dt;
      this._updateCamera(dt);
      this._renderPass();
    }

    this.fpsAccum += dt;
    this.fpsFrames++;
    if (now - this.lastTelemetryPush > 280 && this.onTelemetry) {
      const avgDt = this.fpsAccum / Math.max(this.fpsFrames, 1);
      this.onTelemetry({
        fps: clamp(Math.round(1 / Math.max(avgDt, 0.0001)), 1, 240),
        frameMs: (avgDt * 1000).toFixed(1),
        triangles: this.triangleCount,
        drawCalls: this.drawCalls,
        altitude: (this.camEye[1] * 14.2 + 88).toFixed(1),
        fov: this.camFov.toFixed(0),
      });
      this.fpsAccum = 0;
      this.fpsFrames = 0;
      this.lastTelemetryPush = now;
    }

    this._raf = requestAnimationFrame((t) => this.renderFrame(t));
  }

  _renderPass() {
    const gl = this.gl;
    this.drawCalls = 0;
    const sunDir = [
      Math.cos(this.sunElevation) * Math.sin(this.sunAzimuth),
      Math.sin(this.sunElevation),
      -Math.cos(this.sunElevation) * Math.cos(this.sunAzimuth),
    ];

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneTarget.fbo);
    gl.viewport(0, 0, this.sceneTarget.w, this.sceneTarget.h);
    gl.clearColor(0.01, 0.015, 0.025, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 1A. Sky
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(this.progSky);
    gl.uniformMatrix4fv(this.uSky.uInvViewProj, false, this.matInvViewProj);
    gl.uniform3fv(this.uSky.uCameraPos, this.camEye);
    gl.uniform3fv(this.uSky.uSunDir, sunDir);
    gl.uniform3fv(this.uSky.uCorePos, this.corePos);
    gl.uniform1f(this.uSky.uTime, this.time);
    gl.uniform1i(this.uSky.uViewMode, this.viewMode);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.drawCalls++;

    // 1B. 3D World
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    gl.useProgram(this.progScene);
    gl.uniformMatrix4fv(this.uScene.uViewProj, false, this.matViewProj);
    gl.uniform3fv(this.uScene.uCameraPos, this.camEye);
    gl.uniform3fv(this.uScene.uSunDir, sunDir);
    gl.uniform3fv(this.uScene.uCorePos, this.corePos);
    gl.uniform1f(this.uScene.uTime, this.time);
    gl.uniform1i(this.uScene.uViewMode, this.viewMode);

    mat4Identity(this.matModel);
    this._drawMesh(this.meshes.canyon, this.matModel);

    mat4TRS(this.corePos, [this.time * 0.22, this.time * 0.34, this.time * 0.14], [1, 1, 1], this.matModel);
    this._drawMesh(this.meshes.core, this.matModel);

    mat4TRS(this.corePos, [0.42 + this.time * 0.28, this.time * 0.18, 0.25], [1, 1, 1], this.matModel);
    this._drawMesh(this.meshes.ring1, this.matModel);

    mat4TRS(this.corePos, [-0.55 + Math.sin(this.time * 0.22) * 0.25, -this.time * 0.24, 0.65 + this.time * 0.15], [1, 1, 1], this.matModel);
    this._drawMesh(this.meshes.ring2, this.matModel);

    mat4TRS(this.corePos, [0.18, this.time * 0.12, -0.38 - this.time * 0.11], [1, 1, 1], this.matModel);
    this._drawMesh(this.meshes.ring3, this.matModel);

    mat4TRS(this.corePos, [Math.sin(this.time * 0.3) * 0.08, -this.time * 0.19, Math.cos(this.time * 0.25) * 0.06], [1, 1, 1], this.matModel);
    this._drawMesh(this.meshes.shards, this.matModel);

    // Distributed Server Cluster Satellites + Animated RPC Conduits
    mat4TRS(this.corePos, [0, this.time * 0.085, 0], [1, 1, 1], this.matModel);
    this._drawMesh(this.meshes.cluster, this.matModel);

    // 1C. Niagara GPU Particles
    if (this.viewMode === 0 || this.viewMode === 2 || this.viewMode === 4) {
      const preset = QUALITY_PRESETS[this.quality] || QUALITY_PRESETS.high;
      gl.disable(gl.CULL_FACE);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);

      gl.useProgram(this.progNiagara);
      gl.uniformMatrix4fv(this.uNiagara.uViewProj, false, this.matViewProj);
      gl.uniform3fv(this.uNiagara.uCorePos, this.corePos);
      gl.uniform2f(this.uNiagara.uPointer, this.pointer.x, this.pointer.y);
      gl.uniform1f(this.uNiagara.uTime, this.time);
      gl.uniform1f(this.uNiagara.uPixelRatio, this.dpr);
      gl.uniform1f(this.uNiagara.uDensityScale, preset.particleDensity);

      gl.bindVertexArray(this.niagaraVao);
      gl.drawArrays(gl.POINTS, 0, this.niagaraCount);
      this.drawCalls++;

      gl.disable(gl.BLEND);
      gl.depthMask(true);
    }

    // 2. Bright-Pass
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fbo);
    gl.viewport(0, 0, this.bloomA.w, this.bloomA.h);
    gl.useProgram(this.progBright);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTarget.tex);
    gl.uniform1i(this.uBright.uScene, 0);
    gl.uniform1f(this.uBright.uThreshold, this.hasFloatFBO ? 0.85 : 0.62);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.drawCalls++;

    // 3. Separable Gaussian Blur (2 passes)
    gl.useProgram(this.progBlur);
    gl.uniform1i(this.uBlur.uTex, 0);
    gl.uniform2f(this.uBlur.uTexelSize, 1.0 / this.bloomA.w, 1.0 / this.bloomA.h);
    for (let iter = 0; iter < 2; iter++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomB.fbo);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomA.tex);
      gl.uniform2f(this.uBlur.uDirection, 1.0 + iter * 0.75, 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fbo);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomB.tex);
      gl.uniform2f(this.uBlur.uDirection, 0.0, 1.0 + iter * 0.75);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.drawCalls += 2;
    }

    // 4. Composite (ACES + Anamorphic Flare + Chromatic Aberration)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(this.progComp);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTarget.tex);
    gl.uniform1i(this.uComp.uScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomA.tex);
    gl.uniform1i(this.uComp.uBloom, 1);
    gl.uniform1f(this.uComp.uBloomIntensity, this.bloomIntensity);
    gl.uniform1f(this.uComp.uExposure, this.exposure * (1.0 - this.readerDim * 0.35));
    gl.uniform1f(this.uComp.uTime, this.time);
    gl.uniform1i(this.uComp.uViewMode, this.viewMode);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.drawCalls++;
  }

  start() {
    this.lastTime = performance.now();
    this._raf = requestAnimationFrame((t) => this.renderFrame(t));
  }
}
