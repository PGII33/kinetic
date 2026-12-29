import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { GameEngine } from './engine/GameEngine';
import { HUD } from './ui/HUD';
import { Overlay } from './ui/Overlay';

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
    onReturnTitle: () => engine?.returnToTitle(),
    onSelectRelic: (id) => engine?.selectRelic(id),
    onSelectAltar: (id) => engine?.selectAltarOption(id),
    onSelectNextRoom: (kind) => engine?.selectNextRoomKind(kind),
    onOpenShop: (from) => engine?.openShop(from),
    onOpenGuide: (from) => engine?.openGuide(from),
    onCloseSub: () => engine?.closeSubOverlay(),
    onBuyUpgrade: (id) => engine?.buyMetaUpgrade(id),
    onContinueInfinite: () => engine?.continueInfinite(),
    onToggleReducedMotion: () => engine?.toggleReducedMotion(),
    onResetProgress: () => engine?.resetAllProgress(),
  });

  uiRoot.append(hud.element, overlay.element);

  engine = new GameEngine(canvas, (snapshot) => {
    hud.update(snapshot);
    overlay.update(snapshot);
  });

  if (import.meta.env.PROD) {
    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;
        setInterval(() => {
          void registration.update();
        }, 60 * 60 * 1000);
      },
    });
  }

  if (import.meta.env.DEV) {
    (window as unknown as { __kinetic?: GameEngine }).__kinetic = engine;
  }
}

bootstrap();
