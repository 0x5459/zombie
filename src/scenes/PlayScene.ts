import Phaser from 'phaser';
import { soundEngine } from '../audio/soundEngine.ts';
import { gameBridge } from '../game/bridge.ts';
import {
  CAMP_RADIUS,
  RARITY_COLORS,
  WORLD_CENTER,
  WORLD_SIZE,
} from '../rules/config/constants.ts';
import { getBuildDuration, getPadActionCost } from '../rules/defense.ts';
import { getBladePositions } from '../rules/combat.ts';
import { WEAPONS } from '../rules/config/weapons.ts';
import { hasRelic } from '../rules/relics.ts';
import {
  ascendWeaponAtKeep,
  chooseBranch,
  chooseRelic,
  createRun,
  equipNearbyWeapon,
  rerollRelics,
  salvageNearbyWeapon,
  startEndlessMode,
  stepRun,
} from '../rules/run.ts';
import type {
  BuildingState,
  InputState,
  RunConfig,
  RunState,
  TreeState,
} from '../rules/types.ts';
import { getBorderTrees } from '../rules/world.ts';
import { createRng } from '../rules/rng.ts';
import { loadSave } from '../ui/storage.ts';

interface TreeVisual {
  body: Phaser.GameObjects.Image;
  glow?: Phaser.GameObjects.Image;
  stump: Phaser.GameObjects.Image;
}

interface BuildingVisual {
  pad: Phaser.GameObjects.Image;
  body: Phaser.GameObjects.Image;
  turret?: Phaser.GameObjects.Image;
  fire?: Phaser.GameObjects.Image;
  torchLight?: Phaser.GameObjects.Light;
}

interface EnemyVisual {
  body: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
}

interface PixelBurst {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
  life: number;
  maxLife: number;
}

interface RingFx {
  x: number;
  y: number;
  maxRadius: number;
  color: number;
  life: number;
  maxLife: number;
}

interface BoltFx {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: number;
  life: number;
}

interface FloatTextFx {
  text: Phaser.GameObjects.Text;
  vy: number;
  life: number;
  maxLife: number;
}

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  kind: 'leaf' | 'firefly' | 'ember';
}

function lerpColor(c1: number, c2: number, t: number): number {
  const ct = Math.max(0, Math.min(1, t));
  const r1 = (c1 >> 16) & 0xff;
  const g1 = (c1 >> 8) & 0xff;
  const b1 = c1 & 0xff;
  const r2 = (c2 >> 16) & 0xff;
  const g2 = (c2 >> 8) & 0xff;
  const b2 = c2 & 0xff;
  const r = Math.round(r1 + (r2 - r1) * ct);
  const g = Math.round(g1 + (g2 - g1) * ct);
  const b = Math.round(b1 + (b2 - b1) * ct);
  return (r << 16) | (g << 8) | b;
}

export default class PlayScene extends Phaser.Scene {
  private run!: RunState;
  private runConfig!: RunConfig;
  private paused = false;
  private runEndNotified = false;
  private hitstopTimer = 0;
  private snapshotTimer = 0;
  private bannerId = 1;
  private currentAmbient = 0xc9d8cf;
  private dawnWaveRadius = 0;
  private dawnWaveAlpha = 0;

  // Player & weapons
  private playerSprite!: Phaser.GameObjects.Image;
  private playerLanternGlow!: Phaser.GameObjects.Image;
  private bladeSprites: Phaser.GameObjects.Image[] = [];
  private bladeTrails: Array<Array<{ x: number; y: number }>> = [[], [], [], []];

  // Dynamic lights
  private keepLight!: Phaser.GameObjects.Light;
  private playerLight!: Phaser.GameObjects.Light;
  private keepGlow!: Phaser.GameObjects.Image;

  // Entity visual pools
  private treeVisuals = new Map<number, TreeVisual>();
  private buildingVisuals = new Map<string, BuildingVisual>();
  private enemyVisuals = new Map<number, EnemyVisual>();
  private projVisuals = new Map<number, Phaser.GameObjects.Image>();
  private dropVisuals = new Map<number, Phaser.GameObjects.Image>();

  // Graphics layers & transient FX
  private zoneGfx!: Phaser.GameObjects.Graphics;
  private fxGfx!: Phaser.GameObjects.Graphics;
  private uiWorldGfx!: Phaser.GameObjects.Graphics;
  private bursts: PixelBurst[] = [];
  private rings: RingFx[] = [];
  private bolts: BoltFx[] = [];
  private floatTexts: FloatTextFx[] = [];
  private ambientMotes: AmbientMote[] = [];
  private campLanternGlows: Phaser.GameObjects.Image[] = [];

