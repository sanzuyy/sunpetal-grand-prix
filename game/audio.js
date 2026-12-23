// Sunpetal Grand Prix — every sound is synthesized with WebAudio, no audio files.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.musicTimer = null;
    this.step = 0;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, { type = 'sine', vol = 0.2, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, { vol = 0.15, from = 800, to = 200, delay = 0, q = 1 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.Q.value = q;
    filt.frequency.setValueAtTime(from, t0);
    filt.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt).connect(g).connect(this.master);
    src.start(t0);
  }

  // Continuous engine: two detuned saws through a lowpass, pitch follows speed.
  startEngine() {
    if (!this.ctx || this.engineOsc) return;
    const c = this.ctx;
    this.engineOsc = c.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = c.createOscillator();
    this.engineOsc2.type = 'square';
    const filt = c.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 700;
    this.engineGain = c.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filt);
    this.engineOsc2.connect(filt);
    filt.connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();
  }

  setEngine(speed01, throttle) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    const base = 55 + speed01 * 165 + (throttle ? 14 : 0);
    this.engineOsc.frequency.setTargetAtTime(base, t, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(base * 0.5 + 2, t, 0.05);
    this.engineGain.gain.setTargetAtTime(this.muted ? 0 : 0.028 + speed01 * 0.045, t, 0.08);
  }

  stopEngine() {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(0, t, 0.1);
    const o1 = this.engineOsc, o2 = this.engineOsc2;
    setTimeout(() => { try { o1.stop(); o2.stop(); } catch (e) { /* already stopped */ } }, 400);
    this.engineOsc = null;
  }

  countBeep(final) {
    this.tone(final ? 880 : 440, final ? 0.55 : 0.22, { type: 'square', vol: 0.16 });
    if (final) this.tone(1320, 0.55, { type: 'square', vol: 0.08 });
  }

  itemPickup() {
    [660, 880, 1174].forEach((f, i) => this.tone(f, 0.16, { type: 'triangle', vol: 0.2, delay: i * 0.07 }));
  }

  boost() {
    this.noise(0.7, { vol: 0.22, from: 300, to: 2400, q: 2 });
    this.tone(220, 0.6, { type: 'sawtooth', vol: 0.07, slideTo: 660 });
  }

  driftBoost(level) {
    const base = level >= 2 ? 990 : 740;
    this.tone(base, 0.3, { type: 'triangle', vol: 0.2, slideTo: base * 1.6 });
    this.noise(0.35, { vol: 0.12, from: 900, to: 2600, q: 3 });
  }

  slip() {
    this.tone(700, 0.5, { type: 'sine', vol: 0.22, slideTo: 140 });
    this.noise(0.4, { vol: 0.1, from: 1600, to: 300 });
  }

  bonk() {
    this.tone(130, 0.18, { type: 'sine', vol: 0.3, slideTo: 60 });
    this.noise(0.12, { vol: 0.14, from: 500, to: 120 });
  }

  shellLaunch() { this.noise(0.4, { vol: 0.16, from: 500, to: 2000, q: 4 }); }
  shieldUp() { this.tone(520, 0.4, { type: 'sine', vol: 0.16, slideTo: 1040 }); }
  lap() { [784, 988].forEach((f, i) => this.tone(f, 0.2, { type: 'triangle', vol: 0.2, delay: i * 0.1 })); }
  finalLap() { [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.24, { type: 'triangle', vol: 0.2, delay: i * 0.1 })); }

  fanfare() {
    const notes = [523, 659, 784, 1047, 784, 1047, 1319];
    notes.forEach((f, i) => {
      this.tone(f, 0.42, { type: 'triangle', vol: 0.22, delay: i * 0.16 });
      this.tone(f / 2, 0.42, { type: 'sine', vol: 0.12, delay: i * 0.16 });
    });
  }

  // A breezy little marimba loop in C major pentatonic, scheduled step by step.
  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    const melody = [523, 0, 659, 784, 0, 659, 880, 784, 659, 0, 587, 659, 523, 0, 0, 0,
                    440, 0, 523, 659, 0, 587, 659, 784, 880, 0, 784, 659, 587, 0, 0, 0];
    const bass = [131, 0, 0, 0, 175, 0, 0, 0, 147, 0, 0, 0, 196, 0, 0, 0];
    this.musicTimer = setInterval(() => {
      if (this.muted) return;
      const s = this.step % melody.length;
      if (melody[s]) this.tone(melody[s], 0.34, { type: 'triangle', vol: 0.075 });
      const b = bass[this.step % bass.length];
      if (b) this.tone(b, 0.5, { type: 'sine', vol: 0.1 });
      this.step++;
    }, 215);
  }

  stopMusic() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }
}
