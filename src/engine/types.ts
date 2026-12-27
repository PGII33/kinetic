/**
 * Constantes globales, palette cyber-épurée et types partagés du moteur Kinetic.
 * L'arène logique est fixée en format portrait 9:16 (540×960) pour un rendu identique
 * sur desktop et smartphone Android, mise à l'échelle selon le devicePixelRatio.
 */

export const ARENA = {
  width: 540,
  height: 960,
  wallX: 16,
  goalTopY: 112,
  goalBottomY: 798,
  enemyPaddleY: 186,
  playerPaddleY: 740,
  ballRadius: 10,
  baseBallSpeed: 540,
  maxBallSpeed: 1220,
  parryWindowMs: 150,
  parryCooldownMs: 420,
  perfectHitstopMs: 52,
  shockwaveCost: 40,
  shockwaveCooldownMs: 550,
  shockwaveMaxRadius: 185,
  shockwaveDuration: 0.32,
  playerMaxHp: 5,
  rallyThresholdStep: 5,
} as const;

export const PALETTE = {
  bg: '#0d0f14',
  bgRaised: '#131720',
  grid: 'rgba(148, 163, 184, 0.055)',
  gridMajor: 'rgba(148, 163, 184, 0.11)',
  white: '#f8fafc',
  whiteSoft: 'rgba(248, 250, 252, 0.55)',
  cyan: '#22d3ee',
  cyanSoft: 'rgba(34, 211, 238, 0.25)',
  orange: '#f97316',
  orangeSoft: 'rgba(249, 115, 22, 0.28)',
  danger: '#fb7185',
} as const;

export type GamePhase = 'title' | 'playing' | 'paused' | 'relic-draft' | 'gameover';

export interface Vec2 {
  x: number;
  y: number;
}

export interface RoomConfig {
  room: number;
  bossName: string;
  bossSubtitle: string;
  bossMaxHp: number;
  enemyPaddleWidth: number;
  enemySpeed: number;
  enemyReaction: number;
  enemySpinPower: number;
  enemyErrorMargin: number;
  baseBallSpeed: number;
}

export interface RelicModifiers {
  playerWidthBonus: number;
  baseDamageBonus: number;
  perfectDamageMultiplier: number;
  energyGainMultiplier: number;
  shockwaveRadiusBonus: number;
  shockwaveCostDiscount: number;
  parryWindowBonusMs: number;
  wallEnergyBonus: number;
  rallySpeedBonus: number;
  maxMultiplierBonus: number;
}

export interface RelicDefinition {
  id: string;
  name: string;
  tag: string;
  hookLabel: string;
  description: string;
  accent: 'orange' | 'cyan' | 'white';
  apply: (ctx: RelicContext) => () => void;
}

export interface RelicContext {
  events: import('./EventBus').EventBus;
  modifiers: RelicModifiers;
  healPlayer: (amount: number) => void;
  addEnergy: (amount: number) => void;
  dealBonusBossDamage: (amount: number, label: string) => void;
  pulseScreen: (strength: number, color: string) => void;
  spawnFloatingText: (text: string, x: number, y: number, color: string) => void;
}

export interface ActiveRelicSummary {
  id: string;
  name: string;
  tag: string;
  accent: 'orange' | 'cyan' | 'white';
}

export interface HudSnapshot {
  phase: GamePhase;
  room: number;
  bossName: string;
  bossSubtitle: string;
  bossHp: number;
  bossMaxHp: number;
  playerHp: number;
  playerMaxHp: number;
  score: number;
  bestScore: number;
  rallyCount: number;
  maxRally: number;
  multiplier: number;
  energy: number;
  maxEnergy: number;
  shockwaveCost: number;
  parryReadyRatio: number;
  parryActive: boolean;
  skillReady: boolean;
  skillCooldownRatio: number;
  perfectCount: number;
  relics: ActiveRelicSummary[];
  draftOptions: Array<{
    id: string;
    name: string;
    tag: string;
    hookLabel: string;
    description: string;
    accent: 'orange' | 'cyan' | 'white';
  }>;
  muted: boolean;
}

export interface FloatingCallout {
  text: string;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}