  // Keyboard bindings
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
    shift: Phaser.Input.Keyboard.Key;
    j: Phaser.Input.Keyboard.Key;
    k: Phaser.Input.Keyboard.Key;
    r: Phaser.Input.Keyboard.Key;
    b: Phaser.Input.Keyboard.Key;
    f: Phaser.Input.Keyboard.Key;
    e: Phaser.Input.Keyboard.Key;
    q: Phaser.Input.Keyboard.Key;
    one: Phaser.Input.Keyboard.Key;
    two: Phaser.Input.Keyboard.Key;
    esc: Phaser.Input.Keyboard.Key;
    m: Phaser.Input.Keyboard.Key;
    tab: Phaser.Input.Keyboard.Key;
  };

  constructor() {
    super('play');
  }

  init(data: { config?: RunConfig }): void {
    const save = loadSave();
    this.runConfig = data.config ?? {
      seed: Math.floor(Math.random() * 1_000_000) + 1,
      difficulty: save.lastDifficulty,
      curses: save.lastCurses.slice(),
      meta: {
        pureMode: save.pureMode,
        startingWeapon: save.startingWeapon,
        talents: { ...save.talents },
      },
    };

    this.run = createRun(this.runConfig);
    this.paused = false;
    this.runEndNotified = false;
    this.hitstopTimer = 0;
    this.snapshotTimer = 0;
    this.currentAmbient = 0xd6e2d5;
    this.dawnWaveRadius = 0;
    this.dawnWaveAlpha = 0;
    this.bladeSprites = [];
    this.bladeTrails = [[], [], [], []];
    this.treeVisuals.clear();
    this.buildingVisuals.clear();
    this.enemyVisuals.clear();
    this.projVisuals.clear();
    this.dropVisuals.clear();
    this.bursts = [];
    this.rings = [];
    this.bolts = [];
    this.floatTexts = [];
    this.ambientMotes = [];
    this.campLanternGlows = [];
  }

  create(): void {
    // Enable Phaser 4 real-time 2D normal-mapped lighting
    this.lights.enable();
    this.lights.setAmbientColor(this.currentAmbient);

    // 1. Lush forest loam floor + bespoke organic handcrafted cobblestone clearing
    const ground = this.add.tileSprite(WORLD_CENTER, WORLD_CENTER, WORLD_SIZE, WORLD_SIZE, 'tile_forest').setDepth(0);
    ground.setLighting(true);

    const clearing = this.add.image(WORLD_CENTER, WORLD_CENTER, 'camp_clearing').setDepth(2);
    clearing.setLighting(true);

    // Handcrafted camp woodpiles, corner wooden lantern posts & forest floor ferns/boulders
    const dressRng = createRng(this.run.seed ^ 0x44f12);
    this.add
      .image(WORLD_CENTER - 48, WORLD_CENTER - 14, 'prop_woodpile')
      .setOrigin(0.5, 0.8)
      .setDepth(100 + WORLD_CENTER - 14)
      .setLighting(true);
    this.add
      .image(WORLD_CENTER + 50, WORLD_CENTER - 12, 'prop_woodpile')
      .setOrigin(0.5, 0.8)
      .setFlipX(true)
      .setDepth(100 + WORLD_CENTER - 12)
      .setLighting(true);

    // 4 charming wooden lantern posts framing the camp clearing
    const lanternCoords = [
      [WORLD_CENTER - 150, WORLD_CENTER - 150],
      [WORLD_CENTER + 150, WORLD_CENTER - 150],
      [WORLD_CENTER - 150, WORLD_CENTER + 150],
      [WORLD_CENTER + 150, WORLD_CENTER + 150],
    ] as const;
    for (const [lx, ly] of lanternCoords) {
      this.add.image(lx, ly, 'prop_lantern_post').setOrigin(0.5, 0.88).setDepth(100 + ly).setLighting(true);
      this.add.image(lx, ly, 'prop_lantern_glow').setOrigin(0.5, 0.88).setDepth(101 + ly);
      const lg = this.add
        .image(lx + 3, ly - 10, 'fx_glow')
        .setTint(0xffaa44)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScale(0.95)
        .setAlpha(0.32)
        .setDepth(3080);
      this.campLanternGlows.push(lg);
    }

    // Scattered woodland ferns & mossy boulders across the forest floor
    for (let i = 0; i < 160; i++) {
      const ang = dressRng.range(0, Math.PI * 2);
      const r = dressRng.range(188, 920);
      const px = Math.round(WORLD_CENTER + Math.cos(ang) * r);
      const py = Math.round(WORLD_CENTER + Math.sin(ang) * r);
      const key = dressRng.chance(0.78) ? `prop_fern_${dressRng.int(0, 2)}` : `prop_rock_${dressRng.int(0, 1)}`;
      this.add.image(px, py, key).setDepth(12 + Math.floor(py * 0.01)).setLighting(true);
    }

    // Seed ambient world motes (daytime sunlit leaves, nighttime fireflies, rising hearth embers)
    for (let i = 0; i < 42; i++) {
      this.ambientMotes.push({
        x: WORLD_CENTER + dressRng.range(-420, 420),
        y: WORLD_CENTER + dressRng.range(-300, 300),
        vx: dressRng.range(6, 18),
        vy: dressRng.range(5, 14),
        phase: dressRng.range(0, Math.PI * 2),
        kind: i < 12 ? 'ember' : i < 28 ? 'leaf' : 'firefly',
      });
    }

    // 2. Dense double-ring border forest wall
    for (const bt of getBorderTrees(this.run.seed)) {
      const sp = this.add
        .image(bt.x, bt.y, `tree_pine_${bt.variant}`)
        .setOrigin(0.5, 0.88)
        .setDepth(100 + Math.round(bt.y));
      sp.setLighting(true);
    }

    // 3. Graphics layers (zones below actors, FX & HUD overlays above)
    this.zoneGfx = this.add.graphics().setDepth(20);
    this.fxGfx = this.add.graphics().setDepth(3200);
    this.uiWorldGfx = this.add.graphics().setDepth(3300);

    // 4. Create building visuals + tower torch lights
    for (const b of this.run.buildings) {
      this.createBuildingVisual(b);
    }

    // 5. Create initial 350 tree visuals
    for (const t of this.run.trees) {
      this.createTreeVisual(t);
    }

    // 6. Watchman Hero & 4-slot orbiting blade pool
    this.playerSprite = this.add
      .image(this.run.player.x, this.run.player.y, 'player_0')
      .setOrigin(0.5, 0.84)
      .setDepth(100 + Math.round(this.run.player.y));
    this.playerSprite.setLighting(true);

    this.playerLanternGlow = this.add
      .image(this.run.player.x, this.run.player.y, 'fx_glow')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScale(1.6)
      .setAlpha(0.25)
      .setDepth(3100);

    for (let i = 0; i < 4; i++) {
      const blade = this.add.image(0, 0, `weapon_${this.run.weapon.id}`).setDepth(3150).setVisible(false);
      this.bladeSprites.push(blade);
    }

    // 7. Primary Point Lights (Keep bonfire & Watchman lantern)
    this.keepLight = this.lights.addLight(WORLD_CENTER, WORLD_CENTER + 14, 220, 0xffae4a, 0.6);
    this.playerLight = this.lights.addLight(this.run.player.x, this.run.player.y, 125, 0xffd27d, 0.45);
    this.keepGlow = this.add
      .image(WORLD_CENTER, WORLD_CENTER + 16, 'fx_glow')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScale(2.6)
      .setAlpha(0.18)
      .setDepth(3090);

    // 8. Camera bounds & smooth follow (Phaser 4.3 frame-rate independent lerp)
    this.cameras.main.setBounds(0, 0, WORLD_SIZE, WORLD_SIZE);
    this.cameras.main.startFollow(this.playerSprite, true, 0.14, 0.14);

    // 9. Keyboard setup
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
      shift: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT),
      j: kb.addKey(Phaser.Input.Keyboard.KeyCodes.J),
      k: kb.addKey(Phaser.Input.Keyboard.KeyCodes.K),
      r: kb.addKey(Phaser.Input.Keyboard.KeyCodes.R),
      b: kb.addKey(Phaser.Input.Keyboard.KeyCodes.B),
      f: kb.addKey(Phaser.Input.Keyboard.KeyCodes.F),
      e: kb.addKey(Phaser.Input.Keyboard.KeyCodes.E),
      q: kb.addKey(Phaser.Input.Keyboard.KeyCodes.Q),
      one: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ONE),
      two: kb.addKey(Phaser.Input.Keyboard.KeyCodes.TWO),
      esc: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC),
      m: kb.addKey(Phaser.Input.Keyboard.KeyCodes.M),
      tab: kb.addKey(Phaser.Input.Keyboard.KeyCodes.TAB),
    };

    // Wire bridge callbacks for HTML/DOM pixel UI
    gameBridge.mode = 'playing';
    gameBridge.paused = false;
    gameBridge.onTogglePause = (force?: boolean) => {
      this.paused = force !== undefined ? force : !this.paused;
      gameBridge.paused = this.paused;
      this.pushSnapshotNow();
    };
    gameBridge.onRestartRun = () => {
      this.scene.restart({
        config: {
          ...this.runConfig,
          seed: Math.floor(Math.random() * 1_000_000) + 1,
        },
      });
    };
    gameBridge.onReturnTitle = () => {
      this.scene.start('title');
    };
    gameBridge.onChooseRelic = (relicId) => {
      if (chooseRelic(this.run, relicId)) {
        this.syncTreePool();
        this.drainEvents();
        this.pushSnapshotNow();
      }
    };
    gameBridge.onRerollRelics = () => {
      if (rerollRelics(this.run)) {
        this.drainEvents();
        this.pushSnapshotNow();
      }
    };
    gameBridge.onChooseBranch = (branchId) => {
      if (chooseBranch(this.run, branchId)) {
        this.drainEvents();
        this.pushSnapshotNow();
      }
    };
    gameBridge.onAscendWeapon = () => {
      if (ascendWeaponAtKeep(this.run)) {
        this.drainEvents();
        this.pushSnapshotNow();
      }
    };
    gameBridge.onEquipNearbyWeapon = () => {
      if (equipNearbyWeapon(this.run)) {
        this.drainEvents();
        this.pushSnapshotNow();
      }
    };
    gameBridge.onSalvageNearbyWeapon = () => {
      if (salvageNearbyWeapon(this.run)) {
        this.drainEvents();
        this.pushSnapshotNow();
      }
    };
    gameBridge.onStartEndless = () => {
      startEndlessMode(this.run);
      this.runEndNotified = false;
      this.syncTreePool();
      this.drainEvents();
      this.pushSnapshotNow();
    };

    this.drainEvents();
    this.pushSnapshotNow();
    soundEngine.setMood('day');

    this.events.once('shutdown', () => {
      gameBridge.onTogglePause = undefined;
      gameBridge.onRestartRun = undefined;
      gameBridge.onReturnTitle = undefined;
      gameBridge.onChooseRelic = undefined;
      gameBridge.onRerollRelics = undefined;
      gameBridge.onChooseBranch = undefined;
      gameBridge.onAscendWeapon = undefined;
      gameBridge.onEquipNearbyWeapon = undefined;
      gameBridge.onSalvageNearbyWeapon = undefined;
      gameBridge.onStartEndless = undefined;
    });
  }

  private createTreeVisual(t: TreeState): void {
    const tex = `tree_${t.kind}_${t.variant}`;
    const stumpKey = t.kind === 'pine' ? 'stump_pine' : t.kind === 'oak' ? 'stump_oak' : 'stump_ancient';
    const stump = this.add
      .image(t.x, t.y, stumpKey)
      .setOrigin(0.5, 0.72)
      .setDepth(50 + Math.round(t.y))
      .setVisible(false);
    stump.setLighting(true);

    const body = this.add
      .image(t.x, t.y, tex)
      .setOrigin(0.5, 0.88)
      .setDepth(100 + Math.round(t.y));
    body.setLighting(true);

    let glow: Phaser.GameObjects.Image | undefined;
    if (t.kind === 'ancient' || t.kind === 'wonder') {
      glow = this.add
        .image(t.x, t.y, `tree_${t.kind}_glow_${t.variant}`)
        .setOrigin(0.5, 0.88)
        .setDepth(101 + Math.round(t.y));
    }

    this.treeVisuals.set(t.id, { body, glow, stump });
  }

  private createBuildingVisual(b: BuildingState): void {
    const horiz = b.dir === 'N' || b.dir === 'S';
    const padKey =
      b.kind === 'keep'
        ? 'pad_tower'
        : b.kind === 'wall'
          ? horiz
            ? 'pad_wall_h'
            : 'pad_wall_v'
          : b.kind === 'tower'
            ? 'pad_tower'
            : horiz
              ? 'pad_trap_h'
              : 'pad_trap_v';

    const pad = this.add
      .image(b.x, b.y, padKey)
      .setDepth(10)
      .setVisible(b.kind !== 'keep');
    pad.setLighting(true);

    const initialTex = b.kind === 'keep' ? 'keep_1' : padKey;
    const body = this.add
      .image(b.x, b.y, initialTex)
      .setOrigin(0.5, b.kind === 'trap' ? 0.5 : 0.74)
      .setDepth(b.kind === 'trap' ? 14 : 100 + Math.round(b.y))
      .setVisible(b.level > 0);
    body.setLighting(true);

    let turret: Phaser.GameObjects.Image | undefined;
    let fire: Phaser.GameObjects.Image | undefined;
    let torchLight: Phaser.GameObjects.Light | undefined;

    if (b.kind === 'tower') {
      turret = this.add
        .image(b.x, b.y - 16, 'turret_crossbow_0')
        .setDepth(102 + Math.round(b.y))
        .setVisible(false);
      turret.setLighting(true);
      torchLight = this.lights.addLight(b.x, b.y - 8, 105, 0xffaa44, 0);
    }

    if (b.kind === 'keep') {
      fire = this.add
        .image(b.x, b.y + 24, 'fire_0')
        .setOrigin(0.5, 0.82)
        .setDepth(105 + Math.round(b.y));
    }

    this.buildingVisuals.set(b.id, { pad, body, turret, fire, torchLight });
  }

  private syncTreePool(): void {
    const activeIds = new Set<number>();
    for (const t of this.run.trees) {
      activeIds.add(t.id);
      if (!this.treeVisuals.has(t.id)) {
        this.createTreeVisual(t);
      }
    }
    for (const [id, vis] of this.treeVisuals.entries()) {
      if (!activeIds.has(id)) {
        vis.body.destroy();
        vis.stump.destroy();
        vis.glow?.destroy();
        this.treeVisuals.delete(id);
      }
    }
  }

  private readInput(): InputState {
    const moveX =
      (this.keys.d.isDown || this.keys.right.isDown ? 1 : 0) -
      (this.keys.a.isDown || this.keys.left.isDown ? 1 : 0);
    const moveY =
      (this.keys.s.isDown || this.keys.down.isDown ? 1 : 0) -
      (this.keys.w.isDown || this.keys.up.isDown ? 1 : 0);

    const branchChoice: 0 | 1 | 2 = Phaser.Input.Keyboard.JustDown(this.keys.one)
      ? 1
      : Phaser.Input.Keyboard.JustDown(this.keys.two)
        ? 2
        : 0;

    return {
      moveX,
      moveY,
      dashPressed: Phaser.Input.Keyboard.JustDown(this.keys.space),
      contractHeld: this.keys.shift.isDown || this.keys.j.isDown,
      ultPressed: Phaser.Input.Keyboard.JustDown(this.keys.k) || Phaser.Input.Keyboard.JustDown(this.keys.r),
      recallPressed: Phaser.Input.Keyboard.JustDown(this.keys.b),
      callNightHeld: this.keys.f.isDown,
      interactEquipPressed: Phaser.Input.Keyboard.JustDown(this.keys.e),
      interactSalvagePressed: Phaser.Input.Keyboard.JustDown(this.keys.q),
      branchChoice,
    };
  }

  private drainEvents(): void {
    const save = loadSave();
    const shakeOn = save.settings.screenShake;

    while (this.run.events.length > 0) {
      const ev = this.run.events.shift()!;
      if (ev.type === 'sfx') {
        soundEngine.play(ev.sound, ev.pitch, ev.volume);
      } else if (ev.type === 'hitstop') {
        this.hitstopTimer = Math.max(this.hitstopTimer, ev.ms / 1000);
      } else if (ev.type === 'shake') {
        if (shakeOn) {
          this.cameras.main.shake(ev.durationMs, ev.intensity / 1000);
        }
      } else if (ev.type === 'burst') {
        for (let i = 0; i < ev.count; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = (ev.speed ?? 65) * (0.4 + Math.random() * 0.8);
          this.bursts.push({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 16,
            color: ev.color,
            life: 0,
            maxLife: 0.25 + Math.random() * 0.24,
          });
        }
      } else if (ev.type === 'ring') {
        this.rings.push({
          x: ev.x,
          y: ev.y,
          maxRadius: ev.radius,
          color: ev.color,
          life: 0,
          maxLife: 0.36,
        });
      } else if (ev.type === 'lightning') {
        this.bolts.push({
          x1: ev.x1,
          y1: ev.y1,
          x2: ev.x2,
          y2: ev.y2,
          color: ev.color ?? 0xc56cf0,
          life: 0.16,
        });
      } else if (ev.type === 'float_text') {
        const t = this.add
          .text(Math.round(ev.x), Math.round(ev.y), ev.text, {
            fontFamily: 'monospace',
            fontSize: ev.big ? '11px' : '9px',
            color: ev.color,
            stroke: '#0b1118',
            strokeThickness: 3,
          })
          .setOrigin(0.5)
          .setDepth(3400);
        this.floatTexts.push({ text: t, vy: -26, life: 0, maxLife: ev.big ? 1.15 : 0.78 });
      } else if (ev.type === 'banner') {
        gameBridge.onBanner?.({
          id: this.bannerId++,
          title: ev.title,
          subtitle: ev.subtitle,
          tone: ev.tone,
        });
      } else if (ev.type === 'codex_unlock') {
        gameBridge.onCodexUnlock?.(ev.category, ev.id);
      }
    }
  }

  private updateLighting(dt: number): void {
    const phase = this.run.phase;
    const isFog = this.run.nightEvent === 'fog' || this.run.config.curses.includes('perpetual_fog');
    const isBlood = this.run.nightEvent === 'bloodmoon';

    let targetAmbient = 0xd6e2d5;
    let lightStrength = 0.32;

    if (phase === 'dusk') {
      targetAmbient = 0xcc784e;
      lightStrength = 1.0;
    } else if (phase === 'night' || phase === 'overtime') {
      targetAmbient = isBlood ? 0x2f1522 : isFog ? 0x111929 : 0x1a263b;
      lightStrength = 2.15;
    } else if (phase === 'dawn' || phase === 'victory') {
      targetAmbient = 0xfee3a8;
      lightStrength = 0.78;
    }

    this.currentAmbient = lerpColor(this.currentAmbient, targetAmbient, Math.min(1, dt * 2.6));
    this.lights.setAmbientColor(this.currentAmbient);

    const flicker = 1 + Math.sin(this.run.time * 12) * 0.045 + Math.sin(this.run.time * 27) * 0.025;
    const keep = this.run.buildings.find((b) => b.kind === 'keep')!;
    const beaconBoost = hasRelic(this.run, 'beacon_overdrive') ? 1.25 : 1.0;
    const fogMult =
      (phase === 'night' || phase === 'overtime')
        ? (this.run.nightEvent === 'fog' ? 0.75 : 1) * (this.run.config.curses.includes('perpetual_fog') ? 0.82 : 1)
        : 1;

    const keepBaseR = keep.level === 1 ? 235 : keep.level === 2 ? 290 : 355;
    this.keepLight
      .setPosition(WORLD_CENTER, WORLD_CENTER + 20)
      .setRadius(keepBaseR * beaconBoost * fogMult)
      .setIntensity(lightStrength * 1.15 * flicker);

    // Push-Your-Luck outer-forest darkness compression when staying far outside camp at night!
    const distCenter = Math.hypot(this.run.player.x - WORLD_CENTER, this.run.player.y - WORLD_CENTER);
    const outerPenalty = (phase === 'night' || phase === 'overtime') && distCenter > CAMP_RADIUS + 200 ? 0.72 : 1.0;
    const playerBaseR = (this.run.player.perfectDodgeFlash > 0 ? 175 : 138) * fogMult * outerPenalty;
    this.playerLight
      .setPosition(this.run.player.x, this.run.player.y)
      .setRadius(playerBaseR)
      .setIntensity(this.run.player.alive ? lightStrength * 0.95 * flicker : 0);

    const isDark = phase === 'night' || phase === 'overtime';
    this.keepGlow.setPosition(WORLD_CENTER, WORLD_CENTER + 22).setAlpha(isDark ? 0.45 * flicker : 0.16);
    this.playerLanternGlow
      .setPosition(this.run.player.x, this.run.player.y - 4)
      .setVisible(this.run.player.alive)
      .setAlpha(isDark ? 0.36 : 0.1);
    for (const lg of this.campLanternGlows) {
      lg.setAlpha(isDark ? 0.46 * flicker : phase === 'dusk' ? 0.28 : 0.1);
    }
  }

  private syncVisuals(dt: number): void {
    const p = this.run.player;

    // 1. Player sprite & Phaser 4 hit-flash (TintModes.FILL!)
    const walkFrame = p.alive ? (Math.hypot(p.vx, p.vy) > 4 ? Math.floor(p.walkPhase) % 4 : Math.floor(this.run.time * 2) % 2 * 2) : 0;
    this.playerSprite
      .setPosition(Math.round(p.x), Math.round(p.y))
      .setTexture(`player_${walkFrame}`)
      .setFlipX(p.facingX < 0)
      .setVisible(p.alive)
      .setDepth(100 + Math.round(p.y));

    if (p.hitFlashTimer > 0) {
      this.playerSprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    } else if (p.perfectDodgeFlash > 0) {
      this.playerSprite.setTint(0xffd166).setTintMode(Phaser.TintModes.ADD);
    } else {
      this.playerSprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
    }

    // 2. Orbiting blades + trails
    const blades = getBladePositions(this.run);
    const wTex = `weapon_${this.run.weapon.id}`;
    for (let i = 0; i < 4; i++) {
      const sp = this.bladeSprites[i]!;
      const b = blades[i];
      if (!p.alive || !b) {
        sp.setVisible(false);
        this.bladeTrails[i]!.length = 0;
        continue;
      }
      sp.setVisible(true)
        .setTexture(wTex)
        .setPosition(Math.round(b.x), Math.round(b.y - 6))
        .setRotation(b.angle + Math.PI * 0.25);

      const trail = this.bladeTrails[i]!;
      trail.push({ x: b.x, y: b.y - 6 });
      if (trail.length > 7) trail.shift();
    }

    // 3. Trees (with hit shake, hit-flash, stumps & directional falling rotation!)
    for (const t of this.run.trees) {
      const vis = this.treeVisuals.get(t.id);
      if (!vis) continue;

      if (t.alive) {
        const shakeX = t.hitShakeTimer > 0 ? Math.round(Math.sin(t.hitShakeTimer * 65) * 2) : 0;
        // Smooth canopy fade when the watchman walks behind a foreground tree so the player is NEVER lost in dense woods!
        const dxPlayer = Math.abs(t.x - p.x);
        const dyFront = t.y - p.y;
        const occludesPlayer = p.alive && dyFront > 2 && dyFront < 48 && dxPlayer < (t.kind === 'pine' ? 18 : 24);
        const targetAlpha = occludesPlayer ? 0.38 : 1;
        const nextAlpha = vis.body.alpha + (targetAlpha - vis.body.alpha) * Math.min(1, dt * 14);
        vis.body
          .setVisible(true)
          .setPosition(t.x + shakeX, t.y)
          .setRotation(0)
          .setAlpha(nextAlpha);
        vis.stump.setVisible(false);
        if (t.hitFlashTimer > 0) {
          vis.body.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
        } else {
          vis.body.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
        }
        vis.glow?.setVisible(true).setPosition(t.x + shakeX, t.y).setRotation(0).setAlpha(nextAlpha);
      } else if (t.falling) {
        const prog = Math.min(1, t.falling.timer / t.falling.duration);
        const eased = prog * prog;
        const side = t.falling.dirX >= 0 ? 1 : -1;
        vis.stump.setVisible(true);
        vis.body
          .setVisible(true)
          .setPosition(t.x, t.y)
          .setRotation(side * eased * 1.48)
          .setAlpha(1 - Math.max(0, (prog - 0.7) / 0.3));
        vis.body.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
        vis.glow?.setVisible(false);
      } else {
        vis.body.setVisible(false);
        vis.glow?.setVisible(false);
        vis.stump.setVisible(t.kind !== 'wonder');
      }
    }

    // 4. Buildings & 16-direction pixel-baked turrets
    const fireFrame = Math.floor(this.run.time * 10) % 4;
    const isNight = this.run.phase === 'night' || this.run.phase === 'overtime';
    for (const b of this.run.buildings) {
      const vis = this.buildingVisuals.get(b.id);
      if (!vis) continue;
      const horiz = b.dir === 'N' || b.dir === 'S';
      const tag = horiz ? 'h' : 'v';

      if (b.kind === 'keep') {
        vis.body.setTexture(`keep_${b.level}`).setVisible(true);
        vis.fire?.setTexture(`fire_${fireFrame}`).setVisible(true);
      } else if (b.level === 0) {
        vis.pad.setVisible(true);
        vis.body.setVisible(false);
        vis.turret?.setVisible(false);
        vis.torchLight?.setIntensity(0);
      } else if (b.ruin) {
        vis.pad.setVisible(false);
        const ruinKey = b.kind === 'wall' ? `wall_${tag}_ruin` : b.kind === 'tower' ? 'tower_ruin' : 'trap_ruin';
        vis.body.setTexture(ruinKey).setVisible(true);
        vis.turret?.setVisible(false);
        vis.torchLight?.setIntensity(0);
      } else {
        vis.pad.setVisible(false);
        let tex = '';
        if (b.kind === 'wall') {
          tex = b.level === 1 ? `wall_${tag}_1` : `wall_${tag}_${b.branch}_${b.level}`;
        } else if (b.kind === 'tower') {
          tex = b.level === 1 ? 'tower_1' : `tower_${b.branch}_${b.level}`;
        } else {
          tex = b.level === 1 ? 'trap_1' : `trap_${b.branch}_${b.level}`;
        }
        vis.body.setTexture(tex).setVisible(true);

        if (b.kind === 'tower' && vis.turret) {
          const dirIdx = ((Math.round((b.aimAngle / Phaser.Math.TAU) * 16) % 16) + 16) % 16;
          const tPrefix =
            b.branch === 'tower_mortar'
              ? 'turret_mortar'
              : b.level >= 3
                ? 'turret_fire'
                : 'turret_crossbow';
          vis.turret.setTexture(`${tPrefix}_${dirIdx}`).setVisible(true);
          if (vis.torchLight) {
            const lit = b.extinguishedTimer <= 0;
            vis.torchLight.setIntensity(lit ? (isNight ? 1.55 : 0.35) : 0);
          }
        }
      }

      if (b.hitFlashTimer > 0) {
        vis.body.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      } else {
        vis.body.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
      }
    }

    // 5. Enemies + unlit glowing eye overlays
    const seenEnemies = new Set<number>();
    for (const e of this.run.enemies) {
      seenEnemies.add(e.id);
      let vis = this.enemyVisuals.get(e.id);
      if (!vis) {
        const body = this.add.image(e.x, e.y, `enemy_${e.kind}_0`).setOrigin(0.5, 0.85);
        body.setLighting(true);
        const glow = this.add.image(e.x, e.y, `enemy_${e.kind}_glow_0`).setOrigin(0.5, 0.85);
        vis = { body, glow };
        this.enemyVisuals.set(e.id, vis);
      }
      const f = Math.floor(e.walkPhase) % 2;
      const ex = Math.round(e.x);
      const ey = Math.round(e.y);
      const scale = e.elite ? 1.15 : 1;

      vis.body
        .setTexture(`enemy_${e.kind}_${f}`)
        .setPosition(ex, ey)
        .setFlipX(e.facingX < 0)
        .setScale(scale)
        .setDepth(100 + ey);
      vis.glow
        .setTexture(`enemy_${e.kind}_glow_${f}`)
        .setPosition(ex, ey)
        .setFlipX(e.facingX < 0)
        .setScale(scale)
        .setDepth(101 + ey);

      if (e.hitFlashTimer > 0) {
        vis.body.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      } else if (e.freezeTimer > 0) {
        vis.body.setTint(0x63dcff).setTintMode(Phaser.TintModes.MULTIPLY);
      } else if (e.burnTimer > 0) {
        vis.body.setTint(0xff9a5c).setTintMode(Phaser.TintModes.MULTIPLY);
      } else if (e.elite) {
        vis.body.setTint(0xffd6a5).setTintMode(Phaser.TintModes.MULTIPLY);
      } else {
        vis.body.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
      }
    }
    for (const [id, vis] of this.enemyVisuals.entries()) {
      if (!seenEnemies.has(id)) {
        vis.body.destroy();
        vis.glow.destroy();
        this.enemyVisuals.delete(id);
      }
    }

    // 6. Projectiles
    const seenProj = new Set<number>();
    for (const pr of this.run.projectiles) {
      seenProj.add(pr.id);
      let sp = this.projVisuals.get(pr.id);
      if (!sp) {
        sp = this.add.image(pr.x, pr.y, `proj_${pr.kind}`).setDepth(3140);
        this.projVisuals.set(pr.id, sp);
      }
      // Parabolic arc height lift for mortar / acid / dawn shells
      let arcLift = 0;
      if (pr.kind === 'mortar' || pr.kind === 'acid' || pr.kind === 'dawn_shell') {
        const prog = 1 - Math.max(0, pr.life / pr.maxLife);
        arcLift = Math.sin(prog * Math.PI) * (pr.kind === 'dawn_shell' ? 68 : 34);
      }
      sp.setPosition(Math.round(pr.x), Math.round(pr.y - arcLift)).setRotation(Math.atan2(pr.vy, pr.vx));
    }
    for (const [id, sp] of this.projVisuals.entries()) {
      if (!seenProj.has(id)) {
        sp.destroy();
        this.projVisuals.delete(id);
      }
    }

    // 7. Drops
    const seenDrops = new Set<number>();
    for (const d of this.run.drops) {
      seenDrops.add(d.id);
      let sp = this.dropVisuals.get(d.id);
      if (!sp) {
        const key = d.kind === 'weapon' && d.weaponId ? `weapon_${d.weaponId}` : `drop_${d.kind}`;
        sp = this.add.image(d.x, d.y, key).setDepth(95 + Math.round(d.y));
        this.dropVisuals.set(d.id, sp);
      }
      const bob = Math.round(Math.sin(this.run.time * 6 + d.id) * 2);
      sp.setPosition(Math.round(d.x), Math.round(d.y + bob)).setDepth(95 + Math.round(d.y));
    }
    for (const [id, sp] of this.dropVisuals.entries()) {
      if (!seenDrops.has(id)) {
        sp.destroy();
        this.dropVisuals.delete(id);
      }
    }

    // 8. Draw Graphics layers (zones, blade trails, bursts, rings, bolts, pads, telegraphs)
    this.drawWorldGraphics(dt);
  }

  private drawWorldGraphics(dt: number): void {
    const p = this.run.player;
    this.zoneGfx.clear();
    this.fxGfx.clear();
    this.uiWorldGfx.clear();

    // Ground zones
    for (const z of this.run.zones) {
      const alpha = Math.min(0.65, (z.life / z.maxLife) * 0.75);
      if (z.kind === 'acid_pool') {
        this.zoneGfx.fillStyle(0x389143, alpha * 0.65);
        this.zoneGfx.fillCircle(z.x, z.y, z.radius);
        this.zoneGfx.lineStyle(1, 0x9bff6e, alpha);
        this.zoneGfx.strokeCircle(z.x, z.y, z.radius);
      } else if (z.kind === 'fire_trail' || z.kind === 'lava_pool') {
        this.zoneGfx.fillStyle(0xe85a19, alpha * 0.6);
        this.zoneGfx.fillCircle(z.x, z.y, z.radius);
        this.zoneGfx.lineStyle(1, 0xf7be45, alpha);
        this.zoneGfx.strokeCircle(z.x, z.y, z.radius * 0.78);
      } else if (z.kind === 'sun_orb') {
        this.fxGfx.lineStyle(2, 0xffd166, 0.55);
        this.fxGfx.strokeCircle(z.x, z.y, z.radius);
        this.fxGfx.fillStyle(0xffc83d, 0.14);
        this.fxGfx.fillCircle(z.x, z.y, z.radius * 0.35);
      }
    }

    // Faint orbital cutting radius ring + lush layered crescent blade trails
    if (p.alive) {
      const wDef = WEAPONS[this.run.weapon.id];
      const ringColor = p.contractHeld ? 0xffd166 : this.run.weapon.overloadedFirstHit ? 0xff4d6d : wDef.colorHex;
      if (p.contractHeld || this.run.weapon.overloadedFirstHit) {
        this.fxGfx.lineStyle(1, ringColor, 0.36);
        this.fxGfx.strokeCircle(Math.round(p.x), Math.round(p.y - 6), Math.round(this.run.weapon.currentRadius));
      }

      for (const trail of this.bladeTrails) {
        if (trail.length < 2) continue;
        for (let j = 1; j < trail.length; j++) {
          const prev = trail[j - 1]!;
          const curr = trail[j]!;
          const ratio = j / trail.length;
          // Outer colored smear
          this.fxGfx.lineStyle(Math.max(2, Math.round(ratio * 5)), ringColor, ratio * 0.45);
          this.fxGfx.beginPath();
          this.fxGfx.moveTo(prev.x, prev.y);
          this.fxGfx.lineTo(curr.x, curr.y);
          this.fxGfx.strokePath();
          // Bright crisp inner core slash
          this.fxGfx.lineStyle(Math.max(1, Math.round(ratio * 2)), 0xfff3c2, ratio * 0.72);
          this.fxGfx.beginPath();
          this.fxGfx.moveTo(prev.x, prev.y);
          this.fxGfx.lineTo(curr.x, curr.y);
          this.fxGfx.strokePath();
        }
      }

      // Recall Beacon channeling circle (B key)
      if (p.recallTimer > 0) {
        const prog = 1 - p.recallTimer / 2.5;
        this.uiWorldGfx.lineStyle(2, 0x63dcff, 0.9);
        this.uiWorldGfx.beginPath();
        this.uiWorldGfx.arc(p.x, p.y, 18, -Math.PI / 2, -Math.PI / 2 + prog * Phaser.Math.TAU);
        this.uiWorldGfx.strokePath();
      }
    }

    // Weapon drop light pillars!
    for (const d of this.run.drops) {
      if (d.kind === 'weapon' && d.rarity !== undefined) {
        const colHex = Number.parseInt(RARITY_COLORS[d.rarity].slice(1), 16);
        const beamH = 26 + d.rarity * 12;
        this.fxGfx.fillStyle(colHex, 0.22);
        this.fxGfx.fillRect(Math.round(d.x - 4), Math.round(d.y - beamH), 8, beamH);
        this.fxGfx.fillStyle(colHex, 0.45);
        this.fxGfx.fillRect(Math.round(d.x - 1), Math.round(d.y - beamH), 2, beamH);
      }
    }

    // Building affordance: crisp 4-corner pixel brackets when affordable (NO ugly debug circles!)
    const buildDur = getBuildDuration(this.run);
    for (const b of this.run.buildings) {
      const info = getPadActionCost(this.run, b);
      const canAfford = info.action !== 'none' && this.run.wood >= info.wood && this.run.soul >= info.soul;

      if (canAfford && (b.level === 0 || b.ruin)) {
        const pulse = 0.45 + Math.sin(this.run.time * 4.5 + b.x) * 0.3;
        const hw = Math.round(b.width * 0.52);
        const hh = Math.round(b.height * 0.52);
        const col = b.ruin ? 0x5ad47a : 0xfabd42;
        const len = 5;
        this.uiWorldGfx.lineStyle(1.5, col, pulse);
        // Top-left
        this.uiWorldGfx.beginPath();
        this.uiWorldGfx.moveTo(b.x - hw, b.y - hh + len);
        this.uiWorldGfx.lineTo(b.x - hw, b.y - hh);
        this.uiWorldGfx.lineTo(b.x - hw + len, b.y - hh);
        // Top-right
        this.uiWorldGfx.moveTo(b.x + hw - len, b.y - hh);
        this.uiWorldGfx.lineTo(b.x + hw, b.y - hh);
        this.uiWorldGfx.lineTo(b.x + hw, b.y - hh + len);
        // Bottom-left
        this.uiWorldGfx.moveTo(b.x - hw, b.y + hh - len);
        this.uiWorldGfx.lineTo(b.x - hw, b.y + hh);
        this.uiWorldGfx.lineTo(b.x - hw + len, b.y + hh);
        // Bottom-right
        this.uiWorldGfx.moveTo(b.x + hw - len, b.y + hh);
        this.uiWorldGfx.lineTo(b.x + hw, b.y + hh);
        this.uiWorldGfx.lineTo(b.x + hw, b.y + hh - len);
        this.uiWorldGfx.strokePath();
      }

      // Dawn Aegis Golden Dome around Keep
      if (b.kind === 'keep' && this.run.player.dawnAegisShieldTimer > 0) {
        this.fxGfx.lineStyle(2, 0xffd166, 0.9);
        this.fxGfx.strokeCircle(b.x, b.y, 48);
        this.fxGfx.fillStyle(0xffd166, 0.16);
        this.fxGfx.fillCircle(b.x, b.y, 48);
      }

      // Standing pad 0.8s progress ring
      if (b.buildProgress > 0.01) {
        const prog = Math.min(1, b.buildProgress / buildDur);
        this.uiWorldGfx.lineStyle(3, 0x0b1118, 0.85);
        this.uiWorldGfx.strokeCircle(b.x, b.y, 22);
        this.uiWorldGfx.lineStyle(2, 0xffd166, 1);
        this.uiWorldGfx.beginPath();
        this.uiWorldGfx.arc(b.x, b.y, 22, -Math.PI / 2, -Math.PI / 2 + prog * Phaser.Math.TAU);
        this.uiWorldGfx.strokePath();
      }

      // Building HP bar when damaged
      if (b.level > 0 && !b.ruin && b.hp < b.maxHp) {
        const bw = b.kind === 'keep' ? 44 : 28;
        const bx = Math.round(b.x - bw / 2);
        const by = Math.round(b.y - (b.kind === 'keep' ? 38 : 22));
        const ratio = Math.max(0, b.hp / b.maxHp);
        this.uiWorldGfx.fillStyle(0x0b1118, 0.9);
        this.uiWorldGfx.fillRect(bx - 1, by - 1, bw + 2, 5);
        this.uiWorldGfx.fillStyle(ratio > 0.4 ? 0x5ad47a : 0xff595e, 1);
        this.uiWorldGfx.fillRect(bx, by, Math.round(bw * ratio), 3);
      }
    }

    // Enemy telegraphs (red warning zones!) + Elite / Boss HP & Shield bars
    for (const e of this.run.enemies) {
      if (e.telegraphType !== 'none') {
        const prog = 1 - Math.max(0, e.telegraphTimer / Math.max(0.1, e.telegraphDuration));
        if (e.telegraphType === 'slam' || e.telegraphType === 'cleave' || e.telegraphType === 'apocalypse') {
          const r = e.telegraphType === 'apocalypse' ? 220 : e.telegraphType === 'cleave' ? 85 : 74;
          const cx = e.telegraphType === 'slam' ? e.telegraphX : e.x;
          const cy = e.telegraphType === 'slam' ? e.telegraphY : e.y;
          this.fxGfx.fillStyle(0xd92638, 0.14 + prog * 0.18);
          this.fxGfx.fillCircle(cx, cy, r * prog);
          this.fxGfx.lineStyle(1.5, 0xff595e, 0.9);
          this.fxGfx.strokeCircle(cx, cy, r);
        } else if (e.telegraphType === 'charge') {
          this.fxGfx.lineStyle(3, 0xff4d6d, 0.7);
          this.fxGfx.beginPath();
          this.fxGfx.moveTo(e.x, e.y);
          this.fxGfx.lineTo(e.telegraphX, e.telegraphY);
          this.fxGfx.strokePath();
        }
        // Interruptible telegraph shield bar
        if (e.telegraphShield > 0) {
          const sw = 44;
          const sx = Math.round(e.x - sw / 2);
          const sy = Math.round(e.y - e.radius - 20);
          this.uiWorldGfx.fillStyle(0x0b1118, 0.95);
          this.uiWorldGfx.fillRect(sx - 1, sy - 1, sw + 2, 6);
          this.uiWorldGfx.fillStyle(0xffd166, 1);
          this.uiWorldGfx.fillRect(sx, sy, Math.round(sw * Math.min(1, e.telegraphShield / 360)), 4);
        }
      }

      // Fog Night red-highlight outline for enemies inside tower vigilance radius
      if (this.run.nightEvent === 'fog' && Math.hypot(e.x - WORLD_CENTER, e.y - WORLD_CENTER) < 340) {
        this.uiWorldGfx.lineStyle(1, 0xff595e, 0.55);
        this.uiWorldGfx.strokeCircle(e.x, e.y - 6, e.radius + 3);
      }

      if (e.hp < e.maxHp || e.shield > 0 || e.elite || e.kind === 'boss_treant' || e.kind === 'boss_king' || e.kind === 'totem') {
        const isBoss = e.kind === 'boss_treant' || e.kind === 'boss_king';
        const bw = isBoss ? 48 : e.elite ? 24 : 16;
        const bx = Math.round(e.x - bw / 2);
        const by = Math.round(e.y - e.radius - (isBoss ? 14 : 11));
        this.uiWorldGfx.fillStyle(0x0b1118, 0.85);
        this.uiWorldGfx.fillRect(bx - 1, by - 1, bw + 2, 4);
        this.uiWorldGfx.fillStyle(isBoss ? 0xd92638 : 0xff595e, 1);
        this.uiWorldGfx.fillRect(bx, by, Math.round(bw * Math.max(0, e.hp / e.maxHp)), 2);
        if (e.shield > 0) {
          this.uiWorldGfx.fillStyle(0xc56cf0, 1);
          this.uiWorldGfx.fillRect(bx, by - 2, Math.round(bw * Math.min(1, e.shield / Math.max(40, e.maxShield))), 2);
        }
      }
    }

    // Living atmosphere particles: rising hearth embers, daytime drifting woodland leaves, nighttime fireflies!
    const isDarkNow = this.run.phase === 'night' || this.run.phase === 'overtime';
    for (const m of this.ambientMotes) {
      if (m.kind === 'ember') {
        m.y -= 18 * dt;
        m.x += Math.sin(this.run.time * 4 + m.phase) * 9 * dt;
        if (m.y < WORLD_CENTER - 26) {
          m.x = WORLD_CENTER + (Math.random() - 0.5) * 18;
          m.y = WORLD_CENTER + 22;
        }
        const a = Math.max(0, 1 - (WORLD_CENTER + 22 - m.y) / 48);
        this.fxGfx.fillStyle(m.phase > 3 ? 0xfff3c2 : 0xfabd42, a * (isDarkNow ? 0.95 : 0.6));
        this.fxGfx.fillRect(Math.round(m.x), Math.round(m.y), 2, 2);
      } else if (m.kind === 'leaf' && !isDarkNow) {
        m.x += (m.vx + Math.sin(this.run.time * 2 + m.phase) * 8) * dt;
        m.y += m.vy * dt;
        if (Math.hypot(m.x - p.x, m.y - p.y) > 420) {
          m.x = p.x - 320 + Math.random() * 440;
          m.y = p.y - 220;
        }
        this.fxGfx.fillStyle(m.phase > 3.1 ? 0xc2d175 : 0x8cab56, 0.72);
        this.fxGfx.fillRect(Math.round(m.x), Math.round(m.y), 2, 2);
      } else if (m.kind === 'firefly' && isDarkNow) {
        const t = this.run.time * 1.4 + m.phase;
        const fx = m.x + Math.sin(t) * 18;
        const fy = m.y + Math.cos(t * 0.85) * 14;
        if (Math.hypot(fx - p.x, fy - p.y) > 460) {
          m.x = p.x + (Math.random() - 0.5) * 520;
          m.y = p.y + (Math.random() - 0.5) * 360;
        }
        const blink = 0.25 + Math.max(0, Math.sin(t * 2.3)) * 0.75;
        this.fxGfx.fillStyle(m.phase > 3.4 ? 0xd8a8ff : 0xf7e38c, blink);
        this.fxGfx.fillRect(Math.round(fx), Math.round(fy), 2, 2);
      }
    }

    // Step & draw transient pixel particles
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]!;
      b.life += dt;
      if (b.life >= b.maxLife) {
        this.bursts.splice(i, 1);
        continue;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 120 * dt;
      const a = 1 - b.life / b.maxLife;
      this.fxGfx.fillStyle(b.color, a);
      this.fxGfx.fillRect(Math.round(b.x), Math.round(b.y), 2, 2);
    }

    // Expanding shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]!;
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.rings.splice(i, 1);
        continue;
      }
      const prog = r.life / r.maxLife;
      this.fxGfx.lineStyle(2, r.color, 1 - prog);
      this.fxGfx.strokeCircle(r.x, r.y, Math.max(4, r.maxRadius * prog));
    }

    // Zig-zag pixel lightning bolts
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const bolt = this.bolts[i]!;
      bolt.life -= dt;
      if (bolt.life <= 0) {
        this.bolts.splice(i, 1);
        continue;
      }
      this.fxGfx.lineStyle(2, bolt.color, Math.min(1, bolt.life * 8));
      this.fxGfx.beginPath();
      this.fxGfx.moveTo(bolt.x1, bolt.y1);
      const steps = 4;
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const mx = bolt.x1 + (bolt.x2 - bolt.x1) * t + (Math.random() - 0.5) * 14;
        const my = bolt.y1 + (bolt.y2 - bolt.y1) * t + (Math.random() - 0.5) * 14;
        this.fxGfx.lineTo(mx, my);
      }
      this.fxGfx.lineTo(bolt.x2, bolt.y2);
      this.fxGfx.strokePath();
    }

    // Dawn sunrise sweep wave
    if (this.run.phase === 'dawn' || this.run.phase === 'victory') {
      this.dawnWaveRadius += dt * 420;
      this.dawnWaveAlpha = Math.max(0, 0.75 - this.dawnWaveRadius / 900);
      if (this.dawnWaveAlpha > 0.02) {
        this.fxGfx.lineStyle(4, 0xffd166, this.dawnWaveAlpha);
        this.fxGfx.strokeCircle(WORLD_CENTER, WORLD_CENTER, this.dawnWaveRadius);
      }
    } else {
      this.dawnWaveRadius = 0;
      this.dawnWaveAlpha = 0;
    }

    // Floating damage / loot texts
    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const ft = this.floatTexts[i]!;
      ft.life += dt;
      if (ft.life >= ft.maxLife) {
        ft.text.destroy();
        this.floatTexts.splice(i, 1);
        continue;
      }
      ft.text.y += ft.vy * dt;
      ft.vy *= 0.94;
      ft.text.setAlpha(1 - Math.max(0, (ft.life - ft.maxLife * 0.55) / (ft.maxLife * 0.45)));
    }
  }

  private updateAdaptiveMusic(): void {
    const hasBoss = this.run.enemies.some((e) => (e.kind === 'boss_treant' || e.kind === 'boss_king') && e.hp > 0);
    if (hasBoss) {
      soundEngine.setMood('boss');
    } else if (this.run.phase === 'night' || this.run.phase === 'overtime') {
      soundEngine.setMood('night');
    } else if (this.run.phase === 'dusk') {
      soundEngine.setMood('dusk');
    } else {
      soundEngine.setMood('day');
    }
  }

  private pushSnapshotNow(): void {
    gameBridge.onStateSnapshot?.(this.run, 'playing', this.paused);
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);

    if (this.paused) return;

    // Micro-hitstop freeze-frame for punchy combat feel
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    const prevPhase = this.run.phase;
    const prevBranch = this.run.pendingBranch?.buildingId ?? null;
    const prevRelics = this.run.relicChoices?.length ?? 0;

    const input = this.readInput();
    stepRun(this.run, input, dt);

    if (prevPhase !== this.run.phase) {
      this.syncTreePool();
    }

    this.drainEvents();
    this.updateLighting(dt);
    this.syncVisuals(dt);
    this.updateAdaptiveMusic();

    // Notify run victory / defeat once for meta persistence
    if (!this.runEndNotified && (this.run.phase === 'victory' || this.run.phase === 'defeat')) {
      this.runEndNotified = true;
      gameBridge.onRunEnded?.(this.run);
      this.pushSnapshotNow();
      return;
    }

    // Immediate snapshot on state prompt changes, else throttled ~15Hz for ultra-smooth DOM HUD
    const nowBranch = this.run.pendingBranch?.buildingId ?? null;
    const nowRelics = this.run.relicChoices?.length ?? 0;
    this.snapshotTimer += dt;
    if (
      prevPhase !== this.run.phase ||
      prevBranch !== nowBranch ||
      prevRelics !== nowRelics ||
      this.snapshotTimer >= 0.066
    ) {
      this.snapshotTimer = 0;
      this.pushSnapshotNow();
    }
  }
}
