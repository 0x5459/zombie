import {
  RARITY_COLORS,
  TREE_STATS,
} from './config/constants.ts';
import { ENEMY_DEFS } from './config/enemies.ts';
import {
  getTierDamageMultiplier,
  getWeaponsByRarity,
  WEAPONS,
} from './config/weapons.ts';
import { hasRelic } from './relics.ts';
import type { Rng } from './rng.ts';
import type {
  DamageBreakdown,
  EnemyState,
  RunState,
  TreeState,
  WeaponRarity,
} from './types.ts';

export interface EffectiveOrbitStats {
  blades: number;
  radius: number;
  angularSpeed: number;
  baseDamage: number;
  critChance: number;
  knockback: number;
  armorPierce: number;
}

export function getSoulMultiplier(state: RunState): number {
  let mult = 1.0;
  if (!state.config.meta.pureMode) {
    mult += (state.config.meta.talents.soul_bonus ?? 0) * 0.1;
  }
  if (hasRelic(state, 'soul_siphon')) mult += 0.25;
  if (state.phase === 'night' || state.phase === 'overtime') {
    if (state.nightEvent === 'fog') mult += 0.2;
    if (state.nightEvent === 'bloodmoon') mult *= 2.0;
  }
  return mult;
}

export function getWoodMultiplier(state: RunState): number {
  let mult = 1.0;
  if (state.config.curses.includes('scarce_timber')) mult *= 0.8;
  return mult;
}

export function grantFury(state: RunState, amount: number): void {
  let mult = 1.0;
  const keep = state.buildings.find((b) => b.kind === 'keep');
  if (keep && keep.level >= 3 && !keep.ruin) mult += 0.25;
  if (hasRelic(state, 'cinder_forge')) mult += 0.15;
  if ((state.phase === 'night' || state.phase === 'overtime') && state.nightEvent === 'bloodmoon') {
    mult += 0.3;
  }
  state.player.fury = Math.min(100, state.player.fury + amount * mult);
}

export function healPlayer(state: RunState, amount: number): void {
  if (!state.player.alive || amount <= 0) return;
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + amount);
}

export function getEffectiveOrbitStats(state: RunState): EffectiveOrbitStats {
  const w = state.weapon;
  const def = WEAPONS[w.id];
  const p = state.player;

  let radius = def.orbitRadius + (w.tier - def.rarity) * 2.5;
  let speed = def.orbitSpeed + (w.tier - def.rarity) * 0.22;
  let critChance = 0.08;

  // Orbital contraction (Shift / J)
  if (p.contractHeld) {
    radius *= 0.62;
    speed *= 1.65;
    critChance += 0.2;
  }

  // Dash overclock
  if (w.overclockTimer > 0) {
    radius *= 1.15;
    speed *= 1.4;
  }

  // Centrifugal Overload relic burst
  if (w.overloadedFirstHit) {
    radius *= 1.3;
    critChance = 1.0;
  }

  // Lumber Frenzy relic (+2.5% speed per 10 trees, cap +45%)
  if (hasRelic(state, 'lumber_frenzy')) {
    const bonus = Math.min(0.45, Math.floor(state.stats.treesChopped / 10) * 0.025);
    speed *= 1 + bonus;
  }

  // Crimson Chainsaw stacks
  if (w.id === 'crimson_chainsaw' && p.chainsawStacks > 0) {
    speed *= 1 + Math.min(0.55, p.chainsawStacks * 0.055);
  }

  // Active weapon Ult buffs
  if (p.ultTimer > 0) {
    if (p.ultKind === 'rusty_hatchet') {
      speed *= 2.0;
    } else if (p.ultKind === 'hunter_cleaver') {
      radius *= 1.45;
      speed *= 1.35;
    } else if (p.ultKind === 'crimson_chainsaw') {
      speed *= 1.9;
      radius *= 1.15;
    }
  }

  const tierMult = getTierDamageMultiplier(def.rarity, w.tier);
  const refineMult = 1 + w.refineLevel * 0.03;
  const baseDamage = def.damage * tierMult * refineMult;

  return {
    blades: w.blades,
    radius,
    angularSpeed: speed,
    baseDamage,
    critChance: Math.min(1, critChance),
    knockback: p.ultTimer > 0 && p.ultKind === 'rusty_hatchet' ? def.knockback * 2 : def.knockback,
    armorPierce: def.armorPierce,
  };
}

export function getBladePositions(state: RunState): Array<{ x: number; y: number; angle: number; index: number }> {
  const p = state.player;
  const stats = getEffectiveOrbitStats(state);
  const r = state.weapon.currentRadius;
  const out: Array<{ x: number; y: number; angle: number; index: number }> = [];
  for (let i = 0; i < stats.blades; i++) {
    const angle = state.weapon.orbitAngle + (i * Math.PI * 2) / stats.blades;
    out.push({
      x: p.x + Math.cos(angle) * r,
      y: p.y + Math.sin(angle) * r,
      angle,
      index: i,
    });
  }
  return out;
}

export interface DamageOptions {
  source: keyof DamageBreakdown;
  armorPierce?: number;
  isFire?: boolean;
  isFrost?: boolean;
  isLightning?: boolean;
  isCrit?: boolean;
  knockback?: number;
  fromX?: number;
  fromY?: number;
  allowLifesteal?: boolean;
}

