import Phaser from 'phaser';
import { PAD_ACTIVATE_TIME_SEC } from '../config/constants';
import { FixedPadPlacement, PAD_CONFIGS, PadLevelStats, PadType } from '../config/defenses';
import { soundManager } from '../audio/SoundManager';

export type PadState = 'unbuilt' | 'built' | 'ruin';

export interface PadActionInfo {
  kind: 'build' | 'upgrade' | 'repair' | 'rebuild' | 'maxed';
  cost: number;
  label: string;
  targetLevel: 1 | 2 | 3;
}

export class DefensePad {
  public readonly placement: FixedPadPlacement;
  public readonly type: PadType;
  public readonly x: number;
  public readonly y: number;
  public readonly standRadius: number;

  public state: PadState = 'unbuilt';
  public level: 1 | 2 | 3 = 1;
  public hp = 0;
  public maxHp = 0;

  public fillProgress = 0;
  private tickWoodTimerMs = 0;
  private attackCooldownMs = 0;
  private trapPulseTimerMs = 0;
  private turretAngle = 0;
  private emberTimerMs = 0;

  private readonly socketSprite?: Phaser.GameObjects.Image;
  private readonly ringGraphics: Phaser.GameObjects.Graphics;
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly turretHead?: Phaser.GameObjects.Image;
  private readonly tagText: Phaser.GameObjects.Text;
  private readonly hpBg: Phaser.GameObjects.Rectangle;
  private readonly hpFill: Phaser.GameObjects.Rectangle;
  private readonly scene: Phaser.Scene;

  constructor(scene: Phaser.Scene, placement: FixedPadPlacement) {
    this.scene = scene;
    this.placement = placement;
    this.type = placement.type;
    this.x = placement.x;
    this.y = placement.y;
    this.standRadius = PAD_CONFIGS[this.type].standRadius;

    // Ground recessed stone socket for unbuilt defense pads
    if (this.type !== 'base') {
      this.socketSprite = scene.add
        .image(this.x, this.y, `pad_socket_${this.type}`)
        .setDepth(8)
        .setScale(0.5);
    }

    this.ringGraphics = scene.add.graphics().setDepth(9);

    const initTex = this.getBuiltTextureKey(1);
    const originY = this.type === 'base' ? 0.62 : this.type === 'tower' ? 0.72 : this.type === 'wall' ? 0.62 : 0.5;
    this.sprite = scene.add
      .image(this.x, this.y, initTex)
      .setOrigin(0.5, originY)
      .setScale(this.getSpriteScale())
      .setDepth(this.type === 'trap' ? 11 : 18 + this.y * 0.001)
      .setVisible(false);

    if (this.type === 'tower') {
      this.turretHead = scene.add
        .image(this.x, this.y - 26, 'turret_head_lv1')
        .setOrigin(0.45, 0.5)
        .setScale(0.54)
        .setDepth(21 + this.y * 0.001)
        .setVisible(false);
    }

    this.tagText = scene.add
      .text(this.x, this.y + this.standRadius + 5, '', {
        fontFamily: 'Noto Sans SC, sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#ede4d5',
        backgroundColor: 'rgba(17, 15, 13, 0.82)',
        padding: { x: 6, y: 2 },
        align: 'center',
      })
      .setOrigin(0.5, 0)
      .setDepth(86);

    const barW = this.type === 'base' ? 88 : this.type === 'wall' ? 66 : 50;
    const barY = this.y - (this.type === 'base' ? 76 : this.type === 'tower' ? 56 : 36);
    this.hpBg = scene.add.rectangle(this.x, barY, barW + 2, 7, 0x110f0d, 0.9).setDepth(45).setVisible(false);
    this.hpFill = scene.add
      .rectangle(this.x - barW / 2, barY, barW, 5, this.type === 'base' ? 0xe28b3b : 0x60a5fa, 1)
      .setOrigin(0, 0.5)
      .setDepth(46)
      .setVisible(false);

    if (this.type === 'base') {
      this.state = 'built';
      this.level = 1;
      const stats = this.getStats();
      this.maxHp = stats.maxHp;
      this.hp = this.maxHp;
      this.sprite.setVisible(true);
    }
  }

