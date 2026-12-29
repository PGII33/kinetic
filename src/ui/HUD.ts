import { ARENA, type HudSnapshot } from '../engine/types';

export interface HudCallbacks {
  onPause: () => void;
  onToggleMute: () => void;
  onParry: () => void;
  onSkill: () => void;
}

/**
 * HUD compact avec indicateur de secteur (Duel → Brèche/Essaim/Coffre → Élite → Boss),
 * badge de type de salle, et barre de reliques plafonnée sur une seule ligne.
 */
export class HUD {
  readonly element: HTMLElement;
  private readonly topSectorEl: HTMLElement;
  private readonly sectorNodesEl: HTMLElement;
  private readonly topKindEl: HTMLElement;
  private readonly topBossEl: HTMLElement;
  private readonly topStatusEl: HTMLElement;
  private readonly scoreEl: HTMLElement;
  private readonly shardsEl: HTMLElement;
  private readonly muteBtn: HTMLButtonElement;

  private readonly hpTrackEl: HTMLElement;
  private readonly multEl: HTMLElement;
  private readonly rallyEl: HTMLElement;
  private readonly energyFillEl: HTMLElement;
  private readonly energyValEl: HTMLElement;
  private readonly relicsEl: HTMLElement;
  private readonly toastEl: HTMLElement;

  private readonly parryBtn: HTMLButtonElement;
  private readonly skillBtn: HTMLButtonElement;
  private readonly skillSubEl: HTMLElement;

  private lastHpKey = '';
  private lastRelicsKey = '';
  private lastNodesKey = '';