export function applyFreeze(state: RunState, enemy: EnemyState, baseDuration: number): void {
  const def = ENEMY_DEFS[enemy.kind];
  const mult = (hasRelic(state, 'glacial_echo') ? 1.4 : 1.0) * (def.isBoss ? 0.35 : 1.0);
  const dur = baseDuration * mult;
  const wasFrozen = enemy.freezeTimer > 0;
  enemy.freezeTimer = Math.max(enemy.freezeTimer, dur);
  enemy.chillStacks = 0;
  if (!wasFrozen) {
    state.events.push({ type: 'burst', x: enemy.x, y: enemy.y, color: 0x7ee6ff, count: 6, speed: 55 });
    state.events.push({ type: 'sfx', sound: 'frost_freeze' });
    if (hasRelic(state, 'frost_aegis')) {
      healPlayer(state, 3);
      // Heal nearest damaged wall
      let nearestWall = null as (typeof state.buildings)[number] | null;
      let bestDist = Infinity;
      for (const b of state.buildings) {
        if (b.kind === 'wall' && b.level > 0 && !b.ruin && b.hp < b.maxHp) {
          const d = Math.hypot(b.x - enemy.x, b.y - enemy.y);
          if (d < bestDist) {
            bestDist = d;
            nearestWall = b;
          }
        }
      }
      if (nearestWall) {
        nearestWall.hp = Math.min(nearestWall.maxHp, nearestWall.hp + 8);
      }
    }
  }
}

export function applyChill(state: RunState, enemy: EnemyState, stacks = 1): void {
  enemy.chillTimer = 3.5;
  enemy.chillStacks += stacks;
  if (enemy.chillStacks >= 4) {
    applyFreeze(state, enemy, 1.5);
  }
}

export function applyBurn(state: RunState, enemy: EnemyState, dps: number, duration: number): void {
  const mult = hasRelic(state, 'cinder_forge') ? 1.35 : 1.0;
  enemy.burnDps = Math.max(enemy.burnDps, dps * mult);
  enemy.burnTimer = Math.max(enemy.burnTimer, duration);
}

export function damageEnemy(
  state: RunState,
  enemy: EnemyState,
  rawDamage: number,
  opts: DamageOptions,
  rng: Rng,
): number {
  if (enemy.hp <= 0) return 0;

  let dmg = rawDamage;

  // Armor mitigation
  const effArmor = Math.max(0, enemy.armor * (1 - (opts.armorPierce ?? 0)));
  dmg *= 1 - effArmor;

  // Shock vulnerability
  if (enemy.shockTimer > 0) {
    dmg *= hasRelic(state, 'chain_overload') ? 1.35 : 1.2;
  }

  // Oiled fire amplification
  if (opts.isFire && enemy.oiledTimer > 0) {
    dmg *= 1.4;
  }

  // Frost amplification
  if (enemy.freezeTimer > 0 || enemy.chillTimer > 0) {
    if (hasRelic(state, 'glacial_echo')) dmg *= 1.28;
    if (enemy.freezeTimer > 0) dmg *= 1.2;
  }

  // Executioner Edge (<35% HP)
  if (hasRelic(state, 'executioner_edge') && enemy.hp / enemy.maxHp < 0.35) {
    dmg *= 1.45;
  }

  // Crit
  if (opts.isCrit) {
    dmg *= 1.65;
  }

  const finalDmg = Math.max(1, Math.round(dmg));
  enemy.hitFlashTimer = 0.09;

  // Telegraph shield interrupt (Treant harden or King P3 apocalypse)
  if (enemy.telegraphShield > 0) {
    enemy.telegraphShield -= finalDmg;
    if (enemy.telegraphShield <= 0) {
      enemy.telegraphShield = 0;
      enemy.telegraphType = 'none';
      enemy.telegraphTimer = 0;
      enemy.stunTimer = Math.max(enemy.stunTimer, 2.8);
      state.events.push({ type: 'hitstop', ms: 85 });
      state.events.push({ type: 'shake', intensity: 6, durationMs: 260 });
      state.events.push({ type: 'float_text', x: enemy.x, y: enemy.y - 26, text: '破盾打断!', color: '#ffd166', big: true });
      state.events.push({ type: 'sfx', sound: 'boss_break' });
    }
  }

  // Shield absorption (Twin Greataxe bypasses 50% of shield)
  let remaining = finalDmg;
  if (enemy.shield > 0) {
    const bypass = opts.armorPierce ? Math.min(0.5, opts.armorPierce) : 0;
    const toShield = Math.min(enemy.shield, Math.round(remaining * (1 - bypass)));
    enemy.shield -= toShield;
    remaining -= toShield;
  }

  enemy.hp -= remaining;
  state.stats.damage[opts.source] += finalDmg;

  // Lifesteal
  if (opts.allowLifesteal) {
    const ls = WEAPONS[state.weapon.id].lifesteal + (hasRelic(state, 'crimson_harvest') ? 0.04 : 0);
    if (ls > 0) {
      healPlayer(state, Math.max(0.5, finalDmg * ls));
    }
  }

  // Knockback
  if (opts.knockback && opts.fromX !== undefined && opts.fromY !== undefined) {
    const def = ENEMY_DEFS[enemy.kind];
    const resist = def.isBoss ? 0.08 : enemy.kind === 'brute' ? 0.25 : enemy.kind === 'totem' ? 0 : 1.0;
    if (resist > 0) {
      const dx = enemy.x - opts.fromX;
      const dy = enemy.y - opts.fromY;
      const d = Math.hypot(dx, dy) || 1;
      enemy.vx += (dx / d) * opts.knockback * resist;
      enemy.vy += (dy / d) * opts.knockback * resist;
    }
  }

  // Floating damage number (selective for readability)
  if (opts.isCrit || finalDmg >= 40 || opts.source === 'fallingTree' || ENEMY_DEFS[enemy.kind].isBoss) {
    state.events.push({
      type: 'float_text',
      x: enemy.x + rng.range(-6, 6),
      y: enemy.y - enemy.radius - 6,
      text: opts.isCrit ? `${finalDmg}!` : `${finalDmg}`,
      color: opts.isCrit ? '#ffd166' : opts.isFire ? '#ff8b4a' : opts.isFrost ? '#7ee6ff' : opts.isLightning ? '#d48cff' : '#f1f5f9',
      big: Boolean(opts.isCrit || opts.source === 'fallingTree'),
    });
  }

  // Boss phase transitions
  if (enemy.kind === 'boss_king' && enemy.hp > 0) {
    const ratio = enemy.hp / enemy.maxHp;
    if (enemy.bossPhase === 1 && ratio <= 0.6) {
      enemy.bossPhase = 2;
      enemy.shield += 260;
      state.events.push({
        type: 'banner',
        title: '角冠尸王 · 第二阶段',
        subtitle: '血月降临！尸王熄灭外围火把并召唤酸液炮台！',
        tone: 'crimson',
      });
      state.events.push({ type: 'shake', intensity: 7, durationMs: 360 });
      state.events.push({ type: 'sfx', sound: 'boss_phase' });
      // Extinguish 2 towers
      let count = 0;
      for (const b of state.buildings) {
        if (b.kind === 'tower' && b.level > 0 && !b.ruin && count < 2) {
          b.extinguishedTimer = 14;
          count++;
        }
      }
    } else if (enemy.bossPhase === 2 && ratio <= 0.25) {
      enemy.bossPhase = 3;
      enemy.telegraphType = 'apocalypse';
      enemy.telegraphDuration = 3.2;
      enemy.telegraphTimer = 3.2;
      enemy.telegraphShield = 360;
      state.events.push({
        type: 'banner',
        title: '角冠尸王 · 绝命黎明',
        subtitle: '尸王正在蓄力暗夜终焉冲击波！3 秒内打破护盾将其打断！',
        tone: 'crimson',
      });
      state.events.push({ type: 'shake', intensity: 8, durationMs: 420 });
      state.events.push({ type: 'sfx', sound: 'boss_phase' });
    }
  } else if (enemy.kind === 'boss_treant' && enemy.hp > 0 && enemy.bossPhase === 1 && enemy.hp / enemy.maxHp <= 0.5) {
    enemy.bossPhase = 2;
    enemy.telegraphType = 'harden';
    enemy.telegraphDuration = 3.6;
    enemy.telegraphTimer = 3.6;
    enemy.telegraphShield = 220;
    state.events.push({
      type: 'banner',
      title: '朽木瘟疫巨像 · 腐木硬化',
      subtitle: '收缩变轨猛攻或砍树砸中即可打断回血并令其虚弱！',
      tone: 'gold',
    });
    state.events.push({ type: 'sfx', sound: 'boss_phase' });
  }

  if (enemy.hp <= 0) {
    handleEnemyDeath(state, enemy, opts.source, rng);
  }

  return finalDmg;
}

