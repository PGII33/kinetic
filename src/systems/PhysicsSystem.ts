import { ARENA, type BrickState, type RelicModifiers } from '../engine/types';
import type { EventBus } from '../engine/EventBus';
import type { Ball } from '../entities/Ball';
import type { Paddle } from '../entities/Paddle';
import type { EnemyBoss } from '../entities/EnemyBoss';
import type { ArenaHazards } from './ArenaHazards';
import type { RallySystem } from './RallySystem';

export interface ActiveShockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  hitBallRefs: Set<Ball>;
  hitMinionIds: Set<number>;
}

export interface PhysicsOutcome {
  perfectHitTriggered: boolean;
  playerLostLife: boolean;
  bossDefeated: boolean;
  scoreDelta: number;
  shardsGained: number;
  bricksBroken: number;
  minionsBroken: number;
  koBall: Ball | null;
}

/**
 * Système physique multi-balles sous-échantillonné avec modificateurs d'arène
 * (bumpers, porte turbo, zone de vent, cibles ◇), briques cassables, sbires et K.O.
 */
export class PhysicsSystem {
  private readonly maxBounceAngleRad = 1.04;
  private readonly maxSpin = 1.9;

  step(
    dt: number,
    balls: Ball[],
    paddle: Paddle,
    boss: EnemyBoss,
    hazards: ArenaHazards,
    rally: RallySystem,
    events: EventBus,
    modifiers: RelicModifiers,
    activeShockwaves: ActiveShockwave[],
    roomBaseSpeed: number,
    room: number,
  ): PhysicsOutcome {
    const outcome: PhysicsOutcome = {
      perfectHitTriggered: false,
      playerLostLife: false,
      bossDefeated: false,
      scoreDelta: 0,
      shardsGained: 0,
      bricksBroken: 0,
      minionsBroken: 0,
      koBall: null,
    };

    // 1. Ondes de choc actives
    for (let i = activeShockwaves.length - 1; i >= 0; i--) {
      const wave = activeShockwaves[i];
      if (!wave) continue;
      wave.life -= dt;
      if (wave.life <= 0) {
        activeShockwaves.splice(i, 1);
        continue;
      }
      const progress = 1 - wave.life / wave.maxLife;
      const eased = 1 - Math.pow(1 - progress, 2.5);
      wave.radius = 22 + (wave.maxRadius - 22) * eased;

      for (const ball of balls) {
        if (ball.dead || ball.serveTimer > 0 || wave.hitBallRefs.has(ball)) continue;
        const dist = Math.hypot(ball.x - wave.x, ball.y - wave.y);
        if (dist <= wave.radius + ball.radius) {
          wave.hitBallRefs.add(ball);
          this.applyShockwaveToBall(ball, boss, rally, events, modifiers, roomBaseSpeed);
          outcome.scoreDelta += Math.round(35 * rally.multiplier);
        }
      }

      for (const minion of boss.minions) {
        if (minion.hp <= 0 || wave.hitMinionIds.has(minion.id)) continue;
        const dist = Math.hypot(minion.x - wave.x, minion.y - wave.y);
        if (dist <= wave.radius + minion.width * 0.45) {
          wave.hitMinionIds.add(minion.id);
          const dmg = 1 + modifiers.minionBonusDamage;
          const destroyed = boss.damageMinion(minion, dmg);
          minion.stunTimer = Math.max(minion.stunTimer, 1.4);
          if (destroyed) outcome.minionsBroken += 1;
          events.emit('onMinionHit', {
            minion,
            damage: dmg,
            destroyed,
            x: minion.x,
            y: minion.y,
          });
        }
      }
    }

    // 2. Simulation de chaque balle
    for (const ball of balls) {
      if (ball.dead) continue;
      ball.updateTimers(dt);

      if (ball.serveTimer > 0) {
        ball.serveTimer = Math.max(0, ball.serveTimer - dt);
        ball.x = paddle.x;
        ball.y = paddle.top - ball.radius - 18;
        if (ball.serveTimer === 0) {
          ball.launch(roomBaseSpeed, -1, 0.34);
        }
        continue;
      }

      const subSteps = Math.max(2, Math.min(8, Math.ceil((ball.speed * dt) / 7)));
      const subDt = dt / subSteps;

      for (let s = 0; s < subSteps; s++) {
        if (ball.dead || outcome.bossDefeated) break;

        // Effet de courbe (spin)
        if (Math.abs(ball.spin) > 0.01) {
          const speedBefore = ball.speed;
          const accelX = ball.spin * 450;
          ball.vx += accelX * subDt;
          const newSpeed = Math.hypot(ball.vx, ball.vy);
          if (newSpeed > 1) {
            const ratio = speedBefore / newSpeed;
            ball.vx *= ratio;
            ball.vy *= ratio;
          }
          const minVy = speedBefore * 0.42;
          if (Math.abs(ball.vy) < minVy) {
            ball.vy = (Math.sign(ball.vy) || -1) * minVy;
            ball.vx =
              Math.sign(ball.vx) * Math.sqrt(Math.max(0, speedBefore * speedBefore - minVy * minVy));
          }
          ball.spin *= Math.exp(-0.38 * subDt);
        }

        ball.x += ball.vx * subDt;
        ball.y += ball.vy * subDt;

        // Hazards d'arène (vent, bumpers, porte turbo, cibles ◇)
        const gained = hazards.applyToBallSubstep(ball, subDt, rally, events);
        if (gained > 0) {
          outcome.shardsGained += gained;
          outcome.scoreDelta += Math.round(60 * rally.multiplier);
        }

        // Murs latéraux (+ garde-fou anti-boucle horizontale)
        if (ball.x - ball.radius <= ARENA.wallX) {
          ball.x = ARENA.wallX + ball.radius;
          ball.vx = Math.abs(ball.vx);
          ball.spin *= 0.85;
          ball.consecutiveWallBounces += 1;
          this.ensureVerticalProgress(ball);
          rally.registerBounce(events, modifiers, 'wall');
          events.emit('onWallBounce', {
            ball,
            side: 'left',
            x: ball.x - ball.radius,
            y: ball.y,
            speed: ball.speed,
            rallyCount: rally.rallyCount,
          });
        } else if (ball.x + ball.radius >= ARENA.width - ARENA.wallX) {
          ball.x = ARENA.width - ARENA.wallX - ball.radius;
          ball.vx = -Math.abs(ball.vx);
          ball.spin *= 0.85;
          ball.consecutiveWallBounces += 1;
          this.ensureVerticalProgress(ball);
          rally.registerBounce(events, modifiers, 'wall');
          events.emit('onWallBounce', {
            ball,
            side: 'right',
            x: ball.x + ball.radius,
            y: ball.y,
            speed: ball.speed,
            rallyCount: rally.rallyCount,
          });
        }

        // Collision raquette joueur
        if (
          ball.vy > 0 &&
          ball.y + ball.radius >= paddle.top &&
          ball.y - ball.radius <= paddle.bottom + 8 &&
          ball.x + ball.radius >= paddle.left - 3 &&
          ball.x - ball.radius <= paddle.right + 3
        ) {
          ball.y = paddle.top - ball.radius - 0.5;
          ball.consecutiveWallBounces = 0;
          const impactFactor = Math.max(-1, Math.min(1, (ball.x - paddle.x) / (paddle.width * 0.5)));
          const isPerfect = paddle.isParryActive;
          const previousSpin = ball.spin;
          const angle = impactFactor * this.maxBounceAngleRad;

          const rallySpeed =
            roomBaseSpeed + Math.min(440, rally.rallyCount * (16 + modifiers.rallySpeedBonus));
          let nextSpeed = Math.max(ball.speed * 1.03, rallySpeed);

          let spinApplied = 0;
          if (isPerfect) {
            ball.spin = 0;
            ball.isPerfectCharged = true;
            ball.pierceBricksLeft = Math.max(
              ball.pierceBricksLeft,
              modifiers.perfectBrickDamageBonus > 0 ? 1 : 0,
            );
            nextSpeed = Math.min(ARENA.maxBallSpeed, nextSpeed * 1.2 + 75);
            outcome.perfectHitTriggered = true;
            outcome.scoreDelta += Math.round(80 * rally.multiplier);
          } else {
            ball.isPerfectCharged = false;
            ball.isShockwaveCharged = false;
            ball.pierceBricksLeft = 0;
            const paddleSpin = (paddle.vx / 620) * 1.35;
            spinApplied = Math.max(-this.maxSpin, Math.min(this.maxSpin, paddleSpin));
            ball.spin = spinApplied;
            outcome.scoreDelta += Math.round(18 * rally.multiplier);
          }

          ball.setVelocityFromAngle(nextSpeed, angle, -1);
          paddle.triggerImpactRecoil(isPerfect);
          rally.registerBounce(events, modifiers, isPerfect ? 'perfect' : 'paddle');

          events.emit('onPaddleHit', {
            ball,
            paddle,
            impactFactor,
            paddleVelocity: paddle.vx,
            spinApplied,
            isPerfect,
            speed: ball.speed,
          });

          if (isPerfect) {
            events.emit('onPerfectHit', {
              ball,
              paddle,
              impactFactor,
              previousSpin,
              speed: ball.speed,
              rallyCount: rally.rallyCount,
            });
          }
          break;
        }

        // Collision raquettes sbires
        let hitMinion = false;
        for (const minion of boss.minions) {
          if (minion.hp <= 0) continue;
          const mLeft = minion.x - minion.width * 0.5;
          const mRight = minion.x + minion.width * 0.5;
          const mTop = minion.y - minion.height * 0.5;
          const mBottom = minion.y + minion.height * 0.5;

          if (
            ball.x + ball.radius >= mLeft - 1 &&
            ball.x - ball.radius <= mRight + 1 &&
            ball.y + ball.radius >= mTop - 1 &&
            ball.y - ball.radius <= mBottom + 1
          ) {
            hitMinion = true;
            const fromBelow = ball.vy < 0 || ball.y > minion.y;
            if (fromBelow) {
              ball.y = mBottom + ball.radius + 0.5;
              const impact = Math.max(-1, Math.min(1, (ball.x - minion.x) / (minion.width * 0.5)));
              ball.setVelocityFromAngle(ball.speed, impact * 0.85, 1);
            } else {
              ball.y = mTop - ball.radius - 0.5;
              const impact = Math.max(-1, Math.min(1, (ball.x - minion.x) / (minion.width * 0.5)));
              ball.setVelocityFromAngle(ball.speed, impact * 0.85, -1);
            }

            const dmg =
              (ball.isShockwaveCharged ? 2 : 1) +
              (ball.isPerfectCharged ? 1 : 0) +
              modifiers.minionBonusDamage;
            const destroyed = boss.damageMinion(minion, dmg);
            if (ball.isShockwaveCharged) {
              minion.stunTimer = Math.max(minion.stunTimer, 1.3 + modifiers.shockwaveStunBonus);
            }
            if (destroyed) {
              outcome.minionsBroken += 1;
              outcome.scoreDelta += Math.round(140 * rally.multiplier);
            } else {
              outcome.scoreDelta += Math.round(35 * rally.multiplier);
            }

            ball.isPerfectCharged = false;
            ball.isShockwaveCharged = false;
            ball.pierceBricksLeft = 0;
            ball.shieldFlashTimer = 0.22;

            events.emit('onMinionHit', {
              minion,
              damage: dmg,
              destroyed,
              x: ball.x,
              y: minion.y,
            });
            break;
          }
        }
        if (hitMinion) break;

        // Collision raquette principale du boss (uniquement si présente)
        if (
          boss.hasMainPaddle &&
          ball.vy < 0 &&
          ball.y - ball.radius <= boss.bottom &&
          ball.y + ball.radius >= boss.top - 5 &&
          ball.x + ball.radius >= boss.left - 2 &&
          ball.x - ball.radius <= boss.right + 2
        ) {
          ball.y = boss.bottom + ball.radius + 0.5;
          const impactFactor = Math.max(-1, Math.min(1, (ball.x - boss.x) / (boss.width * 0.5)));
          const angle = impactFactor * 0.9;
          const enemySpin = Math.max(
            -this.maxSpin,
            Math.min(this.maxSpin, (boss.vx / 480) * boss.enemySpinFactor),
          );

          const wasPerfect = ball.isPerfectCharged;
          const wasShockwave = ball.isShockwaveCharged;

          if (wasShockwave) {
            boss.stun(1.0 + modifiers.shockwaveStunBonus);
            outcome.scoreDelta += Math.round(60 * rally.multiplier);
          } else {
            boss.shieldFlash = 0.18;
            boss.recoil = wasPerfect ? 8 : 4;
          }

          ball.shieldFlashTimer = 0.25;
          ball.isPerfectCharged = false;
          ball.isShockwaveCharged = false;
          ball.pierceBricksLeft = 0;
          ball.spin = enemySpin;

          const bounceSpeed = Math.min(
            ARENA.maxBallSpeed,
            Math.max(roomBaseSpeed, ball.speed * 0.98 + 12),
          );
          ball.setVelocityFromAngle(bounceSpeed, angle, 1);

          rally.registerBounce(events, modifiers, 'shield');
          events.emit('onEnemyShieldHit', {
            ball,
            boss,
            isPerfect: wasPerfect,
            isShockwave: wasShockwave,
            x: ball.x,
            y: boss.bottom,
          });
          break;
        }

        // Collision mur de briques / noyaux
        const brickResult = this.handleBrickCollision(ball, boss, modifiers, rally, events);
        if (brickResult.hit) {
          outcome.bricksBroken += brickResult.destroyedCount;
          outcome.scoreDelta += brickResult.scoreDelta;

          // Objectif alternatif des salles COFFRE : casser tous les noyaux ◇ dorés !
          if (boss.hasCoresObjective && boss.coresAlive === 0) {
            boss.triggerKO(ball.x);
            outcome.bossDefeated = true;
            outcome.koBall = ball;
            outcome.scoreDelta += Math.round(320 * room * rally.multiplier * 0.65);
            events.emit('onBossGoalKO', {
              ball,
              boss,
              room,
              reason: 'cores',
              x: ball.x,
              y: ball.y,
            });
            break;
          }

          if (!brickResult.pierced) {
            break;
          }
        }

        // Zone de but ennemie : victoire instantanée / K.O. !
        if (ball.vy < 0 && ball.y - ball.radius <= ARENA.goalTopY) {
          ball.y = ARENA.goalTopY + ball.radius + 1;
          boss.triggerKO(ball.x);
          outcome.bossDefeated = true;
          outcome.koBall = ball;
          outcome.scoreDelta += Math.round(320 * room * rally.multiplier * 0.65);

          events.emit('onBossGoalKO', {
            ball,
            boss,
            room,
            reason: 'goal',
            x: ball.x,
            y: ARENA.goalTopY,
          });
          break;
        }

        // Zone de but joueur
        if (ball.y - ball.radius > ARENA.goalBottomY) {
          ball.dead = true;
          if (ball.kind !== 'ally') {
            outcome.playerLostLife = true;
          }
          break;
        }
      }
    }

    return outcome;
  }

