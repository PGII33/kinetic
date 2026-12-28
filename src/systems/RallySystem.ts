import { ARENA, type RelicModifiers } from '../engine/types';
import type { EventBus } from '../engine/EventBus';

/**
 * Gère le système d'énergie de rallye :
 * - Multiplicateur de tension plafonné (max 5.25x)
 * - Jauge d'énergie (0–100) consommée par l'Onde de Choc (coût min 26)
 * - Émission de `onRallyThreshold` à chaque palier franchi
 */
export class RallySystem {
  rallyCount = 0;
  maxRally = 0;
  multiplier = 1.0;
  energy = 42;
  readonly maxEnergy = 100;

  private lastThreshold = 0;
  private skillCooldown = 0;

  get energyRatio(): number {
    return Math.max(0, Math.min(1, this.energy / this.maxEnergy));
  }

  getSkillCost(modifiers: RelicModifiers): number {
    return Math.max(ARENA.minShockwaveCost, ARENA.shockwaveCost - modifiers.shockwaveCostDiscount);
  }

  get skillCooldownRatio(): number {
    if (this.skillCooldown <= 0) return 1;
    return Math.max(0, 1 - this.skillCooldown / (ARENA.shockwaveCooldownMs / 1000));
  }

  canUseSkill(modifiers: RelicModifiers): boolean {
    return this.skillCooldown <= 0 && this.energy >= this.getSkillCost(modifiers);
  }

  resetForRun(): void {
    this.rallyCount = 0;
    this.maxRally = 0;
    this.multiplier = 1.0;
    // Démarre avec assez d'énergie pour tester l'Onde de Choc immédiatement !
    this.energy = 48;
    this.lastThreshold = 0;
    this.skillCooldown = 0;
  }

  resetComboOnPlayerHit(): { previousRally: number; previousMultiplier: number } {
    const previousRally = this.rallyCount;
    const previousMultiplier = this.multiplier;
    this.rallyCount = 0;
    this.multiplier = 1.0;
    this.lastThreshold = 0;
    return { previousRally, previousMultiplier };
  }

  update(dt: number): void {
    if (this.skillCooldown > 0) {
      this.skillCooldown = Math.max(0, this.skillCooldown - dt);
    }
  }

  addEnergy(amount: number): void {
    this.energy = Math.max(0, Math.min(this.maxEnergy, this.energy + amount));
  }

  registerBounce(
    events: EventBus,
    modifiers: RelicModifiers,
    source: 'paddle' | 'perfect' | 'wall' | 'shield' | 'brick' | 'skill',
  ): void {
    this.rallyCount += 1;
    if (this.rallyCount > this.maxRally) {
      this.maxRally = this.rallyCount;
    }

    const baseGain =
      source === 'perfect'
        ? 18
        : source === 'paddle'
          ? 10
          : source === 'brick'
            ? 8
            : source === 'shield'
              ? 6
              : source === 'skill'
                ? 0
                : 4 + Math.min(6, modifiers.wallEnergyBonus);

    const gainMult = Math.min(1.85, modifiers.energyGainMultiplier);
    this.addEnergy(baseGain * gainMult);

    const maxMult = Math.min(ARENA.maxMultiplierCap, 3.5 + modifiers.maxMultiplierBonus);
    const step = Math.floor(this.rallyCount / 3) * 0.25;
    this.multiplier = Math.min(maxMult, Number((1 + step).toFixed(2)));

    const threshold = Math.floor(this.rallyCount / ARENA.rallyThresholdStep) * ARENA.rallyThresholdStep;
    if (threshold >= ARENA.rallyThresholdStep && threshold > this.lastThreshold) {
      this.lastThreshold = threshold;
      events.emit('onRallyThreshold', {
        rallyCount: this.rallyCount,
        threshold,
        multiplier: this.multiplier,
        energy: this.energy,
      });
    }
  }

  consumeSkill(modifiers: RelicModifiers): number {
    const cost = this.getSkillCost(modifiers);
    if (this.energy < cost || this.skillCooldown > 0) return 0;
    this.energy -= cost;
    this.skillCooldown = ARENA.shockwaveCooldownMs / 1000;
    return cost;
  }
}
