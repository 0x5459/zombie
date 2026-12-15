import Phaser from 'phaser';
import { soundEngine } from '../audio/soundEngine.ts';
import { gameBridge } from '../game/bridge.ts';
import { INTERNAL_HEIGHT, INTERNAL_WIDTH } from '../rules/config/constants.ts';
import { createRng } from '../rules/rng.ts';
import type { CurseId, DifficultyId, RunConfig } from '../rules/types.ts';

interface EmberParticle {
  sprite: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

interface FireflyParticle {
  sprite: Phaser.GameObjects.Image;
  baseX: number;
  baseY: number;
  phase: number;
  speed: number;
}

export default class TitleScene extends Phaser.Scene {
  private fireSprite!: Phaser.GameObjects.Image;
  private heroSprite!: Phaser.GameObjects.Image;
  private campfireLight!: Phaser.GameObjects.Light;
  private moonTintLight!: Phaser.GameObjects.Light;
  private embers: EmberParticle[] = [];
  private fireflies: FireflyParticle[] = [];
  private blinkingEyes: Array<{ sprite: Phaser.GameObjects.Image; phase: number }> = [];
  private fireGlow!: Phaser.GameObjects.Image;
  private elapsed = 0;
  private bloodTheme = false;

  constructor() {
    super('title');
  }

  init(): void {
    this.embers = [];
    this.fireflies = [];
    this.blinkingEyes = [];
    this.elapsed = 0;
    this.bloodTheme = false;
  }

  create(): void {
    const W = INTERNAL_WIDTH;
    const H = INTERNAL_HEIGHT;
    const cx = Math.round(W * 0.7);
    const cy = Math.round(H * 0.61);

    this.lights.enable();
    this.lights.setAmbientColor(0x1f2d40);

    // Calm lush forest turf + bespoke organic cobblestone hearth clearing
    const floor = this.add.tileSprite(W / 2, H / 2, W, H, 'tile_forest').setDepth(0);
    floor.setLighting(true);

    const clearing = this.add.image(cx, cy + 6, 'title_clearing').setDepth(2);
    clearing.setLighting(true);

    // Forest floor ferns & mossy rocks around the clearing rim
    const rng = createRng(4096);
    for (let i = 0; i < 42; i++) {
      const x = rng.int(12, W - 12);
      const y = rng.int(12, H - 12);
      if (Math.hypot((x - cx) * 0.85, y - cy) < 76) continue;
      const key = rng.chance(0.75) ? `prop_fern_${rng.int(0, 2)}` : `prop_rock_${rng.int(0, 1)}`;
      this.add.image(x, y, key).setDepth(10 + y).setLighting(true);
    }

    // Dense, towering overlapping woodland framing the campfire diorama!
    const treePositions: Array<{ x: number; y: number; key: string }> = [];
    for (let i = 0; i < 145; i++) {
      const ang = (i / 145) * Math.PI * 2 + rng.range(-0.07, 0.07);
      const distX = rng.range(108, 340);
      const distY = rng.range(78, 220);
      const tx = Math.round(cx + Math.cos(ang) * distX);
      const ty = Math.round(cy + Math.sin(ang) * distY);
      if (tx < -28 || tx > W + 28 || ty < -12 || ty > H + 48) continue;
      if (Math.hypot((tx - cx) * 0.82, ty - cy) < 92) continue;

      const roll = rng.next();
      const key =
        roll < 0.48
          ? `tree_pine_${rng.int(0, 4)}`
          : roll < 0.8
            ? `tree_oak_${rng.int(0, 3)}`
            : `tree_ancient_${rng.int(0, 3)}`;
      treePositions.push({ x: tx, y: ty, key });
    }
    for (const tp of treePositions) {
      const tree = this.add.image(tp.x, tp.y, tp.key).setOrigin(0.5, 0.88).setDepth(20 + tp.y);
      tree.setLighting(true);
      if (tp.key.startsWith('tree_ancient_')) {
        const idx = tp.key.slice(-1);
        this.add.image(tp.x, tp.y, `tree_ancient_glow_${idx}`).setOrigin(0.5, 0.88).setDepth(21 + tp.y);
      }
    }

    // Handcrafted Keep Lodge + woodpile + corner wooden lantern post + palisade & watchtower
    const keep = this.add.image(cx, cy - 28, 'keep_1').setOrigin(0.5, 0.72).setDepth(20 + cy - 28);
    keep.setLighting(true);

    this.add.image(cx - 46, cy - 12, 'prop_woodpile').setOrigin(0.5, 0.8).setDepth(20 + cy - 12).setLighting(true);

    const postL = this.add.image(cx - 64, cy + 36, 'prop_lantern_post').setOrigin(0.5, 0.88).setDepth(20 + cy + 36);
    postL.setLighting(true);
    this.add.image(cx - 64, cy + 36, 'prop_lantern_glow').setOrigin(0.5, 0.88).setDepth(21 + cy + 36);
    this.add
      .image(cx - 60, cy + 28, 'fx_glow')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScale(0.7)
      .setAlpha(0.32)
      .setDepth(495);

    const wallL = this.add.image(cx - 82, cy + 6, 'wall_v_1').setOrigin(0.5, 0.72).setDepth(20 + cy + 6);
    wallL.setLighting(true);
    const towerR = this.add.image(cx + 82, cy - 22, 'tower_1').setOrigin(0.5, 0.76).setDepth(20 + cy - 22);
    towerR.setLighting(true);
    const turret = this.add.image(cx + 82, cy - 42, 'turret_crossbow_10').setDepth(22 + cy - 22);
    turret.setLighting(true);

    // Watchman standing vigil by campfire with Flame Greataxe gleaming nearby
    this.heroSprite = this.add.image(cx - 28, cy + 18, 'player_0').setOrigin(0.5, 0.85).setDepth(20 + cy + 18);
    this.heroSprite.setLighting(true);

    const axe = this.add.image(cx - 44, cy + 17, 'weapon_flame_greataxe').setDepth(22 + cy + 18);
    axe.setRotation(-0.42);

    // Roaring campfire & silky stepped warm bloom halo
    this.fireGlow = this.add
      .image(cx, cy + 14, 'fx_glow')
      .setScale(2.5)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.52)
      .setDepth(500);
    this.fireSprite = this.add.image(cx, cy + 14, 'fire_0').setOrigin(0.5, 0.82).setDepth(22 + cy + 14);

