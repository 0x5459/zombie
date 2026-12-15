import {
  CAMP_RADIUS,
  DIFFICULTY_META,
  WORLD_CENTER,
} from './config/constants.ts';
import { ENEMY_DEFS, NIGHT_EVENT_META } from './config/enemies.ts';
import {
  damageEnemy,
  grantFury,
  healPlayer,
} from './combat.ts';
import { damageBuilding } from './defense.ts';
import { hasRelic } from './relics.ts';
import type { Rng } from './rng.ts';
import type {
  BuildingState,
  CardinalDir,
  EnemyKind,
  EnemyState,
  NightEventId,
  RunState,
} from './types.ts';

const ALL_LANES: readonly CardinalDir[] = ['N', 'S', 'E', 'W'];

export function planNightForecast(state: RunState, rng: Rng): void {
  const day = state.day;
  const laneCount = day === 1 ? 1 : day === 2 ? 2 : day === 3 ? 3 : day === 4 ? 2 : 4;
  state.attackLanes = rng.shuffle(ALL_LANES).slice(0, laneCount);

  if (day === 1) {
    state.nightEvent = 'calm';
  } else if (day === 7) {
    state.nightEvent = 'bloodmoon';
  } else {
    const events: NightEventId[] = ['calm', 'fog', 'bloodmoon', 'totems'];
    state.nightEvent = rng.pick(events);
  }
}

function getLaneSpawnPos(lane: CardinalDir, rng: Rng, dist = 740): { x: number; y: number } {
  const jitter = rng.range(-130, 130);
  if (lane === 'N') return { x: WORLD_CENTER + jitter, y: WORLD_CENTER - dist };
  if (lane === 'S') return { x: WORLD_CENTER + jitter, y: WORLD_CENTER + dist };
  if (lane === 'W') return { x: WORLD_CENTER - dist, y: WORLD_CENTER + jitter };
  return { x: WORLD_CENTER + dist, y: WORLD_CENTER + jitter };
}

export function spawnEnemy(
  state: RunState,
  kind: EnemyKind,
  x: number,
  y: number,
  lane: CardinalDir,
  elite = false,
): EnemyState {
  const def = ENEMY_DEFS[kind];
  const diff = DIFFICULTY_META[state.config.difficulty];
  const dayScale = 1 + (state.day - 1) * 0.14 + (state.endless ? (state.day - 7) * 0.18 : 0);

  let hpMult = diff.enemyHpMult * dayScale * (elite ? 1.85 : 1);
  if ((kind === 'brute' || def.isBoss) && state.config.curses.includes('raging_brutes')) {
    hpMult *= 1.25;
  }

  let speedMult = 1.0;
  if (state.config.curses.includes('swift_horde')) speedMult *= 1.15;
  if (state.nightEvent === 'bloodmoon') speedMult *= 1.18;

  const maxHp = Math.round(def.hp * hpMult);
  const maxShield = Math.round(def.shield * diff.enemyHpMult * (elite ? 1.5 : 1));
  const dmg = Math.round(def.damage * diff.enemyDmgMult * (1 + (state.day - 1) * 0.08) * (elite ? 1.35 : 1));

  const enemy: EnemyState = {
    id: state.nextEntityId++,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: def.radius * (elite ? 1.15 : 1),
    hp: maxHp,
    maxHp,
    shield: maxShield,
    maxShield,
    armor: def.armor,
    speed: def.speed * speedMult,
    damage: dmg,
    elite,
    lane,
    facingX: x < WORLD_CENTER ? 1 : -1,
    walkPhase: 0,
    attackCooldown: 0.4,
    specialCooldown: 3.0,
    hitFlashTimer: 0,
    hitCooldownByBlade: {},
    burnTimer: 0,
    burnDps: 0,
    oiledTimer: 0,
    chillStacks: 0,
    chillTimer: 0,
    freezeTimer: 0,
    shockTimer: 0,
    bleedStacks: 0,
    bleedTimer: 0,
    stunTimer: 0,
    bossPhase: 1,
    telegraphType: 'none',
    telegraphTimer: 0,
    telegraphDuration: 0,
    telegraphX: x,
    telegraphY: y,
    telegraphShield: 0,
    chargeDirX: 0,
    chargeDirY: 0,
    chargeRemaining: 0,
  };

  state.enemies.push(enemy);
  state.events.push({ type: 'codex_unlock', category: 'enemies', id: kind });
  return enemy;
}

