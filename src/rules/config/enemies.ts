import type { EnemyKind, NightEventId } from '../types.ts';

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  desc: string;
  hp: number;
  shield: number;
  armor: number;
  speed: number;
  damage: number;
  radius: number;
  soulReward: number;
  budgetCost: number;
  wallDmgMult: number;
  isBoss?: boolean;
}

export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
  walker: {
    kind: 'walker',
    name: '腐朽行尸',
    desc: '成群推进的暗林行尸，持续消耗围墙耐久。',
    hp: 52,
    shield: 0,
    armor: 0,
    speed: 38,
    damage: 11,
    radius: 7,
    soulReward: 1,
    budgetCost: 1,
    wallDmgMult: 1.0,
  },
  runner: {
    kind: 'runner',
    name: '疾跑丧尸',
    desc: '速度极快，擅长绕道突袭守夜人或直扑防线缺口。',
    hp: 36,
    shield: 0,
    armor: 0,
    speed: 74,
    damage: 10,
    radius: 6,
    soulReward: 1,
    budgetCost: 1.3,
    wallDmgMult: 0.9,
  },
  brute: {
    kind: 'brute',
    name: '拆墙巨汉',
    desc: '高甲巨力丧尸，重锤对围墙与基地造成 2.5 倍毁灭伤害。',
    hp: 210,
    shield: 0,
    armor: 0.35,
    speed: 28,
    damage: 24,
    radius: 12,
    soulReward: 4,
    budgetCost: 4,
    wallDmgMult: 2.5,
  },
  spitter: {
    kind: 'spitter',
    name: '吐酸僵尸',
    desc: '在围墙外远程喷射腐蚀酸液池，持续溶解防线与走位空间。',
    hp: 68,
    shield: 0,
    armor: 0.05,
    speed: 42,
    damage: 14,
    radius: 7.5,
    soulReward: 3,
    budgetCost: 2.5,
    wallDmgMult: 1.2,
  },
  shaman: {
    kind: 'shaman',
    name: '熄火萨满',
    desc: '躲在尸潮后排为前方僵尸套盾，并吟唱压暗附近箭塔火光。',
    hp: 95,
    shield: 45,
    armor: 0.1,
    speed: 35,
    damage: 12,
    radius: 8,
    soulReward: 5,
    budgetCost: 3.8,
    wallDmgMult: 0.8,
  },
  stalker: {
    kind: 'stalker',
    name: '迷雾潜行者',
    desc: '暗夜与迷雾中的致命猎手，潜伏逼近并以红眼突袭守夜人。',
    hp: 78,
    shield: 0,
    armor: 0,
    speed: 86,
    damage: 18,
    radius: 7,
    soulReward: 4,
    budgetCost: 3,
    wallDmgMult: 0.8,
  },
  boss_treant: {
    kind: 'boss_treant',
    name: '朽木瘟疫巨像',
    desc: '第 4 晚中阶 Boss：根须震地瘫痪陷阱，半血硬化蓄力可被倒木或爆发打断！',
    hp: 1550,
    shield: 0,
    armor: 0.28,
    speed: 31,
    damage: 34,
    radius: 18,
    soulReward: 38,
    budgetCost: 0,
    wallDmgMult: 2.2,
    isBoss: true,
  },
  boss_king: {
    kind: 'boss_king',
    name: '角冠尸王',
    desc: '第 7 晚终局 Boss：三阶段机制领主，裂地重斩、熄灯血月、绝命破晓蓄力！',
    hp: 3400,
    shield: 200,
    armor: 0.3,
    speed: 42,
    damage: 42,
    radius: 20,
    soulReward: 80,
    budgetCost: 0,
    wallDmgMult: 2.5,
    isBoss: true,
  },
  totem: {
    kind: 'totem',
    name: '暗影灵髓图腾',
    desc: '夜象事件生成的强化图腾，持续鼓舞尸潮；主动出墙击毁获海量灵髓与装备！',
    hp: 260,
    shield: 80,
    armor: 0.15,
    speed: 0,
    damage: 0,
    radius: 12,
    soulReward: 22,
    budgetCost: 0,
    wallDmgMult: 0,
  },
};

export const NIGHT_EVENT_META: Record<
  NightEventId,
  { name: string; desc: string; badgeColor: string }
> = {
  calm: {
    name: '宁静寒夜',
    desc: '常规多路攻城，无负面天象，适合稳固升级核心防线。',
    badgeColor: '#7eb8da',
  },
  fog: {
    name: '浓雾之夜',
    desc: '火光视野缩减 25%，警戒圈敌人显红；当晚灵髓掉落 +20%。',
    badgeColor: '#98a9bc',
  },
  bloodmoon: {
    name: '焦土血月',
    desc: '僵尸移速 +18%、攻速 +15%，但灵髓收益翻倍且战意获取 +30%。',
    badgeColor: '#e63946',
  },
  totems: {
    name: '灵髓图腾突袭',
    desc: '中圈空地升起 2 座暗影图腾强化尸潮，击破必掉高阶装备与海量灵髓！',
    badgeColor: '#c56cf0',
  },
};
