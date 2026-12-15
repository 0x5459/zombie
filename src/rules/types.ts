export type DifficultyId = 'standard' | 'bloodmoon' | 'nightmare';

export type CurseId =
  | 'perpetual_fog'
  | 'raging_brutes'
  | 'scarce_timber'
  | 'no_dawn_aegis'
  | 'swift_horde'
  | 'fragile_walls';

export type TalentId =
  | 'starting_wood'
  | 'dash_cooldown'
  | 'relic_reroll'
  | 'max_hp'
  | 'soul_bonus'
  | 'build_speed';

export type PhaseId =
  | 'day'
  | 'dusk'
  | 'night'
  | 'overtime'
  | 'dawn'
  | 'victory'
  | 'defeat';

export type NightEventId = 'calm' | 'fog' | 'bloodmoon' | 'totems';

export type CardinalDir = 'N' | 'S' | 'E' | 'W';

export type ArchetypeTag = 'physical' | 'blood' | 'frost' | 'fire' | 'lightning';

export type WeaponRarity = 0 | 1 | 2 | 3 | 4; // 白 绿 蓝 紫 橙

export type WeaponId =
  | 'rusty_hatchet'
  | 'iron_woodcutter'
  | 'hunter_cleaver'
  | 'twin_greataxe'
  | 'frost_battleaxe'
  | 'flame_greataxe'
  | 'thunder_halberd'
  | 'crimson_chainsaw'
  | 'sunburst_halberd';

export type BuildingKind = 'keep' | 'wall' | 'tower' | 'trap';

export type BranchId =
  | 'none'
  | 'wall_thorn'
  | 'wall_tesla'
  | 'tower_crossbow'
  | 'tower_mortar'
  | 'trap_tar'
  | 'trap_frost';

export type TreeKind = 'pine' | 'oak' | 'ancient' | 'wonder';

export type EnemyKind =
  | 'walker'
  | 'runner'
  | 'brute'
  | 'spitter'
  | 'shaman'
  | 'stalker'
  | 'boss_treant'
  | 'boss_king'
  | 'totem';

export type RelicPool = 'fire' | 'frost' | 'lightning' | 'blood_skill' | 'fortress';

export type RelicId =
  // Fire synergy (5)
  | 'tar_detonation'
  | 'ember_boots'
  | 'blazing_timber'
  | 'wildfire_spread'
  | 'cinder_forge'
  // Frost synergy (5)
  | 'shatter_lumberjack'
  | 'cryo_bolts'
  | 'frost_aegis'
  | 'permafrost_aura'
  | 'glacial_echo'
  // Lightning synergy (5)
  | 'high_voltage_grid'
  | 'static_crossbow'
  | 'thunder_dodge'
  | 'chain_overload'
  | 'storm_caller'
  // Blood & Action skill (5)
  | 'centrifugal_overload'
  | 'blood_thorns'
  | 'lumber_frenzy'
  | 'executioner_edge'
  | 'crimson_harvest'
  // Fortress & Economy (5)
  | 'field_engineer'
  | 'soul_siphon'
  | 'vanguard_bounty'
  | 'salvage_master'
  | 'beacon_overdrive';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  rarity: WeaponRarity;
  baseBlades: number;
  archetypes: readonly ArchetypeTag[];
  damage: number;
  treeBonus: number;
  orbitRadius: number;
  orbitSpeed: number; // rad/s
  knockback: number;
  armorPierce: number;
  lifesteal: number;
  ultName: string;
  ultDesc: string;
  desc: string;
  colorHex: number;
}

export interface EquippedWeapon {
  id: WeaponId;
  tier: WeaponRarity; // 0..4 (can ascend via Soul Embers)
  blades: number; // 1..4
  refineLevel: number; // +3% base dmg per level
  orbitAngle: number;
  currentRadius: number;
  overclockTimer: number;
  overloadedFirstHit: boolean;
}

