/**
 * UE5Engine — Pure Full-Lit (LIT · LUMEN PBR) WebGL2 Multi-Pass HDR Renderer
 * Renders:
 *  - Volumetric Sky + Lumen Sun + God Rays
 *  - 240m x 240m Open-World Canyon + Obsidian Mirror Pool + Server Core + Titanium Gyro Rings + RPC Satellites
 *  - 72 GPU-Instanced Interactive Article Monoliths + 72 Additive Sky-Beams (2 draw calls total!)
 *  - Articulated Third-Person Playable RPG Character + GPU Cape + Soft Contact Shadow + Sprint Trail
 *  - 3,600 Niagara GPU Particles + HDR Bloom + Anamorphic Flare + ACES Filmic Tone Mapping
 */

import {
  vec3, clamp, lerp, damp,
  mat4Identity, mat4Perspective, mat4LookAt, mat4Multiply, mat4TRS, mat4Invert,
} from './ue5-math.js';
import {
  buildCanyonWorld, buildServerCore, buildGyroRing, buildOrbitalShards,
  buildClusterSatellites, buildCharacterRig, buildMonolithMesh,
  buildSkyBeamMesh, buildContactShadowMesh, buildNiagaraParticles,
} from './ue5-geometry.js';
import {
  FULLSCREEN_VERT, SKY_FRAG, SCENE_VERT, SCENE_FRAG,
  MONOLITH_VERT, MONOLITH_FRAG, BEAM_VERT, BEAM_FRAG,
  SHADOW_VERT, SHADOW_FRAG, TRAIL_VERT, TRAIL_FRAG,
  NIAGARA_VERT, NIAGARA_FRAG, BRIGHTPASS_FRAG, BLUR_FRAG, COMPOSITE_FRAG,
} from './ue5-shaders.js';

export const QUALITY_PRESETS = {
  epic: { label: 'EPIC', maxDpr: 2.0, particleDensity: 1.0, bloomScale: 0.5 },
  high: { label: 'HIGH', maxDpr: 1.5, particleDensity: 0.72, bloomScale: 0.45 },
  balanced: { label: 'BALANCED', maxDpr: 1.0, particleDensity: 0.45, bloomScale: 0.35 },
};

const CAMERA_KEYFRAMES = [
  { t: 0.0,  eye: [-5.6, 3.6, 19.2], target: [-2.4, 5.0, 0.0], fov: 50 },
  { t: 0.26, eye: [12.4, 7.6, 13.8], target: [0.0, 5.2, 0.0],  fov: 46 },
  { t: 0.52, eye: [16.5, 4.8, -9.0], target: [0.4, 4.6, 0.5],  fov: 54 },
  { t: 0.78, eye: [-15.2, 12.2, -15.2], target: [0.0, 4.0, 0.0], fov: 48 },
  { t: 1.0,  eye: [0.0, 16.5, 28.0], target: [0.0, 4.5, 0.0],  fov: 52 },
];

export class UE5Engine {
  constructor(canvas, onTelemetry = null) {
    this.canvas = canvas;
    this.onTelemetry = onTelemetry;
    this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!this.gl) throw new Error('WebGL2 unavailable');

    this.hasFloatFBO = !!this.gl.getExtension('EXT_color_buffer_float');
    this.gl.getExtension('OES_texture_float_linear');

    this.quality = 'high';
    this.exposure = 1.14;
    this.bloomIntensity = 0.74;
    this.sunElevation = 0.25;
    this.sunAzimuth = 0.68;
    this.readerDim = 0.0;
    this.scrollProgress = 0;
    this.time = 0;
    this.paused = false;

    this.rpg = null;
    this.rpgHud = null;
    this.pylons = [];

    this.pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    this.camEye = vec3(-5.6, 3.6, 19.2);
    this.camTarget = vec3(-2.4, 5.0, 0.0);
    this.camFov = 50;
    this.corePos = vec3(0, 5.6, 0);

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

