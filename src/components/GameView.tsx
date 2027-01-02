import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Download,
  Gem,
  Play,
  RotateCcw,
  Shield,
  Star,
  Swords,
  Upload,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AgentClass,
  AgentConfig,
  AssetItem,
  GameSaveState,
  HeroDefinition,
  MissionDefinition,
  WikiHeroMoveset,
  WikiStatusEffect,
} from '../types';
import {
  AGENT_GEAR_CATALOG,
  assetAbilityUrl,
  assetAdvisorUrl,
  assetBgUrl,
  CAMPAIGN_MISSIONS,
  computeAgentIsoBonus,
  DEFAULT_GAME_SAVE,
  exportSaveToPlayerXml,
  GEAR_BY_ID,
  getIsoSpriteUrl,
  HERO_BY_ID,
  HERO_ROSTER,
  ISO8_CATALOG,
  ISO_BY_ID,
  parsePlayerXml,
  xpForNextLevel,
} from '../game/gameData';
import { getClassMeta, renderAgentToCanvas } from '../utils/format';
import { BattleStage } from './BattleStage';
import { ClassIcon } from './ClassIcon';
import { playBuff, playClick, setSoundMuted } from '../game/audio';

interface GameViewProps {
  agentConfig: AgentConfig;
  heads: AssetItem[];
  hair: AssetItem[];
  assetsById: Map<string, AssetItem>;
  save: GameSaveState;
  onUpdateSave: React.Dispatch<React.SetStateAction<GameSaveState>>;
  onOpenCreator: () => void;
}

type HubTab = 'missions' | 'squad' | 'armory' | 'iso8' | 'guide';

const AgentBadgePreview: React.FC<{
  config: AgentConfig;
  assetsById: Map<string, AssetItem>;
}> = ({ config, assetsById }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    renderAgentToCanvas(
      ref.current,
      { ...config, backdropMode: 'shield', showFrame: false, scanlines: true },
      assetsById.get(config.headId),
      assetsById.get(config.hairId),
      undefined,
      140,
    ).catch(() => {});
  }, [config, assetsById]);
  return <canvas ref={ref} className="w-full h-full object-cover" />;
};

