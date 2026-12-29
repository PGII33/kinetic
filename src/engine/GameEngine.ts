import { AudioSynth } from './AudioSynth';
import { BiomeRenderer } from './BiomeRenderer';
import { EventBus } from './EventBus';
import { InputManager } from './InputManager';
import {
  ARENA,
  PALETTE,
  type AltarOption,
  type GamePhase,
  type HudSnapshot,
  type MetaUpgradeId,
  type NextRoomPreview,
  type RelicContext,
  type RelicModifiers,
  type RoomConfig,
  type RoomKind,
  type RunRewardSummary,
} from './types';
import { Ball } from '../entities/Ball';
import {
  createRoomConfig,
  EnemyBoss,
  getNextRoomChoices,
  getNextRoomPreview,
  getSectorNodeKinds,
} from '../entities/EnemyBoss';
import { Paddle } from '../entities/Paddle';
import { AchievementSystem } from '../systems/AchievementSystem';
import { ArenaHazards } from '../systems/ArenaHazards';
import { MetaSystem } from '../systems/MetaSystem';
import { ParticleSystem } from '../systems/ParticleSystem';
import { PhysicsSystem, type ActiveShockwave } from '../systems/PhysicsSystem';
import { RallySystem } from '../systems/RallySystem';
import { createDefaultModifiers, RelicSystem } from '../systems/RelicSystem';

/**
 * Cœur du jeu Kinetic :
 * - Boucle fixe découplée du rendu, gestion du DPR, hitstop, screen shake
 * - Secteurs de 4 salles variées (Duel, Brèche, Essaim, Coffre, Élite, Boss)
 * - 5 biomes visuels procéduraux + modificateurs d'arène (bumpers, porte turbo, flux, cibles ◇)
 * - Multi-balles, briques cassables, sbires à PV, méta-progression persistante (Forge)
 */
export class GameEngine {
  readonly events = new EventBus();
  private readonly audio = new AudioSynth();
  private readonly meta = new MetaSystem();
  private readonly achievements = new AchievementSystem();
  private readonly biomes = new BiomeRenderer();
  private readonly hazards = new ArenaHazards();
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly input: InputManager;
  private readonly onHudUpdate: (snapshot: HudSnapshot) => void;

  private balls: Ball[] = [new Ball('main')];
  private readonly paddle = new Paddle();
  private readonly boss = new EnemyBoss();
  private readonly physics = new PhysicsSystem();
  private readonly rally = new RallySystem();
  private readonly particles = new ParticleSystem();
  private readonly relics = new RelicSystem();

  private modifiers: RelicModifiers = createDefaultModifiers();
  private activeShockwaves: ActiveShockwave[] = [];

  private phase: GamePhase = 'title';
  private returnPhaseFromSub: 'title' | 'paused' | 'gameover' = 'title';
  private room = 1;
  private roomsCleared = 0;
  private roomConfig: RoomConfig = createRoomConfig(1);
  private playerMaxHp: number = ARENA.basePlayerMaxHp;
  private playerHp: number = ARENA.basePlayerMaxHp;
  private playerInvulnTimer = 0;

  private score = 0;
  private runShardsEarned = 0;
  private perfectCount = 0;
  private bricksBroken = 0;
  private minionsBroken = 0;
  private lastRunReward: RunRewardSummary | null = null;

  private koTransitionTimer = 0;
  private koBannerText: string | null = null;
  private bossIntroBannerTimer = 0;
  private biomeTransitionTimer = 0;
  private victoryShownThisRun = false;
  private victoryBonusShards = 0;

  private nextRoomChoices: NextRoomPreview[] = [];
  private selectedNextRoomKind: RoomKind | null = null;
  private chosenMidKindForSector: RoomKind | null = null;
  private chosenStep3KindForSector: RoomKind | null = null;
  private tookDamageInCurrentRoom = false;
  private achievementToast: string | null = null;
  private achievementToastTimer = 0;

  private hintUsedParry = false;
  private hintUsedShockwave = false;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private elapsedTime = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private hudEmitTimer = 0;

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

    this.input = new InputManager(canvas, {
      onPauseToggle: () => this.togglePause(),
      onUserGesture: () => this.audio.unlock(),
    });