export function beginNightWave(state: RunState, rng: Rng): void {
  const diff = DIFFICULTY_META[state.config.difficulty];
  const baseBudget = [18, 30, 44, 54, 72, 92, 110][Math.min(6, state.day - 1)]!;
  const endlessExtra = state.day > 7 ? (state.day - 7) * 32 : 0;
  state.waveBudgetLeft = Math.round((baseBudget + endlessExtra) * diff.spawnMult);
  state.spawnTimer = 0.8;
  state.bossSpawnedTonight = false;

  const evt = NIGHT_EVENT_META[state.nightEvent];
  state.events.push({
    type: 'banner',
    title: `第 ${state.day} 晚 · ${evt.name}`,
    subtitle: evt.desc,
    tone: state.nightEvent === 'bloodmoon' ? 'crimson' : 'cyan',
  });
  state.events.push({ type: 'sfx', sound: 'night_horn' });

  // Spawn 2 Shadow Totems in mid-forest if nightEvent is 'totems'
  if (state.nightEvent === 'totems') {
    for (let i = 0; i < 2; i++) {
      const ang = rng.range(0, Math.PI * 2);
      const r = rng.range(360, 490);
      spawnEnemy(
        state,
        'totem',
        WORLD_CENTER + Math.cos(ang) * r,
        WORLD_CENTER + Math.sin(ang) * r,
        state.attackLanes[0] ?? 'N',
        false,
      );
    }
  }
}

function pickWaveEnemyKind(day: number, rng: Rng): EnemyKind {
  const r = rng.next();
  if (day === 1) return r < 0.78 ? 'walker' : 'runner';
  if (day === 2) return r < 0.55 ? 'walker' : r < 0.82 ? 'runner' : 'brute';
  if (day === 3) {
    if (r < 0.36) return 'walker';
    if (r < 0.58) return 'runner';
    if (r < 0.76) return 'brute';
    if (r < 0.9) return 'spitter';
    return 'shaman';
  }
  if (day === 4) {
    if (r < 0.3) return 'walker';
    if (r < 0.54) return 'runner';
    if (r < 0.72) return 'brute';
    if (r < 0.86) return 'spitter';
    return 'shaman';
  }
  // Day 5+ full roster including stalkers
  if (r < 0.24) return 'walker';
  if (r < 0.44) return 'runner';
  if (r < 0.62) return 'brute';
  if (r < 0.76) return 'spitter';
  if (r < 0.88) return 'shaman';
  return 'stalker';
}

export function stepNightSpawner(state: RunState, rng: Rng, dt: number): void {
  if (state.phase !== 'night') return;

  // Spawn Night 4 Mid-Boss or Night 7 Final Boss early in the night
  const elapsed = state.phaseDuration - state.phaseTimer;
  if (!state.bossSpawnedTonight && elapsed >= 4.0) {
    if (state.day === 4) {
      state.bossSpawnedTonight = true;
      const lane = state.attackLanes[0] ?? 'N';
      const pos = getLaneSpawnPos(lane, rng, 640);
      spawnEnemy(state, 'boss_treant', pos.x, pos.y, lane, false);
      state.events.push({
        type: 'banner',
        title: '中阶 Boss 降临 · 朽木瘟疫巨像',
        subtitle: '躲避根须震地！半血硬化蓄力时用倒木或变轨爆发打断！',
        tone: 'crimson',
      });
      state.events.push({ type: 'shake', intensity: 8, durationMs: 420 });
      state.events.push({ type: 'sfx', sound: 'boss_spawn' });
    } else if (state.day === 7 || (state.endless && state.day % 3 === 1)) {
      state.bossSpawnedTonight = true;
      const lane = state.attackLanes[0] ?? 'N';
      const pos = getLaneSpawnPos(lane, rng, 640);
      spawnEnemy(state, 'boss_king', pos.x, pos.y, lane, false);
      state.events.push({
        type: 'banner',
        title: '终局决战 · 角冠尸王降临',
        subtitle: '亲手斩杀角冠尸王即可迎来决死黎明！',
        tone: 'crimson',
      });
      state.events.push({ type: 'shake', intensity: 9, durationMs: 500 });
      state.events.push({ type: 'sfx', sound: 'boss_spawn' });
    }
  }

  // Outer-forest Push-Your-Luck night ambush: staying deep outside camp spawns Stalkers!
  const playerDistCenter = Math.hypot(state.player.x - WORLD_CENTER, state.player.y - WORLD_CENTER);
  if (state.player.alive && playerDistCenter > CAMP_RADIUS + 230 && rng.chance(dt * 0.28)) {
    const ang = rng.range(0, Math.PI * 2);
    const sx = state.player.x + Math.cos(ang) * 195;
    const sy = state.player.y + Math.sin(ang) * 195;
    spawnEnemy(state, 'stalker', sx, sy, 'N', false);
    state.events.push({ type: 'float_text', x: state.player.x, y: state.player.y - 24, text: '暗林伏击!', color: '#ff595e' });
  }

  // Regular budget wave spawning
  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0 && state.waveBudgetLeft > 0) {
    const batchSize = Math.min(state.day >= 5 ? 5 : 3, Math.max(1, Math.ceil(state.waveBudgetLeft * 0.14)));
    for (let i = 0; i < batchSize && state.waveBudgetLeft > 0; i++) {
      const kind = pickWaveEnemyKind(state.day, rng);
      const lane = rng.pick(state.attackLanes);
      const pos = getLaneSpawnPos(lane, rng, rng.range(590, 740));
      const elite = state.day >= 3 && kind !== 'walker' && rng.chance(state.day >= 6 ? 0.24 : 0.12);
      spawnEnemy(state, kind, pos.x, pos.y, lane, elite);
      state.waveBudgetLeft -= ENEMY_DEFS[kind].budgetCost * (elite ? 1.8 : 1);
    }
    const remainingRatio = Math.max(0.25, state.phaseTimer / state.phaseDuration);
    state.spawnTimer = Math.max(1.1, 2.5 * remainingRatio);
  }
}

