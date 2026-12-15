import {
  ASCENSION_COSTS,
  CAMP_RADIUS,
  CURSES,
  DASH_COOLDOWN,
  DASH_DURATION,
  DASH_SPEED,
  DAWN_DURATION,
  DAY_DURATION,
  DIFFICULTY_META,
  DUSK_WARNING_SECONDS,
  NIGHT_DURATIONS,
  PLAYER_BASE_HP,
  PLAYER_BASE_SPEED,
  PLAYER_RADIUS,
  RARITY_COLORS,
  RARITY_NAMES,
  RECALL_DURATION,
  WORLD_CENTER,
} from './config/constants.ts';
import { getBladesForTier, WEAPONS } from './config/weapons.ts';
import {
  getSoulMultiplier,
  grantFury,
  healPlayer,
  stepFallingTrees,
  stepOrbitCombat,
  triggerWeaponUltimate,
} from './combat.ts';
import {
  applyBranchChoice,
  createInitialBuildings,
  stepBuildingsCombat,
  stepPadInteraction,
  stepProjectilesAndZones,
} from './defense.ts';
import {
  beginNightWave,
  planNightForecast,
  stepEnemies,
  stepNightSpawner,
} from './enemies.ts';
import { applyRelic, hasRelic, rollRelicChoices } from './relics.ts';
import { createRng } from './rng.ts';
import type {
  BranchId,
  InputState,
  RelicId,
  RunConfig,
  RunState,
  WeaponId,
  WeaponRarity,
} from './types.ts';
import {
  generateInitialForest,
  regrowForestAtDawn,
  resolveWorldMovement,
} from './world.ts';

export function computeScoreMultiplier(config: RunConfig): number {
  let mult = DIFFICULTY_META[config.difficulty].scoreMult;
  for (const cid of config.curses) {
    const def = CURSES.find((c) => c.id === cid);
    if (def) mult += def.scoreBonus;
  }
  if (config.meta.pureMode) mult += 0.15;
  return Math.round(mult * 100) / 100;
}

export function createRun(config: RunConfig): RunState {
  const rng = createRng(config.seed);
  const pure = config.meta.pureMode;
  const startingWood = 40 + (pure ? 0 : (config.meta.talents.starting_wood ?? 0) * 15);
  const maxHp = PLAYER_BASE_HP + (pure ? 0 : (config.meta.talents.max_hp ?? 0) * 15);
  const rerolls = 1 + (pure ? 0 : (config.meta.talents.relic_reroll ?? 0));

  const startWeaponId: WeaponId = config.meta.startingWeapon || 'rusty_hatchet';
  const startWeaponDef = WEAPONS[startWeaponId];

  const { trees, nextId } = generateInitialForest(rng, 100);

  const state: RunState = {
    config,
    seed: config.seed,
    time: 0,
    day: 1,
    endless: false,
    phase: 'day',
    phaseTimer: DAY_DURATION,
    phaseDuration: DAY_DURATION,
    callNightHoldTimer: 0,
    attackLanes: ['N'],
    nightEvent: 'calm',
    wood: startingWood,
    soul: 0,
    player: {
      x: WORLD_CENTER,
      y: WORLD_CENTER + 52,
      vx: 0,
      vy: 0,
      radius: PLAYER_RADIUS,
      hp: maxHp,
      maxHp,
      facingX: 1,
      facingY: 0,
      walkPhase: 0,
      alive: true,
      respawnTimer: 0,
      outOfCombatTimer: 5,
      hitFlashTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashDirX: 1,
      dashDirY: 0,
      invulnTimer: 0,
      perfectDodgeFlash: 0,
      contractHeld: false,
      contractDuration: 0,
      fury: 0,
      ultTimer: 0,
      ultKind: null,
      recallTimer: 0,
      killCombo: 0,
      killComboTimer: 0,
      treeCombo: 0,
      treeComboTimer: 0,
      chainsawStacks: 0,
      chainsawTimer: 0,
      dawnAegisUsed: false,
      dawnAegisShieldTimer: 0,
    },
    weapon: {
      id: startWeaponId,
      tier: startWeaponDef.rarity,
      blades: startWeaponDef.baseBlades,
      refineLevel: 0,
      orbitAngle: 0,
      currentRadius: startWeaponDef.orbitRadius,
      overclockTimer: 0,
      overloadedFirstHit: false,
    },
    buildings: createInitialBuildings(),
    trees,
    enemies: [],
    projectiles: [],
    zones: [],
    drops: [],
    relics: [],
    relicChoices: null,
    relicRerollsLeft: rerolls,
    pendingBranch: null,
    nearbyWeapon: null,
    canAscendAtAnvil: false,
    spawnTimer: 0,
    waveBudgetLeft: 0,
    bossSpawnedTonight: false,
    ancientPityCounter: 0,
    treePityCounter: 0,
    nextEntityId: nextId + 100,
    stats: {
      daysCompleted: 0,
      endlessWave: 0,
      elapsedSeconds: 0,
      treesChopped: 0,
      woodCollected: startingWood,
      soulCollected: 0,
      enemiesKilled: 0,
      elitesKilled: 0,
      perfectDodges: 0,
      fallingTreeKills: 0,
      damage: {
        weapon: 0,
        tower: 0,
        trap: 0,
        fallingTree: 0,
        relicAndStatus: 0,
      },
    },
    events: [
      { type: 'codex_unlock', category: 'weapons', id: startWeaponId },
      {
        type: 'banner',
        title: '第 1 天 · 守夜启程',
        subtitle: '深入松林旋砍木材，在黄昏前构建首道防线！',
        tone: 'gold',
      },
    ],
    scoreMultiplier: computeScoreMultiplier(config),
  };

  planNightForecast(state, rng);
  return state;
}