export interface BuildingSlotDef {
  id: string;
  kind: BuildingKind;
  dir: CardinalDir | 'CENTER' | 'NE' | 'NW' | 'SE' | 'SW';
  x: number;
  y: number;
  width: number;
  height: number;
  interactRadius: number;
}

export interface BuildingState {
  id: string;
  kind: BuildingKind;
  dir: BuildingSlotDef['dir'];
  x: number;
  y: number;
  width: number;
  height: number;
  interactRadius: number;
  level: 0 | 1 | 2 | 3;
  branch: BranchId;
  hp: number;
  maxHp: number;
  ruin: boolean;
  savedLevel: 0 | 1 | 2 | 3;
  savedBranch: BranchId;
  buildProgress: number; // 0..buildDuration
  attackCooldown: number;
  aimAngle: number;
  extinguishedTimer: number; // shaman dims tower torches
  hitFlashTimer: number;
  anvilCooldown: number;
}

export interface FallingTreeData {
  dirX: number;
  dirY: number;
  timer: number;
  duration: number;
  length: number;
  damage: number;
  stun: number;
  burning: boolean;
  ancientBurst: boolean;
  hitEnemyIds: number[];
}

export interface TreeState {
  id: number;
  x: number;
  y: number;
  kind: TreeKind;
  hp: number;
  maxHp: number;
  radius: number;
  alive: boolean;
  hitShakeTimer: number;
  hitFlashTimer: number;
  variant: number;
  falling: FallingTreeData | null;
}

export interface EnemyState {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  armor: number;
  speed: number;
  damage: number;
  elite: boolean;
  lane: CardinalDir;
  facingX: number;
  walkPhase: number;
  attackCooldown: number;
  specialCooldown: number;
  hitFlashTimer: number;
  hitCooldownByBlade: Record<number, number>;
  // Status effects
  burnTimer: number;
  burnDps: number;
  oiledTimer: number;
  chillStacks: number;
  chillTimer: number;
  freezeTimer: number;
  shockTimer: number;
  bleedStacks: number;
  bleedTimer: number;
  stunTimer: number;
  // Boss / telegraph
  bossPhase: 1 | 2 | 3;
  telegraphType: 'none' | 'slam' | 'charge' | 'harden' | 'cleave' | 'apocalypse';
  telegraphTimer: number;
  telegraphDuration: number;
  telegraphX: number;
  telegraphY: number;
  telegraphShield: number;
  chargeDirX: number;
  chargeDirY: number;
  chargeRemaining: number;
}

export interface ProjectileState {
  id: number;
  kind: 'arrow' | 'fire_arrow' | 'mortar' | 'acid' | 'dawn_shell' | 'ice_shard';
  fromPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  targetY: number;
  damage: number;
  radius: number;
  pierceLeft: number;
  life: number;
  maxLife: number;
  shocked: boolean;
  frost: boolean;
  hitIds: number[];
}

export interface GroundZoneState {
  id: number;
  kind: 'acid_pool' | 'fire_trail' | 'lava_pool' | 'root_line' | 'sun_orb' | 'shockwave';
  x: number;
  y: number;
  radius: number;
  damagePerSec: number;
  life: number;
  maxLife: number;
  fromPlayer: boolean;
  tickTimer: number;
}

export interface DropState {
  id: number;
  kind: 'wood' | 'soul' | 'heal' | 'weapon';
  x: number;
  y: number;
  vx: number;
  vy: number;
  amount: number;
  weaponId?: WeaponId;
  rarity?: WeaponRarity;
  life: number;
  magnetized: boolean;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  facingX: number;
  facingY: number;
  walkPhase: number;
  alive: boolean;
  respawnTimer: number;
  outOfCombatTimer: number;
  hitFlashTimer: number;
  // Dash & Perfect Dodge
  dashTimer: number;
  dashCooldown: number;
  dashDirX: number;
  dashDirY: number;
  invulnTimer: number;
  perfectDodgeFlash: number;
  // Orbital Modulation & Ult
  contractHeld: boolean;
  contractDuration: number;
  fury: number; // 0..100
  ultTimer: number;
  ultKind: WeaponId | null;
  // Recall Beacon (Keep Lv2)
  recallTimer: number;
  // Combos
  killCombo: number;
  killComboTimer: number;
  treeCombo: number;
  treeComboTimer: number;
  // Buffs
  chainsawStacks: number;
  chainsawTimer: number;
  dawnAegisUsed: boolean;
  dawnAegisShieldTimer: number;
}

