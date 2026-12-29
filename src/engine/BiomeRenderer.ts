import { ARENA, PALETTE, type BiomeId, type RoomKind } from './types';

interface BiomeTheme {
  id: BiomeId;
  label: string;
  bgOuter: string;
  bgInner: string;
  gridColor: string;
  accentTop: string;
  accentBottom: string;
  wallColor: string;
  wallHot: string;
  particleColor: string;
}

export const BIOME_THEMES: Readonly<Record<BiomeId, BiomeTheme>> = {
  nexus: {
    id: 'nexus',
    label: 'NEXUS CYAN',
    bgOuter: '#0b0e14',
    bgInner: '#0f141e',
    gridColor: 'rgba(34, 211, 238, 0.065)',
    accentTop: 'rgba(34, 211, 238, 0.12)',
    accentBottom: 'rgba(249, 115, 22, 0.06)',
    wallColor: 'rgba(34, 211, 238, 0.34)',
    wallHot: 'rgba(249, 115, 22, 0.72)',
    particleColor: 'rgba(34, 211, 238, 0.32)',
  },
  foundry: {
    id: 'foundry',
    label: 'FORGE AMBRE',
    bgOuter: '#120d0a',
    bgInner: '#1a110c',
    gridColor: 'rgba(249, 115, 22, 0.075)',
    accentTop: 'rgba(249, 115, 22, 0.14)',
    accentBottom: 'rgba(250, 204, 21, 0.06)',
    wallColor: 'rgba(249, 115, 22, 0.42)',
    wallHot: 'rgba(250, 204, 21, 0.8)',
    particleColor: 'rgba(249, 115, 22, 0.45)',
  },
  bio: {
    id: 'bio',
    label: 'VOÛTE ÉMERAUDE',
    bgOuter: '#07110f',
    bgInner: '#0b1916',
    gridColor: 'rgba(52, 211, 153, 0.08)',
    accentTop: 'rgba(52, 211, 153, 0.12)',
    accentBottom: 'rgba(34, 211, 238, 0.06)',
    wallColor: 'rgba(52, 211, 153, 0.38)',
    wallHot: 'rgba(249, 115, 22, 0.72)',
    particleColor: 'rgba(52, 211, 153, 0.4)',
  },
  observatory: {
    id: 'observatory',
    label: 'OBSERVATOIRE',
    bgOuter: '#0c0a16',
    bgInner: '#130f22',
    gridColor: 'rgba(167, 139, 250, 0.08)',
    accentTop: 'rgba(167, 139, 250, 0.15)',
    accentBottom: 'rgba(34, 211, 238, 0.06)',
    wallColor: 'rgba(167, 139, 250, 0.4)',
    wallHot: 'rgba(249, 115, 22, 0.75)',
    particleColor: 'rgba(226, 232, 240, 0.45)',
  },
  citadel: {
    id: 'citadel',
    label: 'CITADELLE ROUGE',
    bgOuter: '#14090d',
    bgInner: '#1c0c13',
    gridColor: 'rgba(251, 113, 133, 0.08)',
    accentTop: 'rgba(251, 113, 133, 0.16)',
    accentBottom: 'rgba(249, 115, 22, 0.08)',
    wallColor: 'rgba(251, 113, 133, 0.44)',
    wallHot: 'rgba(250, 204, 21, 0.78)',
    particleColor: 'rgba(251, 113, 133, 0.42)',
  },
};

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

/**
 * Rendu procédural de 5 biomes distincts + accents visuels par type de salle
 * (Duel, Brèche, Essaim, Coffre, Élite, Boss), calibrés à faible contraste
 * pour garder la balle, les briques et les raquettes parfaitement lisibles.
 */
export class BiomeRenderer {
  private motes: AmbientMote[] = [];

  constructor() {
    this.seedMotes();
  }

  getTheme(biomeId: BiomeId): BiomeTheme {
    return BIOME_THEMES[biomeId] ?? BIOME_THEMES.nexus;
  }

