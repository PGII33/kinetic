import assert from 'node:assert/strict';
import { ARENA } from '../src/engine/types';
import { EventBus } from '../src/engine/EventBus';
import { Ball } from '../src/entities/Ball';
import { Paddle } from '../src/entities/Paddle';
import {
  createRoomConfig,
  EnemyBoss,
  getNextRoomChoices,
} from '../src/entities/EnemyBoss';
import { ArenaHazards } from '../src/systems/ArenaHazards';
import { PhysicsSystem } from '../src/systems/PhysicsSystem';
import { RallySystem } from '../src/systems/RallySystem';
import { createDefaultModifiers, RelicSystem, REPAIR_DRAFT_ID } from '../src/systems/RelicSystem';
import { AchievementSystem } from '../src/systems/AchievementSystem';
import { MetaSystem } from '../src/systems/MetaSystem';

// Mock minimal localStorage for Node
const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => {
    store.set(k, v);
  },
  removeItem: (k: string) => {
    store.delete(k);
  },
  clear: () => store.clear(),
  key: (i: number) => Array.from(store.keys())[i] ?? null,
  get length() {
    return store.size;
  },
};

function testMetaProgression(): void {
  store.clear();
  const meta = new MetaSystem();
  assert.equal(meta.startingMaxHp, 3, 'Base starting HP must be 3');
  assert.equal(meta.startingEnergy, 48, 'Base starting energy must be 48');
  assert.equal(meta.purchaseUpgrade('maxHp'), false, 'Cannot buy without shards');

  meta.awardShards(500);
  assert.equal(meta.purchaseUpgrade('maxHp'), true);
  assert.equal(meta.startingMaxHp, 4);
  assert.equal(meta.purchaseUpgrade('maxHp'), true);
  assert.equal(meta.startingMaxHp, 5);
  assert.equal(meta.purchaseUpgrade('maxHp'), false, 'HP upgrade must cap at 5');

  assert.equal(meta.purchaseUpgrade('startingEnergy'), true);
  assert.ok(meta.startingEnergy > 48);

  meta.setMuted(true);
  assert.equal(meta.toggleReducedMotion(), true);

  // Verify persistence across reload
  const reloaded = new MetaSystem();
  assert.equal(reloaded.startingMaxHp, 5);
  assert.equal(reloaded.shards, meta.shards);
  assert.equal(reloaded.muted, true);
  assert.equal(reloaded.reducedMotion, true);

  reloaded.resetAll();
  assert.equal(reloaded.startingMaxHp, 3);
  assert.equal(reloaded.shards, 0);
  console.log('✓ MetaSystem persistence, settings, reset & caps OK');
}

function testRoomsAndBranching(): void {
  const seenBiomes = new Set<string>();
  const seenKinds = new Set<string>();
  const innerW = ARENA.width - ARENA.wallX * 2;

  for (let room = 1; room <= 20; room++) {
    const cfg = createRoomConfig(room);
    seenBiomes.add(cfg.biomeId);
    seenKinds.add(cfg.roomKind);

    assert.ok(cfg.enemyPaddleWidth <= innerW * 0.45, `Room ${room} enemy paddle too wide`);
    assert.ok(cfg.baseBallSpeed <= ARENA.maxBallSpeed, `Room ${room} base speed too fast`);

    const boss = new EnemyBoss();
    boss.configure(cfg);
    for (const b of boss.bricks) {
      assert.ok(b.x >= ARENA.wallX && b.x + b.width <= ARENA.width - ARENA.wallX, `Brick OOB in room ${room}`);
      assert.ok(b.y >= ARENA.goalTopY && b.y + b.height < ARENA.playerPaddleY, `Brick Y OOB in room ${room}`);
    }
    for (const m of boss.minions) {
      assert.ok(m.minX >= ARENA.wallX && m.maxX <= ARENA.width - ARENA.wallX, `Minion OOB in room ${room}`);
      assert.ok(m.hp >= 1, `Minion HP invalid in room ${room}`);
    }

    if (cfg.roomKind === 'breach' || cfg.roomKind === 'swarm' || cfg.roomKind === 'vault') {
      assert.equal(cfg.hasMainPaddle, false, `${cfg.roomKind} should not have a boss main paddle`);
    }
    if (cfg.roomKind === 'vault') {
      assert.equal(boss.coresAlive, 3, 'Vault must spawn 3 golden cores');
    }
  }

  assert.equal(seenBiomes.size, 5, 'All 5 biomes must appear in 20 rooms');
  for (const k of ['duel', 'breach', 'swarm', 'vault', 'elite', 'boss']) {
    assert.ok(seenKinds.has(k), `Room kind ${k} must appear`);
  }

  const choicesS1 = getNextRoomChoices(2);
  assert.equal(choicesS1.length, 2, 'Step 2 must offer 2 route choices');
  assert.notEqual(choicesS1[0]!.roomKind, choicesS1[1]!.roomKind, 'Choices must differ');

  const choicesStep3 = getNextRoomChoices(3);
  assert.equal(choicesStep3.length, 2, 'Step 3 must offer Elite vs Altar');
  assert.deepEqual(
    choicesStep3.map((c) => c.roomKind),
    ['elite', 'altar'],
  );

  const altarCfg = createRoomConfig(3, 'altar');
  assert.equal(altarCfg.roomKind, 'altar');
  assert.equal(altarCfg.hasMainPaddle, false);
  assert.equal(altarCfg.brickPattern, 'none');

  assert.equal(getNextRoomChoices(4).length, 0, 'Boss step must return []');
  console.log('✓ 20 rooms, 5 biomes, 6 room kinds, Elite/Altar & branching OK');
}