export interface InputState {
  moveX: number;
  moveY: number;
  dashPressed: boolean;
  contractHeld: boolean;
  ultPressed: boolean;
  recallPressed: boolean;
  callNightHeld: boolean;
  interactEquipPressed: boolean;
  interactSalvagePressed: boolean;
  branchChoice: 0 | 1 | 2;
}

export interface DamageBreakdown {
  weapon: number;
  tower: number;
  trap: number;
  fallingTree: number;
  relicAndStatus: number;
}

export interface RunStats {
  daysCompleted: number;
  endlessWave: number;
  elapsedSeconds: number;
  treesChopped: number;
  woodCollected: number;
  soulCollected: number;
  enemiesKilled: number;
  elitesKilled: number;
  perfectDodges: number;
  fallingTreeKills: number;
  damage: DamageBreakdown;
}

export type GameEvent =
  | { type: 'sfx'; sound: string; pitch?: number; volume?: number }
  | { type: 'hitstop'; ms: number }
  | { type: 'shake'; intensity: number; durationMs: number }
  | { type: 'float_text'; x: number; y: number; text: string; color: string; big?: boolean }
  | { type: 'lightning'; x1: number; y1: number; x2: number; y2: number; color?: number }
  | { type: 'burst'; x: number; y: number; color: number; count: number; speed?: number }
  | { type: 'ring'; x: number; y: number; radius: number; color: number }
  | { type: 'banner'; title: string; subtitle: string; tone: 'gold' | 'crimson' | 'cyan' | 'emerald' }
  | { type: 'codex_unlock'; category: 'weapons' | 'enemies' | 'buildings' | 'relics'; id: string };

export interface PendingBranchPrompt {
  buildingId: string;
  kind: Exclude<BuildingKind, 'keep'>;
  optionA: BranchId;
  optionB: BranchId;
}

export interface NearbyWeaponPrompt {
  dropId: number;
  weaponId: WeaponId;
  rarity: WeaponRarity;
  x: number;
  y: number;
}

export interface MetaBonuses {
  pureMode: boolean;
  startingWeapon: WeaponId;
  talents: Record<TalentId, number>;
}

export interface RunConfig {
  seed: number;
  difficulty: DifficultyId;
  curses: CurseId[];
  meta: MetaBonuses;
}

export interface RunState {
  config: RunConfig;
  seed: number;
  time: number;
  day: number; // 1..7 (8+ endless)
  endless: boolean;
  phase: PhaseId;
  phaseTimer: number;
  phaseDuration: number;
  callNightHoldTimer: number;
  // Forecast for tonight
  attackLanes: CardinalDir[];
  nightEvent: NightEventId;
  // Resources
  wood: number;
  soul: number;
  // Entities
  player: PlayerState;
  weapon: EquippedWeapon;
  buildings: BuildingState[];
  trees: TreeState[];
  enemies: EnemyState[];
  projectiles: ProjectileState[];
  zones: GroundZoneState[];
  drops: DropState[];
  // Progression & prompts
  relics: RelicId[];
  relicChoices: RelicId[] | null;
  relicRerollsLeft: number;
  pendingBranch: PendingBranchPrompt | null;
  nearbyWeapon: NearbyWeaponPrompt | null;
  canAscendAtAnvil: boolean;
  // Spawner & pity counters
  spawnTimer: number;
  waveBudgetLeft: number;
  bossSpawnedTonight: boolean;
  ancientPityCounter: number;
  treePityCounter: number;
  nextEntityId: number;
  // Stats & transient events drained by renderer each frame
  stats: RunStats;
  events: GameEvent[];
  scoreMultiplier: number;
}
