import { CardinalDir } from './constants';

export type ZombieKind = 'walker' | 'runner' | 'brute' | 'spitter' | 'boss';

export interface ZombieDef {
  kind: ZombieKind;
  name: string;
  hp: number;
  speed: number;
  damage: number;
  structureDamageMult: number;
  attackCooldownMs: number;
  attackRange: number;
  radius: number;
  eyeColor: number;
  healDropChance: number;
  textureKey: string;
  isRanged?: boolean;
  isBoss?: boolean;
}

export const ZOMBIE_DEFS: Record<ZombieKind, ZombieDef> = {
  walker: {
    kind: 'walker',
    name: '行尸',
    hp: 68,
    speed: 78,
    damage: 12,
    structureDamageMult: 1.0,
    attackCooldownMs: 950,
    attackRange: 34,
    radius: 15,
    eyeColor: 0xff3b3b,
    healDropChance: 0.03,
    textureKey: 'zombie_walker',
  },
  runner: {
    kind: 'runner',
    name: '疾跑丧尸',
    hp: 46,
    speed: 146,
    damage: 10,
    structureDamageMult: 0.9,
    attackCooldownMs: 650,
    attackRange: 32,
    radius: 13,
    eyeColor: 0xfacc15,
    healDropChance: 0.05,
    textureKey: 'zombie_runner',
  },
  brute: {
    kind: 'brute',
    name: '拆墙巨汉',
    hp: 265,
    speed: 56,
    damage: 26,
    structureDamageMult: 2.0,
    attackCooldownMs: 1350,
    attackRange: 42,
    radius: 23,
    eyeColor: 0xff5722,
    healDropChance: 0.38,
    textureKey: 'zombie_brute',
  },
  spitter: {
    kind: 'spitter',
    name: '吐酸僵尸',
    hp: 82,
    speed: 74,
    damage: 16,
    structureDamageMult: 1.15,
    attackCooldownMs: 1950,
    attackRange: 230,
    radius: 15,
    eyeColor: 0x4ade80,
    healDropChance: 0.25,
    textureKey: 'zombie_spitter',
    isRanged: true,
  },
  boss: {
    kind: 'boss',
    name: '腐朽尸王',
    hp: 2200,
    speed: 64,
    damage: 38,
    structureDamageMult: 2.2,
    attackCooldownMs: 1400,
    attackRange: 58,
    radius: 38,
    eyeColor: 0xff1744,
    healDropChance: 1.0,
    textureKey: 'zombie_boss',
    isBoss: true,
  },
};

export interface NightWaveConfig {
  day: number;
  directionCount: number;
  spawnIntervalMs: number;
  packSize: [number, number];
  weights: Partial<Record<ZombieKind, number>>;
  subtitle: string;
}

export const NIGHT_WAVES: Record<number, NightWaveConfig> = {
  1: {
    day: 1,
    directionCount: 1,
    spawnIntervalMs: 2600,
    packSize: [2, 3],
    weights: { walker: 100 },
    subtitle: '零星行尸从森林边缘试探而来',
  },
  2: {
    day: 2,
    directionCount: 2,
    spawnIntervalMs: 2250,
    packSize: [2, 4],
    weights: { walker: 68, runner: 32 },
    subtitle: '疾跑丧尸加入夜袭，注意侧翼突进！',
  },
  3: {
    day: 3,
    directionCount: 2,
    spawnIntervalMs: 2050,
    packSize: [3, 5],
    weights: { walker: 48, runner: 30, brute: 22 },
    subtitle: '拆墙巨汉登场！优先加固主攻方向围墙',
  },
  4: {
    day: 4,
    directionCount: 3,
    spawnIntervalMs: 1800,
    packSize: [3, 6],
    weights: { walker: 34, runner: 28, brute: 20, spitter: 18 },
    subtitle: '三面围攻 + 吐酸僵尸远程腐蚀防线！',
  },
  5: {
    day: 5,
    directionCount: 4,
    spawnIntervalMs: 1650,
    packSize: [4, 6],
    weights: { walker: 28, runner: 28, brute: 24, spitter: 20 },
    subtitle: '终局血夜 · 四面尸潮与腐朽尸王降临！',
  },
};

export function pickDirectionsForDay(day: number): CardinalDir[] {
  const all: CardinalDir[] = ['N', 'E', 'S', 'W'];
  const count = NIGHT_WAVES[day]?.directionCount ?? 4;
  if (count >= 4) return all;
  // Shuffle copy
  const copy = [...all];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}
