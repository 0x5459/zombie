import {
  BRANCH_DEFS,
  BRANCH_OPTIONS,
  BUILDING_COSTS,
  BUILDING_SLOTS,
  getBuildingDisplayName,
  getBuildingMaxHp,
  getRuinRestoreWoodCost,
} from './config/buildings.ts';
import { BASE_BUILD_TIME } from './config/constants.ts';
import {
  applyBurn,
  applyChill,
  damageEnemy,
  healPlayer,
  triggerLightningChain,
} from './combat.ts';
import { hasRelic } from './relics.ts';
import type { Rng } from './rng.ts';
import type {
  BranchId,
  BuildingState,
  EnemyState,
  InputState,
  RunState,
} from './types.ts';

export function createInitialBuildings(): BuildingState[] {
  return BUILDING_SLOTS.map((slot) => {
    const isKeep = slot.kind === 'keep';
    const maxHp = isKeep ? getBuildingMaxHp('keep', 1, 'none') : 0;
    return {
      id: slot.id,
      kind: slot.kind,
      dir: slot.dir,
      x: slot.x,
      y: slot.y,
      width: slot.width,
      height: slot.height,
      interactRadius: slot.interactRadius,
      level: isKeep ? 1 : 0,
      branch: 'none',
      hp: maxHp,
      maxHp,
      ruin: false,
      savedLevel: isKeep ? 1 : 0,
      savedBranch: 'none',
      buildProgress: 0,
      attackCooldown: 0,
      aimAngle: 0,
      extinguishedTimer: 0,
      hitFlashTimer: 0,
      anvilCooldown: 0,
    };
  });
}

export function getBuildDuration(state: RunState): number {
  let dur = hasRelic(state, 'field_engineer') ? 0.45 : BASE_BUILD_TIME;
  if (!state.config.meta.pureMode) {
    const rank = state.config.meta.talents.build_speed ?? 0;
    dur *= Math.max(0.65, 1 - rank * 0.12);
  }
  return dur;
}

export function getEffectiveMaxHp(state: RunState, b: BuildingState): number {
  const base = getBuildingMaxHp(b.kind, b.level, b.branch);
  return hasRelic(state, 'field_engineer') ? Math.round(base * 1.2) : base;
}

export function getPadActionCost(
  _state: RunState,
  b: BuildingState,
): { action: 'none' | 'build' | 'upgrade' | 'repair' | 'restore'; wood: number; soul: number; label: string } {
  if (b.ruin) {
    const wood = getRuinRestoreWoodCost(b.kind, b.savedLevel);
    return { action: 'restore', wood, soul: 0, label: `复原 ${getBuildingDisplayName(b.kind, b.savedLevel, b.savedBranch)} Lv.${b.savedLevel}` };
  }
  if (b.level === 0) {
    const c = BUILDING_COSTS[b.kind][1];
    return { action: 'build', wood: c.wood, soul: c.soul, label: `建造 ${getBuildingDisplayName(b.kind, 1, 'none')}` };
  }
  // Repair priority if damaged below 80%
  if (b.hp < b.maxHp * 0.85) {
    const missingRatio = 1 - b.hp / b.maxHp;
    const baseWood = BUILDING_COSTS[b.kind][Math.min(3, b.level) as 1 | 2 | 3].wood;
    const repairWood = Math.max(6, Math.round(baseWood * 0.45 * missingRatio));
    return { action: 'repair', wood: repairWood, soul: 0, label: `修缮 ${getBuildingDisplayName(b.kind, b.level, b.branch)}` };
  }
  if (b.level < 3) {
    const nextLv = (b.level + 1) as 2 | 3;
    const c = BUILDING_COSTS[b.kind][nextLv];
    return {
      action: 'upgrade',
      wood: c.wood,
      soul: c.soul,
      label: nextLv === 2 && b.kind !== 'keep' ? '升级 Lv.2（选择专精）' : `升级 Lv.${nextLv}`,
    };
  }
  if (b.hp < b.maxHp) {
    return { action: 'repair', wood: 8, soul: 0, label: `补满耐久` };
  }
  return { action: 'none', wood: 0, soul: 0, label: '已满级' };
}