  private handleBrickCollision(
    ball: Ball,
    boss: EnemyBoss,
    modifiers: RelicModifiers,
    rally: RallySystem,
    events: EventBus,
  ): { hit: boolean; pierced: boolean; destroyedCount: number; scoreDelta: number } {
    let hitBrick: BrickState | null = null;
    let closestX = 0;
    let closestY = 0;
    let bestDistSq = Infinity;

    for (const b of boss.bricks) {
      if (b.hp <= 0) continue;
      const cx = Math.max(b.x, Math.min(ball.x, b.x + b.width));
      const cy = Math.max(b.y, Math.min(ball.y, b.y + b.height));
      const dx = ball.x - cx;
      const dy = ball.y - cy;
      const dSq = dx * dx + dy * dy;
      if (dSq <= ball.radius * ball.radius && dSq < bestDistSq) {
        bestDistSq = dSq;
        hitBrick = b;
        closestX = cx;
        closestY = cy;
      }
    }

    if (!hitBrick) {
      return { hit: false, pierced: false, destroyedCount: 0, scoreDelta: 0 };
    }

    const wasPerfect = ball.isPerfectCharged;
    const wasShockwave = ball.isShockwaveCharged;
    let dmg = 1;
    if (wasShockwave) {
      dmg = 2 + Math.min(1, modifiers.shockwavePierceBonus);
    } else if (wasPerfect) {
      dmg = 2 + Math.min(2, modifiers.perfectBrickDamageBonus);
    }

    const { destroyed, chainHits } = boss.damageBrick(
      hitBrick,
      dmg,
      modifiers.explosiveDamageBonus,
    );
    ball.consecutiveWallBounces = 0;
    let destroyedCount = destroyed ? 1 : 0;
    let scoreDelta = Math.round((destroyed ? (hitBrick.kind === 'core' ? 120 : 55) : 22) * rally.multiplier);

    events.emit('onBrickHit', {
      ball,
      brick: hitBrick,
      damage: dmg,
      destroyed,
      isExplosive: hitBrick.kind === 'explosive',
      isCore: hitBrick.kind === 'core',
      isPerfect: wasPerfect,
      isShockwave: wasShockwave,
      x: hitBrick.x + hitBrick.width * 0.5,
      y: hitBrick.y + hitBrick.height * 0.5,
    });

    for (const ch of chainHits) {
      if (ch.destroyed) destroyedCount += 1;
      scoreDelta += Math.round((ch.destroyed ? 45 : 18) * rally.multiplier);
      events.emit('onBrickHit', {
        ball,
        brick: ch.brick,
        damage: 1,
        destroyed: ch.destroyed,
        isExplosive: false,
        isCore: ch.brick.kind === 'core',
        isPerfect: false,
        isShockwave: false,
        x: ch.brick.x + ch.brick.width * 0.5,
        y: ch.brick.y + ch.brick.height * 0.5,
      });
    }

    if (destroyed && ball.pierceBricksLeft > 0) {
      ball.pierceBricksLeft -= 1;
      rally.registerBounce(events, modifiers, 'brick');
      return { hit: true, pierced: true, destroyedCount, scoreDelta };
    }

    const dx = ball.x - closestX;
    const dy = ball.y - closestY;
    if (Math.abs(dx) > Math.abs(dy)) {
      ball.vx = dx >= 0 ? Math.abs(ball.vx) : -Math.abs(ball.vx);
      ball.x += Math.sign(dx || 1) * 1.5;
    } else {
      ball.vy = dy >= 0 ? Math.abs(ball.vy) : -Math.abs(ball.vy);
      ball.y += Math.sign(dy || 1) * 1.5;
    }

    ball.isPerfectCharged = false;
    ball.isShockwaveCharged = false;
    ball.pierceBricksLeft = 0;

    rally.registerBounce(events, modifiers, 'brick');
    return { hit: true, pierced: false, destroyedCount, scoreDelta };
  }

