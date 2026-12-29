import type { AchievementSnapshot } from '../engine/types';

const ACHIEVEMENTS_STORAGE_KEY = 'kinetic.achievements.v1';

interface AchievementStats {
  roomsCleared: number;
  vaultsOpened: number;
  bossesKilled: number;
  flawlessBosses: number;
  campaignWins: number;
  totalPerfects: number;
  totalBricks: number;
  totalMinions: number;
  bestRally: number;
  bestSector: number;
  totalUpgradesBought: number;
}

interface AchievementDef {
  id: string;
  name: string;
  description: string;
  reward: number;
  target: number;
  getValue: (s: AchievementStats) => number;
}

export const ACHIEVEMENTS: ReadonlyArray<AchievementDef> = [
  {
    id: 'first-room',
    name: 'Première Brèche',
    description: 'Termine ta première salle.',
    reward: 15,
    target: 1,
    getValue: (s) => s.roomsCleared,
  },
  {
    id: 'vault-opener',
    name: 'Chasseur de Coffre',
    description: 'Ouvre un Coffre en détruisant les 3 noyaux ◇.',
    reward: 20,
    target: 1,
    getValue: (s) => s.vaultsOpened,
  },
  {
    id: 'first-boss',
    name: 'Tueur de Boss',
    description: 'Bats ton premier Boss de secteur.',
    reward: 25,
    target: 1,
    getValue: (s) => s.bossesKilled,
  },
  {
    id: 'flawless-boss',
    name: 'Intouchable',
    description: 'Bats un Boss sans perdre de PV dans sa salle.',
    reward: 35,
    target: 1,
    getValue: (s) => s.flawlessBosses,
  },
  {
    id: 'parry-master',
    name: 'Maître du Timing',
    description: 'Réussis 15 Parades Parfaites au total.',
    reward: 20,
    target: 15,
    getValue: (s) => s.totalPerfects,
  },
  {
    id: 'demolition',
    name: 'Démolition',
    description: 'Casse 40 briques au total.',
    reward: 20,
    target: 40,
    getValue: (s) => s.totalBricks,
  },
  {
    id: 'swarm-breaker',
    name: 'Brise-Essaim',
    description: 'Détruis 10 raquettes sbires au total.',
    reward: 25,
    target: 10,
    getValue: (s) => s.totalMinions,
  },
  {
    id: 'hot-rally',
    name: 'Rallye Ardent',
    description: 'Atteins un rallye de 15 rebonds consécutifs.',
    reward: 25,
    target: 15,
    getValue: (s) => s.bestRally,
  },
  {
    id: 'sector-3',
    name: 'Voyageur',
    description: 'Atteins le Secteur 3 (Voûte Émeraude).',
    reward: 40,
    target: 3,
    getValue: (s) => s.bestSector,
  },
  {
    id: 'blacksmith',
    name: 'Forgeron',
    description: 'Achète 5 rangs d’améliorations à la Forge.',
    reward: 30,
    target: 5,
    getValue: (s) => s.totalUpgradesBought,
  },
  {
    id: 'citadel-champion',
    name: 'Champion',
    description: 'Vaincs NEXUS-05 et termine le Secteur 5.',
    reward: 100,
    target: 1,
    getValue: (s) => s.campaignWins,
  },
];

interface PersistedData {
  stats: AchievementStats;
  unlocked: string[];
}

function defaultStats(): AchievementStats {
  return {
    roomsCleared: 0,
    vaultsOpened: 0,
    bossesKilled: 0,
    flawlessBosses: 0,
    campaignWins: 0,
    totalPerfects: 0,
    totalBricks: 0,
    totalMinions: 0,
    bestRally: 0,
    bestSector: 1,
    totalUpgradesBought: 0,
  };
}

/**
 * Succès persistants roguelite : débloquent automatiquement des Éclats ◇
 * et affichent une notification discrète en jeu.
 */
export class AchievementSystem {
  private stats: AchievementStats;
  private unlocked = new Set<string>();

  constructor() {
    const loaded = this.load();
    this.stats = loaded.stats;
    this.unlocked = new Set(loaded.unlocked);
  }

  get unlockedCount(): number {
    return this.unlocked.size;
  }

  getSnapshots(): AchievementSnapshot[] {
    return ACHIEVEMENTS.map((def) => {
      const val = Math.min(def.target, def.getValue(this.stats));
      return {
        id: def.id,
        name: def.name,
        description: def.description,
        reward: def.reward,
        progress: val,
        target: def.target,
        unlocked: this.unlocked.has(def.id),
      };
    });
  }

  increment<K extends keyof AchievementStats>(key: K, delta = 1): Array<{ name: string; reward: number }> {
    this.stats[key] = (this.stats[key] as number) + delta;
    return this.evaluateAndSave();
  }

  recordMax<K extends 'bestRally' | 'bestSector'>(key: K, value: number): Array<{ name: string; reward: number }> {
    if (value <= this.stats[key]) return [];
    this.stats[key] = value;
    return this.evaluateAndSave();
  }

  syncUpgradesCount(totalBought: number): Array<{ name: string; reward: number }> {
    if (totalBought <= this.stats.totalUpgradesBought) return [];
    this.stats.totalUpgradesBought = totalBought;
    return this.evaluateAndSave();
  }

  reset(): void {
    this.stats = defaultStats();
    this.unlocked.clear();
    this.save();
  }

  private evaluateAndSave(): Array<{ name: string; reward: number }> {
    const newlyUnlocked: Array<{ name: string; reward: number }> = [];
    for (const def of ACHIEVEMENTS) {
      if (this.unlocked.has(def.id)) continue;
      if (def.getValue(this.stats) >= def.target) {
        this.unlocked.add(def.id);
        newlyUnlocked.push({ name: def.name, reward: def.reward });
      }
    }
    this.save();
    return newlyUnlocked;
  }

  private load(): PersistedData {
    const fallback: PersistedData = { stats: defaultStats(), unlocked: [] };
    try {
      const raw = localStorage.getItem(ACHIEVEMENTS_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<PersistedData>;
      return {
        stats: { ...defaultStats(), ...(parsed.stats ?? {}) },
        unlocked: Array.isArray(parsed.unlocked) ? parsed.unlocked.filter((x) => typeof x === 'string') : [],
      };
    } catch {
      return fallback;
    }
  }

  private save(): void {
    try {
      const payload: PersistedData = {
        stats: this.stats,
        unlocked: [...this.unlocked],
      };
      localStorage.setItem(ACHIEVEMENTS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage errors
    }
  }
}
