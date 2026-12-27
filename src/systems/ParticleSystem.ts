import { ARENA, PALETTE, type FloatingCallout } from '../engine/types';

interface GeometricParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'diamond' | 'square' | 'shard';
}

interface ShockRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

/**
 * Système de particules géométriques, ondes de choc visuelles et callouts flottants.
 * Respecte strictement la palette cyber-épurée (#f8fafc, #22d3ee, #f97316).
 */
export class ParticleSystem {
  private readonly particles: GeometricParticle[] = [];
  private readonly rings: ShockRing[] = [];
  private readonly callouts: FloatingCallout[] = [];
  private screenFlashAlpha = 0;
  private screenFlashColor: string = PALETTE.orange;

  clear(): void {
    this.particles.length = 0;
    this.rings.length = 0;
    this.callouts.length = 0;
    this.screenFlashAlpha = 0;
  }

  emitBurst(
    x: number,
    y: number,
    color: string,
    count: number,
    options?: { speedMin?: number; speedMax?: number; size?: number; life?: number; dirAngle?: number; spread?: number },
  ): void {
    const speedMin = options?.speedMin ?? 90;
    const speedMax = options?.speedMax ?? 310;
    const size = options?.size ?? 5;
    const life = options?.life ?? 0.36;
    const dirAngle = options?.dirAngle ?? 0;
    const spread = options?.spread ?? Math.PI * 2;
    const shapes: GeometricParticle['shape'][] = ['diamond', 'square', 'shard'];

    for (let i = 0; i < count; i++) {
      const angle = dirAngle + (Math.random() - 0.5) * spread;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      const maxLife = life * (0.65 + Math.random() * 0.55);
      const shape = shapes[Math.floor(Math.random() * shapes.length)] ?? 'diamond';

      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: size * (0.65 + Math.random() * 0.7),
        rotation: angle,
        vRot: (Math.random() * 2 - 1) * 11,
        life: maxLife,
        maxLife,
        color,
        shape,
      });
    }
  }

  emitRing(x: number, y: number, maxRadius: number, color: string, duration = 0.32, lineWidth = 3): void {
    this.rings.push({
      x,
      y,
      radius: 10,
      maxRadius,
      life: duration,
      maxLife: duration,
      color,
      lineWidth,
    });
  }

  emitCallout(text: string, x: number, y: number, color: string, size = 15): void {
    const clampedX = Math.max(ARENA.wallX + 44, Math.min(ARENA.width - ARENA.wallX - 44, x));
    this.callouts.push({
      text,
      x: clampedX,
      y,
      vy: -54,
      life: 0.72,
      maxLife: 0.72,
      color,
      size,
    });
  }

  pulseFlash(strength: number, color: string): void {
    this.screenFlashAlpha = Math.min(0.32, Math.max(this.screenFlashAlpha, strength));
    this.screenFlashColor = color;
  }

  update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (!p) continue;
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      const drag = Math.exp(-3.4 * dt);
      p.vx *= drag;
      p.vy *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.vRot * dt;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      if (!r) continue;
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const progress = 1 - r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - progress, 3);
      r.radius = 12 + (r.maxRadius - 12) * eased;
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      if (!c) continue;
      c.life -= dt;
      if (c.life <= 0) {
        this.callouts.splice(i, 1);
        continue;
      }
      c.y += c.vy * dt;
      c.vy *= Math.exp(-2.8 * dt);
    }

    if (this.screenFlashAlpha > 0) {
      this.screenFlashAlpha = Math.max(0, this.screenFlashAlpha - dt * 1.45);
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    // Ondes géométriques
    for (const r of this.rings) {
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = r.color;
      ctx.shadowColor = r.color;
      ctx.shadowBlur = 14;
      ctx.lineWidth = r.lineWidth * (0.4 + 0.6 * alpha);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Particules géométriques
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;

      if (p.shape === 'diamond') {
        const s = p.size * (0.4 + 0.6 * alpha);
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.72, 0);
        ctx.lineTo(0, s);
        ctx.lineTo(-s * 0.72, 0);
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'shard') {
        const w = p.size * 2.1 * (0.45 + 0.55 * alpha);
        const h = Math.max(1.6, p.size * 0.34);
        ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
      } else {
        const s = p.size * 1.15 * (0.4 + 0.6 * alpha);
        ctx.fillRect(-s * 0.5, -s * 0.5, s, s);
      }
      ctx.restore();
    }

    // Callouts numériques épurés
    for (const c of this.callouts) {
      const alpha = Math.min(1, (c.life / c.maxLife) * 1.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${c.size}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = c.color;
      ctx.shadowColor = c.color;
      ctx.shadowBlur = 10;
      ctx.fillText(c.text, c.x, c.y);
      ctx.restore();
    }

    // Flash périphérique subtil
    if (this.screenFlashAlpha > 0.004) {
      ctx.save();
      ctx.globalAlpha = this.screenFlashAlpha;
      const grad = ctx.createRadialGradient(
        ARENA.width * 0.5,
        ARENA.height * 0.5,
        ARENA.width * 0.2,
        ARENA.width * 0.5,
        ARENA.height * 0.5,
        ARENA.height * 0.68,
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, this.screenFlashColor);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, ARENA.width, ARENA.height);
      ctx.restore();
    }
  }
}
