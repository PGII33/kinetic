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
  brickZoneTopY: 122,
  enemyPaddleY: 232,
  minionRowY: 288,
  playerPaddleY: 740,
  ballRadius: 10,
  baseBallSpeed: 520,
  maxBallSpeed: 1180,
  // Raquette joueur (cap dur pour empêcher de bloquer tout le terrain)
  basePlayerPaddleWidth: 102,
  maxPlayerPaddleWidth: 168,
  // Parade / Smash (timing exigeant mais gratifiant)
  parryWindowMs: 130,
  maxParryWindowMs: 205,
  parryCooldownMs: 620,
  perfectHitstopMs: 56,
  koHitstopMs: 115,
  // Onde de choc (identité distincte : multi-balles, perce-mur, étourdissement)
  shockwaveCost: 42,
  minShockwaveCost: 26,
  shockwaveCooldownMs: 680,
  shockwaveMaxRadius: 195,
  maxShockwaveRadius: 255,
  shockwaveDuration: 0.34,
  // Vies joueur (départ exigeant à 3, extensible jusqu'à 5 via méta-progression)
  basePlayerMaxHp: 3,
  absoluteMaxPlayerHp: 5,
  // Multi-balles & paliers
  maxAllyBalls: 3,
  maxTotalBalls: 5,
  rallyThresholdStep: 5,
  maxMultiplierCap: 5.25,
  maxRelicHudSlots: 6,
  roomsPerSector: 4,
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
  ally: '#34d399',
  shard: '#facc15',
  violet: '#a78bfa',
} as const;

export type GamePhase =
  | 'title'
  | 'shop'
  | 'guide'
  | 'playing'
  | 'paused'
  | 'relic-draft'
  | 'altar'
  | 'victory'
  | 'gameover';

export type BallKind = 'main' | 'ally' | 'hostile';

export type RoomKind = 'duel' | 'breach' | 'swarm' | 'vault' | 'elite' | 'altar' | 'boss';

export type BiomeId = 'nexus' | 'foundry' | 'bio' | 'observatory' | 'citadel';

export type BossArchetype =
  | 'guardian'
  | 'sentinel'
  | 'fortress'
  | 'swarm'
  | 'multiball'
  | 'sovereign';

export type BrickKind = 'normal' | 'armored' | 'explosive' | 'core';

export interface BrickState {
  id: number;
  x: number; // coin gauche
  y: number; // coin haut
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  kind: BrickKind;
  hitFlash: number;
}

export interface MinionState {
  id: number;
  x: number; // centre X
  y: number; // centre Y
  width: number;
  height: number;
  vx: number;
  speed: number;
  minX: number;
  maxX: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  stunTimer: number;
  patrolPhase: number;
}

export interface BumperState {
  id: number;
  x: number;
  y: number;
  radius: number;
  hitFlash: number;
  pulseOffset: number;
}

export interface BoostGateState {
  id: number;
  x: number; // centre X
  y: number; // centre Y
  width: number;
  height: number;
  vx: number;
  minX: number;
  maxX: number;
  flash: number;
}

export interface WindZoneState {
  id: number;
  y: number; // haut de la bande
  height: number;
  forceX: number; // accélération horizontale (px/s²)
  flipTimer: number;
  flipInterval: number; // 0 = constant
}

export interface ShardTargetState {
  id: number;
  x: number;
  y: number;
  radius: number;
  alive: boolean;
  value: number;
  phase: number;
}

