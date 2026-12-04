class SoundEffects {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private beep(freq: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.08, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playCard() {
    this.beep(420, 0.07, 'triangle', 0.09);
    this.beep(580, 0.06, 'sine', 0.05, 0.03);
  }

  drawCard() {
    this.beep(290, 0.08, 'sine', 0.07);
  }

  unoCall() {
    this.beep(587.33, 0.1, 'triangle', 0.1);
    this.beep(880, 0.18, 'triangle', 0.1, 0.09);
  }

  caughtAlert() {
    this.beep(220, 0.14, 'sawtooth', 0.09);
    this.beep(165, 0.22, 'sawtooth', 0.09, 0.12);
  }

  errorTap() {
    this.beep(180, 0.09, 'square', 0.05);
  }

  turnTimeout() {
    this.beep(330, 0.09, 'triangle', 0.08);
    this.beep(240, 0.14, 'triangle', 0.08, 0.09);
  }

  winFanfare() {
    this.beep(523.25, 0.12, 'triangle', 0.09, 0);
    this.beep(659.25, 0.12, 'triangle', 0.09, 0.1);
    this.beep(783.99, 0.16, 'triangle', 0.1, 0.2);
    this.beep(1046.5, 0.28, 'triangle', 0.1, 0.32);
  }
}

export const soundFx = new SoundEffects();
