/**
 * UE5 Third-Person Open-World RPG System
 * - 6 Spatial Districts mapped 1-to-1 to all 537 real blog posts
 * - 72 GPU-Instanced Interactive Article Monoliths + District Batch Cycling ([R] / Shrine [E])
 * - Articulated Third-Person Playable Character (WASD/Arrows, Shift Sprint, Space Jump, Mouse Orbit, Mobile Joystick)
 * - Grounded Terrain Physics, Footstep Surface Detection (Basalt vs Obsidian Mirror Pool), Proximity Interaction
 */

import { vec3, clamp, lerp, damp, mat4TRS, mat4Multiply } from './ue5-math.js';
import { sampleWalkableHeight, hash2, PLAYABLE_RADIUS, POOL_RADIUS } from './ue5-geometry.js';

const STORAGE_KEY = 'royalchen_explored_posts_v1';

const SPOKE_ANGLE = (k) => -Math.PI * 0.5 + k * ((Math.PI * 2) / 5);

export const RPG_ZONES = [
  {
    id: 0,
    key: 'sanctum',
    name: '黑曜镜坛 · 里程碑圣殿',
    shortName: '黑曜镜坛',
    sub: '里程碑 · 图形学 · 归档枢纽',
    x: 0,
    z: 0,
    color: '#f59e0b',
    slotCount: 7,
    categories: ['里程碑', '计算机图形相关', '技术归档', '团队协作', '编译原理', 'ICE'],
  },
  {
    id: 1,
    key: 'cpp',
    name: 'C++ 基石要塞',
    shortName: 'C++ 要塞',
    sub: 'C++ Primer Plus · C++11 · 学习笔记',
    x: Math.cos(SPOKE_ANGLE(0)) * 68,
    z: Math.sin(SPOKE_ANGLE(0)) * 68,
    color: '#fb7185',
    slotCount: 17,
    categories: ['C++primer plus 课后编程题答案', 'C++学习笔记', 'C/C++', 'C++11'],
  },
  {
    id: 2,
    key: 'stl',
    name: 'STL 锻造回廊',
    shortName: 'STL 回廊',
    sub: 'STL 容器 · STL 算法源码',
    x: Math.cos(SPOKE_ANGLE(1)) * 68,
    z: Math.sin(SPOKE_ANGLE(1)) * 68,
    color: '#38bdf8',
    slotCount: 15,
    categories: ['STL容器', 'STL算法'],
  },
  {
    id: 3,
    key: 'acm',
    name: '算法试炼荒原',
    shortName: '算法荒原',
    sub: 'ACM 学习 · 笔试算法 · 数据结构',
    x: Math.cos(SPOKE_ANGLE(2)) * 68,
    z: Math.sin(SPOKE_ANGLE(2)) * 68,
    color: '#34d399',
    slotCount: 10,
    categories: ['ACM学习', '笔试算法', '学生时代的小算法', '数据结构', '数据结构及算法'],
  },
  {
    id: 4,
    key: 'mood',
    name: '星火心境幽谷',
    shortName: '心境幽谷',
    sub: '一点小心情 · 随笔 · 成长记录',
    x: Math.cos(SPOKE_ANGLE(3)) * 68,
    z: Math.sin(SPOKE_ANGLE(3)) * 68,
    color: '#c084fc',
    slotCount: 13,
    categories: ['一点小心情', '一点小吐槽', '一碗老鸡汤', '心情日志'],
  },
  {
    id: 5,
    key: 'sys',
    name: '分布式系统边疆',
    shortName: '系统边疆',
    sub: 'Go · Unix · 数据库 · 工程工具',
    x: Math.cos(SPOKE_ANGLE(4)) * 68,
    z: Math.sin(SPOKE_ANGLE(4)) * 68,
    color: '#60a5fa',
    slotCount: 10,
    categories: ['unix', 'go', '数据库使用', '软件管理', 'C#', 'linux 命令', '软件使用', 'java', '网站部署', 'shell', '计算机网络'],
  },
];

const CAT_TO_ZONE = new Map();
for (const z of RPG_ZONES) {
  for (const c of z.categories) CAT_TO_ZONE.set(c, z.id);
}

const TRAIL_SEGMENTS = 24;

export class UE5RpgWorld {
  constructor({ sound, pylons = [], onOpenPost, onNotify }) {
    this.sound = sound;
    this.pylons = pylons;
    this.onOpenPost = onOpenPost;
    this.onNotify = onNotify;

    this.active = false;
    this.paused = false;
    this.totalPosts = 537;

    // Explored posts persistence
    this.exploredSlugs = new Set();
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      if (Array.isArray(saved)) saved.forEach((s) => this.exploredSlugs.add(s));
    } catch {}

