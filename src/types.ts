export type AssetCategory =
  | 'ability_icons'
  | 'advisor_portraits'
  | 'backgrounds'
  | 'agent_heads'
  | 'agent_hair';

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
}

export interface CategorySummary {
  key: AssetCategory;
  label: string;
  shortLabel: string;
  folder: string;
  count: number;
  namedCount: number;
  totalBytes: number;
}

export interface ArchiveMetadata {
  totalAssets: number;
  totalBytes: number;
  categories: CategorySummary[];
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