function handleEnemyDeath(
  state: RunState,
  enemy: EnemyState,
  killSource: keyof DamageBreakdown,
  rng: Rng,
): void {
  const def = ENEMY_DEFS[enemy.kind];
  state.stats.enemiesKilled++;
  if (enemy.elite || def.isBoss) state.stats.elitesKilled++;
  if (killSource === 'fallingTree') state.stats.fallingTreeKills++;

  // Combo & pitch escalation
  state.player.killCombo++;
  state.player.killComboTimer = 3.2;
  const furyGain = (def.isBoss ? 35 : enemy.elite ? 12 : 4.5) * (hasRelic(state, 'executioner_edge') ? 1.5 : 1);
  grantFury(state, furyGain);

  if (state.weapon.id === 'crimson_chainsaw') {
    state.player.chainsawStacks = Math.min(10, state.player.chainsawStacks + 1);
    state.player.chainsawTimer = 4.5;
    if (state.player.ultTimer > 0 && state.player.ultKind === 'crimson_chainsaw') {
      state.player.ultTimer = Math.min(6, state.player.ultTimer + 0.35);
    }
  }

  // Soul Ember drops
  const soulMult = getSoulMultiplier(state);
  const rawSoul = def.soulReward * (enemy.elite ? 2.2 : 1) * soulMult;
  let soulAmount = Math.floor(rawSoul) + (rng.chance(rawSoul - Math.floor(rawSoul)) ? 1 : 0);
  if (killSource === 'tower' && hasRelic(state, 'soul_siphon') && rng.chance(0.15)) {
    soulAmount += 2;
  }

  if (soulAmount > 0) {
    state.drops.push({
      id: state.nextEntityId++,
      kind: 'soul',
      x: enemy.x,
      y: enemy.y,
      vx: rng.range(-45, 45),
      vy: rng.range(-55, -20),
      amount: soulAmount,
      life: 24,
      magnetized: false,
    });
  }

  // Elite / Brute / Boss heal orb
  if ((enemy.elite || enemy.kind === 'brute' || def.isBoss) && rng.chance(def.isBoss ? 1 : 0.35)) {
    state.drops.push({
      id: state.nextEntityId++,
      kind: 'heal',
      x: enemy.x + rng.range(-10, 10),
      y: enemy.y + rng.range(-10, 10),
      vx: rng.range(-30, 30),
      vy: rng.range(-40, -15),
      amount: def.isBoss ? 45 : 22,
      life: 24,
      magnetized: false,
    });
  }

  // Elite zombies also have a juicy 32% chance to drop a multi-blade weapon!
  if (enemy.elite && !def.isBoss && rng.chance(0.32)) {
    const eliteRarity: WeaponRarity =
      state.day >= 5 ? (rng.chance(0.45) ? 4 : 3) : state.day >= 3 ? (rng.chance(0.55) ? 3 : 2) : 2;
    spawnWeaponDrop(state, enemy.x + rng.range(-8, 8), enemy.y, eliteRarity, rng);
  }

  // Shadow Totem guaranteed gear drop!
  if (enemy.kind === 'totem') {
    const rarity: WeaponRarity = state.day >= 4 ? (rng.chance(0.5) ? 4 : 3) : 3;
    spawnWeaponDrop(state, enemy.x, enemy.y, rarity, rng);
    state.events.push({
      type: 'banner',
      title: '暗影图腾已粉碎！',
      subtitle: '爆出海量灵髓与高阶武器！',
      tone: 'cyan',
    });
  }

  // Wildfire Spread relic or Lv3 Hellfire Tar Trap death detonation
  const inHellfireTar = state.buildings.some(
    (b) =>
      b.kind === 'trap' &&
      b.branch === 'trap_tar' &&
      b.level >= 3 &&
      !b.ruin &&
      Math.hypot(b.x - enemy.x, b.y - enemy.y) < 38,
  );
  if ((enemy.burnTimer > 0 && hasRelic(state, 'wildfire_spread')) || inHellfireTar) {
    state.events.push({ type: 'ring', x: enemy.x, y: enemy.y, radius: 68, color: 0xff6e3a });
    state.events.push({ type: 'burst', x: enemy.x, y: enemy.y, color: 0xff8a3d, count: 10, speed: 90 });
    for (const other of state.enemies) {
      if (other.id !== enemy.id && other.hp > 0 && Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 68) {
        applyBurn(state, other, 14, 3.5);
        damageEnemy(state, other, 42, { source: 'relicAndStatus', isFire: true }, rng);
      }
    }
  }

  // Boss death celebration
  if (def.isBoss) {
    state.events.push({ type: 'hitstop', ms: 240 });
    state.events.push({ type: 'shake', intensity: 10, durationMs: 550 });
    state.events.push({ type: 'ring', x: enemy.x, y: enemy.y, radius: 130, color: 0xffd166 });
    state.events.push({ type: 'burst', x: enemy.x, y: enemy.y, color: 0xffc83d, count: 32, speed: 150 });
    state.events.push({ type: 'sfx', sound: 'boss_death' });
    if (enemy.kind === 'boss_treant') {
      spawnWeaponDrop(state, enemy.x, enemy.y, 3, rng);
      state.events.push({
        type: 'banner',
        title: '朽木瘟疫巨像已倒下！',
        subtitle: '爆出紫阶秘宝与大量灵髓！',
        tone: 'gold',
      });
    }
  } else {
    state.events.push({ type: 'burst', x: enemy.x, y: enemy.y, color: 0x6b2737, count: 6, speed: 65 });
    state.events.push({
      type: 'sfx',
      sound: 'enemy_die',
      pitch: 1 + Math.min(10, state.player.killCombo) * 0.04,
    });
  }
}

