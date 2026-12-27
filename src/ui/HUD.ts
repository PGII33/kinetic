import type { HudSnapshot } from '../engine/types';

export interface HudCallbacks {
  onPause: () => void;
  onToggleMute: () => void;
  onParry: () => void;
  onSkill: () => void;
}

/**
 * HUD minimaliste superposé à l'arène :
 * - En haut : nom du boss, PV boss, numéro de salle, pause & audio
 * - En bas : PV joueur (losanges), multiplicateur & jauge d'énergie de rallye,
 *   badges des reliques actives, et boutons tactiles dédiés pour Android.
 */
export class HUD {
  readonly element: HTMLElement;
  private readonly topRoomEl: HTMLElement;
  private readonly topBossEl: HTMLElement;
  private readonly topHpEl: HTMLElement;
  private readonly scoreEl: HTMLElement;
  private readonly muteBtn: HTMLButtonElement;

  private readonly hpTrackEl: HTMLElement;
  private readonly multEl: HTMLElement;
  private readonly rallyEl: HTMLElement;
  private readonly energyFillEl: HTMLElement;
  private readonly energyValEl: HTMLElement;
  private readonly relicsEl: HTMLElement;

  private readonly parryBtn: HTMLButtonElement;
  private readonly skillBtn: HTMLButtonElement;

  private lastHpKey = '';
  private lastRelicsKey = '';

