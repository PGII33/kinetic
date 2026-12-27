import type { HudSnapshot } from '../engine/types';

export interface OverlayCallbacks {
  onStart: () => void;
  onResume: () => void;
  onRestart: () => void;
  onSelectRelic: (id: string) => void;
}

/**
 * Écrans superposés : Titre, Pause, Sélection de relique (Draft roguelite) et Game Over.
 */
export class Overlay {
  readonly element: HTMLElement;
  private readonly callbacks: OverlayCallbacks;
  private lastPhase: HudSnapshot['phase'] | null = null;
  private lastDraftKey = '';

  constructor(callbacks: OverlayCallbacks) {
    this.callbacks = callbacks;
    this.element = document.createElement('div');
    this.element.className = 'overlay';
  }

  update(snap: HudSnapshot): void {
    if (snap.phase === 'playing') {
      this.element.classList.remove('is-visible');
      this.lastPhase = 'playing';
      return;
    }

    const draftKey = snap.draftOptions.map((o) => o.id).join(',');
    if (snap.phase === this.lastPhase && draftKey === this.lastDraftKey) {
      return;
    }
    this.lastPhase = snap.phase;
    this.lastDraftKey = draftKey;
    this.element.classList.add('is-visible');

    if (snap.phase === 'title') {
      this.renderTitle(snap);
    } else if (snap.phase === 'paused') {
      this.renderPause();
    } else if (snap.phase === 'relic-draft') {
      this.renderRelicDraft(snap);
    } else if (snap.phase === 'gameover') {
      this.renderGameOver(snap);
    }
  }

  private renderTitle(snap: HudSnapshot): void {
    this.element.innerHTML = `
      <div class="modal modal-title">
        <div class="eyebrow">PONG ROGUELITE · VERTICAL</div>
        <h1 class="brand">KINETIC</h1>
        <p class="lead">
          Déplace, courbe tes tirs, claque un <span class="hl-orange">Perfect Hit</span>
          sur la fenêtre de 150&nbsp;ms et brise le <span class="hl-cyan">noyau</span>.
        </p>

        <div class="controls-grid">
          <div class="ctrl-item"><strong>Q / D · ← → · SOURIS</strong><span>Déplacement</span></div>
          <div class="ctrl-item"><strong>ESPACE · CLIC G</strong><span>Parade / Smash (150 ms)</span></div>
          <div class="ctrl-item"><strong>SHIFT · CLIC D</strong><span>Onde de choc</span></div>
          <div class="ctrl-item"><strong>TACTILE ANDROID</strong><span>Glisser + boutons</span></div>
        </div>

        <button type="button" class="primary-btn" data-action="start">LANCER LA RUN</button>
        ${
          snap.bestScore > 0
            ? `<div class="record-line">RECORD : <strong>${snap.bestScore}</strong></div>`
            : ''
        }
      </div>
    `;
    this.element.querySelector('[data-action="start"]')?.addEventListener('click', (e) => {
      (e.currentTarget as HTMLButtonElement).blur();
      this.callbacks.onStart();
    });
  }

  private renderPause(): void {
    this.element.innerHTML = `
      <div class="modal">
        <div class="eyebrow">INTERRUPTION</div>
        <h2 class="modal-heading">PAUSE</h2>
        <div class="btn-stack">
          <button type="button" class="primary-btn" data-action="resume">REPRENDRE</button>
          <button type="button" class="ghost-btn" data-action="restart">RECOMMENCER</button>
        </div>
      </div>
    `;
    this.element.querySelector('[data-action="resume"]')?.addEventListener('click', (e) => {
      (e.currentTarget as HTMLButtonElement).blur();
      this.callbacks.onResume();
    });
    this.element.querySelector('[data-action="restart"]')?.addEventListener('click', (e) => {
      (e.currentTarget as HTMLButtonElement).blur();
      this.callbacks.onRestart();
    });
  }

  private renderRelicDraft(snap: HudSnapshot): void {
    const cards = snap.draftOptions
      .map(
        (opt) => `
        <button type="button" class="relic-card accent-${opt.accent}" data-relic-id="${opt.id}">
          <div class="relic-card-top">
            <span class="relic-tag">${opt.tag}</span>
            <code class="relic-hook">${opt.hookLabel}</code>
          </div>
          <div class="relic-name">${opt.name}</div>
          <div class="relic-desc">${opt.description}</div>
        </button>
      `,
      )
      .join('');

    this.element.innerHTML = `
      <div class="modal modal-wide">
        <div class="eyebrow hl-cyan">SALLE ${String(snap.room).padStart(2, '0')} NETTOYÉE</div>
        <h2 class="modal-heading">CHOISIR UNE RELIQUE</h2>
        <p class="lead-compact">Chaque relique se branche sur un hook de l'EventBus TypeScript.</p>
        <div class="relic-grid">${cards}</div>
      </div>
    `;

    this.element.querySelectorAll<HTMLButtonElement>('[data-relic-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.blur();
        const id = btn.dataset.relicId;
        if (id) this.callbacks.onSelectRelic(id);
      });
    });
  }

  private renderGameOver(snap: HudSnapshot): void {
    this.element.innerHTML = `
      <div class="modal">
        <div class="eyebrow hl-orange">RUPTURE D'INTÉGRITÉ</div>
        <h2 class="modal-heading">FIN DE RUN</h2>
        <div class="stats-grid">
          <div class="stat-box"><span>SCORE</span><strong>${snap.score}</strong></div>
          <div class="stat-box"><span>RECORD</span><strong>${snap.bestScore}</strong></div>
          <div class="stat-box"><span>SALLE</span><strong>${String(snap.room).padStart(2, '0')}</strong></div>
          <div class="stat-box"><span>MAX RALLY</span><strong>${snap.maxRally}</strong></div>
          <div class="stat-box"><span>PERFECTS</span><strong>${snap.perfectCount}</strong></div>
          <div class="stat-box"><span>RELIQUES</span><strong>${snap.relics.length}</strong></div>
        </div>
        <button type="button" class="primary-btn" data-action="restart">NOUVELLE RUN</button>
      </div>
    `;
    this.element.querySelector('[data-action="restart"]')?.addEventListener('click', (e) => {
      (e.currentTarget as HTMLButtonElement).blur();
      this.callbacks.onRestart();
    });
  }
}
