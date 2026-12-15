import Phaser from 'phaser';
import { WORLD_CENTER } from '../config/constants';
import { ZOMBIE_DEFS, ZombieDef, ZombieKind } from '../config/enemies';
import { DefensePad } from './DefensePad';
import { PlayerEntity } from './Player';

export interface ZombieDamageOptions {
  knockbackX?: number;
  knockbackY?: number;
  ignite?: boolean;
  slowSec?: number;
  slowFactor?: number;
  isCrit?: boolean;
}

export class ZombieEntity {
  public readonly def: ZombieDef;
  public readonly kind: ZombieKind;
  public x: number;
  public y: number;
  public hp: number;
  public maxHp: number;
  public speed: number;
  public damage: number;
  public alive = true;
  public facingAngle = 0;
  private facingLeft = false;
  private shamblePhase: number;
  private readonly baseScale: number;

  private kbVx = 0;
  private kbVy = 0;
  private attackCooldownMs = 0;
  private slowTimerSec = 0;
  private slowFactor = 1;
  private burnTimerSec = 0;
  private burnTickMs = 0;

  private bossSlamTimerMs = 6800;
  private bossSummonTimerMs = 11500;
  private bossSlamming = false;

  public readonly sprite: Phaser.GameObjects.Image;
  private readonly hpBg: Phaser.GameObjects.Rectangle;
  private readonly hpFill: Phaser.GameObjects.Rectangle;
  private readonly scene: Phaser.Scene;
  private readonly onDamageNumber: (x: number, y: number, dmg: number, color: string) => void;
  private readonly onDied: (z: ZombieEntity, fromSunlight: boolean) => void;

  constructor(
    scene: Phaser.Scene,
    kind: ZombieKind,
    x: number,
    y: number,
    hpMult: number,
    dmgMult: number,
    speedMult: number,
    onDamageNumber: (x: number, y: number, dmg: number, color: string) => void,
    onDied: (z: ZombieEntity, fromSunlight: boolean) => void,
    bossHpOverride?: number
  ) {
    this.scene = scene;
    this.kind = kind;
    this.def = ZOMBIE_DEFS[kind];
    this.x = x;
    this.y = y;
    this.maxHp = Math.round(bossHpOverride ?? this.def.hp * hpMult);
    this.hp = this.maxHp;
    this.damage = Math.round(this.def.damage * dmgMult);
    this.speed = this.def.speed * speedMult;
    this.onDamageNumber = onDamageNumber;
    this.onDied = onDied;
    this.shamblePhase = Math.random() * Math.PI * 2;
    this.baseScale = this.def.isBoss ? 0.62 : this.kind === 'brute' ? 0.58 : 0.56;

    this.sprite = scene.add
      .image(x, y, this.def.textureKey)
      .setOrigin(0.5, 0.84)
      .setScale(this.baseScale)
      .setDepth(22 + y * 0.001);

    const barW = this.def.isBoss ? 76 : this.kind === 'brute' ? 46 : 30;
    const barY = y - this.getHeadHeight() - 12;
    this.hpBg = scene.add.rectangle(x, barY, barW + 2, 5, 0x0d0b0a, 0.86).setDepth(44).setVisible(false);
    this.hpFill = scene.add
      .rectangle(x - barW / 2, barY, barW, 3, this.def.isBoss ? 0xef4444 : 0xe56b65, 1)
      .setOrigin(0, 0.5)
      .setDepth(45)
      .setVisible(false);
  }

  private getHeadHeight(): number {
    if (this.def.isBoss) return 56;
    if (this.kind === 'brute') return 38;
    return 24;
  }

  public takeDamage(rawDamage: number, opts?: ZombieDamageOptions): void {
    if (!this.alive) return;

    if (opts?.slowSec && opts.slowSec > 0) {
      this.slowTimerSec = Math.max(this.slowTimerSec, opts.slowSec);
      this.slowFactor = Math.min(this.slowFactor, opts.slowFactor ?? 0.58);
    }
    if (opts?.ignite) {
      this.burnTimerSec = Math.max(this.burnTimerSec, 3.2);
    }
    if (opts?.knockbackX || opts?.knockbackY) {
      const resist = this.def.isBoss ? 0.14 : this.kind === 'brute' ? 0.35 : 1.0;
      this.kbVx += (opts.knockbackX ?? 0) * resist;
      this.kbVy += (opts.knockbackY ?? 0) * resist;
    }

    if (rawDamage <= 0) return;

    const dmg = Math.max(1, Math.round(rawDamage));
    this.hp = Math.max(0, this.hp - dmg);
    this.onDamageNumber(
      this.x + (Math.random() - 0.5) * 14,
      this.y - this.getHeadHeight() - 6,
      dmg,
      opts?.ignite ? '#fb923c' : opts?.isCrit ? '#fde047' : '#ffffff'
    );

    this.sprite.setTintFill(0xffffff);
    this.scene.time.delayedCall(65, () => {
      if (this.alive && this.sprite.active) {
        this.applyStatusTint();
      }
    });

    if (this.hp <= 0) {
      this.die(false);
    }
  }

