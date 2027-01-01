/**
 * Simplified UE5 Full-Lit Topbar HUD
 * - Single pure Full Lit mode (debug view modes removed)
 * - Prominent 3D RPG Mode toggle + FX Post-Process Inspector + SFX toggle + Live Telemetry
 */
import { QUALITY_PRESETS } from './ue5-engine.js';

export class ViewportHUD {
  constructor({ engine, rpg, rpgHud, sound }) {
    this.engine = engine;
    this.rpg = rpg;
    this.rpgHud = rpgHud;
    this.sound = sound;
    this.fxOpen = false;

    this.elRpgBtn = document.getElementById('hud-rpg-btn');
    this.elRpgLabel = this.elRpgBtn?.querySelector('.rpg-btn-label');
    this.elFxBtn = document.getElementById('hud-fx-btn');
    this.elFxPanel = document.getElementById('hud-fx-panel');
    this.elAudioBtn = document.getElementById('hud-audio-btn');

    this.elFps = document.getElementById('tel-fps');
    this.elMs = document.getElementById('tel-ms');
    this.elTris = document.getElementById('tel-tris');
    this.elAlt = document.getElementById('tel-alt');
    this.elFov = document.getElementById('tel-fov');

    this._bindControls();
  }

  _setFxOpen(open) {
    this.fxOpen = Boolean(open);
    this.elFxPanel?.classList.toggle('open', this.fxOpen);
    this.elFxBtn?.classList.toggle('active', this.fxOpen);
    this.elFxBtn?.setAttribute('aria-expanded', String(this.fxOpen));
  }

  _closeMobileNav() {
    const nav = document.getElementById('top-nav-links');
    const toggle = document.getElementById('mobile-nav-toggle');
    if (nav?.classList.contains('mobile-open')) {
      nav.classList.remove('mobile-open');
      toggle?.setAttribute('aria-expanded', 'false');
      return true;
    }
    return false;
  }

  _bindControls() {
    this.elRpgBtn?.addEventListener('click', () => this.toggleRpgMode());

    document.addEventListener('click', (e) => {
      if (this.fxOpen && !e.target.closest('#hud-fx-panel') && !e.target.closest('#hud-fx-btn')) {
        this._setFxOpen(false);
      }
    });

    this.elFxBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._setFxOpen(!this.fxOpen);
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

    // ESC closes secondary drawers first, and exits RPG Mode ONLY when Reader, Lightbox & Command Palette are closed
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (document.body.classList.contains('reader-open')) return;
      if (document.getElementById('img-lightbox')?.classList.contains('open')) return;
      if (document.getElementById('cmd-palette')?.classList.contains('open')) return;
      if (this.fxOpen) {
        this._setFxOpen(false);
        this.sound?.playTick();
        return;
      }
      if (this._closeMobileNav()) {
        this.sound?.playTick();
        return;
      }
      if (this.rpg?.active) {
        this.toggleRpgMode(false);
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

  toggleRpgMode(forceState) {
    const current = Boolean(this.rpg?.active);
    const next = typeof forceState === 'boolean' ? forceState : !current;
    if (next === current) return;
    if (next) {
      this._setFxOpen(false);
      this._closeMobileNav();
    }
    this.rpg?.setActive(next);
    this.rpgHud?.setVisible(next);
    document.body.classList.toggle('rpg-active', next);
    this.elRpgBtn?.classList.toggle('active', next);
    this.elRpgBtn?.setAttribute('aria-pressed', String(next));
    if (this.elRpgLabel) this.elRpgLabel.textContent = next ? '退出漫游' : '3D 角色漫游';
    if (!next) this.sound?.playTick();
  }

  updateTelemetry(data) {
    if (this.elFps) this.elFps.textContent = `${data.fps}`;
    if (this.elMs) this.elMs.textContent = `${data.frameMs}ms`;
    if (this.elTris) this.elTris.textContent = `${(data.triangles / 1000).toFixed(1)}K`;
    if (this.elAlt) this.elAlt.textContent = `${data.altitude}m`;
    if (this.elFov) this.elFov.textContent = `${data.fov}°`;
  }
}
