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

  private lastEventAt: Record<string, number> = {};

  private canTrigger(tag: string, minGapMs = 110): boolean {
    if (!this.enabled || !this.userGestured) return false;
    const now = performance.now();
    if (now - (this.lastEventAt[tag] ?? 0) < minGapMs) return false;
    this.lastEventAt[tag] = now;
    return true;
  }

  /** Soft brushed cotton-paper fold / sheet lift rustle. */
  playPaperRustle(intensity = 1): void {
    if (!this.canTrigger("rustle", 140)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const dur = 0.14;
    const count = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, count, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < count; i++) {
      const env = Math.sin((i / count) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const hp = ctx.createBiquadFilter();
    hp.type = "bandpass";
    hp.frequency.setValueAtTime(1750, now);
    hp.frequency.exponentialRampToValueAtTime(980, now + dur);
    hp.Q.setValueAtTime(1.4, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.06 * Math.min(1.5, Math.max(0.3, intensity)), now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + dur);

    src.connect(hp);
    hp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  /** Crisp metallic/cardboard tack click when a block is pinned or tagged. */
  playPushpinSnap(): void {
    if (!this.canTrigger("pin", 95)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1920, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.025);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  /** Clean wooden arm lift + crisp black-ink tick chime on VERIFY pass. */
  playGatePassTick(): void {
    if (!this.canTrigger("gate_pass", 180)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.06);
    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.0002, now + 0.085);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  /** Heavy rubber REJECTED stamp thump + barrier arm slam. */
  playGateRejectSlam(): void {
    if (!this.canTrigger("gate_fail", 220)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Low stamp thump
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(420, now);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.13);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.135);
  }

  /** Light paper-slip flutter arc for shutil.copy2() restoration. */
  playCopyWhoosh(): void {
    if (!this.canTrigger("copy_arc", 160)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const dur = 0.16;
    const count = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, count, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < count; i++) {
      const u = i / count;
      const env = Math.sin(u * Math.PI) * (0.7 + 0.3 * Math.sin(u * Math.PI * 6));
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(900, now);
    bp.frequency.exponentialRampToValueAtTime(2200, now + dur);
    bp.Q.setValueAtTime(1.8, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + dur);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }
}

export const penAudio = new PenAudioEngine();
