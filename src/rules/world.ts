import {
  BORDER_FOREST_MIN,
  INNER_FOREST_MAX,
  INNER_FOREST_MIN,
  MID_FOREST_MAX,
  OUTER_FOREST_MAX,
  TREE_STATS,
  WORLD_CENTER,
} from './config/constants.ts';
import type { Rng } from './rng.ts';
import { createRng } from './rng.ts';
import type { RunState, TreeKind, TreeState } from './types.ts';

function isFarEnough(
  x: number,
  y: number,
  minDist: number,
  existing: readonly TreeState[],
): boolean {
  const minDistSq = minDist * minDist;
  for (let i = 0; i < existing.length; i++) {
    const t = existing[i]!;
    const dx = t.x - x;
    const dy = t.y - y;
    if (dx * dx + dy * dy < minDistSq) return false;
  }
  return true;
}

/** Keep four narrow natural trailhead mouths right outside the 4 traps so player & waves enter smoothly. */
function isInEntranceClearing(x: number, y: number): boolean {
  const dx = x - WORLD_CENTER;
  const dy = y - WORLD_CENTER;
  const dist = Math.hypot(dx, dy);
  if (dist > 268) return false;
  return Math.abs(dx) < 24 || Math.abs(dy) < 24;
}

function makeTree(id: number, x: number, y: number, kind: TreeKind, variant: number): TreeState {
  const stats = TREE_STATS[kind];
  return {
    id,
    x,
    y,
    kind,
    hp: stats.hp,
    maxHp: stats.hp,
    radius: stats.radius,
    alive: true,
    hitShakeTimer: 0,
    hitFlashTimer: 0,
    variant,
    falling: null,
  };
}

export function generateInitialForest(rng: Rng, startId: number): { trees: TreeState[]; nextId: number } {
  const trees: TreeState[] = [];
  let nextId = startId;

  const bands: Array<{ kind: TreeKind; count: number; minR: number; maxR: number; minSpace: number; variants: number }> = [
    { kind: 'pine', count: 270, minR: INNER_FOREST_MIN, maxR: INNER_FOREST_MAX, minSpace: 19, variants: 5 },
    { kind: 'oak', count: 235, minR: INNER_FOREST_MAX - 16, maxR: MID_FOREST_MAX, minSpace: 25, variants: 4 },
    { kind: 'ancient', count: 135, minR: MID_FOREST_MAX - 16, maxR: OUTER_FOREST_MAX, minSpace: 31, variants: 4 },
  ];

  for (const band of bands) {
    let placed = 0;
    let attempts = 0;
    const maxAttempts = band.count * 34;
    while (placed < band.count && attempts < maxAttempts) {
      attempts++;
      const angle = rng.range(0, Math.PI * 2);
      const u = rng.next();
      const r = Math.sqrt(band.minR * band.minR + u * (band.maxR * band.maxR - band.minR * band.minR));
      const x = Math.round(WORLD_CENTER + Math.cos(angle) * r);
      const y = Math.round(WORLD_CENTER + Math.sin(angle) * r);
      if (isInEntranceClearing(x, y)) continue;
      if (!isFarEnough(x, y, band.minSpace, trees)) continue;
      trees.push(makeTree(nextId++, x, y, band.kind, rng.int(0, band.variants - 1)));
      placed++;
    }
  }

  spawnDailyWonderTrees(trees, rng, () => nextId++, 3);
  return { trees, nextId };
}

export function spawnDailyWonderTrees(
  trees: TreeState[],
  rng: Rng,
  allocId: () => number,
  count: number,
): void {
  // Remove previous day's unchopped wonder trees so spots stay fresh
  for (let i = trees.length - 1; i >= 0; i--) {
    if (trees[i]!.kind === 'wonder' && !trees[i]!.falling) {
      trees.splice(i, 1);
    }
  }

  let placed = 0;
  let attempts = 0;
  while (placed < count && attempts < 140) {
    attempts++;
    const angle = rng.range(0, Math.PI * 2);
    const r = rng.range(500, 860);
    const x = Math.round(WORLD_CENTER + Math.cos(angle) * r);
    const y = Math.round(WORLD_CENTER + Math.sin(angle) * r);
    if (!isFarEnough(x, y, 36, trees.filter((t) => t.alive))) continue;
    trees.push(makeTree(allocId(), x, y, 'wonder', rng.int(0, 1)));
    placed++;
  }
}

export function regrowForestAtDawn(state: RunState, rng: Rng): void {
  const px = state.player.x;
  const py = state.player.y;

  for (const tree of state.trees) {
    if (tree.alive || tree.kind === 'wonder') continue;
    const rate = TREE_STATS[tree.kind].regrowRate;
    // Never regrow right on top of the player
    const distPlayer = Math.hypot(tree.x - px, tree.y - py);
    if (distPlayer < 32) continue;

    if (rng.chance(rate)) {
      const stats = TREE_STATS[tree.kind];
      tree.alive = true;
      tree.hp = stats.hp;
      tree.maxHp = stats.hp;
      tree.hitShakeTimer = 0;
      tree.hitFlashTimer = 0;
      tree.falling = null;
    }
  }

  const wonderCount = state.day >= 4 ? 3 : 2;
  spawnDailyWonderTrees(state.trees, rng, () => state.nextEntityId++, wonderCount);
}

/** Soft tangential slide against alive tree trunks and outer border forest wall. */
export function resolveWorldMovement(
  x: number,
  y: number,
  radius: number,
  trees: readonly TreeState[],
): { x: number; y: number } {
  let nx = x;
  let ny = y;

  for (let i = 0; i < trees.length; i++) {
    const t = trees[i]!;
    if (!t.alive) continue;
    const dx = nx - t.x;
    const dy = ny - t.y;
    const minDist = radius + t.radius;
    const distSq = dx * dx + dy * dy;
    if (distSq < minDist * minDist && distSq > 0.0001) {
      const dist = Math.sqrt(distSq);
      const push = (minDist - dist) * 0.92;
      nx += (dx / dist) * push;
      ny += (dy / dist) * push;
    }
  }

  const fromCenterX = nx - WORLD_CENTER;
  const fromCenterY = ny - WORLD_CENTER;
  const distCenter = Math.hypot(fromCenterX, fromCenterY);
  const maxDist = BORDER_FOREST_MIN - radius - 4;
  if (distCenter > maxDist && distCenter > 0.0001) {
    nx = WORLD_CENTER + (fromCenterX / distCenter) * maxDist;
    ny = WORLD_CENTER + (fromCenterY / distCenter) * maxDist;
  }

  return { x: nx, y: ny };
}

export interface BorderTreeSpec {
  x: number;
  y: number;
  variant: number;
}

/** Deterministic triple-ring impenetrable dense border forest wall framing the outer edge of the map. */
export function getBorderTrees(seed: number): BorderTreeSpec[] {
  const rng = createRng(seed ^ 0x51a7b3);
  const out: BorderTreeSpec[] = [];
  const rings = [
    { r: 944, count: 195 },
    { r: 974, count: 215 },
    { r: 1004, count: 230 },
  ];
  for (const ring of rings) {
    for (let i = 0; i < ring.count; i++) {
      const angle = (i / ring.count) * Math.PI * 2 + rng.range(-0.018, 0.018);
      const r = ring.r + rng.range(-10, 10);
      out.push({
        x: Math.round(WORLD_CENTER + Math.cos(angle) * r),
        y: Math.round(WORLD_CENTER + Math.sin(angle) * r),
        variant: rng.int(0, 4),
      });
    }
  }
  return out;
}