function testHardCapsAndRelics(): void {
  const paddle = new Paddle();
  paddle.reset(9999);
  assert.equal(paddle.width, ARENA.maxPlayerPaddleWidth, 'Paddle width must hard-cap at 168px');
  assert.ok(paddle.width < (ARENA.width - ARENA.wallX * 2) * 0.4, 'Paddle must never cover goal');

  const events = new EventBus();
  const mods = createDefaultModifiers();
  const rally = new RallySystem();
  rally.resetForRun(100);
  mods.shockwaveCostDiscount = 999;
  assert.equal(rally.getSkillCost(mods), ARENA.minShockwaveCost, 'Shockwave cost must respect floor');

  for (let i = 0; i < 60; i++) {
    rally.registerBounce(events, mods, 'paddle');
  }
  assert.ok(rally.multiplier <= ARENA.maxMultiplierCap, 'Multiplier must respect hard cap');

  const relics = new RelicSystem();
  let healed = 0;
  let shards = 0;
  const ctx = {
    events,
    modifiers: mods,
    healPlayer: (a: number) => {
      healed += a;
    },
    addEnergy: (a: number) => rally.addEnergy(a),
    awardShards: (a: number) => {
      shards += a;
    },
    spawnAllyBall: () => true,
    damageNearestBrick: () => true,
    pulseScreen: () => {},
    spawnFloatingText: () => {},
  };

  relics.rollDraft(true);
  assert.ok(
    relics.draftOptions.some((o) => o.id === REPAIR_DRAFT_ID),
    'Damaged player draft must include repair choice',
  );
  assert.equal(relics.pickRelic(REPAIR_DRAFT_ID, ctx), true);
  assert.equal(healed, 1);

  // Check Aimant à Flux shard cap per room
  const dummyBall = new Ball('main');
  for (let attempt = 0; attempt < 25; attempt++) {
    relics.rollDraft(false);
    const flux = relics.draftOptions.find((o) => o.id === 'flux-magnet');
    if (flux) {
      relics.pickRelic(flux.id, ctx);
      for (let i = 0; i < 10; i++) {
        events.emit('onBumperHit', {
          ball: dummyBall,
          bumper: { id: 1, x: 100, y: 100, radius: 20, hitFlash: 0, pulseOffset: 0 },
          x: 100,
          y: 100,
        });
      }
      assert.equal(shards, 4, 'Flux magnet must cap bonus shards to 4 per room');
      break;
    }
  }
  console.log('✓ Hard caps, repair draft & relic caps OK');
}

