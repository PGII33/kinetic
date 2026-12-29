import {
  ARENA,
  PALETTE,
  type BoostGateState,
  type BumperState,
  type HazardBlueprint,
  type ShardTargetState,
  type WindZoneState,
} from '../engine/types';
import type { EventBus } from '../engine/EventBus';
import type { Ball } from '../entities/Ball';
import type { RallySystem } from './RallySystem';

/**
 * Éléments interactifs et modificateurs d'arène pour diversifier les salles :
 * - Bumpers cinétiques (rebond rapide façon flipper + énergie)
 * - Porte turbo (accélère les balles montantes + perce 1 brique !)
 * - Zone de flux latéral / vent (courbe la trajectoire ; annulée par un Perfect Hit)
 * - Cibles Éclats ◇ (bonus instantanés de méta-monnaie et d'énergie)
 */
export class ArenaHazards {
  bumpers: BumperState[] = [];
  boostGate: BoostGateState | null = null;
  windZone: WindZoneState | null = null;
  shardTargets: ShardTargetState[] = [];

  private nextId = 1;
  private gateCooldowns = new WeakMap<Ball, number>();

  clear(): void {
    this.bumpers = [];
    this.boostGate = null;
    this.windZone = null;
    this.shardTargets = [];
  }

  configure(bp: HazardBlueprint): void {
    this.clear();

    // 1. Bumpers cinétiques symétriques (loin des raquettes pour éviter tout blocage)
    const midX = ARENA.width * 0.5;
    if (bp.bumperLayout === 'sides') {
      this.bumpers.push(
        this.makeBumper(ARENA.wallX + 68, 458, 22),
        this.makeBumper(ARENA.width - ARENA.wallX - 68, 458, 22),
      );
    } else if (bp.bumperLayout === 'triangle') {
      this.bumpers.push(
        this.makeBumper(midX, 405, 22),
        this.makeBumper(ARENA.wallX + 94, 520, 20),
        this.makeBumper(ARENA.width - ARENA.wallX - 94, 520, 20),
      );
    } else if (bp.bumperLayout === 'twin-mid') {
      this.bumpers.push(
        this.makeBumper(midX - 88, 470, 24),
        this.makeBumper(midX + 88, 470, 24),
      );
    } else if (bp.bumperLayout === 'pinball') {
      this.bumpers.push(
        this.makeBumper(midX, 495, 25),
        this.makeBumper(ARENA.wallX + 76, 395, 19),
        this.makeBumper(ARENA.width - ARENA.wallX - 76, 395, 19),
      );
    }

    // 2. Porte d'accélération mobile
    if (bp.hasBoostGate) {
      const w = 132;
      this.boostGate = {
        id: this.nextId++,
        x: midX,
        y: 538,
        width: w,
        height: 16,
        vx: 95,
        minX: ARENA.wallX + w * 0.5 + 14,
        maxX: ARENA.width - ARENA.wallX - w * 0.5 - 14,
        flash: 0,
      };
    }

    // 3. Zone de flux / vent horizontal
    if (Math.abs(bp.windForce) > 1) {
      this.windZone = {
        id: this.nextId++,
        y: 382,
        height: 112,
        forceX: bp.windForce,
        flipTimer: bp.windFlipInterval,
        flipInterval: bp.windFlipInterval,
      };
    }

    // 4. Cibles d'Éclats ◇ (bonus à ramasser en visant bien !)
    if (bp.shardTargetCount > 0) {
      const slots: ReadonlyArray<{ x: number; y: number }> = [
        { x: ARENA.wallX + 76, y: 585 },
        { x: ARENA.width - ARENA.wallX - 76, y: 585 },
        { x: midX, y: 412 },
        { x: ARENA.wallX + 112, y: 368 },
        { x: ARENA.width - ARENA.wallX - 112, y: 368 },
      ];
      for (let i = 0; i < Math.min(bp.shardTargetCount, slots.length); i++) {
        const s = slots[i]!;
        this.shardTargets.push({
          id: this.nextId++,
          x: s.x,
          y: s.y,
          radius: 14,
          alive: true,
          value: 4,
          phase: i * 1.3,
        });
      }
    }
  }

  update(dt: number): void {
    for (const b of this.bumpers) {
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
    }

    if (this.boostGate) {
      const g = this.boostGate;
      g.x += g.vx * dt;
      if (g.x <= g.minX) {
        g.x = g.minX;
        g.vx = Math.abs(g.vx);
      } else if (g.x >= g.maxX) {
        g.x = g.maxX;
        g.vx = -Math.abs(g.vx);
      }
      if (g.flash > 0) g.flash = Math.max(0, g.flash - dt);
    }

    if (this.windZone && this.windZone.flipInterval > 0) {
      this.windZone.flipTimer -= dt;
      if (this.windZone.flipTimer <= 0) {
        this.windZone.flipTimer = this.windZone.flipInterval;
        this.windZone.forceX = -this.windZone.forceX;
      }
    }

    for (const t of this.shardTargets) {
      if (t.alive) t.phase += dt * 3.1;
    }
  }

