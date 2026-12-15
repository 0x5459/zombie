import { CardinalDir, WORLD_CENTER } from './constants';

export type PadType = 'base' | 'wall' | 'tower' | 'trap';

export interface PadLevelStats {
  level: 1 | 2 | 3;
  name: string;
  cost: number; // cost to build (Lv1) or upgrade to this level
  maxHp: number;
  lightRadius: number;
  // Wall
  thornsDamage?: number;
  // Tower
  damage?: number;
  fireRateMs?: number;
  range?: number;
  multiShot?: number;
  // Trap
  trapDamage?: number;
  trapIntervalMs?: number;
  slowFactor?: number;
  trapRadius?: number;
  ignites?: boolean;
  // Base
  regenPerSec?: number;
  towerBoost?: number; // multiplier on tower fire speed
}

export const PAD_CONFIGS: Record<PadType, { title: string; standRadius: number; levels: Record<1 | 2 | 3, PadLevelStats> }> = {
  base: {
    title: '中心主基地',
    standRadius: 84,
    levels: {
      1: { level: 1, name: '林地营火', cost: 0, maxHp: 500, lightRadius: 270, regenPerSec: 5, towerBoost: 1.0 },
      2: { level: 2, name: '铁木要塞', cost: 24, maxHp: 850, lightRadius: 345, regenPerSec: 9, towerBoost: 1.15 },
      3: { level: 3, name: '圣火堡垒', cost: 44, maxHp: 1350, lightRadius: 430, regenPerSec: 15, towerBoost: 1.3 },
    },
  },
  wall: {
    title: '防御围墙',
    standRadius: 46,
    levels: {
      1: { level: 1, name: '木栅栏', cost: 10, maxHp: 280, lightRadius: 70, thornsDamage: 0 },
      2: { level: 2, name: '铁木拒马', cost: 18, maxHp: 560, lightRadius: 95, thornsDamage: 14 },
      3: { level: 3, name: '尖刺堡壁', cost: 30, maxHp: 980, lightRadius: 120, thornsDamage: 30 },
    },
  },
  tower: {
    title: '自动箭塔',
    standRadius: 44,
    levels: {
      1: { level: 1, name: '木制箭塔', cost: 14, maxHp: 200, lightRadius: 165, damage: 24, fireRateMs: 880, range: 340, multiShot: 1 },
      2: { level: 2, name: '双弩哨塔', cost: 24, maxHp: 340, lightRadius: 215, damage: 34, fireRateMs: 680, range: 395, multiShot: 2 },
      3: { level: 3, name: '烈火连弩塔', cost: 38, maxHp: 520, lightRadius: 265, damage: 50, fireRateMs: 470, range: 455, multiShot: 2 },
    },
  },
  trap: {
    title: '地刺陷阱',
    standRadius: 45,
    levels: {
      1: { level: 1, name: '荆棘地刺', cost: 8, maxHp: 9999, lightRadius: 65, trapDamage: 16, trapIntervalMs: 650, slowFactor: 0.65, trapRadius: 56 },
      2: { level: 2, name: '精钢拒刺', cost: 16, maxHp: 9999, lightRadius: 95, trapDamage: 28, trapIntervalMs: 560, slowFactor: 0.55, trapRadius: 68 },
      3: { level: 3, name: '炼狱火刺阵', cost: 28, maxHp: 9999, lightRadius: 145, trapDamage: 44, trapIntervalMs: 480, slowFactor: 0.48, trapRadius: 80, ignites: true },
    },
  },
};

export interface FixedPadPlacement {
  id: string;
  type: PadType;
  x: number;
  y: number;
  orientation: 'horizontal' | 'vertical' | 'none';
  dir?: CardinalDir;
  label: string;
}

const C = WORLD_CENTER;
const WALL_DIST = 194;
const TRAP_DIST = 312;
const TOWER_DIST = 178; // diagonal offset: 178 / sqrt(2) ≈ 126
const DIAG = Math.round(TOWER_DIST / Math.SQRT2);

export const FIXED_PAD_LAYOUT: FixedPadPlacement[] = [
  // Center Base
  { id: 'base', type: 'base', x: C, y: C, orientation: 'none', label: '中心主基地' },

  // 4 Cardinal Walls
  { id: 'wall_N', type: 'wall', x: C, y: C - WALL_DIST, orientation: 'horizontal', dir: 'N', label: '北侧围墙' },
  { id: 'wall_S', type: 'wall', x: C, y: C + WALL_DIST, orientation: 'horizontal', dir: 'S', label: '南侧围墙' },
  { id: 'wall_E', type: 'wall', x: C + WALL_DIST, y: C, orientation: 'vertical', dir: 'E', label: '东侧围墙' },
  { id: 'wall_W', type: 'wall', x: C - WALL_DIST, y: C, orientation: 'vertical', dir: 'W', label: '西侧围墙' },

  // 4 Diagonal Arrow Towers
  { id: 'tower_NE', type: 'tower', x: C + DIAG, y: C - DIAG, orientation: 'none', label: '东北箭塔' },
  { id: 'tower_NW', type: 'tower', x: C - DIAG, y: C - DIAG, orientation: 'none', label: '西北箭塔' },
  { id: 'tower_SE', type: 'tower', x: C + DIAG, y: C + DIAG, orientation: 'none', label: '东南箭塔' },
  { id: 'tower_SW', type: 'tower', x: C - DIAG, y: C + DIAG, orientation: 'none', label: '西南箭塔' },

  // 4 Outer Spike / Slow Traps
  { id: 'trap_N', type: 'trap', x: C, y: C - TRAP_DIST, orientation: 'none', dir: 'N', label: '北侧地刺' },
  { id: 'trap_S', type: 'trap', x: C, y: C + TRAP_DIST, orientation: 'none', dir: 'S', label: '南侧地刺' },
  { id: 'trap_E', type: 'trap', x: C + TRAP_DIST, y: C, orientation: 'none', dir: 'E', label: '东侧地刺' },
  { id: 'trap_W', type: 'trap', x: C - TRAP_DIST, y: C, orientation: 'none', dir: 'W', label: '西侧地刺' },
];
