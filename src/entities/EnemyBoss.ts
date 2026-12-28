import {
  ARENA,
  PALETTE,
  type BossArchetype,
  type BrickKind,
  type BrickState,
  type MinionState,
  type RoomConfig,
} from '../engine/types';
import type { Ball } from './Ball';

interface ArchetypeBlueprint {
  archetype: BossArchetype;
  name: string;
  subtitle: string;
  mechanicHint: string;
  paddleWidth: number;
  speed: number;
  reaction: number;
  spinPower: number;
  errorMargin: number;
  brickRows: number;
  brickCols: number;
  armoredChance: number;
  explosiveCount: number;
  minionCount: number;
  minionHp: number;
  minionWidth: number;
  multiBallInterval: number;
  maxHostileBalls: number;
}

const BOSS_BLUEPRINTS: ReadonlyArray<ArchetypeBlueprint> = [
  {
    archetype: 'sentinel',
    name: 'AEGIS-01',
    subtitle: 'Sentinelle',
    mechanicHint: 'Casse le mur → Touche la ligne cyan = K.O.',
    paddleWidth: 108,
    speed: 250,
    reaction: 0.52,
    spinPower: 0.45,
    errorMargin: 36,
    brickRows: 1,
    brickCols: 6,
    armoredChance: 0.25,
    explosiveCount: 1,
    minionCount: 0,
    minionHp: 0,
    minionWidth: 0,
    multiBallInterval: 0,
    maxHostileBalls: 0,
  },
  {
    archetype: 'fortress',
    name: 'REMPART-02',
    subtitle: 'Large Bouclier',
    mechanicHint: 'Raquette géante & mur blindé à 2 rangées.',
    paddleWidth: 176,
    speed: 195,
    reaction: 0.46,
    spinPower: 0.65,
    errorMargin: 28,
    brickRows: 2,
    brickCols: 6,
    armoredChance: 0.55,
    explosiveCount: 1,
    minionCount: 0,
    minionHp: 0,
    minionWidth: 0,
    multiBallInterval: 0,
    maxHostileBalls: 0,
  },
  {
    archetype: 'swarm',
    name: 'HYDRA-03',
    subtitle: 'Essaim de Sbires',
    mechanicHint: 'Détruis les raquettes sbires (PV) pour ouvrir une brèche.',
    paddleWidth: 112,
    speed: 265,
    reaction: 0.58,
    spinPower: 0.72,
    errorMargin: 30,
    brickRows: 1,
    brickCols: 7,
    armoredChance: 0.42,
    explosiveCount: 1,
    minionCount: 2,
    minionHp: 2,
    minionWidth: 66,
    multiBallInterval: 0,
    maxHostileBalls: 0,
  },
  {
    archetype: 'multiball',
    name: 'GEMINI-04',
    subtitle: 'Boss Multi-Balles',
    mechanicHint: 'Tire des balles hostiles (roses). Renvoie-les pour le K.O. !',
    paddleWidth: 118,
    speed: 290,
    reaction: 0.66,
    spinPower: 0.85,
    errorMargin: 24,
    brickRows: 2,
    brickCols: 6,
    armoredChance: 0.48,
    explosiveCount: 2,
    minionCount: 0,
    minionHp: 0,
    minionWidth: 0,
    multiBallInterval: 7.2,
    maxHostileBalls: 2,
  },
  {
    archetype: 'sovereign',
    name: 'NEXUS-05',
    subtitle: 'Souverain',
    mechanicHint: 'Grande raquette, sbires blindés & salves multi-balles.',
    paddleWidth: 152,
    speed: 295,
    reaction: 0.72,
    spinPower: 0.95,
    errorMargin: 20,
    brickRows: 2,
    brickCols: 7,
    armoredChance: 0.62,
    explosiveCount: 2,
    minionCount: 2,
    minionHp: 3,
    minionWidth: 68,
    multiBallInterval: 8.0,
    maxHostileBalls: 2,
  },
];