export function equipWeapon(state: RunState, weaponId: WeaponId, rarity: WeaponRarity): void {
  const def = WEAPONS[weaponId];
  const tier = Math.max(def.rarity, rarity) as WeaponRarity;
  state.weapon.id = weaponId;
  state.weapon.tier = tier;
  state.weapon.blades = getBladesForTier(weaponId, tier);
  state.events.push({ type: 'codex_unlock', category: 'weapons', id: weaponId });
  state.events.push({ type: 'ring', x: state.player.x, y: state.player.y, radius: 54, color: def.colorHex });
  state.events.push({
    type: 'float_text',
    x: state.player.x,
    y: state.player.y - 24,
    text: `装备 · ${def.name} (${state.weapon.blades}刃)`,
    color: RARITY_COLORS[tier],
    big: true,
  });
  state.events.push({ type: 'sfx', sound: 'loot_epic' });
}

export function salvageWeaponDrop(state: RunState, rarity: WeaponRarity, x: number, y: number): void {
  const woodGain = 14 + rarity * 12;
  const soulGain = (2 + rarity * 3) + (hasRelic(state, 'salvage_master') ? 6 : 0);
  const refineGain = hasRelic(state, 'salvage_master') ? 2 : 1;

  state.wood += woodGain;
  state.soul += soulGain;
  state.stats.woodCollected += woodGain;
  state.stats.soulCollected += soulGain;
  state.weapon.refineLevel += refineGain;

  state.events.push({
    type: 'float_text',
    x,
    y: y - 14,
    text: `分解 +${woodGain}木 +${soulGain}髓 精炼+${refineGain}`,
    color: '#9ee7b2',
  });
  state.events.push({ type: 'sfx', sound: 'pickup_wood', pitch: 1.15 });
}

export function ascendWeaponAtKeep(state: RunState): boolean {
  const tier = state.weapon.tier;
  if (tier >= 4) return false;
  const cost = ASCENSION_COSTS[tier] ?? 999;
  if (state.soul < cost) return false;

  state.soul -= cost;
  const nextTier = (tier + 1) as WeaponRarity;
  state.weapon.tier = nextTier;
  state.weapon.blades = getBladesForTier(state.weapon.id, nextTier);

  const def = WEAPONS[state.weapon.id];
  state.events.push({ type: 'ring', x: state.player.x, y: state.player.y, radius: 68, color: def.colorHex });
  state.events.push({
    type: 'banner',
    title: `铁砧升阶 · ${def.name} [${RARITY_NAMES[nextTier]}]`,
    subtitle: `环绕武器进化至 ${state.weapon.blades} 把，基础威能大幅跃升！`,
    tone: 'gold',
  });
  state.events.push({ type: 'sfx', sound: 'build_upgrade' });
  return true;
}

