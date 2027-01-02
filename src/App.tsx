import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FolderArchive,
  Gamepad2,
  Info,
  Loader2,
  Shield,
  Swords,
  UserCog,
} from 'lucide-react';
import type {
  AgentConfig,
  AppView,
  AssetItem,
  GameSaveState,
  ManifestResponse,
  TacticalLoadout,
} from './types';
import { GameView } from './components/GameView';
import { AssetVault } from './components/AssetVault';
import { AgentCreator } from './components/AgentCreator';
import { LoadoutBuilder } from './components/LoadoutBuilder';
import { ArchiveInfo } from './components/ArchiveInfo';
import { DEFAULT_GAME_SAVE } from './game/gameData';
import { readLocalJson, STORAGE_KEYS, writeLocalJson } from './utils/format';

const FALLBACK_AGENT: AgentConfig = {
  id: 'agent-draft-1',
  callsign: 'VANGUARD',
  agentClass: 'Tactician',
  headId: '',
  hairId: '',
  backgroundId: '',
  headTransform: { x: 0, y: 2, scale: 1, flipX: false },
  hairTransform: { x: 0, y: -3, scale: 1.02, flipX: false },
  hairHue: 0,
  hairSaturation: 100,
  hairBrightness: 100,
  scanlines: false,
  showFrame: true,
  backdropMode: 'arena',
  createdAt: Date.now(),
};

const FALLBACK_LOADOUT: TacticalLoadout = {
  agentId: null,
  advisorId: '',
  backgroundId: '',
  slots: ['', '', '', ''],
  missionTitle: 'Operation Helicarrier',
  briefingLine: 'Command link active. Verify your gear kit and prepare for deployment.',
};