    // Lurking glowing red zombie eyes in the dense outer woods
    const eyeSpots = [
      [cx - 172, cy - 76],
      [cx - 196, cy + 54],
      [cx + 150, cy - 88],
      [cx + 162, cy + 78],
      [cx - 122, cy + 114],
    ] as const;
    for (let i = 0; i < eyeSpots.length; i++) {
      const [ex, ey] = eyeSpots[i]!;
      const eyes = this.add.image(ex, ey, 'enemy_walker_glow_0').setDepth(450);
      this.blinkingEyes.push({ sprite: eyes, phase: i * 1.4 });
    }

    // Real-time Phaser 4 point lights
    this.campfireLight = this.lights.addLight(cx, cy + 10, 275, 0xffae4a, 2.25);
    this.moonTintLight = this.lights.addLight(cx - 150, cy - 110, 360, 0x4b74a8, 0.95);

    // Rising campfire embers
    for (let i = 0; i < 28; i++) {
      const sp = this.add
        .image(cx + rng.range(-18, 18), cy + rng.range(-30, 14), 'fx_px')
        .setTint(i % 3 === 0 ? 0xfff3c2 : i % 2 === 0 ? 0xfabd42 : 0xe87620)
        .setDepth(510);
      this.embers.push({
        sprite: sp,
        vx: rng.range(-9, 11),
        vy: rng.range(-28, -12),
        life: rng.range(0, 2.2),
        maxLife: rng.range(1.6, 2.8),
      });
    }

    // Drifting forest fireflies
    for (let i = 0; i < 16; i++) {
      const fx = rng.range(W * 0.36, W - 18);
      const fy = rng.range(24, H - 24);
      const sp = this.add
        .image(fx, fy, 'fx_px')
        .setTint(i % 3 === 0 ? 0xd4a6ff : 0xf7e38c)
        .setDepth(505);
      this.fireflies.push({
        sprite: sp,
        baseX: fx,
        baseY: fy,
        phase: rng.range(0, Math.PI * 2),
        speed: rng.range(0.9, 1.8),
      });
    }

    // Bridge hooks
    gameBridge.mode = 'title';
    gameBridge.paused = false;
    gameBridge.onStartRun = (config: RunConfig) => {
      soundEngine.unlock();
      this.scene.start('play', { config });
    };
    gameBridge.onTitleMoodChange = (difficulty: DifficultyId, curses: CurseId[]) => {
      this.bloodTheme = difficulty !== 'standard' || curses.length > 0;
      if (this.bloodTheme) {
        this.lights.setAmbientColor(difficulty === 'nightmare' ? 0x2b121b : 0x261724);
        this.moonTintLight.setColor(0xd92638).setIntensity(1.35);
      } else {
        this.lights.setAmbientColor(0x1f2d40);
        this.moonTintLight.setColor(0x4b74a8).setIntensity(0.95);
      }
    };

    soundEngine.setMood('title');
    gameBridge.onStateSnapshot?.(null, 'title', false);

    this.events.once('shutdown', () => {
      gameBridge.onTitleMoodChange = undefined;
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.elapsed += dt;

    const fireFrame = Math.floor(this.elapsed * 9) % 4;
    this.fireSprite.setTexture(`fire_${fireFrame}`);
    const flicker = 1 + Math.sin(this.elapsed * 11) * 0.05 + Math.sin(this.elapsed * 23) * 0.03;
    this.campfireLight.setIntensity((this.bloodTheme ? 2.45 : 2.25) * flicker);
    this.campfireLight.setRadius(270 * (0.98 + flicker * 0.02));
    this.fireGlow.setAlpha(0.45 + Math.sin(this.elapsed * 9) * 0.08);

    const heroFrame = Math.floor(this.elapsed * 2.2) % 2 === 0 ? 0 : 2;
    this.heroSprite.setTexture(`player_${heroFrame}`);

    for (const eye of this.blinkingEyes) {
      const wave = Math.sin(this.elapsed * 1.6 + eye.phase);
      eye.sprite.setAlpha(wave > -0.2 ? 0.85 : 0.08);
    }

    const cx = Math.round(INTERNAL_WIDTH * 0.7);
    const cy = Math.round(INTERNAL_HEIGHT * 0.61);
    for (const e of this.embers) {
      e.life += dt;
      if (e.life >= e.maxLife) {
        e.life = 0;
        e.sprite.setPosition(cx + (Math.random() - 0.5) * 20, cy + 8);
      } else {
        e.sprite.x += (e.vx + Math.sin(this.elapsed * 4 + e.maxLife) * 6) * dt;
        e.sprite.y += e.vy * dt;
      }
      e.sprite.setAlpha(Math.max(0, 1 - e.life / e.maxLife));
    }

    for (const ff of this.fireflies) {
      const t = this.elapsed * ff.speed + ff.phase;
      ff.sprite.setPosition(
        Math.round(ff.baseX + Math.sin(t) * 14),
        Math.round(ff.baseY + Math.cos(t * 0.8) * 10),
      );
      ff.sprite.setAlpha(0.2 + Math.max(0, Math.sin(t * 2.1)) * 0.75);
    }
  }
}
