import { ARENA, PALETTE, type ActiveRelicSummary, type RelicContext, type RelicDefinition, type RelicModifiers } from '../engine/types';

export function createDefaultModifiers(): RelicModifiers {
  return {
    playerWidthBonus: 0,
    baseDamageBonus: 0,
    perfectDamageMultiplier: 1,
    energyGainMultiplier: 1,
    shockwaveRadiusBonus: 0,
    shockwaveCostDiscount: 0,
    parryWindowBonusMs: 0,
    wallEnergyBonus: 0,
    rallySpeedBonus: 0,
    maxMultiplierBonus: 0,
  };
}

/**
 * Catalogue de reliques roguelite branchées directement sur l'EventBus typé :
 * démontre concrètement la modularité des hooks demandés.
 */
const RELIC_POOL: ReadonlyArray<RelicDefinition> = [
  {
    id: 'solar-edge',
    name: 'Lame Solaire',
    tag: 'SMASH',
    hookLabel: 'onPerfectHit',
    description: 'Perfect Hit +45% de dégâts et inflige 8 dégâts directs au boss.',
    accent: 'orange',
    apply: (ctx: RelicContext) => {
      ctx.modifiers.perfectDamageMultiplier += 0.45;
      return ctx.events.on(
        'onPerfectHit',
        ({ paddle }) => {
          ctx.dealBonusBossDamage(8, 'LAME +8');
          ctx.spawnFloatingText('SOLAR +8', paddle.x, paddle.y - 34, PALETTE.orange);
        },
        'relics',
      );
    },
  },
  {
    id: 'ricochet-coil',
    name: 'Bobine Ricochet',
    tag: 'RALLYE',
    hookLabel: 'onWallBounce',
    description: '+6 énergie par rebond mural et 1 rebond sur 3 inflige 6 dégâts.',
    accent: 'orange',
    apply: (ctx: RelicContext) => {
      ctx.modifiers.wallEnergyBonus += 6;
      let bounces = 0;
      return ctx.events.on(
        'onWallBounce',
        ({ x, y }) => {
          bounces += 1;
          if (bounces % 3 === 0) {
            ctx.dealBonusBossDamage(6, 'ARC +6');
            ctx.spawnFloatingText('ARC +6', x < ARENA.width * 0.5 ? x + 46 : x - 46, y, PALETTE.orange);
          }
        },
        'relics',
      );
    },
  },
  {
    id: 'cyan-overload',
    name: 'Surcharge Cyan',
    tag: 'PALIER',
    hookLabel: 'onRallyThreshold',
    description: 'À chaque palier de rallye : +28 énergie, +1.0 mult max et 10 dégâts.',
    accent: 'cyan',
    apply: (ctx: RelicContext) => {
      ctx.modifiers.maxMultiplierBonus += 1.0;
      return ctx.events.on(
        'onRallyThreshold',
        ({ threshold }) => {
          ctx.addEnergy(28);
          ctx.dealBonusBossDamage(10, `PALIER ${threshold}`);
          ctx.pulseScreen(0.18, PALETTE.cyan);
        },
        'relics',
      );
    },
  },
  {
    id: 'wide-vector',
    name: 'Vecteur Large',
    tag: 'CONTRÔLE',
    hookLabel: 'onPaddleHit',
    description: 'Raquette +28 px et fenêtre de parade +45 ms. +4 énergie par renvoi.',
    accent: 'white',
    apply: (ctx: RelicContext) => {
      ctx.modifiers.playerWidthBonus += 28;
      ctx.modifiers.parryWindowBonusMs += 45;
      return ctx.events.on(
        'onPaddleHit',
        () => {
          ctx.addEnergy(4);
        },
        'relics',
      );
    },
  },
  {
    id: 'phase-breaker',
    name: 'Brise-Phase',
    tag: 'BOSS',
    hookLabel: 'onEnemyHit',
    description: '+6 dégâts de base et chaque but boss régénère +12 énergie.',
    accent: 'cyan',
    apply: (ctx: RelicContext) => {
      ctx.modifiers.baseDamageBonus += 6;
      return ctx.events.on(
        'onEnemyHit',
        ({ isShieldHit }) => {
          if (!isShieldHit) {
            ctx.addEnergy(12);
          }
        },
        'relics',
      );
    },
  },
  {
    id: 'pulse-core',
    name: 'Cœur Pulsatif',
    tag: 'ONDE',
    hookLabel: 'onPerfectHit',
    description: 'Onde de choc -10 énergie, rayon +65 px. Perfect Hit restaure +1 PV tous les 4.',
    accent: 'orange',
    apply: (ctx: RelicContext) => {
      ctx.modifiers.shockwaveCostDiscount += 10;
      ctx.modifiers.shockwaveRadiusBonus += 65;
      let count = 0;
      return ctx.events.on(
        'onPerfectHit',
        ({ paddle }) => {
          count += 1;
          if (count % 4 === 0) {
            ctx.healPlayer(1);
            ctx.spawnFloatingText('+1 PV', paddle.x, paddle.y - 42, PALETTE.cyan);
          }
        },
        'relics',
      );
    },
  },
];

/**
 * Gère les reliques actives et la sélection entre deux salles.
 */
export class RelicSystem {
  private readonly activeRelics: RelicDefinition[] = [];
  private readonly cleanups: Array<() => void> = [];
  private currentDraft: RelicDefinition[] = [];

  get summaries(): ActiveRelicSummary[] {
    return this.activeRelics.map((r) => ({
      id: r.id,
      name: r.name,
      tag: r.tag,
      accent: r.accent,
    }));
  }

  get draftOptions(): Array<{
    id: string;
    name: string;
    tag: string;
    hookLabel: string;
    description: string;
    accent: 'orange' | 'cyan' | 'white';
  }> {
    return this.currentDraft.map((r) => ({
      id: r.id,
      name: r.name,
      tag: r.tag,
      hookLabel: r.hookLabel,
      description: r.description,
      accent: r.accent,
    }));
  }

  reset(): void {
    for (const fn of this.cleanups) fn();
    this.cleanups.length = 0;
    this.activeRelics.length = 0;
    this.currentDraft = [];
  }

  rollDraft(): void {
    const ownedIds = new Set(this.activeRelics.map((r) => r.id));
    const available = RELIC_POOL.filter((r) => !ownedIds.has(r.id));
    const pool = available.length >= 3 ? [...available] : [...RELIC_POOL];

    // Mélange Fisher-Yates
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      const swap = pool[j];
      if (tmp && swap) {
        pool[i] = swap;
        pool[j] = tmp;
      }
    }

    this.currentDraft = pool.slice(0, 3);
  }

  pickRelic(id: string, ctx: RelicContext): boolean {
    const chosen = this.currentDraft.find((r) => r.id === id);
    if (!chosen) return false;
    const cleanup = chosen.apply(ctx);
    this.cleanups.push(cleanup);
    this.activeRelics.push(chosen);
    this.currentDraft = [];
    return true;
  }
}
