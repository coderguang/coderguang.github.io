/**
 * Genshin Impact x UE5 Third-Person RPG Overlay HUD
 * - Top-Left Circular Ecological Terrain Minimap (pre-baked terrain/lake/forest/road base + live Waypoints, Crystals & FOV)
 * - Center-Top Auto-Fading Cinematic Region Discovery Banner with Golden Filigree Hairline
 * - Right-of-Center (Desktop) / Bottom-Center (Mobile) Genshin-Style Ivory-Gold [E] Interaction Card
 * - Auto-Hiding SVG Stamina Crescent Arc beside character shoulder while sprinting/jumping
 * - Top-Right Quick Actions (Time-of-Day Cycle & Refresh Crystals) + Mobile Virtual Thumbstick
 */

import { RPG_ZONES } from './ue5-rpg.js?v=v40';
import {
  PLAYABLE_RADIUS, WATER_Y, BRIDGE_DEFS, PLAYER_HEIGHT, FISHING_DOCKS,
  sampleTerrainHeight, sampleRoadAndPlazaMask, getBiomeIdAt,
} from './ue5-geometry.js?v=v40';
import { FormatCount } from './ue5-blog-api.js?v=v39';
import { GH_MARK_SVG, SafeAvatarUrl } from './ue5-chat.js?v=v39';

const STAMINA_ARC_LEN = 100.53; // 240 deg of r=24 SVG circle

const HIGHLAND_REGIONS = {
  6: {
    id: 6,
    name: '珠穆朗玛雪峰',
    shortName: '珠峰雪巅',
    sub: '540m 雪顶（300倍身高） · 630m 云巅天台（350倍身高）',
    color: '#bae6fd',
  },
  7: {
    id: 7,
    name: '天际边缘云岭',
    shortName: '天际云岭',
    sub: '10倍大世界南端绝壁 · 285m 凌云全景滑翔圣殿',
    color: '#fbbf24',
  },
};

export class RpgHud {
  constructor({ rpg, sound, onExit, onOpenPost, onCycleTod, onLikeMcNpc }) {
    this.rpg = rpg;
    this.sound = sound;
    this.onExit = onExit;
    this.onOpenPost = onOpenPost;
    this.onCycleTod = onCycleTod;
    this.onLikeMcNpc = onLikeMcNpc;

    this.elRoot = document.getElementById('rpg-hud');

    // Top-Left Minimap + Compact Biome Meta + Waypoint Drawer
    this.elZoneAccent = document.getElementById('rpg-zone-accent');
    this.elZoneName = document.getElementById('rpg-zone-name');
    this.elExplored = document.getElementById('rpg-explored-count');
    this.elTotal = document.getElementById('rpg-total-count');
    this.elPct = document.getElementById('rpg-explore-pct');
    this.elFill = document.getElementById('rpg-explore-fill');
    this.elMinimap = document.getElementById('rpg-minimap');
    this.ctx = this.elMinimap?.getContext('2d') || null;
    this.elCoords = document.getElementById('rpg-radar-coords');
    this.elFtToggle = document.getElementById('rpg-ft-toggle');
    this.elFtList = document.getElementById('rpg-ft-list');
    this.ftOpen = false;

    // Center-Top Auto-Fading Region Discovery Banner
    this.elDiscovery = document.getElementById('rpg-zone-discovery');
    this.elZdTitle = document.getElementById('rpg-zd-title');
    this.elZdSub = document.getElementById('rpg-zd-sub');
    this._discoveryTimer = null;

    // Auto-Hiding Stamina Arc
    this.elStaminaWrap = document.getElementById('rpg-stamina-arc');
    this.elStaminaFill = document.getElementById('rpg-stamina-fill');
    this._lastStamina = 1.0;

    // Top-Right Quick Action Pills + Photo Mode + Interactive World Map Modal
    this.elTodBtn = document.getElementById('rpg-tod-btn');
    this.elTodLabel = document.getElementById('rpg-tod-label');
    this.elQuickRefreshBtn = document.getElementById('rpg-quick-refresh-btn');
    this.elPhotoBtn = document.getElementById('rpg-photo-btn');
    this.elPhotoExit = document.getElementById('rpg-photo-exit');
    this.elMinimapBtn = document.getElementById('rpg-minimap-btn');
    this.elWorldMap = document.getElementById('rpg-worldmap-modal');
    this.elWorldMapCanvas = document.getElementById('rpg-worldmap-canvas');
    this.wmCtx = this.elWorldMapCanvas?.getContext('2d') || null;
    this.elWorldMapPins = document.getElementById('rpg-worldmap-pins');
    this.elWorldMapClose = document.getElementById('rpg-worldmap-close');
    this.elWmZones = document.getElementById('rpg-wm-zones');
    this.elWmDocks = document.getElementById('rpg-wm-docks');
    this.elWmLandmarks = document.getElementById('rpg-wm-landmarks');
    this.photoMode = false;
    this.worldMapOpen = false;
    this._landmarksMeta = [
      { name: '珠峰350层云巅 (630m)', x: -412.0, z: -551.0, pinX: -390.0, pinZ: -640.0, showPin: true, tpX: -417.0, tpZ: -557.8, lookX: 0.0, lookZ: 0.0, col: '#e0f2fe' },
      { name: '珠穆朗玛峰顶 (540m)', x: -429.0, z: -545.5, pinX: -460.0, pinZ: -440.0, showPin: true, tpX: -429.0, tpZ: -545.5, lookX: 0.0, lookZ: 0.0, col: '#bae6fd' },
      { name: '天际边缘高台 (285m)', x: 0.0, z: 946.0, pinX: 0.0, pinZ: 930.0, showPin: true, tpX: 0.0, tpZ: 952.2, lookX: 0.0, lookZ: 0.0, col: '#fbbf24' },
      { name: '摘星滑翔台 (50m)', x: 8.5, z: -94.5, pinX: 0.0, pinZ: 0.0, pinLabel: '星落湖心区 · 50m高台', showPin: true, tpX: 8.8, tpZ: -95.6, lookX: 4.0, lookZ: -80.0, col: '#38bdf8' },
      { name: '蒙德风车', x: 84.0, z: -34.0, tpX: 74.0, tpZ: -27.0, col: '#f87171' },
      { name: '湖畔木屋', x: -46.5, z: -6.0, tpX: -31.5, tpZ: -11.0, col: '#fb923c' },
      { name: '璃月牌坊', x: 25.5, z: 44.5, tpX: 19.0, tpZ: 39.0, col: '#f59e0b' },
      { name: '飞瀑彩虹亭', x: -21.5, z: -74.0, tpX: -12.0, tpZ: -75.0, col: '#f472b6' },
    ];

    // Proximity [E] Prompt
    this.elPrompt = document.getElementById('rpg-interact-prompt');
    this.elPromptBtn = document.getElementById('rpg-interact-btn');
    this.elPromptCat = document.getElementById('rpg-prompt-cat');
    this.elPromptDate = document.getElementById('rpg-prompt-date');
    this.elPromptStatus = document.getElementById('rpg-prompt-status');
    this.elPromptStats = document.getElementById('rpg-prompt-stats');
    this.elPromptTitle = document.getElementById('rpg-prompt-title');
    this.elPromptCta = document.getElementById('rpg-prompt-cta');
    this.api = null;

    this.elLabelsWrap = document.getElementById('rpg-world-labels');
    this.elPeerLabelsWrap = document.getElementById('rpg-peer-labels');
    this.elExitBtn = document.getElementById('rpg-exit-btn');
    this.elRefreshBtn = document.getElementById('rpg-refresh-btn');
    this.net = null;
    this.peerLabelPool = [];
    this._hostNpcSlot = null;
    this._mcNpcSlot = null;
    this._mcLikePopTimer = null;

    // Touch controls
    this.elTouchControls = document.getElementById('rpg-touch-controls');
    this.elJoystick = document.getElementById('rpg-joystick');
    this.elJoyNub = document.getElementById('rpg-joystick-nub');
    this.elTouchJump = document.getElementById('rpg-touch-jump');
    this.elTouchSprint = document.getElementById('rpg-touch-sprint');
    this.elTouchInteract = document.getElementById('rpg-touch-interact');
    this._resetJoyFn = null;

    this.labelPool = [];
    this._lastZoneId = -1;
    this._lastDiscoverySeq = -1;
    this._lastTargetKey = '';
    this._lastExplored = -1;
    this._radarTick = 0;
    this._baseMapCanvas = null;
    this._treeMapPoints = [];

    this._initMinimapDpr();
    this._bakeBaseTerrainMap();
    this._initLabelPool();
    this._renderFastTravel();
    this._renderWorldMapControls();
    this._bindEvents();
  }

