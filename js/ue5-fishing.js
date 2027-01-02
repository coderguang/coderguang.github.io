/**
 * Cozy Genshin-Inspired Lakeside Fishing Gameplay System (UE5 x Starfell Lake)
 * - 4 Scenic Wooden Fishing Docks ringing the Central River (Starfell Lake)
 * - Full State Machine: idle -> casting -> waiting -> bite -> reeling (Sweet-Zone Tension Bar) -> caught
 * - 6 Collectible River Fish Species persisted in localStorage Fish Basket Compendium
 * - Drives 3D Bamboo Fishing Rod, 16-segment curved Fishing Line, Floating Bobber & Water Ripples
 */

import {
  mat4Create, mat4FromTranslation, mat4RotateY, mat4RotateX, mat4RotateZ, clamp,
} from './ue5-math.js';
import { WATER_Y } from './ue5-geometry.js?v=v40';

const DEX_STORAGE_KEY = 'royalchen_fishing_dex_v1';

export const FISH_SPECIES = [
  {
    id: 'kohaku',
    name: '绯红锦鲤',
    rarity: 1,
    minCm: 26,
    maxCm: 48,
    weight: 28,
    color: '#f87171',
    diff: 0.28,
    zoneHalf: 0.165,
    desc: '星落湖最常见的红白锦鲤，常在樱岛南湾桥畔成群游弋。',
  },
  {
    id: 'gold_koi',
    name: '金鳞锦鲤',
    rarity: 2,
    minCm: 32,
    maxCm: 58,
    weight: 24,
    color: '#fbbf24',
    diff: 0.40,
    zoneHalf: 0.150,
    desc: '阳光洒在金鳞上波光粼粼，据说能给服务端带来零 Bug 好运。',
  },
  {
    id: 'river_bass',
    name: '星落青鲈',
    rarity: 1,
    minCm: 24,
    maxCm: 45,
    weight: 22,
    color: '#34d399',
    diff: 0.34,
    zoneHalf: 0.160,
    desc: '游速敏捷的翠背青鲈，咬钩时甩尾格外带劲。',
  },
  {
    id: 'jade_spirit',
    name: '碧玉仙鱼',
    rarity: 3,
    minCm: 42,
    maxCm: 74,
    weight: 14,
    color: '#38bdf8',
    diff: 0.54,
    zoneHalf: 0.135,
    desc: '北岭飞瀑下游孕育的碧色灵鱼，尾鳍宛如青翠丝带。',
  },
  {
    id: 'sunset_snapper',
    name: '落霞红鲷',
    rarity: 3,
    minCm: 46,
    maxCm: 84,
    weight: 8,
    color: '#fb923c',
    diff: 0.62,
    zoneHalf: 0.128,
    desc: '鳞片泛着晚霞橙红光泽，最爱在湖心跃出水面。',
  },
  {
    id: 'starlight_dragon',
    name: '星辉龙鱼',
    rarity: 4,
    minCm: 70,
    maxCm: 120,
    weight: 4,
    color: '#c084fc',
    diff: 0.72,
    zoneHalf: 0.118,
    desc: '传说栖息在星落湖深处的稀有星辉龙鱼，全身泛着璀璨星芒！',
  },
];

const DOCK_BONUS = {
  dock_south_island: { kohaku: 1.35, gold_koi: 1.45 },
  dock_north_falls: { jade_spirit: 1.85, river_bass: 1.25 },
  dock_nw_pier: { river_bass: 1.35, gold_koi: 1.35 },
  dock_sw_sunset: { sunset_snapper: 1.80, starlight_dragon: 2.10 },
};

export class UE5FishingSystem {
  constructor({ rpg, sound, notify }) {
    this.rpg = rpg;
    this.sound = sound;
    this.notify = notify;

    this.active = false;
    this.dock = null;
    this.state = 'idle'; // 'idle' | 'casting' | 'waiting' | 'bite' | 'reeling' | 'caught'
    this.stateTimer = 0;
    this.waitDuration = 2.6;
    this.biteWindow = 1.85;
    this.holdingReel = false;
    this.dexOpen = false;

    this.currentFish = null;
    this.lastCatch = null;

    // Reeling tension minigame state
    this.cursorPos = 0.45;
    this.cursorVel = 0;
    this.zoneCenter = 0.50;
    this.zoneTarget = 0.50;
    this.zoneHalf = 0.15;
    this.zoneMoveTimer = 0;
    this.progress = 0.28;
    this.inZone = false;
    this.reelElapsed = 0;

    // 3D Bobber & fishing line buffers
    this.bobberPos = [0, WATER_Y, 0];
    this.castStartPos = [0, WATER_Y + 1.4, 0];
    this.castGoalPos = [0, WATER_Y, 0];
    this.lineVerts = new Float32Array(16 * 3);
    this._splashAcc = 0;

    // Smooth lakeside fishing camera
    this.cam = {
      eye: [0, 0, 0],
      target: [0, 0, 0],
      fov: 46,
    };

    this.dex = this._loadDex();
    this._bindDom();
    this._bindKeys();
  }

