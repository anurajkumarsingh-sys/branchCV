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
    <aside className="flex flex-col h-full w-64 shrink-0 border-r border-subtle dark:border-subtle-dark bg-canvas dark:bg-surface-dark">
      <div className="p-3 border-b border-subtle dark:border-subtle-dark space-y-2.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="branch-select"
            className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted dark:text-ink-dark-muted"
          >
            Branch
          </label>
          <button
            type="button"
            onClick={onOpenNewBranch}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-branch-text dark:text-branch-dark-text hover:bg-branch-bg dark:hover:bg-branch-dark-bg transition-colors"
          >
            <Plus className="h-3 w-3" />
            New Branch
          </button>
        </div>

        <div className="relative">
          <GitBranch className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-branch-text dark:text-branch-dark-text" />
          <select
            id="branch-select"
            value={activeBranch?._id || ''}
            onChange={(e) => onSelectBranch(e.target.value)}
            className="w-full rounded-md border border-subtle dark:border-subtle-dark bg-surface dark:bg-canvas-dark pl-8 pr-3 py-1.5 font-mono text-xs font-medium text-ink dark:text-ink-dark focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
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
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-subtle dark:border-subtle-dark bg-surface dark:bg-canvas-dark px-2.5 py-1.5 text-xs font-medium text-ink dark:text-ink-dark hover:bg-subtle/40 dark:hover:bg-subtle-dark/40 disabled:opacity-60 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing...' : `Sync from ${activeBranch.parentBranchName}`}
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 flex flex-col">
        <div className="px-3 py-2 flex items-center justify-between border-b border-subtle dark:border-subtle-dark">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted dark:text-ink-dark-muted">
            History
          </span>
          <span className="font-mono text-[10px] text-ink-muted dark:text-ink-dark-muted">
            {commits.length} {commits.length === 1 ? 'commit' : 'commits'}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {loadingCommits ? (
            <div className="px-2 py-4 text-xs text-ink-muted dark:text-ink-dark-muted">
              Loading timeline...
            </div>
          ) : commits.length === 0 ? (
            <div className="px-2 py-4 text-xs text-ink-muted dark:text-ink-dark-muted">
              No commits yet.
            </div>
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
                  className={`relative w-full text-left rounded-md px-2.5 py-2 border transition-colors ${
                    isSelected
                      ? 'border-branch-border dark:border-branch-dark-border bg-surface dark:bg-canvas-dark'
                      : 'border-transparent hover:bg-surface/70 dark:hover:bg-canvas-dark/60'
                  }`}
                >
                  {idx < commits.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-[18px] top-7 bottom-[-8px] w-px bg-subtle dark:bg-subtle-dark"
                    />
                  )}
                  <div className="flex items-start gap-2">
                    <span className="mt-0.5 shrink-0 text-ink-muted dark:text-ink-dark-muted">
                      {isMerge ? (
                        <GitMerge className="h-3.5 w-3.5 text-branch-text dark:text-branch-dark-text" />
                      ) : (
                        <GitCommitHorizontal className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-ink dark:text-ink-dark leading-snug line-clamp-2">
                        {commit.message}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-ink-muted dark:text-ink-dark-muted">
                        <span>{commit.shortHash}</span>
                        <span
                          className={`rounded px-1 py-px font-medium ${
                            commit.isSnapshot
                              ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-700/60 dark:text-slate-300'
                          }`}
                        >
                          {commit.isSnapshot ? 'SNAP' : 'DELTA'}
                        </span>
                        {isHead && (
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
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
