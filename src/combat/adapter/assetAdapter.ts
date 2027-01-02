import type { CombatAbility, Combatant } from '../../types';
import type { StageAtmosphere, StageSlot, VfxKind } from '../core/types';

export const HERO_SPRITE_KEYS = new Set([
  'hero-iron-man',
  'hero-mockingbird',
  'hero-cap-wwii',
  'hero-spider-man',
  'hero-daredevil',
  'hero-beast',
  'hero-magik',
  'hero-deadpool',
  'hero-rogue',
  'hero-mrf',
  'hero-ghost-rider',
]);

export const ENEMY_SPRITE_KEYS = [
  'hydra-soldier',
  'hydra-burner',
  'hydra-pyro',
  'hydra-cannon',
  'hydra-officer',
  'aim-guard',
  'aim-phys',
  'aim-bio',
  'aim-mgr',
  'aim-res',
  'jotun-warrior',
  'jotun-ice',
  'raft-bruiser',
  'raft-infil',
  'dr-sent-1',
  'dr-sent-2',
  'boss-viper',
  'boss-whiplash',
  'boss-zemo',
  'boss-modok',
  'boss-loki',
  'mini-ironclad',
  'mini-pa',
  'boss-abomination',
  'boss-mephisto',
  'demon-meretrix',
];

export const EFFECT_ICON_FILES = new Set([
  'bleeding',
  'internal_bleeding',
  'burning',
  'soulfire',
  'chilled',
  'stunned',
  'lock_on',
  'dizzy',
  'exposed',
  'webbed',
  'weakened',
  'sin',
  'focused',
  'enraged',
  'follow_up',
  'combat_reflexes',
  'tactical_maneuvers',
  'strengthened',
  'spirit_of_vengeance',
  'quick_action',
  'psychic_attack',
  'high_crits',
  'ignore_defense',
  'melt_armor',
]);

/** Official flipbook VFX packs bundled directly from Sprite Database character sheets */
export const BUNDLE_FLIPBOOKS: Record<string, { prefix: string; frames: number }> = {
  'hero-ghost-rider': {
    prefix: '/sprites/heroes/hero-ghost-rider/vfx_explosion_',
    frames: 8,
  },
  'hero-iron-man': {
    prefix: '/sprites/heroes/hero-iron-man/vfx_burst_',
    frames: 6,
  },
  'hero-magik': {
    prefix: '/sprites/heroes/hero-magik/vfx_flame_',
    frames: 6,
  },
  'boss-mephisto': {
    prefix: '/sprites/enemies/boss-mephisto/vfx_soulfire_',
    frames: 8,
  },
  'boss-loki': {
    prefix: '/sprites/enemies/boss-loki/vfx_impact_',
    frames: 5,
  },
};

/** Official directional beam sprites extracted directly from Sprite Database sheets */
export const BUNDLE_BEAMS: Record<string, string> = {
  'hero-iron-man': '/sprites/heroes/hero-iron-man/vfx_unibeam_beam.png',
  'boss-modok': '/sprites/enemies/boss-modok/vfx_beam_0.png',
};

/** Authentic per-ability pose sequences extracted directly from Sprite Database sheets */
export function getUnitAbilityPoseUrl(
  unit: Pick<Combatant, 'templateId'>,
  ability: Pick<CombatAbility, 'name' | 'damageType'>,
  step: 0 | 1 = 0,
): string | undefined {
  const id = unit.templateId.toLowerCase();
  const ab = ability.name.toLowerCase();

  if (id === 'hero-iron-man') {
    if (ab.includes('unibeam')) return '/sprites/heroes/hero-iron-man/pose_unibeam.png';
    if (ab.includes('missile')) return '/sprites/heroes/hero-iron-man/pose_missile.png';
    if (ab.includes('shield') || ab.includes('deflector')) return '/sprites/heroes/hero-iron-man/pose_shield.png';
    return '/sprites/heroes/hero-iron-man/pose_repulsor.png';
  }
  if (id === 'hero-ghost-rider') {
    if (ab.includes('highway')) return '/sprites/heroes/hero-ghost-rider/pose_highway.png';
    if (ab.includes('penance')) return '/sprites/heroes/hero-ghost-rider/pose_penance.png';
    if (ab.includes('burn')) return '/sprites/heroes/hero-ghost-rider/pose_burnout.png';
    if (ab.includes('chain')) {
      return step === 0
        ? '/sprites/heroes/hero-ghost-rider/pose_chain_0.png'
        : '/sprites/heroes/hero-ghost-rider/pose_chain_1.png';
    }
    return '/sprites/heroes/hero-ghost-rider/pose_chain_1.png';
  }
  if (id === 'hero-magik') {
    if (ability.damageType === 'Melee' || ab.includes('sword') || ab.includes('slash')) {
      return '/sprites/heroes/hero-magik/pose_slash.png';
    }
    return '/sprites/heroes/hero-magik/pose_cast.png';
  }
  if (id.startsWith('boss-mephisto')) {
    if (ab.includes('contract') || ab.includes('bind') || ab.includes('deal')) {
      return '/sprites/enemies/boss-mephisto/pose_contract.png';
    }
    return '/sprites/enemies/boss-mephisto/pose_cast.png';
  }
  if (id.startsWith('boss-loki')) {
    if (ability.damageType === 'Melee' || ab.includes('spear') || ab.includes('gungnir')) {
      return '/sprites/enemies/boss-loki/pose_spear.png';
    }
    return '/sprites/enemies/boss-loki/pose_magic.png';
  }
  return undefined;
}

