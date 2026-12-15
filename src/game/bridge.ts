import type {
  BranchId,
  CurseId,
  DifficultyId,
  RelicId,
  RunConfig,
  RunState,
} from '../rules/types.ts';

export type ScreenMode = 'title' | 'playing';

export interface BannerNotice {
  id: number;
  title: string;
  subtitle: string;
  tone: 'gold' | 'crimson' | 'cyan' | 'emerald';
}

export interface GameBridge {
  mode: ScreenMode;
  paused: boolean;
  onStartRun?: (config: RunConfig) => void;
  onReturnTitle?: () => void;
  onRestartRun?: () => void;
  onTogglePause?: (paused?: boolean) => void;
  onChooseRelic?: (relicId: RelicId) => void;
  onRerollRelics?: () => void;
  onChooseBranch?: (branchId: BranchId) => void;
  onAscendWeapon?: () => void;
  onEquipNearbyWeapon?: () => void;
  onSalvageNearbyWeapon?: () => void;
  onStartEndless?: () => void;
  onTitleMoodChange?: (difficulty: DifficultyId, curses: CurseId[]) => void;
  onStateSnapshot?: (state: RunState | null, mode: ScreenMode, paused: boolean) => void;
  onBanner?: (banner: BannerNotice) => void;
  onCodexUnlock?: (category: 'weapons' | 'enemies' | 'buildings' | 'relics', id: string) => void;
  onRunEnded?: (state: RunState) => void;
  onToggleMapZoom?: () => void;
}

export const gameBridge: GameBridge = {
  mode: 'title',
  paused: false,
};