export function createRoomConfig(room: number): RoomConfig {
  const index = (room - 1) % BOSS_BLUEPRINTS.length;
  const bp = BOSS_BLUEPRINTS[index] ?? BOSS_BLUEPRINTS[0]!;
  const tier = Math.floor((room - 1) / BOSS_BLUEPRINTS.length);
  const suffix = tier > 0 ? ` MK-${tier + 1}` : '';

  const innerW = ARENA.width - ARENA.wallX * 2;
  const maxEnemyPaddleW = innerW * 0.42; // Cap dur pour toujours laisser des angles de jeu

  return {
    room,
    tier,
    archetype: bp.archetype,
    bossName: `${bp.name}${suffix}`,
    bossSubtitle: bp.subtitle,
    bossMechanicHint: bp.mechanicHint,
    enemyPaddleWidth: Math.min(maxEnemyPaddleW, bp.paddleWidth + tier * 10),
    enemySpeed: Math.min(480, bp.speed + tier * 34),
    enemyReaction: Math.min(0.92, bp.reaction + tier * 0.08),
    enemySpinPower: Math.min(1.5, bp.spinPower + tier * 0.14),
    enemyErrorMargin: Math.max(10, bp.errorMargin - tier * 4),
    baseBallSpeed: Math.min(690, ARENA.baseBallSpeed + (room - 1) * 18),
    brickRows: Math.min(3, bp.brickRows + (tier >= 1 && bp.brickRows < 3 ? 1 : 0)),
    brickCols: bp.brickCols,
    armoredChance: Math.min(0.85, bp.armoredChance + tier * 0.14),
    explosiveCount: bp.explosiveCount,
    minionCount: bp.minionCount,
    minionHp: bp.minionCount > 0 ? bp.minionHp + tier : 0,
    minionWidth: bp.minionWidth,
    multiBallInterval: bp.multiBallInterval > 0 ? Math.max(4.6, bp.multiBallInterval - tier * 0.9) : 0,
    maxHostileBalls: bp.maxHostileBalls,
  };
}

/**
 * Boss supérieur :
 * - Une ligne de BUT = K.O. instantané en haut (ARENA.goalTopY)
 * - Un mur de briques cassables derrière sa raquette (standard / blindées / explosives)
 * - Des raquettes sbires avec leurs propres PV (boss Essaim & Souverain)
 * - Un lanceur de balles hostiles (boss Multi-Balles & Souverain)
 */
export class EnemyBoss {
  name = 'AEGIS-01';
  subtitle = 'Sentinelle';
  mechanicHint = '';
  archetype: BossArchetype = 'sentinel';

  // Raquette IA principale
  x: number = ARENA.width * 0.5;
  y: number = ARENA.enemyPaddleY;
  width = 108;
  height = 16;
  vx = 0;

  // Défenses physiques
  bricks: BrickState[] = [];
  totalBricks = 0;
  minions: MinionState[] = [];

  // Multi-balles boss
  multiBallInterval = 0;
  maxHostileBalls = 0;
  private multiBallTimer = 0;

  // État K.O. / étourdissement (Onde de Choc !)
  isDefeated = false;
  stunTimer = 0;

  private speed = 250;
  private reaction = 0.52;
  private spinPower = 0.45;
  private errorMargin = 36;
  private currentOffsetBias = 0;
  private biasTimer = 0;

  // Feedbacks visuels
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

  get minionsAlive(): number {
    return this.minions.filter((m) => m.hp > 0).length;
  }

  get multiBallChargeRatio(): number {
    if (this.multiBallInterval <= 0) return 0;
    return Math.max(0, Math.min(1, 1 - this.multiBallTimer / this.multiBallInterval));
  }

  configure(config: RoomConfig): void {
    this.name = config.bossName;
    this.subtitle = config.bossSubtitle;
    this.mechanicHint = config.bossMechanicHint;
    this.archetype = config.archetype;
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
    this.multiBallTimer = config.multiBallInterval > 0 ? Math.min(4.8, config.multiBallInterval * 0.72) : 0;

    this.buildBrickWall(config);
    this.buildMinions(config);
  }