export const PRELOAD_ABILITY_POSES: Record<string, string[]> = {
  'hero-iron-man': [
    '/sprites/heroes/hero-iron-man/pose_repulsor.png',
    '/sprites/heroes/hero-iron-man/pose_unibeam.png',
    '/sprites/heroes/hero-iron-man/pose_missile.png',
    '/sprites/heroes/hero-iron-man/pose_shield.png',
    '/sprites/heroes/hero-iron-man/vfx_repulsor_beam.png',
    '/sprites/heroes/hero-iron-man/vfx_repulsor_bolt.png',
    '/sprites/heroes/hero-iron-man/vfx_unibeam_beam.png',
  ],
  'hero-ghost-rider': [
    '/sprites/heroes/hero-ghost-rider/pose_chain_0.png',
    '/sprites/heroes/hero-ghost-rider/pose_chain_1.png',
    '/sprites/heroes/hero-ghost-rider/pose_highway.png',
    '/sprites/heroes/hero-ghost-rider/pose_burnout.png',
    '/sprites/heroes/hero-ghost-rider/pose_penance.png',
    '/sprites/heroes/hero-ghost-rider/vfx_firewall_0.png',
    '/sprites/heroes/hero-ghost-rider/vfx_firewall_1.png',
    '/sprites/heroes/hero-ghost-rider/vfx_firewall_2.png',
    '/sprites/heroes/hero-ghost-rider/vfx_firewall_3.png',
    '/sprites/heroes/hero-ghost-rider/vfx_firewall_4.png',
    '/sprites/heroes/hero-ghost-rider/vfx_firewall_5.png',
  ],
  'hero-magik': [
    '/sprites/heroes/hero-magik/pose_slash.png',
    '/sprites/heroes/hero-magik/pose_cast.png',
    '/sprites/heroes/hero-magik/vfx_wave_0.png',
    '/sprites/heroes/hero-magik/vfx_wave_1.png',
    '/sprites/heroes/hero-magik/vfx_wave_2.png',
  ],
  'boss-mephisto': [
    '/sprites/enemies/boss-mephisto/pose_cast.png',
    '/sprites/enemies/boss-mephisto/pose_contract.png',
  ],
  'boss-loki': [
    '/sprites/enemies/boss-loki/pose_spear.png',
    '/sprites/enemies/boss-loki/pose_magic.png',
  ],
};

export function getUnitFlipbook(
  unit: Pick<Combatant, 'templateId'>,
  ability?: Pick<CombatAbility, 'name'>,
): { prefix: string; frames: number } | undefined {
  const id = unit.templateId.toLowerCase();
  const ab = ability?.name.toLowerCase() ?? '';
  if (id === 'hero-ghost-rider' && (ab.includes('penance') || ab.includes('burn') || ab.includes('highway'))) {
    return { prefix: '/sprites/heroes/hero-ghost-rider/vfx_firewall_', frames: 6 };
  }
  if (id === 'hero-magik' && (ab.includes('hell') || ab.includes('wave') || ab.includes('slash'))) {
    return { prefix: '/sprites/heroes/hero-magik/vfx_wave_', frames: 3 };
  }
  const exact = BUNDLE_FLIPBOOKS[id];
  if (exact) return exact;
  const prefixMatch = Object.keys(BUNDLE_FLIPBOOKS).find((k) => id.startsWith(k + '-'));
  return prefixMatch ? BUNDLE_FLIPBOOKS[prefixMatch] : undefined;
}

