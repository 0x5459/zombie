import type { CurseId, DifficultyId, TalentId, WeaponId } from '../rules/types.ts';

const STORAGE_KEY = 'nightwatch_ashen_dawn_save_v1';

export interface UserSettings {
  integerScale: boolean;
  screenShake: boolean;
  bgmVolume: number;
  sfxVolume: number;
  muted: boolean;
}

export interface DifficultyRecord {
  bestScore: number;
  bestDay: number;
  bestEndlessWave: number;
  victories: number;
}

export interface SaveData {
  marks: number;
  pureMode: boolean;
  startingWeapon: WeaponId;
  unlockedStartingWeapons: WeaponId[];
  talents: Record<TalentId, number>;
  codex: {
    weapons: string[];
    enemies: string[];
    buildings: string[];
    relics: string[];
  };
  records: Record<DifficultyId, DifficultyRecord>;
  totalRuns: number;
  totalKills: number;
  totalTrees: number;
  settings: UserSettings;
  lastDifficulty: DifficultyId;
  lastCurses: CurseId[];
}

export const STARTING_WEAPON_UNLOCK_COSTS: Partial<Record<WeaponId, number>> = {
  iron_woodcutter: 45,
  hunter_cleaver: 55,
  frost_battleaxe: 95,
  twin_greataxe: 95,
};

function defaultSave(): SaveData {
  return {
    marks: 0,
    pureMode: false,
    startingWeapon: 'rusty_hatchet',
    unlockedStartingWeapons: ['rusty_hatchet'],
    talents: {
      starting_wood: 0,
      dash_cooldown: 0,
      relic_reroll: 0,
      max_hp: 0,
      soul_bonus: 0,
      build_speed: 0,
    },
    codex: {
      weapons: ['rusty_hatchet'],
      enemies: [],
      buildings: [],
      relics: [],
    },
    records: {
      standard: { bestScore: 0, bestDay: 0, bestEndlessWave: 0, victories: 0 },
      bloodmoon: { bestScore: 0, bestDay: 0, bestEndlessWave: 0, victories: 0 },
      nightmare: { bestScore: 0, bestDay: 0, bestEndlessWave: 0, victories: 0 },
    },
    totalRuns: 0,
    totalKills: 0,
    totalTrees: 0,
    settings: {
      integerScale: false,
      screenShake: true,
      bgmVolume: 0.42,
      sfxVolume: 0.65,
      muted: false,
    },
    lastDifficulty: 'standard',
    lastCurses: [],
  };
}

export function loadSave(): SaveData {
  const base = defaultSave();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      ...base,
      ...parsed,
      talents: { ...base.talents, ...(parsed.talents ?? {}) },
      codex: {
        weapons: parsed.codex?.weapons ?? base.codex.weapons,
        enemies: parsed.codex?.enemies ?? [],
        buildings: parsed.codex?.buildings ?? [],
        relics: parsed.codex?.relics ?? [],
      },
      records: {
        standard: { ...base.records.standard, ...(parsed.records?.standard ?? {}) },
        bloodmoon: { ...base.records.bloodmoon, ...(parsed.records?.bloodmoon ?? {}) },
        nightmare: { ...base.records.nightmare, ...(parsed.records?.nightmare ?? {}) },
      },
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
    };
  } catch {
    return base;
  }
}

export function writeSave(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function unlockCodexItem(
  save: SaveData,
  category: keyof SaveData['codex'],
  id: string,
): boolean {
  const list = save.codex[category];
  if (list.includes(id)) return false;
  list.push(id);
  writeSave(save);
  return true;
}
