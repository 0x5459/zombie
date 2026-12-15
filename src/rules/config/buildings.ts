import { WORLD_CENTER } from './constants.ts';
import type { BranchId, BuildingKind, BuildingSlotDef } from '../types.ts';

const C = WORLD_CENTER;

/**
 * 13 处对称固定点位：
 * - 1 中心主基地
 * - 4 四面路口防御围墙 (N / S / E / W)
 * - 4 四角自动箭塔 (NE / NW / SE / SW)
 * - 4 外沿地刺/减速陷阱 (N / S / E / W 围墙外侧)
 */
export const BUILDING_SLOTS: readonly BuildingSlotDef[] = [
  { id: 'keep', kind: 'keep', dir: 'CENTER', x: C, y: C, width: 58, height: 54, interactRadius: 46 },

  { id: 'wall_N', kind: 'wall', dir: 'N', x: C, y: C - 134, width: 56, height: 22, interactRadius: 34 },
  { id: 'wall_S', kind: 'wall', dir: 'S', x: C, y: C + 134, width: 56, height: 22, interactRadius: 34 },
  { id: 'wall_W', kind: 'wall', dir: 'W', x: C - 134, y: C, width: 22, height: 56, interactRadius: 34 },
  { id: 'wall_E', kind: 'wall', dir: 'E', x: C + 134, y: C, width: 22, height: 56, interactRadius: 34 },

  { id: 'tower_NW', kind: 'tower', dir: 'NW', x: C - 102, y: C - 102, width: 28, height: 32, interactRadius: 30 },
  { id: 'tower_NE', kind: 'tower', dir: 'NE', x: C + 102, y: C - 102, width: 28, height: 32, interactRadius: 30 },
  { id: 'tower_SW', kind: 'tower', dir: 'SW', x: C - 102, y: C + 102, width: 28, height: 32, interactRadius: 30 },
  { id: 'tower_SE', kind: 'tower', dir: 'SE', x: C + 102, y: C + 102, width: 28, height: 32, interactRadius: 30 },

  { id: 'trap_N', kind: 'trap', dir: 'N', x: C, y: C - 188, width: 42, height: 28, interactRadius: 32 },
  { id: 'trap_S', kind: 'trap', dir: 'S', x: C, y: C + 188, width: 42, height: 28, interactRadius: 32 },
  { id: 'trap_W', kind: 'trap', dir: 'W', x: C - 188, y: C, width: 28, height: 42, interactRadius: 32 },
  { id: 'trap_E', kind: 'trap', dir: 'E', x: C + 188, y: C, width: 28, height: 42, interactRadius: 32 },
];

export interface Cost {
  wood: number;
  soul: number;
}

export const BUILDING_COSTS: Record<BuildingKind, Record<1 | 2 | 3, Cost>> = {
  keep: {
    1: { wood: 0, soul: 0 },
    2: { wood: 90, soul: 20 },
    3: { wood: 180, soul: 45 },
  },
  wall: {
    1: { wood: 30, soul: 0 },
    2: { wood: 55, soul: 12 },
    3: { wood: 110, soul: 25 },
  },
  tower: {
    1: { wood: 45, soul: 0 },
    2: { wood: 75, soul: 18 },
    3: { wood: 140, soul: 35 },
  },
  trap: {
    1: { wood: 25, soul: 0 },
    2: { wood: 50, soul: 10 },
    3: { wood: 95, soul: 20 },
  },
};

export interface BranchDef {
  id: BranchId;
  kind: Exclude<BuildingKind, 'keep'>;
  name: string;
  lv3Name: string;
  tag: string;
  desc: string;
  lv3Desc: string;
  color: string;
}