export interface HazardBlueprint {
  bumperLayout: 'none' | 'sides' | 'triangle' | 'twin-mid' | 'pinball';
  hasBoostGate: boolean;
  windForce: number; // 0 = pas de vent
  windFlipInterval: number;
  shardTargetCount: number;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface RoomConfig {
  room: number;
  sector: number;
  stepInSector: number; // 1..4
  roomKind: RoomKind;
  roomKindLabel: string;
  biomeId: BiomeId;
  biomeLabel: string;
  tier: number;
  archetype: BossArchetype;
  bossName: string;
  bossSubtitle: string;
  bossMechanicHint: string;
  hasMainPaddle: boolean;
  enemyPaddleWidth: number;
  enemySpeed: number;
  enemyReaction: number;
  enemySpinPower: number;
  enemyErrorMargin: number;
  baseBallSpeed: number;
  brickPattern: 'none' | 'row' | 'fortress' | 'pyramid' | 'checker' | 'arch' | 'vault';
  brickRows: number;
  brickCols: number;
  armoredChance: number;
  explosiveCount: number;
  minionCount: number;
  minionRows: number; // 1 ou 2 rangées
  minionHp: number;
  minionWidth: number;
  multiBallInterval: number; // 0 = désactivé
  maxHostileBalls: number;
  hazards: HazardBlueprint;
  shardBonus: number;
  mechanicTag: string;
}

export interface RelicModifiers {
  playerWidthBonus: number;
  perfectBrickDamageBonus: number;
  shockwavePierceBonus: number;
  energyGainMultiplier: number;
  shockwaveRadiusBonus: number;
  shockwaveCostDiscount: number;
  shockwaveStunBonus: number;
  parryWindowBonusMs: number;
  wallEnergyBonus: number;
  rallySpeedBonus: number;
  maxMultiplierBonus: number;
  minionBonusDamage: number;
  allyBallOnPerfectChance: number;
  allyBallsPerTrigger: number;
  healEveryRooms: number;
  explosiveDamageBonus: number;
  fluxShardBonus: boolean;
  spawnAllyOnObjectiveBreak: boolean;
}

export interface RelicDefinition {
  id: string;
  name: string;
  shortCode: string;
  tag: string;
  description: string;
  accent: 'orange' | 'cyan' | 'white' | 'ally';
  maxStacks: number;
  apply: (ctx: RelicContext, stack: number) => () => void;
}

export interface RelicContext {
  events: import('./EventBus').EventBus;
  modifiers: RelicModifiers;
  healPlayer: (amount: number) => void;
  addEnergy: (amount: number) => void;
  awardShards: (amount: number, x: number, y: number) => void;
  spawnAllyBall: (x: number, y: number) => boolean;
  damageNearestBrick: (amount: number, label: string) => boolean;
  pulseScreen: (strength: number, color: string) => void;
  spawnFloatingText: (text: string, x: number, y: number, color: string) => void;
}

export interface ActiveRelicSummary {
  id: string;
  name: string;
  shortCode: string;
  tag: string;
  description: string;
  accent: 'orange' | 'cyan' | 'white' | 'ally';
  stacks: number;
  maxStacks: number;
}

export interface DraftOption {
  id: string;
  name: string;
  shortCode: string;
  tag: string;
  description: string;
  accent: 'orange' | 'cyan' | 'white' | 'ally';
  currentStacks: number;
  maxStacks: number;
  isRepair?: boolean;
}

export interface MetaUpgradeDef {
  id: MetaUpgradeId;
  name: string;
  shortDesc: string;
  maxLevel: number;
  costs: readonly number[];
  accent: 'orange' | 'cyan' | 'white' | 'ally' | 'shard';
  formatBonus: (level: number) => string;
}

export type MetaUpgradeId =
  | 'maxHp'
  | 'paddleWidth'
  | 'parryWindow'
  | 'energyGain'
  | 'startingEnergy'
  | 'shockwavePower'
  | 'shardGain';

export interface MetaState {
  shards: number;
  bestScore: number;
  bestRoom: number;
  totalRuns: number;
  totalBosses: number;
  tutorialDismissed: boolean;
  muted: boolean;
  reducedMotion: boolean;
  upgrades: Record<MetaUpgradeId, number>;
}

export interface MetaUpgradeSnapshot {
  id: MetaUpgradeId;
  name: string;
  shortDesc: string;
  level: number;
  maxLevel: number;
  nextCost: number | null;
  bonusText: string;
  accent: 'orange' | 'cyan' | 'white' | 'ally' | 'shard';
  canAfford: boolean;
}

export interface RunRewardSummary {
  roomsCleared: number;
  bricksBroken: number;
  minionsBroken: number;
  perfectHits: number;
  shardsEarned: number;
  isNewBestScore: boolean;
  isNewBestRoom: boolean;
}

export interface AltarOption {
  id: 'heal' | 'blood-pact' | 'surge';
  tag: string;
  title: string;
  description: string;
  accent: 'ally' | 'danger' | 'shard' | 'orange';
  disabled?: boolean;
}

export interface AchievementSnapshot {
  id: string;
  name: string;
  description: string;
  reward: number;
  progress: number;
  target: number;
  unlocked: boolean;
}

export interface NextRoomPreview {
  room: number;
  sector: number;
  roomKind: RoomKind;
  roomKindLabel: string;
  biomeLabel: string;
  name: string;
  mechanicTag: string;
}

export interface HudSnapshot {
  phase: GamePhase;
  room: number;
  sector: number;
  stepInSector: number;
  roomsPerSector: number;
  roomKind: RoomKind;
  roomKindLabel: string;
  biomeId: BiomeId;
  biomeLabel: string;
  mechanicTag: string;
  activeWindDir: -1 | 0 | 1;
  sectorNodeKinds: RoomKind[];
  bossName: string;
  bossSubtitle: string;
  bossMechanicHint: string;
  bossArchetype: BossArchetype;
  bossBricksAlive: number;
  bossBricksTotal: number;
  bossMinionsAlive: number;
  bossCoresAlive: number;
  bossMultiBallCharge: number;
  bossStunned: boolean;
  activeBalls: number;
  playerHp: number;
  playerMaxHp: number;
  score: number;
  bestScore: number;
  shards: number;
  runShardsEarned: number;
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
  bricksBroken: number;
  minionsBroken: number;
  relics: ActiveRelicSummary[];
  draftOptions: DraftOption[];
  altarOptions: AltarOption[];
  nextRoomPreview: NextRoomPreview | null;
  nextRoomChoices: NextRoomPreview[];
  selectedNextRoomKind: RoomKind | null;
  metaUpgrades: MetaUpgradeSnapshot[];
  achievements: AchievementSnapshot[];
  achievementsUnlockedCount: number;
  achievementToast: string | null;
  lastRunReward: RunRewardSummary | null;
  muted: boolean;
  koBannerText: string | null;
  returnPhaseFromGuide: 'title' | 'paused';
  bestRoom: number;
  totalRuns: number;
  totalBosses: number;
  victoryBonusShards: number;
  reducedMotion: boolean;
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