  _loadDex() {
    try {
      const raw = localStorage.getItem(DEX_STORAGE_KEY);
      if (!raw) return { total: 0, species: {} };
      const parsed = JSON.parse(raw);
      return {
        total: Math.max(0, Math.floor(Number(parsed?.total) || 0)),
        species: parsed?.species && typeof parsed.species === 'object' ? parsed.species : {},
      };
    } catch {
      return { total: 0, species: {} };
    }
  }

  _saveDex() {
    try {
      localStorage.setItem(DEX_STORAGE_KEY, JSON.stringify(this.dex));
    } catch {}
  }

  getUnlockedCount() {
    return Object.keys(this.dex.species).filter((id) => (this.dex.species[id]?.count || 0) > 0).length;
  }

  getTotalCaught() {
    return this.dex.total || 0;
  }

  _bindDom() {
    this.elPanel = document.getElementById('rpg-fishing-hud');
    this.elDockName = document.getElementById('fish-dock-name');
    this.elDockSub = document.getElementById('fish-dock-sub');
    this.elStatus = document.getElementById('fish-status-text');
    this.elReelBox = document.getElementById('fish-reel-box');
    this.elReelZone = document.getElementById('fish-reel-zone');
    this.elReelCursor = document.getElementById('fish-reel-cursor');
    this.elReelProg = document.getElementById('fish-reel-prog');
    this.elReelPct = document.getElementById('fish-reel-pct');
    this.elCatchCard = document.getElementById('fish-catch-card');
    this.elCatchStars = document.getElementById('fish-catch-stars');
    this.elCatchName = document.getElementById('fish-catch-name');
    this.elCatchSize = document.getElementById('fish-catch-size');
    this.elCatchBadge = document.getElementById('fish-catch-badge');
    this.elCatchDesc = document.getElementById('fish-catch-desc');
    this.elActionBtn = document.getElementById('fish-action-btn');
    this.elDexBtn = document.getElementById('fish-dex-btn');
    this.elDexCount = document.getElementById('fish-dex-count');
    this.elDexDrawer = document.getElementById('fish-dex-drawer');
    this.elDexList = document.getElementById('fish-dex-list');
    this.elExitBtn = document.getElementById('fish-exit-btn');

    if (this.elActionBtn) {
      this.elActionBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        if (this.state === 'reeling') {
          this.holdingReel = true;
        } else {
          this.handlePrimaryAction();
        }
      });
      const releaseReel = () => { this.holdingReel = false; };
      this.elActionBtn.addEventListener('pointerup', releaseReel);
      this.elActionBtn.addEventListener('pointerleave', releaseReel);
      this.elActionBtn.addEventListener('pointercancel', releaseReel);
    }

    this.elExitBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.exit();
    });

    this.elDexBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.dexOpen = !this.dexOpen;
      if (this.elDexDrawer) this.elDexDrawer.hidden = !this.dexOpen;
      this.elDexBtn.setAttribute('aria-expanded', String(this.dexOpen));
      if (this.dexOpen) this._renderDexList();
      this.sound?.playTick?.();
    });
  }

  _bindKeys() {
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.target?.matches?.('input, textarea, [contenteditable]')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        if (this.state === 'reeling') {
          this.holdingReel = true;
        } else if (!e.repeat) {
          this.handlePrimaryAction();
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.exit();
      }
    }, true);

    window.addEventListener('keyup', (e) => {
      if (!this.active) return;
      if (e.code === 'Space') {
        this.holdingReel = false;
      }
    }, true);

    window.addEventListener('blur', () => {
      this.holdingReel = false;
    });
  }

  _rollFish() {
    const bonus = (this.dock && DOCK_BONUS[this.dock.id]) || {};
    let sum = 0;
    const weighted = FISH_SPECIES.map((sp) => {
      const w = sp.weight * (bonus[sp.id] || 1.0);
      sum += w;
      return { sp, w };
    });
    let r = Math.random() * sum;
    for (const item of weighted) {
      r -= item.w;
      if (r <= 0) return item.sp;
    }
    return FISH_SPECIES[0];
  }

  enter(dock) {
    if (!dock || !this.rpg) return;
    this.active = true;
    this.dock = dock;
    this.state = 'idle';
    this.stateTimer = 0;
    this.holdingReel = false;
    this.currentFish = null;
    this.lastCatch = null;
    this.dexOpen = false;
    if (this.elDexDrawer) this.elDexDrawer.hidden = true;

    // Snap player gracefully onto the wooden dock casting spot facing the central river
    const p = this.rpg.player;
    p.x = dock.standX;
    p.y = dock.standY;
    p.z = dock.standZ;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.speed = 0;
    p.grounded = true;
    p.gliding = false;
    p.gliderOpen = 0;
    p.yaw = dock.yaw;
    p.fishingPose = 1.0;
    p.fishingPull = 0.0;
    this.rpg.keys.clear();

    // Initialize cozy lakeside fishing camera smoothly from current RPG camera
    this.cam.eye = [...this.rpg.cam.eye];
    this.cam.target = [...this.rpg.cam.target];
    this.cam.fov = this.rpg.cam.fov || 48;

    this.bobberPos = [dock.waterX, WATER_Y, dock.waterZ];
    this.castGoalPos = [dock.waterX, WATER_Y, dock.waterZ];

    document.body.classList.add('fishing-active');
    if (this.elPanel) {
      this.elPanel.hidden = false;
      this.elPanel.setAttribute('aria-hidden', 'false');
    }
    if (this.elDockName) this.elDockName.textContent = dock.name;
    if (this.elDockSub) this.elDockSub.textContent = dock.desc;
    this._syncHud();
    this.sound?.playSelect?.();
    this.notify?.(`已来到「${dock.name}」，按 Space 或点击抛竿开始钓鱼`);
  }

  exit() {
    if (!this.active) return;
    this.active = false;
    this.holdingReel = false;
    this.state = 'idle';
    this.currentFish = null;
    if (this.rpg?.player) {
      this.rpg.player.fishingPose = 0;
      this.rpg.player.fishingPull = 0;
      // Hand back smooth camera orientation behind player
      this.rpg.cam.yaw = this.rpg.player.yaw - Math.PI;
      this.rpg.cam.pitch = 0.24;
    }
    document.body.classList.remove('fishing-active');
    if (this.elPanel) {
      this.elPanel.hidden = true;
      this.elPanel.setAttribute('aria-hidden', 'true');
    }
    this.sound?.playTick?.();
  }

  handlePrimaryAction() {
    if (!this.active) return;
    if (this.state === 'idle' || this.state === 'caught') {
      this._startCast();
    } else if (this.state === 'waiting') {
      // Early pull-in
      this.state = 'idle';
      this.stateTimer = 0;
      this.sound?.playFishMiss?.();
      this.notify?.('提前收竿了，等浮漂下沉再提竿吧~');
      this._syncHud();
    } else if (this.state === 'bite') {
      this._startReeling();
    }
  }

  _startCast() {
    if (!this.dock) return;
    this.state = 'casting';
    this.stateTimer = 0;
    this.lastCatch = null;
    this.currentFish = this._rollFish();
    // Subtle random scatter in the water right ahead of the dock so every cast feels natural
    const sideX = -this.dock.dirZ;
    const sideZ = this.dock.dirX;
    const lat = (Math.random() - 0.5) * 2.8;
    const fwd = 4.6 + Math.random() * 2.2;
    this.castGoalPos = [
      this.dock.x + this.dock.dirX * fwd + sideX * lat,
      WATER_Y,
      this.dock.z + this.dock.dirZ * fwd + sideZ * lat,
    ];
    this.castStartPos = [
      this.dock.standX + this.dock.dirX * 1.4,
      this.dock.standY + 2.2,
      this.dock.standZ + this.dock.dirZ * 1.4,
    ];
    this.bobberPos = [...this.castStartPos];
    this.waitDuration = 1.9 + Math.random() * 2.3;
    this.sound?.playFishCast?.();
    this._syncHud();
  }

  _startReeling() {
    const fish = this.currentFish || FISH_SPECIES[0];
    this.state = 'reeling';
    this.stateTimer = 0;
    this.reelElapsed = 0;
    this.holdingReel = false;
    this.cursorPos = 0.45;
    this.cursorVel = 0;
    this.zoneHalf = fish.zoneHalf;
    this.zoneCenter = 0.50;
    this.zoneTarget = 0.30 + Math.random() * 0.40;
    this.zoneMoveTimer = 0.7;
    this.progress = 0.30;
    this.inZone = true;
    this.sound?.playSelect?.();
    this.rpg?._spawnResonanceBurst?.(this.bobberPos[0], WATER_Y + 0.25, this.bobberPos[2], 12);
    this._syncHud();
  }

  _completeCatch() {
    const fish = this.currentFish || FISH_SPECIES[0];
    const sizeCm = Number((fish.minCm + Math.random() * (fish.maxCm - fish.minCm)).toFixed(1));
    const prev = this.dex.species[fish.id] || { count: 0, bestCm: 0 };
    const isNewSpecies = prev.count === 0;
    const isNewRecord = !isNewSpecies && sizeCm > prev.bestCm;
    this.dex.species[fish.id] = {
      count: prev.count + 1,
      bestCm: Math.max(prev.bestCm || 0, sizeCm),
    };
    this.dex.total = (this.dex.total || 0) + 1;
    this._saveDex();

    this.lastCatch = { fish, sizeCm, isNewSpecies, isNewRecord };
    this.state = 'caught';
    this.stateTimer = 0;
    this.holdingReel = false;
    this.sound?.playFishCatch?.(fish.rarity);
    this.rpg?._spawnResonanceBurst?.(this.bobberPos[0], WATER_Y + 0.45, this.bobberPos[2], 18);
    this.notify?.(`钓到了 ${'★'.repeat(fish.rarity)} ${fish.name}（${sizeCm} cm）！`);
    this._syncHud();
    if (this.dexOpen) this._renderDexList();
  }

  _renderDexList() {
    if (!this.elDexList) return;
    this.elDexList.innerHTML = FISH_SPECIES.map((sp) => {
      const rec = this.dex.species[sp.id];
      const unlocked = rec && rec.count > 0;
      const stars = '★'.repeat(sp.rarity);
      return `
        <div class="fish-dex-item ${unlocked ? 'is-unlocked' : 'is-locked'}">
          <span class="fdi-dot" style="background:${unlocked ? sp.color : 'rgba(148,163,184,0.35)'}"></span>
          <div class="fdi-main">
            <div class="fdi-name">${unlocked ? sp.name : '？？？'} <span class="fdi-stars">${stars}</span></div>
            <div class="fdi-meta">${unlocked ? `已钓 ${rec.count} 条 · 最大 ${rec.bestCm.toFixed(1)} cm` : '在星落湖钓台垂钓解锁'}</div>
          </div>
        </div>`;
    }).join('');
  }

  _syncHud() {
    if (!this.elPanel) return;
    if (this.elDexCount) {
      this.elDexCount.textContent = `${this.getUnlockedCount()}/${FISH_SPECIES.length} · 共${this.getTotalCaught()}条`;
    }
    this.elPanel.dataset.state = this.state;
    if (this.elReelBox) this.elReelBox.hidden = this.state !== 'reeling';
    if (this.elCatchCard) this.elCatchCard.hidden = this.state !== 'caught' || !this.lastCatch;

    if (this.state === 'idle') {
      if (this.elStatus) this.elStatus.textContent = '湖面锦鲤游弋，按 Space 或点击抛竿垂钓';
      if (this.elActionBtn) this.elActionBtn.textContent = '抛竿 (Space)';
    } else if (this.state === 'casting') {
      if (this.elStatus) this.elStatus.textContent = '正在抛竿入水…';
      if (this.elActionBtn) this.elActionBtn.textContent = '抛竿中…';
    } else if (this.state === 'waiting') {
      if (this.elStatus) this.elStatus.textContent = '浮漂轻晃，静候鱼儿上钩…';
      if (this.elActionBtn) this.elActionBtn.textContent = '收竿';
    } else if (this.state === 'bite') {
      if (this.elStatus) this.elStatus.textContent = '！鱼儿咬钩了！快按 Space / 点击提竿！';
      if (this.elActionBtn) this.elActionBtn.textContent = '立刻提竿！(Space)';
    } else if (this.state === 'reeling') {
      if (this.elStatus) this.elStatus.textContent = '长按 Space / 按钮，将鱼钩保持在金色张力区内！';
      if (this.elActionBtn) this.elActionBtn.textContent = '长按收线 (Space)';
    } else if (this.state === 'caught' && this.lastCatch) {
      const { fish, sizeCm, isNewSpecies, isNewRecord } = this.lastCatch;
      if (this.elStatus) this.elStatus.textContent = `渔获入篓！按 Space 继续抛竿`;
      if (this.elActionBtn) this.elActionBtn.textContent = '继续抛竿 (Space)';
      if (this.elCatchStars) {
        this.elCatchStars.textContent = '★'.repeat(fish.rarity);
        this.elCatchStars.style.color = fish.color;
      }
      if (this.elCatchName) this.elCatchName.textContent = fish.name;
      if (this.elCatchSize) this.elCatchSize.textContent = `${sizeCm.toFixed(1)} cm`;
      if (this.elCatchBadge) {
        this.elCatchBadge.hidden = !(isNewSpecies || isNewRecord);
        this.elCatchBadge.textContent = isNewSpecies ? '新图鉴!' : isNewRecord ? '新纪录!' : '';
      }
      if (this.elCatchDesc) this.elCatchDesc.textContent = fish.desc;
    }
  }

  update(dt, elapsed) {
    if (!this.active || !this.dock) return;
    this.stateTimer += dt;
    const p = this.rpg.player;
    p.x = this.dock.standX;
    p.y = this.dock.standY;
    p.z = this.dock.standZ;
    p.yaw = this.dock.yaw;
    p.fishingPose = 1.0;

    // 1. State Machine Transitions
    if (this.state === 'casting') {
      const dur = 0.42;
      const t = clamp(this.stateTimer / dur, 0, 1);
      const ease = 1 - (1 - t) * (1 - t);
      this.bobberPos[0] = this.castStartPos[0] + (this.castGoalPos[0] - this.castStartPos[0]) * ease;
      this.bobberPos[2] = this.castStartPos[2] + (this.castGoalPos[2] - this.castStartPos[2]) * ease;
      this.bobberPos[1] = this.castStartPos[1] + (WATER_Y - this.castStartPos[1]) * ease + Math.sin(t * Math.PI) * 1.45;
      p.fishingPull = Math.sin(t * Math.PI) * 0.85;
      if (t >= 1) {
        this.state = 'waiting';
        this.stateTimer = 0;
        this.bobberPos = [...this.castGoalPos];
        this.rpg?._spawnResonanceBurst?.(this.bobberPos[0], WATER_Y + 0.12, this.bobberPos[2], 8);
        this._syncHud();
      }
    } else if (this.state === 'waiting') {
      p.fishingPull *= Math.max(0, 1 - dt * 6);
      this.bobberPos[0] = this.castGoalPos[0] + Math.sin(elapsed * 1.8) * 0.08;
      this.bobberPos[2] = this.castGoalPos[2] + Math.cos(elapsed * 1.5) * 0.08;
      this.bobberPos[1] = WATER_Y + Math.sin(elapsed * 3.8) * 0.045;
      if (this.stateTimer >= this.waitDuration) {
        this.state = 'bite';
        this.stateTimer = 0;
        this.sound?.playFishBite?.();
        this.rpg?._spawnResonanceBurst?.(this.bobberPos[0], WATER_Y + 0.22, this.bobberPos[2], 14);
        this._syncHud();
      }
    } else if (this.state === 'bite') {
      p.fishingPull = 0.22 + Math.sin(elapsed * 24) * 0.10;
      this.bobberPos[0] = this.castGoalPos[0] + Math.sin(elapsed * 26) * 0.14;
      this.bobberPos[2] = this.castGoalPos[2] + Math.cos(elapsed * 22) * 0.14;
      this.bobberPos[1] = WATER_Y - 0.16 + Math.sin(elapsed * 28) * 0.08;
      if (this.stateTimer >= this.biteWindow) {
        this.state = 'idle';
        this.stateTimer = 0;
        this.sound?.playFishMiss?.();
        this.notify?.('慢了一拍，鱼儿甩尾游走了，再抛一竿试试~');
        this._syncHud();
      }
    } else if (this.state === 'reeling') {
      const fish = this.currentFish || FISH_SPECIES[0];
      this.reelElapsed += dt;
      // Moving golden sweet-zone
      this.zoneMoveTimer -= dt;
      if (this.zoneMoveTimer <= 0) {
        this.zoneMoveTimer = 0.55 + Math.random() * (1.05 - fish.diff * 0.55);
        const minC = this.zoneHalf + 0.05;
        const maxC = 1.0 - this.zoneHalf - 0.05;
        this.zoneTarget = minC + Math.random() * (maxC - minC);
      }
      const zoneSpd = 0.22 + fish.diff * 0.42;
      const zDiff = this.zoneTarget - this.zoneCenter;
      this.zoneCenter += clamp(zDiff, -zoneSpd * dt, zoneSpd * dt);

      // Responsive spring-feel cursor driven by Space / Hold button
      const accel = this.holdingReel ? 2.45 : -2.05;
      this.cursorVel = clamp(this.cursorVel + accel * dt, -0.82, 0.86);
      this.cursorPos = clamp(this.cursorPos + this.cursorVel * dt, 0.02, 0.98);
      if (this.cursorPos <= 0.021 || this.cursorPos >= 0.979) this.cursorVel *= -0.15;

      this.inZone = Math.abs(this.cursorPos - this.zoneCenter) <= this.zoneHalf;
      if (this.inZone) {
        this.progress = clamp(this.progress + dt * (0.34 - fish.diff * 0.09), 0, 1);
      } else {
        this.progress = clamp(this.progress - dt * (0.14 + fish.diff * 0.06), 0, 1);
      }

      // Dynamic bobber darting & rod bend feedback while reeling
      p.fishingPull = 0.55 + (this.holdingReel ? 0.35 : 0.0) + Math.sin(elapsed * 14) * 0.08;
      const pullFrac = this.progress * 0.38;
      const dart = Math.sin(elapsed * (7.5 + fish.diff * 5.0)) * 0.85;
      const sideX = -this.dock.dirZ;
      const sideZ = this.dock.dirX;
      this.bobberPos[0] = this.castGoalPos[0] - this.dock.dirX * (pullFrac * 3.0) + sideX * dart;
      this.bobberPos[2] = this.castGoalPos[2] - this.dock.dirZ * (pullFrac * 3.0) + sideZ * dart;
      this.bobberPos[1] = WATER_Y - 0.08 + Math.sin(elapsed * 16) * 0.09;

      this._splashAcc += dt;
      if (this._splashAcc > 0.24) {
        this._splashAcc = 0;
        this.rpg?._spawnResonanceBurst?.(this.bobberPos[0], WATER_Y + 0.14, this.bobberPos[2], 5);
      }

      // Live tension bar DOM sync
      if (this.elReelZone) {
        this.elReelZone.style.left = `${((this.zoneCenter - this.zoneHalf) * 100).toFixed(1)}%`;
        this.elReelZone.style.width = `${(this.zoneHalf * 200).toFixed(1)}%`;
        this.elReelZone.classList.toggle('is-hit', this.inZone);
      }
      if (this.elReelCursor) {
        this.elReelCursor.style.left = `${(this.cursorPos * 100).toFixed(1)}%`;
        this.elReelCursor.classList.toggle('is-hit', this.inZone);
      }
      if (this.elReelProg) {
        this.elReelProg.style.width = `${Math.round(this.progress * 100)}%`;
      }
      if (this.elReelPct) {
        this.elReelPct.textContent = `${Math.round(this.progress * 100)}%`;
      }

      if (this.progress >= 1.0) {
        this._completeCatch();
      } else if (this.progress <= 0.0 && this.reelElapsed > 1.8) {
        this.state = 'idle';
        this.stateTimer = 0;
        this.holdingReel = false;
        this.sound?.playFishMiss?.();
        this.notify?.('鱼线松脱了，鱼儿游回湖心啦，再试一次吧~');
        this._syncHud();
      }
    } else {
      p.fishingPull *= Math.max(0, 1 - dt * 6);
    }

    // 2. Smooth Cinematic Over-The-Shoulder Lakeside Fishing Camera
    const d = this.dock;
    const rightX = -d.dirZ;
    const rightZ = d.dirX;
    const goalEye = [
      d.standX - d.dirX * 3.85 + rightX * 2.15,
      d.standY + 2.45,
      d.standZ - d.dirZ * 3.85 + rightZ * 2.15,
    ];
    const goalTarget = [
      d.standX + d.dirX * 4.2,
      WATER_Y + 0.55,
      d.standZ + d.dirZ * 4.2,
    ];
    const damp = Math.min(1, dt * 6.5);
    for (let i = 0; i < 3; i++) {
      this.cam.eye[i] += (goalEye[i] - this.cam.eye[i]) * damp;
      this.cam.target[i] += (goalTarget[i] - this.cam.target[i]) * damp;
    }
    const tgtFov = this.state === 'reeling' ? 43 : 47;
    this.cam.fov += (tgtFov - this.cam.fov) * damp;
  }

  getCamera() {
    return this.cam;
  }

  /**
   * Computes 3D Bamboo Rod matrix, Bobber matrix, 16-segment curved Fishing Line vertices & Water Ripple vec4
   */
  getRenderState(elapsed = 0) {
    if (!this.active || !this.dock) return null;
    const p = this.rpg.player;
    const yaw = this.dock.yaw;
    const pull = p.fishingPull || 0;

    // Rod pivots cleanly from the Traveler's right hand holding position!
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    const rightX = cosY;
    const rightZ = -sinY;
    const handX = p.x + rightX * 0.24 + sinY * 0.34;
    const handY = p.y + 1.12;
    const handZ = p.z + rightZ * 0.24 + cosY * 0.34;

    const pitch = -0.10 - pull * 0.42 + Math.sin(elapsed * 2.2) * 0.018;
    const sway = this.state === 'reeling' ? Math.sin(elapsed * 12.0) * 0.07 : Math.sin(elapsed * 1.4) * 0.015;

    const rodMatrix = mat4Create();
    mat4FromTranslation(rodMatrix, handX, handY, handZ);
    mat4RotateY(rodMatrix, rodMatrix, yaw + sway);
    mat4RotateX(rodMatrix, rodMatrix, pitch);
    mat4RotateZ(rodMatrix, rodMatrix, 0.05);

    // Compute exact world position of rod tip (local (0, 1.06, 2.76))
    const lx = 0, ly = 1.06, lz = 2.76;
    const tipX = rodMatrix[0] * lx + rodMatrix[4] * ly + rodMatrix[8] * lz + rodMatrix[12];
    const tipY = rodMatrix[1] * lx + rodMatrix[5] * ly + rodMatrix[9] * lz + rodMatrix[13];
    const tipZ = rodMatrix[2] * lx + rodMatrix[6] * ly + rodMatrix[10] * lz + rodMatrix[14];

    const lineOut = this.state === 'casting' || this.state === 'waiting' || this.state === 'bite' || this.state === 'reeling';
    let bobberMatrix = null;
    const bobberRipple = [0, 0, 0, 0];

    if (lineOut) {
      const bx = this.bobberPos[0];
      const by = this.bobberPos[1];
      const bz = this.bobberPos[2];
      bobberMatrix = mat4Create();
      mat4FromTranslation(bobberMatrix, bx, by, bz);
      if (this.state === 'bite' || this.state === 'reeling') {
        mat4RotateZ(bobberMatrix, bobberMatrix, Math.sin(elapsed * 22) * 0.25);
      }

      // 16-segment smooth fishing line from rod tip -> bobber top (slack sag when waiting, taut when reeling!)
      const sag = this.state === 'reeling' ? 0.08 : this.state === 'bite' ? 0.14 : 0.42;
      const bTopY = by + 0.36;
      for (let i = 0; i < 16; i++) {
        const t = i / 15;
        this.lineVerts[i * 3 + 0] = tipX + (bx - tipX) * t;
        this.lineVerts[i * 3 + 1] = tipY + (bTopY - tipY) * t - Math.sin(t * Math.PI) * sag;
        this.lineVerts[i * 3 + 2] = tipZ + (bz - tipZ) * t;
      }

      if (this.state !== 'casting') {
        bobberRipple[0] = bx;
        bobberRipple[1] = WATER_Y;
        bobberRipple[2] = bz;
        bobberRipple[3] = (this.state === 'bite' || this.state === 'reeling') ? 2.0 : 1.0;
      }
    }

    return {
      rodMatrix,
      bobberMatrix,
      lineOut,
      lineVerts: this.lineVerts,
      bobberRipple,
      taut: this.state === 'bite' || this.state === 'reeling',
    };
  }
}
