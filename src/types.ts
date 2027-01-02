export type AssetCategory =
  | 'ability_icons'
  | 'advisor_portraits'
  | 'backgrounds'
  | 'agent_heads'
  | 'agent_hair'
  | 'iso8_crystals'
  | 'gear_and_items'
  | 'misc_portraits_ui';

export type ReleaseWaveKey =
  | 'wave_1_launch'
  | 'wave_2_early'
  | 'wave_3_mid'
  | 'wave_4_transition'
  | 'wave_5_s2'
  | 'wave_6_late'
  | 'special_named';

export interface WikiEffectRef {
  name: string;
  scope: string;
  kind: 'buff' | 'debuff' | 'special' | 'passive' | 'heroic';
  turns: string;
  description: string;
}

export interface WikiAbilityMeta {
  owner: string;
  heroClass: string;
  abilityName: string;
  unlockLevel: number;
  stamina: string;
  target: string;
  cooldown: string;
  hits: string;
  hitCrit: string;
  types: string[];
  passives: Array<{
    name: string;
    kind: 'buff' | 'debuff' | 'special' | 'passive' | 'heroic';
    description: string;
  }>;
  effects: WikiEffectRef[];
  mae?: number;
}

export interface WikiHeroMoveset {
  name: string;
  heroClass: string;
  bio: string;
  realName?: string;
  teams?: string[];
  statRatings?: Record<'health' | 'stamina' | 'attack' | 'defense' | 'accuracy' | 'evasion', number | null>;
  eIsos?: string[];
  aIsos?: string[];
  passives: string[];
  abilities: Array<{
    slot: number;
    unlockLevel: number;
    name: string;
    stamina: string;
    target: string;
    cooldown: string;
    hits: string;
    hitCrit: string;
    types: string[];
    effects: Array<{ name: string; scope: string }>;
  }>;
}

export interface WikiStatusEffect {
  name: string;
  kind: 'buff' | 'debuff' | 'special' | 'passive' | 'heroic';
  turns: string;
  description: string;
}

export interface WikiCatalogSummary {
  verifiedIcons: number;
  heroesIndexed: number;
  effectsIndexed: number;
  buffsCount: number;
  debuffsCount: number;
  spriteSheetsIndexed: number;
  extractedSpriteSheets: number;
}

export interface AssetItem {
  id: string;
  name: string;
  displayName: string;
  category: AssetCategory;
  relativePath: string;
  url: string;
  format: string;
  sizeBytes: number;
  width: number;
  height: number;
  isNamed: boolean;
  /** Parsed Playdom base-36 prefix numeric ID (null for named/special overrides) */
  assetNumericId: number | null;
  /** Prefix before 4-digit revision suffix */
  prefix: string | null;
  /** 4-digit revision suffix (e.g. 0011, 0006, 0001) */
  revisionSuffix: string | null;
  /** Normalized chronological wave */
  waveKey: ReleaseWaveKey;
  waveOrder: number;
  waveLabel: string;
  /** Character faction, arena location, or gear class */
  group: string;
  /** Concise archivist / wiki note */
  notes: string;
  /** Short SHA-1 hash for deduplication */
  contentHash: string;
  /** Canonical asset ID if this file is a byte-for-byte duplicate */
  duplicateOf: string | null;
  /** True if this item has been visually or wiki-identified */
  isIdentified: boolean;
  /** Clean human-readable filename for easy sorting/export (e.g. "Iron Man - Missile Barrage.png") */
  suggestedFilename?: string;
  /** Structured MAA Wiki moveset, passive, and effect metadata when matched */
  wikiMeta?: WikiAbilityMeta;
}

export interface CategorySummary {
  key: AssetCategory;
  label: string;
  shortLabel: string;
  folder: string;
  count: number;
  uniqueCount: number;
  duplicateCount: number;
  identifiedCount: number;
  namedCount: number;
  totalBytes: number;
}

export interface WaveSummary {
  key: ReleaseWaveKey;
  order: number;
  label: string;
  rangeHint: string;
  count: number;
}

export interface DuplicateGroup {
  hash: string;
  canonicalId: string;
  canonicalName: string;
  duplicates: Array<{
    id: string;
    name: string;
    relativePath: string;
  }>;
}

export interface ReferenceNote {
  title: string;
  category: string;
  summary: string;
  details: string[];
  link?: string;
}

