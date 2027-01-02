import type { CombatAbility, Combatant } from '../../types';
import type { CharacterSpriteMeta } from '../adapter/spriteMetadata';

export type TimelineMarkerType =
  | 'attack_start'
  | 'motion_step'
  | 'sfx'
  | 'vfx_spawn'
  | 'impact_damage'
  | 'status_apply'
  | 'camera_shake'
  | 'return_pose'
  | 'animation_end';

export interface TimelineMarker {
  frame: number;
  type: TimelineMarkerType;
  hitIndex?: number; // for multi-hit abilities (e.g., Highway to Hell 4 hits, Damnation Chains 2 hits)
}

export interface AbilityTimeline {
  id: string;
  fps: number;
  totalFrames: number;
  emitterPivot: keyof CharacterSpriteMeta['pivots'];
  motionKind: 'melee_dash' | 'ranged_step' | 'cast';
  markers: TimelineMarker[];
}

export function frameToMs(frame: number, fps: number): number {
  return Math.round((frame / Math.max(1, fps)) * 1000);
}

/**
 * Resolves the frame-indexed Animation Event Marker timeline for an ability.
 * Inspired by Godot AnimationPlayer method-call tracks & MAA's attack choreography:
 * Frame 1: Attack begins | Frame 3-4: VFX launch | Frame 6-10: Synchronized hits | Return & End.
 */
