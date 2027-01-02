import type { CombatAbility, Combatant } from '../../types';
import { getClassMatchup } from '../../game/gameData';
import { estimateDamage } from './decorators';

export interface AiDecision {
  ability: CombatAbility;
  targetUid: string;
  score: number;
}

/**
 * Tactical AI inspired by godot-tbs-framework:
 * Evaluates every usable ability × target pairing by class advantage,
 * lethal kill bonus, AoE efficiency, status synergy, and ally triage.
 */
export function chooseTacticalAction(actor: Combatant, units: Combatant[]): AiDecision | null {
  const usable = actor.abilities.filter(
    (a) =>
      (actor.cooldowns[a.id] ?? 0) === 0 &&
      actor.stamina >= a.staminaCost &&
      !(a.isQuickAction && actor.usedQuickActionThisTurn),
  );
  if (usable.length === 0) return null;

  const opponents = units.filter((u) => u.side !== actor.side && u.hp > 0);
  const allies = units.filter((u) => u.side === actor.side && u.hp > 0);

  let best: AiDecision | null = null;

  for (const ability of usable) {
    if (ability.target === 'self' || ability.target === 'ally' || ability.target === 'all_allies') {
      const lowestAlly = [...allies].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (!lowestAlly) continue;
      let score = 28;
      if (ability.isQuickAction) score += 26;
      if (ability.healRatio) {
        const missingPct = 1 - lowestAlly.hp / lowestAlly.maxHp;
        score += missingPct > 0.35 ? 68 : missingPct > 0.15 ? 30 : 8;
      }
      if (ability.staminaRestoreRatio && actor.stamina / actor.maxStamina < 0.45) {
        score += 42;
      }
      if (ability.effects?.some((e) => !actor.statuses.some((s) => s.key === e.key))) {
        score += 22;
      }
      const targetUid = ability.target === 'ally' ? lowestAlly.uid : actor.uid;
      if (!best || score > best.score) best = { ability, targetUid, score };
      continue;
    }

    if (ability.target === 'all_enemies') {
      let score = 0;
      for (const opp of opponents) {
        const { expectedDmg, hitChance } = estimateDamage(actor, opp, ability);
        score += expectedDmg * hitChance * 0.42;
        if (expectedDmg >= opp.hp) score += 38;
        if (getClassMatchup(actor.combatClass, opp.combatClass).relation === 'strong') score += 16;
      }
      if (opponents.length >= 2) score += 24;
      if (ability.isQuickAction) score += 25;
      if (ability.cooldown > 0) score += 12;
      const anchor = opponents[0];
      if (anchor && (!best || score > best.score)) best = { ability, targetUid: anchor.uid, score };
      continue;
    }

    // Single target attack
    for (const opp of opponents) {
      const { expectedDmg, hitChance, critChance } = estimateDamage(actor, opp, ability);
      let score = expectedDmg * hitChance * (1 + critChance * 0.4);
      if (expectedDmg >= opp.hp) score += 65; // lethal priority
      const matchup = getClassMatchup(actor.combatClass, opp.combatClass);
      if (matchup.relation === 'strong') score += 24;
      if (ability.isQuickAction) score += 30;
      if (ability.boonBuster && opp.statuses.some((s) => !s.isDebuff)) score += 22;
      if (ability.effects?.some((e) => e.key === 'sin' || e.key === 'burning' || e.key === 'stunned')) {
        score += 18;
      }
      if (actor.templateId === 'hero-ghost-rider' && opp.statuses.some((s) => s.key === 'sin' || s.key === 'burning')) {
        if (ability.name.toLowerCase().includes('penance')) score += 45;
      }
      if (ability.cooldown > 0 && actor.hp / actor.maxHp < 0.7) score += 10;
      if (!best || score > best.score) best = { ability, targetUid: opp.uid, score };
    }
  }

  return best;
}
