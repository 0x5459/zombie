import { Rarity } from './weapons';

export type TreeTier = 'pine' | 'oak' | 'ancient';

export interface TreeDef {
  tier: TreeTier;
  name: string;
  hp: number;
  woodMin: number;
  woodMax: number;
  baseDropChance: number;
  radius: number;
  ringMin: number;
  ringMax: number;
  count: number;
  textureKey: string;
  stumpKey: string;
  rarityWeightsByDay: Record<number, Partial<Record<Rarity, number>>>;
}

export const TREE_DEFS: Record<TreeTier, TreeDef> = {
  pine: {
    tier: 'pine',
    name: '松树',
    hp: 45,
    woodMin: 4,
    woodMax: 5,
    baseDropChance: 0.14,
    radius: 22,
    ringMin: 398,
    ringMax: 668,
    count: 145,
    textureKey: 'tree_pine',
    stumpKey: 'stump_pine',
    rarityWeightsByDay: {
      1: { 2: 88, 3: 12 },
      2: { 2: 65, 3: 35 },
      3: { 2: 40, 3: 52, 4: 8 },
      4: { 2: 20, 3: 60, 4: 20 },
      5: { 3: 65, 4: 30, 5: 5 },
    },
  },
  oak: {
    tier: 'oak',
    name: '厚皮橡树',
    hp: 112,
    woodMin: 9,
    woodMax: 11,
    baseDropChance: 0.24,
    radius: 28,
    ringMin: 655,
    ringMax: 942,
    count: 135,
    textureKey: 'tree_oak',
    stumpKey: 'stump_oak',
    rarityWeightsByDay: {
      1: { 2: 45, 3: 50, 4: 5 },
      2: { 2: 20, 3: 62, 4: 18 },
      3: { 3: 45, 4: 48, 5: 7 },
      4: { 3: 25, 4: 58, 5: 17 },
      5: { 3: 15, 4: 58, 5: 27 },
    },
  },
  ancient: {
    tier: 'ancient',
    name: '灵光古树',
    hp: 235,
    woodMin: 18,
    woodMax: 22,
    baseDropChance: 0.45,
    radius: 34,
    ringMin: 930,
    ringMax: 1158,
    count: 68,
    textureKey: 'tree_ancient',
    stumpKey: 'stump_ancient',
    rarityWeightsByDay: {
      1: { 3: 75, 4: 25 },
      2: { 3: 42, 4: 50, 5: 8 },
      3: { 3: 15, 4: 60, 5: 25 },
      4: { 4: 48, 5: 52 },
      5: { 4: 32, 5: 68 },
    },
  },
};

export function rollRarityForTree(tier: TreeTier, day: number): Rarity {
  const clampedDay = Math.max(1, Math.min(5, day));
  const weights = TREE_DEFS[tier].rarityWeightsByDay[clampedDay];
  let total = 0;
  for (const w of Object.values(weights)) total += w ?? 0;
  let r = Math.random() * total;
  for (const [k, w] of Object.entries(weights)) {
    r -= w ?? 0;
    if (r <= 0) return Number(k) as Rarity;
  }
  return 2;
}