  constructor(callbacks: HudCallbacks) {
    this.element = document.createElement('div');
    this.element.className = 'hud';
    this.element.innerHTML = `
      <header class="hud-top">
        <div class="hud-boss-meta">
          <div class="hud-room-line">
            <span class="hud-room" data-el="room">SALLE 01</span>
            <span class="hud-sep">/</span>
            <span class="hud-score" data-el="score">0000</span>
          </div>
          <div class="hud-boss-line">
            <span class="hud-boss-name" data-el="boss">AEGIS-01</span>
            <span class="hud-boss-hp" data-el="boss-hp">100 / 100</span>
          </div>
        </div>
        <div class="hud-actions">
          <button type="button" class="icon-btn" data-el="mute" aria-label="Son">SFX</button>
          <button type="button" class="icon-btn" data-el="pause" aria-label="Pause">II</button>
        </div>
      </header>

      <footer class="hud-bottom">
        <div class="hud-relics" data-el="relics"></div>

        <div class="hud-status-row">
          <div class="hud-hp-group">
            <span class="hud-label">INTÉGRITÉ</span>
            <div class="hud-hp-track" data-el="player-hp"></div>
          </div>

          <div class="hud-energy-group">
            <div class="hud-energy-meta">
              <span class="hud-mult" data-el="mult">x1.0</span>
              <span class="hud-rally" data-el="rally">00 HIT</span>
              <span class="hud-energy-val" data-el="energy-val">40%</span>
            </div>
            <div class="energy-bar">
              <div class="energy-fill" data-el="energy-fill"></div>
            </div>
          </div>
        </div>

        <div class="touch-controls">
          <button type="button" class="action-btn action-parry" data-el="btn-parry">
            <span class="action-title">PARADE</span>
            <span class="action-sub">ESPACE · CLIC G</span>
          </button>
          <button type="button" class="action-btn action-skill" data-el="btn-skill">
            <span class="action-title">ONDE DE CHOC</span>
            <span class="action-sub">SHIFT · CLIC D</span>
          </button>
        </div>
      </footer>
    `;

    this.topRoomEl = this.q('[data-el="room"]');
    this.topBossEl = this.q('[data-el="boss"]');
    this.topHpEl = this.q('[data-el="boss-hp"]');
    this.scoreEl = this.q('[data-el="score"]');
    this.muteBtn = this.q('[data-el="mute"]') as HTMLButtonElement;
    const pauseBtn = this.q('[data-el="pause"]') as HTMLButtonElement;

    this.hpTrackEl = this.q('[data-el="player-hp"]');
    this.multEl = this.q('[data-el="mult"]');
    this.rallyEl = this.q('[data-el="rally"]');
    this.energyFillEl = this.q('[data-el="energy-fill"]');
    this.energyValEl = this.q('[data-el="energy-val"]');
    this.relicsEl = this.q('[data-el="relics"]');

    this.parryBtn = this.q('[data-el="btn-parry"]') as HTMLButtonElement;
    this.skillBtn = this.q('[data-el="btn-skill"]') as HTMLButtonElement;

    pauseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      pauseBtn.blur();
      callbacks.onPause();
    });
    this.muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.muteBtn.blur();
      callbacks.onToggleMute();
    });

    // `pointerdown` garantit une réactivité instantanée sur Android (zéro délai 300 ms)
    const bindInstant = (btn: HTMLButtonElement, fn: () => void): void => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        fn();
      });
    };
    bindInstant(this.parryBtn, callbacks.onParry);
    bindInstant(this.skillBtn, callbacks.onSkill);
  }

  update(snap: HudSnapshot): void {
    const visible = snap.phase !== 'title';
    this.element.classList.toggle('is-hidden', !visible);

    this.topRoomEl.textContent = `SALLE ${String(snap.room).padStart(2, '0')}`;
    this.topBossEl.textContent = snap.bossName;
    this.topHpEl.textContent = `${snap.bossHp} / ${snap.bossMaxHp}`;
    this.scoreEl.textContent = String(snap.score).padStart(4, '0');
    this.muteBtn.textContent = snap.muted ? 'OFF' : 'SFX';
    this.muteBtn.classList.toggle('is-muted', snap.muted);

    // PV joueur (losanges minimalistes, reconstruits uniquement si changés)
    const hpKey = `${snap.playerHp}/${snap.playerMaxHp}`;
    if (hpKey !== this.lastHpKey) {
      this.lastHpKey = hpKey;
      const diamonds: string[] = [];
      for (let i = 0; i < snap.playerMaxHp; i++) {
        diamonds.push(`<span class="hp-pip ${i < snap.playerHp ? 'is-full' : ''}"></span>`);
      }
      this.hpTrackEl.innerHTML = diamonds.join('');
    }

    // Rallye & énergie
    const formattedMult = `x${snap.multiplier.toFixed(2).replace(/\.?0+$/, '')}`;
    this.multEl.textContent = formattedMult;
    this.multEl.classList.toggle('is-hot', snap.multiplier >= 2);
    this.rallyEl.textContent = `${String(snap.rallyCount).padStart(2, '0')} HIT`;

    const energyPct = Math.round((snap.energy / snap.maxEnergy) * 100);
    this.energyFillEl.style.width = `${energyPct}%`;
    this.energyValEl.textContent = `${energyPct}%`;
    this.energyFillEl.classList.toggle('is-ready', snap.skillReady);

    // Boutons d'action (desktop hint + boutons tactiles Android)
    this.parryBtn.classList.toggle('is-active', snap.parryActive);
    this.parryBtn.classList.toggle('is-cooling', snap.parryReadyRatio < 0.99 && !snap.parryActive);
    this.parryBtn.style.setProperty('--progress', `${Math.round(snap.parryReadyRatio * 100)}%`);

    this.skillBtn.classList.toggle('is-ready', snap.skillReady);
    this.skillBtn.disabled = !snap.skillReady;
    const skillSub = this.skillBtn.querySelector('.action-sub');
    if (skillSub) {
      skillSub.textContent = snap.skillReady
        ? `PRÊT (${snap.shockwaveCost} ÉN.) · SHIFT`
        : `${Math.floor(snap.energy)}/${snap.shockwaveCost} ÉN.`;
    }

    // Reliques actives (mises à jour uniquement si la liste change)
    const relicsKey = snap.relics.map((r) => r.id).join(',');
    if (relicsKey !== this.lastRelicsKey) {
      this.lastRelicsKey = relicsKey;
      if (snap.relics.length === 0) {
        this.relicsEl.innerHTML = '';
      } else {
        this.relicsEl.innerHTML = snap.relics
          .map((r) => `<span class="relic-chip accent-${r.accent}">${r.name}</span>`)
          .join('');
      }
    }
  }

  private q(selector: string): HTMLElement {
    const el = this.element.querySelector(selector);
    if (!el) throw new Error(`Élément HUD manquant : ${selector}`);
    return el as HTMLElement;
  }
}
