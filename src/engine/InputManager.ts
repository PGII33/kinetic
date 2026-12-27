import { ARENA } from './types';

export interface InputState {
  /** Direction horizontale clavier (-1, 0, +1). */
  axis: number;
  /** Position horizontale cible absolue (souris/tactile) si active, sinon null. */
  pointerTargetX: number | null;
  /** Déplacement horizontal relatif tactile accumulé depuis la frame précédente. */
  touchDeltaX: number;
  /** Demande de parade/smash (consommée une fois par frame). */
  parryPressed: boolean;
  /** Demande d'activation de la compétence active (consommée une fois par frame). */
  skillPressed: boolean;
}

/**
 * Gestionnaire d'entrées unifié desktop + mobile Android :
 * - Clavier : Q/D (AZERTY/QWERTY), flèches gauche/droite, Espace (parade), Shift (compétence), P/Echap (pause)
 * - Souris : déplacement direct, clic gauche (parade), clic droit (onde de choc)
 * - Tactile : glissement relatif `touchmove` fluide + boutons dédiés pour parade et onde de choc
 */
export class InputManager {
  private readonly canvas: HTMLCanvasElement;
  private readonly onPauseToggle: () => void;
  private readonly onUserGesture: () => void;

  private readonly keys = new Set<string>();
  private pointerTargetX: number | null = null;
  private touchDeltaX = 0;
  private activeTouchId: number | null = null;
  private lastTouchClientX = 0;

  private parryBufferTimer = 0;
  private skillBufferTimer = 0;

  private arenaScale = 1;
  private arenaOffsetX = 0;

  private readonly cleanupFns: Array<() => void> = [];

  constructor(
    canvas: HTMLCanvasElement,
    callbacks: { onPauseToggle: () => void; onUserGesture: () => void },
  ) {
    this.canvas = canvas;
    this.onPauseToggle = callbacks.onPauseToggle;
    this.onUserGesture = callbacks.onUserGesture;
    this.bindEvents();
  }

  /** Met à jour la projection écran → arène logique lors d'un redimensionnement. */
  setViewportTransform(scale: number, offsetX: number): void {
    this.arenaScale = Math.max(0.01, scale);
    this.arenaOffsetX = offsetX;
  }

  /** Déclenchement externe (bouton tactile Android « PARADE »). */
  triggerParry(): void {
    this.onUserGesture();
    this.parryBufferTimer = 0.085;
  }

  /** Déclenchement externe (bouton tactile Android « ONDE »). */
  triggerSkill(): void {
    this.onUserGesture();
    this.skillBufferTimer = 0.085;
  }

  /** Réinitialise les buffers lors d'une transition d'écran. */
  resetBuffers(): void {
    this.parryBufferTimer = 0;
    this.skillBufferTimer = 0;
    this.touchDeltaX = 0;
    this.pointerTargetX = null;
  }

  /** Lit et consomme les entrées accumulées pour le tick courant. */
  poll(dt: number): InputState {
    if (this.parryBufferTimer > 0) this.parryBufferTimer = Math.max(0, this.parryBufferTimer - dt);
    if (this.skillBufferTimer > 0) this.skillBufferTimer = Math.max(0, this.skillBufferTimer - dt);

    const left =
      this.keys.has('arrowleft') || this.keys.has('q') || this.keys.has('a');
    const right =
      this.keys.has('arrowright') || this.keys.has('d');

    const axis = (right ? 1 : 0) - (left ? 1 : 0);
    if (axis !== 0) {
      // Le clavier reprend la main proprement sur le dernier pointeur souris
      this.pointerTargetX = null;
    }

    const state: InputState = {
      axis,
      pointerTargetX: this.pointerTargetX,
      touchDeltaX: this.touchDeltaX,
      parryPressed: this.parryBufferTimer > 0,
      skillPressed: this.skillBufferTimer > 0,
    };

    this.touchDeltaX = 0;
    return state;
  }

  consumeParry(): void {
    this.parryBufferTimer = 0;
  }

  consumeSkill(): void {
    this.skillBufferTimer = 0;
  }

