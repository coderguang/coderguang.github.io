/**
 * UE5 Third-Person RPG Overlay HUD
 * - Zone Banner + Explored Articles Progress (X / 537)
 * - Tactical 2D Canvas Radar Minimap (168x168, DPR-scaled) + Fast-Travel Dock (M)
 * - 6 Pooled 3D-to-2D Projected World Labels (GPU transform3d)
 * - Bottom-Center [E] Proximity Interaction Prompt (Articles & Shrines)
 * - Mobile Virtual Thumbstick + Sprint / Jump / Interact Buttons
 */

import { RPG_ZONES } from './ue5-rpg.js';
import { PLAYABLE_RADIUS } from './ue5-geometry.js';

export class RpgHud {
  constructor({ rpg, sound, onExit, onOpenPost }) {
    this.rpg = rpg;
    this.sound = sound;
    this.onExit = onExit;
    this.onOpenPost = onOpenPost;

    this.elRoot = document.getElementById('rpg-hud');
    this.elZoneBanner = document.getElementById('rpg-zone-banner');
    this.elZoneAccent = document.getElementById('rpg-zone-accent');
    this.elZoneName = document.getElementById('rpg-zone-name');
    this.elZoneSub = document.getElementById('rpg-zone-sub');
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

    this.elPrompt = document.getElementById('rpg-interact-prompt');
    this.elPromptBtn = document.getElementById('rpg-interact-btn');
    this.elPromptCat = document.getElementById('rpg-prompt-cat');
    this.elPromptDate = document.getElementById('rpg-prompt-date');
    this.elPromptStatus = document.getElementById('rpg-prompt-status');
    this.elPromptTitle = document.getElementById('rpg-prompt-title');
    this.elPromptCta = document.getElementById('rpg-prompt-cta');

    this.elLabelsWrap = document.getElementById('rpg-world-labels');
    this.elExitBtn = document.getElementById('rpg-exit-btn');
    this.elRefreshBtn = document.getElementById('rpg-refresh-btn');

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
    this._lastTargetKey = '';
    this._lastExplored = -1;
    this._radarTick = 0;

    this._initMinimapDpr();
    this._initLabelPool();
    this._renderFastTravel();
    this._bindEvents();
  }

  _initMinimapDpr() {
    if (!this.elMinimap || !this.ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.mapCssSize = 168;
    this.elMinimap.width = this.mapCssSize * dpr;
    this.elMinimap.height = this.mapCssSize * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _initLabelPool() {
    if (!this.elLabelsWrap) return;
    this.elLabelsWrap.innerHTML = '';
    for (let i = 0; i < 6; i++) {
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
    this.elFtList.innerHTML = RPG_ZONES.map(
      (z) => `
      <button type="button" role="menuitem" class="rpg-ft-pill ${z.id === 0 ? 'is-current' : ''}" data-ft-zone="${z.id}">
        <span class="ft-dot" style="background:${z.color}"></span>
        <span>${z.shortName}</span>
      </button>`
    ).join('');
  }

  _bindEvents() {
    this.elExitBtn?.addEventListener('click', () => this.onExit?.());
    this.elRefreshBtn?.addEventListener('click', () => this.rpg.cycleAllBatches());
    this.elPromptBtn?.addEventListener('click', () => this.rpg.triggerInteract());

    this.elFtToggle?.addEventListener('click', () => {
      this.ftOpen = !this.ftOpen;
      this.elFtList?.classList.toggle('open', this.ftOpen);
      this.elFtToggle?.setAttribute('aria-expanded', String(this.ftOpen));
      this.sound?.playTick();
    });

    this.elFtList?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ft-zone]');
      if (!btn) return;
      this.rpg.teleportToZone(Number(btn.dataset.ftZone));
      if (window.innerWidth <= 820) {
        this.ftOpen = false;
        this.elFtList.classList.remove('open');
        this.elFtToggle?.setAttribute('aria-expanded', 'false');
      }
    });

    window.addEventListener('keydown', (e) => {
      if (!this.rpg.active || this.rpg.paused) return;
      if (e.target?.matches?.('input, textarea, [contenteditable]')) return;
      if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        this.ftOpen = !this.ftOpen;
        this.elFtList?.classList.toggle('open', this.ftOpen);
        this.elFtToggle?.setAttribute('aria-expanded', String(this.ftOpen));
        this.sound?.playTick();
      }
    });

