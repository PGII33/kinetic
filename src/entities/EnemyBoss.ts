import {
  ARENA,
  PALETTE,
  type BiomeId,
  type BossArchetype,
  type BrickKind,
  type BrickState,
  type HazardBlueprint,
  type MinionState,
  type NextRoomPreview,
  type RoomConfig,
  type RoomKind,
} from '../engine/types';
import { BIOME_THEMES } from '../engine/BiomeRenderer';
import type { Ball } from './Ball';

const SECTOR_BIOME_ORDER: ReadonlyArray<BiomeId> = [
  'nexus',
  'foundry',
  'bio',
  'observatory',
  'citadel',
];

const ROOM_KIND_LABELS: Readonly<Record<RoomKind, string>> = {
  duel: 'DUEL',
  breach: 'BRÈCHE',
  swarm: 'ESSAIM',
  vault: 'COFFRE',
  elite: 'ÉLITE',
  altar: 'AUTEL',
  boss: 'BOSS',
};

interface BossBlueprint {
  archetype: BossArchetype;
  name: string;
  subtitle: string;
  mechanicHint: string;
  paddleWidth: number;
  speed: number;
  reaction: number;
  spinPower: number;
  errorMargin: number;
  brickPattern: RoomConfig['brickPattern'];
  brickRows: number;
  brickCols: number;
  armoredChance: number;
  explosiveCount: number;
  minionCount: number;
  minionRows: number;
  minionHp: number;
  minionWidth: number;
  multiBallInterval: number;
  maxHostileBalls: number;
  hazards: HazardBlueprint;
  mechanicTag: string;
}

const BOSS_BLUEPRINTS: ReadonlyArray<BossBlueprint> = [
  {
    archetype: 'sentinel',
    name: 'AEGIS-01',
    subtitle: 'Sentinelle du Nexus',
    mechanicHint: 'Casse le mur → Ligne cyan = K.O. ! Porte Turbo au centre.',
    paddleWidth: 112,
    speed: 258,
    reaction: 0.56,
    spinPower: 0.52,
    errorMargin: 32,
    brickPattern: 'fortress',
    brickRows: 2,
    brickCols: 6,
    armoredChance: 0.35,
    explosiveCount: 2,
    minionCount: 0,
    minionRows: 1,
    minionHp: 0,
    minionWidth: 0,
    multiBallInterval: 0,
    maxHostileBalls: 0,
    hazards: { bumperLayout: 'sides', hasBoostGate: true, windForce: 0, windFlipInterval: 0, shardTargetCount: 0 },
    mechanicTag: 'BUMPERS + TURBO',
  },
  {
    archetype: 'fortress',
    name: 'REMPART-02',
    subtitle: 'Titan Blindé',
    mechanicHint: 'Raquette géante, mur blindé et flux latéral qui inverse.',
    paddleWidth: 178,
    speed: 205,
    reaction: 0.5,
    spinPower: 0.68,
    errorMargin: 26,
    brickPattern: 'fortress',
    brickRows: 2,
    brickCols: 7,
    armoredChance: 0.62,
    explosiveCount: 2,
    minionCount: 0,
    minionRows: 1,
    minionHp: 0,
    minionWidth: 0,
    multiBallInterval: 0,
    maxHostileBalls: 0,
    hazards: { bumperLayout: 'none', hasBoostGate: true, windForce: 210, windFlipInterval: 6, shardTargetCount: 0 },
    mechanicTag: 'FLUX + BLINDAGE',
  },
  {
    archetype: 'swarm',
    name: 'HYDRA-03',
    subtitle: 'Reine de l’Essaim',
    mechanicHint: '2 sbires mobiles à PV + bumpers triangle pour courber tes tirs.',
    paddleWidth: 118,
    speed: 270,
    reaction: 0.6,
    spinPower: 0.72,
    errorMargin: 26,
    brickPattern: 'arch',
    brickRows: 2,
    brickCols: 7,
    armoredChance: 0.45,
    explosiveCount: 2,
    minionCount: 2,
    minionRows: 1,
    minionHp: 2,
    minionWidth: 68,
    multiBallInterval: 0,
    maxHostileBalls: 0,
    hazards: { bumperLayout: 'triangle', hasBoostGate: false, windForce: 0, windFlipInterval: 0, shardTargetCount: 0 },
    mechanicTag: 'SBIRES + BUMPERS',
  },
  {
    archetype: 'multiball',
    name: 'GEMINI-04',
    subtitle: 'Oracle Multi-Balles',
    mechanicHint: 'Tire des balles roses hostiles. Utilise l’Onde pour tout renvoyer !',
    paddleWidth: 122,
    speed: 295,
    reaction: 0.66,
    spinPower: 0.88,
    errorMargin: 22,
    brickPattern: 'checker',
    brickRows: 2,
    brickCols: 6,
    armoredChance: 0.5,
    explosiveCount: 2,
    minionCount: 0,
    minionRows: 1,
    minionHp: 0,
    minionWidth: 0,
    multiBallInterval: 6.8,
    maxHostileBalls: 2,
    hazards: { bumperLayout: 'sides', hasBoostGate: false, windForce: 170, windFlipInterval: 5, shardTargetCount: 0 },
    mechanicTag: 'MULTI-BALLES',
  },
  {
    archetype: 'sovereign',
    name: 'NEXUS-05',
    subtitle: 'Souverain de la Citadelle',
    mechanicHint: 'Grande raquette, sbires, flux instable et salves multi-balles.',
    paddleWidth: 158,
    speed: 300,
    reaction: 0.72,
    spinPower: 0.95,
    errorMargin: 18,
    brickPattern: 'fortress',
    brickRows: 2,
    brickCols: 7,
    armoredChance: 0.65,
    explosiveCount: 2,
    minionCount: 2,
    minionRows: 1,
    minionHp: 3,
    minionWidth: 68,
    multiBallInterval: 7.4,
    maxHostileBalls: 2,
    hazards: { bumperLayout: 'twin-mid', hasBoostGate: true, windForce: 190, windFlipInterval: 5, shardTargetCount: 0 },
    mechanicTag: 'SOUVERAIN',
  },
];