export function getUnitBeamUrl(
  unit: Pick<Combatant, 'templateId'>,
  ability?: Pick<CombatAbility, 'name' | 'damageType'>,
): string | undefined {
  const id = unit.templateId.toLowerCase();
  const ab = ability?.name.toLowerCase() ?? '';
  if (id === 'hero-iron-man') {
    if (ab.includes('missile')) return undefined; // missiles use arcing projectile volley
    if (ab.includes('unibeam')) return '/sprites/heroes/hero-iron-man/vfx_unibeam_beam.png'; // RED CHEST LASER!
    if (ab.includes('repulsor')) return '/sprites/heroes/hero-iron-man/vfx_repulsor_beam.png'; // WHITE PALM BEAM!
    return undefined;
  }
  if (id.startsWith('boss-modok')) {
    if (ab.includes('laser') || ab.includes('ray')) return '/sprites/enemies/boss-modok/vfx_laser_0.png';
    return BUNDLE_BEAMS['boss-modok'];
  }
  return undefined;
}

export function getUnitSpriteUrl(
  unit: Pick<Combatant, 'side' | 'templateId'>,
  pose: 'idle' | 'attack' | 'hit',
): string | null {
  if (unit.side === 'ally' && HERO_SPRITE_KEYS.has(unit.templateId)) {
    return `/sprites/heroes/${unit.templateId}/${pose}.png`;
  }
  if (unit.side === 'enemy') {
    const id = unit.templateId.toLowerCase();
    const matched = ENEMY_SPRITE_KEYS.find((k) => id === k || id.startsWith(k + '-'));
    if (matched) return `/sprites/enemies/${matched}/${pose}.png`;
  }
  return null;
}

export function getEffectIconUrl(nameOrKey: string): string | null {
  const norm = nameOrKey.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  return EFFECT_ICON_FILES.has(norm) ? `/sprites/effects/${norm}.png` : null;
}

/**
 * Staggered 2.5D side-view formation matching classic Marvel: Avengers Alliance.
 * Coordinates are % of the arena canvas so every background frames full-body units on its floor plane.
 */
export function getFormationSlots(side: 'ally' | 'enemy', count: number): StageSlot[] {
  if (side === 'ally') {
    if (count === 1) {
      return [{ xPct: 26, yPct: 79, scale: 1.06, zIndex: 14 }];
    }
    if (count === 2) {
      return [
        { xPct: 21, yPct: 70, scale: 0.94, zIndex: 12 },
        { xPct: 30, yPct: 84, scale: 1.05, zIndex: 16 },
      ];
    }
    return [
      { xPct: 16, yPct: 68, scale: 0.9, zIndex: 11 },
      { xPct: 30, yPct: 76, scale: 1.02, zIndex: 14 },
      { xPct: 20, yPct: 88, scale: 1.08, zIndex: 17 },
    ];
  }
  // Enemy formation mirrors allies on the right half
  if (count === 1) {
    return [{ xPct: 74, yPct: 79, scale: 1.08, zIndex: 14 }];
  }
  if (count === 2) {
    return [
      { xPct: 70, yPct: 84, scale: 1.06, zIndex: 16 },
      { xPct: 81, yPct: 70, scale: 0.94, zIndex: 12 },
    ];
  }
  if (count === 3) {
    return [
      { xPct: 70, yPct: 76, scale: 1.04, zIndex: 14 },
      { xPct: 83, yPct: 68, scale: 0.9, zIndex: 11 },
      { xPct: 80, yPct: 88, scale: 1.08, zIndex: 17 },
    ];
  }
  return Array.from({ length: count }, (_, idx) => ({
    xPct: idx % 2 === 0 ? 70 : 83,
    yPct: 66 + (idx / Math.max(1, count - 1)) * 22,
    scale: 0.9 + (idx / Math.max(1, count - 1)) * 0.16,
    zIndex: 11 + idx,
  }));
}

/** Visual scale override so large bosses & crouched sprites sit proportionally on the floor */
export function getSpriteScaleBias(unit: Combatant): number {
  const id = unit.templateId.toLowerCase();
  if (id === 'hero-ghost-rider') return 1.24; // wide bike/chain bounding box
  if (id === 'hero-spider-man') return 0.88; // crouched pose
  if (id === 'boss-mephisto') return 1.22;
  if (id === 'boss-abomination') return 1.26;
  if (id === 'boss-modok') return 1.18;
  if (id === 'boss-loki') return 1.14;
  if (id.startsWith('demon-meretrix')) return 1.06;
  if (unit.isBoss) return 1.16;
  return 1;
}

