import {
  GitBranch,
  GitCommitHorizontal,
  GitMerge,
  Plus,
  RefreshCw,
} from 'lucide-react';

function formatRelativeTime(value) {
  if (!value) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (diffSec < 60) return 'now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d`;
  return new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export default function BranchSidebar({
  branches,
  activeBranch,
  onSelectBranch,
  onOpenNewBranch,
  onSyncParent,
  syncing,
  commits,
  activeCommitId,
  onSelectCommit,
  loadingCommits,
}) {
  const canSyncParent = Boolean(activeBranch?.parentBranchName);

  return (
    <aside className="flex flex-col h-full w-64 shrink-0 border-r border-zinc-200 dark:border-white/[0.08] bg-zinc-50/70 dark:bg-[#050507]">
      <div className="p-3.5 border-b border-zinc-200/80 dark:border-white/[0.07] space-y-2.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="branch-select"
            className="text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500"
          >
            Branch
          </label>
          <button
            type="button"
            onClick={onOpenNewBranch}
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-white/[0.08] transition-colors"
          >
            <Plus className="h-3 w-3" />
            New
          </button>
        </div>

        <div className="relative">
          <GitBranch className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
          <select
            id="branch-select"
            value={activeBranch?._id || ''}
            onChange={(e) => onSelectBranch(e.target.value)}
            className="w-full rounded-lg border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-[#0B0B0E] pl-8 pr-3 py-1.5 font-mono text-xs font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-400 dark:focus:border-white/35"
          >
            {branches.map((branch) => (
              <option key={branch._id} value={branch._id}>
                {branch.name}
              </option>
            ))}
          </select>
        </div>

        {canSyncParent && (
          <button
            type="button"
            onClick={onSyncParent}
            disabled={syncing}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.07] disabled:opacity-60 transition-colors"
          >
            <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing...' : `Sync from ${activeBranch.parentBranchName}`}
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 flex flex-col">
        <div className="px-3.5 py-2.5 flex items-center justify-between border-b border-zinc-200/80 dark:border-white/[0.07]">
          <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
            History
          </span>
          <span className="font-mono text-[10px] text-zinc-500">
            {commits.length} {commits.length === 1 ? 'commit' : 'commits'}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-1 scrollbar-thin">
          {loadingCommits ? (
            <div className="px-2 py-4 text-xs text-zinc-500">Loading timeline...</div>
          ) : commits.length === 0 ? (
            <div className="px-2 py-4 text-xs text-zinc-500">No commits yet.</div>
          ) : (
            commits.map((commit, idx) => {
              const isHead = commit._id === activeBranch?.headCommitId;
              const isSelected = commit._id === activeCommitId;
              const isMerge = Boolean(commit.secondParentId);

              return (
                <button
                  key={commit._id}
                  type="button"
                  onClick={() => onSelectCommit(commit)}
                  className={`relative w-full text-left rounded-lg px-2.5 py-2 border transition-colors ${
                    isSelected
                      ? 'border-zinc-300 dark:border-white/[0.16] bg-white dark:bg-white/[0.06]'
                      : 'border-transparent hover:bg-zinc-200/40 dark:hover:bg-white/[0.03]'
                  }`}
                >
                  {idx < commits.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-[18px] top-7 bottom-[-8px] w-px bg-zinc-200 dark:bg-white/[0.09]"
                    />
                  )}
                  <div className="flex items-start gap-2">
                    <span className="mt-0.5 shrink-0 text-zinc-400 dark:text-zinc-500">
                      {isMerge ? (
                        <GitMerge className="h-3.5 w-3.5 text-zinc-800 dark:text-zinc-200" />
                      ) : (
                        <GitCommitHorizontal className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 leading-snug line-clamp-2">
                        {commit.message}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-zinc-500">
                        <span className="text-zinc-600 dark:text-zinc-400">{commit.shortHash}</span>
                        <span
                          className={`rounded px-1 py-px font-medium ${
                            commit.isSnapshot
                              ? 'bg-zinc-900 text-white dark:bg-white dark:text-black'
                              : 'border border-zinc-200 dark:border-white/[0.12] text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          {commit.isSnapshot ? 'SNAP' : 'DELTA'}
                        </span>
                        {isHead && (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                            <span className="h-1 w-1 rounded-full bg-emerald-500" />
                            HEAD
                          </span>
                        )}
                        <span className="ml-auto">{formatRelativeTime(commit.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
}