  destroy(): void {
    for (const fn of this.cleanupFns) fn();
    this.cleanupFns.length = 0;
  }

  private listen<K extends keyof WindowEventMap>(
    target: Window,
    type: K,
    handler: (ev: WindowEventMap[K]) => void,
    options?: AddEventListenerOptions,
  ): void;
  private listen<K extends keyof HTMLElementEventMap>(
    target: HTMLElement,
    type: K,
    handler: (ev: HTMLElementEventMap[K]) => void,
    options?: AddEventListenerOptions,
  ): void;
  private listen(
    target: EventTarget,
    type: string,
    handler: EventListener,
    options?: AddEventListenerOptions,
  ): void {
    target.addEventListener(type, handler, options);
    this.cleanupFns.push(() => target.removeEventListener(type, handler, options));
  }

  private clientToArenaX(clientX: number): number {
    const rect = this.canvas.getBoundingClientRect();
    const localX = clientX - rect.left - this.arenaOffsetX;
    const arenaX = localX / this.arenaScale;
    return Math.max(ARENA.wallX, Math.min(ARENA.width - ARENA.wallX, arenaX));
  }

  private bindEvents(): void {
    this.listen(window, 'keydown', (ev) => {
      const key = ev.key.toLowerCase();
      if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(key)) {
        ev.preventDefault();
      }
      this.onUserGesture();

      if (key === 'escape' || key === 'p') {
        if (!ev.repeat) this.onPauseToggle();
        return;
      }

      if (key === ' ' && !ev.repeat) {
        this.parryBufferTimer = 0.085;
      } else if (ev.key === 'Shift' && !ev.repeat) {
        this.skillBufferTimer = 0.085;
      }

      this.keys.add(key);
    });

    this.listen(window, 'keyup', (ev) => {
      this.keys.delete(ev.key.toLowerCase());
    });

    this.listen(window, 'blur', () => {
      this.keys.clear();
      this.activeTouchId = null;
    });

    this.listen(this.canvas, 'pointermove', (ev) => {
      if (ev.pointerType !== 'mouse') return;
      this.pointerTargetX = this.clientToArenaX(ev.clientX);
    });

    this.listen(this.canvas, 'mousedown', (ev) => {
      this.onUserGesture();
      if (ev.button === 0) {
        this.parryBufferTimer = 0.085;
      } else if (ev.button === 2) {
        ev.preventDefault();
        this.skillBufferTimer = 0.085;
      }
    });

    this.listen(this.canvas, 'contextmenu', (ev) => {
      ev.preventDefault();
    });

    this.listen(
      this.canvas,
      'touchstart',
      (ev) => {
        ev.preventDefault();
        this.onUserGesture();
        const touch = ev.changedTouches[0];
        if (!touch || this.activeTouchId !== null) return;
        this.activeTouchId = touch.identifier;
        this.lastTouchClientX = touch.clientX;
      },
      { passive: false },
    );

    this.listen(
      this.canvas,
      'touchmove',
      (ev) => {
        ev.preventDefault();
        if (this.activeTouchId === null) return;
        for (let i = 0; i < ev.changedTouches.length; i++) {
          const touch = ev.changedTouches[i];
          if (touch && touch.identifier === this.activeTouchId) {
            const dxClient = touch.clientX - this.lastTouchClientX;
            this.lastTouchClientX = touch.clientX;
            // Légère amplification pour parcourir toute la largeur d'un seul coup de pouce
            this.touchDeltaX += (dxClient / this.arenaScale) * 1.18;
            this.pointerTargetX = null;
            break;
          }
        }
      },
      { passive: false },
    );

    const endTouch = (ev: TouchEvent): void => {
      if (this.activeTouchId === null) return;
      for (let i = 0; i < ev.changedTouches.length; i++) {
        const touch = ev.changedTouches[i];
        if (touch && touch.identifier === this.activeTouchId) {
          this.activeTouchId = null;
          break;
        }
      }
    };

    this.listen(this.canvas, 'touchend', endTouch, { passive: true });
    this.listen(this.canvas, 'touchcancel', endTouch, { passive: true });
  }
}
