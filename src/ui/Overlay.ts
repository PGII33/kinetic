import type { AltarOption, HudSnapshot, MetaUpgradeId, RoomKind } from '../engine/types';

export interface OverlayCallbacks {
  onStart: () => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onSelectRelic: (id: string) => void;
  onSelectAltar: (id: AltarOption['id']) => void;
  onSelectNextRoom: (kind: RoomKind) => void;
  onOpenShop: (from: 'title' | 'gameover' | 'paused') => void;
  onOpenGuide: (from: 'title' | 'paused') => void;
  onCloseSub: () => void;
  onBuyUpgrade: (id: MetaUpgradeId) => void;
  onContinueInfinite: () => void;
  onToggleReducedMotion: () => void;
  onResetProgress: () => void;
}

/**
 * Écrans superposés clairs et orientés joueur.
 */
export class Overlay {
  readonly element: HTMLElement;
  private readonly callbacks: OverlayCallbacks;
  private lastRenderKey = '';
  private shopTab: 'upgrades' | 'achievements' = 'upgrades';
  private resetConfirmArmed = false;

  constructor(callbacks: OverlayCallbacks) {
    this.callbacks = callbacks;
    this.element = document.createElement('div');
    this.element.className = 'overlay';
  }

  update(snap: HudSnapshot): void {
    if (snap.phase === 'playing') {
      this.element.classList.remove('is-visible');
      this.element.setAttribute('aria-hidden', 'true');
      this.element.innerHTML = '';
      this.lastRenderKey = 'playing';
      return;
    }

    const renderKey = [
      snap.phase,
      this.shopTab,
      snap.room,
      snap.shards,
      snap.playerHp,
      snap.playerMaxHp,
      snap.bestScore,
      snap.bestRoom,
      snap.achievementsUnlockedCount,
      snap.reducedMotion ? 1 : 0,
      this.resetConfirmArmed ? 1 : 0,
      snap.nextRoomPreview?.room ?? '',
      snap.selectedNextRoomKind ?? '',
      snap.draftOptions.map((o) => `${o.id}:${o.currentStacks}`).join(','),
      snap.altarOptions.map((a) => `${a.id}:${a.disabled ? 1 : 0}`).join(','),
      snap.metaUpgrades.map((u) => `${u.id}:${u.level}:${u.canAfford ? 1 : 0}`).join(','),
      snap.relics.map((r) => `${r.id}:${r.stacks}`).join(','),
      snap.lastRunReward ? `${snap.lastRunReward.shardsEarned}` : '',
    ].join('|');

    if (renderKey === this.lastRenderKey) {
      return;
    }
    this.lastRenderKey = renderKey;
    this.element.classList.add('is-visible');
    this.element.setAttribute('aria-hidden', 'false');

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
      case 'altar':
        this.renderAltar(snap);
        break;
      case 'victory':
        this.renderVictory(snap);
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
            <div><strong>Enchaîne les secteurs</strong> — Duels, Brèches, Essaims, Coffres, Élites &amp; Boss</div>
          </div>
          <div class="pitch-step">
            <span class="step-num">2</span>
            <div><strong>Marque = Victoire</strong> — traverse le mur et touche la ligne de but</div>
          </div>
          <div class="pitch-step">
            <span class="step-num">3</span>
            <div><strong>Évolue</strong> — dépense tes <span class="hl-shard">◇ Éclats</span> à la Forge entre les runs</div>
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
    const upgradesHtml = snap.metaUpgrades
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

    const achievementsHtml = snap.achievements
      .map((a) => {
        const pct = Math.round((a.progress / a.target) * 100);
        return `
          <div class="ach-card ${a.unlocked ? 'is-unlocked' : ''}">
            <div class="ach-info">
              <div class="ach-header">
                <span class="ach-name">${a.unlocked ? '✓ ' : ''}${a.name}</span>
                <span class="ach-reward">${a.unlocked ? 'OBTENU' : `+${a.reward} ◇`}</span>
              </div>
              <div class="ach-desc">${a.description}</div>
              <div class="ach-bar">
                <div class="ach-fill" style="width:${pct}%"></div>
              </div>
            </div>
            <span class="ach-count">${a.progress}/${a.target}</span>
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
        <div class="shop-tabs">
          <button type="button" class="tab-btn ${this.shopTab === 'upgrades' ? 'is-active' : ''}" data-tab="upgrades">
            AMÉLIORATIONS
          </button>
          <button type="button" class="tab-btn ${this.shopTab === 'achievements' ? 'is-active' : ''}" data-tab="achievements">
            SUCCÈS (${snap.achievementsUnlockedCount}/${snap.achievements.length})
          </button>
        </div>
        ${
          this.shopTab === 'upgrades'
            ? `<p class="lead-compact">Conservées entre toutes tes parties. Départ : ${snap.playerMaxHp} PV max.</p>
               <div class="upgrade-list">${upgradesHtml}</div>`
            : `<p class="lead-compact">Chaque succès débloque automatiquement sa récompense en ◇ Éclats.</p>
               <div class="upgrade-list">${achievementsHtml}</div>`
        }
        <div class="shop-footer-meta">
          <span>${snap.totalRuns} RUNS · ${snap.totalBosses} SALLES</span>
          <div class="shop-toggles">
            <button type="button" class="mini-btn" data-action="motion">${snap.reducedMotion ? 'EFFETS: DOUX' : 'EFFETS: MAX'}</button>
            <button type="button" class="mini-btn ${this.resetConfirmArmed ? 'is-danger' : ''}" data-action="reset">
              ${this.resetConfirmArmed ? 'CONFIRMER ?' : 'RESET'}
            </button>
          </div>
        </div>
        <div class="btn-row">
          <button type="button" class="ghost-btn" data-action="back">RETOUR</button>
          <button type="button" class="primary-btn" data-action="play-now">JOUER</button>
        </div>
      </div>
    `;

    this.bind('[data-action="back"]', () => {
      this.resetConfirmArmed = false;
      this.callbacks.onCloseSub();
    });
    this.bind('[data-action="play-now"]', () => {
      this.resetConfirmArmed = false;
      this.callbacks.onStart();
    });
    this.bind('[data-action="motion"]', () => this.callbacks.onToggleReducedMotion());
    this.bind('[data-action="reset"]', () => {
      if (!this.resetConfirmArmed) {
        this.resetConfirmArmed = true;
        this.lastRenderKey = '';
        this.update(snap);
        return;
      }
      this.resetConfirmArmed = false;
      this.callbacks.onResetProgress();
    });
    this.element.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.tab as 'upgrades' | 'achievements' | undefined;
        if (t && t !== this.shopTab) {
          this.shopTab = t;
          this.lastRenderKey = '';
          this.update(snap);
        }
      });
    });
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
            <strong class="hl-cyan">4 SALLES PAR SECTEUR</strong>
            <span><strong>Duel</strong> → <strong>Brèche</strong> (casse-brique), <strong>Essaim</strong> (sbires) ou <strong>Coffre</strong> (3 noyaux ◇) → <strong>Élite</strong> → <strong>Boss</strong>.</span>
          </div>
          <div class="guide-card">
            <strong class="hl-shard">ÉLÉMENTS D’ARÈNE</strong>
            <span><strong>Bumpers violets</strong> (rebond + énergie), <strong>Porte Turbo</strong> (perce 1 brique), <strong>Flux latéral</strong> (déviation), <strong>Cibles ◇</strong> (bonus Éclats).</span>
          </div>
          <div class="guide-card">
            <strong class="hl-orange">PARADE / SMASH (Espace · Clic G)</strong>
            <span>Timing court : annule courbe et vent, accélère la balle et inflige 2 dégâts aux briques.</span>
          </div>
          <div class="guide-card">
            <strong class="hl-orange">ONDE DE CHOC (Shift · Clic D)</strong>
            <span>Renvoie <strong>toutes</strong> les balles vers une brèche, leur permet de <strong>percer</strong> les briques et d’<strong>étourdir</strong> le boss.</span>
          </div>
          <div class="guide-card">
            <strong>BRIQUES &amp; NOYAUX</strong>
            <span>Cyan = fragile · Blanche = blindée (2–3 PV) · Orange ✦ = explosive · Or ◇ = noyau de Coffre.</span>
          </div>
          <div class="guide-card">
            <strong>CODES COULEUR BALLES</strong>
            <span>Blanche = principale (-1 PV) · <span class="hl-ally">Verte = alliée</span> (gratuite) · <span class="hl-danger">Rose = hostile</span> (boss multi-balles).</span>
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
        <div class="eyebrow">SECTEUR ${snap.sector} · ${snap.biomeLabel}</div>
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
    const next = snap.nextRoomPreview;
    const choices = snap.nextRoomChoices;
    const cards = snap.draftOptions
      .map((opt, idx) => {
        const lvlLabel = opt.isRepair
          ? 'SOIN IMMÉDIAT'
          : `NIV. ${opt.currentStacks + 1}/${opt.maxStacks}`;
        return `
          <button type="button" class="relic-card accent-${opt.accent}" data-relic-id="${opt.id}">
            <div class="relic-card-top">
              <span class="relic-tag">[${idx + 1}] ${opt.tag}</span>
              <span class="relic-lvl">${lvlLabel}</span>
            </div>
            <div class="relic-name">${opt.name}</div>
            <div class="relic-desc">${opt.description}</div>
          </button>
        `;
      })
      .join('');

    const routeSection =
      choices.length > 0
        ? `<div class="route-picker">
             <div class="hud-label">CHOISIS TA PROCHAINE SALLE</div>
             <div class="route-grid">
               ${choices
                 .map((c) => {
                   const active = c.roomKind === snap.selectedNextRoomKind;
                   return `
                     <button type="button" class="route-btn kind-${c.roomKind} ${active ? 'is-selected' : ''}" data-next-kind="${c.roomKind}">
                       <strong>${c.roomKindLabel}</strong>
                       <span>${c.mechanicTag}</span>
                     </button>
                   `;
                 })
                 .join('')}
             </div>
           </div>`
        : next
          ? `<div class="next-room-pill kind-${next.roomKind}">
               <span>SUIVANT : <strong>${next.roomKindLabel}</strong> · ${next.name}</span>
               <span class="next-tag">${next.mechanicTag} · ${next.biomeLabel}</span>
             </div>`
          : `<p class="lead-compact">Tous les bonus sont plafonnés pour garder des duels tactiques.</p>`;

    this.element.innerHTML = `
      <div class="modal modal-wide modal-scroll">
        <div class="title-top-row">
          <span class="eyebrow hl-cyan">${snap.roomKindLabel} ${String(snap.room).padStart(2, '0')} VAINCUE</span>
          <span class="shard-pill">◇ ${snap.shards}</span>
        </div>
        <h2 class="modal-heading">CHOISIR UN BONUS</h2>
        ${routeSection}
        <div class="relic-grid">${cards}</div>
      </div>
    `;

    this.element.querySelectorAll<HTMLButtonElement>('[data-next-kind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.blur();
        const kind = btn.dataset.nextKind as RoomKind | undefined;
        if (kind) this.callbacks.onSelectNextRoom(kind);
      });
    });

    this.element.querySelectorAll<HTMLButtonElement>('[data-relic-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.blur();
        const id = btn.dataset.relicId;
        if (id) this.callbacks.onSelectRelic(id);
      });
    });
  }

  private renderAltar(snap: HudSnapshot): void {
    const cards = snap.altarOptions
      .map(
        (opt, idx) => `
          <button
            type="button"
            class="relic-card accent-${opt.accent === 'danger' ? 'orange' : opt.accent === 'shard' ? 'white' : opt.accent}"
            data-altar-id="${opt.id}"
            ${opt.disabled ? 'disabled' : ''}
          >
            <div class="relic-card-top">
              <span class="relic-tag">[${idx + 1}] ${opt.tag}</span>
              <span class="relic-lvl">${opt.disabled ? 'INDISPONIBLE' : 'AVANT LE BOSS'}</span>
            </div>
            <div class="relic-name">${opt.title}</div>
            <div class="relic-desc">${opt.description}</div>
          </button>
        `,
      )
      .join('');

    this.element.innerHTML = `
      <div class="modal modal-wide modal-scroll">
        <div class="title-top-row">
          <span class="eyebrow hl-shard">SECTEUR ${snap.sector} · AUTEL</span>
          <span class="shard-pill">◇ ${snap.shards} · ${snap.playerHp}/${snap.playerMaxHp} PV</span>
        </div>
        <h2 class="modal-heading">FORGE DE TERRAIN</h2>
        <p class="lead-compact">Choisis un pacte avant d’affronter le Boss du secteur.</p>
        <div class="relic-grid">${cards}</div>
      </div>
    `;

    this.element.querySelectorAll<HTMLButtonElement>('[data-altar-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.blur();
        const id = btn.dataset.altarId as AltarOption['id'] | undefined;
        if (id) this.callbacks.onSelectAltar(id);
      });
    });
  }

  private renderVictory(snap: HudSnapshot): void {
    this.element.innerHTML = `
      <div class="modal modal-wide">
        <div class="eyebrow hl-shard">CITADELLE CONQUISE · SECTEUR 5</div>
        <h2 class="modal-heading">VICTOIRE !</h2>
        <p class="lead-compact">Tu as vaincu NEXUS-05 et traversé les 5 biomes.</p>

        <div class="reward-banner">
          <span>PRIME DE VICTOIRE</span>
          <strong class="hl-shard">+${snap.victoryBonusShards} ◇</strong>
        </div>

        <div class="stats-grid">
          <div class="stat-box"><span>SCORE</span><strong>${snap.score}</strong></div>
          <div class="stat-box"><span>BRIQUES</span><strong>${snap.bricksBroken}</strong></div>
          <div class="stat-box"><span>SBIRES</span><strong>${snap.minionsBroken}</strong></div>
          <div class="stat-box"><span>PARFAITS</span><strong>${snap.perfectCount}</strong></div>
          <div class="stat-box"><span>MAX RALLY</span><strong>${snap.maxRally}</strong></div>
          <div class="stat-box"><span>ÉCLATS RUN</span><strong>+${snap.runShardsEarned}</strong></div>
        </div>

        <div class="btn-stack">
          <button type="button" class="primary-btn" data-action="infinite">CONTINUER EN INFINI (MK-2)</button>
          <div class="btn-row">
            <button type="button" class="ghost-btn" data-action="restart">NOUVELLE RUN</button>
            <button type="button" class="ghost-btn" data-action="title">MENU</button>
          </div>
        </div>
      </div>
    `;

    this.bind('[data-action="infinite"]', () => this.callbacks.onContinueInfinite());
    this.bind('[data-action="restart"]', () => this.callbacks.onRestart());
    this.bind('[data-action="title"]', () => this.callbacks.onReturnTitle());
  }

  private renderGameOver(snap: HudSnapshot): void {
    const reward = snap.lastRunReward;
    const canBuySomething = snap.metaUpgrades.some((u) => u.canAfford);

    this.element.innerHTML = `
      <div class="modal modal-wide">
        <div class="eyebrow hl-danger">COQUE DÉTRUITE · SECTEUR ${snap.sector}</div>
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
