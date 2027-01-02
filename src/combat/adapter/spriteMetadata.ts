import type { Combatant } from '../../types';

export interface PivotPoint {
  /** Normalized horizontal position inside sprite box (0 = back/left, 1 = front/right before enemy flip) */
  x: number;
  /** Normalized vertical position from top of sprite box (0 = top, 1 = bottom feet) */
  y: number;
}

export interface CharacterSpriteMeta {
  /** Reference idle dimensions (px) used to lock anatomical height across pose swaps */
  idle: { w: number; h: number };
  attack: { w: number; h: number };
  hit: { w: number; h: number };
  /** Target rendered display height for the IDLE pose (px before stage perspective scale) */
  baseHeightPx: number;
  /** Normalized emitter pivots for beams, missiles, chains, and magic casts */
  pivots: {
    hand: PivotPoint;
    chest: PivotPoint;
    shoulder: PivotPoint;
    hitCenter: PivotPoint;
  };
}

/**
 * Reconstructed Sprite Atlas Metadata & Anchor Manifest.
 * Compensates for un-annotated Sprite Database PNGs whose pose crops have different
 * natural pixel dimensions, preventing size-popping and anchoring VFX directly to hands/chest.
 */
export const SPRITE_METADATA: Record<string, CharacterSpriteMeta> = {
  'hero-iron-man': {
    idle: { w: 131, h: 226 },
    attack: { w: 231, h: 194 },
    hit: { w: 105, h: 216 },
    baseHeightPx: 192,
    pivots: {
      hand: { x: 0.94, y: 0.2 },      // outstretched palm on attack.png
      chest: { x: 0.56, y: 0.24 },    // arc reactor Unibeam emitter
      shoulder: { x: 0.48, y: 0.14 }, // shoulder missile pods
      hitCenter: { x: 0.5, y: 0.42 },
    },
  },
  'hero-ghost-rider': {
    idle: { w: 329, h: 280 },
    attack: { w: 403, h: 223 },
    hit: { w: 389, h: 199 },
    baseHeightPx: 210,
    pivots: {
      hand: { x: 0.88, y: 0.28 },     // flaming chain whip tip/hand
      chest: { x: 0.45, y: 0.34 },    // rider torso / stare
      shoulder: { x: 0.42, y: 0.24 },
      hitCenter: { x: 0.52, y: 0.52 },
    },
  },
  'hero-magik': {
    idle: { w: 172, h: 210 },
    attack: { w: 230, h: 185 },
    hit: { w: 218, h: 166 },
    baseHeightPx: 186,
    pivots: {
      hand: { x: 0.84, y: 0.34 },
      chest: { x: 0.5, y: 0.34 },
      shoulder: { x: 0.46, y: 0.24 },
      hitCenter: { x: 0.5, y: 0.46 },
    },
  },
  'hero-rogue': {
    idle: { w: 92, h: 175 },
    attack: { w: 197, h: 99 },
    hit: { w: 132, h: 143 },
    baseHeightPx: 176,
    pivots: {
      hand: { x: 0.86, y: 0.36 },
      chest: { x: 0.5, y: 0.34 },
      shoulder: { x: 0.48, y: 0.22 },
      hitCenter: { x: 0.5, y: 0.45 },
    },
  },
  'hero-deadpool': {
    idle: { w: 134, h: 211 },
    attack: { w: 182, h: 145 },
    hit: { w: 148, h: 175 },
    baseHeightPx: 184,
    pivots: {
      hand: { x: 0.86, y: 0.32 },
      chest: { x: 0.5, y: 0.34 },
      shoulder: { x: 0.48, y: 0.24 },
      hitCenter: { x: 0.5, y: 0.44 },
    },
  },
  'hero-cap-wwii': {
    idle: { w: 143, h: 189 },
    attack: { w: 202, h: 174 },
    hit: { w: 161, h: 182 },
    baseHeightPx: 182,
    pivots: {
      hand: { x: 0.84, y: 0.34 },
      chest: { x: 0.5, y: 0.36 },
      shoulder: { x: 0.46, y: 0.24 },
      hitCenter: { x: 0.5, y: 0.44 },
    },
  },
  'hero-spider-man': {
    idle: { w: 142, h: 109 },
    attack: { w: 150, h: 126 },
    hit: { w: 163, h: 152 },
    baseHeightPx: 132,
    pivots: {
      hand: { x: 0.88, y: 0.32 },
      chest: { x: 0.52, y: 0.42 },
      shoulder: { x: 0.46, y: 0.3 },
      hitCenter: { x: 0.5, y: 0.5 },
    },
  },
  'boss-mephisto': {
    idle: { w: 188, h: 249 },
    attack: { w: 300, h: 243 },
    hit: { w: 254, h: 211 },
    baseHeightPx: 216,
    pivots: {
      hand: { x: 0.88, y: 0.28 },
      chest: { x: 0.5, y: 0.34 },
      shoulder: { x: 0.46, y: 0.22 },
      hitCenter: { x: 0.5, y: 0.44 },
    },
  },
  'boss-loki': {
    idle: { w: 154, h: 240 },
    attack: { w: 280, h: 239 },
    hit: { w: 186, h: 237 },
    baseHeightPx: 204,
    pivots: {
      hand: { x: 0.9, y: 0.34 },
      chest: { x: 0.48, y: 0.36 },
      shoulder: { x: 0.46, y: 0.24 },
      hitCenter: { x: 0.5, y: 0.44 },
    },
  },
  'boss-modok': {
    idle: { w: 161, h: 240 },
    attack: { w: 205, h: 240 },
    hit: { w: 245, h: 240 },
    baseHeightPx: 206,
    pivots: {
      hand: { x: 0.62, y: 0.16 },     // forehead Mind-Blast crystal
      chest: { x: 0.56, y: 0.18 },    // forehead crystal beam origin
      shoulder: { x: 0.6, y: 0.3 },
      hitCenter: { x: 0.5, y: 0.44 },
    },
  },
  'boss-viper': {
    idle: { w: 144, h: 187 },
    attack: { w: 160, h: 154 },
    hit: { w: 136, h: 171 },
    baseHeightPx: 184,
    pivots: {
      hand: { x: 0.9, y: 0.28 },
      chest: { x: 0.5, y: 0.34 },
      shoulder: { x: 0.48, y: 0.22 },
      hitCenter: { x: 0.5, y: 0.44 },
    },
  },
  'boss-whiplash': {
    idle: { w: 150, h: 198 },
    attack: { w: 219, h: 193 },
    hit: { w: 161, h: 197 },
    baseHeightPx: 188,
    pivots: {
      hand: { x: 0.88, y: 0.36 },
      chest: { x: 0.5, y: 0.34 },
      shoulder: { x: 0.46, y: 0.24 },
      hitCenter: { x: 0.5, y: 0.44 },
    },
  },
  'demon-meretrix': {
    idle: { w: 232, h: 258 },
    attack: { w: 220, h: 233 },
    hit: { w: 282, h: 184 },
    baseHeightPx: 196,
    pivots: {
      hand: { x: 0.86, y: 0.3 },
      chest: { x: 0.5, y: 0.4 },
      shoulder: { x: 0.48, y: 0.26 },
      hitCenter: { x: 0.5, y: 0.48 },
    },
  },
};

