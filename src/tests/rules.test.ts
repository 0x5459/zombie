import assert from 'node:assert/strict';
import test from 'node:test';
import { WEAPONS } from '../rules/config/weapons.ts';
import { damageBuilding } from '../rules/defense.ts';
import { spawnEnemy, triggerPerfectDodge } from '../rules/enemies.ts';
import { createRng } from '../rules/rng.ts';
import {
  ascendWeaponAtKeep,
  chooseBranch,
  chooseRelic,
  createRun,
  startEndlessMode,
  stepRun,
} from '../rules/run.ts';
import { toppleTree } from '../rules/combat.ts';
import type { InputState, RunConfig } from '../rules/types.ts';

function defaultConfig(overrides: Partial<RunConfig> = {}): RunConfig {
  return {
    seed: 123456,
    difficulty: 'standard',
    curses: [],
    meta: {
      pureMode: false,
      startingWeapon: 'rusty_hatchet',
      talents: {
        starting_wood: 0,
        dash_cooldown: 0,
        relic_reroll: 0,
        max_hp: 0,
        soul_bonus: 0,
        build_speed: 0,
      },
    },
    ...overrides,
  };
}

function emptyInput(overrides: Partial<InputState> = {}): InputState {
  return {
    moveX: 0,
    moveY: 0,
    dashPressed: false,
    contractHeld: false,
    ultPressed: false,
    recallPressed: false,
    callNightHeld: false,
    interactEquipPressed: false,
    interactSalvagePressed: false,
    branchChoice: 0,
    ...overrides,
  };
}

test('createRun initializes ~620 dense trees, 13 symmetrical buildings, and Day 1 forecast', () => {
  const state = createRun(defaultConfig());
  assert.equal(state.buildings.length, 13);
  const keep = state.buildings.find((b) => b.kind === 'keep')!;
  assert.equal(keep.level, 1);
  assert.equal(keep.hp, 800);
  assert.equal(state.buildings.filter((b) => b.level === 0).length, 12);
  assert.ok(state.trees.length >= 550 && state.trees.length <= 660, `Expected ~620 dense trees, got ${state.trees.length}`);
  assert.equal(state.phase, 'day');
  assert.equal(state.day, 1);
  assert.equal(state.attackLanes.length, 1);
});

test('Directional falling tree crushes and stuns zombies in its path', () => {
  const state = createRun(defaultConfig());
  const rng = createRng(42);
  const tree = state.trees.find((t) => t.kind === 'oak' && t.alive)!;
  const enemy = spawnEnemy(state, 'walker', tree.x + 28, tree.y, 'E', false);
  const startHp = enemy.hp;

  toppleTree(state, tree, 1, 0, rng);
  assert.equal(tree.alive, false);
  assert.ok(tree.falling !== null);

  for (let i = 0; i < 30; i++) {
    stepRun(state, emptyInput(), 1 / 60);
  }

  assert.ok(enemy.hp < startHp || state.stats.fallingTreeKills > 0, 'Falling oak should damage/kill zombie');
  assert.ok(state.stats.damage.fallingTree > 0, 'Falling tree damage should be tracked');
});

test('Pad standing builds Lv1, triggers Lv2 dual-branch prompt, and restores ruin keeping level & branch', () => {
  const state = createRun(defaultConfig());
  state.wood = 400;
  state.soul = 100;
  const wall = state.buildings.find((b) => b.id === 'wall_N')!;
  state.player.x = wall.x;
  state.player.y = wall.y;

  // Stand 0.9s to build Lv1
  for (let i = 0; i < 60; i++) {
    stepRun(state, emptyInput(), 1 / 60);
  }
  assert.equal(wall.level, 1);
  assert.equal(wall.hp, 260);

  // Stand another 0.9s to trigger Lv2 branch choice
  for (let i = 0; i < 60; i++) {
    stepRun(state, emptyInput(), 1 / 60);
  }
  assert.ok(state.pendingBranch !== null);
  assert.equal(state.pendingBranch.buildingId, 'wall_N');

  // Choose Tesla Wall branch
  assert.equal(chooseBranch(state, 'wall_tesla'), true);
  assert.equal(wall.level, 2);
  assert.equal(wall.branch, 'wall_tesla');
  assert.equal(state.pendingBranch, null);

  // Destroy wall -> enters ruin preserving level & branch
  const rng = createRng(99);
  damageBuilding(state, wall, 9999, null, rng);
  assert.equal(wall.ruin, true);
  assert.equal(wall.savedLevel, 2);
  assert.equal(wall.savedBranch, 'wall_tesla');

  // Stand 0.9s to restore ruin at 50% wood cost keeping Lv2 + wall_tesla
  const soulBefore = state.soul;
  for (let i = 0; i < 60; i++) {
    stepRun(state, emptyInput(), 1 / 60);
  }
  assert.equal(wall.ruin, false);
  assert.equal(wall.level, 2);
  assert.equal(wall.branch, 'wall_tesla');
  assert.equal(state.soul, soulBefore, 'Ruin restoration should not re-charge Soul Embers');
});

