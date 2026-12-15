import Phaser from 'phaser';
import {
  CardinalDir,
  CLEARING_RADIUS,
  DAY_DURATION_SEC,
  DIFFICULTY_MULTIPLIERS,
  Difficulty,
  DIR_LABELS,
  DIR_VECTORS,
  DUSK_WARN_SEC,
  MAX_DAYS,
  NIGHT_DURATION_SEC,
  PhaseType,
  PLAYABLE_RADIUS,
  PLAYER_MAGNET_RADIUS,
  STARTING_WOOD,
  WORLD_CENTER,
  WORLD_SIZE,
} from '../config/constants';
import { FIXED_PAD_LAYOUT } from '../config/defenses';
import { NIGHT_WAVES, pickDirectionsForDay, ZombieKind } from '../config/enemies';
import { rollRarityForTree, TREE_DEFS, TreeTier } from '../config/trees';
import { pickRandomWeaponByRarity, RARITY_META, WEAPONS, WeaponDef } from '../config/weapons';
import { soundManager } from '../audio/SoundManager';
import { buildAllTextures } from '../graphics/TextureFactory';
import { eventBus, GameEndSummary } from '../systems/EventBus';
import { saveRunResult } from '../systems/Storage';
import { DefensePad, PadActionInfo } from '../entities/DefensePad';
import { HealOrbDrop, WeaponDrop, WoodDrop } from '../entities/Drops';
import { LightingSystem, LightSource } from '../entities/LightingSystem';
import { PlayerEntity } from '../entities/Player';
import { AcidProjectile, ArrowProjectile } from '../entities/Projectiles';
import { TreeEntity } from '../entities/Tree';
import { ZombieEntity } from '../entities/Zombie';

export class GameScene extends Phaser.Scene {
  private difficulty: Difficulty = 'normal';
  private runState: 'title' | 'playing' | 'paused' | 'ended' = 'title';

  private player!: PlayerEntity;
  private lighting!: LightingSystem;
  private trees: TreeEntity[] = [];
  private pads: DefensePad[] = [];
  private basePad!: DefensePad;
  private zombies: ZombieEntity[] = [];
  private woodDrops: WoodDrop[] = [];
  private healDrops: HealOrbDrop[] = [];
  private weaponDrops: WeaponDrop[] = [];
  private arrows: ArrowProjectile[] = [];
  private acids: AcidProjectile[] = [];

  private vfxGraphics!: Phaser.GameObjects.Graphics;
  private eyeGraphics!: Phaser.GameObjects.Graphics;
  private radarGraphics!: Phaser.GameObjects.Graphics;
  private edgeGraphics!: Phaser.GameObjects.Graphics;

  // Input keys
  private keys!: {
    w: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
    space: Phaser.Input.Keyboard.Key;
    e: Phaser.Input.Keyboard.Key;
    q: Phaser.Input.Keyboard.Key;
    esc: Phaser.Input.Keyboard.Key;
    m: Phaser.Input.Keyboard.Key;
  };

  // Run economy & stats
  private wood = STARTING_WOOD;
  private totalWoodEarned = STARTING_WOOD;
  private kills = 0;
  private treesChopped = 0;
  private defensesBuiltCount = 0;
  private bestWeapon: WeaponDef = WEAPONS.rusty_hatchet;
  private pityTreesSinceDrop = 0;
  private runElapsedSec = 0;

  // Day/Night & Wave state
  private day = 1;
  private phase: PhaseType = 'day';
  private phaseTimerSec = DAY_DURATION_SEC;
  private phaseDurationSec = DAY_DURATION_SEC;
  private nightDirections: CardinalDir[] = ['E'];
  private waveSpawnTimerMs = 1500;
  private bossSpawned = false;
  private bossEntity: ZombieEntity | null = null;
  private bossSpawnDelaySec = 7;

  // UI sync throttle
  private hudEmitTimerMs = 0;
  private nearbySwapDrop: WeaponDrop | null = null;
  private dashBuffered = false;
  private bladeHitTimes = new WeakMap<object, number[]>();
  private lastChopSfxMs = 0;
  private lastHitSfxMs = 0;
  private lastLightningSfxMs = 0;
  private unsubs: Array<() => void> = [];

  constructor() {
    super({ key: 'GameScene' });
  }

  public create(): void {
    buildAllTextures(this);
    this.buildWorldTerrain();

    this.vfxGraphics = this.add.graphics().setDepth(42);
    this.eyeGraphics = this.add.graphics().setDepth(85);
    this.edgeGraphics = this.add.graphics().setScrollFactor(0).setDepth(90);
    this.radarGraphics = this.add.graphics().setScrollFactor(0).setDepth(91);

    this.lighting = new LightingSystem(this);

    this.cameras.main.setBounds(0, 0, WORLD_SIZE, WORLD_SIZE);
    this.cameras.main.centerOn(WORLD_CENTER, WORLD_CENTER);

    this.setupKeyboard();
    this.bindUiEvents();

    // Populate scenic forest + campfire immediately behind Title screen
    this.spawnForestAndPads();
    this.player = new PlayerEntity(this, WORLD_CENTER, WORLD_CENTER + 68);
    this.player.setVisible(false);
    this.lighting.setPhaseTarget('dusk', 0.45);
  }

  private setupKeyboard(): void {
    const kb = this.input.keyboard!;
    this.keys = {
      w: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      a: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      s: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      d: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      up: kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
      down: kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
      left: kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
      right: kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
      space: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
      e: kb.addKey(Phaser.Input.Keyboard.KeyCodes.E),
      q: kb.addKey(Phaser.Input.Keyboard.KeyCodes.Q),
      esc: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC),
      m: kb.addKey(Phaser.Input.Keyboard.KeyCodes.M),
    };

    kb.on('keydown-ESC', () => {
      if (this.runState === 'playing') {
        this.setPaused(true);
      } else if (this.runState === 'paused') {
        this.setPaused(false);
      }
    });

    kb.on('keydown-M', () => {
      eventBus.emit('ui:toggle-mute', undefined);
    });

    kb.on('keydown-E', () => {
      if (this.runState === 'playing') this.tryManualSwapWeapon();
    });

    kb.on('keydown-Q', () => {
      if (this.runState === 'playing') this.tryManualSalvageWeapon();
    });