    // Mobile Virtual Thumbstick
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

  setVisible(visible) {
    if (!visible) {
      this.resetTouch();
      if (this.elRoot?.contains(document.activeElement)) {
        document.getElementById('hud-rpg-btn')?.focus();
      }
    }
    this.elRoot?.setAttribute('aria-hidden', String(!visible));
    this.elTouchControls?.setAttribute('aria-hidden', String(!visible));
    if (visible) {
      this.ftOpen = window.innerWidth > 820;
      this.elFtList?.classList.toggle('open', this.ftOpen);
      this.elFtToggle?.setAttribute('aria-expanded', String(this.ftOpen));
    }
  }

  renderFrame(rpg) {
    this._syncZoneBanner(rpg);
    this._syncExploreProgress(rpg);
    this._syncInteractPrompt(rpg);
    this._syncWorldLabels(rpg);

    this._radarTick = (this._radarTick + 1) % 2;
    if (this._radarTick === 0) {
      this._drawMinimap(rpg);
    }
  }

  _syncZoneBanner(rpg) {
    if (rpg.currentZoneId === this._lastZoneId) return;
    this._lastZoneId = rpg.currentZoneId;
    const z = RPG_ZONES[rpg.currentZoneId] || RPG_ZONES[0];
    if (this.elZoneName) this.elZoneName.textContent = z.name;
    if (this.elZoneSub) this.elZoneSub.textContent = z.sub;
    if (this.elZoneAccent) this.elZoneAccent.style.background = z.color;
    this.elFtList?.querySelectorAll('[data-ft-zone]').forEach((b) => {
      b.classList.toggle('is-current', Number(b.dataset.ftZone) === z.id);
    });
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
    const key = t
      ? t.type === 'post'
        ? `p:${t.monolith.post?.slug}:${rpg.exploredSlugs.has(t.monolith.post?.slug)}`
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
      if (this.elPromptCta) this.elPromptCta.textContent = '打开文章';
    } else if (t.type === 'shrine') {
      const z = t.zone;
      const bucket = rpg.zonePosts[z.id] || [];
      const totalB = Math.max(1, Math.ceil(bucket.length / z.slotCount));
      const curB = (rpg.zoneBatch[z.id] || 0) + 1;
      if (this.elPromptCat) this.elPromptCat.textContent = z.shortName;
      if (this.elPromptDate) this.elPromptDate.textContent = `批次 ${curB} / ${totalB}`;
      if (this.elPromptStatus) {
        this.elPromptStatus.textContent = '共鸣祭坛';
        this.elPromptStatus.classList.remove('is-read');
      }
      if (this.elPromptTitle) this.elPromptTitle.textContent = `切换 ${z.name} 的下一批文章`;
      if (this.elPromptCta) this.elPromptCta.textContent = '换一批文章';
    }

    this.elPrompt?.classList.add('visible');
    this.elPrompt?.setAttribute('aria-hidden', 'false');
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
      if (!item || !item.monolith.post || (isMobile && item.isTarget)) {
        if (!slot.el.hidden) slot.el.hidden = true;
        continue;
      }
      if (item.x < minX || item.x > maxX || item.y < minY || item.y > maxY) {
        if (!slot.el.hidden) slot.el.hidden = true;
        continue;
      }
      const m = item.monolith;
      const z = RPG_ZONES[m.zoneId] || RPG_ZONES[0];
      const fade = item.dist < 28 ? 1.0 : Math.max(0, 1.0 - (item.dist - 28) / 14.0);
      const scale = item.isTarget ? 1.02 : 0.88 + fade * 0.10;