  setTreeMapPoints(points) {
    this._treeMapPoints = points || [];
    this._bakeBaseTerrainMap();
  }

  setNet(net) {
    this.net = net;
  }

  /** Blog service client: [E] crystal card shows live views / comment counts once stats load */
  setApi(api) {
    this.api = api;
    api?.onStatsChange(() => {
      this._lastTargetKey = '';
    });
  }

  flashMcNpcLike() {
    const btn = this._mcNpcSlot?.likeBtn;
    if (!btn) return;
    btn.classList.remove('is-popped');
    void btn.offsetWidth;
    btn.classList.add('is-popped');
    clearTimeout(this._mcLikePopTimer);
    this._mcLikePopTimer = setTimeout(() => btn.classList.remove('is-popped'), 620);
  }

  syncPeerLabels(remotePeers, viewProj, width, height, hostNpc = null, mcNpc = null) {
    if (!this.elPeerLabelsWrap) return;
    if (!this.rpg?.active || this.photoMode) {
      for (const slot of this.peerLabelPool) slot.el.hidden = true;
      if (this._hostNpcSlot) this._hostNpcSlot.wrap.hidden = true;
      if (this._mcNpcSlot) this._mcNpcSlot.wrap.hidden = true;
      return;
    }

    // Dedicated Spawn-Point Blogger Host NPC Nameplate + Floating Speech Bubble
    if (hostNpc) {
      if (!this._hostNpcSlot) {
        const wrap = document.createElement('div');
        wrap.className = 'rpg-host-wrap';
        wrap.hidden = true;
        wrap.innerHTML =
          '<div class="rpg-host-bubble" hidden></div>' +
          '<div class="rpg-peer-tag is-host">' +
          '<span class="host-crown">★</span>' +
          '<span class="peer-name">博主 · royalchen</span>' +
          '<span class="peer-state">博客主人</span>' +
          '</div>';
        this.elPeerLabelsWrap.appendChild(wrap);
        this._hostNpcSlot = {
          wrap,
          bubble: wrap.querySelector('.rpg-host-bubble'),
        };
      }
      const px0 = this.rpg.player.x, py0 = this.rpg.player.y, pz0 = this.rpg.player.z;
      const dHost = Math.hypot(hostNpc.x - px0, hostNpc.y - py0, hostNpc.z - pz0);
      let showHost = false;
      if (dHost <= 85.0) {
        const wx = hostNpc.x, wy = hostNpc.y + 2.18, wz = hostNpc.z;
        const cx = viewProj[0] * wx + viewProj[4] * wy + viewProj[8] * wz + viewProj[12];
        const cy = viewProj[1] * wx + viewProj[5] * wy + viewProj[9] * wz + viewProj[13];
        const cz = viewProj[2] * wx + viewProj[6] * wy + viewProj[10] * wz + viewProj[14];
        const cw = viewProj[3] * wx + viewProj[7] * wy + viewProj[11] * wz + viewProj[15];
        if (cw > 0.2) {
          const ndcX = cx / cw, ndcY = cy / cw, ndcZ = cz / cw;
          if (ndcX >= -0.96 && ndcX <= 0.96 && ndcY >= -0.92 && ndcY <= 0.94 && ndcZ >= -1.0 && ndcZ <= 1.0) {
            const sx = Math.max(96, Math.min(width - 96, (ndcX * 0.5 + 0.5) * width));
            const sy = Math.max(82, Math.min(height - 54, (-ndcY * 0.5 + 0.5) * height));
            this._hostNpcSlot.wrap.hidden = false;
            this._hostNpcSlot.wrap.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
            const hasBubble = hostNpc.bubbleTimer > 0 && Boolean(hostNpc.bubbleText);
            this._hostNpcSlot.bubble.hidden = !hasBubble;
            if (hasBubble && this._hostNpcSlot.bubble.textContent !== hostNpc.bubbleText) {
              this._hostNpcSlot.bubble.textContent = hostNpc.bubbleText;
            }
            showHost = true;
          }
        }
      }
      if (!showHost) this._hostNpcSlot.wrap.hidden = true;
    } else if (this._hostNpcSlot) {
      this._hostNpcSlot.wrap.hidden = true;
    }

    // Minecraft-Style Mini NPC on 630m Mount Everest Peak: Floating Clickable 👍 Like Icon + Story Intro Bubble
    if (mcNpc) {
      if (!this._mcNpcSlot) {
        const wrap = document.createElement('div');
        wrap.className = 'rpg-mc-wrap';
        wrap.hidden = true;
        wrap.innerHTML =
          '<div class="rpg-mc-like-row">' +
          '<button type="button" class="rpg-mc-like-btn" title="给爱飞的小方块点赞（单用户每秒限 1 次，或按 F）">' +
          '<span class="mc-like-icon" aria-hidden="true">👍</span>' +
          '<span class="mc-like-count">0</span>' +
          '<span class="mc-like-pop" aria-hidden="true">+1</span>' +
          '</button>' +
          '</div>' +
          '<div class="rpg-mc-bubble"></div>' +
          '<div class="rpg-peer-tag is-mc">' +
          '<span class="mc-badge" aria-hidden="true">⛏</span>' +
          '<span class="peer-name">爱飞的小方块</span>' +
          '<span class="peer-state">我的世界迷</span>' +
          '</div>';
        const likeBtn = wrap.querySelector('.rpg-mc-like-btn');
        likeBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
        likeBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.onLikeMcNpc?.();
        });
        this.elPeerLabelsWrap.appendChild(wrap);
        this._mcNpcSlot = {
          wrap,
          likeBtn,
          likeCount: wrap.querySelector('.mc-like-count'),
          bubble: wrap.querySelector('.rpg-mc-bubble'),
        };
      }
      const px0 = this.rpg.player.x, py0 = this.rpg.player.y, pz0 = this.rpg.player.z;
      const dMc = Math.hypot(mcNpc.x - px0, mcNpc.y - py0, mcNpc.z - pz0);
      let showMc = false;
      if (dMc <= 95.0) {
        const wx = mcNpc.x, wy = mcNpc.y + 1.52, wz = mcNpc.z;
        const cx = viewProj[0] * wx + viewProj[4] * wy + viewProj[8] * wz + viewProj[12];
        const cy = viewProj[1] * wx + viewProj[5] * wy + viewProj[9] * wz + viewProj[13];
        const cz = viewProj[2] * wx + viewProj[6] * wy + viewProj[10] * wz + viewProj[14];
        const cw = viewProj[3] * wx + viewProj[7] * wy + viewProj[11] * wz + viewProj[15];
        if (cw > 0.2) {
          const ndcX = cx / cw, ndcY = cy / cw, ndcZ = cz / cw;
          if (ndcX >= -0.96 && ndcX <= 0.96 && ndcY >= -0.92 && ndcY <= 0.94 && ndcZ >= -1.0 && ndcZ <= 1.0) {
            const sx = Math.max(110, Math.min(width - 110, (ndcX * 0.5 + 0.5) * width));
            const sy = Math.max(110, Math.min(height - 54, (-ndcY * 0.5 + 0.5) * height));
            this._mcNpcSlot.wrap.hidden = false;
            this._mcNpcSlot.wrap.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
            const likeTxt = FormatCount(mcNpc.likes || 0);
            if (this._mcNpcSlot.likeCount.textContent !== likeTxt) {
              this._mcNpcSlot.likeCount.textContent = likeTxt;
            }
            const showBubble = dMc <= 42.0 && Boolean(mcNpc.bubbleText);
            this._mcNpcSlot.bubble.hidden = !showBubble;
            if (showBubble && this._mcNpcSlot.bubble.textContent !== mcNpc.bubbleText) {
              this._mcNpcSlot.bubble.textContent = mcNpc.bubbleText;
            }
            showMc = true;
          }
        }
      }
      if (!showMc) this._mcNpcSlot.wrap.hidden = true;
    } else if (this._mcNpcSlot) {
      this._mcNpcSlot.wrap.hidden = true;
    }

    if (!remotePeers || remotePeers.length === 0) {
      for (const slot of this.peerLabelPool) slot.el.hidden = true;
      return;
    }
    const maxTags = Math.min(16, remotePeers.length);
    while (this.peerLabelPool.length < maxTags) {
      const el = document.createElement('div');
      el.className = 'rpg-peer-tag';
      el.hidden = true;
      el.innerHTML = '<span class="peer-dot"></span><span class="peer-gh" hidden></span><span class="peer-name"></span><span class="peer-state"></span>';
      this.elPeerLabelsWrap.appendChild(el);
      this.peerLabelPool.push({
        el,
        dot: el.querySelector('.peer-dot'),
        gh: el.querySelector('.peer-gh'),
        ghKey: '',
        name: el.querySelector('.peer-name'),
        state: el.querySelector('.peer-state'),
      });
    }
    let used = 0;
    const seenIds = new Set();
    const px0 = this.rpg.player.x, py0 = this.rpg.player.y, pz0 = this.rpg.player.z;
    for (let i = 0; i < remotePeers.length && used < this.peerLabelPool.length; i++) {
      const rp = remotePeers[i];
      if (!rp || seenIds.has(rp.id)) continue;
      seenIds.add(rp.id);
      const d = Math.hypot(rp.x - px0, rp.y - py0, rp.z - pz0);
      if (d > 90.0) continue;
      const wx = rp.x, wy = rp.y + 2.15, wz = rp.z;
      const cx = viewProj[0] * wx + viewProj[4] * wy + viewProj[8] * wz + viewProj[12];
      const cy = viewProj[1] * wx + viewProj[5] * wy + viewProj[9] * wz + viewProj[13];
      const cz = viewProj[2] * wx + viewProj[6] * wy + viewProj[10] * wz + viewProj[14];
      const cw = viewProj[3] * wx + viewProj[7] * wy + viewProj[11] * wz + viewProj[15];
      if (cw <= 0.2) continue;
      const ndcX = cx / cw, ndcY = cy / cw, ndcZ = cz / cw;
      if (ndcX < -0.96 || ndcX > 0.96 || ndcY < -0.92 || ndcY > 0.94 || ndcZ < -1.0 || ndcZ > 1.0) continue;
      const sx = Math.max(60, Math.min(width - 60, (ndcX * 0.5 + 0.5) * width));
      const sy = Math.max(68, Math.min(height - 54, (-ndcY * 0.5 + 0.5) * height));
      const fade = d <= 45.0 ? 1.0 : Math.max(0.42, 1.0 - (d - 45.0) / 55.0);
      const slot = this.peerLabelPool[used++];
      slot.el.hidden = false;
      slot.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      slot.el.style.opacity = fade.toFixed(2);
      slot.dot.style.background = rp.colorHex || '#38bdf8';
      slot.name.textContent = rp.name || `旅人#${rp.id}`;
      this._syncPeerGhBadge(slot, rp);
      const stTxt = rp.gliding
        ? '滑翔中'
        : rp.y >= 520
          ? `${Math.round(rp.y)}m 珠峰`
          : !rp.rpgActive
            ? '阅读中'
            : rp.speed > 0.8
              ? '漫游中'
              : '';
      slot.state.textContent = stTxt;
      slot.state.hidden = !stTxt;
    }
    for (let i = used; i < this.peerLabelPool.length; i++) {
      this.peerLabelPool[i].el.hidden = true;
    }
  }

  /** GitHub-logged-in peers: tiny avatar (https only) or GitHub mark before the login name */
  _syncPeerGhBadge(slot, rp) {
    const avatar = rp.gh ? SafeAvatarUrl(rp.avatar) : '';
    const key = rp.gh ? `gh:${avatar}` : '';
    if (slot.ghKey === key) return;
    slot.ghKey = key;
    slot.el.classList.toggle('is-gh', Boolean(rp.gh));
    slot.gh.hidden = !rp.gh;
    slot.gh.textContent = '';
    if (!rp.gh) return;
    slot.gh.title = 'GitHub 已登录';
    if (avatar) {
      const img = document.createElement('img');
      img.alt = '';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.src = avatar;
      img.addEventListener('error', () => {
        slot.gh.innerHTML = GH_MARK_SVG;
      }, { once: true });
      slot.gh.appendChild(img);
    } else {
      slot.gh.innerHTML = GH_MARK_SVG;
    }
  }

  setTodLabel(label) {
    if (this.elTodLabel) this.elTodLabel.textContent = label;
  }

  _initMinimapDpr() {
    if (!this.elMinimap || !this.ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.mapCssSize = 168;
    this.elMinimap.width = this.mapCssSize * dpr;
    this.elMinimap.height = this.mapCssSize * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /**
   * Pre-bake high-detail Genshin-style ecological terrain/water/forest/road map once onto an offscreen canvas
   */
  _bakeBaseTerrainMap() {
    const S = this.mapCssSize || 168;
    const off = document.createElement('canvas');
    off.width = S;
    off.height = S;
    const octx = off.getContext('2d');
    if (!octx) return;

    const img = octx.createImageData(S, S);
    const data = img.data;
    const cx = S * 0.5;
    const cy = S * 0.5;
    const maxR = S * 0.48;
    const worldPerPx = PLAYABLE_RADIUS / maxR;

    for (let py = 0; py < S; py++) {
      for (let px = 0; px < S; px++) {
        const dx = px - cx;
        const dy = py - cy;
        const distPx = Math.hypot(dx, dy);
        const idx = (py * S + px) * 4;
        if (distPx > S * 0.5) {
          data[idx + 3] = 0;
          continue;
        }
        const wx = dx * worldPerPx;
        const wz = dy * worldPerPx;
        const h = sampleTerrainHeight(wx, wz);
        const { roadMask } = sampleRoadAndPlazaMask(wx, wz);

        let r, g, b;
        if (h < WATER_Y) {
          // Starfell Emerald Lake depth gradient
          const depth = Math.min(1, (WATER_Y - h) / 2.6);
          r = Math.round(44 - depth * 28);
          g = Math.round(182 - depth * 72);
          b = Math.round(196 - depth * 36);
        } else if (h < WATER_Y + 0.42) {
          // Warm sandy shoreline
          r = 178; g = 160; b = 114;
        } else if (h >= 155.0) {
          // Snow-Capped Mount Everest & High Alpine Peaks (crisp glacial white-blue!)
          const snowT = Math.min(1, (h - 155.0) / 280.0);
          const contour = Math.abs((h % 45.0) - 22.5) < 2.2 ? 0.91 : 1.0;
          r = Math.round((184 + snowT * 66) * contour);
          g = Math.round((204 + snowT * 48) * contour);
          b = Math.round((224 + snowT * 31) * contour);
        } else {
          // Multi-biome lush hills with gentle elevation contour shading
          const biome = getBiomeIdAt(wx, wz);
          const elevShade = Math.max(0.76, Math.min(1.24, 0.88 + h * 0.0045));
          const contour = Math.abs((h % 18.0) - 9.0) < 0.85 ? 0.92 : 1.0;
          if (biome === 1) { r = 34; g = 86; b = 62; }      // Pine
          else if (biome === 3) { r = 128; g = 96; b = 46; } // Autumn Maple/Ginkgo
          else if (biome === 4) { r = 48; g = 104; b = 74; } // Jade Bamboo/Karst
          else { r = 56; g = 118; b = 64; }                  // Sunlit Emerald Meadow
          r = Math.min(255, Math.round(r * elevShade * contour));
          g = Math.min(255, Math.round(g * elevShade * contour));
          b = Math.min(255, Math.round(b * elevShade * contour));

          if (roadMask > 0.35) {
            const t = Math.min(1, (roadMask - 0.35) / 0.45) * 0.72;
            r = Math.round(r + (206 - r) * t);
            g = Math.round(g + (182 - g) * t);
            b = Math.round(b + (130 - b) * t);
          }
        }
        data[idx + 0] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 242;
      }
    }
    octx.putImageData(img, 0, 0);

    // Draw Highland Plunge Pool at (-9, -86) + Two 10x Outer-Continent Glacial Alpine Lakes!
    const scale = maxR / PLAYABLE_RADIUS;
    octx.fillStyle = 'rgba(56, 206, 212, 0.86)';
    octx.beginPath();
    octx.arc(cx + -9.0 * scale, cy + -86.0 * scale, Math.max(2.2, 10.5 * scale), 0, Math.PI * 2);
    octx.fill();
    octx.fillStyle = 'rgba(42, 198, 214, 0.88)';
    for (const [lx, lz, rx, rz] of [[-210, -250, 68, 49], [230, 440, 82, 57]]) {
      octx.beginPath();
      octx.ellipse(cx + lx * scale, cy + lz * scale, rx * scale, rz * scale, 0, 0, Math.PI * 2);
      octx.fill();
    }

    // Draw 3 Arched Bridges & NW Pier cleanly in warm ivory-sandstone
    octx.strokeStyle = 'rgba(244, 232, 200, 0.88)';
    octx.lineWidth = 2.6;
    octx.lineCap = 'round';
    for (const b of BRIDGE_DEFS) {
      octx.beginPath();
      octx.moveTo(cx + b.ax * scale, cy + b.az * scale);
      octx.lineTo(cx + b.bx * scale, cy + b.bz * scale);
      octx.stroke();
    }

    // Draw Forest Canopy Clusters (emerald / maple / ginkgo / sakura / pine)
    const treeCols = [
      'rgba(34, 114, 58, 0.56)',  // 0 Emerald
      'rgba(222, 166, 38, 0.62)', // 1 Ginkgo Gold
      'rgba(210, 72, 54, 0.62)',  // 2 Crimson Maple
      'rgba(242, 152, 184, 0.68)',// 3 Sakura Pink
      'rgba(22, 74, 54, 0.60)',   // 4 Pine
      'rgba(40, 128, 86, 0.58)',  // 5 Jade Bamboo
    ];
    for (const t of this._treeMapPoints) {
      octx.fillStyle = treeCols[t.species] || treeCols[0];
      octx.beginPath();
      octx.arc(cx + t.x * scale, cy + t.z * scale, Math.max(1.8, t.r * scale), 0, Math.PI * 2);
      octx.fill();
    }

    // Bake Crisp Architectural & High-Altitude Landmark Icons onto Minimap/World Map
    const landmarks = [
      { x: -412.0, z: -551.0, col: '#e0f2fe', r: 4.5 }, // Everest 630m 350x Summit Deck
      { x: 0.0, z: 946.0, col: '#fbbf24', r: 4.2 },     // 10x Edge Overlook Sanctuary (220m)
      { x: 8.5, z: -94.5, col: '#38bdf8', r: 3.3 },     // Lakeside 50m Gliding Deck
      { x: 84.0, z: -34.0, col: '#f87171', r: 2.8 },    // Mondstadt Windmill
      { x: -46.5, z: -6.0, col: '#fb923c', r: 2.6 },    // Lakeside Cottage
      { x: 25.5, z: 44.5, col: '#f59e0b', r: 2.5 },     // Liyue Archway Gate
    ];
    for (const lm of landmarks) {
      const lx = cx + lm.x * scale;
      const ly = cy + lm.z * scale;
      octx.fillStyle = lm.col;
      octx.strokeStyle = 'rgba(12, 20, 30, 0.85)';
      octx.lineWidth = 1.1;
      octx.beginPath();
      octx.arc(lx, ly, lm.r, 0, Math.PI * 2);
      octx.fill();
      octx.stroke();
    }

    // Subtle circular edge vignette
    const vg = octx.createRadialGradient(cx, cy, maxR * 0.72, cx, cy, S * 0.5);
    vg.addColorStop(0, 'rgba(6, 12, 18, 0)');
    vg.addColorStop(1, 'rgba(6, 12, 18, 0.55)');
    octx.fillStyle = vg;
    octx.fillRect(0, 0, S, S);

    this._baseMapCanvas = off;
  }

  _initLabelPool() {
    if (!this.elLabelsWrap) return;
    this.elLabelsWrap.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rpg-world-label';
      btn.hidden = true;
      btn.innerHTML = `
        <span class="rwl-dot"></span>
        <span class="rwl-title"></span>
        <span class="rwl-dist"></span>
        <span class="rwl-state"></span>
      `;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const slug = btn.dataset.slug;
        if (!slug) return;
        this.rpg.markExplored(slug);
        this.sound?.playCrystalOpen();
        this.onOpenPost?.(slug);
      });
      this.elLabelsWrap.appendChild(btn);
      this.labelPool.push({
        el: btn,
        dot: btn.querySelector('.rwl-dot'),
        title: btn.querySelector('.rwl-title'),
        dist: btn.querySelector('.rwl-dist'),
        state: btn.querySelector('.rwl-state'),
      });
    }
  }

  _renderFastTravel() {
    if (!this.elFtList) return;
    const summitShortcuts = [0, 1, 2, 3].map((idx) => {
      const lm = this._landmarksMeta[idx];
      return `
      <button type="button" role="menuitem" class="rpg-ft-pill" data-ft-lm="${idx}">
        <span class="ft-dot" style="background:${lm.col}"></span>
        <span>${lm.name}</span>
      </button>`;
    }).join('');
    const spawnButton = `
      <button type="button" role="menuitem" class="rpg-ft-pill" data-ft-spawn="1">
        <span class="ft-dot" style="background:#fbbf24"></span>
        <span>出生点 · 南桥观景台</span>
      </button>
      <button type="button" role="menuitem" class="rpg-ft-pill" data-ft-dock="0">
        <span class="ft-dot" style="background:#2dd4bf"></span>
        <span>🎣 星落湖钓台 · 樱岛南湾</span>
      </button>`;
    const zoneButtons = RPG_ZONES.map(
      (z) => `
      <button type="button" role="menuitem" class="rpg-ft-pill ${z.id === 0 ? 'is-current' : ''}" data-ft-zone="${z.id}">
        <span class="ft-dot" style="background:${z.color}"></span>
        <span>${z.shortName}</span>
      </button>`
    ).join('');
    this.elFtList.innerHTML = spawnButton + summitShortcuts + zoneButtons;
  }

  _bindEvents() {
    this.elExitBtn?.addEventListener('click', () => this.onExit?.());
    this.elRefreshBtn?.addEventListener('click', () => this.rpg.cycleAllBatches());
    this.elQuickRefreshBtn?.addEventListener('click', () => this.rpg.cycleAllBatches());
    this.elTodBtn?.addEventListener('click', () => this.onCycleTod?.());
    this.elPhotoBtn?.addEventListener('click', () => this.setPhotoMode(!this.photoMode));
    this.elPhotoExit?.addEventListener('click', () => this.setPhotoMode(false));
    this.elMinimapBtn?.addEventListener('click', () => this.setWorldMapOpen(!this.worldMapOpen));
    this.elWorldMapClose?.addEventListener('click', () => this.setWorldMapOpen(false));
    this.elWorldMap?.addEventListener('click', (e) => {
      if (e.target === this.elWorldMap) this.setWorldMapOpen(false);
    });
    this.elWorldMapCanvas?.addEventListener('click', (e) => {
      const rect = this.elWorldMapCanvas.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      if (Math.hypot(nx, ny) > 0.96) return;
      const wx = nx * (PLAYABLE_RADIUS / 0.96);
      const wz = ny * (PLAYABLE_RADIUS / 0.96);
      this.rpg.teleportToPoint(wx, wz, `坐标 (${Math.round(wx)}, ${Math.round(wz)})`, 0, 0);
      this.setWorldMapOpen(false);
    });
    // Hovering an online visitor dot on the large map shows their name (GitHub login when signed in)
    this.elWorldMapCanvas?.addEventListener('mousemove', (e) => {
      const rect = this.elWorldMapCanvas.getBoundingClientRect();
      const S = 440;
      const px = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * S;
      const py = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * S;
      const scale = (S * 0.48) / PLAYABLE_RADIUS;
      let best = null;
      let bestD = 9;
      for (const rp of this.net ? this.net.getAllPeersForMap() : []) {
        const d = Math.hypot(S * 0.5 + rp.x * scale - px, S * 0.5 + rp.z * scale - py);
        if (d < bestD) {
          bestD = d;
          best = rp;
        }
      }
      const tip = best ? `${best.name}${best.gh ? '（GitHub）' : ''}` : '';
      if (this.elWorldMapCanvas.title !== tip) this.elWorldMapCanvas.title = tip;
    });
    this.elPromptBtn?.addEventListener('click', () => this.rpg.triggerInteract());

    this.elFtToggle?.addEventListener('click', () => {
      this.ftOpen = !this.ftOpen;
      this.elFtList?.classList.toggle('open', this.ftOpen);
      this.elFtToggle?.setAttribute('aria-expanded', String(this.ftOpen));
      this.sound?.playTick();
    });

    this.elFtList?.addEventListener('click', (e) => {
      if (e.target.closest('[data-ft-spawn]')) {
        this.rpg.teleportToSpawn();
        this.ftOpen = false;
        this.elFtList.classList.remove('open');
        this.elFtToggle?.setAttribute('aria-expanded', 'false');
        return;
      }
      const dockBtn = e.target.closest('[data-ft-dock]');
      if (dockBtn) {
        const dock = FISHING_DOCKS[Number(dockBtn.dataset.ftDock)];
        if (dock) this.rpg.teleportToPoint(dock.tpX, dock.tpZ, dock.name, dock.waterX, dock.waterZ);
        this.ftOpen = false;
        this.elFtList.classList.remove('open');
        this.elFtToggle?.setAttribute('aria-expanded', 'false');
        return;
      }
      const lmBtn = e.target.closest('[data-ft-lm]');
      if (lmBtn) {
        const lm = this._landmarksMeta[Number(lmBtn.dataset.ftLm)];
        if (lm) this.rpg.teleportToPoint(lm.tpX, lm.tpZ, lm.name, lm.lookX ?? lm.x, lm.lookZ ?? lm.z);
        this.ftOpen = false;
        this.elFtList.classList.remove('open');
        this.elFtToggle?.setAttribute('aria-expanded', 'false');
        return;
      }
      const btn = e.target.closest('[data-ft-zone]');
      if (!btn) return;
      this.rpg.teleportToZone(Number(btn.dataset.ftZone));
      this.ftOpen = false;
      this.elFtList.classList.remove('open');
      this.elFtToggle?.setAttribute('aria-expanded', 'false');
    });

    window.addEventListener('keydown', (e) => {
      if (!this.rpg.active) return;
      if (e.target?.matches?.('input, textarea, [contenteditable]')) return;
      if (document.body.classList.contains('reader-open')) return;
      if (e.key.toLowerCase() === 'm') {
        if (this.rpg.fishing?.active) return;
        e.preventDefault();
        this.setWorldMapOpen(!this.worldMapOpen);
        return;
      }
      if (this.rpg.paused) return;
      if (e.key.toLowerCase() === 'h') {
        e.preventDefault();
        if (this.worldMapOpen) this.setWorldMapOpen(false);
        this.setPhotoMode(!this.photoMode);
      }
    });

    if (this.elJoystick && this.elJoyNub) {
      let joyPid = null;
      const maxR = 38;
      const updateJoy = (clientX, clientY) => {
        const rect = this.elJoystick.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        let dx = clientX - cx;
        let dy = clientY - cy;
        const d = Math.hypot(dx, dy);
        if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
        this.elJoyNub.style.transform = `translate(${dx}px, ${dy}px)`;
        this.rpg.touchMove.x = dx / maxR;
        this.rpg.touchMove.y = -dy / maxR;
      };
      const resetJoy = () => {
        if (joyPid !== null) {
          try { this.elJoystick.releasePointerCapture(joyPid); } catch {}
        }
        joyPid = null;
        this.elJoyNub.style.transform = '';
        this.rpg.touchMove.x = 0;
        this.rpg.touchMove.y = 0;
      };
      this._resetJoyFn = resetJoy;
      this.elJoystick.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        joyPid = e.pointerId;
        this.elJoystick.setPointerCapture(joyPid);
        updateJoy(e.clientX, e.clientY);
      });
      this.elJoystick.addEventListener('pointermove', (e) => {
        if (e.pointerId !== joyPid) return;
        updateJoy(e.clientX, e.clientY);
      });
      const endJoy = (e) => {
        if (e.pointerId !== joyPid) return;
        resetJoy();
      };
      this.elJoystick.addEventListener('pointerup', endJoy);
      this.elJoystick.addEventListener('pointercancel', endJoy);
    }

    this.elTouchJump?.addEventListener('click', (e) => { e.stopPropagation(); this.rpg.triggerJump(); });
    this.elTouchInteract?.addEventListener('click', (e) => { e.stopPropagation(); this.rpg.triggerInteract(); });
    this.elTouchSprint?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.rpg.touchSprint = !this.rpg.touchSprint;
      this.elTouchSprint.setAttribute('aria-pressed', String(this.rpg.touchSprint));
      this.elTouchSprint.classList.toggle('active', this.rpg.touchSprint);
      this.sound?.playTick();
    });
  }

  resetTouch() {
    this._resetJoyFn?.();
    if (this.rpg) {
      this.rpg.touchMove.x = 0;
      this.rpg.touchMove.y = 0;
      this.rpg.touchSprint = false;
    }
    this.elTouchSprint?.setAttribute('aria-pressed', 'false');
    this.elTouchSprint?.classList.remove('active');
  }

  _renderWorldMapControls() {
    if (this.elWmZones) {
      this.elWmZones.innerHTML = RPG_ZONES.map(
        (z) => `<button type="button" class="wm-tp-btn" data-wm-zone="${z.id}"><span class="wm-pin-dot" style="background:${z.color}"></span><span>${z.shortName}</span></button>`
      ).join('');
      this.elWmZones.addEventListener('click', (e) => {
        const b = e.target.closest('[data-wm-zone]');
        if (!b) return;
        this.rpg.teleportToZone(Number(b.dataset.wmZone));
        this.setWorldMapOpen(false);
      });
    }
    if (this.elWmDocks) {
      this.elWmDocks.innerHTML = FISHING_DOCKS.map(
        (d, i) => `<button type="button" class="wm-tp-btn" data-wm-dock="${i}"><span class="wm-pin-dot" style="background:#2dd4bf"></span><span>🎣 ${d.name}</span></button>`
      ).join('');
      this.elWmDocks.addEventListener('click', (e) => {
        const b = e.target.closest('[data-wm-dock]');
        if (!b) return;
        const d = FISHING_DOCKS[Number(b.dataset.wmDock)];
        if (!d) return;
        this.rpg.teleportToPoint(d.tpX, d.tpZ, d.name, d.waterX, d.waterZ);
        this.setWorldMapOpen(false);
      });
    }
    if (this.elWmLandmarks) {
      this.elWmLandmarks.innerHTML =
        `<button type="button" class="wm-tp-btn" data-wm-spawn="1"><span class="wm-pin-dot" style="background:#fbbf24"></span><span>出生点 · 南桥</span></button>` +
        this._landmarksMeta.map(
          (lm, i) => `<button type="button" class="wm-tp-btn" data-wm-lm="${i}"><span class="wm-pin-dot" style="background:${lm.col}"></span><span>${lm.name}</span></button>`
        ).join('');
      this.elWmLandmarks.addEventListener('click', (e) => {
        if (e.target.closest('[data-wm-spawn]')) {
          this.rpg.teleportToSpawn();
          this.setWorldMapOpen(false);
          return;
        }
        const b = e.target.closest('[data-wm-lm]');
        if (!b) return;
        const lm = this._landmarksMeta[Number(b.dataset.wmLm)];
        if (!lm) return;
        this.rpg.teleportToPoint(lm.tpX, lm.tpZ, lm.name, lm.lookX ?? lm.x, lm.lookZ ?? lm.z);
        this.setWorldMapOpen(false);
      });
    }
    if (this.elWorldMapPins) {
      const toPct = (v) => `${(50 + (v / PLAYABLE_RADIUS) * 48).toFixed(2)}%`;
      this.elWorldMapPins.innerHTML = this._landmarksMeta
        .map((lm, i) => ({ lm, i }))
        .filter(({ lm }) => lm.showPin)
        .map(
          ({ lm, i }) => `<button type="button" class="wm-pin" data-wm-lm="${i}" style="left:${toPct(lm.pinX ?? lm.x)};top:${toPct(lm.pinZ ?? lm.z)}"><span class="wm-pin-dot" style="background:${lm.col}"></span><span>${lm.pinLabel || lm.name}</span></button>`
        ).join('');
      this.elWorldMapPins.addEventListener('click', (e) => {
        const b = e.target.closest('[data-wm-lm]');
        if (!b) return;
        e.stopPropagation();
        const lm = this._landmarksMeta[Number(b.dataset.wmLm)];
        if (!lm) return;
        this.rpg.teleportToPoint(lm.tpX, lm.tpZ, lm.name, lm.lookX ?? lm.x, lm.lookZ ?? lm.z);
        this.setWorldMapOpen(false);
      });
    }
  }

  _drawWorldMap() {
    const ctx = this.wmCtx;
    if (!ctx || !this._baseMapCanvas) return;
    const S = 440;
    const cx = S * 0.5, cy = S * 0.5, scale = (S * 0.48) / PLAYABLE_RADIUS;
    ctx.clearRect(0, 0, S, S);
    ctx.drawImage(this._baseMapCanvas, 0, 0, S, S);
    // Draw Article Crystals & Player Arrow onto large interactive World Map
    for (const m of this.rpg.monoliths) {
      const z = RPG_ZONES[m.zoneId] || RPG_ZONES[0];
      const read = m.post && this.rpg.exploredSlugs.has(m.post.slug);
      ctx.fillStyle = read ? 'rgba(230, 194, 122, 0.80)' : z.color;
      ctx.beginPath();
      ctx.arc(cx + m.x * scale, cy + m.z * scale, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Draw Spawn-Point Blogger Host NPC (gold ring) + Remote Online Visitors on large Interactive World Map!
    if (this.rpg.hostNpc) {
      const hx = cx + this.rpg.hostNpc.x * scale;
      const hy = cy + this.rpg.hostNpc.z * scale;
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#fffbeb';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(hx, hy, 5.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (this.rpg.mcNpc) {
      const mx = cx + this.rpg.mcNpc.x * scale;
      const my = cy + this.rpg.mcNpc.z * scale;
      ctx.fillStyle = '#22c55e';
      ctx.strokeStyle = '#ecfdf5';
      ctx.lineWidth = 1.8;
      ctx.fillRect(mx - 4.5, my - 4.5, 9.0, 9.0);
      ctx.strokeRect(mx - 4.5, my - 4.5, 9.0, 9.0);
    }
    for (const d of FISHING_DOCKS) {
      const dx = cx + d.x * scale;
      const dy = cy + d.z * scale;
      ctx.fillStyle = '#2dd4bf';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(dx, dy, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    const mapPeers = this.net ? this.net.getAllPeersForMap() : [];
    for (const rp of mapPeers) {
      const rx = cx + rp.x * scale;
      const ry = cy + rp.z * scale;
      ctx.fillStyle = rp.colorHex || '#34d399';
      ctx.strokeStyle = '#f6efe0';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(rx, ry, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    const px = cx + this.rpg.player.x * scale;
    const py = cy + this.rpg.player.z * scale;
    const pAng = Math.atan2(Math.cos(this.rpg.player.yaw), Math.sin(this.rpg.player.yaw));
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(pAng);
    ctx.fillStyle = '#f6efe0';
    ctx.strokeStyle = '#0b1220';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(11, 0); ctx.lineTo(-7, -6.5); ctx.lineTo(-3.5, 0); ctx.lineTo(-7, 6.5); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  setWorldMapOpen(open) {
    this.worldMapOpen = Boolean(open);
    if (this.worldMapOpen && this.photoMode) this.setPhotoMode(false);
    this.elWorldMap?.classList.toggle('open', this.worldMapOpen);
    this.elWorldMap?.setAttribute('aria-hidden', String(!this.worldMapOpen));
    this.rpg?.setPaused(this.worldMapOpen);
    if (this.worldMapOpen) this._drawWorldMap();
    this.sound?.playTick();
  }

  setPhotoMode(enabled) {
    this.photoMode = Boolean(enabled);
    document.body.classList.toggle('photo-mode', this.photoMode);
    this.elPhotoExit?.setAttribute('aria-hidden', String(!this.photoMode));
    this.sound?.playTick();
  }

  setVisible(visible) {
    if (!visible) {
      if (this.worldMapOpen) this.setWorldMapOpen(false);
      this.setPhotoMode(false);
      this.resetTouch();
      clearTimeout(this._discoveryTimer);
      this.elDiscovery?.classList.remove('is-showing');
      this.elDiscovery?.setAttribute('aria-hidden', 'true');
      if (this.elRoot?.contains(document.activeElement)) {
        document.getElementById('hud-rpg-btn')?.focus();
      }
    }
    this.elRoot?.setAttribute('aria-hidden', String(!visible));
    this.elTouchControls?.setAttribute('aria-hidden', String(!visible));
    if (visible) {
      this.ftOpen = false;
      this.elFtList?.classList.remove('open');
      this.elFtToggle?.setAttribute('aria-expanded', 'false');
    }
  }

  _showDiscoveryBanner(zone) {
    if (!this.elDiscovery || !zone) return;
    if (this.elZdTitle) this.elZdTitle.textContent = zone.name;
    if (this.elZdSub) this.elZdSub.textContent = zone.sub;
    this.elDiscovery.classList.remove('is-showing');
    // Force reflow so rapid zone transitions replay the filigree animation
    void this.elDiscovery.offsetWidth;
    this.elDiscovery.classList.add('is-showing');
    this.elDiscovery.setAttribute('aria-hidden', 'false');
    clearTimeout(this._discoveryTimer);
    this._discoveryTimer = setTimeout(() => {
      this.elDiscovery?.classList.remove('is-showing');
      this.elDiscovery?.setAttribute('aria-hidden', 'true');
    }, 2600);
  }

  renderFrame(rpg) {
    this._syncZoneBanner(rpg);
    this._syncExploreProgress(rpg);
    this._syncStamina(rpg);
    this._syncInteractPrompt(rpg);
    this._syncWorldLabels(rpg);

    this._radarTick = (this._radarTick + 1) % 2;
    if (this._radarTick === 0) {
      this._drawMinimap(rpg);
    }
  }

  _syncZoneBanner(rpg) {
    const z = HIGHLAND_REGIONS[rpg.currentZoneId] || RPG_ZONES[rpg.currentZoneId] || RPG_ZONES[0];
    if (rpg.currentZoneId !== this._lastZoneId) {
      this._lastZoneId = rpg.currentZoneId;
      if (this.elZoneName) this.elZoneName.textContent = z.shortName;
      if (this.elZoneAccent) this.elZoneAccent.style.background = z.color;
      this.elFtList?.querySelectorAll('[data-ft-zone]').forEach((b) => {
        b.classList.toggle('is-current', Number(b.dataset.ftZone) === z.id);
      });
    }
    if (rpg.zoneDiscoverySeq !== this._lastDiscoverySeq) {
      this._lastDiscoverySeq = rpg.zoneDiscoverySeq;
      this._showDiscoveryBanner(z);
    }
  }

  _syncStamina(rpg) {
    if (!this.elStaminaWrap || !this.elStaminaFill) return;
    const s = Math.max(0, Math.min(1, rpg.player.stamina));
    if (Math.abs(s - this._lastStamina) < 0.004 && s > 0.995) {
      this.elStaminaWrap.classList.add('is-full');
      return;
    }
    this._lastStamina = s;
    const full = s >= 0.995;
    this.elStaminaWrap.classList.toggle('is-full', full);
    this.elStaminaWrap.classList.toggle('is-low', s < 0.22 || rpg.player.staminaExhausted);
    this.elStaminaFill.style.strokeDashoffset = ((1 - s) * STAMINA_ARC_LEN).toFixed(2);
  }

  _syncExploreProgress(rpg) {
    const explored = rpg.getExploredCount();
    const total = rpg.totalPosts || 537;
    if (explored === this._lastExplored) return;
    this._lastExplored = explored;
    const pct = Math.min(100, Math.round((explored / Math.max(total, 1)) * 100));
    if (this.elExplored) this.elExplored.textContent = String(explored);
    if (this.elTotal) this.elTotal.textContent = String(total);
    if (this.elPct) this.elPct.textContent = `${pct}%`;
    if (this.elFill) this.elFill.style.width = `${pct}%`;
  }

  _syncInteractPrompt(rpg) {
    const t = rpg.activeTarget;
    const postStat = t?.type === 'post' && t.monolith.post ? this.api?.getPostStat(t.monolith.post.slug) : null;
    const key = t
      ? t.type === 'post'
        ? `p:${t.monolith.post?.slug}:${rpg.exploredSlugs.has(t.monolith.post?.slug)}:${postStat ? `${postStat.views}/${postStat.comments}` : ''}`
        : t.type === 'npc'
          ? `npc:${t.npc?.id}`
          : t.type === 'mc_npc'
            ? `mc:${t.npc?.id}:${t.npc?.likes || 0}`
            : t.type === 'fishing_dock'
              ? `fish:${t.dock?.id}:${rpg.fishing?.getUnlockedCount?.() || 0}`
              : `s:${t.zone.id}:${rpg.zoneBatch[t.zone.id]}`
      : '';
    if (key === this._lastTargetKey) return;
    this._lastTargetKey = key;

    if (!t) {
      this.elPrompt?.classList.remove('visible');
      this.elPrompt?.setAttribute('aria-hidden', 'true');
      if (this.elTouchInteract) this.elTouchInteract.disabled = true;
      return;
    }

    if (t.type === 'post' && t.monolith.post) {
      const p = t.monolith.post;
      const read = rpg.exploredSlugs.has(p.slug);
      if (this.elPromptCat) this.elPromptCat.textContent = p.categories?.[0] || '文章';
      if (this.elPromptDate) this.elPromptDate.textContent = p.date || '';
      if (this.elPromptStatus) {
        this.elPromptStatus.textContent = read ? '已读' : '未读';
        this.elPromptStatus.classList.toggle('is-read', read);
      }
      if (this.elPromptTitle) this.elPromptTitle.textContent = p.title;
      if (this.elPromptCta) this.elPromptCta.textContent = '打开文章 ↵';
      if (this.elPromptStats) {
        this.elPromptStats.hidden = !postStat;
        this.elPromptStats.textContent = postStat
          ? `👁 ${FormatCount(postStat.views)} · 💬 ${FormatCount(postStat.comments)}`
          : '';
      }
    } else if (t.type === 'shrine') {
      const z = t.zone;
      const bucket = rpg.zonePosts[z.id] || [];
      const totalB = Math.max(1, Math.ceil(bucket.length / z.slotCount));
      const curB = (rpg.zoneBatch[z.id] || 0) + 1;
      if (this.elPromptCat) this.elPromptCat.textContent = z.shortName;
      if (this.elPromptDate) this.elPromptDate.textContent = `批次 ${curB} / ${totalB}`;
      if (this.elPromptStatus) {
        this.elPromptStatus.textContent = '传送锚点';
        this.elPromptStatus.classList.remove('is-read');
      }
      if (this.elPromptTitle) this.elPromptTitle.textContent = `共鸣 ${z.name} 的下一批文章`;
      if (this.elPromptCta) this.elPromptCta.textContent = '换一批 ↵';
    } else if (t.type === 'npc') {
      if (this.elPromptCat) this.elPromptCat.textContent = '博主本人';
      if (this.elPromptDate) this.elPromptDate.textContent = '出生点向导';
      if (this.elPromptStatus) {
        this.elPromptStatus.textContent = '可对话';
        this.elPromptStatus.classList.remove('is-read');
      }
      if (this.elPromptTitle) this.elPromptTitle.textContent = '与 博主 · royalchen 打招呼';
      if (this.elPromptCta) this.elPromptCta.textContent = '对话 ↵';
    } else if (t.type === 'mc_npc') {
      if (this.elPromptCat) this.elPromptCat.textContent = '我的世界';
      if (this.elPromptDate) this.elPromptDate.textContent = `👍 ${FormatCount(t.npc?.likes || 0)} 次点赞`;
      if (this.elPromptStatus) {
        this.elPromptStatus.textContent = '点 👍 或按 F 赞';
        this.elPromptStatus.classList.remove('is-read');
      }
      if (this.elPromptTitle) this.elPromptTitle.textContent = '与 爱飞的小方块 对话';
      if (this.elPromptCta) this.elPromptCta.textContent = '对话 ↵';
    } else if (t.type === 'fishing_dock' && t.dock) {
      const unlocked = rpg.fishing?.getUnlockedCount?.() || 0;
      if (this.elPromptCat) this.elPromptCat.textContent = '星落湖钓台';
      if (this.elPromptDate) this.elPromptDate.textContent = `图鉴 ${unlocked}/6`;
      if (this.elPromptStatus) {
        this.elPromptStatus.textContent = '可垂钓';
        this.elPromptStatus.classList.remove('is-read');
      }
      if (this.elPromptTitle) this.elPromptTitle.textContent = `在「${t.dock.name}」抛竿钓鱼`;
      if (this.elPromptCta) this.elPromptCta.textContent = '开始钓鱼 ↵';
    }

    this.elPrompt?.classList.add('visible');
    this.elPrompt?.setAttribute('aria-hidden', 'false');
    if (this.elPromptStats && t.type !== 'post') this.elPromptStats.hidden = true;
    if (this.elTouchInteract) this.elTouchInteract.disabled = false;
  }

  _syncWorldLabels(rpg) {
    const labels = rpg.projectedLabels || [];
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isMobile = vw <= 820;
    const minX = isMobile ? 76 : 110;
    const maxX = vw - (isMobile ? 76 : 110);
    const minY = isMobile ? 210 : 126;
    const maxY = vh - (isMobile ? 205 : 138);

    for (let i = 0; i < this.labelPool.length; i++) {
      const slot = this.labelPool[i];
      const item = labels[i];
      if (!item || !item.monolith.post || item.isTarget) {
        if (!slot.el.hidden) slot.el.hidden = true;
        continue;
      }
      if (item.x < minX || item.x > maxX || item.y < minY || item.y > maxY) {
        if (!slot.el.hidden) slot.el.hidden = true;
        continue;
      }
      const m = item.monolith;
      const z = RPG_ZONES[m.zoneId] || RPG_ZONES[0];
      const fade = item.dist <= 18.0 ? 1.0 : Math.max(0, 1.0 - (item.dist - 18.0) / 6.0);
      const scale = 0.90 + fade * 0.08;

      slot.el.hidden = false;
      slot.el.dataset.slug = m.post.slug;
      slot.el.style.transform = `translate3d(${item.x.toFixed(1)}px, ${item.y.toFixed(1)}px, 0) translate(-50%, -100%) scale(${scale.toFixed(3)})`;
      slot.el.style.opacity = String((fade * 0.88).toFixed(3));
      slot.el.classList.remove('is-target');
      slot.el.classList.toggle('is-explored', item.isExplored);

      slot.dot.style.background = z.color;
      slot.dot.style.color = z.color;
      const maxChars = isMobile ? 10 : 14;
      const shortTitle = m.post.title.length > maxChars ? `${m.post.title.slice(0, maxChars)}…` : m.post.title;
      if (slot.title.textContent !== shortTitle) slot.title.textContent = shortTitle;
      slot.dist.textContent = `${Math.round(item.dist)}m`;
      slot.state.textContent = item.isExplored ? '✓' : '';
    }
  }

  _drawMinimap(rpg) {
    const ctx = this.ctx;
    if (!ctx) return;
    const S = this.mapCssSize;
    const cx = S * 0.5;
    const cy = S * 0.5;
    const maxR = S * 0.48;
    const scale = maxR / PLAYABLE_RADIUS;

    ctx.clearRect(0, 0, S, S);
    if (this._baseMapCanvas) {
      ctx.drawImage(this._baseMapCanvas, 0, 0, S, S);
    }

    // 12 Genshin-style golden compass degree ticks around outer bezel
    ctx.strokeStyle = 'rgba(230, 194, 122, 0.40)';
    ctx.lineWidth = 1;
    for (let t = 0; t < 12; t++) {
      const a = (t / 12) * Math.PI * 2;
      const rIn = t % 3 === 0 ? S * 0.445 : S * 0.462;
      const rOut = S * 0.488;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      ctx.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
      ctx.stroke();
    }

    // 5 Genshin Teleport Waypoint Diamond Icons
    for (let i = 1; i < RPG_ZONES.length; i++) {
      const z = RPG_ZONES[i];
      const wx = cx + z.x * scale;
      const wy = cy + z.z * scale;
      const isCur = rpg.currentZoneId === z.id;
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(Math.PI * 0.25);
      ctx.fillStyle = isCur ? '#facc15' : '#38bdf8';
      ctx.strokeStyle = '#f6efe0';
      ctx.lineWidth = 1.1;
      const sz = isCur ? 4.4 : 3.5;
      ctx.fillRect(-sz * 0.5, -sz * 0.5, sz, sz);
      ctx.strokeRect(-sz * 0.5, -sz * 0.5, sz, sz);
      ctx.restore();
    }

    // 72 Article Crystal Markers
    const targetId = rpg.activeTarget?.type === 'post' ? rpg.activeTarget.monolith.id : -1;
    for (const m of rpg.monoliths) {
      const mx = cx + m.x * scale;
      const my = cy + m.z * scale;
      const z = RPG_ZONES[m.zoneId] || RPG_ZONES[0];
      const read = m.post && rpg.exploredSlugs.has(m.post.slug);

      if (m.id === targetId) {
        ctx.strokeStyle = '#f6efe0';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(mx, my, 5.0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = read ? 'rgba(230, 194, 122, 0.72)' : z.color;
      ctx.beginPath();
      ctx.arc(mx, my, m.id === targetId ? 2.9 : 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Spawn-Point Blogger Host NPC (warm gold dot) + Remote Online Visitors on Circular Minimap!
    if (rpg.hostNpc) {
      const hx = cx + rpg.hostNpc.x * scale;
      const hy = cy + rpg.hostNpc.z * scale;
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#fffbeb';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(hx, hy, 4.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (rpg.mcNpc) {
      const mx = cx + rpg.mcNpc.x * scale;
      const my = cy + rpg.mcNpc.z * scale;
      ctx.fillStyle = '#22c55e';
      ctx.strokeStyle = '#ecfdf5';
      ctx.lineWidth = 1.3;
      ctx.fillRect(mx - 3.2, my - 3.2, 6.4, 6.4);
      ctx.strokeRect(mx - 3.2, my - 3.2, 6.4, 6.4);
    }
    for (const d of FISHING_DOCKS) {
      const dx = cx + d.x * scale;
      const dy = cy + d.z * scale;
      ctx.fillStyle = '#2dd4bf';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(dx, dy, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    const miniPeers = this.net ? this.net.getAllPeersForMap() : [];
    for (const rp of miniPeers) {
      const rx = cx + rp.x * scale;
      const ry = cy + rp.z * scale;
      ctx.fillStyle = rp.colorHex || '#34d399';
      ctx.strokeStyle = '#f6efe0';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(rx, ry, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Player Position + Camera FOV Wedge + Ivory Direction Arrow
    const px = cx + rpg.player.x * scale;
    const py = cy + rpg.player.z * scale;
    const camDirAng = Math.atan2(-Math.cos(rpg.cam.yaw), -Math.sin(rpg.cam.yaw));
    ctx.fillStyle = 'rgba(246, 239, 224, 0.22)';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, 20, camDirAng - 0.45, camDirAng + 0.45);
    ctx.closePath();
    ctx.fill();

    const pAng = Math.atan2(Math.cos(rpg.player.yaw), Math.sin(rpg.player.yaw));
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(pAng);
    ctx.fillStyle = '#f6efe0';
    ctx.strokeStyle = 'rgba(12, 20, 30, 0.85)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(6.4, 0);
    ctx.lineTo(-4.4, -3.9);
    ctx.lineTo(-2.1, 0);
    ctx.lineTo(-4.4, 3.9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (this.elCoords) {
      const alt = Math.max(0, Math.round(rpg.player.y));
      const hMult = Math.round(rpg.player.y / PLAYER_HEIGHT);
      if (rpg.player.gliding) {
        const spd = Math.round(rpg.player.speed);
        this.elCoords.textContent = `${alt}m · ${spd}m/s`;
      } else {
        this.elCoords.textContent = alt >= 18
          ? `${alt}m (${hMult}×)`
          : `${Math.round(rpg.player.x)}, ${Math.round(rpg.player.z)}`;
      }
    }
  }
}
