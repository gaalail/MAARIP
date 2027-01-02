import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Search, Shuffle, X } from 'lucide-react';
import type { AgentConfig, AssetItem, TacticalLoadout } from '../types';
import {
  downloadLoadoutCardPng,
  getClassMeta,
  renderAgentToCanvas,
} from '../utils/format';

interface LoadoutBuilderProps {
  abilityIcons: AssetItem[];
  advisors: AssetItem[];
  backgrounds: AssetItem[];
  assetsById: Map<string, AssetItem>;
  activeAgent: AgentConfig;
  roster: AgentConfig[];
  loadout: TacticalLoadout;
  onChangeLoadout: (next: TacticalLoadout) => void;
}

type PickerTarget =
  | { type: 'slot'; index: 0 | 1 | 2 | 3 }
  | { type: 'advisor' }
  | { type: 'background' }
  | null;

export const LoadoutBuilder: React.FC<LoadoutBuilderProps> = ({
  abilityIcons,
  advisors,
  backgrounds,
  assetsById,
  activeAgent,
  roster,
  loadout,
  onChangeLoadout,
}) => {
  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);
  const [pickerQuery, setPickerQuery] = useState('');
  const [exporting, setExporting] = useState(false);
  const agentPortraitRef = useRef<HTMLCanvasElement | null>(null);

  const selectedAgent =
    roster.find((a) => a.id === loadout.agentId) ?? activeAgent;
  const classMeta = getClassMeta(selectedAgent.agentClass);

  const bgAsset = assetsById.get(loadout.backgroundId);
  const advisorAsset = assetsById.get(loadout.advisorId);

  useEffect(() => {
    const canvas = agentPortraitRef.current;
    if (!canvas) return;
    renderAgentToCanvas(
      canvas,
      { ...selectedAgent, showFrame: false },
      assetsById.get(selectedAgent.headId),
      assetsById.get(selectedAgent.hairId),
      assetsById.get(selectedAgent.backgroundId),
      160,
    ).catch(() => {});
  }, [selectedAgent, assetsById]);

  const pickerList = useMemo(() => {
    if (!pickerTarget) return [];
    const base =
      pickerTarget.type === 'slot'
        ? abilityIcons
        : pickerTarget.type === 'advisor'
          ? advisors
          : backgrounds;
    const q = pickerQuery.trim().toLowerCase();
    const filtered = q
      ? base.filter(
          (item) =>
            item.displayName.toLowerCase().includes(q) ||
            item.name.toLowerCase().includes(q),
        )
      : base;
    return [...filtered].sort((a, b) => {
      if (a.isNamed !== b.isNamed) return a.isNamed ? -1 : 1;
      return a.displayName.localeCompare(b.displayName);
    });
  }, [pickerTarget, pickerQuery, abilityIcons, advisors, backgrounds]);

  const handleRandomize = () => {
    if (abilityIcons.length < 4 || advisors.length === 0 || backgrounds.length === 0) return;
    const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
    onChangeLoadout({
      ...loadout,
      advisorId: pick(advisors).id,
      backgroundId: pick(backgrounds).id,
      slots: [
        pick(abilityIcons).id,
        pick(abilityIcons).id,
        pick(abilityIcons).id,
        pick(abilityIcons).id,
      ],
    });
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await downloadLoadoutCardPng(loadout, selectedAgent, assetsById);
    } finally {
      setExporting(false);
    }
  };

  const handleSelectPickerAsset = (asset: AssetItem) => {
    if (!pickerTarget) return;
    if (pickerTarget.type === 'advisor') {
      onChangeLoadout({ ...loadout, advisorId: asset.id });
    } else if (pickerTarget.type === 'background') {
      onChangeLoadout({ ...loadout, backgroundId: asset.id });
    } else {
      const nextSlots: [string, string, string, string] = [...loadout.slots];
      nextSlots[pickerTarget.index] = asset.id;
      onChangeLoadout({ ...loadout, slots: nextSlots });
    }
    setPickerTarget(null);
    setPickerQuery('');
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Live Tactical Stage Card */}
      <div className="relative rounded-2xl overflow-hidden border border-slate-700/80 shadow-2xl min-h-[420px] flex flex-col justify-between bg-[#070b12]">
        {bgAsset && (
          <img
            src={bgAsset.url}
            alt={bgAsset.displayName}
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#060a12]/80 via-[#060a12]/25 to-[#05080f]/95" />

        {/* Top Bar: Mission Title & Advisor Comms */}
        <div className="relative z-10 flex flex-col md:flex-row justify-between items-start gap-4 p-5">
          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-sky-400">
              S.H.I.E.L.D. Tactical Deployment
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white drop-shadow">
              {loadout.missionTitle || 'Operation Redux'}
            </h2>
            <p className="text-xs text-slate-300 font-mono">
              Stage: {bgAsset?.displayName ?? 'Select Arena'}
            </p>
          </div>

          <button
            onClick={() => setPickerTarget({ type: 'advisor' })}
            className="group flex items-center gap-3 p-2.5 rounded-xl bg-[#090e18]/90 border border-sky-400/45 hover:border-sky-300 max-w-sm w-full md:w-auto text-left backdrop-blur-sm transition cursor-pointer"
          >
            <div className="relative w-16 h-16 rounded-lg overflow-hidden border border-slate-600 shrink-0 bg-black">
              {advisorAsset && (
                <img
                  src={advisorAsset.url}
                  alt={advisorAsset.displayName}
                  className="w-full h-full object-cover"
                />
              )}
              <div className="absolute inset-0 scanlines-overlay pointer-events-none" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                {advisorAsset?.displayName ?? 'Choose Advisor'}
              </div>
              <p className="text-xs text-slate-200 line-clamp-2 mt-0.5 leading-snug">
                {loadout.briefingLine}
              </p>
              <span className="text-[10px] text-slate-400 group-hover:text-sky-300 transition">
                Click to switch advisor
              </span>
            </div>
          </button>
        </div>

        {/* Bottom Tactical Combat HUD */}
        <div className="relative z-10 m-4 p-4 rounded-xl bg-[#070b14]/90 border border-slate-600/40 backdrop-blur-md flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          {/* Active Agent */}
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className="w-18 h-18 rounded-xl overflow-hidden border-2 shrink-0 bg-[#0b1220]"
              style={{ borderColor: classMeta.accentHex }}
            >
              <canvas ref={agentPortraitRef} className="w-full h-full block" />
            </div>
            <div className="min-w-0">
              <div className="text-base font-extrabold text-white tracking-wide uppercase truncate">
                {selectedAgent.callsign}
              </div>
              <span
                className={`inline-block mt-0.5 px-2 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wider ${classMeta.badgeBg} ${classMeta.badgeBorder} ${classMeta.color}`}
              >
                {selectedAgent.agentClass}
              </span>
              {roster.length > 0 && (
                <div className="mt-1.5">
                  <select
                    value={loadout.agentId ?? ''}
                    onChange={(e) =>
                      onChangeLoadout({
                        ...loadout,
                        agentId: e.target.value || null,
                      })
                    }
                    className="bg-[#0e1522] border border-slate-700 rounded px-2 py-1 text-[11px] text-slate-200 cursor-pointer"
                  >
                    <option value="">Current Draft Agent</option>
                    {roster.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.callsign} ({a.agentClass})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* 4-Slot Action Bar */}
          <div className="grid grid-cols-4 gap-2.5">
            {([0, 1, 2, 3] as const).map((slotIndex) => {
              const icon = assetsById.get(loadout.slots[slotIndex]);
              return (
                <button
                  key={slotIndex}
                  onClick={() => setPickerTarget({ type: 'slot', index: slotIndex })}
                  className="group flex flex-col items-center gap-1 p-2 rounded-xl bg-[#0e1626] border border-sky-400/35 hover:border-sky-300 hover:bg-[#142038] transition cursor-pointer"
                  title={icon ? icon.displayName : 'Pick ability icon'}
                >
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-lg checker-bg border border-slate-700/80 flex items-center justify-center overflow-hidden">
                    {icon ? (
                      <img
                        src={icon.url}
                        alt={icon.displayName}
                        className="w-full h-full object-contain group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <span className="text-[10px] text-slate-500">Empty</span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-300 truncate max-w-[74px]">
                    {icon?.displayName ?? `Slot ${slotIndex + 1}`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="bg-[#0e1522] border border-slate-800 rounded-2xl p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
        <div className="lg:col-span-3">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
            Mission Title
          </label>
          <input
            type="text"
            value={loadout.missionTitle}
            onChange={(e) => onChangeLoadout({ ...loadout, missionTitle: e.target.value })}
            className="w-full bg-[#090e18] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
          />
        </div>

        <div className="lg:col-span-5">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
            Advisor Comms Line
          </label>
          <input
            type="text"
            value={loadout.briefingLine}
            onChange={(e) => onChangeLoadout({ ...loadout, briefingLine: e.target.value })}
            className="w-full bg-[#090e18] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
          />
        </div>

        <div className="lg:col-span-4 flex flex-wrap gap-2 justify-end">
          <button
            onClick={() => setPickerTarget({ type: 'background' })}
            className="px-3 py-2 rounded-lg bg-[#141e30] hover:bg-[#1c2a42] border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer transition"
          >
            Change Arena
          </button>
          <button
            onClick={handleRandomize}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#141e30] hover:bg-[#1c2a42] border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer transition"
          >
            <Shuffle className="w-3.5 h-3.5" />
            Random Kit
          </button>
          <button
            onClick={handleExport}
            disabled={exporting}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-xs font-semibold text-slate-950 cursor-pointer transition disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            Export Card PNG
          </button>
        </div>
      </div>

      {/* Asset Picker Modal */}
      {pickerTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            setPickerTarget(null);
            setPickerQuery('');
          }}
        >
          <div
            className="bg-[#0d1422] border border-slate-700 rounded-2xl max-w-4xl w-full max-h-[82vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0a101b]">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                {pickerTarget.type === 'slot'
                  ? `Select Ability Icon — Slot 0${pickerTarget.index + 1}`
                  : pickerTarget.type === 'advisor'
                    ? 'Select Mission Advisor'
                    : 'Select Tactical Background'}
              </h3>
              <button
                onClick={() => {
                  setPickerTarget(null);
                  setPickerQuery('');
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-800">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  placeholder="Search by name or filename..."
                  className="w-full bg-[#090e18] border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>

            <div className="p-4 overflow-y-auto grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5">
              {pickerList.slice(0, 240).map((asset) => (
                <button
                  key={asset.id}
                  onClick={() => handleSelectPickerAsset(asset)}
                  className={`rounded-xl overflow-hidden border bg-[#090e18] hover:border-sky-400 transition cursor-pointer flex flex-col text-left ${
                    asset.isNamed ? 'border-amber-500/40' : 'border-slate-800'
                  }`}
                >
                  <div
                    className={`w-full flex items-center justify-center ${
                      pickerTarget.type === 'background'
                        ? 'aspect-[4/3]'
                        : pickerTarget.type === 'advisor'
                          ? 'aspect-square'
                          : 'aspect-square checker-bg'
                    }`}
                  >
                    <img
                      src={asset.url}
                      alt={asset.displayName}
                      loading="lazy"
                      className={
                        pickerTarget.type === 'slot'
                          ? 'w-12 h-12 object-contain'
                          : 'w-full h-full object-cover'
                      }
                    />
                  </div>
                  <div className="p-1.5 text-[10px] font-medium text-slate-200 truncate">
                    {asset.displayName}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
