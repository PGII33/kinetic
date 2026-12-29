import type { BiomeId } from './types';

/**
 * Synthétiseur Web Audio procédural avec identité harmonique subtile par biome.
 */
const BIOME_BASE_FREQ: Readonly<Record<BiomeId, number>> = {
  nexus: 240,
  foundry: 196,
  bio: 278,
  observatory: 312,
  citadel: 220,
};

export class AudioSynth {
  private ctx: AudioContext | null = null;
  private muted = false;
  private biome: BiomeId = 'nexus';

  get isMuted(): boolean {
    return this.muted;
  }

  setMuted(value: boolean): void {
    this.muted = value;
  }

  setBiome(biome: BiomeId): void {
    this.biome = biome;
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
    const base = BIOME_BASE_FREQ[this.biome] ?? 240;
    const pitch = base + Math.min(220, (multiplier - 1) * 70);
    this.tone('triangle', pitch, pitch * 1.32, 0.075, 0.13);
  }

  playPerfectHit(): void {
    this.tone('sawtooth', 190, 90, 0.16, 0.14);
    this.tone('triangle', 520, 980, 0.13, 0.16);
    this.tone('sine', 1040, 1480, 0.18, 0.1);
  }

  playWallBounce(): void {
    const base = BIOME_BASE_FREQ[this.biome] ?? 240;
    this.tone('sine', base * 1.65, base * 1.25, 0.04, 0.055);
  }

  playShieldHit(): void {
    this.tone('square', 660, 420, 0.06, 0.06);
  }

  playBumperHit(): void {
    this.tone('triangle', 680, 1180, 0.08, 0.12);
    this.tone('sine', 960, 440, 0.1, 0.07);
  }

  playBoostGate(): void {
    this.tone('sawtooth', 260, 920, 0.16, 0.1);
    this.tone('sine', 520, 1240, 0.18, 0.08);
  }

  playShardPickup(): void {
    this.tone('sine', 880, 1320, 0.09, 0.1);
    setTimeout(() => {
      this.tone('triangle', 1320, 1760, 0.12, 0.08);
    }, 45);
  }

  playBrickHit(destroyed: boolean, explosive: boolean): void {
    if (explosive && destroyed) {
      this.tone('sawtooth', 220, 58, 0.28, 0.17);
      this.tone('triangle', 480, 140, 0.2, 0.14);
      return;
    }
    if (destroyed) {
      const base = BIOME_BASE_FREQ[this.biome] ?? 240;
      this.tone('triangle', base * 2.2, base * 3.5, 0.09, 0.12);
      this.tone('sine', base * 3.2, base * 4.7, 0.09, 0.07);
    } else {
      this.tone('square', 460, 300, 0.055, 0.065);
    }
  }

  playMinionHit(destroyed: boolean): void {
    if (destroyed) {
      this.tone('sawtooth', 320, 85, 0.22, 0.15);
      this.tone('triangle', 660, 990, 0.14, 0.11);
    } else {
      this.tone('square', 520, 380, 0.07, 0.08);
    }
  }

  playBossSpawnBall(): void {
    this.tone('sawtooth', 340, 180, 0.18, 0.1);
    this.tone('sine', 760, 420, 0.15, 0.08);
  }

  playBossKO(): void {
    this.tone('sawtooth', 160, 44, 0.48, 0.2);
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((freq, i) => {
      setTimeout(() => {
        this.tone('triangle', freq, freq * 1.03, 0.26, 0.12);
      }, i * 55);
    });
  }

  playAchievement(): void {
    const notes = [587.33, 880, 1174.66];
    notes.forEach((f, i) => {
      setTimeout(() => this.tone('sine', f, f * 1.02, 0.18, 0.1), i * 70);
    });
  }

  playShockwave(): void {
    this.tone('sine', 120, 540, 0.22, 0.16);
    this.tone('triangle', 280, 68, 0.28, 0.14);
  }

  playRallyThreshold(level: number): void {
    const base = 440 + Math.min(300, level * 52);
    this.tone('triangle', base, base * 1.25, 0.11, 0.085);
    setTimeout(() => {
      this.tone('sine', base * 1.5, base * 1.5, 0.16, 0.07);
    }, 55);
  }

  playPlayerHit(): void {
    this.tone('sawtooth', 180, 50, 0.3, 0.17);
  }

  playParryWhiff(): void {
    this.tone('sine', 280, 180, 0.055, 0.045);
  }

  playUpgradeBuy(): void {
    this.tone('triangle', 523.25, 659.25, 0.09, 0.1);
    setTimeout(() => this.tone('sine', 783.99, 1046.5, 0.14, 0.1), 65);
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