export const BRANCH_DEFS: Record<Exclude<BranchId, 'none'>, BranchDef> = {
  wall_thorn: {
    id: 'wall_thorn',
    kind: 'wall',
    name: '荆棘血刺墙',
    lv3Name: '血棘壁垒',
    tag: '嗜血 / 反伤',
    desc: '高血量（520），反弹 35% 近战伤害并施加「流血」。',
    lv3Desc: 'HP 950，反伤 50%，受击高频迸发血刺波。',
    color: '#e85568',
  },
  wall_tesla: {
    id: 'wall_tesla',
    kind: 'wall',
    name: '符文导雷栅',
    lv3Name: '雷霆电网',
    tag: '雷霆 / 充能',
    desc: 'HP 440，受击释放连锁电弧并施加「感电」。',
    lv3Desc: 'HP 820，周期性主动对近身僵尸放电清场。',
    color: '#b66dff',
  },
  tower_crossbow: {
    id: 'tower_crossbow',
    kind: 'tower',
    name: '迅捷连弩塔',
    lv3Name: '穿透火箭塔',
    tag: '点杀 / 暴击',
    desc: '双发高频齐射，高暴击，优先狙杀后排萨满与吐酸僵尸。',
    lv3Desc: '三连发穿透火箭，点燃沿途全部目标。',
    color: '#f5b841',
  },
  tower_mortar: {
    id: 'tower_mortar',
    kind: 'tower',
    name: '烈焰迫击炮',
    lv3Name: '熔火重炮',
    tag: '烈焰 / 破甲',
    desc: '大范围溅射燃烧弹，对拆墙巨汉与密集尸潮造成破甲群伤。',
    lv3Desc: '炮弹落地残留 4 秒熔岩火海，持续焚烧与破甲。',
    color: '#ff6e3a',
  },
  trap_tar: {
    id: 'trap_tar',
    kind: 'trap',
    name: '焦油烈焰坑',
    lv3Name: '地狱油海',
    tag: '烈焰 / 易燃',
    desc: '持续灼烧，敌人沾染「易燃」受到火伤额外 +40%。',
    lv3Desc: '剧烈焚烧，在油海内阵亡的敌人触发范围殉爆。',
    color: '#ff8a3d',
  },
  trap_frost: {
    id: 'trap_frost',
    kind: 'trap',
    name: '霜冻泥沼阵',
    lv3Name: '永冻冰渊',
    tag: '寒霜 / 控场',
    desc: '强力减速 50% 并叠层「冰缓」，满层冻结敌人 1.5 秒。',
    lv3Desc: '极速冻结，冻结目标额外承受 +35% 碎冰易伤。',
    color: '#63dcff',
  },
};

export const BRANCH_OPTIONS: Record<Exclude<BuildingKind, 'keep'>, [Exclude<BranchId, 'none'>, Exclude<BranchId, 'none'>]> = {
  wall: ['wall_thorn', 'wall_tesla'],
  tower: ['tower_crossbow', 'tower_mortar'],
  trap: ['trap_tar', 'trap_frost'],
};

export function getBuildingMaxHp(kind: BuildingKind, level: 0 | 1 | 2 | 3, branch: BranchId): number {
  if (level === 0) return 0;
  if (kind === 'keep') {
    return level === 1 ? 800 : level === 2 ? 1300 : 2000;
  }
  if (kind === 'wall') {
    if (level === 1) return 260;
    if (branch === 'wall_tesla') return level === 2 ? 440 : 820;
    return level === 2 ? 520 : 950;
  }
  if (kind === 'tower') {
    return level === 1 ? 190 : level === 2 ? 320 : 500;
  }
  return level === 1 ? 180 : level === 2 ? 290 : 440;
}

export function getRuinRestoreWoodCost(kind: BuildingKind, savedLevel: 0 | 1 | 2 | 3): number {
  if (savedLevel <= 0) return BUILDING_COSTS[kind][1].wood;
  let totalWood = 0;
  for (let lv = 1; lv <= savedLevel; lv++) {
    totalWood += BUILDING_COSTS[kind][lv as 1 | 2 | 3].wood;
  }
  return Math.max(12, Math.round(totalWood * 0.5));
}

export function getBuildingDisplayName(kind: BuildingKind, level: 0 | 1 | 2 | 3, branch: BranchId): string {
  if (kind === 'keep') {
    return level <= 1 ? '守夜木屋营火' : level === 2 ? '石木哨所' : '锻铁黎明要塞';
  }
  if (level === 0) {
    return kind === 'wall' ? '围墙地基' : kind === 'tower' ? '箭塔地基' : '陷阱地基';
  }
  if (level === 1 || branch === 'none') {
    return kind === 'wall' ? '削尖木桩墙' : kind === 'tower' ? '木制连弩塔' : '下沉地刺坑';
  }
  const def = BRANCH_DEFS[branch];
  return level === 2 ? def.name : def.lv3Name;
}