      slot.el.hidden = false;
      slot.el.dataset.slug = m.post.slug;
      slot.el.style.transform = `translate3d(${item.x.toFixed(1)}px, ${item.y.toFixed(1)}px, 0) translate(-50%, -100%) scale(${scale.toFixed(3)})`;
      slot.el.style.opacity = String((fade * 0.94).toFixed(3));
      slot.el.classList.toggle('is-target', item.isTarget);
      slot.el.classList.toggle('is-explored', item.isExplored);

      slot.dot.style.background = z.color;
      const maxChars = isMobile ? 12 : 18;
      const shortTitle = m.post.title.length > maxChars ? `${m.post.title.slice(0, maxChars)}…` : m.post.title;
      if (slot.title.textContent !== shortTitle) slot.title.textContent = shortTitle;
      slot.dist.textContent = `${Math.round(item.dist)}m`;
      slot.state.textContent = item.isTarget ? '[E]' : item.isExplored ? '✓' : '';
    }
  }

  _drawMinimap(rpg) {
    const ctx = this.ctx;
    if (!ctx) return;
    const S = this.mapCssSize;
    const cx = S * 0.5, cy = S * 0.5;
    const maxR = S * 0.45;
    const worldScale = maxR / PLAYABLE_RADIUS;

    ctx.clearRect(0, 0, S, S);

    // Subtle radar grid & range rings
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.13)';
    ctx.lineWidth = 1;
    for (const frac of [0.33, 0.66, 1.0]) {
      ctx.beginPath();
      ctx.arc(cx, cy, maxR * frac, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 5 Radial Spokes & Ring Road
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.beginPath();
    ctx.arc(cx, cy, 68 * worldScale, 0, Math.PI * 2);
    ctx.stroke();

    for (let z = 1; z < RPG_ZONES.length; z++) {
      const zn = RPG_ZONES[z];
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + zn.x * worldScale, cy + zn.z * worldScale);
      ctx.stroke();
    }

    // Center Obsidian Mirror Pool
    ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
    ctx.beginPath();
    ctx.arc(cx, cy, 10.6 * worldScale, 0, Math.PI * 2);
    ctx.fill();

    // 72 Article Monoliths
    const targetId = rpg.activeTarget?.type === 'post' ? rpg.activeTarget.monolith.id : -1;
    for (const m of rpg.monoliths) {
      const mx = cx + m.x * worldScale;
      const my = cy + m.z * worldScale;
      const z = RPG_ZONES[m.zoneId] || RPG_ZONES[0];
      const read = m.post && rpg.exploredSlugs.has(m.post.slug);

      if (m.id === targetId) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(mx, my, 5.2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = read ? 'rgba(245, 198, 72, 0.55)' : z.color;
      ctx.beginPath();
      ctx.arc(mx, my, m.id === targetId ? 3.2 : 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player Position + Camera FOV Cone + Heading Arrow
    const px = cx + rpg.player.x * worldScale;
    const py = cy + rpg.player.z * worldScale;
    // Camera looks toward (-sin(cam.yaw), -cos(cam.yaw))
    const camDirAng = Math.atan2(-Math.cos(rpg.cam.yaw), -Math.sin(rpg.cam.yaw));
    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, 22, camDirAng - 0.45, camDirAng + 0.45);
    ctx.closePath();
    ctx.fill();

    // Player facing arrow (player forward is (sin(yaw), cos(yaw)))
    const pAng = Math.atan2(Math.cos(rpg.player.yaw), Math.sin(rpg.player.yaw));
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(pAng);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(6.2, 0);
    ctx.lineTo(-4.2, -3.8);
    ctx.lineTo(-2.2, 0);
    ctx.lineTo(-4.2, 3.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    if (this.elCoords) {
      this.elCoords.textContent = `X ${Math.round(rpg.player.x)} · Z ${Math.round(rpg.player.z)}`;
    }
  }
}
