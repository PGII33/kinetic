import { AudioSynth } from './AudioSynth';
import { EventBus } from './EventBus';
import { InputManager } from './InputManager';
import {
  ARENA,
  PALETTE,
  type GamePhase,
  type HudSnapshot,
  type RelicContext,
  type RelicModifiers,
  type RoomConfig,
} from './types';
import { Ball } from '../entities/Ball';
import { createRoomConfig, EnemyBoss } from '../entities/EnemyBoss';
import { Paddle } from '../entities/Paddle';
import { ParticleSystem } from '../systems/ParticleSystem';
import { PhysicsSystem, type ActiveShockwave } from '../systems/PhysicsSystem';
import { RallySystem } from '../systems/RallySystem';
import { createDefaultModifiers, RelicSystem } from '../systems/RelicSystem';

const BEST_SCORE_STORAGE_KEY = 'kinetic.bestScore.v1';

/**
 * Cœur du jeu Kinetic : boucle fixe découplée du rendu, gestion du DPR,
 * micro-freeze (hitstop 52 ms), screen shake, fond cyber-épuré et orchestration des systèmes.
 */
export class GameEngine {
  readonly events = new EventBus();
  private readonly audio = new AudioSynth();
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly input: InputManager;
  private readonly onHudUpdate: (snapshot: HudSnapshot) => void;

  private readonly ball = new Ball();
  private readonly paddle = new Paddle();
  private readonly boss = new EnemyBoss();
  private readonly physics = new PhysicsSystem();
  private readonly rally = new RallySystem();
  private readonly particles = new ParticleSystem();
  private readonly relics = new RelicSystem();

  private modifiers: RelicModifiers = createDefaultModifiers();
  private activeShockwaves: ActiveShockwave[] = [];

  private phase: GamePhase = 'title';
  private room = 1;
  private roomConfig: RoomConfig = createRoomConfig(1);
  private playerHp: number = ARENA.playerMaxHp;
  private score = 0;
  private bestScore = 0;
  private perfectCount = 0;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private elapsedTime = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private hudEmitTimer = 0;

