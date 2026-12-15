import Phaser from 'phaser';
import {
  PLAYABLE_RADIUS,
  PLAYER_DASH_COOLDOWN_MS,
  PLAYER_DASH_DURATION_MS,
  PLAYER_DASH_SPEED,
  PLAYER_MAX_HP,
  PLAYER_RESPAWN_SEC,
  PLAYER_SPEED,
  WORLD_CENTER,
} from '../config/constants';
import { WEAPONS, WeaponDef } from '../config/weapons';
import { soundManager } from '../audio/SoundManager';

export interface OrbitingBladePos {
  index: number;
  x: number;
  y: number;
  angle: number;
}

export class PlayerEntity {
  public x: number;
  public y: number;
  public vx = 0;
  public vy = 0;
  public facingAngle = 0;
  public hp = PLAYER_MAX_HP;
  public maxHp = PLAYER_MAX_HP;
  public alive = true;
  public respawnTimerSec = 0;

  public weapon: WeaponDef = WEAPONS.rusty_hatchet;
  public orbitAngle = 0;

  private dashTimerMs = 0;
  private dashCooldownMs = 0;
  private dashDirX = 1;
  private dashDirY = 0;
  private ghostTimerMs = 0;
  private invulnTimerMs = 0;
  private outOfCombatTimerSec = 0;
  private walkPhase = 0;
  private facingLeft = false;

  public readonly container: Phaser.GameObjects.Container;
  public readonly bodySprite: Phaser.GameObjects.Image;
  private readonly orbitTrailGraphics: Phaser.GameObjects.Graphics;
  private orbitSprites: Phaser.GameObjects.Image[] = [];
  private bladePopTimers: number[] = [];
  private bladePositions: OrbitingBladePos[] = [];
  private radiusExpandRatio = 1;

  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    this.scene = scene;
    this.x = x;
    this.y = y;

    // 2x Retina 3/4 upright hero
    this.bodySprite = scene.add
      .image(0, 0, 'hero_body')
      .setOrigin(0.5, 0.82)
      .setScale(0.58);

    this.container = scene.add.container(x, y, [this.bodySprite]).setDepth(32);

