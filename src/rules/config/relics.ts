import type { RelicId, RelicPool } from '../types.ts';

export interface RelicDef {
  id: RelicId;
  name: string;
  pool: RelicPool;
  poolLabel: string;
  desc: string;
  color: string;
}

export const RELICS: Record<RelicId, RelicDef> = {
  // Fire synergy
  tar_detonation: {
    id: 'tar_detonation',
    name: '焦油爆燃',
    pool: 'fire',
    poolLabel: '烈焰协同',
    desc: '灼烧敌人踏入焦油坑触发 65 伤害范围殉爆并刷新燃烧。',
    color: '#ff7b3b',
  },
  ember_boots: {
    id: 'ember_boots',
    name: '余烬之靴',
    pool: 'fire',
    poolLabel: '烈焰协同',
    desc: '冲刺沿途留下持续 3 秒的炽热火径，灼烧并点燃追兵。',
    color: '#ff8e42',
  },
  blazing_timber: {
    id: 'blazing_timber',
    name: '爆裂松脂',
    pool: 'fire',
    poolLabel: '烈焰协同',
    desc: '倒木碾压附带猛烈烈焰爆发，对沿途敌人施加高额灼烧。',
    color: '#ff6629',
  },
  wildfire_spread: {
    id: 'wildfire_spread',
    name: '野火燎原',
    pool: 'fire',
    poolLabel: '烈焰协同',
    desc: '灼烧状态僵尸阵亡时爆炸并将灼烧传染给 70px 内敌人。',
    color: '#ff944d',
  },
  cinder_forge: {
    id: 'cinder_forge',
    name: '余火淬刃',
    pool: 'fire',
    poolLabel: '烈焰协同',
    desc: '所有火焰灼烧与迫击炮伤害提升 35%，觉醒技充能 +15%。',
    color: '#ffa94d',
  },

  // Frost synergy
  shatter_lumberjack: {
    id: 'shatter_lumberjack',
    name: '碎冰伐木工',
    pool: 'frost',
    poolLabel: '寒霜协同',
    desc: '冻结敌人被倒木砸中时触发 300% 碎冰爆裂并向四周射出冰刺。',
    color: '#63dcff',
  },
  cryo_bolts: {
    id: 'cryo_bolts',
    name: '极寒箭矢',
    pool: 'frost',
    poolLabel: '寒霜协同',
    desc: '所有箭塔攻击附带「冰缓」，命中冻结敌人额外溅射冰霜碎片。',
    color: '#7ee6ff',
  },
  frost_aegis: {
    id: 'frost_aegis',
    name: '霜盾守望',
    pool: 'frost',
    poolLabel: '寒霜协同',
    desc: '每冻结 1 名敌人，回复守夜人 3 HP 并为最近围墙回复 8 HP。',
    color: '#52c7f2',
  },
  permafrost_aura: {
    id: 'permafrost_aura',
    name: '永冻凛风',
    pool: 'frost',
    poolLabel: '寒霜协同',
    desc: '武器环绕外圈散发寒气，持续减速靠近敌人 22% 并叠加冰缓。',
    color: '#88eeff',
  },
  glacial_echo: {
    id: 'glacial_echo',
    name: '冰晶回响',
    pool: 'frost',
    poolLabel: '寒霜协同',
    desc: '冻结持续时间 +40%，对冰缓或冻结敌人造成 +28% 额外伤害。',
    color: '#4db8ff',
  },

  // Lightning synergy
  high_voltage_grid: {
    id: 'high_voltage_grid',
    name: '高压导雷网',
    pool: 'lightning',
    poolLabel: '雷霆协同',
    desc: '雷链触发或导雷栅受击时，额外向周围弹射 4 道高压电弧。',
    color: '#c56cf0',
  },
  static_crossbow: {
    id: 'static_crossbow',
    name: '静电连弩',
    pool: 'lightning',
    poolLabel: '雷霆协同',
    desc: '箭塔每次攻击有 30% 概率触发小型落雷并附加「感电」。',
    color: '#d48cff',
  },
  thunder_dodge: {
    id: 'thunder_dodge',
    name: '雷霆闪避',
    pool: 'lightning',
    poolLabel: '雷霆协同',
    desc: '极限闪避震荡波附带 80 雷击伤害、全员感电并回复 25 战意。',
    color: '#b05cff',
  },
  chain_overload: {
    id: 'chain_overload',
    name: '超载电弧',
    pool: 'lightning',
    poolLabel: '雷霆协同',
    desc: '连锁闪电弹射次数 +2，感电易伤由 20% 提升至 35%。',
    color: '#e0a6ff',
  },
  storm_caller: {
    id: 'storm_caller',
    name: '召雷图腾',
    pool: 'lightning',
    poolLabel: '雷霆协同',
    desc: '每 4 秒自动向视野内血量最高的敌人劈下一道 75 伤天雷。',
    color: '#a36bff',
  },

  // Blood & Action skill
  centrifugal_overload: {
    id: 'centrifugal_overload',
    name: '离心超载',
    pool: 'blood_skill',
    poolLabel: '嗜血与操作',
    desc: '收缩变轨满 1.2 秒后松开外扩，2 秒内武器必定暴击且半径 +30%。',
    color: '#ff4d6d',
  },
  blood_thorns: {
    id: 'blood_thorns',
    name: '血祭尖刺',
    pool: 'blood_skill',
    poolLabel: '嗜血与操作',
    desc: '荆棘墙反伤与流血伤害的 25% 转化为守夜人生命与战意。',
    color: '#e8435e',
  },
  lumber_frenzy: {
    id: 'lumber_frenzy',
    name: '砍树狂热',
    pool: 'blood_skill',
    poolLabel: '嗜血与操作',
    desc: '本局每砍倒 10 棵树，武器转速永久 +2.5%（最高 +45%）。',
    color: '#ff6b7a',
  },
  executioner_edge: {
    id: 'executioner_edge',
    name: '处决之刃',
    pool: 'blood_skill',
    poolLabel: '嗜血与操作',
    desc: '对生命低于 35% 的敌人造成 +45% 斩杀伤害并掉落双倍战意。',
    color: '#d9324e',
  },
  crimson_harvest: {
    id: 'crimson_harvest',
    name: '猩红收割',
    pool: 'blood_skill',
    poolLabel: '嗜血与操作',
    desc: '武器命中附带 +4% 吸血，且连斩达到 10 层时移速 +18%。',
    color: '#ff3b5c',
  },

  // Fortress & Economy
  field_engineer: {
    id: 'field_engineer',
    name: '战地工匠',
    pool: 'fortress',
    poolLabel: '基建运营',
    desc: '踩点建造、升级与废墟复原耗时由 0.8s 缩至 0.45s，建筑血量 +20%。',
    color: '#f5c451',
  },
  soul_siphon: {
    id: 'soul_siphon',
    name: '灵髓虹吸',
    pool: 'fortress',
    poolLabel: '基建运营',
    desc: '所有灵髓获取 +25%，箭塔击杀有 15% 概率额外爆出灵髓。',
    color: '#5be2b3',
  },
  vanguard_bounty: {
    id: 'vanguard_bounty',
    name: '先手重赏',
    pool: 'fortress',
    poolLabel: '基建运营',
    desc: '提前按 F 迎战获得的木材与灵髓赏金翻倍，且开夜直接满盾护体。',
    color: '#ffd166',
  },
  salvage_master: {
    id: 'salvage_master',
    name: '锻造大师',
    pool: 'fortress',
    poolLabel: '基建运营',
    desc: '自动分解低阶装备获得的精炼伤害翻倍（+6%），并额外掉 6 灵髓。',
    color: '#e9c46a',
  },
  beacon_overdrive: {
    id: 'beacon_overdrive',
    name: '烽火超频',
    pool: 'fortress',
    poolLabel: '基建运营',
    desc: '全部自动箭塔攻速 +22%，射程 +20%，主基地照明范围扩大 25%。',
    color: '#ffbe55',
  },
};

export const RELIC_LIST: readonly RelicDef[] = Object.values(RELICS);