  private getSpriteScale(): number {
    if (this.type === 'base') return 0.64;
    if (this.type === 'tower') return 0.56;
    if (this.type === 'wall') return 0.54;
    return 0.54;
  }

  private getBuiltTextureKey(lv: 1 | 2 | 3): string {
    if (this.type === 'wall') {
      return this.placement.orientation === 'vertical' ? `wall_v_lv${lv}` : `wall_h_lv${lv}`;
    }
    return `${this.type}_lv${lv}`;
  }

  private getRuinTextureKey(): string {
    if (this.type === 'wall') {
      return this.placement.orientation === 'vertical' ? 'wall_v_ruin' : 'wall_h_ruin';
    }
    return 'tower_ruin';
  }

  public getStats(lv: 1 | 2 | 3 = this.level): PadLevelStats {
    return PAD_CONFIGS[this.type].levels[lv];
  }

  public isActiveTargetableStructure(): boolean {
    return this.state === 'built' && this.type !== 'trap' && this.hp > 0;
  }

  public getLightRadius(): number {
    if (this.state !== 'built') return 0;
    return this.getStats().lightRadius;
  }

  public getNextAction(): PadActionInfo {
    if (this.state === 'unbuilt') {
      const s = this.getStats(1);
      return { kind: 'build', cost: s.cost, label: `${s.name} ${s.cost}木`, targetLevel: 1 };
    }

    if (this.state === 'ruin') {
      const s = this.getStats(this.level);
      const rebuildCost = Math.max(4, Math.ceil(s.cost * 0.5));
      return { kind: 'rebuild', cost: rebuildCost, label: `复原 Lv.${this.level} ${rebuildCost}木`, targetLevel: this.level };
    }

    if (this.type !== 'trap' && this.hp < this.maxHp * 0.97) {
      const missingRatio = (this.maxHp - this.hp) / this.maxHp;
      const repairCost =
        this.type === 'base'
          ? Math.max(2, Math.min(24, Math.ceil((this.maxHp - this.hp) / 36)))
          : Math.max(2, Math.ceil(missingRatio * Math.max(8, this.getStats().cost * 0.48)));
      return { kind: 'repair', cost: repairCost, label: `修缮 ${repairCost}木`, targetLevel: this.level };
    }

    if (this.level < 3) {
      const nextLv = (this.level + 1) as 2 | 3;
      const nextStats = this.getStats(nextLv);
      return { kind: 'upgrade', cost: nextStats.cost, label: `升 Lv.${nextLv} ${nextStats.cost}木`, targetLevel: nextLv };
    }

    return { kind: 'maxed', cost: 0, label: 'Lv.3 已满级', targetLevel: 3 };
  }

  public takeDamage(amount: number, onDestroyed?: (pad: DefensePad) => void): void {
    if (this.state !== 'built' || this.type === 'trap' || this.hp <= 0) return;
    this.hp = Math.max(0, this.hp - amount);

    this.sprite.setTintFill(0xff9a9a);
    this.scene.time.delayedCall(75, () => {
      if (this.sprite.active) this.sprite.clearTint();
    });

    if (this.hp <= 0) {
      if (this.type === 'base') {
        onDestroyed?.(this);
        return;
      }
      this.state = 'ruin';
      this.fillProgress = 0;
      this.sprite.setTexture(this.getRuinTextureKey()).setVisible(true);
      this.turretHead?.setVisible(false);
      this.hpBg.setVisible(false);
      this.hpFill.setVisible(false);
      onDestroyed?.(this);
    }
  }