export function getSectorBiome(sector: number): BiomeId {
  return SECTOR_BIOME_ORDER[(sector - 1) % SECTOR_BIOME_ORDER.length] ?? 'nexus';
}

export function getSectorNodeKinds(
  sector: number,
  customMidKind?: RoomKind | null,
  customStep3Kind?: RoomKind | null,
): RoomKind[] {
  const variety: RoomKind[] = ['breach', 'swarm', 'vault'];
  const defaultMid = variety[(sector - 1) % variety.length] ?? 'breach';
  const midKind =
    customMidKind && variety.includes(customMidKind) ? customMidKind : defaultMid;
  const step3: RoomKind = customStep3Kind === 'altar' ? 'altar' : 'elite';
  return ['duel', midKind, step3, 'boss'];
}

export function getNextRoomPreview(nextRoom: number, kindOverride?: RoomKind | null): NextRoomPreview {
  const cfg = createRoomConfig(nextRoom, kindOverride);
  return {
    room: cfg.room,
    sector: cfg.sector,
    roomKind: cfg.roomKind,
    roomKindLabel: cfg.roomKindLabel,
    biomeLabel: cfg.biomeLabel,
    name: cfg.bossName,
    mechanicTag: cfg.mechanicTag,
  };
}

export function getNextRoomChoices(nextRoom: number): NextRoomPreview[] {
  const stepInSector = ((nextRoom - 1) % ARENA.roomsPerSector) + 1;
  if (stepInSector === 2) {
    const sector = Math.floor((nextRoom - 1) / ARENA.roomsPerSector) + 1;
    const variety: RoomKind[] = ['breach', 'swarm', 'vault'];
    const first = variety[(sector - 1) % variety.length] ?? 'breach';
    const second = variety[sector % variety.length] ?? 'swarm';
    return [getNextRoomPreview(nextRoom, first), getNextRoomPreview(nextRoom, second)];
  }
  if (stepInSector === 3) {
    return [getNextRoomPreview(nextRoom, 'elite'), getNextRoomPreview(nextRoom, 'altar')];
  }
  return [];
}

