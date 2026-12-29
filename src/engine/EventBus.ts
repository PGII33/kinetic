import type { Ball } from '../entities/Ball';
import type { EnemyBoss } from '../entities/EnemyBoss';
import type { Paddle } from '../entities/Paddle';
import type { BrickState, BumperState, MinionState, ShardTargetState } from './types';

/**
 * Contrat strict du bus d'événements Kinetic.
 */
export interface KineticEventMap {
  onPaddleHit: {
    ball: Ball;
    paddle: Paddle;
    impactFactor: number;
    paddleVelocity: number;
    spinApplied: number;
    isPerfect: boolean;
    speed: number;
  };

  onPerfectHit: {
    ball: Ball;
    paddle: Paddle;
    impactFactor: number;
    previousSpin: number;
    speed: number;
    rallyCount: number;
  };

  onWallBounce: {
    ball: Ball;
    side: 'left' | 'right';
    x: number;
    y: number;
    speed: number;
    rallyCount: number;
  };

  onBrickHit: {
    ball: Ball;
    brick: BrickState;
    damage: number;
    destroyed: boolean;
    isExplosive: boolean;
    isCore: boolean;
    isPerfect: boolean;
    isShockwave: boolean;
    x: number;
    y: number;
  };

  onMinionHit: {
    minion: MinionState;
    damage: number;
    destroyed: boolean;
    x: number;
    y: number;
  };

  onBumperHit: {
    ball: Ball;
    bumper: BumperState;
    x: number;
    y: number;
  };

  onBoostGate: {
    ball: Ball;
    x: number;
    y: number;
  };

  onShardTargetHit: {
    ball: Ball;
    target: ShardTargetState;
    value: number;
    x: number;
    y: number;
  };

  onEnemyShieldHit: {
    ball: Ball;
    boss: EnemyBoss;
    isPerfect: boolean;
    isShockwave: boolean;
    x: number;
    y: number;
  };

  onBossGoalKO: {
    ball: Ball;
    boss: EnemyBoss;
    room: number;
    reason: 'goal' | 'cores';
    x: number;
    y: number;
  };

  onBossSpawnBall: {
    boss: EnemyBoss;
    x: number;
    y: number;
  };

  onRallyThreshold: {
    rallyCount: number;
    threshold: number;
    multiplier: number;
    energy: number;
  };

  onPlayerHit: {
    remainingHp: number;
    maxHp: number;
    previousRally: number;
    previousMultiplier: number;
  };

  onSkillUsed: {
    energySpent: number;
    remainingEnergy: number;
    x: number;
    y: number;
    radius: number;
    ballsHit: number;
    bricksHit: number;
    stunnedBoss: boolean;
  };

  onRoomClear: {
    room: number;
    bossName: string;
    score: number;
    shardsEarned: number;
  };
}

export type KineticEventName = keyof KineticEventMap;
export type EventHandler<K extends KineticEventName> = (payload: KineticEventMap[K]) => void;

interface ListenerEntry {
  handler: (payload: never) => void;
  once: boolean;
  scope?: string;
}

export class EventBus {
  private readonly listeners = new Map<KineticEventName, Set<ListenerEntry>>();

  on<K extends KineticEventName>(
    event: K,
    handler: EventHandler<K>,
    scope?: string,
  ): () => void {
    const entry: ListenerEntry = {
      handler: handler as (payload: never) => void,
      once: false,
      scope,
    };
    this.getBucket(event).add(entry);
    return () => {
      this.listeners.get(event)?.delete(entry);
    };
  }

  once<K extends KineticEventName>(
    event: K,
    handler: EventHandler<K>,
    scope?: string,
  ): () => void {
    const entry: ListenerEntry = {
      handler: handler as (payload: never) => void,
      once: true,
      scope,
    };
    this.getBucket(event).add(entry);
    return () => {
      this.listeners.get(event)?.delete(entry);
    };
  }

  off<K extends KineticEventName>(event: K, handler: EventHandler<K>): void {
    const bucket = this.listeners.get(event);
    if (!bucket) return;
    for (const entry of bucket) {
      if (entry.handler === (handler as (payload: never) => void)) {
        bucket.delete(entry);
      }
    }
  }

  emit<K extends KineticEventName>(event: K, payload: KineticEventMap[K]): void {
    const bucket = this.listeners.get(event);
    if (!bucket || bucket.size === 0) return;
    for (const entry of [...bucket]) {
      if (entry.once) {
        bucket.delete(entry);
      }
      entry.handler(payload as never);
    }
  }

  clearScope(scope: string): void {
    for (const bucket of this.listeners.values()) {
      for (const entry of bucket) {
        if (entry.scope === scope) {
          bucket.delete(entry);
        }
      }
    }
  }

  clear(): void {
    this.listeners.clear();
  }

  private getBucket(event: KineticEventName): Set<ListenerEntry> {
    let bucket = this.listeners.get(event);
    if (!bucket) {
      bucket = new Set();
      this.listeners.set(event, bucket);
    }
    return bucket;
  }
}