    this.orbitTrailGraphics = scene.add.graphics().setDepth(27);
    this.rebuildOrbitBlades(false);
  }

  public setVisible(visible: boolean): void {
    this.container.setVisible(visible);
    this.orbitTrailGraphics.setVisible(visible);
    for (let i = 0; i < this.orbitSprites.length; i++) {
      this.orbitSprites[i].setVisible(visible);
    }
  }

  public isDashing(): boolean {
    return this.dashTimerMs > 0;
  }

  public getDashReadyRatio(): number {
    if (this.dashCooldownMs <= 0) return 1;
    return Math.max(0, 1 - this.dashCooldownMs / PLAYER_DASH_COOLDOWN_MS);
  }

  public getOrbitingBlades(): readonly OrbitingBladePos[] {
    return this.bladePositions;
  }

  public triggerBladeImpact(bladeIndex: number): void {
    if (bladeIndex >= 0 && bladeIndex < this.bladePopTimers.length) {
      this.bladePopTimers[bladeIndex] = 110;
    }
  }

  public equipWeapon(def: WeaponDef): void {
    this.weapon = def;
    this.rebuildOrbitBlades(true);
  }

  private getBladeBaseScale(): number {
    const r = this.weapon.rarity;
    return r >= 5 ? 0.68 : r >= 4 ? 0.64 : r >= 3 ? 0.6 : 0.56;
  }

  private rebuildOrbitBlades(animatePop: boolean): void {
    for (const s of this.orbitSprites) s.destroy();
    this.orbitSprites = [];
    this.bladePopTimers = [];
    this.bladePositions = [];

    const count = this.weapon.bladeCount;
    const baseScale = this.getBladeBaseScale();
    const visible = this.alive && this.container.visible;

    for (let i = 0; i < count; i++) {
      const sprite = this.scene.add
        .image(this.x, this.y - 12, this.weapon.textureKey)
        .setOrigin(0.42, 0.5)
        .setFlipY(true) // Sharp curved edge faces forward along clockwise orbit!
        .setScale(baseScale)
        .setDepth(36)
        .setVisible(visible);
      this.orbitSprites.push(sprite);
      this.bladePopTimers.push(0);
      this.bladePositions.push({ index: i, x: this.x, y: this.y - 12, angle: 0 });
    }

    if (animatePop) {
      this.radiusExpandRatio = 0.35;
      this.scene.tweens.add({
        targets: this,
        radiusExpandRatio: 1,
        duration: 280,
        ease: 'Back.easeOut',
      });
    } else {
      this.radiusExpandRatio = 1;
    }
  }

  public tryDash(moveX: number, moveY: number): boolean {
    if (!this.alive || this.dashCooldownMs > 0 || this.dashTimerMs > 0) return false;
    let dx = moveX;
    let dy = moveY;
    const len = Math.hypot(dx, dy);
    if (len > 0.01) {
      dx /= len;
      dy /= len;
    } else {
      dx = Math.cos(this.facingAngle);
      dy = Math.sin(this.facingAngle);
    }
    this.dashDirX = dx;
    this.dashDirY = dy;
    this.dashTimerMs = PLAYER_DASH_DURATION_MS;
    this.dashCooldownMs = PLAYER_DASH_COOLDOWN_MS;
    this.invulnTimerMs = Math.max(this.invulnTimerMs, PLAYER_DASH_DURATION_MS + 90);
    soundManager.dash();
    return true;
  }

  public takeDamage(amount: number, onDown?: () => void): void {
    if (!this.alive || this.invulnTimerMs > 0) return;
    this.hp = Math.max(0, this.hp - amount);
    this.outOfCombatTimerSec = 0;
    this.invulnTimerMs = 320;
    soundManager.playerHurt();

    this.bodySprite.setTintFill(0xff6b6b);
    this.scene.time.delayedCall(90, () => {
      if (this.bodySprite.active) this.bodySprite.clearTint();
    });

    if (this.hp <= 0) {
      this.alive = false;
      this.respawnTimerSec = PLAYER_RESPAWN_SEC;
      this.setVisible(false);
      this.orbitTrailGraphics.clear();
      soundManager.playerDown();
      onDown?.();
    }
  }

  public heal(amount: number): void {
    if (!this.alive) return;
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  public update(
    dtMs: number,
    moveX: number,
    moveY: number,
    baseRegenPerSec: number,
    treeColliders: Array<{ x: number; y: number; r: number; alive: boolean }>
  ): void {
    const dt = dtMs / 1000;

    if (!this.alive) {
      this.respawnTimerSec = Math.max(0, this.respawnTimerSec - dt);
      if (this.respawnTimerSec <= 0) {
        this.respawn();
      }
      return;
    }

    if (this.dashCooldownMs > 0) this.dashCooldownMs = Math.max(0, this.dashCooldownMs - dtMs);
    if (this.invulnTimerMs > 0) this.invulnTimerMs = Math.max(0, this.invulnTimerMs - dtMs);
    this.outOfCombatTimerSec += dt;

    if (this.dashTimerMs > 0) {
      this.dashTimerMs = Math.max(0, this.dashTimerMs - dtMs);
      this.vx = this.dashDirX * PLAYER_DASH_SPEED;
      this.vy = this.dashDirY * PLAYER_DASH_SPEED;
      if (this.dashDirX < -0.1) this.facingLeft = true;
      else if (this.dashDirX > 0.1) this.facingLeft = false;
      this.ghostTimerMs -= dtMs;
      if (this.ghostTimerMs <= 0) {
        this.ghostTimerMs = 34;
        this.spawnDashGhost();
      }
    } else {
      const len = Math.hypot(moveX, moveY);
      if (len > 0.01) {
        const nx = moveX / len;
        const ny = moveY / len;
        this.vx = nx * PLAYER_SPEED;
        this.vy = ny * PLAYER_SPEED;
        this.walkPhase += dt * 14;
        this.facingAngle = Math.atan2(ny, nx);
        if (nx < -0.1) this.facingLeft = true;
        else if (nx > 0.1) this.facingLeft = false;
      } else {
        this.vx = 0;
        this.vy = 0;
      }
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Soft trunk pushout
    const playerRadius = 15;
    for (let i = 0; i < treeColliders.length; i++) {
      const t = treeColliders[i];
      if (!t.alive) continue;
      const dx = this.x - t.x;
      const dy = this.y - t.y;
      const minD = playerRadius + t.r * 0.45;
      const distSq = dx * dx + dy * dy;
      if (distSq < minD * minD && distSq > 0.001) {
        const dist = Math.sqrt(distSq);
        const push = minD - dist;
        this.x += (dx / dist) * push;
        this.y += (dy / dist) * push;
      }
    }

    const distFromCenter = Math.hypot(this.x - WORLD_CENTER, this.y - WORLD_CENTER);
    if (distFromCenter > PLAYABLE_RADIUS) {
      const a = Math.atan2(this.y - WORLD_CENTER, this.x - WORLD_CENTER);
      this.x = WORLD_CENTER + Math.cos(a) * PLAYABLE_RADIUS;
      this.y = WORLD_CENTER + Math.sin(a) * PLAYABLE_RADIUS;
    }

    // Passive HP regen near Base hearth or out of combat
    if (this.hp < this.maxHp) {
      let regen = 0;
      if (distFromCenter < 230) regen += baseRegenPerSec;
      if (this.outOfCombatTimerSec > 4.5) regen += 3.5;
      if (regen > 0) this.hp = Math.min(this.maxHp, this.hp + regen * dt);
    }

    // Upright 3/4 character walk animation
    const moving = Math.hypot(this.vx, this.vy) > 12;
    const hopY = moving ? -Math.abs(Math.sin(this.walkPhase)) * 4.5 : Math.sin(this.scene.time.now * 0.004) * 1.1;
    const tilt = moving ? Math.sin(this.walkPhase) * 0.07 : 0;

    this.container.setPosition(this.x, this.y);
    this.container.setDepth(24 + this.y * 0.001);
    this.bodySprite.setFlipX(this.facingLeft);
    this.bodySprite.setY(hopY);
    this.bodySprite.setRotation(tilt);

    // Advance continuous orbital blade rotation & update trails
    this.orbitAngle = Phaser.Math.Angle.Wrap(this.orbitAngle + this.weapon.orbitSpeedRad * dt);
    this.updateOrbitBladesAndTrails(dtMs);
  }

  private updateOrbitBladesAndTrails(dtMs: number): void {
    const centerX = this.x;
    const centerY = this.y - 12;
    const radius = this.weapon.orbitRadius * this.radiusExpandRatio;
    const count = this.orbitSprites.length;
    const baseScale = this.getBladeBaseScale();
    const color = this.weapon.slashColor;

    this.orbitTrailGraphics.clear();

    // Subtle ground reach indicator ring
    this.orbitTrailGraphics.lineStyle(1.2, color, 0.14);
    this.orbitTrailGraphics.strokeCircle(centerX, centerY + 6, radius);

    // Layered glowing orbital motion trails trailing behind each spinning blade
    const trailArc = this.weapon.rarity >= 4 ? 0.95 : 0.72;
    const segments = 5;

    for (let i = 0; i < count; i++) {
      const angle = this.orbitAngle + (i / count) * Math.PI * 2;
      const bx = centerX + Math.cos(angle) * radius;
      const by = centerY + Math.sin(angle) * radius;

      this.bladePositions[i].x = bx;
      this.bladePositions[i].y = by;
      this.bladePositions[i].angle = angle;

      // Impact pop feedback
      let scaleMult = 1;
      if (this.bladePopTimers[i] > 0) {
        this.bladePopTimers[i] = Math.max(0, this.bladePopTimers[i] - dtMs);
        scaleMult = 1 + (this.bladePopTimers[i] / 110) * 0.28;
      }

      const sprite = this.orbitSprites[i];
      sprite
        .setVisible(true)
        .setPosition(bx, by)
        .setRotation(angle)
        .setScale(baseScale * scaleMult)
        .setDepth(25 + by * 0.001);

      // Draw tapered glowing sweep trail behind this blade
      for (let seg = 0; seg < segments; seg++) {
        const t0 = seg / segments;
        const t1 = (seg + 1) / segments;
        const a0 = angle - trailArc * t1;
        const a1 = angle - trailArc * t0;
        const alpha = (1 - t0) * (this.weapon.rarity >= 4 ? 0.52 : 0.36);
        const width = (1 - t0 * 0.7) * (this.weapon.rarity >= 4 ? 10 : 7);
        this.orbitTrailGraphics.lineStyle(width, color, alpha);
        this.orbitTrailGraphics.beginPath();
        this.orbitTrailGraphics.arc(centerX, centerY, radius, a0, a1, false);
        this.orbitTrailGraphics.strokePath();
      }
    }
  }

  private respawn(): void {
    this.alive = true;
    this.hp = this.maxHp;
    this.x = WORLD_CENTER;
    this.y = WORLD_CENTER + 78;
    this.invulnTimerMs = 1800;
    this.container.setPosition(this.x, this.y);
    this.setVisible(true);
    this.rebuildOrbitBlades(true);
    soundManager.padActivate();
  }

  private spawnDashGhost(): void {
    const ghost = this.scene.add
      .image(this.x, this.y, 'hero_body')
      .setOrigin(0.5, 0.82)
      .setScale(0.58)
      .setFlipX(this.facingLeft)
      .setTint(0xfde68a)
      .setAlpha(0.42)
      .setDepth(22);
    this.scene.tweens.add({
      targets: ghost,
      alpha: 0,
      scale: 0.48,
      duration: 210,
      onComplete: () => ghost.destroy(),
    });
  }

  public destroy(): void {
    this.container.destroy(true);
    this.orbitTrailGraphics.destroy();
    for (const s of this.orbitSprites) s.destroy();
    this.orbitSprites = [];
  }
}