export function createRoomConfig(room: number, kindOverride?: RoomKind | null): RoomConfig {
  const sector = Math.floor((room - 1) / ARENA.roomsPerSector) + 1;
  const stepInSector = ((room - 1) % ARENA.roomsPerSector) + 1;
  const tier = sector - 1;
  const biomeId = getSectorBiome(sector);
  const biomeLabel = BIOME_THEMES[biomeId].label;
  const nodes = getSectorNodeKinds(
    sector,
    stepInSector === 2 ? kindOverride : null,
    stepInSector === 3 ? kindOverride : null,
  );
  const roomKind = nodes[stepInSector - 1] ?? 'duel';
  const roomKindLabel = ROOM_KIND_LABELS[roomKind];
  const innerW = ARENA.width - ARENA.wallX * 2;
  const maxEnemyPaddleW = innerW * 0.42;
  const baseSpeed = Math.min(680, ARENA.baseBallSpeed + Math.floor((room - 1) * 14));

  // === SALLE 1 : DUEL (non-boss, rythme fluide) ===
  if (roomKind === 'duel') {
    const names = ['VIGILE', 'ÉCLAIREUR', 'INTERCEPTEUR', 'DUELISTE', 'SENTINELLE'];
    const name = names[(sector - 1) % names.length] ?? 'VIGILE';
    const hasBumpers = sector >= 2;
    const wind = sector >= 3 ? 150 : 0;
    return {
      room,
      sector,
      stepInSector,
      roomKind,
      roomKindLabel,
      biomeId,
      biomeLabel,
      tier,
      archetype: 'guardian',
      bossName: `${name} S${sector}`,
      bossSubtitle: 'Duel Rapide',
      bossMechanicHint:
        sector === 1
          ? 'Casse une brique et touche la ligne cyan = K.O. !'
          : 'Gardien agile — ramasse les ◇ Éclats bonus en passant.',
      hasMainPaddle: true,
      enemyPaddleWidth: Math.min(134, 96 + tier * 8),
      enemySpeed: Math.min(410, 235 + tier * 26),
      enemyReaction: Math.min(0.8, 0.48 + tier * 0.06),
      enemySpinPower: Math.min(1.1, 0.42 + tier * 0.12),
      enemyErrorMargin: Math.max(16, 40 - tier * 4),
      baseBallSpeed: baseSpeed,
      brickPattern: 'row',
      brickRows: 1,
      brickCols: sector === 1 ? 5 : 6,
      armoredChance: Math.min(0.55, 0.18 + tier * 0.1),
      explosiveCount: 1,
      minionCount: 0,
      minionRows: 1,
      minionHp: 0,
      minionWidth: 0,
      multiBallInterval: 0,
      maxHostileBalls: 0,
      hazards: {
        bumperLayout: hasBumpers ? 'sides' : 'none',
        hasBoostGate: sector % 2 === 0,
        windForce: wind,
        windFlipInterval: 0,
        shardTargetCount: 2,
      },
      shardBonus: 0,
      mechanicTag: sector === 1 ? 'CIBLES ◇' : wind > 0 ? 'BUMPERS + FLUX' : 'TURBO + ◇',
    };
  }

  // === SALLE 2A : BRÈCHE (Casse-brique pur sans raquette ennemie !) ===
  if (roomKind === 'breach') {
    const patterns: RoomConfig['brickPattern'][] = ['pyramid', 'checker', 'arch'];
    const pattern = patterns[(sector - 1) % patterns.length] ?? 'pyramid';
    return {
      room,
      sector,
      stepInSector,
      roomKind,
      roomKindLabel,
      biomeId,
      biomeLabel,
      tier,
      archetype: 'guardian',
      bossName: `BRÈCHE · S${sector}`,
      bossSubtitle: 'Casse-Brique Pur',
      bossMechanicHint: 'Aucune raquette ennemie ! Perces le mur et touche le but.',
      hasMainPaddle: false,
      enemyPaddleWidth: 0,
      enemySpeed: 0,
      enemyReaction: 0,
      enemySpinPower: 0,
      enemyErrorMargin: 0,
      baseBallSpeed: baseSpeed + 12,
      brickPattern: pattern,
      brickRows: Math.min(4, 3 + (tier >= 2 ? 1 : 0)),
      brickCols: 7,
      armoredChance: Math.min(0.7, 0.35 + tier * 0.1),
      explosiveCount: 3,
      minionCount: 0,
      minionRows: 1,
      minionHp: 0,
      minionWidth: 0,
      multiBallInterval: 0,
      maxHostileBalls: 0,
      hazards: {
        bumperLayout: 'pinball',
        hasBoostGate: true,
        windForce: 0,
        windFlipInterval: 0,
        shardTargetCount: 3,
      },
      shardBonus: 8,
      mechanicTag: 'MUR + PINBALL',
    };
  }

  // === SALLE 2B : ESSAIM (Uniquement des petites raquettes sbires !) ===
  if (roomKind === 'swarm') {
    return {
      room,
      sector,
      stepInSector,
      roomKind,
      roomKindLabel,
      biomeId,
      biomeLabel,
      tier,
      archetype: 'swarm',
      bossName: `ESCOUADE · S${sector}`,
      bossSubtitle: 'Défense en Essaim',
      bossMechanicHint: 'Pas de boss : détruis les sbires mobiles (PV) et perce le but !',
      hasMainPaddle: false,
      enemyPaddleWidth: 0,
      enemySpeed: 0,
      enemyReaction: 0,
      enemySpinPower: 0,
      enemyErrorMargin: 0,
      baseBallSpeed: baseSpeed + 16,
      brickPattern: 'arch',
      brickRows: 1,
      brickCols: 6,
      armoredChance: Math.min(0.6, 0.28 + tier * 0.1),
      explosiveCount: 2,
      minionCount: Math.min(4, 3 + (tier >= 2 ? 1 : 0)),
      minionRows: 2,
      minionHp: Math.min(4, 2 + Math.floor(tier / 2)),
      minionWidth: 68,
      multiBallInterval: 0,
      maxHostileBalls: 0,
      hazards: {
        bumperLayout: 'twin-mid',
        hasBoostGate: false,
        windForce: tier >= 1 ? 160 : 0,
        windFlipInterval: 6,
        shardTargetCount: 2,
      },
      shardBonus: 8,
      mechanicTag: '3-4 SBIRES + BUMPERS',
    };
  }

  // === SALLE 2C : COFFRE (Cibles Noyaux dorés ◇ à détruire ou but !) ===
  if (roomKind === 'vault') {
    return {
      room,
      sector,
      stepInSector,
      roomKind,
      roomKindLabel,
      biomeId,
      biomeLabel,
      tier,
      archetype: 'guardian',
      bossName: `COFFRE · S${sector}`,
      bossSubtitle: 'Épreuve des Noyaux',
      bossMechanicHint: 'Brise les 3 Noyaux ◇ dorés (OU marque un but) pour un gros butin !',
      hasMainPaddle: false,
      enemyPaddleWidth: 0,
      enemySpeed: 0,
      enemyReaction: 0,
      enemySpinPower: 0,
      enemyErrorMargin: 0,
      baseBallSpeed: baseSpeed + 18,
      brickPattern: 'vault',
      brickRows: 2,
      brickCols: 5,
      armoredChance: 0.4,
      explosiveCount: 2,
      minionCount: 2,
      minionRows: 1,
      minionHp: 2 + Math.floor(tier / 2),
      minionWidth: 64,
      multiBallInterval: 0,
      maxHostileBalls: 0,
      hazards: {
        bumperLayout: 'triangle',
        hasBoostGate: true,
        windForce: 0,
        windFlipInterval: 0,
        shardTargetCount: 4,
      },
      shardBonus: 16,
      mechanicTag: '3 NOYAUX ◇',
    };
  }

  // === SALLE 3B : AUTEL (Événement risque / récompense avant le Boss) ===
  if (roomKind === 'altar') {
    return {
      room,
      sector,
      stepInSector,
      roomKind: 'altar',
      roomKindLabel: 'AUTEL',
      biomeId,
      biomeLabel,
      tier,
      archetype: 'guardian',
      bossName: `AUTEL · S${sector}`,
      bossSubtitle: 'Forge de Terrain',
      bossMechanicHint: 'Un pacte avant le Boss : soin, risque ou surcharge.',
      hasMainPaddle: false,
      enemyPaddleWidth: 0,
      enemySpeed: 0,
      enemyReaction: 0,
      enemySpinPower: 0,
      enemyErrorMargin: 0,
      baseBallSpeed: baseSpeed,
      brickPattern: 'none',
      brickRows: 0,
      brickCols: 0,
      armoredChance: 0,
      explosiveCount: 0,
      minionCount: 0,
      minionRows: 1,
      minionHp: 0,
      minionWidth: 0,
      multiBallInterval: 0,
      maxHostileBalls: 0,
      hazards: { bumperLayout: 'none', hasBoostGate: false, windForce: 0, windFlipInterval: 0, shardTargetCount: 0 },
      shardBonus: 0,
      mechanicTag: 'RISQUE / BONUS',
    };
  }

  // === SALLE 3 : ÉLITE (Défi tactique avec modificateur d'arène) ===
  if (roomKind === 'elite') {
    const eliteModes = [
      { name: 'CYCLONE', sub: 'Élite · Flux Instable', wind: 250, flip: 4.5, bumpers: 'sides' as const, gate: true, mb: 0, tag: 'VENT INVERSE' },
      { name: 'PRISME', sub: 'Élite · Pinball', wind: 0, flip: 0, bumpers: 'pinball' as const, gate: true, mb: 0, tag: 'PINBALL + TURBO' },
      { name: 'JUMEAU', sub: 'Élite · Double Balle', wind: 140, flip: 0, bumpers: 'twin-mid' as const, gate: false, mb: 8.2, tag: 'MULTI-BALLE' },
    ];
    const em = eliteModes[(sector - 1) % eliteModes.length]!;
    return {
      room,
      sector,
      stepInSector,
      roomKind,
      roomKindLabel,
      biomeId,
      biomeLabel,
      tier,
      archetype: em.mb > 0 ? 'multiball' : 'guardian',
      bossName: `${em.name} S${sector}`,
      bossSubtitle: em.sub,
      bossMechanicHint:
        em.wind > 0
          ? 'Le flux dévie la balle — la Parade Parfaite annule la dérive !'
          : em.mb > 0
            ? 'Un Élite multi-balles protège la porte du boss.'
            : 'Utilise les bumpers et la porte turbo pour percer le mur.',
      hasMainPaddle: true,
      enemyPaddleWidth: Math.min(maxEnemyPaddleW, 118 + tier * 8),
      enemySpeed: Math.min(440, 265 + tier * 28),
      enemyReaction: Math.min(0.86, 0.58 + tier * 0.06),
      enemySpinPower: Math.min(1.28, 0.65 + tier * 0.12),
      enemyErrorMargin: Math.max(14, 28 - tier * 3),
      baseBallSpeed: baseSpeed + 18,
      brickPattern: 'checker',
      brickRows: 2,
      brickCols: 6,
      armoredChance: Math.min(0.7, 0.42 + tier * 0.1),
      explosiveCount: 2,
      minionCount: tier >= 1 ? 1 : 0,
      minionRows: 1,
      minionHp: 2,
      minionWidth: 66,
      multiBallInterval: em.mb > 0 ? Math.max(5.8, em.mb - tier * 0.6) : 0,
      maxHostileBalls: em.mb > 0 ? 1 : 0,
      hazards: {
        bumperLayout: em.bumpers,
        hasBoostGate: em.gate,
        windForce: em.wind,
        windFlipInterval: em.flip,
        shardTargetCount: 2,
      },
      shardBonus: 10,
      mechanicTag: em.tag,
    };
  }

  // === SALLE 4 : BOSS DE SECTEUR ===
  const bp = BOSS_BLUEPRINTS[(sector - 1) % BOSS_BLUEPRINTS.length] ?? BOSS_BLUEPRINTS[0]!;
  const loopTier = Math.floor((sector - 1) / BOSS_BLUEPRINTS.length);
  const suffix = loopTier > 0 ? ` MK-${loopTier + 1}` : '';

  return {
    room,
    sector,
    stepInSector,
    roomKind: 'boss',
    roomKindLabel: 'BOSS',
    biomeId,
    biomeLabel,
    tier: loopTier,
    archetype: bp.archetype,
    bossName: `${bp.name}${suffix}`,
    bossSubtitle: bp.subtitle,
    bossMechanicHint: bp.mechanicHint,
    hasMainPaddle: true,
    enemyPaddleWidth: Math.min(maxEnemyPaddleW, bp.paddleWidth + loopTier * 10),
    enemySpeed: Math.min(480, bp.speed + loopTier * 30),
    enemyReaction: Math.min(0.92, bp.reaction + loopTier * 0.08),
    enemySpinPower: Math.min(1.5, bp.spinPower + loopTier * 0.14),
    enemyErrorMargin: Math.max(10, bp.errorMargin - loopTier * 4),
    baseBallSpeed: baseSpeed + 22,
    brickPattern: bp.brickPattern,
    brickRows: Math.min(3, bp.brickRows + (loopTier >= 1 ? 1 : 0)),
    brickCols: bp.brickCols,
    armoredChance: Math.min(0.85, bp.armoredChance + loopTier * 0.12),
    explosiveCount: bp.explosiveCount,
    minionCount: bp.minionCount,
    minionRows: bp.minionRows,
    minionHp: bp.minionCount > 0 ? bp.minionHp + loopTier : 0,
    minionWidth: bp.minionWidth,
    multiBallInterval: bp.multiBallInterval > 0 ? Math.max(4.6, bp.multiBallInterval - loopTier * 0.9) : 0,
    maxHostileBalls: bp.maxHostileBalls,
    hazards: bp.hazards,
    shardBonus: 18,
    mechanicTag: bp.mechanicTag,
  };
}

