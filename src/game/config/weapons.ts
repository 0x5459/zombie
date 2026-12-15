export type Rarity = 1 | 2 | 3 | 4 | 5;

export type WeaponSpecialType =
  | 'none'
  | 'lumber_bonus'
  | 'heavy_knockback'
  | 'wide_cleave'
  | 'frost_slow'
  | 'flame_burn'
  | 'chain_lightning'
  | 'vampire_saw'
  | 'solar_cataclysm';

export interface WeaponDef {
  id: string;
  name: string;
  rarity: Rarity;
  damage: number;
  chopPower: number;
  bladeCount: number;
  orbitRadius: number;
  orbitSpeedRad: number; // radians per second
  hitRadius: number;
  knockback: number;
  special: WeaponSpecialType;
  specialDesc: string;
  slashColor: number;
  bladeColor: number;
  handleColor: number;
  textureKey: string;
}

export const RARITY_META: Record<Rarity, { label: string; colorHex: string; colorNum: number; salvageWood: number }> = {
  1: { label: '普通', colorHex: '#d4cdc2', colorNum: 0xd4cdc2, salvageWood: 5 },
  2: { label: '精良', colorHex: '#62bd76', colorNum: 0x62bd76, salvageWood: 9 },
  3: { label: '稀有', colorHex: '#59b3e6', colorNum: 0x59b3e6, salvageWood: 15 },
  4: { label: '史诗', colorHex: '#b585e8', colorNum: 0xb585e8, salvageWood: 24 },
  5: { label: '传说', colorHex: '#eb9342', colorNum: 0xeb9342, salvageWood: 38 },
};