export function triggerPerfectDodge(state: RunState, rng: Rng): void {
  const p = state.player;
  if (p.perfectDodgeFlash > 0) return;

  p.perfectDodgeFlash = 0.65;
  p.dashCooldown = 0;
  state.stats.perfectDodges++;
  grantFury(state, hasRelic(state, 'thunder_dodge') ? 25 : 14);

  state.events.push({ type: 'hitstop', ms: 80 });
  state.events.push({ type: 'shake', intensity: 4.5, durationMs: 180 });
  state.events.push({ type: 'ring', x: p.x, y: p.y, radius: 78, color: 0xffd166 });
  state.events.push({ type: 'float_text', x: p.x, y: p.y - 22, text: '极限闪避!', color: '#ffd166', big: true });
  state.events.push({ type: 'sfx', sound: 'perfect_dodge' });

  const thunderDodge = hasRelic(state, 'thunder_dodge');
  for (const e of state.enemies) {
    if (e.hp <= 0) continue;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d <= 82 + e.radius) {
      e.stunTimer = Math.max(e.stunTimer, 1.25);
      e.vx += (dx / d) * 140;
      e.vy += (dy / d) * 140;
      if (thunderDodge) {
        e.shockTimer = Math.max(e.shockTimer, 4.5);
        damageEnemy(state, e, 80, { source: 'relicAndStatus', isLightning: true, isCrit: true }, rng);
      }
    }
  }
}

function hurtPlayer(state: RunState, amount: number, rng: Rng): void {
  const p = state.player;
  if (!p.alive) return;

  if (p.invulnTimer > 0) {
    // Player dashed right through the attack -> Perfect Dodge!
    triggerPerfectDodge(state, rng);
    return;
  }

  p.hp -= amount;
  p.outOfCombatTimer = 0;
  p.hitFlashTimer = 0.14;
  p.recallTimer = 0; // Recall interrupted on hit!
  state.events.push({ type: 'shake', intensity: 4, durationMs: 140 });
  state.events.push({ type: 'sfx', sound: 'player_hit' });

  if (p.hp <= 0) {
    p.hp = 0;
    p.alive = false;
    p.respawnTimer = 4.0;
    const keep = state.buildings.find((b) => b.kind === 'keep')!;
    // Base emergency knockback wave so dying doesn't feel instantly hopeless
    state.events.push({ type: 'ring', x: keep.x, y: keep.y, radius: 155, color: 0xf7c348 });
    state.events.push({
      type: 'banner',
      title: '守夜人重伤倒地',
      subtitle: '4 秒后在营地复活，基地触发护卫击退波！',
      tone: 'crimson',
    });
    state.events.push({ type: 'sfx', sound: 'player_down' });
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      const dx = e.x - keep.x;
      const dy = e.y - keep.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d <= 165) {
        e.vx += (dx / d) * 190;
        e.vy += (dy / d) * 190;
        e.stunTimer = Math.max(e.stunTimer, 1.0);
      }
    }
  }
}

