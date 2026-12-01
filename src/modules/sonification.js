/**
 * Oriental Pentatonic Generative Data Sonification Engine (Web Audio API)
 * "轨网交响 · 五声律动" — 100% procedural, zero external audio assets.
 *
 * Maps live HSR topology, corridor speed tiers, longitude stereo panning,
 * and hub reachability events into a contemplative Chinese pentatonic (宫商角徵羽)
 * ambient gallery soundscape. Strictly lazy-initialized on explicit user gesture.
 */

const PENTATONIC = [
  261.63, // C4 宫
  293.66, // D4 商
  329.63, // E4 角
  392.0,  // G4 徵
  440.0,  // A4 羽
  523.25, // C5 宫
  587.33, // D5 商
  659.25, // E5 角
  783.99, // G5 徵
  880.0,  // A5 羽
  1046.5, // C6 宫
];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

class RailSonifier {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.droneFilter = null;
    this.droneGain = null;
    this.delayNode = null;
    this.enabled = false;
    this.lastPulseMs = 0;
    this.activeVoices = 0;
    this.listeners = new Set();
  }

  isEnabled() {
    return this.enabled;
  }

  onChange(cb) {
    if (typeof cb === "function") this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  _emit() {
    for (const cb of this.listeners) {
      try {
        cb(this.enabled);
      } catch {}
    }
  }

  _ensureGraph() {
    if (this.ctx) return true;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      const ctx = new AudioCtx();

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.connect(ctx.destination);

      // Subtle hall shimmer delay bus
      const delay = ctx.createDelay(1.0);
      delay.delayTime.setValueAtTime(0.24, ctx.currentTime);
      const fb = ctx.createGain();
      fb.gain.setValueAtTime(0.22, ctx.currentTime);
      const wet = ctx.createGain();
      wet.gain.setValueAtTime(0.18, ctx.currentTime);
      const shimmerFilter = ctx.createBiquadFilter();
      shimmerFilter.type = "lowpass";
      shimmerFilter.frequency.setValueAtTime(2400, ctx.currentTime);

      delay.connect(shimmerFilter);
      shimmerFilter.connect(fb);
      fb.connect(delay);
      shimmerFilter.connect(wet);
      wet.connect(master);

      // Ambient sub-bass rail resonance drone (C2 + G2 harmonic fifth)
      const droneFilter = ctx.createBiquadFilter();
      droneFilter.type = "lowpass";
      droneFilter.frequency.setValueAtTime(220, ctx.currentTime);
      droneFilter.Q.setValueAtTime(1.4, ctx.currentTime);

      const droneGain = ctx.createGain();
      droneGain.gain.setValueAtTime(0.036, ctx.currentTime);
      droneFilter.connect(droneGain);
      droneGain.connect(master);

      const osc1 = ctx.createOscillator();
      osc1.type = "sine";
      osc1.frequency.setValueAtTime(65.41, ctx.currentTime); // C2
      osc1.connect(droneFilter);
      osc1.start();

      const osc2 = ctx.createOscillator();
      osc2.type = "triangle";
      osc2.frequency.setValueAtTime(98.0, ctx.currentTime); // G2
      const osc2Gain = ctx.createGain();
      osc2Gain.gain.setValueAtTime(0.32, ctx.currentTime);
      osc2.connect(osc2Gain);
      osc2Gain.connect(droneFilter);
      osc2.start();

      this.ctx = ctx;
      this.master = master;
      this.droneFilter = droneFilter;
      this.droneGain = droneGain;
      this.delayNode = delay;
      return true;
    } catch {
      return false;
    }
  }

  enable() {
    if (!this._ensureGraph()) return false;
    try {
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now);
      this.master.gain.linearRampToValueAtTime(0.28, now + 0.35);
      this.enabled = true;
      this._emit();
      this.playWheelUnfold();
      return true;
    } catch {
      return false;
    }
  }

  disable() {
    this.enabled = false;
    try {
      if (this.ctx && this.master) {
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setValueAtTime(this.master.gain.value, now);
        this.master.gain.linearRampToValueAtTime(0.0001, now + 0.25);
      }
    } catch {}
    this._emit();
  }

  toggle() {
    if (this.enabled) {
      this.disable();
      return false;
    }
    return this.enable();
  }

  setNetworkState(giantRatioNorm = 0.5, speedNorm = 0.5) {
    if (!this.enabled || !this.ctx || !this.droneFilter) return;
    try {
      const now = this.ctx.currentTime;
      const freq = 180 + clamp(giantRatioNorm, 0, 1) * 190 + clamp(speedNorm, 0, 1) * 50;
      this.droneFilter.frequency.setTargetAtTime(freq, now, 0.25);
    } catch {}
  }

  _playTone(freq, pan = 0, peak = 0.14, decay = 0.95, delaySec = 0) {
    if (!this.enabled || !this.ctx || !this.master) return;
    if (this.activeVoices >= 8) return;
    try {
      const start = this.ctx.currentTime + Math.max(0, delaySec);
      const osc = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      const overGain = this.ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      overtone.type = "sine";
      overtone.frequency.setValueAtTime(freq * 2, start);
      overGain.gain.setValueAtTime(0.18, start);

      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(peak, start + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, start + decay);

      osc.connect(env);
      overtone.connect(overGain);
      overGain.connect(env);

      let outNode = env;
      if (typeof this.ctx.createStereoPanner === "function") {
        const panner = this.ctx.createStereoPanner();
        panner.pan.setValueAtTime(clamp(pan, -0.75, 0.75), start);
        env.connect(panner);
        outNode = panner;
      }

      outNode.connect(this.master);
      if (this.delayNode) outNode.connect(this.delayNode);

      this.activeVoices++;
      osc.onended = () => {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
      };

      osc.start(start);
      overtone.start(start);
      osc.stop(start + decay + 0.05);
      overtone.stop(start + decay + 0.05);
    } catch {}
  }

  playCorridorPulse({ speed = 350, lon = 113.6, intensity = 0.65 } = {}) {
    if (!this.enabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastPulseMs < 75) return;
    this.lastPulseMs = nowMs;

    const baseOffset = speed >= 350 ? 5 : speed >= 250 ? 2 : 0;
    const lonNorm = clamp((lon - 75) / 60, 0, 1);
    const idx = clamp(baseOffset + Math.floor(lonNorm * 5), 0, PENTATONIC.length - 1);
    const pan = (lonNorm - 0.5) * 1.4;
    this._playTone(PENTATONIC[idx], pan, 0.11 * clamp(intensity, 0.3, 1), 0.92);
  }

  playArrivalChime(lon = 113.6, rankIdx = 0) {
    if (!this.enabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastPulseMs < 75) return;
    this.lastPulseMs = nowMs;

    const idx = clamp(2 + (rankIdx % 8), 0, PENTATONIC.length - 1);
    const pan = (clamp((lon - 75) / 60, 0, 1) - 0.5) * 1.3;
    this._playTone(PENTATONIC[idx], pan, 0.12, 0.85);
  }

  playWheelUnfold() {
    if (!this.enabled) return;
    const chord = [0, 2, 3, 5, 7];
    chord.forEach((noteIdx, i) => {
      const pan = -0.45 + i * 0.22;
      this._playTone(PENTATONIC[noteIdx], pan, 0.085, 1.15, i * 0.07);
    });
  }

  playHubLock(c4Count = 8) {
    if (!this.enabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastPulseMs < 75) return;
    this.lastPulseMs = nowMs;

    const idx = clamp(Math.round((c4Count / 15) * 7) + 2, 0, PENTATONIC.length - 1);
    this._playTone(PENTATONIC[idx], 0, 0.12, 0.78);
    if (idx + 2 < PENTATONIC.length) {
      this._playTone(PENTATONIC[idx + 2], 0.18, 0.06, 0.9, 0.05);
    }
  }
}

export const sonifier = new RailSonifier();
