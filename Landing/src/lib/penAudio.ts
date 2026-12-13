// Pure Web Audio procedural pen-scratch & click synthesizer (OFF by default, gesture-gated)

class PenAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = false;
  private userGestured = false;
  private lastStrokeAt = 0;

  isEnabled(): boolean {
    return this.enabled;
  }

  hasUserGesture(): boolean {
    return this.userGestured;
  }

  markUserGesture(): void {
    this.userGestured = true;
  }

  toggle(): boolean {
    this.userGestured = true;
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.ensureContext();
      this.playNibTick();
    }
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playNibTick(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.03);
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  playScratch(): void {
    if (!this.enabled) return;
    const perfNow = performance.now();
    if (perfNow - this.lastStrokeAt < 180) return;
    this.lastStrokeAt = perfNow;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const dur = 0.065;
    const sampleCount = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const env = Math.sin((i / sampleCount) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.25;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 2400;
    filter.Q.value = 2.8;

    const gain = ctx.createGain();
    gain.gain.value = 0.045;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  /** Crisp film-slate clapperboard wooden snap (plays only if SFX is ON and a user gesture occurred). */
  playSlateClack(): void {
    if (!this.enabled || !this.userGestured) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const dur = 0.055;
    const count = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, count, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < count; i++) {
      const env = Math.exp((-i / count) * 9);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1450, now);
    filter.Q.setValueAtTime(2.2, now);

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.04);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    src.connect(filter);
    filter.connect(gain);
    osc.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    osc.start(now);
    osc.stop(now + 0.055);
  }
}

export const penAudio = new PenAudioEngine();
