import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type AssetCategory =
  | 'ability_icons'
  | 'advisor_portraits'
  | 'backgrounds'
  | 'agent_heads'
  | 'agent_hair'
  | 'iso8_crystals'
  | 'gear_and_items'
  | 'misc_portraits_ui';

type ReleaseWaveKey =
  | 'wave_1_launch'
  | 'wave_2_early'
  | 'wave_3_mid'
  | 'wave_4_transition'
  | 'wave_5_s2'
  | 'wave_6_late'
  | 'special_named';

interface CategoryConfig {
  key: AssetCategory;
  label: string;
  shortLabel: string;
  folder: string;
}

interface AssetOverride {
  displayName: string;
  group: string;
  notes: string;
}

interface AssetItem {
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
  assetNumericId: number | null;
  prefix: string | null;
  revisionSuffix: string | null;
  waveKey: ReleaseWaveKey;
  waveOrder: number;
  waveLabel: string;
  group: string;
  notes: string;
  contentHash: string;
  duplicateOf: string | null;
  isIdentified: boolean;
  suggestedFilename?: string;
  wikiMeta?: {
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
    effects: Array<{
      name: string;
      scope: string;
      kind: 'buff' | 'debuff' | 'special' | 'passive' | 'heroic';
      turns: string;
      description: string;
    }>;
    mae?: number;
  };
}

interface ExcludedBinary {
  path: string;
  reason: string;
  sizeBytes: number;
}

interface DuplicateGroup {
  hash: string;
  canonicalId: string;
  canonicalName: string;
  duplicates: Array<{
    id: string;
    name: string;
    relativePath: string;
  }>;
}

const SORTED_ROOT = path.resolve(__dirname, 'Sorted');
const DIST_ROOT = path.resolve(__dirname, 'dist');
const DATA_ROOT = path.resolve(__dirname, 'data');

interface VerifiedCatalogEntry {
  displayName: string;
  group: string;
  entityType?: string;
  owner?: string;
  abilityName?: string;
  mae?: number;
  wikiFile?: string;
  notes: string;
}