export function applyBranchChoice(state: RunState, branchId: BranchId): boolean {
  const pending = state.pendingBranch;
  if (!pending) return false;
  if (branchId !== pending.optionA && branchId !== pending.optionB) return false;
  const b = state.buildings.find((x) => x.id === pending.buildingId);
  if (!b) {
    state.pendingBranch = null;
    return false;
  }

  const cost = BUILDING_COSTS[b.kind][2];
  if (state.wood < cost.wood || state.soul < cost.soul) {
    state.pendingBranch = null;
    return false;
  }

  state.wood -= cost.wood;
  state.soul -= cost.soul;
  b.level = 2;
  b.branch = branchId;
  b.savedLevel = 2;
  b.savedBranch = branchId;
  b.maxHp = getEffectiveMaxHp(state, b);
  b.hp = b.maxHp;
  b.buildProgress = 0;
  state.pendingBranch = null;

  const def = BRANCH_DEFS[branchId as Exclude<BranchId, 'none'>];
  state.events.push({ type: 'codex_unlock', category: 'buildings', id: branchId });
  state.events.push({ type: 'ring', x: b.x, y: b.y, radius: 52, color: 0xf7c348 });
  state.events.push({ type: 'float_text', x: b.x, y: b.y - 24, text: `${def.name}!`, color: def.color, big: true });
  state.events.push({ type: 'sfx', sound: 'build_upgrade' });
  return true;
}

