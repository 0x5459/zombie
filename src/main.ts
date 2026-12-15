import Phaser from 'phaser';
import './style.css';
import { GameScene } from './game/scenes/GameScene';
import { HudController } from './ui/HudController';

new HudController();

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-container',
  backgroundColor: '#111a13',
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: window.innerWidth,
    height: window.innerHeight,
  },
  render: {
    antialias: true,
    pixelArt: false,
  },
  scene: [GameScene],
};

new Phaser.Game(config);
