import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Grid,
  Image as ImageIcon,
  LayoutGrid,
  Search,
  Sparkles,
  UserPlus,
  Swords,
  X,
} from 'lucide-react';
import type { ArchiveMetadata, AssetCategory, AssetItem } from '../types';
import { formatBytes, triggerAssetDownload } from '../utils/format';

interface AssetVaultProps {
  assets: AssetItem[];
  meta: ArchiveMetadata;
  onUseInCreator: (asset: AssetItem) => void;
  onUseInLoadout: (asset: AssetItem) => void;
}

type SortKey = 'named' | 'name' | 'size' | 'dims';

const PAGE_STEP = 96;

export const AssetVault: React.FC<AssetVaultProps> = ({
  assets,
  meta,
  onUseInCreator,
  onUseInLoadout,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'all' | AssetCategory>('all');
  const [query, setQuery] = useState('');
  const [namedOnly, setNamedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('named');
  const [compact, setCompact] = useState(false);
  const [crispPixels, setCrispPixels] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_STEP);
  const [inspected, setInspected] = useState<AssetItem | null>(null);
  const [copiedPath, setCopiedPath] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = assets.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (namedOnly && !item.isNamed) return false;
      if (q) {
        return (
          item.displayName.toLowerCase().includes(q) ||
          item.name.toLowerCase().includes(q) ||
          item.relativePath.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'named') {
        if (a.isNamed !== b.isNamed) return a.isNamed ? -1 : 1;
        return a.displayName.localeCompare(b.displayName);
      }
      if (sortBy === 'size') return b.sizeBytes - a.sizeBytes;
      if (sortBy === 'dims') return b.width * b.height - a.width * a.height;
      return a.name.localeCompare(b.name);
    });
    return sorted;
  }, [assets, selectedCategory, query, namedOnly, sortBy]);

  const visibleItems = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  const handleCategoryChange = (cat: 'all' | AssetCategory) => {
    setSelectedCategory(cat);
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
    cat === 'agent_heads' || cat === 'agent_hair' || cat === 'ability_icons';

  const gridClass = compact
    ? 'grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12'
    : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8';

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
          All Assets <span className="ml-1.5 text-slate-400 font-mono">{meta.totalAssets}</span>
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
            <span className="ml-1.5 text-slate-400 font-mono">{cat.count}</span>
          </button>
        ))}
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between bg-[#0e1522] border border-slate-800/90 rounded-xl p-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleCount(PAGE_STEP);
            }}
            placeholder="Search asset ID or name (e.g. Mockingbird, Ashake, boa0001_hd)..."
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

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setNamedOnly((v) => !v);
              setVisibleCount(PAGE_STEP);
            }}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition cursor-pointer ${
              namedOnly
                ? 'bg-amber-500/20 text-amber-200 border-amber-400/60'
                : 'bg-[#090e18] text-slate-300 border-slate-700/80 hover:border-slate-500'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Named Only
          </button>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="bg-[#090e18] border border-slate-700/80 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-sky-400/70 cursor-pointer"
            aria-label="Sort assets"
          >
            <option value="named">Sort: Named First</option>
            <option value="name">Sort: Filename (A–Z)</option>
            <option value="size">Sort: Largest File</option>
            <option value="dims">Sort: Highest Resolution</option>
          </select>

          <button
            onClick={() => setCrispPixels((v) => !v)}
            className={`px-3 py-2 rounded-lg text-xs font-medium border transition cursor-pointer ${
              crispPixels
                ? 'bg-sky-500/20 text-sky-200 border-sky-400/60'
                : 'bg-[#090e18] text-slate-300 border-slate-700/80 hover:border-slate-500'
            }`}
          >
            {crispPixels ? 'Pixel Crisp' : 'Smooth Scale'}
          </button>

          <div className="flex rounded-lg overflow-hidden border border-slate-700/80">
            <button
              onClick={() => setCompact(false)}
              className={`p-2 cursor-pointer ${
                !compact ? 'bg-sky-500/20 text-sky-300' : 'bg-[#090e18] text-slate-400 hover:text-white'
              }`}
              title="Comfortable grid"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setCompact(true)}
              className={`p-2 cursor-pointer ${
                compact ? 'bg-sky-500/20 text-sky-300' : 'bg-[#090e18] text-slate-400 hover:text-white'
              }`}
              title="Compact contact sheet"
            >
              <Grid className="w-4 h-4" />
            </button>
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

      {/* Asset Grid */}
      {filtered.length === 0 ? (
        <div className="border border-dashed border-slate-700 rounded-2xl py-16 text-center text-slate-400">
          <ImageIcon className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm font-medium">No assets match your current filter.</p>
          <button
            onClick={() => {
              setQuery('');
              setNamedOnly(false);
              setSelectedCategory('all');
            }}
            className="mt-3 text-xs text-sky-400 hover:text-sky-300 underline cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className={`grid gap-2.5 ${gridClass}`}>
          {visibleItems.map((asset) => {
            const isBg = asset.category === 'backgrounds';
            const isAdvisor = asset.category === 'advisor_portraits';
            return (
              <button
                key={asset.id}
                onClick={() => setInspected(asset)}
                className={`group text-left rounded-xl border transition overflow-hidden bg-[#0e1624] hover:border-sky-400/65 hover:bg-[#131e31] cursor-pointer flex flex-col ${
                  inspected?.id === asset.id
                    ? 'border-sky-400 ring-1 ring-sky-400/50'
                    : asset.isNamed
                      ? 'border-amber-500/35'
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
                  {asset.isNamed && !compact && (
                    <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-500/90 text-slate-950">
                      Named
                    </span>
                  )}
                </div>

                {!compact && (
                  <div className="p-2 min-w-0 flex-1 flex flex-col justify-between gap-1">
                    <div className="text-xs font-medium text-slate-200 truncate" title={asset.displayName}>
                      {asset.displayName}
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
                      <span>
                        {asset.width}×{asset.height}
                      </span>
                      <span>{formatBytes(asset.sizeBytes)}</span>
                    </div>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Load More */}
      {hasMore && (
        <div className="flex justify-center pt-2">
          <button
            onClick={() => setVisibleCount((c) => c + PAGE_STEP)}
            className="px-6 py-2.5 rounded-lg bg-[#101826] border border-slate-700 hover:border-sky-400/70 text-sm font-medium text-slate-200 hover:text-white transition cursor-pointer"
          >
            Load {Math.min(PAGE_STEP, filtered.length - visibleCount)} More ({filtered.length - visibleCount} remaining)
          </button>
        </div>
      )}

      {/* Asset Inspector Modal / Drawer */}
      {inspected && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setInspected(null)}
        >
          <div
            className="bg-[#0d1422] border border-slate-700 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0a101b]">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                  {inspected.category.replace(/_/g, ' ')}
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
                className={`md:col-span-3 flex items-center justify-center p-6 min-h-[260px] ${
                  isTransparentCategory(inspected.category) ? 'checker-bg' : 'bg-[#070b12]'
                }`}
              >
                <img
                  src={inspected.url}
                  alt={inspected.displayName}
                  className={`max-h-[300px] max-w-full object-contain rounded shadow-lg ${
                    inspected.category !== 'backgrounds' && inspected.width <= 120
                      ? 'w-44 h-44 pixelated'
                      : ''
                  }`}
                />
              </div>

              <div className="md:col-span-2 p-5 flex flex-col justify-between gap-4 border-t md:border-t-0 md:border-l border-slate-800">
                <dl className="space-y-3 text-xs">
                  <div>
                    <dt className="text-slate-500 uppercase tracking-wider font-semibold">Filename</dt>
                    <dd className="text-slate-200 font-mono break-all mt-0.5">{inspected.name}</dd>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <dt className="text-slate-500 uppercase tracking-wider font-semibold">Dimensions</dt>
                      <dd className="text-slate-200 font-mono mt-0.5">
                        {inspected.width} × {inspected.height} px
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 uppercase tracking-wider font-semibold">Format</dt>
                      <dd className="text-slate-200 font-mono mt-0.5">{inspected.format}</dd>
                    </div>
                  </div>
                  <div>
                    <dt className="text-slate-500 uppercase tracking-wider font-semibold">File Size</dt>
                    <dd className="text-slate-200 font-mono mt-0.5">{formatBytes(inspected.sizeBytes)}</dd>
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
                        {copiedPath ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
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
          </div>
        </div>
      )}
    </div>
  );
};