export function equipNearbyWeapon(state: RunState): boolean {
  const prompt = state.nearbyWeapon;
  if (!prompt) return false;
  const idx = state.drops.findIndex((d) => d.id === prompt.dropId);
  if (idx === -1) {
    state.nearbyWeapon = null;
    return false;
  }
  state.drops.splice(idx, 1);
  equipWeapon(state, prompt.weaponId, prompt.rarity);
  state.nearbyWeapon = null;
  return true;
}

export function salvageNearbyWeapon(state: RunState): boolean {
  const prompt = state.nearbyWeapon;
  if (!prompt) return false;
  const idx = state.drops.findIndex((d) => d.id === prompt.dropId);
  if (idx === -1) {
    state.nearbyWeapon = null;
    return false;
  }
  state.drops.splice(idx, 1);
  salvageWeaponDrop(state, prompt.rarity, prompt.x, prompt.y);
  state.nearbyWeapon = null;
  return true;
}

export function chooseRelic(state: RunState, relicId: RelicId): boolean {
  if (!state.relicChoices || !state.relicChoices.includes(relicId)) return false;
  applyRelic(state, relicId);
  state.relicChoices = null;
  advanceToNextDay(state);
  return true;
}

export function rerollRelics(state: RunState): boolean {
  if (!state.relicChoices) return false;
  if (state.relicRerollsLeft > 0) {
    state.relicRerollsLeft--;
  } else if (state.soul >= 10) {
    state.soul -= 10;
  } else {
    return false;
  }
  const rng = createRng(state.seed ^ (state.day * 7919) ^ Math.floor(state.time * 1000));
  state.relicChoices = rollRelicChoices(state, rng);
  state.events.push({ type: 'sfx', sound: 'ui_open' });
  return true;
}

export function chooseBranch(state: RunState, branchId: BranchId): boolean {
  return applyBranchChoice(state, branchId);
}

export function startEndlessMode(state: RunState): void {
  if (state.phase !== 'victory') return;
  state.endless = true;
  state.relicChoices = null;
  advanceToNextDay(state);
  state.events.push({
    type: 'banner',
    title: '无尽血月开启！',
    subtitle: '保留全部神兵圣物，迎接永无止境的暗夜狂潮！',
    tone: 'crimson',
  });
}

function advanceToNextDay(state: RunState): void {
  const rng = createRng(state.seed ^ ((state.day + 1) * 104729));
  state.day++;
  if (state.endless) state.stats.endlessWave = state.day - 7;
  state.phase = 'day';
  state.phaseDuration = DAY_DURATION;
  state.phaseTimer = DAY_DURATION;
  state.callNightHoldTimer = 0;

  regrowForestAtDawn(state, rng);
  planNightForecast(state, rng);

  state.events.push({
    type: 'banner',
    title: state.endless ? `无尽第 ${state.day} 天` : `第 ${state.day} 天 · 黎明破晓`,
    subtitle: '森林梯度再生，奇观树已刷新，按雷达预告加固防线！',
    tone: 'emerald',
  });
}

function triggerDawn(state: RunState): void {
  const rng = createRng(state.seed ^ (state.day * 31337));
  state.stats.daysCompleted = Math.max(state.stats.daysCompleted, state.day);

  // Morning sunlight incinerates all remaining non-boss enemies
  for (const e of state.enemies) {
    state.events.push({ type: 'burst', x: e.x, y: e.y, color: 0xffd166, count: 8, speed: 70 });
  }
  state.enemies.length = 0;
  state.projectiles.length = 0;
  state.zones = state.zones.filter((z) => z.fromPlayer);

  // Auto-heal alive buildings (40% standard, 15% with fragile_walls curse)
  const healRatio = state.config.curses.includes('fragile_walls') ? 0.15 : 0.4;
  for (const b of state.buildings) {
    if (b.level > 0 && !b.ruin) {
      b.hp = Math.min(b.maxHp, Math.round(b.hp + b.maxHp * healRatio));
      b.extinguishedTimer = 0;
    }
  }

  // Revive player if down
  if (!state.player.alive) {
    state.player.alive = true;
    state.player.hp = state.player.maxHp;
    state.player.respawnTimer = 0;
  } else {
    healPlayer(state, state.player.maxHp * 0.35);
  }

  state.events.push({ type: 'sfx', sound: 'dawn_sunrise' });

  // Day 7 victory check (when not yet in endless)
  if (state.day === 7 && !state.endless) {
    state.phase = 'victory';
    state.events.push({
      type: 'banner',
      title: '决死黎明 · 守夜凯旋！',
      subtitle: '角冠尸王灰飞烟灭，金色晨光重临暗林！',
      tone: 'gold',
    });
    return;
  }

  state.phase = 'dawn';
  state.phaseDuration = DAWN_DURATION;
  state.phaseTimer = DAWN_DURATION;
  state.relicChoices = rollRelicChoices(state, rng);
}

