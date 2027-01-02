import type { CombatAbility, Combatant, StatusEffectKey } from '../../types';
import { getClassMatchup, STATUS_META } from '../../game/gameData';
import type { CombatDecorator, DecoratorContext, ModifierSnapshot } from './types';

function createBaseSnapshot(): ModifierSnapshot {
  return {
    attackMult: 1,
    defenseMult: 1,
    damageTakenMult: 1,
    accuracyDelta: 0,
    evasionDelta: 0,
    critChanceDelta: 0,
    critDamageMult: 1.5,
    ignoreDefense: false,
    regenPct: 0,
    activeTags: [],
  };
}

/** Decorator 1: Equipped ISO-8 stat modulation (agent or future hero E-Iso/A-Iso) */
const isoDecorator: CombatDecorator = (unit, mod, ctx) => {
  if (!unit.isAgent) return mod;
  const totalBonus =
    (ctx.isoAttackBonus ?? 0) +
    (ctx.isoDefenseBonus ?? 0) +
    (ctx.isoAccuracyBonus ?? 0) +
    (ctx.isoEvasionBonus ?? 0);
  if (totalBonus > 0) {
    mod.activeTags.push('ISO-8 Boost');
  }
  return mod;
};

/** Decorator 2: Authentic MAA Class Matchup & Passive traits */
const classPassiveDecorator: CombatDecorator = (unit, mod, ctx) => {
  if (!ctx.target) return mod;
  const matchup = getClassMatchup(unit.combatClass, ctx.target.combatClass);
  if (matchup.relation === 'strong') {
    mod.attackMult *= 1.15;
    mod.accuracyDelta += matchup.accuracyBonus;
    mod.critChanceDelta += 0.08;
    if (matchup.passiveName) mod.activeTags.push(matchup.passiveName);
  } else if (matchup.relation === 'weak') {
    mod.attackMult *= 0.9;
    mod.accuracyDelta += matchup.accuracyBonus;
  }
  return mod;
};

/** Decorator 3: Hero-specific passive abilities inspired by MAA Wiki */
const heroPassiveDecorator: CombatDecorator = (unit, mod, ctx) => {
  if (unit.templateId === 'hero-ghost-rider') {
    // Spirit of Vengeance: bonus damage against enemies afflicted with Sin or Burning/Soulfire
    const sinOrFire = ctx.target?.statuses.some(
      (s) => s.key === 'sin' || s.key === 'burning' || s.key === 'soulfire',
    );
    if (sinOrFire) {
      mod.attackMult *= 1.25;
      mod.critChanceDelta += 0.14;
      mod.activeTags.push('Spirit of Vengeance');
    }
    if (unit.hp / Math.max(1, unit.maxHp) < 0.5) {
      mod.attackMult *= 1.15;
      mod.activeTags.push('Hell Hath No Fury');
    }
  } else if (unit.templateId === 'hero-iron-man') {
    if (unit.shield > 0) {
      mod.critChanceDelta += 0.08;
      mod.activeTags.push('Arc Reactor');
    }
  } else if (unit.templateId === 'hero-deadpool') {
    mod.regenPct += 0.05;
    mod.activeTags.push('Healing Factor');
  } else if (unit.templateId === 'hero-spider-man') {
    mod.evasionDelta += 14;
    mod.activeTags.push('Spider-Sense');
  } else if (unit.templateId === 'hero-magik') {
    const sc = unit.statuses.find((s) => s.key === 'soul_charge');
    if (sc && sc.stacks) {
      mod.attackMult *= 1 + sc.stacks * 0.06;
      mod.activeTags.push(`Soul Charge ×${sc.stacks}`);
    }
  } else if (unit.templateId === 'hero-cap-wwii') {
    mod.defenseMult *= 1.12;
    mod.activeTags.push('Living Legend');
  }
  return mod;
};