test('Keep Dawn Aegis saves base once at 1 HP, then second lethal hit causes defeat', () => {
  const state = createRun(defaultConfig());
  const rng = createRng(7);
  const keep = state.buildings.find((b) => b.kind === 'keep')!;

  damageBuilding(state, keep, 2000, null, rng);
  assert.equal(keep.hp, 1);
  assert.equal(state.player.dawnAegisUsed, true);
  assert.ok(state.player.dawnAegisShieldTimer > 0);
  assert.equal(state.phase, 'day');

  // Shield blocks damage while active
  damageBuilding(state, keep, 500, null, rng);
  assert.equal(keep.hp, 1);

  // After shield expires, fatal damage causes defeat
  state.player.dawnAegisShieldTimer = 0;
  damageBuilding(state, keep, 50, null, rng);
  assert.equal(state.phase, 'defeat');
});

test('Weapon ascension at Keep upgrades any weapon up to 4 blades, and early Call Night grants vanguard bounty', () => {
  const state = createRun(defaultConfig());
  state.soul = 200;
  assert.equal(state.weapon.blades, 1);

  assert.equal(ascendWeaponAtKeep(state), true); // -> tier 1 (2 blades)
  assert.equal(ascendWeaponAtKeep(state), true); // -> tier 2 (3 blades)
  assert.equal(ascendWeaponAtKeep(state), true); // -> tier 3 (3 blades)
  assert.equal(ascendWeaponAtKeep(state), true); // -> tier 4 (4 blades!)
  assert.equal(state.weapon.tier, 4);
  assert.equal(state.weapon.blades, 4);
  assert.equal(ascendWeaponAtKeep(state), false);
  assert.equal(WEAPONS[state.weapon.id].id, 'rusty_hatchet');

  // Hold F (callNightHeld) for 0.5s early in Day 1 -> immediate night + wood & soul bounty
  const woodBefore = state.wood;
  const soulBefore = state.soul;
  for (let i = 0; i < 36; i++) {
    stepRun(state, emptyInput({ callNightHeld: true }), 1 / 60);
  }
  assert.equal(state.phase, 'night');
  assert.ok(state.wood > woodBefore + 50);
  assert.ok(state.soul > soulBefore + 20);
});

test('Perfect Dodge resets dash cooldown and stuns nearby zombies; Dawn relic & Endless flow work', () => {
  const state = createRun(defaultConfig());
  const rng = createRng(13);
  state.player.dashCooldown = 2.0;
  const z = spawnEnemy(state, 'runner', state.player.x + 24, state.player.y, 'S', false);

  triggerPerfectDodge(state, rng);
  assert.equal(state.player.dashCooldown, 0);
  assert.equal(state.stats.perfectDodges, 1);
  assert.ok(z.stunTimer >= 1.0);

  // Simulate Day 7 victory -> transition into Endless Blood Moon
  state.day = 7;
  state.phase = 'victory';
  startEndlessMode(state);
  assert.equal(state.endless, true);
  assert.equal(state.day, 8);
  assert.equal(state.phase, 'day');

  // Relic selection advances day
  state.phase = 'dawn';
  state.relicChoices = ['tar_detonation', 'shatter_lumberjack', 'high_voltage_grid'];
  assert.equal(chooseRelic(state, 'high_voltage_grid'), true);
  assert.ok(state.relics.includes('high_voltage_grid'));
  assert.equal(state.day, 9);
});

test('Multi-blade weapons drop rapidly from early pines and outer ancient trees', () => {
  const state = createRun(defaultConfig());
  const rng = createRng(2026);
  const pines = state.trees.filter((t) => t.kind === 'pine' && t.alive).slice(0, 10);
  for (const pine of pines) {
    toppleTree(state, pine, 1, 0, rng);
  }
  const earlyWeaponDrops = state.drops.filter((d) => d.kind === 'weapon' && (d.rarity ?? 0) >= 1);
  assert.ok(earlyWeaponDrops.length >= 1, 'Chopping 10 pines must guarantee at least 1 multi-blade weapon drop');

  const ancients = state.trees.filter((t) => t.kind === 'ancient' && t.alive).slice(0, 6);
  for (const anc of ancients) {
    toppleTree(state, anc, 1, 0, rng);
  }
  const orangeOrPurpleDrops = state.drops.filter((d) => d.kind === 'weapon' && (d.rarity ?? 0) >= 3);
  assert.ok(orangeOrPurpleDrops.length >= 2, 'Chopping 6 outer ancient trees should drop multiple purple/orange weapons');
});
