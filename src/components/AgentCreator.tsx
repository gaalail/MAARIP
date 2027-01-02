import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  FlipHorizontal,
  Palette,
  RotateCcw,
  Save,
  Shuffle,
  SlidersHorizontal,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type { AgentConfig, AssetItem } from '../types';
import { AGENT_CLASSES, getClassMeta, renderAgentToCanvas } from '../utils/format';

interface AgentCreatorProps {
  heads: AssetItem[];
  hair: AssetItem[];
  backgrounds: AssetItem[];
  assetsById: Map<string, AssetItem>;
  activeAgent: AgentConfig;
  roster: AgentConfig[];
  onChangeAgent: (next: AgentConfig) => void;
  onSaveToRoster: (agent: AgentConfig) => void;
  onSelectRosterAgent: (agent: AgentConfig) => void;
  onDeleteRosterAgent: (id: string) => void;
  onSendToLoadout: (agent: AgentConfig) => void;
}

type PickerTab = 'heads' | 'hair' | 'backgrounds' | 'controls';

export const AgentCreator: React.FC<AgentCreatorProps> = ({
  heads,
  hair,
  backgrounds,
  assetsById,
  activeAgent,
  roster,
  onChangeAgent,
  onSaveToRoster,
  onSelectRosterAgent,
  onDeleteRosterAgent,
  onSendToLoadout,
}) => {
  const [pickerTab, setPickerTab] = useState<PickerTab>('heads');
  const [filterText, setFilterText] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [exporting, setExporting] = useState(false);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const headAsset = assetsById.get(activeAgent.headId);
  const hairAsset = assetsById.get(activeAgent.hairId);
  const bgAsset = assetsById.get(activeAgent.backgroundId);
  const classMeta = getClassMeta(activeAgent.agentClass);

  // Render live canvas preview cleanly matching exported output
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    renderAgentToCanvas(canvas, activeAgent, headAsset, hairAsset, bgAsset, 360).catch(() => {
      if (cancelled) return;
    });
    return () => {
      cancelled = true;
    };
  }, [activeAgent, headAsset, hairAsset, bgAsset]);

  const pickerAssets = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const source =
      pickerTab === 'heads' ? heads : pickerTab === 'hair' ? hair : pickerTab === 'backgrounds' ? backgrounds : [];
    const list = q
      ? source.filter(
          (a) => a.displayName.toLowerCase().includes(q) || a.name.toLowerCase().includes(q),
        )
      : source;
    return [...list].sort((a, b) => {
      if (a.isNamed !== b.isNamed) return a.isNamed ? -1 : 1;
      return a.displayName.localeCompare(b.displayName);
    });
  }, [pickerTab, filterText, heads, hair, backgrounds]);

  const handleRandomize = () => {
    if (heads.length === 0 || hair.length === 0 || backgrounds.length === 0) return;
    const randHead = heads[Math.floor(Math.random() * heads.length)];
    const randHair = hair[Math.floor(Math.random() * hair.length)];
    const randBg = backgrounds[Math.floor(Math.random() * backgrounds.length)];
    const randClass = AGENT_CLASSES[Math.floor(Math.random() * AGENT_CLASSES.length)].name;
    onChangeAgent({
      ...activeAgent,
      headId: randHead.id,
      hairId: randHair.id,
      backgroundId: randBg.id,
      agentClass: randClass,
      hairHue: Math.floor(Math.random() * 360) - 180,
      hairSaturation: 90 + Math.floor(Math.random() * 60),
      hairBrightness: 90 + Math.floor(Math.random() * 25),
    });
  };

  const handleResetTransforms = () => {
    onChangeAgent({
      ...activeAgent,
      headTransform: { x: 0, y: 2, scale: 1, flipX: false },
      hairTransform: { x: 0, y: -3, scale: 1.02, flipX: false },
      hairHue: 0,
      hairSaturation: 100,
      hairBrightness: 100,
    });
  };

  const handleSave = () => {
    onSaveToRoster(activeAgent);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1600);
  };

  const handleExportPng = async () => {
    setExporting(true);
    try {
      const offscreen = document.createElement('canvas');
      await renderAgentToCanvas(offscreen, activeAgent, headAsset, hairAsset, bgAsset, 512);
      const link = document.createElement('a');
      link.download = `${(activeAgent.callsign || 'agent').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-portrait.png`;
      link.href = offscreen.toDataURL('image/png');
      link.click();
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left Column: Live Rig Preview & Identity */}
      <div className="xl:col-span-5 flex flex-col gap-4">
        <div className="bg-[#0e1522] border border-slate-800 rounded-2xl p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white">Agent Portrait Rig</h2>
              <p className="text-xs text-slate-400">
                Composite Head + Hair sprites over any MAA Redux arena
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-md border text-[11px] font-bold uppercase tracking-wider ${classMeta.badgeBg} ${classMeta.badgeBorder} ${classMeta.color}`}
            >
              {activeAgent.agentClass}
            </span>
          </div>

          <div
            className={`relative rounded-xl overflow-hidden border border-slate-700/80 aspect-square max-w-[360px] w-full mx-auto shadow-2xl ${
              activeAgent.backdropMode === 'transparent' ? 'checker-bg' : 'bg-[#070b12]'
            }`}
          >
            <canvas ref={previewCanvasRef} className="w-full h-full block" />
          </div>

          {/* Identity Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] uppercase tracking-wider font-semibold text-slate-400 mb-1">
                Callsign
              </label>
              <input
                type="text"
                maxLength={20}
                value={activeAgent.callsign}
                onChange={(e) => onChangeAgent({ ...activeAgent, callsign: e.target.value })}
                placeholder="Agent VANGUARD"
                className="w-full bg-[#090e18] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-wider font-semibold text-slate-400 mb-1">
                Class
              </label>
              <select
                value={activeAgent.agentClass}
                onChange={(e) =>
                  onChangeAgent({
                    ...activeAgent,
                    agentClass: e.target.value as AgentConfig['agentClass'],
                  })
                }
                className="w-full bg-[#090e18] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400 cursor-pointer"
              >
                {AGENT_CLASSES.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name} ({c.role})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              onClick={handleRandomize}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#141e30] hover:bg-[#1c2a42] border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer transition"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Random
            </button>
            <button
              onClick={handleResetTransforms}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#141e30] hover:bg-[#1c2a42] border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Rig
            </button>
            <button
              onClick={handleSave}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-xs font-semibold text-emerald-200 cursor-pointer transition"
            >
              {savedNotice ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              {savedNotice ? 'Saved!' : 'Save Agent'}
            </button>
            <button
              onClick={handleExportPng}
              disabled={exporting}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-xs font-semibold text-slate-950 cursor-pointer transition disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              PNG
            </button>
          </div>

          <button
            onClick={() => onSendToLoadout(activeAgent)}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/50 text-xs font-semibold text-indigo-200 cursor-pointer transition"
          >
            <UserCheck className="w-4 h-4" />
            Deploy Agent to Loadout Builder
          </button>
        </div>

        {/* Saved Squad Roster */}
        <div className="bg-[#0e1522] border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Saved Squad Roster ({roster.length})
            </h3>
            <span className="text-[11px] text-slate-500">Stored locally</span>
          </div>

          {roster.length === 0 ? (
            <p className="text-xs text-slate-500 py-3 text-center border border-dashed border-slate-800 rounded-lg">
              Save your custom agents here to reuse them in the Loadout Builder.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {roster.map((agent) => {
                const head = assetsById.get(agent.headId);
                const h = assetsById.get(agent.hairId);
                const meta = getClassMeta(agent.agentClass);
                return (
                  <div
                    key={agent.id}
                    className={`flex items-center gap-2.5 p-2 rounded-lg border transition bg-[#090e18] ${
                      activeAgent.id === agent.id ? 'border-sky-400/70' : 'border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <button
                      onClick={() => onSelectRosterAgent(agent)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-md checker-bg border border-slate-700 relative overflow-hidden shrink-0 flex items-center justify-center">
                        {head && (
                          <img
                            src={head.url}
                            alt=""
                            className="w-8 h-8 object-contain absolute"
                          />
                        )}
                        {h && (
                          <img
                            src={h.url}
                            alt=""
                            className="w-8 h-8 object-contain absolute -translate-y-0.5"
                            style={{
                              filter: `hue-rotate(${agent.hairHue}deg) saturate(${agent.hairSaturation}%) brightness(${agent.hairBrightness}%)`,
                            }}
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-100 truncate">
                          {agent.callsign}
                        </div>
                        <div className={`text-[10px] font-semibold uppercase ${meta.color}`}>
                          {agent.agentClass}
                        </div>
                      </div>
                    </button>
                    <button
                      onClick={() => onDeleteRosterAgent(agent.id)}
                      className="p-1.5 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer shrink-0"
                      title="Delete agent"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Layer Picker & Fine Rig Controls */}
      <div className="xl:col-span-7 bg-[#0e1522] border border-slate-800 rounded-2xl overflow-hidden flex flex-col">
        <div className="flex flex-wrap border-b border-slate-800 bg-[#0a101b]">
          {(
            [
              { id: 'heads', label: `Heads (${heads.length})` },
              { id: 'hair', label: `Hair (${hair.length})` },
              { id: 'backgrounds', label: `Arenas (${backgrounds.length})` },
              { id: 'controls', label: 'Rig & Color' },
            ] as Array<{ id: PickerTab; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setPickerTab(tab.id)}
              className={`flex items-center gap-1.5 px-4 py-3 text-xs font-semibold transition border-b-2 cursor-pointer ${
                pickerTab === tab.id
                  ? 'border-sky-400 text-sky-200 bg-sky-500/10'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              {tab.id === 'controls' && <SlidersHorizontal className="w-3.5 h-3.5" />}
              {tab.label}
            </button>
          ))}
        </div>

        {pickerTab !== 'controls' ? (
          <div className="p-4 flex flex-col gap-3">
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder={`Filter ${pickerTab}...`}
              className="w-full bg-[#090e18] border border-slate-700/80 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2 max-h-[560px] overflow-y-auto pr-1">
              {pickerAssets.map((asset) => {
                const isSelected =
                  (pickerTab === 'heads' && activeAgent.headId === asset.id) ||
                  (pickerTab === 'hair' && activeAgent.hairId === asset.id) ||
                  (pickerTab === 'backgrounds' && activeAgent.backgroundId === asset.id);
                return (
                  <button
                    key={asset.id}
                    onClick={() => {
                      if (pickerTab === 'heads') onChangeAgent({ ...activeAgent, headId: asset.id });
                      if (pickerTab === 'hair') onChangeAgent({ ...activeAgent, hairId: asset.id });
                      if (pickerTab === 'backgrounds')
                        onChangeAgent({
                          ...activeAgent,
                          backgroundId: asset.id,
                          backdropMode: 'arena',
                        });
                    }}
                    className={`rounded-lg overflow-hidden border transition cursor-pointer flex flex-col ${
                      isSelected
                        ? 'border-sky-400 ring-2 ring-sky-400/40 bg-sky-500/15'
                        : 'border-slate-800 bg-[#090e18] hover:border-slate-500'
                    }`}
                    title={asset.displayName}
                  >
                    <div
                      className={`w-full flex items-center justify-center ${
                        pickerTab === 'backgrounds' ? 'aspect-[4/3]' : 'aspect-square checker-bg'
                      }`}
                    >
                      <img
                        src={asset.url}
                        alt={asset.displayName}
                        loading="lazy"
                        className={
                          pickerTab === 'backgrounds'
                            ? 'w-full h-full object-cover'
                            : 'w-11 h-11 object-contain'
                        }
                      />
                    </div>
                    <div className="text-[10px] text-slate-400 truncate px-1.5 py-1 text-center">
                      {asset.displayName}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-6">
            {/* Backdrop & Frame Settings */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Backdrop Mode
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['arena', 'shield', 'transparent'] as const).map((mode) => (
                    <button
                      key={mode}
                      onClick={() => onChangeAgent({ ...activeAgent, backdropMode: mode })}
                      className={`px-2.5 py-2 rounded-lg text-xs font-semibold capitalize border cursor-pointer transition ${
                        activeAgent.backdropMode === mode
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-[#090e18] border-slate-700 text-slate-400 hover:text-white'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Portrait Effects
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => onChangeAgent({ ...activeAgent, scanlines: !activeAgent.scanlines })}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                      activeAgent.scanlines
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-[#090e18] border-slate-700 text-slate-400'
                    }`}
                  >
                    Scanlines: {activeAgent.scanlines ? 'On' : 'Off'}
                  </button>
                  <button
                    onClick={() => onChangeAgent({ ...activeAgent, showFrame: !activeAgent.showFrame })}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                      activeAgent.showFrame
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-[#090e18] border-slate-700 text-slate-400'
                    }`}
                  >
                    HUD Frame: {activeAgent.showFrame ? 'On' : 'Off'}
                  </button>
                </div>
              </div>
            </div>

            {/* Hair Alignment */}
            <div className="border-t border-slate-800 pt-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300">
                  Hair Layer Transform
                </h4>
                <button
                  onClick={() =>
                    onChangeAgent({
                      ...activeAgent,
                      hairTransform: {
                        ...activeAgent.hairTransform,
                        flipX: !activeAgent.hairTransform.flipX,
                      },
                    })
                  }
                  className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] border cursor-pointer ${
                    activeAgent.hairTransform.flipX
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-[#090e18] border-slate-700 text-slate-400'
                  }`}
                >
                  <FlipHorizontal className="w-3 h-3" /> Flip X
                </button>
              </div>
              <div className="grid sm:grid-cols-3 gap-4">
                <SliderField
                  label="Offset X"
                  value={activeAgent.hairTransform.x}
                  min={-20}
                  max={20}
                  step={0.5}
                  unit="px"
                  onChange={(v) =>
                    onChangeAgent({
                      ...activeAgent,
                      hairTransform: { ...activeAgent.hairTransform, x: v },
                    })
                  }
                />
                <SliderField
                  label="Offset Y"
                  value={activeAgent.hairTransform.y}
                  min={-20}
                  max={20}
                  step={0.5}
                  unit="px"
                  onChange={(v) =>
                    onChangeAgent({
                      ...activeAgent,
                      hairTransform: { ...activeAgent.hairTransform, y: v },
                    })
                  }
                />
                <SliderField
                  label="Scale"
                  value={activeAgent.hairTransform.scale}
                  min={0.6}
                  max={1.5}
                  step={0.02}
                  unit="×"
                  onChange={(v) =>
                    onChangeAgent({
                      ...activeAgent,
                      hairTransform: { ...activeAgent.hairTransform, scale: v },
                    })
                  }
                />
              </div>
            </div>

            {/* Hair Color Tint */}
            <div className="border-t border-slate-800 pt-5 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Palette className="w-3.5 h-3.5" />
                Hair Color Filter
              </div>
              <div className="grid sm:grid-cols-3 gap-4">
                <SliderField
                  label="Hue Rotate"
                  value={activeAgent.hairHue}
                  min={-180}
                  max={180}
                  step={5}
                  unit="°"
                  onChange={(v) => onChangeAgent({ ...activeAgent, hairHue: v })}
                />
                <SliderField
                  label="Saturation"
                  value={activeAgent.hairSaturation}
                  min={0}
                  max={220}
                  step={5}
                  unit="%"
                  onChange={(v) => onChangeAgent({ ...activeAgent, hairSaturation: v })}
                />
                <SliderField
                  label="Brightness"
                  value={activeAgent.hairBrightness}
                  min={50}
                  max={160}
                  step={5}
                  unit="%"
                  onChange={(v) => onChangeAgent({ ...activeAgent, hairBrightness: v })}
                />
              </div>
            </div>

            {/* Head Alignment */}
            <div className="border-t border-slate-800 pt-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Head Layer Transform
                </h4>
                <button
                  onClick={() =>
                    onChangeAgent({
                      ...activeAgent,
                      headTransform: {
                        ...activeAgent.headTransform,
                        flipX: !activeAgent.headTransform.flipX,
                      },
                    })
                  }
                  className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] border cursor-pointer ${
                    activeAgent.headTransform.flipX
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-[#090e18] border-slate-700 text-slate-400'
                  }`}
                >
                  <FlipHorizontal className="w-3 h-3" /> Flip X
                </button>
              </div>
              <div className="grid sm:grid-cols-3 gap-4">
                <SliderField
                  label="Offset X"
                  value={activeAgent.headTransform.x}
                  min={-20}
                  max={20}
                  step={0.5}
                  unit="px"
                  onChange={(v) =>
                    onChangeAgent({
                      ...activeAgent,
                      headTransform: { ...activeAgent.headTransform, x: v },
                    })
                  }
                />
                <SliderField
                  label="Offset Y"
                  value={activeAgent.headTransform.y}
                  min={-20}
                  max={20}
                  step={0.5}
                  unit="px"
                  onChange={(v) =>
                    onChangeAgent({
                      ...activeAgent,
                      headTransform: { ...activeAgent.headTransform, y: v },
                    })
                  }
                />
                <SliderField
                  label="Scale"
                  value={activeAgent.headTransform.scale}
                  min={0.6}
                  max={1.5}
                  step={0.02}
                  unit="×"
                  onChange={(v) =>
                    onChangeAgent({
                      ...activeAgent,
                      headTransform: { ...activeAgent.headTransform, scale: v },
                    })
                  }
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface SliderFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (value: number) => void;
}

const SliderField: React.FC<SliderFieldProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-slate-400 font-medium">{label}</span>
      <span className="font-mono text-slate-200">
        {value}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full accent-sky-400 cursor-pointer"
    />
  </div>
);
