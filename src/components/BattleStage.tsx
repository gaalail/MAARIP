import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  FastForward,
  Flag,
  Play,
  RotateCcw,
  Shield,
  Star,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type {
  AgentConfig,
  AssetItem,
  BossRouletteOption,
  CombatAbility,
  Combatant,
  FloatingPopup,
  GameSaveState,
  MissionDefinition,
  ScoreBreakdownItem,
  WikiHeroMoveset,
  WikiStatusEffect,
} from '../types';
import {
  assetAbilityUrl,
  assetAdvisorUrl,
  assetBgUrl,
  computeAgentIsoBonus,
  GEAR_BY_ID,
  getClassMatchup,
  HERO_BY_ID,
  ISO_BY_ID,
  STATUS_META,
} from '../game/gameData';
import {
  playAttack,
  playBlock,
  playBuff,
  playClick,
  playCrit,
  playDefeat,
  playHeal,
  playTurn,
  playVictory,
  setSoundMuted,
} from '../game/audio';
import { getClassMeta, renderAgentToCanvas } from '../utils/format';
import { ClassIcon } from './ClassIcon';
import {
  BUNDLE_BEAMS,
  BUNDLE_FLIPBOOKS,
  getEffectIconUrl,
  getFormationSlots,
  getSpriteScaleBias,
  getUnitSpriteUrl,
  inferStageAtmosphere,
  PRELOAD_ABILITY_POSES,
} from '../combat/adapter/assetAdapter';
import { getNormalizedPoseHeightPx, resolvePivotOnStage } from '../combat/adapter/spriteMetadata';
import { chooseTacticalAction } from '../combat/core/ai';
import { evaluateModifiers } from '../combat/core/decorators';
import type { CombatEvent, StageSlot } from '../combat/core/types';
import { resolveAbilityAction } from '../combat/facade/combatFacade';
import { type ActiveVfxCue, VfxCanvas } from '../combat/visual/VfxCanvas';

interface BattleStageProps {
  mission: MissionDefinition;
  save: GameSaveState;
  agentConfig: AgentConfig;
  heads: AssetItem[];
  hair: AssetItem[];
  assetsById: Map<string, AssetItem>;
  hasActiveDeploy: boolean;
  onToggleMute: () => void;
  onComplete: (result: {
    won: boolean;
    score: number;
    stars: number;
    silverEarned: number;
    xpEarned: number;
    cpEarned: number;
    droppedGearId?: string;
    droppedIsoId?: string;
  }) => void;
  onExit: () => void;
}

const AgentPortraitCanvas: React.FC<{
  config: AgentConfig;
  assetsById: Map<string, AssetItem>;
  className?: string;
}> = ({ config, assetsById, className }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    renderAgentToCanvas(
      ref.current,
      { ...config, backdropMode: 'shield', showFrame: false, scanlines: true },
      assetsById.get(config.headId),
      assetsById.get(config.hairId),
      undefined,
      160,
    ).catch(() => {});
  }, [config, assetsById]);
  return <canvas ref={ref} className={className} />;
};

const EnemyFactionBadge: React.FC<{
  name: string;
  templateId: string;
  accentHex: string;
  isBoss?: boolean;
}> = ({ name, templateId, accentHex, isBoss }) => {
  const id = templateId.toLowerCase();
  const isHydra = id.includes('hydra') || id.includes('viper') || id.includes('zemo');
  const isAim = id.includes('aim') || id.includes('whiplash') || id.includes('modok') || id.includes('pa-');
  const isJotun = id.includes('jotun');
  const isRaft = id.includes('raft') || id.includes('ironclad') || id.includes('abomination');
  const isDanger = id.includes('dr-') || id.includes('sent');
  const tag = isHydra
    ? 'HYDRA'
    : isAim
      ? 'A.I.M.'
      : isJotun
        ? 'JOTUN'
        : isRaft
          ? 'RAFT'
          : isDanger
            ? 'SIM'
            : 'FOE';

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div
      className="relative w-24 h-28 rounded-xl border-2 flex flex-col items-center justify-center overflow-hidden select-none shadow-2xl"
      style={{
        borderColor: accentHex,
        background: `radial-gradient(circle at 50% 42%, ${accentHex}44, #080d16 86%)`,
      }}
    >
      <svg viewBox="0 0 48 48" className="w-11 h-11 opacity-95" fill="none">
        {isHydra ? (
          <>
            <circle cx="24" cy="20" r="10" stroke={accentHex} strokeWidth="2.2" fill={`${accentHex}22`} />
            <circle cx="20.5" cy="19" r="1.8" fill={accentHex} />
            <circle cx="27.5" cy="19" r="1.8" fill={accentHex} />
            <path d="M16 28c2 4 4 8 8 11 4-3 6-7 8-11M11 26c3 4 5 8 7 12M37 26c-3 4-5 8-7 12" stroke={accentHex} strokeWidth="2" strokeLinecap="round" />
          </>
        ) : isAim ? (
          <>
            <polygon points="24,6 40,15 40,33 24,42 8,33 8,15" stroke={accentHex} strokeWidth="2.2" fill={`${accentHex}1f`} />
            <polygon points="24,14 33,19 33,29 24,34 15,29 15,19" stroke={accentHex} strokeWidth="1.6" />
            <circle cx="24" cy="24" r="3" fill={accentHex} />
          </>
        ) : isJotun ? (
          <>
            <path d="M24 6v36M10 14l28 20M38 14L10 34" stroke={accentHex} strokeWidth="2.2" strokeLinecap="round" />
            <polygon points="24,14 32,24 24,34 16,24" fill={`${accentHex}30`} stroke={accentHex} strokeWidth="1.8" />
          </>
        ) : isRaft ? (
          <>
            <rect x="10" y="9" width="28" height="30" rx="3" stroke={accentHex} strokeWidth="2.2" fill={`${accentHex}18`} />
            <path d="M17 9v30M24 9v30M31 9v30M10 21h28" stroke={accentHex} strokeWidth="2" />
          </>
        ) : isDanger ? (
          <>
            <circle cx="24" cy="24" r="15" stroke={accentHex} strokeWidth="2" strokeDasharray="4 3" />
            <circle cx="24" cy="24" r="8" stroke={accentHex} strokeWidth="2" fill={`${accentHex}22`} />
            <path d="M24 5v8M24 35v8M5 24h8M35 24h8" stroke={accentHex} strokeWidth="2" />
          </>
        ) : (
          <>
            <path d="M24 7l15 8v10c0 9-6.5 14-15 17-8.5-3-15-8-15-17V15l15-8z" stroke={accentHex} strokeWidth="2.2" fill={`${accentHex}22`} />
            <text x="24" y="29" textAnchor="middle" fill={accentHex} fontSize="13" fontWeight="800" fontFamily="sans-serif">
              {initials}
            </text>
          </>
        )}
      </svg>
      <span
        className="text-[9px] font-black tracking-wider uppercase mt-1 px-1.5 rounded"
        style={{
          color: accentHex,
          backgroundColor: isBoss ? 'rgba(120,53,15,0.55)' : 'rgba(2,6,23,0.72)',
        }}
      >
        {isBoss ? `${tag} · BOSS` : tag}
      </span>
    </div>
  );
};

