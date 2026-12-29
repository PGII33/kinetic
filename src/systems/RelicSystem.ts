import {
  ARENA,
  PALETTE,
  type ActiveRelicSummary,
  type DraftOption,
  type RelicContext,
  type RelicDefinition,
  type RelicModifiers,
} from '../engine/types';

export const REPAIR_DRAFT_ID = '__repair__';

export function createDefaultModifiers(meta?: {
  paddleWidthBonus: number;
  parryWindowBonusMs: number;
  energyGainBonus: number;
  shockwaveRadiusBonus: number;
  shockwaveCostDiscount: number;
}): RelicModifiers {
  return {
    playerWidthBonus: meta?.paddleWidthBonus ?? 0,
    perfectBrickDamageBonus: 0,
    shockwavePierceBonus: 0,
    energyGainMultiplier: 1 + (meta?.energyGainBonus ?? 0),
    shockwaveRadiusBonus: meta?.shockwaveRadiusBonus ?? 0,
    shockwaveCostDiscount: meta?.shockwaveCostDiscount ?? 0,
    shockwaveStunBonus: 0,
    parryWindowBonusMs: meta?.parryWindowBonusMs ?? 0,
    wallEnergyBonus: 0,
    rallySpeedBonus: 0,
    maxMultiplierBonus: 0,
    minionBonusDamage: 0,
    allyBallOnPerfectChance: 0,
    allyBallsPerTrigger: 0,
    healEveryRooms: 0,
    explosiveDamageBonus: 0,
    fluxShardBonus: false,
    spawnAllyOnObjectiveBreak: false,
  };
}

/**
 * Reliques roguelite équilibrées :
 * - Aucun stacking infini (maxStacks 1 ou 2)
 * - Aucune régénération absurde tous les 4 parfaits
 * - Libellés 100% compréhensibles pour un joueur (zéro jargon technique)
 */
