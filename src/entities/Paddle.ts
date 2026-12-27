import { ARENA, PALETTE } from '../engine/types';
import type { InputState } from '../engine/InputManager';

/**
 * Raquette contrôlée par le joueur (en bas de l'arène).
 * Suit la vélocité horizontale pour transmettre du spin à la balle et gère
 * la fenêtre de parade/smash (150 ms) avec feedback visuel immédiat.
 */
export class Paddle {
  x: number = ARENA.width * 0.5;
  y: number = ARENA.playerPaddleY;
  baseWidth = 114;
  width = 114;
  height = 16;

  /** Vélocité horizontale lissée (px/s), utilisée pour calculer la courbe (spin). */
  vx = 0;

  /** Minuteur de la fenêtre active de parade/smash (secondes). */
  parryTimer = 0;
  /** Minuteur de récupération de la parade (secondes). */
  parryCooldown = 0;
  /** Recul visuel bref après un impact. */
  recoil = 0;
  /** Flash de couleur après un Perfect Hit. */
  perfectFlash = 0;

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
    this.width = this.baseWidth + widthBonus;
    this.x = ARENA.width * 0.5;
    this.vx = 0;
    this.parryTimer = 0;
    this.parryCooldown = 0;
    this.recoil = 0;
    this.perfectFlash = 0;
  }

  syncWidth(widthBonus: number): void {
    this.width = this.baseWidth + widthBonus;
    this.clampX();
  }

  tryActivateParry(windowMsBonus = 0): boolean {
    if (this.parryCooldown > 0 || this.parryTimer > 0) return false;
    this.parryTimer = (ARENA.parryWindowMs + windowMsBonus) / 1000;
    this.parryCooldown = ARENA.parryCooldownMs / 1000;
    return true;
  }

  triggerImpactRecoil(isPerfect: boolean): void {
    this.recoil = isPerfect ? 10 : 5;
    if (isPerfect) {
      this.perfectFlash = 0.28;
    }
  }

  update(dt: number, input: InputState): void {
    const prevX = this.x;

    // 1. Déplacement horizontal (tactile relatif, souris directe ou clavier Q/D + flèches)
    if (Math.abs(input.touchDeltaX) > 0.01) {
      this.x += input.touchDeltaX;
    } else if (input.pointerTargetX !== null) {
      const followRate = 1 - Math.exp(-26 * dt);
      this.x += (input.pointerTargetX - this.x) * followRate;
    } else if (input.axis !== 0) {
      this.x += input.axis * this.maxKeyboardSpeed * dt;
    }

    this.clampX();

    // 2. Estimation fluide de la vélocité horizontale pour le spin
    const instantVx = dt > 0 ? (this.x - prevX) / dt : 0;
    const blend = 1 - Math.exp(-18 * dt);
    this.vx = this.vx + (instantVx - this.vx) * blend;

    // 3. Minuteurs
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
  }

  render(ctx: CanvasRenderingContext2D, rallyEnergyRatio: number): void {
    const yDraw = this.y + this.recoil;
    const hw = this.width * 0.5;
    const hh = this.height * 0.5;
    const r = hh;

    // Aura de fenêtre de parade/smash (150 ms)
    if (this.isParryActive) {
      const pulse = this.parryTimer / (ARENA.parryWindowMs / 1000);
      ctx.save();
      ctx.strokeStyle = PALETTE.orange;
      ctx.shadowColor = PALETTE.orange;
      ctx.shadowBlur = 22;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.55 + pulse * 0.45;
      this.roundedRect(ctx, this.x - hw - 9, yDraw - hh - 8, this.width + 18, this.height + 16, r + 6);
      ctx.stroke();

      // Arc supérieur d'anticipation de smash
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.4 + pulse * 0.5;
      ctx.beginPath();
      ctx.moveTo(this.x - hw - 14, yDraw - hh - 16);
      ctx.lineTo(this.x + hw + 14, yDraw - hh - 16);
      ctx.stroke();
      ctx.restore();
    }

    // Corps principal de la raquette (blanc pur + léger glow)
    const accentGlow = this.isParryActive || this.perfectFlash > 0;
    ctx.save();
    ctx.shadowBlur = accentGlow ? 24 : 12;
    ctx.shadowColor = accentGlow ? PALETTE.orange : PALETTE.white;
    ctx.fillStyle = this.perfectFlash > 0.14 ? PALETTE.orange : PALETTE.white;
    this.roundedRect(ctx, this.x - hw, yDraw - hh, this.width, this.height, r);
    ctx.fill();

    // Noyau énergétique interne proportionnel à la jauge de rallye
    const barW = Math.max(18, (this.width - 28) * Math.max(0.18, rallyEnergyRatio));
    ctx.shadowBlur = rallyEnergyRatio > 0.5 ? 10 : 0;
    ctx.shadowColor = PALETTE.orange;
    ctx.fillStyle = rallyEnergyRatio > 0.35 || this.isParryActive ? PALETTE.orange : '#0d0f14';
    this.roundedRect(ctx, this.x - barW * 0.5, yDraw - 2.5, barW, 5, 2.5);
    ctx.fill();

    // Fine barre de recharge de parade juste sous la raquette si en cooldown
    if (this.parryCooldown > 0 && !this.isParryActive) {
      const ready = this.parryReadyRatio;
      const cw = (this.width - 16) * ready;
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(249, 115, 22, 0.55)';
      this.roundedRect(ctx, this.x - cw * 0.5, yDraw + hh + 6, cw, 2.5, 1.25);
      ctx.fill();
    }

    ctx.restore();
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
