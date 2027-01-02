import type { CombatAbility, Combatant } from '../../types';
import { getClassMatchup, getCounterClass, STATUS_META } from '../../game/gameData';
import { getUnitAbilityPoseUrl, getUnitBeamUrl, getUnitFlipbook, resolveAbilityVfx } from '../adapter/assetAdapter';
import { frameToMs, getAbilityTimeline } from '../core/animationTimeline';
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
 * Facade layer synchronizing combat resolution with frame-indexed Animation Event Markers.
 * Ensures VFX launch, missile arrival, explosions, beams, damage commits, popups, hit-flashes,
 * recoil, and status applications fire on exact timeline frames.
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
  const timeline = getAbilityTimeline(attacker, ability);
  const vfxSpec = resolveAbilityVfx(attacker, ability);
  const flipbook = getUnitFlipbook(attacker, ability);
  const beamSpriteUrl = getUnitBeamUrl(attacker, ability);
  const primaryPoseUrl = getUnitAbilityPoseUrl(attacker, ability, 0);
  const whipPoseUrl = getUnitAbilityPoseUrl(attacker, ability, 1);

  const firstOf = (type: string) => timeline.markers.find((m) => m.type === type);
  const sfxMs = frameToMs(firstOf('sfx')?.frame ?? 2, timeline.fps);
  const vfxSpawnMs = frameToMs(firstOf('vfx_spawn')?.frame ?? 3, timeline.fps);
  const hitMarkers = timeline.markers.filter((m) => m.type === 'impact_damage');
  const firstHitMs = frameToMs(hitMarkers[0]?.frame ?? 7, timeline.fps);
  const lastHitMs = frameToMs(hitMarkers[hitMarkers.length - 1]?.frame ?? 7, timeline.fps);
  const shakeMs = frameToMs(firstOf('camera_shake')?.frame ?? 8, timeline.fps);
  const statusMs = frameToMs(firstOf('status_apply')?.frame ?? 10, timeline.fps);
  const returnMs = frameToMs(firstOf('return_pose')?.frame ?? 14, timeline.fps);
  const totalDurationMs = Math.max(620, frameToMs(timeline.totalFrames, timeline.fps));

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

  const allLivingOpponents = nextUnits.filter((u) => u.side !== attacker.side && u.hp > 0);

  // Soul charge grant (Magik)
  if (ability.grantsSoulCharge) {
    nextUnits[aIdx] = applyStatusToUnit(nextUnits[aIdx], 'soul_charge', 99, undefined, ability.grantsSoulCharge);
    events.push({ type: 'popup', targetUid: attacker.uid, text: `+${ability.grantsSoulCharge} SOUL`, tone: 'buff', delayMs: statusMs });
  }

  // Critical Intel class shift
  if (ability.shiftToCounterClass && enemyTargets.length > 0) {
    const counter = getCounterClass(enemyTargets[0].combatClass);
    nextUnits[aIdx].combatClass = counter;
    events.push({ type: 'popup', targetUid: attacker.uid, text: `CLASS → ${counter.toUpperCase()}`, tone: 'buff', delayMs: statusMs });
    events.push({ type: 'log', message: `${attacker.name} shifted class to ${counter} via Critical Intel!` });
  }

  let grantExtraTurn = false;
  const followUpQueue: Array<{ targetId: string }> = [];
  const counterQueue: Array<{ defenderId: string }> = [];

  if (ability.damageType === 'Support') {
    events.push({ type: 'motion', actorUid: attacker.uid, kind: 'cast', durationMs: returnMs, poseUrl: primaryPoseUrl });
    events.push({ type: 'sound', kind: 'buff', delayMs: sfxMs });
    if (ability.healRatio || ability.staminaRestoreRatio) {
      events.push({ type: 'sound', kind: 'heal', delayMs: sfxMs + 60 });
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
        emitterPivot: timeline.emitterPivot,
        delayMs: vfxSpawnMs,
        durationMs: 480,
      });
      if (ability.healRatio) {
        const heal = Math.round(nextUnits[rIdx].maxHp * ability.healRatio);
        nextUnits[rIdx].hp = Math.min(nextUnits[rIdx].maxHp, nextUnits[rIdx].hp + heal);
        events.push({ type: 'damage_commit', targetUid: r.uid, hpAfter: nextUnits[rIdx].hp, shieldAfter: nextUnits[rIdx].shield, delayMs: statusMs });
        events.push({ type: 'popup', targetUid: r.uid, text: `+${heal} HP`, tone: 'heal', delayMs: statusMs });
      }
      if (ability.staminaRestoreRatio) {
        const stam = Math.round(nextUnits[rIdx].maxStamina * ability.staminaRestoreRatio);
        nextUnits[rIdx].stamina = Math.min(nextUnits[rIdx].maxStamina, nextUnits[rIdx].stamina + stam);
        events.push({ type: 'popup', targetUid: r.uid, text: `+${stam} STA`, tone: 'buff', delayMs: statusMs + 40 });
      }
      if (ability.effects) {
        for (const eff of ability.effects) {
          if ((eff.target === 'target' || eff.target === 'all_allies') && Math.random() <= eff.chance) {
            nextUnits[rIdx] = applyStatusToUnit(nextUnits[rIdx], eff.key, eff.turns, eff.value);
            events.push({ type: 'damage_commit', targetUid: r.uid, hpAfter: nextUnits[rIdx].hp, shieldAfter: nextUnits[rIdx].shield, delayMs: statusMs });
            events.push({ type: 'popup', targetUid: r.uid, text: STATUS_META[eff.key].short, tone: 'buff', delayMs: statusMs + 60 });
          }
        }
      }
    }
    if (ability.effects) {
      for (const eff of ability.effects) {
        if (eff.target === 'self' && Math.random() <= eff.chance) {
          nextUnits[aIdx] = applyStatusToUnit(nextUnits[aIdx], eff.key, eff.turns, eff.value);
          events.push({ type: 'damage_commit', targetUid: attacker.uid, hpAfter: nextUnits[aIdx].hp, shieldAfter: nextUnits[aIdx].shield, delayMs: statusMs });
          events.push({ type: 'popup', targetUid: attacker.uid, text: STATUS_META[eff.key].short, tone: 'buff', delayMs: statusMs + 40 });
        }
        if (eff.target === 'all_enemies') {
          for (const t of allLivingOpponents) {
            const tIdx = nextUnits.findIndex((u) => u.uid === t.uid);
            if (tIdx >= 0 && Math.random() <= eff.chance) {
              nextUnits[tIdx] = applyStatusToUnit(nextUnits[tIdx], eff.key, eff.turns, eff.value);
              events.push({ type: 'popup', targetUid: t.uid, text: STATUS_META[eff.key].short, tone: 'debuff', delayMs: statusMs + 60 });
            }
          }
        }
      }
    }
    events.push({ type: 'log', message: `${attacker.name} used ${ability.name}${isQuickKeepTurn ? ' (Quick Action)' : ''}.` });
  } else {
    const primaryTarget = enemyTargets[0];
    events.push({
      type: 'motion',
      actorUid: attacker.uid,
      targetUid: primaryTarget?.uid,
      kind: timeline.motionKind,
      durationMs: Math.max(460, returnMs),
      poseUrl: primaryPoseUrl,
    });
    // Multi-pose whip animation (e.g. Ghost Rider Damnation Chains windup -> whip!)
    if (whipPoseUrl && whipPoseUrl !== primaryPoseUrl) {
      events.push({
        type: 'motion',
        actorUid: attacker.uid,
        targetUid: primaryTarget?.uid,
        kind: timeline.motionKind,
        durationMs: Math.max(260, returnMs - vfxSpawnMs),
        delayMs: Math.max(80, vfxSpawnMs - 20),
        poseUrl: whipPoseUrl,
      });
    }

    const soundKind =
      ability.damageType === 'Energy' || ability.damageType === 'Magic' || ability.damageType === 'Psychic'
        ? 'energy'
        : ability.damageType === 'Ranged'
          ? 'ranged'
          : 'melee';
    events.push({ type: 'sound', kind: soundKind, delayMs: sfxMs });

    let soulBoost = 1;
    if (ability.consumesSoulCharges) {
      const sc = nextUnits[aIdx].statuses.find((s) => s.key === 'soul_charge');
      if (sc && sc.stacks) {
        soulBoost = 1 + sc.stacks * 0.25;
        nextUnits[aIdx].statuses = nextUnits[aIdx].statuses.filter((s) => s.key !== 'soul_charge');
        events.push({ type: 'popup', targetUid: attacker.uid, text: `UNLEASH ×${sc.stacks}!`, tone: 'crit', delayMs: sfxMs });
      }
    }

    const hits = Math.max(1, ability.hits ?? 1);
    let anyCrit = false;

    for (const t of enemyTargets) {
      const tIdx = nextUnits.findIndex((u) => u.uid === t.uid);
      if (tIdx < 0) continue;
      const defender = nextUnits[tIdx];
      const wasFullHp = defender.hp === defender.maxHp;
      const matchup = getClassMatchup(nextUnits[aIdx].combatClass, defender.combatClass);

      const atkMod = evaluateModifiers(nextUnits[aIdx], { target: defender, ability });
      const defMod = evaluateModifiers(defender, { target: nextUnits[aIdx], ability });

      const statDelta =
        nextUnits[aIdx].accuracy + atkMod.accuracyDelta - (defender.evasion + defMod.evasionDelta);
      const hitChance = ability.trueStrike ? 1 : Math.min(0.99, Math.max(0.62, 0.88 + statDelta * 0.005));

      // Schedule VFX spawn on exact vfx_spawn marker, and flipbook impact ON the exact impact marker!
      const vfxDuration = Math.max(360, lastHitMs - vfxSpawnMs + 220);
      events.push({
        type: 'vfx',
        kind: vfxSpec.kind,
        fromUid: attacker.uid,
        toUid: t.uid,
        colorHex: vfxSpec.colorHex,
        emitterPivot: timeline.emitterPivot,
        delayMs: vfxSpawnMs,
        durationMs: vfxDuration,
        flipbookPrefix: flipbook?.prefix,
        flipbookFrames: flipbook?.frames,
        flipbookDelayMs: firstHitMs,
        beamSpriteUrl,
      });

      if (!ability.trueStrike && Math.random() > hitChance) {
        events.push({ type: 'popup', targetUid: t.uid, text: 'EVADED!', tone: 'miss', delayMs: firstHitMs });
        events.push({ type: 'log', message: `${defender.name} evaded ${attacker.name}'s ${ability.name}!` });
        continue;
      }

      if (ability.boonBuster) {
        const before = nextUnits[tIdx].statuses.length;
        nextUnits[tIdx].statuses = nextUnits[tIdx].statuses.filter((s) => s.isDebuff || s.category === 'heroic');
        if (nextUnits[tIdx].statuses.length < before) {
          events.push({ type: 'popup', targetUid: t.uid, text: 'BUFFS REMOVED', tone: 'debuff', delayMs: firstHitMs + 50 });
        }
      }

      if (ability.absorbClass) {
        nextUnits[aIdx].combatClass = defender.combatClass;
        events.push({ type: 'popup', targetUid: attacker.uid, text: `ABSORBED ${defender.combatClass.toUpperCase()}`, tone: 'buff', delayMs: statusMs });
        events.push({ type: 'log', message: `${attacker.name} absorbed ${defender.name}'s ${defender.combatClass} class!` });
      }

      const critChance = Math.min(0.85, Math.max(0.08, 0.14 + atkMod.critChanceDelta));
      const hpBeforeAttack = nextUnits[tIdx].hp;
      let totalDmg = 0;

      // Distribute each hit onto its synchronized Animation Event Marker frame!
      for (let h = 0; h < hits; h += 1) {
        const hitFrame = hitMarkers[h]?.frame ?? (hitMarkers[0]?.frame ?? 7) + h * 2;
        const hitMs = frameToMs(hitFrame, timeline.fps);
        const isCrit = Math.random() < critChance;
        if (isCrit) anyCrit = true;

        const effectiveDef =
          ability.ignoreDefense || atkMod.ignoreDefense
            ? defender.defense * 0.2
            : defender.defense * defMod.defenseMult;
        const raw = nextUnits[aIdx].attack * ability.power * soulBoost * atkMod.attackMult * (0.92 + Math.random() * 0.16);
        const mitigated = Math.max(12, raw - effectiveDef * 0.42);
        const hitDmg = Math.round(mitigated * defMod.damageTakenMult * (isCrit ? atkMod.critDamageMult : 1));
        totalDmg += hitDmg;

        if (nextUnits[tIdx].shield > 0) {
          const absorbed = Math.min(nextUnits[tIdx].shield, hitDmg);
          nextUnits[tIdx].shield -= absorbed;
          nextUnits[tIdx].hp = Math.max(0, nextUnits[tIdx].hp - (hitDmg - absorbed));
          if (absorbed > 0) events.push({ type: 'sound', kind: 'block', delayMs: hitMs });
        } else {
          nextUnits[tIdx].hp = Math.max(0, nextUnits[tIdx].hp - hitDmg);
        }

        events.push({
          type: 'motion',
          actorUid: t.uid,
          kind: 'recoil',
          durationMs: 220,
          delayMs: hitMs,
        });
        events.push({
          type: 'damage_commit',
          targetUid: t.uid,
          hpAfter: nextUnits[tIdx].hp,
          shieldAfter: nextUnits[tIdx].shield,
          delayMs: hitMs,
        });
        events.push({
          type: 'popup',
          targetUid: t.uid,
          text: isCrit ? `CRIT ${hitDmg}!` : `-${hitDmg}`,
          tone: isCrit ? 'crit' : 'damage',
          delayMs: hitMs,
        });
      }

      const rawOverkill = totalDmg - hpBeforeAttack;
      if (defender.side === 'ally') delta.damageTaken += Math.min(hpBeforeAttack, totalDmg);

      if (hpBeforeAttack > 0 && nextUnits[tIdx].hp === 0) {
        if (defender.side === 'enemy') {
          delta.enemiesDefeated += 1;
          if (wasFullHp) {
            delta.oneShots += 1;
            events.push({ type: 'popup', targetUid: t.uid, text: 'ONE SHOT!', tone: 'overkill', delayMs: lastHitMs + 70 });
          }
          const overRatio = rawOverkill / Math.max(1, defender.maxHp);
          if (overRatio >= 1.15) {
            delta.epicOverkills += 1;
            events.push({ type: 'popup', targetUid: t.uid, text: 'EPIC OVERKILL!', tone: 'overkill', delayMs: lastHitMs + 100 });
          } else if (overRatio >= 0.6) {
            delta.massiveOverkills += 1;
            events.push({ type: 'popup', targetUid: t.uid, text: 'MASSIVE OVERKILL!', tone: 'overkill', delayMs: lastHitMs + 100 });
          } else if (overRatio >= 0.3) {
            delta.overkills += 1;
            events.push({ type: 'popup', targetUid: t.uid, text: 'OVERKILL!', tone: 'overkill', delayMs: lastHitMs + 100 });
          }
        } else {
          delta.koCount += 1;
        }
      }

      events.push({
        type: 'screen_shake',
        intensity: anyCrit || attacker.templateId === 'hero-ghost-rider' ? 7 : 4,
        durationMs: anyCrit ? 240 : 150,
        delayMs: shakeMs,
      });

      if (matchup.passiveName && attacker.side === 'ally' && matchup.relation === 'strong') {
        events.push({ type: 'popup', targetUid: attacker.uid, text: matchup.passiveName.toUpperCase(), tone: 'buff', delayMs: statusMs });
      }

      if (ability.staminaDrainRatio && nextUnits[tIdx].hp > 0) {
        const drained = Math.round(nextUnits[tIdx].maxStamina * ability.staminaDrainRatio);
        nextUnits[tIdx].stamina = Math.max(0, nextUnits[tIdx].stamina - drained);
        nextUnits[aIdx].stamina = Math.min(nextUnits[aIdx].maxStamina, nextUnits[aIdx].stamina + Math.round(drained * 0.5));
      }

      // Single-target effects
      if (ability.effects && nextUnits[tIdx].hp > 0) {
        for (const eff of ability.effects) {
          if (eff.target === 'target' && Math.random() <= eff.chance) {
            nextUnits[tIdx] = applyStatusToUnit(nextUnits[tIdx], eff.key, eff.turns, eff.value);
            events.push({ type: 'popup', targetUid: t.uid, text: STATUS_META[eff.key].short, tone: 'debuff', delayMs: statusMs });
          }
        }
      }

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

    // FIX: Apply `all_enemies` effects (e.g., Ghost Rider's Highway to Hell Soulfire & Iron Man's Burning)
    // to ALL living opponents even when the primary attack target is single-target!
    if (ability.effects) {
      for (const eff of ability.effects) {
        if (eff.target === 'all_enemies') {
          for (const opp of allLivingOpponents) {
            const oIdx = nextUnits.findIndex((u) => u.uid === opp.uid);
            if (oIdx >= 0 && nextUnits[oIdx].hp > 0 && Math.random() <= eff.chance) {
              nextUnits[oIdx] = applyStatusToUnit(nextUnits[oIdx], eff.key, eff.turns, eff.value);
              events.push({ type: 'popup', targetUid: opp.uid, text: STATUS_META[eff.key].short, tone: 'debuff', delayMs: statusMs });
            }
          }
        }
        if (eff.target === 'self' && Math.random() <= eff.chance) {
          nextUnits[aIdx] = applyStatusToUnit(nextUnits[aIdx], eff.key, eff.turns, eff.value);
          events.push({ type: 'popup', targetUid: attacker.uid, text: STATUS_META[eff.key].short, tone: 'buff', delayMs: statusMs });
        }
      }
    }

    if (anyCrit) events.push({ type: 'sound', kind: 'crit', delayMs: firstHitMs });
    events.push({ type: 'log', message: `${attacker.name} used ${ability.name}.` });
  }

  // Scrapper Follow-Up Attacks (scheduled cleanly after primary hits!)
  for (const fu of followUpQueue) {
    const tIdx = nextUnits.findIndex((u) => u.uid === fu.targetId && u.hp > 0);
    if (tIdx >= 0) {
      const fuDmg = Math.max(14, Math.round(attacker.attack * 0.52));
      nextUnits[tIdx].hp = Math.max(0, nextUnits[tIdx].hp - fuDmg);
      if (nextUnits[tIdx].hp === 0 && nextUnits[tIdx].side === 'enemy') delta.enemiesDefeated += 1;
      const fuDelay = lastHitMs + 140;
      events.push({ type: 'vfx', kind: 'slash', fromUid: attacker.uid, toUid: fu.targetId, colorHex: '#fbbf24', emitterPivot: 'hand', delayMs: fuDelay, durationMs: 320 });
      events.push({ type: 'damage_commit', targetUid: fu.targetId, hpAfter: nextUnits[tIdx].hp, shieldAfter: nextUnits[tIdx].shield, delayMs: fuDelay + 60 });
      events.push({ type: 'popup', targetUid: fu.targetId, text: `FOLLOW-UP -${fuDmg}`, tone: 'crit', delayMs: fuDelay + 60 });
      events.push({ type: 'log', message: `${attacker.name} triggered a Follow-Up Attack!` });
    }
  }

  // Infiltrator Counter-Attacks
  for (const ct of counterQueue) {
    const dIdx = nextUnits.findIndex((u) => u.uid === ct.defenderId && u.hp > 0);
    if (dIdx >= 0 && nextUnits[aIdx].hp > 0) {
      const cDmg = Math.max(12, Math.round(nextUnits[dIdx].attack * 0.45));
      nextUnits[aIdx].hp = Math.max(0, nextUnits[aIdx].hp - cDmg);
      if (nextUnits[aIdx].hp === 0 && nextUnits[aIdx].side === 'enemy') {
        delta.enemiesDefeated += 1;
        delta.counterKills += 1;
      }
      const cDelay = lastHitMs + 200;
      events.push({ type: 'vfx', kind: 'kinetic_impact', fromUid: ct.defenderId, toUid: attacker.uid, colorHex: '#38bdf8', emitterPivot: 'hand', delayMs: cDelay, durationMs: 320 });
      events.push({ type: 'damage_commit', targetUid: attacker.uid, hpAfter: nextUnits[aIdx].hp, shieldAfter: nextUnits[aIdx].shield, delayMs: cDelay + 60 });
      events.push({ type: 'popup', targetUid: attacker.uid, text: `COUNTER -${cDmg}`, tone: 'damage', delayMs: cDelay + 60 });
      events.push({ type: 'log', message: `${nextUnits[dIdx].name} countered with Combat Reflexes!` });
    }
  }

  if (grantExtraTurn) {
    events.push({ type: 'popup', targetUid: attacker.uid, text: 'EXTRA TURN', tone: 'buff', delayMs: statusMs + 60 });
    events.push({ type: 'log', message: `${attacker.name} triggered Tactical Maneuvers — extra turn!` });
  } else {
    nextUnits[aIdx].extraTurns = 0;
  }

  return {
    nextUnits,
    events,
    telemetryDelta: delta,
    isQuickKeepTurn,
    grantExtraTurn,
    totalDurationMs: Math.max(totalDurationMs, lastHitMs + (followUpQueue.length || counterQueue.length ? 360 : 220)),
  };
}
