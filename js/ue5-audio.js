/**
 * Procedural Web Audio API UE5 Ambient Drone & Tactical Slate UI Synth
 */
export class SoundEngine {
  constructor() {
    this.enabled = false;
    this.ctx = null;
    this.master = null;
    this.droneNodes = null;
  }

  _ensureContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0;
    this.master.connect(this.ctx.destination);
  }

  toggle() {
    this._ensureContext();
    if (!this.ctx) return false;
    this.enabled = !this.enabled;
    const now = this.ctx.currentTime;
    if (this.enabled) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      if (!this.droneNodes) this._startDrone();
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(0.28, now, 0.35);
      this.playSelect();
    } else {
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(0.0, now, 0.25);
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

  playTick() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.032);
    g.gain.setValueAtTime(0.07, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  playSelect() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.065);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.09);
  }
}