export function stepPadInteraction(state: RunState, input: InputState, dt: number): void {
  const p = state.player;
  if (!p.alive) return;

  // Handle keyboard shortcut 1 / 2 when Lv2 branch modal is active
  if (state.pendingBranch) {
    if (input.branchChoice === 1) {
      applyBranchChoice(state, state.pendingBranch.optionA);
      return;
    }
    if (input.branchChoice === 2) {
      applyBranchChoice(state, state.pendingBranch.optionB);
      return;
    }
    // Cancel prompt if player walks far away from pad
    const pb = state.buildings.find((x) => x.id === state.pendingBranch!.buildingId);
    if (!pb || Math.hypot(p.x - pb.x, p.y - pb.y) > pb.interactRadius + 36) {
      state.pendingBranch = null;
    }
    return;
  }

  const buildDur = getBuildDuration(state);

  for (const b of state.buildings) {
    if (b.hitFlashTimer > 0) b.hitFlashTimer = Math.max(0, b.hitFlashTimer - dt);
    if (b.extinguishedTimer > 0) {
      b.extinguishedTimer = Math.max(0, b.extinguishedTimer - dt);
      // Player standing near an extinguished tower immediately relights its torch!
      if (Math.hypot(p.x - b.x, p.y - b.y) <= b.interactRadius + 16) {
        b.extinguishedTimer = 0;
        state.events.push({ type: 'float_text', x: b.x, y: b.y - 20, text: '火把重燃!', color: '#f7c348' });
        state.events.push({ type: 'sfx', sound: 'build_complete' });
      }
    }

    const dist = Math.hypot(p.x - b.x, p.y - b.y);
    if (dist > b.interactRadius) {
      b.buildProgress = Math.max(0, b.buildProgress - dt * 1.8);
      continue;
    }

    const info = getPadActionCost(state, b);
    if (info.action === 'none' || state.wood < info.wood || state.soul < info.soul) {
      b.buildProgress = Math.max(0, b.buildProgress - dt * 1.5);
      continue;
    }

    b.buildProgress += dt;
    if (b.buildProgress >= buildDur) {
      b.buildProgress = 0;

      if (info.action === 'upgrade' && b.level === 1 && b.kind !== 'keep') {
        const [optA, optB] = BRANCH_OPTIONS[b.kind];
        state.pendingBranch = {
          buildingId: b.id,
          kind: b.kind,
          optionA: optA,
          optionB: optB,
        };
        state.events.push({ type: 'sfx', sound: 'ui_open' });
        return;
      }

      state.wood -= info.wood;
      state.soul -= info.soul;

      if (info.action === 'restore') {
        b.ruin = false;
        b.level = b.savedLevel || 1;
        b.branch = b.savedBranch;
        b.maxHp = getEffectiveMaxHp(state, b);
        b.hp = b.maxHp;
        state.events.push({ type: 'float_text', x: b.x, y: b.y - 20, text: `复原 Lv.${b.level}!`, color: '#5ad47a', big: true });
        state.events.push({ type: 'sfx', sound: 'build_upgrade' });
      } else if (info.action === 'build') {
        b.level = 1;
        b.savedLevel = 1;
        b.maxHp = getEffectiveMaxHp(state, b);
        b.hp = b.maxHp;
        state.events.push({ type: 'float_text', x: b.x, y: b.y - 20, text: `${getBuildingDisplayName(b.kind, 1, 'none')}!`, color: '#f7c348' });
        state.events.push({ type: 'sfx', sound: 'build_complete' });
      } else if (info.action === 'repair') {
        b.hp = b.maxHp;
        state.events.push({ type: 'float_text', x: b.x, y: b.y - 20, text: '修缮完毕', color: '#5ad47a' });
        state.events.push({ type: 'sfx', sound: 'build_complete' });
      } else if (info.action === 'upgrade') {
        b.level = Math.min(3, b.level + 1) as 1 | 2 | 3;
        b.savedLevel = b.level;
        b.maxHp = getEffectiveMaxHp(state, b);
        b.hp = b.maxHp;
        state.events.push({
          type: 'float_text',
          x: b.x,
          y: b.y - 24,
          text: `${getBuildingDisplayName(b.kind, b.level, b.branch)} Lv.${b.level}!`,
          color: '#ffd166',
          big: true,
        });
        state.events.push({ type: 'sfx', sound: 'build_upgrade' });
        if (b.kind === 'keep' && b.level === 2) {
          state.events.push({
            type: 'banner',
            title: '石木哨所落成！',
            subtitle: '解锁 B 键「回归信标」传送，箭塔攻速 +15%，照明扩张！',
            tone: 'gold',
          });
        } else if (b.kind === 'keep' && b.level === 3) {
          state.events.push({
            type: 'banner',
            title: '锻铁黎明要塞落成！',
            subtitle: '解锁「破晓烽火炮」全图周期轰炸，战意获取 +25%！',
            tone: 'gold',
          });
        }
      }

      state.events.push({ type: 'ring', x: b.x, y: b.y, radius: 46, color: 0xf7c348 });
      state.events.push({ type: 'burst', x: b.x, y: b.y, color: 0xf7c348, count: 10, speed: 60 });
    }
  }
}

