import type { CombatAbility, Combatant } from '../../types';
import { getClassMatchup, getCounterClass, STATUS_META } from '../../game/gameData';
import { getUnitBeamUrl, getUnitFlipbook, resolveAbilityVfx } from '../adapter/assetAdapter';
import { applyStatusToUnit, evaluateModifiers } from '../core/decorators';
import type { ActionResolution, CombatEvent, TelemetryDelta } from '../core/types';

function emptyDelta(): TelemetryDelta {
  return {
    enemiesDefeated: 0,
    overkills: 0,
    massiveOverkills: 0,
    epicOverkills: 0,
    oneShots: 0,
    dotKills: 0,
    counterKills: 0,
    damageTaken: 0,
    koCount: 0,
  };
}

/**
 * Facade layer inspired by vogitcode/Tactical-RPG & gdquest-demos/godot-open-rpg:
 * Computes pure turn resolution and emits an ordered CombatEvent queue for the
 * async visual presentation layer (motions, VFX canvas, flipbooks, popups, audio).
 */
export function resolveAbilityAction(
  units: Combatant[],
  attackerUid: string,
  ability: CombatAbility,
  targetUid?: string,
): ActionResolution | null {
  const attacker = units.find((u) => u.uid === attackerUid && u.hp > 0);
  if (!attacker) return null;

  const nextUnits: Combatant[] = units.map((u) => ({
    ...u,
    cooldowns: { ...u.cooldowns },
    statuses: u.statuses.map((s) => ({ ...s })),
  }));
  const aIdx = nextUnits.findIndex((u) => u.uid === attackerUid);
  if (aIdx < 0) return null;

  const events: CombatEvent[] = [];
  const delta = emptyDelta();

  nextUnits[aIdx].stamina = Math.max(0, nextUnits[aIdx].stamina - ability.staminaCost);
  if (ability.cooldown > 0) {
    nextUnits[aIdx].cooldowns[ability.id] = ability.cooldown + 1;
  }

  const isQuickKeepTurn = Boolean(ability.isQuickAction && !attacker.usedQuickActionThisTurn);
  if (ability.isQuickAction) {
    nextUnits[aIdx].usedQuickActionThisTurn = true;
  }

  const allyTargets =
    ability.target === 'self'
      ? [nextUnits[aIdx]]
      : ability.target === 'all_allies'
        ? nextUnits.filter((u) => u.side === attacker.side && u.hp > 0)
        : ability.target === 'ally'
          ? nextUnits.filter((u) => u.uid === (targetUid ?? attackerUid) && u.hp > 0)
          : [];

  const enemyTargets =
    ability.target === 'all_enemies'
      ? nextUnits.filter((u) => u.side !== attacker.side && u.hp > 0)
      : ability.target === 'enemy'
        ? nextUnits.filter((u) => u.uid === targetUid && u.hp > 0)
        : [];

  const vfxSpec = resolveAbilityVfx(attacker, ability);
  const flipbook = getUnitFlipbook(attacker, ability);
  const beamSpriteUrl = getUnitBeamUrl(attacker, ability);

  // Soul charge grant (Magik)
  if (ability.grantsSoulCharge) {
    nextUnits[aIdx] = applyStatusToUnit(
      nextUnits[aIdx],
      'soul_charge',
      99,
      undefined,
      ability.grantsSoulCharge,
    );
    events.push({
      type: 'popup',
      targetUid: attacker.uid,
      text: `+${ability.grantsSoulCharge} SOUL`,
      tone: 'buff',
    });
  }

  // Critical Intel class shift
  if (ability.shiftToCounterClass && enemyTargets.length > 0) {
    const counter = getCounterClass(enemyTargets[0].combatClass);
    nextUnits[aIdx].combatClass = counter;
    events.push({
      type: 'popup',
      targetUid: attacker.uid,
      text: `CLASS → ${counter.toUpperCase()}`,
      tone: 'buff',
    });
    events.push({
      type: 'log',
      message: `${attacker.name} shifted class to ${counter} via Critical Intel!`,
    });
  }

  let grantExtraTurn = false;
  const followUpQueue: Array<{ targetId: string }> = [];
  const counterQueue: Array<{ defenderId: string }> = [];

  if (ability.damageType === 'Support') {
    events.push({ type: 'motion', actorUid: attacker.uid, kind: 'cast', durationMs: 420 });
    events.push({ type: 'sound', kind: 'buff' });
    if (ability.healRatio || ability.staminaRestoreRatio) {
      events.push({ type: 'sound', kind: 'heal', delayMs: 80 });
    }
    const receivers = allyTargets.length > 0 ? allyTargets : [nextUnits[aIdx]];
    for (const r of receivers) {
      const rIdx = nextUnits.findIndex((u) => u.uid === r.uid);
      if (rIdx < 0) continue;
      events.push({
        type: 'vfx',
        kind: vfxSpec.kind,
        fromUid: attacker.uid,
        toUid: r.uid,
        colorHex: vfxSpec.colorHex,
      });
      if (ability.healRatio) {
        const heal = Math.round(nextUnits[rIdx].maxHp * ability.healRatio);
        nextUnits[rIdx].hp = Math.min(nextUnits[rIdx].maxHp, nextUnits[rIdx].hp + heal);
        events.push({ type: 'popup', targetUid: r.uid, text: `+${heal} HP`, tone: 'heal', delayMs: 120 });
      }
      if (ability.staminaRestoreRatio) {
        const stam = Math.round(nextUnits[rIdx].maxStamina * ability.staminaRestoreRatio);
        nextUnits[rIdx].stamina = Math.min(nextUnits[rIdx].maxStamina, nextUnits[rIdx].stamina + stam);
        events.push({ type: 'popup', targetUid: r.uid, text: `+${stam} STA`, tone: 'buff', delayMs: 160 });
      }
      if (ability.effects) {
        for (const eff of ability.effects) {
          if ((eff.target === 'target' || eff.target === 'all_allies') && Math.random() <= eff.chance) {
            nextUnits[rIdx] = applyStatusToUnit(nextUnits[rIdx], eff.key, eff.turns, eff.value);
            events.push({
              type: 'popup',
              targetUid: r.uid,
              text: STATUS_META[eff.key].short,
              tone: 'buff',
              delayMs: 190,
            });
          }
        }
      }
    }
    if (ability.effects) {
      for (const eff of ability.effects) {
        if (eff.target === 'self' && Math.random() <= eff.chance) {
          nextUnits[aIdx] = applyStatusToUnit(nextUnits[aIdx], eff.key, eff.turns, eff.value);
          events.push({
            type: 'popup',
            targetUid: attacker.uid,
            text: STATUS_META[eff.key].short,
            tone: 'buff',
            delayMs: 150,
          });
        }
        if (eff.target === 'all_enemies') {
          for (const t of enemyTargets) {
            const tIdx = nextUnits.findIndex((u) => u.uid === t.uid);
            if (tIdx >= 0 && Math.random() <= eff.chance) {
              nextUnits[tIdx] = applyStatusToUnit(nextUnits[tIdx], eff.key, eff.turns, eff.value);
              events.push({
                type: 'popup',
                targetUid: t.uid,
                text: STATUS_META[eff.key].short,
                tone: 'debuff',
                delayMs: 190,
              });
            }
          }
        }
      }
    }
    events.push({
      type: 'log',
      message: `${attacker.name} used ${ability.name}${isQuickKeepTurn ? ' (Quick Action)' : ''}.`,
    });
  } else {
    const primaryTarget = enemyTargets[0];
    events.push({
      type: 'motion',
      actorUid: attacker.uid,
      targetUid: primaryTarget?.uid,
      kind: vfxSpec.motionKind,
      durationMs: vfxSpec.motionKind === 'melee_dash' ? 520 : 420,
    });
    const soundKind =
      ability.damageType === 'Energy' || ability.damageType === 'Magic' || ability.damageType === 'Psychic'
        ? 'energy'
        : ability.damageType === 'Ranged'
          ? 'ranged'
          : 'melee';
    events.push({ type: 'sound', kind: soundKind });

    // Soul charge consumption (Magik's Unleash Hell)
    let soulBoost = 1;
    if (ability.consumesSoulCharges) {
      const sc = nextUnits[aIdx].statuses.find((s) => s.key === 'soul_charge');
      if (sc && sc.stacks) {
        soulBoost = 1 + sc.stacks * 0.25;
        nextUnits[aIdx].statuses = nextUnits[aIdx].statuses.filter((s) => s.key !== 'soul_charge');
        events.push({
          type: 'popup',
          targetUid: attacker.uid,
          text: `UNLEASH ×${sc.stacks}!`,
          tone: 'crit',
        });
      }
    }

    const impactDelay = vfxSpec.motionKind === 'melee_dash' ? 190 : 140;
    const hits = ability.hits ?? 1;
    let anyCrit = false;

    for (const t of enemyTargets) {
      const tIdx = nextUnits.findIndex((u) => u.uid === t.uid);
      if (tIdx < 0) continue;
      const defender = nextUnits[tIdx];
      const wasFullHp = defender.hp === defender.maxHp;
      const matchup = getClassMatchup(nextUnits[aIdx].combatClass, defender.combatClass);

      // Evaluate decorator chains (ISO-8 → Class Passive → Hero Passive → Status Effects)
      const atkMod = evaluateModifiers(nextUnits[aIdx], { target: defender, ability });
      const defMod = evaluateModifiers(defender, { target: nextUnits[aIdx], ability });

      const statDelta =
        nextUnits[aIdx].accuracy + atkMod.accuracyDelta - (defender.evasion + defMod.evasionDelta);
      const hitChance = ability.trueStrike ? 1 : Math.min(0.99, Math.max(0.62, 0.88 + statDelta * 0.005));

      events.push({
        type: 'vfx',
        kind: vfxSpec.kind,
        fromUid: attacker.uid,
        toUid: t.uid,
        colorHex: vfxSpec.colorHex,
        delayMs: 50,
        flipbookPrefix: flipbook?.prefix,
        flipbookFrames: flipbook?.frames,
        beamSpriteUrl,
      });

      if (!ability.trueStrike && Math.random() > hitChance) {
        events.push({ type: 'popup', targetUid: t.uid, text: 'EVADED!', tone: 'miss', delayMs: impactDelay });
        events.push({
          type: 'log',
          message: `${defender.name} evaded ${attacker.name}'s ${ability.name}!`,
        });
        continue;
      }

      // Boon Buster strips non-heroic buffs
      if (ability.boonBuster) {
        const before = nextUnits[tIdx].statuses.length;
        nextUnits[tIdx].statuses = nextUnits[tIdx].statuses.filter(
          (s) => s.isDebuff || s.category === 'heroic',
        );
        if (nextUnits[tIdx].statuses.length < before) {
          events.push({
            type: 'popup',
            targetUid: t.uid,
            text: 'BUFFS REMOVED',
            tone: 'debuff',
            delayMs: impactDelay + 40,
          });
        }
      }

      // Rogue Absorb Power copies target class
      if (ability.absorbClass) {
        nextUnits[aIdx].combatClass = defender.combatClass;
        events.push({
          type: 'popup',
          targetUid: attacker.uid,
          text: `ABSORBED ${defender.combatClass.toUpperCase()}`,
          tone: 'buff',
          delayMs: impactDelay + 40,
        });
        events.push({
          type: 'log',
          message: `${attacker.name} absorbed ${defender.name}'s ${defender.combatClass} class!`,
        });
      }

      const critChance = Math.min(0.85, Math.max(0.08, 0.14 + atkMod.critChanceDelta));
      let totalDmg = 0;
      let targetCrit = false;

      for (let h = 0; h < hits; h += 1) {
        const isCrit = Math.random() < critChance;
        if (isCrit) {
          targetCrit = true;
          anyCrit = true;
        }
        const effectiveDef =
          ability.ignoreDefense || atkMod.ignoreDefense
            ? defender.defense * 0.2
            : defender.defense * defMod.defenseMult;
        const raw = nextUnits[aIdx].attack * ability.power * soulBoost * atkMod.attackMult * (0.92 + Math.random() * 0.16);
        const mitigated = Math.max(12, raw - effectiveDef * 0.42);
        const hitDmg = Math.round(mitigated * defMod.damageTakenMult * (isCrit ? atkMod.critDamageMult : 1));
        totalDmg += hitDmg;
      }

      const hpBeforeKill = nextUnits[tIdx].hp;
      if (nextUnits[tIdx].shield > 0) {
        const absorbed = Math.min(nextUnits[tIdx].shield, totalDmg);
        nextUnits[tIdx].shield -= absorbed;
        const leftover = totalDmg - absorbed;
        nextUnits[tIdx].hp = Math.max(0, nextUnits[tIdx].hp - leftover);
        if (absorbed > 0) events.push({ type: 'sound', kind: 'block', delayMs: impactDelay });
      } else {
        nextUnits[tIdx].hp = Math.max(0, nextUnits[tIdx].hp - totalDmg);
      }

      const rawOverkill = totalDmg - hpBeforeKill;
      if (defender.side === 'ally') delta.damageTaken += Math.min(hpBeforeKill, totalDmg);

      if (hpBeforeKill > 0 && nextUnits[tIdx].hp === 0) {
        if (defender.side === 'enemy') {
          delta.enemiesDefeated += 1;
          if (wasFullHp) {
            delta.oneShots += 1;
            events.push({ type: 'popup', targetUid: t.uid, text: 'ONE SHOT!', tone: 'overkill', delayMs: impactDelay + 60 });
          }
          const overRatio = rawOverkill / Math.max(1, defender.maxHp);
          if (overRatio >= 1.15) {
            delta.epicOverkills += 1;
            events.push({ type: 'popup', targetUid: t.uid, text: 'EPIC OVERKILL!', tone: 'overkill', delayMs: impactDelay + 90 });
          } else if (overRatio >= 0.6) {
            delta.massiveOverkills += 1;
            events.push({ type: 'popup', targetUid: t.uid, text: 'MASSIVE OVERKILL!', tone: 'overkill', delayMs: impactDelay + 90 });
          } else if (overRatio >= 0.3) {
            delta.overkills += 1;
            events.push({ type: 'popup', targetUid: t.uid, text: 'OVERKILL!', tone: 'overkill', delayMs: impactDelay + 90 });
          }
        } else {
          delta.koCount += 1;
        }
      }

      events.push({ type: 'motion', actorUid: t.uid, kind: 'recoil', durationMs: 280 });
      events.push({
        type: 'screen_shake',
        intensity: targetCrit || attacker.templateId === 'hero-ghost-rider' ? 7 : 3,
        durationMs: targetCrit ? 220 : 140,
        delayMs: impactDelay,
      });
      events.push({
        type: 'popup',
        targetUid: t.uid,
        text: targetCrit ? `CRIT ${totalDmg}!` : `-${totalDmg}`,
        tone: targetCrit ? 'crit' : 'damage',
        delayMs: impactDelay,
      });

      if (matchup.passiveName && attacker.side === 'ally' && matchup.relation === 'strong') {
        events.push({
          type: 'popup',
          targetUid: attacker.uid,
          text: matchup.passiveName.toUpperCase(),
          tone: 'buff',
          delayMs: impactDelay + 50,
        });
      }

      if (ability.staminaDrainRatio && nextUnits[tIdx].hp > 0) {
        const drained = Math.round(nextUnits[tIdx].maxStamina * ability.staminaDrainRatio);
        nextUnits[tIdx].stamina = Math.max(0, nextUnits[tIdx].stamina - drained);
        nextUnits[aIdx].stamina = Math.min(nextUnits[aIdx].maxStamina, nextUnits[aIdx].stamina + Math.round(drained * 0.5));
      }

      if (ability.effects && nextUnits[tIdx].hp > 0) {
        for (const eff of ability.effects) {
          if ((eff.target === 'target' || eff.target === 'all_enemies') && Math.random() <= eff.chance) {
            nextUnits[tIdx] = applyStatusToUnit(nextUnits[tIdx], eff.key, eff.turns, eff.value);
            events.push({
              type: 'popup',
              targetUid: t.uid,
              text: STATUS_META[eff.key].short,
              tone: 'debuff',
              delayMs: impactDelay + 70,
            });
          }
        }
      }

      // Authentic MAA Class Passives
      const hasFollowUpBuff = nextUnits[aIdx].statuses.some((s) => s.key === 'follow_up');
      if ((matchup.triggerFollowUp || hasFollowUpBuff) && nextUnits[tIdx].hp > 0) {
        if (Math.random() < (matchup.triggerFollowUp ? 0.55 : 0.7)) {
          followUpQueue.push({ targetId: t.uid });
        }
      }

      const defMatchup = getClassMatchup(defender.combatClass, nextUnits[aIdx].combatClass);
      const hasReflexBuff = nextUnits[tIdx].statuses.some((s) => s.key === 'combat_reflexes');
      if ((defMatchup.triggerCounterOnDefender || hasReflexBuff) && nextUnits[tIdx].hp > 0 && Math.random() < 0.35) {
        counterQueue.push({ defenderId: t.uid });
      }

      if (matchup.triggerExtraTurn && nextUnits[aIdx].extraTurns < 1) {
        grantExtraTurn = true;
        nextUnits[aIdx].extraTurns = 1;
      }

      if (nextUnits[tIdx].combatClass === 'Bruiser' && nextUnits[tIdx].hp > 0) {
        nextUnits[tIdx] = applyStatusToUnit(nextUnits[tIdx], 'enraged', 2);
      }
      if (nextUnits[tIdx].combatClass === 'Blaster' && nextUnits[aIdx].combatClass === 'Tactician' && nextUnits[aIdx].hp > 0) {
        nextUnits[aIdx] = applyStatusToUnit(nextUnits[aIdx], 'focused', 2);
      }
    }

    if (ability.effects) {
      for (const eff of ability.effects) {
        if (eff.target === 'self' && Math.random() <= eff.chance) {
          nextUnits[aIdx] = applyStatusToUnit(nextUnits[aIdx], eff.key, eff.turns, eff.value);
          events.push({
            type: 'popup',
            targetUid: attacker.uid,
            text: STATUS_META[eff.key].short,
            tone: 'buff',
            delayMs: impactDelay + 60,
          });
        }
      }
    }

    if (anyCrit) events.push({ type: 'sound', kind: 'crit', delayMs: impactDelay });
    events.push({ type: 'log', message: `${attacker.name} used ${ability.name}.` });
  }

  // Scrapper Follow-Up Attacks
  for (const fu of followUpQueue) {
    const tIdx = nextUnits.findIndex((u) => u.uid === fu.targetId && u.hp > 0);
    if (tIdx >= 0) {
      const fuDmg = Math.max(14, Math.round(attacker.attack * 0.52));
      nextUnits[tIdx].hp = Math.max(0, nextUnits[tIdx].hp - fuDmg);
      if (nextUnits[tIdx].hp === 0 && nextUnits[tIdx].side === 'enemy') delta.enemiesDefeated += 1;
      events.push({
        type: 'vfx',
        kind: 'slash',
        fromUid: attacker.uid,
        toUid: fu.targetId,
        colorHex: '#fbbf24',
        delayMs: 320,
      });
      events.push({
        type: 'popup',
        targetUid: fu.targetId,
        text: `FOLLOW-UP -${fuDmg}`,
        tone: 'crit',
        delayMs: 340,
      });
      events.push({ type: 'log', message: `${attacker.name} triggered a Follow-Up Attack!` });
    }
  }

  // Infiltrator Counter-Attacks (Spider's Trap kills!)
  for (const ct of counterQueue) {
    const dIdx = nextUnits.findIndex((u) => u.uid === ct.defenderId && u.hp > 0);
    if (dIdx >= 0 && nextUnits[aIdx].hp > 0) {
      const cDmg = Math.max(12, Math.round(nextUnits[dIdx].attack * 0.45));
      nextUnits[aIdx].hp = Math.max(0, nextUnits[aIdx].hp - cDmg);
      if (nextUnits[aIdx].hp === 0 && nextUnits[aIdx].side === 'enemy') {
        delta.enemiesDefeated += 1;
        delta.counterKills += 1;
      }
      events.push({
        type: 'vfx',
        kind: 'kinetic_impact',
        fromUid: ct.defenderId,
        toUid: attacker.uid,
        colorHex: '#38bdf8',
        delayMs: 380,
      });
      events.push({
        type: 'popup',
        targetUid: attacker.uid,
        text: `COUNTER -${cDmg}`,
        tone: 'damage',
        delayMs: 400,
      });
      events.push({
        type: 'log',
        message: `${nextUnits[dIdx].name} countered with Combat Reflexes!`,
      });
    }
  }

  if (grantExtraTurn) {
    events.push({ type: 'popup', targetUid: attacker.uid, text: 'EXTRA TURN', tone: 'buff', delayMs: 260 });
    events.push({
      type: 'log',
      message: `${attacker.name} triggered Tactical Maneuvers — extra turn!`,
    });
  } else {
    nextUnits[aIdx].extraTurns = 0;
  }

  return {
    nextUnits,
    events,
    telemetryDelta: delta,
    isQuickKeepTurn,
    grantExtraTurn,
  };
}