  update(dt: number, biomeId: BiomeId): void {
    const innerLeft = ARENA.wallX;
    const innerRight = ARENA.width - ARENA.wallX;
    const topY = ARENA.goalTopY;
    const botY = ARENA.goalBottomY;

    for (const m of this.motes) {
      m.phase += dt * 1.4;
      if (biomeId === 'foundry') {
        m.y -= (24 + m.size * 12) * dt;
        m.x += Math.sin(m.phase * 1.8) * 14 * dt;
      } else if (biomeId === 'bio') {
        m.y -= (8 + m.size * 4) * dt;
        m.x += Math.cos(m.phase) * 16 * dt;
      } else if (biomeId === 'observatory') {
        m.y += (5 + m.size * 2) * dt;
      } else if (biomeId === 'citadel') {
        m.y += (32 + m.size * 10) * dt;
      } else {
        m.y += (10 + m.size * 3) * dt;
        m.x += m.vx * dt;
      }

      if (m.y < topY) {
        m.y = botY;
        m.x = innerLeft + Math.random() * (innerRight - innerLeft);
      } else if (m.y > botY) {
        m.y = topY;
        m.x = innerLeft + Math.random() * (innerRight - innerLeft);
      }
      if (m.x < innerLeft) m.x = innerRight;
      if (m.x > innerRight) m.x = innerLeft;
    }
  }

  renderFullBackground(ctx: CanvasRenderingContext2D, viewW: number, viewH: number, biomeId: BiomeId): void {
    const theme = this.getTheme(biomeId);
    const grad = ctx.createRadialGradient(
      viewW * 0.5,
      viewH * 0.14,
      20,
      viewW * 0.5,
      viewH * 0.5,
      Math.max(viewW, viewH) * 0.78,
    );
    grad.addColorStop(0, theme.bgInner);
    grad.addColorStop(1, theme.bgOuter);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  renderArena(
    ctx: CanvasRenderingContext2D,
    biomeId: BiomeId,
    roomKind: RoomKind,
    time: number,
    energyRatio: number,
    multiplier: number,
    rallyCount: number,
    showWatermark: boolean,
    skillReady: boolean,
  ): void {
    const theme = this.getTheme(biomeId);
    const left = ARENA.wallX;
    const right = ARENA.width - ARENA.wallX;
    const width = right - left;
    const top = ARENA.goalTopY;
    const bottom = ARENA.goalBottomY;
    const height = bottom - top;
    const midY = (top + bottom) * 0.5;
    const midX = ARENA.width * 0.5;

    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, width, height);
    ctx.clip();

    // 1. Halo atmosphérique haut & bas spécifique au biome
    const topGlow = ctx.createLinearGradient(0, top, 0, top + 200);
    topGlow.addColorStop(0, theme.accentTop);
    topGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topGlow;
    ctx.fillRect(left, top, width, 200);

    const botGlow = ctx.createLinearGradient(0, bottom - 150, 0, bottom);
    botGlow.addColorStop(0, 'rgba(0,0,0,0)');
    botGlow.addColorStop(1, theme.accentBottom);
    ctx.fillStyle = botGlow;
    ctx.fillRect(left, bottom - 150, width, 150);

    // 2. Motif géométrique propre à chaque biome
    if (biomeId === 'nexus') {
      this.drawNexusGrid(ctx, left, top, right, bottom, theme.gridColor, time);
    } else if (biomeId === 'foundry') {
      this.drawFoundryChevrons(ctx, left, top, width, height, theme.gridColor, time);
    } else if (biomeId === 'bio') {
      this.drawBioHexGrid(ctx, left, top, right, bottom, theme.gridColor, time);
    } else if (biomeId === 'observatory') {
      this.drawObservatorySky(ctx, midX, midY, theme.gridColor, time);
    } else {
      this.drawCitadelPerspective(ctx, left, top, right, bottom, midX, midY, theme.gridColor, time);
    }

    // 3. Signature visuelle discrète du type de salle (au centre)
    this.drawRoomKindMotif(ctx, roomKind, midX, midY, time);

    // 4. Particules d'ambiance douces
    ctx.fillStyle = theme.particleColor;
    for (const m of this.motes) {
      const pulse = 0.65 + 0.35 * Math.sin(m.phase);
      ctx.globalAlpha = m.alpha * pulse;
      if (biomeId === 'observatory') {
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size * 0.75, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(m.x - m.size * 0.5, m.y - m.size * 0.5, m.size, m.size);
      }
    }
    ctx.globalAlpha = 1;

    // 5. Ligne médiane minimaliste
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.09)';
    ctx.lineWidth = 1;
    ctx.setLineDash([8, 10]);
    ctx.beginPath();
    ctx.moveTo(left, midY);
    ctx.lineTo(right, midY);
    ctx.stroke();
    ctx.setLineDash([]);