export function damageBuilding(
  state: RunState,
  building: BuildingState,
  rawDamage: number,
  attacker: EnemyState | null,
  rng: Rng,
): void {
  if (building.level === 0 || building.ruin || building.hp <= 0) return;

  // Keep Dawn Aegis invulnerability
  if (building.kind === 'keep' && state.player.dawnAegisShieldTimer > 0) {
    return;
  }

  building.hp -= rawDamage;
  building.hitFlashTimer = 0.12;

  // Wall retaliation effects (Thorn / Tesla)
  if (building.kind === 'wall' && attacker && attacker.hp > 0) {
    if (building.branch === 'wall_thorn') {
      const reflectRatio = building.level >= 3 ? 0.5 : 0.35;
      const reflectDmg = Math.max(8, Math.round(rawDamage * reflectRatio));
      attacker.bleedStacks = Math.min(6, attacker.bleedStacks + 2);
      attacker.bleedTimer = 4.0;
      damageEnemy(state, attacker, reflectDmg, { source: 'trap', fromX: building.x, fromY: building.y }, rng);
      if (hasRelic(state, 'blood_thorns')) {
        healPlayer(state, reflectDmg * 0.25);
        state.player.fury = Math.min(100, state.player.fury + 2.5);
      }
    } else if (building.branch === 'wall_tesla') {
      triggerLightningChain(
        state,
        building.x,
        building.y,
        attacker,
        building.level >= 3 ? 38 : 26,
        3,
        'trap',
        rng,
      );
    }
  }

  // Keep Dawn Aegis one-time death save!
  if (building.kind === 'keep' && building.hp <= 0) {
    const canAegis = !state.player.dawnAegisUsed && !state.config.curses.includes('no_dawn_aegis');
    if (canAegis) {
      state.player.dawnAegisUsed = true;
      state.player.dawnAegisShieldTimer = 3.5;
      building.hp = 1;
      state.events.push({ type: 'hitstop', ms: 110 });
      state.events.push({ type: 'shake', intensity: 9, durationMs: 420 });
      state.events.push({ type: 'ring', x: building.x, y: building.y, radius: 220, color: 0xffd166 });
      state.events.push({
        type: 'banner',
        title: '黎明庇护触发！',
        subtitle: '主基地锁血 3.5 秒并释放全屏击退波！死守最后防线！',
        tone: 'gold',
      });
      state.events.push({ type: 'sfx', sound: 'dawn_aegis' });

      for (const e of state.enemies) {
        if (e.hp <= 0) continue;
        const dx = e.x - building.x;
        const dy = e.y - building.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d <= 240) {
          e.vx += (dx / d) * 260;
          e.vy += (dy / d) * 260;
          e.stunTimer = Math.max(e.stunTimer, 1.8);
        }
      }
      return;
    }

    building.hp = 0;
    state.phase = 'defeat';
    state.events.push({ type: 'shake', intensity: 11, durationMs: 600 });
    state.events.push({ type: 'sfx', sound: 'defeat' });
    return;
  }

  // Non-keep building falls into ruins (keeps savedLevel & savedBranch!)
  if (building.hp <= 0) {
    building.hp = 0;
    building.ruin = true;
    building.buildProgress = 0;
    state.events.push({ type: 'shake', intensity: 5, durationMs: 220 });
    state.events.push({ type: 'burst', x: building.x, y: building.y, color: 0x8f6448, count: 14, speed: 95 });
    state.events.push({ type: 'float_text', x: building.x, y: building.y - 16, text: '防线沦陷!', color: '#ff595e', big: true });
    state.events.push({ type: 'sfx', sound: 'building_destroy' });
  }
}

