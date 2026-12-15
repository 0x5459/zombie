import Phaser from 'phaser';
import { ZombieEntity } from './Zombie';
import { PlayerEntity } from './Player';
import { DefensePad } from './DefensePad';

export class ArrowProjectile {
  public x: number;
  public y: number;
  public alive = true;
  private vx: number;
  private vy: number;
  private damage: number;
  private level: 1 | 2 | 3;
  private lifeMs = 1200;
  private hitIds = new Set<ZombieEntity>();
  private readonly sprite: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, x: number, y: number, tx: number, ty: number, damage: number, level: 1 | 2 | 3) {
    this.x = x;
    this.y = y;
    this.damage = damage;
    this.level = level;
    const angle = Math.atan2(ty - y, tx - x);
    const speed = level === 3 ? 720 : 620;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.sprite = scene.add
      .image(x, y, 'arrow_proj')
      .setRotation(angle)
      .setScale(0.58)
      .setDepth(38)
      .setTint(level === 3 ? 0xfb923c : level === 2 ? 0xfde047 : 0xffffff);
  }

  public update(dtMs: number, zombies: ZombieEntity[]): void {
    if (!this.alive) return;
    const dt = dtMs / 1000;
    this.lifeMs -= dtMs;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.sprite.setPosition(this.x, this.y);

    if (this.lifeMs <= 0) {
      this.destroy();
      return;
    }

    for (let i = 0; i < zombies.length; i++) {
      const z = zombies[i];
      if (!z.alive || this.hitIds.has(z)) continue;
      const r = z.def.radius + 9;
      const dx = z.x - this.x;
      const dy = z.y - this.y;
      if (dx * dx + dy * dy <= r * r) {
        this.hitIds.add(z);
        z.takeDamage(this.damage, { ignite: this.level === 3 });
        // Lv3 bolts pierce up to 2 zombies!
        if (this.level < 3 || this.hitIds.size >= 2) {
          this.destroy();
          return;
        }
      }
    }
  }

  public destroy(): void {
    this.alive = false;
    this.sprite.destroy();
  }
}

export class AcidProjectile {
  public x: number;
  public y: number;
  public alive = true;
  private vx: number;
  private vy: number;
  private damage: number;
  private lifeMs = 1500;
  private readonly sprite: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, x: number, y: number, tx: number, ty: number, damage: number) {
    this.x = x;
    this.y = y;
    this.damage = damage;
    const angle = Math.atan2(ty - y, tx - x);
    const speed = 310;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.sprite = scene.add.image(x, y, 'acid_proj').setScale(0.56).setDepth(37);
  }

  public update(
    dtMs: number,
    player: PlayerEntity,
    pads: DefensePad[],
    onPadDestroyed: (pad: DefensePad) => void,
    onPlayerDown: () => void
  ): void {
    if (!this.alive) return;
    const dt = dtMs / 1000;
    this.lifeMs -= dtMs;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.sprite.setPosition(this.x, this.y);

    if (this.lifeMs <= 0) {
      this.destroy();
      return;
    }

    if (player.alive && Math.hypot(player.x - this.x, player.y - this.y) <= 22) {
      player.takeDamage(this.damage, onPlayerDown);
      this.destroy();
      return;
    }

    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (!p.isActiveTargetableStructure()) continue;
      const hitR = p.type === 'base' ? 46 : p.type === 'wall' ? 32 : 24;
      if (Math.hypot(p.x - this.x, p.y - this.y) <= hitR) {
        p.takeDamage(Math.round(this.damage * 1.1), onPadDestroyed);
        this.destroy();
        return;
      }
    }
  }

  public destroy(): void {
    this.alive = false;
    this.sprite.destroy();
  }
}
