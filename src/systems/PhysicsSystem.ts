import { ARENA, type RelicModifiers } from '../engine/types';
import type { EventBus } from '../engine/EventBus';
import type { Ball } from '../entities/Ball';
import type { Paddle } from '../entities/Paddle';
import type { EnemyBoss } from '../entities/EnemyBoss';
import type { RallySystem } from './RallySystem';

export interface ActiveShockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  hasHitBall: boolean;
}

export interface PhysicsOutcome {
  perfectHitTriggered: boolean;
  playerMissed: boolean;
  bossDefeated: boolean;
  scoreDelta: number;
}

/**
 * Système physique sous-échantillonné (sub-stepping) :
 * - Aucun tunneling même à très haute vitesse de rallye
 * - Angle de rebond calculé selon la position d'impact sur la raquette (-1 à +1)
 * - Courbe latérale (spin) proportionnelle à la vélocité horizontale de la raquette
 * - Annulation de la courbe adverse + boost vitesse/dégâts sur Perfect Hit
 */
export class PhysicsSystem {
  private readonly maxBounceAngleRad = 1.06; // ~61° max depuis la verticale
  private readonly maxSpin = 1.95;

  step(
    dt: number,
    ball: Ball,
    paddle: Paddle,
    boss: EnemyBoss,
    rally: RallySystem,
    events: EventBus,
    modifiers: RelicModifiers,
    activeShockwaves: ActiveShockwave[],
    roomBaseSpeed: number,
  ): PhysicsOutcome {
    const outcome: PhysicsOutcome = {
      perfectHitTriggered: false,
      playerMissed: false,
      bossDefeated: false,
      scoreDelta: 0,
    };

    ball.updateTimers(dt);

    // Service en cours : la balle reste ancrée au-dessus de la raquette ou au centre
    if (ball.serveTimer > 0) {
      ball.serveTimer = Math.max(0, ball.serveTimer - dt);
      ball.x = paddle.x;
      ball.y = paddle.top - ball.radius - 18;
      if (ball.serveTimer === 0) {
        ball.launch(roomBaseSpeed, -1, 0.36);
      }
      return outcome;
    }

    // 1. Mise à jour des ondes de choc actives (compétence joueur)
    for (let i = activeShockwaves.length - 1; i >= 0; i--) {
      const wave = activeShockwaves[i];
      if (!wave) continue;
      wave.life -= dt;
      if (wave.life <= 0) {
        activeShockwaves.splice(i, 1);
        continue;
      }
      const progress = 1 - wave.life / wave.maxLife;
      const eased = 1 - Math.pow(1 - progress, 2.6);
      wave.radius = 22 + (wave.maxRadius - 22) * eased;

      if (!wave.hasHitBall) {
        const dist = Math.hypot(ball.x - wave.x, ball.y - wave.y);
        if (dist <= wave.radius + ball.radius) {
          wave.hasHitBall = true;
          this.applyShockwaveToBall(ball, boss, rally, events, modifiers, wave);
          outcome.scoreDelta += Math.round(35 * rally.multiplier);
        }
      }
    }

    // 2. Sous-échantillonnage physique pour éviter toute traversée à haute vitesse
    const subSteps = Math.max(2, Math.min(8, Math.ceil((ball.speed * dt) / 7)));
    const subDt = dt / subSteps;

    for (let s = 0; s < subSteps; s++) {
      // Effet de courbe (spin / accélération latérale perpendiculaire à la vitesse)
      if (Math.abs(ball.spin) > 0.01) {
        const speedBefore = ball.speed;
        const accelX = ball.spin * 460;
        ball.vx += accelX * subDt;
        // Préserve la vitesse totale pour que le spin courbe sans freiner/accélérer artificiellement
        const newSpeed = Math.hypot(ball.vx, ball.vy);
        if (newSpeed > 1) {
          const ratio = speedBefore / newSpeed;
          ball.vx *= ratio;
          ball.vy *= ratio;
        }
        // Évite les trajectoires quasi-horizontales infinies
        const minVy = speedBefore * 0.42;
        if (Math.abs(ball.vy) < minVy) {
          ball.vy = (Math.sign(ball.vy) || -1) * minVy;
          ball.vx = Math.sign(ball.vx) * Math.sqrt(Math.max(0, speedBefore * speedBefore - minVy * minVy));
        }
        ball.spin *= Math.exp(-0.38 * subDt);
      }

      ball.x += ball.vx * subDt;
      ball.y += ball.vy * subDt;

      // Murs latéraux
      if (ball.x - ball.radius <= ARENA.wallX) {
        ball.x = ARENA.wallX + ball.radius;
        ball.vx = Math.abs(ball.vx);
        ball.spin *= 0.85;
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

      // Collision avec la raquette joueur (balle descendante)
      if (
        ball.vy > 0 &&
        ball.y + ball.radius >= paddle.top &&
        ball.y - ball.radius <= paddle.bottom + 8 &&
        ball.x + ball.radius >= paddle.left - 3 &&
        ball.x - ball.radius <= paddle.right + 3
      ) {
        ball.y = paddle.top - ball.radius - 0.5;
        const impactFactor = Math.max(-1, Math.min(1, (ball.x - paddle.x) / (paddle.width * 0.5)));
        const isPerfect = paddle.isParryActive;
        const previousSpin = ball.spin;

        // Angle guidé par la position d'impact (-1 à +1)
        const angle = impactFactor * this.maxBounceAngleRad;

        // Vitesse progressive selon la tension du rallye et le Perfect Hit
        const rallySpeed = roomBaseSpeed + Math.min(460, rally.rallyCount * (18 + modifiers.rallySpeedBonus));
        let nextSpeed = Math.max(ball.speed * 1.035, rallySpeed);

        let spinApplied = 0;
        if (isPerfect) {
          // Perfect Hit : annule la courbe adverse + smash beaucoup plus rapide et puissant
          ball.spin = 0;
          ball.isPerfectCharged = true;
          nextSpeed = Math.min(ARENA.maxBallSpeed, nextSpeed * 1.24 + 90);
          outcome.perfectHitTriggered = true;
          outcome.scoreDelta += Math.round(90 * rally.multiplier);
        } else {
          // Spin proportionnel à la vélocité horizontale de la raquette à l'impact
          ball.isPerfectCharged = false;
          ball.isShockwaveCharged = false;
          const paddleSpin = (paddle.vx / 620) * 1.35;
          spinApplied = Math.max(-this.maxSpin, Math.min(this.maxSpin, paddleSpin));
          ball.spin = spinApplied;
          outcome.scoreDelta += Math.round(20 * rally.multiplier);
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
            bonusDamage: Math.round(14 * modifiers.perfectDamageMultiplier),
            rallyCount: rally.rallyCount,
          });
        }
        break;
      }

      // Collision avec le bouclier / raquette IA du boss (balle montante)
      if (
        ball.vy < 0 &&
        ball.y - ball.radius <= boss.bottom &&
        ball.y + ball.radius >= boss.top - 6 &&
        ball.x + ball.radius >= boss.left - 2 &&
        ball.x - ball.radius <= boss.right + 2
      ) {
        ball.y = boss.bottom + ball.radius + 0.5;
        const impactFactor = Math.max(-1, Math.min(1, (ball.x - boss.x) / (boss.width * 0.5)));
        const angle = impactFactor * 0.92;
        const enemySpin = Math.max(
          -this.maxSpin,
          Math.min(this.maxSpin, (boss.vx / 480) * boss.enemySpinFactor),
        );

        const wasPerfect = ball.isPerfectCharged;
        const wasShockwave = ball.isShockwaveCharged;
        const chipDamage =
          wasPerfect || wasShockwave
            ? Math.round(
                (10 + modifiers.baseDamageBonus * 0.5) *
                  rally.multiplier *
                  (wasPerfect ? modifiers.perfectDamageMultiplier : 1.15),
              )
            : 0;

        let appliedDmg = 0;
        if (chipDamage > 0) {
          appliedDmg = boss.applyDamage(chipDamage, true, ball.x);
          outcome.scoreDelta += appliedDmg * 5;
          if (boss.isDefeated) {
            outcome.bossDefeated = true;
          }
        } else {
          boss.shieldFlash = 0.18;
          boss.recoil = 4;
        }

        ball.shieldFlashTimer = 0.25;
        ball.isPerfectCharged = false;
        ball.isShockwaveCharged = false;
        ball.spin = enemySpin;
        const bounceSpeed = Math.min(ARENA.maxBallSpeed, Math.max(roomBaseSpeed, ball.speed * 0.98 + 14));
        ball.setVelocityFromAngle(bounceSpeed, angle, 1);

        rally.registerBounce(events, modifiers, 'shield');
        events.emit('onEnemyHit', {
          ball,
          boss,
          damage: appliedDmg,
          isShieldHit: true,
          isPerfect: wasPerfect,
          isShockwave: wasShockwave,
          remainingHp: boss.hp,
          maxHp: boss.maxHp,
          x: ball.x,
          y: boss.bottom,
        });

        if (outcome.bossDefeated) {
          break;
        }
        break;
      }

      // Zone de but ennemie (dégâts directs au boss !)
      if (ball.vy < 0 && ball.y - ball.radius <= ARENA.goalTopY) {
        ball.y = ARENA.goalTopY + ball.radius + 1;
        const wasPerfect = ball.isPerfectCharged;
        const wasShockwave = ball.isShockwaveCharged;
        const base = 18 + modifiers.baseDamageBonus;
        const perfMult = wasPerfect ? 1.75 * modifiers.perfectDamageMultiplier : 1;
        const waveMult = wasShockwave ? 1.35 : 1;
        const rawDamage = base * rally.multiplier * perfMult * waveMult;
        const appliedDmg = boss.applyDamage(rawDamage, false, ball.x);

        ball.isPerfectCharged = false;
        ball.isShockwaveCharged = false;
        ball.spin *= 0.25;
        ball.vy = Math.abs(ball.vy) * 0.92;
        outcome.scoreDelta += appliedDmg * 10;

        if (boss.isDefeated) {
          outcome.bossDefeated = true;
        }

        events.emit('onEnemyHit', {
          ball,
          boss,
          damage: appliedDmg,
          isShieldHit: false,
          isPerfect: wasPerfect,
          isShockwave: wasShockwave,
          remainingHp: boss.hp,
          maxHp: boss.maxHp,
          x: ball.x,
          y: ARENA.goalTopY,
        });
        break;
      }

      // Zone de but joueur (balle perdue -> dégâts + reset multiplicateur)
      if (ball.y - ball.radius > ARENA.goalBottomY) {
        outcome.playerMissed = true;
        break;
      }
    }

    return outcome;
  }

  private applyShockwaveToBall(
    ball: Ball,
    boss: EnemyBoss,
    rally: RallySystem,
    events: EventBus,
    modifiers: RelicModifiers,
    wave: ActiveShockwave,
  ): void {
    // Annule toute courbe ennemie et renvoie la balle vers un angle légèrement opposé au bouclier IA
    const openSideX = boss.x > ARENA.width * 0.5 ? ARENA.width * 0.24 : ARENA.width * 0.76;
    const dx = openSideX - ball.x;
    const dy = ARENA.goalTopY - ball.y;
    const targetAngle = Math.max(-0.78, Math.min(0.78, Math.atan2(dx, Math.abs(dy))));

    const boostedSpeed = Math.min(ARENA.maxBallSpeed, Math.max(ARENA.baseBallSpeed + 180, ball.speed * 1.18 + 80));
    ball.spin = 0;
    ball.isShockwaveCharged = true;
    ball.setVelocityFromAngle(boostedSpeed, targetAngle, -1);
    rally.registerBounce(events, modifiers, 'skill');

    // Note : on marque l'onde comme ayant intercepté la balle
    wave.hasHitBall = true;
  }
}
