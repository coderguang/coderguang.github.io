/**
 * Simplified UE5 x Genshin Full-Lit Topbar HUD
 * - Single pure Full-Lit mode + 4-mode Real-Time Auto Time-of-Day presets (Dawn / Noon / Golden / Starlight)
 * - Auto-syncs with real Beijing time; manual overrides persist for the current cycle and auto-restore next cycle
 * - Per-user 10-second cooldown on manual FX switches (client + authoritative server guard)
 */
import { QUALITY_PRESETS, TOD_PRESETS } from './ue5-engine.js?v=v40';
import { GetBeijingTodCycle } from './ue5-blog-api.js?v=v39';

const TOD_ORDER = ['dawn', 'noon', 'golden', 'starlight'];
const FX_COOLDOWN_MS = 10000;
const FX_LOCAL_OVERRIDE_KEY = 'royalchen_fx_override_v1';

export class ViewportHUD {
  constructor({ engine, rpg, rpgHud, sound, api = null, notify = null, onRpgToggle = null }) {
    this.engine = engine;
    this.rpg = rpg;
    this.rpgHud = rpgHud;
    this.sound = sound;
    this.api = api;
    this.notify = notify;
    this.onRpgToggle = onRpgToggle;
    this.fxOpen = false;

    this.elRpgBtn = document.getElementById('hud-rpg-btn');
    this.elRpgLabel = this.elRpgBtn?.querySelector('.rpg-btn-label');
    this.elFxBtn = document.getElementById('hud-fx-btn');
    this.elFxPanel = document.getElementById('hud-fx-panel');
    this.elAudioBtn = document.getElementById('hud-audio-btn');
    this.elTodVal = document.getElementById('fx-tod-val');
    this.elTodStatus = document.getElementById('fx-tod-status');

    this.elFps = document.getElementById('tel-fps');
    this.elMs = document.getElementById('tel-ms');
    this.elTris = document.getElementById('tel-tris');
    this.elAlt = document.getElementById('tel-alt');
    this.elFov = document.getElementById('tel-fov');

    this._fxCdUntil = 0;
    this._fxCdTicker = null;
    this.fxState = this._resolveInitialFxState();

    this._bindControls();
    this.engine?.setTimeOfDay(this.fxState.preset);
    this._syncTodControls(this.fxState.preset);
    this._renderFxStatus();

    // Check every 15s for real-world Beijing cycle rollover -> automatically restores sky!
    this._cycleTimer = setInterval(() => this._checkCycleRollover(), 15000);
  }

  _loadLocalFxOverride(curCycleId) {
    try {
      const raw = localStorage.getItem(FX_LOCAL_OVERRIDE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.cycle_id === curCycleId && TOD_PRESETS[parsed.preset]) {
        return parsed;
      }
      localStorage.removeItem(FX_LOCAL_OVERRIDE_KEY);
    } catch {}
    return null;
  }

  _saveLocalFxOverride(state) {
    try {
      if (state && state.mode === 'manual' && state.cycle_id && TOD_PRESETS[state.preset]) {
        localStorage.setItem(FX_LOCAL_OVERRIDE_KEY, JSON.stringify({
          cycle_id: state.cycle_id,
          preset: state.preset,
          updated_by: state.updated_by || '',
          updated_at: state.updated_at || Date.now(),
        }));
      } else {
        localStorage.removeItem(FX_LOCAL_OVERRIDE_KEY);
      }
    } catch {}
  }

  _resolveInitialFxState() {
    const cur = GetBeijingTodCycle();
    const saved = this._loadLocalFxOverride(cur.cycleId);
    if (saved) {
      return {
        preset: saved.preset,
        mode: 'manual',
        cycle_id: cur.cycleId,
        auto_preset: cur.preset,
        updated_by: saved.updated_by || '',
        updated_at: saved.updated_at || 0,
      };
    }
    return {
      preset: cur.preset,
      mode: 'auto',
      cycle_id: cur.cycleId,
      auto_preset: cur.preset,
      updated_by: '',
      updated_at: 0,
    };
  }

  _getFxCooldownRemainingSec() {
    const remMs = this._fxCdUntil - performance.now();
    return remMs > 0 ? Math.max(1, Math.ceil(remMs / 1000)) : 0;
  }

  _startFxCooldown(ms = FX_COOLDOWN_MS) {
    this._fxCdUntil = performance.now() + Math.max(1000, ms);
    this._renderFxStatus();
    clearInterval(this._fxCdTicker);
    this._fxCdTicker = setInterval(() => {
      this._renderFxStatus();
      if (performance.now() >= this._fxCdUntil) {
        clearInterval(this._fxCdTicker);
        this._fxCdTicker = null;
      }
    }, 500);
  }