export function getSpriteMeta(templateId: string): CharacterSpriteMeta | undefined {
  const id = templateId.toLowerCase();
  if (SPRITE_METADATA[id]) return SPRITE_METADATA[id];
  const prefix = Object.keys(SPRITE_METADATA).find((k) => id.startsWith(k + '-'));
  return prefix ? SPRITE_METADATA[prefix] : undefined;
}

/** Natural dimensions (px) of extracted per-ability pose PNGs to lock height across swaps */
export const POSE_DIMENSIONS: Record<string, { w: number; h: number }> = {
  '/sprites/heroes/hero-iron-man/pose_repulsor.png': { w: 231, h: 194 },
  '/sprites/heroes/hero-iron-man/pose_unibeam.png': { w: 135, h: 224 },
  '/sprites/heroes/hero-iron-man/pose_missile.png': { w: 243, h: 194 },
  '/sprites/heroes/hero-iron-man/pose_shield.png': { w: 105, h: 216 },
  '/sprites/heroes/hero-ghost-rider/pose_chain_0.png': { w: 325, h: 244 },
  '/sprites/heroes/hero-ghost-rider/pose_chain_1.png': { w: 375, h: 223 },
  '/sprites/heroes/hero-ghost-rider/pose_highway.png': { w: 377, h: 251 },
  '/sprites/heroes/hero-ghost-rider/pose_burnout.png': { w: 341, h: 200 },
  '/sprites/heroes/hero-ghost-rider/pose_penance.png': { w: 155, h: 233 },
  '/sprites/heroes/hero-magik/pose_slash.png': { w: 186, h: 166 },
  '/sprites/heroes/hero-magik/pose_cast.png': { w: 211, h: 198 },
  '/sprites/enemies/boss-mephisto/pose_cast.png': { w: 279, h: 254 },
  '/sprites/enemies/boss-mephisto/pose_contract.png': { w: 282, h: 243 },
  '/sprites/enemies/boss-loki/pose_spear.png': { w: 440, h: 256 },
  '/sprites/enemies/boss-loki/pose_magic.png': { w: 293, h: 254 },
};

