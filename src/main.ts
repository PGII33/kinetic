import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { GameEngine } from './engine/GameEngine';
import { HUD } from './ui/HUD';
import { Overlay } from './ui/Overlay';

/**
 * Point d'entrée Kinetic :
 * - Monte le HUD et les écrans superposés
 * - Démarre le moteur Canvas 2D
 * - Enregistre le Service Worker en mode autoUpdate pour la PWA Android
 */
function bootstrap(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const uiRoot = document.getElementById('ui-root');
  if (!canvas || !uiRoot) {
    throw new Error('Conteneurs DOM #game-canvas ou #ui-root introuvables.');
  }

  let engine: GameEngine | null = null;

  const hud = new HUD({
    onPause: () => engine?.togglePause(),
    onToggleMute: () => engine?.toggleMute(),
    onParry: () => engine?.triggerParryFromUi(),
    onSkill: () => engine?.triggerSkillFromUi(),
  });

  const overlay = new Overlay({
    onStart: () => engine?.startNewRun(),
    onResume: () => engine?.togglePause(),
    onRestart: () => engine?.startNewRun(),
    onSelectRelic: (id) => engine?.selectRelic(id),
  });

  uiRoot.append(hud.element, overlay.element);

  engine = new GameEngine(canvas, (snapshot) => {
    hud.update(snapshot);
    overlay.update(snapshot);
  });

  // Service Worker PWA en mise à jour automatique silencieuse
  if (import.meta.env.PROD) {
    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;
        // Vérification périodique des nouvelles releases déployées sur GitHub Pages
        setInterval(() => {
          void registration.update();
        }, 60 * 60 * 1000);
      },
    });
  }

  // Expose une référence de debug légère en développement uniquement
  if (import.meta.env.DEV) {
    (window as unknown as { __kinetic?: GameEngine }).__kinetic = engine;
  }
}

bootstrap();