export function triggerLightningChain(
  state: RunState,
  startX: number,
  startY: number,
  firstTarget: EnemyState,
  baseDamage: number,
  jumps: number,
  source: keyof DamageBreakdown,
  rng: Rng,
): void {
  const totalJumps = jumps + (hasRelic(state, 'chain_overload') ? 2 : 0) + (hasRelic(state, 'high_voltage_grid') ? 2 : 0);
  const visited = new Set<number>([firstTarget.id]);
  let prevX = startX;
  let prevY = startY;
  let curr: EnemyState | null = firstTarget;
  let dmg = baseDamage;

  for (let step = 0; step < totalJumps && curr; step++) {
    state.events.push({ type: 'lightning', x1: prevX, y1: prevY, x2: curr.x, y2: curr.y, color: 0xc56cf0 });
    curr.shockTimer = Math.max(curr.shockTimer, 4.0);
    if (step > 0) {
      damageEnemy(state, curr, dmg, { source, isLightning: true }, rng);
    }
    prevX = curr.x;
    prevY = curr.y;
    dmg *= 0.85;

    let bestNext: EnemyState | null = null;
    let bestDist = 118;
    for (const candidate of state.enemies) {
      if (candidate.hp <= 0 || visited.has(candidate.id)) continue;
      const d = Math.hypot(candidate.x - prevX, candidate.y - prevY);
      if (d < bestDist) {
        bestDist = d;
        bestNext = candidate;
      }
    }
    if (bestNext) visited.add(bestNext.id);
    curr = bestNext;
  }

  // High Voltage Grid synergy: if lightning near any Tesla Wall, fire 4 extra arcs!
  if (hasRelic(state, 'high_voltage_grid')) {
    for (const b of state.buildings) {
      if (b.kind === 'wall' && b.branch === 'wall_tesla' && !b.ruin && Math.hypot(b.x - firstTarget.x, b.y - firstTarget.y) < 120) {
        let arcs = 0;
        for (const e of state.enemies) {
          if (e.hp > 0 && arcs < 4 && Math.hypot(e.x - b.x, e.y - b.y) < 150) {
            e.shockTimer = Math.max(e.shockTimer, 4.0);
            state.events.push({ type: 'lightning', x1: b.x, y1: b.y, x2: e.x, y2: e.y, color: 0xe0a6ff });
            damageEnemy(state, e, baseDamage * 0.7, { source: 'relicAndStatus', isLightning: true }, rng);
            arcs++;
          }
        }
        break;
      }
    }
  }

  state.events.push({ type: 'sfx', sound: 'lightning' });
}