function transitionToNight(state: RunState, earlyBonusSeconds: number): void {
  const rng = createRng(state.seed ^ (state.day * 6151) ^ 0xaa33);
  const nightDur =
    state.day <= NIGHT_DURATIONS.length
      ? NIGHT_DURATIONS[state.day - 1]!
      : 75;
  state.phase = 'night';
  state.phaseDuration = nightDur;
  state.phaseTimer = nightDur;
  state.callNightHoldTimer = 0;

  if (earlyBonusSeconds > 0.5) {
    const mult = hasRelic(state, 'vanguard_bounty') ? 2 : 1;
    const bonusWood = Math.floor(earlyBonusSeconds * 1.5) * mult;
    const bonusSoul = Math.max(2, Math.floor(earlyBonusSeconds * 0.8) * mult);
    state.wood += bonusWood;
    state.soul += bonusSoul;
    state.stats.woodCollected += bonusWood;
    state.stats.soulCollected += bonusSoul;
    grantFury(state, 25);
    if (hasRelic(state, 'vanguard_bounty')) {
      healPlayer(state, 35);
    }
    state.events.push({
      type: 'float_text',
      x: state.player.x,
      y: state.player.y - 26,
      text: `先手赏金 +${bonusWood}木 +${bonusSoul}髓!`,
      color: '#ffd166',
      big: true,
    });
  }

  beginNightWave(state, rng);
}

function stepDrops(state: RunState, input: InputState, dt: number): void {
  const p = state.player;
  let closestWeapon: RunState['nearbyWeapon'] = null;
  let closestDist = 48;

  for (let i = state.drops.length - 1; i >= 0; i--) {
    const d = state.drops[i]!;
    d.life -= dt;
    if (d.life <= 0) {
      state.drops.splice(i, 1);
      continue;
    }

    // Initial bounce physics
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.vx *= Math.pow(0.04, dt);
    d.vy *= Math.pow(0.04, dt);

    if (!p.alive) continue;
    const dx = p.x - d.x;
    const dy = p.y - d.y;
    const dist = Math.hypot(dx, dy);

    // Weapon smart loot logic
    if (d.kind === 'weapon' && d.weaponId && d.rarity !== undefined) {
      if (dist <= 22) {
        // Strictly lower rarity OR exact duplicate -> auto salvage into wood + soul + refine!
        if (d.rarity < state.weapon.tier || d.weaponId === state.weapon.id) {
          salvageWeaponDrop(state, d.rarity, d.x, d.y);
          state.drops.splice(i, 1);
          continue;
        }
        // Strictly higher rarity -> auto equip seamlessly & expand orbiting blades!
        if (d.rarity > state.weapon.tier) {
          equipWeapon(state, d.weaponId, d.rarity);
          state.drops.splice(i, 1);
          continue;
        }
      }
      if (dist < closestDist) {
        closestDist = dist;
        closestWeapon = {
          dropId: d.id,
          weaponId: d.weaponId,
          rarity: d.rarity,
          x: d.x,
          y: d.y,
        };
      }
      continue;
    }

    // Magnet pull for wood, soul, heal
    const magnetRange = d.kind === 'soul' ? 140 : 120;
    if (dist < magnetRange) d.magnetized = true;
    if (d.magnetized && dist > 0.1) {
      const pullSpeed = 290;
      d.x += (dx / dist) * pullSpeed * dt;
      d.y += (dy / dist) * pullSpeed * dt;
    }

    if (dist <= 16) {
      if (d.kind === 'wood') {
        state.wood += d.amount;
        state.stats.woodCollected += d.amount;
        state.events.push({
          type: 'sfx',
          sound: 'pickup_wood',
          pitch: 1 + Math.min(8, state.player.treeCombo) * 0.03,
        });
      } else if (d.kind === 'soul') {
        state.soul += d.amount;
        state.stats.soulCollected += d.amount;
        state.events.push({ type: 'sfx', sound: 'pickup_soul' });
      } else if (d.kind === 'heal') {
        healPlayer(state, d.amount);
        state.events.push({ type: 'float_text', x: p.x, y: p.y - 16, text: `+${d.amount} HP`, color: '#5ad47a' });
        state.events.push({ type: 'sfx', sound: 'pickup_heal' });
      }
      state.drops.splice(i, 1);
    }
  }

  state.nearbyWeapon = closestWeapon;

  // Handle E / Q weapon prompt or Keep Anvil ascension
  const keep = state.buildings.find((b) => b.kind === 'keep')!;
  const nearKeep = p.alive && Math.hypot(p.x - keep.x, p.y - keep.y) <= keep.interactRadius + 16;
  const nextAscendCost = ASCENSION_COSTS[state.weapon.tier];
  state.canAscendAtAnvil = Boolean(
    nearKeep &&
      !closestWeapon &&
      nextAscendCost !== undefined &&
      state.weapon.tier < 4,
  );

  if (input.interactEquipPressed) {
    if (closestWeapon) {
      equipNearbyWeapon(state);
    } else if (state.canAscendAtAnvil) {
      ascendWeaponAtKeep(state);
    }
  } else if (input.interactSalvagePressed && closestWeapon) {
    salvageNearbyWeapon(state);
  }
}