export function stepBuildingsCombat(state: RunState, rng: Rng, dt: number): void {
  const keep = state.buildings.find((b) => b.kind === 'keep')!;
  const keepAttackSpeedMult = keep.level >= 2 ? 1.15 : 1.0;
  const beaconMult = hasRelic(state, 'beacon_overdrive') ? 1.22 : 1.0;
  const rangeMult = hasRelic(state, 'beacon_overdrive') ? 1.2 : 1.0;

  // Keep Lv3 Dawn Beacon Mortar support (every 12s during night/overtime)
  if (keep.level >= 3 && (state.phase === 'night' || state.phase === 'overtime')) {
    keep.attackCooldown -= dt;
    if (keep.attackCooldown <= 0 && state.enemies.length > 0) {
      let best: EnemyState | null = null;
      for (const e of state.enemies) {
        if (e.hp > 0 && (!best || e.hp > best.hp)) best = e;
      }
      if (best) {
        keep.attackCooldown = 11.5;
        state.projectiles.push({
          id: state.nextEntityId++,
          kind: 'dawn_shell',
          fromPlayer: true,
          x: keep.x,
          y: keep.y - 24,
          vx: (best.x - keep.x) / 0.75,
          vy: (best.y - (keep.y - 24)) / 0.75,
          targetX: best.x,
          targetY: best.y,
          damage: 135,
          radius: 58,
          pierceLeft: 0,
          life: 0.75,
          maxLife: 0.75,
          shocked: false,
          frost: false,
          hitIds: [],
        });
        state.events.push({ type: 'sfx', sound: 'mortar_fire' });
      }
    }
  }

  for (const b of state.buildings) {
    if (b.level === 0 || b.ruin) continue;
    b.attackCooldown = Math.max(0, b.attackCooldown - dt);

    // Lv3 Tesla Wall periodic discharge
    if (b.kind === 'wall' && b.branch === 'wall_tesla' && b.level >= 3 && b.attackCooldown <= 0) {
      const target = state.enemies.find((e) => e.hp > 0 && Math.hypot(e.x - b.x, e.y - b.y) <= 105);
      if (target) {
        b.attackCooldown = 2.6;
        triggerLightningChain(state, b.x, b.y, target, 42, 4, 'trap', rng);
      }
    }

    // Traps
    if (b.kind === 'trap' && b.attackCooldown <= 0) {
      const trapRadius = 32;
      const inside = state.enemies.filter((e) => e.hp > 0 && Math.hypot(e.x - b.x, e.y - b.y) <= trapRadius + e.radius);
      if (inside.length > 0) {
        b.attackCooldown = b.branch === 'trap_frost' ? 0.55 : 0.6;
        for (const e of inside) {
          if (b.level === 1 || b.branch === 'none') {
            damageEnemy(state, e, 16, { source: 'trap' }, rng);
          } else if (b.branch === 'trap_tar') {
            const wasBurning = e.burnTimer > 0;
            e.oiledTimer = 4.5;
            applyBurn(state, e, b.level >= 3 ? 22 : 14, 3.5);
            damageEnemy(state, e, b.level >= 3 ? 20 : 12, { source: 'trap', isFire: true }, rng);
            // Tar Detonation relic synergy!
            if (wasBurning && hasRelic(state, 'tar_detonation')) {
              state.events.push({ type: 'ring', x: e.x, y: e.y, radius: 52, color: 0xff7b3b });
              for (const other of state.enemies) {
                if (other.hp > 0 && Math.hypot(other.x - e.x, other.y - e.y) <= 52) {
                  applyBurn(state, other, 18, 4.0);
                  damageEnemy(state, other, 65, { source: 'relicAndStatus', isFire: true }, rng);
                }
              }
            }
          } else if (b.branch === 'trap_frost') {
            applyChill(state, e, b.level >= 3 ? 2 : 1);
            damageEnemy(state, e, b.level >= 3 ? 18 : 10, { source: 'trap', isFrost: true }, rng);
          }
        }
      }
    }

    // Auto Towers
    if (b.kind === 'tower') {
      const dimPenalty = b.extinguishedTimer > 0 ? 0.65 : 1.0;
      const baseRange = (b.branch === 'tower_mortar' ? 235 : 210) * rangeMult * dimPenalty;
      let target: EnemyState | null = null;
      let bestScore = -Infinity;

      for (const e of state.enemies) {
        if (e.hp <= 0) continue;
        const d = Math.hypot(e.x - b.x, e.y - b.y);
        if (d > baseRange) continue;
        // Crossbow prioritizes Shamans & Spitters; Mortar prioritizes Brutes & clusters
        let score = -d;
        if (b.branch === 'tower_crossbow' && (e.kind === 'shaman' || e.kind === 'spitter')) score += 180;
        if (b.branch === 'tower_mortar' && (e.kind === 'brute' || e.kind === 'boss_treant' || e.kind === 'boss_king')) score += 160;
        if (score > bestScore) {
          bestScore = score;
          target = e;
        }
      }

      if (target) {
        b.aimAngle = Math.atan2(target.y - b.y, target.x - b.x);
        if (b.attackCooldown <= 0) {
          const speedMult = keepAttackSpeedMult * beaconMult;
          if (b.branch === 'tower_mortar') {
            b.attackCooldown = (b.level >= 3 ? 1.65 : 1.95) / speedMult;
            const travelTime = 0.58;
            state.projectiles.push({
              id: state.nextEntityId++,
              kind: 'mortar',
              fromPlayer: true,
              x: b.x,
              y: b.y - 12,
              vx: (target.x - b.x) / travelTime,
              vy: (target.y - (b.y - 12)) / travelTime,
              targetX: target.x,
              targetY: target.y,
              damage: (b.level >= 3 ? 72 : 52) * (hasRelic(state, 'cinder_forge') ? 1.35 : 1),
              radius: b.level >= 3 ? 52 : 42,
              pierceLeft: b.level >= 3 ? 1 : 0, // encodes lava pool flag
              life: travelTime,
              maxLife: travelTime,
              shocked: false,
              frost: hasRelic(state, 'cryo_bolts'),
              hitIds: [],
            });
            state.events.push({ type: 'sfx', sound: 'mortar_fire' });
          } else {
            const isCrossbow = b.branch === 'tower_crossbow';
            const shots = b.level === 1 ? 1 : b.level === 2 ? 2 : 3;
            b.attackCooldown = (isCrossbow ? 0.58 : 0.78) / speedMult;
            const dmg = b.level === 1 ? 22 : b.level === 2 ? 28 : 36;
            const projKind = b.level >= 3 ? 'fire_arrow' : 'arrow';

            for (let s = 0; s < shots; s++) {
              const spread = (s - (shots - 1) / 2) * 0.11;
              const ang = b.aimAngle + spread;
              state.projectiles.push({
                id: state.nextEntityId++,
                kind: projKind,
                fromPlayer: true,
                x: b.x,
                y: b.y - 12,
                vx: Math.cos(ang) * 320,
                vy: Math.sin(ang) * 320,
                targetX: target.x,
                targetY: target.y,
                damage: dmg,
                radius: 5,
                pierceLeft: b.level >= 3 ? 3 : 1,
                life: 0.85,
                maxLife: 0.85,
                shocked: hasRelic(state, 'static_crossbow') && rng.chance(0.3),
                frost: hasRelic(state, 'cryo_bolts'),
                hitIds: [],
              });
            }
            state.events.push({ type: 'sfx', sound: 'tower_shoot', pitch: rng.range(0.95, 1.08) });
          }
        }
      }
    }
  }
}