  private applyShockwaveToBall(
    ball: Ball,
    boss: EnemyBoss,
    rally: RallySystem,
    events: EventBus,
    modifiers: RelicModifiers,
    roomBaseSpeed: number,
  ): void {
    const aliveBricks = boss.bricks.filter((b) => b.hp > 0);
    let targetX = boss.hasMainPaddle
      ? boss.x > ARENA.width * 0.5
        ? ARENA.width * 0.22
        : ARENA.width * 0.78
      : ARENA.width * 0.5;

    if (aliveBricks.length > 0) {
      const priority =
        aliveBricks.find((b) => b.kind === 'core') ??
        aliveBricks.find((b) => b.kind === 'explosive');
      if (priority) {
        targetX = priority.x + priority.width * 0.5;
      } else if (aliveBricks.length < boss.totalBricks) {
        const leftCount = aliveBricks.filter((b) => b.x + b.width * 0.5 < ARENA.width * 0.5).length;
        const rightCount = aliveBricks.length - leftCount;
        targetX = leftCount <= rightCount ? ARENA.width * 0.2 : ARENA.width * 0.8;
      }
    }

    const dx = targetX - ball.x;
    const dy = ARENA.goalTopY - ball.y;
    const targetAngle = Math.max(-0.78, Math.min(0.78, Math.atan2(dx, Math.abs(dy))));
    const boostedSpeed = Math.min(
      ARENA.maxBallSpeed,
      Math.max(roomBaseSpeed + 160, ball.speed * 1.15 + 70),
    );

    ball.spin = 0;
    ball.isShockwaveCharged = true;
    ball.pierceBricksLeft = Math.max(
      ball.pierceBricksLeft,
      1 + Math.min(1, modifiers.shockwavePierceBonus),
    );
    ball.setVelocityFromAngle(boostedSpeed, targetAngle, -1);
    ball.consecutiveWallBounces = 0;
    rally.registerBounce(events, modifiers, 'skill');
  }

  private ensureVerticalProgress(ball: Ball): void {
    const speed = ball.speed;
    if (speed < 10) return;
    // Si la balle rebondit trop de fois sur les murs sans rien toucher, force un angle net
    if (ball.consecutiveWallBounces >= 4 || Math.abs(ball.vy) < speed * 0.28) {
      const dirY = Math.sign(ball.vy) || 1;
      const minVy = speed * 0.42;
      ball.vy = dirY * Math.max(Math.abs(ball.vy), minVy);
      const rem = Math.max(0, speed * speed - ball.vy * ball.vy);
      ball.vx = (Math.sign(ball.vx) || 1) * Math.sqrt(rem);
      if (ball.consecutiveWallBounces >= 4) {
        ball.consecutiveWallBounces = 0;
      }
    }
  }
}