  _renderFxStatus() {
    const cur = GetBeijingTodCycle();
    const rem = this._getFxCooldownRemainingSec();
    const isCooling = rem > 0;
    document.querySelectorAll('[data-tod]').forEach((b) => {
      b.classList.toggle('is-cooling', isCooling);
    });
    const rpgTodBtn = this.rpgHud?.elTodBtn;
    if (rpgTodBtn) rpgTodBtn.classList.toggle('is-cooling', isCooling);
    if (!this.elTodStatus) return;

    const autoLbl = TOD_PRESETS[this.fxState.auto_preset]?.label || cur.label;
    let text;
    if (this.fxState.mode === 'manual') {
      const by = this.fxState.updated_by ? `${this.fxState.updated_by} · ` : '';
      text = `本周期手动切换（${by}下时段自动恢复）`;
    } else {
      text = `自动跟随现实时间（${autoLbl} ${cur.rangeLabel}）`;
    }
    if (isCooling) text += ` · 冷却 ${rem}s`;
    this.elTodStatus.textContent = text;
    this.elTodStatus.classList.toggle('is-manual', this.fxState.mode === 'manual');
    this.elTodStatus.classList.toggle('is-cooling', isCooling);
  }

  _checkCycleRollover() {
    const cur = GetBeijingTodCycle();
    if (cur.cycleId === this.fxState.cycle_id) return;
    const prevMode = this.fxState.mode;
    this.fxState = {
      preset: cur.preset,
      mode: 'auto',
      cycle_id: cur.cycleId,
      auto_preset: cur.preset,
      updated_by: '',
      updated_at: 0,
    };
    this._saveLocalFxOverride(this.fxState);
    this.engine?.setTimeOfDay(cur.preset);
    this._syncTodControls(cur.preset);
    this._renderFxStatus();
    if (prevMode === 'manual') {
      this.notify?.(`已进入${cur.label}时段，天色自动恢复为「${cur.label}」`);
    }
    if (this.api?.enabled && this.api.available === true) {
      this.api.GetFxState().then((srv) => {
        if (srv) this.applySyncedFx(srv);
      });
    }
  }

  applySyncedFx(state, { announce = false } = {}) {
    if (!state || !TOD_PRESETS[state.preset]) return;
    const cur = GetBeijingTodCycle();
    const prevPreset = this.fxState.preset;
    const prevMode = this.fxState.mode;
    const isManual = state.mode === 'manual' || Boolean(state.manual);
    const updatedBy = String(state.updated_by || state.by || '');
    this.fxState = {
      preset: state.preset,
      mode: isManual ? 'manual' : 'auto',
      cycle_id: String(state.cycle_id || cur.cycleId),
      auto_preset: TOD_PRESETS[state.auto_preset] ? state.auto_preset : cur.preset,
      updated_by: updatedBy,
      updated_at: Number(state.updated_at) || 0,
    };
    this._saveLocalFxOverride(this.fxState);
    this.engine?.setTimeOfDay(this.fxState.preset);
    this._syncTodControls(this.fxState.preset);
    this._renderFxStatus();
    if (announce && (this.fxState.preset !== prevPreset || this.fxState.mode !== prevMode)) {
      const lbl = TOD_PRESETS[this.fxState.preset].label;
      if (this.fxState.mode === 'manual') {
        const who = this.fxState.updated_by ? `${this.fxState.updated_by} ` : '';
        this.notify?.(`${who}已将本周期天色切换为「${lbl}」，下时段自动恢复`);
      } else {
        this.notify?.(`天色已自动恢复为「${lbl}」`);
      }
    }
  }

  async requestManualTimeOfDay(key) {
    if (!TOD_PRESETS[key]) return false;
    const rem = this._getFxCooldownRemainingSec();
    if (rem > 0) {
      this.sound?.playTick?.();
      this.notify?.(`天色切换冷却中，请 ${rem} 秒后再试`);
      return false;
    }

    const cur = GetBeijingTodCycle();
    this._startFxCooldown(FX_COOLDOWN_MS);
    const optimistic = {
      preset: key,
      mode: 'manual',
      cycle_id: cur.cycleId,
      auto_preset: cur.preset,
      updated_by: this.api?.me?.login || '我',
      updated_at: Date.now(),
    };
    this.applySyncedFx(optimistic);
    this.sound?.playSelect?.();

    let serverHandled = false;
    if (this.api?.enabled && this.api.available !== false) {
      const res = await this.api.SwitchFx(key);
      if (res.ok && res.data) {
        serverHandled = true;
        this.applySyncedFx(res.data);
      } else if (!res.ok && res.code === 'rate_limited') {
        const waitSec = Math.max(1, Math.ceil(res.retryAfter || 10));
        this._startFxCooldown(waitSec * 1000);
        this.notify?.(`天色切换冷却中，请 ${waitSec} 秒后再试`);
        const srv = await this.api.GetFxState();
        if (srv) this.applySyncedFx(srv);
        return false;
      }
    }
    const lbl = TOD_PRESETS[key].label;
    this.notify?.(`已切换天色为「${lbl}」（本周期生效，下时段自动恢复）${serverHandled ? '' : ''}`);
    return true;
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
    return this.requestManualTimeOfDay(key);
  }

  cycleTimeOfDay() {
    const cur = this.engine?.todKey || GetBeijingTodCycle().preset;
    const nextIdx = (TOD_ORDER.indexOf(cur) + 1) % TOD_ORDER.length;
    return this.requestManualTimeOfDay(TOD_ORDER[nextIdx]);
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
      if (this.rpg?.fishing?.active) {
        this.rpg.fishing.exit();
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
