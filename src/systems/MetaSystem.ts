import {
  ARENA,
  type MetaState,
  type MetaUpgradeDef,
  type MetaUpgradeId,
  type MetaUpgradeSnapshot,
} from '../engine/types';

const META_STORAGE_KEY = 'kinetic.meta.v2';
const LEGACY_BEST_SCORE_KEY = 'kinetic.bestScore.v1';

/**
 * Améliorations permanentes de la Forge (progression roguelite inter-parties).
 * Départ volontairement exigeant (3 PV), puis le joueur investit ses Éclats (◇)
 * gagnés à chaque run pour renforcer durablement ses capacités.
 */
export const META_UPGRADES: ReadonlyArray<MetaUpgradeDef> = [
  {
    id: 'maxHp',
    name: 'Coque Renforcée',
    shortDesc: 'Ajoute des PV maximum dès le début de chaque run (3 → 5).',
    maxLevel: 2,
    costs: [35, 85],
    accent: 'ally',
    formatBonus: (lvl) => `${ARENA.basePlayerMaxHp + lvl} PV max`,
  },
  {
    id: 'paddleWidth',
    name: 'Châssis Large',
    shortDesc: 'Élargit légèrement la raquette de départ (toujours plafonnée).',
    maxLevel: 3,
    costs: [25, 55, 95],
    accent: 'white',
    formatBonus: (lvl) => `+${lvl * 8} px`,
  },
  {
    id: 'parryWindow',
    name: 'Réflexe Parfait',
    shortDesc: 'Élargit la fenêtre de parade / smash.',
    maxLevel: 3,
    costs: [30, 65, 110],
    accent: 'orange',
    formatBonus: (lvl) => `+${lvl * 12} ms`,
  },
  {
    id: 'energyGain',
    name: 'Réacteur d’Énergie',
    shortDesc: 'Recharge la jauge d’Onde de Choc plus vite.',
    maxLevel: 3,
    costs: [25, 60, 100],
    accent: 'orange',
    formatBonus: (lvl) => `+${lvl * 12}% ÉN.`,
  },
  {
    id: 'startingEnergy',
    name: 'Départ Turbo',
    shortDesc: 'Augmente la réserve d’énergie dès le début de chaque run.',
    maxLevel: 3,
    costs: [20, 50, 90],
    accent: 'orange',
    formatBonus: (lvl) => `${Math.min(100, 48 + lvl * 17)}% départ`,
  },
  {
    id: 'shockwavePower',
    name: 'Onde Étendue',
    shortDesc: 'Augmente le rayon de l’Onde et réduit son coût.',
    maxLevel: 3,
    costs: [30, 70, 115],
    accent: 'cyan',
    formatBonus: (lvl) => `+${lvl * 14} px / -${lvl * 3} ÉN.`,
  },
  {
    id: 'shardGain',
    name: 'Récolte d’Éclats',
    shortDesc: 'Augmente les Éclats gagnés en fin de salle et de run.',
    maxLevel: 3,
    costs: [40, 85, 145],
    accent: 'shard',
    formatBonus: (lvl) => `+${lvl * 20}% ◇`,
  },
];

function createDefaultMetaState(): MetaState {
  let legacyBest = 0;
  try {
    const raw = localStorage.getItem(LEGACY_BEST_SCORE_KEY);
    const parsed = raw ? Number(raw) : 0;
    if (Number.isFinite(parsed) && parsed > 0) legacyBest = Math.floor(parsed);
  } catch {
    // ignore storage errors
  }

  return {
    shards: 0,
    bestScore: legacyBest,
    bestRoom: 0,
    totalRuns: 0,
    totalBosses: 0,
    tutorialDismissed: false,
    muted: false,
    reducedMotion: false,
    upgrades: {
      maxHp: 0,
      paddleWidth: 0,
      parryWindow: 0,
      energyGain: 0,
      startingEnergy: 0,
      shockwavePower: 0,
      shardGain: 0,
    },
  };
}

export class MetaSystem {
  private state: MetaState;

  constructor() {
    this.state = this.load();
  }

  get shards(): number {
    return this.state.shards;
  }

  get bestScore(): number {
    return this.state.bestScore;
  }

  get bestRoom(): number {
    return this.state.bestRoom;
  }

  get totalRuns(): number {
    return this.state.totalRuns;
  }

  get totalBosses(): number {
    return this.state.totalBosses;
  }

  get totalUpgradeLevels(): number {
    return Object.values(this.state.upgrades).reduce((sum, n) => sum + n, 0);
  }

  get tutorialDismissed(): boolean {
    return this.state.tutorialDismissed;
  }

  get muted(): boolean {
    return this.state.muted;
  }

  get reducedMotion(): boolean {
    return this.state.reducedMotion;
  }

  setMuted(muted: boolean): void {
    this.state.muted = muted;
    this.save();
  }

  toggleReducedMotion(): boolean {
    this.state.reducedMotion = !this.state.reducedMotion;
    this.save();
    return this.state.reducedMotion;
  }

  resetAll(): void {
    this.state = createDefaultMetaState();
    this.save();
  }