/** Pose-specific emitter overrides measured directly from extracted Sprite Database poses */
const POSE_PIVOTS: Record<string, Partial<CharacterSpriteMeta['pivots']>> = {
  '/sprites/heroes/hero-iron-man/pose_unibeam.png': {
    chest: { x: 0.62, y: 0.23 }, // glowing arc reactor core
  },
  '/sprites/heroes/hero-iron-man/pose_repulsor.png': {
    hand: { x: 0.96, y: 0.19 }, // outstretched open palm
  },
  '/sprites/heroes/hero-iron-man/pose_missile.png': {
    shoulder: { x: 0.8, y: 0.14 }, // open forearm missile pod
    hand: { x: 0.8, y: 0.14 },
  },
  '/sprites/heroes/hero-ghost-rider/pose_chain_1.png': {
    hand: { x: 0.94, y: 0.25 },
  },
  '/sprites/heroes/hero-ghost-rider/pose_penance.png': {
    chest: { x: 0.56, y: 0.18 }, // skull stare
  },
};

/**
 * Returns the exact pixel height a pose image should render at so that swapping
 * between idle / attack / hit / poseUrl preserves anatomical proportions without popping.
 */
export function getNormalizedPoseHeightPx(
  unit: Pick<Combatant, 'templateId' | 'isBoss'>,
  pose: 'idle' | 'attack' | 'hit',
  poseUrl?: string,
): number {
  const meta = getSpriteMeta(unit.templateId);
  if (!meta) return unit.isBoss ? 204 : 184;
  if (poseUrl && POSE_DIMENSIONS[poseUrl]) {
    const dim = POSE_DIMENSIONS[poseUrl];
    const ratio = dim.h / Math.max(1, meta.idle.h);
    const adjusted = Math.min(1.12, Math.max(0.72, ratio));
    return Math.round(meta.baseHeightPx * adjusted);
  }
  if (pose === 'idle') return meta.baseHeightPx;
  const ratio = meta[pose].h / Math.max(1, meta.idle.h);
  const adjusted = Math.min(1.08, Math.max(0.68, ratio));
  return Math.round(meta.baseHeightPx * adjusted);
}

/**
 * Resolves the world-normalized (0..1) emitter position of a unit on the arena canvas
 * accounting for side mirroring (enemies face left), perspective slot scaling, and pose overrides.
 */
export function resolvePivotOnStage(
  unit: Pick<Combatant, 'templateId' | 'side'>,
  slot: { xPct: number; yPct: number; scale: number },
  pivotName: keyof CharacterSpriteMeta['pivots'],
  arenaW: number,
  arenaH: number,
  poseUrl?: string,
): { x: number; y: number } {
  const meta = getSpriteMeta(unit.templateId);
  const poseOverride = poseUrl ? POSE_PIVOTS[poseUrl]?.[pivotName] : undefined;
  const p = poseOverride ?? meta?.pivots[pivotName] ?? { x: 0.72, y: 0.36 };
  const poseDim = poseUrl ? POSE_DIMENSIONS[poseUrl] : undefined;
  const hPx = poseOverride && poseDim && meta
    ? Math.round(meta.baseHeightPx * Math.min(1.12, Math.max(0.72, poseDim.h / Math.max(1, meta.idle.h)))) * slot.scale
    : (meta?.baseHeightPx ?? 186) * slot.scale;
  const wPx = poseOverride && poseDim
    ? (poseDim.w / Math.max(1, poseDim.h)) * hPx
    : meta
      ? (meta.idle.w / Math.max(1, meta.idle.h)) * hPx
      : hPx * 0.72;
  const localX = unit.side === 'enemy' ? 1 - p.x : p.x;
  const dxPx = (localX - 0.5) * wPx;
  const dyPx = (p.y - 1) * hPx;
  return {
    x: slot.xPct / 100 + dxPx / Math.max(1, arenaW),
    y: slot.yPct / 100 + dyPx / Math.max(1, arenaH),
  };
}