    // 6. Filigrane discret du multiplicateur
    if (showWatermark && rallyCount >= 3) {
      ctx.save();
      ctx.font = '800 84px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.orange;
      ctx.globalAlpha = 0.045 + energyRatio * 0.08;
      ctx.fillText(`x${multiplier.toFixed(1).replace(/\.0$/, '')}`, midX, midY);
      ctx.restore();
    }

    // 7. Lueur orange en bas si Onde de Choc prête
    if (skillReady) {
      const g = ctx.createLinearGradient(0, bottom - 82, 0, bottom);
      g.addColorStop(0, 'rgba(249, 115, 22, 0)');
      g.addColorStop(1, 'rgba(249, 115, 22, 0.14)');
      ctx.fillStyle = g;
      ctx.fillRect(left, bottom - 82, width, 82);
    }

    ctx.restore();

    // 8. Murs latéraux teintés selon le biome + tension
    ctx.save();
    ctx.strokeStyle = energyRatio > 0.65 ? theme.wallHot : theme.wallColor;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(left, top);
    ctx.lineTo(left, bottom);
    ctx.moveTo(right, top);
    ctx.lineTo(right, bottom);
    ctx.stroke();

    // Petits équerres d'angle pour renforcer la silhouette cyber
    ctx.strokeStyle = theme.wallColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(left, bottom - 18);
    ctx.lineTo(left, bottom);
    ctx.lineTo(left + 16, bottom);
    ctx.moveTo(right, bottom - 18);
    ctx.lineTo(right, bottom);
    ctx.lineTo(right - 16, bottom);
    ctx.stroke();