  attachRpg(rpg, rpgHud) {
    this.rpg = rpg;
    this.rpgHud = rpgHud;
    rpg.bindCanvasEvents(this.canvas);
    this._initMonolithInstances(rpg);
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
    this.uSky = this._getUniforms(this.progSky, ['uInvViewProj', 'uCameraPos', 'uSunDir', 'uCorePos', 'uTime']);

    this.progScene = this._createProgram(SCENE_VERT, SCENE_FRAG);
    this.uScene = this._getUniforms(this.progScene, ['uModel', 'uViewProj', 'uCameraPos', 'uSunDir', 'uCorePos', 'uTime', 'uActorLocalVel', 'uSprint']);

    this.progMonolith = this._createProgram(MONOLITH_VERT, MONOLITH_FRAG);
    this.uMonolith = this._getUniforms(this.progMonolith, ['uViewProj', 'uCameraPos', 'uSunDir', 'uTime']);

    this.progBeam = this._createProgram(BEAM_VERT, BEAM_FRAG);
    this.uBeam = this._getUniforms(this.progBeam, ['uViewProj', 'uTime']);

    this.progShadow = this._createProgram(SHADOW_VERT, SHADOW_FRAG);
    this.uShadow = this._getUniforms(this.progShadow, ['uModel', 'uViewProj', 'uShadowStrength']);

    this.progTrail = this._createProgram(TRAIL_VERT, TRAIL_FRAG);
    this.uTrail = this._getUniforms(this.progTrail, ['uViewProj', 'uSprint']);

    this.progNiagara = this._createProgram(NIAGARA_VERT, NIAGARA_FRAG);
    this.uNiagara = this._getUniforms(this.progNiagara, ['uViewProj', 'uCorePos', 'uPointer', 'uTime', 'uPixelRatio', 'uDensityScale']);

    this.progBright = this._createProgram(FULLSCREEN_VERT, BRIGHTPASS_FRAG);
    this.uBright = this._getUniforms(this.progBright, ['uScene', 'uThreshold']);

    this.progBlur = this._createProgram(FULLSCREEN_VERT, BLUR_FRAG);
    this.uBlur = this._getUniforms(this.progBlur, ['uTex', 'uDirection', 'uTexelSize']);

    this.progComp = this._createProgram(FULLSCREEN_VERT, COMPOSITE_FRAG);
    this.uComp = this._getUniforms(this.progComp, ['uScene', 'uBloom', 'uBloomIntensity', 'uExposure', 'uTime']);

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
      return buf;
    };
    bindAttr(0, data.positions, 3);
    bindAttr(1, data.normals, 3);
    bindAttr(2, data.uvs, 2);
    bindAttr(3, data.meta, 4);
    gl.bindVertexArray(null);
    return { vao, vertexCount: data.vertexCount, triangleCount: data.triangleCount, ranges: data.ranges };
  }

  _initMeshes() {
    const canyonData = buildCanyonWorld(148, 240);
    this.pylons = canyonData.pylons || [];

    const coreData = buildServerCore(2.15, 3);
    const ring1Data = buildGyroRing(3.75, 0.11, 72, 6);
    const ring2Data = buildGyroRing(4.85, 0.13, 80, 6);
    const ring3Data = buildGyroRing(5.95, 0.095, 88, 6);
    const shardsData = buildOrbitalShards(16, 3.35);
    const clusterData = buildClusterSatellites(5);
    const charData = buildCharacterRig();

    this.meshes = {
      canyon: this._uploadMesh(canyonData),
      core: this._uploadMesh(coreData),
      ring1: this._uploadMesh(ring1Data),
      ring2: this._uploadMesh(ring2Data),
      ring3: this._uploadMesh(ring3Data),
      shards: this._uploadMesh(shardsData),
      cluster: this._uploadMesh(clusterData),
      character: this._uploadMesh(charData),
    };

    this.monolithMeshData = buildMonolithMesh();
    this.beamMeshData = buildSkyBeamMesh();

    // Contact Shadow VAO
    const gl = this.gl;
    const sh = buildContactShadowMesh();
    this.shadowVao = gl.createVertexArray();
    gl.bindVertexArray(this.shadowVao);
    const shPos = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, shPos);
    gl.bufferData(gl.ARRAY_BUFFER, sh.positions, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const shUv = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, shUv);
    gl.bufferData(gl.ARRAY_BUFFER, sh.uvs, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    // Sprint Trail dynamic VAO
    this.trailVao = gl.createVertexArray();
    gl.bindVertexArray(this.trailVao);
    this.trailBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.trailBuf);
    gl.bufferData(gl.ARRAY_BUFFER, 23 * 6 * 5 * 4, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
    gl.bindVertexArray(null);

    // Niagara Particles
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

    this.triangleCount = Object.values(this.meshes).reduce((acc, m) => acc + m.triangleCount, 0);
  }

  _initMonolithInstances(rpg) {
    const gl = this.gl;
    this.monolithCount = rpg.monoliths.length;

    // Shared instance buffers
    this.instPosBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instPosBuf);
    gl.bufferData(gl.ARRAY_BUFFER, rpg.instPosScale, gl.STATIC_DRAW);

    this.instStyleBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instStyleBuf);
    gl.bufferData(gl.ARRAY_BUFFER, rpg.instStyle, gl.STATIC_DRAW);

    this.instStateBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instStateBuf);
    gl.bufferData(gl.ARRAY_BUFFER, rpg.instState, gl.DYNAMIC_DRAW);

    const bindInstanced = (meshData) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const bindPerVert = (loc, arr, size) => {
        const b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      };
      bindPerVert(0, meshData.positions, 3);
      bindPerVert(1, meshData.normals, 3);
      bindPerVert(2, meshData.uvs, 2);
      bindPerVert(3, meshData.meta, 4);

      const bindPerInst = (loc, buf) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);
        gl.vertexAttribDivisor(loc, 1);
      };
      bindPerInst(4, this.instPosBuf);
      bindPerInst(5, this.instStyleBuf);
      bindPerInst(6, this.instStateBuf);
      gl.bindVertexArray(null);
      return { vao, vertexCount: meshData.vertexCount, triangleCount: meshData.triangleCount * this.monolithCount };
    };

    this.instMonolith = bindInstanced(this.monolithMeshData);
    this.instBeam = bindInstanced(this.beamMeshData);
    this.triangleCount += this.instMonolith.triangleCount + this.instBeam.triangleCount;
  }

  _createColorTarget(w, h, withDepth = false) {
    const gl = this.gl;
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.activeTexture(gl.TEXTURE0);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const allocTex = (useFloat) => {
      gl.texImage2D(gl.TEXTURE_2D, 0, useFloat ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, useFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    };
    allocTex(this.hasFloatFBO);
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
      gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    }

    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && this.hasFloatFBO) {
      this.hasFloatFBO = false;
      allocTex(false);
    }

    gl.bindTexture(gl.TEXTURE_2D, null);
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

  resize(force = false) {
    const preset = QUALITY_PRESETS[this.quality] || QUALITY_PRESETS.high;
    const dpr = Math.min(window.devicePixelRatio || 1, preset.maxDpr);
    const w = Math.max(2, Math.floor(window.innerWidth * dpr));
    const h = Math.max(2, Math.floor(window.innerHeight * dpr));
    if (!force && this.canvas.width === w && this.canvas.height === h && this.sceneTarget) return;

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
    });
    document.addEventListener('visibilitychange', () => {
      this.paused = document.hidden;
      if (!this.paused) this.lastTime = performance.now();
    });
  }

  setQuality(presetKey) {
    if (!QUALITY_PRESETS[presetKey]) return;
    this.quality = presetKey;
    this.resize(true);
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
    this.corePos[1] = 5.6 + Math.sin(this.time * 1.15) * 0.30;

    if (this.rpg?.active) {
      this.camEye.set(this.rpg.cam.eye);
      this.camTarget.set(this.rpg.cam.target);
      this.camFov = this.rpg.cam.fov;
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

    mat4Perspective((this.camFov * Math.PI) / 180, this.width / Math.max(this.height, 1), 0.25, 360.0, this.matProj);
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
    const dt = clamp((now - this.lastTime) * 0.001, 0, 0.05);
    this.lastTime = now;

    if (!this.paused) {
      this.time += dt;
      if (this.rpg) {
        this.rpg.update(dt, this.time);
      }
      this._updateCamera(dt);
      if (this.rpg?.active && !this.rpg.paused) {
        this.rpg._projectWorldLabels(this.matViewProj, window.innerWidth, window.innerHeight);
        this.rpgHud?.renderFrame(this.rpg);
      }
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

    // 1A. Volumetric Sky
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(this.progSky);
    gl.uniformMatrix4fv(this.uSky.uInvViewProj, false, this.matInvViewProj);
    gl.uniform3fv(this.uSky.uCameraPos, this.camEye);
    gl.uniform3fv(this.uSky.uSunDir, sunDir);
    gl.uniform3fv(this.uSky.uCorePos, this.corePos);
    gl.uniform1f(this.uSky.uTime, this.time);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.drawCalls++;

    // 1B. Full-Lit 3D World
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
    gl.uniform3fv(this.uScene.uActorLocalVel, this.rpg ? this.rpg.player.localVel : [0, 0, 0]);
    gl.uniform1f(this.uScene.uSprint, this.rpg ? this.rpg.player.sprintBlend : 0.0);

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

    mat4TRS(this.corePos, [0, this.time * 0.07, 0], [1, 1, 1], this.matModel);
    this._drawMesh(this.meshes.cluster, this.matModel);

    // Third-Person Playable Character (rendered in RPG Exploration Mode)
    if (this.rpg?.active) {
      const charMesh = this.meshes.character;
      const r = charMesh.ranges;
      const m = this.rpg.rigMats;
      gl.bindVertexArray(charMesh.vao);
      const drawPart = (range, mat) => {
        gl.uniformMatrix4fv(this.uScene.uModel, false, mat);
        gl.drawArrays(gl.TRIANGLES, range.offset, range.count);
        this.drawCalls++;
      };
      drawPart(r.torso, m.torso);
      drawPart(r.head, m.head);
      drawPart(r.armL, m.armL);
      drawPart(r.armR, m.armR);
      drawPart(r.legL, m.legL);
      drawPart(r.legR, m.legR);

      // Double-sided Flowing Energy Cape
      gl.disable(gl.CULL_FACE);
      drawPart(r.cape, m.cape);
      gl.enable(gl.CULL_FACE);
    }

    // 72 GPU-Instanced Article Monoliths (Opaque Pass, 1 draw call)
    if (this.instMonolith && this.rpg) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instStateBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.rpg.instState);

      gl.useProgram(this.progMonolith);
      gl.uniformMatrix4fv(this.uMonolith.uViewProj, false, this.matViewProj);
      gl.uniform3fv(this.uMonolith.uCameraPos, this.camEye);
      gl.uniform3fv(this.uMonolith.uSunDir, sunDir);
      gl.uniform1f(this.uMonolith.uTime, this.time);

      gl.bindVertexArray(this.instMonolith.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.instMonolith.vertexCount, this.monolithCount);
      this.drawCalls++;
    }

    // 1C. Blended Effects: Contact Shadow, Sprint Trail, 72 Additive Sky-Beams, Niagara Particles
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    gl.enable(gl.BLEND);

    if (this.rpg?.active) {
      // Soft Contact Shadow
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.progShadow);
      gl.uniformMatrix4fv(this.uShadow.uModel, false, this.rpg.rigMats.shadow);
      gl.uniformMatrix4fv(this.uShadow.uViewProj, false, this.matViewProj);
      gl.uniform1f(this.uShadow.uShadowStrength, this.rpg.shadowStrength);
      gl.bindVertexArray(this.shadowVao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      this.drawCalls++;

      // Sprint Energy Trail Ribbon (Additive)
      if (this.rpg.player.speedNorm > 0.12) {
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(this.progTrail);
        gl.uniformMatrix4fv(this.uTrail.uViewProj, false, this.matViewProj);
        gl.uniform1f(this.uTrail.uSprint, this.rpg.player.sprintBlend);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.trailBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.rpg.trailVerts);
        gl.bindVertexArray(this.trailVao);
        gl.drawArrays(gl.TRIANGLES, 0, 23 * 6);
        this.drawCalls++;
      }
    }

    // 72 Additive Sky-Beams (1 draw call)
    gl.blendFunc(gl.ONE, gl.ONE);
    if (this.instBeam && this.rpg) {
      gl.useProgram(this.progBeam);
      gl.uniformMatrix4fv(this.uBeam.uViewProj, false, this.matViewProj);
      gl.uniform1f(this.uBeam.uTime, this.time);
      gl.bindVertexArray(this.instBeam.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.instBeam.vertexCount, this.monolithCount);
      this.drawCalls++;
    }

    // Niagara GPU Particles
    const preset = QUALITY_PRESETS[this.quality] || QUALITY_PRESETS.high;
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

    // 2. Bright-Pass
    gl.disable(gl.DEPTH_TEST);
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

    // 4. Composite (ACES Filmic + Anamorphic Flare + Chromatic Aberration)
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
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.drawCalls++;
  }

  start() {
    this.lastTime = performance.now();
    this._raf = requestAnimationFrame((t) => this.renderFrame(t));
  }
}