    kb.on('keydown-SPACE', () => {
      if (this.runState === 'playing') this.dashBuffered = true;
    });
  }

  private bindUiEvents(): void {
    this.unsubs.push(
      eventBus.on('ui:start', ({ difficulty }) => {
        soundManager.unlock();
        this.startNewRun(difficulty);
      }),
      eventBus.on('ui:resume', () => this.setPaused(false)),
      eventBus.on('ui:toggle-pause', () => {
        if (this.runState === 'playing') this.setPaused(true);
        else if (this.runState === 'paused') this.setPaused(false);
      }),
      eventBus.on('ui:restart', () => {
        soundManager.unlock();
        this.startNewRun(this.difficulty);
      }),
      eventBus.on('ui:back-title', () => {
        this.returnToTitle();
      })
    );

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const u of this.unsubs) u();
      this.lighting.destroy();
    });
  }

  private buildWorldTerrain(): void {
    // 2x Retina grassy forest floor
    this.add
      .tileSprite(WORLD_CENTER, WORLD_CENTER, WORLD_SIZE, WORLD_SIZE, 'ground_grass')
      .setTileScale(0.5, 0.5)
      .setDepth(0);

    const g = this.add.graphics().setDepth(2);

    // Subtle biome ring shading (Inner pine -> Middle oak -> Outer golden ancient)
    g.fillStyle(0x1b2b1e, 0.28);
    g.fillCircle(WORLD_CENTER, WORLD_CENTER, PLAYABLE_RADIUS + 40);
    g.fillStyle(0x233825, 0.34);
    g.fillCircle(WORLD_CENTER, WORLD_CENTER, 940);
    g.fillStyle(0x2a432c, 0.24);
    g.fillCircle(WORLD_CENTER, WORLD_CENTER, 660);

    // Subtle golden ancient forest boundary stones
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const sx = WORLD_CENTER + Math.cos(a) * 946;
      const sy = WORLD_CENTER + Math.sin(a) * 946;
      g.fillStyle(0x524c45, 0.72);
      g.fillCircle(sx, sy, 5);
      g.fillStyle(0xeab308, 0.42);
      g.fillCircle(sx, sy, 2);
    }

    // Organic clearing earth border (layered slightly irregular mossy soil)
    g.fillStyle(0x3a3226, 0.85);
    g.fillCircle(WORLD_CENTER, WORLD_CENTER, CLEARING_RADIUS + 14);
    g.fillStyle(0x4b3e2e, 0.94);
    g.fillCircle(WORLD_CENTER, WORLD_CENTER, CLEARING_RADIUS);
    g.fillStyle(0x594936, 0.88);
    g.fillCircle(WORLD_CENTER, WORLD_CENTER, 252);

    // Four cardinal worn stone-edged footpaths out to the traps
    const drawFootpath = (x: number, y: number, w: number, h: number) => {
      g.fillStyle(0x534332, 0.92);
      g.fillRoundedRect(x, y, w, h, 24);
    };
    drawFootpath(WORLD_CENTER - 34, WORLD_CENTER - 398, 68, 796);
    drawFootpath(WORLD_CENTER - 398, WORLD_CENTER - 34, 796, 68);

    // Hand-laid cobblestone flagstones around central cabin plaza
    g.fillStyle(0x635544, 0.85);
    g.fillCircle(WORLD_CENTER, WORLD_CENTER, 134);
    for (let ring = 0; ring < 3; ring++) {
      const rr = 66 + ring * 28;
      const stones = 12 + ring * 6;
      for (let i = 0; i < stones; i++) {
        const a = (i / stones) * Math.PI * 2 + ring * 0.18;
        const sx = WORLD_CENTER + Math.cos(a) * rr;
        const sy = WORLD_CENTER + Math.sin(a) * rr;
        g.fillStyle(i % 2 === 0 ? 0x6f665a : 0x5c544b, 0.78);
        g.fillRoundedRect(sx - 9, sy - 6, 18, 12, 4);
        g.lineStyle(1, 0x261f18, 0.45);
        g.strokeRoundedRect(sx - 9, sy - 6, 18, 12, 4);
      }
    }

    // Scattered natural border flagstones & pebbles along clearing perimeter
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2 + (i % 3) * 0.04;
      const rr = CLEARING_RADIUS - 8 + ((i * 19) % 24);
      const sx = WORLD_CENTER + Math.cos(a) * rr;
      const sy = WORLD_CENTER + Math.sin(a) * rr;
      g.fillStyle(i % 3 === 0 ? 0x676057 : 0x3b3328, 0.68);
      g.fillEllipse(sx, sy, 10 + (i % 6), 7 + (i % 4));
    }

    // Paving stones dotted down the 4 cardinal paths
    const dirs = [
      [0, -1],
      [0, 1],
      [1, 0],
      [-1, 0],
    ];
    for (const [dx, dy] of dirs) {
      for (let dist = 148; dist <= 368; dist += 28) {
        const offset = ((dist / 28) % 2 === 0 ? 1 : -1) * 9;
        const px = WORLD_CENTER + dx * dist + (dy !== 0 ? offset : 0);
        const py = WORLD_CENTER + dy * dist + (dx !== 0 ? offset : 0);
        g.fillStyle(0x6b6155, 0.65);
        g.fillRoundedRect(px - 8, py - 6, 16, 12, 3);
      }
    }

    // Outer impassable dense double-ring forest wall (2x Retina scale)
    const borderTrees = 156;
    for (let i = 0; i < borderTrees; i++) {
      const a = (i / borderTrees) * Math.PI * 2 + (i % 2) * 0.015;
      const r = PLAYABLE_RADIUS + 38 + (i % 3) * 28;
      this.add
        .image(WORLD_CENTER + Math.cos(a) * r, WORLD_CENTER + Math.sin(a) * r, i % 3 === 0 ? 'tree_oak' : 'tree_pine')
        .setOrigin(0.5, 0.85)
        .setDepth(16 + (WORLD_CENTER + Math.sin(a) * r) * 0.001)
        .setScale(0.68 + (i % 2) * 0.08)
        .setTint(i % 2 === 0 ? 0x162419 : 0x1c2f20);
    }
  }

  private clearEntities(): void {
    for (const t of this.trees) t.destroy();
    for (const p of this.pads) p.destroy();
    for (const z of this.zombies) z.destroyImmediate();
    for (const w of this.woodDrops) w.destroy();
    for (const h of this.healDrops) h.destroy();
    for (const d of this.weaponDrops) d.destroy();
    for (const a of this.arrows) a.destroy();
    for (const ac of this.acids) ac.destroy();
    this.trees = [];
    this.pads = [];
    this.zombies = [];
    this.woodDrops = [];
    this.healDrops = [];
    this.weaponDrops = [];
    this.arrows = [];
    this.acids = [];
    this.bossEntity = null;
    this.nearbySwapDrop = null;
    eventBus.emit('hud:swap-prompt', null);
  }

  private spawnForestAndPads(): void {
    this.clearEntities();

    // Fixed Defense Pads (13 symmetric positions)
    for (const placement of FIXED_PAD_LAYOUT) {
      const pad = new DefensePad(this, placement);
      this.pads.push(pad);
      if (placement.type === 'base') {
        this.basePad = pad;
      }
    }

    // Ringed Forest Trees (Pine -> Oak -> Glowing Ancient)
    const placed: Array<{ x: number; y: number; r: number }> = [];
    const tiers: TreeTier[] = ['pine', 'oak', 'ancient'];

    for (const tier of tiers) {
      const def = TREE_DEFS[tier];
      let spawned = 0;
      let attempts = 0;
      while (spawned < def.count && attempts < def.count * 32) {
        attempts++;
        const angle = Math.random() * Math.PI * 2;
        const r = Phaser.Math.FloatBetween(def.ringMin, def.ringMax);
        const x = WORLD_CENTER + Math.cos(angle) * r;
        const y = WORLD_CENTER + Math.sin(angle) * r;

        // Leave clean narrow avenues along N/S/E/W right near clearing entrance so walls/traps aren't cluttered
        const nearRoad =
          (Math.abs(x - WORLD_CENTER) < 52 || Math.abs(y - WORLD_CENTER) < 52) && r < 455;
        if (nearRoad) continue;

        const minSpace = def.radius * 1.55;
        let overlaps = false;
        for (let i = 0; i < placed.length; i++) {
          const o = placed[i];
          if (Math.hypot(x - o.x, y - o.y) < minSpace + o.r * 0.58) {
            overlaps = true;
            break;
          }
        }
        if (overlaps) continue;

        placed.push({ x, y, r: def.radius });
        this.trees.push(new TreeEntity(this, tier, x, y));
        spawned++;
      }
    }
  }

  private startNewRun(difficulty: Difficulty): void {
    this.difficulty = difficulty;
    this.runState = 'playing';

    this.wood = STARTING_WOOD;
    this.totalWoodEarned = STARTING_WOOD;
    this.kills = 0;
    this.treesChopped = 0;
    this.defensesBuiltCount = 0;
    this.bestWeapon = WEAPONS.rusty_hatchet;
    this.pityTreesSinceDrop = 0;
    this.runElapsedSec = 0;
    this.bladeHitTimes = new WeakMap();

    this.day = 1;
    this.phase = 'day';
    this.phaseDurationSec = DAY_DURATION_SEC;
    this.phaseTimerSec = DAY_DURATION_SEC;
    this.nightDirections = pickDirectionsForDay(1);
    this.bossSpawned = false;
    this.bossEntity = null;

    this.spawnForestAndPads();
    if (this.player) this.player.destroy();
    this.player = new PlayerEntity(this, WORLD_CENTER, WORLD_CENTER + 72);
    this.cameras.main.startFollow(this.player.container, true, 0.12, 0.12);

    this.lighting.setPhaseTarget('day', 0);
    soundManager.setPhaseAmbience('day');
    eventBus.emit('game:paused', false);
    this.emitHudSnapshot();

    const dirText = this.nightDirections.map((d) => DIR_LABELS[d]).join(' / ');
    eventBus.emit('hud:toast', {
      text: `第 1 天开始 · 今晚尸潮主攻方向：${dirText}`,
      durationMs: 3600,
    });
  }

  private setPaused(paused: boolean): void {
    if (this.runState !== 'playing' && this.runState !== 'paused') return;
    this.runState = paused ? 'paused' : 'playing';
    eventBus.emit('game:paused', paused);
  }

  private returnToTitle(): void {
    this.runState = 'title';
    this.cameras.main.stopFollow();
    this.cameras.main.pan(WORLD_CENTER, WORLD_CENTER, 500, 'Quad.easeOut');
    this.spawnForestAndPads();
    if (this.player) this.player.setVisible(false);
    this.lighting.setPhaseTarget('dusk', 0.45);
    eventBus.emit('game:paused', false);
    eventBus.emit('hud:swap-prompt', null);
  }

  public update(time: number, delta: number): void {
    const dtMs = Math.min(delta, 50);
    const timeSec = time / 1000;

    if (this.runState === 'title') {
      this.updateTitleBackground(dtMs, timeSec);
      return;
    }

    if (this.runState !== 'playing') {
      return;
    }

    this.runElapsedSec += dtMs / 1000;

    // 1. Day/Night Clock & Wave Progression
    this.updateDayNightAndWaves(dtMs);

    // 2. Player Movement & Dash
    this.updatePlayerControls(dtMs);

    // 3. Auto-Swing Weapon (Zombies first, Trees second)
    this.updateAutoCombatAndChopping();

    // 4. Fixed Defense Pads (0.8s stand-to-fill, Tower shooting, Trap pulses)
    this.updateDefensePads(dtMs, timeSec);

    // 5. Zombies & Projectiles
    this.updateZombiesAndProjectiles(dtMs);

    // 6. Pickups (Wood magnet, Heal orbs, Smart Weapon drops)
    this.updateDrops(dtMs);

    // 7. Ambient tree sway
    for (let i = 0; i < this.trees.length; i++) {
      this.trees[i].update(timeSec);
    }

    // 8. Dynamic Night Lighting + Glowing Eyes + Edge Indicators + Minimap Radar
    this.updateLightingAndOverlays(dtMs, timeSec);

    // 9. Throttled HUD snapshot push (~15Hz)
    this.hudEmitTimerMs -= dtMs;
    if (this.hudEmitTimerMs <= 0) {
      this.hudEmitTimerMs = 66;
      this.emitHudSnapshot();
    }
  }

  private updateTitleBackground(dtMs: number, timeSec: number): void {
    for (let i = 0; i < this.trees.length; i++) {
      this.trees[i].update(timeSec);
    }
    this.lighting.update(dtMs, timeSec, [
      { x: WORLD_CENTER, y: WORLD_CENTER, radius: 320, flicker: true, warmGlow: true },
    ]);
    this.radarGraphics.clear();
    this.edgeGraphics.clear();
    this.eyeGraphics.clear();
  }

  private updateDayNightAndWaves(dtMs: number): void {
    const dt = dtMs / 1000;

    if (this.phase === 'day' || this.phase === 'dusk') {
      this.phaseTimerSec = Math.max(0, this.phaseTimerSec - dt);
      if (this.phase === 'day' && this.phaseTimerSec <= DUSK_WARN_SEC) {
        this.phase = 'dusk';
        soundManager.duskWarning();
        soundManager.setPhaseAmbience('dusk');
        const dirText = this.nightDirections.map((d) => DIR_LABELS[d]).join(' / ');
        eventBus.emit('hud:toast', {
          text: `黄昏临夜 · 还有 ${DUSK_WARN_SEC} 秒入夜 · 防守：${dirText}`,
          durationMs: 3200,
        });
      }

      if (this.phase === 'dusk') {
        const duskProg = 1 - this.phaseTimerSec / DUSK_WARN_SEC;
        this.lighting.setPhaseTarget('dusk', duskProg);
      } else {
        this.lighting.setPhaseTarget('day', 0);
      }

      if (this.phaseTimerSec <= 0) {
        this.beginNight();
      }
    } else if (this.phase === 'night') {
      this.phaseTimerSec = Math.max(0, this.phaseTimerSec - dt);
      this.lighting.setPhaseTarget('night', 1);

      // Day 5 Boss arrival
      if (this.day === MAX_DAYS && !this.bossSpawned) {
        this.bossSpawnDelaySec -= dt;
        if (this.bossSpawnDelaySec <= 0) {
          this.spawnFinalBoss();
        }
      }

      // Regular horde spawning
      this.waveSpawnTimerMs -= dtMs;
      if (this.waveSpawnTimerMs <= 0) {
        this.spawnNightPack();
        const cfg = NIGHT_WAVES[this.day];
        const diff = DIFFICULTY_MULTIPLIERS[this.difficulty];
        this.waveSpawnTimerMs = (cfg.spawnIntervalMs / diff.spawnRate) * Phaser.Math.FloatBetween(0.85, 1.15);
      }

      if (this.phaseTimerSec <= 0) {
        if (this.day === MAX_DAYS && this.bossEntity && this.bossEntity.alive) {
          // Enter Night 5 Overtime: "决死黎明"!
          this.phase = 'overtime';
          soundManager.bossRoar();
          soundManager.setPhaseAmbience('overtime');
          this.lighting.setPhaseTarget('overtime', 1);
          eventBus.emit('hud:toast', {
            text: '决死黎明 · 停止刷怪，斩杀腐朽尸王迎来日出',
            durationMs: 4200,
          });
        } else if (this.day === MAX_DAYS) {
          this.finishRun(true);
        } else {
          this.beginNextDay();
        }
      }
    } else if (this.phase === 'overtime') {
      this.lighting.setPhaseTarget('overtime', 1);
      if (!this.bossEntity || !this.bossEntity.alive) {
        this.finishRun(true);
      }
    }
  }

  private beginNight(): void {
    this.phase = 'night';
    this.phaseDurationSec = NIGHT_DURATION_SEC;
    this.phaseTimerSec = NIGHT_DURATION_SEC;
    this.waveSpawnTimerMs = 800;
    this.bossSpawnDelaySec = 6.5;

    soundManager.nightHorn();
    soundManager.setPhaseAmbience('night');
    this.lighting.setPhaseTarget('night', 0);

    const cfg = NIGHT_WAVES[this.day];
    eventBus.emit('hud:toast', {
      text: `第 ${this.day} 晚降临 · ${cfg.subtitle}`,
      durationMs: 3600,
    });
  }

  private beginNextDay(): void {
    this.day += 1;
    this.phase = 'day';
    this.phaseDurationSec = DAY_DURATION_SEC;
    this.phaseTimerSec = DAY_DURATION_SEC;
    this.nightDirections = pickDirectionsForDay(this.day);

    this.lighting.triggerSunriseFlash();
    this.lighting.setPhaseTarget('day', 0);
    soundManager.dawnSunrise();
    soundManager.setPhaseAmbience('day');

    // Sunrise burns all remaining zombies!
    for (let i = 0; i < this.zombies.length; i++) {
      if (this.zombies[i].alive) {
        this.zombies[i].burnInSunlight();
      }
    }

    // Regrow forest trees!
    for (let i = 0; i < this.trees.length; i++) {
      this.trees[i].regrow(this);
    }

    const dirText = this.nightDirections.map((d) => DIR_LABELS[d]).join(' / ');
    eventBus.emit('hud:toast', {
      text: `第 ${this.day} 天破晓 · 森林已再生 · 今晚来袭：${dirText}`,
      durationMs: 4000,
    });
  }

  private spawnNightPack(): void {
    const cfg = NIGHT_WAVES[this.day];
    const diff = DIFFICULTY_MULTIPLIERS[this.difficulty];
    const dir = this.nightDirections[Math.floor(Math.random() * this.nightDirections.length)];
    const dirVec = DIR_VECTORS[dir];

    const count = Phaser.Math.Between(cfg.packSize[0], cfg.packSize[1]);
    const dayScaleHp = 1 + (this.day - 1) * 0.14;
    const dayScaleDmg = 1 + (this.day - 1) * 0.1;

    for (let i = 0; i < count; i++) {
      const kind = this.rollZombieKind(cfg.weights);
      const spreadAngle = dirVec.angle + Phaser.Math.FloatBetween(-0.42, 0.42);
      const spawnDist = PLAYABLE_RADIUS - 35 + Phaser.Math.FloatBetween(-40, 20);
      const sx = WORLD_CENTER + Math.cos(spreadAngle) * spawnDist;
      const sy = WORLD_CENTER + Math.sin(spreadAngle) * spawnDist;

      this.createZombie(kind, sx, sy, dayScaleHp * diff.enemyHp, dayScaleDmg * diff.enemyDamage, diff.enemySpeed);
    }
  }

  private spawnFinalBoss(): void {
    this.bossSpawned = true;
    const diff = DIFFICULTY_MULTIPLIERS[this.difficulty];
    const dir = this.nightDirections[Math.floor(Math.random() * this.nightDirections.length)];
    const a = DIR_VECTORS[dir].angle;
    const sx = WORLD_CENTER + Math.cos(a) * (PLAYABLE_RADIUS - 70);
    const sy = WORLD_CENTER + Math.sin(a) * (PLAYABLE_RADIUS - 70);

    this.bossEntity = this.createZombie(
      'boss',
      sx,
      sy,
      diff.enemyHp,
      diff.enemyDamage,
      diff.enemySpeed,
      diff.bossHp
    );

    soundManager.bossRoar();
    this.cameras.main.shake(420, 0.012);
    eventBus.emit('hud:toast', {
      text: `终局领主【腐朽尸王】从${DIR_LABELS[dir]}逼近`,
      durationMs: 4200,
    });
  }

  private createZombie(
    kind: ZombieKind,
    x: number,
    y: number,
    hpMult: number,
    dmgMult: number,
    speedMult: number,
    bossHpOverride?: number
  ): ZombieEntity {
    const z = new ZombieEntity(
      this,
      kind,
      x,
      y,
      hpMult,
      dmgMult,
      speedMult,
      (dx, dy, dmg, color) => this.spawnFloatingText(dx, dy, `-${dmg}`, color, kind === 'boss' ? 15 : 13),
      (dead, fromSunlight) => this.handleZombieDied(dead, fromSunlight),
      bossHpOverride
    );
    this.zombies.push(z);
    return z;
  }

  private rollZombieKind(weights: Partial<Record<ZombieKind, number>>): ZombieKind {
    let total = 0;
    for (const v of Object.values(weights)) total += v ?? 0;
    let r = Math.random() * total;
    for (const [k, v] of Object.entries(weights)) {
      r -= v ?? 0;
      if (r <= 0) return k as ZombieKind;
    }
    return 'walker';
  }

  private handleZombieDied(z: ZombieEntity, fromSunlight: boolean): void {
    if (!fromSunlight) {
      this.kills += 1;
      // Burst dark-green / ember particles
      this.burstParticles(z.x, z.y, z.def.isBoss ? 22 : 7, z.def.isBoss ? 0xef4444 : 0x65a30d);

      if (Math.random() < z.def.healDropChance) {
        this.healDrops.push(new HealOrbDrop(this, z.x, z.y, z.def.isBoss ? 80 : 32));
      }

      if (z.def.isBoss) {
        this.cameras.main.shake(500, 0.015);
        this.lighting.triggerSunriseFlash();
        // Slaying the Boss on Night 5 immediately wins the game!
        this.time.delayedCall(650, () => {
          if (this.runState === 'playing') {
            this.finishRun(true);
          }
        });
      }
    } else {
      this.burstParticles(z.x, z.y, 6, 0xfbbf24);
    }
  }

  private updatePlayerControls(dtMs: number): void {
    let mx = 0;
    let my = 0;
    if (this.keys.a.isDown || this.keys.left.isDown) mx -= 1;
    if (this.keys.d.isDown || this.keys.right.isDown) mx += 1;
    if (this.keys.w.isDown || this.keys.up.isDown) my -= 1;
    if (this.keys.s.isDown || this.keys.down.isDown) my += 1;

    if (this.dashBuffered || Phaser.Input.Keyboard.JustDown(this.keys.space)) {
      this.dashBuffered = false;
      this.player.tryDash(mx, my);
    }

    const baseRegen = this.basePad.getStats().regenPerSec ?? 5;
    const colliders = this.trees.map((t) => ({ x: t.x, y: t.y, r: t.def.radius, alive: t.alive }));
    this.player.update(dtMs, mx, my, baseRegen, colliders);
  }

  private updateAutoCombatAndChopping(): void {
    if (!this.player.alive) return;

    const w = this.player.weapon;
    const blades = this.player.getOrbitingBlades();
    const now = this.time.now;
    const revMs = ((Math.PI * 2) / Math.max(0.5, w.orbitSpeedRad)) * 1000;
    const bladeHitCdMs = Math.max(170, revMs * 0.45);
    const chopDmg = w.special === 'lumber_bonus' ? Math.round(w.chopPower * 1.25) : w.chopPower;

    for (let bi = 0; bi < blades.length; bi++) {
      const b = blades[bi];

      // 1. Check collisions between this spinning blade and Zombies
      for (let zi = 0; zi < this.zombies.length; zi++) {
        const z = this.zombies[zi];
        if (!z.alive) continue;
        const reach = w.hitRadius + z.def.radius;
        const dx = z.x - b.x;
        const dy = z.y - 8 - b.y;
        if (dx * dx + dy * dy > reach * reach) continue;

        if (!this.canBladeHitTarget(z, b.index, now, bladeHitCdMs)) continue;

        this.player.triggerBladeImpact(b.index);
        this.burstParticles(b.x, b.y, w.rarity >= 4 ? 5 : 3, w.slashColor);

        if (now - this.lastHitSfxMs > 75) {
          this.lastHitSfxMs = now;
          soundManager.hitZombie();
        }

        if (w.rarity >= 4 && now - this.lastHitSfxMs <= 20) {
          this.cameras.main.shake(55, w.rarity === 5 ? 0.0035 : 0.0022);
        }

        const pushAngle = Math.atan2(z.y - this.player.y, z.x - this.player.x);
        const ignite = w.special === 'flame_burn' || w.special === 'solar_cataclysm';
        const frost = w.special === 'frost_slow';

        z.takeDamage(w.damage, {
          knockbackX: Math.cos(pushAngle) * w.knockback,
          knockbackY: Math.sin(pushAngle) * w.knockback,
          ignite,
          slowSec: frost ? 2.5 : 0,
          slowFactor: frost ? 0.58 : 1,
          isCrit: w.rarity >= 4,
        });

        if (w.special === 'vampire_saw') {
          this.player.heal(4);
        }

        if (w.special === 'flame_burn' || w.special === 'solar_cataclysm') {
          this.burstParticles(z.x, z.y - 10, 4, 0xf97316);
        }

        if (w.special === 'chain_lightning' || w.special === 'solar_cataclysm') {
          if (now - this.lastLightningSfxMs > 180) {
            this.lastLightningSfxMs = now;
            this.triggerChainLightning(
              z,
              Math.round(w.damage * 0.65),
              w.special === 'solar_cataclysm' ? 0xfbbf24 : 0xc084fc
            );
          }
        }
      }

      // 2. Check collisions between this spinning blade and Trees
      for (let ti = 0; ti < this.trees.length; ti++) {
        const t = this.trees[ti];
        if (!t.alive) continue;
        const reach = w.hitRadius + t.def.radius;
        const dx = t.x - b.x;
        const dy = t.y - 8 - b.y;
        if (dx * dx + dy * dy > reach * reach) continue;

        if (!this.canBladeHitTarget(t, b.index, now, bladeHitCdMs)) continue;

        this.player.triggerBladeImpact(b.index);
        this.burstChips(b.x, b.y, 4);

        if (now - this.lastChopSfxMs > 85) {
          this.lastChopSfxMs = now;
          soundManager.chop();
        }

        const felled = t.takeHit(this, chopDmg);
        if (felled) {
          this.handleTreeFelled(t);
        }
      }
    }
  }

  private canBladeHitTarget(target: object, bladeIndex: number, now: number, cooldownMs: number): boolean {
    let arr = this.bladeHitTimes.get(target);
    if (!arr) {
      arr = [];
      this.bladeHitTimes.set(target, arr);
    }
    const last = arr[bladeIndex] ?? -99999;
    if (now - last < cooldownMs) return false;
    arr[bladeIndex] = now;
    return true;
  }

  private triggerChainLightning(origin: ZombieEntity, boltDamage: number, color: number): void {
    const visited = new Set<ZombieEntity>([origin]);
    let curX = origin.x;
    let curY = origin.y;
    const points: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];

    for (let bounce = 0; bounce < 3; bounce++) {
      let next: ZombieEntity | null = null;
      let bestDist = 235;
      for (let i = 0; i < this.zombies.length; i++) {
        const z = this.zombies[i];
        if (!z.alive || visited.has(z)) continue;
        const d = Math.hypot(z.x - curX, z.y - curY);
        if (d < bestDist) {
          bestDist = d;
          next = z;
        }
      }
      if (!next) break;
      visited.add(next);
      points.push({ x1: curX, y1: curY, x2: next.x, y2: next.y });
      next.takeDamage(boltDamage, { isCrit: true });
      curX = next.x;
      curY = next.y;
    }

    if (points.length === 0) return;
    soundManager.lightning();

    const boltG = this.add.graphics().setDepth(48);
    boltG.lineStyle(3.5, color, 0.95);
    for (const seg of points) {
      const midX = (seg.x1 + seg.x2) / 2 + (Math.random() - 0.5) * 26;
      const midY = (seg.y1 + seg.y2) / 2 + (Math.random() - 0.5) * 26;
      boltG.beginPath();
      boltG.moveTo(seg.x1, seg.y1);
      boltG.lineTo(midX, midY);
      boltG.lineTo(seg.x2, seg.y2);
      boltG.strokePath();
    }
    this.tweens.add({
      targets: boltG,
      alpha: 0,
      duration: 200,
      onComplete: () => boltG.destroy(),
    });
  }

  private handleTreeFelled(tree: TreeEntity): void {
    this.treesChopped += 1;
    soundManager.treeFall();
    this.burstChips(tree.x, tree.y, 10);

    // Spawn burst of collectible wood logs
    const totalWood = Phaser.Math.Between(tree.def.woodMin, tree.def.woodMax);
    const chunks = Math.min(7, Math.max(3, Math.ceil(totalWood / 3)));
    let remaining = totalWood;
    for (let i = 0; i < chunks; i++) {
      const amt = i === chunks - 1 ? remaining : Math.max(1, Math.floor(totalWood / chunks));
      remaining -= amt;
      if (amt > 0) {
        this.woodDrops.push(new WoodDrop(this, tree.x, tree.y, amt));
      }
    }

    // Roll weapon drop with smart pity ramp so 5-day sessions always feel thrilling!
    this.pityTreesSinceDrop += 1;
    const pityBonus = Math.max(0, (this.pityTreesSinceDrop - 2) * 0.16);
    const dropChance = Math.min(1, tree.def.baseDropChance + pityBonus);

    if (Math.random() < dropChance) {
      this.pityTreesSinceDrop = 0;
      let rarity = rollRarityForTree(tree.def.tier, this.day);
      // Slight nudge if player is still holding a low weapon on later days
      if (this.day >= 2 && this.player.weapon.rarity === 1 && rarity < 2) rarity = 2;
      if (this.day >= 4 && this.player.weapon.rarity <= 2 && rarity < 3) rarity = 3;

      const droppedWeapon = pickRandomWeaponByRarity(rarity, this.player.weapon.id);
      this.weaponDrops.push(new WeaponDrop(this, tree.x, tree.y, droppedWeapon));
      soundManager.weaponDrop(droppedWeapon.rarity);

      const meta = RARITY_META[droppedWeapon.rarity];
      this.spawnFloatingText(tree.x, tree.y - 26, `爆出 ${meta.label} 武器`, meta.colorHex, 14);
    }
  }

  private updateDefensePads(dtMs: number, timeSec: number): void {
    const towerBoost = this.basePad.getStats().towerBoost ?? 1;

    for (let i = 0; i < this.pads.length; i++) {
      const pad = this.pads[i];
      pad.updateInteraction(
        dtMs,
        timeSec,
        this.player.x,
        this.player.y,
        this.player.alive,
        this.wood,
        (completedPad, action) => this.handlePadActionCompleted(completedPad, action)
      );

      pad.updateCombat(dtMs, towerBoost, this.zombies, (fx, fy, tx, ty, dmg, lv) => {
        this.arrows.push(new ArrowProjectile(this, fx, fy, tx, ty, dmg, lv));
      });
    }
  }

  private handlePadActionCompleted(pad: DefensePad, action: PadActionInfo): void {
    this.wood = Math.max(0, this.wood - action.cost);
    this.burstParticles(pad.x, pad.y, 14, 0xfbbf24);

    if (action.kind === 'build') {
      this.defensesBuiltCount += 1;
      this.spawnFloatingText(pad.x, pad.y - 34, `激活 ${pad.getStats().name}！`, '#fef08a', 15);
    } else if (action.kind === 'upgrade') {
      this.defensesBuiltCount += 1;
      this.spawnFloatingText(pad.x, pad.y - 34, `升级 ${pad.getStats().name} Lv.${pad.level}！`, '#fde047', 15);
    } else if (action.kind === 'rebuild') {
      this.spawnFloatingText(pad.x, pad.y - 34, `废墟复原 Lv.${pad.level}！`, '#fdba74', 15);
    } else if (action.kind === 'repair') {
      this.spawnFloatingText(pad.x, pad.y - 34, `${pad.placement.label} 已修缮！`, '#86efac', 14);
    }
  }

  private updateZombiesAndProjectiles(dtMs: number): void {
    const allowBossSummon = this.phase === 'night';

    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      if (!z.alive) {
        this.zombies.splice(i, 1);
        continue;
      }

      z.update(
        dtMs,
        this.player,
        this.pads,
        this.zombies,
        allowBossSummon,
        (fx, fy, tx, ty, dmg) => {
          this.acids.push(new AcidProjectile(this, fx, fy, tx, ty, dmg));
        },
        (sx, sy, radius, dmg) => this.handleBossSlam(sx, sy, radius, dmg),
        (sx, sy) => this.handleBossSummon(sx, sy),
        (destroyedPad) => this.handlePadDestroyed(destroyedPad),
        () => this.handlePlayerDown()
      );
    }

    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      a.update(dtMs, this.zombies);
      if (!a.alive) this.arrows.splice(i, 1);
    }

    for (let i = this.acids.length - 1; i >= 0; i--) {
      const ac = this.acids[i];
      ac.update(
        dtMs,
        this.player,
        this.pads,
        (destroyedPad) => this.handlePadDestroyed(destroyedPad),
        () => this.handlePlayerDown()
      );
      if (!ac.alive) this.acids.splice(i, 1);
    }
  }

  private handleBossSlam(x: number, y: number, radius: number, dmg: number): void {
    this.cameras.main.shake(260, 0.01);
    soundManager.treeFall();
    this.burstParticles(x, y, 18, 0xef4444);

    if (this.player.alive && Math.hypot(this.player.x - x, this.player.y - y) <= radius) {
      this.player.takeDamage(Math.round(dmg * 0.7), () => this.handlePlayerDown());
    }
    for (const p of this.pads) {
      if (!p.isActiveTargetableStructure()) continue;
      if (Math.hypot(p.x - x, p.y - y) <= radius + 36) {
        p.takeDamage(dmg, (dp) => this.handlePadDestroyed(dp));
      }
    }
  }

  private handleBossSummon(x: number, y: number): void {
    const diff = DIFFICULTY_MULTIPLIERS[this.difficulty];
    for (let i = 0; i < 2; i++) {
      const a = Math.random() * Math.PI * 2;
      this.createZombie(
        'runner',
        x + Math.cos(a) * 54,
        y + Math.sin(a) * 54,
        1.25 * diff.enemyHp,
        1.15 * diff.enemyDamage,
        diff.enemySpeed
      );
    }
    this.spawnFloatingText(x, y - 52, '尸王召唤了疾跑丧尸！', '#fca5a5', 14);
  }

  private handlePadDestroyed(pad: DefensePad): void {
    this.cameras.main.shake(220, 0.008);
    this.burstParticles(pad.x, pad.y, 16, 0xf97316);

    if (pad.type === 'base') {
      this.finishRun(false);
      return;
    }

    eventBus.emit('hud:toast', {
      text: `${pad.placement.label} 被摧毁 · 踩上废墟可半价复原 Lv.${pad.level}`,
      durationMs: 3200,
    });
  }

  private handlePlayerDown(): void {
    this.cameras.main.shake(260, 0.01);
    eventBus.emit('hud:toast', {
      text: '守夜人被击倒 · 5 秒后在中心营地复活',
      durationMs: 3000,
    });
  }

  private updateDrops(dtMs: number): void {
    // Wood magnet
    for (let i = this.woodDrops.length - 1; i >= 0; i--) {
      const w = this.woodDrops[i];
      const collected = w.update(dtMs, this.player.x, this.player.y, this.player.alive, PLAYER_MAGNET_RADIUS);
      if (collected) {
        this.wood += w.amount;
        this.totalWoodEarned += w.amount;
        soundManager.woodPickup();
        this.woodDrops.splice(i, 1);
      }
    }

    // Heal orbs
    for (let i = this.healDrops.length - 1; i >= 0; i--) {
      const h = this.healDrops[i];
      const collected = h.update(
        dtMs,
        this.player.x,
        this.player.y,
        this.player.alive,
        this.player.hp < this.player.maxHp * 0.92
      );
      if (collected) {
        this.player.heal(h.healAmount);
        soundManager.padActivate();
        this.spawnFloatingText(this.player.x, this.player.y - 26, `+${h.healAmount} 生命`, '#4ade80', 14);
        this.healDrops.splice(i, 1);
      } else if (h.collected) {
        this.healDrops.splice(i, 1);
      }
    }

    // Smart Weapon Drops
    let closestSwap: WeaponDrop | null = null;
    let closestSwapDist = 76;

    for (let i = this.weaponDrops.length - 1; i >= 0; i--) {
      const drop = this.weaponDrops[i];
      drop.update(dtMs);

      if (!this.player.alive || drop.ageMs < 460) continue;
      const dist = Math.hypot(drop.x - this.player.x, drop.y - this.player.y);

      const cur = this.player.weapon;
      const cand = drop.weapon;

      if (dist < 42) {
        if (cand.rarity > cur.rarity) {
          // Auto-equip higher tier seamlessly!
          this.equipNewWeapon(cand);
          drop.destroy();
          this.weaponDrops.splice(i, 1);
          continue;
        } else if (cand.rarity < cur.rarity || cand.id === cur.id) {
          // Auto-salvage lower or duplicate weapon into wood!
          const bonus = RARITY_META[cand.rarity].salvageWood;
          this.wood += bonus;
          this.totalWoodEarned += bonus;
          soundManager.woodPickup();
          this.spawnFloatingText(drop.x, drop.y - 16, `+${bonus}木 (自动分解)`, '#fde047', 13);
          drop.destroy();
          this.weaponDrops.splice(i, 1);
          continue;
        }
      }

      // Same rarity, different special weapon -> show E/Q swap card when close!
      if (cand.rarity === cur.rarity && cand.id !== cur.id && dist < closestSwapDist) {
        closestSwapDist = dist;
        closestSwap = drop;
      }
    }

    if (closestSwap !== this.nearbySwapDrop) {
      this.nearbySwapDrop = closestSwap;
      if (closestSwap) {
        eventBus.emit('hud:swap-prompt', {
          current: this.player.weapon,
          candidate: closestSwap.weapon,
          salvageWood: RARITY_META[closestSwap.weapon.rarity].salvageWood,
        });
      } else {
        eventBus.emit('hud:swap-prompt', null);
      }
    }
  }

  private equipNewWeapon(weapon: WeaponDef): void {
    this.player.equipWeapon(weapon);
    if (weapon.rarity >= this.bestWeapon.rarity) {
      this.bestWeapon = weapon;
    }
    soundManager.weaponEquip(weapon.rarity);
    const meta = RARITY_META[weapon.rarity];
    this.burstParticles(this.player.x, this.player.y, 16, meta.colorNum);
    eventBus.emit('hud:toast', {
      text: `装备【${meta.label}】${weapon.name}`,
      durationMs: 2800,
    });
  }

  private tryManualSwapWeapon(): void {
    if (!this.nearbySwapDrop || this.nearbySwapDrop.consumed) return;
    const drop = this.nearbySwapDrop;
    const oldWeapon = this.player.weapon;
    const dropX = drop.x;
    const dropY = drop.y;

    this.equipNewWeapon(drop.weapon);
    drop.destroy();
    const idx = this.weaponDrops.indexOf(drop);
    if (idx >= 0) this.weaponDrops.splice(idx, 1);

    // Leave old weapon on ground with fresh settle timer so player can switch back if desired
    this.weaponDrops.push(new WeaponDrop(this, dropX, dropY, oldWeapon));
    this.nearbySwapDrop = null;
    eventBus.emit('hud:swap-prompt', null);
  }

  private tryManualSalvageWeapon(): void {
    if (!this.nearbySwapDrop || this.nearbySwapDrop.consumed) return;
    const drop = this.nearbySwapDrop;
    const bonus = RARITY_META[drop.weapon.rarity].salvageWood;
    this.wood += bonus;
    this.totalWoodEarned += bonus;
    soundManager.woodPickup();
    this.spawnFloatingText(drop.x, drop.y - 16, `+${bonus}木 (分解装备)`, '#fde047', 14);
    drop.destroy();
    const idx = this.weaponDrops.indexOf(drop);
    if (idx >= 0) this.weaponDrops.splice(idx, 1);
    this.nearbySwapDrop = null;
    eventBus.emit('hud:swap-prompt', null);
  }

  private updateLightingAndOverlays(dtMs: number, timeSec: number): void {
    // Gather dynamic light sources
    const lights: LightSource[] = [];

    // Player lantern
    if (this.player.alive) {
      lights.push({ x: this.player.x, y: this.player.y, radius: 195, flicker: true, warmGlow: true });
    }

    // Active defense pads (Base campfire, Arrow tower torches, Lv3 fire traps, walls)
    for (let i = 0; i < this.pads.length; i++) {
      const p = this.pads[i];
      const r = p.getLightRadius();
      if (r > 0) {
        lights.push({
          x: p.x,
          y: p.y,
          radius: r,
          flicker: p.type === 'base' || p.type === 'tower' || (p.type === 'trap' && p.level === 3),
          warmGlow: p.type === 'base' || p.type === 'tower' || (p.type === 'trap' && p.level === 3),
        });
      }
    }

    // Glowing weapon loot beams punch small pools of light in the dark!
    for (let i = 0; i < this.weaponDrops.length; i++) {
      const d = this.weaponDrops[i];
      lights.push({ x: d.x, y: d.y, radius: 75 + d.weapon.rarity * 14, flicker: false, warmGlow: false });
    }

    // Ancient trees softly glimmer at night too!
    for (let i = 0; i < this.trees.length; i++) {
      const t = this.trees[i];
      if (t.alive && t.def.tier === 'ancient') {
        lights.push({ x: t.x, y: t.y, radius: 72, flicker: false, warmGlow: false });
      }
    }

    this.lighting.update(dtMs, timeSec, lights);

    // Draw glowing zombie eyes ABOVE the night darkness layer!
    this.eyeGraphics.clear();
    if (this.phase === 'night' || this.phase === 'overtime' || this.phase === 'dusk') {
      for (let i = 0; i < this.zombies.length; i++) {
        this.zombies[i].drawNightEyes(this.eyeGraphics);
      }
    }

    this.drawEdgeDirectionWarnings(timeSec);
    this.drawMinimapRadar();
  }

  private drawEdgeDirectionWarnings(timeSec: number): void {
    this.edgeGraphics.clear();
    const w = this.scale.width;
    const h = this.scale.height;
    const pulse = 0.55 + 0.45 * Math.sin(timeSec * 5.2);

    // Draw directional chevron hints for tonight's incoming sides
    const color = this.phase === 'night' || this.phase === 'overtime' ? 0xef4444 : 0xf97316;
    const alpha = this.phase === 'day' ? 0.35 + pulse * 0.2 : 0.6 + pulse * 0.35;

    for (const dir of this.nightDirections) {
      const cx = dir === 'E' ? w - 34 : dir === 'W' ? 34 : w / 2;
      const cy = dir === 'S' ? h - 34 : dir === 'N' ? 118 : h / 2;
      const angle = DIR_VECTORS[dir].angle;

      this.edgeGraphics.fillStyle(color, alpha);
      this.edgeGraphics.beginPath();
      const tipX = cx + Math.cos(angle) * 14;
      const tipY = cy + Math.sin(angle) * 14;
      const leftX = cx + Math.cos(angle + 2.35) * 13;
      const leftY = cy + Math.sin(angle + 2.35) * 13;
      const rightX = cx + Math.cos(angle - 2.35) * 13;
      const rightY = cy + Math.sin(angle - 2.35) * 13;
      this.edgeGraphics.moveTo(tipX, tipY);
      this.edgeGraphics.lineTo(leftX, leftY);
      this.edgeGraphics.lineTo(rightX, rightY);
      this.edgeGraphics.closePath();
      this.edgeGraphics.fillPath();
    }

    // Off-screen Base indicator if player runs far into outer forest!
    const cam = this.cameras.main;
    const baseScreenX = (WORLD_CENTER - cam.worldView.x) * cam.zoom;
    const baseScreenY = (WORLD_CENTER - cam.worldView.y) * cam.zoom;
    if (baseScreenX < 30 || baseScreenX > w - 30 || baseScreenY < 30 || baseScreenY > h - 30) {
      const a = Math.atan2(WORLD_CENTER - this.player.y, WORLD_CENTER - this.player.x);
      const ix = Phaser.Math.Clamp(w / 2 + Math.cos(a) * (w * 0.42), 54, w - 54);
      const iy = Phaser.Math.Clamp(h / 2 + Math.sin(a) * (h * 0.4), 125, h - 54);
      this.edgeGraphics.fillStyle(0xfbbf24, 0.9);
      this.edgeGraphics.fillCircle(ix, iy, 9);
      this.edgeGraphics.lineStyle(2, 0x1c1208, 0.9);
      this.edgeGraphics.strokeCircle(ix, iy, 9);
    }
  }

  private drawMinimapRadar(): void {
    this.radarGraphics.clear();
    const size = 152;
    const pad = 16;
    const rx = this.scale.width - size - pad;
    const ry = this.scale.height - size - pad;
    const cx = rx + size / 2;
    const cy = ry + size / 2;
    const radius = size / 2;
    const mapScale = (radius - 6) / PLAYABLE_RADIUS;

    // Circular dark timber radar backdrop
    this.radarGraphics.fillStyle(0x0d1310, 0.82);
    this.radarGraphics.fillCircle(cx, cy, radius);
    this.radarGraphics.lineStyle(2, 0xb89668, 0.55);
    this.radarGraphics.strokeCircle(cx, cy, radius);

    // Clearing outline
    this.radarGraphics.lineStyle(1, 0x8f7b64, 0.32);
    this.radarGraphics.strokeCircle(cx, cy, CLEARING_RADIUS * mapScale);

    // Highlight incoming attack sectors on radar edge
    for (const dir of this.nightDirections) {
      const a = DIR_VECTORS[dir].angle;
      this.radarGraphics.lineStyle(4, this.phase === 'day' ? 0xf97316 : 0xef4444, 0.78);
      this.radarGraphics.beginPath();
      this.radarGraphics.arc(cx, cy, radius - 2, a - 0.36, a + 0.36, false);
      this.radarGraphics.strokePath();
    }

    // Ancient golden trees on radar (help guide risk-reward runs!)
    for (let i = 0; i < this.trees.length; i++) {
      const t = this.trees[i];
      if (!t.alive) continue;
      const mx = cx + (t.x - WORLD_CENTER) * mapScale;
      const my = cy + (t.y - WORLD_CENTER) * mapScale;
      if (t.def.tier === 'ancient') {
        this.radarGraphics.fillStyle(0xfacc15, 0.85);
        this.radarGraphics.fillCircle(mx, my, 2.3);
      } else {
        this.radarGraphics.fillStyle(0x3f6b47, 0.48);
        this.radarGraphics.fillCircle(mx, my, 1.4);
      }
    }

    // Fixed Defense Pads
    for (let i = 0; i < this.pads.length; i++) {
      const p = this.pads[i];
      const mx = cx + (p.x - WORLD_CENTER) * mapScale;
      const my = cy + (p.y - WORLD_CENTER) * mapScale;
      if (p.type === 'base') {
        this.radarGraphics.fillStyle(0xfbbf24, 1);
        this.radarGraphics.fillCircle(mx, my, 4.5);
      } else if (p.state === 'built') {
        this.radarGraphics.fillStyle(0x60a5fa, 0.95);
        this.radarGraphics.fillCircle(mx, my, 2.6);
      } else if (p.state === 'ruin') {
        this.radarGraphics.fillStyle(0xf97316, 0.95);
        this.radarGraphics.fillCircle(mx, my, 2.6);
      } else {
        this.radarGraphics.fillStyle(0x64748b, 0.45);
        this.radarGraphics.fillCircle(mx, my, 2);
      }
    }

    // Weapon loot pings
    for (let i = 0; i < this.weaponDrops.length; i++) {
      const d = this.weaponDrops[i];
      const mx = cx + (d.x - WORLD_CENTER) * mapScale;
      const my = cy + (d.y - WORLD_CENTER) * mapScale;
      this.radarGraphics.fillStyle(RARITY_META[d.weapon.rarity].colorNum, 1);
      this.radarGraphics.fillCircle(mx, my, 3.2);
    }

    // Zombies
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (!z.alive) continue;
      const mx = cx + (z.x - WORLD_CENTER) * mapScale;
      const my = cy + (z.y - WORLD_CENTER) * mapScale;
      this.radarGraphics.fillStyle(z.def.isBoss ? 0xff1744 : 0xf87171, 0.95);
      this.radarGraphics.fillCircle(mx, my, z.def.isBoss ? 5.2 : 2.1);
    }

    // Player dot
    if (this.player.alive) {
      const px = cx + (this.player.x - WORLD_CENTER) * mapScale;
      const py = cy + (this.player.y - WORLD_CENTER) * mapScale;
      this.radarGraphics.fillStyle(0x4ade80, 1);
      this.radarGraphics.fillCircle(px, py, 3.8);
      this.radarGraphics.lineStyle(1.4, 0xffffff, 0.95);
      this.radarGraphics.strokeCircle(px, py, 3.8);
    }
  }

  private burstChips(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.add
        .image(x, y, 'p_chip')
        .setDepth(43)
        .setScale(Phaser.Math.FloatBetween(0.38, 0.62))
        .setRotation(Math.random() * Math.PI * 2);
      const a = Math.random() * Math.PI * 2;
      const d = Phaser.Math.FloatBetween(18, 52);
      this.tweens.add({
        targets: p,
        x: x + Math.cos(a) * d,
        y: y + Math.sin(a) * d,
        alpha: 0,
        rotation: p.rotation + Phaser.Math.FloatBetween(-3, 3),
        duration: Phaser.Math.Between(220, 380),
        ease: 'Quad.easeOut',
        onComplete: () => p.destroy(),
      });
    }
  }

  private burstParticles(x: number, y: number, count: number, color: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.add
        .image(x, y, 'p_circle')
        .setDepth(44)
        .setTint(color)
        .setScale(Phaser.Math.FloatBetween(0.24, 0.52));
      const a = Math.random() * Math.PI * 2;
      const d = Phaser.Math.FloatBetween(22, 68);
      this.tweens.add({
        targets: p,
        x: x + Math.cos(a) * d,
        y: y + Math.sin(a) * d,
        alpha: 0,
        scale: 0.1,
        duration: Phaser.Math.Between(240, 440),
        ease: 'Cubic.easeOut',
        onComplete: () => p.destroy(),
      });
    }
  }

  private spawnFloatingText(x: number, y: number, msg: string, color: string, sizePx = 13): void {
    const txt = this.add
      .text(x, y, msg, {
        fontFamily: 'Noto Sans SC, sans-serif',
        fontSize: `${sizePx}px`,
        fontStyle: 'bold',
        color,
        stroke: '#0a0e0b',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(88);

    this.tweens.add({
      targets: txt,
      y: y - 34,
      alpha: 0,
      duration: 680,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy(),
    });
  }

  private finishRun(victory: boolean): void {
    if (this.runState === 'ended') return;
    this.runState = 'ended';
    eventBus.emit('hud:swap-prompt', null);

    if (victory) {
      soundManager.victory();
      this.lighting.triggerSunriseFlash();
      for (const z of this.zombies) {
        if (z.alive) z.burnInSunlight();
      }
    } else {
      soundManager.defeat();
    }

    const isNewBest = saveRunResult(this.difficulty, {
      victory,
      dayReached: this.day,
      kills: this.kills,
      treesChopped: this.treesChopped,
      bestWeaponName: this.bestWeapon.name,
      durationSec: this.runElapsedSec,
    });

    const summary: GameEndSummary = {
      victory,
      difficulty: this.difficulty,
      dayReached: this.day,
      kills: this.kills,
      treesChopped: this.treesChopped,
      totalWoodEarned: this.totalWoodEarned,
      bestWeaponName: this.bestWeapon.name,
      bestWeaponRarity: this.bestWeapon.rarity,
      defensesBuilt: this.defensesBuiltCount,
      baseHpRemaining: Math.round(this.basePad.hp),
      durationSec: Math.round(this.runElapsedSec),
      isNewBest,
    };

    this.emitHudSnapshot();
    eventBus.emit('game:end', summary);
  }

  private emitHudSnapshot(): void {
    eventBus.emit('hud:update', {
      baseHp: Math.round(this.basePad.hp),
      baseMaxHp: Math.round(this.basePad.maxHp),
      baseLevel: this.basePad.level,
      playerHp: Math.round(this.player.hp),
      playerMaxHp: Math.round(this.player.maxHp),
      dashReadyRatio: this.player.getDashReadyRatio(),
      wood: this.wood,
      kills: this.kills,
      treesChopped: this.treesChopped,
      day: this.day,
      maxDays: MAX_DAYS,
      phase: this.phase,
      timeRemainingSec: Math.ceil(this.phaseTimerSec),
      phaseDurationSec: this.phaseDurationSec,
      nightDirections: this.nightDirections,
      weapon: this.player.weapon,
      respawnRemainingSec: this.runState === 'ended' || this.player.alive ? 0 : this.player.respawnTimerSec,
      bossActive: Boolean(this.bossEntity && this.bossEntity.alive),
      bossHp: this.bossEntity ? Math.round(this.bossEntity.hp) : 0,
      bossMaxHp: this.bossEntity ? Math.round(this.bossEntity.maxHp) : 0,
      bossOvertime: this.phase === 'overtime',
      difficulty: this.difficulty,
    });
  }
}
