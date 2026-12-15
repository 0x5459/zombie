import { Difficulty } from '../config/constants';

export interface BestRecord {
  wins: number;
  highestDay: number;
  bestKills: number;
  bestTrees: number;
  bestWeaponName: string;
  fastestWinSec: number | null;
}

export interface StoredRecords {
  normal: BestRecord;
  hard: BestRecord;
}

const STORAGE_KEY = 'timberward_records_v1';

function emptyRecord(): BestRecord {
  return {
    wins: 0,
    highestDay: 0,
    bestKills: 0,
    bestTrees: 0,
    bestWeaponName: '',
    fastestWinSec: null,
  };
}

export function loadRecords(): StoredRecords {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { normal: emptyRecord(), hard: emptyRecord() };
    const parsed = JSON.parse(raw) as Partial<StoredRecords>;
    return {
      normal: { ...emptyRecord(), ...(parsed.normal ?? {}) },
      hard: { ...emptyRecord(), ...(parsed.hard ?? {}) },
    };
  } catch {
    return { normal: emptyRecord(), hard: emptyRecord() };
  }
}

export function saveRunResult(
  difficulty: Difficulty,
  stats: {
    victory: boolean;
    dayReached: number;
    kills: number;
    treesChopped: number;
    bestWeaponName: string;
    durationSec: number;
  }
): boolean {
  const all = loadRecords();
  const rec = all[difficulty];
  let isNewBest = false;

  if (stats.victory) {
    rec.wins += 1;
    if (rec.fastestWinSec === null || stats.durationSec < rec.fastestWinSec) {
      rec.fastestWinSec = Math.round(stats.durationSec);
      isNewBest = true;
    }
  }
  if (stats.dayReached > rec.highestDay) {
    rec.highestDay = stats.dayReached;
    isNewBest = true;
  }
  if (stats.kills > rec.bestKills) {
    rec.bestKills = stats.kills;
    isNewBest = true;
  }
  if (stats.treesChopped > rec.bestTrees) {
    rec.bestTrees = stats.treesChopped;
  }
  if (stats.bestWeaponName && (!rec.bestWeaponName || stats.victory)) {
    rec.bestWeaponName = stats.bestWeaponName;
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore quota errors
  }
  return isNewBest;
}