  /**
   * Applique les forces de vent et teste les collisions avec bumpers, porte turbo et cibles ◇.
   * Retourne le nombre d'Éclats gagnés instantanément pendant ce sous-pas.
   */
  applyToBallSubstep(
    ball: Ball,
    subDt: number,
    rally: RallySystem,
    events: EventBus,
  ): number {
    let shardsGained = 0;

    // 1. Zone de vent (un Perfect Hit annule la dérive du vent !)
    if (this.windZone && !ball.isPerfectCharged) {
      const wz = this.windZone;
      if (ball.y >= wz.y && ball.y <= wz.y + wz.height) {
        const speedBefore = ball.speed;
        ball.vx += wz.forceX * subDt;
        const newSpeed = Math.hypot(ball.vx, ball.vy);
        if (newSpeed > 1) {
          const r = speedBefore / newSpeed;
          ball.vx *= r;
          ball.vy *= r;
        }
        const minVy = speedBefore * 0.44;
        if (Math.abs(ball.vy) < minVy) {
          ball.vy = (Math.sign(ball.vy) || -1) * minVy;
          ball.vx = Math.sign(ball.vx) * Math.sqrt(Math.max(0, speedBefore * speedBefore - minVy * minVy));
        }
      }
    }

    // 2. Bumpers cinétiques
    for (const b of this.bumpers) {
      const dx = ball.x - b.x;
      const dy = ball.y - b.y;
      const minDist = ball.radius + b.radius;
      const distSq = dx * dx + dy * dy;
      if (distSq <= minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.001;
        const nx = dx / dist;
        const ny = dy / dist;

        // Sortie propre hors du bumper
        ball.x = b.x + nx * (minDist + 1.2);
        ball.y = b.y + ny * (minDist + 1.2);

        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
        }

        // Léger boost vitesse flipper sans bloquer à l'horizontale
        const boosted = Math.min(ARENA.maxBallSpeed, Math.max(460, ball.speed * 1.09 + 25));
        const len = Math.hypot(ball.vx, ball.vy) || 1;
        ball.vx = (ball.vx / len) * boosted;
        ball.vy = (ball.vy / len) * boosted;

        const minVy = boosted * 0.34;
        if (Math.abs(ball.vy) < minVy) {
          ball.vy = (Math.sign(ball.vy) || -1) * minVy;
          ball.vx = Math.sign(ball.vx || nx) * Math.sqrt(Math.max(0, boosted * boosted - minVy * minVy));
        }

        b.hitFlash = 0.24;
        rally.addEnergy(6);
        events.emit('onBumperHit', { ball, bumper: b, x: b.x + nx * b.radius, y: b.y + ny * b.radius });
      }
    }

    // 3. Porte d'accélération (boost les balles montantes + perforation 1 brique !)
    if (this.boostGate && ball.vy < 0) {
      const g = this.boostGate;
      const now = performance.now();
      const lastHit = this.gateCooldowns.get(ball) ?? 0;
      if (
        now - lastHit > 350 &&
        Math.abs(ball.x - g.x) <= g.width * 0.5 &&
        Math.abs(ball.y - g.y) <= g.height * 0.5 + ball.radius
      ) {
        this.gateCooldowns.set(ball, now);
        g.flash = 0.35;
        const speed = Math.min(ARENA.maxBallSpeed, ball.speed * 1.2 + 45);
        const len = Math.hypot(ball.vx, ball.vy) || 1;
        ball.vx = (ball.vx / len) * speed;
        ball.vy = (ball.vy / len) * speed;
        ball.isShockwaveCharged = true;
        ball.pierceBricksLeft = Math.max(ball.pierceBricksLeft, 1);
        rally.addEnergy(8);
        events.emit('onBoostGate', { ball, x: ball.x, y: g.y });
      }
    }

    // 4. Cibles d'Éclats ◇
    for (const t of this.shardTargets) {
      if (!t.alive) continue;
      const d = Math.hypot(ball.x - t.x, ball.y - t.y);
      if (d <= ball.radius + t.radius) {
        t.alive = false;
        shardsGained += t.value;
        rally.addEnergy(12);
        events.emit('onShardTargetHit', { ball, target: t, value: t.value, x: t.x, y: t.y });
      }
    }