/**
 * Adversaire / Défense supérieure unifiée :
 * Supporte aussi bien les Duels, salles Brèche (sans raquette),
 * Essaims (sbires seuls), Coffres (3 noyaux dorés), Élites et Boss !
 */
export class EnemyBoss {
  name = 'VIGILE';
  subtitle = 'Duel';
  mechanicHint = '';
  roomKind: RoomKind = 'duel';
  archetype: BossArchetype = 'guardian';
  hasMainPaddle = true;

  x: number = ARENA.width * 0.5;
  y: number = ARENA.enemyPaddleY;
  width = 104;
  height = 16;
  vx = 0;

  bricks: BrickState[] = [];
  totalBricks = 0;
  minions: MinionState[] = [];

  multiBallInterval = 0;
  maxHostileBalls = 0;
  private multiBallTimer = 0;

  isDefeated = false;
  stunTimer = 0;

  private speed = 250;
  private reaction = 0.52;
  private spinPower = 0.45;
  private errorMargin = 36;
  private currentOffsetBias = 0;
  private biasTimer = 0;

  hitFlash = 0;
  shieldFlash = 0;
  recoil = 0;
  private goalFlashX = ARENA.width * 0.5;
  private nextBrickId = 1;
  private nextMinionId = 1;

  get left(): number {
    return this.x - this.width * 0.5;
  }

