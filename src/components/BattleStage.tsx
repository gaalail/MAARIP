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
  StatusEffectKey,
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
  getCounterClass,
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

const HERO_SPRITE_KEYS = new Set([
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

const EFFECT_ICON_FILES = new Set([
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

function getEffectIconUrl(nameOrKey: string): string | null {
  const norm = nameOrKey.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  return EFFECT_ICON_FILES.has(norm) ? `/sprites/effects/${norm}.png` : null;
}

const ENEMY_SPRITE_KEYS = [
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

function getUnitSpriteUrl(
  unit: Combatant,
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

const CombatSpriteAvatar: React.FC<{
  unit: Combatant;
  pose: 'idle' | 'attack' | 'hit';
  fallback: React.ReactNode;
}> = ({ unit, pose, fallback }) => {
  const [failed, setFailed] = useState(false);
  const src = getUnitSpriteUrl(unit, pose);
  useEffect(() => {
    const atk = getUnitSpriteUrl(unit, 'attack');
    const hit = getUnitSpriteUrl(unit, 'hit');
    if (atk) { const img = new Image(); img.src = atk; }
    if (hit) { const img = new Image(); img.src = hit; }
    if (unit.templateId === 'hero-ghost-rider') {
      for (let i = 0; i < 8; i += 1) {
        const fx = new Image();
        fx.src = `/sprites/heroes/hero-ghost-rider/vfx_explosion_${i}.png`;
      }
    }
  }, [unit.templateId, unit.side]);
  if (!src || failed) return <>{fallback}</>;
  const flipEnemy = unit.side === 'enemy';
  return (
    <div className="relative w-full h-full flex items-end justify-center bg-gradient-to-b from-slate-900/60 via-slate-950/80 to-black/95 overflow-hidden">
      <div
        className="absolute bottom-0.5 w-11 h-2.5 rounded-full bg-black/80 blur-[2px]"
      />
      <div
        className="absolute bottom-1 w-10 h-2 rounded-full blur-[3px] opacity-55"
        style={{ background: unit.accentHex }}
      />
      <img
        src={src}
        alt={unit.name}
        onError={() => setFailed(true)}
        draggable={false}
        className={`relative z-10 w-full h-full object-contain object-bottom p-0.5 drop-shadow-[0_3px_6px_rgba(0,0,0,0.85)] transition-transform duration-150 ${
          flipEnemy ? '-scale-x-100' : ''
        } ${pose === 'attack' ? 'scale-110' : pose === 'hit' ? 'brightness-125 contrast-125' : ''}`}
      />
    </div>
  );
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
  const isMaggia = id.includes('maggia');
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
            : isMaggia
              ? 'MAGGIA'
              : 'FOE';

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div
      className="relative w-full h-full flex flex-col items-center justify-center overflow-hidden select-none"
      title={`${name} — no enemy combat sprite in extracted archive`}
      style={{
        background: `radial-gradient(circle at 50% 42%, ${accentHex}38, #080d16 82%)`,
      }}
    >
      <svg viewBox="0 0 48 48" className="w-8 h-8 opacity-90" fill="none">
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
        className="text-[8px] font-black tracking-wider uppercase mt-0.5 px-1 rounded"
        style={{
          color: accentHex,
          backgroundColor: isBoss ? 'rgba(120,53,15,0.45)' : 'rgba(2,6,23,0.6)',
        }}
      >
        {isBoss ? `${tag}·B` : tag}
      </span>
      <div className="scanlines-overlay absolute inset-0 pointer-events-none opacity-45" />
    </div>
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

/** Authentic MAA round turn order: allies alternate with enemies, ordered by Evasion/Accuracy readiness */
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
  options.push({
    id: 'r-cp',
    label: '+8 Command Points',
    kind: 'cp',
    amount: 8,
  });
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

export const BattleStage: React.FC<BattleStageProps> = ({
  mission,
  save,
  agentConfig,
  heads,
  hair,
  assetsById,
  hasActiveDeploy,
  onToggleMute,
  onComplete,
  onExit,
}) => {
  const [waveIndex, setWaveIndex] = useState(0);
  const [round, setRound] = useState(1);
  const [units, setUnits] = useState<Combatant[]>(() => {
    const initial = [...buildPlayerSquad(save, agentConfig), ...buildWaveEnemies(mission, 0)];
    return initial;
  });
  const [turnQueue, setTurnQueue] = useState<string[]>(() =>
    buildTurnQueue([...buildPlayerSquad(save, agentConfig), ...buildWaveEnemies(mission, 0)]),
  );
  const [activeUid, setActiveUid] = useState<string | null>(null);
  const [selectedAbilityId, setSelectedAbilityId] = useState<string | null>(null);
  const [hoveredAbilityId, setHoveredAbilityId] = useState<string | null>(null);
  const [wikiCatalog, setWikiCatalog] = useState<{
    movesets: Record<string, WikiHeroMoveset>;
    statusEffects: Record<string, WikiStatusEffect>;
  } | null>(null);
  const [popups, setPopups] = useState<FloatingPopup[]>([]);

  useEffect(() => {
    let alive = true;
    fetch('/api/wiki-catalog')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (alive && data && data.movesets && data.statusEffects) {
          setWikiCatalog({
            movesets: data.movesets,
            statusEffects: data.statusEffects,
          });
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const [animMap, setAnimMap] = useState<Record<string, 'lunge-r' | 'lunge-l' | 'shake'>>({});
  const [vfxBurstMap, setVfxBurstMap] = useState<Record<string, number>>({});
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

  const telemetryRef = useRef<TelemetryTracker>({ ...EMPTY_TELEMETRY });
  const timersRef = useRef<number[]>([]);
  const committedRef = useRef(false);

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

  // Boss Drop Roulette spinning effect
  useEffect(() => {
    if (phase !== 'roulette' || !rouletteSpinning || rouletteOptions.length === 0) return;
    const interval = window.setInterval(() => {
      setRouletteIdx((prev) => (prev + 1) % rouletteOptions.length);
    }, 95);
    return () => window.clearInterval(interval);
  }, [phase, rouletteSpinning, rouletteOptions.length]);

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

  const triggerAnim = useCallback(
    (uid: string, kind: 'lunge-r' | 'lunge-l' | 'shake') => {
      setAnimMap((prev) => ({ ...prev, [uid]: kind }));
      schedule(() => {
        setAnimMap((prev) => {
          const copy = { ...prev };
          delete copy[uid];
          return copy;
        });
      }, 300);
    },
    [schedule],
  );

  const triggerHellfireVfx = useCallback(
    (targetUid: string) => {
      for (let frame = 0; frame < 8; frame += 1) {
        schedule(() => {
          setVfxBurstMap((prev) => ({ ...prev, [targetUid]: frame }));
        }, frame * 55);
      }
      schedule(() => {
        setVfxBurstMap((prev) => {
          const copy = { ...prev };
          delete copy[targetUid];
          return copy;
        });
      }, 8 * 55 + 40);
    },
    [schedule],
  );

  const pushLog = useCallback((msg: string) => {
    setCombatLog((prev) => [msg, ...prev].slice(0, 6));
  }, []);

  const activeUnit = useMemo(
    () => units.find((u) => u.uid === activeUid && u.hp > 0) ?? null,
    [units, activeUid],
  );
  const selectedAbility = useMemo(
    () => activeUnit?.abilities.find((a) => a.id === selectedAbilityId) ?? null,
    [activeUnit, selectedAbilityId],
  );

  const allies = useMemo(() => units.filter((u) => u.side === 'ally'), [units]);
  const enemies = useMemo(() => units.filter((u) => u.side === 'enemy'), [units]);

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
      if (t.massiveOverkills > 0)
        items.push({ label: 'Massive Overkill', points: t.massiveOverkills * 450, detail: `×${t.massiveOverkills}` });
      if (t.epicOverkills > 0)
        items.push({ label: 'Epic Overkill', points: t.epicOverkills * 750, detail: `×${t.epicOverkills}` });
      if (t.oneShots > 0) items.push({ label: 'One Shot', points: t.oneShots * 300, detail: `×${t.oneShots}` });
      if (t.dotKills > 0) items.push({ label: 'Slow Death', points: t.dotKills * 220, detail: `×${t.dotKills}` });
      if (t.counterKills > 0)
        items.push({ label: "Spider's Trap", points: t.counterKills * 240, detail: `×${t.counterKills}` });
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

  const applyStatusToUnit = (
    unit: Combatant,
    key: StatusEffectKey,
    turns: number,
    value?: number,
    stackDelta = 1,
  ): Combatant => {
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
          if (st.key === 'bleeding' || st.key === 'internal_bleeding' || st.key === 'burning' || st.key === 'chilled') {
            const pct = st.key === 'internal_bleeding' ? 0.1 : st.key === 'burning' ? 0.08 : 0.06;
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
              pushLog(`${u.name} fell to ${st.label} (Slow Death)!`);
            }
          } else if (st.key === 'regenerating') {
            const heal = Math.round(u.maxHp * 0.08);
            hp = Math.min(u.maxHp, hp + heal);
            addPopup(u.uid, `+${heal} REG`, 'heal');
          } else if (st.key === 'stunned') {
            stunned = true;
          }
          if (st.category === 'heroic' && st.key === 'soul_charge') {
            keptStatuses.push(st);
          } else if (st.turns > 1) {
            keptStatuses.push({ ...st, turns: st.turns - 1 });
          }
        }
        if (stunned) addPopup(u.uid, 'STUNNED', 'debuff');
        return {
          ...u,
          hp,
          shield,
          cooldowns: nextCd,
          statuses: keptStatuses,
          usedQuickActionThisTurn: false,
        };
      });

      const actor = updatedUnits.find((u) => u.uid === nextActorId);
      const actorWasStunned = nextUnits
        .find((u) => u.uid === nextActorId)
        ?.statuses.some((s) => s.key === 'stunned');

      setUnits(updatedUnits);
      setTurnQueue(queue);

      if (!actor || actor.hp <= 0 || actorWasStunned) {
        if (actorWasStunned && actor) pushLog(`${actor.name} is Stunned and skips their turn.`);
        schedule(() => advanceTurn(updatedUnits, queue, nextRoundNum), 480);
        return;
      }

      setActiveUid(actor.uid);
      if (actor.side === 'ally') {
        playTurn();
        const firstUsable = actor.abilities.find(
          (a) =>
            (actor.cooldowns[a.id] ?? 0) === 0 &&
            actor.stamina >= a.staminaCost &&
            !(a.isQuickAction && actor.usedQuickActionThisTurn),
        );
        setSelectedAbilityId(firstUsable?.id ?? null);
      } else {
        setSelectedAbilityId(null);
      }
      setPhase('active');
    },
    [addPopup, finalizeOutcome, mission, pushLog, schedule, startVictoryRoulette, waveIndex],
  );

  const executeAbility = useCallback(
    (attackerUid: string, ability: CombatAbility, targetUid?: string) => {
      if (phase !== 'active') return;
      setPhase('animating');

      const attacker = units.find((u) => u.uid === attackerUid && u.hp > 0);
      if (!attacker) {
        advanceTurn(units, turnQueue, round);
        return;
      }

      let nextUnits = units.map((u) => ({
        ...u,
        statuses: [...u.statuses],
        cooldowns: { ...u.cooldowns },
      }));

      const aIdx = nextUnits.findIndex((u) => u.uid === attackerUid);
      nextUnits[aIdx].stamina = Math.max(0, nextUnits[aIdx].stamina - ability.staminaCost);
      if (ability.cooldown > 0) {
        nextUnits[aIdx].cooldowns[ability.id] = ability.cooldown + 1;
      }

      const isQuickKeepTurn = Boolean(ability.isQuickAction && !attacker.usedQuickActionThisTurn);
      if (isQuickKeepTurn) {
        nextUnits[aIdx].usedQuickActionThisTurn = true;
      }

      let grantExtraTurn = false;
      const followUpQueue: Array<{ targetId: string }> = [];
      const counterQueue: Array<{ defenderId: string }> = [];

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

      if (ability.grantsSoulCharge) {
        nextUnits[aIdx] = applyStatusToUnit(
          nextUnits[aIdx],
          'soul_charge',
          99,
          undefined,
          ability.grantsSoulCharge,
        );
        addPopup(attacker.uid, `+${ability.grantsSoulCharge} SOUL`, 'buff');
      }

      if (ability.shiftToCounterClass && enemyTargets.length > 0) {
        const counter = getCounterClass(enemyTargets[0].combatClass);
        nextUnits[aIdx].combatClass = counter;
        addPopup(attacker.uid, `CLASS → ${counter.toUpperCase()}`, 'buff');
        pushLog(`${attacker.name} shifted class to ${counter} via Critical Intel!`);
      }

      if (ability.damageType === 'Support') {
        playBuff();
        if (ability.healRatio || ability.staminaRestoreRatio) playHeal();
        const receivers = allyTargets.length > 0 ? allyTargets : [nextUnits[aIdx]];
        for (const r of receivers) {
          const rIdx = nextUnits.findIndex((u) => u.uid === r.uid);
          if (rIdx < 0) continue;
          if (ability.healRatio) {
            const heal = Math.round(nextUnits[rIdx].maxHp * ability.healRatio);
            nextUnits[rIdx].hp = Math.min(nextUnits[rIdx].maxHp, nextUnits[rIdx].hp + heal);
            addPopup(r.uid, `+${heal} HP`, 'heal');
          }
          if (ability.staminaRestoreRatio) {
            const stam = Math.round(nextUnits[rIdx].maxStamina * ability.staminaRestoreRatio);
            nextUnits[rIdx].stamina = Math.min(nextUnits[rIdx].maxStamina, nextUnits[rIdx].stamina + stam);
            addPopup(r.uid, `+${stam} STA`, 'buff');
          }
          if (ability.effects) {
            for (const eff of ability.effects) {
              if ((eff.target === 'target' || eff.target === 'all_allies') && Math.random() <= eff.chance) {
                nextUnits[rIdx] = applyStatusToUnit(nextUnits[rIdx], eff.key, eff.turns, eff.value);
                addPopup(r.uid, STATUS_META[eff.key].short, 'buff');
              }
            }
          }
        }
        if (ability.effects) {
          for (const eff of ability.effects) {
            if (eff.target === 'self' && Math.random() <= eff.chance) {
              nextUnits[aIdx] = applyStatusToUnit(nextUnits[aIdx], eff.key, eff.turns, eff.value);
              addPopup(attacker.uid, STATUS_META[eff.key].short, 'buff');
            }
            if (eff.target === 'all_enemies') {
              for (const t of enemyTargets) {
                const tIdx = nextUnits.findIndex((u) => u.uid === t.uid);
                if (tIdx >= 0 && Math.random() <= eff.chance) {
                  nextUnits[tIdx] = applyStatusToUnit(nextUnits[tIdx], eff.key, eff.turns, eff.value);
                  addPopup(t.uid, STATUS_META[eff.key].short, 'debuff');
                }
              }
            }
          }
        }
        pushLog(`${attacker.name} used ${ability.name}${isQuickKeepTurn ? ' (Quick Action)' : ''}.`);
      } else {
        triggerAnim(attacker.uid, attacker.side === 'ally' ? 'lunge-r' : 'lunge-l');
        const soundKind =
          ability.damageType === 'Energy' || ability.damageType === 'Magic' || ability.damageType === 'Psychic'
            ? 'energy'
            : ability.damageType === 'Ranged'
              ? 'ranged'
              : 'melee';
        playAttack(soundKind);

        // Consumes Heroic Soul Charges if applicable (Magik's Unleash Hell)
        let soulBoost = 1;
        if (ability.consumesSoulCharges) {
          const sc = nextUnits[aIdx].statuses.find((s) => s.key === 'soul_charge');
          if (sc && sc.stacks) {
            soulBoost = 1 + sc.stacks * 0.25;
            nextUnits[aIdx].statuses = nextUnits[aIdx].statuses.filter((s) => s.key !== 'soul_charge');
            addPopup(attacker.uid, `UNLEASH ×${sc.stacks}!`, 'crit');
          }
        }

        const hits = ability.hits ?? 1;
        let anyCrit = false;

        for (const t of enemyTargets) {
          const tIdx = nextUnits.findIndex((u) => u.uid === t.uid);
          if (tIdx < 0) continue;
          const defender = nextUnits[tIdx];
          const wasFullHp = defender.hp === defender.maxHp;
          const matchup = getClassMatchup(nextUnits[aIdx].combatClass, defender.combatClass);

          // Real MAA Hit/Evasion check: Attacker Accuracy - Target Evasion
          const targetEvadePenalty =
            (defender.statuses.some((s) => s.key === 'webbed' || s.key === 'chilled' || s.key === 'dizzy') ? -22 : 0) +
            (defender.statuses.some((s) => s.key === 'lock_on') ? -18 : 0);
          const accPenalty = nextUnits[aIdx].statuses.some((s) => s.key === 'dizzy') ? -18 : 0;
          const statDelta = nextUnits[aIdx].accuracy + accPenalty + matchup.accuracyBonus - (defender.evasion + targetEvadePenalty);
          const hitChance = Math.min(0.99, Math.max(0.65, 0.88 + statDelta * 0.005));

          if (!ability.trueStrike && Math.random() > hitChance) {
            addPopup(t.uid, 'EVADED!', 'miss');
            pushLog(`${defender.name} evaded ${attacker.name}'s ${ability.name}!`);
            continue;
          }

          // Boon Buster strips non-heroic buffs
          if (ability.boonBuster) {
            const before = nextUnits[tIdx].statuses.length;
            nextUnits[tIdx].statuses = nextUnits[tIdx].statuses.filter(
              (s) => s.isDebuff || s.category === 'heroic',
            );
            if (nextUnits[tIdx].statuses.length < before) {
              addPopup(t.uid, 'BUFFS REMOVED', 'debuff');
            }
          }

          // Rogue Absorb Power copies target class
          if (ability.absorbClass) {
            nextUnits[aIdx].combatClass = defender.combatClass;
            addPopup(attacker.uid, `ABSORBED ${defender.combatClass.toUpperCase()}`, 'buff');
            pushLog(`${attacker.name} absorbed ${defender.name}'s ${defender.combatClass} class!`);
          }

          // Mockingbird Mock Combat shifts her class if attacked as Generalist
          if (defender.templateId === 'hero-mockingbird' && defender.combatClass !== getCounterClass(attacker.combatClass)) {
            const c = getCounterClass(attacker.combatClass);
            nextUnits[tIdx].combatClass = c;
            addPopup(defender.uid, `SHIFT → ${c.toUpperCase()}`, 'buff');
          }

          // Real MAA Damage Formula: Base Ability Damage + Attacker Attack - Target Defense
          const hasFocused = nextUnits[aIdx].statuses.some((s) => s.key === 'focused');
          const hasStr = nextUnits[aIdx].statuses.some((s) => s.key === 'strengthened');
          const hasWeak = nextUnits[aIdx].statuses.some((s) => s.key === 'weakened');
          const hasEnraged = nextUnits[aIdx].statuses.some((s) => s.key === 'enraged');
          const hasUnibeamFocus = nextUnits[aIdx].statuses.some((s) => s.key === 'unibeam_focus');
          const hasGreatPower = nextUnits[aIdx].statuses.some((s) => s.key === 'great_power');
          const targetExposed = defender.statuses.some((s) => s.key === 'exposed');
          const targetLockOn = defender.statuses.some((s) => s.key === 'lock_on');
          const targetBurning = defender.statuses.some((s) => s.key === 'burning');
          const targetShieldGuard = defender.statuses.some((s) => s.key === 'shield_guard');

          const debuffCount = defender.statuses.filter((s) => s.isDebuff).length;
          const paragonMult = ability.paragonExploiter ? 1 + debuffCount * 0.25 : 1;

          let totalDmg = 0;
          let targetCrit = false;
          let hpBeforeKill = nextUnits[tIdx].hp;

          for (let h = 0; h < hits; h += 1) {
            const effAtk =
              nextUnits[aIdx].attack *
              (hasStr ? 1.25 : 1) *
              (hasWeak ? 0.75 : 1) *
              (hasEnraged ? 1.22 : 1) *
              (hasUnibeamFocus ? 1.2 : 1) *
              (hasGreatPower ? 1.18 : 1);
            const baseAbilityDmg = effAtk * ability.power * soulBoost;
            const effDef =
              ability.ignoreDefense || matchup.ignoreDefense || hasFocused
                ? 0
                : defender.defense * (targetBurning ? 0.75 : 1);
            const coreRaw = Math.max(18, baseAbilityDmg + effAtk * 0.55 - effDef);
            const variance = 0.93 + Math.random() * 0.16;
            let mult = matchup.damageMultiplier * paragonMult * variance;
            if (targetExposed) mult *= 1.25;
            if (targetShieldGuard) mult *= 0.78;
            if (defender.enrageStacks > 0) mult *= Math.max(0.72, 1 - defender.enrageStacks * 0.08);

            const critChance = Math.min(
              0.95,
              Math.max(0.08, 0.18 + statDelta * 0.005 + (targetLockOn ? 0.35 : 0)),
            );
            const isCrit = matchup.guaranteedCrit || hasFocused || Math.random() < critChance;
            if (isCrit) {
              mult *= ability.deadlyCrits ? 2.0 : 1.5;
              anyCrit = true;
              targetCrit = true;
            }

            const dmg = Math.max(12, Math.round(coreRaw * mult));
            totalDmg += dmg;
            if (defender.side === 'ally') telemetryRef.current.damageTaken += dmg;

            if (nextUnits[tIdx].shield >= dmg) {
              nextUnits[tIdx].shield -= dmg;
              playBlock();
            } else {
              const rem = dmg - nextUnits[tIdx].shield;
              nextUnits[tIdx].shield = 0;
              nextUnits[tIdx].hp = nextUnits[tIdx].hp - rem;
            }
          }

          // Check Overkill thresholds (before clamping to 0!)
          if (defender.side === 'enemy' && nextUnits[tIdx].hp <= 0) {
            const overHp = Math.abs(nextUnits[tIdx].hp);
            const overRatio = overHp / Math.max(1, defender.maxHp);
            nextUnits[tIdx].hp = 0;
            telemetryRef.current.enemiesDefeated += 1;
            if (wasFullHp) {
              telemetryRef.current.oneShots += 1;
              addPopup(t.uid, 'ONE SHOT!', 'overkill');
            }
            if (overRatio >= 0.9) {
              telemetryRef.current.epicOverkills += 1;
              addPopup(t.uid, 'EPIC OVERKILL!', 'overkill');
            } else if (overRatio >= 0.6) {
              telemetryRef.current.massiveOverkills += 1;
              addPopup(t.uid, 'MASSIVE OVERKILL!', 'overkill');
            } else if (overRatio >= 0.3 && hpBeforeKill > 0) {
              telemetryRef.current.overkills += 1;
              addPopup(t.uid, 'OVERKILL!', 'overkill');
            }
          } else if (nextUnits[tIdx].hp < 0) {
            nextUnits[tIdx].hp = 0;
            if (defender.side === 'ally') telemetryRef.current.koCount += 1;
          }

          triggerAnim(t.uid, 'shake');
          if (attacker.templateId === 'hero-ghost-rider') {
            triggerHellfireVfx(t.uid);
          }
          addPopup(
            t.uid,
            targetCrit ? `CRIT ${totalDmg}!` : `-${totalDmg}`,
            targetCrit ? 'crit' : 'damage',
          );

          if (matchup.passiveName && attacker.side === 'ally' && matchup.relation === 'strong') {
            addPopup(attacker.uid, matchup.passiveName.toUpperCase(), 'buff');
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
                addPopup(t.uid, STATUS_META[eff.key].short, 'debuff');
              }
            }
          }

          // Authentic MAA Class Passives
          const hasFollowUpBuff = nextUnits[aIdx].statuses.some((s) => s.key === 'follow_up');
          if ((matchup.triggerFollowUp || hasFollowUpBuff) && nextUnits[tIdx].hp > 0) {
            followUpQueue.push({ targetId: t.uid });
          }
          if (matchup.triggerExtraTurn && attacker.extraTurns === 0) {
            grantExtraTurn = true;
            nextUnits[aIdx].extraTurns = 1;
          }
          if (matchup.triggerEnrageOnAttacker) {
            nextUnits[aIdx].enrageStacks = Math.min(3, nextUnits[aIdx].enrageStacks + 1);
            nextUnits[aIdx] = applyStatusToUnit(nextUnits[aIdx], 'enraged', 2);
          }
          if (matchup.triggerEnrageOnDefender && nextUnits[tIdx].hp > 0) {
            nextUnits[tIdx].enrageStacks = Math.min(3, nextUnits[tIdx].enrageStacks + 1);
            nextUnits[tIdx] = applyStatusToUnit(nextUnits[tIdx], 'enraged', 2);
            addPopup(t.uid, 'ENRAGED!', 'buff');
            pushLog(`${defender.name} Enraged from Scrapper hit!`);
          }
          const defenderHasReflexes = nextUnits[tIdx].statuses.some((s) => s.key === 'combat_reflexes');
          if (
            (matchup.triggerCounterOnDefender || defenderHasReflexes) &&
            nextUnits[tIdx].hp > 0 &&
            nextUnits[aIdx].hp > 0
          ) {
            counterQueue.push({ defenderId: t.uid });
          }
        }

        if (ability.effects) {
          for (const eff of ability.effects) {
            if (eff.target === 'self' && Math.random() <= eff.chance) {
              nextUnits[aIdx] = applyStatusToUnit(nextUnits[aIdx], eff.key, eff.turns, eff.value);
              addPopup(attacker.uid, STATUS_META[eff.key].short, 'buff');
            }
          }
        }

        if (anyCrit) playCrit();
        pushLog(`${attacker.name} used ${ability.name}.`);
      }

      // Scrapper Follow-Up Attacks
      for (const fu of followUpQueue) {
        const tIdx = nextUnits.findIndex((u) => u.uid === fu.targetId && u.hp > 0);
        if (tIdx >= 0) {
          const fuDmg = Math.max(14, Math.round(attacker.attack * 0.52));
          nextUnits[tIdx].hp = Math.max(0, nextUnits[tIdx].hp - fuDmg);
          if (nextUnits[tIdx].hp === 0 && nextUnits[tIdx].side === 'enemy') {
            telemetryRef.current.enemiesDefeated += 1;
          }
          addPopup(fu.targetId, `FOLLOW-UP -${fuDmg}`, 'crit');
          pushLog(`${attacker.name} triggered a Follow-Up Attack!`);
        }
      }

      // Infiltrator Counter-Attacks (Spider's Trap kills!)
      for (const ct of counterQueue) {
        const dIdx = nextUnits.findIndex((u) => u.uid === ct.defenderId && u.hp > 0);
        if (dIdx >= 0 && nextUnits[aIdx].hp > 0) {
          const cDmg = Math.max(12, Math.round(nextUnits[dIdx].attack * 0.45));
          nextUnits[aIdx].hp = Math.max(0, nextUnits[aIdx].hp - cDmg);
          if (nextUnits[aIdx].hp === 0 && nextUnits[aIdx].side === 'enemy') {
            telemetryRef.current.enemiesDefeated += 1;
            telemetryRef.current.counterKills += 1;
          }
          addPopup(attacker.uid, `COUNTER -${cDmg}`, 'damage');
          pushLog(`${nextUnits[dIdx].name} countered with Combat Reflexes!`);
        }
      }

      if (grantExtraTurn) {
        addPopup(attacker.uid, 'EXTRA TURN', 'buff');
        pushLog(`${attacker.name} triggered Tactical Maneuvers — extra turn!`);
      } else {
        nextUnits[aIdx].extraTurns = 0;
      }

      setUnits(nextUnits);

      if (isQuickKeepTurn && nextUnits[aIdx].hp > 0) {
        schedule(() => {
          const nextUsable = nextUnits[aIdx].abilities.find(
            (a) => !a.isQuickAction && (nextUnits[aIdx].cooldowns[a.id] ?? 0) === 0 && nextUnits[aIdx].stamina >= a.staminaCost,
          );
          setSelectedAbilityId(nextUsable?.id ?? null);
          setPhase('active');
        }, 420);
        return;
      }

      schedule(() => {
        advanceTurn(nextUnits, turnQueue, round, grantExtraTurn ? attacker.uid : undefined);
      }, 600);
    },
    [addPopup, advanceTurn, phase, pushLog, round, schedule, triggerAnim, triggerHellfireVfx, turnQueue, units],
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
    addPopup(activeUnit.uid, `+${restore} STA`, 'buff');
    pushLog(`${activeUnit.name} recharged stamina.`);
    schedule(() => advanceTurn(nextUnits, turnQueue, round), 400);
  }, [activeUnit, addPopup, advanceTurn, phase, pushLog, round, schedule, turnQueue, units]);

  // Enemy AI & Auto-Battle
  useEffect(() => {
    if (phase !== 'active' || !activeUnit) return;
    const shouldAiAct = activeUnit.side === 'enemy' || autoBattle;
    if (!shouldAiAct) return;

    const id = schedule(() => {
      const usable = activeUnit.abilities.filter(
        (a) =>
          (activeUnit.cooldowns[a.id] ?? 0) === 0 &&
          activeUnit.stamina >= a.staminaCost &&
          !(a.isQuickAction && activeUnit.usedQuickActionThisTurn),
      );
      if (usable.length === 0) {
        if (activeUnit.side === 'ally') handleRecharge();
        else advanceTurn(units, turnQueue, round);
        return;
      }
      const chosen =
        usable.find((a) => a.isQuickAction) ??
        usable.find((a) => a.cooldown > 0 && a.damageType !== 'Support') ??
        usable[0];
      const opposing = units.filter((u) => u.side !== activeUnit.side && u.hp > 0);
      const allied = units.filter((u) => u.side === activeUnit.side && u.hp > 0);

      if (chosen.target === 'ally' || chosen.target === 'all_allies' || chosen.target === 'self') {
        const lowest = [...allied].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        executeAbility(activeUnit.uid, chosen, lowest?.uid ?? activeUnit.uid);
      } else {
        const preferred =
          opposing.find((o) => getClassMatchup(activeUnit.combatClass, o.combatClass).relation === 'strong') ??
          [...opposing].sort((a, b) => a.hp - b.hp)[0];
        executeAbility(activeUnit.uid, chosen, preferred?.uid);
      }
    }, activeUnit.side === 'enemy' ? 680 : 480);

    return () => window.clearTimeout(id);
  }, [activeUnit, advanceTurn, autoBattle, executeAbility, handleRecharge, phase, round, schedule, turnQueue, units]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase === 'briefing' && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        playClick();
        setBriefing(null);
        advanceTurn(units, turnQueue, round);
        return;
      }
      if (phase !== 'active' || !activeUnit || activeUnit.side !== 'ally') return;
      if (['1', '2', '3', '4'].includes(e.key)) {
        const ab = activeUnit.abilities[Number(e.key) - 1];
        if (
          ab &&
          (activeUnit.cooldowns[ab.id] ?? 0) === 0 &&
          activeUnit.stamina >= ab.staminaCost &&
          !(ab.isQuickAction && activeUnit.usedQuickActionThisTurn)
        ) {
          playClick();
          setSelectedAbilityId(ab.id);
        }
      } else if (e.key.toLowerCase() === 'r') {
        handleRecharge();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeUnit, advanceTurn, handleRecharge, phase, round, turnQueue, units]);

  const handleStartWave = () => {
    playClick();
    setBriefing(null);
    advanceTurn(units, turnQueue, round);
  };

  const handleUnitClick = (target: Combatant) => {
    if (phase !== 'active' || !activeUnit || activeUnit.side !== 'ally' || !selectedAbility) return;
    if (target.hp <= 0) return;
    const isHostile = selectedAbility.target === 'enemy' || selectedAbility.target === 'all_enemies';
    if (isHostile && target.side === 'enemy') {
      executeAbility(activeUnit.uid, selectedAbility, target.uid);
    } else if (!isHostile && target.side === 'ally') {
      executeAbility(activeUnit.uid, selectedAbility, target.uid);
    }
  };

  const renderUnitCard = (unit: Combatant) => {
    const isAlive = unit.hp > 0;
    const isActive = unit.uid === activeUid && phase !== 'victory' && phase !== 'defeat' && phase !== 'roulette';
    const classMeta = getClassMeta(unit.combatClass);
    const anim = animMap[unit.uid];
    const animClass =
      anim === 'lunge-r'
        ? 'anim-lunge-right'
        : anim === 'lunge-l'
          ? 'anim-lunge-left'
          : anim === 'shake'
            ? 'anim-hit-shake'
            : '';

    const isValidTarget =
      phase === 'active' &&
      isAlive &&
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
    const buffCount = unit.statuses.filter((s) => !s.isDebuff).length;
    const debuffCount = unit.statuses.filter((s) => s.isDebuff).length;
    const visibleStatuses = unit.statuses.slice(0, 5); // Wiki-accurate max 5 icons shown!

    return (
      <div
        key={unit.uid}
        onClick={() => handleUnitClick(unit)}
        className={`relative rounded-xl border transition-all duration-150 select-none ${animClass} ${
          !isAlive ? 'opacity-35 grayscale pointer-events-none' : ''
        } ${
          isActive
            ? 'border-sky-300 bg-[#0d1729]/92 shadow-[0_0_24px_rgba(56,189,248,0.28)] scale-[1.02]'
            : isValidTarget
              ? 'border-amber-400/80 bg-[#0d1524]/88 hover:border-amber-300 cursor-pointer'
              : 'border-slate-700/80 bg-[#0a111d]/82'
        }`}
      >
        {unitPopups.map((p) => (
          <div
            key={p.id}
            className={`anim-popup-float absolute left-1/2 -top-2 z-30 pointer-events-none font-extrabold text-sm tracking-tight whitespace-nowrap drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] ${
              p.tone === 'overkill'
                ? 'text-yellow-300 text-base'
                : p.tone === 'crit'
                  ? 'text-amber-300 text-base'
                  : p.tone === 'heal'
                    ? 'text-emerald-300'
                    : p.tone === 'buff'
                      ? 'text-sky-300'
                      : p.tone === 'debuff'
                        ? 'text-rose-300'
                        : p.tone === 'miss'
                          ? 'text-slate-300'
                          : 'text-white'
            }`}
          >
            {p.text}
          </div>
        ))}

        <div className="p-2.5 sm:p-3 flex items-center gap-3">
          <div
            className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-lg overflow-hidden border shrink-0 bg-slate-950"
            style={{ borderColor: isActive ? '#7dd3fc' : `${unit.accentHex}99` }}
          >
            {unit.isAgent ? (
              <AgentPortraitCanvas config={agentConfig} assetsById={assetsById} className="w-full h-full object-cover" />
            ) : (
              <CombatSpriteAvatar
                unit={unit}
                pose={
                  anim === 'lunge-r' || anim === 'lunge-l'
                    ? 'attack'
                    : anim === 'shake'
                      ? 'hit'
                      : 'idle'
                }
                fallback={
                  unit.portraitUrl ? (
                    <>
                      <img src={unit.portraitUrl} alt={unit.name} referrerPolicy="no-referrer" className="w-full h-full object-cover object-top" />
                      <div className="scanlines-overlay absolute inset-0 pointer-events-none opacity-45" />
                    </>
                  ) : (
                    <EnemyFactionBadge
                      name={unit.name}
                      templateId={unit.templateId}
                      accentHex={unit.accentHex}
                      isBoss={unit.isBoss}
                    />
                  )
                }
              />
            )}
            {vfxBurstMap[unit.uid] !== undefined && (
              <img
                src={`/sprites/heroes/hero-ghost-rider/vfx_explosion_${vfxBurstMap[unit.uid]}.png`}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-30 w-full h-full object-contain scale-125 mix-blend-screen"
              />
            )}
            <span className="absolute bottom-0 right-0 z-20 px-1 py-0.5 text-[9px] font-bold bg-slate-950/90 text-slate-200">
              L{unit.level}
            </span>
          </div>

          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs sm:text-sm font-bold text-white truncate">{unit.name}</span>
                  {unit.isBoss && <span className="text-[10px] font-bold text-amber-300 uppercase shrink-0">Boss</span>}
                </div>
                <div className="flex items-center gap-1.5 text-[11px]">
                  <ClassIcon agentClass={unit.combatClass} size="xs" showLabel />
                  {matchup && matchup.relation !== 'neutral' && (
                    <span className={matchup.relation === 'strong' ? 'font-bold text-emerald-300' : 'font-bold text-rose-300'}>
                      · {matchup.relation === 'strong' ? 'STRONG' : 'WEAK'}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-mono tabular-nums shrink-0">
                {buffCount > 0 && <span className="text-emerald-300">+{buffCount}</span>}
                {debuffCount > 0 && <span className="text-rose-400">-{debuffCount}</span>}
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="h-2.5 rounded bg-slate-950/90 border border-slate-700/80 overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${unit.side === 'ally' ? 'bg-emerald-500' : 'bg-rose-500'}`}
                  style={{ width: `${hpPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-300">
                <span>
                  HP {unit.hp}/{unit.maxHp}
                  {unit.shield > 0 ? ` (+${unit.shield})` : ''}
                </span>
                {unit.side === 'ally' && <span className="text-sky-300">STA {unit.stamina}/{unit.maxStamina}</span>}
              </div>
              {unit.side === 'ally' && (
                <div className="h-1 rounded bg-slate-950/80 overflow-hidden">
                  <div className="h-full bg-sky-400 transition-all duration-200" style={{ width: `${stamPct}%` }} />
                </div>
              )}
            </div>

            {visibleStatuses.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {visibleStatuses.map((st) => {
                  const meta = STATUS_META[st.key];
                  const iconUrl = getEffectIconUrl(st.key);
                  return (
                    <span
                      key={st.key}
                      title={`${meta.label} (${st.category.toUpperCase()}) — ${meta.desc}`}
                      className={`inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded border ${meta.colorClass}`}
                    >
                      {iconUrl && (
                        <img
                          src={iconUrl}
                          alt=""
                          aria-hidden="true"
                          className="w-3 h-3 object-contain shrink-0"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                      )}
                      {meta.short} {st.stacks !== undefined ? `×${st.stacks}` : st.turns}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const upcomingOrder = useMemo(() => {
    const ids = activeUid ? [activeUid, ...turnQueue] : turnQueue;
    return ids
      .map((id) => units.find((u) => u.uid === id && u.hp > 0))
      .filter((u): u is Combatant => Boolean(u))
      .slice(0, 6);
  }, [activeUid, turnQueue, units]);

  return (
    <div className="rounded-2xl overflow-hidden border border-slate-700/80 bg-[#080d16] shadow-2xl flex flex-col">
      {/* Arena Header */}
      <div className="px-4 py-2.5 bg-[#0a111d] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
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

      {/* Authentic Blue/Red Turn Order Tray */}
      <div className="px-4 py-2 bg-[#0b1322] border-b border-slate-800/80 flex items-center gap-2 overflow-x-auto">
        <span className="text-[11px] font-semibold text-slate-400 uppercase whitespace-nowrap shrink-0 mr-1">
          Turn Order
        </span>
        {upcomingOrder.map((u, idx) => (
          <div
            key={`${u.uid}-${idx}`}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap border shrink-0 ${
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

      {/* Arena Stage */}
      <div className="relative min-h-[410px] sm:min-h-[440px] p-4 sm:p-6 flex flex-col justify-center overflow-hidden">
        <img src={assetBgUrl(mission.backgroundFile)} alt={mission.title} referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#060b14]/75 via-[#060b14]/45 to-[#060b14]/90" />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-12 items-center max-w-6xl w-full mx-auto">
          <div className="space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300/90">
              S.H.I.E.L.D. Squad · Team-Up: {mission.teamUpName}
            </div>
            {allies.map(renderUnitCard)}
          </div>
          <div className="space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-rose-300/90 lg:text-right">
              {mission.waves[waveIndex]?.label}
            </div>
            {enemies.map(renderUnitCard)}
          </div>
        </div>

        {/* Briefing Overlay */}
        {phase === 'briefing' && briefing && (
          <div className="absolute inset-0 z-30 bg-[#050911]/72 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="max-w-xl w-full rounded-2xl border border-sky-400/50 bg-[#0b1322] p-5 shadow-2xl space-y-4">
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

        {/* Authentic Boss Drop Roulette */}
        {phase === 'roulette' && (
          <div className="absolute inset-0 z-30 bg-[#050911]/82 backdrop-blur-sm flex items-center justify-center p-4">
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
                <p className="text-sm font-bold text-emerald-300">
                  Won: {claimedRoulette?.label}!
                </p>
              )}
            </div>
          </div>
        )}

        {/* Victory / Defeat with Real PvE Score Details Breakdown */}
        {(phase === 'victory' || phase === 'defeat') && outcomeSummary && (
          <div className="absolute inset-0 z-30 bg-[#050911]/84 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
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

              {/* Score Details Modifiers */}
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
              : fallbackHero
                ? [{ name: fallbackHero.passiveName, desc: fallbackHero.passiveDesc }]
                : [];
            const effectChips = wikiAbility
              ? wikiAbility.effects.map((ef) => {
                  const meta = wikiCatalog?.statusEffects[ef.name];
                  return {
                    key: `${ef.name}-${ef.scope}`,
                    name: ef.name,
                    scope: ef.scope,
                    kind: meta?.kind ?? 'special',
                    turns: meta?.turns ?? '',
                    desc: meta?.description ?? '',
                  };
                })
              : (inspectedAbility?.effects ?? []).map((ef, i) => {
                  const meta = STATUS_META[ef.key];
                  return {
                    key: `${ef.key}-${i}`,
                    name: meta?.label ?? ef.key,
                    scope: ef.target === 'target' ? '1 Foe' : ef.target === 'self' ? 'Self' : ef.target === 'all_enemies' ? 'All Foes' : 'All Allies',
                    kind: meta?.isDebuff ? 'debuff' : meta?.category === 'heroic' ? 'heroic' : 'buff',
                    turns: ef.turns ? String(ef.turns) : '',
                    desc: meta?.desc ?? '',
                  };
                });

            return (
              <div className="space-y-2.5">
                <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-4">
                  <div className="flex items-center gap-3 shrink-0 lg:w-52">
                    <ClassIcon agentClass={activeUnit.combatClass} size="md" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{activeUnit.name}&apos;s Turn</p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {activeUnit.usedQuickActionThisTurn
                          ? 'Quick Action used · pick attack'
                          : selectedAbility?.isQuickAction
                            ? 'Quick Action: keeps your turn!'
                            : 'Click target or press Execute'}
                      </p>
                    </div>
                  </div>

                  <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {activeUnit.abilities.map((ab, idx) => {
                      const cd = activeUnit.cooldowns[ab.id] ?? 0;
                      const noStam = activeUnit.stamina < ab.staminaCost;
                      const quickUsed = Boolean(ab.isQuickAction && activeUnit.usedQuickActionThisTurn);
                      const disabled = cd > 0 || noStam || quickUsed || phase !== 'active';
                      const isSelected = selectedAbilityId === ab.id;
                      return (
                        <button
                          key={ab.id}
                          disabled={disabled}
                          onMouseEnter={() => setHoveredAbilityId(ab.id)}
                          onMouseLeave={() => setHoveredAbilityId(null)}
                          onClick={() => {
                            playClick();
                            setSelectedAbilityId(ab.id);
                            if (
                              isSelected &&
                              (ab.target === 'self' || ab.target === 'all_allies' || ab.target === 'all_enemies')
                            ) {
                              executeAbility(activeUnit.uid, ab, activeUnit.uid);
                            }
                          }}
                          className={`p-2 rounded-lg border text-left flex items-center gap-2.5 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            isSelected
                              ? 'border-amber-400 bg-amber-500/15'
                              : 'border-slate-700 bg-slate-900/90 hover:border-sky-400/70'
                          }`}
                        >
                          <div className="relative w-10 h-10 rounded overflow-hidden border border-slate-700 shrink-0 bg-slate-950">
                            <img src={assetAbilityUrl(ab.iconFile)} alt={ab.name} referrerPolicy="no-referrer" className="w-full h-full object-cover pixelated" />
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

                {/* Passive & Ability Descriptor / Debuff Strip */}
                {(inspectedAbility || passiveChips.length > 0) && (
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

                    {passiveChips.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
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
                      </div>
                    )}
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
