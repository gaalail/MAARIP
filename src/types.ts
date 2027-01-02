export type AssetCategory =
  | 'ability_icons'
  | 'advisor_portraits'
  | 'backgrounds'
  | 'agent_heads'
  | 'agent_hair';

export type ReleaseWaveKey =
  | 'wave_1_launch'
  | 'wave_2_early'
  | 'wave_3_mid'
  | 'wave_4_transition'
  | 'wave_5_s2'
  | 'wave_6_late'
  | 'special_named';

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

export type AppView = 'vault' | 'creator' | 'loadout' | 'archive';
