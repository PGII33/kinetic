/**
 * Synthétiseur Web Audio procédural minimaliste (zéro asset externe).
 * Produit des retours sonores nets et secs adaptés à la direction artistique cyber-épurée.
 */
export class AudioSynth {
  private ctx: AudioContext | null = null;
  private muted = false;

  get isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  unlock(): void {
    if (!this.ctx && typeof window !== 'undefined' && 'AudioContext' in window) {
      this.ctx = new AudioContext();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  playPaddleHit(multiplier: number): void {
    const pitch = 240 + Math.min(240, (multiplier - 1) * 75);
    this.tone('triangle', pitch, pitch * 1.32, 0.08, 0.14);
  }

  playPerfectHit(): void {
    // Double attaque franche + sub-punch pour souligner le micro-freeze
    this.tone('sawtooth', 190, 92, 0.16, 0.15);
    this.tone('triangle', 520, 980, 0.13, 0.16);
    this.tone('sine', 1040, 1480, 0.18, 0.1);
  }

  playWallBounce(): void {
    this.tone('sine', 420, 310, 0.045, 0.06);
  }

  playShieldHit(): void {
    this.tone('square', 680, 440, 0.065, 0.065);
  }

  playBossHit(heavy: boolean): void {
    this.tone('sawtooth', heavy ? 160 : 210, 65, heavy ? 0.24 : 0.16, heavy ? 0.18 : 0.13);
    this.tone('triangle', heavy ? 420 : 340, 140, 0.15, 0.12);
  }

  playShockwave(): void {
    this.tone('sine', 120, 520, 0.22, 0.16);
    this.tone('triangle', 260, 72, 0.26, 0.13);
  }

  playRallyThreshold(level: number): void {
    const base = 440 + Math.min(320, level * 55);
    this.tone('triangle', base, base * 1.25, 0.11, 0.09);
    setTimeout(() => {
      this.tone('sine', base * 1.5, base * 1.5, 0.16, 0.075);
    }, 55);
  }

  playPlayerHit(): void {
    this.tone('sawtooth', 180, 52, 0.28, 0.16);
  }

  playRoomClear(): void {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, i) => {
      setTimeout(() => {
        this.tone('triangle', freq, freq * 1.02, 0.18, 0.11);
      }, i * 65);
    });
  }

  playParryWhiff(): void {
    this.tone('sine', 280, 180, 0.06, 0.05);
  }

  private tone(
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }
}
