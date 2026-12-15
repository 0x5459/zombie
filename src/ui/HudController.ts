import { Difficulty, DIR_LABELS } from '../game/config/constants';
import { RARITY_META, WeaponDef } from '../game/config/weapons';
import { soundManager } from '../game/audio/SoundManager';
import { eventBus, GameEndSummary, HudSnapshot, SwapPromptData } from '../game/systems/EventBus';
import { loadRecords } from '../game/systems/Storage';

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing DOM element #${id}`);
  return el as T;
}

function formatStatsLine(w: WeaponDef): string {
  const rps = (w.orbitSpeedRad / (Math.PI * 2)).toFixed(1);
  return `攻击 ${w.damage} · 伐木 ${w.chopPower} · ${w.bladeCount}把环绕 · ${rps}圈/s`;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}分${s.toString().padStart(2, '0')}秒`;
}

export class HudController {
  private selectedDifficulty: Difficulty = 'normal';
  private toastTimeout: number | null = null;

  private hudEl = byId('hud');
  private titleOverlay = byId('title-overlay');
  private pauseOverlay = byId('pause-overlay');
  private endOverlay = byId('end-overlay');

  private baseHpFill = byId('base-hp-fill');
  private baseHpText = byId('base-hp-text');
  private baseLvBadge = byId('base-lv-badge');
  private playerHpFill = byId('player-hp-fill');
  private playerHpText = byId('player-hp-text');
  private dashBadge = byId('dash-badge');
  private woodCount = byId('wood-count');
  private killCount = byId('kill-count');
  private chopCount = byId('chop-count');

  private clockCard = byId('clock-card');
  private dayLabel = byId('day-label');
  private phaseText = byId('phase-text');
  private clockProgressFill = byId('clock-progress-fill');
  private clockTime = byId('clock-time');
  private directionHint = byId('direction-hint');

  private bossBar = byId('boss-bar');
  private bossHpText = byId('boss-hp-text');
  private bossHpFill = byId('boss-hp-fill');
  private bossOvertimeTag = byId('boss-overtime-tag');

  private btnMute = byId('btn-mute');
  private iconSoundOn = byId('icon-sound-on');
  private iconSoundOff = byId('icon-sound-off');
  private btnPause = byId('btn-pause');
  private diffPill = byId('difficulty-pill');

  private weaponRarityBar = byId('weapon-rarity-bar');
  private weaponSvg = document.querySelector<SVGElement>('.weapon-svg');
  private weaponName = byId('weapon-name');
  private weaponRarityTag = byId('weapon-rarity-tag');
  private weaponStats = byId('weapon-stats');
  private weaponSpecial = byId('weapon-special');

  private swapCard = byId('swap-card');
  private swapCurName = byId('swap-cur-name');
  private swapCurStats = byId('swap-cur-stats');
  private swapCurDesc = byId('swap-cur-desc');
  private swapNewName = byId('swap-new-name');
  private swapNewStats = byId('swap-new-stats');
  private swapNewDesc = byId('swap-new-desc');

  private respawnOverlay = byId('respawn-overlay');
  private respawnTimer = byId('respawn-timer');
  private toastBanner = byId('toast-banner');

  private bestRecordBox = byId('best-record-box');
  private diffNormalBtn = byId('diff-normal');
  private diffHardBtn = byId('diff-hard');

  private endBadge = byId('end-badge');
  private endTitle = byId('end-title');
  private endSubtitle = byId('end-subtitle');
  private endStatsGrid = byId('end-stats-grid');
  private endBestNote = byId('end-best-note');

  constructor() {
    this.bindButtons();
    this.bindEvents();
    this.refreshBestRecords();
  }

  private bindButtons(): void {
    const selectDiff = (diff: Difficulty) => {
      this.selectedDifficulty = diff;
      this.diffNormalBtn.classList.toggle('active', diff === 'normal');
      this.diffHardBtn.classList.toggle('active', diff === 'hard');
      this.refreshBestRecords();
    };

    this.diffNormalBtn.addEventListener('click', () => selectDiff('normal'));
    this.diffHardBtn.addEventListener('click', () => selectDiff('hard'));

    byId('btn-start').addEventListener('click', () => {
      this.titleOverlay.classList.add('hidden');
      this.endOverlay.classList.add('hidden');
      this.pauseOverlay.classList.add('hidden');
      this.hudEl.classList.remove('hidden');
      eventBus.emit('ui:start', { difficulty: this.selectedDifficulty });
    });

    this.btnMute.addEventListener('click', () => {
      eventBus.emit('ui:toggle-mute', undefined);
    });

    this.btnPause.addEventListener('click', () => {
      eventBus.emit('ui:toggle-pause', undefined);
    });

    byId('btn-resume').addEventListener('click', () => {
      eventBus.emit('ui:resume', undefined);
    });

    byId('btn-restart-pause').addEventListener('click', () => {
      this.pauseOverlay.classList.add('hidden');
      eventBus.emit('ui:restart', undefined);
    });

    byId('btn-back-title-pause').addEventListener('click', () => {
      this.showTitle();
      eventBus.emit('ui:back-title', undefined);
    });

    byId('btn-play-again').addEventListener('click', () => {
      this.endOverlay.classList.add('hidden');
      eventBus.emit('ui:restart', undefined);
    });

    byId('btn-back-title-end').addEventListener('click', () => {
      this.showTitle();
      eventBus.emit('ui:back-title', undefined);
    });
  }

  private bindEvents(): void {
    eventBus.on('hud:update', (snap) => this.renderHud(snap));
    eventBus.on('hud:toast', ({ text, durationMs }) => this.showToast(text, durationMs ?? 3000));
    eventBus.on('hud:swap-prompt', (data) => this.renderSwapPrompt(data));
    eventBus.on('game:paused', (paused) => {
      this.pauseOverlay.classList.toggle('hidden', !paused);
    });
    eventBus.on('game:end', (summary) => this.showEndScreen(summary));
    eventBus.on('ui:toggle-mute', () => {
      const muted = soundManager.toggleMute();
      this.iconSoundOn.classList.toggle('hidden', muted);
      this.iconSoundOff.classList.toggle('hidden', !muted);
    });
  }

  private showTitle(): void {
    this.hudEl.classList.add('hidden');
    this.pauseOverlay.classList.add('hidden');
    this.endOverlay.classList.add('hidden');
    this.titleOverlay.classList.remove('hidden');
    this.refreshBestRecords();
  }

  private refreshBestRecords(): void {
    const all = loadRecords();
    const rec = all[this.selectedDifficulty];
    const diffLabel = this.selectedDifficulty === 'hard' ? '困难血月' : '标准守夜';
    if (rec.highestDay === 0) {
      this.bestRecordBox.textContent = `${diffLabel} · 暂无历史守夜记录`;
      return;
    }
    const winText =
      rec.wins > 0
        ? `通关 ${rec.wins} 次${rec.fastestWinSec ? ` · 最快 ${formatDuration(rec.fastestWinSec)}` : ''}`
        : `最高坚守至第 ${rec.highestDay} 天`;
    this.bestRecordBox.textContent = `${diffLabel} · ${winText} · 最高击杀 ${rec.bestKills} · 最高伐木 ${rec.bestTrees}`;
  }

  private renderHud(s: HudSnapshot): void {
    const basePct = s.baseMaxHp > 0 ? Math.max(0, (s.baseHp / s.baseMaxHp) * 100) : 0;
    this.baseHpFill.style.width = `${basePct}%`;
    this.baseHpText.textContent = `${s.baseHp} / ${s.baseMaxHp}`;
    this.baseLvBadge.textContent = `Lv.${s.baseLevel}`;

    const heroPct = s.playerMaxHp > 0 ? Math.max(0, (s.playerHp / s.playerMaxHp) * 100) : 0;
    this.playerHpFill.style.width = `${heroPct}%`;
    this.playerHpText.textContent = `${s.playerHp} / ${s.playerMaxHp}`;

    if (s.dashReadyRatio >= 0.99) {
      this.dashBadge.textContent = '冲刺就绪';
      this.dashBadge.className = 'status-tag dash-ready';
    } else {
      this.dashBadge.textContent = `${Math.round(s.dashReadyRatio * 100)}%`;
      this.dashBadge.className = 'status-tag dash-cd';
    }

    this.woodCount.textContent = String(s.wood);
    this.killCount.textContent = String(s.kills);
    this.chopCount.textContent = String(s.treesChopped);

    this.dayLabel.textContent = `第 ${s.day} / ${s.maxDays} 天`;
    this.clockCard.className = `clock-card phase-${s.phase}`;
    if (s.phase === 'day') {
      this.phaseText.textContent = '白昼伐木';
      this.clockTime.textContent = `${s.timeRemainingSec}s`;
    } else if (s.phase === 'dusk') {
      this.phaseText.textContent = '黄昏临夜';
      this.clockTime.textContent = `${s.timeRemainingSec}s`;
    } else if (s.phase === 'night') {
      this.phaseText.textContent = '尸潮夜袭';
      this.clockTime.textContent = `${s.timeRemainingSec}s`;
    } else {
      this.phaseText.textContent = '决死黎明';
      this.clockTime.textContent = '加时';
    }

    const timePct =
      s.phase === 'overtime'
        ? 100
        : Math.max(0, Math.min(100, (s.timeRemainingSec / Math.max(1, s.phaseDurationSec)) * 100));
    this.clockProgressFill.style.width = `${timePct}%`;

    const dirs = s.nightDirections.map((d) => DIR_LABELS[d]).join(' / ');
    this.directionHint.textContent =
      s.phase === 'day' || s.phase === 'dusk' ? `今晚主攻方向：${dirs}` : `当前尸潮方向：${dirs}`;

    this.bossBar.classList.toggle('hidden', !s.bossActive);
    if (s.bossActive) {
      const bPct = s.bossMaxHp > 0 ? Math.max(0, (s.bossHp / s.bossMaxHp) * 100) : 0;
      this.bossHpFill.style.width = `${bPct}%`;
      this.bossHpText.textContent = `${s.bossHp} / ${s.bossMaxHp}`;
      this.bossOvertimeTag.classList.toggle('hidden', !s.bossOvertime);
    }

    this.diffPill.textContent = s.difficulty === 'hard' ? '困难血月' : '标准守夜';
    this.diffPill.classList.toggle('hard', s.difficulty === 'hard');

    const meta = RARITY_META[s.weapon.rarity];
    this.weaponRarityBar.className = `weapon-rarity-bar rarity-${s.weapon.rarity}`;
    this.weaponRarityTag.className = `weapon-rarity-tag rarity-text-${s.weapon.rarity}`;
    this.weaponRarityTag.textContent = meta.label;
    this.weaponName.textContent = s.weapon.name;
    this.weaponName.style.color = meta.colorHex;
    if (this.weaponSvg) this.weaponSvg.style.color = meta.colorHex;
    this.weaponStats.textContent = formatStatsLine(s.weapon);
    this.weaponSpecial.textContent = s.weapon.specialDesc;

    if (s.respawnRemainingSec > 0) {
      this.respawnOverlay.classList.remove('hidden');
      this.respawnTimer.textContent = `${s.respawnRemainingSec.toFixed(1)}s`;
    } else {
      this.respawnOverlay.classList.add('hidden');
    }
  }

  private renderSwapPrompt(data: SwapPromptData | null): void {
    if (!data) {
      this.swapCard.classList.add('hidden');
      return;
    }
    this.swapCard.classList.remove('hidden');
    const curMeta = RARITY_META[data.current.rarity];
    const newMeta = RARITY_META[data.candidate.rarity];

    this.swapCurName.textContent = data.current.name;
    this.swapCurName.style.color = curMeta.colorHex;
    this.swapCurStats.textContent = formatStatsLine(data.current);
    this.swapCurDesc.textContent = data.current.specialDesc;

    this.swapNewName.textContent = data.candidate.name;
    this.swapNewName.style.color = newMeta.colorHex;
    this.swapNewStats.textContent = formatStatsLine(data.candidate);
    this.swapNewDesc.textContent = `${data.candidate.specialDesc}（按 Q 分解 +${data.salvageWood}木）`;
  }

  private showToast(text: string, durationMs: number): void {
    this.toastBanner.textContent = text;
    this.toastBanner.classList.remove('hidden');
    if (this.toastTimeout !== null) {
      window.clearTimeout(this.toastTimeout);
    }
    this.toastTimeout = window.setTimeout(() => {
      this.toastBanner.classList.add('hidden');
    }, durationMs);
  }

  private showEndScreen(summary: GameEndSummary): void {
    this.respawnOverlay.classList.add('hidden');
    this.swapCard.classList.add('hidden');
    this.endOverlay.classList.remove('hidden');

    this.endBadge.textContent = summary.victory ? '破晓降临 · 守夜胜利' : '篝火熄灭 · 防线失守';
    this.endBadge.classList.toggle('defeat', !summary.victory);
    this.endTitle.textContent = summary.victory ? '成功守住五夜' : `止步于第 ${summary.dayReached} 天`;
    this.endSubtitle.textContent = summary.victory
      ? '晨光照亮林地，腐朽尸王化作飞灰，中心营地的圣火依然屹立不倒。'
      : '尸群吞没了中心营地。下次可针对主攻方向优先立起围墙与箭塔，并深入外圈古树获取高阶战斧。';

    const weaponColor = RARITY_META[summary.bestWeaponRarity as 1 | 2 | 3 | 4 | 5]?.colorHex ?? '#efe6d8';

    const items = [
      { label: '击杀僵尸', value: String(summary.kills) },
      { label: '砍伐树木', value: String(summary.treesChopped) },
      { label: '累计获木', value: String(summary.totalWoodEarned) },
      { label: '建设与升级', value: `${summary.defensesBuilt} 次` },
      { label: '最高品级武器', value: summary.bestWeaponName, color: weaponColor },
      { label: '本局耗时', value: formatDuration(summary.durationSec) },
    ];

    this.endStatsGrid.innerHTML = items
      .map(
        (it) =>
          `<div class="end-stat"><span>${it.label}</span><strong${it.color ? ` style="color:${it.color}"` : ''}>${it.value}</strong></div>`
      )
      .join('');

    this.endBestNote.classList.toggle('hidden', !summary.isNewBest);
  }
}
