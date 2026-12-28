import { ARENA, PALETTE } from '../engine/types';
import type { InputState } from '../engine/InputManager';

/**
 * Raquette contrôlée par le joueur (en bas de l'arène).
 * - Largeur STRICTEMENT plafonnée (max 168 px sur 508 px d'arène)
 * - Fenêtre de parade/smash (130 ms de base, cooldown 620 ms pour exiger un vrai timing)
 * - Arc diégétique montrant la portée de l'Onde de Choc lorsqu'elle est prête
 */
export class Paddle {
  x: number = ARENA.width * 0.5;
  y: number = ARENA.playerPaddleY;
  baseWidth: number = ARENA.basePlayerPaddleWidth;
  width: number = ARENA.basePlayerPaddleWidth;
  height = 16;

  /** Vélocité horizontale lissée (px/s), utilisée pour calculer la courbe (spin). */
  vx = 0;

  /** Minuteur de la fenêtre active de parade/smash (secondes). */
  parryTimer = 0;
  /** Durée de la dernière fenêtre activée (pour le ratio visuel). */
  private activeParryDuration = ARENA.parryWindowMs / 1000;
  /** Minuteur de récupération de la parade (secondes). */
  parryCooldown = 0;
  /** Recul visuel bref après un impact. */
  recoil = 0;
  /** Flash de couleur après un Perfect Hit. */
  perfectFlash = 0;
  /** Brève invulnérabilité visuelle après avoir perdu une vie. */
  hurtFlash = 0;

  private readonly maxKeyboardSpeed = 760;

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

  get isParryActive(): boolean {
    return this.parryTimer > 0;
  }

  get parryReadyRatio(): number {
    if (this.parryCooldown <= 0) return 1;
    return Math.max(0, 1 - this.parryCooldown / (ARENA.parryCooldownMs / 1000));
  }

  reset(widthBonus = 0): void {
    this.width = this.computeClampedWidth(widthBonus);
    this.x = ARENA.width * 0.5;
    this.vx = 0;
    this.parryTimer = 0;
    this.parryCooldown = 0;
    this.recoil = 0;
    this.perfectFlash = 0;
    this.hurtFlash = 0;
  }

  syncWidth(widthBonus: number): void {
    this.width = this.computeClampedWidth(widthBonus);
    this.clampX();
  }

  tryActivateParry(windowMsBonus = 0): boolean {
    if (this.parryCooldown > 0 || this.parryTimer > 0) return false;
    const clampedMs = Math.min(ARENA.maxParryWindowMs, ARENA.parryWindowMs + windowMsBonus);
    this.activeParryDuration = clampedMs / 1000;
    this.parryTimer = this.activeParryDuration;
    this.parryCooldown = ARENA.parryCooldownMs / 1000;
    return true;
  }

  triggerImpactRecoil(isPerfect: boolean): void {
    this.recoil = isPerfect ? 10 : 5;
    if (isPerfect) {
      this.perfectFlash = 0.28;
    }
  }

  triggerHurtFlash(): void {
    this.hurtFlash = 0.85;
  }