  triggerKO(hitX: number): void {
    this.isDefeated = true;
    this.goalFlashX = hitX;
    this.hitFlash = 0.9;
    // Toutes les briques et sbires éclatent visuellement (la logique peut en profiter)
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

  /**
   * Inflige des dégâts à une brique. Si la brique est explosive et détruite,
   * retourne aussi les briques voisines touchées par l'explosion en chaîne.
   */
  damageBrick(
    brick: BrickState,
    amount: number,
  ): { destroyed: boolean; chainHits: Array<{ brick: BrickState; destroyed: boolean }> } {
    if (brick.hp <= 0) return { destroyed: false, chainHits: [] };
    brick.hp = Math.max(0, brick.hp - amount);
    brick.hitFlash = 0.22;
    const destroyed = brick.hp <= 0;
    const chainHits: Array<{ brick: BrickState; destroyed: boolean }> = [];

    if (destroyed && brick.kind === 'explosive') {
      const cx = brick.x + brick.width * 0.5;
      const cy = brick.y + brick.height * 0.5;
      for (const other of this.bricks) {
        if (other.id === brick.id || other.hp <= 0) continue;
        const ox = other.x + other.width * 0.5;
        const oy = other.y + other.height * 0.5;
        if (Math.hypot(ox - cx, oy - cy) <= brick.width * 1.45) {
          other.hp = Math.max(0, other.hp - 1);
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

  /**
   * Met à jour le boss, ses sbires et retourne `true` s'il doit tirer une balle hostile ce tick.
   */
  update(dt: number, balls: Ball[], hostileBallCount: number): boolean {
    if (this.isDefeated) {
      if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
      return false;
    }

    // 1. Update brick flash timers
    for (const b of this.bricks) {
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
    }

    // 2. Boss paddle movement (rallenti / bloqué si étourdi par Onde de Choc)
    const prevX = this.x;
    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
    } else {
      this.biasTimer -= dt;
      if (this.biasTimer <= 0) {
        this.biasTimer = 0.6 + Math.random() * 0.85;
        this.currentOffsetBias = (Math.random() * 2 - 1) * this.errorMargin;
      }

      // Cible la balle montante la plus menaçante (la plus proche de la ligne de but)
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
      if (Math.abs(diff) <= maxStep) {
        this.x = targetX;
      } else {
        this.x += Math.sign(diff) * maxStep;
      }

      const minX = ARENA.wallX + this.width * 0.5 + 8;
      const maxX = ARENA.width - ARENA.wallX - this.width * 0.5 - 8;
      this.x = Math.max(minX, Math.min(maxX, this.x));
    }

    const instantVx = dt > 0 ? (this.x - prevX) / dt : 0;
    this.vx += (instantVx - this.vx) * (1 - Math.exp(-14 * dt));

    // 3. Sbires patrouilleurs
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

    // 4. Minuteurs visuels
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
    if (this.shieldFlash > 0) this.shieldFlash = Math.max(0, this.shieldFlash - dt);
    if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 36);

    // 5. Multi-balle boss (déclenché si une balle est active et sous le cap)
    let shouldSpawnHostile = false;
    if (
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
    const cols = config.brickCols;
    const rows = config.brickRows;
    const padX = 24;
    const gapX = 6;
    const gapY = 6;
    const brickH = rows >= 3 ? 20 : 22;
    const innerW = ARENA.width - ARENA.wallX * 2 - padX * 2;
    const brickW = (innerW - gapX * (cols - 1)) / cols;
    const startX = ARENA.wallX + padX;
    const startY = ARENA.brickZoneTopY;

    // Sélectionne quelques emplacements explosifs bien placés
    const explosiveIndices = new Set<number>();
    const totalSlots = rows * cols;
    const candidates: number[] = [];
    for (let i = 0; i < totalSlots; i++) candidates.push(i);
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const a = candidates[i];
      const b = candidates[j];
      if (a !== undefined && b !== undefined) {
        candidates[i] = b;
        candidates[j] = a;
      }
    }
    for (let k = 0; k < Math.min(config.explosiveCount, totalSlots); k++) {
      const idx = candidates[k];
      if (idx !== undefined) explosiveIndices.add(idx);
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const slot = r * cols + c;
        let kind: BrickKind = 'normal';
        let hp = 1;

        if (explosiveIndices.has(slot)) {
          kind = 'explosive';
          hp = 1;
        } else if (Math.random() < config.armoredChance || (config.archetype === 'fortress' && r === 0)) {
          kind = 'armored';
          hp = config.tier >= 1 && r === 0 ? 3 : 2;
        }

        // Petite faille sur les coins de la Sentinelle en salle 1 pour inviter visuellement au but
        if (config.room === 1 && rows === 1 && (c === 0 || c === cols - 1)) {
          kind = 'normal';
          hp = 1;
        }

        this.bricks.push({
          id: this.nextBrickId++,
          x: startX + c * (brickW + gapX),
          y: startY + r * (brickH + gapY),
          width: brickW,
          height: brickH,
          hp,
          maxHp: hp,
          kind,
          hitFlash: 0,
        });
      }
    }

    this.totalBricks = this.bricks.length;
  }

  private buildMinions(config: RoomConfig): void {
    this.minions = [];
    if (config.minionCount <= 0) return;

    const innerLeft = ARENA.wallX + 14;
    const innerRight = ARENA.width - ARENA.wallX - 14;
    const halfSpan = (innerRight - innerLeft) * 0.5;
    const mw = config.minionWidth;

    for (let i = 0; i < config.minionCount; i++) {
      const segLeft = innerLeft + i * halfSpan + mw * 0.5 + 8;
      const segRight = innerLeft + (i + 1) * halfSpan - mw * 0.5 - 8;
      this.minions.push({
        id: this.nextMinionId++,
        x: (segLeft + segRight) * 0.5,
        y: ARENA.minionRowY,
        width: mw,
        height: 13,
        vx: 0,
        speed: 135 + config.tier * 24 + i * 18,
        minX: segLeft,
        maxX: segRight,
        hp: config.minionHp,
        maxHp: config.minionHp,
        hitFlash: 0,
        stunTimer: 0,
        patrolPhase: i * Math.PI,
      });
    }
  }

  render(ctx: CanvasRenderingContext2D, time: number): void {
    const innerLeft = ARENA.wallX;
    const innerWidth = ARENA.width - ARENA.wallX * 2;

    // 1. Zone de but / Noyau K.O. en haut de l'arène
    ctx.save();
    const goalGrad = ctx.createLinearGradient(0, ARENA.goalTopY - 12, 0, ARENA.goalTopY + 56);
    goalGrad.addColorStop(
      0,
      this.isDefeated || this.hitFlash > 0 ? 'rgba(249, 115, 22, 0.52)' : 'rgba(34, 211, 238, 0.22)',
    );
    goalGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = goalGrad;
    ctx.fillRect(innerLeft, ARENA.goalTopY, innerWidth, 56);

    // Ligne lumineuse du noyau (BUT = K.O.)
    const coreColor = this.isDefeated || this.hitFlash > 0 ? PALETTE.orange : PALETTE.cyan;
    ctx.strokeStyle = coreColor;
    ctx.shadowColor = coreColor;
    ctx.shadowBlur = this.isDefeated ? 30 : 14;
    ctx.lineWidth = this.isDefeated ? 5 : 3.5;
    ctx.beginPath();
    ctx.moveTo(innerLeft, ARENA.goalTopY);
    ctx.lineTo(innerLeft + innerWidth, ARENA.goalTopY);
    ctx.stroke();

    // Repère diégétique discret au-dessus de la ligne : BUT = K.O.
    ctx.shadowBlur = 0;
    ctx.font = '800 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = this.isDefeated ? PALETTE.orange : 'rgba(34, 211, 238, 0.72)';
    ctx.fillText(
      this.isDefeated ? 'K.O. !' : '▲  BUT ENNEMI = K.O.  ▲',
      ARENA.width * 0.5,
      ARENA.goalTopY - 6,
    );

    // Onde d'impact K.O. sur le mur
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

    // 2. Mur de briques cassables (derrière la raquette du boss)
    this.renderBricks(ctx, time);

    if (this.isDefeated) return;

    // 3. Raquette principale du boss
    const yDraw = this.y - this.recoil;
    const hw = this.width * 0.5;
    const hh = this.height * 0.5;
    const pulse = 0.85 + 0.15 * Math.sin(time * 5.2);
    const isStunned = this.stunTimer > 0;
    const mainColor = isStunned
      ? '#64748b'
      : this.shieldFlash > 0.08
        ? PALETTE.white
        : this.archetype === 'sovereign'
          ? PALETTE.danger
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

    // Noyau interne sombre
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#0d0f14';
    ctx.beginPath();
    ctx.roundRect(this.x - hw + 14, yDraw - 2.5, Math.max(12, this.width - 28), 5, 2.5);
    ctx.fill();

    // Embouts lumineux
    ctx.fillStyle = isStunned ? PALETTE.orange : PALETTE.white;
    ctx.fillRect(this.x - hw + 5, yDraw - 2, 5, 4);
    ctx.fillRect(this.x + hw - 10, yDraw - 2, 5, 4);

    // Indicateur de charge multi-balle sur la raquette du boss
    if (this.multiBallInterval > 0) {
      const charge = this.multiBallChargeRatio;
      const orbR = 4 + charge * 4.5;
      ctx.fillStyle = charge > 0.82 ? PALETTE.danger : 'rgba(251, 113, 133, 0.72)';
      ctx.shadowColor = PALETTE.danger;
      ctx.shadowBlur = charge > 0.8 ? 16 : 6;
      ctx.beginPath();
      ctx.arc(this.x, yDraw + hh + 7, orbR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Petit indicateur d'étourdissement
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

    // 4. Raquettes sbires avec leurs barres de PV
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

      if (b.kind === 'explosive') {
        const pulse = 0.7 + 0.3 * Math.sin(time * 9 + b.id);
        fill = `rgba(249, 115, 22, ${0.32 + pulse * 0.2})`;
        stroke = PALETTE.orange;
        glow = PALETTE.orange;
      } else if (b.kind === 'armored') {
        fill = b.hp >= 3 ? 'rgba(251, 113, 133, 0.38)' : b.hp === 2 ? 'rgba(34, 211, 238, 0.45)' : 'rgba(34, 211, 238, 0.22)';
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
      ctx.shadowBlur = flash ? 14 : b.kind === 'explosive' ? 9 : 4;
      ctx.lineWidth = b.kind === 'armored' && b.hp >= 2 ? 2.2 : 1.4;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.width, b.height, 4);
      ctx.fill();
      ctx.stroke();

      // Fissures si la brique est entamée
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

      // Petit glyphe lisible : * pour explosif, pips de PV pour blindée
      if (b.kind === 'explosive') {
        ctx.fillStyle = PALETTE.white;
        ctx.font = '800 12px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✦', b.x + b.width * 0.5, b.y + b.height * 0.5 + 0.5);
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

      // Pips de PV au-dessus du sbire (très lisible!)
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