export function stepRun(state: RunState, input: InputState, rawDt: number): void {
  if (state.phase === 'victory' || state.phase === 'defeat') return;
  // Pause world simulation while choosing Dawn Relic
  if (state.phase === 'dawn' && state.relicChoices && state.relicChoices.length > 0) return;

  // Gentle 0.25x slow-motion while picking Lv2 building specialization branch
  const dt = Math.min(0.05, rawDt) * (state.pendingBranch ? 0.25 : 1.0);
  state.time += dt;
  state.stats.elapsedSeconds += dt;

  const rng = createRng(
    state.seed ^ Math.imul(Math.floor(state.time * 1000) + 1, 2654435761) ^ state.nextEntityId,
  );

  const p = state.player;
  const keep = state.buildings.find((b) => b.kind === 'keep')!;

  // Timers
  if (p.hitFlashTimer > 0) p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
  if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);
  if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  if (p.perfectDodgeFlash > 0) p.perfectDodgeFlash = Math.max(0, p.perfectDodgeFlash - dt);
  if (p.ultTimer > 0) {
    p.ultTimer = Math.max(0, p.ultTimer - dt);
    if (p.ultTimer === 0) p.ultKind = null;
  }
  if (p.dawnAegisShieldTimer > 0) p.dawnAegisShieldTimer = Math.max(0, p.dawnAegisShieldTimer - dt);

  if (p.killComboTimer > 0) {
    p.killComboTimer = Math.max(0, p.killComboTimer - dt);
    if (p.killComboTimer === 0) p.killCombo = 0;
  }
  if (p.treeComboTimer > 0) {
    p.treeComboTimer = Math.max(0, p.treeComboTimer - dt);
    if (p.treeComboTimer === 0) p.treeCombo = 0;
  }
  if (p.chainsawTimer > 0) {
    p.chainsawTimer = Math.max(0, p.chainsawTimer - dt);
    if (p.chainsawTimer === 0) p.chainsawStacks = 0;
  }

  // Player Respawn
  if (!p.alive) {
    p.respawnTimer -= dt;
    if (p.respawnTimer <= 0) {
      p.alive = true;
      p.hp = p.maxHp;
      p.x = keep.x;
      p.y = keep.y + 44;
      p.invulnTimer = 1.5;
      state.events.push({ type: 'ring', x: p.x, y: p.y, radius: 64, color: 0x5ad47a });
      state.events.push({ type: 'float_text', x: p.x, y: p.y - 20, text: '守夜归来!', color: '#5ad47a', big: true });
      state.events.push({ type: 'sfx', sound: 'build_complete' });
    }
  } else {
    // Out-of-combat & Keep aura healing
    p.outOfCombatTimer += dt;
    const distKeep = Math.hypot(p.x - keep.x, p.y - keep.y);
    const keepHeal = distKeep <= (keep.level >= 2 ? 150 : 105) ? (keep.level >= 2 ? 9 : 4.5) : 0;
    const passiveHeal = p.outOfCombatTimer >= 4.0 ? 4.0 : 0;
    if (keepHeal + passiveHeal > 0) {
      healPlayer(state, (keepHeal + passiveHeal) * dt);
    }

    // Orbital modulation (Shift / J) & Centrifugal Overload relic
    const wasContracted = p.contractHeld;
    p.contractHeld = input.contractHeld;
    if (p.contractHeld) {
      p.contractDuration += dt;
    } else {
      if (wasContracted && p.contractDuration >= 1.2 && hasRelic(state, 'centrifugal_overload')) {
        state.weapon.overloadedFirstHit = true;
        state.weapon.overclockTimer = Math.max(state.weapon.overclockTimer, 2.0);
        state.events.push({ type: 'ring', x: p.x, y: p.y, radius: 66, color: 0xff4d6d });
        state.events.push({ type: 'float_text', x: p.x, y: p.y - 22, text: '离心超载!', color: '#ff4d6d' });
      }
      p.contractDuration = 0;
    }
    if (state.weapon.overloadedFirstHit && state.weapon.overclockTimer <= 0) {
      state.weapon.overloadedFirstHit = false;
    }

    // Weapon Ultimate (K / R)
    if (input.ultPressed) {
      triggerWeaponUltimate(state, rng);
    }

    // Recall Beacon (B key, Keep Lv2+)
    if (input.recallPressed && keep.level >= 2 && p.recallTimer === 0 && distKeep > 160) {
      p.recallTimer = RECALL_DURATION;
      state.events.push({ type: 'float_text', x: p.x, y: p.y - 22, text: '回归信标吟唱...', color: '#63dcff' });
      state.events.push({ type: 'sfx', sound: 'ui_open' });
    }
    if (p.recallTimer > 0) {
      if (Math.abs(input.moveX) > 0.1 || Math.abs(input.moveY) > 0.1 || input.dashPressed) {
        p.recallTimer = 0;
      } else {
        p.recallTimer -= dt;
        if (p.recallTimer <= 0) {
          p.recallTimer = 0;
          p.x = keep.x;
          p.y = keep.y + 44;
          state.events.push({ type: 'ring', x: p.x, y: p.y, radius: 60, color: 0x63dcff });
          state.events.push({ type: 'sfx', sound: 'build_upgrade' });
        }
      }
    }

    // Dash trigger
    const moveLen = Math.hypot(input.moveX, input.moveY);
    const nx = moveLen > 0.01 ? input.moveX / moveLen : 0;
    const ny = moveLen > 0.01 ? input.moveY / moveLen : 0;
    if (moveLen > 0.01) {
      p.facingX = nx;
      p.facingY = ny;
    }

    if (input.dashPressed && p.dashCooldown <= 0 && p.dashTimer <= 0) {
      const dashCdTalent = state.config.meta.pureMode ? 0 : (state.config.meta.talents.dash_cooldown ?? 0) * 0.08;
      p.dashTimer = DASH_DURATION;
      p.dashCooldown = DASH_COOLDOWN * Math.max(0.65, 1 - dashCdTalent);
      p.invulnTimer = DASH_DURATION + 0.08;
      p.dashDirX = moveLen > 0.01 ? nx : p.facingX;
      p.dashDirY = moveLen > 0.01 ? ny : p.facingY;
      state.weapon.overclockTimer = Math.max(state.weapon.overclockTimer, 0.42);
      state.events.push({ type: 'sfx', sound: 'dash' });
    }

    // Movement integration
    if (p.dashTimer > 0) {
      p.dashTimer = Math.max(0, p.dashTimer - dt);
      p.vx = p.dashDirX * DASH_SPEED;
      p.vy = p.dashDirY * DASH_SPEED;
      if (hasRelic(state, 'ember_boots') && rng.chance(dt * 24)) {
        state.zones.push({
          id: state.nextEntityId++,
          kind: 'fire_trail',
          x: p.x,
          y: p.y,
          radius: 16,
          damagePerSec: 22,
          life: 3.0,
          maxLife: 3.0,
          fromPlayer: true,
          tickTimer: 0,
        });
      }
    } else {
      let speed = PLAYER_BASE_SPEED;
      if (p.ultTimer > 0 && p.ultKind === 'crimson_chainsaw') speed *= 1.3;
      if (hasRelic(state, 'crimson_harvest') && p.killCombo >= 10) speed *= 1.18;
      if (p.contractHeld) speed *= 0.92;
      p.vx = nx * speed;
      p.vy = ny * speed;
      if (moveLen > 0.01) p.walkPhase += dt * 11;
    }

    const resolved = resolveWorldMovement(
      p.x + p.vx * dt,
      p.y + p.vy * dt,
      p.radius,
      state.trees,
    );
    p.x = resolved.x;
    p.y = resolved.y;
  }

  // Call Night Early (hold F for 0.5s during day/dusk)
  if (state.phase === 'day' || state.phase === 'dusk') {
    if (input.callNightHeld) {
      state.callNightHoldTimer += dt;
      if (state.callNightHoldTimer >= 0.45) {
        transitionToNight(state, state.phaseTimer);
      }
    } else {
      state.callNightHoldTimer = Math.max(0, state.callNightHoldTimer - dt * 2);
    }
  }

  // Core simulation steps
  stepOrbitCombat(state, rng, dt);
  stepFallingTrees(state, rng, dt);
  stepDrops(state, input, dt);
  stepPadInteraction(state, input, dt);
  stepBuildingsCombat(state, rng, dt);
  stepProjectilesAndZones(state, rng, dt);
  stepNightSpawner(state, rng, dt);
  stepEnemies(state, rng, dt);

  // Phase timer transitions
  if (state.phase === 'day' || state.phase === 'dusk') {
    state.phaseTimer -= dt;
    if (state.phase === 'day' && state.phaseTimer <= DUSK_WARNING_SECONDS) {
      state.phase = 'dusk';
      const distCenter = Math.hypot(p.x - WORLD_CENTER, p.y - WORLD_CENTER);
      state.events.push({
        type: 'banner',
        title: '黄昏预警 · 10 秒后入夜',
        subtitle: distCenter > CAMP_RADIUS + 180 ? '你正身处深林！抓紧撤回篝火防线！' : '尸潮即将自雷达标红方向袭来！',
        tone: 'gold',
      });
      state.events.push({ type: 'sfx', sound: 'dusk_bell' });
    }
    if (state.phaseTimer <= 0) {
      transitionToNight(state, 0);
    }
  } else if (state.phase === 'night') {
    state.phaseTimer -= dt;

    // Early victory on Day 7 if Lich King Boss is slain!
    if (state.day === 7 && state.bossSpawnedTonight) {
      const kingAlive = state.enemies.some((e) => e.kind === 'boss_king' && e.hp > 0);
      if (!kingAlive) {
        triggerDawn(state);
        return;
      }
    }

    if (state.phaseTimer <= 0) {
      const bossAlive = state.enemies.some((e) => (e.kind === 'boss_king' || e.kind === 'boss_treant') && e.hp > 0);
      if (bossAlive && state.day === 7) {
        state.phase = 'overtime';
        state.phaseTimer = 0;
        state.events.push({
          type: 'banner',
          title: '加时决死 · 斩杀尸王！',
          subtitle: '已停止刷新小怪！亲手斩杀角冠尸王迎来黎明！',
          tone: 'crimson',
        });
      } else {
        triggerDawn(state);
      }
    }
  } else if (state.phase === 'overtime') {
    const bossAlive = state.enemies.some((e) => e.kind === 'boss_king' && e.hp > 0);
    if (!bossAlive) {
      triggerDawn(state);
    }
  } else if (state.phase === 'dawn') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0 && (!state.relicChoices || state.relicChoices.length === 0)) {
      advanceToNextDay(state);
    }
  }
}

export function calculateFinalScore(state: RunState): { score: number; marks: number } {
  const base =
    state.stats.daysCompleted * 450 +
    state.stats.endlessWave * 650 +
    state.stats.enemiesKilled * 6 +
    state.stats.elitesKilled * 35 +
    state.stats.treesChopped * 4 +
    state.stats.perfectDodges * 45 +
    state.stats.fallingTreeKills * 30 +
    (state.phase === 'victory' ? 2000 : 0);

  const score = Math.round(base * state.scoreMultiplier);
  const marks = Math.max(15, Math.round((score / 75) * getSoulMultiplier(state)));
  return { score, marks };
}