  update(dt: number, input: InputState): void {
    const prevX = this.x;

    if (Math.abs(input.touchDeltaX) > 0.01) {
      this.x += input.touchDeltaX;
    } else if (input.pointerTargetX !== null) {
      const followRate = 1 - Math.exp(-26 * dt);
      this.x += (input.pointerTargetX - this.x) * followRate;
    } else if (input.axis !== 0) {
      this.x += input.axis * this.maxKeyboardSpeed * dt;
    }

    this.clampX();

    const instantVx = dt > 0 ? (this.x - prevX) / dt : 0;
    const blend = 1 - Math.exp(-18 * dt);
    this.vx = this.vx + (instantVx - this.vx) * blend;

    if (this.parryTimer > 0) {
      this.parryTimer = Math.max(0, this.parryTimer - dt);
    }
    if (this.parryCooldown > 0) {
      this.parryCooldown = Math.max(0, this.parryCooldown - dt);
    }
    if (this.recoil > 0) {
      this.recoil = Math.max(0, this.recoil - dt * 42);
    }
    if (this.perfectFlash > 0) {
      this.perfectFlash = Math.max(0, this.perfectFlash - dt);
    }
    if (this.hurtFlash > 0) {
      this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    rallyEnergyRatio: number,
    shockwaveReady = false,
    shockwaveRadius: number = ARENA.shockwaveMaxRadius,
  ): void {
    const yDraw = this.y + this.recoil;
    const hw = this.width * 0.5;
    const hh = this.height * 0.5;
    const r = hh;

    // 1. Arc discret indiquant la portée de l'Onde de Choc quand elle est prête
    if (shockwaveReady) {
      ctx.save();
      ctx.strokeStyle = PALETTE.orange;
      ctx.globalAlpha = 0.16;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(this.x, yDraw - 6, Math.min(shockwaveRadius, 210), Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 2. Aura de fenêtre de parade/smash
    if (this.isParryActive) {
      const pulse = this.parryTimer / Math.max(0.05, this.activeParryDuration);
      ctx.save();
      ctx.strokeStyle = PALETTE.orange;
      ctx.shadowColor = PALETTE.orange;
      ctx.shadowBlur = 22;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.55 + pulse * 0.45;
      this.roundedRect(ctx, this.x - hw - 9, yDraw - hh - 8, this.width + 18, this.height + 16, r + 6);
      ctx.stroke();

      ctx.lineWidth = 2.2;
      ctx.globalAlpha = 0.45 + pulse * 0.5;
      ctx.beginPath();
      ctx.moveTo(this.x - hw - 14, yDraw - hh - 16);
      ctx.lineTo(this.x + hw + 14, yDraw - hh - 16);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Corps principal de la raquette
    const isHurtBlink = this.hurtFlash > 0 && Math.floor(this.hurtFlash * 16) % 2 === 0;
    const accentGlow = this.isParryActive || this.perfectFlash > 0;
    ctx.save();
    ctx.globalAlpha = isHurtBlink ? 0.55 : 1;
    ctx.shadowBlur = accentGlow ? 24 : 12;
    ctx.shadowColor = this.hurtFlash > 0 ? PALETTE.danger : accentGlow ? PALETTE.orange : PALETTE.white;
    ctx.fillStyle =
      this.hurtFlash > 0.3
        ? PALETTE.danger
        : this.perfectFlash > 0.14
          ? PALETTE.orange
          : PALETTE.white;
    this.roundedRect(ctx, this.x - hw, yDraw - hh, this.width, this.height, r);
    ctx.fill();

    // Noyau énergétique interne
    const barW = Math.max(16, (this.width - 26) * Math.max(0.18, rallyEnergyRatio));
    ctx.shadowBlur = rallyEnergyRatio > 0.5 ? 10 : 0;
    ctx.shadowColor = PALETTE.orange;
    ctx.fillStyle = rallyEnergyRatio > 0.35 || this.isParryActive ? PALETTE.orange : '#0d0f14';
    this.roundedRect(ctx, this.x - barW * 0.5, yDraw - 2.5, barW, 5, 2.5);
    ctx.fill();

    // Fine barre de recharge de parade sous la raquette
    if (this.parryCooldown > 0 && !this.isParryActive) {
      const ready = this.parryReadyRatio;
      const cw = (this.width - 14) * ready;
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(249, 115, 22, 0.55)';
      this.roundedRect(ctx, this.x - cw * 0.5, yDraw + hh + 6, cw, 2.5, 1.25);
      ctx.fill();
    }

    ctx.restore();
  }

  private computeClampedWidth(widthBonus: number): number {
    return Math.max(
      84,
      Math.min(ARENA.maxPlayerPaddleWidth, this.baseWidth + widthBonus),
    );
  }

  private clampX(): void {
    const minX = ARENA.wallX + this.width * 0.5 + 4;
    const maxX = ARENA.width - ARENA.wallX - this.width * 0.5 - 4;
    this.x = Math.max(minX, Math.min(maxX, this.x));
  }

  private roundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, Math.min(r, w * 0.5, h * 0.5));
  }
}
