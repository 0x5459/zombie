export type Difficulty = 'normal' | 'hard';
export type CardinalDir = 'N' | 'S' | 'E' | 'W';
export type PhaseType = 'day' | 'dusk' | 'night' | 'overtime';

export const WORLD_SIZE = 2600;
export const WORLD_CENTER = WORLD_SIZE / 2; // 1300
export const PLAYABLE_RADIUS = 1190;
export const CLEARING_RADIUS = 378;

export const MAX_DAYS = 5;
export const DAY_DURATION_SEC = 45;
export const DUSK_WARN_SEC = 10;
export const NIGHT_DURATION_SEC = 60;

export const STARTING_WOOD = 14;

export const PLAYER_MAX_HP = 120;
export const PLAYER_SPEED = 238;
export const PLAYER_DASH_SPEED = 640;
export const PLAYER_DASH_DURATION_MS = 175;
export const PLAYER_DASH_COOLDOWN_MS = 2200;
export const PLAYER_RESPAWN_SEC = 5;
export const PLAYER_MAGNET_RADIUS = 175;

export const PAD_ACTIVATE_TIME_SEC = 0.8;

export const DIR_LABELS: Record<CardinalDir, string> = {
  N: '北侧',
  S: '南侧',
  E: '东侧',
  W: '西侧',
};

export const DIR_VECTORS: Record<CardinalDir, { x: number; y: number; angle: number }> = {
  N: { x: 0, y: -1, angle: -Math.PI / 2 },
  S: { x: 0, y: 1, angle: Math.PI / 2 },
  E: { x: 1, y: 0, angle: 0 },
  W: { x: -1, y: 0, angle: Math.PI },
};

export const DIFFICULTY_MULTIPLIERS: Record<
  Difficulty,
  {
    label: string;
    enemyHp: number;
    enemyDamage: number;
    enemySpeed: number;
    spawnRate: number;
    bossHp: number;
  }
> = {
  normal: {
    label: '标准',
    enemyHp: 1.0,
    enemyDamage: 1.0,
    enemySpeed: 1.0,
    spawnRate: 1.0,
    bossHp: 2200,
  },
  hard: {
    label: '困难',
    enemyHp: 1.35,
    enemyDamage: 1.25,
    enemySpeed: 1.08,
    spawnRate: 1.28,
    bossHp: 3100,
  },
};
