/**
 * Simplified UE5 x Genshin Full-Lit Topbar HUD
 * - Single pure Full-Lit mode + 4-mode Time-of-Day presets (Dawn / Noon / Golden Hour / Starlight)
 * - Prominent 3D RPG Mode toggle + FX Post-Process Inspector + SFX toggle + Live Telemetry
 */
import { QUALITY_PRESETS, TOD_PRESETS } from './ue5-engine.js';

const TOD_ORDER = ['noon', 'golden', 'starlight', 'dawn'];

export class ViewportHUD {
  constructor({ engine, rpg, rpgHud, sound, onRpgToggle = null }) {
    this.engine = engine;
    this.rpg = rpg;
    this.rpgHud = rpgHud;
    this.sound = sound;
    this.onRpgToggle = onRpgToggle;
    this.fxOpen = false;

    this.elRpgBtn = document.getElementById('hud-rpg-btn');
    this.elRpgLabel = this.elRpgBtn?.querySelector('.rpg-btn-label');
    this.elFxBtn = document.getElementById('hud-fx-btn');
    this.elFxPanel = document.getElementById('hud-fx-panel');
    this.elAudioBtn = document.getElementById('hud-audio-btn');
    this.elTodVal = document.getElementById('fx-tod-val');

    this.elFps = document.getElementById('tel-fps');
    this.elMs = document.getElementById('tel-ms');
    this.elTris = document.getElementById('tel-tris');
    this.elAlt = document.getElementById('tel-alt');
    this.elFov = document.getElementById('tel-fov');

    this._bindControls();
    this._syncTodControls(this.engine?.todKey || 'noon');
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

  _syncTodControls(key) {
    const preset = TOD_PRESETS[key];
    if (!preset) return;
    if (this.elTodVal) this.elTodVal.textContent = preset.label;
    this.rpgHud?.setTodLabel?.(preset.label);
    document.querySelectorAll('[data-tod]').forEach((b) => {
      const act = b.dataset.tod === key;
      b.classList.toggle('active', act);
      b.setAttribute('aria-pressed', String(act));
    });
    const setSlider = (id, valId, val, fmt) => {
      const inp = document.getElementById(id);
      const out = document.getElementById(valId);
      if (inp) inp.value = String(val);
      if (out) out.textContent = fmt(val);
    };
    setSlider('fx-exposure', 'fx-exposure-val', preset.exposure, (v) => v.toFixed(2));
    setSlider('fx-bloom', 'fx-bloom-val', preset.bloomIntensity, (v) => v.toFixed(2));
    setSlider('fx-sun-elev', 'fx-sun-elev-val', preset.sunElevation, (v) => `${Math.round((v * 180) / Math.PI)}°`);
    setSlider('fx-sun-azim', 'fx-sun-azim-val', preset.sunAzimuth, (v) => `${Math.round((v * 180) / Math.PI)}°`);
  }

  setTimeOfDay(key) {
    if (!this.engine?.setTimeOfDay(key)) return;
    this._syncTodControls(key);
    this.sound?.playSelect();
  }

  cycleTimeOfDay() {
    const cur = this.engine?.todKey || 'noon';
    const nextIdx = (TOD_ORDER.indexOf(cur) + 1) % TOD_ORDER.length;
    this.setTimeOfDay(TOD_ORDER[nextIdx]);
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

    document.querySelectorAll('[data-tod]').forEach((btn) => {
      btn.addEventListener('click', () => this.setTimeOfDay(btn.dataset.tod));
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
      if (e.key !== 'Escape') return;
      if (document.body.classList.contains('reader-open')) return;
      if (document.body.classList.contains('admin-mod-open')) return;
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
      if (this.rpgHud?.worldMapOpen) {
        this.rpgHud.setWorldMapOpen(false);
        return;
      }
      if (this.rpgHud?.photoMode) {
        this.rpgHud.setPhotoMode(false);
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
    this.onRpgToggle?.(next);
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