/** Full-body transparent sprite with idle breathing, pose swap, and flipbook preloading */
const StageSprite: React.FC<{
  unit: Combatant;
  pose: 'idle' | 'attack' | 'hit';
  poseUrl?: string;
  isAlive: boolean;
  isHitFlash: boolean;
  agentConfig: AgentConfig;
  assetsById: Map<string, AssetItem>;
}> = ({ unit, pose, poseUrl, isAlive, isHitFlash, agentConfig, assetsById }) => {
  const [failed, setFailed] = useState(false);
  const src = poseUrl ?? getUnitSpriteUrl(unit, pose);

  useEffect(() => {
    setFailed(false);
    const atk = getUnitSpriteUrl(unit, 'attack');
    const hit = getUnitSpriteUrl(unit, 'hit');
    if (atk) { const i = new Image(); i.src = atk; }
    if (hit) { const i = new Image(); i.src = hit; }
    const fb = BUNDLE_FLIPBOOKS[unit.templateId] ??
      Object.entries(BUNDLE_FLIPBOOKS).find(([k]) => unit.templateId.toLowerCase().startsWith(k + '-'))?.[1];
    if (fb) {
      for (let f = 0; f < fb.frames; f += 1) {
        const fx = new Image();
        fx.src = `${fb.prefix}${f}.png`;
      }
    }
    const beam = BUNDLE_BEAMS[unit.templateId] ??
      Object.entries(BUNDLE_BEAMS).find(([k]) => unit.templateId.toLowerCase().startsWith(k + '-'))?.[1];
    if (beam) {
      const bi = new Image();
      bi.src = beam;
    }
    const extraPoses = PRELOAD_ABILITY_POSES[unit.templateId] ??
      Object.entries(PRELOAD_ABILITY_POSES).find(([k]) => unit.templateId.toLowerCase().startsWith(k + '-'))?.[1];
    if (extraPoses) {
      for (const pUrl of extraPoses) {
        const pi = new Image();
        pi.src = pUrl;
      }
    }
  }, [unit.templateId, unit.side]);

  if (unit.isAgent) {
    // Grounded armored standee displaying the player's custom Agent Creator avatar
    return (
      <div className={`relative flex flex-col items-center select-none ${pose === 'idle' && isAlive ? 'anim-idle-breathe' : ''} ${isHitFlash ? 'anim-hit-flash' : ''}`}>
        <div
          className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden border-[3px] shadow-[0_8px_22px_rgba(0,0,0,0.85)] bg-slate-950"
          style={{ borderColor: unit.accentHex }}
        >
          <AgentPortraitCanvas config={agentConfig} assetsById={assetsById} className="w-full h-full object-cover" />
          <div className="scanlines-overlay absolute inset-0 pointer-events-none opacity-35" />
        </div>
        {/* Tactical shoulder/body silhouette beneath portrait so the Agent feels grounded on the arena floor */}
        <svg viewBox="0 0 96 68" className="w-20 sm:w-24 -mt-3 drop-shadow-[0_6px_10px_rgba(0,0,0,0.85)]" fill="none">
          <path d="M18 14 C28 4, 68 4, 78 14 L84 44 L66 44 L62 66 L50 66 L48 46 L46 66 L34 66 L30 44 L12 44 Z" fill="#0f172a" stroke={unit.accentHex} strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M32 16 L48 28 L64 16" stroke={unit.accentHex} strokeWidth="2" strokeOpacity="0.85" />
          <circle cx="48" cy="24" r="5" fill={unit.accentHex} fillOpacity="0.85" />
        </svg>
      </div>
    );
  }

  if (!src || failed) {
    if (unit.portraitUrl) {
      return (
        <div className={`relative flex flex-col items-center ${pose === 'idle' && isAlive ? 'anim-idle-breathe' : ''} ${isHitFlash ? 'anim-hit-flash' : ''}`}>
          <div className="relative w-20 h-24 sm:w-24 sm:h-28 rounded-xl overflow-hidden border-2 shadow-2xl bg-slate-950" style={{ borderColor: unit.accentHex }}>
            <img src={unit.portraitUrl} alt={unit.name} referrerPolicy="no-referrer" className="w-full h-full object-cover object-top" />
          </div>
        </div>
      );
    }
    return (
      <div className={`${pose === 'idle' && isAlive ? 'anim-idle-breathe' : ''} ${isHitFlash ? 'anim-hit-flash' : ''}`}>
        <EnemyFactionBadge name={unit.name} templateId={unit.templateId} accentHex={unit.accentHex} isBoss={unit.isBoss} />
      </div>
    );
  }

  const flipEnemy = unit.side === 'enemy';
  const normalizedH = getNormalizedPoseHeightPx(unit, pose, poseUrl);
  return (
    <img
      src={src}
      alt={unit.name}
      onError={() => setFailed(true)}
      draggable={false}
      style={{ height: `${normalizedH}px` }}
      className={`w-auto max-w-[300px] object-contain object-bottom select-none drop-shadow-[0_10px_14px_rgba(0,0,0,0.8)] transition-transform duration-150 ${
        flipEnemy ? '-scale-x-100' : ''
      } ${pose === 'idle' && isAlive ? 'anim-idle-breathe' : ''} ${isHitFlash ? 'anim-hit-flash' : ''}`}
    />
  );
};

function buildPlayerSquad(save: GameSaveState, agentConfig: AgentConfig): Combatant[] {
  const lv = save.level;
  const isoBonus = computeAgentIsoBonus(save);
  const agentAbilities = save.equippedGearIds
    .map((id) => GEAR_BY_ID.get(id)?.ability)
    .filter((a): a is CombatAbility => Boolean(a));

  const agentClassMeta = getClassMeta(agentConfig.agentClass);
  const agentMaxHp = 420 + (lv - 1) * 48 + isoBonus.health;
  const agentMaxStam = 120 + (lv - 1) * 6 + isoBonus.stamina;

  const agent: Combatant = {
    uid: 'ally-agent',
    templateId: 'agent',
    name: agentConfig.callsign || 'AGENT',
    side: 'ally',
    combatClass: agentConfig.agentClass,
    baseClass: agentConfig.agentClass,
    isAgent: true,
    level: lv,
    maxHp: agentMaxHp,
    hp: agentMaxHp,
    maxStamina: agentMaxStam,
    stamina: agentMaxStam,
    attack: 88 + (lv - 1) * 11 + isoBonus.attack,
    defense: 64 + (lv - 1) * 7 + isoBonus.defense,
    accuracy: 96 + (lv - 1) * 3 + isoBonus.accuracy,
    evasion: 82 + (lv - 1) * 3 + isoBonus.evasion,
    shield: 0,
    accentHex: agentClassMeta.accentHex,
    abilities: agentAbilities,
    cooldowns: {},
    statuses: [],
    usedQuickActionThisTurn: false,
    enrageStacks: 0,
    extraTurns: 0,
  };

  const allies: Combatant[] = [agent];
  const selectedHeroes = save.selectedAllyIds.filter((id) => HERO_BY_ID.has(id)).slice(0, 2);

  for (const hId of selectedHeroes) {
    const hero = HERO_BY_ID.get(hId);
    if (!hero) continue;
    const hLv = save.heroLevels[hId] ?? 1;
    const scale = 1 + (hLv - 1) * 0.12;
    const maxHp = Math.round(hero.baseStats.health * scale);
    const maxStam = Math.round(hero.baseStats.stamina + (hLv - 1) * 5);
    const classMeta = getClassMeta(hero.heroClass);
    const startStatuses: Combatant['statuses'] = [];
    let startShield = 0;
    if (hero.id === 'hero-iron-man') {
      startShield = Math.round(maxHp * 0.22);
      startStatuses.push({
        key: 'shielded',
        label: 'Shielded',
        turns: 2,
        isDebuff: false,
        category: 'buff',
      });
    } else if (hero.id === 'hero-deadpool') {
      startStatuses.push({
        key: 'regenerating',
        label: 'Regenerating',
        turns: 3,
        isDebuff: false,
        category: 'buff',
      });
    }
    allies.push({
      uid: `ally-${hero.id}`,
      templateId: hero.id,
      name: hero.name,
      side: 'ally',
      combatClass: hero.heroClass,
      baseClass: hero.heroClass,
      level: hLv,
      maxHp,
      hp: maxHp,
      maxStamina: maxStam,
      stamina: maxStam,
      attack: Math.round(hero.baseStats.attack * scale),
      defense: Math.round(hero.baseStats.defense * scale),
      accuracy: Math.round(hero.baseStats.accuracy + (hLv - 1) * 3),
      evasion: Math.round(hero.baseStats.evasion + (hLv - 1) * 3),
      shield: startShield,
      portraitUrl: assetAdvisorUrl(hero.portraitFile),
      accentHex: classMeta.accentHex,
      abilities: [...hero.abilities],
      cooldowns: {},
      statuses: startStatuses,
      usedQuickActionThisTurn: false,
      enrageStacks: 0,
      extraTurns: 0,
    });
  }
  return allies;
}

function buildWaveEnemies(mission: MissionDefinition, waveIndex: number): Combatant[] {
  const wave = mission.waves[waveIndex];
  if (!wave) return [];
  return wave.enemies.map((e, idx) => ({
    uid: `enemy-${waveIndex}-${idx}-${e.id}`,
    templateId: e.id,
    name: e.name,
    side: 'enemy',
    combatClass: e.enemyClass,
    baseClass: e.enemyClass,
    isBoss: e.isBoss,
    isMiniBoss: e.isMiniBoss,
    level: mission.recommendedLevel,
    maxHp: e.stats.health,
    hp: e.stats.health,
    maxStamina: e.stats.stamina,
    stamina: e.stats.stamina,
    attack: e.stats.attack,
    defense: e.stats.defense,
    accuracy: e.stats.accuracy,
    evasion: e.stats.evasion,
    shield: 0,
    portraitUrl: e.portraitFile ? assetAdvisorUrl(e.portraitFile) : undefined,
    headIndex: e.headIndex,
    hairIndex: e.hairIndex,
    accentHex: e.accentHex,
    abilities: [...e.abilities],
    cooldowns: {},
    statuses: [],
    usedQuickActionThisTurn: false,
    enrageStacks: 0,
    extraTurns: 0,
  }));
}

function buildTurnQueue(units: Combatant[]): string[] {
  const aliveAllies = units.filter((u) => u.side === 'ally' && u.hp > 0);
  const aliveEnemies = units.filter((u) => u.side === 'enemy' && u.hp > 0);
  const queue: string[] = [];
  const maxLen = Math.max(aliveAllies.length, aliveEnemies.length);
  for (let i = 0; i < maxLen; i += 1) {
    if (aliveAllies[i]) queue.push(aliveAllies[i].uid);
    if (aliveEnemies[i]) queue.push(aliveEnemies[i].uid);
  }
  return queue;
}

function buildRouletteOptions(mission: MissionDefinition, save: GameSaveState): BossRouletteOption[] {
  const options: BossRouletteOption[] = [];
  if (mission.dropGearId && !save.ownedGearIds.includes(mission.dropGearId)) {
    const g = GEAR_BY_ID.get(mission.dropGearId);
    if (g) {
      options.push({
        id: `r-gear-${g.id}`,
        label: g.name,
        kind: 'gear',
        gearId: g.id,
        iconFile: g.ability.iconFile,
      });
    }
  }
  const unownedIso = Array.from(ISO_BY_ID.values()).find((i) => !save.ownedIsoIds.includes(i.id));
  if (unownedIso) {
    options.push({
      id: `r-iso-${unownedIso.id}`,
      label: unownedIso.name,
      kind: 'iso',
      isoId: unownedIso.id,
    });
  }
  options.push({ id: 'r-cp', label: '+8 Command Points', kind: 'cp', amount: 8 });
  options.push({
    id: 'r-silver',
    label: `+${Math.round(mission.rewardSilver * 0.6)} Silver`,
    kind: 'silver',
    amount: Math.round(mission.rewardSilver * 0.6),
  });
  return options.slice(0, 4);
}