function findPrimaryBuildingTarget(state: RunState, enemy: EnemyState): BuildingState {
  const keep = state.buildings.find((b) => b.kind === 'keep')!;
  // Check blocking wall on same lane first, or any nearby alive wall/tower blocking path to keep
  let best: BuildingState = keep;
  let bestDist = Math.hypot(keep.x - enemy.x, keep.y - enemy.y);

  for (const b of state.buildings) {
    if (b.level === 0 || b.ruin || b.kind === 'trap') continue;
    const d = Math.hypot(b.x - enemy.x, b.y - enemy.y);
    if (b.kind === 'wall' && d < bestDist * 0.85) {
      best = b;
      bestDist = d;
    } else if (b.kind === 'tower' && d < 65 && d < bestDist) {
      best = b;
      bestDist = d;
    }
  }
  return best;
}

export function stepEnemies(state: RunState, rng: Rng, dt: number): void {
  const p = state.player;
  const keep = state.buildings.find((b) => b.kind === 'keep')!;
  const hasTotemBuff = state.enemies.some((e) => e.kind === 'totem' && e.hp > 0);
  const attackSpeedMult = (state.nightEvent === 'bloodmoon' ? 1.15 : 1) * (hasTotemBuff ? 1.15 : 1);

  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i]!;
    if (e.hp <= 0) {
      state.enemies.splice(i, 1);
      continue;
    }

    const def = ENEMY_DEFS[e.kind];
    if (e.hitFlashTimer > 0) e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
    if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt * attackSpeedMult);
    if (e.specialCooldown > 0) e.specialCooldown = Math.max(0, e.specialCooldown - dt);
    if (e.oiledTimer > 0) e.oiledTimer = Math.max(0, e.oiledTimer - dt);
    if (e.shockTimer > 0) e.shockTimer = Math.max(0, e.shockTimer - dt);
    if (e.chillTimer > 0) {
      e.chillTimer = Math.max(0, e.chillTimer - dt);
      if (e.chillTimer === 0) e.chillStacks = 0;
    }

    // Status DoTs (Burn & Bleed)
    if (e.burnTimer > 0) {
      e.burnTimer = Math.max(0, e.burnTimer - dt);
      if (Math.floor((e.burnTimer + dt) * 2) !== Math.floor(e.burnTimer * 2)) {
        damageEnemy(state, e, e.burnDps * 0.5, { source: 'relicAndStatus', isFire: true }, rng);
        if (e.hp <= 0) continue;
      }
    }
    if (e.bleedTimer > 0) {
      e.bleedTimer = Math.max(0, e.bleedTimer - dt);
      if (Math.floor((e.bleedTimer + dt) * 2) !== Math.floor(e.bleedTimer * 2)) {
        const bleedDmg = e.bleedStacks * 5.5;
        damageEnemy(state, e, bleedDmg, { source: 'relicAndStatus' }, rng);
        if (hasRelic(state, 'blood_thorns')) {
          healPlayer(state, bleedDmg * 0.2);
        }
        if (e.hp <= 0) continue;
      }
    }

    // Apply knockback velocity damping
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.vx *= Math.pow(0.05, dt);
    e.vy *= Math.pow(0.05, dt);

    // Totem doesn't move or attack
    if (e.kind === 'totem') continue;

    // Frozen or Stunned -> skip AI
    if (e.freezeTimer > 0) {
      e.freezeTimer = Math.max(0, e.freezeTimer - dt);
      continue;
    }
    if (e.stunTimer > 0) {
      e.stunTimer = Math.max(0, e.stunTimer - dt);
      continue;
    }

    // Boss Active Telegraphs
    if (e.telegraphType !== 'none') {
      e.telegraphTimer -= dt;
      if (e.telegraphType === 'harden') {
        e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.045 * dt);
      }
      if (e.telegraphTimer <= 0) {
        const tType = e.telegraphType;
        e.telegraphType = 'none';
        e.telegraphShield = 0;

        if (tType === 'slam') {
          // Treant root slam: stuns nearby traps & hurts player/buildings
          state.events.push({ type: 'ring', x: e.telegraphX, y: e.telegraphY, radius: 74, color: 0x698f64 });
          state.events.push({ type: 'shake', intensity: 6, durationMs: 240 });
          state.events.push({ type: 'sfx', sound: 'explosion' });
          if (p.alive && Math.hypot(p.x - e.telegraphX, p.y - e.telegraphY) <= 74) {
            hurtPlayer(state, e.damage * 1.15, rng);
          }
          for (const b of state.buildings) {
            if (b.level > 0 && !b.ruin && Math.hypot(b.x - e.telegraphX, b.y - e.telegraphY) <= 84) {
              if (b.kind === 'trap') b.attackCooldown = 6.0;
              else damageBuilding(state, b, e.damage * 1.3, e, rng);
            }
          }
        } else if (tType === 'cleave') {
          state.events.push({ type: 'ring', x: e.x, y: e.y, radius: 85, color: 0xd92638 });
          state.events.push({ type: 'shake', intensity: 6.5, durationMs: 220 });
          state.events.push({ type: 'sfx', sound: 'explosion' });
          if (p.alive && Math.hypot(p.x - e.x, p.y - e.y) <= 85) {
            hurtPlayer(state, e.damage * 1.25, rng);
          }
          for (const b of state.buildings) {
            if (b.level > 0 && !b.ruin && Math.hypot(b.x - e.x, b.y - e.y) <= 95) {
              damageBuilding(state, b, e.damage * 1.6, e, rng);
            }
          }
        } else if (tType === 'charge') {
          const dx = e.telegraphX - e.x;
          const dy = e.telegraphY - e.y;
          const d = Math.hypot(dx, dy) || 1;
          e.chargeDirX = dx / d;
          e.chargeDirY = dy / d;
          e.chargeRemaining = 0.52;
          state.events.push({ type: 'sfx', sound: 'dash' });
        } else if (tType === 'apocalypse') {
          // Failed to break King's P3 shield -> massive wave
          state.events.push({ type: 'ring', x: e.x, y: e.y, radius: 220, color: 0xff2a44 });
          state.events.push({ type: 'shake', intensity: 10, durationMs: 420 });
          state.events.push({ type: 'sfx', sound: 'explosion' });
          if (p.alive && Math.hypot(p.x - e.x, p.y - e.y) <= 220) {
            hurtPlayer(state, 55, rng);
          }
          for (const b of state.buildings) {
            if (b.level > 0 && !b.ruin && Math.hypot(b.x - e.x, b.y - e.y) <= 220) {
              damageBuilding(state, b, 150, e, rng);
            }
          }
        }
      }
      continue;
    }

    // Active Boss Charge dash
    if (e.chargeRemaining > 0) {
      e.chargeRemaining -= dt;
      e.x += e.chargeDirX * 265 * dt;
      e.y += e.chargeDirY * 265 * dt;
      if (p.alive && Math.hypot(p.x - e.x, p.y - e.y) <= e.radius + p.radius + 8) {
        hurtPlayer(state, e.damage, rng);
      }
      continue;
    }

    // Movement speed with chill / totem / frost trap slow
    let moveSpeed = e.speed * (hasTotemBuff ? 1.15 : 1);
    if (e.chillTimer > 0) moveSpeed *= Math.max(0.45, 1 - e.chillStacks * 0.14);

    // Choose target: Stalker & Runner aggro player readily; others prioritize blocking walls/keep unless player is very close
    const distPlayer = p.alive ? Math.hypot(p.x - e.x, p.y - e.y) : Infinity;
    const targetBuilding = findPrimaryBuildingTarget(state, e);

    const chasePlayer =
      p.alive &&
      (e.kind === 'stalker' ||
        (e.kind === 'runner' && distPlayer < 190) ||
        distPlayer < 95 ||
        (e.kind === 'boss_king' && distPlayer < 165));

    const goalX = chasePlayer ? p.x : targetBuilding.x;
    const goalY = chasePlayer ? p.y : targetBuilding.y;
    const dx = goalX - e.x;
    const dy = goalY - e.y;
    const distGoal = Math.hypot(dx, dy) || 1;
    e.facingX = dx >= 0 ? 1 : -1;

    // Special enemy behaviors
    if (e.kind === 'spitter' && distGoal < 145) {
      if (e.attackCooldown <= 0) {
        e.attackCooldown = 2.6;
        const travel = 0.65;
        state.projectiles.push({
          id: state.nextEntityId++,
          kind: 'acid',
          fromPlayer: false,
          x: e.x,
          y: e.y - 6,
          vx: (goalX - e.x) / travel,
          vy: (goalY - (e.y - 6)) / travel,
          targetX: goalX,
          targetY: goalY,
          damage: e.damage,
          radius: 8,
          pierceLeft: 0,
          life: travel,
          maxLife: travel,
          shocked: false,
          frost: false,
          hitIds: [],
        });
        state.events.push({ type: 'sfx', sound: 'spit' });
      }
      continue;
    }

    if (e.kind === 'shaman' && distGoal < 165) {
      if (e.specialCooldown <= 0) {
        e.specialCooldown = 4.6;
        // Grant shield to up to 4 nearby zombies
        let buffed = 0;
        for (const ally of state.enemies) {
          if (ally.id !== e.id && ally.hp > 0 && Math.hypot(ally.x - e.x, ally.y - e.y) <= 125 && buffed < 4) {
            ally.shield = Math.min(80, ally.shield + 40);
            buffed++;
          }
        }
        // Dim nearest tower torch!
        for (const b of state.buildings) {
          if (b.kind === 'tower' && b.level > 0 && !b.ruin && Math.hypot(b.x - e.x, b.y - e.y) <= 185) {
            b.extinguishedTimer = 8.0;
            state.events.push({ type: 'float_text', x: b.x, y: b.y - 22, text: '火把被熄!', color: '#c56cf0' });
            break;
          }
        }
        state.events.push({ type: 'ring', x: e.x, y: e.y, radius: 110, color: 0xb65cf2 });
      }
      // Keep distance in backline
      if (distGoal < 115) continue;
    }

    // Boss special telegraphs
    if (e.kind === 'boss_treant' && e.specialCooldown <= 0 && distGoal < 150) {
      e.specialCooldown = 5.2;
      e.telegraphType = 'slam';
      e.telegraphDuration = 1.05;
      e.telegraphTimer = 1.05;
      e.telegraphX = goalX;
      e.telegraphY = goalY;
      continue;
    }

    if (e.kind === 'boss_king' && e.specialCooldown <= 0) {
      e.specialCooldown = e.bossPhase === 3 ? 3.2 : 4.2;
      if (distGoal < 90) {
        e.telegraphType = 'cleave';
        e.telegraphDuration = 0.85;
        e.telegraphTimer = 0.85;
        e.telegraphX = e.x;
        e.telegraphY = e.y;
      } else {
        e.telegraphType = 'charge';
        e.telegraphDuration = 0.9;
        e.telegraphTimer = 0.9;
        e.telegraphX = goalX;
        e.telegraphY = goalY;
      }
      // P2 summons a spitter occasionally
      if (e.bossPhase >= 2 && state.enemies.length < 28 && rng.chance(0.45)) {
        spawnEnemy(state, 'spitter', e.x + rng.range(-45, 45), e.y + rng.range(-45, 45), e.lane, false);
      }
      continue;
    }

    // Move towards target if outside melee range
    const meleeRange = chasePlayer
      ? e.radius + p.radius + 7
      : e.radius + Math.max(targetBuilding.width, targetBuilding.height) * 0.48 + 4;

    if (distGoal > meleeRange) {
      e.x += (dx / distGoal) * moveSpeed * dt;
      e.y += (dy / distGoal) * moveSpeed * dt;
      e.walkPhase += dt * (moveSpeed * 0.14);
    } else if (e.attackCooldown <= 0) {
      e.attackCooldown = e.kind === 'brute' ? 1.45 : e.kind === 'runner' || e.kind === 'stalker' ? 0.78 : 1.05;
      if (chasePlayer) {
        hurtPlayer(state, e.damage, rng);
      } else {
        const mult = targetBuilding.kind === 'wall' || targetBuilding.kind === 'keep' ? def.wallDmgMult : 1.0;
        damageBuilding(state, targetBuilding, Math.round(e.damage * mult), e, rng);
        state.events.push({ type: 'sfx', sound: 'wall_hit', pitch: rng.range(0.9, 1.08) });
      }
    }

    // Soft enemy-enemy separation so hordes look lush and readable instead of stacking into 1 pixel
    if (i > 0) {
      const other = state.enemies[i - 1]!;
      const sx = e.x - other.x;
      const sy = e.y - other.y;
      const minSep = (e.radius + other.radius) * 0.78;
      const dSq = sx * sx + sy * sy;
      if (dSq > 0.01 && dSq < minSep * minSep) {
        const d = Math.sqrt(dSq);
        const push = (minSep - d) * 0.35;
        e.x += (sx / d) * push;
        e.y += (sy / d) * push;
      }
    }

    // Keep safety clamp (shouldn't happen unless keep died)
    if (keep.hp <= 0) break;
  }
}
