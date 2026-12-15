import type { CurseId, DifficultyId, TalentId } from '../types.ts';

export const INTERNAL_WIDTH = 640;
export const INTERNAL_HEIGHT = 360;
export const TILE_SIZE = 16;
export const WORLD_TILES = 128;
export const WORLD_SIZE = WORLD_TILES * TILE_SIZE; // 2048
export const WORLD_CENTER = WORLD_SIZE / 2; // 1024

export const CAMP_RADIUS = 208;
export const INNER_FOREST_MIN = 216;
export const INNER_FOREST_MAX = 445;
export const MID_FOREST_MAX = 685;
export const OUTER_FOREST_MAX = 928;
export const BORDER_FOREST_MIN = 940;

export const DAY_DURATION = 55;
export const DUSK_WARNING_SECONDS = 10;
export const DAWN_DURATION = 2.6;
export const NIGHT_DURATIONS = [50, 55, 60, 65, 65, 70, 75] as const;

export const PLAYER_BASE_SPEED = 108;
export const PLAYER_BASE_HP = 120;
export const PLAYER_RADIUS = 6;
export const DASH_SPEED = 410;
export const DASH_DURATION = 0.18;
export const DASH_COOLDOWN = 2.2;
export const PERFECT_DODGE_WINDOW = 0.16;
export const RESPAWN_DURATION = 4.0;
export const RECALL_DURATION = 2.5;
export const BASE_BUILD_TIME = 0.8;

export const DIFFICULTY_META: Record<
  DifficultyId,
  {
    name: string;
    desc: string;
    enemyHpMult: number;
    enemyDmgMult: number;
    spawnMult: number;
    scoreMult: number;
  }
> = {
  standard: {
    name: '标准守夜',
    desc: '经典 7 天心流平衡，推荐首次体验与常规流派构筑。',
    enemyHpMult: 1.0,
    enemyDmgMult: 1.0,
    spawnMult: 1.0,
    scoreMult: 1.0,
  },
  bloodmoon: {
    name: '困难血月',
    desc: '尸潮更凶猛且精英更密集，考验防线分支与极限闪避。',
    enemyHpMult: 1.28,
    enemyDmgMult: 1.25,
    spawnMult: 1.22,
    scoreMult: 1.45,
  },
  nightmare: {
    name: '梦魇永夜',
    desc: '高压极限试炼，敌人全面狂化，唯有完美协同方可破晓。',
    enemyHpMult: 1.6,
    enemyDmgMult: 1.5,
    spawnMult: 1.45,
    scoreMult: 2.0,
  },
};

export interface CurseDef {
  id: CurseId;
  name: string;
  desc: string;
  scoreBonus: number;
}

export const CURSES: readonly CurseDef[] = [
  {
    id: 'perpetual_fog',
    name: '永驻暗雾',
    desc: '每晚视野光圈额外缩小 18%，压迫感拉满。',
    scoreBonus: 0.2,
  },
  {
    id: 'raging_brutes',
    name: '巨汉狂化',
    desc: '拆墙巨汉与 Boss 血量 +25%，攻城威力更强。',
    scoreBonus: 0.25,
  },
  {
    id: 'scarce_timber',
    name: '林木减产',
    desc: '所有树木木材产出减少 20%，资源规划更严苛。',
    scoreBonus: 0.25,
  },
  {
    id: 'no_dawn_aegis',
    name: '无黎明庇护',
    desc: '取消主基地每局 1 次濒死锁血护盾。',
    scoreBonus: 0.3,
  },
  {
    id: 'swift_horde',
    name: '狂躁尸潮',
    desc: '全体僵尸移动速度 +15%。',
    scoreBonus: 0.2,
  },
  {
    id: 'fragile_walls',
    name: '朽坏石垣',
    desc: '天亮晨光自动修缮由 40% 降至 15%。',
    scoreBonus: 0.2,
  },
];

export interface TalentDef {
  id: TalentId;
  name: string;
  desc: string;
  maxRank: number;
  costs: readonly number[];
  perRankLabel: string;
}

export const TALENTS: readonly TalentDef[] = [
  {
    id: 'starting_wood',
    name: '先遣原木',
    desc: '开局额外携带木材，首日更快落成防线。',
    maxRank: 3,
    costs: [30, 60, 100],
    perRankLabel: '+15 初始木材',
  },
  {
    id: 'dash_cooldown',
    name: '夜行疾步',
    desc: '缩短冲刺冷却，提升极限闪避与外圈跑图手感。',
    maxRank: 3,
    costs: [35, 70, 120],
    perRankLabel: '-8% 冲刺冷却',
  },
  {
    id: 'relic_reroll',
    name: '星象重铸',
    desc: '单局破晓圣物三选一获得额外免费重随次数。',
    maxRank: 2,
    costs: [50, 110],
    perRankLabel: '+1 免费重随',
  },
  {
    id: 'max_hp',
    name: '守夜体魄',
    desc: '提升守夜人最大生命值与脱战回复速度。',
    maxRank: 3,
    costs: [30, 65, 110],
    perRankLabel: '+15 最大生命',
  },
  {
    id: 'soul_bonus',
    name: '秘林引魂',
    desc: '击杀精英与砍伐灵光古树额外获取灵髓。',
    maxRank: 3,
    costs: [45, 90, 150],
    perRankLabel: '+10% 灵髓产出',
  },
  {
    id: 'build_speed',
    name: '巧匠之手',
    desc: '加快踩点建造、升级与废墟复原速度。',
    maxRank: 2,
    costs: [40, 90],
    perRankLabel: '-12% 踩点耗时',
  },
];

export const ASCENSION_COSTS: Record<number, number> = {
  0: 10, // 白 -> 绿 (2刃)
  1: 18, // 绿 -> 蓝 (3刃)
  2: 30, // 蓝 -> 紫 (3刃)
  3: 45, // 紫 -> 橙 (4刃)
};

export const RARITY_NAMES = ['白装', '绿装', '蓝装', '紫装', '橙装'] as const;
export const RARITY_COLORS = ['#d8dee6', '#5ad47a', '#4da8ff', '#c56cf0', '#ff9f2e'] as const;
export const RARITY_BLADE_CAP = [1, 2, 3, 3, 4] as const;

export const TREE_STATS = {
  pine: { hp: 28, radius: 4.5, wood: 5, soulChance: 0, soulMin: 0, soulMax: 0, dropChance: 0.065, regrowRate: 0.45, fallDamage: 48, fallStun: 0.85, fallLength: 42 },
  oak: { hp: 62, radius: 6, wood: 12, soulChance: 0.28, soulMin: 1, soulMax: 1, dropChance: 0.15, regrowRate: 0.68, fallDamage: 98, fallStun: 1.4, fallLength: 50 },
  ancient: { hp: 125, radius: 7.5, wood: 24, soulChance: 1.0, soulMin: 4, soulMax: 6, dropChance: 0.36, regrowRate: 0.9, fallDamage: 185, fallStun: 2.0, fallLength: 60 },
  wonder: { hp: 95, radius: 7.5, wood: 35, soulChance: 1.0, soulMin: 12, soulMax: 14, dropChance: 1.0, regrowRate: 0, fallDamage: 210, fallStun: 2.2, fallLength: 60 },
} as const;