  get right(): number {
    return this.x + this.width * 0.5;
  }

  get top(): number {
    return this.y - this.height * 0.5;
  }

  get bottom(): number {
    return this.y + this.height * 0.5;
  }

  get enemySpinFactor(): number {
    return this.spinPower;
  }

  get bricksAlive(): number {
    return this.bricks.filter((b) => b.hp > 0).length;
  }

  get coresAlive(): number {
    return this.bricks.filter((b) => b.hp > 0 && b.kind === 'core').length;
  }

  get hasCoresObjective(): boolean {
    return this.bricks.some((b) => b.kind === 'core');
  }

  get minionsAlive(): number {
    return this.minions.filter((m) => m.hp > 0).length;
  }

  get multiBallChargeRatio(): number {
    if (this.multiBallInterval <= 0 || !this.hasMainPaddle) return 0;
    return Math.max(0, Math.min(1, 1 - this.multiBallTimer / this.multiBallInterval));
  }

  configure(config: RoomConfig): void {
    this.name = config.bossName;
    this.subtitle = config.bossSubtitle;
    this.mechanicHint = config.bossMechanicHint;
    this.roomKind = config.roomKind;
    this.archetype = config.archetype;
    this.hasMainPaddle = config.hasMainPaddle;
    this.width = config.enemyPaddleWidth;
    this.speed = config.enemySpeed;
    this.reaction = config.enemyReaction;
    this.spinPower = config.enemySpinPower;
    this.errorMargin = config.enemyErrorMargin;
    this.x = ARENA.width * 0.5;
    this.vx = 0;
    this.isDefeated = false;
    this.stunTimer = 0;
    this.hitFlash = 0;
    this.shieldFlash = 0;
    this.recoil = 0;
    this.currentOffsetBias = 0;

    this.multiBallInterval = config.multiBallInterval;
    this.maxHostileBalls = config.maxHostileBalls;
    this.multiBallTimer =
      config.multiBallInterval > 0 ? Math.min(5.0, config.multiBallInterval * 0.72) : 0;

    this.buildBrickWall(config);
    this.buildMinions(config);
  }

  triggerKO(hitX: number): void {
    this.isDefeated = true;
    this.goalFlashX = hitX;
    this.hitFlash = 0.9;
    for (const b of this.bricks) b.hp = 0;
    for (const m of this.minions) m.hp = 0;
  }

  stun(durationSec: number): void {
    this.stunTimer = Math.max(this.stunTimer, durationSec);
    this.recoil = 10;
    this.shieldFlash = 0.28;
    for (const m of this.minions) {
      if (m.hp > 0) {
        m.stunTimer = Math.max(m.stunTimer, durationSec * 1.15);
      }
    }
  }

  damageBrick(
    brick: BrickState,
    amount: number,
    explosiveBonus = 0,
  ): { destroyed: boolean; chainHits: Array<{ brick: BrickState; destroyed: boolean }> } {
    if (brick.hp <= 0) return { destroyed: false, chainHits: [] };
    brick.hp = Math.max(0, brick.hp - amount);
    brick.hitFlash = 0.22;
    const destroyed = brick.hp <= 0;
    const chainHits: Array<{ brick: BrickState; destroyed: boolean }> = [];

    if (destroyed && brick.kind === 'explosive') {
      const cx = brick.x + brick.width * 0.5;
      const cy = brick.y + brick.height * 0.5;
      const blastRadius = brick.width * (explosiveBonus > 0 ? 1.98 : 1.5);
      const blastDmg = 1 + Math.max(0, explosiveBonus);
      for (const other of this.bricks) {
        if (other.id === brick.id || other.hp <= 0) continue;
        const ox = other.x + other.width * 0.5;
        const oy = other.y + other.height * 0.5;
        if (Math.hypot(ox - cx, oy - cy) <= blastRadius) {
          other.hp = Math.max(0, other.hp - blastDmg);
          other.hitFlash = 0.28;
          chainHits.push({ brick: other, destroyed: other.hp <= 0 });
        }
      }
    }

    return { destroyed, chainHits };
  }

  damageMinion(minion: MinionState, amount: number): boolean {
    if (minion.hp <= 0) return false;
    minion.hp = Math.max(0, minion.hp - amount);
    minion.hitFlash = 0.26;
    return minion.hp <= 0;
  }

