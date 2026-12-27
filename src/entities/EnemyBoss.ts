import { ARENA, PALETTE, type RoomConfig } from '../engine/types';
import type { Ball } from './Ball';

const BOSS_ROSTER: ReadonlyArray<{ name: string; subtitle: string }> = [
  { name: 'AEGIS-01', subtitle: 'Sentinelle Linéaire' },
  { name: 'PRISM-02', subtitle: 'Bouclier Vectoriel' },
  { name: 'KRONOS-03', subtitle: 'Inhibiteur de Courbe' },
  { name: 'CIPHER-04', subtitle: 'Réflecteur Instable' },
  { name: 'NEXUS-05', subtitle: 'Noyau Cinétique' },
];

export function createRoomConfig(room: number): RoomConfig {
  const index = (room - 1) % BOSS_ROSTER.length;
  const entry = BOSS_ROSTER[index] ?? { name: 'AEGIS', subtitle: 'Noyau' };
  const tier = Math.floor((room - 1) / BOSS_ROSTER.length);
  const suffix = tier > 0 ? ` MK-${tier + 1}` : '';

  return {
    room,
    bossName: `${entry.name}${suffix}`,
    bossSubtitle: entry.subtitle,
    bossMaxHp: Math.round(100 + (room - 1) * 42),
    enemyPaddleWidth: Math.min(158, 108 + (room - 1) * 8),
    enemySpeed: Math.min(540, 265 + (room - 1) * 42),
    enemyReaction: Math.min(0.95, 0.55 + (room - 1) * 0.08),
    enemySpinPower: Math.min(1.6, 0.55 + (room - 1) * 0.16),
    enemyErrorMargin: Math.max(12, 34 - (room - 1) * 4),
    baseBallSpeed: Math.min(720, ARENA.baseBallSpeed + (room - 1) * 28),
  };
}

/**
 * Boss / Mur supérieur protégé par un bouclier/raquette IA en cyan lumineux.
 * La zone de but ennemie se situe derrière le bouclier : y <= ARENA.goalTopY.
 */
export class EnemyBoss {
  name = 'AEGIS-01';
  subtitle = 'Sentinelle Linéaire';
  maxHp = 100;
  hp = 100;

  // Bouclier / raquette IA
  x: number = ARENA.width * 0.5;
  y: number = ARENA.enemyPaddleY;
  width = 112;
  height = 16;
  vx = 0;

  private speed = 280;
  private reaction = 0.6;
  private spinPower = 0.65;
  private errorMargin = 30;
  private currentOffsetBias = 0;
  private biasTimer = 0;

  // Feedbacks visuels
  hitFlash = 0;
  shieldFlash = 0;
  recoil = 0;
  private goalFlashX = ARENA.width * 0.5;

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

  get isDefeated(): boolean {
    return this.hp <= 0;
  }

  configure(config: RoomConfig): void {
    this.name = config.bossName;
    this.subtitle = config.bossSubtitle;
    this.maxHp = config.bossMaxHp;
    this.hp = config.bossMaxHp;
    this.width = config.enemyPaddleWidth;
    this.speed = config.enemySpeed;
    this.reaction = config.enemyReaction;
    this.spinPower = config.enemySpinPower;
    this.errorMargin = config.enemyErrorMargin;
    this.x = ARENA.width * 0.5;
    this.vx = 0;
    this.hitFlash = 0;
    this.shieldFlash = 0;
    this.recoil = 0;
    this.currentOffsetBias = 0;
  }

  applyDamage(amount: number, isShieldHit: boolean, hitX: number): number {
    const applied = Math.max(1, Math.round(amount));
    this.hp = Math.max(0, this.hp - applied);
    this.goalFlashX = hitX;
    if (isShieldHit) {
      this.shieldFlash = 0.22;
      this.recoil = 6;
    } else {
      this.hitFlash = 0.34;
    }
    return applied;
  }

  update(dt: number, ball: Ball): void {
    const prevX = this.x;

    // Légère imperfection organique : l'IA décale parfois son point d'interception
    this.biasTimer -= dt;
    if (this.biasTimer <= 0) {
      this.biasTimer = 0.65 + Math.random() * 0.9;
      this.currentOffsetBias = (Math.random() * 2 - 1) * this.errorMargin;
    }

    let targetX = ARENA.width * 0.5;
    if (ball.vy < 0 && ball.serveTimer <= 0) {
      // Anticipation légère selon la vitesse horizontale et la courbe
      const dy = Math.max(0, ball.y - this.y);
      const timeToReach = dy / Math.max(120, Math.abs(ball.vy));
      const predicted = ball.x + ball.vx * Math.min(0.42, timeToReach * this.reaction);
      targetX = predicted + this.currentOffsetBias;
    } else {
      // Retour doux vers le centre entre deux attaques
      targetX = ARENA.width * 0.5 + Math.sin(performance.now() * 0.0014) * 58;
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

    const instantVx = dt > 0 ? (this.x - prevX) / dt : 0;
    this.vx += (instantVx - this.vx) * (1 - Math.exp(-14 * dt));

    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
    if (this.shieldFlash > 0) this.shieldFlash = Math.max(0, this.shieldFlash - dt);
    if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 36);
  }

