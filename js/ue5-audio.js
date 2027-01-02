/**
 * Genshin-Inspired Procedural Web Audio Sound Engine
 * - Sunlit Mountain Breeze + Sparse C-Major Pentatonic Celesta / Harp Wind-Chimes
 * - Dynamic Lakeside Water Shimmer controlled by player proximity
 * - Surface-Aware Footsteps ('grass' | 'stone' | 'wood' | 'water')
 * - Warm Cmaj9 Crystalline Waypoint Chimes, Biome Discovery Fanfare & Anemo Teleport Whoosh
 * - 100% Zero External Assets, Click-Free Envelopes & Clean Lifecycle
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this._sfxBus = null;
    this.enabled = false;
    this._ambStarted = false;
    this._waterGain = null;
    this._chimeTimer = null;
    this._suspendTimer = null;
    this._noiseBuf = null;
    this._lastStepAt = 0;
    this._stepParity = 0;
    this._lastNearAt = 0;
    this._lastBiomeAt = 0;
    this._lastWaterProx = -1;

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this._clearChimeTimer();
      } else if (this.enabled && this.ctx?.state === 'running') {
        this._scheduleChime();
      }
    });
  }

  _ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.0001;
      this.master.connect(this.ctx.destination);

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 14;
      comp.ratio.value = 4;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;
      comp.connect(this.master);
      this._sfxBus = comp;
    }
    return true;
  }

  _isReady() {
    return Boolean(this.enabled && this.ctx && this.ctx.state === 'running');
  }

  _anchorGain(param, now) {
    param.cancelScheduledValues(now);
    param.setValueAtTime(Math.max(param.value, 0.0001), now);
  }

  _clearChimeTimer() {
    if (this._chimeTimer) {
      clearTimeout(this._chimeTimer);
      this._chimeTimer = null;
    }
  }

  _getNoiseBuffer() {
    if (this._noiseBuf || !this.ctx) return this._noiseBuf;
    const len = Math.floor(this.ctx.sampleRate * 1.5);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    this._noiseBuf = buf;
    return buf;
  }

  _noiseSrc(rate = 1.0, loop = false) {
    const src = this.ctx.createBufferSource();
    src.buffer = this._getNoiseBuffer();
    src.playbackRate.value = rate;
    src.loop = loop;
    return src;
  }

  toggle() {
    if (!this._ensure()) return false;
    this.enabled = !this.enabled;
    clearTimeout(this._suspendTimer);
    this._suspendTimer = null;

    if (this.enabled) {
      const activate = () => {
        if (!this.enabled || !this.ctx) return;
        const t = this.ctx.currentTime;
        this._anchorGain(this.master.gain, t);
        this.master.gain.exponentialRampToValueAtTime(0.30, t + 0.55);
        if (!this._ambStarted) this._startAmbience();
        this._scheduleChime();
        this.playSelect();
      };
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().then(activate).catch(() => {});
      } else {
        activate();
      }
    } else {
      this._clearChimeTimer();
      const now = this.ctx.currentTime;
      this._anchorGain(this.master.gain, now);
      this.master.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      this._suspendTimer = setTimeout(() => {
        if (!this.enabled && this.ctx && this.ctx.state === 'running') {
          this.ctx.suspend().catch(() => {});
        }
      }, 450);
    }
    return this.enabled;
  }

  _startAmbience() {
    this._ambStarted = true;
    const ctx = this.ctx;

    // 1. Sunlit Mountain Breeze (soft LFO-swept bandpass wind)
    const breeze = this._noiseSrc(0.9, true);
    const bFilter = ctx.createBiquadFilter();
    bFilter.type = 'bandpass';
    bFilter.frequency.value = 420;
    bFilter.Q.value = 0.85;
    const bLfo = ctx.createOscillator();
    const bLfoGain = ctx.createGain();
    bLfo.frequency.value = 0.07;
    bLfoGain.gain.value = 185;
    bLfo.connect(bLfoGain);
    bLfoGain.connect(bFilter.frequency);
    const bGain = ctx.createGain();
    bGain.gain.value = 0.032;
    breeze.connect(bFilter);
    bFilter.connect(bGain);
    bGain.connect(this.master);
    breeze.start();
    bLfo.start();

    // 2. Warm Open-Air C3 + G3 Harmonic Pad
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 260;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.020;
    padFilter.connect(padGain);
    padGain.connect(this.master);
    for (const freq of [130.81, 196.0]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(padFilter);
      osc.start();
    }

    // 3. Dynamic Lakeside Water Shimmer Bed (modulated by player distance to Starfell Lake / Waterfall)
    const water = this._noiseSrc(0.85, true);
    const wFilter = ctx.createBiquadFilter();
    wFilter.type = 'bandpass';
    wFilter.frequency.value = 1450;
    wFilter.Q.value = 1.6;
    const wLfo = ctx.createOscillator();
    const wLfoGain = ctx.createGain();
    wLfo.frequency.value = 0.19;
    wLfoGain.gain.value = 360;
    wLfo.connect(wLfoGain);
    wLfoGain.connect(wFilter.frequency);
    this._waterGain = ctx.createGain();
    this._waterGain.gain.value = 0.0001;
    water.connect(wFilter);
    wFilter.connect(this._waterGain);
    this._waterGain.connect(this.master);
    water.start();
    wLfo.start();
  }

  _scheduleChime() {
    this._clearChimeTimer();
    if (!this.enabled || document.hidden) return;
    const delay = 7000 + Math.random() * 7000;
    this._chimeTimer = setTimeout(() => {
      if (this._isReady() && !document.hidden) {
        this._playAmbientHarpMotif();
      }
      if (this.enabled && !document.hidden) this._scheduleChime();
    }, delay);
  }

  _playAmbientHarpMotif() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    lp.Q.value = 0.7;
    lp.connect(this.master);

    const count = Math.random() < 0.5 ? 2 : 3;
    let idx = Math.floor(Math.random() * (scale.length - count));
    for (let i = 0; i < count; i++) {
      const f = scale[Math.min(scale.length - 1, idx + i + (Math.random() < 0.35 ? 1 : 0))];
      const t0 = now + i * (0.28 + Math.random() * 0.10);
      const decay = 1.5 + Math.random() * 0.55;

      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.030, t0 + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
      osc.connect(g);
      g.connect(lp);
      osc.start(t0);
      osc.stop(t0 + decay + 0.03);

      // Soft celesta overtone
      const ov = ctx.createOscillator();
      const og = ctx.createGain();
      ov.type = 'triangle';
      ov.frequency.value = f * 2;
      og.gain.setValueAtTime(0.0001, t0);
      og.gain.linearRampToValueAtTime(0.0055, t0 + 0.014);
      og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.65);
      ov.connect(og);
      og.connect(lp);
      ov.start(t0);
      ov.stop(t0 + 0.68);
    }
  }

  setWaterProximity(prox) {
    if (!this._isReady() || !this._waterGain) return;
    const p = Math.max(0, Math.min(1, prox));
    if (Math.abs(p - this._lastWaterProx) < 0.02) return;
    this._lastWaterProx = p;
    this._waterGain.gain.setTargetAtTime(Math.max(0.0001, p * 0.044), this.ctx.currentTime, 0.25);
  }

  playTick() {
    if (!this._isReady()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(784, now);
    osc.frequency.exponentialRampToValueAtTime(1046.5, now + 0.055);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    osc.connect(g);
    g.connect(this._sfxBus);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  playSelect() {
    if (!this._isReady()) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.042;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.065, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);
      osc.connect(g);
      g.connect(this._sfxBus);
      osc.start(t0);
      osc.stop(t0 + 0.16);
    });
  }

  playFootstep(isSprint = false, surface = 'grass') {
    if (typeof isSprint === 'string') {
      [isSprint, surface] = [Boolean(surface), isSprint];
    }
    if (!this._isReady()) return;
    const now = this.ctx.currentTime;
    const minInterval = isSprint ? 0.25 : 0.39;
    if (now - this._lastStepAt < minInterval) return;
    this._lastStepAt = now;

    this._stepParity ^= 1;
    const j = (0.93 + Math.random() * 0.14) * (this._stepParity ? 1.03 : 0.97);

    if (surface === 'water') {
      // Shallow water splash
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(260 * j, now);
      osc.frequency.exponentialRampToValueAtTime(540 * j, now + 0.06);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(isSprint ? 0.052 : 0.036, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      osc.connect(g); g.connect(this._sfxBus);
      osc.start(now); osc.stop(now + 0.095);

      const n = this._noiseSrc(1.0 * j);
      const nf = this.ctx.createBiquadFilter();
      nf.type = 'bandpass';
      nf.Q.value = 2.0;
      nf.frequency.setValueAtTime(1200 * j, now);
      nf.frequency.exponentialRampToValueAtTime(3400 * j, now + 0.11);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(isSprint ? 0.090 : 0.062, now + 0.012);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      n.connect(nf); nf.connect(ng); ng.connect(this._sfxBus);
      n.start(now); n.stop(now + 0.17);
      return;
    }

    if (surface === 'wood') {
      // Hollow timber bridge step
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165 * j, now);
      osc.frequency.exponentialRampToValueAtTime(98 * j, now + 0.065);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(isSprint ? 0.098 : 0.070, now + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
      osc.connect(g); g.connect(this._sfxBus);
      osc.start(now); osc.stop(now + 0.105);

      const n = this._noiseSrc(0.88 * j);
      const nf = this.ctx.createBiquadFilter();
      nf.type = 'bandpass'; nf.frequency.value = 1250 * j; nf.Q.value = 1.8;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(isSprint ? 0.065 : 0.042, now + 0.005);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
      n.connect(nf); nf.connect(ng); ng.connect(this._sfxBus);
      n.start(now); n.stop(now + 0.075);
      return;
    }

    if (surface === 'stone') {
      // Crisp flagstone / stone arch bridge tap
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145 * j, now);
      osc.frequency.exponentialRampToValueAtTime(58 * j, now + 0.04);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(isSprint ? 0.095 : 0.066, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      osc.connect(g); g.connect(this._sfxBus);
      osc.start(now); osc.stop(now + 0.08);

      const n = this._noiseSrc(1.0 * j);
      const nf = this.ctx.createBiquadFilter();
      nf.type = 'bandpass'; nf.frequency.value = 2400 * j; nf.Q.value = 2.0;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(isSprint ? 0.088 : 0.055, now + 0.004);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      n.connect(nf); nf.connect(ng); ng.connect(this._sfxBus);
      n.start(now); n.stop(now + 0.065);
      return;
    }

    // Default: 'grass' soft rustling meadow footstep
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95 * j, now);
    osc.frequency.exponentialRampToValueAtTime(46 * j, now + 0.045);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(isSprint ? 0.065 : 0.042, now + 0.010);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    osc.connect(g); g.connect(this._sfxBus);
    osc.start(now); osc.stop(now + 0.085);

    const n = this._noiseSrc(1.05 * j);
    const nf = this.ctx.createBiquadFilter();
    nf.type = 'bandpass'; nf.frequency.value = 2600 * j; nf.Q.value = 1.2;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.linearRampToValueAtTime(isSprint ? 0.080 : 0.052, now + 0.012);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    n.connect(nf); nf.connect(ng); ng.connect(this._sfxBus);
    n.start(now); n.stop(now + 0.105);
  }

  playJump() {
    if (!this._isReady()) return;
    const now = this.ctx.currentTime;
    const n = this._noiseSrc(1.05);
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass'; f.Q.value = 1.8;
    f.frequency.setValueAtTime(340, now);
    f.frequency.exponentialRampToValueAtTime(1650, now + 0.14);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.linearRampToValueAtTime(0.08, now + 0.025);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    n.connect(f); f.connect(ng); ng.connect(this._sfxBus);
    n.start(now); n.stop(now + 0.21);

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(261.63, now);
    osc.frequency.exponentialRampToValueAtTime(523.25, now + 0.14);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.042, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(g); g.connect(this._sfxBus);
    osc.start(now); osc.stop(now + 0.19);
  }

  playGliderOpen() {
    if (!this._isReady()) return;
    const now = this.ctx.currentTime;
    // Silky feathered Wind Glider canopy snap + airy Anemo shimmer!
    const n = this._noiseSrc(0.95);
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass'; f.Q.value = 1.4;
    f.frequency.setValueAtTime(520, now);
    f.frequency.exponentialRampToValueAtTime(2200, now + 0.12);
    f.frequency.exponentialRampToValueAtTime(780, now + 0.38);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.linearRampToValueAtTime(0.11, now + 0.03);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    n.connect(f); f.connect(ng); ng.connect(this._sfxBus);
    n.start(now); n.stop(now + 0.45);

    [659.25, 987.77].forEach((freq, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, now + i * 0.03);
      g.gain.linearRampToValueAtTime(0.032, now + 0.04 + i * 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.52 + i * 0.04);
      o.connect(g); g.connect(this._sfxBus);
      o.start(now + i * 0.03); o.stop(now + 0.60);
    });
  }

  playLand(intensity = 0.6) {
    if (!this._isReady()) return;
    const now = this.ctx.currentTime;
    const amp = 0.06 + 0.08 * Math.min(1, Math.max(0, intensity));
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(amp, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(g); g.connect(this._sfxBus);
    osc.start(now); osc.stop(now + 0.15);
  }

  playCrystalNear() {
    if (!this._isReady()) return;
    const now = this.ctx.currentTime;
    if (now - this._lastNearAt < 4.5) return;
    this._lastNearAt = now;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 2800;
    lp.connect(this._sfxBus);
    [523.25, 783.99].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.042 : 0.020, now + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
      osc.connect(g); g.connect(lp);
      osc.start(now); osc.stop(now + 0.88);
    });
  }

  playCrystalOpen() {
    if (!this._isReady()) return;
    const now = this.ctx.currentTime;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.75;
    lp.frequency.setValueAtTime(3400, now);
    lp.frequency.exponentialRampToValueAtTime(1500, now + 1.5);
    lp.connect(this._sfxBus);

    // Warm Genshin Cmaj9 crystalline harp bloom
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
    notes.forEach((freq, i) => {
      const t0 = now + i * 0.042;
      const decay = 1.25 + i * 0.09;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.048 - i * 0.005, t0 + 0.022);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
      osc.connect(g); g.connect(lp);
      osc.start(t0); osc.stop(t0 + decay + 0.03);
    });

    const sh = this._noiseSrc(1.0);
    const sf = this.ctx.createBiquadFilter();
    sf.type = 'bandpass'; sf.frequency.value = 2800; sf.Q.value = 3.2;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.linearRampToValueAtTime(0.015, now + 0.08);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
    sh.connect(sf); sf.connect(sg); sg.connect(this._sfxBus);
    sh.start(now); sh.stop(now + 0.68);
  }

  playBiomeDiscover() {
    if (!this._isReady()) return;
    const now = this.ctx.currentTime;
    if (now - this._lastBiomeAt < 3.0) return;
    this._lastBiomeAt = now;

    // Warm pad swell
    const padLp = this.ctx.createBiquadFilter();
    padLp.type = 'lowpass'; padLp.frequency.value = 950;
    padLp.connect(this._sfxBus);
    [[130.81, 'triangle', 0.046], [196.0, 'sine', 0.034]].forEach(([f, type, pk]) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(pk, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);
      o.connect(g); g.connect(padLp);
      o.start(now); o.stop(now + 1.95);
    });

    // Luminous Genshin pentatonic discovery arpeggio
    const arpLp = this.ctx.createBiquadFilter();
    arpLp.type = 'lowpass'; arpLp.frequency.value = 3200;
    arpLp.connect(this._sfxBus);
    const arp = [392.0, 523.25, 587.33, 659.25, 783.99, 987.77];
    arp.forEach((f, i) => {
      const t0 = now + i * 0.068;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.038, t0 + 0.024);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.55);
      o.connect(g); g.connect(arpLp);
      o.start(t0); o.stop(t0 + 1.60);
    });
  }

  playTeleport() {
    if (!this._isReady()) return;
    const now = this.ctx.currentTime;
    // L1: Anemo Wind Rush
    const n = this._noiseSrc(1.0);
    const nf = this.ctx.createBiquadFilter();
    nf.type = 'bandpass'; nf.Q.value = 1.8;
    nf.frequency.setValueAtTime(320, now);
    nf.frequency.exponentialRampToValueAtTime(2600, now + 0.22);
    nf.frequency.exponentialRampToValueAtTime(680, now + 0.58);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.linearRampToValueAtTime(0.095, now + 0.10);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.60);
    n.connect(nf); nf.connect(ng); ng.connect(this._sfxBus);
    n.start(now); n.stop(now + 0.64);

    // L2: Ascending Wind Current Tone
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(196.0, now);
    osc.frequency.exponentialRampToValueAtTime(523.25, now + 0.38);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.046, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
    osc.connect(g); g.connect(this._sfxBus);
    osc.start(now); osc.stop(now + 0.52);

    // L3: Arrival C6 + G6 Shimmer Chime
    [[1046.5, 0.22, 0.036, 0.70], [1567.98, 0.28, 0.020, 0.75]].forEach(([f, dt0, pk, dec]) => {
      const t0 = now + dt0;
      const o = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      og.gain.setValueAtTime(0.0001, t0);
      og.gain.linearRampToValueAtTime(pk, t0 + 0.02);
      og.gain.exponentialRampToValueAtTime(0.0001, t0 + dec);
      o.connect(og); og.connect(this._sfxBus);
      o.start(t0); o.stop(t0 + dec + 0.03);
    });
  }

  playFishCast() {
    if (!this._isReady()) return;
    const now = this.ctx.currentTime;
    // Bamboo rod swish
    const sw = this._noiseSrc(1.1);
    const sf = this.ctx.createBiquadFilter();
    sf.type = 'bandpass'; sf.Q.value = 2.4;
    sf.frequency.setValueAtTime(520, now);
    sf.frequency.exponentialRampToValueAtTime(1950, now + 0.16);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.linearRampToValueAtTime(0.065, now + 0.05);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    sw.connect(sf); sf.connect(sg); sg.connect(this._sfxBus);
    sw.start(now); sw.stop(now + 0.25);

    // Delayed water plop when bobber lands
    const tPlop = now + 0.36;
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, tPlop);
    osc.frequency.exponentialRampToValueAtTime(640, tPlop + 0.09);
    og.gain.setValueAtTime(0.0001, tPlop);
    og.gain.linearRampToValueAtTime(0.060, tPlop + 0.015);
    og.gain.exponentialRampToValueAtTime(0.0001, tPlop + 0.18);
    osc.connect(og); og.connect(this._sfxBus);
    osc.start(tPlop); osc.stop(tPlop + 0.21);
  }

  playFishBite() {
    if (!this._isReady()) return;
    const now = this.ctx.currentTime;
    // Splash burst
    const sp = this._noiseSrc(1.2);
    const sf = this.ctx.createBiquadFilter();
    sf.type = 'bandpass'; sf.frequency.value = 1800; sf.Q.value = 1.4;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.linearRampToValueAtTime(0.095, now + 0.02);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    sp.connect(sf); sf.connect(sg); sg.connect(this._sfxBus);
    sp.start(now); sp.stop(now + 0.30);

    // Crisp double bite chime alert
    [880.0, 1174.66].forEach((f, i) => {
      const t0 = now + i * 0.085;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.062, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
      o.connect(g); g.connect(this._sfxBus);
      o.start(t0); o.stop(t0 + 0.38);
    });
  }

  playFishCatch(rarity = 1) {
    if (!this._isReady()) return;
    const now = this.ctx.currentTime;
    const notes = rarity >= 3
      ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
      : [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      const t0 = now + i * 0.072;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.055, t0 + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.72);
      o.connect(g); g.connect(this._sfxBus);
      o.start(t0); o.stop(t0 + 0.76);
    });
  }

  playFishMiss() {
    if (!this._isReady()) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(420, now);
    o.frequency.exponentialRampToValueAtTime(210, now + 0.24);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.045, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    o.connect(g); g.connect(this._sfxBus);
    o.start(now); o.stop(now + 0.30);
  }
}
