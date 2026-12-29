import { ARENA, PALETTE, type BallKind } from '../engine/types';

interface TrailSample {
  x: number;
  y: number;
  radius: number;
  heat: number;
  color: 'white' | 'orange' | 'cyan' | 'ally' | 'hostile';
}

/**
 * Entité Balle avec support multi-balles (`main`, `ally`, `hostile`),
 * effet de courbe (spin / Magnus), perforations de briques (Onde de Choc / Perfect)
 * et traînée énergétique dynamique.
 */
export class Ball {
  readonly kind: BallKind;
  x: number = ARENA.width * 0.5;
  y: number = ARENA.height * 0.5;
  vx = 0;
  vy = 0;
  radius: number = ARENA.ballRadius;

  /** Effet de courbe horizontal. */
  spin = 0;
  /** Balle chargée par un Perfect Hit (+1 dégât brique, vitesse accrue, courbe annulée). */
  isPerfectCharged = false;
  /** Balle amplifiée par l'Onde de Choc (perce les briques & repousse les sbires). */
  isShockwaveCharged = false;
  /** Nombre de briques que cette balle peut encore traverser sans rebondir. */
  pierceBricksLeft = 0;
  /** Temps restant d'un flash cyan suite à un contact avec le bouclier ennemi. */
  shieldFlashTimer = 0;
  /** Délai d'attente avant le service (en secondes). */
  serveTimer = 0;
  /** Marque la balle comme détruite/hors jeu pour le nettoyage multi-balles. */
  dead = false;
  /** Compteur anti-blocage horizontal (rebonds muraux consécutifs). */
  consecutiveWallBounces = 0;

  private readonly trail: TrailSample[] = [];
  private readonly maxTrail = 20;

  constructor(kind: BallKind = 'main') {
    this.kind = kind;
    this.radius = kind === 'ally' ? ARENA.ballRadius - 1.5 : ARENA.ballRadius;
  }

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
    this.pierceBricksLeft = 0;
    this.shieldFlashTimer = 0;
    this.serveTimer = delay;
    this.dead = false;
    this.consecutiveWallBounces = 0;
    this.trail.length = 0;
  }

  launch(speed: number, directionY: 1 | -1 = -1, maxAngleRad = 0.36): void {
    const angle = (Math.random() * 2 - 1) * maxAngleRad;
    this.vx = Math.sin(angle) * speed;
    this.vy = Math.cos(angle) * speed * directionY;
    this.serveTimer = 0;
  }

  setVelocityFromAngle(speed: number, angleFromVerticalRad: number, directionY: 1 | -1): void {
    const clampedSpeed = Math.max(360, Math.min(ARENA.maxBallSpeed, speed));
    this.vx = Math.sin(angleFromVerticalRad) * clampedSpeed;
    this.vy = Math.cos(angleFromVerticalRad) * clampedSpeed * directionY;
  }

  recordTrailSample(rallyEnergyRatio: number): void {
    const heat = Math.max(this.energyHeat, rallyEnergyRatio * 0.8);
    let color: TrailSample['color'] = 'white';
    if (this.isPerfectCharged || this.isShockwaveCharged) {
      color = 'orange';
    } else if (this.kind === 'hostile') {
      color = 'hostile';
    } else if (this.kind === 'ally') {
      color = 'ally';
    } else if (heat > 0.62) {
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

    const targetLen = Math.round(8 + heat * (this.maxTrail - 8));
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
    const heat = Math.max(this.energyHeat, rallyEnergyRatio * 0.65);

    let ringColor: string | null = null;
    let glowColor: string = PALETTE.white;
    if (this.isPerfectCharged || this.isShockwaveCharged) {
      ringColor = PALETTE.orange;
      glowColor = PALETTE.orange;
    } else if (this.kind === 'hostile') {
      ringColor = PALETTE.danger;
      glowColor = PALETTE.danger;
    } else if (this.kind === 'ally') {
      ringColor = PALETTE.ally;
      glowColor = PALETTE.ally;
    } else if (heat > 0.65) {
      glowColor = PALETTE.orange;
    } else if (this.shieldFlashTimer > 0) {
      glowColor = PALETTE.cyan;
    }

    // 1. Traînée géométrique dynamique
    if (this.trail.length > 1) {
      for (let i = 0; i < this.trail.length; i++) {
        const sample = this.trail[i];
        if (!sample) continue;
        const t = (i + 1) / this.trail.length;
        const alpha = t * t * (0.28 + heat * 0.36);
        const r = sample.radius * (0.28 + t * 0.66);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle =
          sample.color === 'orange'
            ? PALETTE.orange
            : sample.color === 'cyan'
              ? PALETTE.cyan
              : sample.color === 'ally'
                ? PALETTE.ally
                : sample.color === 'hostile'
                  ? PALETTE.danger
                  : PALETTE.white;
        ctx.beginPath();
        ctx.arc(sample.x, sample.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 2. Indicateur visuel de courbe (spin)
    const spinStrength = Math.min(1, Math.abs(this.spin) / 1.8);
    if (spinStrength > 0.16 && this.serveTimer <= 0) {
      const spinDir = Math.sign(this.spin);
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(time * 9 * spinDir);
      ctx.strokeStyle = this.isPerfectCharged ? PALETTE.orange : this.kind === 'hostile' ? PALETTE.danger : PALETTE.cyan;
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

    // 3. Halo & noyau
    ctx.save();
    ctx.shadowBlur = 12 + heat * 16;
    ctx.shadowColor = glowColor;

    // Clignotement avant service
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

    // Anneau coloré pour identifier immédiatement le type de balle
    if (ringColor) {
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = this.isShockwaveCharged ? 3.2 : 2.5;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 3.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Symbole d'étincelle si la balle perce des briques
    if (this.pierceBricksLeft > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 24);
      ctx.strokeStyle = PALETTE.white;
      ctx.globalAlpha = 0.45 + pulse * 0.45;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 6.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle =
      this.kind === 'hostile'
        ? '#ffe4e6'
        : this.kind === 'ally'
          ? '#d1fae5'
          : PALETTE.white;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
