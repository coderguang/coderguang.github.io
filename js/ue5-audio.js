/**
 * Procedural Web Audio API UE5 Ambient Drone & RPG Exploration Soundscape
 * Muted by default until the user toggles SFX.
 * All tonal SFX tuned to Aadd9/Asus2 matching the 55 Hz (A1) obsidian world drone.
 */

export class SoundEngine {
  constructor() {
    this.enabled = false;
    this.ctx = null;
    this.master = null;
    this._sfxBus = null;
    this.droneNodes = null;
    this._noiseBuf = null;
    this._lastFootstepAt = 0;
    this._stepParity = 0;
    this._lastLandAt = 0;
    this._lastCrystalNearAt = -10;
    this._suspendTimer = null;
  }

  _ensureContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0;
    this.master.connect(this.ctx.destination);

    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.005;
    comp.release.value = 0.14;
    comp.connect(this.master);
    this._sfxBus = comp;
  }

  _anchorGain(param, now) {
    if (typeof param.cancelAndHoldAtTime === 'function') {
      param.cancelAndHoldAtTime(now);
    } else {
      const cur = param.value;
      param.cancelScheduledValues(now);
      param.setValueAtTime(cur, now);
    }
  }

  toggle() {
    this._ensureContext();
    if (!this.ctx) return false;
    this.enabled = !this.enabled;
    clearTimeout(this._suspendTimer);
    this._suspendTimer = null;

    if (this.enabled) {
      const activate = () => {
        if (!this.enabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        if (!this.droneNodes) this._startDrone();
        this._anchorGain(this.master.gain, now);
        this.master.gain.setTargetAtTime(0.28, now, 0.35);
        this.playSelect();
      };
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().then(activate).catch(() => {});
      } else {
        activate();
      }
    } else {
      const now = this.ctx.currentTime;
      this._anchorGain(this.master.gain, now);
      this.master.gain.setTargetAtTime(0.0, now, 0.22);
      this._suspendTimer = setTimeout(() => {
        if (!this.enabled && this.ctx?.state === 'running') {
          this.ctx.suspend().catch(() => {});
        }
      }, 950);
    }
    return this.enabled;
  }

  _startDrone() {
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 180;
    filter.Q.value = 2.4;

    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.14;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = 55;

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 82.41;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.12;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 65;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(droneGain);
    droneGain.connect(this.master);

    osc1.start();
    osc2.start();
    lfo.start();
    this.droneNodes = { osc1, osc2, lfo };
  }

  _getNoiseBuffer() {
    if (this._noiseBuf) return this._noiseBuf;
    const len = Math.floor(this.ctx.sampleRate * 1.5);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this._noiseBuf = buf;
    return buf;
  }

  _noiseSrc(rate = 1) {
    const src = this.ctx.createBufferSource();
    src.buffer = this._getNoiseBuffer();
    src.playbackRate.value = rate;
    return src;
  }

  playTick() {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const dst = this._sfxBus || this.master;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.032);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.07, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);
    osc.connect(g).connect(dst);
    osc.start(now);
    osc.stop(now + 0.042);
  }

  playSelect() {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const dst = this._sfxBus || this.master;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.065);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.088);
    osc.connect(g).connect(dst);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  playFootstep(surface = 'stone', isSprint = false) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const minInterval = isSprint ? 0.26 : 0.40;
    if (now - this._lastFootstepAt < minInterval) return;
    this._lastFootstepAt = now;

    this._stepParity = 1 - this._stepParity;
    const jitter = (0.92 + Math.random() * 0.16) * (this._stepParity ? 1.03 : 0.97);
    const dst = this._sfxBus || this.master;

    if (surface === 'water') {
      const osc = this.ctx.createOscillator();
      const g1 = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(520 * jitter, now + 0.065);
      g1.gain.setValueAtTime(0.0001, now);
      g1.gain.linearRampToValueAtTime(isSprint ? 0.06 : 0.04, now + 0.008);
      g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      osc.connect(g1).connect(dst);
      osc.start(now);
      osc.stop(now + 0.085);

      const src = this._noiseSrc(jitter);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.2;
      bp.frequency.setValueAtTime(1100 * jitter, now);
      bp.frequency.exponentialRampToValueAtTime(3200 * jitter, now + 0.11);
      const g2 = this.ctx.createGain();
      g2.gain.setValueAtTime(0.0001, now);
      g2.gain.linearRampToValueAtTime(isSprint ? 0.105 : 0.07, now + 0.012);
      g2.gain.exponentialRampToValueAtTime(0.0001, now + (isSprint ? 0.16 : 0.14));
      src.connect(bp).connect(g2).connect(dst);
      src.start(now, Math.random() * 0.9, 0.18);

      const drop = this.ctx.createOscillator();
      const g3 = this.ctx.createGain();
      const t3 = now + 0.042;
      drop.type = 'sine';
      drop.frequency.setValueAtTime(1180 * jitter, t3);
      drop.frequency.exponentialRampToValueAtTime(1440 * jitter, t3 + 0.04);
      g3.gain.setValueAtTime(0.0001, t3);
      g3.gain.linearRampToValueAtTime(0.016, t3 + 0.006);
      g3.gain.exponentialRampToValueAtTime(0.0001, t3 + 0.055);
      drop.connect(g3).connect(dst);
      drop.start(t3);
      drop.stop(t3 + 0.06);
      return;
    }

    const osc = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(48 * jitter, now + 0.055);
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(isSprint ? 0.095 : 0.065, now + 0.008);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    osc.connect(g1).connect(dst);
    osc.start(now);
    osc.stop(now + 0.075);

    const src = this._noiseSrc((isSprint ? 1.12 : 0.96) * jitter);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2100 * jitter;
    bp.Q.value = 1.5;
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.linearRampToValueAtTime(isSprint ? 0.09 : 0.055, now + 0.004);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + (isSprint ? 0.048 : 0.055));
    src.connect(bp).connect(g2).connect(dst);
    src.start(now, Math.random() * 0.9, 0.07);
  }

  playJump() {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const dst = this._sfxBus || this.master;

    const osc = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.11);
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(0.075, now + 0.012);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    osc.connect(g1).connect(dst);
    osc.start(now);
    osc.stop(now + 0.14);

    const src = this._noiseSrc(1.0);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(450, now);
    bp.frequency.exponentialRampToValueAtTime(1400, now + 0.12);
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.linearRampToValueAtTime(0.05, now + 0.015);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    src.connect(bp).connect(g2).connect(dst);
    src.start(now, Math.random() * 0.8, 0.15);
  }

  playLand(intensity = 1.0) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this._lastLandAt < 0.12) return;
    this._lastLandAt = now;

    const k = Math.max(0.25, Math.min(1.5, intensity));
    const amp = Math.min(1.2, k);
    const dst = this._sfxBus || this.master;

    const osc = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95 + 25 * k, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.11);
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(0.12 * amp, now + 0.006);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(g1).connect(dst);
    osc.start(now);
    osc.stop(now + 0.15);

    const src = this._noiseSrc(0.95);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 1.0;
    lp.frequency.setValueAtTime(950 + 700 * k, now);
    lp.frequency.exponentialRampToValueAtTime(380, now + 0.10);
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.linearRampToValueAtTime(0.085 * amp, now + 0.005);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    src.connect(lp).connect(g2).connect(dst);
    src.start(now, Math.random() * 0.8, 0.13);
  }

  playCrystalNear() {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this._lastCrystalNearAt < 4.5) return;
    this._lastCrystalNearAt = now;

    const dst = this._sfxBus || this.master;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2800;
    lp.Q.value = 0.7;
    lp.connect(dst);

    const voices = [
      { freq: 880.0, peak: 0.045, atk: 0.035, dur: 0.85 },
      { freq: 1318.51, peak: 0.022, atk: 0.05, dur: 0.70 },
    ];
    for (const v of voices) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = v.freq;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(v.peak, now + v.atk);
      g.gain.exponentialRampToValueAtTime(0.0001, now + v.dur);
      osc.connect(g).connect(lp);
      osc.start(now);
      osc.stop(now + v.dur + 0.02);
    }
  }

  playCrystalOpen() {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const dst = this._sfxBus || this.master;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.8;
    lp.frequency.setValueAtTime(3200, now);
    lp.frequency.exponentialRampToValueAtTime(1400, now + 1.4);
    lp.connect(dst);

    const chord = [
      { type: 'triangle', freq: 440.0, delay: 0.0, atk: 0.025, peak: 0.055, dur: 1.25 },
      { type: 'sine', freq: 659.25, delay: 0.035, atk: 0.03, peak: 0.048, dur: 1.35 },
      { type: 'sine', freq: 880.0, delay: 0.07, atk: 0.035, peak: 0.04, dur: 1.45 },
      { type: 'sine', freq: 987.77, delay: 0.105, atk: 0.04, peak: 0.03, dur: 1.55 },
    ];
    for (const n of chord) {
      const t = now + n.delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = n.type;
      osc.frequency.value = n.freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(n.peak, t + n.atk);
      g.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);
      osc.connect(g).connect(lp);
      osc.start(t);
      osc.stop(t + n.dur + 0.03);
    }

    const src = this._noiseSrc(1.0);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2400;
    bp.Q.value = 3.5;
    const ag = this.ctx.createGain();
    ag.gain.setValueAtTime(0.0001, now);
    ag.gain.linearRampToValueAtTime(0.018, now + 0.08);
    ag.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
    src.connect(bp).connect(ag).connect(dst);
    src.start(now, Math.random() * 0.5, 0.7);
  }

  playTeleport() {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const dst = this._sfxBus || this.master;

    const src = this._noiseSrc(1.0);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.6;
    bp.frequency.setValueAtTime(220, now);
    bp.frequency.exponentialRampToValueAtTime(2400, now + 0.20);
    bp.frequency.exponentialRampToValueAtTime(320, now + 0.52);
    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(0.115, now + 0.12);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.54);
    src.connect(bp).connect(g1).connect(dst);
    src.start(now, Math.random() * 0.6, 0.56);

    const sub = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(165, now);
    sub.frequency.exponentialRampToValueAtTime(55, now + 0.42);
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.linearRampToValueAtTime(0.09, now + 0.04);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    sub.connect(g2).connect(dst);
    sub.start(now);
    sub.stop(now + 0.47);

    const lock = this.ctx.createOscillator();
    const g3 = this.ctx.createGain();
    const t3 = now + 0.18;
    lock.type = 'triangle';
    lock.frequency.setValueAtTime(659.25, t3);
    lock.frequency.exponentialRampToValueAtTime(880.0, t3 + 0.09);
    g3.gain.setValueAtTime(0.0001, t3);
    g3.gain.linearRampToValueAtTime(0.036, t3 + 0.03);
    g3.gain.exponentialRampToValueAtTime(0.0001, t3 + 0.32);
    lock.connect(g3).connect(dst);
    lock.start(t3);
    lock.stop(t3 + 0.34);
  }
}
