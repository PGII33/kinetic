import type { HudSnapshot, MetaUpgradeId } from '../engine/types';

export interface OverlayCallbacks {
  onStart: () => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onSelectRelic: (id: string) => void;
  onOpenShop: (from: 'title' | 'gameover' | 'paused') => void;
  onOpenGuide: (from: 'title' | 'paused') => void;
  onCloseSub: () => void;
  onBuyUpgrade: (id: MetaUpgradeId) => void;
}

/**
 * Écrans superposés clairs et orientés joueur :
 * - Titre (pitch 3 étapes limpide + accès Forge & Guide)
 * - Forge (boutique d'améliorations permanentes avec Éclats ◇)
 * - Guide (explication visuelle des briques, balles, Parade vs Onde)
 * - Pause (avec détail des reliques actives)
 * - Draft de reliques (cartes propres sans jargon technique, option Réparation +1 PV)
 * - Fin de run (bilan des Éclats gagnés + accès direct à la Forge)
 */
export class Overlay {
  readonly element: HTMLElement;
  private readonly callbacks: OverlayCallbacks;
  private lastRenderKey = '';

  constructor(callbacks: OverlayCallbacks) {
    this.callbacks = callbacks;
    this.element = document.createElement('div');
    this.element.className = 'overlay';
  }

  update(snap: HudSnapshot): void {
    if (snap.phase === 'playing') {
      this.element.classList.remove('is-visible');
      this.lastRenderKey = 'playing';
      return;
    }

    const renderKey = [
      snap.phase,
      snap.room,
      snap.shards,
      snap.playerMaxHp,
      snap.bestScore,
      snap.bestRoom,
      snap.draftOptions.map((o) => `${o.id}:${o.currentStacks}`).join(','),
      snap.metaUpgrades.map((u) => `${u.id}:${u.level}:${u.canAfford ? 1 : 0}`).join(','),
      snap.relics.map((r) => `${r.id}:${r.stacks}`).join(','),
      snap.lastRunReward ? `${snap.lastRunReward.shardsEarned}` : '',
    ].join('|');

    if (renderKey === this.lastRenderKey) {
      return;
    }
    this.lastRenderKey = renderKey;
    this.element.classList.add('is-visible');

    switch (snap.phase) {
      case 'title':
        this.renderTitle(snap);
        break;
      case 'shop':
        this.renderShop(snap);
        break;
      case 'guide':
        this.renderGuide(snap);
        break;
      case 'paused':
        this.renderPause(snap);
        break;
      case 'relic-draft':
        this.renderRelicDraft(snap);
        break;
      case 'gameover':
        this.renderGameOver(snap);
        break;
    }
  }

  private renderTitle(snap: HudSnapshot): void {
    const canBuySomething = snap.metaUpgrades.some((u) => u.canAfford);
    this.element.innerHTML = `
      <div class="modal modal-title">
        <div class="title-top-row">
          <span class="eyebrow">PONG ROGUELITE</span>
          <span class="shard-pill">◇ ${snap.shards}</span>
        </div>
        <h1 class="brand">KINETIC</h1>

        <div class="pitch-steps">
          <div class="pitch-step">
            <span class="step-num">1</span>
            <div><strong>Casse le mur</strong> — brise les briques et les sbires</div>
          </div>
          <div class="pitch-step">
            <span class="step-num">2</span>
            <div><strong>Marque = K.O.</strong> — touche la ligne <span class="hl-cyan">cyan</span> pour tuer le boss</div>
          </div>
          <div class="pitch-step">
            <span class="step-num">3</span>
            <div><strong>Évolue</strong> — gagne des <span class="hl-shard">◇ Éclats</span> et renforce-toi à la Forge</div>
          </div>
        </div>

        <button type="button" class="primary-btn" data-action="start">LANCER LA RUN</button>

        <div class="btn-row">
          <button type="button" class="ghost-btn ${canBuySomething ? 'has-badge' : ''}" data-action="shop">
            FORGE ${canBuySomething ? '· ●' : ''}
          </button>
          <button type="button" class="ghost-btn" data-action="guide">COMMENT JOUER</button>
        </div>

        ${
          snap.bestScore > 0 || snap.bestRoom > 0
            ? `<div class="record-line">RECORD : <strong>${snap.bestScore}</strong> · MEILLEURE SALLE : <strong>${String(Math.max(1, snap.bestRoom)).padStart(2, '0')}</strong></div>`
            : ''
        }
      </div>
    `;

    this.bind('[data-action="start"]', () => this.callbacks.onStart());
    this.bind('[data-action="shop"]', () => this.callbacks.onOpenShop('title'));
    this.bind('[data-action="guide"]', () => this.callbacks.onOpenGuide('title'));
  }

