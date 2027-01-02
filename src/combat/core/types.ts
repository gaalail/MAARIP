import type { CombatAbility, Combatant, FloatingPopup, StatusEffectKey } from '../../types';

export type VfxKind =
  | 'hellfire_chain'
  | 'hellfire_explosion'
  | 'repulsor_beam'
  | 'missile_barrage'
  | 'slash'
  | 'kinetic_impact'
  | 'arcane_bolt'
  | 'soulfire_blast'
  | 'frost_shard'
  | 'web_shot'
  | 'psychic_wave'
  | 'acid_splash'
  | 'buff_aura'
  | 'heal_ring'
  | 'shield_pulse';

export type StageAtmosphere = 'hellfire' | 'city_night' | 'deck' | 'lab' | 'vault' | 'default';

export interface StageSlot {
  /** Horizontal center as % of arena width */
  xPct: number;
  /** Foot baseline as % from top of arena */
  yPct: number;
  /** Perspective depth scale */
  scale: number;
  /** CSS stacking order */
  zIndex: number;
}

export interface ModifierSnapshot {
  attackMult: number;
  defenseMult: number;
  damageTakenMult: number;
  accuracyDelta: number;
  evasionDelta: number;
  critChanceDelta: number;
  critDamageMult: number;
  ignoreDefense: boolean;
  regenPct: number;
  activeTags: string[];
}

export type CombatDecorator = (unit: Combatant, mod: ModifierSnapshot, context: DecoratorContext) => ModifierSnapshot;

export interface DecoratorContext {
  target?: Combatant;
  ability?: CombatAbility;
  isoAttackBonus?: number;
  isoDefenseBonus?: number;
  isoAccuracyBonus?: number;
  isoEvasionBonus?: number;
}

export type CombatEvent =
  | {
      type: 'motion';
      actorUid: string;
      targetUid?: string;
      kind: 'melee_dash' | 'ranged_step' | 'cast' | 'recoil';
      durationMs: number;
      delayMs?: number;
      poseUrl?: string;
    }
  | {
      type: 'vfx';
      kind: VfxKind;
      fromUid: string;
      toUid: string;
      colorHex: string;
      delayMs?: number;
      durationMs?: number;
      emitterPivot?: 'hand' | 'chest' | 'shoulder' | 'hitCenter';
      flipbookPrefix?: string;
      flipbookFrames?: number;
      flipbookDelayMs?: number;
      beamSpriteUrl?: string;
    }
  | {
      type: 'damage_commit';
      targetUid: string;
      hpAfter: number;
      shieldAfter: number;
      delayMs: number;
    }
  | {
      type: 'popup';
      targetUid: string;
      text: string;
      tone: FloatingPopup['tone'];
      delayMs?: number;
    }
  | {
      type: 'sound';
      kind: 'melee' | 'ranged' | 'energy' | 'crit' | 'block' | 'buff' | 'heal';
      delayMs?: number;
    }
  | {
      type: 'screen_shake';
      intensity: number;
      durationMs: number;
      delayMs?: number;
    }
  | {
      type: 'log';
      message: string;
    };

export interface TelemetryDelta {
  enemiesDefeated: number;
  overkills: number;
  massiveOverkills: number;
  epicOverkills: number;
  oneShots: number;
  dotKills: number;
  counterKills: number;
  damageTaken: number;
  koCount: number;
}

export interface ActionResolution {
  nextUnits: Combatant[];
  events: CombatEvent[];
  telemetryDelta: TelemetryDelta;
  isQuickKeepTurn: boolean;
  grantExtraTurn: boolean;
  totalDurationMs: number;
}

export interface StatusApplication {
  key: StatusEffectKey;
  turns: number;
  value?: number;
  stackDelta?: number;
}
