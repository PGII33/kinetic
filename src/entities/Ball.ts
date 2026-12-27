import { ARENA, PALETTE } from '../engine/types';

interface TrailSample {
  x: number;
  y: number;
  radius: number;
  heat: number;
  color: 'white' | 'orange' | 'cyan';
}

/**
 * Entité Balle avec effet de courbe (spin / Magnus), traînée énergétique dynamique
 * et état visuel lié à la tension du rallye et aux Perfect Hits.
 */
export class Ball {
  x: number = ARENA.width * 0.5;
  y: number = ARENA.height * 0.5;
  vx = 0;
  vy = 0;
  radius: number = ARENA.ballRadius;

  /** Effet de courbe horizontal (rad/s-like force latérale appliquée pendant le vol). */
  spin = 0;
  /** Indique si la balle est chargée par un Perfect Hit. */
  isPerfectCharged = false;
  /** Indique si la balle est amplifiée par l'onde de choc. */
  isShockwaveCharged = false;
  /** Temps restant d'un flash cyan suite à un contact avec le bouclier ennemi. */
  shieldFlashTimer = 0;
  /** Délai d'attente avant le service (en secondes). */
  serveTimer = 0;

  private readonly trail: TrailSample[] = [];
  private readonly maxTrail = 24;

  get speed(): number {
    return Math.hypot(this.vx, this.vy);
  }

  get energyHeat(): number {
    if (this.isPerfectCharged || this.isShockwaveCharged) return 1;
    const norm = (this.speed - ARENA.baseBallSpeed) / (ARENA.maxBallSpeed - ARENA.baseBallSpeed);
    return Math.max(0, Math.min(1, norm));
  }

  resetForServe(centerX: number, y: number, delay = 0.72): void {
    this.x = centerX;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.spin = 0;
    this.isPerfectCharged = false;
    this.isShockwaveCharged = false;
    this.shieldFlashTimer = 0;
    this.serveTimer = delay;
    this.trail.length = 0;
  }

  launch(speed: number, directionY: 1 | -1 = 1, maxAngleRad = 0.42): void {
    const angle = (Math.random() * 2 - 1) * maxAngleRad;
    this.vx = Math.sin(angle) * speed;
    this.vy = Math.cos(angle) * speed * directionY;
    this.serveTimer = 0;
  }

  setVelocityFromAngle(speed: number, angleFromVerticalRad: number, directionY: 1 | -1): void {
    const clampedSpeed = Math.max(380, Math.min(ARENA.maxBallSpeed, speed));
    this.vx = Math.sin(angleFromVerticalRad) * clampedSpeed;
    this.vy = Math.cos(angleFromVerticalRad) * clampedSpeed * directionY;
  }

  recordTrailSample(rallyEnergyRatio: number): void {
    const heat = Math.max(this.energyHeat, rallyEnergyRatio * 0.85);
    let color: TrailSample['color'] = 'white';
    if (this.isPerfectCharged || this.isShockwaveCharged || heat > 0.58) {
      color = 'orange';
    } else if (this.shieldFlashTimer > 0) {
      color = 'cyan';
    }

    this.trail.push({
      x: this.x,
      y: this.y,
      radius: this.radius,
      heat,
      color,
    });

    const targetLen = Math.round(10 + heat * (this.maxTrail - 10));
    while (this.trail.length > targetLen) {
      this.trail.shift();
    }
  }

  updateTimers(dt: number): void {
    if (this.shieldFlashTimer > 0) {
      this.shieldFlashTimer = Math.max(0, this.shieldFlashTimer - dt);
    }
  }

  render(ctx: CanvasRenderingContext2D, rallyEnergyRatio: number, time: number): void {
    const heat = Math.max(this.energyHeat, rallyEnergyRatio * 0.72);
    const activeColor =
      this.isPerfectCharged || this.isShockwaveCharged || heat > 0.62
        ? PALETTE.orange
        : this.shieldFlashTimer > 0
          ? PALETTE.cyan
          : PALETTE.white;

    // 1. Traînée géométrique dynamique selon vitesse / énergie
    if (this.trail.length > 1) {
      for (let i = 0; i < this.trail.length; i++) {
        const sample = this.trail[i];
        if (!sample) continue;
        const t = (i + 1) / this.trail.length;
        const alpha = t * t * (0.34 + heat * 0.42);
        const r = sample.radius * (0.28 + t * 0.68);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle =
          sample.color === 'orange'
            ? PALETTE.orange
            : sample.color === 'cyan'
              ? PALETTE.cyan
              : PALETTE.white;
        ctx.beginPath();
        ctx.arc(sample.x, sample.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 2. Indicateur visuel de courbe (spin) autour de la balle
    const spinStrength = Math.min(1, Math.abs(this.spin) / 1.8);
    if (spinStrength > 0.14 && this.serveTimer <= 0) {
      const spinDir = Math.sign(this.spin);
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(time * 9 * spinDir);
      ctx.strokeStyle = this.isPerfectCharged ? PALETTE.orange : PALETTE.cyan;
      ctx.globalAlpha = 0.25 + spinStrength * 0.5;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius + 6, -0.7, 0.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, this.radius + 6, Math.PI - 0.7, Math.PI + 0.7);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Halo & noyau de la balle
    ctx.save();
    ctx.shadowBlur = 14 + heat * 18;
    ctx.shadowColor = activeColor;

    // Clignotement subtil pendant la courte pause avant service
    if (this.serveTimer > 0) {
      const pulse = 0.65 + 0.35 * Math.sin(time * 18);
      ctx.strokeStyle = PALETTE.orange;
      ctx.lineWidth = 2;
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 7 + (1 - pulse) * 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Couronne orange sur Perfect Hit / Shockwave
    if (this.isPerfectCharged || this.isShockwaveCharged) {
      ctx.strokeStyle = PALETTE.orange;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 3.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = PALETTE.white;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
