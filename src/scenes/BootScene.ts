import Phaser from 'phaser';
import { generateAllPixelAssets } from '../art/sprites.ts';

export default class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  create(): void {
    generateAllPixelAssets(this);
    this.scene.start('title');
  }
}
