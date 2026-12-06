/**
 * Oriental Pentatonic Generative Data Sonification Engine (Web Audio API)
 * "脉动·轨纪 · 东方五声物理拨弦与空间声景" — 100% procedural, zero external audio assets.
 *
 * Upgrades:
 * - Soft DynamicsCompressor master stage (zero clipping during rapid multi-chord gestures)
 * - Procedurally synthesized stereo hall ConvolverNode impulse response (2.2s dark-gallery reverb)
 * - Guzheng / Bianzhong plucked harmonic timbre (fundamental + octave + fifth shimmer + silk transient)
 * - Chapter-aware pentatonic modal evolution (Gong 宫 / Shang 商 / Zhi 徵 / Yu 羽)
 * - Seamless tab-visibility fade-out / resume via lifecycle visibility guard
 */

import { isPageHidden, onPageVisibilityChange } from "../utils/lifecycle.js?v=20261206b";

// Pentatonic modal scales (Hz across C4–C6)
const MODES = {
  gong: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5], // C 宫 (warm heroic)
  shang: [293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66], // D 商 (crystalline metallic)
  zhi: [196.0, 220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99], // G 徵 (bright rising)
  yu: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0], // A 羽 (contemplative plateau)
};

const CHAPTER_MOOD = {
  hero: { mode: "gong", droneRoot: 65.41, droneFifth: 98.0, filterHz: 210 },
  manifesto: { mode: "gong", droneRoot: 65.41, droneFifth: 98.0, filterHz: 230 },
  train: { mode: "shang", droneRoot: 73.42, droneFifth: 110.0, filterHz: 290 },
  evolution: { mode: "zhi", droneRoot: 65.41, droneFifth: 98.0, filterHz: 260 },
  zhongyuan: { mode: "gong", droneRoot: 65.41, droneFifth: 98.0, filterHz: 245 },
  livingCircle: { mode: "zhi", droneRoot: 73.42, droneFifth: 110.0, filterHz: 270 },
  frontiers: { mode: "yu", droneRoot: 55.0, droneFifth: 82.41, filterHz: 185 },
  engineering: { mode: "shang", droneRoot: 73.42, droneFifth: 110.0, filterHz: 255 },
  cadence: { mode: "zhi", droneRoot: 65.41, droneFifth: 98.0, filterHz: 275 },
  reachability: { mode: "gong", droneRoot: 65.41, droneFifth: 98.0, filterHz: 310 },
  analytics: { mode: "yu", droneRoot: 55.0, droneFifth: 82.41, filterHz: 205 },
  ledger: { mode: "yu", droneRoot: 55.0, droneFifth: 82.41, filterHz: 195 },
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function createHallImpulse(ctx, seconds = 2.2, decay = 2.8) {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decay) * (1 - Math.exp(-i / (rate * 0.014)));
      const white = Math.random() * 2 - 1;
      // Soft dark-hall low-pass smoothing
      lp = lp * 0.78 + white * 0.22;
      data[i] = lp * env * 0.55;
    }
  }
  return impulse;
}

function createPluckNoiseBuffer(ctx) {
  const len = Math.floor(ctx.sampleRate * 0.028);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const env = Math.exp(-(i / len) * 6.5);
    data[i] = (Math.random() * 2 - 1) * env;
  }
  return buf;
}

class RailSonifier {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.compressor = null;
    this.droneFilter = null;
    this.droneGain = null;
    this.osc1 = null;
    this.osc2 = null;
    this.reverbNode = null;
    this.delayNode = null;
    this.pluckNoiseBuf = null;
    this.enabled = false;
    this.modeKey = "gong";
    this.lastPulseMs = 0;
    this.activeVoices = 0;
    this.listeners = new Set();