  // Dimensions écran / transformation arène logique → pixels CSS
  private viewWidth = 0;
  private viewHeight = 0;
  private arenaScale = 1;
  private arenaOffsetX = 0;
  private arenaOffsetY = 0;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Impossible d’initialiser le contexte Canvas 2D.');
    }
    this.ctx = context;
    this.onHudUpdate = onHudUpdate;
    this.bestScore = this.loadBestScore();

    this.input = new InputManager(canvas, {
      onPauseToggle: () => this.togglePause(),
      onUserGesture: () => this.audio.unlock(),
    });

    this.wireCoreFeedbackListeners();
    this.setupRoom(1, false);
    this.handleResize();
    window.addEventListener('resize', this.handleResize);
    this.emitHudSnapshot();
    this.startLoop();
  }

  startNewRun(): void {
    this.audio.unlock();
    this.relics.reset();
    this.modifiers = createDefaultModifiers();
    this.rally.resetForRun();
    this.particles.clear();
    this.activeShockwaves = [];
    this.score = 0;
    this.perfectCount = 0;
    this.playerHp = ARENA.playerMaxHp;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.input.resetBuffers();
    this.setupRoom(1, true);
    this.phase = 'playing';
    this.emitHudSnapshot();
  }

  togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.emitHudSnapshot();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastTimestamp = performance.now();
      this.emitHudSnapshot();
    }
  }

  selectRelic(relicId: string): void {
    if (this.phase !== 'relic-draft') return;
    this.audio.unlock();
    const picked = this.relics.pickRelic(relicId, this.createRelicContext());
    if (!picked) return;

    this.paddle.syncWidth(this.modifiers.playerWidthBonus);
    this.setupRoom(this.room + 1, true);
    this.phase = 'playing';
    this.particles.emitRing(ARENA.width * 0.5, ARENA.height * 0.5, 240, PALETTE.cyan, 0.45, 3);
    this.emitHudSnapshot();
  }

  triggerParryFromUi(): void {
    this.input.triggerParry();
  }

  triggerSkillFromUi(): void {
    this.input.triggerSkill();
  }

  toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.emitHudSnapshot();
  }

  destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.handleResize);
    this.input.destroy();
    this.events.clear();
  }

  private createRelicContext(): RelicContext {
    return {
      events: this.events,
      modifiers: this.modifiers,
      healPlayer: (amount) => {
        this.playerHp = Math.min(ARENA.playerMaxHp, this.playerHp + amount);
      },
      addEnergy: (amount) => {
        this.rally.addEnergy(amount);
      },
      dealBonusBossDamage: (amount, label) => {
        if (this.phase !== 'playing' || this.boss.isDefeated) return;
        const dmg = this.boss.applyDamage(amount, true, this.boss.x);
        this.score += dmg * 6;
        this.particles.emitBurst(this.boss.x, this.boss.y, PALETTE.orange, 10, {
          speedMin: 80,
          speedMax: 240,
          size: 4.5,
        });
        this.particles.emitCallout(label, this.boss.x, this.boss.bottom + 24, PALETTE.orange, 13);
        if (this.boss.isDefeated) {
          this.handleRoomClear();
        }
      },
      pulseScreen: (strength, color) => {
        this.particles.pulseFlash(strength, color);
      },
      spawnFloatingText: (text, x, y, color) => {
        this.particles.emitCallout(text, x, y, color, 14);
      },
    };
  }

  /**
   * Abonne les retours audio et visuels (particules, shake, micro-freeze)
   * directement au bus d'événements pour garder la physique pure.
   */
  private wireCoreFeedbackListeners(): void {
    this.events.on('onPaddleHit', ({ ball, impactFactor, isPerfect }) => {
      if (isPerfect) return; // feedback enrichi dans onPerfectHit
      this.audio.playPaddleHit(this.rally.multiplier);
      const dir = -Math.PI * 0.5 + impactFactor * 0.5;
      this.particles.emitBurst(ball.x, ball.y + ball.radius, PALETTE.white, 9, {
        dirAngle: dir,
        spread: 1.4,
        speedMin: 80,
        speedMax: 230,
        size: 4,
      });
      this.addShake(2.8);
    });

    this.events.on('onPerfectHit', ({ ball, previousSpin }) => {
      this.perfectCount += 1;
      this.audio.playPerfectHit();
      // Micro-freeze (52 ms) + léger screen shake pour l'impact arcade
      this.hitstopTimer = ARENA.perfectHitstopMs / 1000;
      this.addShake(11);
      this.particles.pulseFlash(0.24, PALETTE.orange);
      this.particles.emitRing(ball.x, ball.y, 128, PALETTE.orange, 0.34, 4);
      this.particles.emitBurst(ball.x, ball.y, PALETTE.orange, 22, {
        speedMin: 140,
        speedMax: 440,
        size: 6,
        life: 0.44,
      });
      this.particles.emitBurst(ball.x, ball.y, PALETTE.white, 10, {
        speedMin: 110,
        speedMax: 300,
        size: 4,
        life: 0.32,
      });
      const label = Math.abs(previousSpin) > 0.35 ? 'PERFECT · BREAK!' : 'PERFECT!';
      this.particles.emitCallout(label, ball.x, ball.y - 34, PALETTE.orange, 17);
    });

    this.events.on('onWallBounce', ({ side, x, y }) => {
      this.audio.playWallBounce();
      const angle = side === 'left' ? 0 : Math.PI;
      const color = this.rally.energyRatio > 0.55 ? PALETTE.orange : PALETTE.white;
      this.particles.emitBurst(x, y, color, 6, {
        dirAngle: angle,
        spread: 1.5,
        speedMin: 60,
        speedMax: 185,
        size: 3.5,
        life: 0.24,
      });
      this.addShake(1.6);
    });

    this.events.on('onEnemyHit', ({ damage, isShieldHit, isPerfect, isShockwave, x, y }) => {
      if (isShieldHit) {
        this.audio.playShieldHit();
        const color = isPerfect || isShockwave ? PALETTE.orange : PALETTE.cyan;
        this.particles.emitBurst(x, y, color, isPerfect ? 14 : 8, {
          dirAngle: Math.PI * 0.5,
          spread: 1.7,
          speedMin: 80,
          speedMax: 250,
          size: 4.5,
        });
        if (damage > 0) {
          this.particles.emitCallout(`-${damage}`, x, y + 24, PALETTE.orange, 14);
          this.addShake(5.5);
        } else {
          this.addShake(2.2);
        }
        return;
      }

      // Impact direct sur la zone de but ennemie
      const heavy = isPerfect || isShockwave || damage >= 36;
      this.audio.playBossHit(heavy);
      this.addShake(heavy ? 10 : 6);
      this.particles.pulseFlash(heavy ? 0.2 : 0.11, heavy ? PALETTE.orange : PALETTE.cyan);
      this.particles.emitRing(x, y, heavy ? 145 : 95, heavy ? PALETTE.orange : PALETTE.cyan, 0.36, 3.5);
      this.particles.emitBurst(x, y, PALETTE.cyan, 18, {
        dirAngle: Math.PI * 0.5,
        spread: Math.PI * 0.9,
        speedMin: 120,
        speedMax: 380,
        size: 5.5,
      });
      if (heavy) {
        this.particles.emitBurst(x, y, PALETTE.orange, 12, {
          dirAngle: Math.PI * 0.5,
          spread: Math.PI * 0.85,
          speedMin: 130,
          speedMax: 360,
          size: 5,
        });
      }
      this.particles.emitCallout(`-${damage}`, x, y + 34, heavy ? PALETTE.orange : PALETTE.cyan, heavy ? 20 : 17);
    });

    this.events.on('onRallyThreshold', ({ threshold, multiplier }) => {
      this.audio.playRallyThreshold(threshold / ARENA.rallyThresholdStep);
      this.particles.emitRing(ARENA.width * 0.5, ARENA.height * 0.5, 220, PALETTE.orange, 0.42, 2.5);
      this.particles.emitCallout(
        `RALLY ${threshold} · x${multiplier.toFixed(2).replace(/\.00$/, '')}`,
        ARENA.width * 0.5,
        ARENA.height * 0.46,
        PALETTE.orange,
        18,
      );
    });

    this.events.on('onSkillUsed', ({ x, y, radius, hitBall }) => {
      this.audio.playShockwave();
      this.addShake(hitBall ? 8.5 : 4.5);
      this.particles.emitRing(x, y, radius, PALETTE.orange, ARENA.shockwaveDuration, 4);
      this.particles.emitBurst(x, y, PALETTE.orange, 16, {
        dirAngle: -Math.PI * 0.5,
        spread: Math.PI,
        speedMin: 120,
        speedMax: 340,
        size: 5,
      });
    });

    this.events.on('onPlayerHit', () => {
      this.audio.playPlayerHit();
      this.addShake(11);
      this.particles.pulseFlash(0.28, PALETTE.danger);
      this.particles.emitCallout('BRÈCHE -1 PV', ARENA.width * 0.5, ARENA.playerPaddleY - 48, PALETTE.danger, 17);
    });

    this.events.on('onRoomClear', () => {
      this.audio.playRoomClear();
      this.particles.pulseFlash(0.26, PALETTE.cyan);
      this.particles.emitRing(ARENA.width * 0.5, ARENA.goalTopY + 40, 290, PALETTE.cyan, 0.55, 4);
      this.particles.emitBurst(ARENA.width * 0.5, ARENA.goalTopY + 20, PALETTE.cyan, 28, {
        dirAngle: Math.PI * 0.5,
        spread: Math.PI,
        speedMin: 120,
        speedMax: 430,
        size: 6,
      });
    });
  }

  private setupRoom(roomNumber: number, resetServe: boolean): void {
    this.room = roomNumber;
    this.roomConfig = createRoomConfig(roomNumber);
    this.boss.configure(this.roomConfig);
    this.paddle.reset(this.modifiers.playerWidthBonus);
    this.activeShockwaves = [];
    if (resetServe) {
      this.ball.resetForServe(this.paddle.x, this.paddle.top - this.ball.radius - 18, 0.72);
    } else {
      // Sur l'écran titre, on anime une petite démo autonome discrète
      this.ball.resetForServe(ARENA.width * 0.5, ARENA.height * 0.52, 0);
      this.ball.launch(440, -1, 0.45);
    }
  }

  private startLoop(): void {
    this.lastTimestamp = performance.now();
    const tick = (now: number): void => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTimestamp) / 1000));
      this.lastTimestamp = now;
      this.elapsedTime += rawDt;

      this.update(rawDt);
      this.render();

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private update(dt: number): void {
    // Décroissance douce du screen shake même pendant un hitstop
    if (this.shakeIntensity > 0) {
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 38);
    }

    if (this.phase === 'title') {
      this.updateTitleDemo(dt);
      return;
    }

    if (this.phase !== 'playing') {
      this.particles.update(dt * 0.4);
      return;
    }

    // Micro-freeze (40–60 ms) sur les Perfect Hits
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.particles.update(dt * 0.25);
      return;
    }

    const inputState = this.input.poll(dt);

    // 1. Déplacement raquette + parade/smash (150 ms)
    this.paddle.update(dt, inputState);
    if (inputState.parryPressed) {
      const activated = this.paddle.tryActivateParry(this.modifiers.parryWindowBonusMs);
      this.input.consumeParry();
      if (activated) {
        this.particles.emitRing(this.paddle.x, this.paddle.y, 44, PALETTE.orange, 0.16, 2);
      } else {
        this.audio.playParryWhiff();
      }
    }

    // 2. Compétence active (onde de choc) via Énergie de Rallye
    this.rally.update(dt);
    if (inputState.skillPressed) {
      this.input.consumeSkill();
      const spent = this.rally.consumeSkill(this.modifiers);
      if (spent > 0) {
        const radius = ARENA.shockwaveMaxRadius + this.modifiers.shockwaveRadiusBonus;
        const wave: ActiveShockwave = {
          x: this.paddle.x,
          y: this.paddle.y - 8,
          radius: 24,
          maxRadius: radius,
          life: ARENA.shockwaveDuration,
          maxLife: ARENA.shockwaveDuration,
          hasHitBall: false,
        };
        this.activeShockwaves.push(wave);

        const immediateHit = Math.hypot(this.ball.x - wave.x, this.ball.y - wave.y) <= radius * 0.65;
        this.events.emit('onSkillUsed', {
          energySpent: spent,
          remainingEnergy: this.rally.energy,
          x: wave.x,
          y: wave.y,
          radius,
          hitBall: immediateHit,
        });
      }
    }

    // 3. IA du boss en haut
    this.boss.update(dt, this.ball);

    // 4. Simulation physique sous-échantillonnée
    const outcome = this.physics.step(
      dt,
      this.ball,
      this.paddle,
      this.boss,
      this.rally,
      this.events,
      this.modifiers,
      this.activeShockwaves,
      this.roomConfig.baseBallSpeed,
    );

    if (outcome.scoreDelta > 0) {
      this.score += outcome.scoreDelta;
      this.saveBestScore();
    }

    this.ball.recordTrailSample(this.rally.energyRatio);
    this.particles.update(dt);

    // 5. Conséquences de salle
    if (outcome.bossDefeated) {
      this.handleRoomClear();
    } else if (outcome.playerMissed) {
      this.handlePlayerMiss();
    }

    // 6. Mise à jour HUD cadencée (~30 Hz) pour limiter les writes DOM
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.032) {
      this.hudEmitTimer = 0;
      this.emitHudSnapshot();
    }
  }

  private updateTitleDemo(dt: number): void {
    // Mouvement fluide de fond pour rendre l'écran titre vivant dès le chargement
    const demoTargetX = this.ball.x;
    this.paddle.x += (demoTargetX - this.paddle.x) * (1 - Math.exp(-8 * dt));
    const minX = ARENA.wallX + this.paddle.width * 0.5 + 8;
    const maxX = ARENA.width - ARENA.wallX - this.paddle.width * 0.5 - 8;
    this.paddle.x = Math.max(minX, Math.min(maxX, this.paddle.x));

    this.boss.update(dt, this.ball);

    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;

    if (this.ball.x - this.ball.radius <= ARENA.wallX) {
      this.ball.x = ARENA.wallX + this.ball.radius;
      this.ball.vx = Math.abs(this.ball.vx);
      this.particles.emitBurst(this.ball.x, this.ball.y, PALETTE.white, 4, { size: 3 });
    } else if (this.ball.x + this.ball.radius >= ARENA.width - ARENA.wallX) {
      this.ball.x = ARENA.width - ARENA.wallX - this.ball.radius;
      this.ball.vx = -Math.abs(this.ball.vx);
      this.particles.emitBurst(this.ball.x, this.ball.y, PALETTE.white, 4, { size: 3 });
    }

    if (this.ball.y - this.ball.radius <= this.boss.bottom && this.ball.vy < 0) {
      this.ball.y = this.boss.bottom + this.ball.radius;
      this.ball.vy = Math.abs(this.ball.vy);
      this.boss.shieldFlash = 0.16;
      this.particles.emitBurst(this.ball.x, this.ball.y, PALETTE.cyan, 6, { size: 3.5 });
    } else if (this.ball.y + this.ball.radius >= this.paddle.top && this.ball.vy > 0) {
      this.ball.y = this.paddle.top - this.ball.radius;
      this.ball.vy = -Math.abs(this.ball.vy);
      this.paddle.triggerImpactRecoil(false);
      this.particles.emitBurst(this.ball.x, this.ball.y, PALETTE.orange, 6, { size: 3.5 });
    }

    this.ball.recordTrailSample(0.45);
    this.particles.update(dt);
  }

  private handlePlayerMiss(): void {
    this.playerHp = Math.max(0, this.playerHp - 1);
    const { previousRally, previousMultiplier } = this.rally.resetComboOnPlayerHit();
    this.events.emit('onPlayerHit', {
      remainingHp: this.playerHp,
      maxHp: ARENA.playerMaxHp,
      previousRally,
      previousMultiplier,
    });

    if (this.playerHp <= 0) {
      this.saveBestScore();
      this.phase = 'gameover';
      this.emitHudSnapshot();
      return;
    }

    this.ball.resetForServe(this.paddle.x, this.paddle.top - this.ball.radius - 18, 0.78);
    this.emitHudSnapshot();
  }

  private handleRoomClear(): void {
    this.score += 250 * this.room;
    this.saveBestScore();
    this.events.emit('onRoomClear', {
      room: this.room,
      bossName: this.boss.name,
      score: this.score,
    });
    this.relics.rollDraft();
    this.phase = 'relic-draft';
    this.input.resetBuffers();
    this.emitHudSnapshot();
  }

  private addShake(amount: number): void {
    this.shakeIntensity = Math.min(16, Math.max(this.shakeIntensity, amount));
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.save();

    // Fond global mat très sombre
    ctx.fillStyle = PALETTE.bg;
    ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);

    // Transformation vers l'arène logique 540×960 centrée + screen shake
    const shakeX = this.shakeIntensity > 0 ? (Math.random() * 2 - 1) * this.shakeIntensity : 0;
    const shakeY = this.shakeIntensity > 0 ? (Math.random() * 2 - 1) * this.shakeIntensity : 0;
    ctx.translate(this.arenaOffsetX + shakeX * this.arenaScale, this.arenaOffsetY + shakeY * this.arenaScale);
    ctx.scale(this.arenaScale, this.arenaScale);

    this.renderArenaBackground(ctx);
    this.renderShockwaves(ctx);
    this.boss.render(ctx, this.elapsedTime);
    this.paddle.render(ctx, this.rally.energyRatio);
    this.ball.render(ctx, this.rally.energyRatio, this.elapsedTime);
    this.particles.render(ctx);

    ctx.restore();
  }

  private renderArenaBackground(ctx: CanvasRenderingContext2D): void {
    const innerLeft = ARENA.wallX;
    const innerRight = ARENA.width - ARENA.wallX;
    const innerWidth = innerRight - innerLeft;

    // 1. Grille géométrique subtile
    ctx.save();
    ctx.beginPath();
    ctx.rect(innerLeft, ARENA.goalTopY, innerWidth, ARENA.goalBottomY - ARENA.goalTopY);
    ctx.clip();

    const step = 36;
    ctx.strokeStyle = PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = innerLeft + step; x < innerRight; x += step) {
      ctx.moveTo(x, ARENA.goalTopY);
      ctx.lineTo(x, ARENA.goalBottomY);
    }
    for (let y = ARENA.goalTopY + step; y < ARENA.goalBottomY; y += step) {
      ctx.moveTo(innerLeft, y);
      ctx.lineTo(innerRight, y);
    }
    ctx.stroke();

    // Ligne médiane et cercle central minimalistes
    const midY = (ARENA.goalTopY + ARENA.goalBottomY) * 0.5;
    ctx.strokeStyle = PALETTE.gridMajor;
    ctx.setLineDash([8, 10]);
    ctx.beginPath();
    ctx.moveTo(innerLeft, midY);
    ctx.lineTo(innerRight, midY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(ARENA.width * 0.5, midY, 64, 0, Math.PI * 2);
    ctx.stroke();

    // Filigrane géant discret du multiplicateur au centre quand le rallye chauffe
    if (this.phase === 'playing' && this.rally.rallyCount >= 3) {
      const heat = this.rally.energyRatio;
      ctx.save();
      ctx.font = '800 84px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.orange;
      ctx.globalAlpha = 0.05 + heat * 0.09;
      ctx.fillText(`x${this.rally.multiplier.toFixed(1).replace(/\.0$/, '')}`, ARENA.width * 0.5, midY);
      ctx.restore();
    }

    // Lueur orange subtile derrière la zone joueur quand l'onde de choc est prête
    const skillReady = this.rally.canUseSkill(this.modifiers);
    if (this.phase === 'playing' && skillReady) {
      const g = ctx.createLinearGradient(0, ARENA.goalBottomY - 90, 0, ARENA.goalBottomY);
      g.addColorStop(0, 'rgba(249, 115, 22, 0)');
      g.addColorStop(1, 'rgba(249, 115, 22, 0.14)');
      ctx.fillStyle = g;
      ctx.fillRect(innerLeft, ARENA.goalBottomY - 90, innerWidth, 90);
    }

    ctx.restore();

    // 2. Murs latéraux cyber-épurés (s'illuminent légèrement selon la tension)
    const wallGlow = this.rally.energyRatio;
    ctx.save();
    ctx.strokeStyle = wallGlow > 0.65 ? 'rgba(249, 115, 22, 0.55)' : 'rgba(248, 250, 252, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(innerLeft, ARENA.goalTopY);
    ctx.lineTo(innerLeft, ARENA.goalBottomY);
    ctx.moveTo(innerRight, ARENA.goalTopY);
    ctx.lineTo(innerRight, ARENA.goalBottomY);
    ctx.stroke();

    // Ligne de but joueur discrète en bas
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.2)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.moveTo(innerLeft, ARENA.goalBottomY);
    ctx.lineTo(innerRight, ARENA.goalBottomY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  private renderShockwaves(ctx: CanvasRenderingContext2D): void {
    for (const wave of this.activeShockwaves) {
      const alpha = Math.max(0, wave.life / wave.maxLife);
      ctx.save();
      ctx.strokeStyle = PALETTE.orange;
      ctx.shadowColor = PALETTE.orange;
      ctx.shadowBlur = 18;
      ctx.lineWidth = 5 * alpha;
      ctx.globalAlpha = alpha * 0.9;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius, Math.PI, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = alpha * 0.28;
      ctx.fillStyle = PALETTE.orange;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private readonly handleResize = (): void => {
    const parent = this.canvas.parentElement;
    const width = parent ? parent.clientWidth : window.innerWidth;
    const height = parent ? parent.clientHeight : window.innerHeight;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);

    this.viewWidth = width;
    this.viewHeight = height;
    this.canvas.width = Math.max(1, Math.round(width * dpr));
    this.canvas.height = Math.max(1, Math.round(height * dpr));
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const scaleX = width / ARENA.width;
    const scaleY = height / ARENA.height;
    this.arenaScale = Math.min(scaleX, scaleY);
    this.arenaOffsetX = (width - ARENA.width * this.arenaScale) * 0.5;
    this.arenaOffsetY = (height - ARENA.height * this.arenaScale) * 0.5;

    this.input.setViewportTransform(this.arenaScale, this.arenaOffsetX);
  };

  private emitHudSnapshot(): void {
    const cost = this.rally.getSkillCost(this.modifiers);
    this.onHudUpdate({
      phase: this.phase,
      room: this.room,
      bossName: this.boss.name,
      bossSubtitle: this.boss.subtitle,
      bossHp: this.boss.hp,
      bossMaxHp: this.boss.maxHp,
      playerHp: this.playerHp,
      playerMaxHp: ARENA.playerMaxHp,
      score: this.score,
      bestScore: this.bestScore,
      rallyCount: this.rally.rallyCount,
      maxRally: this.rally.maxRally,
      multiplier: this.rally.multiplier,
      energy: this.rally.energy,
      maxEnergy: this.rally.maxEnergy,
      shockwaveCost: cost,
      parryReadyRatio: this.paddle.parryReadyRatio,
      parryActive: this.paddle.isParryActive,
      skillReady: this.rally.canUseSkill(this.modifiers),
      skillCooldownRatio: this.rally.skillCooldownRatio,
      perfectCount: this.perfectCount,
      relics: this.relics.summaries,
      draftOptions: this.relics.draftOptions,
      muted: this.audio.isMuted,
    });
  }

  private loadBestScore(): number {
    try {
      const raw = localStorage.getItem(BEST_SCORE_STORAGE_KEY);
      const parsed = raw ? Number(raw) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
    } catch {
      return 0;
    }
  }

  private saveBestScore(): void {
    if (this.score <= this.bestScore) return;
    this.bestScore = this.score;
    try {
      localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(this.bestScore));
    } catch {
      // Ignore les erreurs de stockage privé
    }
  }
}