    // Zone post buckets & batch cycling
    this.zonePosts = RPG_ZONES.map(() => []);
    this.zoneBatch = RPG_ZONES.map(() => 0);

    // 72 deterministic Monolith slots across the 240m world
    this.monoliths = this._generateMonolithSlots();
    this.instPosScale = new Float32Array(this.monoliths.length * 4);
    this.instStyle = new Float32Array(this.monoliths.length * 4);
    this.instState = new Float32Array(this.monoliths.length * 4);
    this._packStaticInstanceBuffers();

    // Third-person Player Physics State
    const spawnY = sampleWalkableHeight(0, 16.5);
    this.player = {
      x: 0,
      y: spawnY,
      z: 16.5,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: Math.PI, // facing North (-Z) toward Server Core
      targetYaw: Math.PI,
      turnRate: 0,
      grounded: true,
      coyoteTimer: 0,
      stridePhase: 0,
      speedNorm: 0,
      sprintBlend: 0,
      squashY: 1,
      squashXZ: 1,
      localVel: vec3(0, 0, 0),
    };

    // Third-Person Over-the-Shoulder Orbit Camera
    this.cam = {
      yaw: 0, // camera behind player (+Z looking toward -Z)
      pitch: 0.28,
      dist: 7.0,
      tyaw: 0,
      tpitch: 0.28,
      tdist: 7.0,
      eye: vec3(0, spawnY + 3.8, 23.5),
      target: vec3(0, spawnY + 1.5, 16.5),
      fov: 56,
    };

    // Input State
    this.keys = new Set();
    this.touchMove = { x: 0, y: 0 };
    this.touchSprint = false;
    this.dragging = false;
    this.dragPointerId = null;
    this.lastDrag = { x: 0, y: 0 };

    // Interaction & Zone State
    this.currentZoneId = 0;
    this.activeTarget = null; // { type: 'post', monolith } | { type: 'shrine', zone }
    this.lastNearId = -1;
    this.projectedLabels = [];

    // Pre-allocated Character Rig Matrices
    this.rigMats = {
      root: new Float32Array(16),
      torso: new Float32Array(16),
      head: new Float32Array(16),
      armL: new Float32Array(16),
      armR: new Float32Array(16),
      legL: new Float32Array(16),
      legR: new Float32Array(16),
      cape: new Float32Array(16),
      shadow: new Float32Array(16),
    };
    this._tmpA = new Float32Array(16);
    this.shadowStrength = 0.72;

    // Sprint Energy Trail Ring Buffer
    this.trailPoints = Array.from({ length: TRAIL_SEGMENTS }, () => ({
      x: this.player.x,
      y: this.player.y + 0.9,
      z: this.player.z,
      rx: 1,
      rz: 0,
    }));
    this.trailTimer = 0;
    this.trailVerts = new Float32Array((TRAIL_SEGMENTS - 1) * 6 * 5); // pos(3) + uv(2)

