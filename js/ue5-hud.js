/**
 * Authentic Unreal Engine 5 Editor Viewport HUD
 */
import { VIEW_MODES, QUALITY_PRESETS } from './ue5-engine.js';

export class ViewportHUD {
  constructor(engine, sound) {
    this.engine = engine;
    this.sound = sound;
    this.fxOpen = false;
    this.modeMenuOpen = false;

    this.elModeBtn = document.getElementById('hud-mode-btn');
    this.elModeLabel = document.getElementById('hud-mode-label');
    this.elModeMenu = document.getElementById('hud-mode-menu');
    this.elFreeCamBtn = document.getElementById('hud-freecam-btn');
    this.elFxBtn = document.getElementById('hud-fx-btn');
    this.elFxPanel = document.getElementById('hud-fx-panel');
    this.elAudioBtn = document.getElementById('hud-audio-btn');

    this.elFps = document.getElementById('tel-fps');
    this.elMs = document.getElementById('tel-ms');
    this.elTris = document.getElementById('tel-tris');
    this.elAlt = document.getElementById('tel-alt');
    this.elFov = document.getElementById('tel-fov');
    this.elFreeBanner = document.getElementById('freecam-banner');
    this.elFreeExit = document.getElementById('freecam-exit');

    this._renderModeMenu();
    this._bindControls();
  }

  _renderModeMenu() {
    if (!this.elModeMenu) return;
    this.elModeMenu.innerHTML = VIEW_MODES.map(
      (m) => `
      <button type="button" class="ue-mode-item ${m.id === 0 ? 'active' : ''}" data-view-mode="${m.id}">
        <span class="mode-dot mode-${m.key}"></span>
        <span class="mode-text">${m.label}</span>
        <span class="mode-key">${m.id + 1}</span>
      </button>`
    ).join('');
  }

  _bindControls() {
    this.elModeBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.modeMenuOpen = !this.modeMenuOpen;
      this.elModeMenu.classList.toggle('open', this.modeMenuOpen);
      this.sound?.playTick();
    });

    this.elModeMenu?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-view-mode]');
      if (!btn) return;
      this.setViewMode(Number(btn.dataset.viewMode));
      this.modeMenuOpen = false;
      this.elModeMenu.classList.remove('open');
    });

    document.addEventListener('click', (e) => {
      if (this.modeMenuOpen && !e.target.closest('#hud-mode-wrap')) {
        this.modeMenuOpen = false;
        this.elModeMenu?.classList.remove('open');
      }
      if (this.fxOpen && !e.target.closest('#hud-fx-panel') && !e.target.closest('#hud-fx-btn')) {
        this.fxOpen = false;
        this.elFxPanel?.classList.remove('open');
        this.elFxBtn?.classList.remove('active');
      }
    });

    this.elFreeCamBtn?.addEventListener('click', () => this.toggleFreeCam());
    this.elFreeExit?.addEventListener('click', () => this.toggleFreeCam(false));

    this.elFxBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.fxOpen = !this.fxOpen;
      this.elFxPanel?.classList.toggle('open', this.fxOpen);
      this.elFxBtn?.classList.toggle('active', this.fxOpen);
      this.sound?.playTick();
    });

    this.elAudioBtn?.addEventListener('click', () => {
      const on = this.sound?.toggle();
      this.elAudioBtn.classList.toggle('active', !!on);
      this.elAudioBtn.setAttribute('aria-pressed', String(!!on));
      const lbl = this.elAudioBtn.querySelector('.audio-label');
      if (lbl) lbl.textContent = on ? 'SFX ON' : 'SFX';
    });

    this._bindRange('fx-exposure', 'fx-exposure-val', (v) => {
      if (this.engine) this.engine.exposure = v;
      return v.toFixed(2);
    });
    this._bindRange('fx-bloom', 'fx-bloom-val', (v) => {
      if (this.engine) this.engine.bloomIntensity = v;
      return v.toFixed(2);
    });
    this._bindRange('fx-sun-elev', 'fx-sun-elev-val', (v) => {
      if (this.engine) this.engine.sunElevation = v;
      return `${Math.round((v * 180) / Math.PI)}°`;
    });
    this._bindRange('fx-sun-azim', 'fx-sun-azim-val', (v) => {
      if (this.engine) this.engine.sunAzimuth = v;
      return `${Math.round((v * 180) / Math.PI)}°`;
    });

    document.querySelectorAll('[data-quality]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = btn.dataset.quality;
        if (!QUALITY_PRESETS[q]) return;
        this.engine?.setQuality(q);
        document.querySelectorAll('[data-quality]').forEach((b) => b.classList.toggle('active', b === btn));
        this.sound?.playSelect();
      });
    });

    window.addEventListener('keydown', (e) => {
      if (e.target.matches('input, textarea, [contenteditable]')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key >= '1' && e.key <= '5') {
        this.setViewMode(Number(e.key) - 1);
      } else if (e.key === 'Escape' && this.engine?.freeCam) {
        this.toggleFreeCam(false);
      }
    });
  }

  _bindRange(inputId, valId, apply) {
    const inp = document.getElementById(inputId);
    const valEl = document.getElementById(valId);
    if (!inp) return;
    inp.addEventListener('input', () => {
      const text = apply(parseFloat(inp.value));
      if (valEl) valEl.textContent = text;
    });
  }

  setViewMode(modeId) {
    const mode = VIEW_MODES[modeId] || VIEW_MODES[0];
    this.engine?.setViewMode(mode.id);
    if (this.elModeLabel) this.elModeLabel.textContent = mode.badge;
    this.elModeMenu?.querySelectorAll('[data-view-mode]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.viewMode) === mode.id);
    });
    this.sound?.playSelect();
  }

  toggleFreeCam(forceState) {
    const next = typeof forceState === 'boolean' ? forceState : !this.engine?.freeCam;
    this.engine?.setFreeCam(next);
    document.body.classList.toggle('freecam-active', next);
    this.elFreeCamBtn?.classList.toggle('active', next);
    this.elFreeBanner?.classList.toggle('visible', next);
    this.sound?.playSelect();
  }

  updateTelemetry(data) {
    if (this.elFps) this.elFps.textContent = `${data.fps}`;
    if (this.elMs) this.elMs.textContent = `${data.frameMs}ms`;
    if (this.elTris) this.elTris.textContent = `${(data.triangles / 1000).toFixed(1)}K`;
    if (this.elAlt) this.elAlt.textContent = `${data.altitude}m`;
    if (this.elFov) this.elFov.textContent = `${data.fov}°`;
  }
}