/** Classify an ability into a concrete VFX sequence for the canvas renderer */
export function resolveAbilityVfx(
  attacker: Combatant,
  ability: CombatAbility,
): { kind: VfxKind; colorHex: string; motionKind: 'melee_dash' | 'ranged_step' | 'cast' } {
  const name = ability.name.toLowerCase();
  const tid = attacker.templateId.toLowerCase();

  if (ability.damageType === 'Support') {
    if (ability.healRatio) return { kind: 'heal_ring', colorHex: '#34d399', motionKind: 'cast' };
    if (ability.effects?.some((e) => e.key === 'shielded' || e.key === 'shield_guard')) {
      return { kind: 'shield_pulse', colorHex: '#38bdf8', motionKind: 'cast' };
    }
    return { kind: 'buff_aura', colorHex: '#fbbf24', motionKind: 'cast' };
  }

  // Hero & boss signature VFX
  if (tid === 'hero-ghost-rider') {
    if (name.includes('highway')) {
      return { kind: 'hellfire_explosion', colorHex: '#f97316', motionKind: 'melee_dash' };
    }
    if (name.includes('chain')) {
      return { kind: 'hellfire_chain', colorHex: '#fb923c', motionKind: 'ranged_step' };
    }
    return { kind: 'hellfire_explosion', colorHex: '#f97316', motionKind: 'cast' };
  }
  if (tid === 'boss-mephisto' || name.includes('soulfire') || name.includes('contract')) {
    return { kind: 'soulfire_blast', colorHex: '#ef4444', motionKind: 'cast' };
  }
  if (name.includes('missile') || name.includes('rocket') || name.includes('barrage')) {
    return { kind: 'missile_barrage', colorHex: '#f59e0b', motionKind: 'ranged_step' };
  }
  if (name.includes('repulsor') || name.includes('unibeam') || name.includes('beam') || name.includes('laser')) {
    return { kind: 'repulsor_beam', colorHex: '#38bdf8', motionKind: 'ranged_step' };
  }
  if (name.includes('web')) {
    return { kind: 'web_shot', colorHex: '#e2e8f0', motionKind: 'ranged_step' };
  }
  if (name.includes('ice') || name.includes('frost') || name.includes('chill')) {
    return { kind: 'frost_shard', colorHex: '#67e8f9', motionKind: 'ranged_step' };
  }
  if (ability.damageType === 'Psychic' || name.includes('mind') || name.includes('psionic')) {
    return { kind: 'psychic_wave', colorHex: '#c084fc', motionKind: 'cast' };
  }
  if (ability.damageType === 'Magic' || name.includes('hex') || name.includes('soul') || name.includes('eldritch')) {
    return { kind: 'arcane_bolt', colorHex: '#a855f7', motionKind: 'cast' };
  }
  if (name.includes('acid') || name.includes('poison') || name.includes('bio')) {
    return { kind: 'acid_splash', colorHex: '#84cc16', motionKind: 'ranged_step' };
  }
  if (ability.damageType === 'Ranged') {
    return { kind: 'repulsor_beam', colorHex: '#facc15', motionKind: 'ranged_step' };
  }
  if (ability.damageType === 'Energy') {
    return { kind: 'repulsor_beam', colorHex: '#60a5fa', motionKind: 'ranged_step' };
  }
  if (name.includes('slash') || name.includes('sword') || name.includes('claw') || name.includes('katana') || name.includes('baton')) {
    return { kind: 'slash', colorHex: '#f8fafc', motionKind: 'melee_dash' };
  }
  return { kind: 'kinetic_impact', colorHex: attacker.accentHex || '#fbbf24', motionKind: 'melee_dash' };
}

/** Determine subtle atmospheric particle style from the mission arena background */
export function inferStageAtmosphere(backgroundFile: string): StageAtmosphere {
  const f = backgroundFile.toLowerCase();
  if (f.includes('5pq') || f.includes('5pp') || f.includes('5pr') || f.includes('hell')) return 'hellfire';
  if (f.includes('boa') || f.includes('bar') || f.includes('atl')) return 'deck';
  if (f.includes('dng') || f.includes('aim') || f.includes('asg')) return 'lab';
  if (f.includes('37s') || f.includes('raft') || f.includes('vault')) return 'vault';
  if (f.includes('3ci') || f.includes('1m3') || f.includes('1jk') || f.includes('2xk')) return 'city_night';
  return 'default';
}