export function stepProjectilesAndZones(state: RunState, rng: Rng, dt: number): void {
  // Projectiles
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const pr = state.projectiles[i]!;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    pr.life -= dt;

    if (pr.kind === 'mortar' || pr.kind === 'dawn_shell') {
      if (pr.life <= 0) {
        state.events.push({ type: 'ring', x: pr.targetX, y: pr.targetY, radius: pr.radius, color: pr.kind === 'dawn_shell' ? 0xffd166 : 0xff6e3a });
        state.events.push({ type: 'burst', x: pr.targetX, y: pr.targetY, color: 0xff8a3d, count: 12, speed: 90 });
        state.events.push({ type: 'sfx', sound: 'explosion' });
        for (const e of state.enemies) {
          if (e.hp > 0 && Math.hypot(e.x - pr.targetX, e.y - pr.targetY) <= pr.radius + e.radius) {
            applyBurn(state, e, 16, 3.5);
            if (pr.frost) applyChill(state, e, 1);
            damageEnemy(state, e, pr.damage, { source: 'tower', armorPierce: 0.5, isFire: true }, rng);
          }
        }
        // Lv3 Molten Mortar leaves lava pool
        if (pr.kind === 'mortar' && pr.pierceLeft > 0) {
          state.zones.push({
            id: state.nextEntityId++,
            kind: 'lava_pool',
            x: pr.targetX,
            y: pr.targetY,
            radius: 36,
            damagePerSec: 26,
            life: 4.0,
            maxLife: 4.0,
            fromPlayer: true,
            tickTimer: 0,
          });
        }
        state.projectiles.splice(i, 1);
      }
      continue;
    }

    if (pr.kind === 'acid') {
      if (pr.life <= 0) {
        state.zones.push({
          id: state.nextEntityId++,
          kind: 'acid_pool',
          x: pr.targetX,
          y: pr.targetY,
          radius: 26,
          damagePerSec: 12,
          life: 4.5,
          maxLife: 4.5,
          fromPlayer: false,
          tickTimer: 0,
        });
        state.events.push({ type: 'burst', x: pr.targetX, y: pr.targetY, color: 0x80ed99, count: 8, speed: 55 });
        state.projectiles.splice(i, 1);
      }
      continue;
    }

    // Linear friendly projectiles (arrows, fire_arrows, ice_shards)
    if (pr.fromPlayer) {
      let consumed = false;
      for (const e of state.enemies) {
        if (e.hp <= 0 || pr.hitIds.includes(e.id)) continue;
        if (Math.hypot(e.x - pr.x, e.y - pr.y) <= pr.radius + e.radius) {
          pr.hitIds.push(e.id);
          const isFire = pr.kind === 'fire_arrow';
          const isCrit = rng.chance(0.2);
          damageEnemy(
            state,
            e,
            pr.damage,
            {
              source: pr.kind === 'ice_shard' ? 'relicAndStatus' : 'tower',
              isFire,
              isFrost: pr.frost || pr.kind === 'ice_shard',
              isCrit,
            },
            rng,
          );
          if (isFire) applyBurn(state, e, 14, 3.0);
          if (pr.frost || pr.kind === 'ice_shard') applyChill(state, e, 1);
          if (pr.shocked && e.hp > 0) {
            triggerLightningChain(state, pr.x, pr.y, e, 24, 2, 'relicAndStatus', rng);
          }
          pr.pierceLeft--;
          if (pr.pierceLeft <= 0) {
            consumed = true;
            break;
          }
        }
      }
      if (consumed || pr.life <= 0) {
        state.projectiles.splice(i, 1);
      }
    }
  }

  // Ground Zones
  for (let i = state.zones.length - 1; i >= 0; i--) {
    const z = state.zones[i]!;
    z.life -= dt;
    z.tickTimer -= dt;

    if (z.kind === 'sun_orb') {
      // Orbit gently around player
      z.x = state.player.x;
      z.y = state.player.y;
    }

    if (z.tickTimer <= 0) {
      z.tickTimer = 0.45;
      if (z.fromPlayer) {
        for (const e of state.enemies) {
          if (e.hp > 0 && Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius) {
            applyBurn(state, e, 18, 3.0);
            damageEnemy(state, e, z.damagePerSec * 0.45, { source: 'relicAndStatus', isFire: true, isLightning: z.kind === 'sun_orb' }, rng);
            if (z.kind === 'sun_orb' && rng.chance(0.45)) {
              triggerLightningChain(state, z.x, z.y, e, 36, 3, 'weapon', rng);
            }
          }
        }
      } else {
        // Enemy acid pool hurts player & buildings
        const p = state.player;
        if (p.alive && p.invulnTimer <= 0 && Math.hypot(p.x - z.x, p.y - z.y) <= z.radius + p.radius) {
          p.hp -= z.damagePerSec * 0.45;
          p.outOfCombatTimer = 0;
          p.hitFlashTimer = 0.1;
        }
        for (const b of state.buildings) {
          if (b.level > 0 && !b.ruin && Math.hypot(b.x - z.x, b.y - z.y) <= z.radius + 22) {
            damageBuilding(state, b, z.damagePerSec * 0.45, null, rng);
          }
        }
      }
    }

    if (z.life <= 0) {
      state.zones.splice(i, 1);
    }
  }
}