  private renderShop(snap: HudSnapshot): void {
    const cards = snap.metaUpgrades
      .map((u) => {
        const pips = Array.from({ length: u.maxLevel }, (_, i) =>
          `<span class="lvl-pip ${i < u.level ? `is-on accent-${u.accent}` : ''}"></span>`,
        ).join('');
        const isMax = u.nextCost === null;
        return `
          <div class="upgrade-card accent-${u.accent}">
            <div class="upgrade-info">
              <div class="upgrade-header">
                <span class="upgrade-name">${u.name}</span>
                <span class="lvl-track">${pips}</span>
              </div>
              <div class="upgrade-desc">${u.shortDesc}</div>
              <div class="upgrade-bonus">${u.bonusText}</div>
            </div>
            <button
              type="button"
              class="buy-btn ${isMax ? 'is-max' : u.canAfford ? 'can-buy' : ''}"
              data-buy-id="${u.id}"
              ${isMax || !u.canAfford ? 'disabled' : ''}
            >
              ${isMax ? 'MAX' : `◇ ${u.nextCost}`}
            </button>
          </div>
        `;
      })
      .join('');

    this.element.innerHTML = `
      <div class="modal modal-wide modal-scroll">
        <div class="title-top-row">
          <span class="eyebrow hl-shard">FORGE PERMANENTE</span>
          <span class="shard-pill">◇ ${snap.shards}</span>
        </div>
        <h2 class="modal-heading">AMÉLIORATIONS</h2>
        <p class="lead-compact">Conservées entre toutes tes parties. Départ : ${snap.playerMaxHp} PV max.</p>
        <div class="upgrade-list">${cards}</div>
        <div class="btn-row">
          <button type="button" class="ghost-btn" data-action="back">RETOUR</button>
          <button type="button" class="primary-btn" data-action="play-now">JOUER</button>
        </div>
      </div>
    `;

    this.bind('[data-action="back"]', () => this.callbacks.onCloseSub());
    this.bind('[data-action="play-now"]', () => this.callbacks.onStart());
    this.element.querySelectorAll<HTMLButtonElement>('[data-buy-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.blur();
        const id = btn.dataset.buyId as MetaUpgradeId | undefined;
        if (id) this.callbacks.onBuyUpgrade(id);
      });
    });
  }

  private renderGuide(snap: HudSnapshot): void {
    this.element.innerHTML = `
      <div class="modal modal-wide modal-scroll">
        <div class="eyebrow hl-cyan">MANUEL RAPIDE</div>
        <h2 class="modal-heading">COMMENT JOUER</h2>

        <div class="guide-grid">
          <div class="guide-card">
            <strong class="hl-cyan">BUT = K.O. INSTANTANÉ</strong>
            <span>Pas de barre de PV boss : si une balle franchit la ligne cyan tout en haut, le boss meurt sur le coup.</span>
          </div>
          <div class="guide-card">
            <strong class="hl-orange">PARADE / SMASH (Espace · Clic G)</strong>
            <span>Fenêtre courte de timing. Annule la courbe ennemie, accélère la balle et inflige 2 dégâts aux briques.</span>
          </div>
          <div class="guide-card">
            <strong class="hl-orange">ONDE DE CHOC (Shift · Clic D)</strong>
            <span>Renvoie <strong>toutes</strong> les balles d’un coup vers une brèche, leur permet de <strong>percer</strong> les briques et d’<strong>étourdir</strong> le boss.</span>
          </div>
          <div class="guide-card">
            <strong>BRIQUES &amp; SBIRES</strong>
            <span>Cyan = fragile (1) · Blanche = blindée (2–3) · Orange ✦ = explosive en chaîne · Raquettes sbires = ont leurs propres PV.</span>
          </div>
          <div class="guide-card">
            <strong>CODES COULEUR BALLES</strong>
            <span>Blanche = principale (-1 PV si ratée) · <span class="hl-ally">Verte = alliée</span> (aucune perte de PV) · <span class="hl-danger">Rose = hostile</span> (boss multi-balles).</span>
          </div>
          <div class="guide-card">
            <strong>CONTRÔLES</strong>
            <span>Souris, Q/D, ←/→ ou glissement tactile. Glisser la raquette pendant l’impact ajoute de l’effet courbe (spin).</span>
          </div>
        </div>

        <button type="button" class="primary-btn" data-action="close-guide">
          ${snap.returnPhaseFromGuide === 'paused' ? 'RETOUR EN PAUSE' : 'COMPRIS'}
        </button>
      </div>
    `;
    this.bind('[data-action="close-guide"]', () => this.callbacks.onCloseSub());
  }

  private renderPause(snap: HudSnapshot): void {
    const relicRows =
      snap.relics.length === 0
        ? `<div class="pause-empty">Aucune relique pour le moment.</div>`
        : snap.relics
            .map(
              (r) => `
          <div class="pause-relic accent-${r.accent}">
            <span class="pause-relic-code">${r.shortCode}${r.stacks > 1 ? ` ×${r.stacks}` : ''}</span>
            <div class="pause-relic-text">
              <strong>${r.name}</strong>
              <span>${r.description}</span>
            </div>
          </div>`,
            )
            .join('');

    this.element.innerHTML = `
      <div class="modal modal-wide modal-scroll">
        <div class="eyebrow">SALLE ${String(snap.room).padStart(2, '0')} · ${snap.bossName}</div>
        <h2 class="modal-heading">PAUSE</h2>
        <div class="pause-relics-box">
          <div class="hud-label">RELIQUES ACTIVES (${snap.relics.length})</div>
          ${relicRows}
        </div>
        <div class="btn-stack">
          <button type="button" class="primary-btn" data-action="resume">REPRENDRE</button>
          <div class="btn-row">
            <button type="button" class="ghost-btn" data-action="guide">GUIDE</button>
            <button type="button" class="ghost-btn" data-action="restart">RECOMMENCER</button>
          </div>
          <button type="button" class="ghost-btn ghost-subtle" data-action="title">MENU TITRE</button>
        </div>
      </div>
    `;

    this.bind('[data-action="resume"]', () => this.callbacks.onResume());
    this.bind('[data-action="guide"]', () => this.callbacks.onOpenGuide('paused'));
    this.bind('[data-action="restart"]', () => this.callbacks.onRestart());
    this.bind('[data-action="title"]', () => this.callbacks.onReturnTitle());
  }

  private renderRelicDraft(snap: HudSnapshot): void {
    const cards = snap.draftOptions
      .map((opt) => {
        const lvlLabel = opt.isRepair
          ? 'SOIN IMMÉDIAT'
          : `NIV. ${opt.currentStacks + 1}/${opt.maxStacks}`;
        return `
          <button type="button" class="relic-card accent-${opt.accent}" data-relic-id="${opt.id}">
            <div class="relic-card-top">
              <span class="relic-tag">${opt.tag}</span>
              <span class="relic-lvl">${lvlLabel}</span>
            </div>
            <div class="relic-name">${opt.name}</div>
            <div class="relic-desc">${opt.description}</div>
          </button>
        `;
      })
      .join('');

    this.element.innerHTML = `
      <div class="modal modal-wide modal-scroll">
        <div class="title-top-row">
          <span class="eyebrow hl-cyan">SALLE ${String(snap.room).padStart(2, '0')} VAINCUE</span>
          <span class="shard-pill">◇ ${snap.shards}</span>
        </div>
        <h2 class="modal-heading">CHOISIR UN BONUS</h2>
        <p class="lead-compact">Tous les bonus sont plafonnés pour garder des duels tactiques.</p>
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
    const reward = snap.lastRunReward;
    const canBuySomething = snap.metaUpgrades.some((u) => u.canAfford);

    this.element.innerHTML = `
      <div class="modal modal-wide">
        <div class="eyebrow hl-danger">COQUE DÉTRUITE</div>
        <h2 class="modal-heading">FIN DE RUN</h2>

        ${
          reward
            ? `<div class="reward-banner">
                 <span>ÉCLATS GAGNÉS</span>
                 <strong class="hl-shard">+${reward.shardsEarned} ◇</strong>
               </div>`
            : ''
        }

        <div class="stats-grid">
          <div class="stat-box"><span>SCORE</span><strong>${snap.score}</strong></div>
          <div class="stat-box"><span>RECORD</span><strong>${snap.bestScore}</strong></div>
          <div class="stat-box"><span>SALLE</span><strong>${String(snap.room).padStart(2, '0')}</strong></div>
          <div class="stat-box"><span>BRIQUES</span><strong>${snap.bricksBroken}</strong></div>
          <div class="stat-box"><span>SBIRES</span><strong>${snap.minionsBroken}</strong></div>
          <div class="stat-box"><span>PARFAITS</span><strong>${snap.perfectCount}</strong></div>
        </div>

        <div class="btn-stack">
          <button type="button" class="primary-btn" data-action="restart">NOUVELLE RUN</button>
          <div class="btn-row">
            <button type="button" class="ghost-btn ${canBuySomething ? 'has-badge' : ''}" data-action="shop">
              FORGE (◇ ${snap.shards}) ${canBuySomething ? '●' : ''}
            </button>
            <button type="button" class="ghost-btn" data-action="title">MENU</button>
          </div>
        </div>
      </div>
    `;

    this.bind('[data-action="restart"]', () => this.callbacks.onRestart());
    this.bind('[data-action="shop"]', () => this.callbacks.onOpenShop('gameover'));
    this.bind('[data-action="title"]', () => this.callbacks.onReturnTitle());
  }

  private bind(selector: string, fn: () => void): void {
    this.element.querySelector(selector)?.addEventListener('click', (e) => {
      (e.currentTarget as HTMLButtonElement).blur();
      fn();
    });
  }
}