function testPhysicsSimulationAndKO(): void {
  const physics = new PhysicsSystem();
  const events = new EventBus();
  const rally = new RallySystem();
  const hazards = new ArenaHazards();
  const mods = createDefaultModifiers();

  // 1. Instant KO when ball crosses goal line
  {
    const boss = new EnemyBoss();
    const cfg = createRoomConfig(1);
    boss.configure(cfg);
    boss.bricks = []; // clear wall to shoot goal
    hazards.clear();
    const paddle = new Paddle();
    paddle.reset(0);
    const ball = new Ball('main');
    ball.x = ARENA.width * 0.5;
    ball.y = ARENA.goalTopY + 18;
    ball.vx = 0;
    ball.vy = -800;
    const outcome = physics.step(0.03, [ball], paddle, boss, hazards, rally, events, mods, [], 540, 1);
    assert.equal(outcome.bossDefeated, true, 'Ball crossing goalTopY must instant-KO boss');
    assert.equal(boss.isDefeated, true);
  }

  // 2. Ally ball lost at bottom must NOT hurt player
  {
    const boss = new EnemyBoss();
    boss.configure(createRoomConfig(1));
    hazards.clear();
    const paddle = new Paddle();
    paddle.reset(0);
    const ally = new Ball('ally');
    ally.x = ARENA.width * 0.5;
    ally.y = ARENA.goalBottomY - 4;
    ally.vx = 0;
    ally.vy = 600;
    const outcome = physics.step(0.03, [ally], paddle, boss, hazards, rally, events, mods, [], 540, 1);
    assert.equal(outcome.playerLostLife, false, 'Ally ball missing bottom must not cost HP');
    assert.equal(ally.dead, true);
  }

  // 3. Vault core objective victory
  {
    const boss = new EnemyBoss();
    boss.configure(createRoomConfig(10)); // Sector 3 step 2 = Vault
    assert.equal(boss.roomKind, 'vault');
    assert.equal(boss.coresAlive, 3);
    const cores = boss.bricks.filter((b) => b.kind === 'core');
    // Break first two cores manually, break third via ball collision
    cores[0]!.hp = 0;
    cores[1]!.hp = 0;
    const lastCore = cores[2]!;
    lastCore.hp = 1;

    hazards.clear();
    const paddle = new Paddle();
    paddle.reset(0);
    const ball = new Ball('main');
    ball.x = lastCore.x + lastCore.width * 0.5;
    ball.y = lastCore.y + lastCore.height + ball.radius + 3;
    ball.vx = 0;
    ball.vy = -500;
    const outcome = physics.step(0.03, [ball], paddle, boss, hazards, rally, events, mods, [], 540, 10);
    assert.equal(outcome.bossDefeated, true, 'Breaking all 3 Vault cores must clear room');
  }

  // 4. Anti-stall prevents infinite horizontal bouncing
  {
    const boss = new EnemyBoss();
    boss.configure(createRoomConfig(2, 'breach'));
    hazards.configure(createRoomConfig(2, 'breach').hazards);
    const paddle = new Paddle();
    paddle.reset(0);
    const ball = new Ball('main');
    ball.x = ARENA.width * 0.5;
    ball.y = 650;
    ball.vx = 600;
    ball.vy = -12;
    for (let i = 0; i < 400; i++) {
      physics.step(1 / 60, [ball], paddle, boss, hazards, rally, events, mods, [], 540, 2);
      assert.ok(Number.isFinite(ball.x) && Number.isFinite(ball.y), 'Ball position must stay finite');
      assert.ok(ball.x >= ARENA.wallX && ball.x <= ARENA.width - ARENA.wallX, 'Ball must stay in walls');
      if (ball.dead) break;
    }
    assert.ok(Math.abs(ball.vy) > 100 || ball.dead, 'Anti-stall must restore vertical speed');
  }

  // 5. Shockwave stun & pierce
  {
    const boss = new EnemyBoss();
    boss.configure(createRoomConfig(4)); // Boss AEGIS-01
    hazards.clear();
    const paddle = new Paddle();
    paddle.reset(0);
    const ball = new Ball('main');
    ball.x = boss.x;
    ball.y = boss.bottom + ball.radius + 8;
    ball.vx = 0;
    ball.vy = -600;
    ball.isShockwaveCharged = true;
    ball.pierceBricksLeft = 1;
    physics.step(0.03, [ball], paddle, boss, hazards, rally, events, mods, [], 540, 4);
    assert.ok(boss.stunTimer > 0.5, 'Shockwave-charged ball must stun boss shield');
  }

  console.log('✓ Physics invariants, instant KO, ally balls, vault cores, anti-stall & shockwave OK');
}

function testAchievements(): void {
  store.clear();
  const ach = new AchievementSystem();
  assert.equal(ach.unlockedCount, 0);
  const u1 = ach.increment('roomsCleared', 1);
  assert.equal(u1.length, 1);
  assert.equal(u1[0]!.reward, 15);

  // Must not unlock twice
  const u2 = ach.increment('roomsCleared', 1);
  assert.equal(u2.length, 0);

  const u3 = ach.recordMax('bestSector', 3);
  assert.equal(u3.length, 1);
  assert.equal(ach.unlockedCount, 2);

  // Verify persistence
  const reloaded = new AchievementSystem();
  assert.equal(reloaded.unlockedCount, 2);
  const win = reloaded.increment('campaignWins', 1);
  assert.equal(win.length, 1);
  assert.equal(win[0]!.reward, 100);
  reloaded.reset();
  assert.equal(reloaded.unlockedCount, 0);
  console.log('✓ AchievementSystem thresholds, campaign win, rewards & reset OK');
}

testMetaProgression();
testAchievements();
testRoomsAndBranching();
testHardCapsAndRelics();
testPhysicsSimulationAndKO();
console.log('\nALL HEADLESS VERIFICATION CHECKS PASSED.');