  update(dt: number, balls: Ball[], hostileBallCount: number): boolean {
    if (this.isDefeated) {
      if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
      return false;
    }

    for (const b of this.bricks) {
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
    }

    // Raquette principale (uniquement si présente dans cette salle)
    if (this.hasMainPaddle) {
      const prevX = this.x;
      if (this.stunTimer > 0) {
        this.stunTimer = Math.max(0, this.stunTimer - dt);
      } else {
        this.biasTimer -= dt;
        if (this.biasTimer <= 0) {
          this.biasTimer = 0.6 + Math.random() * 0.85;
          this.currentOffsetBias = (Math.random() * 2 - 1) * this.errorMargin;
        }

        let threat: Ball | null = null;
        let bestScore = Infinity;
        for (const ball of balls) {
          if (ball.dead || ball.serveTimer > 0 || ball.vy >= 0) continue;
          const dy = Math.max(0, ball.y - this.y);
          const timeToHit = dy / Math.max(120, Math.abs(ball.vy));
          if (timeToHit < bestScore) {
            bestScore = timeToHit;
            threat = ball;
          }
        }

        let targetX = ARENA.width * 0.5;
        if (threat) {
          const predicted = threat.x + threat.vx * Math.min(0.42, bestScore * this.reaction);
          targetX = predicted + this.currentOffsetBias;
        } else {
          targetX = ARENA.width * 0.5 + Math.sin(performance.now() * 0.0014) * 62;
        }

        const diff = targetX - this.x;
        const maxStep = this.speed * dt;
        if (Math.abs(diff) <= maxStep) this.x = targetX;
        else this.x += Math.sign(diff) * maxStep;

        const minX = ARENA.wallX + this.width * 0.5 + 8;
        const maxX = ARENA.width - ARENA.wallX - this.width * 0.5 - 8;
        this.x = Math.max(minX, Math.min(maxX, this.x));
      }

      const instantVx = dt > 0 ? (this.x - prevX) / dt : 0;
      this.vx += (instantVx - this.vx) * (1 - Math.exp(-14 * dt));
    } else {
      this.vx = 0;
    }

    // Sbires patrouilleurs
    for (const m of this.minions) {
      if (m.hp <= 0) continue;
      if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);
      if (m.stunTimer > 0) {
        m.stunTimer = Math.max(0, m.stunTimer - dt);
        m.vx = 0;
        continue;
      }
      const prevMx = m.x;
      m.patrolPhase += dt * (m.speed / 120);
      const center = (m.minX + m.maxX) * 0.5;
      const span = Math.max(12, (m.maxX - m.minX) * 0.5);
      m.x = center + Math.sin(m.patrolPhase) * span;
      m.vx = dt > 0 ? (m.x - prevMx) / dt : 0;
    }

    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
    if (this.shieldFlash > 0) this.shieldFlash = Math.max(0, this.shieldFlash - dt);
    if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 36);

    let shouldSpawnHostile = false;
    if (
      this.hasMainPaddle &&
      this.multiBallInterval > 0 &&
      this.stunTimer <= 0 &&
      hostileBallCount < this.maxHostileBalls &&
      balls.some((b) => !b.dead && b.serveTimer <= 0)
    ) {
      this.multiBallTimer -= dt;
      if (this.multiBallTimer <= 0) {
        this.multiBallTimer = this.multiBallInterval;
        shouldSpawnHostile = true;
      }
    }

    return shouldSpawnHostile;
  }

  private buildBrickWall(config: RoomConfig): void {
    this.bricks = [];
    if (config.brickPattern === 'none') {
      this.totalBricks = 0;
      return;
    }

    const cols = config.brickCols;
    const rows = config.brickRows;
    const padX = 24;
    const gapX = 6;
    const gapY = 6;
    const brickH = rows >= 4 ? 20 : 22;
    const innerW = ARENA.width - ARENA.wallX * 2 - padX * 2;
    const brickW = (innerW - gapX * (cols - 1)) / cols;
    const startX = ARENA.wallX + padX;
    const startY = config.roomKind === 'breach' ? ARENA.brickZoneTopY + 12 : ARENA.brickZoneTopY;

    // Motifs architecturaux variés selon la salle !
    const mask: boolean[][] = [];
    for (let r = 0; r < rows; r++) {
      const rowArr: boolean[] = [];
      for (let c = 0; c < cols; c++) {
        let keep = true;
        if (config.brickPattern === 'pyramid') {
          const distFromCenter = Math.abs(c - (cols - 1) * 0.5);
          keep = distFromCenter <= cols * 0.5 - (rows - 1 - r) * 0.65;
        } else if (config.brickPattern === 'checker') {
          keep = (r + c) % 2 === 0 || r === 0;
        } else if (config.brickPattern === 'arch') {
          const isMid = c >= Math.floor(cols / 2) - 1 && c <= Math.ceil(cols / 2);
          keep = !(r === rows - 1 && rows > 1 && isMid);
        } else if (config.brickPattern === 'vault') {
          // 3 noyaux dorés espacés sur la ligne du bas + boucliers au-dessus
          keep = r === 0 ? c === 0 || c === 2 || c === 4 : c === 1 || c === 3;
        }
        rowArr.push(keep);
      }
      mask.push(rowArr);
    }

    // Crée la liste des emplacements actifs
    const slots: Array<{ r: number; c: number; isCore: boolean }> = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!mask[r]?.[c]) continue;
        const isCore = config.brickPattern === 'vault' && r === 0 && (c === 0 || c === 2 || c === 4);
        slots.push({ r, c, isCore });
      }
    }

    // Place les briques explosives sur les emplacements non-noyaux
    const nonCoreIdx = slots
      .map((s, idx) => (s.isCore ? -1 : idx))
      .filter((idx) => idx >= 0);
    for (let i = nonCoreIdx.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const a = nonCoreIdx[i];
      const b = nonCoreIdx[j];
      if (a !== undefined && b !== undefined) {
        nonCoreIdx[i] = b;
        nonCoreIdx[j] = a;
      }
    }
    const explosiveSet = new Set<number>(nonCoreIdx.slice(0, config.explosiveCount));

    slots.forEach((slot, idx) => {
      let kind: BrickKind = 'normal';
      let hp = 1;

      if (slot.isCore) {
        kind = 'core';
        hp = 2 + Math.floor(config.tier / 2);
      } else if (explosiveSet.has(idx)) {
        kind = 'explosive';
        hp = 1;
      } else if (
        Math.random() < config.armoredChance ||
        (config.archetype === 'fortress' && slot.r === 0)
      ) {
        kind = 'armored';
        hp = config.tier >= 1 && slot.r === 0 ? 3 : 2;
      }

      if (config.room === 1 && (slot.c === 0 || slot.c === cols - 1)) {
        kind = 'normal';
        hp = 1;
      }

      this.bricks.push({
        id: this.nextBrickId++,
        x: startX + slot.c * (brickW + gapX),
        y: startY + slot.r * (brickH + gapY),
        width: brickW,
        height: brickH,
        hp,
        maxHp: hp,
        kind,
        hitFlash: 0,
      });
    });

    this.totalBricks = this.bricks.length;
  }

  private buildMinions(config: RoomConfig): void {
    this.minions = [];
    if (config.minionCount <= 0) return;

    const innerLeft = ARENA.wallX + 14;
    const innerRight = ARENA.width - ARENA.wallX - 14;
    const mw = config.minionWidth;
    const rows = Math.max(1, config.minionRows);

    for (let i = 0; i < config.minionCount; i++) {
      const rowIdx = rows > 1 ? i % rows : 0;
      const countInRow =
        rows > 1
          ? Math.ceil((config.minionCount - rowIdx) / rows)
          : config.minionCount;
      const posInRow = rows > 1 ? Math.floor(i / rows) : i;
      const segW = (innerRight - innerLeft) / Math.max(1, countInRow);
      const segLeft = innerLeft + posInRow * segW + mw * 0.5 + 6;
      const segRight = innerLeft + (posInRow + 1) * segW - mw * 0.5 - 6;

      const y =
        !config.hasMainPaddle
          ? 222 + rowIdx * 54
          : ARENA.minionRowY + rowIdx * 42;

      this.minions.push({
        id: this.nextMinionId++,
        x: (segLeft + segRight) * 0.5,
        y,
        width: mw,
        height: 13,
        vx: 0,
        speed: 130 + config.tier * 22 + i * 16,
        minX: segLeft,
        maxX: Math.max(segLeft + 8, segRight),
        hp: config.minionHp,
        maxHp: config.minionHp,
        hitFlash: 0,
        stunTimer: 0,
        patrolPhase: i * (Math.PI * 0.72),
      });
    }
  }

  render(ctx: CanvasRenderingContext2D, time: number): void {
    const innerLeft = ARENA.wallX;
    const innerWidth = ARENA.width - ARENA.wallX * 2;

    // 1. Ligne de BUT = K.O.
    ctx.save();
    const goalAccent =
      this.roomKind === 'vault'
        ? PALETTE.shard
        : this.roomKind === 'breach'
          ? PALETTE.orange
          : this.roomKind === 'boss'
            ? PALETTE.danger
            : PALETTE.cyan;

    const goalGrad = ctx.createLinearGradient(0, ARENA.goalTopY - 12, 0, ARENA.goalTopY + 56);
    goalGrad.addColorStop(
      0,
      this.isDefeated || this.hitFlash > 0 ? 'rgba(249, 115, 22, 0.52)' : 'rgba(34, 211, 238, 0.2)',
    );
    goalGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = goalGrad;
    ctx.fillRect(innerLeft, ARENA.goalTopY, innerWidth, 56);

    const coreColor = this.isDefeated || this.hitFlash > 0 ? PALETTE.orange : goalAccent;
    ctx.strokeStyle = coreColor;
    ctx.shadowColor = coreColor;
    ctx.shadowBlur = this.isDefeated ? 30 : 14;
    ctx.lineWidth = this.isDefeated ? 5 : 3.5;
    ctx.beginPath();
    ctx.moveTo(innerLeft, ARENA.goalTopY);
    ctx.lineTo(innerLeft + innerWidth, ARENA.goalTopY);
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.font = '800 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = this.isDefeated ? PALETTE.orange : coreColor;
    ctx.globalAlpha = this.isDefeated ? 1 : 0.8;
    const goalLabel = this.isDefeated
      ? 'VICTOIRE !'
      : this.roomKind === 'vault'
        ? '▲  3 NOYAUX ◇ OU BUT = VICTOIRE  ▲'
        : this.roomKind === 'boss'
          ? '▲  BUT BOSS = K.O.  ▲'
          : '▲  LIGNE DE BUT = VICTOIRE  ▲';
    ctx.fillText(goalLabel, ARENA.width * 0.5, ARENA.goalTopY - 6);
    ctx.globalAlpha = 1;

    if (this.hitFlash > 0) {
      const f = Math.min(1, this.hitFlash / 0.5);
      ctx.globalAlpha = f * 0.9;
      ctx.fillStyle = PALETTE.orange;
      ctx.beginPath();
      ctx.arc(this.goalFlashX, ARENA.goalTopY, 16 + (1 - f) * 110, 0, Math.PI, false);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // 2. Mur de briques / Noyaux
    this.renderBricks(ctx, time);

    if (this.isDefeated) return;

    // 3. Raquette principale (uniquement Duel / Élite / Boss)
    if (this.hasMainPaddle) {
      const yDraw = this.y - this.recoil;
      const hw = this.width * 0.5;
      const hh = this.height * 0.5;
      const pulse = 0.85 + 0.15 * Math.sin(time * 5.2);
      const isStunned = this.stunTimer > 0;
      const mainColor = isStunned
        ? '#64748b'
        : this.shieldFlash > 0.08
          ? PALETTE.white
          : this.roomKind === 'boss' && this.archetype === 'sovereign'
            ? PALETTE.danger
            : this.roomKind === 'elite'
              ? PALETTE.shard
              : this.archetype === 'multiball'
                ? '#38bdf8'
                : PALETTE.cyan;

      ctx.save();
      ctx.shadowBlur = isStunned ? 4 : this.shieldFlash > 0 ? 28 : 16 * pulse;
      ctx.shadowColor = mainColor;
      ctx.fillStyle = mainColor;
      ctx.beginPath();
      ctx.roundRect(this.x - hw, yDraw - hh, this.width, this.height, hh);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.fillStyle = '#0d0f14';
      ctx.beginPath();
      ctx.roundRect(this.x - hw + 14, yDraw - 2.5, Math.max(12, this.width - 28), 5, 2.5);
      ctx.fill();

      ctx.fillStyle = isStunned ? PALETTE.orange : PALETTE.white;
      ctx.fillRect(this.x - hw + 5, yDraw - 2, 5, 4);
      ctx.fillRect(this.x + hw - 10, yDraw - 2, 5, 4);

      if (this.multiBallInterval > 0) {
        const charge = this.multiBallChargeRatio;
        const orbR = 4 + charge * 4.5;
        // Télégraphe visuel quand le tir hostile est imminent (> 72%)
        if (charge > 0.72) {
          ctx.save();
          ctx.strokeStyle = PALETTE.danger;
          ctx.globalAlpha = 0.25 + (charge - 0.72) * 1.6;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 6]);
          ctx.beginPath();
          ctx.moveTo(this.x, yDraw + hh + 12);
          ctx.lineTo(this.x, ARENA.playerPaddleY - 24);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
        ctx.fillStyle = charge > 0.82 ? PALETTE.danger : 'rgba(251, 113, 133, 0.72)';
        ctx.shadowColor = PALETTE.danger;
        ctx.shadowBlur = charge > 0.8 ? 16 : 6;
        ctx.beginPath();
        ctx.arc(this.x, yDraw + hh + 7, orbR, 0, Math.PI * 2);
        ctx.fill();
      }

      if (isStunned) {
        ctx.strokeStyle = PALETTE.orange;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.roundRect(this.x - hw - 4, yDraw - hh - 4, this.width + 8, this.height + 8, hh + 3);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    // 4. Sbires
    this.renderMinions(ctx);
  }

  private renderBricks(ctx: CanvasRenderingContext2D, time: number): void {
    for (const b of this.bricks) {
      if (b.hp <= 0) continue;

      ctx.save();
      const flash = b.hitFlash > 0;
      let fill = 'rgba(34, 211, 238, 0.28)';
      let stroke: string = PALETTE.cyan;
      let glow: string = PALETTE.cyan;

      if (b.kind === 'core') {
        const pulse = 0.72 + 0.28 * Math.sin(time * 7 + b.id);
        fill = `rgba(250, 204, 21, ${0.32 + pulse * 0.28})`;
        stroke = PALETTE.shard;
        glow = PALETTE.shard;
      } else if (b.kind === 'explosive') {
        const pulse = 0.7 + 0.3 * Math.sin(time * 9 + b.id);
        fill = `rgba(249, 115, 22, ${0.32 + pulse * 0.2})`;
        stroke = PALETTE.orange;
        glow = PALETTE.orange;
      } else if (b.kind === 'armored') {
        fill =
          b.hp >= 3
            ? 'rgba(251, 113, 133, 0.38)'
            : b.hp === 2
              ? 'rgba(34, 211, 238, 0.45)'
              : 'rgba(34, 211, 238, 0.22)';
        stroke = b.hp >= 3 ? PALETTE.danger : b.hp === 2 ? PALETTE.white : PALETTE.cyan;
        glow = b.hp >= 3 ? PALETTE.danger : PALETTE.cyan;
      }

      if (flash) {
        fill = 'rgba(248, 250, 252, 0.85)';
        stroke = PALETTE.white;
        glow = PALETTE.white;
      }

      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.shadowColor = glow;
      ctx.shadowBlur = flash ? 14 : b.kind === 'core' ? 14 : b.kind === 'explosive' ? 9 : 4;
      ctx.lineWidth = b.kind === 'core' ? 2.4 : b.kind === 'armored' && b.hp >= 2 ? 2.2 : 1.4;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.width, b.height, 4);
      ctx.fill();
      ctx.stroke();

      ctx.shadowBlur = 0;
      if (b.hp < b.maxHp) {
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.7)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(b.x + b.width * 0.32, b.y + 3);
        ctx.lineTo(b.x + b.width * 0.48, b.y + b.height * 0.55);
        ctx.lineTo(b.x + b.width * 0.65, b.y + b.height - 3);
        ctx.stroke();
      }

      if (b.kind === 'explosive') {
        ctx.fillStyle = PALETTE.white;
        ctx.font = '800 12px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✦', b.x + b.width * 0.5, b.y + b.height * 0.5 + 0.5);
      } else if (b.kind === 'core') {
        ctx.fillStyle = PALETTE.white;
        ctx.font = '800 11px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`◇ ${b.hp}`, b.x + b.width * 0.5, b.y + b.height * 0.5 + 0.5);
      } else if (b.maxHp >= 2) {
        const pipGap = 4;
        const pipR = 2.2;
        const totalPipW = b.maxHp * pipR * 2 + (b.maxHp - 1) * pipGap;
        const px0 = b.x + b.width * 0.5 - totalPipW * 0.5 + pipR;
        const py = b.y + b.height * 0.5;
        for (let p = 0; p < b.maxHp; p++) {
          ctx.fillStyle = p < b.hp ? PALETTE.white : 'rgba(248, 250, 252, 0.2)';
          ctx.beginPath();
          ctx.arc(px0 + p * (pipR * 2 + pipGap), py, pipR, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }
  }

  private renderMinions(ctx: CanvasRenderingContext2D): void {
    for (const m of this.minions) {
      if (m.hp <= 0) continue;
      const hw = m.width * 0.5;
      const hh = m.height * 0.5;
      const isStunned = m.stunTimer > 0;
      const col = isStunned ? '#64748b' : m.hitFlash > 0 ? PALETTE.white : '#38bdf8';

      ctx.save();
      ctx.fillStyle = col;
      ctx.strokeStyle = isStunned ? PALETTE.orange : PALETTE.cyan;
      ctx.shadowColor = isStunned ? PALETTE.orange : PALETTE.cyan;
      ctx.shadowBlur = m.hitFlash > 0 ? 18 : 8;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(m.x - hw, m.y - hh, m.width, m.height, hh);
      ctx.fill();
      ctx.stroke();

      ctx.shadowBlur = 0;
      const pipW = 10;
      const pipGap = 3;
      const totalW = m.maxHp * pipW + (m.maxHp - 1) * pipGap;
      const px0 = m.x - totalW * 0.5;
      for (let i = 0; i < m.maxHp; i++) {
        ctx.fillStyle = i < m.hp ? PALETTE.danger : 'rgba(248, 250, 252, 0.18)';
        ctx.fillRect(px0 + i * (pipW + pipGap), m.y - hh - 8, pipW, 4);
      }
      ctx.restore();
    }
  }
}
