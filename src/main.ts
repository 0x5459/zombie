import Phaser from 'phaser';
import './styles.css';
import { INTERNAL_HEIGHT, INTERNAL_WIDTH } from './rules/config/constants.ts';
import BootScene from './scenes/BootScene.ts';
import PlayScene from './scenes/PlayScene.ts';
import TitleScene from './scenes/TitleScene.ts';
import { AppUiController } from './ui/appUi.ts';

let integerScaleLocked = false;
let phaserGame: Phaser.Game | null = null;

function applyCanvasScale(): void {
  const stage = document.getElementById('game-stage');
  if (!stage) return;

  if (integerScaleLocked) {
    const scale = Math.max(1, Math.floor(Math.min(window.innerWidth / INTERNAL_WIDTH, window.innerHeight / INTERNAL_HEIGHT)));
    stage.style.width = `${INTERNAL_WIDTH * scale}px`;
    stage.style.height = `${INTERNAL_HEIGHT * scale}px`;
  } else {
    stage.style.width = '100vw';
    stage.style.height = '100vh';
  }
  phaserGame?.scale.refresh();
}

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-root',
  width: INTERNAL_WIDTH,
  height: INTERNAL_HEIGHT,
  backgroundColor: '#0b1118',
  pixelArt: true,
  roundPixels: true,
  antialias: false,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, TitleScene, PlayScene],
};

phaserGame = new Phaser.Game(config);
phaserGame.events.once(Phaser.Core.Events.READY, () => {
  applyCanvasScale();
});
window.addEventListener('resize', applyCanvasScale);

// Mount independent crisp pixel Chinese HTML/DOM UI layer
const uiRoot = document.getElementById('ui-layer');
if (uiRoot) {
  new AppUiController(uiRoot, (enabled) => {
    integerScaleLocked = enabled;
    applyCanvasScale();
  });
}

// Expose game only in dev builds for playtest inspection (kept out of production bundle)
if (import.meta.env.DEV) {
  (window as unknown as { __nightwatchGame?: Phaser.Game }).__nightwatchGame = phaserGame;
}