export const App: React.FC = () => {
  const [view, setView] = useState<AppView>('play');
  const [manifest, setManifest] = useState<ManifestResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [roster, setRoster] = useState<AgentConfig[]>(() =>
    readLocalJson<AgentConfig[]>(STORAGE_KEYS.roster, []),
  );
  const [activeAgent, setActiveAgent] = useState<AgentConfig>(FALLBACK_AGENT);
  const [loadout, setLoadout] = useState<TacticalLoadout>(() =>
    readLocalJson<TacticalLoadout>(STORAGE_KEYS.loadout, FALLBACK_LOADOUT),
  );
  const [gameSave, setGameSave] = useState<GameSaveState>(() => {
    const loaded = readLocalJson<Partial<GameSaveState>>(
      'maa_redux_game_save_v2',
      DEFAULT_GAME_SAVE,
    );
    return {
      ...DEFAULT_GAME_SAVE,
      ...loaded,
      version: 2,
      ownedHeroIds: Array.isArray(loaded.ownedHeroIds)
        ? Array.from(new Set([...loaded.ownedHeroIds, 'hero-ghost-rider']))
        : DEFAULT_GAME_SAVE.ownedHeroIds,
      heroLevels: {
        ...DEFAULT_GAME_SAVE.heroLevels,
        ...(loaded.heroLevels ?? {}),
      },
      selectedAllyIds: Array.isArray(loaded.selectedAllyIds)
        ? loaded.selectedAllyIds
        : DEFAULT_GAME_SAVE.selectedAllyIds,
      ownedGearIds: Array.isArray(loaded.ownedGearIds)
        ? loaded.ownedGearIds
        : DEFAULT_GAME_SAVE.ownedGearIds,
      equippedGearIds:
        Array.isArray(loaded.equippedGearIds) && loaded.equippedGearIds.length === 4
          ? (loaded.equippedGearIds as [string, string, string, string])
          : DEFAULT_GAME_SAVE.equippedGearIds,
      ownedIsoIds: Array.isArray(loaded.ownedIsoIds)
        ? loaded.ownedIsoIds
        : DEFAULT_GAME_SAVE.ownedIsoIds,
      equippedAgentIsoIds:
        Array.isArray(loaded.equippedAgentIsoIds) && loaded.equippedAgentIsoIds.length === 6
          ? loaded.equippedAgentIsoIds
          : DEFAULT_GAME_SAVE.equippedAgentIsoIds,
      activeDeployments: loaded.activeDeployments ?? DEFAULT_GAME_SAVE.activeDeployments,
      completedDeploys: loaded.completedDeploys ?? DEFAULT_GAME_SAVE.completedDeploys,
      missionProgress: loaded.missionProgress ?? DEFAULT_GAME_SAVE.missionProgress,
    };
  });

  const fetchManifest = useCallback(async () => {
    setError(null);
    const res = await fetch('/api/manifest');
    if (!res.ok) throw new Error(`Failed to load asset manifest (${res.status})`);
    const data = (await res.json()) as ManifestResponse;
    setManifest(data);

    const heads = data.assets.filter((a) => a.category === 'agent_heads');
    const hair = data.assets.filter((a) => a.category === 'agent_hair');
    const backgrounds = data.assets.filter((a) => a.category === 'backgrounds');
    const advisors = data.assets.filter((a) => a.category === 'advisor_portraits');
    const icons = data.assets.filter((a) => a.category === 'ability_icons');

    const defaultBg =
      backgrounds.find((b) => b.name === 'boa0001_hd.png') ?? backgrounds[0];
    const defaultHair =
      hair.find((h) => h.name === 'Char Hair (M) #1.png') ?? hair[0];
    const defaultHead = heads[0];
    const defaultAdvisor =
      advisors.find((a) => a.name === 'MockingbirdAdvisor.jpg') ?? advisors[0];

    const preferredIcons = [
      icons.find((i) => i.name.includes('First Shield')),
      icons.find((i) => i.name.includes('Vibra-Claw')),
      icons.find((i) => i.name.includes('Amulet of Ashake')),
      icons.find((i) => i.name.includes('Battle Staves')),
    ];
    const defaultSlots: [string, string, string, string] = [
      preferredIcons[0]?.id ?? icons[0]?.id ?? '',
      preferredIcons[1]?.id ?? icons[1]?.id ?? '',
      preferredIcons[2]?.id ?? icons[2]?.id ?? '',
      preferredIcons[3]?.id ?? icons[3]?.id ?? '',
    ];

    setActiveAgent((prev) => ({
      ...prev,
      headId: prev.headId || defaultHead?.id || '',
      hairId: prev.hairId || defaultHair?.id || '',
      backgroundId: prev.backgroundId || defaultBg?.id || '',
    }));

    setLoadout((prev) => ({
      ...prev,
      advisorId: prev.advisorId || defaultAdvisor?.id || '',
      backgroundId: prev.backgroundId || defaultBg?.id || '',
      slots: [
        prev.slots[0] || defaultSlots[0],
        prev.slots[1] || defaultSlots[1],
        prev.slots[2] || defaultSlots[2],
        prev.slots[3] || defaultSlots[3],
      ],
    }));
  }, []);

  useEffect(() => {
    fetchManifest().catch((err: unknown) => {
      setError(err instanceof Error ? err.message : 'Unable to load archive');
    });
  }, [fetchManifest]);

  useEffect(() => {
    writeLocalJson(STORAGE_KEYS.roster, roster);
  }, [roster]);

  useEffect(() => {
    writeLocalJson(STORAGE_KEYS.loadout, loadout);
  }, [loadout]);

  useEffect(() => {
    writeLocalJson('maa_redux_game_save_v2', gameSave);
  }, [gameSave]);

  const assetsById = useMemo(() => {
    const map = new Map<string, AssetItem>();
    if (manifest) {
      for (const item of manifest.assets) {
        map.set(item.id, item);
      }
    }
    return map;
  }, [manifest]);

  const grouped = useMemo(() => {
    const list = manifest?.assets ?? [];
    return {
      heads: list.filter((a) => a.category === 'agent_heads'),
      hair: list.filter((a) => a.category === 'agent_hair'),
      backgrounds: list.filter((a) => a.category === 'backgrounds'),
      advisors: list.filter((a) => a.category === 'advisor_portraits'),
      abilityIcons: list.filter((a) => a.category === 'ability_icons'),
    };
  }, [manifest]);

  const handleUseInCreator = (asset: AssetItem) => {
    setActiveAgent((prev) => {
      if (asset.category === 'agent_heads') return { ...prev, headId: asset.id };
      if (asset.category === 'agent_hair') return { ...prev, hairId: asset.id };
      if (asset.category === 'backgrounds') {
        return { ...prev, backgroundId: asset.id, backdropMode: 'arena' };
      }
      return prev;
    });
    setView('creator');
  };

  const handleUseInLoadout = (asset: AssetItem) => {
    setLoadout((prev) => {
      if (asset.category === 'advisor_portraits') {
        return { ...prev, advisorId: asset.id };
      }
      if (asset.category === 'backgrounds') {
        return { ...prev, backgroundId: asset.id };
      }
      if (asset.category === 'ability_icons') {
        const nextSlots: [string, string, string, string] = [
          asset.id,
          prev.slots[0],
          prev.slots[1],
          prev.slots[2],
        ];
        return { ...prev, slots: nextSlots };
      }
      return prev;
    });
    setView('loadout');
  };

  const handleSaveToRoster = (agent: AgentConfig) => {
    const entryId =
      roster.some((a) => a.id === agent.id) && agent.id !== FALLBACK_AGENT.id
        ? agent.id
        : `agent-${Date.now()}`;
    const saved: AgentConfig = {
      ...agent,
      id: entryId,
      callsign: agent.callsign.trim() || 'AGENT',
      createdAt: Date.now(),
    };
    setActiveAgent(saved);
    setRoster((prev) => {
      const idx = prev.findIndex((a) => a.id === entryId);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = saved;
        return copy;
      }
      return [saved, ...prev];
    });
  };

  const handleDeleteRosterAgent = (id: string) => {
    setRoster((prev) => prev.filter((a) => a.id !== id));
    setLoadout((prev) => (prev.agentId === id ? { ...prev, agentId: null } : prev));
  };

  const handleSendAgentToLoadout = (agent: AgentConfig) => {
    const existing = roster.find((a) => a.id === agent.id);
    setLoadout((prev) => ({
      ...prev,
      agentId: existing ? existing.id : null,
      backgroundId: agent.backgroundId || prev.backgroundId,
    }));
    setView('loadout');
  };

  const handleRefreshManifest = async () => {
    await fetch('/api/manifest/refresh', { method: 'POST' });
    await fetchManifest();
  };

  const navItems: Array<{ id: AppView; label: string; icon: React.ReactNode }> = [
    { id: 'play', label: 'Play Game', icon: <Gamepad2 className="w-4 h-4" /> },
    { id: 'vault', label: 'Asset Vault', icon: <FolderArchive className="w-4 h-4" /> },
    { id: 'creator', label: 'Agent Creator', icon: <UserCog className="w-4 h-4" /> },
    { id: 'loadout', label: 'Loadout Builder', icon: <Swords className="w-4 h-4" /> },
    { id: 'archive', label: 'Archive Info', icon: <Info className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#090d14] text-slate-100 flex flex-col">
      {/* Top Navigation Shell */}
      <header className="sticky top-0 z-40 border-b border-slate-800/90 bg-[#0a0f18]/92 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-sky-500/30 to-indigo-600/30 border border-sky-400/50 flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5 text-sky-300" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold tracking-wide text-white truncate">
                MAA REDUX
              </h1>
              <p className="text-[11px] text-slate-400 truncate hidden sm:block">
                Asset Vault &amp; Agent Creator
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-1 overflow-x-auto py-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setView(item.id)}
                className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  view === item.id
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-400/50'
                    : 'text-slate-400 hover:text-white border border-transparent hover:bg-slate-800/60'
                }`}
              >
                {item.icon}
                <span className="hidden md:inline">{item.label}</span>
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {!manifest && !error && (
          <div className="flex flex-col items-center justify-center py-28 gap-3 text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin text-sky-400" />
            <p className="text-sm font-medium">Indexing MAA Redux assets...</p>
          </div>
        )}

        {error && (
          <div className="max-w-lg mx-auto my-20 p-6 rounded-2xl border border-rose-500/40 bg-rose-950/20 text-center space-y-3">
            <p className="text-sm font-semibold text-rose-200">{error}</p>
            <button
              onClick={() => fetchManifest().catch(() => {})}
              className="px-4 py-2 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {manifest && view === 'play' && (
          <GameView
            agentConfig={activeAgent}
            heads={grouped.heads}
            hair={grouped.hair}
            assetsById={assetsById}
            save={gameSave}
            onUpdateSave={setGameSave}
            onOpenCreator={() => setView('creator')}
          />
        )}

        {manifest && view === 'vault' && (
          <AssetVault
            assets={manifest.assets}
            meta={manifest.meta}
            onUseInCreator={handleUseInCreator}
            onUseInLoadout={handleUseInLoadout}
          />
        )}

        {manifest && view === 'creator' && (
          <AgentCreator
            heads={grouped.heads}
            hair={grouped.hair}
            backgrounds={grouped.backgrounds}
            assetsById={assetsById}
            activeAgent={activeAgent}
            roster={roster}
            onChangeAgent={setActiveAgent}
            onSaveToRoster={handleSaveToRoster}
            onSelectRosterAgent={setActiveAgent}
            onDeleteRosterAgent={handleDeleteRosterAgent}
            onSendToLoadout={handleSendAgentToLoadout}
          />
        )}

        {manifest && view === 'loadout' && (
          <LoadoutBuilder
            abilityIcons={grouped.abilityIcons}
            advisors={grouped.advisors}
            backgrounds={grouped.backgrounds}
            assetsById={assetsById}
            activeAgent={activeAgent}
            roster={roster}
            loadout={loadout}
            onChangeLoadout={setLoadout}
          />
        )}

        {manifest && view === 'archive' && (
          <ArchiveInfo meta={manifest.meta} onRefresh={handleRefreshManifest} />
        )}
      </main>
    </div>
  );
};

export default App;