export function getAbilityTimeline(
  attacker: Pick<Combatant, 'templateId'>,
  ability: Pick<CombatAbility, 'name' | 'damageType' | 'hits'>,
): AbilityTimeline {
  const tid = attacker.templateId.toLowerCase();
  const name = ability.name.toLowerCase();
  const fps = 24;

  // Support / Buff / Heal abilities
  if (ability.damageType === 'Support') {
    return {
      id: 'support-cast',
      fps,
      totalFrames: 14,
      emitterPivot: 'chest',
      motionKind: 'cast',
      markers: [
        { frame: 1, type: 'attack_start' },
        { frame: 2, type: 'sfx' },
        { frame: 3, type: 'vfx_spawn' },
        { frame: 6, type: 'status_apply' },
        { frame: 10, type: 'return_pose' },
        { frame: 14, type: 'animation_end' },
      ],
    };
  }

  // Iron Man — Repulsor Ray
  if (tid === 'hero-iron-man' && name.includes('repulsor')) {
    return {
      id: 'im-repulsor',
      fps,
      totalFrames: 16,
      emitterPivot: 'hand',
      motionKind: 'ranged_step',
      markers: [
        { frame: 1, type: 'attack_start' },
        { frame: 3, type: 'sfx' },
        { frame: 4, type: 'vfx_spawn' },
        { frame: 7, type: 'impact_damage', hitIndex: 0 },
        { frame: 8, type: 'camera_shake' },
        { frame: 9, type: 'status_apply' },
        { frame: 12, type: 'return_pose' },
        { frame: 16, type: 'animation_end' },
      ],
    };
  }

  // Iron Man — Missile Barrage (rockets fly F3 -> F10, explosions & damage land AT F10!)
  if (tid === 'hero-iron-man' && name.includes('missile')) {
    return {
      id: 'im-missiles',
      fps,
      totalFrames: 20,
      emitterPivot: 'shoulder',
      motionKind: 'ranged_step',
      markers: [
        { frame: 1, type: 'attack_start' },
        { frame: 2, type: 'sfx' },
        { frame: 3, type: 'vfx_spawn' },
        { frame: 10, type: 'impact_damage', hitIndex: 0 },
        { frame: 10, type: 'camera_shake' },
        { frame: 12, type: 'status_apply' },
        { frame: 16, type: 'return_pose' },
        { frame: 20, type: 'animation_end' },
      ],
    };
  }

  // Iron Man — Unibeam (chest reactor charge -> beam -> heavy impact + Unibeam Focus)
  if (tid === 'hero-iron-man' && name.includes('unibeam')) {
    return {
      id: 'im-unibeam',
      fps,
      totalFrames: 19,
      emitterPivot: 'chest',
      motionKind: 'ranged_step',
      markers: [
        { frame: 1, type: 'attack_start' },
        { frame: 3, type: 'sfx' },
        { frame: 5, type: 'vfx_spawn' },
        { frame: 8, type: 'impact_damage', hitIndex: 0 },
        { frame: 8, type: 'camera_shake' },
        { frame: 11, type: 'status_apply' },
        { frame: 15, type: 'return_pose' },
        { frame: 19, type: 'animation_end' },
      ],
    };
  }

  // Ghost Rider — Damnation Chains (2 distinct synchronized hits!)
  if (tid === 'hero-ghost-rider' && name.includes('chain')) {
    return {
      id: 'gr-chains',
      fps,
      totalFrames: 18,
      emitterPivot: 'hand',
      motionKind: 'ranged_step',
      markers: [
        { frame: 1, type: 'attack_start' },
        { frame: 2, type: 'sfx' },
        { frame: 3, type: 'vfx_spawn' },
        { frame: 5, type: 'impact_damage', hitIndex: 0 },
        { frame: 9, type: 'vfx_spawn' },
        { frame: 10, type: 'impact_damage', hitIndex: 1 },
        { frame: 10, type: 'camera_shake' },
        { frame: 12, type: 'status_apply' },
        { frame: 14, type: 'return_pose' },
        { frame: 18, type: 'animation_end' },
      ],
    };
  }

  // Ghost Rider — Highway to Hell (wheelie drive charge across arena + 4 hellfire hits + Soulfire spread!)
  if (tid === 'hero-ghost-rider' && name.includes('highway')) {
    return {
      id: 'gr-highway',
      fps,
      totalFrames: 28,
      emitterPivot: 'hand',
      motionKind: 'melee_dash',
      markers: [
        { frame: 1, type: 'attack_start' },
        { frame: 2, type: 'sfx' },
        { frame: 4, type: 'vfx_spawn' },
        { frame: 8, type: 'impact_damage', hitIndex: 0 },
        { frame: 11, type: 'impact_damage', hitIndex: 1 },
        { frame: 14, type: 'impact_damage', hitIndex: 2 },
        { frame: 17, type: 'impact_damage', hitIndex: 3 },
        { frame: 17, type: 'camera_shake' },
        { frame: 19, type: 'status_apply' },
        { frame: 23, type: 'return_pose' },
        { frame: 28, type: 'animation_end' },
      ],
    };
  }

  // Ghost Rider — Penance Stare (heavy stare judgment!)
  if (tid === 'hero-ghost-rider' && name.includes('penance')) {
    return {
      id: 'gr-penance',
      fps,
      totalFrames: 20,
      emitterPivot: 'chest',
      motionKind: 'cast',
      markers: [
        { frame: 1, type: 'attack_start' },
        { frame: 3, type: 'sfx' },
        { frame: 5, type: 'vfx_spawn' },
        { frame: 9, type: 'impact_damage', hitIndex: 0 },
        { frame: 9, type: 'camera_shake' },
        { frame: 15, type: 'return_pose' },
        { frame: 20, type: 'animation_end' },
      ],
    };
  }

  // Generic multi-hit or single-hit melee/ranged/magic timeline
  const hits = Math.max(1, ability.hits ?? 1);
  const isRanged = ability.damageType === 'Ranged' || ability.damageType === 'Energy';
  const isMagic = ability.damageType === 'Magic' || ability.damageType === 'Psychic';
  const markers: TimelineMarker[] = [
    { frame: 1, type: 'attack_start' },
    { frame: 2, type: 'sfx' },
    { frame: 4, type: 'vfx_spawn' },
  ];
  for (let h = 0; h < hits; h += 1) {
    markers.push({ frame: 7 + h * 2, type: 'impact_damage', hitIndex: h });
  }
  const lastHit = 7 + (hits - 1) * 2;
  markers.push({ frame: lastHit, type: 'camera_shake' });
  markers.push({ frame: lastHit + 2, type: 'status_apply' });
  markers.push({ frame: lastHit + 5, type: 'return_pose' });
  markers.push({ frame: lastHit + 9, type: 'animation_end' });

  return {
    id: `${isMagic ? 'magic' : isRanged ? 'ranged' : 'melee'}-${hits}h`,
    fps,
    totalFrames: lastHit + 9,
    emitterPivot: isRanged || isMagic ? 'hand' : 'chest',
    motionKind: isMagic ? 'cast' : isRanged ? 'ranged_step' : 'melee_dash',
    markers,
  };
}