  render(ctx: CanvasRenderingContext2D, time: number): void {
    const innerLeft = ARENA.wallX;
    const innerWidth = ARENA.width - ARENA.wallX * 2;
    const hpRatio = this.maxHp > 0 ? this.hp / this.maxHp : 0;

    // 1. Zone de but / Noyau du boss en haut de l'arène
    ctx.save();
    const goalGrad = ctx.createLinearGradient(0, ARENA.goalTopY - 20, 0, ARENA.goalTopY + 56);
    goalGrad.addColorStop(
      0,
      this.hitFlash > 0 ? 'rgba(249, 115, 22, 0.42)' : 'rgba(34, 211, 238, 0.16)',
    );
    goalGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = goalGrad;
    ctx.fillRect(innerLeft, ARENA.goalTopY, innerWidth, 56);

    // Ligne lumineuse du noyau (zone de but)
    const coreColor = this.hitFlash > 0 ? PALETTE.orange : PALETTE.cyan;
    ctx.strokeStyle = coreColor;
    ctx.shadowColor = coreColor;
    ctx.shadowBlur = this.hitFlash > 0 ? 22 : 12;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(innerLeft, ARENA.goalTopY);
    ctx.lineTo(innerLeft + innerWidth, ARENA.goalTopY);
    ctx.stroke();

    // Onde d'impact locale sur le mur du boss
    if (this.hitFlash > 0) {
      const f = this.hitFlash / 0.34;
      ctx.globalAlpha = f * 0.9;
      ctx.fillStyle = PALETTE.orange;
      ctx.beginPath();
      ctx.arc(this.goalFlashX, ARENA.goalTopY, 12 + (1 - f) * 60, 0, Math.PI, false);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Barre segmentée de PV intégrée dans l'arène au-dessus de la ligne de but
    const segments = 10;
    const segGap = 6;
    const segTotalW = innerWidth - 40;
    const segW = (segTotalW - segGap * (segments - 1)) / segments;
    const segY = ARENA.goalTopY - 18;
    const startX = ARENA.wallX + 20;

    ctx.shadowBlur = 0;
    for (let i = 0; i < segments; i++) {
      const sx = startX + i * (segW + segGap);
      const fillThreshold = (i + 1) / segments;
      const segStart = i / segments;
      const fillAmount = Math.max(0, Math.min(1, (hpRatio - segStart) / (fillThreshold - segStart)));

      ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
      ctx.fillRect(sx, segY, segW, 6);
      if (fillAmount > 0) {
        ctx.fillStyle = this.hitFlash > 0.12 ? PALETTE.orange : PALETTE.cyan;
        ctx.fillRect(sx, segY, segW * fillAmount, 6);
      }
    }
    ctx.restore();

    // 2. Bouclier / raquette IA en cyan lumineux
    const yDraw = this.y - this.recoil;
    const hw = this.width * 0.5;
    const hh = this.height * 0.5;
    const pulse = 0.85 + 0.15 * Math.sin(time * 5.2);

    ctx.save();
    ctx.shadowBlur = this.shieldFlash > 0 ? 28 : 16 * pulse;
    ctx.shadowColor = this.shieldFlash > 0 ? PALETTE.white : PALETTE.cyan;
    ctx.fillStyle = this.shieldFlash > 0.08 ? PALETTE.white : PALETTE.cyan;
    ctx.beginPath();
    ctx.roundRect(this.x - hw, yDraw - hh, this.width, this.height, hh);
    ctx.fill();

    // Noyau sombre pour un rendu cyber-épuré
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#0d0f14';
    ctx.beginPath();
    ctx.roundRect(this.x - hw + 14, yDraw - 2.5, Math.max(12, this.width - 28), 5, 2.5);
    ctx.fill();

    // Deux embouts lumineux latéraux
    ctx.fillStyle = PALETTE.white;
    ctx.fillRect(this.x - hw + 5, yDraw - 2, 5, 4);
    ctx.fillRect(this.x + hw - 10, yDraw - 2, 5, 4);
    ctx.restore();
  }
}