/** Decorator 4: Composable Active Status Effects (buffs, debuffs, heroic effects) */
const statusEffectDecorator: CombatDecorator = (unit, mod) => {
  for (const st of unit.statuses) {
    switch (st.key) {
      case 'focused':
        mod.accuracyDelta += 14;
        mod.critChanceDelta += 0.18;
        mod.activeTags.push('Focused');
        break;
      case 'enraged':
        mod.attackMult *= 1.24;
        mod.activeTags.push('Enraged');
        break;
      case 'strengthened':
        mod.attackMult *= 1.18;
        mod.activeTags.push('Strengthened');
        break;
      case 'spirit_of_vengeance':
        mod.attackMult *= 1.22;
        mod.critChanceDelta += 0.12;
        mod.activeTags.push('Spirit of Vengeance');
        break;
      case 'unibeam_focus':
        mod.attackMult *= 1.25;
        mod.critDamageMult += 0.25;
        mod.ignoreDefense = true;
        mod.activeTags.push('Unibeam Focus');
        break;
      case 'great_power':
        mod.attackMult *= 1.2;
        mod.evasionDelta += 10;
        mod.activeTags.push('Great Power');
        break;
      case 'shield_guard':
        mod.damageTakenMult *= 0.78;
        mod.activeTags.push('Shield Guard');
        break;
      case 'combat_reflexes':
        mod.evasionDelta += 10;
        mod.activeTags.push('Combat Reflexes');
        break;
      case 'weakened':
        mod.attackMult *= 0.76;
        mod.activeTags.push('Weakened');
        break;
      case 'exposed':
        mod.damageTakenMult *= 1.28;
        mod.defenseMult *= 0.8;
        mod.activeTags.push('Exposed');
        break;
      case 'sin':
        mod.damageTakenMult *= 1.18;
        mod.activeTags.push('Sin');
        break;
      case 'soulfire':
        mod.damageTakenMult *= 1.12;
        mod.defenseMult *= 0.88;
        mod.activeTags.push('Soulfire');
        break;
      case 'lock_on':
        mod.evasionDelta -= 18;
        mod.damageTakenMult *= 1.14;
        mod.activeTags.push('Lock-On');
        break;
      case 'dizzy':
        mod.accuracyDelta -= 18;
        mod.evasionDelta -= 22;
        mod.activeTags.push('Dizzy');
        break;
      case 'webbed':
      case 'chilled':
        mod.evasionDelta -= 22;
        mod.activeTags.push(st.key === 'webbed' ? 'Webbed' : 'Chilled');
        break;
      case 'regenerating':
        mod.regenPct += 0.08;
        mod.activeTags.push('Regenerating');
        break;
      default:
        break;
    }
  }
  return mod;
};

const DECORATOR_PIPELINE: CombatDecorator[] = [
  isoDecorator,
  classPassiveDecorator,
  heroPassiveDecorator,
  statusEffectDecorator,
];

/** Runs the full decorator stack for a combatant against an optional target/ability */
export function evaluateModifiers(unit: Combatant, context: DecoratorContext = {}): ModifierSnapshot {
  return DECORATOR_PIPELINE.reduce(
    (snapshot, decorate) => decorate(unit, snapshot, context),
    createBaseSnapshot(),
  );
}

/** Pure helper to apply or refresh a status effect on a Combatant */
export function applyStatusToUnit(
  unit: Combatant,
  key: StatusEffectKey,
  turns: number,
  value?: number,
  stackDelta = 1,
): Combatant {
  const meta = STATUS_META[key];
  const existing = unit.statuses.find((s) => s.key === key);
  if (key === 'soul_charge') {
    const nextStacks = Math.min(5, (existing?.stacks ?? 0) + stackDelta);
    return {
      ...unit,
      statuses: [
        ...unit.statuses.filter((s) => s.key !== key),
        { key, label: meta.label, turns: 99, isDebuff: false, category: 'heroic', stacks: nextStacks },
      ],
    };
  }
  const addedShield = key === 'shielded' ? Math.round(unit.maxHp * (value ?? 0.25)) : 0;
  return {
    ...unit,
    shield: unit.shield + addedShield,
    statuses: [
      ...unit.statuses.filter((s) => s.key !== key),
      { key, label: meta.label, turns, isDebuff: meta.isDebuff, category: meta.category, value },
    ],
  };
}

/** Pure hit chance & base damage estimation (used by AI scoring and combat resolver) */
export function estimateDamage(
  attacker: Combatant,
  defender: Combatant,
  ability: CombatAbility,
): { expectedDmg: number; hitChance: number; critChance: number; atkMod: ModifierSnapshot; defMod: ModifierSnapshot } {
  const atkMod = evaluateModifiers(attacker, { target: defender, ability });
  const defMod = evaluateModifiers(defender, { target: attacker, ability });

  const statDelta =
    attacker.accuracy + atkMod.accuracyDelta - (defender.evasion + defMod.evasionDelta);
  const hitChance = ability.trueStrike
    ? 1
    : Math.min(0.99, Math.max(0.62, 0.88 + statDelta * 0.005));

  const critChance = Math.min(0.85, Math.max(0.08, 0.14 + atkMod.critChanceDelta));
  const rawAttack = attacker.attack * ability.power * atkMod.attackMult;
  const effectiveDefense =
    atkMod.ignoreDefense || ability.ignoreDefense ? defender.defense * 0.2 : defender.defense * defMod.defenseMult;
  const mitigated = Math.max(12, rawAttack - effectiveDefense * 0.42);
  const expectedDmg = Math.round(mitigated * defMod.damageTakenMult * (ability.hits ?? 1));

  return { expectedDmg, hitChance, critChance, atkMod, defMod };
}
