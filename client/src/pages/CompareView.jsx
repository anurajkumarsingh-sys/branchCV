import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowLeftRight,
  Columns2,
  GitBranch,
  GitCompare,
  Moon,
  Rows3,
  Sun,
} from 'lucide-react';
import api from '../api/axios';
import { useTheme } from '../context/ThemeContext';
import DiffViewer from '../components/DiffViewer/DiffViewer';

export default function CompareView() {
  const { repoId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isDark, toggleTheme } = useTheme();

  const [repo, setRepo] = useState(null);
  const [branches, setBranches] = useState([]);
  const [commits, setCommits] = useState([]);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [metaError, setMetaError] = useState('');

  const [fromRef, setFromRef] = useState(searchParams.get('from') || '');
  const [toRef, setToRef] = useState(searchParams.get('to') || '');
  const [compareData, setCompareData] = useState(null);
  const [loadingDiff, setLoadingDiff] = useState(false);
  const [diffError, setDiffError] = useState('');

  const [viewMode, setViewMode] = useState('split');
  const [changesOnly, setChangesOnly] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingMeta(true);
    setMetaError('');

    api
      .get(`/repos/${repoId}`)
      .then(async (res) => {
        if (!active) return;
        const fetchedRepo = res.data.repo;
        const fetchedBranches = res.data.branches || [];
        setRepo(fetchedRepo);
        setBranches(fetchedBranches);

        const defaultFrom =
          searchParams.get('from') || fetchedRepo.defaultBranchName || fetchedBranches[0]?.name || '';
        const nonMain = fetchedBranches.find((b) => b.name !== defaultFrom);
        const defaultTo =
          searchParams.get('to') || nonMain?.name || defaultFrom;

        setFromRef(defaultFrom);
        setToRef(defaultTo);

        const histories = await Promise.all(
          fetchedBranches.map((b) =>
            api
              .get(`/repos/${repoId}/branches/${b._id}/commits`)
              .then((r) => (r.data.commits || []).map((c) => ({ ...c, branchName: b.name })))
              .catch(() => [])
          )
        );
        if (!active) return;

        const seen = new Set();
        const uniqueCommits = [];
        for (const list of histories) {
          for (const c of list) {
            if (seen.has(c._id)) continue;
            seen.add(c._id);
            uniqueCommits.push(c);
          }
        }
        uniqueCommits.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        setCommits(uniqueCommits);
      })
      .catch((err) => {
        if (!active) return;
        setMetaError(err.response?.data?.error || 'Could not load repository metadata.');
      })
      .finally(() => {
        if (active) setLoadingMeta(false);
      });

    return () => {
      active = false;
    };
    // Run once per repo navigation; query param updates happen through user controls.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repoId]);

  const fetchDiff = useCallback(
    async (fromVal, toVal) => {
      if (!fromVal || !toVal) return;
      setLoadingDiff(true);
      setDiffError('');
      try {
        const res = await api.get(
          `/repos/${repoId}/compare?from=${encodeURIComponent(fromVal)}&to=${encodeURIComponent(toVal)}`
        );
        setCompareData(res.data);
      } catch (err) {
        setCompareData(null);
        setDiffError(err.response?.data?.error || 'Failed to compute diff.');
      } finally {
        setLoadingDiff(false);
      }
    },
    [repoId]
  );

  useEffect(() => {
    if (!fromRef || !toRef) return;
    setSearchParams({ from: fromRef, to: toRef }, { replace: true });
    fetchDiff(fromRef, toRef);
  }, [fromRef, toRef, fetchDiff, setSearchParams]);

  const handleSwap = () => {
    setFromRef(toRef);
    setToRef(fromRef);
  };

  if (loadingMeta) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas dark:bg-canvas-dark text-sm text-ink-muted dark:text-ink-dark-muted">
        Loading compare view...
      </div>
    );
  }

  if (metaError || !repo) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas dark:bg-canvas-dark px-4">
        <div className="max-w-md w-full rounded-lg border border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark p-6 space-y-3 text-center">
          <p className="text-sm font-medium text-rose-700 dark:text-rose-400">
            {metaError || 'Repository not found'}
          </p>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-md border border-subtle dark:border-subtle-dark px-3 py-1.5 text-sm hover:bg-canvas dark:hover:bg-canvas-dark"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  const additions = compareData?.stats?.additions ?? 0;
  const deletions = compareData?.stats?.deletions ?? 0;

  return (
    <div className="min-h-screen flex flex-col bg-canvas dark:bg-canvas-dark text-ink dark:text-ink-dark">
      <header className="sticky top-0 z-20 h-12 border-b border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            to={`/repo/${repoId}`}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-ink-muted dark:text-ink-dark-muted hover:text-ink dark:hover:text-ink-dark hover:bg-canvas dark:hover:bg-canvas-dark"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Workspace
          </Link>
          <span className="text-subtle dark:text-subtle-dark">/</span>
          <div className="inline-flex items-center gap-1.5 min-w-0">
            <GitCompare className="h-4 w-4 shrink-0 text-branch-text dark:text-branch-dark-text" />
            <h1 className="text-sm font-semibold truncate">{repo.title}</h1>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-subtle dark:border-subtle-dark text-ink-muted dark:text-slate-200 hover:bg-canvas dark:hover:bg-canvas-dark"
        >
          {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-4">
        <div className="rounded-lg border border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
            <div className="flex items-center gap-1.5 min-w-[200px] flex-1 sm:flex-none">
              <span className="text-[11px] font-medium text-ink-muted dark:text-ink-dark-muted shrink-0">
                Base
              </span>
              <select
                aria-label="Compare base branch or commit"
                value={fromRef}
                onChange={(e) => setFromRef(e.target.value)}
                className="w-full sm:w-56 rounded-md border border-subtle dark:border-subtle-dark bg-canvas dark:bg-canvas-dark px-2.5 py-1.5 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              >
                <optgroup label="Branches">
                  {branches.map((b) => (
                    <option key={b._id} value={b.name}>
                      branch: {b.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Commits">
                  {commits.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.shortHash} — {c.message.slice(0, 32)}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <button
              type="button"
              onClick={handleSwap}
              title="Swap base and target"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-subtle dark:border-subtle-dark text-ink-muted dark:text-ink-dark-muted hover:text-ink dark:hover:text-ink-dark hover:bg-canvas dark:hover:bg-canvas-dark"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </button>

            <div className="flex items-center gap-1.5 min-w-[200px] flex-1 sm:flex-none">
              <span className="text-[11px] font-medium text-ink-muted dark:text-ink-dark-muted shrink-0">
                Compare
              </span>
              <select
                aria-label="Compare target branch or commit"
                value={toRef}
                onChange={(e) => setToRef(e.target.value)}
                className="w-full sm:w-56 rounded-md border border-subtle dark:border-subtle-dark bg-canvas dark:bg-canvas-dark px-2.5 py-1.5 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              >
                <optgroup label="Branches">
                  {branches.map((b) => (
                    <option key={b._id} value={b.name}>
                      branch: {b.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Commits">
                  {commits.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.shortHash} — {c.message.slice(0, 32)}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs text-ink-muted dark:text-ink-dark-muted cursor-pointer select-none">
              <input
                type="checkbox"
                checked={changesOnly}
                onChange={(e) => setChangesOnly(e.target.checked)}
                className="rounded border-subtle accent-indigo-600"
              />
              Changes only
            </label>

            <div className="inline-flex rounded-md border border-subtle dark:border-subtle-dark p-0.5 bg-canvas dark:bg-canvas-dark text-xs font-medium">
              <button
                type="button"
                onClick={() => setViewMode('split')}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 transition-colors ${
                  viewMode === 'split'
                    ? 'bg-surface dark:bg-surface-dark text-ink dark:text-ink-dark shadow-sm'
                    : 'text-ink-muted dark:text-ink-dark-muted hover:text-ink dark:hover:text-ink-dark'
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" />
                Split
              </button>
              <button
                type="button"
                onClick={() => setViewMode('unified')}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 transition-colors ${
                  viewMode === 'unified'
                    ? 'bg-surface dark:bg-surface-dark text-ink dark:text-ink-dark shadow-sm'
                    : 'text-ink-muted dark:text-ink-dark-muted hover:text-ink dark:hover:text-ink-dark'
                }`}
              >
                <Rows3 className="h-3.5 w-3.5" />
                Unified
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-subtle dark:border-subtle-dark bg-surface dark:bg-canvas-dark overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-subtle dark:border-subtle-dark bg-canvas dark:bg-surface-dark text-xs">
            <div className="flex flex-wrap items-center gap-2 font-mono">
              {compareData?.from && (
                <span className="inline-flex items-center gap-1 rounded-full border border-subtle dark:border-subtle-dark bg-surface dark:bg-canvas-dark px-2 py-0.5">
                  {compareData.from.type === 'branch' && <GitBranch className="h-2.5 w-2.5" />}
                  {compareData.from.name}
                  <span className="opacity-60">({compareData.from.shortHash})</span>
                </span>
              )}
              <span className="text-ink-muted dark:text-ink-dark-muted">→</span>
              {compareData?.to && (
                <span className="inline-flex items-center gap-1 rounded-full border border-branch-border dark:border-branch-dark-border bg-branch-bg dark:bg-branch-dark-bg px-2 py-0.5 text-branch-text dark:text-branch-dark-text">
                  {compareData.to.type === 'branch' && <GitBranch className="h-2.5 w-2.5" />}
                  {compareData.to.name}
                  <span className="opacity-70">({compareData.to.shortHash})</span>
                </span>
              )}
            </div>

            {compareData && (
              <div className="flex items-center gap-3 font-mono text-xs">
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                  +{additions} {additions === 1 ? 'addition' : 'additions'}
                </span>
                <span className="text-rose-700 dark:text-rose-400 font-medium">
                  -{deletions} {deletions === 1 ? 'deletion' : 'deletions'}
                </span>
              </div>
            )}
          </div>

          {diffError ? (
            <div className="p-6 text-center text-sm text-rose-700 dark:text-rose-400">
              {diffError}
            </div>
          ) : loadingDiff ? (
            <div className="p-10 text-center text-sm text-ink-muted dark:text-ink-dark-muted">
              Computing Myers line &amp; word diff...
            </div>
          ) : (
            <DiffViewer
              diff={compareData?.diff || []}
              viewMode={viewMode}
              changesOnly={changesOnly}
            />
          )}
        </div>
      </main>
    </div>
  );
}