interface TelemetryTracker {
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

const EMPTY_TELEMETRY: TelemetryTracker = {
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

interface MotionOffset {
  dxPx: number;
  dyPx: number;
  pose: 'idle' | 'attack' | 'hit';
  poseUrl?: string;
  hitFlash?: boolean;
  seq?: number;
  transitionMs?: number;
}

interface FlipbookBurst {
  prefix: string;
  frame: number;
}

export const BattleStage: React.FC<BattleStageProps> = ({
  mission,
  save,
  agentConfig,
  assetsById,
  hasActiveDeploy,
  onToggleMute,
  onComplete,
  onExit,
}) => {
  const [waveIndex, setWaveIndex] = useState(0);
  const [round, setRound] = useState(1);
  const [units, setUnits] = useState<Combatant[]>(() => [
    ...buildPlayerSquad(save, agentConfig),
    ...buildWaveEnemies(mission, 0),
  ]);
  const [turnQueue, setTurnQueue] = useState<string[]>(() =>
    buildTurnQueue([...buildPlayerSquad(save, agentConfig), ...buildWaveEnemies(mission, 0)]),
  );
  const [activeUid, setActiveUid] = useState<string | null>(null);
  const [selectedAbilityId, setSelectedAbilityId] = useState<string | null>(null);
  const [hoveredAbilityId, setHoveredAbilityId] = useState<string | null>(null);
  const [popups, setPopups] = useState<FloatingPopup[]>([]);
  const [motionMap, setMotionMap] = useState<Record<string, MotionOffset>>({});
  const [flipbookMap, setFlipbookMap] = useState<Record<string, FlipbookBurst>>({});
  const [vfxCues, setVfxCues] = useState<ActiveVfxCue[]>([]);
  const [stageShaking, setStageShaking] = useState(false);

  const [wikiCatalog, setWikiCatalog] = useState<{
    movesets: Record<string, WikiHeroMoveset>;
    statusEffects: Record<string, WikiStatusEffect>;
  } | null>(null);

  useEffect(() => {
    let alive = true;
    fetch('/api/wiki-catalog')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (alive && data?.movesets && data?.statusEffects) {
          setWikiCatalog({ movesets: data.movesets, statusEffects: data.statusEffects });
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const [combatLog, setCombatLog] = useState<string[]>([
    `Deployed to ${mission.code}: ${mission.title} (${mission.location})`,
  ]);
  const [briefing, setBriefing] = useState<{
    advisorUrl: string;
    advisorName: string;
    line: string;
    waveLabel: string;
  } | null>({
    advisorUrl: assetAdvisorUrl(mission.advisorFile),
    advisorName: mission.advisorName,
    line: mission.briefingLine,
    waveLabel: mission.waves[0]?.label ?? 'Wave 1',
  });
  const [phase, setPhase] = useState<'briefing' | 'active' | 'animating' | 'roulette' | 'victory' | 'defeat'>(
    'briefing',
  );
  const [autoBattle, setAutoBattle] = useState(false);
  const [rouletteOptions, setRouletteOptions] = useState<BossRouletteOption[]>([]);
  const [rouletteIdx, setRouletteIdx] = useState(0);
  const [rouletteSpinning, setRouletteSpinning] = useState(false);
  const [claimedRoulette, setClaimedRoulette] = useState<BossRouletteOption | null>(null);
  const [outcomeSummary, setOutcomeSummary] = useState<{
    won: boolean;
    score: number;
    stars: number;
    silverEarned: number;
    xpEarned: number;
    cpEarned: number;
    droppedGearId?: string;
    droppedIsoId?: string;
    breakdown: ScoreBreakdownItem[];
  } | null>(null);

  const arenaRef = useRef<HTMLDivElement | null>(null);
  const telemetryRef = useRef<TelemetryTracker>({ ...EMPTY_TELEMETRY });
  const timersRef = useRef<number[]>([]);
  const motionSeqRef = useRef<Record<string, number>>({});
  const committedRef = useRef(false);

  const atmosphere = useMemo(() => inferStageAtmosphere(mission.backgroundFile), [mission.backgroundFile]);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    setSoundMuted(save.soundMuted);
  }, [save.soundMuted]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (phase !== 'roulette' || !rouletteSpinning || rouletteOptions.length === 0) return;
    const interval = window.setInterval(() => {
      setRouletteIdx((prev) => (prev + 1) % rouletteOptions.length);
    }, 95);
    return () => window.clearInterval(interval);
  }, [phase, rouletteSpinning, rouletteOptions.length]);

  const allies = useMemo(() => units.filter((u) => u.side === 'ally'), [units]);
  const enemies = useMemo(() => units.filter((u) => u.side === 'enemy'), [units]);

  // Precompute deterministic 2.5D staggered formation slots for every combatant
  const slotMap = useMemo(() => {
    const map = new Map<string, StageSlot>();
    const allySlots = getFormationSlots('ally', allies.length);
    const enemySlots = getFormationSlots('enemy', enemies.length);
    allies.forEach((u, idx) => map.set(u.uid, allySlots[idx] ?? allySlots[0]));
    enemies.forEach((u, idx) => map.set(u.uid, enemySlots[idx] ?? enemySlots[0]));
    return map;
  }, [allies, enemies]);

  const addPopup = useCallback(
    (targetUid: string, text: string, tone: FloatingPopup['tone']) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setPopups((prev) => [...prev, { id, targetUid, text, tone }]);
      schedule(() => {
        setPopups((prev) => prev.filter((p) => p.id !== id));
      }, 1050);
    },
    [schedule],
  );

  const pushLog = useCallback((msg: string) => {
    setCombatLog((prev) => [msg, ...prev].slice(0, 6));
  }, []);

  const playFlipbook = useCallback(
    (targetUid: string, prefix: string, frames: number) => {
      for (let frame = 0; frame < frames; frame += 1) {
        schedule(() => {
          setFlipbookMap((prev) => ({ ...prev, [targetUid]: { prefix, frame } }));
        }, frame * 55);
      }
      schedule(() => {
        setFlipbookMap((prev) => {
          const copy = { ...prev };
          delete copy[targetUid];
          return copy;
        });
      }, frames * 55 + 45);
    },
    [schedule],
  );

  /** Async event-driven presentation runner synchronized to AnimationTimeline frame markers */
  const playCombatEvents = useCallback(
    (events: CombatEvent[], snapshotUnits: Combatant[]) => {
      const arenaRect = arenaRef.current?.getBoundingClientRect();
      const arenaW = arenaRect?.width || 900;
      const arenaH = arenaRect?.height || 460;
      const byUid = new Map(snapshotUnits.map((u) => [u.uid, u]));

      // Track each attacker's primary ability pose so VFX pivots align to chest/palm/pod precisely
      const actorPoseMap = new Map<string, string>();
      for (const e of events) {
        if (e.type === 'motion' && e.poseUrl && e.kind !== 'recoil' && !actorPoseMap.has(e.actorUid)) {
          actorPoseMap.set(e.actorUid, e.poseUrl);
        }
      }

      const applyMotion = (
        actorUid: string,
        next: Omit<MotionOffset, 'seq'>,
        delayMs: number | undefined,
        durationMs: number,
      ) => {
        const trigger = () => {
          const seq = (motionSeqRef.current[actorUid] ?? 0) + 1;
          motionSeqRef.current[actorUid] = seq;
          setMotionMap((prev) => ({
            ...prev,
            [actorUid]: { ...next, seq },
          }));
          schedule(() => {
            setMotionMap((prev) => {
              if (prev[actorUid]?.seq !== seq) return prev;
              const copy = { ...prev };
              delete copy[actorUid];
              return copy;
            });
          }, durationMs);
        };
        if (delayMs && delayMs > 0) schedule(trigger, delayMs);
        else trigger();
      };

      for (const ev of events) {
        switch (ev.type) {
          case 'log':
            pushLog(ev.message);
            break;
          case 'sound': {
            const run = () => {
              if (ev.kind === 'crit') playCrit();
              else if (ev.kind === 'block') playBlock();
              else if (ev.kind === 'buff') playBuff();
              else if (ev.kind === 'heal') playHeal();
              else playAttack(ev.kind);
            };
            if (ev.delayMs) schedule(run, ev.delayMs);
            else run();
            break;
          }
          case 'damage_commit': {
            schedule(() => {
              setUnits((prev) =>
                prev.map((u) =>
                  u.uid === ev.targetUid ? { ...u, hp: ev.hpAfter, shield: ev.shieldAfter } : u,
                ),
              );
            }, ev.delayMs);
            break;
          }
          case 'popup': {
            const run = () => addPopup(ev.targetUid, ev.text, ev.tone);
            if (ev.delayMs) schedule(run, ev.delayMs);
            else run();
            break;
          }
          case 'screen_shake': {
            const run = () => {
              setStageShaking(true);
              schedule(() => setStageShaking(false), ev.durationMs);
            };
            if (ev.delayMs) schedule(run, ev.delayMs);
            else run();
            break;
          }
          case 'motion': {
            const actorSlot = slotMap.get(ev.actorUid);
            if (!actorSlot) break;
            if (ev.kind === 'melee_dash' && ev.targetUid) {
              const targetSlot = slotMap.get(ev.targetUid);
              if (targetSlot) {
                const isAlly = actorSlot.xPct < 50;
                const stopPct = isAlly ? targetSlot.xPct - 11 : targetSlot.xPct + 11;
                const dxPx = ((stopPct - actorSlot.xPct) / 100) * arenaW;
                const dyPx = ((targetSlot.yPct - actorSlot.yPct) / 100) * arenaH;
                applyMotion(
                  ev.actorUid,
                  { dxPx, dyPx, pose: 'attack', poseUrl: ev.poseUrl, transitionMs: 260 },
                  ev.delayMs,
                  ev.durationMs,
                );
              }
            } else if (ev.kind === 'ranged_step') {
              const dir = actorSlot.xPct < 50 ? 1 : -1;
              applyMotion(
                ev.actorUid,
                { dxPx: dir * 30, dyPx: 0, pose: 'attack', poseUrl: ev.poseUrl, transitionMs: 180 },
                ev.delayMs,
                ev.durationMs,
              );
            } else if (ev.kind === 'cast') {
              applyMotion(
                ev.actorUid,
                { dxPx: 0, dyPx: -8, pose: 'attack', poseUrl: ev.poseUrl, transitionMs: 180 },
                ev.delayMs,
                ev.durationMs,
              );
            } else if (ev.kind === 'recoil') {
              const dir = actorSlot.xPct < 50 ? -1 : 1;
              applyMotion(
                ev.actorUid,
                { dxPx: dir * 16, dyPx: 0, pose: 'hit', hitFlash: true, transitionMs: 110 },
                ev.delayMs ?? 120,
                ev.durationMs,
              );
            }
            break;
          }
          case 'vfx': {
            const fromSlot = slotMap.get(ev.fromUid);
            const toSlot = slotMap.get(ev.toUid);
            const fromUnit = byUid.get(ev.fromUid);
            const toUnit = byUid.get(ev.toUid);
            if (!fromSlot || !toSlot || !fromUnit || !toUnit) break;

            const origin = resolvePivotOnStage(
              fromUnit,
              fromSlot,
              ev.emitterPivot ?? 'hand',
              arenaW,
              arenaH,
              actorPoseMap.get(ev.fromUid),
            );
            const dest = resolvePivotOnStage(toUnit, toSlot, 'hitCenter', arenaW, arenaH);
            const dur = ev.durationMs ?? 520;

            const spawn = () => {
              const id = `vfx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
              const cue: ActiveVfxCue = {
                id,
                kind: ev.kind,
                fromX: origin.x,
                fromY: origin.y,
                toX: dest.x,
                toY: dest.y,
                colorHex: ev.colorHex,
                startedAt: performance.now(),
                durationMs: dur,
                beamSpriteUrl: ev.beamSpriteUrl,
              };
              setVfxCues((prev) => [...prev, cue]);
              schedule(() => {
                setVfxCues((prev) => prev.filter((c) => c.id !== id));
              }, dur + 60);
            };
            if (ev.delayMs) schedule(spawn, ev.delayMs);
            else spawn();

            // Trigger sprite-sheet flipbook impact STRICTLY on the impact marker frame!
            if (ev.flipbookPrefix && ev.flipbookFrames) {
              const fbDelay = ev.flipbookDelayMs ?? ev.delayMs ?? 0;
              if (fbDelay > 0) {
                schedule(() => playFlipbook(ev.toUid, ev.flipbookPrefix!, ev.flipbookFrames!), fbDelay);
              } else {
                playFlipbook(ev.toUid, ev.flipbookPrefix, ev.flipbookFrames);
              }
            }
            break;
          }
          default:
            break;
        }
      }
    },
    [addPopup, playFlipbook, pushLog, schedule, slotMap],
  );

  const activeUnit = useMemo(
    () => units.find((u) => u.uid === activeUid && u.hp > 0) ?? null,
    [units, activeUid],
  );
  const selectedAbility = useMemo(
    () => activeUnit?.abilities.find((a) => a.id === selectedAbilityId) ?? null,
    [activeUnit, selectedAbilityId],
  );

  const computeScoreBreakdown = useCallback(
    (won: boolean, currentAllies: Combatant[]): ScoreBreakdownItem[] => {
      const t = telemetryRef.current;
      const items: ScoreBreakdownItem[] = [];
      if (won) items.push({ label: 'Victory', points: 600 });
      const hpRatio =
        currentAllies.reduce((s, a) => s + Math.max(0, a.hp), 0) /
        Math.max(1, currentAllies.reduce((s, a) => s + a.maxHp, 0));
      items.push({ label: 'Vitality', points: Math.round(hpRatio * 750) });
      items.push({ label: 'Rounds Speed', points: Math.max(0, 500 - (round - 1) * 65), detail: `${round} rds` });
      items.push({ label: 'Body Count', points: t.enemiesDefeated * 200, detail: `${t.enemiesDefeated} KOs` });
      if (t.overkills > 0) items.push({ label: 'Overkill', points: t.overkills * 250, detail: `×${t.overkills}` });
      if (t.massiveOverkills > 0) items.push({ label: 'Massive Overkill', points: t.massiveOverkills * 450, detail: `×${t.massiveOverkills}` });
      if (t.epicOverkills > 0) items.push({ label: 'Epic Overkill', points: t.epicOverkills * 750, detail: `×${t.epicOverkills}` });
      if (t.oneShots > 0) items.push({ label: 'One Shot', points: t.oneShots * 300, detail: `×${t.oneShots}` });
      if (t.dotKills > 0) items.push({ label: 'Slow Death', points: t.dotKills * 220, detail: `×${t.dotKills}` });
      if (t.counterKills > 0) items.push({ label: "Spider's Trap", points: t.counterKills * 240, detail: `×${t.counterKills}` });
      if (won && t.damageTaken === 0) items.push({ label: 'Perfect Strategy', points: 800 });
      if (won && hasActiveDeploy) items.push({ label: 'Hero Deploy', points: 500 });
      return items;
    },
    [hasActiveDeploy, round],
  );

  const finalizeOutcome = useCallback(
    (won: boolean, currentAllies: Combatant[], bonusReward?: BossRouletteOption) => {
      if (committedRef.current) return;
      committedRef.current = true;
      const breakdown = computeScoreBreakdown(won, currentAllies);
      const totalScore = Math.max(200, breakdown.reduce((s, b) => s + b.points, 0));
      const stars = won ? Math.min(5, Math.max(1, Math.ceil(totalScore / mission.scorePerStar))) : 0;

      const silverEarned =
        (won ? mission.rewardSilver + Math.round(totalScore * 0.1) : Math.round(mission.rewardSilver * 0.2)) +
        (bonusReward?.kind === 'silver' ? bonusReward.amount ?? 0 : 0);
      const xpEarned = won ? mission.rewardXp : Math.round(mission.rewardXp * 0.25);
      const cpEarned =
        (won ? mission.rewardCp : 0) + (bonusReward?.kind === 'cp' ? bonusReward.amount ?? 0 : 0);
      const droppedGearId = bonusReward?.kind === 'gear' ? bonusReward.gearId : undefined;
      const droppedIsoId = bonusReward?.kind === 'iso' ? bonusReward.isoId : undefined;

      setOutcomeSummary({
        won,
        score: totalScore,
        stars,
        silverEarned,
        xpEarned,
        cpEarned,
        droppedGearId,
        droppedIsoId,
        breakdown,
      });
      setPhase(won ? 'victory' : 'defeat');
      onComplete({ won, score: totalScore, stars, silverEarned, xpEarned, cpEarned, droppedGearId, droppedIsoId });
    },
    [computeScoreBreakdown, mission, onComplete],
  );

  const startVictoryRoulette = useCallback(() => {
    playVictory();
    const opts = buildRouletteOptions(mission, save);
    setRouletteOptions(opts);
    setRouletteIdx(0);
    setClaimedRoulette(null);
    setRouletteSpinning(true);
    setPhase('roulette');
  }, [mission, save]);

  const handleStopRoulette = () => {
    if (!rouletteSpinning) return;
    playBuff();
    setRouletteSpinning(false);
    const won = rouletteOptions[rouletteIdx];
    setClaimedRoulette(won);
    const aliveAllies = units.filter((u) => u.side === 'ally');
    schedule(() => finalizeOutcome(true, aliveAllies, won), 650);
  };

  const advanceTurn = useCallback(
    (nextUnits: Combatant[], currentQueue: string[], currentRound: number, extraActorUid?: string) => {
      const aliveAllies = nextUnits.filter((u) => u.side === 'ally' && u.hp > 0);
      const aliveEnemies = nextUnits.filter((u) => u.side === 'enemy' && u.hp > 0);

      if (aliveAllies.length === 0) {
        playDefeat();
        finalizeOutcome(false, nextUnits.filter((u) => u.side === 'ally'));
        return;
      }

      if (aliveEnemies.length === 0) {
        if (waveIndex + 1 < mission.waves.length) {
          const nextWaveIdx = waveIndex + 1;
          const nextWaveDef = mission.waves[nextWaveIdx];
          const refreshedAllies = nextUnits
            .filter((u) => u.side === 'ally')
            .map((a) =>
              a.hp > 0
                ? {
                    ...a,
                    hp: Math.min(a.maxHp, a.hp + Math.round(a.maxHp * 0.22)),
                    stamina: Math.min(a.maxStamina, a.stamina + Math.round(a.maxStamina * 0.35)),
                  }
                : a,
            );
          const nextEnemies = buildWaveEnemies(mission, nextWaveIdx);
          const merged = [...refreshedAllies, ...nextEnemies];
          setWaveIndex(nextWaveIdx);
          setUnits(merged);
          setTurnQueue(buildTurnQueue(merged));
          setActiveUid(null);
          setSelectedAbilityId(null);
          pushLog(`Wave cleared! Entering ${nextWaveDef.label}.`);
          setBriefing({
            advisorUrl: assetAdvisorUrl(nextWaveDef.advisorFile ?? mission.advisorFile),
            advisorName: nextWaveDef.advisorName ?? mission.advisorName,
            line: nextWaveDef.briefingLine ?? `New hostiles arriving — ${nextWaveDef.label}.`,
            waveLabel: nextWaveDef.label,
          });
          setPhase('briefing');
          return;
        }
        startVictoryRoulette();
        return;
      }

      let queue = extraActorUid
        ? [extraActorUid, ...currentQueue.filter((id) => id !== extraActorUid)]
        : [...currentQueue];
      queue = queue.filter((id) => nextUnits.some((u) => u.uid === id && u.hp > 0));

      let nextRoundNum = currentRound;
      if (queue.length === 0) {
        queue = buildTurnQueue(nextUnits);
        nextRoundNum = currentRound + 1;
        setRound(nextRoundNum);
      }

      const nextActorId = queue.shift()!;
      const updatedUnits = nextUnits.map((u) => {
        if (u.uid !== nextActorId) return u;
        const nextCd: Record<string, number> = {};
        for (const [k, v] of Object.entries(u.cooldowns)) {
          if (v > 1) nextCd[k] = v - 1;
        }
        let hp = u.hp;
        let shield = u.shield;
        let stunned = false;
        const keptStatuses: Combatant['statuses'] = [];

        for (const st of u.statuses) {
          if (st.key === 'bleeding' || st.key === 'internal_bleeding' || st.key === 'burning' || st.key === 'chilled' || st.key === 'soulfire') {
            const pct = st.key === 'internal_bleeding' ? 0.1 : st.key === 'burning' || st.key === 'soulfire' ? 0.08 : 0.06;
            const dot = Math.max(10, Math.round(u.maxHp * pct));
            if (st.key !== 'internal_bleeding' && shield >= dot) {
              shield -= dot;
            } else {
              const rem = st.key === 'internal_bleeding' ? dot : Math.max(0, dot - shield);
              if (st.key !== 'internal_bleeding') shield = 0;
              hp = Math.max(0, hp - rem);
            }
            addPopup(u.uid, `-${dot} ${STATUS_META[st.key].short}`, 'debuff');
            if (hp === 0 && u.side === 'enemy' && u.hp > 0) {
              telemetryRef.current.enemiesDefeated += 1;
              telemetryRef.current.dotKills += 1;
            }
          }
          if (st.key === 'regenerating' && hp > 0) {
            const regen = Math.round(u.maxHp * 0.08);
            hp = Math.min(u.maxHp, hp + regen);
            addPopup(u.uid, `+${regen} REGEN`, 'heal');
          }
          if (st.key === 'stunned') stunned = true;
          if (st.turns > 1 || st.category === 'heroic') {
            keptStatuses.push({ ...st, turns: st.category === 'heroic' ? st.turns : st.turns - 1 });
          }
        }

        const stamGain = Math.round(u.maxStamina * 0.06);
        return {
          ...u,
          hp,
          shield: keptStatuses.some((s) => s.key === 'shielded') ? shield : 0,
          stamina: Math.min(u.maxStamina, u.stamina + stamGain),
          cooldowns: nextCd,
          statuses: keptStatuses,
          usedQuickActionThisTurn: false,
          ...(stunned ? { extraTurns: -1 } : {}),
        };
      });

      const nextActor = updatedUnits.find((u) => u.uid === nextActorId);
      setUnits(updatedUnits);
      setTurnQueue(queue);

      if (!nextActor || nextActor.hp <= 0) {
        schedule(() => advanceTurn(updatedUnits, queue, nextRoundNum), 260);
        return;
      }
      if (nextActor.extraTurns === -1) {
        addPopup(nextActor.uid, 'STUNNED', 'debuff');
        pushLog(`${nextActor.name} is stunned and loses their turn!`);
        const cleared = updatedUnits.map((u) =>
          u.uid === nextActor.uid ? { ...u, extraTurns: 0 } : u,
        );
        setUnits(cleared);
        schedule(() => advanceTurn(cleared, queue, nextRoundNum), 480);
        return;
      }

      setActiveUid(nextActorId);
      if (nextActor.side === 'ally') {
        playTurn();
        const defaultAb = nextActor.abilities.find(
          (a) => (nextActor.cooldowns[a.id] ?? 0) === 0 && nextActor.stamina >= a.staminaCost,
        );
        setSelectedAbilityId(defaultAb?.id ?? null);
      } else {
        setSelectedAbilityId(null);
      }
      setPhase('active');
    },
    [addPopup, finalizeOutcome, mission, pushLog, schedule, startVictoryRoulette, waveIndex],
  );

  const handleStartWave = useCallback(() => {
    playClick();
    setBriefing(null);
    const q = buildTurnQueue(units);
    advanceTurn(units, q, round);
  }, [advanceTurn, round, units]);

  const executeAbility = useCallback(
    (attackerUid: string, ability: CombatAbility, targetUid?: string) => {
      if (phase !== 'active') return;
      const resolution = resolveAbilityAction(units, attackerUid, ability, targetUid);
      if (!resolution) return;

      setPhase('animating');

      // Merge telemetry delta
      const td = resolution.telemetryDelta;
      telemetryRef.current.enemiesDefeated += td.enemiesDefeated;
      telemetryRef.current.overkills += td.overkills;
      telemetryRef.current.massiveOverkills += td.massiveOverkills;
      telemetryRef.current.epicOverkills += td.epicOverkills;
      telemetryRef.current.oneShots += td.oneShots;
      telemetryRef.current.dotKills += td.dotKills;
      telemetryRef.current.counterKills += td.counterKills;
      telemetryRef.current.damageTaken += td.damageTaken;
      telemetryRef.current.koCount += td.koCount;

      // Play ordered async motion, pivot-anchored VFX, flipbook, HP commit, shake & audio events
      playCombatEvents(resolution.events, units);

      const { nextUnits, isQuickKeepTurn, grantExtraTurn, totalDurationMs } = resolution;

      const aIdx = nextUnits.findIndex((u) => u.uid === attackerUid);
      if (isQuickKeepTurn && aIdx >= 0 && nextUnits[aIdx].hp > 0) {
        schedule(() => {
          setUnits(nextUnits);
          const nextUsable = nextUnits[aIdx].abilities.find(
            (a) => !a.isQuickAction && (nextUnits[aIdx].cooldowns[a.id] ?? 0) === 0 && nextUnits[aIdx].stamina >= a.staminaCost,
          );
          setSelectedAbilityId(nextUsable?.id ?? null);
          setPhase('active');
        }, Math.max(520, totalDurationMs - 80));
        return;
      }

      schedule(() => {
        setUnits(nextUnits);
        advanceTurn(nextUnits, turnQueue, round, grantExtraTurn ? attackerUid : undefined);
      }, totalDurationMs);
    },
    [advanceTurn, phase, playCombatEvents, round, schedule, turnQueue, units],
  );

  const handleRecharge = useCallback(() => {
    if (!activeUnit || activeUnit.side !== 'ally' || phase !== 'active') return;
    playHeal();
    setPhase('animating');
    const restore = Math.round(activeUnit.maxStamina * 0.38);
    const nextUnits = units.map((u) =>
      u.uid === activeUnit.uid
        ? { ...u, stamina: Math.min(u.maxStamina, u.stamina + restore) }
        : u,
    );
    setUnits(nextUnits);
    playCombatEvents([
      { type: 'vfx', kind: 'heal_ring', fromUid: activeUnit.uid, toUid: activeUnit.uid, colorHex: '#38bdf8', emitterPivot: 'chest' },
      { type: 'popup', targetUid: activeUnit.uid, text: `+${restore} STA`, tone: 'buff' },
      { type: 'log', message: `${activeUnit.name} recharged stamina.` },
    ], nextUnits);
    schedule(() => advanceTurn(nextUnits, turnQueue, round), 480);
  }, [activeUnit, advanceTurn, phase, playCombatEvents, round, schedule, turnQueue, units]);

  // Tactical AI (godot-tbs-framework style scored action picker)
  useEffect(() => {
    if (phase !== 'active' || !activeUnit) return;
    const shouldAiAct = activeUnit.side === 'enemy' || autoBattle;
    if (!shouldAiAct) return;

    const id = schedule(() => {
      const decision = chooseTacticalAction(activeUnit, units);
      if (!decision) {
        if (activeUnit.side === 'ally') handleRecharge();
        else advanceTurn(units, turnQueue, round);
        return;
      }
      executeAbility(activeUnit.uid, decision.ability, decision.targetUid);
    }, activeUnit.side === 'enemy' ? 680 : 500);

    return () => window.clearTimeout(id);
  }, [activeUnit, advanceTurn, autoBattle, executeAbility, handleRecharge, phase, round, schedule, turnQueue, units]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase === 'briefing' && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        handleStartWave();
        return;
      }
      if (phase !== 'active' || !activeUnit || activeUnit.side !== 'ally') return;
      if (e.key === 'r' || e.key === 'R') {
        handleRecharge();
        return;
      }
      const num = parseInt(e.key, 10);
      if (num >= 1 && num <= activeUnit.abilities.length) {
        const ab = activeUnit.abilities[num - 1];
        if ((activeUnit.cooldowns[ab.id] ?? 0) === 0 && activeUnit.stamina >= ab.staminaCost) {
          setSelectedAbilityId(ab.id);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeUnit, handleRecharge, handleStartWave, phase]);

  const handleUnitClick = (target: Combatant) => {
    if (phase !== 'active' || !activeUnit || activeUnit.side !== 'ally' || !selectedAbility) return;
    if (target.hp <= 0) return;
    if (selectedAbility.target === 'enemy' && target.side === 'enemy') {
      executeAbility(activeUnit.uid, selectedAbility, target.uid);
    } else if (selectedAbility.target === 'all_enemies' && target.side === 'enemy') {
      executeAbility(activeUnit.uid, selectedAbility, target.uid);
    } else if (selectedAbility.target === 'ally' && target.side === 'ally') {
      executeAbility(activeUnit.uid, selectedAbility, target.uid);
    } else if ((selectedAbility.target === 'self' || selectedAbility.target === 'all_allies') && target.side === 'ally') {
      executeAbility(activeUnit.uid, selectedAbility, activeUnit.uid);
    }
  };

  const upcomingOrder = useMemo(() => {
    const ids = activeUid ? [activeUid, ...turnQueue] : turnQueue;
    return ids
      .map((id) => units.find((u) => u.uid === id && u.hp > 0))
      .filter((u): u is Combatant => Boolean(u))
      .slice(0, 6);
  }, [activeUid, turnQueue, units]);

  const activeDecorators = useMemo(() => {
    if (!activeUnit) return [];
    return evaluateModifiers(activeUnit, { ability: selectedAbility ?? undefined }).activeTags;
  }, [activeUnit, selectedAbility]);

  const renderStageCombatant = (unit: Combatant) => {
    const slot = slotMap.get(unit.uid);
    if (!slot) return null;
    const isAlive = unit.hp > 0;
    const isActive = unit.uid === activeUid && phase !== 'victory' && phase !== 'defeat';
    const motion = motionMap[unit.uid];
    const flipbook = flipbookMap[unit.uid];
    const isValidTarget =
      isAlive &&
      phase === 'active' &&
      activeUnit?.side === 'ally' &&
      selectedAbility &&
      ((selectedAbility.target === 'enemy' && unit.side === 'enemy') ||
        (selectedAbility.target === 'all_enemies' && unit.side === 'enemy') ||
        (selectedAbility.target === 'ally' && unit.side === 'ally') ||
        (selectedAbility.target === 'all_allies' && unit.side === 'ally') ||
        (selectedAbility.target === 'self' && unit.uid === activeUnit.uid));

    const matchup =
      activeUnit?.side === 'ally' && unit.side === 'enemy' && isAlive
        ? getClassMatchup(activeUnit.combatClass, unit.combatClass)
        : null;

    const hpPct = Math.round((unit.hp / Math.max(1, unit.maxHp)) * 100);
    const stamPct = Math.round((unit.stamina / Math.max(1, unit.maxStamina)) * 100);
    const unitPopups = popups.filter((p) => p.targetUid === unit.uid);
    const visibleStatuses = unit.statuses.slice(0, 5);
    const combinedScale = slot.scale * getSpriteScaleBias(unit);
    const tx = motion?.dxPx ?? 0;
    const ty = motion?.dyPx ?? 0;

    return (
      <div
        key={unit.uid}
        onClick={() => handleUnitClick(unit)}
        style={{
          left: `${slot.xPct}%`,
          top: `${slot.yPct}%`,
          zIndex: motion?.pose === 'attack' ? 35 : isActive ? 25 : slot.zIndex,
          transform: `translate(-50%, -100%) translate3d(${tx}px, ${ty}px, 0)`,
          transition: motion
            ? `transform ${motion.transitionMs ?? 200}ms cubic-bezier(0.22, 1, 0.36, 1)`
            : 'transform 320ms ease-out',
        }}
        className={`absolute flex flex-col items-center select-none ${
          !isAlive ? 'opacity-25 grayscale pointer-events-none' : ''
        } ${isValidTarget ? 'cursor-pointer group' : ''}`}
      >
        {/* Floating combat popups above the character's head */}
        {unitPopups.map((p) => (
          <div
            key={p.id}
            className={`anim-popup-float absolute left-1/2 -top-6 z-40 pointer-events-none font-extrabold text-sm sm:text-base tracking-tight whitespace-nowrap drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] ${
              p.tone === 'overkill'
                ? 'text-yellow-300 text-lg'
                : p.tone === 'crit'
                  ? 'text-amber-300 text-lg'
                  : p.tone === 'heal'
                    ? 'text-emerald-300'
                    : p.tone === 'buff'
                      ? 'text-sky-300'
                      : p.tone === 'debuff'
                        ? 'text-rose-300'
                        : p.tone === 'miss'
                          ? 'text-slate-200'
                          : 'text-white'
            }`}
          >
            {p.text}
          </div>
        ))}

        {/* Target Aim Indicator Badge */}
        {isValidTarget && (
          <div className="mb-1 px-2 py-0.5 rounded-full bg-amber-400/95 text-slate-950 text-[9px] font-black uppercase tracking-wider shadow-lg animate-bounce">
            {matchup?.relation === 'strong'
              ? 'STRONG'
              : matchup?.relation === 'weak'
                ? 'WEAK'
                : 'TARGET'}
          </div>
        )}

        {/* Full-body sprite standing directly on the arena floor */}
        <div
          className={`relative flex items-end justify-center ${
            isValidTarget ? 'group-hover:scale-105 transition-transform' : ''
          }`}
          style={{
            transform: `scale(${combinedScale})`,
            transformOrigin: 'bottom center',
          }}
        >
          {/* Flipbook VFX burst (e.g. Ghost Rider 8-frame Hellfire Explosion) */}
          {flipbook && (
            <img
              src={`${flipbook.prefix}${flipbook.frame}.png`}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 m-auto z-40 w-36 h-36 object-contain mix-blend-screen scale-125"
            />
          )}

          <StageSprite
            unit={unit}
            pose={motion?.pose ?? 'idle'}
            poseUrl={motion?.poseUrl}
            isAlive={isAlive}
            isHitFlash={Boolean(motion?.hitFlash)}
            agentConfig={agentConfig}
            assetsById={assetsById}
          />
        </div>

        {/* Ground contact shadow + pulsing active turn / target ring on the painted floor */}
        <div className="relative w-28 sm:w-32 h-5 -mt-2.5 flex items-center justify-center pointer-events-none">
          <div className="w-24 sm:w-28 h-3.5 rounded-full bg-black/75 blur-[3px]" />
          {isActive && (
            <div
              className="anim-turn-ring absolute inset-0 rounded-full border-2"
              style={{
                borderColor: unit.side === 'ally' ? '#38bdf8' : '#fb7185',
                boxShadow: `0 0 18px ${unit.side === 'ally' ? 'rgba(56,189,248,0.65)' : 'rgba(251,113,133,0.65)'}`,
              }}
            />
          )}
          {!isActive && isValidTarget && (
            <div className="absolute inset-0 rounded-full border-2 border-amber-400/90 shadow-[0_0_16px_rgba(251,191,36,0.65)]" />
          )}
        </div>

        {/* Minimal grounded nameplate + HP/STA bar + official MAA Wiki status icons */}
        <div
          className={`mt-0.5 w-32 sm:w-36 rounded-lg px-2 py-1 backdrop-blur-sm border shadow-lg ${
            isActive
              ? 'bg-[#091526]/90 border-sky-400/80'
              : isValidTarget
                ? 'bg-[#1a1507]/85 border-amber-400/80'
                : 'bg-[#070d16]/78 border-slate-700/75'
          }`}
        >
          <div className="flex items-center justify-between gap-1 text-[10px] leading-tight mb-0.5">
            <div className="flex items-center gap-1 min-w-0">
              <ClassIcon agentClass={unit.combatClass} size="xs" />
              <span className="font-bold text-white truncate">{unit.name}</span>
            </div>
            <span className="text-[9px] font-mono text-slate-300 shrink-0">L{unit.level}</span>
          </div>

          <div className="h-2 rounded-sm bg-slate-950/95 overflow-hidden border border-slate-800">
            <div
              className={`h-full transition-all duration-200 ${
                unit.side === 'ally' ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
              style={{ width: `${hpPct}%` }}
            />
          </div>
          {unit.side === 'ally' && (
            <div className="h-1 mt-0.5 rounded-sm bg-slate-950/90 overflow-hidden">
              <div className="h-full bg-sky-400 transition-all duration-200" style={{ width: `${stamPct}%` }} />
            </div>
          )}
          <div className="flex items-center justify-between text-[9px] font-mono tabular-nums text-slate-200 mt-0.5">
            <span>
              {unit.hp}/{unit.maxHp}
              {unit.shield > 0 ? ` +${unit.shield}` : ''}
            </span>
            {unit.isBoss && <span className="text-amber-300 font-bold">BOSS</span>}
          </div>

          {visibleStatuses.length > 0 && (
            <div className="flex flex-wrap gap-0.5 mt-1">
              {visibleStatuses.map((st) => {
                const meta = STATUS_META[st.key];
                const iconUrl = getEffectIconUrl(st.key);
                return (
                  <span
                    key={st.key}
                    title={`${meta.label} (${st.category.toUpperCase()}) — ${meta.desc}`}
                    className={`inline-flex items-center gap-0.5 text-[8px] font-bold px-1 py-0.5 rounded border ${meta.colorClass}`}
                  >
                    {iconUrl && (
                      <img
                        src={iconUrl}
                        alt=""
                        aria-hidden="true"
                        className="w-2.5 h-2.5 object-contain shrink-0"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    )}
                    {st.stacks !== undefined ? `×${st.stacks}` : st.turns}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="rounded-2xl overflow-hidden border border-slate-700/80 bg-[#080d16] shadow-2xl flex flex-col">
      {/* Arena Header */}
      <div className="px-4 py-2 bg-[#0a111d] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-xs font-bold text-sky-300 whitespace-nowrap">
            {mission.code} · {mission.title}
          </span>
          <span className="text-slate-600 hidden sm:inline">·</span>
          <span className="text-xs text-slate-400 truncate hidden sm:inline">{mission.location}</span>
          <span className="text-slate-600">·</span>
          <span className="text-xs text-slate-300 whitespace-nowrap">
            Wave {waveIndex + 1}/{mission.waves.length} · R{round}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setAutoBattle((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer whitespace-nowrap ${
              autoBattle
                ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
                : 'bg-slate-800/70 text-slate-300 border-slate-700 hover:text-white'
            }`}
          >
            <FastForward className="w-3.5 h-3.5" />
            Auto {autoBattle ? 'On' : 'Off'}
          </button>
          <button
            onClick={onToggleMute}
            aria-label="Toggle Sound"
            className="p-1.5 rounded-lg bg-slate-800/70 text-slate-300 border border-slate-700 hover:text-white cursor-pointer"
          >
            {save.soundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            onClick={onExit}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800/70 text-slate-300 border border-slate-700 hover:text-rose-200 cursor-pointer whitespace-nowrap"
          >
            <Flag className="w-3.5 h-3.5" />
            Retreat
          </button>
        </div>
      </div>

      {/* Blue/Red Turn Order Tray */}
      <div className="px-4 py-1.5 bg-[#0b1322] border-b border-slate-800/80 flex items-center gap-2 overflow-x-auto">
        <span className="text-[11px] font-semibold text-slate-400 uppercase whitespace-nowrap shrink-0 mr-1">
          Turn Order
        </span>
        {upcomingOrder.map((u, idx) => (
          <div
            key={`${u.uid}-${idx}`}
            className={`px-2.5 py-0.5 rounded-md text-xs font-semibold whitespace-nowrap border shrink-0 ${
              idx === 0
                ? 'border-amber-400 bg-amber-500/20 text-white'
                : u.side === 'ally'
                  ? 'border-sky-500/50 bg-sky-950/50 text-sky-200'
                  : 'border-rose-500/50 bg-rose-950/45 text-rose-200'
            }`}
          >
            {u.name}
          </div>
        ))}
        <span className="ml-auto text-xs text-slate-400 truncate hidden lg:inline">{combatLog[0]}</span>
      </div>

      {/* Full-Bleed 2.5D Marvel: Avengers Alliance Combat Arena */}
      <div
        ref={arenaRef}
        className={`relative w-full h-[460px] sm:h-[520px] lg:h-[560px] overflow-hidden bg-slate-950 ${
          stageShaking ? 'anim-stage-shake' : ''
        }`}
      >
        {/* Crisp un-obscured MAA arena background */}
        <img
          src={assetBgUrl(mission.backgroundFile)}
          alt={mission.title}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />

        {/* Gentle top/bottom vignette only — preserves the full painted floor & sky */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/55" />

        {/* Subtle squad / wave corner labels */}
        <div className="pointer-events-none absolute top-3 left-4 z-10 text-[11px] font-extrabold uppercase tracking-wider text-sky-200 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
          S.H.I.E.L.D. Squad · {mission.teamUpName}
        </div>
        <div className="pointer-events-none absolute top-3 right-4 z-10 text-[11px] font-extrabold uppercase tracking-wider text-rose-200 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
          {mission.waves[waveIndex]?.label}
        </div>

        {/* Full-body staggered combatants */}
        <div className="absolute inset-0 z-10">
          {allies.map(renderStageCombatant)}
          {enemies.map(renderStageCombatant)}
        </div>

        {/* Event-driven 60fps VFX & Ambient Atmosphere Canvas */}
        <VfxCanvas atmosphere={atmosphere} cues={vfxCues} />

        {/* Briefing Overlay */}
        {phase === 'briefing' && briefing && (
          <div className="absolute inset-0 z-40 bg-[#050911]/68 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="max-w-xl w-full rounded-2xl border border-sky-400/50 bg-[#0b1322]/95 p-5 shadow-2xl space-y-4">
              <div className="flex items-start gap-4">
                <div className="relative w-20 h-20 rounded-xl overflow-hidden border border-sky-400/60 shrink-0 bg-slate-950">
                  <img src={briefing.advisorUrl} alt={briefing.advisorName} referrerPolicy="no-referrer" className="w-full h-full object-cover object-top" />
                  <div className="scanlines-overlay absolute inset-0 opacity-45" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-sky-300">{briefing.waveLabel} · {mission.location}</p>
                  <h3 className="text-lg font-extrabold text-white">{briefing.advisorName}</h3>
                  <p className="text-sm text-slate-200 leading-relaxed">{briefing.line}</p>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  onClick={handleStartWave}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Start Battle
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Boss Drop Roulette */}
        {phase === 'roulette' && (
          <div className="absolute inset-0 z-40 bg-[#050911]/82 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="max-w-lg w-full rounded-2xl border border-amber-400/60 bg-[#0c1424] p-6 shadow-2xl space-y-5 text-center">
              <div>
                <p className="text-xs font-bold text-amber-300 uppercase">Boss Defeated</p>
                <h2 className="text-2xl font-extrabold text-white">Boss Drop Roulette</h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {rouletteOptions.map((opt, idx) => (
                  <div
                    key={opt.id}
                    className={`p-3 rounded-xl border transition ${
                      idx === rouletteIdx
                        ? 'border-amber-400 bg-amber-500/20 scale-105'
                        : 'border-slate-700 bg-slate-900/80 opacity-60'
                    }`}
                  >
                    <p className="text-[10px] font-bold uppercase text-sky-300 mb-1">{opt.kind}</p>
                    <p className="text-xs font-bold text-white leading-tight">{opt.label}</p>
                  </div>
                ))}
              </div>
              {rouletteSpinning ? (
                <button
                  onClick={handleStopRoulette}
                  className="px-6 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-extrabold cursor-pointer"
                >
                  Stop Roulette
                </button>
              ) : (
                <p className="text-sm font-bold text-emerald-300">Won: {claimedRoulette?.label}!</p>
              )}
            </div>
          </div>
        )}

        {/* Victory / Defeat with Real PvE Score Details Breakdown */}
        {(phase === 'victory' || phase === 'defeat') && outcomeSummary && (
          <div className="absolute inset-0 z-40 bg-[#050911]/84 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="max-w-xl w-full rounded-2xl border border-slate-600 bg-[#0c1424] p-5 shadow-2xl space-y-4">
              <div className="text-center space-y-1">
                <p className={`text-xs font-bold uppercase ${outcomeSummary.won ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {mission.code} · {mission.title}
                </p>
                <h2 className="text-2xl font-extrabold text-white">
                  {outcomeSummary.won ? 'Mission Complete' : 'Squad Defeated'}
                </h2>
                {outcomeSummary.won && (
                  <div className="flex items-center justify-center gap-1 pt-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star
                        key={n}
                        className={`w-5 h-5 ${n <= outcomeSummary.stars ? 'text-amber-400 fill-amber-400' : 'text-slate-700'}`}
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 max-h-36 overflow-y-auto space-y-1">
                {outcomeSummary.breakdown.map((row) => (
                  <div key={row.label} className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">
                      {row.label}
                      {row.detail ? <span className="text-slate-500"> · {row.detail}</span> : ''}
                    </span>
                    <span className="font-mono tabular-nums text-sky-300">+{row.points}</span>
                  </div>
                ))}
                <div className="flex items-center justify-between text-xs font-bold pt-1.5 border-t border-slate-800">
                  <span className="text-white">Total Mission Score</span>
                  <span className="font-mono tabular-nums text-amber-300">
                    {outcomeSummary.score.toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                  <p className="text-[10px] text-slate-400">Silver</p>
                  <p className="text-sm font-bold font-mono tabular-nums text-white">+{outcomeSummary.silverEarned}</p>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                  <p className="text-[10px] text-slate-400">XP</p>
                  <p className="text-sm font-bold font-mono tabular-nums text-sky-300">+{outcomeSummary.xpEarned}</p>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                  <p className="text-[10px] text-slate-400">Command Pts</p>
                  <p className="text-sm font-bold font-mono tabular-nums text-amber-300">+{outcomeSummary.cpEarned}</p>
                </div>
              </div>

              {(outcomeSummary.droppedGearId || outcomeSummary.droppedIsoId) && (
                <div className="p-2.5 rounded-lg border border-amber-400/50 bg-amber-950/25 text-xs font-bold text-amber-200 text-center">
                  Roulette Bonus Unlocked:{' '}
                  {outcomeSummary.droppedGearId
                    ? GEAR_BY_ID.get(outcomeSummary.droppedGearId)?.name
                    : ISO_BY_ID.get(outcomeSummary.droppedIsoId ?? '')?.name}
                </div>
              )}

              <div className="flex items-center justify-center gap-3">
                <button
                  onClick={() => {
                    committedRef.current = false;
                    telemetryRef.current = { ...EMPTY_TELEMETRY };
                    const freshAllies = buildPlayerSquad(save, agentConfig);
                    const freshEnemies = buildWaveEnemies(mission, 0);
                    setWaveIndex(0);
                    setRound(1);
                    setUnits([...freshAllies, ...freshEnemies]);
                    setTurnQueue(buildTurnQueue([...freshAllies, ...freshEnemies]));
                    setActiveUid(null);
                    setSelectedAbilityId(null);
                    setOutcomeSummary(null);
                    setBriefing({
                      advisorUrl: assetAdvisorUrl(mission.advisorFile),
                      advisorName: mission.advisorName,
                      line: mission.briefingLine,
                      waveLabel: mission.waves[0]?.label ?? 'Wave 1',
                    });
                    setPhase('briefing');
                  }}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-600 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Play Again
                </button>
                <button
                  onClick={onExit}
                  className="px-5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold cursor-pointer"
                >
                  Return to HQ
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Tactical Action Bar */}
      <div className="px-4 py-3.5 bg-[#0a111d] border-t border-slate-800">
        {activeUnit && activeUnit.side === 'ally' && !['victory', 'defeat', 'roulette'].includes(phase) ? (
          (() => {
            const inspectedAbility =
              activeUnit.abilities.find((a) => a.id === hoveredAbilityId) ?? selectedAbility ?? null;
            const wikiHeroKey =
              activeUnit.name === 'Mister Fantastic' ? 'Mr. Fantastic' : activeUnit.name;
            const wikiHero = wikiCatalog?.movesets[wikiHeroKey];
            const wikiAbility = wikiHero?.abilities.find(
              (a) => a.name.toLowerCase() === inspectedAbility?.name.toLowerCase(),
            );
            const fallbackHero = !activeUnit.isAgent ? HERO_BY_ID.get(activeUnit.templateId) : undefined;
            const passiveChips = wikiHero
              ? wikiHero.passives.map((pName) => ({
                  name: pName,
                  desc: wikiCatalog?.statusEffects[pName]?.description ?? fallbackHero?.passiveDesc ?? '',
                }))
              : fallbackHero?.passiveName
                ? [{ name: fallbackHero.passiveName, desc: fallbackHero.passiveDesc ?? '' }]
                : [];
            const effectChips: Array<{
              key: string;
              name: string;
              desc: string;
              kind: 'buff' | 'debuff' | 'heroic' | 'other';
              turns?: string | number;
              scope?: string;
            }> = wikiAbility?.effects?.length
              ? wikiAbility.effects.map((ef) => {
                  const st = wikiCatalog?.statusEffects[ef.name];
                  const kind =
                    st?.kind === 'debuff'
                      ? 'debuff'
                      : st?.kind === 'buff'
                        ? 'buff'
                        : st?.kind === 'heroic'
                          ? 'heroic'
                          : 'other';
                  return {
                    key: `${ef.name}-${ef.scope ?? ''}`,
                    name: ef.name,
                    desc: st?.description ?? '',
                    kind,
                    turns: st?.turns || undefined,
                    scope: ef.scope,
                  };
                })
              : (inspectedAbility?.effects ?? []).map((ef) => {
                  const meta = STATUS_META[ef.key];
                  return {
                    key: ef.key,
                    name: meta.label,
                    desc: meta.desc,
                    kind: meta.isDebuff ? 'debuff' : meta.category === 'heroic' ? 'heroic' : 'buff',
                    turns: ef.turns,
                    scope: ef.target,
                  };
                });

            return (
              <div className="space-y-2.5">
                <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                  <div className="min-w-[160px] shrink-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-extrabold text-white">{activeUnit.name}</span>
                      <ClassIcon agentClass={activeUnit.combatClass} size="xs" />
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {selectedAbility
                        ? selectedAbility.target === 'enemy'
                          ? 'Click a glowing enemy on the stage.'
                          : selectedAbility.target === 'all_enemies'
                            ? 'Click Execute or any enemy.'
                            : selectedAbility.target === 'ally'
                              ? 'Click an ally on the stage.'
                              : 'Click Execute to activate.'
                        : 'Choose an ability or Recharge.'}
                    </p>
                  </div>

                  <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {activeUnit.abilities.map((ab, idx) => {
                      const cd = activeUnit.cooldowns[ab.id] ?? 0;
                      const noStam = activeUnit.stamina < ab.staminaCost;
                      const quickSpent = Boolean(ab.isQuickAction && activeUnit.usedQuickActionThisTurn);
                      const disabled = cd > 0 || noStam || quickSpent || phase !== 'active';
                      const selected = selectedAbility?.id === ab.id;
                      return (
                        <button
                          key={ab.id}
                          disabled={disabled}
                          onMouseEnter={() => setHoveredAbilityId(ab.id)}
                          onMouseLeave={() => setHoveredAbilityId((cur) => (cur === ab.id ? null : cur))}
                          onClick={() => {
                            if (selected && (ab.target === 'self' || ab.target === 'all_allies' || ab.target === 'all_enemies')) {
                              executeAbility(activeUnit.uid, ab, activeUnit.uid);
                            } else {
                              playClick();
                              setSelectedAbilityId(ab.id);
                            }
                          }}
                          title={`${ab.name} — ${ab.description}`}
                          className={`flex items-center gap-2 p-2 rounded-lg border text-left transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                            selected
                              ? 'border-amber-400 bg-amber-500/15'
                              : 'border-slate-700 bg-slate-900/80 hover:border-sky-400/60'
                          }`}
                        >
                          <div className="relative w-10 h-10 rounded overflow-hidden border border-slate-700 bg-slate-950 shrink-0">
                            {ab.iconFile ? (
                              <img src={assetAbilityUrl(ab.iconFile)} alt={ab.name} className="w-full h-full object-contain" />
                            ) : (
                              <Shield className="w-5 h-5 m-2.5 text-slate-400" />
                            )}
                            {cd > 0 && (
                              <div className="absolute inset-0 bg-slate-950/80 flex items-center justify-center text-xs font-bold text-amber-300">
                                {cd}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11px] font-bold text-white truncate">{ab.name}</span>
                              <span className="text-[10px] font-mono text-slate-400">{idx + 1}</span>
                            </div>
                            <p className="text-[10px] text-slate-400 truncate">
                              {ab.isQuickAction ? 'QUICK · ' : ''}{ab.staminaCost} STA
                            </p>
                            <p className="text-[10px] text-sky-300 truncate">
                              {ab.target === 'all_enemies'
                                ? 'All Foes'
                                : ab.target === 'all_allies'
                                  ? 'All Allies'
                                  : ab.target === 'self'
                                    ? 'Self'
                                    : ab.target === 'ally'
                                      ? '1 Ally'
                                      : '1 Foe'}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex sm:flex-col gap-2 shrink-0">
                    {selectedAbility &&
                      (selectedAbility.target === 'self' ||
                        selectedAbility.target === 'all_allies' ||
                        selectedAbility.target === 'all_enemies') && (
                        <button
                          disabled={phase !== 'active'}
                          onClick={() => executeAbility(activeUnit.uid, selectedAbility, activeUnit.uid)}
                          className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer whitespace-nowrap"
                        >
                          <Zap className="w-3.5 h-3.5" />
                          Execute
                        </button>
                      )}
                    <button
                      disabled={phase !== 'active'}
                      onClick={handleRecharge}
                      className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-sky-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <BatteryCharging className="w-3.5 h-3.5" />
                      Recharge (R)
                    </button>
                  </div>
                </div>

                {/* Passive, Active Decorator Modifiers & Ability Descriptor Strip */}
                {(inspectedAbility || passiveChips.length > 0 || activeDecorators.length > 0) && (
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-[11px]">
                    <div className="min-w-0 flex-1 space-y-1">
                      {inspectedAbility && (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-bold text-amber-200">{inspectedAbility.name}</span>
                          <span className="text-slate-400 font-mono">
                            {wikiAbility?.types.length
                              ? wikiAbility.types.join(' / ')
                              : inspectedAbility.damageType}
                            {wikiAbility?.hits ? ` · ${wikiAbility.hits}` : inspectedAbility.hits && inspectedAbility.hits > 1 ? ` · ${inspectedAbility.hits} hits` : ''}
                            {wikiAbility?.hitCrit ? ` · ${wikiAbility.hitCrit}` : ''}
                            {inspectedAbility.cooldown > 0 ? ` · ${inspectedAbility.cooldown}t CD` : ''}
                          </span>
                          <span className="text-slate-300 truncate max-w-xl" title={inspectedAbility.description}>
                            — {inspectedAbility.description}
                          </span>
                        </div>
                      )}
                      {effectChips.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {effectChips.map((ef) => {
                            const tone =
                              ef.kind === 'debuff'
                                ? 'border-rose-500/50 bg-rose-950/45 text-rose-200'
                                : ef.kind === 'buff'
                                  ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-200'
                                  : ef.kind === 'heroic'
                                    ? 'border-amber-400/55 bg-amber-950/40 text-amber-200'
                                    : 'border-sky-500/45 bg-sky-950/35 text-sky-200';
                            const iconUrl = getEffectIconUrl(ef.name);
                            return (
                              <span
                                key={ef.key}
                                title={ef.desc || ef.name}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold cursor-help ${tone}`}
                              >
                                {iconUrl && (
                                  <img
                                    src={iconUrl}
                                    alt=""
                                    aria-hidden="true"
                                    className="w-3.5 h-3.5 object-contain shrink-0"
                                    onError={(e) => {
                                      e.currentTarget.style.display = 'none';
                                    }}
                                  />
                                )}
                                {ef.name}
                                {ef.turns ? ` (${ef.turns}t)` : ''}
                                {ef.scope ? ` · ${ef.scope}` : ''}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {passiveChips.length > 0 && (
                        <>
                          <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                            Passives:
                          </span>
                          {passiveChips.map((p) => (
                            <span
                              key={p.name}
                              title={p.desc || p.name}
                              className="px-2 py-0.5 rounded border border-indigo-400/40 bg-indigo-950/40 text-indigo-200 text-[10px] font-semibold cursor-help"
                            >
                              {p.name}
                            </span>
                          ))}
                        </>
                      )}
                      {activeDecorators.length > 0 && (
                        <>
                          <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold ml-1">
                            Active:
                          </span>
                          {activeDecorators.slice(0, 4).map((tag) => (
                            <span
                              key={tag}
                              className="px-2 py-0.5 rounded border border-teal-400/40 bg-teal-950/35 text-teal-200 text-[10px] font-semibold"
                            >
                              {tag}
                            </span>
                          ))}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })()
        ) : (
          <div className="flex items-center justify-between text-xs text-slate-400 py-1.5">
            <span>{activeUnit ? `${activeUnit.name} is acting...` : 'Preparing turn order...'}</span>
            <span>{combatLog[1] ?? ''}</span>
          </div>
        )}
      </div>
    </div>
  );
};
