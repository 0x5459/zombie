import { soundEngine } from '../audio/soundEngine.ts';
import { gameBridge, type BannerNotice, type ScreenMode } from '../game/bridge.ts';
import { BRANCH_DEFS, getBuildingDisplayName } from '../rules/config/buildings.ts';
import {
  ASCENSION_COSTS,
  CAMP_RADIUS,
  CURSES,
  DIFFICULTY_META,
  RARITY_COLORS,
  RARITY_NAMES,
  TALENTS,
  WORLD_CENTER,
  WORLD_SIZE,
} from '../rules/config/constants.ts';
import { ENEMY_DEFS, NIGHT_EVENT_META } from '../rules/config/enemies.ts';
import { RELIC_LIST, RELICS } from '../rules/config/relics.ts';
import { WEAPON_LIST, WEAPONS } from '../rules/config/weapons.ts';
import { getPadActionCost } from '../rules/defense.ts';
import { calculateFinalScore, computeScoreMultiplier } from '../rules/run.ts';
import type {
  BranchId,
  CurseId,
  DifficultyId,
  RelicId,
  RunConfig,
  RunState,
  TalentId,
  WeaponId,
} from '../rules/types.ts';
import {
  loadSave,
  STARTING_WEAPON_UNLOCK_COSTS,
  unlockCodexItem,
  writeSave,
  type SaveData,
} from './storage.ts';

type SubModal = 'none' | 'shrine' | 'codex' | 'settings';
type CodexTab = 'weapons' | 'enemies' | 'buildings' | 'relics';

export class AppUiController {
  private root: HTMLElement;
  private hudSlot: HTMLDivElement;
  private bannerSlot: HTMLDivElement;
  private modalSlot: HTMLDivElement;
  private save: SaveData;
  private mode: ScreenMode = 'title';
  private paused = false;
  private state: RunState | null = null;
  private subModal: SubModal = 'none';
  private codexTab: CodexTab = 'weapons';
  private mapZoomed = false;
  private banner: BannerNotice | null = null;
  private bannerTimeout: number | null = null;

  // Title selection state
  private difficulty: DifficultyId;
  private curses: Set<CurseId>;

  // Cached signatures per independent layer -> zero flicker & rock-solid clicks!
  private radarCanvas: HTMLCanvasElement | null = null;
  private lastBannerSig = '';
  private lastModalSig = '';
  private lastTitleSig = '';
  private onApplyIntegerScale: (enabled: boolean) => void;

