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
  | 'agent_hair';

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
];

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
      const override = ASSET_OVERRIDES[filename];
      const fallbackMeta = defaultGroupForCategory(cfg.key, filename, wave.order);

      const stem = filename.replace(/\.[^.]+$/, '');
      const relPath = `${cfg.folder}/${filename}`;
      const encodedUrl = `/assets/${cfg.folder
        .split('/')
        .map(encodeURIComponent)
        .join('/')}/${encodeURIComponent(filename)}`;

      const item: AssetItem = {
        id: `${cfg.key}:${filename}`,
        name: filename,
        displayName: override?.displayName ?? stem,
        category: cfg.key,
        relativePath: `Sorted/${relPath}`,
        url: encodedUrl,
        format: ext.replace('.', '').toUpperCase(),
        sizeBytes: buf.length,
        width,
        height,
        isNamed: parsed.isNamed || Boolean(override),
        assetNumericId: parsed.assetNumericId,
        prefix: parsed.prefix,
        revisionSuffix: parsed.revisionSuffix,
        waveKey: wave.key,
        waveOrder: wave.order,
        waveLabel: wave.label,
        group: override?.group ?? fallbackMeta.group,
        notes: override?.notes ?? fallbackMeta.notes,
        contentHash,
        duplicateOf: null,
        isIdentified: Boolean(override),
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
      folder: `Sorted/${cfg.folder}`,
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
        `group="${escapeXml(item.group)}"`,
        `wave="${item.waveOrder}"`,
        item.assetNumericId !== null ? `base36Id="${item.assetNumericId}"` : '',
        item.revisionSuffix ? `rev="${item.revisionSuffix}"` : '',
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

  app.post('/api/manifest/refresh', (_req, res) => {
    cachedManifest = buildManifest();
    res.json(cachedManifest.meta);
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