    onPageVisibilityChange((hidden) => {
      if (!this.enabled || !this.ctx || !this.master) return;
      try {
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now);
        this.master.gain.linearRampToValueAtTime(hidden ? 0.0001 : 0.30, now + 0.25);
      } catch {}
    });

    if (typeof window !== "undefined") {
      window.addEventListener("crh:section-change", (e) => {
        const id = e?.detail?.sectionId;
        if (id) this.setChapterMood(id);
      });
    }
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

  _scale() {
    return MODES[this.modeKey] || MODES.gong;
  }

  _ensureGraph() {
    if (this.ctx) return true;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      const ctx = new AudioCtx();

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-16, ctx.currentTime);
      compressor.knee.setValueAtTime(18, ctx.currentTime);
      compressor.ratio.setValueAtTime(4, ctx.currentTime);
      compressor.attack.setValueAtTime(0.008, ctx.currentTime);
      compressor.release.setValueAtTime(0.22, ctx.currentTime);
      compressor.connect(ctx.destination);

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.connect(compressor);

      // Stereo algorithmic gallery hall reverb (ConvolverNode)
      let reverb = null;
      try {
        reverb = ctx.createConvolver();
        reverb.buffer = createHallImpulse(ctx, 2.2, 2.8);
        const revGain = ctx.createGain();
        revGain.gain.setValueAtTime(0.32, ctx.currentTime);
        reverb.connect(revGain);
        revGain.connect(master);
      } catch {
        reverb = null;
      }

      // Rhythmic silk-rail stereo shimmer delay
      const delay = ctx.createDelay(1.0);
      delay.delayTime.setValueAtTime(0.26, ctx.currentTime);
      const fb = ctx.createGain();
      fb.gain.setValueAtTime(0.20, ctx.currentTime);
      const wet = ctx.createGain();
      wet.gain.setValueAtTime(0.14, ctx.currentTime);
      const shimmerFilter = ctx.createBiquadFilter();
      shimmerFilter.type = "lowpass";
      shimmerFilter.frequency.setValueAtTime(2200, ctx.currentTime);

      delay.connect(shimmerFilter);
      shimmerFilter.connect(fb);
      fb.connect(delay);
      shimmerFilter.connect(wet);
      wet.connect(master);

      // Warm evolving harmonic fifth drone with subtle LFO breath
      const droneFilter = ctx.createBiquadFilter();
      droneFilter.type = "lowpass";
      droneFilter.frequency.setValueAtTime(215, ctx.currentTime);
      droneFilter.Q.setValueAtTime(1.5, ctx.currentTime);

      const droneGain = ctx.createGain();
      droneGain.gain.setValueAtTime(0.038, ctx.currentTime);
      droneFilter.connect(droneGain);
      droneGain.connect(master);

      const osc1 = ctx.createOscillator();
      osc1.type = "sine";
      osc1.frequency.setValueAtTime(65.41, ctx.currentTime);
      osc1.connect(droneFilter);
      osc1.start();

      const osc2 = ctx.createOscillator();
      osc2.type = "triangle";
      osc2.frequency.setValueAtTime(98.0, ctx.currentTime);
      const osc2Gain = ctx.createGain();
      osc2Gain.gain.setValueAtTime(0.28, ctx.currentTime);
      osc2.connect(osc2Gain);
      osc2Gain.connect(droneFilter);
      osc2.start();

      // Slow breath LFO modulating drone filter cutoff
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(0.11, ctx.currentTime);
      lfoGain.gain.setValueAtTime(28, ctx.currentTime);
      lfo.connect(lfoGain);
      lfoGain.connect(droneFilter.frequency);
      lfo.start();

      this.ctx = ctx;
      this.compressor = compressor;
      this.master = master;
      this.droneFilter = droneFilter;
      this.droneGain = droneGain;
      this.osc1 = osc1;
      this.osc2 = osc2;
      this.reverbNode = reverb;
      this.delayNode = delay;
      this.pluckNoiseBuf = createPluckNoiseBuffer(ctx);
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
      this.master.gain.linearRampToValueAtTime(isPageHidden() ? 0.0001 : 0.30, now + 0.35);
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

  setChapterMood(sectionId) {
    const mood = CHAPTER_MOOD[sectionId];
    if (!mood) return;
    this.modeKey = mood.mode;
    if (!this.enabled || !this.ctx || !this.osc1 || !this.osc2 || !this.droneFilter) return;
    try {
      const now = this.ctx.currentTime;
      this.osc1.frequency.setTargetAtTime(mood.droneRoot, now, 0.85);
      this.osc2.frequency.setTargetAtTime(mood.droneFifth, now, 0.85);
      this.droneFilter.frequency.setTargetAtTime(mood.filterHz, now, 0.6);
    } catch {}
  }

  setNetworkState(giantRatioNorm = 0.5, speedNorm = 0.5) {
    if (!this.enabled || !this.ctx || !this.droneFilter) return;
    try {
      const now = this.ctx.currentTime;
      const freq = 175 + clamp(giantRatioNorm, 0, 1) * 205 + clamp(speedNorm, 0, 1) * 60;
      this.droneFilter.frequency.setTargetAtTime(freq, now, 0.28);
    } catch {}
  }

  _playPluckedBell(freq, pan = 0, peak = 0.14, decay = 1.15, delaySec = 0, bright = 1.0) {
    if (!this.enabled || !this.ctx || !this.master || isPageHidden()) return;
    if (this.activeVoices >= 10) return;
    try {
      const start = this.ctx.currentTime + Math.max(0, delaySec);

      // Plucked string / Bianzhong body filter sweep (warm silk decay)
      const bodyFilter = this.ctx.createBiquadFilter();
      bodyFilter.type = "lowpass";
      bodyFilter.frequency.setValueAtTime(Math.min(5400, freq * (4.6 * bright)), start);
      bodyFilter.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 1.45), start + decay * 0.72);
      bodyFilter.Q.setValueAtTime(1.1, start);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(peak, start + 0.009);
      env.gain.exponentialRampToValueAtTime(0.0001, start + decay);

      // Fundamental + subtle octave + glassy 3rd harmonic bell partial
      const osc1 = this.ctx.createOscillator();
      osc1.type = "triangle";
      osc1.frequency.setValueAtTime(freq, start);

      const osc2 = this.ctx.createOscillator();
      osc2.type = "sine";
      osc2.frequency.setValueAtTime(freq * 2.002, start); // slight natural bronze shimmer
      const g2 = this.ctx.createGain();
      g2.gain.setValueAtTime(0.24, start);
      g2.gain.exponentialRampToValueAtTime(0.01, start + decay * 0.55);

      const osc3 = this.ctx.createOscillator();
      osc3.type = "sine";
      osc3.frequency.setValueAtTime(freq * 2.996, start);
      const g3 = this.ctx.createGain();
      g3.gain.setValueAtTime(0.08 * bright, start);
      g3.gain.exponentialRampToValueAtTime(0.001, start + decay * 0.32);

      osc1.connect(bodyFilter);
      osc2.connect(g2);
      g2.connect(bodyFilter);
      osc3.connect(g3);
      g3.connect(bodyFilter);

      // Silk-pluck attack transient (bandpass-filtered micro noise burst)
      let noiseSrc = null;
      if (this.pluckNoiseBuf) {
        noiseSrc = this.ctx.createBufferSource();
        noiseSrc.buffer = this.pluckNoiseBuf;
        const nFilter = this.ctx.createBiquadFilter();
        nFilter.type = "bandpass";
        nFilter.frequency.setValueAtTime(Math.min(4800, freq * 3.0), start);
        nFilter.Q.setValueAtTime(2.6, start);
        const nGain = this.ctx.createGain();
        nGain.gain.setValueAtTime(peak * 0.38 * bright, start);
        noiseSrc.connect(nFilter);
        nFilter.connect(nGain);
        nGain.connect(bodyFilter);
      }

      bodyFilter.connect(env);

      let outNode = env;
      if (typeof this.ctx.createStereoPanner === "function") {
        const panner = this.ctx.createStereoPanner();
        panner.pan.setValueAtTime(clamp(pan, -0.78, 0.78), start);
        env.connect(panner);
        outNode = panner;
      }

      outNode.connect(this.master);
      if (this.reverbNode) outNode.connect(this.reverbNode);
      if (this.delayNode) outNode.connect(this.delayNode);

      this.activeVoices++;
      osc1.onended = () => {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
      };

      const stopAt = start + decay + 0.06;
      osc1.start(start);
      osc2.start(start);
      osc3.start(start);
      if (noiseSrc) noiseSrc.start(start);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      osc3.stop(stopAt);
    } catch {}
  }

  playCorridorPulse({ speed = 350, lon = 113.6, intensity = 0.65 } = {}) {
    if (!this.enabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastPulseMs < 82) return;
    this.lastPulseMs = nowMs;

    const scale = this._scale();
    const baseOffset = speed >= 350 ? 5 : speed >= 250 ? 2 : 0;
    const lonNorm = clamp((lon - 75) / 60, 0, 1);
    const idx = clamp(baseOffset + Math.floor(lonNorm * 5), 0, scale.length - 1);
    const pan = (lonNorm - 0.5) * 1.45;
    const bright = speed >= 350 ? 1.15 : 0.85;
    this._playPluckedBell(scale[idx], pan, 0.11 * clamp(intensity, 0.3, 1), 1.12, 0, bright);
  }

  playArrivalChime(lon = 113.6, rankIdx = 0) {
    if (!this.enabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastPulseMs < 82) return;
    this.lastPulseMs = nowMs;

    const scale = this._scale();
    const idx = clamp(2 + (rankIdx % 8), 0, scale.length - 1);
    const pan = (clamp((lon - 75) / 60, 0, 1) - 0.5) * 1.35;
    this._playPluckedBell(scale[idx], pan, 0.115, 1.05, 0, 1.05);
  }

  playWheelUnfold() {
    if (!this.enabled) return;
    const scale = this._scale();
    const chord = [0, 2, 3, 5, 7];
    chord.forEach((noteIdx, i) => {
      const pan = -0.48 + i * 0.24;
      this._playPluckedBell(scale[noteIdx], pan, 0.088, 1.45, i * 0.068, 1.1);
    });
  }

  playHubLock(c4Count = 8) {
    if (!this.enabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastPulseMs < 80) return;
    this.lastPulseMs = nowMs;

    const scale = this._scale();
    const idx = clamp(Math.round((c4Count / 15) * 7) + 2, 0, scale.length - 1);
    this._playPluckedBell(scale[idx], -0.1, 0.115, 1.05, 0, 1.0);
    if (idx + 2 < scale.length) {
      this._playPluckedBell(scale[idx + 2], 0.22, 0.065, 1.2, 0.055, 1.15);
    }
  }

  playGestureCue(type = "swipe") {
    if (!this.enabled) return;
    const scale = this._scale();
    if (type === "swipe") {
      this._playPluckedBell(scale[4], -0.25, 0.08, 0.65, 0, 1.0);
      this._playPluckedBell(scale[6], 0.25, 0.08, 0.78, 0.05, 1.1);
    } else if (type === "pinch") {
      this._playPluckedBell(scale[7], 0, 0.095, 0.72, 0, 1.2);
    } else if (type === "lock") {
      this._playPluckedBell(scale[2], 0, 0.09, 0.9, 0, 0.75);
    }
  }
}

export const sonifier = new RailSonifier();
