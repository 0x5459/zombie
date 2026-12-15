import { getBuildingMaxHp } from './config/buildings.ts';
import { RELIC_LIST, RELICS } from './config/relics.ts';
import { WEAPONS } from './config/weapons.ts';
import type { Rng } from './rng.ts';
import type { RelicId, RelicPool, RunState } from './types.ts';

export function hasRelic(state: RunState, id: RelicId): boolean {
  return state.relics.includes(id);
}

function getPoolAffinity(state: RunState, pool: RelicPool): number {
  let weight = 1.0;
  const weaponDef = WEAPONS[state.weapon.id];

  if (pool === 'fire') {
    if (weaponDef.archetypes.includes('fire')) weight += 1.2;
    if (state.buildings.some((b) => b.branch === 'trap_tar' || b.branch === 'tower_mortar')) weight += 0.9;
  } else if (pool === 'frost') {
    if (weaponDef.archetypes.includes('frost')) weight += 1.2;
    if (state.buildings.some((b) => b.branch === 'trap_frost')) weight += 0.9;
  } else if (pool === 'lightning') {
    if (weaponDef.archetypes.includes('lightning')) weight += 1.2;
    if (state.buildings.some((b) => b.branch === 'wall_tesla')) weight += 0.9;
  } else if (pool === 'blood_skill') {
    if (weaponDef.archetypes.includes('blood') || weaponDef.archetypes.includes('physical')) weight += 0.7;
    if (state.buildings.some((b) => b.branch === 'wall_thorn')) weight += 0.8;
  } else if (pool === 'fortress') {
    weight += 0.5;
  }

  return weight;
}

export function rollRelicChoices(state: RunState, rng: Rng): RelicId[] {
  const candidates = RELIC_LIST.filter((r) => !state.relics.includes(r.id));
  if (candidates.length <= 3) {
    return candidates.map((r) => r.id);
  }

  const chosen: RelicId[] = [];
  const poolCopy = candidates.slice();

  while (chosen.length < 3 && poolCopy.length > 0) {
    let totalWeight = 0;
    const weights = poolCopy.map((r) => {
      const w = getPoolAffinity(state, r.pool);
      totalWeight += w;
      return w;
    });
    let roll = rng.range(0, totalWeight);
    let pickIdx = 0;
    for (let i = 0; i < weights.length; i++) {
      roll -= weights[i]!;
      if (roll <= 0) {
        pickIdx = i;
        break;
      }
    }
    const picked = poolCopy.splice(pickIdx, 1)[0]!;
    chosen.push(picked.id);
  }

  return chosen;
}

export function applyRelic(state: RunState, relicId: RelicId): void {
  if (state.relics.includes(relicId)) return;
  state.relics.push(relicId);
  const def = RELICS[relicId];

  if (relicId === 'field_engineer') {
    for (const b of state.buildings) {
      if (b.level > 0 && !b.ruin) {
        const prevMax = b.maxHp;
        const newMax = Math.round(getBuildingMaxHp(b.kind, b.level, b.branch) * 1.2);
        b.maxHp = newMax;
        b.hp = Math.min(newMax, b.hp + Math.max(0, newMax - prevMax));
      }
    }
  }

  state.events.push({
    type: 'codex_unlock',
    category: 'relics',
    id: relicId,
  });
  state.events.push({
    type: 'banner',
    title: `获得圣物 · ${def.name}`,
    subtitle: def.desc,
    tone: 'gold',
  });
  state.events.push({ type: 'sfx', sound: 'relic_pick' });
}