  public burnInSunlight(): void {
    if (!this.alive) return;
    this.die(true);
  }

  private die(fromSunlight: boolean): void {
    if (!this.alive) return;
    this.alive = false;
    this.hpBg.destroy();
    this.hpFill.destroy();

    if (fromSunlight) {
      this.sprite.setTintFill(0xfbbf24);
      this.scene.tweens.add({
        targets: this.sprite,
        alpha: 0,
        scale: this.baseScale * 0.4,
        y: this.y - 20,
        duration: 420,
        onComplete: () => this.sprite.destroy(),
      });
    } else {
      this.scene.tweens.add({
        targets: this.sprite,
        alpha: 0,
        scaleY: this.baseScale * 0.35,
        duration: 180,
        onComplete: () => this.sprite.destroy(),
      });
    }

    this.onDied(this, fromSunlight);
  }

  private applyStatusTint(): void {
    if (this.burnTimerSec > 0) this.sprite.setTint(0xfb923c);
    else if (this.slowTimerSec > 0) this.sprite.setTint(0x67e8f9);
    else this.sprite.clearTint();
  }

  public update(
    dtMs: number,
    player: PlayerEntity,
    pads: DefensePad[],
    allZombies: ZombieEntity[],
    allowBossSummon: boolean,
    onAcidShot: (fromX: number, fromY: number, tx: number, ty: number, dmg: number) => void,
    onBossSlam: (x: number, y: number, radius: number, dmg: number) => void,
    onBossSummon: (x: number, y: number) => void,
    onPadDestroyed: (pad: DefensePad) => void,
    onPlayerDown: () => void
  ): void {
    if (!this.alive) return;
    const dt = dtMs / 1000;

    if (this.attackCooldownMs > 0) this.attackCooldownMs -= dtMs;

    if (this.slowTimerSec > 0) {
      this.slowTimerSec -= dt;
      if (this.slowTimerSec <= 0) {
        this.slowFactor = 1;
        this.applyStatusTint();
      }
    }

    if (this.burnTimerSec > 0) {
      this.burnTimerSec -= dt;
      this.burnTickMs -= dtMs;
      if (this.burnTickMs <= 0) {
        this.burnTickMs = 520;
        this.takeDamage(16, { isCrit: false });
        if (!this.alive) return;
      }
      if (this.burnTimerSec <= 0) this.applyStatusTint();
    }

    if (Math.abs(this.kbVx) > 2 || Math.abs(this.kbVy) > 2) {
      this.x += this.kbVx * dt;
      this.y += this.kbVy * dt;
      this.kbVx *= Math.pow(0.015, dt);
      this.kbVy *= Math.pow(0.015, dt);
    }

    const target = this.pickTarget(player, pads);
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.01) {
      this.facingAngle = Math.atan2(dy, dx);
      if (dx < -4) this.facingLeft = true;
      else if (dx > 4) this.facingLeft = false;
    }

    if (this.def.isBoss && !this.bossSlamming) {
      this.bossSlamTimerMs -= dtMs;
      if (this.bossSlamTimerMs <= 0 && dist < 135) {
        this.bossSlamTimerMs = 7500;
        this.startBossSlam(onBossSlam);
      }
      if (allowBossSummon) {
        this.bossSummonTimerMs -= dtMs;
        if (this.bossSummonTimerMs <= 0) {
          this.bossSummonTimerMs = 12500;
          onBossSummon(this.x, this.y);
        }
      }
    }

    const effectiveRange = this.def.attackRange + target.extraRadius;
    let isMoving = false;

    if (dist > effectiveRange && !this.bossSlamming) {
      isMoving = true;
      const moveSpeed = this.speed * this.slowFactor;
      const moveX = (dx / dist) * moveSpeed;
      const moveY = (dy / dist) * moveSpeed;

      let sepX = 0;
      let sepY = 0;
      const desiredSep = this.def.radius * 2.1;
      for (let i = 0; i < allZombies.length; i++) {
        const other = allZombies[i];
        if (other === this || !other.alive) continue;
        const sx = this.x - other.x;
        const sy = this.y - other.y;
        const dSq = sx * sx + sy * sy;
        if (dSq > 0.01 && dSq < desiredSep * desiredSep) {
          const d = Math.sqrt(dSq);
          const strength = (desiredSep - d) / desiredSep;
          sepX += (sx / d) * strength * 90;
          sepY += (sy / d) * strength * 90;
        }
      }

      this.x += (moveX + sepX) * dt;
      this.y += (moveY + sepY) * dt;
      this.shamblePhase += dt * (this.kind === 'runner' ? 14 : 8.5);
    } else if (!this.bossSlamming && this.attackCooldownMs <= 0) {
      this.attackCooldownMs = this.def.attackCooldownMs;
      if (this.def.isRanged) {
        onAcidShot(this.x, this.y - 16, target.x, target.y, this.damage);
      } else if (target.kind === 'player' && target.player) {
        target.player.takeDamage(this.damage, onPlayerDown);
      } else if (target.kind === 'pad' && target.pad) {
        const dmg = Math.round(this.damage * this.def.structureDamageMult);
        target.pad.takeDamage(dmg, onPadDestroyed);

        if (target.pad.type === 'wall' && target.pad.state === 'built') {
          const thorns = target.pad.getStats().thornsDamage ?? 0;
          if (thorns > 0) {
            const awayAngle = Math.atan2(this.y - target.pad.y, this.x - target.pad.x);
            this.takeDamage(thorns, {
              knockbackX: target.pad.level >= 3 ? Math.cos(awayAngle) * 165 : 0,
              knockbackY: target.pad.level >= 3 ? Math.sin(awayAngle) * 165 : 0,
            });
          }
        }
      }

      this.scene.tweens.add({
        targets: this.sprite,
        scaleX: this.baseScale * 1.15,
        scaleY: this.baseScale * 0.92,
        duration: 85,
        yoyo: true,
      });
    }

