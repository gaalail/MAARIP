import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Cpu, FolderArchive, Layers, RefreshCw } from 'lucide-react';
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

  const totalNamed = meta.categories.reduce((acc, c) => acc + c.namedCount, 0);

  return (
    <div className="space-y-6">
      {/* Overview Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Indexed Assets"
          value={String(meta.totalAssets)}
          sub="Active in web archive"
          icon={<FolderArchive className="w-4 h-4 text-sky-400" />}
        />
        <StatCard
          label="Asset Payload"
          value={formatBytes(meta.totalBytes)}
          sub="Served from /Sorted"
          icon={<Layers className="w-4 h-4 text-emerald-400" />}
        />
        <StatCard
          label="Named Assets"
          value={String(totalNamed)}
          sub="With readable titles"
          icon={<CheckCircle2 className="w-4 h-4 text-amber-400" />}
        />
        <StatCard
          label="Unity Assemblies"
          value={String(meta.unityAssemblies.length)}
          sub="From ScriptingAssemblies.json"
          icon={<Cpu className="w-4 h-4 text-indigo-400" />}
        />
      </div>

      {/* Category Table */}
      <div className="bg-[#0e1522] border border-slate-800 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-sm font-bold text-white">Migrated Asset Categories</h2>
            <p className="text-xs text-slate-400">
              All extracted sprites and backgrounds indexed directly from the repository.
            </p>
          </div>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141e30] hover:bg-[#1c2a42] border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Rescan /Sorted
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0a101b] text-slate-400 uppercase tracking-wider text-[11px]">
              <tr>
                <th className="px-5 py-3 font-semibold">Category</th>
                <th className="px-5 py-3 font-semibold">Folder</th>
                <th className="px-5 py-3 font-semibold text-right">Files</th>
                <th className="px-5 py-3 font-semibold text-right">Named</th>
                <th className="px-5 py-3 font-semibold text-right">Size</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {meta.categories.map((cat) => (
                <tr key={cat.key} className="hover:bg-slate-800/25">
                  <td className="px-5 py-3 font-semibold text-slate-200">{cat.label}</td>
                  <td className="px-5 py-3 font-mono text-slate-400">{cat.folder}</td>
                  <td className="px-5 py-3 font-mono text-right text-slate-200">{cat.count}</td>
                  <td className="px-5 py-3 font-mono text-right text-amber-300">{cat.namedCount}</td>
                  <td className="px-5 py-3 font-mono text-right text-slate-300">
                    {formatBytes(cat.totalBytes)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
              This repository contains a compiled Unity player without C# source code. These native
              files cannot execute in a browser and were replaced by this web-native explorer and
              portrait rig composer.
            </p>
          </div>
        </div>
        <div className="divide-y divide-slate-800/80">
          {meta.excludedBinaries.map((bin) => (
            <div key={bin.path} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-mono text-amber-200 font-medium">{bin.path}</div>
                <div className="text-slate-400 mt-0.5">{bin.reason}</div>
              </div>
              <span className="font-mono text-slate-500 shrink-0">{formatBytes(bin.sizeBytes)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Runtime Hook & Assemblies Sample */}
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
