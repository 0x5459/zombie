import Phaser from 'phaser';
import { TREE_DEFS, TreeDef, TreeTier } from '../config/trees';

export class TreeEntity {
  public readonly def: TreeDef;
  public readonly x: number;
  public readonly y: number;
  public hp: number;
  public maxHp: number;
  public alive = true;

  public readonly sprite: Phaser.GameObjects.Image;
  public readonly stump: Phaser.GameObjects.Image;
  private readonly hpBg: Phaser.GameObjects.Rectangle;
  private readonly hpFill: Phaser.GameObjects.Rectangle;
  private readonly glowSprite?: Phaser.GameObjects.Image;
  private swayOffset: number;
  private baseScale: number;

  constructor(scene: Phaser.Scene, tier: TreeTier, x: number, y: number) {
    this.def = TREE_DEFS[tier];
    this.x = x;
    this.y = y;
    this.maxHp = this.def.hp;
    this.hp = this.maxHp;
    this.swayOffset = Math.random() * Math.PI * 2;
    this.baseScale = 0.52 * (0.94 + Math.random() * 0.14); // 2x Retina scaled to crisp logical size

    this.stump = scene.add
      .image(x, y + 4, this.def.stumpKey)
      .setOrigin(0.5, 0.65)
      .setDepth(5)
      .setScale(this.baseScale)
      .setVisible(false);

    if (tier === 'ancient') {
      this.glowSprite = scene.add
        .image(x, y - 16, 'warm_glow')
        .setDepth(6)
        .setScale(0.75)
        .setAlpha(0.32)
        .setTint(0xfde047)
        .setBlendMode(Phaser.BlendModes.ADD);
    }

    this.sprite = scene.add
      .image(x, y + 6, this.def.textureKey)
      .setOrigin(0.5, 0.85)
      .setDepth(18 + y * 0.001)
      .setScale(this.baseScale);

    const barW = tier === 'ancient' ? 48 : tier === 'oak' ? 38 : 30;
    const barY = y - (tier === 'ancient' ? 68 : tier === 'oak' ? 58 : 50);
    this.hpBg = scene.add
      .rectangle(x, barY, barW + 2, 6, 0x110f0d, 0.88)
      .setDepth(45)
      .setVisible(false);
    this.hpFill = scene.add
      .rectangle(x - barW / 2, barY, barW, 4, tier === 'ancient' ? 0xf5c23b : 0x7bc47f, 1)
      .setOrigin(0, 0.5)
      .setDepth(46)
      .setVisible(false);
  }

  public update(timeSec: number): void {
    if (!this.alive) return;
    this.sprite.rotation = Math.sin(timeSec * 1.4 + this.swayOffset) * 0.028;
    if (this.glowSprite) {
      this.glowSprite.setAlpha(0.24 + Math.sin(timeSec * 2.6 + this.swayOffset) * 0.1);
    }
  }

  public takeHit(scene: Phaser.Scene, damage: number): boolean {
    if (!this.alive) return false;
    this.hp = Math.max(0, this.hp - damage);

    scene.tweens.killTweensOf(this.sprite);
    this.sprite.setTintFill(0xffffff);
    scene.time.delayedCall(65, () => {
      if (this.sprite.active) this.sprite.clearTint();
    });
    scene.tweens.add({
      targets: this.sprite,
      scaleX: this.baseScale * 1.1,
      scaleY: this.baseScale * 0.92,
      x: this.x + (Math.random() - 0.5) * 7,
      duration: 75,
      yoyo: true,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (this.sprite.active) {
          this.sprite.setPosition(this.x, this.y + 6);
          this.sprite.setScale(this.baseScale);
        }
      },
    });

    if (this.hp <= 0) {
      this.fell(scene);
      return true;
    }

    const ratio = this.hp / this.maxHp;
    const barW = this.def.tier === 'ancient' ? 48 : this.def.tier === 'oak' ? 38 : 30;
    this.hpBg.setVisible(true);
    this.hpFill.setVisible(true).setDisplaySize(Math.max(2, barW * ratio), 4);
    return false;
  }

  private fell(scene: Phaser.Scene): void {
    this.alive = false;
    this.hpBg.setVisible(false);
    this.hpFill.setVisible(false);
    this.stump.setVisible(true);
    if (this.glowSprite) this.glowSprite.setVisible(false);

    const fallDir = Math.random() < 0.5 ? -1 : 1;
    scene.tweens.add({
      targets: this.sprite,
      angle: fallDir * 85,
      x: this.x + fallDir * 24,
      alpha: 0,
      duration: 300,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        if (!this.alive && this.sprite.active) {
          this.sprite.setVisible(false);
        }
      },
    });
  }

  public regrow(scene: Phaser.Scene): void {
    if (this.alive) {
      this.hp = this.maxHp;
      this.hpBg.setVisible(false);
      this.hpFill.setVisible(false);
      return;
    }
    this.alive = true;
    this.hp = this.maxHp;
    this.stump.setVisible(false);
    this.hpBg.setVisible(false);
    this.hpFill.setVisible(false);
    if (this.glowSprite) this.glowSprite.setVisible(true);

    scene.tweens.killTweensOf(this.sprite);
    this.sprite
      .setVisible(true)
      .setAlpha(1)
      .setAngle(0)
      .setPosition(this.x, this.y + 6)
      .setScale(0.08);

    scene.tweens.add({
      targets: this.sprite,
      scaleX: this.baseScale,
      scaleY: this.baseScale,
      duration: 460,
      delay: Math.random() * 280,
      ease: 'Back.easeOut',
    });
  }

  public destroy(): void {
    this.sprite.destroy();
    this.stump.destroy();
    this.hpBg.destroy();
    this.hpFill.destroy();
    this.glowSprite?.destroy();
  }
}