    this._bindInputs();
  }

  _generateMonolithSlots() {
    const slots = [];
    const occupied = [];
    // Reserve district shrines + spawn + all 6 fast-travel landing zones
    occupied.push({ x: 0, z: 16.5, minR: 4.2 });
    for (const z of RPG_ZONES) {
      occupied.push({ x: z.x, z: z.z, minR: 6.2 });
      if (z.id > 0) occupied.push({ x: z.x * 0.88, z: z.z * 0.88, minR: 4.0 });
    }
    for (const p of this.pylons) occupied.push({ x: p.x, z: p.z, minR: p.r + 3.2 });

    const fits = (x, z) => {
      const r = Math.hypot(x, z);
      if (r > PLAYABLE_RADIUS - 7.5) return false;
      if (r < POOL_RADIUS + 2.6) return false;
      for (const o of occupied) {
        if (Math.hypot(x - o.x, z - o.z) < o.minR) return false;
      }
      return true;
    };

    let globalIdx = 0;
    for (const zone of RPG_ZONES) {
      for (let i = 0; i < zone.slotCount; i++) {
        let px = 0, pz = 0, found = false;

        for (let attempt = 0; attempt < 28; attempt++) {
          const seedA = hash2(zone.id * 31 + i, attempt * 7.3 + 1.1);
          const seedB = hash2(zone.id * 17 + i, attempt * 11.7 + 4.9);

          if (zone.id === 0) {
            // Zone 0: Ring around Central Obsidian Sanctuary avoiding South spawn corridor
            const ang = ((i + 0.5) / zone.slotCount) * Math.PI * 2 - Math.PI * 0.5 + (seedA - 0.5) * 0.28;
            if (Math.abs(Math.atan2(Math.sin(ang - Math.PI * 0.5), Math.cos(ang - Math.PI * 0.5))) < 0.26) continue;
            const rad = 15.2 + (i % 2) * 4.4 + seedB * 2.5;
            px = Math.cos(ang) * rad;
            pz = Math.sin(ang) * rad;
          } else {
            const innerCount = Math.ceil(zone.slotCount * 0.42);
            if (i < innerCount) {
              // Inner Plaza Vogel spiral around District Shrine
              const ga = i * 2.39996 + zone.id * 1.1 + attempt * 0.31;
              const lr = 8.4 + Math.sqrt((i + 1) / innerCount) * 11.5 + seedB * 2.0;
              px = zone.x + Math.cos(ga) * lr;
              pz = zone.z + Math.sin(ga) * lr;
            } else {
              // Outer Sector Trail & Scenic Hills
              const baseAng = SPOKE_ANGLE(zone.id - 1);
              const ang = baseAng + (seedA - 0.5) * 0.98;
              const rad = 28.0 + seedB * 64.0;
              px = Math.cos(ang) * rad;
              pz = Math.sin(ang) * rad;
            }
          }

          if (fits(px, pz)) {
            found = true;
            break;
          }
        }

        if (!found) {
          // Spiral fallback scan verifying fits() so monoliths never overlap shrines/pylons/teleports
          for (let step = 0; step < 64; step++) {
            const fa = (globalIdx * 2.39996 + step * 0.45) % (Math.PI * 2);
            const fr = zone.id === 0 ? 15.5 + (step % 6) * 1.4 : 26.0 + (step % 16) * 4.2;
            const cx = Math.cos(fa) * fr, cz = Math.sin(fa) * fr;
            if (fits(cx, cz)) {
              px = cx; pz = cz; found = true;
              break;
            }
          }
          if (!found) {
            const fa = (globalIdx / 72) * Math.PI * 2;
            px = Math.cos(fa) * 44.0; pz = Math.sin(fa) * 44.0;
          }
        }

        occupied.push({ x: px, z: pz, minR: 6.4 });
        const py = sampleWalkableHeight(px, pz);
        slots.push({
          id: globalIdx,
          zoneId: zone.id,
          slotInZone: i,
          x: px,
          y: py,
          z: pz,
          scale: 0.92 + hash2(globalIdx, 2.7) * 0.24,
          seed: hash2(globalIdx, 9.1),
          beamHeight: 24.0 + hash2(globalIdx, 5.3) * 16.0,
          yaw: hash2(globalIdx, 13.7) * Math.PI * 2,
          post: null,
        });
        globalIdx++;
      }
    }
    return slots;
  }

  _packStaticInstanceBuffers() {
    for (let i = 0; i < this.monoliths.length; i++) {
      const m = this.monoliths[i];
      this.instPosScale[i * 4 + 0] = m.x;
      this.instPosScale[i * 4 + 1] = m.y;
      this.instPosScale[i * 4 + 2] = m.z;
      this.instPosScale[i * 4 + 3] = m.scale;

      this.instStyle[i * 4 + 0] = m.zoneId;
      this.instStyle[i * 4 + 1] = m.seed;
      this.instStyle[i * 4 + 2] = m.beamHeight;
      this.instStyle[i * 4 + 3] = m.yaw;
    }
  }

  setPosts(posts) {
    if (!Array.isArray(posts) || posts.length === 0) return;
    this.totalPosts = posts.length;
    this.zonePosts = RPG_ZONES.map(() => []);

    for (const p of posts) {
      const primaryCat = p.categories?.[0] || '';
      const zId = CAT_TO_ZONE.has(primaryCat) ? CAT_TO_ZONE.get(primaryCat) : 0;
      this.zonePosts[zId].push(p);
    }

    // Ensure every zone has posts even if a category bucket is small
    for (let z = 0; z < RPG_ZONES.length; z++) {
      if (this.zonePosts[z].length === 0) this.zonePosts[z] = posts.slice(0, 12);
    }

    this._assignAllZonePosts();
  }

  _assignAllZonePosts() {
    for (let z = 0; z < RPG_ZONES.length; z++) {
      this._assignZonePosts(z);
    }
  }

  _assignZonePosts(zoneId) {
    const bucket = this.zonePosts[zoneId];
    if (!bucket || bucket.length === 0) return;
    const zoneSlots = this.monoliths.filter((m) => m.zoneId === zoneId);
    const batch = this.zoneBatch[zoneId];
    const offset = (batch * zoneSlots.length) % bucket.length;

    for (let i = 0; i < zoneSlots.length; i++) {
      zoneSlots[i].post = bucket[(offset + i) % bucket.length];
    }
  }

  cycleZoneBatch(zoneId) {
    const bucket = this.zonePosts[zoneId];
    const zone = RPG_ZONES[zoneId];
    if (!bucket || !zone) return;
    const totalBatches = Math.max(1, Math.ceil(bucket.length / zone.slotCount));
    this.zoneBatch[zoneId] = (this.zoneBatch[zoneId] + 1) % totalBatches;
    this._assignZonePosts(zoneId);
    this.sound?.playTeleport();
    this.onNotify?.(`${zone.shortName} · 已切换第 ${this.zoneBatch[zoneId] + 1}/${totalBatches} 批文章`);
  }

  cycleAllBatches() {
    for (let z = 0; z < RPG_ZONES.length; z++) {
      const bucket = this.zonePosts[z];
      const zone = RPG_ZONES[z];
      if (!bucket || !bucket.length) continue;
      const totalBatches = Math.max(1, Math.ceil(bucket.length / zone.slotCount));
      this.zoneBatch[z] = (this.zoneBatch[z] + 1) % totalBatches;
      this._assignZonePosts(z);
    }
    this.sound?.playTeleport();
    this.onNotify?.('已刷新全图 72 座文章水晶批次（覆盖全部 537 篇文章）');
  }

  markExplored(slug) {
    if (!slug) return;
    this.exploredSlugs.add(slug);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...this.exploredSlugs]));
    } catch {}
  }

  getExploredCount() {
    return this.exploredSlugs.size;
  }

  setActive(enabled) {
    this.active = !!enabled;
    this.keys.clear();
    this.dragging = false;
    this.dragPointerId = null;
    this.touchMove.x = 0;
    this.touchMove.y = 0;
    if (this.active) {
      for (const pt of this.trailPoints) {
        pt.x = this.player.x;
        pt.y = this.player.y + 0.9;
        pt.z = this.player.z;
      }
      this.sound?.playSelect();
    }
  }

  setPaused(p) {
    this.paused = !!p;
    if (this.paused) {
      this.keys.clear();
      this.dragging = false;
      this.dragPointerId = null;
      this.touchMove.x = 0;
      this.touchMove.y = 0;
    }
  }

  teleportToZone(zoneId) {
    const z = RPG_ZONES[zoneId];
    if (!z) return;
    const tx = zoneId === 0 ? 0 : z.x * 0.88;
    const tz = zoneId === 0 ? 15.5 : z.z * 0.88;
    const ty = sampleWalkableHeight(tx, tz);

    this.player.x = tx;
    this.player.y = ty;
    this.player.z = tz;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.vz = 0;
    this.player.grounded = true;

    // Face toward district center
    const lookYaw = Math.atan2(z.x - tx, z.z - tz);
    this.player.yaw = this.player.targetYaw = lookYaw;
    this.cam.yaw = this.cam.tyaw = lookYaw + Math.PI;
    this.cam.pitch = this.cam.tpitch = 0.28;

    for (const pt of this.trailPoints) {
      pt.x = tx; pt.y = ty + 0.9; pt.z = tz;
    }

    this.currentZoneId = zoneId;
    this.sound?.playTeleport();
    this.onNotify?.(`已传送至 ${z.name}`);
  }

  triggerJump() {
    if (!this.active || this.paused) return;
    if (this.player.grounded || this.player.coyoteTimer > 0) {
      this.player.vy = 9.2;
      this.player.grounded = false;
      this.player.coyoteTimer = 0;
      this.player.squashY = 1.14;
      this.player.squashXZ = 0.92;
      this.sound?.playJump();
    }
  }

  triggerInteract() {
    if (!this.active || this.paused || !this.activeTarget) return;
    if (this.activeTarget.type === 'post' && this.activeTarget.monolith?.post) {
      const slug = this.activeTarget.monolith.post.slug;
      this.markExplored(slug);
      this.sound?.playCrystalOpen();
      this.onOpenPost?.(slug);
    } else if (this.activeTarget.type === 'shrine') {
      this.cycleZoneBatch(this.activeTarget.zone.id);
    }
  }

  _bindInputs() {
    window.addEventListener('keydown', (e) => {
      if (!this.active || this.paused) return;
      if (e.target?.matches?.('input, textarea, [contenteditable]')) return;

      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', ' '].includes(k)) {
        if (k === ' ' || k.startsWith('arrow')) e.preventDefault();
        this.keys.add(k);
        if (k === ' ') this.triggerJump();
      } else if (k === 'e') {
        e.preventDefault();
        this.triggerInteract();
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
    });
  }

  bindCanvasEvents(canvas) {
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.active || this.paused || this.dragging) return;
      this.dragging = true;
      this.dragPointerId = e.pointerId;
      this.lastDrag.x = e.clientX;
      this.lastDrag.y = e.clientY;
      try { canvas.setPointerCapture(e.pointerId); } catch {}
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.active || this.paused || !this.dragging || e.pointerId !== this.dragPointerId) return;
      const dx = e.clientX - this.lastDrag.x;
      const dy = e.clientY - this.lastDrag.y;
      this.lastDrag.x = e.clientX;
      this.lastDrag.y = e.clientY;
      this.cam.tyaw -= dx * 0.0062;
      this.cam.tpitch = clamp(this.cam.tpitch + dy * 0.0048, -0.08, 1.05);
    });

    const endDrag = (e) => {
      if (e.pointerId !== this.dragPointerId) return;
      this.dragging = false;
      this.dragPointerId = null;
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    canvas.addEventListener('contextmenu', (e) => {
      if (this.active) e.preventDefault();
    });

    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.active || this.paused) return;
        e.preventDefault();
        this.cam.tdist = clamp(this.cam.tdist + e.deltaY * 0.007, 4.2, 12.8);
      },
      { passive: false }
    );
  }

  update(dt, time) {
    if (this.active && !this.paused) {
      this._updatePlayerPhysics(dt);
      this._updateThirdPersonCamera(dt);
      this._updateCharacterRig(dt);
      this._updateTrail(dt);
      this._updateZoneAndProximity(time);
    } else if (!this.active) {
      // Only reset proximity highlights when RPG mode is inactive (keep highlights when paused in Reader)
      this._updateBackgroundInstanceStates();
    }
  }

  _updatePlayerPhysics(dt) {
    const p = this.player;
    let inX = this.touchMove.x;
    let inZ = this.touchMove.y;
    if (this.keys.has('w') || this.keys.has('arrowup')) inZ += 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) inZ -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) inX += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) inX -= 1;

    const mag = Math.hypot(inX, inZ);
    if (mag > 1) { inX /= mag; inZ /= mag; }

    const isSprint = (this.keys.has('shift') || this.touchSprint) && mag > 0.15;
    p.sprintBlend = damp(p.sprintBlend, isSprint ? 1 : 0, 10, dt);

    // Camera-relative horizontal basis (camera sits at +sin(yaw), +cos(yaw) from target -> forward is -sin, -cos)
    const fwdX = -Math.sin(this.cam.yaw), fwdZ = -Math.cos(this.cam.yaw);
    const rightX = Math.cos(this.cam.yaw), rightZ = -Math.sin(this.cam.yaw);

    const wishX = fwdX * inZ + rightX * inX;
    const wishZ = fwdZ * inZ + rightZ * inX;
    const maxSpeed = isSprint ? 13.5 : 7.2;

    const accel = mag > 0.05 ? 42.0 : 32.0;
    const targetVx = wishX * maxSpeed;
    const targetVz = wishZ * maxSpeed;
    p.vx = damp(p.vx, targetVx, accel * 0.28, dt);
    p.vz = damp(p.vz, targetVz, accel * 0.28, dt);

    const prevX = p.x, prevZ = p.z;
    let nx = p.x + p.vx * dt;
    let nz = p.z + p.vz * dt;

    // Soft circular map boundary slide (R_PLAYABLE = 104m)
    const distFromOrigin = Math.hypot(nx, nz);
    if (distFromOrigin > PLAYABLE_RADIUS) {
      const s = PLAYABLE_RADIUS / distFromOrigin;
      nx *= s;
      nz *= s;
    }

    // Circle push-out helper (also projects out inward normal velocity)
    const pushOut = (ox, oz, rad) => {
      const dx = nx - ox, dz = nz - oz;
      const d = Math.hypot(dx, dz);
      if (d < rad) {
        const ux = d > 0.001 ? dx / d : 1;
        const uz = d > 0.001 ? dz / d : 0;
        nx = ox + ux * rad;
        nz = oz + uz * rad;
        const vn = p.vx * ux + p.vz * uz;
        if (vn < 0) {
          p.vx -= vn * ux;
          p.vz -= vn * uz;
        }
      }
    };

    for (const py of this.pylons) pushOut(py.x, py.z, py.r);
    for (const m of this.monoliths) pushOut(m.x, m.z, 1.05 * m.scale + 0.38);
    for (let z = 1; z < RPG_ZONES.length; z++) pushOut(RPG_ZONES[z].x, RPG_ZONES[z].z, 3.1);

    p.x = nx;
    p.z = nz;

    // Vertical gravity & terrain grounding (with true coyote-time drop detection)
    const groundY = sampleWalkableHeight(p.x, p.z);
    if (p.grounded) {
      if (p.y - groundY > 0.45) {
        p.grounded = false;
        p.coyoteTimer = 0.12;
      } else {
        p.coyoteTimer = 0.12;
        p.y = groundY;
        p.vy = 0;
      }
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
      p.vy -= 22.0 * dt;
      p.y += p.vy * dt;
      if (p.y <= groundY) {
        const impact = clamp(Math.abs(p.vy) / 10.5, 0.3, 1.4);
        p.y = groundY;
        p.vy = 0;
        p.grounded = true;
        p.squashY = 0.85;
        p.squashXZ = 1.09;
        this.sound?.playLand(impact);
      }
    }

    // Actual horizontal displacement speed (stops footsteps/run anim when blocked against an obstacle)
    const actualSpeed = dt > 0.0001 ? Math.hypot(p.x - prevX, p.z - prevZ) / dt : 0;
    const horizSpeed = Math.min(Math.hypot(p.vx, p.vz), actualSpeed);
    p.speedNorm = clamp(horizSpeed / 13.5, 0, 1);

    // Smooth character heading toward velocity direction
    const prevYaw = p.yaw;
    if (horizSpeed > 0.35) {
      p.targetYaw = Math.atan2(p.vx, p.vz);
      const diff = Math.atan2(Math.sin(p.targetYaw - p.yaw), Math.cos(p.targetYaw - p.yaw));
      p.yaw += diff * (1 - Math.exp(-13.0 * dt));
    }
    p.turnRate = damp(p.turnRate, Math.atan2(Math.sin(p.yaw - prevYaw), Math.cos(p.yaw - prevYaw)) / Math.max(dt, 0.001), 10, dt);

    // Stride animation & surface-aware footsteps (Obsidian Mirror Pool vs Basalt Stone)
    if (p.grounded && horizSpeed > 0.55) {
      const freq = isSprint ? 13.2 : 8.4;
      p.stridePhase += dt * freq;
      const surface = Math.hypot(p.x, p.z) <= POOL_RADIUS ? 'water' : 'stone';
      this.sound?.playFootstep(surface, isSprint);
    } else {
      p.stridePhase = damp(p.stridePhase, Math.round(p.stridePhase / Math.PI) * Math.PI, 8, dt);
    }

    p.squashY = damp(p.squashY, 1.0, 14, dt);
    p.squashXZ = damp(p.squashXZ, 1.0, 14, dt);

    // Local-space velocity for GPU cape physics
    const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw);
    p.localVel[0] = p.vx * cy - p.vz * sy;
    p.localVel[1] = p.vy;
    p.localVel[2] = p.vx * sy + p.vz * cy;
  }

  _updateThirdPersonCamera(dt) {
    this.cam.yaw = damp(this.cam.yaw, this.cam.tyaw, 12, dt);
    this.cam.pitch = damp(this.cam.pitch, this.cam.tpitch, 12, dt);
    this.cam.dist = damp(this.cam.dist, this.cam.tdist, 10, dt);

    const p = this.player;
    const lookX = p.x;
    const lookY = p.y + 1.55;
    const lookZ = p.z;

    const cp = Math.cos(this.cam.pitch);
    const dirX = Math.sin(this.cam.yaw) * cp;
    const dirY = Math.sin(this.cam.pitch);
    const dirZ = Math.cos(this.cam.yaw) * cp;

    // Pull camera distance inward if outer canyon cliffs or terrain intersect ray
    let safeDist = this.cam.dist;
    for (let step = 1; step <= 6; step++) {
      const td = (this.cam.dist * step) / 6;
      const tx = lookX + dirX * td;
      const ty = lookY + dirY * td + 0.35;
      const tz = lookZ + dirZ * td;
      if (ty < sampleWalkableHeight(tx, tz) + 0.45) {
        safeDist = Math.max(2.6, td * 0.85);
        break;
      }
    }

    const desiredX = lookX + dirX * safeDist;
    const desiredY = Math.max(lookY + dirY * safeDist + 0.35, sampleWalkableHeight(desiredX, lookZ + dirZ * safeDist) + 0.55);
    const desiredZ = lookZ + dirZ * safeDist;

    this.cam.eye[0] = damp(this.cam.eye[0], desiredX, 14, dt);
    this.cam.eye[2] = damp(this.cam.eye[2], desiredZ, 14, dt);
    const eyeFloor = sampleWalkableHeight(this.cam.eye[0], this.cam.eye[2]) + 0.45;
    this.cam.eye[1] = Math.max(damp(this.cam.eye[1], desiredY, 14, dt), eyeFloor);
    this.cam.target[0] = damp(this.cam.target[0], lookX, 18, dt);
    this.cam.target[1] = damp(this.cam.target[1], lookY, 18, dt);
    this.cam.target[2] = damp(this.cam.target[2], lookZ, 18, dt);
    this.cam.fov = damp(this.cam.fov, 55 + p.sprintBlend * 7.5, 6, dt);
  }

  _updateCharacterRig() {
    const p = this.player;
    const s = p.speedNorm;
    const ph = p.stridePhase;
    const bobY = p.grounded ? Math.abs(Math.sin(ph)) * 0.075 * s : 0.0;
    const leanPitch = clamp(s * (0.12 + p.sprintBlend * 0.14), 0, 0.28);
    const bankRoll = clamp(-p.turnRate * 0.055, -0.20, 0.20);

    // Apply yaw in world space, then leanPitch & bankRoll in character-local space
    mat4TRS([p.x, p.y + bobY, p.z], [0, p.yaw, 0], [1, 1, 1], this._tmpA);
    const localTilt = mat4TRS([0, 0, 0], [leanPitch, 0, bankRoll], [p.squashXZ, p.squashY, p.squashXZ]);
    mat4Multiply(this._tmpA, localTilt, this.rigMats.root);

    // Torso
    const twistY = p.grounded ? -0.14 * Math.sin(ph) * s : 0;
    mat4TRS([0, 0.88, 0], [0, twistY, 0], [1, 1, 1], this._tmpA);
    mat4Multiply(this.rigMats.root, this._tmpA, this.rigMats.torso);

    // Head (subtly looks toward camera direction)
    const camForwardYaw = this.cam.yaw + Math.PI;
    const relHeadYaw = clamp(Math.atan2(Math.sin(camForwardYaw - p.yaw), Math.cos(camForwardYaw - p.yaw)), -0.55, 0.55);
    mat4TRS([0, 0.50, 0], [-leanPitch * 0.5, relHeadYaw, 0], [1, 1, 1], this._tmpA);
    mat4Multiply(this.rigMats.torso, this._tmpA, this.rigMats.head);

    // Arms & Legs
    const swing = p.grounded ? (0.48 + p.sprintBlend * 0.34) * Math.sin(ph) * clamp(s * 1.4, 0, 1) : 0;
    const armRoll = p.grounded ? 0.12 + p.sprintBlend * 0.08 : 0.45;
    const legAir = p.grounded ? 0 : -0.38;

    mat4TRS([-0.33, 0.36, 0], [swing, 0, armRoll], [1, 1, 1], this._tmpA);
    mat4Multiply(this.rigMats.torso, this._tmpA, this.rigMats.armL);

    mat4TRS([0.33, 0.36, 0], [-swing, 0, -armRoll], [1, 1, 1], this._tmpA);
    mat4Multiply(this.rigMats.torso, this._tmpA, this.rigMats.armR);

    mat4TRS([-0.14, 0.76, 0], [-swing * 1.1 + legAir, 0, 0], [1, 1, 1], this._tmpA);
    mat4Multiply(this.rigMats.root, this._tmpA, this.rigMats.legL);

    mat4TRS([0.14, 0.76, 0], [swing * 1.1 + legAir * 0.6, 0, 0], [1, 1, 1], this._tmpA);
    mat4Multiply(this.rigMats.root, this._tmpA, this.rigMats.legR);

    // Cape inherits Torso matrix directly
    this.rigMats.cape.set(this.rigMats.torso);

    // Soft grounded contact shadow
    const groundY = sampleWalkableHeight(p.x, p.z);
    const heightAboveGround = Math.max(0, p.y - groundY);
    const shadowScale = clamp(1.0 - heightAboveGround * 0.18, 0.42, 1.0);
    this.shadowStrength = clamp(0.76 - heightAboveGround * 0.25, 0.18, 0.76);
    mat4TRS([p.x, groundY + 0.04, p.z], [0, p.yaw, 0], [shadowScale, 1, shadowScale], this.rigMats.shadow);
  }

  _updateTrail(dt) {
    this.trailTimer += dt;
    const p = this.player;
    const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    if (this.trailTimer >= 0.022) {
      this.trailTimer = 0;
      for (let i = TRAIL_SEGMENTS - 1; i > 0; i--) {
        const dst = this.trailPoints[i], src = this.trailPoints[i - 1];
        dst.x = src.x; dst.y = src.y; dst.z = src.z; dst.rx = src.rx; dst.rz = src.rz;
      }
      this.trailPoints[0].x = p.x;
      this.trailPoints[0].y = p.y + 0.85;
      this.trailPoints[0].z = p.z;
      this.trailPoints[0].rx = rx;
      this.trailPoints[0].rz = rz;
    }

    let o = 0;
    const halfW = 0.22 + p.sprintBlend * 0.16;
    for (let i = 0; i < TRAIL_SEGMENTS - 1; i++) {
      const a = this.trailPoints[i], b = this.trailPoints[i + 1];
      const age0 = i / (TRAIL_SEGMENTS - 1), age1 = (i + 1) / (TRAIL_SEGMENTS - 1);
      const w0 = halfW * (1 - age0 * 0.65), w1 = halfW * (1 - age1 * 0.65);

      const aL = [a.x - a.rx * w0, a.y, a.z - a.rz * w0];
      const aR = [a.x + a.rx * w0, a.y, a.z + a.rz * w0];
      const bL = [b.x - b.rx * w1, b.y, b.z - b.rz * w1];
      const bR = [b.x + b.rx * w1, b.y, b.z + b.rz * w1];

      const pushV = (v, u, ag) => {
        this.trailVerts[o++] = v[0]; this.trailVerts[o++] = v[1]; this.trailVerts[o++] = v[2];
        this.trailVerts[o++] = u; this.trailVerts[o++] = ag;
      };
      pushV(aL, 0, age0); pushV(bL, 0, age1); pushV(bR, 1, age1);
      pushV(aL, 0, age0); pushV(bR, 1, age1); pushV(aR, 1, age0);
    }
  }

  _updateZoneAndProximity(time) {
    const p = this.player;
    const r = Math.hypot(p.x, p.z);

    // Determine current district
    let nextZone = 0;
    if (r > 24.0) {
      let bestD = Infinity;
      for (let z = 1; z < RPG_ZONES.length; z++) {
        const d = Math.hypot(p.x - RPG_ZONES[z].x, p.z - RPG_ZONES[z].z);
        if (d < bestD) { bestD = d; nextZone = z; }
      }
    }
    this.currentZoneId = nextZone;

    // Evaluate all 72 monoliths for proximity glow + closest interactable
    let bestMonolith = null;
    let bestDist = 4.9;

    for (let i = 0; i < this.monoliths.length; i++) {
      const m = this.monoliths[i];
      const d = Math.hypot(p.x - m.x, p.z - m.z);
      const prox = clamp(1.0 - (d - 3.5) / 10.5, 0, 1);
      const isRead = m.post && this.exploredSlugs.has(m.post.slug) ? 1.0 : 0.0;

      this.instState[i * 4 + 0] = prox;
      this.instState[i * 4 + 1] = isRead;
      this.instState[i * 4 + 2] = 0.0;
      this.instState[i * 4 + 3] = time;

      if (d < bestDist && m.post) {
        bestDist = d;
        bestMonolith = m;
      }
    }

    if (bestMonolith) {
      this.instState[bestMonolith.id * 4 + 2] = 1.0;
      this.activeTarget = { type: 'post', monolith: bestMonolith, dist: bestDist };
      if (this.lastNearId !== bestMonolith.id) {
        this.lastNearId = bestMonolith.id;
        this.sound?.playCrystalNear();
      }
    } else {
      // Check District Shrine proximity (5.2m) for "换一批文章"
      let nearShrine = null;
      for (const z of RPG_ZONES) {
        if (z.id === 0) continue; // Center is Mirror Pool
        const ds = Math.hypot(p.x - z.x, p.z - z.z);
        if (ds < 5.2) { nearShrine = z; break; }
      }
      this.activeTarget = nearShrine ? { type: 'shrine', zone: nearShrine } : null;
      this.lastNearId = -1;
    }
  }

  _updateBackgroundInstanceStates() {
    for (let i = 0; i < this.monoliths.length; i++) {
      const m = this.monoliths[i];
      this.instState[i * 4 + 0] = 0.0;
      this.instState[i * 4 + 1] = m.post && this.exploredSlugs.has(m.post.slug) ? 1.0 : 0.0;
      this.instState[i * 4 + 2] = 0.0;
    }
  }

  _projectWorldLabels(vp, viewW, viewH) {
    const p = this.player;
    const candidates = [];
    for (const m of this.monoliths) {
      if (!m.post) continue;
      const d = Math.hypot(p.x - m.x, p.z - m.z);
      if (d > 42.0) continue;

      const wx = m.x, wy = m.y + 3.85 * m.scale, wz = m.z;
      const cx = vp[0] * wx + vp[4] * wy + vp[8] * wz + vp[12];
      const cy = vp[1] * wx + vp[5] * wy + vp[9] * wz + vp[13];
      const cw = vp[3] * wx + vp[7] * wy + vp[11] * wz + vp[15];
      if (cw <= 0.4) continue;

      const ndcX = cx / cw, ndcY = cy / cw;
      if (ndcX < -1.05 || ndcX > 1.05 || ndcY < -0.95 || ndcY > 1.05) continue;

      const sx = (ndcX * 0.5 + 0.5) * viewW;
      const sy = (1.0 - (ndcY * 0.5 + 0.5)) * viewH;
      candidates.push({
        monolith: m,
        dist: d,
        x: sx,
        y: sy,
        isTarget: this.activeTarget?.type === 'post' && this.activeTarget.monolith.id === m.id,
        isExplored: this.exploredSlugs.has(m.post.slug),
      });
    }
    candidates.sort((a, b) => a.dist - b.dist);
    this.projectedLabels = candidates.slice(0, 6);
  }
}