    const hop = isMoving ? -Math.abs(Math.sin(this.shamblePhase)) * 3 : 0;
    const wobble = isMoving ? Math.sin(this.shamblePhase) * 0.08 : 0;

    this.sprite
      .setPosition(this.x, this.y + hop)
      .setFlipX(this.facingLeft)
      .setRotation(wobble)
      .setDepth(22 + this.y * 0.001);

    if (this.hp < this.maxHp && !this.def.isBoss) {
      const barW = this.kind === 'brute' ? 46 : 30;
      const barY = this.y - this.getHeadHeight() - 12;
      this.hpBg.setVisible(true).setPosition(this.x, barY);
      this.hpFill
        .setVisible(true)
        .setPosition(this.x - barW / 2, barY)
        .setDisplaySize(Math.max(2, barW * (this.hp / this.maxHp)), 3);
    }
  }

  private startBossSlam(onBossSlam: (x: number, y: number, radius: number, dmg: number) => void): void {
    this.bossSlamming = true;
    const slamRadius = 128;
    const telegraph = this.scene.add
      .circle(this.x, this.y, 20, 0xef4444, 0.22)
      .setStrokeStyle(3, 0xf87171, 0.9)
      .setDepth(18);
    this.scene.tweens.add({
      targets: telegraph,
      radius: slamRadius,
      duration: 560,
      ease: 'Quad.easeOut',
      onUpdate: () => {
        if (this.alive) telegraph.setPosition(this.x, this.y);
      },
      onComplete: () => {
        telegraph.destroy();
        this.bossSlamming = false;
        if (!this.alive) return;
        onBossSlam(this.x, this.y, slamRadius, Math.round(this.damage * 1.45));
      },
    });
  }

  private pickTarget(
    player: PlayerEntity,
    pads: DefensePad[]
  ): { kind: 'player' | 'pad'; x: number; y: number; extraRadius: number; player?: PlayerEntity; pad?: DefensePad } {
    const basePad = pads.find((p) => p.type === 'base')!;

    if (player.alive) {
      const playerDist = Math.hypot(player.x - this.x, player.y - this.y);
      const aggroR = this.def.isBoss || this.kind === 'brute' ? 95 : this.def.isRanged ? 245 : 185;
      if (playerDist <= aggroR) {
        return { kind: 'player', x: player.x, y: player.y, extraRadius: 14, player };
      }
    }

    const distToBase = Math.hypot(WORLD_CENTER - this.x, WORLD_CENTER - this.y);
    let bestPad: DefensePad | null = null;
    let bestScore = Infinity;

    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (!p.isActiveTargetableStructure() || p.type === 'base') continue;
      const d = Math.hypot(p.x - this.x, p.y - this.y);
      const padDistToBase = Math.hypot(p.x - WORLD_CENTER, p.y - WORLD_CENTER);
      if (d < 165 || (distToBase > padDistToBase - 45 && d < 245)) {
        const weight = p.type === 'wall' ? d * 0.85 : d * 1.05;
        if (weight < bestScore) {
          bestScore = weight;
          bestPad = p;
        }
      }
    }

    if (bestPad) {
      return {
        kind: 'pad',
        x: bestPad.x,
        y: bestPad.y,
        extraRadius: bestPad.type === 'wall' ? 28 : 22,
        pad: bestPad,
      };
    }

    return {
      kind: 'pad',
      x: basePad.x,
      y: basePad.y,
      extraRadius: 50,
      pad: basePad,
    };
  }

  public drawNightEyes(g: Phaser.GameObjects.Graphics): void {
    if (!this.alive) return;
    const dir = this.facingLeft ? -1 : 1;
    const eyeY = this.y - this.getHeadHeight();
    const eyeX = this.x + dir * (this.def.isBoss ? 7 : this.kind === 'brute' ? 5 : 4);
    const r = this.def.isBoss ? 3.5 : this.kind === 'brute' ? 2.4 : 1.9;
    g.fillStyle(this.def.eyeColor, 0.95);
    g.fillCircle(eyeX, eyeY, r);
    if (this.def.isBoss) {
      g.fillCircle(eyeX + dir * 7, eyeY, r);
    }
  }

  public destroyImmediate(): void {
    this.alive = false;
    this.sprite.destroy();
    this.hpBg.destroy();
    this.hpFill.destroy();
  }
}
