import type { EventBus } from '../core/EventBus';

export class AudioManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private masterGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;

  constructor(bus: EventBus) {
    const savedMute = localStorage.getItem('lm_muted');
    this.muted = savedMute === 'true';

    bus.on('audio:sfx', ({ name, volume = 1 }) => {
      this.playSfx(name, volume);
    });
  }

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    localStorage.setItem('lm_muted', String(muted));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.45, this.ctx.currentTime, 0.03);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  startBackgroundGroove(): void {
    if (this.musicTimer !== null) return;
    // Playful pizzicato kitchen groove
    const notes = [261.63, 329.63, 392.0, 329.63, 293.66, 349.23, 440.0, 392.0];
    this.musicTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
      const freq = notes[this.musicStep % notes.length];
      this.musicStep++;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.045, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.25);
    }, 340);
  }

  stopBackgroundGroove(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  playSfx(
    name:
      | 'pickup'
      | 'drop'
      | 'throw'
      | 'sizzle'
      | 'ding'
      | 'switch'
      | 'clatter'
      | 'coop'
      | 'victory'
      | 'error'
      | 'step',
    volume = 1,
  ): void {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const out = this.masterGain;

    const tone = (
      type: OscillatorType,
      f1: number,
      f2: number,
      dur: number,
      amp: number,
      delay = 0,
    ) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f1, now + delay);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, f2), now + delay + dur);
      g.gain.setValueAtTime(0.001, now + delay);
      g.gain.linearRampToValueAtTime(amp * volume, now + delay + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
      osc.connect(g);
      g.connect(out);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.02);
    };

    const noise = (dur: number, filterFreq: number, amp: number) => {
      if (!this.ctx) return;
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(amp * volume, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(out);
      src.start(now);
    };

    switch (name) {
      case 'pickup':
        tone('sine', 340, 620, 0.11, 0.25);
        break;
      case 'drop':
        tone('triangle', 260, 140, 0.12, 0.22);
        break;
      case 'throw':
        tone('sine', 420, 190, 0.16, 0.22);
        noise(0.11, 1200, 0.14);
        break;
      case 'sizzle':
        noise(0.24, 3400, 0.14);
        break;
      case 'ding':
        tone('sine', 1174.66, 1174.66, 0.35, 0.28);
        tone('triangle', 1760, 1760, 0.28, 0.14, 0.02);
        break;
      case 'switch':
        tone('square', 480, 720, 0.07, 0.14);
        break;
      case 'clatter':
        tone('triangle', 180, 95, 0.09, 0.18);
        noise(0.08, 1600, 0.12);
        break;
      case 'coop':
        tone('triangle', 440, 587.33, 0.14, 0.22);
        tone('triangle', 587.33, 880, 0.18, 0.22, 0.08);
        break;
      case 'victory':
        tone('triangle', 523.25, 523.25, 0.18, 0.26, 0.0);
        tone('triangle', 659.25, 659.25, 0.18, 0.26, 0.12);
        tone('triangle', 783.99, 783.99, 0.18, 0.26, 0.24);
        tone('triangle', 1046.5, 1046.5, 0.45, 0.3, 0.36);
        break;
      case 'error':
        tone('sawtooth', 190, 140, 0.16, 0.16);
        break;
      case 'step':
        noise(0.035, 650, 0.045);
        break;
    }
  }

  dispose(): void {
    this.stopBackgroundGroove();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