  get startingMaxHp(): number {
    return Math.min(ARENA.absoluteMaxPlayerHp, ARENA.basePlayerMaxHp + this.state.upgrades.maxHp);
  }

  get paddleWidthBonus(): number {
    return this.state.upgrades.paddleWidth * 8;
  }

  get parryWindowBonusMs(): number {
    return this.state.upgrades.parryWindow * 12;
  }

  get energyGainBonus(): number {
    return this.state.upgrades.energyGain * 0.12;
  }

  get startingEnergy(): number {
    return Math.min(100, 48 + this.state.upgrades.startingEnergy * 17);
  }

  get shockwaveRadiusBonus(): number {
    return this.state.upgrades.shockwavePower * 14;
  }

  get shockwaveCostDiscount(): number {
    return this.state.upgrades.shockwavePower * 3;
  }

  get shardMultiplier(): number {
    return 1 + this.state.upgrades.shardGain * 0.2;
  }

  getUpgradeSnapshots(): MetaUpgradeSnapshot[] {
    return META_UPGRADES.map((def) => {
      const level = this.state.upgrades[def.id] ?? 0;
      const nextCost = level < def.maxLevel ? (def.costs[level] ?? null) : null;
      return {
        id: def.id,
        name: def.name,
        shortDesc: def.shortDesc,
        level,
        maxLevel: def.maxLevel,
        nextCost,
        bonusText: def.formatBonus(level),
        accent: def.accent,
        canAfford: nextCost !== null && this.state.shards >= nextCost,
      };
    });
  }

  purchaseUpgrade(id: MetaUpgradeId): boolean {
    const def = META_UPGRADES.find((u) => u.id === id);
    if (!def) return false;
    const current = this.state.upgrades[id] ?? 0;
    if (current >= def.maxLevel) return false;
    const cost = def.costs[current];
    if (cost === undefined || this.state.shards < cost) return false;

    this.state.shards -= cost;
    this.state.upgrades[id] = current + 1;
    this.save();
    return true;
  }

  calculateRoomClearShards(room: number): number {
    const base = 10 + room * 4;
    return Math.round(base * this.shardMultiplier);
  }

  awardShards(amount: number): number {
    const clean = Math.max(0, Math.round(amount));
    this.state.shards += clean;
    this.save();
    return clean;
  }

  recordRunEnd(params: {
    score: number;
    roomsCleared: number;
    bricksBroken: number;
    minionsBroken: number;
    perfectHits: number;
    runShardsAlreadyAwarded: number;
  }): {
    extraShards: number;
    totalRunShards: number;
    isNewBestScore: boolean;
    isNewBestRoom: boolean;
  } {
    this.state.totalRuns += 1;
    this.state.totalBosses += params.roomsCleared;

    const isNewBestScore = params.score > this.state.bestScore;
    if (isNewBestScore) {
      this.state.bestScore = params.score;
    }
    const isNewBestRoom = params.roomsCleared > this.state.bestRoom;
    if (isNewBestRoom) {
      this.state.bestRoom = params.roomsCleared;
    }

    // Bonus d'effort même si on perd dès la première salle (récompense la progression!)
    const effortBase =
      3 +
      Math.floor(params.bricksBroken * 0.6) +
      params.minionsBroken * 3 +
      Math.floor(params.perfectHits * 0.4);
    const extraShards = Math.round(effortBase * this.shardMultiplier);
    this.state.shards += extraShards;
    this.save();

    return {
      extraShards,
      totalRunShards: params.runShardsAlreadyAwarded + extraShards,
      isNewBestScore,
      isNewBestRoom,
    };
  }

  recordBestScore(score: number): void {
    if (score <= this.state.bestScore) return;
    this.state.bestScore = score;
    this.save();
  }

  dismissTutorial(): void {
    if (this.state.tutorialDismissed) return;
    this.state.tutorialDismissed = true;
    this.save();
  }

  private load(): MetaState {
    const fallback = createDefaultMetaState();
    try {
      const raw = localStorage.getItem(META_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<MetaState>;
      const upgrades = { ...fallback.upgrades };
      if (parsed.upgrades && typeof parsed.upgrades === 'object') {
        for (const def of META_UPGRADES) {
          const val = Number(parsed.upgrades[def.id]);
          if (Number.isFinite(val)) {
            upgrades[def.id] = Math.max(0, Math.min(def.maxLevel, Math.floor(val)));
          }
        }
      }
      return {
        shards: Math.max(0, Math.floor(Number(parsed.shards) || 0)),
        bestScore: Math.max(fallback.bestScore, Math.floor(Number(parsed.bestScore) || 0)),
        bestRoom: Math.max(0, Math.floor(Number(parsed.bestRoom) || 0)),
        totalRuns: Math.max(0, Math.floor(Number(parsed.totalRuns) || 0)),
        totalBosses: Math.max(0, Math.floor(Number(parsed.totalBosses) || 0)),
        tutorialDismissed: Boolean(parsed.tutorialDismissed),
        muted: Boolean(parsed.muted),
        reducedMotion: Boolean(parsed.reducedMotion),
        upgrades,
      };
    } catch {
      return fallback;
    }
  }

  private save(): void {
    try {
      localStorage.setItem(META_STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // ignore storage errors
    }
  }
}