    // Ligne de but joueur
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.22)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.moveTo(left, bottom);
    ctx.lineTo(right, bottom);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawNexusGrid(
    ctx: CanvasRenderingContext2D,
    left: number,
    top: number,
    right: number,
    bottom: number,
    color: string,
    time: number,
  ): void {
    const step = 38;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = left + step; x < right; x += step) {
      ctx.moveTo(x, top);
      ctx.lineTo(x, bottom);
    }
    for (let y = top + step; y < bottom; y += step) {
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
    }
    ctx.stroke();

    // Pulse horizontal subtil qui balaie l'arène
    const scanY = top + ((time * 42) % (bottom - top));
    const sg = ctx.createLinearGradient(0, scanY - 26, 0, scanY + 26);
    sg.addColorStop(0, 'rgba(34, 211, 238, 0)');
    sg.addColorStop(0.5, 'rgba(34, 211, 238, 0.055)');
    sg.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(left, scanY - 26, right - left, 52);
  }

  private drawFoundryChevrons(
    ctx: CanvasRenderingContext2D,
    left: number,
    top: number,
    width: number,
    height: number,
    color: string,
    time: number,
  ): void {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    const gap = 46;
    const offset = (time * 18) % gap;
    const midX = left + width * 0.5;
    ctx.beginPath();
    for (let y = top - gap; y < top + height + gap; y += gap) {
      const yy = y - offset;
      ctx.moveTo(left, yy + 36);
      ctx.lineTo(midX, yy);
      ctx.lineTo(left + width, yy + 36);
    }
    ctx.stroke();

    // Lignes d'extraction latérales discrètes
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.05)';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(left + 28, top);
    ctx.lineTo(left + 28, top + height);
    ctx.moveTo(left + width - 28, top);
    ctx.lineTo(left + width - 28, top + height);
    ctx.stroke();
  }

  private drawBioHexGrid(
    ctx: CanvasRenderingContext2D,
    left: number,
    top: number,
    right: number,
    bottom: number,
    color: string,
    time: number,
  ): void {
    const r = 28;
    const dx = r * 1.5;
    const dy = r * Math.sqrt(3);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    let col = 0;
    for (let x = left - r; x < right + r; x += dx) {
      const yOffset = (col % 2) * (dy * 0.5);
      for (let y = top - r; y < bottom + r; y += dy) {
        const cx = x;
        const cy = y + yOffset;
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      }
      col += 1;
    }
    ctx.stroke();

    // Anneaux sonar respirants
    const pulseR = 40 + ((time * 38) % 210);
    const alpha = Math.max(0, 1 - pulseR / 250) * 0.14;
    ctx.strokeStyle = `rgba(52, 211, 153, ${alpha})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ARENA.width * 0.5, (top + bottom) * 0.5, pulseR, 0, Math.PI * 2);
    ctx.stroke();
  }

  private drawObservatorySky(
    ctx: CanvasRenderingContext2D,
    midX: number,
    midY: number,
    color: string,
    time: number,
  ): void {
    // Cercles d'astrolabe lents
    ctx.save();
    ctx.translate(midX, midY);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;

    const radii = [92, 168, 240];
    for (const r of radii) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(time * 0.12);
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.13)';
    ctx.setLineDash([14, 18]);
    ctx.beginPath();
    ctx.arc(0, 0, 130, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Axes célestes croisés
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.06)';
    ctx.beginPath();
    ctx.moveTo(-250, 0);
    ctx.lineTo(250, 0);
    ctx.moveTo(0, -250);
    ctx.lineTo(0, 250);
    ctx.stroke();
    ctx.restore();

    // Lignes de constellation entre quelques étoiles proches
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < Math.min(10, this.motes.length - 1); i++) {
      const a = this.motes[i];
      const b = this.motes[i + 1];
      if (!a || !b) continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) < 125) {
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
    }
    ctx.stroke();
  }

  private drawCitadelPerspective(
    ctx: CanvasRenderingContext2D,
    left: number,
    top: number,
    right: number,
    bottom: number,
    midX: number,
    midY: number,
    color: string,
    time: number,
  ): void {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    // Rayons en perspective fuyant vers le centre supérieur
    const rays = 8;
    for (let i = 0; i <= rays; i++) {
      const t = i / rays;
      const bx = left + (right - left) * t;
      const tx = midX + (bx - midX) * 0.36;
      ctx.moveTo(tx, top);
      ctx.lineTo(bx, bottom);
    }
    // Traverses horizontales espacées en perspective
    const scroll = (time * 0.25) % 1;
    for (let i = 0; i < 10; i++) {
      const p = (i + scroll) / 10;
      const yy = top + p * p * (bottom - top);
      ctx.moveTo(left, yy);
      ctx.lineTo(right, yy);
    }
    ctx.stroke();

    // Lueur d'horizon discrète
    const hz = ctx.createLinearGradient(0, midY - 60, 0, midY + 60);
    hz.addColorStop(0, 'rgba(251, 113, 133, 0)');
    hz.addColorStop(0.5, 'rgba(251, 113, 133, 0.06)');
    hz.addColorStop(1, 'rgba(251, 113, 133, 0)');
    ctx.fillStyle = hz;
    ctx.fillRect(left, midY - 60, right - left, 120);
  }

  private drawRoomKindMotif(
    ctx: CanvasRenderingContext2D,
    kind: RoomKind,
    midX: number,
    midY: number,
    time: number,
  ): void {
    ctx.save();
    ctx.translate(midX, midY);
    const pulse = 0.75 + 0.25 * Math.sin(time * 2.6);

    if (kind === 'boss') {
      ctx.strokeStyle = `rgba(251, 113, 133, ${0.13 * pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 74, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -88);
      ctx.lineTo(88, 0);
      ctx.lineTo(0, 88);
      ctx.lineTo(-88, 0);
      ctx.closePath();
      ctx.stroke();
    } else if (kind === 'breach') {
      ctx.strokeStyle = `rgba(249, 115, 22, ${0.12 * pulse})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 8]);
      ctx.strokeRect(-62, -62, 124, 124);
      ctx.setLineDash([]);
    } else if (kind === 'vault') {
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.14 * pulse})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -70);
      ctx.lineTo(52, 0);
      ctx.lineTo(0, 70);
      ctx.lineTo(-52, 0);
      ctx.closePath();
      ctx.stroke();
    } else if (kind === 'swarm') {
      const r = 48 + ((time * 28) % 60);
      ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - (r - 48) / 60) * 0.16})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (kind === 'elite') {
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.12 * pulse})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 62, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.08)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private seedMotes(): void {
    this.motes = [];
    for (let i = 0; i < 24; i++) {
      this.motes.push({
        x: ARENA.wallX + Math.random() * (ARENA.width - ARENA.wallX * 2),
        y: ARENA.goalTopY + Math.random() * (ARENA.goalBottomY - ARENA.goalTopY),
        vx: (Math.random() - 0.5) * 14,
        vy: 8 + Math.random() * 14,
        size: 1.8 + Math.random() * 2.8,
        alpha: 0.12 + Math.random() * 0.24,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }
}
