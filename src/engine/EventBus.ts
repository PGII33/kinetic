import type { Ball } from '../entities/Ball';
import type { EnemyBoss } from '../entities/EnemyBoss';
import type { Paddle } from '../entities/Paddle';
import type { BrickState, MinionState } from './types';

/**
 * Contrat strict du bus d'événements Kinetic.
 * Permet de brancher reliques, effets visuels, audio et progression sans coupler la physique.
 */
export interface KineticEventMap {
  /** Déclenché à chaque rebond d'une balle sur la raquette du joueur. */
  onPaddleHit: {
    ball: Ball;
    paddle: Paddle;
    impactFactor: number;
    paddleVelocity: number;
    spinApplied: number;
    isPerfect: boolean;
    speed: number;
  };

  /** Déclenché lorsqu'un rebond survient dans la fenêtre de parade/smash. */
  onPerfectHit: {
    ball: Ball;
    paddle: Paddle;
    impactFactor: number;
    previousSpin: number;
    speed: number;
    rallyCount: number;
  };

  /** Déclenché à chaque rebond sur un mur latéral. */
  onWallBounce: {
    ball: Ball;
    side: 'left' | 'right';
    x: number;
    y: number;
    speed: number;
    rallyCount: number;
  };

  /** Déclenché lorsqu'une balle frappe une brique du mur du boss. */
  onBrickHit: {
    ball: Ball;
    brick: BrickState;
    damage: number;
    destroyed: boolean;
    isExplosive: boolean;
    isPerfect: boolean;
    isShockwave: boolean;
    x: number;
    y: number;
  };

  /** Déclenché lorsqu'une balle ou une onde frappe une raquette sbire. */
  onMinionHit: {
    minion: MinionState;
    damage: number;
    destroyed: boolean;
    x: number;
    y: number;
  };

  /** Déclenché lorsqu'une balle rebondit sur la raquette principale du boss. */
  onEnemyShieldHit: {
    ball: Ball;
    boss: EnemyBoss;
    isPerfect: boolean;
    isShockwave: boolean;
    x: number;
    y: number;
  };

  /** Déclenché lorsqu'une balle franchit la ligne de but ennemie : K.O. instantané ! */
  onBossGoalKO: {
    ball: Ball;
    boss: EnemyBoss;
    room: number;
    x: number;
    y: number;
  };

  /** Déclenché lorsqu'un boss envoie une balle hostile supplémentaire. */
  onBossSpawnBall: {
    boss: EnemyBoss;
    x: number;
    y: number;
  };

  /** Déclenché lorsqu'un palier de rallye est franchi (5, 10, 15...). */
  onRallyThreshold: {
    rallyCount: number;
    threshold: number;
    multiplier: number;
    energy: number;
  };

  /** Déclenché lorsque le joueur perd une vie (balle principale ou hostile franchit son but). */
  onPlayerHit: {
    remainingHp: number;
    maxHp: number;
    previousRally: number;
    previousMultiplier: number;
  };

  /** Déclenché lors de l'activation de la compétence active (onde de choc). */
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

  /** Déclenché lorsque la salle est terminée. */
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

/**
 * Bus d'événements léger et typé avec support de désabonnement par portée (`scope`).
 */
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