export const WEAPONS: Record<string, WeaponDef> = {
  rusty_hatchet: {
    id: 'rusty_hatchet',
    name: '生锈手斧',
    rarity: 1,
    damage: 24,
    chopPower: 24,
    bladeCount: 1,
    orbitRadius: 58,
    orbitSpeedRad: 5.4,
    hitRadius: 22,
    knockback: 110,
    special: 'none',
    specialDesc: '单斧绕身旋转，靠近树木与僵尸自动劈砍',
    slashColor: 0xe2e8f0,
    bladeColor: 0x94a3b8,
    handleColor: 0x8b5a2b,
    textureKey: 'weapon_rusty_hatchet',
  },
  iron_lumber_axe: {
    id: 'iron_lumber_axe',
    name: '精铁伐木斧',
    rarity: 2,
    damage: 30,
    chopPower: 30,
    bladeCount: 2,
    orbitRadius: 66,
    orbitSpeedRad: 5.2,
    hitRadius: 23,
    knockback: 125,
    special: 'lumber_bonus',
    specialDesc: '【双斧锋伐】2把绕身旋转，对树木额外 +25% 伐木伤害',
    slashColor: 0x86efac,
    bladeColor: 0xd1fae5,
    handleColor: 0x7c4a21,
    textureKey: 'weapon_iron_lumber_axe',
  },
  hunter_cleaver: {
    id: 'hunter_cleaver',
    name: '猎手宽刃斧',
    rarity: 2,
    damage: 36,
    chopPower: 26,
    bladeCount: 2,
    orbitRadius: 70,
    orbitSpeedRad: 5.0,
    hitRadius: 24,
    knockback: 205,
    special: 'heavy_knockback',
    specialDesc: '【双刃震退】2把宽刃环绕，碰撞大幅击退尸群护体',
    slashColor: 0x4ade80,
    bladeColor: 0x6ee7b7,
    handleColor: 0x5c3a1e,
    textureKey: 'weapon_hunter_cleaver',
  },
  twin_battleaxe: {
    id: 'twin_battleaxe',
    name: '双刃重战斧',
    rarity: 3,
    damage: 56,
    chopPower: 50,
    bladeCount: 2,
    orbitRadius: 88,
    orbitSpeedRad: 5.4,
    hitRadius: 29,
    knockback: 240,
    special: 'wide_cleave',
    specialDesc: '【巨环横扫】超大环绕半径与宽阔斧刃，强力击退清场',
    slashColor: 0x38bdf8,
    bladeColor: 0x7dd3fc,
    handleColor: 0x334155,
    textureKey: 'weapon_twin_battleaxe',
  },
  frost_tomahawk: {
    id: 'frost_tomahawk',
    name: '寒霜战斧',
    rarity: 3,
    damage: 40,
    chopPower: 38,
    bladeCount: 3,
    orbitRadius: 74,
    orbitSpeedRad: 5.6,
    hitRadius: 24,
    knockback: 135,
    special: 'frost_slow',
    specialDesc: '【三斧霜环】3把战斧高速旋舞，命中冻结减速僵尸 42%',
    slashColor: 0x67e8f9,
    bladeColor: 0xa5f3fc,
    handleColor: 0x1e3a5f,
    textureKey: 'weapon_frost_tomahawk',
  },
  inferno_greataxe: {
    id: 'inferno_greataxe',
    name: '烈焰巨斧',
    rarity: 4,
    damage: 66,
    chopPower: 62,
    bladeCount: 3,
    orbitRadius: 84,
    orbitSpeedRad: 5.8,
    hitRadius: 27,
    knockback: 185,
    special: 'flame_burn',
    specialDesc: '【三焰焚环】3把烈焰巨斧环绕，点燃僵尸造成持续高额灼烧',
    slashColor: 0xf97316,
    bladeColor: 0xfb923c,
    handleColor: 0x451a03,
    textureKey: 'weapon_inferno_greataxe',
  },
  thunder_halberd: {
    id: 'thunder_halberd',
    name: '雷霆战戟',
    rarity: 4,
    damage: 58,
    chopPower: 58,
    bladeCount: 3,
    orbitRadius: 86,
    orbitSpeedRad: 6.2,
    hitRadius: 27,
    knockback: 150,
    special: 'chain_lightning',
    specialDesc: '【三戟雷链】3把雷戟疾旋，命中触发最多 3 次连锁闪电弹射',
    slashColor: 0xc084fc,
    bladeColor: 0xe9d5ff,
    handleColor: 0x3b0764,
    textureKey: 'weapon_thunder_halberd',
  },
  crimson_chainsaw: {
    id: 'crimson_chainsaw',
    name: '猩红血锯',
    rarity: 5,
    damage: 54,
    chopPower: 72,
    bladeCount: 4,
    orbitRadius: 82,
    orbitSpeedRad: 7.4,
    hitRadius: 26,
    knockback: 120,
    special: 'vampire_saw',
    specialDesc: '【四锯狂舞 · 吸血】4把血锯极速环切，每次命中僵尸回复 4 点生命',
    slashColor: 0xf43f5e,
    bladeColor: 0xfda4af,
    handleColor: 0x4c0519,
    textureKey: 'weapon_crimson_chainsaw',
  },
  solar_godaxe: {
    id: 'solar_godaxe',
    name: '耀日神斧',
    rarity: 5,
    damage: 88,
    chopPower: 94,
    bladeCount: 4,
    orbitRadius: 96,
    orbitSpeedRad: 6.2,
    hitRadius: 30,
    knockback: 250,
    special: 'solar_cataclysm',
    specialDesc: '【四阳天罚】4把超大半径神斧环绕，同时触发烈焰灼烧与雷霆链',
    slashColor: 0xfbbf24,
    bladeColor: 0xfef08a,
    handleColor: 0x78350f,
    textureKey: 'weapon_solar_godaxe',
  },
};

export const WEAPONS_BY_RARITY: Record<Rarity, WeaponDef[]> = {
  1: [WEAPONS.rusty_hatchet],
  2: [WEAPONS.iron_lumber_axe, WEAPONS.hunter_cleaver],
  3: [WEAPONS.twin_battleaxe, WEAPONS.frost_tomahawk],
  4: [WEAPONS.inferno_greataxe, WEAPONS.thunder_halberd],
  5: [WEAPONS.crimson_chainsaw, WEAPONS.solar_godaxe],
};

export function pickRandomWeaponByRarity(rarity: Rarity, avoidId?: string): WeaponDef {
  const pool = WEAPONS_BY_RARITY[rarity];
  if (pool.length <= 1) return pool[0];
  const filtered = avoidId ? pool.filter((w) => w.id !== avoidId) : pool;
  const list = filtered.length > 0 ? filtered : pool;
  return list[Math.floor(Math.random() * list.length)];
}