interface RawHeroMoveset {
  name: string;
  heroClass: string;
  bio: string;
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

interface RawStatusEffect {
  name: string;
  kind: 'buff' | 'debuff' | 'special' | 'passive' | 'heroic';
  turns: string;
  description: string;
}

interface SpriteRegistryData {
  gameId: number;
  source: string;
  count: number;
  sheets: Array<{
    id: number;
    name: string;
    url: string;
    extracted: boolean;
    localPath: string | null;
  }>;
}

function readJsonSafe<T>(filename: string, fallback: T): T {
  try {
    const p = path.join(DATA_ROOT, filename);
    if (!fs.existsSync(p)) return fallback;
    return JSON.parse(fs.readFileSync(p, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

const VERIFIED_CATALOG = readJsonSafe<Record<string, VerifiedCatalogEntry>>('verifiedCatalog.json', {});
const HERO_MOVESETS = readJsonSafe<Record<string, RawHeroMoveset>>('heroMovesets.json', {});
const HERO_BIOS = readJsonSafe<Record<string, unknown>>('heroBios.json', {});
const STATUS_EFFECTS = readJsonSafe<Record<string, RawStatusEffect>>('statusEffects.json', {});
const SPRITE_REGISTRY = readJsonSafe<SpriteRegistryData>('spriteRegistry.json', {
  gameId: 2362,
  source: 'https://spritedatabase.net/game/2362',
  count: 0,
  sheets: [],
});

const HERO_MOVESETS_LOWER = new Map<string, RawHeroMoveset>(
  Object.entries(HERO_MOVESETS).map(([k, v]) => [k.toLowerCase(), v]),
);

function resolveWikiAbilityMeta(entry?: VerifiedCatalogEntry) {
  if (!entry?.owner || !entry?.abilityName) return undefined;
  const hero = HERO_MOVESETS[entry.owner] ?? HERO_MOVESETS_LOWER.get(entry.owner.toLowerCase());
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const ab = hero?.abilities.find((a) => norm(a.name) === norm(entry.abilityName ?? ''));
  if (!hero) return undefined;
  const passives = hero.passives.map((pName) => {
    const eff = STATUS_EFFECTS[pName];
    return {
      name: pName,
      kind: eff?.kind ?? 'passive',
      description: eff?.description ?? '',
    };
  });
  const effects = (ab?.effects ?? []).map((e) => {
    const eff = STATUS_EFFECTS[e.name];
    return {
      name: e.name,
      scope: e.scope,
      kind: eff?.kind ?? 'special',
      turns: eff?.turns ?? '',
      description: eff?.description ?? '',
    };
  });
  return {
    owner: hero.name,
    heroClass: hero.heroClass,
    abilityName: ab?.name ?? entry.abilityName,
    unlockLevel: ab?.unlockLevel ?? 1,
    stamina: ab?.stamina ?? '',
    target: ab?.target ?? '',
    cooldown: ab?.cooldown ?? '',
    hits: ab?.hits ?? '1',
    hitCrit: ab?.hitCrit ?? '',
    types: ab?.types ?? [],
    passives,
    effects,
    mae: entry.mae,
  };
}

const CATEGORY_CONFIGS: CategoryConfig[] = [
  {
    key: 'ability_icons',
    label: 'Ability & Action Icons',
    shortLabel: 'Abilities',
    folder: 'Ability_Icons',
  },
  {
    key: 'advisor_portraits',
    label: 'Advisor Portraits',
    shortLabel: 'Advisors',
    folder: 'Advisor_Portraits',
  },
  {
    key: 'backgrounds',
    label: 'Tactical Backgrounds',
    shortLabel: 'Arenas',
    folder: 'Backgrounds',
  },
  {
    key: 'agent_heads',
    label: 'Agent Creator Heads',
    shortLabel: 'Heads',
    folder: 'Agent_Creator/Heads',
  },
  {
    key: 'agent_hair',
    label: 'Agent Creator Hair',
    shortLabel: 'Hair',
    folder: 'Agent_Creator/Hair',
  },
  {
    key: 'iso8_crystals',
    label: 'Iso-8 Shards & Crystals (Reclassified)',
    shortLabel: 'Iso-8',
    folder: '',
  },
  {
    key: 'gear_and_items',
    label: 'Gear, Weapons & Vehicles (Reclassified)',
    shortLabel: 'Items',
    folder: '',
  },
  {
    key: 'misc_portraits_ui',
    label: 'Portraits, Atlases & UI (Reclassified)',
    shortLabel: 'Misc/UI',
    folder: '',
  },
];

// Visually audited mis-sorted files inside Sorted/Agent_Creator/Heads and Hair.
// Files stay untouched on disk; they are routed to accurate virtual categories in the Vault
// and excluded from the Agent Creator Head/Hair pickers.
const RECLASSIFIED_ASSETS: Record<
  string,
  { category: AssetCategory; displayName: string; group: string; notes: string }
> = {
  // --- Mis-sorted from Agent_Creator/Heads (68 of 100 files are NOT heads!) ---
  '26t0011.png': { category: 'gear_and_items', displayName: 'Medkit', group: 'Consumable / Healing', notes: 'Mis-sorted into Agent_Creator/Heads; visually confirmed red first-aid kit.' },
  '58s0008.png': { category: 'gear_and_items', displayName: 'Ancient Scroll', group: 'Quest / Collectible', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '58t0008.png': { category: 'iso8_crystals', displayName: 'Unstable Iso-8 Shard', group: 'Iso-8 Crystal', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '5hl0008.png': { category: 'misc_portraits_ui', displayName: 'Daredevil Portrait', group: 'Hero Portrait', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '5j50008.png': { category: 'gear_and_items', displayName: 'Jack-o-Lantern', group: 'Seasonal Collectible', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '5r50008.png': { category: 'misc_portraits_ui', displayName: 'Infernal Demon Portrait', group: 'Villain Portrait', notes: 'Mis-sorted into Agent_Creator/Heads (duplicate pair with 5rm0008).' },
  '5rm0008.png': { category: 'misc_portraits_ui', displayName: 'Infernal Demon Portrait', group: 'Villain Portrait', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '6oz0006.png': { category: 'misc_portraits_ui', displayName: 'Daredevil Portrait (Alt)', group: 'Hero Portrait', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '8kh0006.png': { category: 'iso8_crystals', displayName: 'Orange Iso-8 Crystal', group: 'Iso-8 Crystal', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '8ki0006.png': { category: 'iso8_crystals', displayName: 'Pink Iso-8 Crystal', group: 'Iso-8 Crystal', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '8kj0006.png': { category: 'iso8_crystals', displayName: 'Crimson Iso-8 Crystal', group: 'Iso-8 Crystal', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '8ky0006.png': { category: 'iso8_crystals', displayName: 'Amethyst Iso-8 Crystal', group: 'Iso-8 Crystal', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '8l40006.png': { category: 'iso8_crystals', displayName: 'Ruby Iso-8 Crystal', group: 'Iso-8 Crystal', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '8lf0006.png': { category: 'iso8_crystals', displayName: 'Amber Iso-8 Crystal', group: 'Iso-8 Crystal', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '8lh0006.png': { category: 'iso8_crystals', displayName: 'Gold Iso-8 Crystal', group: 'Iso-8 Crystal', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '8lo0006.png': { category: 'iso8_crystals', displayName: 'Magenta Iso-8 Crystal', group: 'Iso-8 Crystal', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '8lu0006.png': { category: 'iso8_crystals', displayName: 'Solar Iso-8 Crystal', group: 'Iso-8 Crystal', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '8na0006.png': { category: 'iso8_crystals', displayName: 'Blazing Iso-8 Crystal', group: 'Iso-8 Crystal', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '8nd0006.png': { category: 'iso8_crystals', displayName: 'Obsidian Iso-8 Crystal', group: 'Iso-8 Crystal', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '93m0006.png': { category: 'gear_and_items', displayName: 'Mechanical Collar / Tech Rig', group: 'Gadget / Gear', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '9el0006.png': { category: 'misc_portraits_ui', displayName: 'Cyborg Doll Head', group: 'Enemy / Misc Item', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '9is0006.png': { category: 'iso8_crystals', displayName: 'Amber Shard Bar', group: 'Iso-8 Crystal', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '9ni0006.png': { category: 'gear_and_items', displayName: 'Symbiote Comic / Tome', group: 'Collectible', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '9r10006.png': { category: 'misc_portraits_ui', displayName: 'Armored Combatant Portrait', group: 'Character Portrait', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '9ug0006.png': { category: 'iso8_crystals', displayName: 'Augmented Iso-8 (+)', group: 'Augmented Iso-8', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '9uo0006.png': { category: 'iso8_crystals', displayName: 'Augmented Iso-8 (Burst)', group: 'Augmented Iso-8', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '9ut0006.png': { category: 'iso8_crystals', displayName: 'Augmented Iso-8 (Crit)', group: 'Augmented Iso-8', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '9ux0006.png': { category: 'iso8_crystals', displayName: 'Augmented Iso-8 (Attack)', group: 'Augmented Iso-8', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '9vm0006.png': { category: 'iso8_crystals', displayName: 'Augmented Iso-8 (Accuracy)', group: 'Augmented Iso-8', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '9wc0006.png': { category: 'iso8_crystals', displayName: 'Augmented Iso-8 (Glyph)', group: 'Augmented Iso-8', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '9wj0006.png': { category: 'iso8_crystals', displayName: 'Augmented Iso-8 (Impact)', group: 'Augmented Iso-8', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '9wz0006.png': { category: 'iso8_crystals', displayName: 'Augmented Iso-8 (Brawl)', group: 'Augmented Iso-8', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '9xe0006.png': { category: 'iso8_crystals', displayName: 'Empowered Iso-8 (Target)', group: 'Empowered Iso-8', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '9yk0006.png': { category: 'iso8_crystals', displayName: 'Empowered Iso-8 (Body)', group: 'Empowered Iso-8', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '9yw0006.png': { category: 'iso8_crystals', displayName: 'Empowered Iso-8 (Blast)', group: 'Empowered Iso-8', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '9zh0006.png': { category: 'iso8_crystals', displayName: 'Empowered Iso-8 (Bleed)', group: 'Empowered Iso-8', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '9zi0006.png': { category: 'iso8_crystals', displayName: 'Empowered Iso-8 (Blade)', group: 'Empowered Iso-8', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '9zj0006.png': { category: 'iso8_crystals', displayName: 'Empowered Iso-8 (Dizzy)', group: 'Empowered Iso-8', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  '9zz0006.png': { category: 'iso8_crystals', displayName: 'Empowered Iso-8 (Flame)', group: 'Empowered Iso-8', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'a0d0006.png': { category: 'iso8_crystals', displayName: 'Empowered Iso-8 (Skull)', group: 'Empowered Iso-8', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'a0h0006.png': { category: 'iso8_crystals', displayName: 'Empowered Iso-8 (Skull Alt)', group: 'Empowered Iso-8', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'a110006.png': { category: 'iso8_crystals', displayName: 'Empowered Iso-8 (Red Skull)', group: 'Empowered Iso-8', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'a4z0006.png': { category: 'gear_and_items', displayName: 'Glazed Ham', group: 'Consumable / Food', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'afs0005.png': { category: 'gear_and_items', displayName: 'Field Radio / Transceiver', group: 'Gadget / Gear', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'ake0005.png': { category: 'misc_portraits_ui', displayName: 'Crimson Armored Portrait', group: 'Character Portrait', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'axm0003.png': { category: 'misc_portraits_ui', displayName: 'Red Target Reticle', group: 'UI Icon', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'axn0003.png': { category: 'misc_portraits_ui', displayName: 'Gold Target Reticle', group: 'UI Icon', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'b8k0003.png': { category: 'misc_portraits_ui', displayName: 'Masked Redhead Hero Portrait', group: 'Hero Portrait', notes: 'Mis-sorted into Agent_Creator/Heads (matches ezp0001).' },
  'bjw0002.png': { category: 'iso8_crystals', displayName: 'Empowered Iso-8 (Strike)', group: 'Empowered Iso-8', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'boc0002.png': { category: 'gear_and_items', displayName: 'Turkey Leg', group: 'Consumable / Food', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'bos0002.png': { category: 'gear_and_items', displayName: 'Scroll', group: 'Quest / Collectible', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'btn0002.png': { category: 'misc_portraits_ui', displayName: 'Crimson Armored Portrait (Alt)', group: 'Character Portrait', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'c510002.png': { category: 'gear_and_items', displayName: 'Serpent Bracelet', group: 'Gear / Accessory', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'cd60002.png': { category: 'gear_and_items', displayName: 'Flaming Ring', group: 'Gear / Accessory', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'ce70002.png': { category: 'gear_and_items', displayName: 'Hellfire Boot', group: 'Gear / Armor', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'ckx0002.png': { category: 'iso8_crystals', displayName: 'Refined Red Iso-8 Crystal', group: 'Iso-8 Crystal', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'cv00002.png': { category: 'gear_and_items', displayName: 'Cyber-Spider Emblem', group: 'Gadget / Gear', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'd9x0002.png': { category: 'gear_and_items', displayName: 'Crimson Core', group: 'Gear / Artifact', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'du70002.png': { category: 'gear_and_items', displayName: 'Empanada / Pastry', group: 'Consumable / Food', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'dyd0002.png': { category: 'gear_and_items', displayName: 'Armored Red Gauntlet', group: 'Gear / Weapon', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'ed90001.png': { category: 'gear_and_items', displayName: 'Tech Canister', group: 'Gadget / Gear', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'em40001.png': { category: 'misc_portraits_ui', displayName: 'Molten Demon Portrait', group: 'Villain Portrait', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'eme0001.png': { category: 'misc_portraits_ui', displayName: 'Molten Demon Portrait (Alt)', group: 'Villain Portrait', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'eu20001.png': { category: 'gear_and_items', displayName: 'Mechanical Puzzle Box', group: 'Collectible', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'ezn0001.png': { category: 'misc_portraits_ui', displayName: 'Daredevil Portrait (S2)', group: 'Hero Portrait', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'ezp0001.png': { category: 'misc_portraits_ui', displayName: 'Masked Redhead Hero Portrait (S2)', group: 'Hero Portrait', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'xq0012.png': { category: 'misc_portraits_ui', displayName: 'Gold Rating Star', group: 'UI Icon', notes: 'Mis-sorted into Agent_Creator/Heads.' },
  'z0011.png': { category: 'misc_portraits_ui', displayName: 'Agent Heads Sprite Atlas', group: 'Sprite Atlas Sheet', notes: 'Composite sprite sheet mis-sorted into Agent_Creator/Heads.' },

  // --- Mis-sorted from Agent_Creator/Hair (61 files are jets, guns, items, atlases, fragments!) ---
  '12u0011.png': { category: 'gear_and_items', displayName: 'S.H.I.E.L.D. Jet / Quinjet', group: 'Vehicle / Jet', notes: 'Mis-sorted into Agent_Creator/Hair — was causing jets to render as enemy hair!' },
  '13d0011.png': { category: 'gear_and_items', displayName: 'Crimson Tactical Pistol', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '1470012.png': { category: 'gear_and_items', displayName: 'Bulletproof Armor Plate', group: 'Gadget / Gear', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '14u0011.png': { category: 'gear_and_items', displayName: 'Blue Inhaler / Injector Gadget', group: 'Consumable / Gadget', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '21d0011.png': { category: 'gear_and_items', displayName: 'Fragmentation Grenades', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '31l0011.png': { category: 'gear_and_items', displayName: 'Silver Sonic/Spray Gadget', group: 'Gadget / Gear', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '35y0015.png': { category: 'gear_and_items', displayName: 'Open First Aid Kit', group: 'Consumable / Healing', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '38r0012.png': { category: 'gear_and_items', displayName: 'Laser Emitter', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '42s0010.png': { category: 'gear_and_items', displayName: 'Crossed Daggers', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '48a0003.png': { category: 'misc_portraits_ui', displayName: 'Facial Hair Fragment (Dark)', group: 'Rig Fragment', notes: 'Tiny stray rig fragment in Agent_Creator/Hair.' },
  '48d0009.png': { category: 'misc_portraits_ui', displayName: 'Agent Hair Sprite Atlas', group: 'Sprite Atlas Sheet', notes: 'Composite sprite sheet mis-sorted into Agent_Creator/Hair.' },
  '48e0003.png': { category: 'misc_portraits_ui', displayName: 'Empty / Blank Rig Fragment', group: 'Rig Fragment', notes: 'Empty sprite fragment in Agent_Creator/Hair.' },
  '48g0004.png': { category: 'misc_portraits_ui', displayName: 'Facial Hair Fragment (Mustache)', group: 'Rig Fragment', notes: 'Tiny stray rig fragment in Agent_Creator/Hair.' },
  '48h0004.png': { category: 'misc_portraits_ui', displayName: 'Facial Hair Fragment (Mustache Alt)', group: 'Rig Fragment', notes: 'Tiny stray rig fragment in Agent_Creator/Hair.' },
  '4pc0009.png': { category: 'misc_portraits_ui', displayName: 'Mystery Question Mark', group: 'UI Icon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '4tj0009.png': { category: 'misc_portraits_ui', displayName: 'Crimson Spider Emblem', group: 'UI Icon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '50d0009.png': { category: 'gear_and_items', displayName: 'Beetle Emblem / Relic', group: 'Collectible', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '5ng0008.png': { category: 'gear_and_items', displayName: 'Fiery Blade / Baton', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '5vd0007.png': { category: 'gear_and_items', displayName: 'Red/White Starfighter', group: 'Vehicle / Jet', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '5xf0007.png': { category: 'gear_and_items', displayName: 'Crimson Tech Pistol', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '5yy0007.png': { category: 'gear_and_items', displayName: 'Red Gift Box', group: 'Seasonal Collectible', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '6de0007.png': { category: 'misc_portraits_ui', displayName: 'Blue Chevron UI Icon', group: 'UI Icon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '6kk0006.png': { category: 'gear_and_items', displayName: 'Snub Revolver', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '6l00006.png': { category: 'gear_and_items', displayName: 'Double-Barrel Shotgun', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '6mc0006.png': { category: 'gear_and_items', displayName: 'Skull Emblem T-Shirt', group: 'Gear / Apparel', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '6rt0006.png': { category: 'gear_and_items', displayName: 'Plasma Torch / Laser', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '6y70006.png': { category: 'gear_and_items', displayName: 'Gamma Blaster', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '7540006.png': { category: 'gear_and_items', displayName: 'Steampunk Top Hat', group: 'Gear / Apparel', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '76g0006.png': { category: 'gear_and_items', displayName: 'Thermal Combat Knife', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '7720006.png': { category: 'gear_and_items', displayName: 'Ram Horn Relic', group: 'Collectible', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '7a0012.png': { category: 'gear_and_items', displayName: 'Black Fighter Jet', group: 'Vehicle / Jet', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '7s0011.png': { category: 'gear_and_items', displayName: 'Crossed Tactical Batons', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '8tz0006.png': { category: 'gear_and_items', displayName: 'Spectral Ghost', group: 'Seasonal Collectible', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '9440006.png': { category: 'gear_and_items', displayName: 'Bladed War Fan', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '9fs0006.png': { category: 'gear_and_items', displayName: 'Silver Revolver', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '9jx0006.png': { category: 'gear_and_items', displayName: 'Arc Energy Canister', group: 'Gadget / Gear', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  '9p50006.png': { category: 'gear_and_items', displayName: 'Clawed Armored Boot', group: 'Gear / Armor', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'a1q0007.png': { category: 'gear_and_items', displayName: 'Amber Revolver', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'afz0005.png': { category: 'gear_and_items', displayName: 'Fox Tail Charm', group: 'Collectible', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'ag00005.png': { category: 'gear_and_items', displayName: 'Red Sai / Baton', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'aod0004.png': { category: 'gear_and_items', displayName: 'Gold Tech Blaster', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'axc0003.png': { category: 'gear_and_items', displayName: 'Arcane Circlet', group: 'Gear / Accessory', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'b9d0001.png': { category: 'misc_portraits_ui', displayName: 'Empty / Blank Rig Fragment', group: 'Rig Fragment', notes: 'Empty sprite fragment in Agent_Creator/Hair.' },
  'b9e0001.png': { category: 'misc_portraits_ui', displayName: 'Facial Hair Fragment (S2)', group: 'Rig Fragment', notes: 'Tiny stray rig fragment in Agent_Creator/Hair.' },
  'b9f0002.png': { category: 'misc_portraits_ui', displayName: 'Facial Hair Fragment (Mustache S2)', group: 'Rig Fragment', notes: 'Tiny stray rig fragment in Agent_Creator/Hair.' },
  'b9h0002.png': { category: 'misc_portraits_ui', displayName: 'Facial Hair Fragment (Stubble)', group: 'Rig Fragment', notes: 'Tiny stray rig fragment in Agent_Creator/Hair.' },
  'boi0002.png': { category: 'gear_and_items', displayName: 'Ram Skull Relic', group: 'Collectible', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'bu10002.png': { category: 'gear_and_items', displayName: 'Stealth Fighter Jet', group: 'Vehicle / Jet', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'c2g0002.png': { category: 'gear_and_items', displayName: 'Green Tactical Glove', group: 'Gear / Armor', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'c80011.png': { category: 'gear_and_items', displayName: 'Green Serum Vial', group: 'Consumable / Buff', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'cog0002.png': { category: 'gear_and_items', displayName: 'Blue Ray Gun', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'cx40002.png': { category: 'gear_and_items', displayName: 'Golden Blaster', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'end0001.png': { category: 'gear_and_items', displayName: 'Crimson Hood Cloak', group: 'Gear / Apparel', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'eqn0001.png': { category: 'gear_and_items', displayName: 'Silver Tech Rifle', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'eqt0001.png': { category: 'gear_and_items', displayName: 'Energy Sidearm', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'equ0001.png': { category: 'gear_and_items', displayName: 'Broad Sword', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'eqw0001.png': { category: 'gear_and_items', displayName: 'Steel Power Gauntlet', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'eqx0001.png': { category: 'gear_and_items', displayName: 'Tactical Rifle', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'eqz0001.png': { category: 'gear_and_items', displayName: 'Glowing Energy Claws', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'er20001.png': { category: 'gear_and_items', displayName: 'Heavy Pulse Rifle', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'er30001.png': { category: 'gear_and_items', displayName: 'Crimson Pulse Rifle', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'f3m0001.png': { category: 'gear_and_items', displayName: 'Amethyst Tech Staff', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'f8z0001.png': { category: 'gear_and_items', displayName: 'Gamma Rifle', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'fad0001.png': { category: 'gear_and_items', displayName: 'Brass Shells / Knuckles', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'ff10001.png': { category: 'gear_and_items', displayName: 'Gold Mechanical Relic', group: 'Gadget / Gear', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'mp0011.png': { category: 'gear_and_items', displayName: 'Blue/Gold Fighter Jet', group: 'Vehicle / Jet', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'mr0012.png': { category: 'gear_and_items', displayName: 'Dark Broadsword', group: 'Weapon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'oj0012.png': { category: 'gear_and_items', displayName: 'Silver Energy Pad / Mine', group: 'Gadget / Gear', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'qv0011.png': { category: 'misc_portraits_ui', displayName: 'S.H.I.E.L.D. Blue Shield Emblem', group: 'UI Icon', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'tu0011.png': { category: 'gear_and_items', displayName: 'Yellow/White Quinjet', group: 'Vehicle / Jet', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'xt0013.png': { category: 'iso8_crystals', displayName: 'Frost Crystal Shard', group: 'Iso-8 Crystal', notes: 'Mis-sorted into Agent_Creator/Hair.' },
  'xv0011.png': { category: 'misc_portraits_ui', displayName: 'Gear & Weapons Sprite Atlas', group: 'Sprite Atlas Sheet', notes: 'Composite sprite sheet mis-sorted into Agent_Creator/Hair.' },
};

const WAVE_DEFS: Array<{
  key: ReleaseWaveKey;
  order: number;
  label: string;
  rangeHint: string;
}> = [
  {
    key: 'wave_1_launch',
    order: 1,
    label: 'Wave 1 · Launch / Early S1',
    rangeHint: 'Suffix _0011–_0015 (IDs 23–4,769)',
  },
  {
    key: 'wave_2_early',
    order: 2,
    label: 'Wave 2 · Early Updates',
    rangeHint: 'Suffix _0007–_0010 (IDs 5,284–8,400)',
  },
  {
    key: 'wave_3_mid',
    order: 3,
    label: 'Wave 3 · S1 Mid-Late & Spec Ops',
    rangeHint: 'Suffix _0006 (IDs 8,452–13,391)',
  },
  {
    key: 'wave_4_transition',
    order: 4,
    label: 'Wave 4 · Covert Tasks & Transition',
    rangeHint: 'Suffix _0003–_0005 (IDs 13,528–18,098)',
  },
  {
    key: 'wave_5_s2',
    order: 5,
    label: 'Wave 5 · Season 2 Expansion',
    rangeHint: 'Suffix _0002 (IDs 14,590–19,680)',
  },
  {
    key: 'wave_6_late',
    order: 6,
    label: 'Wave 6 · Late / Final Additions',
    rangeHint: 'Suffix _0001 (IDs 18,115–20,086)',
  },
  {
    key: 'special_named',
    order: 7,
    label: 'Named / Special Overrides',
    rangeHint: 'Redux HD, One-Shots & Named Files',
  },
];

const ASSET_OVERRIDES: Record<string, AssetOverride> = {
  // === Advisor Portraits (all 25 visually verified) ===
  '12y0012.jpg': {
    displayName: 'Nick Fury',
    group: 'S.H.I.E.L.D.',
    notes: 'Director of S.H.I.E.L.D. Early launch revision (identical to 7zk0006.jpg).',
  },
  '7zk0006.jpg': {
    displayName: 'Nick Fury',
    group: 'S.H.I.E.L.D.',
    notes: 'Director of S.H.I.E.L.D. Core HQ batch (7zk–7zs); duplicate of 12y0012.jpg.',
  },
  '7zl0006.jpg': {
    displayName: 'Iron Man (Tony Stark)',
    group: 'Avengers',
    notes: 'Core HQ briefing batch (7zk–7zs).',
  },
  '7zm0006.jpg': {
    displayName: 'Maria Hill',
    group: 'S.H.I.E.L.D.',
    notes: 'Deputy Director of S.H.I.E.L.D. Core HQ batch (7zk–7zs).',
  },
  '7zn0006.jpg': {
    displayName: 'Agent Phil Coulson',
    group: 'S.H.I.E.L.D.',
    notes: 'S.H.I.E.L.D. Tactical Advisor. Core HQ batch (7zk–7zs).',
  },
  '7zs0006.jpg': {
    displayName: 'Professor X (Charles Xavier)',
    group: 'X-Men',
    notes: 'Mutant faction briefing portrait. Core HQ batch (7zk–7zs).',
  },
  '88t0006.jpg': {
    displayName: 'Monkey Joe (Angel)',
    group: 'Avengers',
    notes: 'Squirrel Girl companion cameo dialogue icon.',
  },
  '8gq0006.jpg': {
    displayName: 'Beast (Hank McCoy)',
    group: 'X-Men',
    notes: 'Spec Ops 5: The Wild Hunt era briefing portrait.',
  },
  '9qn0006.jpg': {
    displayName: 'Medusa',
    group: 'Inhumans',
    notes: 'Inhuman Royal Family dialogue portrait (red hair & curved brow locks).',
  },
  '9tf0006.jpg': {
    displayName: 'Hank Pym (Ant-Man)',
    group: 'Avengers',
    notes: 'Spec Ops 7: Ghost in the Machine reward hero dialogue portrait.',
  },
  '9tf0006.jpeg': {
    displayName: 'Hank Pym (Ant-Man)',
    group: 'Avengers',
    notes: 'Duplicate .jpeg copy of 9tf0006.jpg.',
  },
  'a3l0006.jpg': {
    displayName: 'Deadpool',
    group: 'X-Men / Mercs',
    notes: 'Spec Ops 6: Cry Havok era thumbs-up dialogue portrait.',
  },
  'a570006.jpg': {
    displayName: 'Volstagg',
    group: 'Asgard',
    notes: 'Warriors Three; Covert Task: Life of the Party.',
  },
  'anc0004.png': {
    displayName: 'Shanna the She-Devil',
    group: 'Savage Land',
    notes: 'Covert Task: Call of the Wild (June 2014).',
  },
  'bpw0002.png': {
    displayName: 'Spider-Man',
    group: 'Street-Level',
    notes: 'Inverted web-slinging comms portrait (Season 2 wave).',
  },
  'c1l0002.png': {
    displayName: 'Magik (Phoenix Five)',
    group: 'X-Men',
    notes: 'Illyana Rasputin in Phoenix Five collar/armor.',
  },
  'c2j0002.png': {
    displayName: 'Rogue',
    group: 'X-Men',
    notes: 'Classic green headband & yellow suit X-Men portrait.',
  },
  'c8i0002.png': {
    displayName: 'Loki',
    group: 'Asgard / Villain',
    notes: 'God of Mischief dialogue portrait.',
  },
  'dws0002.png': {
    displayName: 'Daredevil (Matt Murdock)',
    group: 'Street-Level',
    notes: "Hell's Kitchen Season 2 dialogue portrait.",
  },
  'ent0001.png': {
    displayName: 'Howard the Duck',
    group: 'Cosmic',
    notes: 'Late Season 2 cosmic/comedy comms portrait.',
  },
  'ez20001.png': {
    displayName: 'Avengers Initiative Emblem',
    group: 'Avengers',
    notes: 'Generic command broadcast emblem.',
  },
  'BenUrichAdvisor.jpg': {
    displayName: 'Ben Urich',
    group: 'Investigation',
    notes: 'Non-combative Daily Bugle investigative reporter.',
  },
  'CAWWIIAdvisor.jpg': {
    displayName: 'Captain America (WWII)',
    group: 'Avengers',
    notes: 'WWII / Invaders helmeted command advisor.',
  },
  'MockingbirdAdvisor.jpg': {
    displayName: 'Mockingbird (Bobbi Morse)',
    group: 'S.H.I.E.L.D.',
    notes: 'Spec Ops 1 hero & S.H.I.E.L.D. field advisor.',
  },
  'MrFAdvisor.jpg': {
    displayName: 'Mister Fantastic (Reed Richards)',
    group: 'Fantastic Four',
    notes: 'Science & Iso-8 research advisor.',
  },

  // === Named Ability & One-Shots Gear Icons ===
  'Amulet of Ashake Action Icon.png': {
    displayName: 'Amulet of Ashake',
    group: 'One-Shots Gear · Ranged',
    notes: 'Ranged Magic/Electric gear from One-Shots rewards (MAA Wiki).',
  },
  'Battle Staves Action Icon.png': {
    displayName: 'Battle Staves',
    group: 'Agent Gear · Melee',
    notes: 'Researchable agent melee weapon associated with Mockingbird.',
  },
  'Defensive Web Shooter Action Icon.png': {
    displayName: 'Defensive Web Shooter',
    group: 'One-Shots Gear · Ranged',
    notes: 'Spider-Man themed ranged counter/protect gear.',
  },
  'First Shield Action Icon.png': {
    displayName: 'First Shield',
    group: 'One-Shots Gear · Gadget',
    notes: 'Protective shield gear from early One-Shot missions.',
  },
  'Intel Goggles Action Icon.png': {
    displayName: 'Intel Goggles',
    group: 'Agent Gear · Gadget',
    notes: 'Tactical recon utility goggles icon.',
  },
  'Neurowipe Action Icon.png': {
    displayName: 'Neurowipe',
    group: 'One-Shots Gear · Gadget',
    notes: 'Storyline & One-Shot utility debuff gear.',
  },
  'Vibra-Claw Action Icon.png': {
    displayName: 'Vibra-Claw',
    group: 'One-Shots Gear · Melee',
    notes: 'Tactical melee weapon favored in PvAI meta loadouts.',
  },
  // === Wiki Pixel-Verified Hero & Ability Icons (MAE <= 5.4) ===
  // Mockingbird (0009 Spec Ops 1)
  '4m10009.png': {
    displayName: 'Mockingbird — Twin Strike',
    group: 'Mockingbird (Spec Ops 1)',
    notes: 'Wiki-verified exact match (MAE 3.1): Mockingbird Twin Strike.',
  },
  '4m00009.png': {
    displayName: 'Mockingbird — Pole Vault',
    group: 'Mockingbird (Spec Ops 1)',
    notes: 'Wiki-verified exact match (MAE 2.9): Mockingbird Pole Vault.',
  },
  '4m50009.png': {
    displayName: 'Mockingbird — Critical Intel',
    group: 'Mockingbird (Spec Ops 1)',
    notes: 'Wiki-verified exact match (MAE 3.3): Mockingbird Critical Intel.',
  },
  '4lz0009.png': {
    displayName: 'Mockingbird — Mocking Blow',
    group: 'Mockingbird (Spec Ops 1)',
    notes: 'Wiki-verified exact match (MAE 2.3): Mockingbird Mocking Blow.',
  },
  // Rogue (0009)
  '55d0009.png': {
    displayName: 'Rogue — Brawl',
    group: 'Rogue',
    notes: 'Wiki-verified exact match (MAE 2.9): Rogue Brawl.',
  },
  '5530009.png': {
    displayName: 'Rogue — Absorb Power',
    group: 'Rogue',
    notes: 'Wiki-verified exact match (MAE 4.1): Rogue Absorb Power.',
  },
  '5580009.png': {
    displayName: 'Rogue — Drain Essence',
    group: 'Rogue',
    notes: 'Wiki-verified exact match (MAE 4.1): Rogue Drain Essence.',
  },
  '55b0009.png': {
    displayName: 'Rogue — Southern Comfort',
    group: 'Rogue',
    notes: 'Wiki-verified exact match (MAE 3.9): Rogue Southern Comfort.',
  },
  // Iron Man (0011 launch batch)
  '2dt0011.png': {
    displayName: 'Iron Man — Repulsor Ray',
    group: 'Iron Man',
    notes: 'Wiki-verified exact match (MAE 2.7): Iron Man Repulsor Ray.',
  },
  '2qd0011.png': {
    displayName: 'Iron Man — Unibeam',
    group: 'Iron Man',
    notes: 'Wiki-verified exact match (MAE 3.2): Iron Man Unibeam.',
  },
  '1zf0011.png': {
    displayName: 'Iron Man — Deflector Shield',
    group: 'Iron Man',
    notes: 'Wiki-verified exact match (MAE 3.1): Iron Man Deflector Shield.',
  },
  // War Machine (0011 launch batch — distinct from Iron Man!)
  '1uh0011.png': {
    displayName: 'War Machine — Blade Punch',
    group: 'War Machine',
    notes: 'Wiki-verified exact match (MAE 2.3): War Machine Blade Punch.',
  },
  '2my0011.png': {
    displayName: 'War Machine — Repulsor Ray',
    group: 'War Machine',
    notes: 'Wiki-verified exact match (MAE 2.1): War Machine Repulsor Ray (not Iron Man Missile Barrage).',
  },
  '2e50011.png': {
    displayName: 'War Machine — Minigun Barrage',
    group: 'War Machine',
    notes: 'Wiki-verified exact match (MAE 2.4): War Machine Minigun Barrage.',
  },
  '7d0011.png': {
    displayName: 'War Machine — Overcharge',
    group: 'War Machine',
    notes: 'Wiki-verified exact match (MAE 2.0): War Machine Overcharge.',
  },
  // Captain America (0011 launch batch)
  '620011.png': {
    displayName: 'Captain America — Shield Bash',
    group: 'Captain America',
    notes: 'Wiki-verified exact match (MAE 2.7): Captain America Shield Bash.',
  },
  '2yk0011.png': {
    displayName: 'Captain America — Leading Strike',
    group: 'Captain America',
    notes: 'Wiki-verified exact match (MAE 2.9): Captain America Leading Strike.',
  },
  'uz0011.png': {
    displayName: 'Captain America — Shield Throw',
    group: 'Captain America',
    notes: 'Wiki-verified exact match (MAE 3.7): Captain America Shield Throw.',
  },
  // Spider-Man
  '2o90011.png': {
    displayName: 'Spider-Man — Web Shot',
    group: 'Spider-Man',
    notes: 'Wiki-verified exact match (MAE 2.6): Spider-Man Web Shot.',
  },
  '3ic0014.png': {
    displayName: 'Spider-Man — Spider-Sense',
    group: 'Spider-Man',
    notes: 'Wiki-verified exact match (MAE 2.8): Spider-Man Spider-Sense.',
  },
  // Daredevil (0011 launch batch)
  '2ya0011.png': {
    displayName: 'Daredevil — Billy Club',
    group: 'Daredevil',
    notes: 'Wiki-verified exact match (MAE 3.2): Daredevil Billy Club.',
  },
  '1tc0011.png': {
    displayName: 'Daredevil — Radar Sense',
    group: 'Daredevil',
    notes: 'Wiki-verified exact match (MAE 3.4): Daredevil Radar Sense.',
  },
  '2ad0011.png': {
    displayName: 'Daredevil — Snap Kick',
    group: 'Daredevil',
    notes: 'Wiki-verified exact match (MAE 3.5): Daredevil Snap Kick.',
  },
  '1gj0011.png': {
    displayName: 'Daredevil — Manrikigusari',
    group: 'Daredevil',
    notes: 'Wiki-verified exact match (MAE 3.5): Daredevil Manrikigusari.',
  },
  // Mister Fantastic (0011 launch batch)
  '2r00011.png': {
    displayName: 'Mister Fantastic — Stretch Punch',
    group: 'Mister Fantastic',
    notes: 'Wiki-verified exact match (MAE 3.1): Mister Fantastic Stretch Punch.',
  },
  '27h0011.png': {
    displayName: 'Mister Fantastic — Multistrike',
    group: 'Mister Fantastic',
    notes: 'Wiki-verified exact match (MAE 3.0): Mister Fantastic Multistrike.',
  },
  '1u70011.png': {
    displayName: 'Mister Fantastic — Tumble',
    group: 'Mister Fantastic',
    notes: 'Wiki-verified exact match (MAE 3.7): Mister Fantastic Tumble.',
  },
  'wl0011.png': {
    displayName: 'Mister Fantastic — Bifurcator',
    group: 'Mister Fantastic',
    notes: 'Wiki-verified exact match (MAE 2.8): Mister Fantastic Bifurcator.',
  },
  // Black Cat
  '17h0011.png': { displayName: 'Black Cat — Unlucky Strike', group: 'Black Cat', notes: 'Wiki-verified exact match (MAE 3.5).' },
  '27b0011.png': { displayName: 'Black Cat — Stroke of Luck', group: 'Black Cat', notes: 'Wiki-verified exact match (MAE 2.2).' },
  '2gh0011.png': { displayName: 'Black Cat — Nerve Chop', group: 'Black Cat', notes: 'Wiki-verified exact match (MAE 2.6).' },
  '2rl0011.png': { displayName: 'Black Cat — Cat Scratch', group: 'Black Cat', notes: 'Wiki-verified exact match (MAE 2.9).' },
  // Black Panther (0009)
  '4sn0009.png': { displayName: 'Black Panther — Panther Stance', group: 'Black Panther', notes: 'Wiki-verified exact match (MAE 2.2).' },
  '4sp0009.png': { displayName: 'Black Panther — Anti-Metal Claws', group: 'Black Panther', notes: 'Wiki-verified exact match (MAE 4.0).' },
  '4sq0009.png': { displayName: 'Black Panther — Vibranium Daggers', group: 'Black Panther', notes: 'Wiki-verified exact match (MAE 3.5).' },
  // Black Widow
  '2md0011.png': { displayName: 'Black Widow — Flying Kick', group: 'Black Widow', notes: 'Wiki-verified exact match (MAE 2.4).' },
  '2vv0011.png': { displayName: 'Black Widow — Widowmaker', group: 'Black Widow', notes: 'Wiki-verified exact match (MAE 2.8).' },
  // Colossus
  '1ds0011.png': { displayName: 'Colossus — Colossal Smash', group: 'Colossus', notes: 'Wiki-verified exact match (MAE 3.6).' },
  '2lx0011.png': { displayName: 'Colossus — Decimate', group: 'Colossus', notes: 'Wiki-verified exact match (MAE 3.1).' },
  '2zh0011.png': { displayName: 'Colossus — Steel Curtain', group: 'Colossus', notes: 'Wiki-verified exact match (MAE 2.3).' },
  'x80011.png': { displayName: 'Colossus — Steel Fists', group: 'Colossus', notes: 'Wiki-verified exact match (MAE 2.5).' },
  // Cyclops
  '1cj0011.png': { displayName: 'Cyclops — Exploit Weakness', group: 'Cyclops', notes: 'Wiki-verified exact match (MAE 2.5).' },
  '2fr0011.png': { displayName: 'Cyclops — Mega Optic Blast', group: 'Cyclops', notes: 'Wiki-verified exact match (MAE 3.1).' },
  '3ko0011.png': { displayName: 'Cyclops — Evasive Maneuvers', group: 'Cyclops', notes: 'Wiki-verified exact match (MAE 2.5).' },
  // Dr. Strange
  '1gs0011.png': { displayName: 'Dr. Strange — Bolts of Balthakk', group: 'Dr. Strange', notes: 'Wiki-verified exact match (MAE 4.0).' },
  '26h0011.png': { displayName: 'Dr. Strange — Teresing Boost', group: 'Dr. Strange', notes: 'Wiki-verified exact match (MAE 4.4).' },
  '2zl0011.png': { displayName: 'Dr. Strange — Vapors of Valtorr', group: 'Dr. Strange', notes: 'Wiki-verified exact match (MAE 3.4).' },
  'yg0011.png': { displayName: 'Dr. Strange — Shield of the Seraphim', group: 'Dr. Strange', notes: 'Wiki-verified exact match (MAE 4.7).' },
  // Hawkeye
  '2dx0011.png': { displayName: 'Hawkeye — Pinpoint Target', group: 'Hawkeye', notes: 'Wiki-verified exact match (MAE 3.3).' },
  '2r30011.png': { displayName: 'Hawkeye — Sure Shot', group: 'Hawkeye', notes: 'Wiki-verified exact match (MAE 3.3).' },
  '2td0011.png': { displayName: 'Hawkeye — Trick Arrow', group: 'Hawkeye', notes: 'Wiki-verified exact match (MAE 4.2).' },
  '3lk0011.png': { displayName: 'Hawkeye — Arrow Volley', group: 'Hawkeye', notes: 'Wiki-verified exact match (MAE 4.7).' },
  // Hulk
  '14v0011.png': { displayName: 'Hulk — Hulk Smash', group: 'Hulk', notes: 'Wiki-verified exact match (MAE 1.9).' },
  '1h40011.png': { displayName: 'Hulk — Thunder Clap', group: 'Hulk', notes: 'Wiki-verified exact match (MAE 2.3).' },
  'y90011.png': { displayName: 'Hulk — Rage Punch', group: 'Hulk', notes: 'Wiki-verified exact match (MAE 3.5).' },
  // Human Torch
  '3ae0012.png': { displayName: 'Human Torch — Nova Blast', group: 'Human Torch', notes: 'Wiki-verified exact match (MAE 4.3).' },
  // Iceman (0006)
  '9mk0006.png': { displayName: 'Iceman — Chill Out', group: 'Iceman', notes: 'Wiki-verified exact match (MAE 2.3).' },
  '9mn0006.png': { displayName: 'Iceman — Ice Capades', group: 'Iceman', notes: 'Wiki-verified exact match (MAE 2.4).' },
  '9mo0006.png': { displayName: 'Iceman — Cold Feet', group: 'Iceman', notes: 'Wiki-verified exact match (MAE 3.6).' },
  '9mt0006.png': { displayName: 'Iceman — Breaking the Ice', group: 'Iceman', notes: 'Wiki-verified exact match (MAE 2.6).' },
  '9mu0006.png': { displayName: 'Iceman — Ninth Circle', group: 'Iceman', notes: 'Wiki-verified exact match (MAE 2.8).' },
  // Invisible Woman
  '3l80011.png': { displayName: 'Invisible Woman — Force Spheres', group: 'Invisible Woman', notes: 'Wiki-verified exact match (MAE 4.0).' },
  '5ax0009.png': { displayName: 'Invisible Woman — Force Cage', group: 'Invisible Woman', notes: 'Wiki-verified pixel-exact match (MAE 0.0).' },
  'to0011.png': { displayName: 'Invisible Woman — Force Volley', group: 'Invisible Woman', notes: 'Wiki-verified exact match (MAE 4.2).' },
  // Iron Fist
  '2ig0011.png': { displayName: "Iron Fist — K'un L'un Combo", group: 'Iron Fist', notes: 'Wiki-verified exact match (MAE 3.4).' },
  '2ww0011.png': { displayName: 'Iron Fist — Healing Chi', group: 'Iron Fist', notes: 'Wiki-verified exact match (MAE 2.7).' },
  '8c30006.png': { displayName: 'Iron Fist — Five Fingers of Death', group: 'Iron Fist', notes: 'Wiki-verified exact match (MAE 3.4).' },
  '8c40006.png': { displayName: 'Iron Fist — Praying Lotus', group: 'Iron Fist', notes: 'Wiki-verified exact match (MAE 2.5).' },
  'xm0011.png': { displayName: 'Iron Fist — The Iron Fist', group: 'Iron Fist', notes: 'Wiki-verified exact match (MAE 3.1).' },
  // Kitty Pryde
  '2qi0011.png': { displayName: 'Kitty Pryde — Shadow Kick', group: 'Kitty Pryde', notes: 'Wiki-verified exact match (MAE 3.4).' },
  '3e90011.png': { displayName: 'Kitty Pryde — Phased Attack', group: 'Kitty Pryde', notes: 'Wiki-verified exact match (MAE 2.9).' },
  'u50011.png': { displayName: 'Kitty Pryde — Sneak Attack', group: 'Kitty Pryde', notes: 'Wiki-verified exact match (MAE 2.6).' },
  // Luke Cage
  '1zh0011.png': { displayName: 'Luke Cage — Ground Pound', group: 'Luke Cage', notes: 'Wiki-verified exact match (MAE 2.5).' },
  '2l00011.png': { displayName: 'Luke Cage — Brawl / Fatal Fists', group: 'Luke Cage', notes: 'Wiki-verified exact match (MAE 2.5).' },
  '3ga0011.png': { displayName: 'Luke Cage — Bodyguard', group: 'Luke Cage', notes: 'Wiki-verified exact match (MAE 2.3).' },
  // Ms. Marvel
  '2aa0011.png': { displayName: 'Ms. Marvel — Brawl', group: 'Ms. Marvel', notes: 'Wiki-verified exact match (MAE 2.5).' },
  't70011.png': { displayName: 'Ms. Marvel — Photon Blast', group: 'Ms. Marvel', notes: 'Wiki-verified exact match (MAE 2.3).' },
  // Nightcrawler
  '19d0011.png': { displayName: 'Nightcrawler — Triple Threat', group: 'Nightcrawler', notes: 'Wiki-verified exact match (MAE 2.7).' },
  '2hd0011.png': { displayName: 'Nightcrawler — Shadow Dance', group: 'Nightcrawler', notes: 'Wiki-verified exact match (MAE 1.8).' },
  '2id0011.png': { displayName: 'Nightcrawler — Night Kick', group: 'Nightcrawler', notes: 'Wiki-verified exact match (MAE 2.8).' },
  '2lv0011.png': { displayName: 'Nightcrawler — Ambush', group: 'Nightcrawler', notes: 'Wiki-verified exact match (MAE 2.8).' },
  // Scarlet Witch (0009)
  '4ve0009.png': { displayName: 'Scarlet Witch — Arcane Blast', group: 'Scarlet Witch', notes: 'Wiki-verified exact match (MAE 2.0).' },
  '4vo0009.png': { displayName: 'Scarlet Witch — Chaos Shield', group: 'Scarlet Witch', notes: 'Wiki-verified exact match (MAE 5.4).' },
  '4vs0009.png': { displayName: 'Scarlet Witch — Hex Spheres', group: 'Scarlet Witch', notes: 'Wiki-verified exact match (MAE 1.6).' },
  // She-Hulk
  '1sp0011.png': { displayName: 'She-Hulk — Burst of Speed', group: 'She-Hulk', notes: 'Wiki-verified exact match (MAE 5.2).' },
  '2hi0011.png': { displayName: 'She-Hulk — Hammering Blow / Punch', group: 'She-Hulk', notes: 'Wiki-verified exact match (MAE 3.3).' },
  'ns0011.png': { displayName: 'She-Hulk — Stomp', group: 'She-Hulk', notes: 'Wiki-verified exact match (MAE 2.9).' },
  // Sif
  '2af0012.png': { displayName: 'Sif — Flying Sword', group: 'Sif', notes: 'Wiki-verified exact match (MAE 2.5).' },
  // Storm
  '1g70011.png': { displayName: 'Storm — Tornado', group: 'Storm', notes: 'Wiki-verified exact match (MAE 1.4).' },
  '2ly0011.png': { displayName: 'Storm — Protective Shroud', group: 'Storm', notes: 'Wiki-verified exact match (MAE 2.6).' },
  '2ni0011.png': { displayName: 'Storm — Blizzard', group: 'Storm', notes: 'Wiki-verified exact match (MAE 1.7).' },
  '31o0011.png': { displayName: 'Storm — Lightning', group: 'Storm', notes: 'Wiki-verified exact match (MAE 2.7).' },
  // Thing
  '3nx0011.png': { displayName: 'Thing — Stone Wall', group: 'Thing', notes: 'Wiki-verified exact match (MAE 2.7).' },
  // Thor
  '1px0011.png': { displayName: 'Thor — Empowering Strike', group: 'Thor', notes: 'Wiki-verified exact match (MAE 2.4).' },
  '36o0011.png': { displayName: 'Thor — Summon Thunder', group: 'Thor', notes: 'Wiki-verified exact match (MAE 2.2).' },
  '3gc0011.png': { displayName: 'Thor — Hammer Throw', group: 'Thor', notes: 'Wiki-verified exact match (MAE 1.6).' },
  'fg0011.png': { displayName: 'Thor — Inspire Bravery', group: 'Thor', notes: 'Wiki-verified exact match (MAE 3.2).' },
  // Wolverine
  '2z50011.png': { displayName: 'Wolverine — Feral Ambush', group: 'Wolverine', notes: 'Wiki-verified exact match (MAE 2.6).' },
  // Other Verified Visual Launch Icons & Enemy Signatures
  '12r0011.png': {
    displayName: 'Power Up / Buff Arrow',
    group: 'Status / Buff Icon',
    notes: 'Upward glowing cyan buff indicator icon from launch set.',
  },
  '1e40011.png': {
    displayName: 'Cryo Shard Volley',
    group: 'Ice / Cryo',
    notes: 'Four flying blue crystalline ice shards.',
  },
  '1ha0011.png': {
    displayName: 'Toxic / Emerald Flame',
    group: 'Magic / Venom',
    notes: 'Bioluminescent yellow-green fire burst icon.',
  },
  '1n80011.png': {
    displayName: 'Incendiary Fireball',
    group: 'Fire / Explosion',
    notes: 'Blazing amber fireball blast icon.',
  },
  '1r0011.png': {
    displayName: 'Emerald Gaze / Focus',
    group: 'Launch Hero Ability',
    notes: 'Masked eyes flaring with emerald energy.',
  },
  '7cj0006.png': {
    displayName: 'Whiplash — Electric Whip',
    group: 'Villain / Tech',
    notes: 'Visually verified crackling golden electric whip arc.',
  },
  '9dt0008.png': {
    displayName: 'Flamethrower / Burn',
    group: 'Fire / Explosion',
    notes: 'Visually verified roaring incendiary flame burst.',
  },
  '9e80008.png': {
    displayName: 'Loki — Scepter Energy Blast',
    group: 'Loki / Asgard',
    notes: 'Visually verified emerald Chitauri energy bolt.',
  },
  '6w00006.png': {
    displayName: 'Omega Sentinel Gaze',
    group: 'Spec Ops / Mid Gear',
    notes: 'Glowing yellow cybernetic eyes portrait icon (6w0–6wb batch).',
  },
  '6w20006.png': {
    displayName: 'Omega Phase Dash',
    group: 'Spec Ops / Mid Gear',
    notes: 'After-image dash icon matching 6w00006.png.',
  },

  // === Named Agent Hair ===
  'Char Hair (F).png': {
    displayName: 'Agent Hair (F)',
    group: 'Starter Rig · Female',
    notes: 'Named default female character creator hair layer.',
  },
  'Char Hair (M) #1.png': {
    displayName: 'Agent Hair (M) #1',
    group: 'Starter Rig · Male',
    notes: 'Named default male character creator hair layer.',
  },

  // === Visually Verified Tactical Backgrounds ===
  '15p0011.jpg': {
    displayName: 'Abandoned Safehouse',
    group: 'NYC / Urban',
    notes: 'Damaged apartment interior with glowing window & couch.',
  },
  '37s0011.jpg': {
    displayName: 'The Raft — Cellblock C',
    group: 'The Raft',
    notes: 'Prison corridor marked BLOCK C with barred cells.',
  },
  'dn0011.jpg': {
    displayName: 'The Raft — Cellblock B',
    group: 'The Raft',
    notes: 'Prison corridor marked BLOCK B with steel cell doors.',
  },
  '600011.jpg': {
    displayName: 'Bifrost — Rainbow Bridge',
    group: 'Asgard',
    notes: 'Luminous rainbow bridge spanning cosmic space.',
  },
  'gcs0011.jpg': {
    displayName: 'Grand Central Station',
    group: 'NYC / Urban',
    notes: 'Iconic Season 1 Chapter 1 battleground.',
  },
  'hl0011.jpg': {
    displayName: 'Harlem Rooftop (Night)',
    group: 'NYC / Urban',
    notes: 'Classic night rooftop with brick tenement & water tower.',
  },
  '54a0008.jpg': {
    displayName: 'San Francisco — Pier 39',
    group: 'San Francisco',
    notes: 'Sunset waterfront overlooking Alcatraz (54a–54d series).',
  },
  '5pp0008.jpg': {
    displayName: "Mephisto's Realm — Hellfire Pit",
    group: 'Hell / Mystic',
    notes: 'Lava fissure lined with skulls & chains (5pp–5pr series).',
  },
  '6ar0002.jpg': {
    displayName: 'Museum — Classical Steps',
    group: 'NYC / Urban',
    notes: 'Marble steps with ram-carved pedestal.',
  },
  '7bl0006.jpg': {
    displayName: 'Bunker Interior — Cryo Mist',
    group: 'Military Bunker',
    notes: 'Quonset bunker interior flooded with cyan mist (7bl–7bn series).',
  },
  '7t00006.jpg': {
    displayName: 'NYC Rooftop (Red Night)',
    group: 'NYC / Urban',
    notes: 'Corrugated steel rooftop under crimson skyline (7t0–7t4 series).',
  },
  '9d80006.jpg': {
    displayName: 'Murderworld — Funhouse Stage',
    group: 'Murderworld',
    notes: "Arcade's sinister clown carnival stage (9d8–9d9 series).",
  },
  '9m40006.jpg': {
    displayName: 'Wakanda — Savanna Sunset',
    group: 'Wakanda',
    notes: 'Golden grassland with acacia tree & crimson sun (9m4–9m5 series).',
  },
  'akb0007.jpg': {
    displayName: 'Desert Outpost (Night)',
    group: 'Desert / Egypt',
    notes: 'Sandy hills and stone outpost under night sky.',
  },
  'aps0001.jpg': {
    displayName: 'Asgard — Palace Approach',
    group: 'Asgard',
    notes: 'Ornate royal floor leading toward distant citadel spires.',
  },
  'asg0002.jpg': {
    displayName: "Asgard — Odin's Throne Room",
    group: 'Asgard',
    notes: 'Golden throne platform & royal banners.',
  },
  'asg0005.jpg': {
    displayName: 'Asgard — Marble Courtyard (Day)',
    group: 'Asgard',
    notes: 'Ivy-covered stone steps and sunlit courtyard.',
  },
  'asg0007.jpg': {
    displayName: 'Asgard — Marble Courtyard (Siege)',
    group: 'Asgard',
    notes: 'Damaged, smoke-filled courtyard variant.',
  },
  'asg0009.jpg': {
    displayName: 'Broxton Square (Burning)',
    group: 'Asgard',
    notes: 'Cobblestone town square under attack at night.',
  },
  'atl0001.jpg': {
    displayName: 'Atlantis — Ruins (Deep Blue)',
    group: 'Atlantis',
    notes: 'Underwater columned temple with dolphins.',
  },
  'atl0002.jpg': {
    displayName: 'Atlantis — Ruins (Sunlit Teal)',
    group: 'Atlantis',
    notes: 'Brighter teal lighting variant of underwater temple.',
  },
  'atl0003.jpg': {
    displayName: 'Atlantis — Ruins (Warm Sand)',
    group: 'Atlantis',
    notes: 'Warm sandy floor lighting variant.',
  },
  'att0005.jpg': {
    displayName: 'Attilan — Royal Throne Room',
    group: 'Inhumans',
    notes: 'Cyan Inhuman hall displaying the royal tuning-fork emblem.',
  },
  'bar0001.jpg': {
    displayName: 'Bar With No Name',
    group: 'Bar / Maggia',
    notes: 'Dim red-lit tavern interior with armored figures.',
  },
  'bar0002.jpg': {
    displayName: 'Maggia Lounge (Empty)',
    group: 'Bar / Maggia',
    notes: 'Crimson club floor with mandala carpet.',
  },
  'bar0003.jpg': {
    displayName: 'Maggia Lounge (Ambush)',
    group: 'Bar / Maggia',
    notes: 'Same lounge populated with tommy-gun Maggia goons.',
  },
  'beh0002.jpg': {
    displayName: 'Savage Land — Waterfall Clearing',
    group: 'Savage Land',
    notes: 'Lush jungle clearing with distant waterfall (beh–bek series).',
  },
  'bke0001.jpg': {
    displayName: 'Military Bunker (Exterior)',
    group: 'Military Bunker',
    notes: 'Curved Quonset hut doorway set in grass.',
  },
  'bki0001.jpg': {
    displayName: 'Military Bunker (Interior)',
    group: 'Military Bunker',
    notes: 'Allied star-stenciled steel interior bunker.',
  },
  'bkz0002.jpg': {
    displayName: 'Ocean Floor Reef (Clear)',
    group: 'Atlantis',
    notes: 'Sunlit caustic water ripples framed by coral.',
  },
  'd150002.jpg': {
    displayName: 'Ocean Floor Reef (Murky)',
    group: 'Atlantis',
    notes: 'Darkened teal reef variant.',
  },
  'bl00002.jpg': {
    displayName: 'Deep Space Nebula',
    group: 'Cosmic',
    notes: 'Twin planets suspended before purple nebula.',
  },
  'blu0001.jpg': {
    displayName: 'Blue Area of the Moon',
    group: 'Cosmic',
    notes: 'Glowing lunar ruin with blue atmosphere.',
  },
  'bmi0001.jpg': {
    displayName: 'Military Cargo Plane Interior',
    group: 'Military Bunker',
    notes: 'Fuselage bay with mounted missiles and runway stripe.',
  },
  'boa0001.jpg': {
    displayName: 'Helicarrier Deck (Standard)',
    group: 'S.H.I.E.L.D.',
    notes: 'Steel deck overlooking city skyline (760×580 original).',
  },
  'boa0001_hd.png': {
    displayName: 'Helicarrier Deck (HD)',
    group: 'S.H.I.E.L.D.',
    notes: 'High-definition Redux remaster of boa0001.jpg.',
  },
  'cai0001.jpg': {
    displayName: 'Cairo Rooftop (Night)',
    group: 'Desert / Egypt',
    notes: 'Night brick rooftop overlooking illuminated domes & minarets.',
  },
  'dd0666.jpg': {
    displayName: 'Dark Dimension',
    group: 'Hell / Mystic',
    notes: "Dormammu's realm — ID 0666 is a deliberate Playdom Easter egg.",
  },
  'dng0001.jpg': {
    displayName: 'X-Mansion Danger Room',
    group: 'X-Mansion',
    notes: 'Holographic grid training chamber.',
  },
  'ehk0001.jpg': {
    displayName: 'East Harbor — Wooden Pier',
    group: 'Harbor / Docks',
    notes: 'Night dockyard overlooking skyline (ehk–ehp series).',
  },
  'ert0001.jpg': {
    displayName: 'Subterranean Cavern',
    group: 'Earth / Cavern',
    notes: 'Dark underground rocky floor.',
  },
  'ffh0001.jpg': {
    displayName: 'S.H.I.E.L.D. Helicarrier — Bifrost',
    group: 'S.H.I.E.L.D.',
    notes: 'Helicarrier wing with S.H.I.E.L.D. emblem meeting the Bifrost beam.',
  },
  // === Newly Verified 0011 Launch Backgrounds ===
  '19a0011.jpg': {
    displayName: 'NYC Diner Interior',
    group: 'NYC / Urban',
    notes: 'Warm tiled restaurant floor with red booths and counter lighting.',
  },
  '1eu0011.jpg': {
    displayName: 'Apartment Living Room',
    group: 'NYC / Urban',
    notes: 'Hardwood-floor apartment interior with sofa and standing lamp.',
  },
  '1hi0011.jpg': {
    displayName: 'Brooklyn Brownstone Street (Night)',
    group: 'NYC / Urban',
    notes: 'Moonlit urban block lined with blue and yellow brownstone stoops.',
  },
  '1jh0011.jpg': {
    displayName: 'NYC Rooftop (Blue Night Skyline)',
    group: 'NYC / Urban',
    notes: 'Corrugated rooftop deck overlooking a blue-lit Manhattan skyline.',
  },
  '1jk0011.jpg': {
    displayName: 'Manhattan Bridge (Night)',
    group: 'NYC / Urban',
    notes: 'Steel truss bridge roadway with lit skyscrapers across the river.',
  },
  '1m30011.jpg': {
    displayName: 'Corporate / Oscorp Lobby',
    group: 'NYC / Urban',
    notes: 'Checkered marble atrium lobby with revolving glass entrance.',
  },
  '1p60011.jpg': {
    displayName: 'S.H.I.E.L.D. Command Training Deck',
    group: 'S.H.I.E.L.D.',
    notes: 'Steel floor emblazoned with the S.H.I.E.L.D. eagle and amber wall circuits.',
  },
  '1ts0011.jpg': {
    displayName: "Hell's Kitchen Rooftop (Graffiti)",
    group: 'NYC / Urban',
    notes: 'Brick tenement roof with "META" graffiti and sodium floodlight.',
  },
  '2440011.jpg': {
    displayName: 'Tenement Rooftop (Clothesline)',
    group: 'NYC / Urban',
    notes: 'Nighttime residential roof strung with laundry lines and rubble.',
  },
  '2xk0011.jpg': {
    displayName: 'Industrial Warehouse Bay',
    group: 'Harbor / Docks',
    notes: 'Misty cargo loading bay with gantry hooks and steel girders.',
  },
  '2za0011.jpg': {
    displayName: 'Cargo Ship Hold',
    group: 'Harbor / Docks',
    notes: 'Wooden ship interior deck lined with portholes and shipping crates.',
  },
  '3ci0011.jpg': {
    displayName: 'Back Alley (Dumpster)',
    group: 'NYC / Urban',
    notes: 'Nighttime brick alley with steel service door and dumpster.',
  },
  // === Visually Verified Arena Backgrounds (sheet_unid_bgs.png) ===
  '6i0011.jpg': { displayName: 'Skyscraper Rooftop Helipad', group: 'NYC / Urban', notes: 'Daylight steel-panel skyscraper rooftop overlooking the skyline.' },
  '750011.jpg': { displayName: 'City Street (Night)', group: 'NYC / Urban', notes: 'Empty asphalt intersection flanked by brick storefronts at night.' },
  'a10011.jpg': { displayName: 'Industrial Warehouse Interior', group: 'Harbor / Docks', notes: 'Sunlit warehouse bay lined with wooden crates and shelving.' },
  'bb0011.jpg': { displayName: 'Wooden Pier (Night)', group: 'Harbor / Docks', notes: 'Long wooden waterfront pier illuminated by green-blue dock lights.' },
  'g80011.jpg': { displayName: 'Dojo / Mansion Lobby', group: 'NYC / Urban', notes: 'Warm wood-paneled foyer with bonsai centerpiece and dual staircases.' },
  'gl0011.jpg': { displayName: 'Concrete Compound Courtyard', group: 'Military / Base', notes: 'Fenced industrial compound corner with painted green security lane.' },
  'hi0011.jpg': { displayName: 'Subterranean Hatch Vault', group: 'A.I.M. / Tech', notes: 'Circular vault bulkhead door surrounded by utility piping and crates.' },
  '1yk0011.jpg': { displayName: 'Bank / Facility Hallway', group: 'NYC / Urban', notes: 'Tiled interior corridor lit under warm greenish lobby lighting.' },
  '2q50011.jpg': { displayName: 'Nighttime Storefront Corner', group: 'NYC / Urban', notes: 'Quiet urban corner with red awnings and wet asphalt.' },
  '2v50011.jpg': { displayName: 'Cobblestone Alley (Night)', group: 'NYC / Urban', notes: 'Narrow spotlighted cobblestone passage between city walls.' },
  '2zw0011.jpg': { displayName: 'S.H.I.E.L.D. Helipad (Eagle)', group: 'S.H.I.E.L.D.', notes: 'Illuminated amber-ring landing pad emblazoned with the S.H.I.E.L.D. eagle.' },
  '3fh0011.jpg': { displayName: 'Office / Apartment Foyer', group: 'NYC / Urban', notes: 'Warm tiled lobby leading to a closed office door.' },
  '3hd0011.jpg': { displayName: 'Lab Conduit Corridor (Caution)', group: 'A.I.M. / Tech', notes: 'High-voltage lab floor crossed by heavy cables and yellow CAUTION stripe.' },
  '3k10011.jpg': { displayName: 'Autumn Park Trail (Night)', group: 'NYC / Urban', notes: 'Leaf-strewn woodland path illuminated at night.' },
  '3ka0011.jpg': { displayName: 'Damaged Office Interior', group: 'NYC / Urban', notes: 'Ransacked tiled office with overturned desk and debris.' },
  '3mu0011.jpg': { displayName: 'Avengers Tower Rooftop Deck', group: 'Avengers', notes: 'Iconic skyline deck marked with the Avengers "A" emblem.' },
  '3mv0011.jpg': { displayName: 'Misty Forest Clearing', group: 'Savage Land / Wilds', notes: 'Fog-draped clearing bordered by dark forest trunks.' },
  '3on0011.jpg': { displayName: 'S.H.I.E.L.D. Command Center', group: 'S.H.I.E.L.D.', notes: 'Steel-blue mission control deck with triple console stations.' },
  '54b0008.jpg': { displayName: 'Golden Gate Canyon (Sunset)', group: 'San Francisco', notes: 'Warm sunset overlook above a sandy bayfront cliff.' },
  '54c0008.jpg': { displayName: 'Hydra Red Carpet Hall', group: 'Hydra', notes: 'Ornate hall carpeted with crimson Hydra emblem runners.' },
  '54d0008.jpg': { displayName: 'S.H.I.E.L.D. Briefing Deck', group: 'S.H.I.E.L.D.', notes: 'Armored round metallic platform bearing the S.H.I.E.L.D. crest.' },
  '5ek0008.jpg': { displayName: 'Industrial Roof (Sunset)', group: 'NYC / Urban', notes: 'Brick rooftop with watchtower silhouetted against a red sunset.' },
  '5pq0008.jpg': { displayName: 'Muspelheim / Lava Fissure', group: 'Hell / Mystic', notes: 'Dark volcanic stone cracked with glowing cyan/magma fissures.' },
  '5pr0008.jpg': { displayName: 'Crimson Blast Alley', group: 'Hell / Mystic', notes: 'Fractured street backing onto a glowing red breach wall.' },
  '6v30006.jpg': { displayName: 'The Raft — Cell Block', group: 'The Raft', notes: 'High-security prison floor marked with yellow hazard stripes.' },
  '7bm0006.jpg': { displayName: 'Quantum Subterranean Tunnel', group: 'A.I.M. / Tech', notes: 'Reinforced tunnel framed with glowing cyan energy fog.' },
  '7bn0006.jpg': { displayName: 'Mist-Shrouded Bunker Gate', group: 'Hydra', notes: 'Concrete hangar hatch shrouded in eerie cyan mist.' },
  '7t10006.jpg': { displayName: 'London Street (Red Booth)', group: 'Europe / London', notes: 'Rain-slicked London roadway with a classic red telephone box.' },
  '7t20006.jpg': { displayName: 'Asgard / Valhalla Hall (Crimson)', group: 'Asgard', notes: 'Grand golden hall bathed in crimson battle lighting.' },
  '7t30006.jpg': { displayName: 'Asgard / Valhalla Hall (Gold)', group: 'Asgard', notes: 'Grand golden hall with war banners and statues.' },
  '7t40006.jpg': { displayName: 'London Underground Platform', group: 'Europe / London', notes: 'Underground metro station platform with subway roundel.' },
  '8si0006.jpg': { displayName: 'Svartalfheim Eclipse Valley', group: 'Dark World', notes: 'Stark rocky canyon beneath a dark solar eclipse.' },
  '9d90006.jpg': { displayName: 'Murderworld Casino Arena', group: 'Murderworld', notes: 'Arcade-themed floor painted like a glowing giant playing-card table.' },
  '9m50006.jpg': { displayName: 'Red Planet Wasteland', group: 'Cosmic', notes: 'Martian desert horizon framed by twin moons and red sky.' },
  'bei0002.jpg': { displayName: 'Savage Land Swamp', group: 'Savage Land / Wilds', notes: 'Dappled jungle clearing ringed by thatch huts and marsh.' },
  'bej0002.jpg': { displayName: 'Jungle Temple Ruins', group: 'Savage Land / Wilds', notes: 'Ancient sunlit stone courtyard overgrown with jungle vines.' },
  'bek0002.jpg': { displayName: 'Rocky Ravine Floor', group: 'Savage Land / Wilds', notes: 'Shaded earth arena bordered by boulder walls.' },
  'ehl0001.jpg': { displayName: 'Back Alley (Blue Night)', group: 'NYC / Urban', notes: 'Spotlighted alley lit with cool indigo streetlamps.' },
  'ehm0001.jpg': { displayName: 'Back Alley (Red Alert)', group: 'NYC / Urban', notes: 'Spotlighted alley bathed in crimson alarm light.' },
  'ehn0001.jpg': { displayName: 'Snowy Alley (Winter)', group: 'NYC / Urban', notes: 'Snow-covered backstreet lit by icy blue ambient light.' },
  'eho0001.jpg': { displayName: 'Neon Chinatown Street', group: 'NYC / Urban', notes: 'Brick alley illuminated by vibrant neon signs.' },
  'ehp0001.jpg': { displayName: 'Harbor Docks (Red Dusk)', group: 'Harbor / Docks', notes: 'Wooden pier platform glowing under crimson dusk skies.' },
  // === Visually Verified Remaining Launch/Late Ability_Icons ===
  '1o30012.png': { displayName: 'Human Torch — Fireball (Early)', group: 'Human Torch', notes: 'Early borderless 50×50 fireball hand icon (sheet_early_unid).' },
  '1r90012.png': { displayName: 'Evade / Speed Afterimage (Early)', group: 'Launch Icons', notes: 'Early borderless 50×50 red speed-dash silhouette.' },
  '2b80011.png': { displayName: 'Captain America — Shield Strike (100×100)', group: 'Captain America', notes: 'Large 100×100 launch artwork of Cap raising his shield.' },
  '2g50011.png': { displayName: 'Flaming Fist (Early)', group: 'Launch Icons', notes: 'Borderless 50×50 burning gauntlet icon.' },
  '2vm0012.png': { displayName: 'Human Torch — Flame On! (Early)', group: 'Human Torch', notes: 'Early borderless 50×50 burning Fantastic Four torso.' },
  '2x90011.png': { displayName: 'Iceman — Ice Shards (100×100)', group: 'Iceman', notes: 'Large 100×100 launch artwork of triple crystalline ice shards.' },
  '3ca0011.png': { displayName: 'Flaming Fist (Framed)', group: 'Launch Icons', notes: 'Framed 50×50 burning gauntlet icon.' },
  '3et0011.png': { displayName: 'Power Punch (100×100)', group: 'Launch Icons', notes: 'Large 100×100 launch artwork of clenched fist against crimson glow.' },
  '3lu0011.png': { displayName: 'Iron Man — Repulsor Palm (100×100)', group: 'Iron Man', notes: 'Large 100×100 launch artwork of glowing repulsor gauntlet palm.' },
  '7j50007.png': { displayName: 'Airstrike / Fighter Jet Barrage', group: 'S.H.I.E.L.D.', notes: 'Jet firing downward missile barrage (sheet_early_unid).' },
  '7p20007.png': { displayName: 'Phoenix / Butterfly Psi-Burst', group: 'X-Men', notes: 'Glowing golden butterfly energy icon.' },
  '8gt0007.png': { displayName: 'S.H.I.E.L.D. Agent ID Card', group: 'S.H.I.E.L.D.', notes: 'Barcode-stamped Agent S.H.I.E.L.D. clearance badge.' },
  'aah0007.png': { displayName: 'Taskmaster — Sword & Bow Slash', group: 'Taskmaster', notes: 'Crossed sword strike matching Taskmaster weapon wave.' },
  '8f40006.png': { displayName: 'Radiant Light Blast (Twin Palms)', group: 'Launch Icons', notes: 'Twin palms charging golden light.' },
  '8fb0006.png': { displayName: 'Solar Burst (Double Flash)', group: 'Launch Icons', notes: 'Bright twin golden burst emission.' },
  '8ff0006.png': { displayName: 'Blue Defense Shield Emblem', group: 'UI / Status Icons', notes: 'Generic blue shield buff icon.' },
  '8xh0006.png': { displayName: 'Taskmaster — Defensive Stance', group: 'Taskmaster', notes: 'Taskmaster skull portrait with blue shield emblem.' },
  '8z40006.png': { displayName: 'Taskmaster — Shield Throw (Purple)', group: 'Taskmaster', notes: 'Purple-aura shield throw variant.' },
  '9hn0006.png': { displayName: 'Taskmaster — Agility Stance', group: 'Taskmaster', notes: 'Taskmaster portrait with purple boot/evasion glyph.' },
  'aa30006.png': { displayName: 'Taskmaster — Counter Spiral', group: 'Taskmaster', notes: 'Taskmaster portrait with green spiral/dizzy glyph.' },
  'amm0004.png': { displayName: 'Green Energy Glaive', group: 'Cosmic', notes: 'Diagonal emerald energy spear / staff.' },
  'f810001.png': { displayName: 'Sentinel — Frost Beam (Blue)', group: 'Sentinel', notes: 'Sentinel forearm firing white-blue beam.' },
  'f820001.png': { displayName: 'Sentinel — Acid Beam (Green)', group: 'Sentinel', notes: 'Sentinel forearm firing emerald beam.' },
  'f830001.png': { displayName: 'Sentinel — Cryo Burst (Triple Blue)', group: 'Sentinel', notes: 'Sentinel forearm firing triple blue beams.' },
  'f840001.png': { displayName: 'Sentinel — Confetti / Chaos Spray', group: 'Sentinel', notes: 'Multi-colored particle spray hazard.' },
  'f850001.png': { displayName: 'Sentinel — Plasma Burst (Triple Purple)', group: 'Sentinel', notes: 'Sentinel forearm firing triple magenta beams.' },
  'f860001.png': { displayName: 'Sentinel — Heavy Grapple (Olive)', group: 'Sentinel', notes: 'Heavy armored Sentinel torso grapple.' },
  'f870001.png': { displayName: 'Sentinel — Solar Beam (Gold)', group: 'Sentinel', notes: 'Sentinel forearm firing golden beam.' },
  'f8c0001.png': { displayName: 'Sentinel — Shock Punch (Blue)', group: 'Sentinel', notes: 'Armored blue Sentinel charging electrified fist.' },
  'f8f0001.png': { displayName: 'Sentinel — Overhead Slam (Purple)', group: 'Sentinel', notes: 'Purple Sentinel raising beam overhead.' },
  'f8g0001.png': { displayName: 'Energy Pulse (Magenta)', group: 'Cosmic', notes: 'Radiating magenta energy ring.' },
  'f8i0001.png': { displayName: 'Ronan — Accuser Staff Slam', group: 'Ronan', notes: 'Hooded accuser raising glowing purple staff.' },
  'f8l0001.png': { displayName: 'Armored Riot Shield (Purple)', group: 'Cosmic', notes: 'Heavy purple emitter shield.' },
  'f8m0001.png': { displayName: 'Ronan — Accuser Portrait', group: 'Ronan', notes: 'Blue-skinned Kree Accuser inside purple aura ring.' },
  'f8n0001.png': { displayName: 'Ronan — Kree Energy Beam', group: 'Ronan', notes: 'Purple-cloaked Kree firing beam blast.' },
};

function inferBackgroundGroup(filename: string): { group: string; note?: string } {
  const lower = filename.toLowerCase();
  if (lower.startsWith('54')) return { group: 'San Francisco', note: '54a–54d San Francisco stage series.' };
  if (lower.startsWith('5p')) return { group: 'Hell / Mystic', note: '5pp–5pr Hellfire / Mephisto series.' };
  if (lower.startsWith('7b')) return { group: 'Military Bunker', note: '7bl–7bn Bunker mist variant series.' };
  if (lower.startsWith('7t')) return { group: 'NYC / Urban', note: '7t0–7t4 Rooftop stage series.' };
  if (lower.startsWith('9d')) return { group: 'Murderworld', note: '9d8–9d9 Arcade Murderworld series.' };
  if (lower.startsWith('9m')) return { group: 'Wakanda', note: '9m4–9m5 Wakanda savanna series.' };
  if (lower.startsWith('be')) return { group: 'Savage Land', note: 'beh–bek Jungle clearing series.' };
  if (lower.startsWith('eh')) return { group: 'Harbor / Docks', note: 'ehk–ehp East Harbor dockyard series.' };
  if (lower.startsWith('asg')) return { group: 'Asgard' };
  if (lower.startsWith('atl')) return { group: 'Atlantis' };
  if (lower.startsWith('bar')) return { group: 'Bar / Maggia' };
  if (lower.startsWith('boa')) return { group: 'S.H.I.E.L.D.' };
  return { group: 'General Arena' };
}

function readPngDimensions(buf: Buffer): { width: number; height: number } {
  if (buf.length < 24) return { width: 0, height: 0 };
  if (buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) {
    return { width: 0, height: 0 };
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function readJpegDimensions(buf: Buffer): { width: number; height: number } {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    return { width: 0, height: 0 };
  }
  let offset = 2;
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buf[offset + 1];
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof) {
      return {
        height: buf.readUInt16BE(offset + 5),
        width: buf.readUInt16BE(offset + 7),
      };
    }
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const segLen = buf.readUInt16BE(offset + 2);
    if (segLen < 2) break;
    offset += 2 + segLen;
  }
  return { width: 0, height: 0 };
}

function readImageDimensionsFromBuf(buf: Buffer, ext: string): { width: number; height: number } {
  if (ext === '.png') return readPngDimensions(buf);
  if (ext === '.jpg' || ext === '.jpeg') return readJpegDimensions(buf);
  return { width: 0, height: 0 };
}

function parsePlaydomId(filename: string): {
  prefix: string | null;
  revisionSuffix: string | null;
  assetNumericId: number | null;
  isNamed: boolean;
} {
  const stem = filename.replace(/\.[^.]+$/, '');
  if (stem.endsWith('_hd')) {
    const base = stem.slice(0, -3);
    const m = base.match(/^([a-z0-9]+?)(\d{4})$/);
    return {
      prefix: m ? m[1] : null,
      revisionSuffix: m ? m[2] : null,
      assetNumericId: m ? parseInt(m[1], 36) : null,
      isNamed: true,
    };
  }
  const hasCapsOrSpaces = /[A-Z ]/.test(stem);
  if (hasCapsOrSpaces) {
    return { prefix: null, revisionSuffix: null, assetNumericId: null, isNamed: true };
  }
  const match = stem.match(/^([a-z0-9]+?)(\d{4})$/);
  if (!match) {
    return { prefix: null, revisionSuffix: null, assetNumericId: null, isNamed: false };
  }
  return {
    prefix: match[1],
    revisionSuffix: match[2],
    assetNumericId: parseInt(match[1], 36),
    isNamed: false,
  };
}

function classifyWave(
  revisionSuffix: string | null,
  isNamed: boolean,
  filename: string,
): { key: ReleaseWaveKey; order: number; label: string } {
  if (filename === 'dd0666.jpg') {
    return {
      key: 'special_named',
      order: 7,
      label: WAVE_DEFS[6].label,
    };
  }
  if (isNamed || !revisionSuffix) {
    return { key: 'special_named', order: 7, label: WAVE_DEFS[6].label };
  }
  const rev = Number(revisionSuffix);
  if (rev >= 11) return { key: 'wave_1_launch', order: 1, label: WAVE_DEFS[0].label };
  if (rev >= 7) return { key: 'wave_2_early', order: 2, label: WAVE_DEFS[1].label };
  if (rev === 6) return { key: 'wave_3_mid', order: 3, label: WAVE_DEFS[2].label };
  if (rev >= 3) return { key: 'wave_4_transition', order: 4, label: WAVE_DEFS[3].label };
  if (rev === 2) return { key: 'wave_5_s2', order: 5, label: WAVE_DEFS[4].label };
  return { key: 'wave_6_late', order: 6, label: WAVE_DEFS[5].label };
}

function defaultGroupForCategory(cat: AssetCategory, filename: string, waveOrder: number): { group: string; notes: string } {
  if (cat === 'backgrounds') {
    const bg = inferBackgroundGroup(filename);
    return {
      group: bg.group,
      notes: bg.note ?? 'Tactical combat arena background.',
    };
  }
  if (cat === 'ability_icons') {
    const waveTag = waveOrder <= 2 ? 'Early Ability / Gear' : waveOrder <= 4 ? 'Spec Ops / Mid Gear' : 'Season 2 / Late Gear';
    return {
      group: waveTag,
      notes: 'Playdom base-36 ability/action icon.',
    };
  }
  if (cat === 'agent_heads') {
    return {
      group: waveOrder === 1 ? 'Starter Head Set' : 'Expansion Head Set',
      notes: '50×50 transparent portrait rig head layer.',
    };
  }
  if (cat === 'agent_hair') {
    return {
      group: waveOrder === 1 ? 'Starter Hair Set' : 'Expansion Hair Set',
      notes: '50×50 transparent portrait rig hair layer.',
    };
  }
  return { group: 'Uncategorized', notes: '' };
}

function safeStatSize(relPath: string): number {
  try {
    return fs.statSync(path.resolve(__dirname, relPath)).size;
  } catch {
    return 0;
  }
}

function escapeXml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildManifest() {
  const assets: AssetItem[] = [];
  const byHash = new Map<string, AssetItem[]>();

  for (const cfg of CATEGORY_CONFIGS) {
    if (!cfg.folder) continue; // Virtual reclassified categories populated from source folders
    const dirPath = path.join(SORTED_ROOT, cfg.folder);
    let files: string[] = [];
    if (fs.existsSync(dirPath)) {
      files = fs
        .readdirSync(dirPath)
        .filter((f) => /\.(png|jpg|jpeg|webp)$/i.test(f))
        .sort((a, b) => a.localeCompare(b));
    }

    for (const filename of files) {
      const fullPath = path.join(dirPath, filename);
      const buf = fs.readFileSync(fullPath);
      const ext = path.extname(filename).toLowerCase();
      const { width, height } = readImageDimensionsFromBuf(buf, ext);
      const contentHash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12);

      const parsed = parsePlaydomId(filename);
      const wave = classifyWave(parsed.revisionSuffix, parsed.isNamed, filename);
      const reclassified =
        cfg.key === 'agent_heads' || cfg.key === 'agent_hair'
          ? RECLASSIFIED_ASSETS[filename]
          : undefined;
      const effectiveCategory = reclassified?.category ?? cfg.key;
      const verified = cfg.key === 'ability_icons' ? VERIFIED_CATALOG[filename] : undefined;
      const override = ASSET_OVERRIDES[filename];
      const fallbackMeta = defaultGroupForCategory(effectiveCategory, filename, wave.order);
      const wikiMeta = resolveWikiAbilityMeta(verified);

      const stem = filename.replace(/\.[^.]+$/, '');
      const relPath = `${cfg.folder}/${filename}`;
      const encodedUrl = `/assets/${cfg.folder
        .split('/')
        .map(encodeURIComponent)
        .join('/')}/${encodeURIComponent(filename)}`;

      const displayName =
        reclassified?.displayName ?? verified?.displayName ?? override?.displayName ?? stem;
      const isIdentified = Boolean(override) || Boolean(verified) || Boolean(reclassified);
      const cleanStem = displayName
        .replace(/—/g, '-')
        .replace(/[<>:"/\\|?*]+/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      const suggestedFilename = isIdentified ? `${cleanStem}${ext}` : filename;

      const item: AssetItem = {
        id: `${effectiveCategory}:${filename}`,
        name: filename,
        displayName,
        category: effectiveCategory,
        relativePath: `Sorted/${relPath}`,
        url: encodedUrl,
        format: ext.replace('.', '').toUpperCase(),
        sizeBytes: buf.length,
        width,
        height,
        isNamed: parsed.isNamed || isIdentified,
        assetNumericId: parsed.assetNumericId,
        prefix: parsed.prefix,
        revisionSuffix: parsed.revisionSuffix,
        waveKey: wave.key,
        waveOrder: wave.order,
        waveLabel: wave.label,
        group: reclassified?.group ?? verified?.group ?? override?.group ?? fallbackMeta.group,
        notes: reclassified?.notes ?? verified?.notes ?? override?.notes ?? fallbackMeta.notes,
        contentHash,
        duplicateOf: null,
        isIdentified,
        suggestedFilename,
        wikiMeta,
      };

      assets.push(item);
      const bucket = byHash.get(contentHash);
      if (bucket) bucket.push(item);
      else byHash.set(contentHash, [item]);
    }
  }

  // Resolve exact SHA-1 duplicates deterministically: prefer named, then lowest Playdom ID, then .jpg over .jpeg
  const duplicateGroups: DuplicateGroup[] = [];
  for (const [hash, group] of byHash.entries()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((a, b) => {
      const aScore = a.name.endsWith('.jpeg') ? 1 : 0;
      const bScore = b.name.endsWith('.jpeg') ? 1 : 0;
      if (aScore !== bScore) return aScore - bScore;
      const aId = a.assetNumericId ?? 999999;
      const bId = b.assetNumericId ?? 999999;
      if (aId !== bId) return aId - bId;
      return a.name.localeCompare(b.name);
    });
    const canonical = sorted[0];
    const dups = sorted.slice(1);
    for (const d of dups) {
      d.duplicateOf = canonical.id;
    }
    duplicateGroups.push({
      hash,
      canonicalId: canonical.id,
      canonicalName: `${canonical.displayName} (${canonical.name})`,
      duplicates: dups.map((d) => ({
        id: d.id,
        name: d.name,
        relativePath: d.relativePath,
      })),
    });
  }

  // Sort default catalog: category order -> wave -> Playdom numeric ID -> name
  const catRank = new Map<AssetCategory, number>(CATEGORY_CONFIGS.map((c, idx) => [c.key, idx]));
  assets.sort((a, b) => {
    const cr = (catRank.get(a.category) ?? 0) - (catRank.get(b.category) ?? 0);
    if (cr !== 0) return cr;
    if (a.waveOrder !== b.waveOrder) return a.waveOrder - b.waveOrder;
    const aId = a.assetNumericId ?? 999999;
    const bId = b.assetNumericId ?? 999999;
    if (aId !== bId) return aId - bId;
    return a.name.localeCompare(b.name);
  });

  const categories = CATEGORY_CONFIGS.map((cfg) => {
    const items = assets.filter((a) => a.category === cfg.key);
    const duplicateCount = items.filter((a) => a.duplicateOf !== null).length;
    return {
      key: cfg.key,
      label: cfg.label,
      shortLabel: cfg.shortLabel,
      folder: cfg.folder ? `Sorted/${cfg.folder}` : 'Reclassified from Agent_Creator',
      count: items.length,
      uniqueCount: items.length - duplicateCount,
      duplicateCount,
      identifiedCount: items.filter((a) => a.isIdentified).length,
      namedCount: items.filter((a) => a.isNamed).length,
      totalBytes: items.reduce((s, a) => s + a.sizeBytes, 0),
    };
  });

  const waves = WAVE_DEFS.map((w) => ({
    key: w.key,
    order: w.order,
    label: w.label,
    rangeHint: w.rangeHint,
    count: assets.filter((a) => a.waveKey === w.key).length,
  }));

  const totalBytes = assets.reduce((acc, a) => acc + a.sizeBytes, 0);
  const duplicateCount = assets.filter((a) => a.duplicateOf !== null).length;
  const identifiedCount = assets.filter((a) => a.isIdentified).length;

  const excludedCandidates: Array<{ path: string; reason: string }> = [
    {
      path: 'MAA Redux.exe',
      reason: 'Compiled Windows x86_64 Unity player binary — cannot execute in Linux/browser runtime.',
    },
    {
      path: 'D3D12/D3D12Core.dll',
      reason: 'Direct3D 12 Windows graphics library — not supported in browser environments.',
    },
    {
      path: 'Plugins/x86_64/lib_burst_generated.dll',
      reason: 'Native Windows Unity Burst AOT plugin DLL without source code.',
    },
    {
      path: 'Plugins/x86_64/libonigwrap.dll',
      reason: 'Native Windows regex wrapper plugin DLL.',
    },
    {
      path: 'Resources/unity default resources',
      reason: 'Compiled binary Unity engine resource pack.',
    },
    {
      path: 'Cache/-1260680456.dat',
      reason: 'Opaque 67-byte runtime cache entry.',
    },
    {
      path: 'Cache/745649246.dat',
      reason: 'Opaque 67-byte runtime cache entry.',
    },
    {
      path: 'Cache/918745634.dat',
      reason: 'Opaque 67-byte runtime cache entry.',
    },
  ];

  const excludedBinaries: ExcludedBinary[] = excludedCandidates
    .map((item) => ({ ...item, sizeBytes: safeStatSize(item.path) }))
    .filter((item) => item.sizeBytes > 0);

  let unityAssemblies: string[] = [];
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'ScriptingAssemblies.json'), 'utf-8');
    const parsed = JSON.parse(raw) as { names?: string[] };
    if (Array.isArray(parsed.names)) unityAssemblies = parsed.names;
  } catch {
    unityAssemblies = [];
  }

  let runtimeHooks: Array<{
    assemblyName: string;
    className: string;
    methodName: string;
    isUnityClass: boolean;
  }> = [];
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'RuntimeInitializeOnLoads.json'), 'utf-8');
    const parsed = JSON.parse(raw) as {
      root?: Array<{
        assemblyName: string;
        className: string;
        methodName: string;
        isUnityClass: boolean;
      }>;
    };
    if (Array.isArray(parsed.root)) runtimeHooks = parsed.root;
  } catch {
    runtimeHooks = [];
  }

  const referenceNotes = [
    {
      title: 'Original Playdom Flash & XML Architecture',
      category: 'Legacy Client',
      summary:
        'The original Facebook/mobile game used a Flash client backed by Akamai CDN bundles and structured XML configs.',
      details: [
        'client.xml held master hero attributes, item tables, global constants, and enemy rosters.',
        'Mission XMLs (e.g., 112.xml for Season 1 Chapter 1.12) defined waves, spawns, and loot drops.',
        'Alphanumeric filenames in /Sorted/ follow Playdom base-36 sequential IDs + 4-digit reverse revision suffixes (_0011 Launch → _0001 Final wave).',
        'Example proof: 7zk (10,352) Nick Fury, 7zl (10,353) Tony Stark, 7zm (10,354) Maria Hill, 7zn (10,355) Coulson were uploaded consecutively.',
      ],
    },
    {
      title: 'MAA Redux (Unity Remake & player.xml)',
      category: 'Active Revival',
      summary:
        'Closed-source Unity remake distributing compiled builds (like MAA Redux.exe) paired with editable player.xml save files.',
      details: [
        'player.xml stores local progression, agent gear loadouts, inventory splices, and training flags.',
        'AgentIconRig.Bootstrap in RuntimeInitializeOnLoads.json matches the 50×50 layered Head + Hair rig in Agent_Creator/.',
        'Custom Redux additions appear as readable filenames (e.g., boa0001_hd.png, One-Shots Action Icons, named Advisors).',
      ],
    },
    {
      title: 'Open-Source C# Skeletons & MAA2 Context',
      category: 'Community Reference',
      summary:
        'Community preservation spans partial C# recreations and wiki documentation of both MAA1 and MAA2.',
      details: [
        'Wanarut/Marvel-Avengers-Alliance-REBORN provides a Visual Studio (.sln) C# skeleton modeled after core game systems.',
        'Marvel: Avengers Alliance 2 ran on Unity (~5.2.4), though its C# assemblies were never publicly released.',
        'All One-Shot gear icons (First Shield, Vibra-Claw, Defensive Web Shooter, Neurowipe, Amulet of Ashake) and release eras align with the MAA Wiki.',
      ],
      link: 'https://avengersalliance.fandom.com/wiki/Marvel:_Avengers_Alliance_Wiki',
    },
  ];

  const allEffectsList = Object.values(STATUS_EFFECTS);
  const wikiSummary = {
    verifiedIcons: Object.keys(VERIFIED_CATALOG).length,
    heroesIndexed: Object.keys(HERO_MOVESETS).length,
    effectsIndexed: allEffectsList.length,
    buffsCount: allEffectsList.filter((e) => e.kind === 'buff').length,
    debuffsCount: allEffectsList.filter((e) => e.kind === 'debuff').length,
    spriteSheetsIndexed: SPRITE_REGISTRY.count,
    extractedSpriteSheets: SPRITE_REGISTRY.sheets.filter((s) => s.extracted).length,
  };

  return {
    assets,
    meta: {
      totalAssets: assets.length,
      uniqueAssets: assets.length - duplicateCount,
      duplicateCount,
      identifiedCount,
      totalBytes,
      categories,
      waves,
      duplicateGroups,
      referenceNotes,
      excludedBinaries,
      unityAssemblies,
      runtimeHooks,
      wikiSummary,
    },
  };
}

function buildCatalogXml(manifest: ReturnType<typeof buildManifest>): string {
  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<maaCatalog totalAssets="${manifest.meta.totalAssets}" uniqueAssets="${manifest.meta.uniqueAssets}" duplicates="${manifest.meta.duplicateCount}">`,
  ];

  for (const cat of manifest.meta.categories) {
    lines.push(
      `  <category key="${escapeXml(cat.key)}" label="${escapeXml(cat.label)}" count="${cat.count}" unique="${cat.uniqueCount}">`,
    );
    const items = manifest.assets.filter((a) => a.category === cat.key);
    for (const item of items) {
      const attrs = [
        `id="${escapeXml(item.name)}"`,
        `name="${escapeXml(item.displayName)}"`,
        item.suggestedFilename ? `cleanFilename="${escapeXml(item.suggestedFilename)}"` : '',
        `group="${escapeXml(item.group)}"`,
        `wave="${item.waveOrder}"`,
        item.assetNumericId !== null ? `base36Id="${item.assetNumericId}"` : '',
        item.revisionSuffix ? `rev="${item.revisionSuffix}"` : '',
        item.wikiMeta ? `owner="${escapeXml(item.wikiMeta.owner)}"` : '',
        item.wikiMeta ? `class="${escapeXml(item.wikiMeta.heroClass)}"` : '',
        item.wikiMeta ? `ability="${escapeXml(item.wikiMeta.abilityName)}"` : '',
        `dims="${item.width}x${item.height}"`,
        `hash="${item.contentHash}"`,
        item.duplicateOf ? `duplicateOf="${escapeXml(item.duplicateOf)}"` : '',
        `path="${escapeXml(item.relativePath)}"`,
      ]
        .filter(Boolean)
        .join(' ');
      lines.push(`    <asset ${attrs} />`);
    }
    lines.push('  </category>');
  }

  lines.push('</maaCatalog>');
  return lines.join('\n');
}

let cachedManifest = buildManifest();

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      assets: cachedManifest.meta.totalAssets,
      unique: cachedManifest.meta.uniqueAssets,
      duplicates: cachedManifest.meta.duplicateCount,
      identified: cachedManifest.meta.identifiedCount,
    });
  });

  app.get('/api/manifest', (_req, res) => {
    res.json(cachedManifest);
  });

  app.get('/api/wiki-catalog', (_req, res) => {
    res.json({
      movesets: HERO_MOVESETS,
      heroBios: HERO_BIOS,
      statusEffects: STATUS_EFFECTS,
      spriteRegistry: SPRITE_REGISTRY,
      verifiedCount: Object.keys(VERIFIED_CATALOG).length,
    });
  });

  app.post('/api/manifest/refresh', (_req, res) => {
    cachedManifest = buildManifest();
    res.json(cachedManifest.meta);
  });

  app.get('/api/export/rename-map.json', (_req, res) => {
    const entries = cachedManifest.assets
      .filter((a) => a.isIdentified && a.suggestedFilename && a.suggestedFilename !== a.name)
      .map((a) => ({
        sourcePath: a.relativePath,
        cleanFilename: a.suggestedFilename,
        category: a.category,
        group: a.group,
        suggestedPath: `Labeled/${a.category}/${a.group.replace(/[^a-zA-Z0-9._ -]+/g, '_')}/${a.suggestedFilename}`,
        displayName: a.displayName,
      }));
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="maa-redux-rename-map.json"');
    res.send(JSON.stringify({ count: entries.length, note: 'Non-destructive mapping from raw Sorted/ files to clean human-readable filenames.', entries }, null, 2));
  });

  app.get('/api/export/catalog.json', (_req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="maa-redux-catalog.json"');
    res.send(JSON.stringify(cachedManifest, null, 2));
  });

  app.get('/api/export/catalog.xml', (_req, res) => {
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="maa-redux-catalog.xml"');
    res.send(buildCatalogXml(cachedManifest));
  });

  app.use(
    '/assets',
    express.static(SORTED_ROOT, {
      maxAge: '1h',
      fallthrough: false,
      dotfiles: 'ignore',
    }),
  );

  app.use(
    '/assets',
    (_err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      res.status(404).json({ error: 'Asset not found' });
    },
  );

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, host: '0.0.0.0', port: PORT },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_ROOT));
    app.use((_req, res) => {
      res.sendFile(path.join(DIST_ROOT, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[MAA Redux Web] Server running at http://0.0.0.0:${PORT} (${cachedManifest.meta.totalAssets} assets, ${cachedManifest.meta.identifiedCount} identified, ${cachedManifest.meta.duplicateCount} duplicates)`,
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