export function spawnWeaponDrop(
  state: RunState,
  x: number,
  y: number,
  rarity: WeaponRarity,
  rng: Rng,
): void {
  const pool = getWeaponsByRarity(rarity);
  if (pool.length === 0) return;
  const pick = rng.pick(pool);
  state.drops.push({
    id: state.nextEntityId++,
    kind: 'weapon',
    x,
    y,
    vx: rng.range(-35, 35),
    vy: rng.range(-55, -25),
    amount: 1,
    weaponId: pick.id,
    rarity: pick.rarity,
    life: 45,
    magnetized: false,
  });
  state.events.push({ type: 'ring', x, y, radius: 42, color: pick.colorHex });
  state.events.push({
    type: 'float_text',
    x,
    y: y - 18,
    text: `爆装 · ${pick.name}`,
    color: RARITY_COLORS[pick.rarity],
    big: rarity >= 3,
  });
  state.events.push({ type: 'sfx', sound: rarity >= 3 ? 'loot_epic' : 'loot_rare' });
}

function rollTreeWeaponRarity(state: RunState, kind: TreeState['kind'], rng: Rng): WeaponRarity | null {
  if (kind === 'wonder') {
    // Wonder Shrine Trees always reward high-tier multi-blade weapons!
    return state.day >= 4 ? (rng.chance(0.65) ? 4 : 3) : rng.chance(0.35) ? 4 : 3;
  }

  state.treePityCounter++;
  if (kind === 'ancient') state.ancientPityCounter++;

  // Fast, generous anti-bad-luck pity guarantees rapid multi-blade progression
  if (state.ancientPityCounter >= 5) {
    state.ancientPityCounter = 0;
    return 4; // Guaranteed 4-blade Orange!
  }
  if (state.ancientPityCounter >= 3 && kind === 'ancient') {
    return rng.chance(0.4) ? 4 : 3; // Guaranteed 3–4 blade Purple/Orange!
  }
  if (state.treePityCounter >= 18 && state.weapon.tier < 2) {
    state.treePityCounter = 0;
    return 2; // Guaranteed Blue (2–3 blades)
  }
  if (state.treePityCounter >= 8 && state.weapon.tier < 1) {
    state.treePityCounter = 0;
    return 1; // Guaranteed Green (2 blades) early in Day 1!
  }

  const dropChance = TREE_STATS[kind].dropChance;
  if (!rng.chance(dropChance)) return null;

  state.treePityCounter = 0;
  if (kind === 'pine') {
    return rng.chance(0.65) ? 1 : 2;
  }
  if (kind === 'oak') {
    const r = rng.next();
    if (r < 0.25) return 3;
    if (r < 0.7) return 2;
    return 1;
  }
  // Outer Ancient Spirit Tree: high-risk high-reward 3–4 blade loot fountain (no Day-5 hard lock!)
  const roll = rng.next();
  const orangeChance = state.day >= 4 ? 0.42 : 0.22;
  if (roll < orangeChance) return 4;
  if (roll < 0.85) return 3;
  return 2;
}

export function toppleTree(
  state: RunState,
  tree: TreeState,
  pushDirX: number,
  pushDirY: number,
  rng: Rng,
): void {
  if (!tree.alive) return;
  const stats = TREE_STATS[tree.kind];
  tree.alive = false;
  state.stats.treesChopped++;

  const len = Math.hypot(pushDirX, pushDirY) || 1;
  const dirX = pushDirX / len;
  const dirY = pushDirY / len;
  const isWoodcutter = state.weapon.id === 'iron_woodcutter';
  const isBurning =
    hasRelic(state, 'blazing_timber') ||
    WEAPONS[state.weapon.id].archetypes.includes('fire');

  tree.falling = {
    dirX,
    dirY,
    timer: 0,
    duration: 0.44,
    length: stats.fallLength * (isWoodcutter ? 1.25 : 1),
    damage: Math.round(stats.fallDamage * (isWoodcutter ? 1.25 : 1)),
    stun: stats.fallStun,
    burning: isBurning,
    ancientBurst: tree.kind === 'ancient' || tree.kind === 'wonder',
    hitEnemyIds: [],
  };

  // Combo & pitch escalation
  state.player.treeCombo++;
  state.player.treeComboTimer = 3.0;
  grantFury(state, tree.kind === 'ancient' || tree.kind === 'wonder' ? 9 : 3.2);

  // Spawn wood chunks
  const woodMult = getWoodMultiplier(state);
  const comboBonus = state.player.treeCombo >= 5 ? 1.15 : 1.0;
  const totalWood = Math.max(1, Math.round(stats.wood * woodMult * comboBonus));
  const chunks = tree.kind === 'pine' ? 2 : tree.kind === 'oak' ? 3 : 4;
  const perChunk = Math.max(1, Math.floor(totalWood / chunks));
  let remainder = totalWood - perChunk * chunks;

  for (let i = 0; i < chunks; i++) {
    const amt = perChunk + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder--;
    state.drops.push({
      id: state.nextEntityId++,
      kind: 'wood',
      x: tree.x + rng.range(-8, 8),
      y: tree.y + rng.range(-8, 8),
      vx: rng.range(-55, 55),
      vy: rng.range(-65, -20),
      amount: amt,
      life: 30,
      magnetized: false,
    });
  }

  // Spawn soul embers for oak / ancient / wonder
  if (stats.soulChance > 0 && rng.chance(stats.soulChance)) {
    const rawSoul = rng.int(stats.soulMin, stats.soulMax) * getSoulMultiplier(state);
    const amount = Math.max(1, Math.round(rawSoul));
    state.drops.push({
      id: state.nextEntityId++,
      kind: 'soul',
      x: tree.x,
      y: tree.y - 6,
      vx: rng.range(-40, 40),
      vy: rng.range(-60, -25),
      amount,
      life: 30,
      magnetized: false,
    });
  }

  // Possible weapon drop
  const dropRarity = rollTreeWeaponRarity(state, tree.kind, rng);
  if (dropRarity !== null) {
    spawnWeaponDrop(state, tree.x, tree.y - 4, dropRarity, rng);
  }

  state.events.push({
    type: 'burst',
    x: tree.x,
    y: tree.y - 10,
    color: tree.kind === 'ancient' ? 0xb65cf2 : tree.kind === 'wonder' ? 0xffd166 : 0x5c8a56,
    count: tree.kind === 'pine' ? 7 : 11,
    speed: 75,
  });
  state.events.push({
    type: 'sfx',
    sound: 'tree_fall',
    pitch: 1 + Math.min(8, state.player.treeCombo) * 0.035,
  });
}

