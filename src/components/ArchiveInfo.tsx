import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  CopyCheck,
  Download,
  ExternalLink,
  FolderArchive,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type { ArchiveMetadata } from '../types';
import { formatBytes } from '../utils/format';

interface ArchiveInfoProps {
  meta: ArchiveMetadata;
  onRefresh: () => Promise<void>;
}

export const ArchiveInfo: React.FC<ArchiveInfoProps> = ({ meta, onRefresh }) => {
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Overview Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Assets"
          value={String(meta.totalAssets)}
          sub={formatBytes(meta.totalBytes)}
          icon={<FolderArchive className="w-4 h-4 text-sky-400" />}
        />
        <StatCard
          label="Unique Assets"
          value={String(meta.uniqueAssets)}
          sub="SHA-1 verified unique"
          icon={<CheckCircle2 className="w-4 h-4 text-emerald-400" />}
        />
        <StatCard
          label="Identified"
          value={String(meta.identifiedCount)}
          sub="Advisors, hero kits, arenas & gear"
          icon={<Sparkles className="w-4 h-4 text-amber-400" />}
        />
        <StatCard
          label="Exact Duplicates"
          value={String(meta.duplicateCount)}
          sub={`Across ${meta.duplicateGroups.length} SHA-1 groups`}
          icon={<CopyCheck className="w-4 h-4 text-rose-400" />}
        />
      </div>

      {/* Structured Wiki & Sprite Database Index */}
      {meta.wikiSummary && (
        <div className="bg-[#0e1522] border border-emerald-500/30 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">Structured Wiki &amp; Sprite Database Index</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Canonical lookup tables cross-referenced from the MAA Wiki and Sprite Database (game #2362).
              </p>
            </div>
            <span className="text-[11px] font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-400/30 px-2.5 py-1 rounded-lg self-start sm:self-auto">
              /data/*.json live
            </span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl bg-[#090e18] border border-slate-800 p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Pixel-Verified Icons
              </div>
              <div className="text-xl font-extrabold font-mono text-emerald-300 mt-1">
                {meta.wikiSummary.verifiedIcons}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Matched to Wiki ability art</div>
            </div>
            <div className="rounded-xl bg-[#090e18] border border-slate-800 p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Hero Movesets
              </div>
              <div className="text-xl font-extrabold font-mono text-sky-300 mt-1">
                {meta.wikiSummary.heroesIndexed}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Full 1–4 kits &amp; passives</div>
            </div>
            <div className="rounded-xl bg-[#090e18] border border-slate-800 p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Effects &amp; Passives
              </div>
              <div className="text-xl font-extrabold font-mono text-amber-300 mt-1">
                {meta.wikiSummary.effectsIndexed}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {meta.wikiSummary.buffsCount} buffs · {meta.wikiSummary.debuffsCount} debuffs
              </div>
            </div>
            <div className="rounded-xl bg-[#090e18] border border-slate-800 p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Sprite Sheets Indexed
              </div>
              <div className="text-xl font-extrabold font-mono text-indigo-300 mt-1">
                {meta.wikiSummary.spriteSheetsIndexed}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {meta.wikiSummary.extractedSpriteSheets} combat packs extracted
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Export Sorted Catalog Bar */}
      <div className="bg-[#0e1522] border border-sky-500/35 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-white">Export Sorted Master Catalog</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Download the complete chronologically ordered, deduplicated, and annotated manifest in
            Playdom-compatible XML or JSON.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <a
            href="/api/export/catalog.xml"
            download="maa-redux-catalog.xml"
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition"
          >
            <Download className="w-4 h-4" />
            catalog.xml
          </a>
          <a
            href="/api/export/catalog.json"
            download="maa-redux-catalog.json"
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#141e30] hover:bg-[#1c2a42] border border-slate-700 text-slate-100 font-semibold text-xs transition"
          >
            <Download className="w-4 h-4" />
            catalog.json
          </a>
          <a
            href="/api/export/rename-map.json"
            download="maa-redux-rename-map.json"
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/45 text-emerald-200 font-semibold text-xs transition"
          >
            <Download className="w-4 h-4" />
            rename-map.json
          </a>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#141e30] hover:bg-[#1c2a42] border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Rescan
          </button>
        </div>
      </div>

      {/* Category & Release Wave Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 bg-[#0e1522] border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800">
            <h2 className="text-sm font-bold text-white">Category Breakdown</h2>
            <p className="text-xs text-slate-400">Counts, unique assets, duplicates, and identification coverage.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0a101b] text-slate-400 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold text-right">Total</th>
                  <th className="px-4 py-3 font-semibold text-right">Unique</th>
                  <th className="px-4 py-3 font-semibold text-right">Dups</th>
                  <th className="px-4 py-3 font-semibold text-right">Identified</th>
                  <th className="px-4 py-3 font-semibold text-right">Size</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {meta.categories.map((cat) => (
                  <tr key={cat.key} className="hover:bg-slate-800/25">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-200">{cat.label}</div>
                      <div className="font-mono text-[10px] text-slate-500">
                        {cat.folder || 'Virtual (reclassified from Agent_Creator)'}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-right text-slate-200">{cat.count}</td>
                    <td className="px-4 py-3 font-mono text-right text-emerald-300">{cat.uniqueCount}</td>
                    <td className="px-4 py-3 font-mono text-right text-rose-300">
                      {cat.duplicateCount || '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-right text-amber-300">
                      {cat.identifiedCount || '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-right text-slate-300">
                      {formatBytes(cat.totalBytes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-5 bg-[#0e1522] border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800">
            <h2 className="text-sm font-bold text-white">Decoded Release Waves (Base-36 IDs)</h2>
            <p className="text-xs text-slate-400">Chronological ordering derived from Playdom revision suffixes.</p>
          </div>
          <div className="divide-y divide-slate-800/80">
            {meta.waves.map((w) => {
              const pct = meta.totalAssets > 0 ? Math.round((w.count / meta.totalAssets) * 100) : 0;
              return (
                <div key={w.key} className="px-5 py-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-semibold text-slate-200">{w.label}</span>
                    <span className="font-mono text-sky-300 shrink-0">{w.count}</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-sky-500 to-indigo-400 rounded-full"
                      style={{ width: `${Math.max(2, pct)}%` }}
                    />
                  </div>
                  <div className="text-[10px] font-mono text-slate-500">{w.rangeHint}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Research & Architecture Reference */}
      <div className="bg-[#0e1522] border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center gap-2.5">
          <BookOpen className="w-4 h-4 text-sky-400" />
          <div>
            <h3 className="text-sm font-bold text-white">Game Architecture &amp; Research Notes</h3>
            <p className="text-xs text-slate-400">
              How this archive maps Playdom Flash assets, MAA Redux Unity builds, and community skeletons.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
          {meta.referenceNotes.map((note) => (
            <div key={note.title} className="p-5 flex flex-col gap-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                  {note.category}
                </span>
                <h4 className="text-sm font-bold text-white mt-0.5">{note.title}</h4>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">{note.summary}</p>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
                {note.details.map((d) => (
                  <li key={d} className="leading-relaxed">
                    {d}
                  </li>
                ))}
              </ul>
              {note.link && (
                <a
                  href={note.link}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-auto inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300"
                >
                  Open MAA Wiki
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Exact Duplicate Audit Table */}
      <div className="bg-[#0e1522] border border-rose-500/30 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800">
          <h3 className="text-sm font-bold text-white">
            Detected Exact Duplicates ({meta.duplicateGroups.length} SHA-1 Groups)
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            These files share identical binary content (usually Playdom re-uploads between revision waves).
            Non-destructive deduplication hides the secondary copies by default in Asset Vault.
          </p>
        </div>
        <div className="divide-y divide-slate-800/80">
          {meta.duplicateGroups.map((dg) => (
            <div
              key={dg.hash}
              className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <div className="text-emerald-300 font-semibold">
                  Canonical: <span className="font-mono">{dg.canonicalName}</span>
                </div>
                <div className="text-rose-300 font-mono text-[11px] mt-0.5">
                  Duplicate(s): {dg.duplicates.map((d) => d.relativePath).join(', ')}
                </div>
              </div>
              <span className="font-mono text-[11px] text-slate-500 shrink-0">{dg.hash}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Excluded Windows Binaries */}
      <div className="bg-[#0e1522] border border-amber-500/30 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-white">
              Unsupported Windows / Unity Binaries (Excluded from Web Runtime)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Native executables and DLLs from the compiled Unity player cannot run in a browser runtime.
            </p>
          </div>
        </div>
        <div className="divide-y divide-slate-800/80">
          {meta.excludedBinaries.map((bin) => (
            <div
              key={bin.path}
              className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <div className="font-mono text-amber-200 font-medium">{bin.path}</div>
                <div className="text-slate-400 mt-0.5">{bin.reason}</div>
              </div>
              <span className="font-mono text-slate-500 shrink-0">{formatBytes(bin.sizeBytes)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Runtime Hook & Assemblies */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#0e1522] border border-slate-800 rounded-2xl p-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-sky-400 mb-3">
            Detected Unity Bootstrap Hooks
          </h3>
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {meta.runtimeHooks.map((hook, idx) => (
              <div
                key={`${hook.className}-${hook.methodName}-${idx}`}
                className={`px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                  hook.isUnityClass
                    ? 'bg-[#090e18] border-slate-800 text-slate-300'
                    : 'bg-sky-500/10 border-sky-400/45 text-sky-100'
                }`}
              >
                <span className="font-mono truncate">
                  {hook.className}.{hook.methodName}()
                </span>
                <span className="text-[10px] uppercase tracking-wider text-slate-400 shrink-0">
                  {hook.isUnityClass ? 'Unity' : 'Game'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[#0e1522] border border-slate-800 rounded-2xl p-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-400 mb-3">
            Scripting Assemblies ({meta.unityAssemblies.length})
          </h3>
          <div className="flex flex-wrap gap-1.5 max-h-60 overflow-y-auto pr-1">
            {meta.unityAssemblies.map((name) => (
              <span
                key={name}
                className="px-2 py-1 rounded bg-[#090e18] border border-slate-800 text-[11px] font-mono text-slate-300"
              >
                {name}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

interface StatCardProps {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
}

const StatCard: React.FC<StatCardProps> = ({ label, value, sub, icon }) => (
  <div className="bg-[#0e1522] border border-slate-800 rounded-2xl p-4 flex flex-col gap-1.5">
    <div className="flex items-center justify-between">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        {label}
      </span>
      {icon}
    </div>
    <div className="text-2xl font-extrabold text-white font-mono">{value}</div>
    <div className="text-[11px] text-slate-500">{sub}</div>
  </div>
);