  constructor(callbacks: HudCallbacks) {
    this.element = document.createElement('div');
    this.element.className = 'hud';
    this.element.innerHTML = `
      <header class="hud-top">
        <div class="hud-boss-meta">
          <div class="hud-room-line">
            <span class="hud-sector" data-el="sector">SEC 1</span>
            <span class="sector-nodes" data-el="nodes"></span>
            <span class="hud-sep">·</span>
            <span class="hud-score" data-el="score">0000</span>
            <span class="hud-sep">·</span>
            <span class="hud-shards" data-el="shards">◇ 0</span>
          </div>
          <div class="hud-boss-line">
            <span class="room-kind-pill" data-el="kind">DUEL</span>
            <span class="hud-boss-name" data-el="boss">VIGILE</span>
            <span class="hud-boss-status" data-el="boss-status">5/5 MUR</span>
          </div>
        </div>
        <div class="hud-actions">
          <button type="button" class="icon-btn" data-el="mute" aria-label="Son">SFX</button>
          <button type="button" class="icon-btn" data-el="pause" aria-label="Pause">II</button>
        </div>
      </header>

      <footer class="hud-bottom">
        <div class="hud-toast" data-el="toast"></div>
        <div class="hud-relics" data-el="relics" aria-label="Reliques actives"></div>

        <div class="hud-status-row">
          <div class="hud-hp-group">
            <span class="hud-label">PV</span>
            <div class="hud-hp-track" data-el="player-hp"></div>
          </div>

          <div class="hud-energy-group">
            <div class="hud-energy-meta">
              <span class="hud-mult" data-el="mult">x1</span>
              <span class="hud-rally" data-el="rally">00 HIT</span>
              <span class="hud-energy-val" data-el="energy-val">48%</span>
            </div>
            <div class="energy-bar">
              <div class="energy-fill" data-el="energy-fill"></div>
            </div>
          </div>
        </div>

        <div class="touch-controls">
          <button type="button" class="action-btn action-parry" data-el="btn-parry">
            <span class="action-title">PARADE · SMASH</span>
            <span class="action-sub">ESPACE · CLIC G</span>
          </button>
          <button type="button" class="action-btn action-skill" data-el="btn-skill">
            <span class="action-title">ONDE DE CHOC</span>
            <span class="action-sub" data-el="skill-sub">PERCE + ÉTOURDIT · SHIFT</span>
          </button>
        </div>
      </footer>
    `;

    this.topSectorEl = this.q('[data-el="sector"]');
    this.sectorNodesEl = this.q('[data-el="nodes"]');
    this.topKindEl = this.q('[data-el="kind"]');
    this.topBossEl = this.q('[data-el="boss"]');
    this.topStatusEl = this.q('[data-el="boss-status"]');
    this.scoreEl = this.q('[data-el="score"]');
    this.shardsEl = this.q('[data-el="shards"]');
    this.muteBtn = this.q('[data-el="mute"]') as HTMLButtonElement;
    const pauseBtn = this.q('[data-el="pause"]') as HTMLButtonElement;

    this.hpTrackEl = this.q('[data-el="player-hp"]');
    this.multEl = this.q('[data-el="mult"]');
    this.rallyEl = this.q('[data-el="rally"]');
    this.energyFillEl = this.q('[data-el="energy-fill"]');
    this.energyValEl = this.q('[data-el="energy-val"]');
    this.relicsEl = this.q('[data-el="relics"]');
    this.toastEl = this.q('[data-el="toast"]');

    this.parryBtn = this.q('[data-el="btn-parry"]') as HTMLButtonElement;
    this.skillBtn = this.q('[data-el="btn-skill"]') as HTMLButtonElement;
    this.skillSubEl = this.q('[data-el="skill-sub"]');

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
    const visible = snap.phase === 'playing' || snap.phase === 'paused' || snap.phase === 'relic-draft';
    this.element.classList.toggle('is-hidden', !visible);

    this.topSectorEl.textContent = `S${snap.sector}`;
    this.scoreEl.textContent = String(snap.score).padStart(4, '0');
    this.shardsEl.textContent = `◇ ${snap.shards}`;

    const nodesKey = `${snap.sector}:${snap.stepInSector}:${snap.sectorNodeKinds.join(',')}`;
    if (nodesKey !== this.lastNodesKey) {
      this.lastNodesKey = nodesKey;
      this.sectorNodesEl.innerHTML = snap.sectorNodeKinds
        .map((kind, i) => {
          const step = i + 1;
          const state = step < snap.stepInSector ? 'is-done' : step === snap.stepInSector ? 'is-now' : '';
          return `<span class="s-node kind-${kind} ${state}" title="${kind.toUpperCase()}"></span>`;
        })
        .join('');
    }

    this.topKindEl.textContent = snap.roomKindLabel;
    this.topKindEl.className = `room-kind-pill kind-${snap.roomKind}`;
    this.topBossEl.textContent = snap.bossName;

    if (snap.koBannerText) {
      this.topStatusEl.textContent = snap.koBannerText;
      this.topStatusEl.classList.add('is-ko');
    } else {
      this.topStatusEl.classList.remove('is-ko');
      const parts: string[] = [];
      if (snap.roomKind === 'vault' && snap.bossCoresAlive > 0) {
        parts.push(`${snap.bossCoresAlive} NOYAUX ◇`);
      } else if (snap.bossBricksTotal > 0) {
        parts.push(`${snap.bossBricksAlive}/${snap.bossBricksTotal} MUR`);
      }
      if (snap.bossMinionsAlive > 0) parts.push(`${snap.bossMinionsAlive} SB.`);
      if (snap.activeBalls > 1) parts.push(`${snap.activeBalls} B.`);
      if (snap.activeWindDir !== 0) parts.push(snap.activeWindDir > 0 ? 'FLUX →' : '← FLUX');
      this.topStatusEl.textContent = parts.join(' · ');
    }

    this.muteBtn.textContent = snap.muted ? 'OFF' : 'SFX';
    this.muteBtn.classList.toggle('is-muted', snap.muted);

    // PV joueur
    const hpKey = `${snap.playerHp}/${snap.playerMaxHp}`;
    if (hpKey !== this.lastHpKey) {
      this.lastHpKey = hpKey;
      const diamonds: string[] = [];
      for (let i = 0; i < snap.playerMaxHp; i++) {
        diamonds.push(`<span class="hp-pip ${i < snap.playerHp ? 'is-full' : ''}"></span>`);
      }
      this.hpTrackEl.innerHTML = diamonds.join('');
    }

    const formattedMult = `x${snap.multiplier.toFixed(2).replace(/\.?0+$/, '')}`;
    this.multEl.textContent = formattedMult;
    this.multEl.classList.toggle('is-hot', snap.multiplier >= 2);
    this.rallyEl.textContent = `${String(snap.rallyCount).padStart(2, '0')} HIT`;

    const energyPct = Math.round((snap.energy / snap.maxEnergy) * 100);
    this.energyFillEl.style.width = `${energyPct}%`;
    this.energyValEl.textContent = `${energyPct}%`;
    this.energyFillEl.classList.toggle('is-ready', snap.skillReady);

    this.parryBtn.classList.toggle('is-active', snap.parryActive);
    this.parryBtn.classList.toggle('is-cooling', snap.parryReadyRatio < 0.99 && !snap.parryActive);

    this.skillBtn.classList.toggle('is-ready', snap.skillReady);
    this.skillBtn.disabled = !snap.skillReady;
    this.skillSubEl.textContent = snap.skillReady
      ? `PERCE + ÉTOURDIT (${snap.shockwaveCost} ÉN.)`
      : `${Math.floor(snap.energy)}/${snap.shockwaveCost} ÉN. · SHIFT`;

    if (snap.achievementToast) {
      this.toastEl.textContent = snap.achievementToast;
      this.toastEl.classList.add('is-visible');
    } else {
      this.toastEl.classList.remove('is-visible');
    }

    const relicsKey = snap.relics.map((r) => `${r.id}:${r.stacks}`).join(',');
    if (relicsKey !== this.lastRelicsKey) {
      this.lastRelicsKey = relicsKey;
      if (snap.relics.length === 0) {
        this.relicsEl.innerHTML = '';
      } else {
        const shown = snap.relics.slice(0, ARENA.maxRelicHudSlots);
        const overflow = snap.relics.length - shown.length;
        const chips = shown.map(
          (r) =>
            `<span class="relic-chip accent-${r.accent}" title="${r.name} — ${r.description}">${r.shortCode}${
              r.stacks > 1 ? `<sup>×${r.stacks}</sup>` : ''
            }</span>`,
        );
        if (overflow > 0) {
          chips.push(`<span class="relic-chip relic-overflow" title="Ouvre Pause pour voir toutes tes reliques">+${overflow}</span>`);
        }
        this.relicsEl.innerHTML = chips.join('');
      }
    }
  }

  private q(selector: string): HTMLElement {
    const el = this.element.querySelector(selector);
    if (!el) throw new Error(`Élément HUD manquant : ${selector}`);
    return el as HTMLElement;
  }
}
