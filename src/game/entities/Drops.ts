import Phaser from 'phaser';
import { RARITY_META, WeaponDef } from '../config/weapons';

export class WoodDrop {
  public x: number;
  public y: number;
  public amount: number;
  public collected = false;
  public readonly sprite: Phaser.GameObjects.Image;
  private vx: number;
  private vy: number;
  private ageMs = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, amount: number) {
    this.x = x;
    this.y = y;
    this.amount = amount;
    const angle = Math.random() * Math.PI * 2;
    const speed = 75 + Math.random() * 85;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.sprite = scene.add
      .image(x, y, 'wood_log')
      .setDepth(14)
      .setScale(0.55)
      .setRotation(Math.random() * Math.PI * 2);
  }

  public update(dtMs: number, playerX: number, playerY: number, playerAlive: boolean, magnetRadius: number): boolean {
    if (this.collected) return false;
    const dt = dtMs / 1000;
    this.ageMs += dtMs;

    // Initial pop friction
    this.vx *= Math.pow(0.06, dt);
    this.vy *= Math.pow(0.06, dt);
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    if (playerAlive && this.ageMs > 180) {
      const dx = playerX - this.x;
      const dy = playerY - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 24) {
        this.collected = true;
        this.destroy();
        return true;
      }
      if (dist < magnetRadius) {
        const pull = 340 + (1 - dist / magnetRadius) * 420;
        this.x += (dx / dist) * pull * dt;
        this.y += (dy / dist) * pull * dt;
      }
    }

    this.sprite.setPosition(this.x, this.y);
    return false;
  }

  public destroy(): void {
    this.sprite.destroy();
  }
}

export class HealOrbDrop {
  public x: number;
  public y: number;
  public healAmount: number;
  public collected = false;
  public readonly sprite: Phaser.GameObjects.Image;
  private ageMs = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, healAmount = 30) {
    this.x = x;
    this.y = y;
    this.healAmount = healAmount;
    this.sprite = scene.add.image(x, y, 'heal_orb').setDepth(15).setScale(0.54);
  }

  public update(dtMs: number, playerX: number, playerY: number, playerAlive: boolean, needsHeal: boolean): boolean {
    if (this.collected) return false;
    const dt = dtMs / 1000;
    this.ageMs += dtMs;
    this.sprite.setScale(0.52 + Math.sin(this.ageMs * 0.007) * 0.08);

    if (this.ageMs > 28000) {
      this.collected = true;
      this.destroy();
      return false;
    }

    if (playerAlive) {
      const dx = playerX - this.x;
      const dy = playerY - this.y;
      const dist = Math.hypot(dx, dy);
      const magnet = needsHeal ? 160 : 75;
      if (dist < 24) {
        this.collected = true;
        this.destroy();
        return true;
      }
      if (dist < magnet) {
        const pull = 320;
        this.x += (dx / dist) * pull * dt;
        this.y += (dy / dist) * pull * dt;
        this.sprite.setPosition(this.x, this.y);
      }
    }
    return false;
  }

  public destroy(): void {
    this.sprite.destroy();
  }
}

export class WeaponDrop {
  public x: number;
  public y: number;
  public readonly weapon: WeaponDef;
  public consumed = false;
  public ageMs = 0;

  private readonly beam: Phaser.GameObjects.Rectangle;
  private readonly halo: Phaser.GameObjects.Arc;
  private readonly icon: Phaser.GameObjects.Image;
  private readonly label: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, x: number, y: number, weapon: WeaponDef) {
    this.x = x;
    this.y = y;
    this.weapon = weapon;
    const meta = RARITY_META[weapon.rarity];

    const beamHeight = 72 + weapon.rarity * 26;
    this.beam = scene.add
      .rectangle(x, y - beamHeight / 2, 12 + weapon.rarity * 3, beamHeight, meta.colorNum, 0.34)
      .setDepth(20)
      .setBlendMode(Phaser.BlendModes.ADD);

    this.halo = scene.add
      .circle(x, y, 22, meta.colorNum, 0.22)
      .setStrokeStyle(2, meta.colorNum, 0.9)
      .setDepth(19);

    this.icon = scene.add
      .image(x, y - 8, weapon.textureKey)
      .setDepth(22)
      .setScale(0.58)
      .setAngle(-32);

    this.label = scene.add
      .text(x, y + 26, `[${meta.label}] ${weapon.name}`, {
        fontFamily: 'Noto Sans SC, sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: meta.colorHex,
        stroke: '#0b0e0c',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(86); // Visible even through night veil!
  }

  public update(dtMs: number): void {
    if (this.consumed) return;
    this.ageMs += dtMs;
    const bob = Math.sin(this.ageMs * 0.0055) * 4;
    this.icon.setY(this.y - 6 + bob);
    this.beam.setAlpha(0.24 + Math.sin(this.ageMs * 0.008) * 0.12);
    this.halo.setScale(0.92 + Math.sin(this.ageMs * 0.006) * 0.1);
  }

  public destroy(): void {
    this.consumed = true;
    this.beam.destroy();
    this.halo.destroy();
    this.icon.destroy();
    this.label.destroy();
  }
}