export function triggerWeaponUltimate(state: RunState, rng: Rng): boolean {
  const p = state.player;
  if (!p.alive || p.fury < 100) return false;

  const wId = state.weapon.id;
  const def = WEAPONS[wId];
  p.fury = 0;
  p.ultKind = wId;

  state.events.push({ type: 'hitstop', ms: 70 });
  state.events.push({ type: 'shake', intensity: 6.5, durationMs: 280 });
  state.events.push({
    type: 'float_text',
    x: p.x,
    y: p.y - 26,
    text: `觉醒 · ${def.ultName}!`,
    color: RARITY_COLORS[state.weapon.tier],
    big: true,
  });
  state.events.push({ type: 'sfx', sound: 'ult_cast' });

  if (wId === 'rusty_hatchet') {
    p.ultTimer = 3.2;
    state.events.push({ type: 'ring', x: p.x, y: p.y, radius: 90, color: 0xe2e8f0 });
  } else if (wId === 'iron_woodcutter') {
    p.ultTimer = 1.0;
    state.events.push({ type: 'ring', x: p.x, y: p.y, radius: 145, color: 0x5ad47a });
    for (const t of state.trees) {
      if (!t.alive || t.kind === 'ancient' || t.kind === 'wonder') continue;
      const dx = t.x - p.x;
      const dy = t.y - p.y;
      if (Math.hypot(dx, dy) <= 145) {
        toppleTree(state, t, dx, dy, rng);
      }
    }
  } else if (wId === 'hunter_cleaver') {
    p.ultTimer = 3.5;
    state.events.push({ type: 'ring', x: p.x, y: p.y, radius: 110, color: 0xff4d6d });
  } else if (wId === 'twin_greataxe') {
    p.ultTimer = 1.2;
    state.events.push({ type: 'ring', x: p.x, y: p.y, radius: 135, color: 0x4da8ff });
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      if (Math.hypot(e.x - p.x, e.y - p.y) <= 135) {
        e.shield = 0;
        e.stunTimer = Math.max(e.stunTimer, 2.2);
        damageEnemy(state, e, 130, { source: 'weapon', armorPierce: 1, isCrit: true, knockback: 180, fromX: p.x, fromY: p.y }, rng);
      }
    }
  } else if (wId === 'frost_battleaxe') {
    p.ultTimer = 1.5;
    state.events.push({ type: 'ring', x: p.x, y: p.y, radius: 180, color: 0x6ce5ff });
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      if (Math.hypot(e.x - p.x, e.y - p.y) <= 180) {
        applyFreeze(state, e, 2.5);
        damageEnemy(state, e, 75, { source: 'weapon', isFrost: true }, rng);
      }
    }
  } else if (wId === 'flame_greataxe') {
    p.ultTimer = 1.6;
    state.events.push({ type: 'ring', x: p.x, y: p.y, radius: 160, color: 0xff6e3a });
    state.zones.push({
      id: state.nextEntityId++,
      kind: 'lava_pool',
      x: p.x,
      y: p.y,
      radius: 90,
      damagePerSec: 44,
      life: 4.5,
      maxLife: 4.5,
      fromPlayer: true,
      tickTimer: 0,
    });
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      if (Math.hypot(e.x - p.x, e.y - p.y) <= 165) {
        applyBurn(state, e, 28, 5.0);
        damageEnemy(state, e, 110, { source: 'weapon', isFire: true, isCrit: true }, rng);
      }
    }
  } else if (wId === 'thunder_halberd') {
    p.ultTimer = 1.6;
    const targets = state.enemies
      .filter((e) => e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) < 340)
      .sort((a, b) => b.hp - a.hp);
    for (let i = 0; i < 12 && targets.length > 0; i++) {
      const target = targets[i % targets.length]!;
      if (target.hp <= 0) continue;
      state.events.push({ type: 'lightning', x1: target.x + rng.range(-18, 18), y1: target.y - 160, x2: target.x, y2: target.y, color: 0xd48cff });
      target.shockTimer = Math.max(target.shockTimer, 5.0);
      damageEnemy(state, target, 85, { source: 'weapon', isLightning: true, isCrit: i < 3 }, rng);
    }
    state.events.push({ type: 'sfx', sound: 'lightning' });
  } else if (wId === 'crimson_chainsaw') {
    p.ultTimer = 5.0;
    p.chainsawStacks = 10;
    p.chainsawTimer = 6.0;
    state.events.push({ type: 'ring', x: p.x, y: p.y, radius: 100, color: 0xff3b5c });
  } else if (wId === 'sunburst_halberd') {
    p.ultTimer = 6.0;
    state.zones.push({
      id: state.nextEntityId++,
      kind: 'sun_orb',
      x: p.x,
      y: p.y,
      radius: 170,
      damagePerSec: 60,
      life: 6.0,
      maxLife: 6.0,
      fromPlayer: true,
      tickTimer: 0,
    });
    state.events.push({ type: 'ring', x: p.x, y: p.y, radius: 170, color: 0xffc83d });
  }

  return true;
}