  public updateInteraction(
    dtMs: number,
    timeSec: number,
    playerX: number,
    playerY: number,
    playerAlive: boolean,
    currentWood: number,
    onCompleteAction: (pad: DefensePad, action: PadActionInfo) => void
  ): void {
    const action = this.getNextAction();
    const dist = Math.hypot(playerX - this.x, playerY - this.y);
    const playerStanding = playerAlive && dist <= this.standRadius;
    const canAfford = action.kind !== 'maxed' && currentWood >= action.cost;

    // Animated rising embers from Center Base campfire!
    if (this.type === 'base' && this.state === 'built') {
      this.emberTimerMs -= dtMs;
      if (this.emberTimerMs <= 0) {
        this.emberTimerMs = 210 - this.level * 30;
        this.spawnCampfireEmber();
      }
    }

    if (playerStanding && canAfford) {
      this.fillProgress = Math.min(1, this.fillProgress + dtMs / 1000 / PAD_ACTIVATE_TIME_SEC);
      this.tickWoodTimerMs -= dtMs;
      if (this.tickWoodTimerMs <= 0) {
        this.tickWoodTimerMs = 155;
        soundManager.padTick(this.fillProgress);
        this.spawnFlyingLog(playerX, playerY);
      }

      if (this.fillProgress >= 1) {
        this.fillProgress = 0;
        this.applyAction(action);
        onCompleteAction(this, action);
      }
    } else {
      this.fillProgress = Math.max(0, this.fillProgress - (dtMs / 1000) * 3.5);
      this.tickWoodTimerMs = 0;
    }

    this.renderRingAndLabels(timeSec, playerStanding, canAfford, action);
    this.updateHpBar();
  }