export interface ArchiveMetadata {
  totalAssets: number;
  uniqueAssets: number;
  duplicateCount: number;
  identifiedCount: number;
  totalBytes: number;
  categories: CategorySummary[];
  waves: WaveSummary[];
  duplicateGroups: DuplicateGroup[];
  referenceNotes: ReferenceNote[];
  excludedBinaries: Array<{
    path: string;
    reason: string;
    sizeBytes: number;
  }>;
  unityAssemblies: string[];
  runtimeHooks: Array<{
    assemblyName: string;
    className: string;
    methodName: string;
    isUnityClass: boolean;
  }>;
  wikiSummary?: WikiCatalogSummary;
}

export interface ManifestResponse {
  assets: AssetItem[];
  meta: ArchiveMetadata;
}

export type AgentClass =
  | 'Generalist'
  | 'Blaster'
  | 'Bruiser'
  | 'Infiltrator'
  | 'Scrapper'
  | 'Tactician';

export interface LayerTransform {
  x: number;
  y: number;
  scale: number;
  flipX: boolean;
}

export interface AgentConfig {
  id: string;
  callsign: string;
  agentClass: AgentClass;
  headId: string;
  hairId: string;
  backgroundId: string;
  headTransform: LayerTransform;
  hairTransform: LayerTransform;
  hairHue: number;
  hairSaturation: number;
  hairBrightness: number;
  scanlines: boolean;
  showFrame: boolean;
  backdropMode: 'arena' | 'shield' | 'transparent';
  createdAt: number;
}

export interface TacticalLoadout {
  agentId: string | null;
  advisorId: string;
  backgroundId: string;
  slots: [string, string, string, string];
  missionTitle: string;
  briefingLine: string;
}

export type AppView = 'play' | 'vault' | 'creator' | 'loadout' | 'archive';

export type DamageType =
  | 'Melee'
  | 'Ranged'
  | 'Energy'
  | 'Psychic'
  | 'Magic'
  | 'Unarmed'
  | 'Support';

export type AbilityTarget = 'enemy' | 'all_enemies' | 'ally' | 'all_allies' | 'self';

export type StatusEffectKey =
  | 'focused'
  | 'enraged'
  | 'follow_up'
  | 'combat_reflexes'
  | 'tactical_maneuvers'
  | 'lock_on'
  | 'dizzy'
  | 'bleeding'
  | 'internal_bleeding'
  | 'burning'
  | 'chilled'
  | 'stunned'
  | 'shielded'
  | 'strengthened'
  | 'exposed'
  | 'webbed'
  | 'weakened'
  | 'regenerating'
  | 'unibeam_focus'
  | 'soul_charge'
  | 'great_power'
  | 'shield_guard'
  | 'sin'
  | 'soulfire'
  | 'spirit_of_vengeance';

export type StatusCategory = 'buff' | 'debuff' | 'heroic';

export interface StatusInstance {
  key: StatusEffectKey;
  label: string;
  turns: number;
  isDebuff: boolean;
  category: StatusCategory;
  stacks?: number;
  value?: number;
}

export interface AppliedEffect {
  key: StatusEffectKey;
  chance: number;
  turns: number;
  target: 'target' | 'self' | 'all_allies' | 'all_enemies';
  value?: number;
}

/** Authentic MAA 6 Core Stats (no fake generic RPG speed/crit stats) */
export interface CoreStats {
  health: number;
  stamina: number;
  attack: number;
  defense: number;
  accuracy: number;
  evasion: number;
}

export type IsoType = 'Vital' | 'Energized' | 'Fierce' | 'Stalwart' | 'Focused' | 'Agile';

export interface IsoShard {
  id: string;
  name: string;
  isoType: IsoType;
  tier: 1 | 2 | 3;
  stat: keyof CoreStats;
  bonus: number;
  costSilver: number;
  colorHex: string;
  iconUrl?: string;
}

export interface CombatAbility {
  id: string;
  name: string;
  description: string;
  iconFile: string;
  damageType: DamageType;
  target: AbilityTarget;
  /** Base ability damage multiplier applied against Attack stat */
  power: number;
  staminaCost: number;
  cooldown: number;
  hits?: number;
  isQuickAction?: boolean;
  deadlyCrits?: boolean;
  paragonExploiter?: boolean; // bonus damage per debuff on target
  trueStrike?: boolean; // cannot miss / ignores evasion
  ignoreDefense?: boolean;
  boonBuster?: boolean; // strips buffs
  comboSetup?: boolean;
  shiftToCounterClass?: boolean; // Mockingbird Critical Intel
  absorbClass?: boolean; // Rogue Absorb Power
  grantsSoulCharge?: number;
  consumesSoulCharges?: boolean;
  healRatio?: number;
  staminaRestoreRatio?: number;
  staminaDrainRatio?: number;
  effects?: AppliedEffect[];
}

