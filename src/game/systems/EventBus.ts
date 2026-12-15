import { CardinalDir, Difficulty, PhaseType } from '../config/constants';
import { WeaponDef } from '../config/weapons';

export interface HudSnapshot {
  baseHp: number;
  baseMaxHp: number;
  baseLevel: number;
  playerHp: number;
  playerMaxHp: number;
  dashReadyRatio: number; // 0..1, 1 = ready
  wood: number;
  kills: number;
  treesChopped: number;
  day: number;
  maxDays: number;
  phase: PhaseType;
  timeRemainingSec: number;
  phaseDurationSec: number;
  nightDirections: CardinalDir[];
  weapon: WeaponDef;
  respawnRemainingSec: number;
  bossActive: boolean;
  bossHp: number;
  bossMaxHp: number;
  bossOvertime: boolean;
  difficulty: Difficulty;
}

export interface SwapPromptData {
  current: WeaponDef;
  candidate: WeaponDef;
  salvageWood: number;
}

export interface GameEndSummary {
  victory: boolean;
  difficulty: Difficulty;
  dayReached: number;
  kills: number;
  treesChopped: number;
  totalWoodEarned: number;
  bestWeaponName: string;
  bestWeaponRarity: number;
  defensesBuilt: number;
  baseHpRemaining: number;
  durationSec: number;
  isNewBest: boolean;
}

type EventMap = {
  'hud:update': HudSnapshot;
  'hud:toast': { text: string; color?: string; durationMs?: number };
  'hud:swap-prompt': SwapPromptData | null;
  'game:end': GameEndSummary;
  'game:paused': boolean;
  'ui:start': { difficulty: Difficulty };
  'ui:resume': void;
  'ui:restart': void;
  'ui:back-title': void;
  'ui:toggle-mute': void;
  'ui:toggle-pause': void;
};

type Listener<T> = (payload: T) => void;

class TypedEventBus {
  private listeners = new Map<keyof EventMap, Set<Listener<unknown>>>();

  on<K extends keyof EventMap>(event: K, fn: Listener<EventMap[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(fn as Listener<unknown>);
    return () => set?.delete(fn as Listener<unknown>);
  }

  emit<K extends keyof EventMap>(event: K, payload: EventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      (fn as Listener<EventMap[K]>)(payload);
    }
  }
}

export const eventBus = new TypedEventBus();