export const GameView: React.FC<GameViewProps> = ({
  agentConfig,
  heads,
  hair,
  assetsById,
  save,
  onUpdateSave,
  onOpenCreator,
}) => {
  const [hubTab, setHubTab] = useState<HubTab>('missions');
  const [activeMission, setActiveMission] = useState<MissionDefinition | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeEquipSlot, setActiveEquipSlot] = useState<number>(0);
  const [activeIsoSlot, setActiveIsoSlot] = useState<number>(0);
  const [dossierHero, setDossierHero] = useState<HeroDefinition | null>(null);
  const [wikiData, setWikiData] = useState<{
    movesets: Record<string, WikiHeroMoveset>;
    statusEffects: Record<string, WikiStatusEffect>;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let alive = true;
    fetch('/api/wiki-catalog')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (alive && data?.movesets && data?.statusEffects) {
          setWikiData({ movesets: data.movesets, statusEffects: data.statusEffects });
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    setSoundMuted(save.soundMuted);
  }, [save.soundMuted]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((curr) => (curr === msg ? null : curr)), 3200);
  };

  const handleToggleMute = () => {
    onUpdateSave((prev) => ({ ...prev, soundMuted: !prev.soundMuted }));
  };

  const handleDeployMission = (mission: MissionDefinition) => {
    playClick();
    if (save.energy < mission.energyCost) {
      showNotice(`Need ${mission.energyCost} Energy to deploy. Use Refill Energy to top up.`);
      return;
    }
    onUpdateSave((prev) => ({ ...prev, energy: Math.max(0, prev.energy - mission.energyCost) }));
    setActiveMission(mission);
  };

  const handleAssignHeroDeploy = (mission: MissionDefinition) => {
    const req = mission.deployReqClass;
    const candidate = HERO_ROSTER.find(
      (h) =>
        save.ownedHeroIds.includes(h.id) &&
        !save.selectedAllyIds.includes(h.id) &&
        (req === 'Any' || h.heroClass === req),
    ) ?? HERO_ROSTER.find((h) => save.ownedHeroIds.includes(h.id) && (req === 'Any' || h.heroClass === req));

    if (!candidate) {
      showNotice(`Recruit a ${req} hero to complete this optional Deploy (+500 score).`);
      return;
    }
    playBuff();
    onUpdateSave((prev) => ({
      ...prev,
      activeDeployments: { ...prev.activeDeployments, [mission.id]: candidate.id },
    }));
    showNotice(`Deployed ${candidate.name} on ${mission.code} (+500 Mission Score on win!).`);
  };

  const handleRefillEnergy = () => {
    playBuff();
    onUpdateSave((prev) => ({ ...prev, energy: prev.maxEnergy }));
    showNotice('Energy restored to full capacity.');
  };

  const handleBattleComplete = (
    mission: MissionDefinition,
    result: {
      won: boolean;
      score: number;
      stars: number;
      silverEarned: number;
      xpEarned: number;
      cpEarned: number;
      droppedGearId?: string;
      droppedIsoId?: string;
    },
  ) => {
    onUpdateSave((prev) => {
      let nextLevel = prev.level;
      let nextXp = prev.xp + result.xpEarned;
      let needed = xpForNextLevel(nextLevel);
      while (nextXp >= needed) {
        nextXp -= needed;
        nextLevel += 1;
        needed = xpForNextLevel(nextLevel);
      }

      const prevProg = prev.missionProgress[mission.id] ?? { bestScore: 0, stars: 0, clears: 0 };
      const nextOwnedGear =
        result.droppedGearId && !prev.ownedGearIds.includes(result.droppedGearId)
          ? [...prev.ownedGearIds, result.droppedGearId]
          : prev.ownedGearIds;
      const nextOwnedIso =
        result.droppedIsoId && !prev.ownedIsoIds.includes(result.droppedIsoId)
          ? [...prev.ownedIsoIds, result.droppedIsoId]
          : prev.ownedIsoIds;

      const nextHeroLevels = { ...prev.heroLevels };
      if (result.won && result.stars >= 4) {
        for (const allyId of prev.selectedAllyIds) {
          const cur = nextHeroLevels[allyId] ?? 1;
          if (cur < nextLevel + 1) nextHeroLevels[allyId] = cur + 1;
        }
      }

      const nextDeployments = { ...prev.activeDeployments };
      if (result.won) delete nextDeployments[mission.id];

      return {
        ...prev,
        level: nextLevel,
        xp: nextXp,
        silver: prev.silver + result.silverEarned,
        cp: prev.cp + result.cpEarned,
        energy: nextLevel > prev.level ? prev.maxEnergy : prev.energy,
        ownedGearIds: nextOwnedGear,
        ownedIsoIds: nextOwnedIso,
        activeDeployments: nextDeployments,
        heroLevels: nextHeroLevels,
        battlesWon: prev.battlesWon + (result.won ? 1 : 0),
        battlesLost: prev.battlesLost + (result.won ? 0 : 1),
        missionProgress: {
          ...prev.missionProgress,
          [mission.id]: {
            bestScore: Math.max(prevProg.bestScore, result.score),
            stars: Math.max(prevProg.stars, result.stars),
            clears: prevProg.clears + (result.won ? 1 : 0),
          },
        },
      };
    });
  };

  const handleToggleHeroInSquad = (heroId: string) => {
    playClick();
    onUpdateSave((prev) => {
      if (prev.selectedAllyIds.includes(heroId)) {
        if (prev.selectedAllyIds.length <= 1) {
          showNotice('Keep at least 1 hero deployed alongside your Agent.');
          return prev;
        }
        return { ...prev, selectedAllyIds: prev.selectedAllyIds.filter((id) => id !== heroId) };
      }
      if (prev.selectedAllyIds.length >= 2) {
        return { ...prev, selectedAllyIds: [prev.selectedAllyIds[1], heroId] };
      }
      return { ...prev, selectedAllyIds: [...prev.selectedAllyIds, heroId] };
    });
  };

  const handleRecruitHero = (heroId: string, cpCost: number, name: string) => {
    if (save.cp < cpCost) {
      showNotice(`Need ${cpCost} Command Points to recruit ${name}.`);
      return;
    }
    playBuff();
    onUpdateSave((prev) => ({
      ...prev,
      cp: prev.cp - cpCost,
      ownedHeroIds: [...prev.ownedHeroIds, heroId],
      heroLevels: { ...prev.heroLevels, [heroId]: Math.max(1, prev.level - 1) },
    }));
    showNotice(`${name} recruited to your roster!`);
  };

  const handleTrainHero = (heroId: string, name: string) => {
    const currentLv = save.heroLevels[heroId] ?? 1;
    const cost = 300 * currentLv;
    if (save.silver < cost) {
      showNotice(`Need ${cost.toLocaleString()} Silver to train ${name}.`);
      return;
    }
    playBuff();
    onUpdateSave((prev) => ({
      ...prev,
      silver: prev.silver - cost,
      heroLevels: { ...prev.heroLevels, [heroId]: currentLv + 1 },
    }));
    showNotice(`${name} trained to Level ${currentLv + 1}!`);
  };

  const handleBuyGear = (gearId: string, cost: number, name: string) => {
    if (save.silver < cost) {
      showNotice(`Need ${cost.toLocaleString()} Silver to unlock ${name}.`);
      return;
    }
    playBuff();
    onUpdateSave((prev) => ({
      ...prev,
      silver: prev.silver - cost,
      ownedGearIds: [...prev.ownedGearIds, gearId],
    }));
    showNotice(`Purchased ${name}! Equip it in Slot ${activeEquipSlot + 1}.`);
  };

  const handleEquipGear = (gearId: string, slotIdx: number) => {
    playClick();
    onUpdateSave((prev) => {
      const next: [string, string, string, string] = [...prev.equippedGearIds] as [
        string,
        string,
        string,
        string,
      ];
      const existingIdx = next.indexOf(gearId);
      if (existingIdx >= 0 && existingIdx !== slotIdx) next[existingIdx] = next[slotIdx];
      next[slotIdx] = gearId;
      return { ...prev, equippedGearIds: next };
    });
  };

  const handleBuyIso = (isoId: string, cost: number, name: string) => {
    if (save.silver < cost) {
      showNotice(`Need ${cost.toLocaleString()} Silver to synthesize ${name}.`);
      return;
    }
    playBuff();
    onUpdateSave((prev) => ({
      ...prev,
      silver: prev.silver - cost,
      ownedIsoIds: prev.ownedIsoIds.includes(isoId) ? prev.ownedIsoIds : [...prev.ownedIsoIds, isoId],
    }));
    showNotice(`Synthesized ${name}!`);
  };

  const handleEquipIso = (isoId: string | null, slotIdx: number) => {
    playClick();
    onUpdateSave((prev) => {
      const next = [...prev.equippedAgentIsoIds];
      while (next.length < 6) next.push(null);
      if (isoId) {
        const oldIdx = next.indexOf(isoId);
        if (oldIdx >= 0 && oldIdx !== slotIdx) next[oldIdx] = null;
      }
      next[slotIdx] = isoId;
      return { ...prev, equippedAgentIsoIds: next };
    });
  };

  const handleExportXml = () => {
    const xml = exportSaveToPlayerXml(save, agentConfig.callsign, agentConfig.agentClass);
    const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'player.xml';
    link.click();
    URL.revokeObjectURL(url);
    showNotice('Exported player.xml (with inventory & iso_slots).');
  };

  const handleImportXml = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parsePlayerXml(String(reader.result ?? ''), DEFAULT_GAME_SAVE);
      if (!parsed) {
        showNotice('Could not parse player.xml. Check that it matches the exported format.');
        return;
      }
      onUpdateSave(parsed);
      showNotice('Imported player.xml save data.');
    };
    reader.readAsText(file);
  };

  if (activeMission) {
    return (
      <BattleStage
        mission={activeMission}
        save={save}
        agentConfig={agentConfig}
        heads={heads}
        hair={hair}
        assetsById={assetsById}
        hasActiveDeploy={Boolean(save.activeDeployments[activeMission.id])}
        onToggleMute={handleToggleMute}
        onComplete={(result) => handleBattleComplete(activeMission, result)}
        onExit={() => setActiveMission(null)}
      />
    );
  }

  const xpNeeded = xpForNextLevel(save.level);
  const xpPct = Math.min(100, Math.round((save.xp / xpNeeded) * 100));
  const totalStars = Object.values(save.missionProgress).reduce((s, p) => s + p.stars, 0);
  const maxStars = CAMPAIGN_MISSIONS.length * 5;
  const isoBonus = computeAgentIsoBonus(save);
  const agentStats = {
    health: 420 + (save.level - 1) * 48 + isoBonus.health,
    stamina: 120 + (save.level - 1) * 6 + isoBonus.stamina,
    attack: 88 + (save.level - 1) * 11 + isoBonus.attack,
    defense: 64 + (save.level - 1) * 7 + isoBonus.defense,
    accuracy: 96 + (save.level - 1) * 3 + isoBonus.accuracy,
    evasion: 82 + (save.level - 1) * 3 + isoBonus.evasion,
  };

  const ch1Missions = CAMPAIGN_MISSIONS.filter((m) => m.chapter === 'Chapter 1: The Pulse');
  const specOpsMissions = CAMPAIGN_MISSIONS.filter((m) => m.chapter === 'Spec Ops & Bonus');

  const classWheel = [
    { cls: 'Blaster', beats: 'Bruiser', passive: 'Focused Attacks (guaranteed Crit, ignores Def)', color: 'text-sky-300' },
    { cls: 'Bruiser', beats: 'Scrapper', passive: 'Enraged (triggers attacking OR hit by Scrapper)', color: 'text-rose-300' },
    { cls: 'Scrapper', beats: 'Infiltrator', passive: 'Follow-Up Attack (bonus second strike)', color: 'text-amber-300' },
    { cls: 'Infiltrator', beats: 'Tactician', passive: 'Combat Reflexes (counter-attacks)', color: 'text-violet-300' },
    { cls: 'Tactician', beats: 'Blaster', passive: 'Tactical Maneuvers (bonus extra turn)', color: 'text-emerald-300' },
  ];

  return (
    <div className="space-y-6">
      {/* Command Header */}
      <div className="rounded-2xl border border-slate-800 bg-[#0d1422] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-16 h-16 rounded-xl overflow-hidden border border-sky-400/50 bg-slate-950 shrink-0">
            <AgentBadgePreview config={agentConfig} assetsById={assetsById} />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-extrabold text-white truncate">{agentConfig.callsign}</h2>
              <ClassIcon agentClass={agentConfig.agentClass} size="sm" showLabel className="text-xs" />
              <span className="text-slate-600">·</span>
              <span className="text-xs font-mono tabular-nums text-slate-300">Level {save.level}</span>
            </div>
            <div className="flex items-center gap-2 max-w-xs">
              <div className="flex-1 h-2 rounded bg-slate-950 border border-slate-700 overflow-hidden">
                <div className="h-full bg-sky-400 transition-all" style={{ width: `${xpPct}%` }} />
              </div>
              <span className="text-[11px] font-mono tabular-nums text-slate-400 whitespace-nowrap">
                {save.xp}/{xpNeeded} XP
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {totalStars}/{maxStars} Stars · {save.battlesWon} Wins · Active:{' '}
              {save.selectedAllyIds.map((id) => HERO_BY_ID.get(id)?.name).filter(Boolean).join(' & ')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
          <div>
            <p className="text-[11px] text-slate-400">Silver</p>
            <p className="text-base font-bold font-mono tabular-nums text-slate-100">{save.silver.toLocaleString()}</p>
          </div>
          <div>
            <p className="text-[11px] text-slate-400">Command Pts</p>
            <p className="text-base font-bold font-mono tabular-nums text-amber-300">{save.cp} CP</p>
          </div>
          <div>
            <p className="text-[11px] text-slate-400">Energy</p>
            <p className="text-base font-bold font-mono tabular-nums text-sky-300">
              {save.energy}/{save.maxEnergy}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {save.energy < save.maxEnergy && (
              <button
                onClick={handleRefillEnergy}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-sky-200 cursor-pointer whitespace-nowrap"
              >
                Refill Energy
              </button>
            )}
            <button
              onClick={handleToggleMute}
              aria-label="Toggle Sound"
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 cursor-pointer"
            >
              {save.soundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-lg border border-sky-400/40 bg-sky-950/35 text-xs font-medium text-sky-100">
          {notice}
        </div>
      )}

      {/* Hub Segmented Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800 overflow-x-auto">
          {(
            [
              { id: 'missions', label: 'Missions', icon: <Swords className="w-3.5 h-3.5" /> },
              { id: 'squad', label: 'Squad & Recruit', icon: <Users className="w-3.5 h-3.5" /> },
              { id: 'armory', label: 'Agent Armory', icon: <Shield className="w-3.5 h-3.5" /> },
              { id: 'iso8', label: 'Iso-8 Lab', icon: <Gem className="w-3.5 h-3.5" /> },
              { id: 'guide', label: 'Formulas & Save', icon: <RotateCcw className="w-3.5 h-3.5" /> },
            ] as Array<{ id: HubTab; label: string; icon: React.ReactNode }>
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                playClick();
                setHubTab(tab.id);
              }}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                hubTab === tab.id
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        <button onClick={onOpenCreator} className="text-xs font-semibold text-sky-300 hover:text-sky-200 cursor-pointer whitespace-nowrap">
          Customize Agent Look →
        </button>
      </div>

      {/* === TAB: MISSIONS === */}
      {hubTab === 'missions' && (
        <div className="space-y-8">
          <section className="space-y-3">
            <div>
              <h3 className="text-base font-bold text-white">Season 1 · Chapter 1: The Pulse</h3>
              <p className="text-xs text-slate-400">
                Wiki-verified locations, team-ups, bosses (Viper, Whiplash, Baron Zemo, M.O.D.O.K., Loki, Abomination), and optional Hero Deploys (+500 score).
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {ch1Missions.map((m) => {
                const prog = save.missionProgress[m.id];
                const deployedId = save.activeDeployments[m.id];
                const deployedHero = deployedId ? HERO_BY_ID.get(deployedId) : undefined;
                return (
                  <article key={m.id} className="rounded-xl overflow-hidden border border-slate-800 bg-[#0d1422] flex flex-col">
                    <div className="relative h-36 overflow-hidden bg-slate-950">
                      <img src={assetBgUrl(m.backgroundFile)} alt={m.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0d1422] via-black/35 to-transparent" />
                      <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-bold text-sky-300">
                            {m.code} · {m.location}
                          </p>
                          <h4 className="text-base font-extrabold text-white leading-tight">{m.title}</h4>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star key={n} className={`w-3.5 h-3.5 ${(prog?.stars ?? 0) >= n ? 'text-amber-400 fill-amber-400' : 'text-slate-600'}`} />
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <p className="text-xs text-slate-300 leading-relaxed">{m.summary}</p>
                        <p className="text-[11px] text-slate-400">
                          Team-Up: <span className="text-slate-200">{m.teamUpName}</span> · Drops: {m.bossDropNames.join(', ')}
                        </p>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          +{m.rewardSilver} Silver · +{m.rewardXp} XP · +{m.rewardCp} CP · Lv {m.recommendedLevel}+
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                        <button
                          onClick={() => handleAssignHeroDeploy(m)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer whitespace-nowrap ${
                            deployedHero
                              ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-200'
                              : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-400/50'
                          }`}
                        >
                          {deployedHero ? `Deployed: ${deployedHero.name}` : `Deploy (${m.deployReqClass}) +500`}
                        </button>
                        <button
                          onClick={() => handleDeployMission(m)}
                          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          Play ({m.energyCost})
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-base font-bold text-white">Spec Ops &amp; Bonus Arenas</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {specOpsMissions.map((m) => {
                const prog = save.missionProgress[m.id];
                return (
                  <article key={m.id} className="rounded-xl overflow-hidden border border-slate-800 bg-[#0d1422] flex flex-col sm:flex-row">
                    <div className="relative sm:w-44 h-32 sm:h-auto shrink-0 bg-slate-950">
                      <img src={assetBgUrl(m.backgroundFile)} alt={m.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-sm font-extrabold text-white">{m.code} · {m.title}</h4>
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star key={n} className={`w-3 h-3 ${(prog?.stars ?? 0) >= n ? 'text-amber-400 fill-amber-400' : 'text-slate-600'}`} />
                            ))}
                          </div>
                        </div>
                        <p className="text-xs text-slate-400 mt-1">{m.summary}</p>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-400 tabular-nums">+{m.rewardCp} CP · +{m.rewardSilver} Silver</span>
                        <button
                          onClick={() => handleDeployMission(m)}
                          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          Play ({m.energyCost})
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* === TAB: SQUAD & RECRUIT === */}
      {hubTab === 'squad' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {HERO_ROSTER.map((hero) => {
            const owned = save.ownedHeroIds.includes(hero.id);
            const selected = save.selectedAllyIds.includes(hero.id);
            const lv = save.heroLevels[hero.id] ?? 1;
            const trainCost = 300 * lv;
            const clsMeta = getClassMeta(hero.heroClass);
            return (
              <div
                key={hero.id}
                className={`rounded-xl border p-4 bg-[#0d1422] flex flex-col justify-between gap-4 ${selected ? 'border-sky-400/70' : 'border-slate-800'}`}
              >
                <div className="flex items-start gap-3.5">
                  <div className="relative w-16 h-16 rounded-lg overflow-hidden border border-slate-700 shrink-0 bg-slate-950">
                    <img src={assetAdvisorUrl(hero.portraitFile)} alt={hero.name} referrerPolicy="no-referrer" className="w-full h-full object-cover object-top" />
                    <div className="scanlines-overlay absolute inset-0 opacity-40" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-extrabold text-white truncate">{hero.name}</h4>
                      {selected && <span className="text-[10px] font-bold text-sky-300 uppercase">Active</span>}
                    </div>
                    <p className="text-xs text-slate-400 flex items-center gap-1.5 flex-wrap">
                      <ClassIcon agentClass={hero.heroClass} size="xs" showLabel />
                      <span>· {hero.faction}{owned ? ` · Lv ${lv}` : ''}</span>
                    </p>
                    <p className="text-[11px] text-slate-300 pt-0.5 leading-snug line-clamp-2">
                      {hero.passiveName}: {hero.passiveDesc}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {hero.abilities.map((ab) => (
                    <div key={ab.id} title={`${ab.name}: ${ab.description}`} className="p-1.5 rounded bg-slate-900/90 border border-slate-800 flex flex-col items-center gap-1">
                      <img src={assetAbilityUrl(ab.iconFile)} alt={ab.name} referrerPolicy="no-referrer" className="w-8 h-8 rounded pixelated" />
                      <span className="text-[9px] text-slate-400 truncate w-full text-center">
                        {ab.isQuickAction ? '⚡' : ''}{ab.name.split(' ')[0]}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={() => setDossierHero(hero)}
                    title="Open character dossier"
                    className="px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-sky-200 cursor-pointer flex items-center gap-1 shrink-0"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Info
                  </button>
                  {owned ? (
                    <>
                      <button
                        onClick={() => handleToggleHeroInSquad(hero.id)}
                        className={`flex-1 py-2 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                          selected
                            ? 'bg-sky-500/20 text-sky-200 border border-sky-400/50'
                            : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                        }`}
                      >
                        {selected ? 'In Squad' : 'Deploy'}
                      </button>
                      <button
                        onClick={() => handleTrainHero(hero.id, hero.name)}
                        className="px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
                      >
                        Train ({trainCost})
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => handleRecruitHero(hero.id, hero.cpCost, hero.name)}
                      className="flex-1 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer whitespace-nowrap"
                    >
                      Recruit ({hero.cpCost} CP)
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* === TAB: AGENT ARMORY === */}
      {hubTab === 'armory' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-800 bg-[#0d1422] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Equipped Agent Action Bar</h3>
              <span className="text-xs text-slate-400">Pick a slot, then click owned gear to equip</span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {save.equippedGearIds.map((gId, idx) => {
                const gear = GEAR_BY_ID.get(gId);
                return (
                  <button
                    key={idx}
                    onClick={() => setActiveEquipSlot(idx)}
                    className={`p-3 rounded-lg border text-left flex items-center gap-3 cursor-pointer transition ${
                      activeEquipSlot === idx
                        ? 'border-amber-400 bg-amber-500/12'
                        : 'border-slate-700 bg-slate-900/90 hover:border-sky-400/50'
                    }`}
                  >
                    {gear && (
                      <img src={assetAbilityUrl(gear.ability.iconFile)} alt={gear.name} referrerPolicy="no-referrer" className="w-11 h-11 rounded border border-slate-700 pixelated shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold text-sky-300">Slot {idx + 1}</p>
                      <p className="text-xs font-bold text-white truncate">{gear?.name ?? 'Empty'}</p>
                      <p className="text-[10px] text-slate-400 truncate">
                        {gear?.ability.isQuickAction ? 'QUICK · ' : ''}{gear?.slot}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {AGENT_GEAR_CATALOG.map((gear) => {
              const owned = save.ownedGearIds.includes(gear.id);
              const equippedSlot = save.equippedGearIds.indexOf(gear.id);
              return (
                <div key={gear.id} className={`rounded-xl border p-4 bg-[#0d1422] flex flex-col justify-between gap-3 ${equippedSlot >= 0 ? 'border-sky-400/60' : 'border-slate-800'}`}>
                  <div className="flex items-start gap-3">
                    <img src={assetAbilityUrl(gear.ability.iconFile)} alt={gear.name} referrerPolicy="no-referrer" className="w-12 h-12 rounded-lg border border-slate-700 pixelated shrink-0 bg-slate-950" />
                    <div className="min-w-0 space-y-0.5">
                      <h4 className="text-sm font-bold text-white truncate">{gear.name}</h4>
                      <p className="text-[11px] text-slate-400">{gear.slot} · {gear.rarity} · {gear.ability.damageType}</p>
                      <p className="text-xs text-slate-300 leading-snug pt-0.5">{gear.ability.description}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] font-mono text-slate-400">
                      {gear.ability.staminaCost} STA · CD {gear.ability.cooldown}
                    </span>
                    {owned ? (
                      <button
                        onClick={() => handleEquipGear(gear.id, activeEquipSlot)}
                        className="px-3.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        {equippedSlot >= 0 ? `Equipped (Slot ${equippedSlot + 1})` : `Equip Slot ${activeEquipSlot + 1}`}
                      </button>
                    ) : (
                      <button
                        onClick={() => handleBuyGear(gear.id, gear.costSilver, gear.name)}
                        className="px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer whitespace-nowrap"
                      >
                        Buy ({gear.costSilver.toLocaleString()})
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* === TAB: ISO-8 LAB (6 CORE STATS) === */}
      {hubTab === 'iso8' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="rounded-xl border border-slate-800 bg-[#0d1422] p-5 space-y-3">
              <h3 className="text-sm font-bold text-white">Agent 6 Core Stats (with Iso-8)</h3>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    ['Health', agentStats.health, isoBonus.health, 'text-emerald-300'],
                    ['Stamina', agentStats.stamina, isoBonus.stamina, 'text-sky-300'],
                    ['Attack', agentStats.attack, isoBonus.attack, 'text-rose-300'],
                    ['Defense', agentStats.defense, isoBonus.defense, 'text-blue-300'],
                    ['Accuracy', agentStats.accuracy, isoBonus.accuracy, 'text-violet-300'],
                    ['Evasion', agentStats.evasion, isoBonus.evasion, 'text-amber-300'],
                  ] as const
                ).map(([label, total, bonus, color]) => (
                  <div key={label} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                    <p className="text-[11px] text-slate-400">{label}</p>
                    <p className={`text-base font-bold font-mono tabular-nums ${color}`}>
                      {total}
                      {bonus > 0 && <span className="text-[11px] text-slate-400"> (+{bonus})</span>}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-2 rounded-xl border border-slate-800 bg-[#0d1422] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Agent Iso-8 Slots (6 Max)</h3>
                <span className="text-xs text-slate-400">Select a slot, then click a shard below</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[0, 1, 2, 3, 4, 5].map((idx) => {
                  const id = save.equippedAgentIsoIds[idx];
                  const iso = id ? ISO_BY_ID.get(id) : undefined;
                  return (
                    <button
                      key={idx}
                      onClick={() => setActiveIsoSlot(idx)}
                      className={`p-3 rounded-lg border text-left cursor-pointer transition ${
                        activeIsoSlot === idx
                          ? 'border-amber-400 bg-amber-500/12'
                          : 'border-slate-700 bg-slate-900 hover:border-sky-400/50'
                      }`}
                    >
                      <p className="text-[10px] font-bold text-slate-400">Slot {idx + 1}</p>
                      {iso ? (
                        <div className="flex items-center gap-2.5 mt-1">
                          <img
                            src={getIsoSpriteUrl(iso)}
                            alt={iso.name}
                            className="w-9 h-9 object-contain shrink-0 drop-shadow-[0_0_8px_rgba(255,255,255,0.2)]"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">{iso.name}</p>
                            <p className="text-[11px] font-mono" style={{ color: iso.colorHex }}>
                              +{iso.bonus} {iso.stat}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500 mt-1">Empty</p>
                      )}
                    </button>
                  );
                })}
              </div>
              {save.equippedAgentIsoIds[activeIsoSlot] && (
                <button
                  onClick={() => handleEquipIso(null, activeIsoSlot)}
                  className="text-xs font-semibold text-rose-300 hover:text-rose-200 cursor-pointer"
                >
                  Clear Slot {activeIsoSlot + 1}
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {ISO8_CATALOG.map((iso) => {
              const owned = save.ownedIsoIds.includes(iso.id);
              const eqSlot = save.equippedAgentIsoIds.indexOf(iso.id);
              return (
                <div key={iso.id} className="p-3.5 rounded-xl border border-slate-800 bg-[#0d1422] flex flex-col justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-lg bg-slate-950/90 border border-slate-800 flex items-center justify-center shrink-0">
                      <img
                        src={getIsoSpriteUrl(iso)}
                        alt={iso.name}
                        className="w-10 h-10 object-contain drop-shadow-[0_0_8px_rgba(255,255,255,0.22)]"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold" style={{ color: iso.colorHex }}>
                        {iso.isoType} · Tier {iso.tier}
                      </p>
                      <h4 className="text-sm font-bold text-white truncate">{iso.name}</h4>
                      <p className="text-xs text-slate-300 font-mono">+{iso.bonus} {iso.stat}</p>
                    </div>
                  </div>
                  {owned ? (
                    <button
                      onClick={() => handleEquipIso(iso.id, activeIsoSlot)}
                      className="w-full py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 text-xs font-semibold cursor-pointer"
                    >
                      {eqSlot >= 0 ? `Slotted (#${eqSlot + 1})` : `Slot in #${activeIsoSlot + 1}`}
                    </button>
                  ) : (
                    <button
                      onClick={() => handleBuyIso(iso.id, iso.costSilver, iso.name)}
                      className="w-full py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer"
                    >
                      Synthesize ({iso.costSilver.toLocaleString()})
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* === TAB: FORMULAS & SAVE === */}
      {hubTab === 'guide' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-800 bg-[#0d1422] p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-white">MAA Class Wheel &amp; Verified Formulas</h3>
              <p className="text-xs text-slate-400">
                Engine matches the documented Playdom combat rules and Wiki reference formulas.
              </p>
            </div>
            <div className="space-y-2">
              {classWheel.map((row) => (
                <div key={row.cls} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center gap-3">
                  <ClassIcon agentClass={row.cls as AgentClass} size="xs" showLabel className="text-xs w-24 shrink-0" />
                  <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <ClassIcon agentClass={row.beats as AgentClass} size="xs" showLabel className="text-xs w-24 shrink-0" />
                  <span className="text-[11px] text-slate-400">{row.passive}</span>
                </div>
              ))}
            </div>
            <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono text-slate-300 space-y-1">
              <p>Damage ≈ BaseAbilityDmg + Attack - Defense</p>
              <p>Hit/Crit Factor = Attacker Accuracy - Target Evasion</p>
              <p>Overkill: ≥30% (250) · Massive ≥60% (450) · Epic ≥90% (750)</p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0d1422] p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-white">player.xml Save Schema</h3>
              <p className="text-xs text-slate-400">
                Exports currencies, &lt;inventory&gt; (items + iso8), &lt;iso_slots&gt;, hero roster levels, equipped armory, and mission mastery stars.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button onClick={handleExportXml} className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold cursor-pointer">
                <Download className="w-4 h-4" />
                Export player.xml
              </button>
              <button onClick={() => fileInputRef.current?.click()} className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-xs font-semibold cursor-pointer">
                <Upload className="w-4 h-4" />
                Import player.xml
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xml"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleImportXml(file);
                  e.target.value = '';
                }}
              />
              <button
                onClick={() => {
                  onUpdateSave(DEFAULT_GAME_SAVE);
                  showNotice('Progress reset to starter squad.');
                }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-rose-500/40 bg-rose-950/25 hover:bg-rose-950/45 text-rose-200 text-xs font-semibold cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Reset Progress
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === HERO DOSSIER MODAL (Official MAA Wiki Bio, Ratings, Passives, Abilities & Iso-8s) === */}
      {dossierHero && (() => {
        const wikiKey = dossierHero.name === 'Mister Fantastic' ? 'Mr. Fantastic' : dossierHero.name;
        const wikiHero = wikiData?.movesets[wikiKey];
        const lv = save.heroLevels[dossierHero.id] ?? 1;
        const ratings = wikiHero?.statRatings;
        const ratingRows: Array<[string, number | null | undefined, number, string]> = [
          ['Health', ratings?.health, dossierHero.baseStats.health, 'bg-emerald-400'],
          ['Stamina', ratings?.stamina, dossierHero.baseStats.stamina, 'bg-sky-400'],
          ['Attack', ratings?.attack, dossierHero.baseStats.attack, 'bg-rose-400'],
          ['Defense', ratings?.defense, dossierHero.baseStats.defense, 'bg-blue-400'],
          ['Accuracy', ratings?.accuracy, dossierHero.baseStats.accuracy, 'bg-violet-400'],
          ['Evasion', ratings?.evasion, dossierHero.baseStats.evasion, 'bg-amber-400'],
        ];
        const passives = wikiHero
          ? wikiHero.passives.map((p) => ({
              name: p,
              desc: wikiData?.statusEffects[p]?.description ?? '',
            }))
          : [{ name: dossierHero.passiveName, desc: dossierHero.passiveDesc }];

        return (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setDossierHero(null)}
          >
            <div
              className="bg-[#0d1422] border border-slate-700 rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0a101b]">
                <div className="flex items-center gap-3 min-w-0">
                  <ClassIcon agentClass={dossierHero.heroClass} size="md" />
                  <div className="min-w-0">
                    <h3 className="text-lg font-extrabold text-white truncate">{dossierHero.name}</h3>
                    <p className="text-xs text-slate-400 truncate">
                      {dossierHero.subtitle} · {dossierHero.faction} · Lv {lv}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setDossierHero(null)}
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                  aria-label="Close dossier"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 space-y-5 text-xs">
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="relative w-28 h-28 rounded-xl overflow-hidden border border-slate-700 bg-slate-950 shrink-0">
                    <img
                      src={assetAdvisorUrl(dossierHero.portraitFile)}
                      alt={dossierHero.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="space-y-2.5 flex-1 min-w-0">
                    <p className="text-slate-200 leading-relaxed">
                      {wikiHero?.bio || `${dossierHero.name} — ${dossierHero.subtitle}.`}
                    </p>
                    {wikiHero?.teams && wikiHero.teams.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Affiliations:
                        </span>
                        {wikiHero.teams.map((t) => (
                          <span
                            key={t}
                            className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] text-sky-200 font-semibold"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                    {((wikiHero?.eIsos && wikiHero.eIsos.length > 0) ||
                      (wikiHero?.aIsos && wikiHero.aIsos.length > 0)) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Hero Iso-8s:
                        </span>
                        {(wikiHero?.eIsos ?? []).map((e) => (
                          <span
                            key={e}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-950/40 border border-amber-400/40 text-[10px] text-amber-200 font-semibold"
                          >
                            <img src="/sprites/iso8/Iso-8_Crystal_Prismatic.png" alt="" className="w-3.5 h-3.5 object-contain" />
                            E-Iso: {e}
                          </span>
                        ))}
                        {(wikiHero?.aIsos ?? []).map((a) => (
                          <span
                            key={a}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-950/40 border border-sky-400/40 text-[10px] text-sky-200 font-semibold"
                          >
                            <img src="/sprites/iso8/Iso-8_Shard_Blue.png" alt="" className="w-3.5 h-3.5 object-contain" />
                            {a}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Official 1-5 MAA Stat Ratings */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {ratingRows.map(([label, score, base, barClass]) => (
                    <div key={label} className="rounded-lg bg-[#090e18] border border-slate-800 p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-300">{label}</span>
                        <span className="font-mono text-slate-400">
                          {score ? `${score}/5 · ` : ''}{base}
                        </span>
                      </div>
                      <div className="flex gap-1">
                        {[1, 2, 3, 4, 5].map((pip) => (
                          <div
                            key={pip}
                            className={`h-1.5 flex-1 rounded-full ${
                              score && pip <= score ? barClass : 'bg-slate-800'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Passives */}
                <div className="space-y-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                    Passives ({passives.length})
                  </h4>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {passives.map((p) => (
                      <div
                        key={p.name}
                        className="rounded-lg border border-indigo-500/35 bg-indigo-950/25 p-2.5 space-y-1"
                      >
                        <div className="font-bold text-indigo-200">{p.name}</div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          {p.desc || 'Verified MAA Wiki passive.'}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Full Moveset */}
                <div className="space-y-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    Combat Abilities (1–4)
                  </h4>
                  <div className="space-y-2">
                    {dossierHero.abilities.map((ab, idx) => {
                      const wab = wikiHero?.abilities.find(
                        (a) => a.name.toLowerCase() === ab.name.toLowerCase(),
                      );
                      return (
                        <div
                          key={ab.id}
                          className="rounded-xl border border-slate-800 bg-[#090e18] p-3 flex items-start gap-3"
                        >
                          <img
                            src={assetAbilityUrl(ab.iconFile)}
                            alt={ab.name}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded border border-slate-700 pixelated shrink-0"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-white">
                                {idx + 1}. {ab.name}
                              </span>
                              <span className="font-mono text-[10px] text-sky-300">
                                {wab?.types.length ? wab.types.join(' / ') : ab.damageType}
                                {wab?.hits ? ` · ${wab.hits}` : ''}
                                {wab?.stamina ? ` · ${wab.stamina}` : ` · ${ab.staminaCost} STA`}
                                {ab.cooldown > 0 ? ` · ${ab.cooldown}t CD` : ''}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-300 leading-relaxed">{ab.description}</p>
                            {wab && wab.effects.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-0.5">
                                {wab.effects.map((ef, ei) => {
                                  const em = wikiData?.statusEffects[ef.name];
                                  const tone =
                                    em?.kind === 'debuff'
                                      ? 'border-rose-500/45 bg-rose-950/35 text-rose-200'
                                      : em?.kind === 'buff'
                                        ? 'border-emerald-500/45 bg-emerald-950/35 text-emerald-200'
                                        : 'border-sky-500/40 bg-sky-950/30 text-sky-200';
                                  return (
                                    <span
                                      key={`${ef.name}-${ei}`}
                                      title={em?.description || ef.name}
                                      className={`px-2 py-0.5 rounded border text-[10px] font-semibold cursor-help ${tone}`}
                                    >
                                      {ef.name}
                                      {em?.turns ? ` (${em.turns}t)` : ''}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