export function stepOrbitCombat(state: RunState, rng: Rng, dt: number): void {
  const p = state.player;
  if (!p.alive) return;

  const stats = getEffectiveOrbitStats(state);
  const wDef = WEAPONS[state.weapon.id];

  // Smoothly interpolate current orbit radius for juicy contraction/expansion
  state.weapon.currentRadius += (stats.radius - state.weapon.currentRadius) * Math.min(1, dt * 14);
  state.weapon.orbitAngle = (state.weapon.orbitAngle + stats.angularSpeed * dt) % (Math.PI * 2);

  if (state.weapon.overclockTimer > 0) {
    state.weapon.overclockTimer = Math.max(0, state.weapon.overclockTimer - dt);
  }

  const blades = getBladePositions(state);
  const bladeHitRadius = wDef.id === 'twin_greataxe' || wDef.id === 'sunburst_halberd' ? 16 : 12.5;

  // Fire trail drop for Flame Greataxe / Sunburst Halberd
  if ((wDef.id === 'flame_greataxe' || wDef.id === 'sunburst_halberd') && rng.chance(dt * 4.5)) {
    const b0 = blades[0];
    if (b0) {
      state.zones.push({
        id: state.nextEntityId++,
        kind: 'fire_trail',
        x: b0.x,
        y: b0.y,
        radius: 14,
        damagePerSec: 16,
        life: 2.2,
        maxLife: 2.2,
        fromPlayer: true,
        tickTimer: 0,
      });
    }
  }

  // Permafrost aura relic slows nearby enemies
  if (hasRelic(state, 'permafrost_aura')) {
    const auraR = state.weapon.currentRadius + 24;
    for (const e of state.enemies) {
      if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= auraR) {
        if (rng.chance(dt * 1.4)) applyChill(state, e, 1);
      }
    }
  }

  // Storm Caller relic: every ~4s strike highest HP visible enemy
  if (hasRelic(state, 'storm_caller') && Math.floor(state.time / 4) !== Math.floor((state.time - dt) / 4)) {
    let best: EnemyState | null = null;
    for (const e of state.enemies) {
      if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) < 280) {
        if (!best || e.hp > best.hp) best = e;
      }
    }
    if (best) {
      state.events.push({ type: 'lightning', x1: best.x, y1: best.y - 140, x2: best.x, y2: best.y, color: 0xa36bff });
      best.shockTimer = Math.max(best.shockTimer, 4);
      damageEnemy(state, best, 75, { source: 'relicAndStatus', isLightning: true }, rng);
      state.events.push({ type: 'sfx', sound: 'lightning' });
    }
  }

  // Blade vs Trees
  const treeSwingCooldown = wDef.id === 'crimson_chainsaw' ? 0.14 : 0.22;
  for (const tree of state.trees) {
    if (!tree.alive) continue;
    if (tree.hitShakeTimer > 0) tree.hitShakeTimer = Math.max(0, tree.hitShakeTimer - dt);
    if (tree.hitFlashTimer > 0) tree.hitFlashTimer = Math.max(0, tree.hitFlashTimer - dt);

    // Quick coarse cull
    const dxP = tree.x - p.x;
    const dyP = tree.y - p.y;
    const maxReach = state.weapon.currentRadius + bladeHitRadius + tree.radius + 8;
    if (dxP * dxP + dyP * dyP > maxReach * maxReach) continue;

    if (tree.hitShakeTimer > treeSwingCooldown * 0.5) continue;

    for (const blade of blades) {
      const dx = tree.x - blade.x;
      const dy = tree.y - blade.y;
      const hitDist = bladeHitRadius + tree.radius;
      if (dx * dx + dy * dy <= hitDist * hitDist) {
        const treeDmg = stats.baseDamage * wDef.treeBonus;
        tree.hp -= treeDmg;
        tree.hitShakeTimer = treeSwingCooldown;
        tree.hitFlashTimer = 0.08;
        state.events.push({
          type: 'burst',
          x: tree.x,
          y: tree.y - 6,
          color: tree.kind === 'ancient' ? 0xc56cf0 : 0x8f6448,
          count: 3,
          speed: 48,
        });
        state.events.push({ type: 'sfx', sound: 'chop', pitch: rng.range(0.92, 1.08) });

        if (tree.hp <= 0) {
          toppleTree(state, tree, tree.x - p.x, tree.y - p.y, rng);
        }
        break;
      }
    }
  }

  // Blade vs Enemies
  const enemyHitCooldown = wDef.id === 'crimson_chainsaw' ? 0.14 : 0.26;
  for (const enemy of state.enemies) {
    if (enemy.hp <= 0) continue;

    // Decay per-blade cooldowns
    for (const key of Object.keys(enemy.hitCooldownByBlade)) {
      const idx = Number(key);
      const rem = (enemy.hitCooldownByBlade[idx] ?? 0) - dt;
      if (rem <= 0) delete enemy.hitCooldownByBlade[idx];
      else enemy.hitCooldownByBlade[idx] = rem;
    }

    const dxP = enemy.x - p.x;
    const dyP = enemy.y - p.y;
    const maxReach = state.weapon.currentRadius + bladeHitRadius + enemy.radius + 10;
    if (dxP * dxP + dyP * dyP > maxReach * maxReach) continue;

    for (const blade of blades) {
      if ((enemy.hitCooldownByBlade[blade.index] ?? 0) > 0) continue;
      const dx = enemy.x - blade.x;
      const dy = enemy.y - blade.y;
      const hitDist = bladeHitRadius + enemy.radius;
      if (dx * dx + dy * dy <= hitDist * hitDist) {
        enemy.hitCooldownByBlade[blade.index] = enemyHitCooldown;

        let critChance = stats.critChance;
        if (wDef.id === 'hunter_cleaver' && enemy.bleedStacks > 0) critChance += 0.2;
        const isCrit = rng.chance(critChance);

        const dealt = damageEnemy(
          state,
          enemy,
          stats.baseDamage,
          {
            source: 'weapon',
            armorPierce: stats.armorPierce,
            isFire: wDef.archetypes.includes('fire'),
            isFrost: wDef.archetypes.includes('frost'),
            isLightning: wDef.archetypes.includes('lightning'),
            isCrit,
            knockback: stats.knockback,
            fromX: p.x,
            fromY: p.y,
            allowLifesteal: true,
          },
          rng,
        );

        grantFury(state, 1.4);
        state.events.push({ type: 'sfx', sound: 'blade_hit', pitch: rng.range(0.95, 1.1) });

        // Weapon-specific status hooks
        if (enemy.hp > 0) {
          if (wDef.id === 'hunter_cleaver' || wDef.id === 'crimson_chainsaw') {
            enemy.bleedStacks = Math.min(6, enemy.bleedStacks + 1);
            enemy.bleedTimer = 4.0;
            if (p.ultTimer > 0 && p.ultKind === 'hunter_cleaver') {
              grantFury(state, 4);
              healPlayer(state, 2);
            }
          }
          if (wDef.archetypes.includes('frost')) {
            applyChill(state, enemy, 1);
          }
          if (wDef.archetypes.includes('fire')) {
            applyBurn(state, enemy, wDef.id === 'sunburst_halberd' ? 22 : 16, 4.0);
          }
          if (wDef.archetypes.includes('lightning')) {
            triggerLightningChain(state, blade.x, blade.y, enemy, dealt * 0.55, 3, 'weapon', rng);
          }
          // Sunburst Halberd dual burn + shock overload explosion!
          if (wDef.id === 'sunburst_halberd' && enemy.burnTimer > 0 && enemy.shockTimer > 0) {
            state.events.push({ type: 'ring', x: enemy.x, y: enemy.y, radius: 52, color: 0xffd166 });
            damageEnemy(state, enemy, 38, { source: 'relicAndStatus', isFire: true, isLightning: true }, rng);
          }
        }
      }
    }
  }
}

function distPointToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const abx = bx - ax;
  const aby = by - ay;
  const apx = px - ax;
  const apy = py - ay;
  const abLenSq = abx * abx + aby * aby;
  const t = abLenSq > 0 ? Math.max(0, Math.min(1, (apx * abx + apy * aby) / abLenSq)) : 0;
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  return Math.hypot(px - cx, py - cy);
}

export function stepFallingTrees(state: RunState, rng: Rng, dt: number): void {
  for (const tree of state.trees) {
    if (!tree.falling) continue;
    const f = tree.falling;
    f.timer += dt;

    // Impact window during the second half of the fall (when trunk slams ground)
    if (f.timer >= f.duration * 0.45 && f.timer <= f.duration) {
      const endX = tree.x + f.dirX * f.length;
      const endY = tree.y + f.dirY * f.length;
      const hitWidth = tree.kind === 'ancient' ? 18 : 14;

      for (const enemy of state.enemies) {
        if (enemy.hp <= 0 || f.hitEnemyIds.includes(enemy.id)) continue;
        const d = distPointToSegment(enemy.x, enemy.y, tree.x, tree.y, endX, endY);
        if (d <= hitWidth + enemy.radius) {
          f.hitEnemyIds.push(enemy.id);

          let dmg = f.damage;
          const shatterCombo = enemy.freezeTimer > 0 && hasRelic(state, 'shatter_lumberjack');
          if (shatterCombo) {
            dmg *= 3.0;
            // Spray 6 ice shards!
            for (let k = 0; k < 6; k++) {
              const ang = (k / 6) * Math.PI * 2;
              state.projectiles.push({
                id: state.nextEntityId++,
                kind: 'ice_shard',
                fromPlayer: true,
                x: enemy.x,
                y: enemy.y,
                vx: Math.cos(ang) * 210,
                vy: Math.sin(ang) * 210,
                targetX: enemy.x + Math.cos(ang) * 120,
                targetY: enemy.y + Math.sin(ang) * 120,
                damage: 45,
                radius: 6,
                pierceLeft: 2,
                life: 0.65,
                maxLife: 0.65,
                shocked: false,
                frost: true,
                hitIds: [enemy.id],
              });
            }
          }

          damageEnemy(
            state,
            enemy,
            dmg,
            {
              source: 'fallingTree',
              armorPierce: 0.4,
              isFire: f.burning,
              isFrost: shatterCombo,
              isCrit: true,
              knockback: 90,
              fromX: tree.x,
              fromY: tree.y,
            },
            rng,
          );

          enemy.stunTimer = Math.max(enemy.stunTimer, f.stun);
          if (f.burning) applyBurn(state, enemy, 20, 4.0);

          // Falling tree directly interrupts Treant boss harden!
          if (enemy.kind === 'boss_treant' && enemy.telegraphType === 'harden') {
            enemy.telegraphShield = 0;
            enemy.telegraphType = 'none';
            enemy.telegraphTimer = 0;
            enemy.stunTimer = Math.max(enemy.stunTimer, 3.2);
            state.events.push({ type: 'float_text', x: enemy.x, y: enemy.y - 28, text: '倒木破防!', color: '#ffd166', big: true });
          }

          state.events.push({ type: 'hitstop', ms: 45 });
          state.events.push({ type: 'shake', intensity: 4.5, durationMs: 180 });
        }
      }
    }

    if (f.timer >= f.duration) {
      if (f.ancientBurst) {
        const endX = tree.x + f.dirX * f.length;
        const endY = tree.y + f.dirY * f.length;
        state.events.push({ type: 'ring', x: endX, y: endY, radius: 55, color: 0xc56cf0 });
      }
      tree.falling = null;
    }
  }
}
