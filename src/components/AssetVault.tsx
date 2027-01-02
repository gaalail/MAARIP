import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  EyeOff,
  Grid,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Search,
  Sparkles,
  Swords,
  UserPlus,
  X,
} from 'lucide-react';
import type { AgentClass, ArchiveMetadata, AssetCategory, AssetItem, ReleaseWaveKey } from '../types';
import { formatBytes, triggerAssetDownload } from '../utils/format';
import { ClassIcon } from './ClassIcon';

interface AssetVaultProps {
  assets: AssetItem[];
  meta: ArchiveMetadata;
  onUseInCreator: (asset: AssetItem) => void;
  onUseInLoadout: (asset: AssetItem) => void;
}

type SortKey = 'wave' | 'identified' | 'group' | 'name' | 'size' | 'dims';

const PAGE_STEP = 120;

export const AssetVault: React.FC<AssetVaultProps> = ({
  assets,
  meta,
  onUseInCreator,
  onUseInLoadout,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'all' | AssetCategory>('all');
  const [selectedWave, setSelectedWave] = useState<'all' | ReleaseWaveKey>('all');
  const [selectedGroup, setSelectedGroup] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [identifiedOnly, setIdentifiedOnly] = useState(false);
  const [hideDuplicates, setHideDuplicates] = useState(true);
  const [sortBy, setSortBy] = useState<SortKey>('identified');
  const [groupedMode, setGroupedMode] = useState(true);
  const [compact, setCompact] = useState(false);
  const [crispPixels, setCrispPixels] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_STEP);
  const [inspected, setInspected] = useState<AssetItem | null>(null);
  const [copiedPath, setCopiedPath] = useState(false);

  const assetsById = useMemo(() => {
    const map = new Map<string, AssetItem>();
    for (const item of assets) map.set(item.id, item);
    return map;
  }, [assets]);

  const availableGroups = useMemo(() => {
    const set = new Set<string>();
    for (const item of assets) {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) continue;
      if (selectedWave !== 'all' && item.waveKey !== selectedWave) continue;
      set.add(item.group);
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [assets, selectedCategory, selectedWave]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = assets.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (selectedWave !== 'all' && item.waveKey !== selectedWave) return false;
      if (selectedGroup !== 'all' && item.group !== selectedGroup) return false;
      if (identifiedOnly && !item.isIdentified) return false;
      if (hideDuplicates && item.duplicateOf !== null) return false;
      if (q) {
        const wiki = item.wikiMeta;
        return (
          item.displayName.toLowerCase().includes(q) ||
          item.name.toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q) ||
          item.notes.toLowerCase().includes(q) ||
          item.waveLabel.toLowerCase().includes(q) ||
          (item.assetNumericId !== null && String(item.assetNumericId).includes(q)) ||
          Boolean(
            wiki &&
              (wiki.owner.toLowerCase().includes(q) ||
                wiki.abilityName.toLowerCase().includes(q) ||
                wiki.heroClass.toLowerCase().includes(q) ||
                wiki.types.some((t) => t.toLowerCase().includes(q)) ||
                wiki.passives.some((p) => p.name.toLowerCase().includes(q)) ||
                wiki.effects.some(
                  (ef) => ef.name.toLowerCase().includes(q) || ef.description.toLowerCase().includes(q),
                )),
          )
        );
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'wave') {
        if (a.waveOrder !== b.waveOrder) return a.waveOrder - b.waveOrder;
        const aId = a.assetNumericId ?? 999999;
        const bId = b.assetNumericId ?? 999999;
        if (aId !== bId) return aId - bId;
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'identified') {
        if (a.isIdentified !== b.isIdentified) return a.isIdentified ? -1 : 1;
        if (a.waveOrder !== b.waveOrder) return a.waveOrder - b.waveOrder;
        const aId = a.assetNumericId ?? 999999;
        const bId = b.assetNumericId ?? 999999;
        if (aId !== bId) return aId - bId;
        return a.displayName.localeCompare(b.displayName);
      }
      if (sortBy === 'group') {
        const g = a.group.localeCompare(b.group);
        if (g !== 0) return g;
        if (a.waveOrder !== b.waveOrder) return a.waveOrder - b.waveOrder;
        return a.displayName.localeCompare(b.displayName);
      }
      if (sortBy === 'size') return b.sizeBytes - a.sizeBytes;
      if (sortBy === 'dims') return b.width * b.height - a.width * a.height;
      return a.name.localeCompare(b.name);
    });
    return sorted;
  }, [assets, selectedCategory, selectedWave, selectedGroup, query, identifiedOnly, hideDuplicates, sortBy]);

  const visibleItems = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  const sections = useMemo(() => {
    if (!groupedMode) return [{ key: 'all', title: '', items: visibleItems }];
    const map = new Map<string, AssetItem[]>();
    for (const item of visibleItems) {
      const header = sortBy === 'group' ? item.group : item.waveLabel;
      const bucket = map.get(header);
      if (bucket) bucket.push(item);
      else map.set(header, [item]);
    }
    return [...map.entries()].map(([title, items]) => ({ key: title, title, items }));
  }, [visibleItems, groupedMode, sortBy]);

  const handleCategoryChange = (cat: 'all' | AssetCategory) => {
    setSelectedCategory(cat);
    setSelectedGroup('all');
    setVisibleCount(PAGE_STEP);
  };

  const handleCopyPath = async (asset: AssetItem) => {
    try {
      await navigator.clipboard.writeText(asset.relativePath);
      setCopiedPath(true);
      setTimeout(() => setCopiedPath(false), 1500);
    } catch {
      // clipboard unavailable
    }
  };

  const isTransparentCategory = (cat: AssetCategory) =>
    cat === 'agent_heads' ||
    cat === 'agent_hair' ||
    cat === 'ability_icons' ||
    cat === 'iso8_crystals' ||
    cat === 'gear_and_items' ||
    cat === 'misc_portraits_ui';

  const gridClass = compact
    ? 'grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12'
    : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8';

  const renderCard = (asset: AssetItem) => {
    const isBg = asset.category === 'backgrounds';
    const isAdvisor = asset.category === 'advisor_portraits';
    return (
      <button
        key={asset.id}
        onClick={() => setInspected(asset)}
        className={`group text-left rounded-xl border transition overflow-hidden bg-[#0e1624] hover:border-sky-400/65 hover:bg-[#131e31] cursor-pointer flex flex-col ${
          inspected?.id === asset.id
            ? 'border-sky-400 ring-1 ring-sky-400/50'
            : asset.duplicateOf
              ? 'border-rose-500/40 opacity-80'
              : asset.isIdentified
                ? 'border-amber-500/40'
                : 'border-slate-800/80'
        }`}
      >
        <div
          className={`relative w-full overflow-hidden flex items-center justify-center ${
            isBg ? 'aspect-[4/3]' : 'aspect-square'
          } ${isTransparentCategory(asset.category) ? 'checker-bg' : 'bg-[#080c14]'}`}
        >
          <img
            src={asset.url}
            alt={asset.displayName}
            loading="lazy"
            className={`${
              isBg || isAdvisor ? 'w-full h-full object-cover' : 'max-w-[78%] max-h-[78%] object-contain'
            } transition-transform duration-200 group-hover:scale-105 ${crispPixels ? 'pixelated' : ''}`}
          />
          {!compact && asset.duplicateOf && (
            <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-rose-600/90 text-white">
              Dup
            </span>
          )}
          {!compact && asset.isIdentified && (
            <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-amber-500/90 text-slate-950">
              ID
            </span>
          )}
          {!compact && asset.assetNumericId !== null && (
            <span className="absolute bottom-1 left-1 px-1 py-0.5 rounded text-[9px] font-mono bg-black/70 text-sky-200">
              #{asset.assetNumericId}
            </span>
          )}
        </div>

        {!compact && (
          <div className="p-2 min-w-0 flex-1 flex flex-col justify-between gap-1">
            <div className="text-xs font-medium text-slate-200 truncate" title={asset.displayName}>
              {asset.displayName}
            </div>
            <div className="text-[10px] text-sky-300/80 truncate">{asset.group}</div>
            <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
              <span>{asset.revisionSuffix ? `_${asset.revisionSuffix}` : asset.format}</span>
              <span>
                {asset.width}×{asset.height}
              </span>
            </div>
          </div>
        )}
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Category Selector Strip */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => handleCategoryChange('all')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold tracking-wide transition border cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-sky-500/20 text-sky-200 border-sky-400/60 shadow-[0_0_20px_rgba(56,189,248,0.12)]'
              : 'bg-[#101826] text-slate-300 border-slate-800 hover:border-slate-600 hover:text-white'
          }`}
        >
          All Assets{' '}
          <span className="ml-1.5 text-slate-400 font-mono">
            {hideDuplicates ? meta.uniqueAssets : meta.totalAssets}
          </span>
        </button>

        {meta.categories.map((cat) => (
          <button
            key={cat.key}
            onClick={() => handleCategoryChange(cat.key)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold tracking-wide transition border cursor-pointer ${
              selectedCategory === cat.key
                ? 'bg-sky-500/20 text-sky-200 border-sky-400/60 shadow-[0_0_20px_rgba(56,189,248,0.12)]'
                : 'bg-[#101826] text-slate-300 border-slate-800 hover:border-slate-600 hover:text-white'
            }`}
          >
            {cat.shortLabel}
            <span className="ml-1.5 text-slate-400 font-mono">
              {hideDuplicates ? cat.uniqueCount : cat.count}
            </span>
          </button>
        ))}
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 bg-[#0e1522] border border-slate-800/90 rounded-xl p-3">
        <div className="flex flex-col lg:flex-row gap-2.5 items-stretch lg:items-center">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(PAGE_STEP);
              }}
              placeholder="Search name, Playdom #ID, group (e.g. Asgard, X-Men, Nick Fury, 10352)..."
              className="w-full bg-[#090e18] border border-slate-700/80 rounded-lg pl-9 pr-8 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400/70"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            value={selectedWave}
            onChange={(e) => {
              setSelectedWave(e.target.value as 'all' | ReleaseWaveKey);
              setSelectedGroup('all');
              setVisibleCount(PAGE_STEP);
            }}
            className="bg-[#090e18] border border-slate-700/80 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-400/70 cursor-pointer"
            aria-label="Filter by release wave"
          >
            <option value="all">All Release Waves</option>
            {meta.waves.map((w) => (
              <option key={w.key} value={w.key}>
                {w.label} ({w.count})
              </option>
            ))}
          </select>

          <select
            value={selectedGroup}
            onChange={(e) => {
              setSelectedGroup(e.target.value);
              setVisibleCount(PAGE_STEP);
            }}
            className="bg-[#090e18] border border-slate-700/80 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-400/70 cursor-pointer"
            aria-label="Filter by faction or location"
          >
            <option value="all">All Groups / Locations ({availableGroups.length})</option>
            {availableGroups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/70">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                setIdentifiedOnly((v) => !v);
                setVisibleCount(PAGE_STEP);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                identifiedOnly
                  ? 'bg-amber-500/20 text-amber-200 border-amber-400/60'
                  : 'bg-[#090e18] text-slate-300 border-slate-700/80 hover:border-slate-500'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Identified Only ({meta.identifiedCount})
            </button>

            <button
              onClick={() => {
                setHideDuplicates((v) => !v);
                setVisibleCount(PAGE_STEP);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                hideDuplicates
                  ? 'bg-emerald-500/15 text-emerald-200 border-emerald-400/50'
                  : 'bg-rose-500/15 text-rose-200 border-rose-400/50'
              }`}
            >
              <EyeOff className="w-3.5 h-3.5" />
              {hideDuplicates ? `Hiding ${meta.duplicateCount} Duplicates` : `Showing Duplicates`}
            </button>

            <button
              onClick={() => setGroupedMode((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                groupedMode
                  ? 'bg-sky-500/20 text-sky-200 border-sky-400/60'
                  : 'bg-[#090e18] text-slate-300 border-slate-700/80 hover:border-slate-500'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              {groupedMode ? 'Grouped Headers' : 'Flat Grid'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="bg-[#090e18] border border-slate-700/80 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-400/70 cursor-pointer"
              aria-label="Sort assets"
            >
              <option value="identified">Sort: Identified → Chronological</option>
              <option value="wave">Sort: Chronological (Playdom ID)</option>
              <option value="group">Sort: Group / Location (A–Z)</option>
              <option value="name">Sort: Filename (A–Z)</option>
              <option value="size">Sort: Largest File</option>
              <option value="dims">Sort: Highest Resolution</option>
            </select>

            <button
              onClick={() => setCrispPixels((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                crispPixels
                  ? 'bg-sky-500/20 text-sky-200 border-sky-400/60'
                  : 'bg-[#090e18] text-slate-300 border-slate-700/80 hover:border-slate-500'
              }`}
            >
              {crispPixels ? 'Pixel' : 'Smooth'}
            </button>

            <div className="flex rounded-lg overflow-hidden border border-slate-700/80">
              <button
                onClick={() => setCompact(false)}
                className={`p-1.5 cursor-pointer ${
                  !compact ? 'bg-sky-500/20 text-sky-300' : 'bg-[#090e18] text-slate-400 hover:text-white'
                }`}
                title="Comfortable grid"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                onClick={() => setCompact(true)}
                className={`p-1.5 cursor-pointer ${
                  compact ? 'bg-sky-500/20 text-sky-300' : 'bg-[#090e18] text-slate-400 hover:text-white'
                }`}
                title="Compact contact sheet"
              >
                <Grid className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Results Status Row */}
      <div className="flex items-center justify-between text-xs text-slate-400 px-1">
        <span>
          Showing <strong className="text-slate-200">{visibleItems.length}</strong> of{' '}
          <strong className="text-slate-200">{filtered.length}</strong> matching assets
        </span>
        <span className="font-mono">{formatBytes(filtered.reduce((s, a) => s + a.sizeBytes, 0))}</span>
      </div>

      {/* Asset Sections */}
      {filtered.length === 0 ? (
        <div className="border border-dashed border-slate-700 rounded-2xl py-16 text-center text-slate-400">
          <ImageIcon className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm font-medium">No assets match your current filters.</p>
          <button
            onClick={() => {
              setQuery('');
              setIdentifiedOnly(false);
              setSelectedCategory('all');
              setSelectedWave('all');
              setSelectedGroup('all');
            }}
            className="mt-3 text-xs text-sky-400 hover:text-sky-300 underline cursor-pointer"
          >
            Reset all filters
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {sections.map((section) => (
            <section key={section.key} className="space-y-2.5">
              {groupedMode && section.title && (
                <div className="flex items-center justify-between border-b border-slate-800/80 pb-1.5 px-0.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-sky-300">
                    {section.title}
                  </h3>
                  <span className="text-[11px] font-mono text-slate-500">
                    {section.items.length} shown
                  </span>
                </div>
              )}
              <div className={`grid gap-2.5 ${gridClass}`}>
                {section.items.map(renderCard)}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Load More */}
      {hasMore && (
        <div className="flex justify-center pt-2">
          <button
            onClick={() => setVisibleCount((c) => c + PAGE_STEP)}
            className="px-6 py-2.5 rounded-lg bg-[#101826] border border-slate-700 hover:border-sky-400/70 text-sm font-medium text-slate-200 hover:text-white transition cursor-pointer"
          >
            Load {Math.min(PAGE_STEP, filtered.length - visibleCount)} More (
            {filtered.length - visibleCount} remaining)
          </button>
        </div>
      )}

      {/* Asset Inspector Modal */}
      {inspected && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setInspected(null)}
        >
          <div
            className="bg-[#0d1422] border border-slate-700 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0a101b] sticky top-0 z-10">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                  <span>{inspected.group}</span>
                  <span className="text-slate-600">•</span>
                  <span className="text-slate-400">{inspected.waveLabel}</span>
                </div>
                <h3 className="text-lg font-bold text-white truncate">{inspected.displayName}</h3>
              </div>
              <button
                onClick={() => setInspected(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                aria-label="Close inspector"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid md:grid-cols-5 gap-0">
              <div
                className={`md:col-span-3 flex items-center justify-center p-6 min-h-[280px] ${
                  isTransparentCategory(inspected.category) ? 'checker-bg' : 'bg-[#070b12]'
                }`}
              >
                <img
                  src={inspected.url}
                  alt={inspected.displayName}
                  className={`max-h-[320px] max-w-full object-contain rounded shadow-lg ${
                    inspected.category !== 'backgrounds' && inspected.width <= 120
                      ? 'w-48 h-48 pixelated'
                      : ''
                  }`}
                />
              </div>

              <div className="md:col-span-2 p-5 flex flex-col justify-between gap-4 border-t md:border-t-0 md:border-l border-slate-800">
                <dl className="space-y-3 text-xs">
                  {inspected.notes && (
                    <div className="p-2.5 rounded-lg bg-sky-500/10 border border-sky-400/30 text-slate-200 leading-relaxed">
                      {inspected.notes}
                    </div>
                  )}

                  {inspected.duplicateOf && (
                    <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-400/40 text-rose-200 flex items-center justify-between gap-2">
                      <span>Duplicate byte-for-byte copy.</span>
                      <button
                        onClick={() => {
                          const canon = assetsById.get(inspected.duplicateOf ?? '');
                          if (canon) setInspected(canon);
                        }}
                        className="underline font-semibold text-rose-100 cursor-pointer shrink-0"
                      >
                        View canonical
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <dt className="text-slate-500 uppercase tracking-wider font-semibold">Clean Label File</dt>
                      <dd className="text-emerald-300 font-mono break-all mt-0.5">
                        {inspected.suggestedFilename || inspected.name}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 uppercase tracking-wider font-semibold">Source File</dt>
                      <dd className="text-slate-400 font-mono break-all mt-0.5">{inspected.name}</dd>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <dt className="text-slate-500 uppercase tracking-wider font-semibold">Playdom ID</dt>
                      <dd className="text-sky-300 font-mono mt-0.5">
                        {inspected.assetNumericId !== null
                          ? `#${inspected.assetNumericId} (_${inspected.revisionSuffix})`
                          : 'Named / Override'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 uppercase tracking-wider font-semibold">Category</dt>
                      <dd className="text-slate-200 font-mono mt-0.5">{inspected.category}</dd>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <dt className="text-slate-500 uppercase tracking-wider font-semibold">Dims</dt>
                      <dd className="text-slate-200 font-mono mt-0.5">
                        {inspected.width}×{inspected.height}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 uppercase tracking-wider font-semibold">Size</dt>
                      <dd className="text-slate-200 font-mono mt-0.5">{formatBytes(inspected.sizeBytes)}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 uppercase tracking-wider font-semibold">SHA-1</dt>
                      <dd className="text-slate-300 font-mono mt-0.5">{inspected.contentHash.slice(0, 8)}</dd>
                    </div>
                  </div>

                  <div>
                    <dt className="text-slate-500 uppercase tracking-wider font-semibold">Archive Path</dt>
                    <dd className="flex items-center gap-1.5 mt-0.5">
                      <code className="text-[11px] text-slate-300 bg-slate-900 border border-slate-800 px-2 py-1 rounded truncate flex-1">
                        {inspected.relativePath}
                      </code>
                      <button
                        onClick={() => handleCopyPath(inspected)}
                        className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
                        title="Copy path"
                      >
                        {copiedPath ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </dd>
                  </div>
                </dl>

                <div className="flex flex-col gap-2">
                  {(inspected.category === 'agent_heads' ||
                    inspected.category === 'agent_hair' ||
                    inspected.category === 'backgrounds') && (
                    <button
                      onClick={() => {
                        onUseInCreator(inspected);
                        setInspected(null);
                      }}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      Equip in Agent Creator
                    </button>
                  )}

                  {(inspected.category === 'ability_icons' ||
                    inspected.category === 'advisor_portraits' ||
                    inspected.category === 'backgrounds') && (
                    <button
                      onClick={() => {
                        onUseInLoadout(inspected);
                        setInspected(null);
                      }}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/50 text-indigo-200 font-semibold text-xs transition cursor-pointer"
                    >
                      <Swords className="w-4 h-4" />
                      Send to Loadout Builder
                    </button>
                  )}

                  <button
                    onClick={() => triggerAssetDownload(inspected)}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-xs transition cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Download Original {inspected.format}
                  </button>
                </div>
              </div>
            </div>

            {/* Structured Wiki Moveset, Passives & Effects Card */}
            {inspected.wikiMeta && (
              <div className="border-t border-slate-800 bg-[#090e18] p-5 space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                      {inspected.wikiMeta.owner}
                    </span>
                    <span className="text-slate-600">•</span>
                    <ClassIcon
                      agentClass={(inspected.wikiMeta.heroClass as AgentClass) || 'Generalist'}
                      size="xs"
                      showLabel
                    />
                    <span className="text-slate-600">•</span>
                    <span className="text-slate-300 font-mono">
                      Lv.{inspected.wikiMeta.unlockLevel} Unlock
                    </span>
                  </div>
                  {inspected.wikiMeta.mae !== undefined && (
                    <span className="font-mono text-[11px] text-emerald-300">
                      Wiki Pixel Match MAE {inspected.wikiMeta.mae.toFixed(2)}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                  <div className="rounded-lg bg-[#0d1422] border border-slate-800 p-2">
                    <div className="text-[10px] uppercase text-slate-500 font-semibold">Types</div>
                    <div className="text-slate-200 font-medium mt-0.5 truncate" title={inspected.wikiMeta.types.join(', ')}>
                      {inspected.wikiMeta.types.join(', ') || '—'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#0d1422] border border-slate-800 p-2">
                    <div className="text-[10px] uppercase text-slate-500 font-semibold">Target</div>
                    <div className="text-slate-200 font-medium mt-0.5 truncate">
                      {inspected.wikiMeta.target || '—'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#0d1422] border border-slate-800 p-2">
                    <div className="text-[10px] uppercase text-slate-500 font-semibold">Stamina</div>
                    <div className="text-sky-300 font-mono font-semibold mt-0.5">
                      {inspected.wikiMeta.stamina || '—'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#0d1422] border border-slate-800 p-2">
                    <div className="text-[10px] uppercase text-slate-500 font-semibold">Cooldown</div>
                    <div className="text-slate-200 font-mono mt-0.5">
                      {inspected.wikiMeta.cooldown || 'None'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#0d1422] border border-slate-800 p-2">
                    <div className="text-[10px] uppercase text-slate-500 font-semibold">Hits</div>
                    <div className="text-slate-200 font-mono mt-0.5">
                      {inspected.wikiMeta.hits || '1'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#0d1422] border border-slate-800 p-2">
                    <div className="text-[10px] uppercase text-slate-500 font-semibold">Hit / Crit</div>
                    <div className="text-amber-200 font-mono mt-0.5 truncate">
                      {inspected.wikiMeta.hitCrit || '—'}
                    </div>
                  </div>
                </div>

                {inspected.wikiMeta.effects.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Ability Effects, Buffs &amp; Debuffs ({inspected.wikiMeta.effects.length})
                    </div>
                    <div className="grid sm:grid-cols-2 gap-2">
                      {inspected.wikiMeta.effects.map((ef, i) => {
                        const tone =
                          ef.kind === 'debuff'
                            ? 'border-rose-500/45 bg-rose-950/35 text-rose-100'
                            : ef.kind === 'buff'
                              ? 'border-emerald-500/45 bg-emerald-950/35 text-emerald-100'
                              : ef.kind === 'heroic'
                                ? 'border-amber-400/50 bg-amber-950/35 text-amber-100'
                                : 'border-sky-500/40 bg-sky-950/30 text-sky-100';
                        return (
                          <div
                            key={`${ef.name}-${i}`}
                            className={`rounded-lg border p-2.5 space-y-1 ${tone}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold">{ef.name}</span>
                              <span className="text-[10px] uppercase tracking-wider opacity-80 font-mono shrink-0">
                                {ef.scope ? `${ef.scope} · ` : ''}
                                {ef.turns ? `${ef.turns}t ` : ''}
                                {ef.kind}
                              </span>
                            </div>
                            <p className="text-[11px] leading-relaxed text-slate-200/90">
                              {ef.description || 'Verified MAA Wiki effect.'}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {inspected.wikiMeta.passives.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Hero Passives ({inspected.wikiMeta.passives.length})
                    </div>
                    <div className="grid sm:grid-cols-2 gap-2">
                      {inspected.wikiMeta.passives.map((p, i) => (
                        <div
                          key={`${p.name}-${i}`}
                          className="rounded-lg border border-indigo-500/35 bg-indigo-950/25 p-2.5 space-y-1"
                        >
                          <div className="font-bold text-indigo-200">{p.name}</div>
                          <p className="text-[11px] leading-relaxed text-slate-300">
                            {p.description}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
