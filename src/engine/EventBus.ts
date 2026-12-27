import type { Ball } from '../entities/Ball';
import type { EnemyBoss } from '../entities/EnemyBoss';
import type { Paddle } from '../entities/Paddle';

/**
 * Contrat strict du bus d'événements Kinetic.
 * Permet de brancher facilement des reliques, des effets visuels, l'audio
 * et les upgrades roguelite sans coupler la logique physique.
 */
export interface KineticEventMap {
  /** Déclenché à chaque rebond de la balle sur la raquette du joueur. */
  onPaddleHit: {
    ball: Ball;
    paddle: Paddle;
    impactFactor: number; // -1 (bord gauche) à +1 (bord droit)
    paddleVelocity: number;
    spinApplied: number;
    isPerfect: boolean;
    speed: number;
  };

  /** Déclenché lorsqu'un rebond survient dans la fenêtre de parade/smash (150 ms). */
  onPerfectHit: {
    ball: Ball;
    paddle: Paddle;
    impactFactor: number;
    previousSpin: number;
    speed: number;
    bonusDamage: number;
    rallyCount: number;
  };

  /** Déclenché à chaque rebond de la balle sur un mur latéral. */
  onWallBounce: {
    ball: Ball;
    side: 'left' | 'right';
    x: number;
    y: number;
    speed: number;
    rallyCount: number;
  };

  /** Déclenché lorsqu'une balle frappe la zone de but ennemie ou son bouclier IA. */
  onEnemyHit: {
    ball: Ball;
    boss: EnemyBoss;
    damage: number;
    isShieldHit: boolean;
    isPerfect: boolean;
    isShockwave: boolean;
    remainingHp: number;
    maxHp: number;
    x: number;
    y: number;
  };

  /** Déclenché lorsqu'un palier de rallye est franchi (ex: 5, 10, 15...). */
  onRallyThreshold: {
    rallyCount: number;
    threshold: number;
    multiplier: number;
    energy: number;
  };

  /** Déclenché lorsque le joueur perd la balle et subit des dégâts. */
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
    hitBall: boolean;
  };

  /** Déclenché lorsque le boss de la salle est vaincu. */
  onRoomClear: {
    room: number;
    bossName: string;
    score: number;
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
 * Bus d'événements léger et typé avec support de désabonnement par portée (`scope`),
 * pratique pour activer/réinitialiser des reliques roguelite entre les runs.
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
    // Copie défensive pour autoriser l'ajout/suppression pendant la diffusion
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