    this.wireCoreFeedbackListeners();
    this.audio.setMuted(this.meta.muted);
    this.playerMaxHp = this.meta.startingMaxHp;
    this.playerHp = this.playerMaxHp;
    this.setupRoom(1, false);
    this.handleResize();
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleMenuKeydown);
    this.emitHudSnapshot();
    this.startLoop();
  }

  startNewRun(): void {
    this.audio.unlock();
    this.relics.reset();
    this.modifiers = createDefaultModifiers({
      paddleWidthBonus: this.meta.paddleWidthBonus,
      parryWindowBonusMs: this.meta.parryWindowBonusMs,
      energyGainBonus: this.meta.energyGainBonus,
      shockwaveRadiusBonus: this.meta.shockwaveRadiusBonus,
      shockwaveCostDiscount: this.meta.shockwaveCostDiscount,
    });
    this.rally.resetForRun(this.meta.startingEnergy);
    this.particles.clear();
    this.activeShockwaves = [];

    this.playerMaxHp = this.meta.startingMaxHp;
    this.playerHp = this.playerMaxHp;
    this.playerInvulnTimer = 0;
    this.roomsCleared = 0;
    this.score = 0;
    this.runShardsEarned = 0;
    this.perfectCount = 0;
    this.bricksBroken = 0;
    this.minionsBroken = 0;
    this.lastRunReward = null;
    this.koTransitionTimer = 0;
    this.koBannerText = null;
    this.victoryShownThisRun = false;
    this.victoryBonusShards = 0;
    this.nextRoomChoices = [];
    this.selectedNextRoomKind = null;
    this.chosenMidKindForSector = null;
    this.chosenStep3KindForSector = null;
    this.tookDamageInCurrentRoom = false;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.hintUsedParry = this.meta.tutorialDismissed;
    this.hintUsedShockwave = this.meta.tutorialDismissed;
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
    } else if (this.phase === 'guide' || this.phase === 'shop') {
      this.closeSubOverlay();
    }
  }

  openShop(from: 'title' | 'gameover' | 'paused' = 'title'): void {
    this.audio.unlock();
    this.returnPhaseFromSub = from;
    this.phase = 'shop';
    this.emitHudSnapshot();
  }

  openGuide(from: 'title' | 'paused' = 'title'): void {
    this.audio.unlock();
    this.returnPhaseFromSub = from;
    this.phase = 'guide';
    this.emitHudSnapshot();
  }

  closeSubOverlay(): void {
    this.phase = this.returnPhaseFromSub;
    this.lastTimestamp = performance.now();
    this.emitHudSnapshot();
  }

  returnToTitle(): void {
    this.setupRoom(1, false);
    this.phase = 'title';
    this.koTransitionTimer = 0;
    this.koBannerText = null;
    this.emitHudSnapshot();
  }

  buyMetaUpgrade(id: MetaUpgradeId): void {
    this.audio.unlock();
    const ok = this.meta.purchaseUpgrade(id);
    if (ok) {
      if (this.phase === 'title' || this.phase === 'shop' || this.phase === 'gameover') {
        this.playerMaxHp = this.meta.startingMaxHp;
        this.playerHp = this.playerMaxHp;
      }
      this.audio.playUpgradeBuy();
      this.handleAchievementUnlocks(this.achievements.syncUpgradesCount(this.meta.totalUpgradeLevels));
      this.emitHudSnapshot();
    }
  }

  selectAltarOption(optionId: AltarOption['id']): void {
    if (this.phase !== 'altar') return;
    this.audio.unlock();

    if (optionId === 'heal') {
      if (this.playerHp < this.playerMaxHp) {
        this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 1);
      } else {
        this.rally.addEnergy(100);
      }
      this.audio.playShardPickup();
    } else if (optionId === 'blood-pact') {
      if (this.playerHp <= 1) return;
      this.playerHp = Math.max(1, this.playerHp - 1);
      const gained = this.meta.awardShards(Math.round(35 * this.meta.shardMultiplier));
      this.runShardsEarned += gained;
      this.rally.addEnergy(100);
      // Offre aussi un bonus gratuit immédiatement
      this.relics.rollDraft(false);
      const free = this.relics.draftOptions[0];
      if (free) {
        this.relics.pickRelic(free.id, this.createRelicContext());
        this.paddle.syncWidth(this.modifiers.playerWidthBonus);
      }
      this.audio.playBossKO();
    } else {
      const gained = this.meta.awardShards(Math.round(18 * this.meta.shardMultiplier));
      this.runShardsEarned += gained;
      this.rally.addEnergy(100);
      this.audio.playUpgradeBuy();
    }

    // Passe directement au Boss de secteur !
    this.setupRoom(this.room + 1, true);
    this.phase = 'playing';
    this.particles.emitRing(ARENA.width * 0.5, ARENA.height * 0.5, 250, PALETTE.orange, 0.45, 3.5);
    this.emitHudSnapshot();
  }

  selectNextRoomKind(kind: RoomKind): void {
    if (this.phase !== 'relic-draft') return;
    if (!this.nextRoomChoices.some((c) => c.roomKind === kind)) return;
    this.selectedNextRoomKind = kind;
    this.emitHudSnapshot();
  }

  selectRelic(relicId: string): void {
    if (this.phase !== 'relic-draft') return;
    this.audio.unlock();
    const picked = this.relics.pickRelic(relicId, this.createRelicContext());
    if (!picked) return;

    this.paddle.syncWidth(this.modifiers.playerWidthBonus);
    const nextRoom = this.room + 1;
    const nextStep = ((nextRoom - 1) % ARENA.roomsPerSector) + 1;
    const override = nextStep === 2 || nextStep === 3 ? this.selectedNextRoomKind : null;
    if (nextStep === 1) {
      this.chosenMidKindForSector = null;
      this.chosenStep3KindForSector = null;
    } else if (nextStep === 2 && override) {
      this.chosenMidKindForSector = override;
    } else if (nextStep === 3 && override) {
      this.chosenStep3KindForSector = override;
    }
    this.nextRoomChoices = [];
    this.selectedNextRoomKind = null;

    this.setupRoom(nextRoom, true, override);
    if (this.roomConfig.roomKind === 'altar') {
      this.phase = 'altar';
      this.koBannerText = null;
      this.emitHudSnapshot();
      return;
    }
    this.phase = 'playing';
    this.koBannerText = null;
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
    const muted = this.audio.toggleMute();
    this.meta.setMuted(muted);
    this.emitHudSnapshot();
  }

  toggleReducedMotion(): void {
    this.meta.toggleReducedMotion();
    this.shakeIntensity = 0;
    this.emitHudSnapshot();
  }

  resetAllProgress(): void {
    this.meta.resetAll();
    this.achievements.reset();
    this.audio.setMuted(false);
    this.playerMaxHp = this.meta.startingMaxHp;
    this.playerHp = this.playerMaxHp;
    this.emitHudSnapshot();
  }

  continueInfinite(): void {
    if (this.phase !== 'victory') return;
    this.audio.unlock();
    this.relics.rollDraft(this.playerHp < this.playerMaxHp);
    const choices = getNextRoomChoices(this.room + 1);
    this.nextRoomChoices = choices;
    this.selectedNextRoomKind = choices[0]?.roomKind ?? null;
    this.phase = 'relic-draft';
    this.emitHudSnapshot();
  }

  destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleMenuKeydown);
    this.input.destroy();
    this.events.clear();
  }

  private readonly handleMenuKeydown = (ev: KeyboardEvent): void => {
    const key = ev.key;
    if (ev.repeat) return;

    if (this.phase === 'title' && (key === 'Enter' || key === ' ')) {
      ev.preventDefault();
      this.startNewRun();
      return;
    }
    if (this.phase === 'gameover' && key === 'Enter') {
      ev.preventDefault();
      this.startNewRun();
      return;
    }
    if (this.phase === 'relic-draft' && (key === '1' || key === '2' || key === '3')) {
      const idx = Number(key) - 1;
      const opt = this.relics.draftOptions[idx];
      if (opt) {
        ev.preventDefault();
        this.selectRelic(opt.id);
      }
      return;
    }
    if (this.phase === 'altar' && (key === '1' || key === '2' || key === '3')) {
      const opts = this.getAltarOptions();
      const picked = opts[Number(key) - 1];
      if (picked && !picked.disabled) {
        ev.preventDefault();
        this.selectAltarOption(picked.id);
      }
    }
  };

  private createRelicContext(): RelicContext {
    return {
      events: this.events,
      modifiers: this.modifiers,
      healPlayer: (amount) => {
        const before = this.playerHp;
        this.playerHp = Math.min(this.playerMaxHp, this.playerHp + amount);
        if (this.playerHp > before) {
          this.particles.emitCallout('+1 PV', this.paddle.x, this.paddle.y - 38, PALETTE.ally, 15);
        }
      },
      addEnergy: (amount) => {
        this.rally.addEnergy(amount);
      },
      awardShards: (amount, x, y) => {
        const gained = this.meta.awardShards(Math.round(amount * this.meta.shardMultiplier));
        if (gained > 0) {
          this.runShardsEarned += gained;
          this.particles.emitCallout(`+${gained} ◇`, x, y - 16, PALETTE.shard, 12);
        }
      },
      spawnAllyBall: (x, y) => this.spawnAllyBall(x, y),
      damageNearestBrick: (amount, label) => {
        const living = this.boss.bricks.filter((b) => b.hp > 0);
        if (living.length === 0) return false;
        const target = living[Math.floor(Math.random() * living.length)]!;
        const { destroyed, chainHits } = this.boss.damageBrick(
          target,
          amount,
          this.modifiers.explosiveDamageBonus,
        );
        if (destroyed) this.bricksBroken += 1;
        const cx = target.x + target.width * 0.5;
        const cy = target.y + target.height * 0.5;
        this.audio.playBrickHit(destroyed, target.kind === 'explosive');
        this.particles.emitBurst(cx, cy, PALETTE.orange, destroyed ? 10 : 6, {
          speedMin: 70,
          speedMax: 220,
          size: 4,
        });
        this.particles.emitCallout(label, cx, cy, PALETTE.orange, 12);
        for (const ch of chainHits) {
          if (ch.destroyed) this.bricksBroken += 1;
          this.particles.emitBurst(
            ch.brick.x + ch.brick.width * 0.5,
            ch.brick.y + ch.brick.height * 0.5,
            PALETTE.orange,
            8,
            { size: 4 },
          );
        }
        return true;
      },
      pulseScreen: (strength, color) => {
        this.particles.pulseFlash(strength, color);
      },
      spawnFloatingText: (text, x, y, color) => {
        this.particles.emitCallout(text, x, y, color, 14);
      },
    };
  }

  private spawnAllyBall(x: number, y: number): boolean {
    const allyCount = this.balls.filter((b) => !b.dead && b.kind === 'ally').length;
    if (allyCount >= ARENA.maxAllyBalls || this.balls.length >= ARENA.maxTotalBalls) {
      return false;
    }
    const ball = new Ball('ally');
    ball.x = Math.max(ARENA.wallX + 18, Math.min(ARENA.width - ARENA.wallX - 18, x));
    ball.y = y;
    const angle = (Math.random() * 2 - 1) * 0.55;
    ball.setVelocityFromAngle(this.roomConfig.baseBallSpeed * 0.96, angle, -1);
    this.balls.push(ball);
    this.particles.emitRing(ball.x, ball.y, 44, PALETTE.ally, 0.24, 2);
    return true;
  }

  private spawnHostileBall(): void {
    if (this.balls.length >= ARENA.maxTotalBalls) return;
    const ball = new Ball('hostile');
    ball.x = this.boss.x;
    ball.y = this.boss.bottom + ball.radius + 10;
    const angle = (Math.random() * 2 - 1) * 0.48;
    ball.setVelocityFromAngle(this.roomConfig.baseBallSpeed * 0.92, angle, 1);
    this.balls.push(ball);

    this.audio.playBossSpawnBall();
    this.particles.emitRing(ball.x, ball.y, 70, PALETTE.danger, 0.34, 3);
    this.particles.emitCallout('MULTI-BALLE !', ball.x, ball.y + 30, PALETTE.danger, 14);
    this.events.emit('onBossSpawnBall', { boss: this.boss, x: ball.x, y: ball.y });
  }

  private wireCoreFeedbackListeners(): void {
    this.events.on('onPaddleHit', ({ ball, impactFactor, isPerfect }) => {
      if (isPerfect) return;
      this.audio.playPaddleHit(this.rally.multiplier);
      const dir = -Math.PI * 0.5 + impactFactor * 0.5;
      this.particles.emitBurst(ball.x, ball.y + ball.radius, PALETTE.white, 8, {
        dirAngle: dir,
        spread: 1.4,
        speedMin: 80,
        speedMax: 220,
        size: 3.8,
      });
      this.addShake(2.4);
    });

    this.events.on('onPerfectHit', ({ ball, previousSpin }) => {
      this.perfectCount += 1;
      this.handleAchievementUnlocks(this.achievements.increment('totalPerfects', 1));
      this.hintUsedParry = true;
      if (this.hintUsedParry && this.hintUsedShockwave) {
        this.meta.dismissTutorial();
      }
      this.audio.playPerfectHit();
      this.hitstopTimer = ARENA.perfectHitstopMs / 1000;
      this.addShake(10);
      this.particles.pulseFlash(0.2, PALETTE.orange);
      this.particles.emitRing(ball.x, ball.y, 122, PALETTE.orange, 0.34, 4);
      this.particles.emitBurst(ball.x, ball.y, PALETTE.orange, 18, {
        speedMin: 130,
        speedMax: 420,
        size: 5.5,
        life: 0.42,
      });
      const label = Math.abs(previousSpin) > 0.35 ? 'PARFAIT · BRISE-COURBE' : 'PARFAIT !';
      this.particles.emitCallout(label, ball.x, ball.y - 34, PALETTE.orange, 15);
    });

    this.events.on('onWallBounce', ({ side, x, y }) => {
      this.audio.playWallBounce();
      const angle = side === 'left' ? 0 : Math.PI;
      const color = this.rally.energyRatio > 0.55 ? PALETTE.orange : PALETTE.white;
      this.particles.emitBurst(x, y, color, 5, {
        dirAngle: angle,
        spread: 1.4,
        speedMin: 60,
        speedMax: 175,
        size: 3.2,
        life: 0.22,
      });
      this.addShake(1.3);
    });

    this.events.on('onBumperHit', ({ x, y }) => {
      this.audio.playBumperHit();
      this.particles.emitRing(x, y, 58, PALETTE.violet, 0.24, 3);
      this.particles.emitBurst(x, y, PALETTE.violet, 10, {
        speedMin: 90,
        speedMax: 260,
        size: 4,
      });
      this.addShake(3.2);
    });

    this.events.on('onBoostGate', ({ x, y }) => {
      this.audio.playBoostGate();
      this.particles.emitRing(x, y, 76, PALETTE.orange, 0.28, 3);
      this.particles.emitCallout('TURBO !', x, y - 20, PALETTE.orange, 13);
      this.addShake(2.8);
    });

    this.events.on('onShardTargetHit', ({ value, x, y }) => {
      this.audio.playShardPickup();
      this.particles.emitRing(x, y, 52, PALETTE.shard, 0.28, 2.5);
      this.particles.emitBurst(x, y, PALETTE.shard, 12, {
        speedMin: 80,
        speedMax: 250,
        size: 4.5,
      });
      this.particles.emitCallout(`+${value} ◇`, x, y - 16, PALETTE.shard, 14);
    });

    this.events.on('onBrickHit', ({ destroyed, isExplosive, isCore, isPerfect, isShockwave, x, y }) => {
      this.audio.playBrickHit(destroyed, isExplosive);
      const color = isCore
        ? PALETTE.shard
        : isExplosive
          ? PALETTE.orange
          : isShockwave || isPerfect
            ? PALETTE.orange
            : PALETTE.cyan;
      this.particles.emitBurst(x, y, color, destroyed ? (isExplosive || isCore ? 22 : 12) : 6, {
        speedMin: 70,
        speedMax: isExplosive || isCore ? 380 : 250,
        size: destroyed ? 5 : 3.5,
        life: isExplosive || isCore ? 0.48 : 0.3,
      });
      if (isCore && destroyed) {
        this.particles.emitRing(x, y, 108, PALETTE.shard, 0.38, 4);
        this.particles.emitCallout('NOYAU BRISÉ !', x, y - 10, PALETTE.shard, 14);
        this.addShake(8);
      } else if (isExplosive && destroyed) {
        this.particles.emitRing(x, y, 108, PALETTE.orange, 0.34, 4);
        this.particles.emitCallout('BOOM !', x, y - 8, PALETTE.orange, 16);
        this.addShake(9);
      } else if (destroyed) {
        this.addShake(3.2);
      }
    });

    this.events.on('onMinionHit', ({ destroyed, x, y }) => {
      this.audio.playMinionHit(destroyed);
      this.particles.emitBurst(x, y, destroyed ? PALETTE.danger : PALETTE.cyan, destroyed ? 18 : 8, {
        speedMin: 90,
        speedMax: destroyed ? 340 : 210,
        size: destroyed ? 5.2 : 3.8,
      });
      if (destroyed) {
        this.particles.emitRing(x, y, 86, PALETTE.danger, 0.32, 3);
        this.particles.emitCallout('SBIRE DÉTRUIT', x, y - 16, PALETTE.danger, 13);
        this.addShake(7);
      } else {
        this.addShake(3.5);
      }
    });

    this.events.on('onEnemyShieldHit', ({ isShockwave, x, y }) => {
      this.audio.playShieldHit();
      if (isShockwave) {
        this.particles.emitRing(x, y, 96, PALETTE.orange, 0.32, 3.5);
        this.particles.emitCallout('ÉTOURDI !', x, y + 26, PALETTE.orange, 15);
        this.addShake(7.5);
      } else {
        this.particles.emitBurst(x, y, PALETTE.cyan, 8, {
          dirAngle: Math.PI * 0.5,
          spread: 1.7,
          speedMin: 80,
          speedMax: 240,
          size: 4,
        });
        this.addShake(2.2);
      }
    });

    this.events.on('onBossGoalKO', ({ reason, x, y }) => {
      if (reason === 'cores') {
        this.handleAchievementUnlocks(this.achievements.increment('vaultsOpened', 1));
      }
      if (this.roomConfig.roomKind === 'boss') {
        this.handleAchievementUnlocks(this.achievements.increment('bossesKilled', 1));
        if (!this.tookDamageInCurrentRoom) {
          this.handleAchievementUnlocks(this.achievements.increment('flawlessBosses', 1));
        }
      }
      this.audio.playBossKO();
      this.hitstopTimer = ARENA.koHitstopMs / 1000;
      this.addShake(14);
      this.particles.pulseFlash(0.28, reason === 'cores' ? PALETTE.shard : PALETTE.orange);
      this.particles.emitRing(x, y, 280, reason === 'cores' ? PALETTE.shard : PALETTE.orange, 0.62, 5);
      this.particles.emitRing(ARENA.width * 0.5, ARENA.goalTopY + 40, 310, PALETTE.cyan, 0.7, 4);
      this.particles.emitBurst(x, y + 10, reason === 'cores' ? PALETTE.shard : PALETTE.orange, 30, {
        dirAngle: Math.PI * 0.5,
        spread: Math.PI,
        speedMin: 150,
        speedMax: 500,
        size: 6.2,
        life: 0.62,
      });
      const label =
        reason === 'cores'
          ? 'COFFRE OUVERT !'
          : this.roomConfig.roomKind === 'boss'
            ? 'K.O. ! BUT !'
            : 'VICTOIRE !';
      this.particles.emitCallout(label, ARENA.width * 0.5, ARENA.height * 0.42, reason === 'cores' ? PALETTE.shard : PALETTE.orange, 26);
    });

    this.events.on('onRallyThreshold', ({ threshold, multiplier }) => {
      this.audio.playRallyThreshold(threshold / ARENA.rallyThresholdStep);
      this.particles.emitRing(ARENA.width * 0.5, ARENA.height * 0.5, 220, PALETTE.orange, 0.42, 2.5);
      this.particles.emitCallout(
        `RALLY ${threshold} · x${multiplier.toFixed(2).replace(/\.?0+$/, '')}`,
        ARENA.width * 0.5,
        ARENA.height * 0.46,
        PALETTE.orange,
        17,
      );
    });

    this.events.on('onSkillUsed', ({ x, y, radius, ballsHit }) => {
      this.hintUsedShockwave = true;
      if (this.hintUsedParry && this.hintUsedShockwave) {
        this.meta.dismissTutorial();
      }
      this.audio.playShockwave();
      this.addShake(ballsHit > 0 ? 8.5 : 4);
      this.particles.emitRing(x, y, radius, PALETTE.orange, ARENA.shockwaveDuration, 4);
      this.particles.emitBurst(x, y, PALETTE.orange, 14, {
        dirAngle: -Math.PI * 0.5,
        spread: Math.PI,
        speedMin: 120,
        speedMax: 320,
        size: 4.8,
      });
    });

    this.events.on('onPlayerHit', () => {
      this.audio.playPlayerHit();
      this.addShake(11);
      this.particles.pulseFlash(0.28, PALETTE.danger);
      this.particles.emitCallout('BRÈCHE -1 PV', ARENA.width * 0.5, ARENA.playerPaddleY - 48, PALETTE.danger, 17);
    });
  }

  private setupRoom(roomNumber: number, resetServe: boolean, kindOverride?: RoomKind | null): void {
    const prevBiome = this.roomConfig.biomeId;
    this.room = roomNumber;
    this.roomConfig = createRoomConfig(roomNumber, kindOverride);
    this.audio.setBiome(this.roomConfig.biomeId);
    if (resetServe && prevBiome !== this.roomConfig.biomeId) {
      this.biomeTransitionTimer = 0.85;
    }
    this.tookDamageInCurrentRoom = false;
    this.handleAchievementUnlocks(this.achievements.recordMax('bestSector', this.roomConfig.sector));
    this.boss.configure(this.roomConfig);
    this.hazards.configure(this.roomConfig.hazards);
    this.paddle.reset(this.modifiers.playerWidthBonus);
    this.activeShockwaves = [];
    this.koTransitionTimer = 0;
    this.koBannerText = null;
    this.bossIntroBannerTimer = resetServe ? 2.5 : 0;

    const mainBall = new Ball('main');
    if (resetServe) {
      mainBall.resetForServe(this.paddle.x, this.paddle.top - mainBall.radius - 18, 0.85);
    } else {
      mainBall.resetForServe(ARENA.width * 0.5, ARENA.height * 0.55, 0);
      mainBall.launch(440, -1, 0.42);
    }
    this.balls = [mainBall];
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
    this.biomes.update(dt, this.roomConfig.biomeId);

    if (this.achievementToastTimer > 0) {
      this.achievementToastTimer = Math.max(0, this.achievementToastTimer - dt);
      if (this.achievementToastTimer === 0) {
        this.achievementToast = null;
      }
    }

    if (this.shakeIntensity > 0) {
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 38);
    }

    if (this.phase === 'title' || this.phase === 'shop' || this.phase === 'guide') {
      this.updateTitleDemo(dt);
      return;
    }

    if (this.phase !== 'playing') {
      this.particles.update(dt * 0.4);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.particles.update(dt * 0.25);
      return;
    }

    if (this.bossIntroBannerTimer > 0) {
      this.bossIntroBannerTimer = Math.max(0, this.bossIntroBannerTimer - dt);
    }
    if (this.biomeTransitionTimer > 0) {
      this.biomeTransitionTimer = Math.max(0, this.biomeTransitionTimer - dt);
    }
    if (this.playerInvulnTimer > 0) {
      this.playerInvulnTimer = Math.max(0, this.playerInvulnTimer - dt);
    }

    if (this.koTransitionTimer > 0) {
      this.koTransitionTimer -= dt;
      this.particles.update(dt);
      this.boss.update(dt, [], 0);
      if (this.koTransitionTimer <= 0) {
        this.finalizeRoomClear();
      }
      this.hudEmitTimer += dt;
      if (this.hudEmitTimer >= 0.05) {
        this.hudEmitTimer = 0;
        this.emitHudSnapshot();
      }
      return;
    }

    const inputState = this.input.poll(dt);

    // 1. Raquette + Parade / Smash
    this.paddle.update(dt, inputState);
    if (inputState.parryPressed) {
      const activated = this.paddle.tryActivateParry(this.modifiers.parryWindowBonusMs);
      this.input.consumeParry();
      if (activated) {
        this.particles.emitRing(this.paddle.x, this.paddle.y, 42, PALETTE.orange, 0.16, 2);
      } else {
        this.audio.playParryWhiff();
      }
    }

    // 2. Onde de Choc
    this.rally.update(dt);
    if (inputState.skillPressed) {
      this.input.consumeSkill();
      const spent = this.rally.consumeSkill(this.modifiers);
      if (spent > 0) {
        const radius = Math.min(
          ARENA.maxShockwaveRadius,
          ARENA.shockwaveMaxRadius + this.modifiers.shockwaveRadiusBonus,
        );
        const wave: ActiveShockwave = {
          x: this.paddle.x,
          y: this.paddle.y - 8,
          radius: 24,
          maxRadius: radius,
          life: ARENA.shockwaveDuration,
          maxLife: ARENA.shockwaveDuration,
          hitBallRefs: new Set(),
          hitMinionIds: new Set(),
        };
        this.activeShockwaves.push(wave);

        const ballsHit = this.balls.filter(
          (b) => !b.dead && Math.hypot(b.x - wave.x, b.y - wave.y) <= radius * 0.72,
        ).length;
        this.events.emit('onSkillUsed', {
          energySpent: spent,
          remainingEnergy: this.rally.energy,
          x: wave.x,
          y: wave.y,
          radius,
          ballsHit,
          bricksHit: 0,
          stunnedBoss: false,
        });
      }
    }

    // 3. Modificateurs d'arène & adversaire
    this.hazards.update(dt);
    const hostileCount = this.balls.filter((b) => !b.dead && b.kind === 'hostile').length;
    const spawnHostile = this.boss.update(dt, this.balls, hostileCount);
    if (spawnHostile) {
      this.spawnHostileBall();
    }

    // 4. Simulation physique
    const outcome = this.physics.step(
      dt,
      this.balls,
      this.paddle,
      this.boss,
      this.hazards,
      this.rally,
      this.events,
      this.modifiers,
      this.activeShockwaves,
      this.roomConfig.baseBallSpeed,
      this.room,
    );

    if (outcome.scoreDelta > 0) {
      this.score += outcome.scoreDelta;
      this.meta.recordBestScore(this.score);
    }
    if (outcome.shardsGained > 0) {
      const gained = this.meta.awardShards(Math.round(outcome.shardsGained * this.meta.shardMultiplier));
      this.runShardsEarned += gained;
    }
    if (outcome.bricksBroken > 0) {
      this.bricksBroken += outcome.bricksBroken;
      this.handleAchievementUnlocks(this.achievements.increment('totalBricks', outcome.bricksBroken));
    }
    if (outcome.minionsBroken > 0) {
      this.minionsBroken += outcome.minionsBroken;
      this.handleAchievementUnlocks(this.achievements.increment('totalMinions', outcome.minionsBroken));
    }
    this.handleAchievementUnlocks(this.achievements.recordMax('bestRally', this.rally.maxRally));

    this.balls = this.balls.filter((b) => !b.dead);
    for (const ball of this.balls) {
      ball.recordTrailSample(this.rally.energyRatio);
    }
    this.particles.update(dt);

    if (outcome.bossDefeated) {
      this.handleRoomVictory();
      return;
    }

    if (outcome.playerLostLife) {
      this.handlePlayerMiss();
    } else if (this.balls.length === 0) {
      const replacement = new Ball('main');
      replacement.resetForServe(this.paddle.x, this.paddle.top - replacement.radius - 18, 0.72);
      this.balls.push(replacement);
    }

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.032) {
      this.hudEmitTimer = 0;
      this.emitHudSnapshot();
    }
  }

  private updateTitleDemo(dt: number): void {
    const demoBall = this.balls[0];
    if (!demoBall) return;

    this.paddle.x += (demoBall.x - this.paddle.x) * (1 - Math.exp(-7.5 * dt));
    const minX = ARENA.wallX + this.paddle.width * 0.5 + 8;
    const maxX = ARENA.width - ARENA.wallX - this.paddle.width * 0.5 - 8;
    this.paddle.x = Math.max(minX, Math.min(maxX, this.paddle.x));

    this.boss.update(dt, this.balls, 0);

    demoBall.x += demoBall.vx * dt;
    demoBall.y += demoBall.vy * dt;

    if (demoBall.x - demoBall.radius <= ARENA.wallX) {
      demoBall.x = ARENA.wallX + demoBall.radius;
      demoBall.vx = Math.abs(demoBall.vx);
      this.particles.emitBurst(demoBall.x, demoBall.y, PALETTE.white, 4, { size: 3 });
    } else if (demoBall.x + demoBall.radius >= ARENA.width - ARENA.wallX) {
      demoBall.x = ARENA.width - ARENA.wallX - demoBall.radius;
      demoBall.vx = -Math.abs(demoBall.vx);
      this.particles.emitBurst(demoBall.x, demoBall.y, PALETTE.white, 4, { size: 3 });
    }

    const bounceY = this.boss.hasMainPaddle ? this.boss.bottom : ARENA.brickZoneTopY + 52;
    if (demoBall.y - demoBall.radius <= bounceY && demoBall.vy < 0) {
      demoBall.y = bounceY + demoBall.radius;
      demoBall.vy = Math.abs(demoBall.vy);
      this.boss.shieldFlash = 0.16;
      this.particles.emitBurst(demoBall.x, demoBall.y, PALETTE.cyan, 6, { size: 3.5 });
    } else if (demoBall.y + demoBall.radius >= this.paddle.top && demoBall.vy > 0) {
      demoBall.y = this.paddle.top - demoBall.radius;
      demoBall.vy = -Math.abs(demoBall.vy);
      this.paddle.triggerImpactRecoil(false);
      this.particles.emitBurst(demoBall.x, demoBall.y, PALETTE.orange, 6, { size: 3.5 });
    }

    demoBall.recordTrailSample(0.42);
    this.particles.update(dt);
  }

  private handlePlayerMiss(): void {
    if (this.playerInvulnTimer > 0) {
      if (this.balls.filter((b) => b.kind !== 'ally').length === 0) {
        const replacement = new Ball('main');
        replacement.resetForServe(this.paddle.x, this.paddle.top - replacement.radius - 18, 0.72);
        this.balls.push(replacement);
      }
      return;
    }

    this.playerHp = Math.max(0, this.playerHp - 1);
    this.tookDamageInCurrentRoom = true;
    this.playerInvulnTimer = 0.9;
    this.paddle.triggerHurtFlash();
    const { previousRally, previousMultiplier } = this.rally.resetComboOnPlayerHit();
    this.events.emit('onPlayerHit', {
      remainingHp: this.playerHp,
      maxHp: this.playerMaxHp,
      previousRally,
      previousMultiplier,
    });

    if (this.playerHp <= 0) {
      this.finishRunGameOver();
      return;
    }

    this.balls = this.balls.filter((b) => b.kind === 'main' && !b.dead);
    if (this.balls.length === 0) {
      const replacement = new Ball('main');
      replacement.resetForServe(this.paddle.x, this.paddle.top - replacement.radius - 18, 0.85);
      this.balls.push(replacement);
    }
    this.emitHudSnapshot();
  }

  private handleRoomVictory(): void {
    this.roomsCleared += 1;
    this.handleAchievementUnlocks(this.achievements.increment('roomsCleared', 1));
    const baseRoomShards = this.meta.calculateRoomClearShards(this.room);
    const bonus = Math.round(this.roomConfig.shardBonus * this.meta.shardMultiplier);
    const awarded = this.meta.awardShards(baseRoomShards + bonus);
    this.runShardsEarned += awarded;
    this.score += 220 * this.room;
    this.meta.recordBestScore(this.score);

    this.events.emit('onRoomClear', {
      room: this.room,
      bossName: this.boss.name,
      score: this.score,
      shardsEarned: awarded,
    });

    this.koBannerText = `+${awarded} ◇`;
    this.koTransitionTimer = 0.92;
    this.input.resetBuffers();
    this.emitHudSnapshot();
  }

  private finalizeRoomClear(): void {
    this.koBannerText = null;
    // Victoire de campagne à la fin du Secteur 5 (Salle 20 : NEXUS-05)
    if (!this.victoryShownThisRun && this.room === ARENA.roomsPerSector * 5) {
      this.victoryShownThisRun = true;
      const bonus = Math.round(60 * this.meta.shardMultiplier);
      this.victoryBonusShards = this.meta.awardShards(bonus);
      this.runShardsEarned += this.victoryBonusShards;
      this.handleAchievementUnlocks(this.achievements.increment('campaignWins', 1));
      this.phase = 'victory';
      this.emitHudSnapshot();
      return;
    }
    this.relics.rollDraft(this.playerHp < this.playerMaxHp);
    const choices = getNextRoomChoices(this.room + 1);
    this.nextRoomChoices = choices;
    this.selectedNextRoomKind = choices[0]?.roomKind ?? null;
    this.phase = 'relic-draft';
    this.emitHudSnapshot();
  }

  private finishRunGameOver(): void {
    const res = this.meta.recordRunEnd({
      score: this.score,
      roomsCleared: this.roomsCleared,
      bricksBroken: this.bricksBroken,
      minionsBroken: this.minionsBroken,
      perfectHits: this.perfectCount,
      runShardsAlreadyAwarded: this.runShardsEarned,
    });

    this.lastRunReward = {
      roomsCleared: this.roomsCleared,
      bricksBroken: this.bricksBroken,
      minionsBroken: this.minionsBroken,
      perfectHits: this.perfectCount,
      shardsEarned: res.totalRunShards,
      isNewBestScore: res.isNewBestScore,
      isNewBestRoom: res.isNewBestRoom,
    };
    this.phase = 'gameover';
    this.emitHudSnapshot();
  }

  private addShake(amount: number): void {
    if (this.meta.reducedMotion) return;
    this.shakeIntensity = Math.min(16, Math.max(this.shakeIntensity, amount));
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.save();

    // Fond global du biome actif
    this.biomes.renderFullBackground(ctx, this.viewWidth, this.viewHeight, this.roomConfig.biomeId);

    const shakeX = this.shakeIntensity > 0 ? (Math.random() * 2 - 1) * this.shakeIntensity : 0;
    const shakeY = this.shakeIntensity > 0 ? (Math.random() * 2 - 1) * this.shakeIntensity : 0;
    ctx.translate(
      this.arenaOffsetX + shakeX * this.arenaScale,
      this.arenaOffsetY + shakeY * this.arenaScale,
    );
    ctx.scale(this.arenaScale, this.arenaScale);

    const shockwaveReady = this.phase === 'playing' && this.rally.canUseSkill(this.modifiers);
    this.biomes.renderArena(
      ctx,
      this.roomConfig.biomeId,
      this.roomConfig.roomKind,
      this.elapsedTime,
      this.rally.energyRatio,
      this.rally.multiplier,
      this.rally.rallyCount,
      this.phase === 'playing' && !this.koBannerText,
      shockwaveReady,
    );

    this.hazards.render(ctx, this.elapsedTime);
    this.renderShockwaves(ctx);
    this.boss.render(ctx, this.elapsedTime);

    const shockwaveRadius = Math.min(
      ARENA.maxShockwaveRadius,
      ARENA.shockwaveMaxRadius + this.modifiers.shockwaveRadiusBonus,
    );
    this.paddle.render(ctx, this.rally.energyRatio, shockwaveReady, shockwaveRadius);

    for (const ball of this.balls) {
      ball.render(ctx, this.rally.energyRatio, this.elapsedTime);
    }

    this.particles.render(ctx);
    this.renderDiegeticHints(ctx);

    // Voile de transition doux lors d'un changement de biome / secteur
    if (this.biomeTransitionTimer > 0 && !this.meta.reducedMotion) {
      const a = Math.min(1, this.biomeTransitionTimer / 0.85);
      ctx.save();
      ctx.fillStyle = PALETTE.white;
      ctx.globalAlpha = a * 0.14;
      ctx.fillRect(ARENA.wallX, ARENA.goalTopY, ARENA.width - ARENA.wallX * 2, ARENA.goalBottomY - ARENA.goalTopY);
      ctx.restore();
    }

    ctx.restore();
  }

  private renderDiegeticHints(ctx: CanvasRenderingContext2D): void {
    if (this.phase !== 'playing') return;

    if (this.bossIntroBannerTimer > 0 && !this.koBannerText) {
      const alpha = Math.min(1, this.bossIntroBannerTimer * 1.4);
      const badgeCol =
        this.roomConfig.roomKind === 'boss'
          ? PALETTE.danger
          : this.roomConfig.roomKind === 'vault'
            ? PALETTE.shard
            : this.roomConfig.roomKind === 'breach'
              ? PALETTE.orange
              : PALETTE.cyan;

      ctx.save();
      ctx.globalAlpha = alpha * 0.94;
      ctx.fillStyle = 'rgba(13, 15, 20, 0.82)';
      ctx.strokeStyle = badgeCol;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(42, 342, ARENA.width - 84, 58, 10);
      ctx.fill();
      ctx.stroke();

      ctx.font = '800 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = badgeCol;
      ctx.fillText(
        `SECTEUR ${this.roomConfig.sector} · ${this.roomConfig.roomKindLabel} · ${this.roomConfig.biomeLabel}`,
        ARENA.width * 0.5,
        360,
      );

      ctx.font = '800 14px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = PALETTE.white;
      ctx.fillText(`${this.boss.name} — ${this.boss.subtitle}`, ARENA.width * 0.5, 377);

      ctx.font = '600 10.5px Inter, system-ui, sans-serif';
      ctx.fillStyle = PALETTE.whiteSoft;
      ctx.fillText(this.boss.mechanicHint, ARENA.width * 0.5, 392);
      ctx.restore();
    }

    if (this.room === 1 && this.bossIntroBannerTimer <= 0 && !this.koBannerText) {
      const hints: string[] = [];
      if (!this.hintUsedParry) hints.push('ESPACE / CLIC G : PARADE (SMASH)');
      if (!this.hintUsedShockwave && this.rally.canUseSkill(this.modifiers)) {
        hints.push('SHIFT / CLIC D : ONDE (PERCE + ÉTOURDIT)');
      }
      if (hints.length > 0) {
        ctx.save();
        ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(249, 115, 22, 0.78)';
        ctx.fillText(hints[0]!, ARENA.width * 0.5, ARENA.playerPaddleY - 122);
        ctx.restore();
      }
    }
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

  private handleAchievementUnlocks(unlocked: Array<{ name: string; reward: number }>): void {
    if (unlocked.length === 0) return;
    let totalBonus = 0;
    for (const u of unlocked) totalBonus += u.reward;
    this.meta.awardShards(totalBonus);
    const first = unlocked[0]!;
    this.achievementToast = `SUCCÈS · ${first.name} (+${totalBonus} ◇)`;
    this.achievementToastTimer = 3.2;
    this.audio.playAchievement();
  }

  private getAltarOptions(): AltarOption[] {
    return [
      {
        id: 'heal',
        tag: 'SOIN',
        title: this.playerHp < this.playerMaxHp ? 'Réparer +1 PV' : 'Recharge Complète',
        description:
          this.playerHp < this.playerMaxHp
            ? 'Restaure 1 PV avant d’affronter le Boss du secteur.'
            : 'PV déjà au max : recharge ton Onde de Choc à 100%.',
        accent: 'ally',
      },
      {
        id: 'blood-pact',
        tag: 'RISQUE',
        title: 'Pacte de Sang',
        description: 'Sacrifie 1 PV → +35 ◇, Onde à 100% et +1 Bonus gratuit immédiat.',
        accent: 'danger',
        disabled: this.playerHp <= 1,
      },
      {
        id: 'surge',
        tag: 'SÛR',
        title: 'Surcharge d’Éclats',
        description: 'Gagne immédiatement +18 ◇ et recharge ton Onde à 100%.',
        accent: 'shard',
      },
    ];
  }

  private emitHudSnapshot(): void {
    const cost = this.rally.getSkillCost(this.modifiers);
    const windDir: -1 | 0 | 1 = this.hazards.windZone
      ? this.hazards.windZone.forceX > 0
        ? 1
        : this.hazards.windZone.forceX < 0
          ? -1
          : 0
      : 0;
    const nextPreview =
      this.phase === 'relic-draft'
        ? getNextRoomPreview(this.room + 1, this.selectedNextRoomKind)
        : null;
    this.onHudUpdate({
      phase: this.phase,
      room: this.room,
      sector: this.roomConfig.sector,
      stepInSector: this.roomConfig.stepInSector,
      roomsPerSector: ARENA.roomsPerSector,
      roomKind: this.roomConfig.roomKind,
      roomKindLabel: this.roomConfig.roomKindLabel,
      biomeId: this.roomConfig.biomeId,
      biomeLabel: this.roomConfig.biomeLabel,
      mechanicTag: this.roomConfig.mechanicTag,
      activeWindDir: windDir,
      sectorNodeKinds: getSectorNodeKinds(
        this.roomConfig.sector,
        this.chosenMidKindForSector,
        this.chosenStep3KindForSector,
      ),
      bossName: this.boss.name,
      bossSubtitle: this.boss.subtitle,
      bossMechanicHint: this.boss.mechanicHint,
      bossArchetype: this.boss.archetype,
      bossBricksAlive: this.boss.bricksAlive,
      bossBricksTotal: this.boss.totalBricks,
      bossMinionsAlive: this.boss.minionsAlive,
      bossCoresAlive: this.boss.coresAlive,
      bossMultiBallCharge: this.boss.multiBallChargeRatio,
      bossStunned: this.boss.stunTimer > 0,
      activeBalls: this.balls.length,
      playerHp: this.playerHp,
      playerMaxHp: this.playerMaxHp,
      score: this.score,
      bestScore: this.meta.bestScore,
      shards: this.meta.shards,
      runShardsEarned: this.runShardsEarned,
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
      bricksBroken: this.bricksBroken,
      minionsBroken: this.minionsBroken,
      relics: this.relics.summaries,
      draftOptions: this.relics.draftOptions,
      altarOptions: this.phase === 'altar' ? this.getAltarOptions() : [],
      nextRoomPreview: nextPreview,
      nextRoomChoices: this.phase === 'relic-draft' ? this.nextRoomChoices : [],
      selectedNextRoomKind: this.phase === 'relic-draft' ? this.selectedNextRoomKind : null,
      metaUpgrades: this.meta.getUpgradeSnapshots(),
      achievements: this.achievements.getSnapshots(),
      achievementsUnlockedCount: this.achievements.unlockedCount,
      achievementToast: this.achievementToast,
      lastRunReward: this.lastRunReward,
      muted: this.audio.isMuted,
      koBannerText: this.koBannerText,
      returnPhaseFromGuide: this.returnPhaseFromSub === 'paused' ? 'paused' : 'title',
      bestRoom: this.meta.bestRoom,
      totalRuns: this.meta.totalRuns,
      totalBosses: this.meta.totalBosses,
      victoryBonusShards: this.victoryBonusShards,
      reducedMotion: this.meta.reducedMotion,
    });
  }
}