const RELIC_POOL: ReadonlyArray<RelicDefinition> = [
  {
    id: 'double-echo',
    name: 'Double Écho',
    shortCode: '2×',
    tag: 'MULTI-BALLE',
    description:
      'Chaque Onde de Choc ou 3e Parade Parfaite libère une balle alliée verte (sans perte de PV).',
    accent: 'ally',
    maxStacks: 2,
    apply: (ctx: RelicContext, stack: number) => {
      ctx.modifiers.allyBallsPerTrigger = Math.min(2, stack);
      let perfectCounter = 0;
      const u1 = ctx.events.on(
        'onSkillUsed',
        ({ x, y }) => {
          ctx.spawnAllyBall(x, y - 22);
        },
        'relics',
      );
      const u2 = ctx.events.on(
        'onPerfectHit',
        ({ paddle }) => {
          perfectCounter += 1;
          const every = stack >= 2 ? 2 : 3;
          if (perfectCounter % every === 0) {
            if (ctx.spawnAllyBall(paddle.x, paddle.top - 22)) {
              ctx.spawnFloatingText('+1 BALLE', paddle.x, paddle.y - 38, PALETTE.ally);
            }
          }
        },
        'relics',
      );
      return () => {
        u1();
        u2();
      };
    },
  },
  {
    id: 'brick-breaker',
    name: 'Lame Perce-Mur',
    shortCode: 'PM',
    tag: 'BRIQUES',
    description:
      'Tes Parades Parfaites infligent +1 dégât aux briques et percent la première brique détruite.',
    accent: 'orange',
    maxStacks: 2,
    apply: (ctx: RelicContext) => {
      ctx.modifiers.perfectBrickDamageBonus = Math.min(2, ctx.modifiers.perfectBrickDamageBonus + 1);
      return () => {};
    },
  },
  {
    id: 'seismic-wave',
    name: 'Onde Sismique',
    shortCode: 'OS',
    tag: 'ONDE',
    description:
      'Onde de Choc : +28 px de rayon, -6 ÉN. de coût et étourdit le boss +0.45 s plus longtemps.',
    accent: 'orange',
    maxStacks: 2,
    apply: (ctx: RelicContext) => {
      ctx.modifiers.shockwaveRadiusBonus = Math.min(
        ARENA.maxShockwaveRadius - ARENA.shockwaveMaxRadius,
        ctx.modifiers.shockwaveRadiusBonus + 28,
      );
      ctx.modifiers.shockwaveCostDiscount = Math.min(16, ctx.modifiers.shockwaveCostDiscount + 6);
      ctx.modifiers.shockwaveStunBonus = Math.min(1.0, ctx.modifiers.shockwaveStunBonus + 0.45);
      ctx.modifiers.shockwavePierceBonus = Math.min(1, ctx.modifiers.shockwavePierceBonus + 1);
      return () => {};
    },
  },
  {
    id: 'minion-hunter',
    name: 'Chasse-Sbires',
    shortCode: 'CS',
    tag: 'SBIRES',
    description:
      '+1 dégât contre les raquettes sbires. Détruire un sbire rend +22 Énergie.',
    accent: 'cyan',
    maxStacks: 1,
    apply: (ctx: RelicContext) => {
      ctx.modifiers.minionBonusDamage = 1;
      return ctx.events.on(
        'onMinionHit',
        ({ destroyed, x, y }) => {
          if (destroyed) {
            ctx.addEnergy(22);
            ctx.spawnFloatingText('+22 ÉN.', x, y - 16, PALETTE.cyan);
          }
        },
        'relics',
      );
    },
  },
  {
    id: 'ricochet-coil',
    name: 'Bobine Ricochet',
    shortCode: 'BR',
    tag: 'RALLYE',
    description:
      '+4 Énergie par rebond mural. Tous les 4 rebonds, fissure une brique du boss (1 dégât).',
    accent: 'orange',
    maxStacks: 2,
    apply: (ctx: RelicContext, stack: number) => {
      ctx.modifiers.wallEnergyBonus = Math.min(6, ctx.modifiers.wallEnergyBonus + 3);
      let bounces = 0;
      const threshold = stack >= 2 ? 3 : 4;
      return ctx.events.on(
        'onWallBounce',
        () => {
          bounces += 1;
          if (bounces % threshold === 0) {
            ctx.damageNearestBrick(1, 'ARC');
          }
        },
        'relics',
      );
    },
  },
  {
    id: 'wide-vector',
    name: 'Vecteur Stable',
    shortCode: 'VS',
    tag: 'CONTRÔLE',
    description:
      'Raquette +18 px (plafonnée à 168 px) et fenêtre de parade +20 ms.',
    accent: 'white',
    maxStacks: 2,
    apply: (ctx: RelicContext) => {
      ctx.modifiers.playerWidthBonus = Math.min(
        ARENA.maxPlayerPaddleWidth - ARENA.basePlayerPaddleWidth,
        ctx.modifiers.playerWidthBonus + 18,
      );
      ctx.modifiers.parryWindowBonusMs = Math.min(
        ARENA.maxParryWindowMs - ARENA.parryWindowMs,
        ctx.modifiers.parryWindowBonusMs + 20,
      );
      return () => {};
    },
  },
  {
    id: 'cyan-overload',
    name: 'Surcharge',
    shortCode: 'SC',
    tag: 'ÉNERGIE',
    description:
      'À chaque palier de 5 rebonds : +18 Énergie et +0.75 au multiplicateur de score max.',
    accent: 'cyan',
    maxStacks: 1,
    apply: (ctx: RelicContext) => {
      ctx.modifiers.maxMultiplierBonus = Math.min(1.75, ctx.modifiers.maxMultiplierBonus + 0.75);
      return ctx.events.on(
        'onRallyThreshold',
        () => {
          ctx.addEnergy(18);
          ctx.pulseScreen(0.14, PALETTE.cyan);
        },
        'relics',
      );
    },
  },
  {
    id: 'suture-module',
    name: 'Module Suture',
    shortCode: 'SU',
    tag: 'SURVIE',
    description:
      'Répare automatiquement +1 PV toutes les 2 salles franchies (sans dépasser tes PV max).',
    accent: 'ally',
    maxStacks: 1,
    apply: (ctx: RelicContext) => {
      ctx.modifiers.healEveryRooms = 2;
      let cleared = 0;
      return ctx.events.on(
        'onRoomClear',
        () => {
          cleared += 1;
          if (cleared % 2 === 0) {
            ctx.healPlayer(1);
          }
        },
        'relics',
      );
    },
  },
  {
    id: 'flux-magnet',
    name: 'Aimant à Flux',
    shortCode: 'AF',
    tag: 'ARÈNE',
    description:
      'Bumpers & Porte Turbo : +10 Énergie et +1 ◇ Éclat bonus (max 4 par salle).',
    accent: 'cyan',
    maxStacks: 1,
    apply: (ctx: RelicContext) => {
      ctx.modifiers.fluxShardBonus = true;
      let roomShards = 0;
      const grant = (x: number, y: number): void => {
        ctx.addEnergy(10);
        if (roomShards < 4) {
          roomShards += 1;
          ctx.awardShards(1, x, y);
        }
      };
      const u1 = ctx.events.on('onBumperHit', ({ x, y }) => grant(x, y), 'relics');
      const u2 = ctx.events.on('onBoostGate', ({ x, y }) => grant(x, y), 'relics');
      const u3 = ctx.events.on('onRoomClear', () => {
        roomShards = 0;
      }, 'relics');
      return () => {
        u1();
        u2();
        u3();
      };
    },
  },
  {
    id: 'deflagration',
    name: 'Déflagration',
    shortCode: 'DF',
    tag: 'EXPLOSION',
    description:
      'Les briques explosives ✦ déclenchent un rayon élargi et infligent +1 dégât aux briques blindées voisines.',
    accent: 'orange',
    maxStacks: 1,
    apply: (ctx: RelicContext) => {
      ctx.modifiers.explosiveDamageBonus = 1;
      return () => {};
    },
  },
  {
    id: 'solar-echo',
    name: 'Écho Solaire',
    shortCode: 'ES',
    tag: 'OBJECTIF',
    description:
      'Détruire un Sbire ou un Noyau ◇ libère une balle alliée verte (max 3 actives).',
    accent: 'ally',
    maxStacks: 1,
    apply: (ctx: RelicContext) => {
      ctx.modifiers.spawnAllyOnObjectiveBreak = true;
      const u1 = ctx.events.on(
        'onMinionHit',
        ({ destroyed, x, y }) => {
          if (destroyed && ctx.spawnAllyBall(x, y + 18)) {
            ctx.spawnFloatingText('+1 BALLE', x, y - 10, PALETTE.ally);
          }
        },
        'relics',
      );
      const u2 = ctx.events.on(
        'onBrickHit',
        ({ isCore, destroyed, x, y }) => {
          if (isCore && destroyed && ctx.spawnAllyBall(x, y + 24)) {
            ctx.spawnFloatingText('+1 BALLE', x, y - 10, PALETTE.ally);
          }
        },
        'relics',
      );
      return () => {
        u1();
        u2();
      };
    },
  },
];