  constructor(root: HTMLElement, onApplyIntegerScale: (enabled: boolean) => void) {
    this.root = root;
    this.root.innerHTML = '<div id="ui-hud"></div><div id="ui-banner"></div><div id="ui-modal"></div>';
    this.hudSlot = this.root.querySelector<HTMLDivElement>('#ui-hud')!;
    this.bannerSlot = this.root.querySelector<HTMLDivElement>('#ui-banner')!;
    this.modalSlot = this.root.querySelector<HTMLDivElement>('#ui-modal')!;
    this.onApplyIntegerScale = onApplyIntegerScale;
    this.save = loadSave();
    this.difficulty = this.save.lastDifficulty;
    this.curses = new Set(this.save.lastCurses);

    soundEngine.setBgmVolume(this.save.settings.bgmVolume);
    soundEngine.setSfxVolume(this.save.settings.sfxVolume);
    soundEngine.setMuted(this.save.settings.muted);
    this.onApplyIntegerScale(this.save.settings.integerScale);

    // Unlock audio on first user gesture
    const unlockOnce = () => {
      soundEngine.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce);
    window.addEventListener('keydown', unlockOnce);

    // Bulletproof global hotkeys (Escape pause/close, M mute, Tab radar zoom)
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        if (this.mode === 'title' && this.subModal !== 'none') {
          this.subModal = 'none';
          this.render();
        } else if (this.mode === 'playing' && this.state && this.state.phase !== 'victory' && this.state.phase !== 'defeat') {
          if (!this.state.relicChoices && !this.state.pendingBranch) {
            gameBridge.onTogglePause?.();
          }
        }
      } else if (e.code === 'KeyM') {
        this.save.settings.muted = soundEngine.toggleMute();
        writeSave(this.save);
        this.render();
      } else if (e.code === 'Tab' && this.mode === 'playing') {
        e.preventDefault();
        this.mapZoomed = !this.mapZoomed;
        this.render();
      }
    });

    // Wire gameBridge observers
    gameBridge.onStateSnapshot = (state, mode, paused) => {
      this.state = state;
      this.mode = mode;
      this.paused = paused;
      this.render();
    };
    gameBridge.onBanner = (banner) => {
      this.banner = banner;
      if (this.bannerTimeout !== null) window.clearTimeout(this.bannerTimeout);
      this.bannerTimeout = window.setTimeout(() => {
        this.banner = null;
        this.renderBannerOnly();
      }, 3100);
      this.renderBannerOnly();
    };
    gameBridge.onCodexUnlock = (category, id) => {
      unlockCodexItem(this.save, category, id);
    };
    gameBridge.onRunEnded = (runState) => {
      this.persistRunEnd(runState);
      this.render();
    };
    gameBridge.onToggleMapZoom = () => {
      this.mapZoomed = !this.mapZoomed;
      this.render();
    };

    // Delegated click / input listeners
    this.root.addEventListener('click', (e) => this.handleClick(e));
    this.root.addEventListener('input', (e) => this.handleInput(e));

    this.render();
  }

  private persistRunEnd(run: RunState): void {
    const { score, marks } = calculateFinalScore(run);
    this.save.marks += marks;
    this.save.totalRuns++;
    this.save.totalKills += run.stats.enemiesKilled;
    this.save.totalTrees += run.stats.treesChopped;

    const rec = this.save.records[run.config.difficulty];
    if (score > rec.bestScore) rec.bestScore = score;
    if (run.day > rec.bestDay) rec.bestDay = run.day;
    if (run.stats.endlessWave > rec.bestEndlessWave) rec.bestEndlessWave = run.stats.endlessWave;
    if (run.phase === 'victory') rec.victories++;
    writeSave(this.save);
  }

  private buildCurrentConfig(): RunConfig {
    return {
      seed: Math.floor(Math.random() * 1_000_000) + 1,
      difficulty: this.difficulty,
      curses: Array.from(this.curses),
      meta: {
        pureMode: this.save.pureMode,
        startingWeapon: this.save.startingWeapon,
        talents: { ...this.save.talents },
      },
    };
  }

  private handleInput(ev: Event): void {
    const el = ev.target as HTMLInputElement;
    if (!el || !el.dataset.setting) return;
    const key = el.dataset.setting;
    if (key === 'bgmVolume') {
      this.save.settings.bgmVolume = Number(el.value);
      soundEngine.setBgmVolume(this.save.settings.bgmVolume);
      writeSave(this.save);
    } else if (key === 'sfxVolume') {
      this.save.settings.sfxVolume = Number(el.value);
      soundEngine.setSfxVolume(this.save.settings.sfxVolume);
      writeSave(this.save);
    }
  }

  private handleClick(ev: Event): void {
    const target = (ev.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (!target) return;
    const action = target.dataset.action!;
    const arg = target.dataset.arg ?? '';

    soundEngine.unlock();
    // Release DOM focus after clicking buttons so keyboard input always reaches Phaser cleanly
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    switch (action) {
      case 'start_run': {
        this.save.lastDifficulty = this.difficulty;
        this.save.lastCurses = Array.from(this.curses);
        writeSave(this.save);
        this.subModal = 'none';
        this.lastTitleSig = '';
        this.lastModalSig = '';
        gameBridge.onStartRun?.(this.buildCurrentConfig());
        break;
      }
      case 'select_diff': {
        this.difficulty = arg as DifficultyId;
        this.save.lastDifficulty = this.difficulty;
        writeSave(this.save);
        gameBridge.onTitleMoodChange?.(this.difficulty, Array.from(this.curses));
        this.render();
        break;
      }
      case 'toggle_curse': {
        const cid = arg as CurseId;
        if (this.curses.has(cid)) this.curses.delete(cid);
        else this.curses.add(cid);
        this.save.lastCurses = Array.from(this.curses);
        writeSave(this.save);
        gameBridge.onTitleMoodChange?.(this.difficulty, Array.from(this.curses));
        this.render();
        break;
      }
      case 'select_start_weapon': {
        const wid = arg as WeaponId;
        if (this.save.unlockedStartingWeapons.includes(wid)) {
          this.save.startingWeapon = wid;
          writeSave(this.save);
        } else {
          const cost = STARTING_WEAPON_UNLOCK_COSTS[wid] ?? 999;
          if (this.save.marks >= cost) {
            this.save.marks -= cost;
            this.save.unlockedStartingWeapons.push(wid);
            this.save.startingWeapon = wid;
            unlockCodexItem(this.save, 'weapons', wid);
            writeSave(this.save);
            soundEngine.play('build_upgrade');
          }
        }
        this.render();
        break;
      }
      case 'open_modal':
        this.subModal = arg as SubModal;
        this.render();
        break;
      case 'close_modal':
        this.subModal = 'none';
        this.render();
        break;
      case 'codex_tab':
        this.codexTab = arg as CodexTab;
        this.render();
        break;
      case 'buy_talent': {
        const tid = arg as TalentId;
        const def = TALENTS.find((t) => t.id === tid);
        if (!def) break;
        const rank = this.save.talents[tid] ?? 0;
        const cost = def.costs[rank];
        if (cost !== undefined && rank < def.maxRank && this.save.marks >= cost) {
          this.save.marks -= cost;
          this.save.talents[tid] = rank + 1;
          writeSave(this.save);
          soundEngine.play('build_upgrade');
          this.render();
        }
        break;
      }
      case 'refund_talents': {
        let refund = 0;
        for (const t of TALENTS) {
          const rank = this.save.talents[t.id] ?? 0;
          for (let i = 0; i < rank; i++) refund += t.costs[i] ?? 0;
          this.save.talents[t.id] = 0;
        }
        this.save.marks += refund;
        writeSave(this.save);
        soundEngine.play('ui_open');
        this.render();
        break;
      }
      case 'toggle_pure_mode':
        this.save.pureMode = !this.save.pureMode;
        writeSave(this.save);
        this.render();
        break;
      case 'toggle_setting':
        if (arg === 'integerScale') {
          this.save.settings.integerScale = !this.save.settings.integerScale;
          this.onApplyIntegerScale(this.save.settings.integerScale);
        } else if (arg === 'screenShake') {
          this.save.settings.screenShake = !this.save.settings.screenShake;
        }
        writeSave(this.save);
        this.lastModalSig = '';
        this.render();
        break;
      case 'toggle_mute':
        this.save.settings.muted = soundEngine.toggleMute();
        writeSave(this.save);
        this.render();
        break;
      case 'toggle_pause':
        gameBridge.onTogglePause?.();
        break;
      case 'toggle_map':
        this.mapZoomed = !this.mapZoomed;
        this.render();
        break;
      case 'restart_run':
        this.subModal = 'none';
        this.lastModalSig = '';
        gameBridge.onRestartRun?.();
        break;
      case 'return_title':
        this.subModal = 'none';
        this.lastTitleSig = '';
        this.lastModalSig = '';
        gameBridge.onReturnTitle?.();
        break;
      case 'choose_relic':
        gameBridge.onChooseRelic?.(arg as RelicId);
        break;
      case 'reroll_relics':
        gameBridge.onRerollRelics?.();
        break;
      case 'choose_branch':
        gameBridge.onChooseBranch?.(arg as BranchId);
        break;
      case 'ascend_weapon':
        gameBridge.onAscendWeapon?.();
        break;
      case 'equip_weapon':
        gameBridge.onEquipNearbyWeapon?.();
        break;
      case 'salvage_weapon':
        gameBridge.onSalvageNearbyWeapon?.();
        break;
      case 'start_endless':
        gameBridge.onStartEndless?.();
        break;
      default:
        break;
    }
  }

  private renderBannerOnly(): void {
    const sig = this.mode === 'playing' && this.banner ? `${this.banner.id}` : 'none';
    if (sig === this.lastBannerSig) return;
    this.lastBannerSig = sig;
    this.bannerSlot.innerHTML = this.mode === 'playing' ? this.renderBannerHtml() : '';
  }

  private render(): void {
    if (this.mode === 'title') {
      const titleSig = `title:${this.difficulty}:${Array.from(this.curses).join(',')}:${this.save.marks}:${this.save.pureMode}:${this.save.startingWeapon}:${this.save.settings.muted}`;
      if (titleSig !== this.lastTitleSig) {
        this.lastTitleSig = titleSig;
        this.radarCanvas = null;
        this.hudSlot.innerHTML = this.renderTitleHtml();
      }
      this.renderBannerOnly();
      const modalSig = `titleModal:${this.subModal}:${this.codexTab}:${this.save.marks}:${this.save.pureMode}:${this.save.settings.integerScale}:${this.save.settings.screenShake}:${JSON.stringify(this.save.talents)}`;
      if (modalSig !== this.lastModalSig) {
        this.lastModalSig = modalSig;
        this.modalSlot.innerHTML = this.renderSubModalHtml();
      }
      return;
    }

    if (!this.state) return;
    const s = this.state;
    this.lastTitleSig = '';

    // 1. Live HUD layer (never touches banner or modal DOM!)
    this.hudSlot.innerHTML = this.renderHudHtml(s);
    this.bindAndDrawRadar(s);

    // 2. Banner layer (updates ONLY when banner changes -> crisp, zero flicker!)
    this.renderBannerOnly();

    // 3. Modal layer (updates ONLY when modal state changes -> rock-solid button clicks!)
    const modalSig =
      s.phase === 'victory' || s.phase === 'defeat'
        ? `end:${s.phase}:${s.day}`
        : s.phase === 'dawn' && s.relicChoices
          ? `relic:${s.relicChoices.join(',')}:${s.relicRerollsLeft}:${s.soul}`
          : s.pendingBranch
            ? `branch:${s.pendingBranch.buildingId}`
            : this.paused
              ? `pause:${s.relics.length}:${this.save.settings.bgmVolume}:${this.save.settings.sfxVolume}`
              : 'none';

    if (modalSig !== this.lastModalSig) {
      this.lastModalSig = modalSig;
      this.modalSlot.innerHTML = modalSig === 'none' ? '' : this.renderPlayModalHtml(s);
    }
  }

  private renderTitleHtml(): string {
    const cfg = this.buildCurrentConfig();
    const mult = computeScoreMultiplier(cfg);
    const rec = this.save.records[this.difficulty];
    const startCandidates: WeaponId[] = [
      'rusty_hatchet',
      'iron_woodcutter',
      'hunter_cleaver',
      'frost_battleaxe',
      'twin_greataxe',
    ];

    return `
      <div class="title-shell">
        <div class="px-panel px-panel-gold title-column pointer-auto">
          <div>
            <div class="game-eyebrow">NIGHTWATCH : ASHEN DAWN · PIXEL EDITION</div>
            <h1 class="game-title">暗林守夜：决死黎明</h1>
            <p class="game-subtitle">7 天暗林像素守城 × 环绕旋砍割草 × 双分支防线构筑。深入密林砍树爆装，在黄昏前点亮篝火迎战尸王。</p>
          </div>

          <div>
            <div class="section-label">
              <span>选择守夜难度</span>
              <span style="color:#ffd166;font-family:var(--font-mono)">总分倍率 ×${mult.toFixed(2)}</span>
            </div>
            <div class="diff-grid">
              ${(['standard', 'bloodmoon', 'nightmare'] as DifficultyId[])
                .map((d) => {
                  const m = DIFFICULTY_META[d];
                  const active = this.difficulty === d ? `active ${d !== 'standard' ? 'blood' : ''}` : '';
                  return `<button class="diff-card ${active}" data-action="select_diff" data-arg="${d}">
                    <strong>${m.name}</strong>
                    <span class="diff-mult">×${m.scoreMult.toFixed(2)}</span>
                  </button>`;
                })
                .join('')}
            </div>
            <div style="font-size:11px;color:var(--text-muted);margin-top:5px">${DIFFICULTY_META[this.difficulty].desc}</div>
          </div>

          <div>
            <div class="section-label">
              <span>起始环绕武器</span>
              <span style="color:#c56cf0;font-family:var(--font-mono)">暗林印记 ${this.save.marks}</span>
            </div>
            <div class="weapon-strip">
              ${startCandidates
                .map((wid) => {
                  const def = WEAPONS[wid];
                  const unlocked = this.save.unlockedStartingWeapons.includes(wid);
                  const active = this.save.startingWeapon === wid ? 'active' : '';
                  const cost = STARTING_WEAPON_UNLOCK_COSTS[wid] ?? 0;
                  return `<button class="weapon-chip ${active} ${unlocked ? '' : 'locked'}" data-action="select_start_weapon" data-arg="${wid}" title="${def.desc}">
                    <span style="color:${RARITY_COLORS[def.rarity]}">${def.name}</span>${unlocked ? '' : ` · ${cost}印记`}
                  </button>`;
                })
                .join('')}
            </div>
          </div>

          <div>
            <div class="section-label">
              <span>血月诅咒词条（可选叠加）</span>
              <span style="color:var(--text-muted)">${this.curses.size} 项已启</span>
            </div>
            <div class="curse-grid">
              ${CURSES.map((c) => {
                const on = this.curses.has(c.id) ? 'active' : '';
                return `<button class="curse-chip ${on}" data-action="toggle_curse" data-arg="${c.id}" title="${c.desc}">
                  <span>${c.name}</span>
                  <span style="font-family:var(--font-mono)">+${Math.round(c.scoreBonus * 100)}%</span>
                </button>`;
              }).join('')}
            </div>
          </div>

          <div class="title-actions">
            <button class="px-btn px-btn-primary" data-action="start_run">点燃营火 · 开始守夜</button>
            <div class="title-sub-actions">
              <button class="px-btn" data-action="open_modal" data-arg="shrine">守夜神龛${this.save.pureMode ? ' (纯净)' : ''}</button>
              <button class="px-btn" data-action="open_modal" data-arg="codex">暗林图鉴</button>
              <button class="px-btn" data-action="open_modal" data-arg="settings">系统设置</button>
            </div>
          </div>

          <div class="record-bar">
            <span>${DIFFICULTY_META[this.difficulty].name}最佳：${rec.bestScore} 分 · 第 ${rec.bestDay} 天</span>
            <span>通关 ${rec.victories} 次 · 累计 ${this.save.totalKills} 斩杀</span>
          </div>
        </div>
      </div>
    `;
  }

  private renderHudHtml(s: RunState): string {
    const p = s.player;
    const keep = s.buildings.find((b) => b.kind === 'keep')!;
    const wDef = WEAPONS[s.weapon.id];
    const evt = NIGHT_EVENT_META[s.nightEvent];
    const phaseLabel =
      s.phase === 'day'
        ? '白天伐木'
        : s.phase === 'dusk'
          ? '黄昏撤离!'
          : s.phase === 'night'
            ? '暗夜守城'
            : s.phase === 'overtime'
              ? '加时决死'
              : '破晓日出';
    const phaseColor =
      s.phase === 'dusk'
        ? '#f7be45'
        : s.phase === 'night' || s.phase === 'overtime'
          ? '#ff595e'
          : '#5ad47a';

    // Active Boss Bar
    const boss = s.enemies.find((e) => (e.kind === 'boss_treant' || e.kind === 'boss_king') && e.hp > 0);

    // Nearest building pad prompt
    let padPromptHtml = '';
    if (p.alive && !s.nearbyWeapon) {
      let nearestPad = null as (typeof s.buildings)[number] | null;
      let bestDist = Infinity;
      for (const b of s.buildings) {
        const d = Math.hypot(p.x - b.x, p.y - b.y);
        if (d <= b.interactRadius + 10 && d < bestDist) {
          bestDist = d;
          nearestPad = b;
        }
      }
      if (nearestPad) {
        const info = getPadActionCost(s, nearestPad);
        const canAfford = info.action !== 'none' && s.wood >= info.wood && s.soul >= info.soul;
        const costStr =
          info.action === 'none'
            ? '已满级'
            : `${info.wood} 木材${info.soul > 0 ? ` + ${info.soul} 灵髓` : ''}`;
        padPromptHtml = `
          <div class="px-panel prompt-card" style="text-align:center">
            <strong style="color:${canAfford ? '#ffd166' : '#ff7a7a'}">${getBuildingDisplayName(nearestPad.kind, nearestPad.level, nearestPad.branch)}</strong>
            <div style="margin-top:3px;color:var(--text-muted)">
              ${info.label} · 消耗：<span style="color:${canAfford ? '#5ad47a' : '#ff6b7a'}">${costStr}</span>（驻足读条）
            </div>
            ${
              s.canAscendAtAnvil
                ? (() => {
                    const aCost = ASCENSION_COSTS[s.weapon.tier] ?? 999;
                    const canAscend = s.soul >= aCost;
                    return `<div style="margin-top:6px"><button class="px-btn pointer-auto" data-action="ascend_weapon" ${canAscend ? '' : 'disabled'}>[E] 铁砧灵髓升阶（消耗 ${aCost} 灵髓 → ${RARITY_NAMES[s.weapon.tier + 1]}）</button></div>`;
                  })()
                : ''
            }
          </div>
        `;
      } else if (s.canAscendAtAnvil) {
        const aCost = ASCENSION_COSTS[s.weapon.tier] ?? 999;
        const canAscend = s.soul >= aCost;
        padPromptHtml = `
          <div class="px-panel prompt-card" style="text-align:center">
            <button class="px-btn pointer-auto" data-action="ascend_weapon" ${canAscend ? '' : 'disabled'}>[E] 铁砧升阶 ${wDef.name}（${aCost} 灵髓 → ${RARITY_NAMES[s.weapon.tier + 1]}）</button>
          </div>
        `;
      }
    }

    // Nearby weapon comparison card
    let weaponPromptHtml = '';
    if (s.nearbyWeapon) {
      const nw = WEAPONS[s.nearbyWeapon.weaponId];
      weaponPromptHtml = `
        <div class="px-panel px-panel-gold prompt-card pointer-auto">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <strong style="color:${RARITY_COLORS[s.nearbyWeapon.rarity]}">${nw.name} [${RARITY_NAMES[s.nearbyWeapon.rarity]} · ${nw.baseBlades}刃]</strong>
            <span style="font-size:11px;color:var(--text-muted)">当前：${wDef.name}</span>
          </div>
          <div style="margin:5px 0 8px;color:var(--text-muted)">${nw.desc}</div>
          <div style="display:flex;gap:8px;justify-content:center">
            <button class="px-btn" data-action="equip_weapon">[E] 换装装备</button>
            <button class="px-btn" data-action="salvage_weapon">[Q] 分解换木+灵髓</button>
          </div>
        </div>
      `;
    }

    // Edge direction arrows during day/dusk/night
    const laneArrows =
      s.phase === 'dusk' || s.phase === 'day'
        ? s.attackLanes
            .map((dir) => {
              const label = dir === 'N' ? '▲ 北路主攻' : dir === 'S' ? '▼ 南路主攻' : dir === 'W' ? '◀ 西路主攻' : '▶ 东路主攻';
              return `<div class="edge-arrow edge-${dir}">${label}</div>`;
            })
            .join('')
        : '';

    const radarPx = this.mapZoomed ? 184 : 118;

    return `
      ${laneArrows}
      <div class="px-panel hud-top-left">
        <div class="bar-row">
          <div class="bar-meta">
            <span>守夜人生命${!p.alive ? ` (复活 ${p.respawnTimer.toFixed(1)}s)` : ''}</span>
            <span style="font-family:var(--font-mono)">${Math.ceil(p.hp)}/${p.maxHp}</span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.max(0, (p.hp / p.maxHp) * 100)}%;background:#5ad47a"></div></div>
        </div>

        <div class="bar-row">
          <div class="bar-meta">
            <span>主基地 Lv.${keep.level} ${!p.dawnAegisUsed && !s.config.curses.includes('no_dawn_aegis') ? '🛡' : ''}</span>
            <span style="font-family:var(--font-mono)">${Math.ceil(keep.hp)}/${keep.maxHp}</span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.max(0, (keep.hp / keep.maxHp) * 100)}%;background:#f7be45"></div></div>
        </div>

        <div class="bar-row">
          <div class="bar-meta">
            <span style="color:${p.fury >= 100 ? '#ffd166' : 'var(--text-muted)'}">${p.fury >= 100 ? `★ 觉醒就绪 [K] ${wDef.ultName}` : '战意槽 [K 觉醒]'}</span>
            <span style="font-family:var(--font-mono)">${Math.floor(p.fury)}%</span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${p.fury}%;background:${p.fury >= 100 ? '#ffd166' : '#c56cf0'}"></div></div>
        </div>

        <div class="res-row">
          <div class="res-pill"><span style="color:var(--wood)">木材</span><span style="font-family:var(--font-mono);color:#fff2be">${s.wood}</span></div>
          <div class="res-pill"><span style="color:var(--soul)">灵髓</span><span style="font-family:var(--font-mono);color:#f0c4ff">${s.soul}</span></div>
        </div>

        <div class="weapon-hud-row">
          <span style="color:${RARITY_COLORS[s.weapon.tier]};font-weight:700">${wDef.name} (${s.weapon.blades}刃)${s.weapon.refineLevel > 0 ? ` +${s.weapon.refineLevel}` : ''}</span>
          <span style="font-size:11px;color:var(--text-muted)">${p.dashCooldown > 0 ? `冲刺 ${p.dashCooldown.toFixed(1)}s` : '冲刺就绪'}</span>
        </div>
      </div>

      <div class="hud-top-center">
        <div class="px-panel clock-box">
          <span>${s.endless ? `无尽第 ${s.day} 天` : `第 ${s.day} / 7 天`}</span>
          <span style="color:${phaseColor}">${phaseLabel}</span>
          <span class="clock-timer">${s.phase === 'overtime' ? '∞' : `${Math.ceil(s.phaseTimer)}s`}</span>
          <span class="event-badge" style="color:${evt.badgeColor}">${evt.name}</span>
        </div>
        ${
          s.phase === 'day' || s.phase === 'dusk'
            ? `<div style="font-size:11px;color:#ffd166;background:rgba(12,14,20,0.82);padding:2px 10px;border:1px solid #5c4b2c">长按 [F] 提前入夜赚先手赏金${s.callNightHoldTimer > 0 ? ` (${Math.round((s.callNightHoldTimer / 0.45) * 100)}%)` : ''}</div>`
            : ''
        }
        ${
          boss
            ? `<div class="px-panel boss-bar-wrap" style="border-color:var(--crimson)">
                <div class="bar-meta" style="margin-bottom:4px">
                  <strong style="color:#ff7a7a">☠ ${ENEMY_DEFS[boss.kind].name} (阶段 ${boss.bossPhase})</strong>
                  <span style="font-family:var(--font-mono)">${Math.ceil(boss.hp)}/${boss.maxHp}</span>
                </div>
                <div class="bar-track" style="height:11px"><div class="bar-fill" style="width:${Math.max(0, (boss.hp / boss.maxHp) * 100)}%;background:#d92638"></div></div>
              </div>`
            : ''
        }
      </div>

      <div class="hud-top-right">
        <div class="hud-icon-bar">
          <button class="px-btn" data-action="toggle_map" title="切换雷达尺寸 [Tab]">雷达</button>
          <button class="px-btn" data-action="toggle_mute" title="静音 [M]">${soundEngine.isMuted() ? '🔇 静音' : '🔊 音效'}</button>
          <button class="px-btn" data-action="toggle_pause" title="暂停 [ESC]">暂停</button>
        </div>
        <div class="relic-strip">
          ${s.relics
            .map((rid) => {
              const r = RELICS[rid];
              return `<span class="relic-pip" style="border-color:${r.color};color:${r.color}" title="${r.name}：${r.desc}">${r.name}</span>`;
            })
            .join('')}
        </div>
      </div>

      <div class="px-panel radar-box">
        <canvas class="radar-canvas" width="${radarPx}" height="${radarPx}"></canvas>
        <div class="radar-caption">主攻方向：${s.attackLanes.map((d) => ({ N: '北', S: '南', E: '东', W: '西' })[d]).join(' / ')}</div>
      </div>

      <div class="hud-bottom-center">
        ${weaponPromptHtml || padPromptHtml}
        <div class="key-strip">WASD 移动 · Space 冲刺/极限闪避 · Shift/J 收缩变轨 · K 觉醒技${keep.level >= 2 ? ' · B 回归信标' : ''} · E 装/升阶 · Tab 雷达</div>
      </div>
    `;
  }

  private renderPlayModalHtml(s: RunState): string {
    // 1. Victory / Defeat Breakdown Modal
    if (s.phase === 'victory' || s.phase === 'defeat') {
      const { score, marks } = calculateFinalScore(s);
      const dmg = s.stats.damage;
      const totalDmg = Math.max(1, dmg.weapon + dmg.tower + dmg.trap + dmg.fallingTree + dmg.relicAndStatus);
      const rows = [
        { label: '环绕武器', val: dmg.weapon, color: '#f7be45' },
        { label: '自动箭塔', val: dmg.tower, color: '#63dcff' },
        { label: '防线与陷阱', val: dmg.trap, color: '#c56cf0' },
        { label: '倒木环境杀', val: dmg.fallingTree, color: '#5ad47a' },
        { label: '圣物与异常', val: dmg.relicAndStatus, color: '#ff7b3b' },
      ];
      return `
        <div class="modal-backdrop pointer-auto">
          <div class="px-panel px-panel-gold modal-card">
            <h2 class="modal-title" style="color:${s.phase === 'victory' ? '#ffd166' : '#ff6b7a'}">
              ${s.phase === 'victory' ? '☀ 决死黎明 · 守夜凯旋！' : '☠ 篝火熄灭 · 防线沦陷'}
            </h2>
            <p class="modal-sub">
              难度：${DIFFICULTY_META[s.config.difficulty].name} · 总分倍率 ×${s.scoreMultiplier.toFixed(2)} · 最终武器：${WEAPONS[s.weapon.id].name} (${s.weapon.blades}刃)
            </p>
            <div class="stats-grid">
              <div class="stat-tile"><div class="k">本局总分</div><div class="v">${score}</div></div>
              <div class="stat-tile"><div class="k">获得暗林印记</div><div class="v" style="color:#c56cf0">+${marks}</div></div>
              <div class="stat-tile"><div class="k">存活天数</div><div class="v">第 ${s.day} 天</div></div>
              <div class="stat-tile"><div class="k">斩杀僵尸</div><div class="v">${s.stats.enemiesKilled}</div></div>
              <div class="stat-tile"><div class="k">砍伐树木</div><div class="v">${s.stats.treesChopped}</div></div>
              <div class="stat-tile"><div class="k">极限闪避</div><div class="v">${s.stats.perfectDodges}</div></div>
              <div class="stat-tile"><div class="k">倒木砸杀</div><div class="v">${s.stats.fallingTreeKills}</div></div>
              <div class="stat-tile"><div class="k">收集圣物</div><div class="v">${s.relics.length} 件</div></div>
            </div>

            <div class="section-label">伤害来源分布统计</div>
            <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:16px">
              ${rows
                .map(
                  (r) => `<div style="display:grid;grid-template-columns:96px 1fr 78px;align-items:center;gap:8px;font-size:12px">
                    <span>${r.label}</span>
                    <div class="bar-track" style="height:10px"><div class="bar-fill" style="width:${Math.round((r.val / totalDmg) * 100)}%;background:${r.color}"></div></div>
                    <span style="text-align:right;font-family:var(--font-mono)">${r.val} (${Math.round((r.val / totalDmg) * 100)}%)</span>
                  </div>`,
                )
                .join('')}
            </div>

            <div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap">
              ${
                s.phase === 'victory'
                  ? `<button class="px-btn px-btn-crimson" data-action="start_endless">进入无尽血月（第 8 晚+）</button>`
                  : ''
              }
              <button class="px-btn px-btn-primary" data-action="restart_run">再来一局</button>
              <button class="px-btn" data-action="return_title">返回营火标题页</button>
            </div>
          </div>
        </div>
      `;
    }

    // 2. Dawn 3-Choose-1 Relic Modal
    if (s.phase === 'dawn' && s.relicChoices && s.relicChoices.length > 0) {
      const canReroll = s.relicRerollsLeft > 0 || s.soul >= 10;
      const rerollLabel = s.relicRerollsLeft > 0 ? `免费重随 (剩 ${s.relicRerollsLeft} 次)` : '消耗 10 灵髓重随';
      return `
        <div class="modal-backdrop pointer-auto">
          <div class="px-panel px-panel-gold modal-card">
            <h2 class="modal-title">☀ 破晓赐福 · 选择一件守夜圣物</h2>
            <p class="modal-sub">第 ${s.day} 晚已成功守住，存活建筑已自动恢复血量。选择圣物强化你的流派协同：</p>
            <div class="choice-grid-3">
              ${s.relicChoices
                .map((rid) => {
                  const r = RELICS[rid];
                  return `<button class="choice-card" data-action="choose_relic" data-arg="${rid}">
                    <span class="tag-pill" style="color:${r.color}">${r.poolLabel}</span>
                    <strong style="font-size:16px;color:${r.color}">${r.name}</strong>
                    <span style="font-size:12px;line-height:1.55;color:var(--text-main)">${r.desc}</span>
                  </button>`;
                })
                .join('')}
            </div>
            <div style="margin-top:14px;display:flex;justify-content:space-between;align-items:center">
              <span style="font-size:12px;color:var(--text-muted)">当前灵髓：${s.soul}</span>
              <button class="px-btn" data-action="reroll_relics" ${canReroll ? '' : 'disabled'}>🎲 ${rerollLabel}</button>
            </div>
          </div>
        </div>
      `;
    }

    // 3. Lv2 Building Specialization Branch Prompt (0.25x slow-mo!)
    if (s.pendingBranch) {
      const optA = BRANCH_DEFS[s.pendingBranch.optionA as Exclude<BranchId, 'none'>];
      const optB = BRANCH_DEFS[s.pendingBranch.optionB as Exclude<BranchId, 'none'>];
      return `
        <div class="modal-backdrop pointer-auto" style="background:rgba(7,9,14,0.45)">
          <div class="px-panel px-panel-gold modal-card" style="width:min(580px,94vw)">
            <h2 class="modal-title">选择 Lv.2 战术专精分支</h2>
            <p class="modal-sub">可直接按键盘 <strong>[1]</strong> 或 <strong>[2]</strong> 秒选，也可鼠标点击卡片：</p>
            <div class="choice-grid-2">
              <button class="choice-card" data-action="choose_branch" data-arg="${optA.id}">
                <span class="tag-pill" style="color:${optA.color}">[1] ${optA.tag}</span>
                <strong style="font-size:16px;color:${optA.color}">${optA.name}</strong>
                <span style="font-size:12px;line-height:1.5">${optA.desc}</span>
                <span style="font-size:11px;color:var(--text-muted)">Lv.3 进化：${optA.lv3Name} — ${optA.lv3Desc}</span>
              </button>
              <button class="choice-card" data-action="choose_branch" data-arg="${optB.id}">
                <span class="tag-pill" style="color:${optB.color}">[2] ${optB.tag}</span>
                <strong style="font-size:16px;color:${optB.color}">${optB.name}</strong>
                <span style="font-size:12px;line-height:1.5">${optB.desc}</span>
                <span style="font-size:11px;color:var(--text-muted)">Lv.3 进化：${optB.lv3Name} — ${optB.lv3Desc}</span>
              </button>
            </div>
          </div>
        </div>
      `;
    }

    // 4. Pause Modal
    if (this.paused) {
      return `
        <div class="modal-backdrop pointer-auto">
          <div class="px-panel modal-card" style="width:min(540px,92vw)">
            <h2 class="modal-title">守夜暂停</h2>
            <p class="modal-sub">按 ESC 继续游戏。下方可随时调整音量与查看本局构筑。</p>
            <div class="slider-row">
              <span>背景音乐音量 (BGM)</span>
              <input type="range" min="0" max="1" step="0.05" value="${this.save.settings.bgmVolume}" data-setting="bgmVolume" />
            </div>
            <div class="slider-row">
              <span>战斗音效音量 (SFX)</span>
              <input type="range" min="0" max="1" step="0.05" value="${this.save.settings.sfxVolume}" data-setting="sfxVolume" />
            </div>
            <div class="slider-row">
              <span>已持有圣物 (${s.relics.length})</span>
              <span style="font-size:12px;color:var(--gold)">${s.relics.length > 0 ? s.relics.map((id) => RELICS[id].name).join(' · ') : '尚未获取'}</span>
            </div>
            <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px">
              <button class="px-btn px-btn-primary" data-action="toggle_pause">继续守夜</button>
              <button class="px-btn" data-action="restart_run">重开本局</button>
              <button class="px-btn" data-action="return_title">返回标题页</button>
            </div>
          </div>
        </div>
      `;
    }

    return '';
  }

  private renderSubModalHtml(): string {
    if (this.subModal === 'none') return '';

    if (this.subModal === 'shrine') {
      return `
        <div class="modal-backdrop pointer-auto">
          <div class="px-panel px-panel-gold modal-card">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <h2 class="modal-title">守夜人神龛 · 永久天赋</h2>
              <span style="color:#c56cf0;font-weight:700;font-family:var(--font-mono)">暗林印记：${this.save.marks}</span>
            </div>
            <p class="modal-sub">消耗结算获得的暗林印记强化基础能力；硬核玩家可一键开启「纯净挑战模式」屏蔽所有局外数值加成并额外获得 +15% 总分倍率。</p>

            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;padding:8px 12px;background:#101018;border:1px solid #393744">
              <div>
                <strong>纯净挑战模式</strong>
                <div style="font-size:11px;color:var(--text-muted)">开启后本局不生效任何神龛天赋加成，纯技术冲榜 (+15% 积分倍率)</div>
              </div>
              <button class="px-btn ${this.save.pureMode ? 'px-btn-primary' : ''}" data-action="toggle_pure_mode">${this.save.pureMode ? '已开启纯净' : '当前关闭'}</button>
            </div>

            <div class="codex-grid">
              ${TALENTS.map((t) => {
                const rank = this.save.talents[t.id] ?? 0;
                const maxed = rank >= t.maxRank;
                const cost = t.costs[rank] ?? 0;
                const canBuy = !maxed && this.save.marks >= cost;
                return `<div class="codex-item">
                  <div style="display:flex;justify-content:space-between">
                    <strong style="color:var(--gold)">${t.name}</strong>
                    <span style="font-family:var(--font-mono)">Lv.${rank}/${t.maxRank}</span>
                  </div>
                  <div style="color:var(--text-muted);margin:5px 0">${t.desc}</div>
                  <div style="font-size:11px;color:#5ad47a;margin-bottom:8px">每级：${t.perRankLabel}</div>
                  <button class="px-btn" style="width:100%" data-action="buy_talent" data-arg="${t.id}" ${canBuy ? '' : 'disabled'}>
                    ${maxed ? '已满级' : `升级 (${cost} 印记)`}
                  </button>
                </div>`;
              }).join('')}
            </div>

            <div style="display:flex;justify-content:space-between;margin-top:16px">
              <button class="px-btn" data-action="refund_talents">免费洗点返还全部印记</button>
              <button class="px-btn px-btn-primary" data-action="close_modal">返回标题页</button>
            </div>
          </div>
        </div>
      `;
    }

    if (this.subModal === 'codex') {
      let body = '';
      if (this.codexTab === 'weapons') {
        body = WEAPON_LIST.map((w) => {
          const seen = this.save.codex.weapons.includes(w.id);
          return `<div class="codex-item ${seen ? '' : 'locked'}">
            <strong style="color:${RARITY_COLORS[w.rarity]}">${w.name} [${RARITY_NAMES[w.rarity]} · ${w.baseBlades}刃]</strong>
            <div style="color:var(--text-muted);margin-top:4px">${seen ? w.desc : '尚未在暗林中发现此神兵。'}</div>
            ${seen ? `<div style="color:#ffd166;font-size:11px;margin-top:4px">觉醒技·${w.ultName}：${w.ultDesc}</div>` : ''}
          </div>`;
        }).join('');
      } else if (this.codexTab === 'enemies') {
        body = Object.values(ENEMY_DEFS)
          .map((e) => {
            const seen = this.save.codex.enemies.includes(e.kind);
            return `<div class="codex-item ${seen ? '' : 'locked'}">
              <strong style="color:${e.isBoss ? '#ff6b7a' : '#ede6d6'}">${e.name}</strong>
              <div style="color:var(--text-muted);margin-top:4px">${seen ? e.desc : '尚未在暗夜遭遇此敌人。'}</div>
            </div>`;
          })
          .join('');
      } else if (this.codexTab === 'buildings') {
        body = Object.values(BRANCH_DEFS)
          .map((b) => {
            const seen = this.save.codex.buildings.includes(b.id);
            return `<div class="codex-item ${seen ? '' : 'locked'}">
              <strong style="color:${b.color}">${b.name} → ${b.lv3Name}</strong>
              <div style="color:var(--text-muted);margin-top:4px">${seen ? `${b.desc} ${b.lv3Desc}` : '建造对应防线 Lv.2 分支即可收录。'}</div>
            </div>`;
          })
          .join('');
      } else {
        body = RELIC_LIST.map((r) => {
          const seen = this.save.codex.relics.includes(r.id);
          return `<div class="codex-item ${seen ? '' : 'locked'}">
            <strong style="color:${r.color}">${r.name} · ${r.poolLabel}</strong>
            <div style="color:var(--text-muted);margin-top:4px">${seen ? r.desc : '破晓圣物池尚未解锁收录。'}</div>
          </div>`;
        }).join('');
      }

      return `
        <div class="modal-backdrop pointer-auto">
          <div class="px-panel modal-card">
            <h2 class="modal-title">暗林像素图鉴</h2>
            <p class="modal-sub">随着每局探索自动点亮已发现的神兵、僵尸、专精防线与守夜圣物。</p>
            <div class="codex-tabs">
              <button class="px-btn ${this.codexTab === 'weapons' ? 'px-btn-primary' : ''}" data-action="codex_tab" data-arg="weapons">武器 (${this.save.codex.weapons.length}/${WEAPON_LIST.length})</button>
              <button class="px-btn ${this.codexTab === 'enemies' ? 'px-btn-primary' : ''}" data-action="codex_tab" data-arg="enemies">怪物 (${this.save.codex.enemies.length}/${Object.keys(ENEMY_DEFS).length})</button>
              <button class="px-btn ${this.codexTab === 'buildings' ? 'px-btn-primary' : ''}" data-action="codex_tab" data-arg="buildings">防线分支 (${this.save.codex.buildings.length}/${Object.keys(BRANCH_DEFS).length})</button>
              <button class="px-btn ${this.codexTab === 'relics' ? 'px-btn-primary' : ''}" data-action="codex_tab" data-arg="relics">圣物 (${this.save.codex.relics.length}/${RELIC_LIST.length})</button>
            </div>
            <div class="codex-grid">${body}</div>
            <div style="display:flex;justify-content:flex-end;margin-top:16px">
              <button class="px-btn px-btn-primary" data-action="close_modal">关闭图鉴</button>
            </div>
          </div>
        </div>
      `;
    }

    // Settings Modal
    return `
      <div class="modal-backdrop pointer-auto">
        <div class="px-panel modal-card" style="width:min(500px,92vw)">
          <h2 class="modal-title">系统设置</h2>
          <div class="slider-row">
            <span>背景音乐音量 (BGM)</span>
            <input type="range" min="0" max="1" step="0.05" value="${this.save.settings.bgmVolume}" data-setting="bgmVolume" />
          </div>
          <div class="slider-row">
            <span>战斗音效音量 (SFX)</span>
            <input type="range" min="0" max="1" step="0.05" value="${this.save.settings.sfxVolume}" data-setting="sfxVolume" />
          </div>
          <div class="slider-row">
            <span>严格整数倍像素缩放（1080p ×3 无畸变）</span>
            <button class="px-btn" data-action="toggle_setting" data-arg="integerScale">${this.save.settings.integerScale ? '已开启' : '自适应'}</button>
          </div>
          <div class="slider-row">
            <span>战斗屏幕微震反馈</span>
            <button class="px-btn" data-action="toggle_setting" data-arg="screenShake">${this.save.settings.screenShake ? '已开启' : '已关闭'}</button>
          </div>
          <div style="display:flex;justify-content:flex-end;margin-top:16px">
            <button class="px-btn px-btn-primary" data-action="close_modal">保存并关闭</button>
          </div>
        </div>
      </div>
    `;
  }

  private renderBannerHtml(): string {
    if (!this.banner) return '';
    const border =
      this.banner.tone === 'crimson'
        ? '#e84555'
        : this.banner.tone === 'cyan'
          ? '#63dcff'
          : this.banner.tone === 'emerald'
            ? '#5ad47a'
            : '#f7be45';
    return `
      <div class="px-panel banner-toast" style="border-color:${border}">
        <h3 style="color:${border}">${this.banner.title}</h3>
        <p>${this.banner.subtitle}</p>
      </div>
    `;
  }

  private bindAndDrawRadar(s: RunState): void {
    const canvas = this.root.querySelector<HTMLCanvasElement>('.radar-canvas');
    if (!canvas) return;
    this.radarCanvas = canvas;
    const ctx = this.radarCanvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const half = size / 2;
    const scale = (half - 4) / (WORLD_SIZE / 2);

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#0b1219';
    ctx.fillRect(0, 0, size, size);

    // Forest ring bands
    ctx.strokeStyle = 'rgba(137, 168, 108, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(half, half, 680 * scale, 0, Math.PI * 2);
    ctx.stroke();

    // Camp zone circle
    ctx.fillStyle = 'rgba(153, 139, 126, 0.24)';
    ctx.beginPath();
    ctx.arc(half, half, CAMP_RADIUS * scale, 0, Math.PI * 2);
    ctx.fill();

    // Tonight's main attack direction red wedges!
    for (const dir of s.attackLanes) {
      const ang = dir === 'N' ? -Math.PI / 2 : dir === 'S' ? Math.PI / 2 : dir === 'W' ? Math.PI : 0;
      ctx.fillStyle = 'rgba(232, 69, 85, 0.34)';
      ctx.beginPath();
      ctx.moveTo(half, half);
      ctx.arc(half, half, half - 2, ang - 0.34, ang + 0.34);
      ctx.closePath();
      ctx.fill();
    }

    const toRadar = (wx: number, wy: number) => ({
      x: Math.round(half + (wx - WORLD_CENTER) * scale),
      y: Math.round(half + (wy - WORLD_CENTER) * scale),
    });

    // Wonder trees (gold blips)
    ctx.fillStyle = '#ffd166';
    for (const t of s.trees) {
      if (t.alive && t.kind === 'wonder') {
        const pt = toRadar(t.x, t.y);
        ctx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
      }
    }

    // 13 Buildings
    for (const b of s.buildings) {
      const pt = toRadar(b.x, b.y);
      ctx.fillStyle = b.ruin ? '#e84555' : b.level === 0 ? '#555b66' : b.kind === 'keep' ? '#f7be45' : '#8ed081';
      const sz = b.kind === 'keep' ? 4 : 3;
      ctx.fillRect(pt.x - Math.floor(sz / 2), pt.y - Math.floor(sz / 2), sz, sz);
    }

    // Enemies, Totems & Bosses
    for (const e of s.enemies) {
      if (e.hp <= 0) continue;
      const pt = toRadar(e.x, e.y);
      if (e.kind === 'boss_king' || e.kind === 'boss_treant') {
        ctx.fillStyle = '#ff2a44';
        ctx.fillRect(pt.x - 3, pt.y - 3, 6, 6);
      } else if (e.kind === 'totem') {
        ctx.fillStyle = '#c56cf0';
        ctx.fillRect(pt.x - 2, pt.y - 2, 5, 5);
      } else {
        ctx.fillStyle = '#ff6b7a';
        ctx.fillRect(pt.x - 1, pt.y - 1, 2, 2);
      }
    }

    // Watchman player dot
    if (s.player.alive) {
      const pt = toRadar(s.player.x, s.player.y);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
    }
  }
}