  private spawnCampfireEmber(): void {
    const sx = this.x + (Math.random() - 0.5) * 14;
    const sy = this.y + 12;
    const ember = this.scene.add
      .image(sx, sy, 'p_circle')
      .setDepth(42)
      .setScale(Phaser.Math.FloatBetween(0.24, 0.42))
      .setTint(Math.random() < 0.5 ? 0xfde047 : 0xf97316)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: ember,
      x: sx + (Math.random() - 0.5) * 20,
      y: sy - Phaser.Math.Between(34, 62),
      alpha: 0,
      scale: 0.08,
      duration: Phaser.Math.Between(650, 1050),
      ease: 'Quad.easeOut',
      onComplete: () => ember.destroy(),
    });
  }

  private applyAction(action: PadActionInfo): void {
    soundManager.padActivate();

    if (action.kind === 'build' || action.kind === 'upgrade') {
      this.state = 'built';
      this.level = action.targetLevel;
      const stats = this.getStats();
      this.maxHp = stats.maxHp;
      this.hp = this.maxHp;
      this.refreshBuiltVisual();
    } else if (action.kind === 'rebuild') {
      this.state = 'built';
      const stats = this.getStats();
      this.maxHp = stats.maxHp;
      this.hp = this.maxHp;
      this.refreshBuiltVisual();
    } else if (action.kind === 'repair') {
      this.hp = this.maxHp;
    }

    const baseScale = this.getSpriteScale();
    this.scene.tweens.killTweensOf(this.sprite);
    this.sprite.setScale(baseScale * 1.24);
    this.scene.tweens.add({
      targets: this.sprite,
      scale: baseScale,
      duration: 240,
      ease: 'Back.easeOut',
    });
  }

  private refreshBuiltVisual(): void {
    this.sprite.setTexture(this.getBuiltTextureKey(this.level)).setVisible(true);
    this.socketSprite?.setVisible(false);
    if (this.turretHead) {
      this.turretHead.setTexture(`turret_head_lv${this.level}`).setVisible(true);
    }
  }

  private spawnFlyingLog(fromX: number, fromY: number): void {
    const log = this.scene.add
      .image(fromX, fromY - 10, 'wood_log')
      .setDepth(48)
      .setScale(0.44)
      .setRotation(Math.random() * Math.PI);
    this.scene.tweens.add({
      targets: log,
      x: this.x + (Math.random() - 0.5) * 14,
      y: this.y + (Math.random() - 0.5) * 14,
      scale: 0.24,
      alpha: 0.3,
      duration: 210,
      ease: 'Quad.easeIn',
      onComplete: () => log.destroy(),
    });
  }

  private renderRingAndLabels(timeSec: number, standing: boolean, canAfford: boolean, action: PadActionInfo): void {
    this.ringGraphics.clear();

    const r = this.standRadius;
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 3.8);

    if (this.state === 'unbuilt') {
      this.socketSprite?.setVisible(true).setAlpha(canAfford ? 0.95 : 0.52);
      const color = canAfford ? 0xe28b3b : 0x8b8276;
      const alpha = canAfford ? 0.5 + pulse * 0.32 : 0.22;
      this.ringGraphics.lineStyle(canAfford ? 2.4 : 1.3, color, alpha);
      this.ringGraphics.strokeCircle(this.x, this.y, r - 3);
    } else if (this.state === 'ruin') {
      this.socketSprite?.setVisible(false);
      const color = canAfford ? 0xe28b3b : 0xd9534f;
      this.ringGraphics.lineStyle(2.4, color, 0.65 + pulse * 0.25);
      this.ringGraphics.strokeCircle(this.x, this.y, r - 2);
    } else {
      this.socketSprite?.setVisible(false);
      if (action.kind !== 'maxed') {
        const ringColor = action.kind === 'repair' ? 0x62b86f : 0xe28b3b;
        const ringAlpha = standing ? 0.85 : canAfford ? 0.32 + pulse * 0.18 : 0.1;
        this.ringGraphics.lineStyle(standing ? 2.4 : 1.4, ringColor, ringAlpha);
        this.ringGraphics.strokeCircle(this.x, this.y, r - 2);
      } else if (standing) {
        this.ringGraphics.lineStyle(1.4, 0xede4d5, 0.3);
        this.ringGraphics.strokeCircle(this.x, this.y, r - 2);
      }

      if (standing && this.type === 'tower') {
        const range = this.getStats().range ?? 340;
        this.ringGraphics.lineStyle(1.2, 0xe28b3b, 0.24);
        this.ringGraphics.strokeCircle(this.x, this.y, range);
      }
    }

    // Crisp 0.8s radial progress arc
    if (this.fillProgress > 0.01) {
      const start = -Math.PI / 2;
      const end = start + Math.PI * 2 * this.fillProgress;
      this.ringGraphics.lineStyle(5, 0xf5c86b, 0.98);
      this.ringGraphics.beginPath();
      this.ringGraphics.arc(this.x, this.y, r + 3, start, end, false);
      this.ringGraphics.strokePath();
    }

    // Clean badge text
    if (action.kind === 'maxed' && !standing) {
      this.tagText.setVisible(false);
    } else if (this.state === 'built' && action.kind === 'upgrade' && !standing && !canAfford) {
      this.tagText.setVisible(false);
    } else {
      this.tagText.setVisible(true);
      const lvPrefix = this.state === 'built' ? `Lv.${this.level} ` : '';
      if (standing && !canAfford && action.kind !== 'maxed') {
        this.tagText.setText(`木材不足 ${action.cost}木`).setColor('#f08a84');
      } else {
        this.tagText
          .setText(`${lvPrefix}${action.label}`)
          .setColor(
            action.kind === 'repair'
              ? '#86d993'
              : action.kind === 'rebuild'
                ? '#f4b47c'
                : canAfford
                  ? '#f5d491'
                  : '#a89f92'
          );
      }
    }
  }

  private updateHpBar(): void {
    if (this.state !== 'built' || this.type === 'trap' || this.hp >= this.maxHp) {
      this.hpBg.setVisible(false);
      this.hpFill.setVisible(false);
      return;
    }
    const barW = this.type === 'base' ? 88 : this.type === 'wall' ? 66 : 50;
    const ratio = Math.max(0, this.hp / this.maxHp);
    this.hpBg.setVisible(true);
    this.hpFill
      .setVisible(true)
      .setDisplaySize(Math.max(2, barW * ratio), 5)
      .setFillStyle(ratio < 0.35 ? 0xd9534f : this.type === 'base' ? 0xe28b3b : 0x62a8d8);
  }

  public updateCombat(
    dtMs: number,
    baseTowerBoost: number,
    zombies: Array<{ x: number; y: number; alive: boolean; takeDamage: (dmg: number, opts?: { ignite?: boolean; slowSec?: number; slowFactor?: number }) => void }>,
    onFireArrow: (fromX: number, fromY: number, targetX: number, targetY: number, damage: number, level: 1 | 2 | 3) => void
  ): void {
    if (this.state !== 'built') return;

    if (this.type === 'tower') {
      this.attackCooldownMs = Math.max(0, this.attackCooldownMs - dtMs);

      const stats = this.getStats();
      const range = stats.range ?? 340;
      const rangeSq = range * range;
      const targets: Array<{ z: (typeof zombies)[number]; dSq: number }> = [];

      for (let i = 0; i < zombies.length; i++) {
        const z = zombies[i];
        if (!z.alive) continue;
        const dx = z.x - this.x;
        const dy = z.y - this.y;
        const dSq = dx * dx + dy * dy;
        if (dSq <= rangeSq) targets.push({ z, dSq });
      }

      if (targets.length === 0) return;
      targets.sort((a, b) => a.dSq - b.dSq);

      // Smoothly rotate ballista turret toward primary target!
      const lead = targets[0].z;
      const desiredAngle = Math.atan2(lead.y - (this.y - 26), lead.x - this.x);
      this.turretAngle = Phaser.Math.Angle.RotateTo(this.turretAngle, desiredAngle, (dtMs / 1000) * 10);
      if (this.turretHead) {
        this.turretHead.setRotation(this.turretAngle);
      }

      if (this.attackCooldownMs > 0) return;

      const shots = stats.multiShot ?? 1;
      for (let s = 0; s < shots; s++) {
        const picked = targets[Math.min(s, targets.length - 1)].z;
        onFireArrow(this.x, this.y - 26, picked.x, picked.y, stats.damage ?? 24, this.level);
      }

      // Snappy ballista recoil kick
      if (this.turretHead) {
        const recoilX = this.x - Math.cos(this.turretAngle) * 4;
        const recoilY = this.y - 26 - Math.sin(this.turretAngle) * 4;
        this.turretHead.setPosition(recoilX, recoilY);
        this.scene.tweens.add({
          targets: this.turretHead,
          x: this.x,
          y: this.y - 26,
          duration: 110,
          ease: 'Quad.easeOut',
        });
      }

      soundManager.arrowShoot();
      this.attackCooldownMs = (stats.fireRateMs ?? 850) / baseTowerBoost;
    } else if (this.type === 'trap') {
      this.trapPulseTimerMs = Math.max(0, this.trapPulseTimerMs - dtMs);
      const stats = this.getStats();
      const radius = stats.trapRadius ?? 56;
      const radiusSq = radius * radius;
      let hitAny = false;

      for (let i = 0; i < zombies.length; i++) {
        const z = zombies[i];
        if (!z.alive) continue;
        const dx = z.x - this.x;
        const dy = z.y - this.y;
        if (dx * dx + dy * dy <= radiusSq) {
          z.takeDamage(0, { slowSec: 0.45, slowFactor: stats.slowFactor ?? 0.6 });
          if (this.trapPulseTimerMs <= 0) {
            z.takeDamage(stats.trapDamage ?? 16, { ignite: !!stats.ignites });
            hitAny = true;
          }
        }
      }

      if (hitAny && this.trapPulseTimerMs <= 0) {
        this.trapPulseTimerMs = stats.trapIntervalMs ?? 600;
        soundManager.trapTrigger();
        this.sprite.setTintFill(this.level === 3 ? 0xfb923c : 0xe2e8f0);
        this.scene.time.delayedCall(90, () => {
          if (this.sprite.active) this.sprite.clearTint();
        });
      }
    }
  }

  public destroy(): void {
    this.socketSprite?.destroy();
    this.ringGraphics.destroy();
    this.sprite.destroy();
    this.turretHead?.destroy();
    this.tagText.destroy();
    this.hpBg.destroy();
    this.hpFill.destroy();
  }
}
