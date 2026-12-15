import Phaser from 'phaser';
import { PhaseType } from '../config/constants';

export interface LightSource {
  x: number;
  y: number;
  radius: number;
  flicker?: boolean;
  warmGlow?: boolean;
}

export class LightingSystem {
  private scene: Phaser.Scene;
  private rt: Phaser.GameObjects.RenderTexture;
  private brush: Phaser.GameObjects.Image;
  private duskOverlay: Phaser.GameObjects.Rectangle;
  private dawnFlash: Phaser.GameObjects.Rectangle;
  private glowPool: Phaser.GameObjects.Image[] = [];

  private currentDarkness = 0; // 0 = bright day, ~0.78 = deep night
  private targetDarkness = 0;
  private currentDuskAlpha = 0;
  private targetDuskAlpha = 0;

  private rtWidth = 0;
  private rtHeight = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const w = scene.scale.width;
    const h = scene.scale.height;

    this.rtWidth = w;
    this.rtHeight = h;
    this.rt = this.createDarknessRT(w, h);

    this.brush = scene.make.image({ key: 'light_mask', add: false }).setOrigin(0.5);

    this.duskOverlay = scene.add
      .rectangle(0, 0, w, h, 0xe86c2c, 0)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(79)
      .setBlendMode(Phaser.BlendModes.MULTIPLY);

    this.dawnFlash = scene.add
      .rectangle(0, 0, w, h, 0xfef08a, 0)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(92)
      .setBlendMode(Phaser.BlendModes.ADD);

    // Pre-allocate warm glow sprites for torches/campfire/lantern
    for (let i = 0; i < 18; i++) {
      const g = scene.add
        .image(0, 0, 'warm_glow')
        .setDepth(81)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setVisible(false);
      this.glowPool.push(g);
    }

    scene.scale.on('resize', this.handleResize, this);
  }

  private createDarknessRT(w: number, h: number): Phaser.GameObjects.RenderTexture {
    return this.scene.add
      .renderTexture(0, 0, Math.max(1, Math.round(w)), Math.max(1, Math.round(h)))
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(80);
  }

  private handleResize(gameSize: Phaser.Structs.Size): void {
    const w = Math.max(1, Math.round(gameSize.width));
    const h = Math.max(1, Math.round(gameSize.height));
    if (w === this.rtWidth && h === this.rtHeight) return;
    this.rtWidth = w;
    this.rtHeight = h;
    if (this.rt && this.rt.active) {
      this.rt.destroy();
    }
    this.rt = this.createDarknessRT(w, h);
    this.duskOverlay.setPosition(0, 0).setSize(w, h);
    this.dawnFlash.setPosition(0, 0).setSize(w, h);
  }

  public setPhaseTarget(phase: PhaseType, phaseProgress01: number): void {
    if (phase === 'day') {
      this.targetDarkness = 0.04;
      this.targetDuskAlpha = 0;
    } else if (phase === 'dusk') {
      // Smoothly warm amber then deepen toward night
      this.targetDarkness = 0.08 + phaseProgress01 * 0.42;
      this.targetDuskAlpha = Math.sin(phaseProgress01 * Math.PI) * 0.28 + phaseProgress01 * 0.1;
    } else if (phase === 'night') {
      this.targetDarkness = 0.78;
      this.targetDuskAlpha = 0.02;
    } else {
      // Overtime crimson-tinted dusk/dawn tension
      this.targetDarkness = 0.68;
      this.targetDuskAlpha = 0.14;
    }
  }

  public triggerSunriseFlash(): void {
    this.dawnFlash.setAlpha(0.72);
    this.scene.tweens.add({
      targets: this.dawnFlash,
      alpha: 0,
      duration: 1400,
      ease: 'Cubic.easeOut',
    });
  }

  public update(dtMs: number, timeSec: number, lights: LightSource[]): void {
    const dt = dtMs / 1000;
    const lerp = Math.min(1, dt * 2.8);
    this.currentDarkness += (this.targetDarkness - this.currentDarkness) * lerp;
    this.currentDuskAlpha += (this.targetDuskAlpha - this.currentDuskAlpha) * lerp;

    this.duskOverlay.setAlpha(this.currentDuskAlpha);

    // Hide all glow sprites initially
    for (let i = 0; i < this.glowPool.length; i++) {
      this.glowPool[i].setVisible(false);
    }

    if (this.currentDarkness < 0.05) {
      this.rt.clear();
      return;
    }

    const cam = this.scene.cameras.main;
    const view = cam.worldView;
    const zoom = cam.zoom;
    const w = this.scene.scale.width;
    const h = this.scene.scale.height;

    this.rt.clear();
    this.rt.fill(0x070d1e, this.currentDarkness);

    let glowIdx = 0;
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i];
      const sx = (l.x - view.x) * zoom;
      const sy = (l.y - view.y) * zoom;
      const flick = l.flicker ? 1 + Math.sin(timeSec * 10 + i * 2.1) * 0.045 + Math.cos(timeSec * 17 + i) * 0.025 : 1;
      const r = l.radius * zoom * flick;

      if (sx + r < -40 || sx - r > w + 40 || sy + r < -40 || sy - r > h + 40) continue;

      this.brush.setScale((r * 2) / 256);
      this.brush.setAlpha(1);
      this.rt.erase(this.brush, sx, sy);

      if (l.warmGlow && glowIdx < this.glowPool.length && this.currentDarkness > 0.16) {
        const g = this.glowPool[glowIdx++];
        g.setVisible(true)
          .setPosition(l.x, l.y)
          .setScale((l.radius * 1.45 * flick) / 192)
          .setAlpha(Math.min(0.32, this.currentDarkness * 0.38));
      }
    }
  }

  public destroy(): void {
    this.scene.scale.off('resize', this.handleResize, this);
    this.rt.destroy();
    this.brush.destroy();
    this.duskOverlay.destroy();
    this.dawnFlash.destroy();
    for (const g of this.glowPool) g.destroy();
  }
}