/**
 * Gère les reliques actives avec cumul plafonné (`maxStacks`) et draft entre salles.
 */
export class RelicSystem {
  private readonly ownedStacks = new Map<string, number>();
  private readonly cleanups = new Map<string, () => void>();
  private currentDraft: DraftOption[] = [];

  get totalStacksCount(): number {
    let total = 0;
    for (const v of this.ownedStacks.values()) total += v;
    return total;
  }

  get summaries(): ActiveRelicSummary[] {
    const list: ActiveRelicSummary[] = [];
    for (const def of RELIC_POOL) {
      const stacks = this.ownedStacks.get(def.id) ?? 0;
      if (stacks <= 0) continue;
      list.push({
        id: def.id,
        name: def.name,
        shortCode: def.shortCode,
        tag: def.tag,
        description: def.description,
        accent: def.accent,
        stacks,
        maxStacks: def.maxStacks,
      });
    }
    return list;
  }

  get draftOptions(): DraftOption[] {
    return this.currentDraft;
  }

  reset(): void {
    for (const fn of this.cleanups.values()) fn();
    this.cleanups.clear();
    this.ownedStacks.clear();
    this.currentDraft = [];
  }

  rollDraft(playerDamaged: boolean): void {
    const available = RELIC_POOL.filter((def) => {
      const current = this.ownedStacks.get(def.id) ?? 0;
      return current < def.maxStacks;
    });

    // Mélange Fisher-Yates
    const pool = [...available];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      const swap = pool[j];
      if (tmp && swap) {
        pool[i] = swap;
        pool[j] = tmp;
      }
    }

    const pickedCount = playerDamaged ? 2 : 3;
    const options: DraftOption[] = pool.slice(0, pickedCount).map((def) => ({
      id: def.id,
      name: def.name,
      shortCode: def.shortCode,
      tag: def.tag,
      description: def.description,
      accent: def.accent,
      currentStacks: this.ownedStacks.get(def.id) ?? 0,
      maxStacks: def.maxStacks,
    }));

    // Offre un choix tactique clair quand le joueur est blessé : Réparer +1 PV au lieu d'un bonus
    if (playerDamaged) {
      options.push({
        id: REPAIR_DRAFT_ID,
        name: 'Réparation',
        shortCode: '+PV',
        tag: 'SOIN',
        description: 'Restaure immédiatement +1 PV perdu avant la prochaine salle.',
        accent: 'ally',
        currentStacks: 0,
        maxStacks: 1,
        isRepair: true,
      });
    }

    // Cas très rare où toutes les reliques sont au maximum : offre une recharge complète
    if (options.length === 0) {
      options.push({
        id: REPAIR_DRAFT_ID,
        name: 'Réparation & Charge',
        shortCode: 'MAX',
        tag: 'BONUS',
        description: 'Toutes les reliques sont au max ! +1 PV et Énergie à 100%.',
        accent: 'ally',
        currentStacks: 0,
        maxStacks: 1,
        isRepair: true,
      });
    }

    this.currentDraft = options;
  }

  pickRelic(id: string, ctx: RelicContext): boolean {
    const option = this.currentDraft.find((o) => o.id === id);
    if (!option) return false;

    if (id === REPAIR_DRAFT_ID) {
      ctx.healPlayer(1);
      ctx.addEnergy(50);
      this.currentDraft = [];
      return true;
    }

    const def = RELIC_POOL.find((r) => r.id === id);
    if (!def) return false;
    const prevStack = this.ownedStacks.get(def.id) ?? 0;
    if (prevStack >= def.maxStacks) return false;
    const nextStack = prevStack + 1;

    // Remplace proprement le listener précédent pour éviter les doublons de stacks
    const oldCleanup = this.cleanups.get(def.id);
    if (oldCleanup) oldCleanup();

    const newCleanup = def.apply(ctx, nextStack);
    this.cleanups.set(def.id, newCleanup);
    this.ownedStacks.set(def.id, nextStack);
    this.currentDraft = [];
    return true;
  }
}