export interface GearItem {
  id: string;
  name: string;
  slot: 'Melee' | 'Ranged' | 'Gadget' | 'Support';
  costSilver: number;
  rarity: 'Common' | 'Uncommon' | 'Rare' | 'Spec Ops';
  ability: CombatAbility;
}

export interface HeroDefinition {
  id: string;
  name: string;
  subtitle: string;
  heroClass: AgentClass;
  portraitFile: string;
  faction: string;
  cpCost: number;
  starter: boolean;
  baseStats: CoreStats;
  passiveName: string;
  passiveDesc: string;
  abilities: [CombatAbility, CombatAbility, CombatAbility, CombatAbility];
}

export interface EnemyDefinition {
  id: string;
  name: string;
  faction: 'Hydra' | 'A.I.M.' | 'Jotun' | 'Asgard' | 'Maggia' | 'Raft' | 'Dark' | 'Danger';
  enemyClass: AgentClass;
  isBoss?: boolean;
  isMiniBoss?: boolean;
  portraitFile?: string;
  headIndex?: number;
  hairIndex?: number;
  accentHex: string;
  stats: CoreStats;
  abilities: CombatAbility[];
}

export interface MissionWave {
  id: string;
  label: string;
  threat: 'Low Threat' | 'Medium Threat' | 'High Threat' | 'Boss Encounter';
  advisorFile?: string;
  advisorName?: string;
  briefingLine?: string;
  enemies: EnemyDefinition[];
}

export interface MissionDefinition {
  id: string;
  code: string;
  chapter: 'Chapter 1: The Pulse' | 'Spec Ops & Bonus';
  title: string;
  location: string;
  summary: string;
  backgroundFile: string;
  advisorFile: string;
  advisorName: string;
  briefingLine: string;
  teamUpName: string;
  teamUpHeroId?: string;
  recommendedLevel: number;
  energyCost: number;
  scorePerStar: number;
  rewardSilver: number;
  rewardXp: number;
  rewardCp: number;
  dropGearId?: string;
  bossDropNames: string[];
  deployReqClass: AgentClass | 'Any';
  waves: MissionWave[];
}

export interface Combatant {
  uid: string;
  templateId: string;
  name: string;
  side: 'ally' | 'enemy';
  combatClass: AgentClass;
  baseClass: AgentClass;
  isAgent?: boolean;
  isBoss?: boolean;
  isMiniBoss?: boolean;
  level: number;
  maxHp: number;
  hp: number;
  maxStamina: number;
  stamina: number;
  attack: number;
  defense: number;
  accuracy: number;
  evasion: number;
  shield: number;
  portraitUrl?: string;
  headIndex?: number;
  hairIndex?: number;
  accentHex: string;
  abilities: CombatAbility[];
  cooldowns: Record<string, number>;
  statuses: StatusInstance[];
  usedQuickActionThisTurn: boolean;
  enrageStacks: number;
  extraTurns: number;
}

export interface FloatingPopup {
  id: string;
  targetUid: string;
  text: string;
  tone: 'damage' | 'crit' | 'heal' | 'buff' | 'debuff' | 'miss' | 'overkill' | 'info';
}

export interface ScoreBreakdownItem {
  label: string;
  points: number;
  detail?: string;
}

export interface BossRouletteOption {
  id: string;
  label: string;
  kind: 'silver' | 'cp' | 'iso' | 'gear';
  amount?: number;
  isoId?: string;
  gearId?: string;
  iconFile?: string;
}

export interface MissionProgress {
  bestScore: number;
  stars: number;
  clears: number;
}

export interface GameSaveState {
  version: number;
  level: number;
  xp: number;
  silver: number;
  gold: number;
  cp: number;
  energy: number;
  maxEnergy: number;
  ownedHeroIds: string[];
  heroLevels: Record<string, number>;
  selectedAllyIds: string[];
  ownedGearIds: string[];
  equippedGearIds: [string, string, string, string];
  ownedIsoIds: string[];
  equippedAgentIsoIds: Array<string | null>; // up to 6 slots
  activeDeployments: Record<string, string>; // missionId -> heroId deployed
  completedDeploys: Record<string, boolean>; // missionId -> bonus claimed this run
  missionProgress: Record<string, MissionProgress>;
  soundMuted: boolean;
  battlesWon: number;
  battlesLost: number;
}