    return shardsGained;
  }

  render(ctx: CanvasRenderingContext2D, time: number): void {
    // 1. Zone de flux / vent (derrière les autres objets)
    if (this.windZone) {
      const wz = this.windZone;
      const dir = Math.sign(wz.forceX) || 1;
      ctx.save();
      const g = ctx.createLinearGradient(ARENA.wallX, 0, ARENA.width - ARENA.wallX, 0);
      g.addColorStop(0, dir > 0 ? 'rgba(34, 211, 238, 0.03)' : 'rgba(167, 139, 250, 0.08)');
      g.addColorStop(0.5, 'rgba(34, 211, 238, 0.055)');
      g.addColorStop(1, dir > 0 ? 'rgba(167, 139, 250, 0.08)' : 'rgba(34, 211, 238, 0.03)');
      ctx.fillStyle = g;
      ctx.fillRect(ARENA.wallX, wz.y, ARENA.width - ARENA.wallX * 2, wz.height);

      // Fines lignes de bordure
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.2)';
      ctx.setLineDash([6, 8]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ARENA.wallX, wz.y);
      ctx.lineTo(ARENA.width - ARENA.wallX, wz.y);
      ctx.moveTo(ARENA.wallX, wz.y + wz.height);
      ctx.lineTo(ARENA.width - ARENA.wallX, wz.y + wz.height);
      ctx.stroke();
      ctx.setLineDash([]);

      // Chevrons animés indiquant clairement la direction du flux
      const spacing = 58;
      const shift = ((time * 58 * dir) % spacing + spacing) % spacing;
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.24)';
      ctx.lineWidth = 2;
      for (let x = ARENA.wallX - spacing + shift; x < ARENA.width - ARENA.wallX + spacing; x += spacing) {
        const cy = wz.y + wz.height * 0.5;
        ctx.beginPath();
        ctx.moveTo(x - 6 * dir, cy - 12);
        ctx.lineTo(x + 6 * dir, cy);
        ctx.lineTo(x - 6 * dir, cy + 12);
        ctx.stroke();
      }
      ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = 'rgba(34, 211, 238, 0.5)';
      ctx.textAlign = 'right';
      ctx.fillText(dir > 0 ? 'FLUX →' : '← FLUX', ARENA.width - ARENA.wallX - 8, wz.y + 13);
      ctx.restore();
    }

    // 2. Porte d'accélération
    if (this.boostGate) {
      const g = this.boostGate;
      const hw = g.width * 0.5;
      const flash = g.flash > 0;
      ctx.save();
      ctx.fillStyle = flash ? 'rgba(249, 115, 22, 0.45)' : 'rgba(249, 115, 22, 0.14)';
      ctx.strokeStyle = flash ? PALETTE.white : PALETTE.orange;
      ctx.shadowColor = PALETTE.orange;
      ctx.shadowBlur = flash ? 22 : 10;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(g.x - hw, g.y - g.height * 0.5, g.width, g.height, 8);
      ctx.fill();
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.font = '800 9px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = flash ? PALETTE.white : PALETTE.orange;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('▲ TURBO + PERCE ▲', g.x, g.y + 0.5);
      ctx.restore();
    }

    // 3. Bumpers cinétiques
    for (const b of this.bumpers) {
      const pulse = 0.85 + 0.15 * Math.sin(time * 4.5 + b.pulseOffset);
      const isHit = b.hitFlash > 0;
      ctx.save();
      const radius = isHit ? b.radius * 1.16 : b.radius;
      ctx.fillStyle = isHit ? 'rgba(249, 115, 22, 0.72)' : 'rgba(13, 15, 20, 0.85)';
      ctx.strokeStyle = isHit ? PALETTE.white : PALETTE.violet;
      ctx.shadowColor = isHit ? PALETTE.orange : PALETTE.violet;
      ctx.shadowBlur = isHit ? 24 : 12 * pulse;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(b.x, b.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Anneau intérieur
      ctx.shadowBlur = 0;
      ctx.strokeStyle = isHit ? PALETTE.white : 'rgba(248, 250, 252, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(b.x, b.y, radius * 0.52, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Cibles d'Éclats ◇
    for (const t of this.shardTargets) {
      if (!t.alive) continue;
      const bob = Math.sin(t.phase) * 3;
      ctx.save();
      ctx.translate(t.x, t.y + bob);
      ctx.rotate(Math.sin(t.phase * 0.7) * 0.18);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
      ctx.strokeStyle = PALETTE.shard;
      ctx.shadowColor = PALETTE.shard;
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2;
      const r = t.radius;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.8, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.8, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.fillStyle = PALETTE.white;
      ctx.font = '800 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`◇`, 0, 0.5);
      ctx.restore();
    }
  }

  private makeBumper(x: number, y: number, radius: number): BumperState {
    return {
      id: this.nextId++,
      x,
      y,
      radius,
      hitFlash: 0,
      pulseOffset: Math.random() * Math.PI * 2,
    };
  }
}
