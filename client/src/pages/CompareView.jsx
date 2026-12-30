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

  const [viewMode, setViewMode] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'unified' : 'split'
  );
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
        const defaultTo = searchParams.get('to') || nonMain?.name || defaultFrom;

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
    async (fromVal, toVal, signal) => {
      if (!fromVal || !toVal) return;
      setLoadingDiff(true);
      setDiffError('');
      try {
        const res = await api.get(
          `/repos/${repoId}/compare?from=${encodeURIComponent(fromVal)}&to=${encodeURIComponent(toVal)}`,
          { signal }
        );
        if (!signal.aborted) setCompareData(res.data);
      } catch (err) {
        if (signal.aborted) return;
        setCompareData(null);
        setDiffError(err.response?.data?.error || 'Failed to compute diff.');
      } finally {
        if (!signal.aborted) setLoadingDiff(false);
      }
    },
    [repoId]
  );

  useEffect(() => {
    if (!fromRef || !toRef) return;
    setSearchParams({ from: fromRef, to: toRef }, { replace: true });
    const controller = new AbortController();
    fetchDiff(fromRef, toRef, controller.signal);
    return () => controller.abort();
  }, [fromRef, toRef, fetchDiff, setSearchParams]);

  const handleSwap = () => {
    setFromRef(toRef);
    setToRef(fromRef);
  };

  if (loadingMeta) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas dark:bg-black text-sm text-zinc-500">
        Loading compare view...
      </div>
    );
  }

  if (metaError || !repo) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas dark:bg-black px-4">
        <div className="max-w-md w-full rounded-2xl border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-[#0B0B0E] p-6 space-y-3 text-center">
          <p className="text-sm font-medium text-rose-700 dark:text-rose-400">
            {metaError || 'Repository not found'}
          </p>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-white/[0.14] px-4 py-1.5 text-sm hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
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
    <div className="min-h-screen flex flex-col bg-canvas dark:bg-black text-ink dark:text-zinc-100">
      <header className="sticky top-0 z-20 h-14 border-b border-zinc-200 dark:border-white/[0.08] bg-white/90 dark:bg-[#050507]/90 backdrop-blur px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            to={`/repo/${repoId}`}
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Workspace
          </Link>
          <span className="text-zinc-300 dark:text-zinc-700">/</span>
          <div className="inline-flex items-center gap-1.5 min-w-0">
            <GitCompare className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400" />
            <h1 className="text-sm font-semibold truncate text-zinc-950 dark:text-white">{repo.title}</h1>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 dark:border-white/[0.14] text-zinc-600 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
        >
          {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-7 space-y-3 sm:space-y-4">
        <div className="rounded-xl border border-zinc-200 dark:border-white/[0.1] bg-white dark:bg-[#0A0A0D] p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 sm:gap-2.5 flex-1 min-w-0">
            <div className="flex items-center gap-2 min-w-0 w-full sm:w-auto">
              <span className="text-[11px] font-medium text-zinc-500 shrink-0 w-12 sm:w-auto">Base</span>
              <select
                aria-label="Compare base branch or commit"
                value={fromRef}
                onChange={(e) => setFromRef(e.target.value)}
                className="flex-1 min-w-0 sm:w-56 rounded-lg border border-zinc-200 dark:border-white/[0.12] bg-zinc-50 dark:bg-black px-2.5 py-2 sm:py-1.5 font-mono text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-400 dark:focus:border-white/35"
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
              aria-label="Swap base and target"
              className="self-center inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 dark:border-white/[0.12] text-zinc-500 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
            >
              <ArrowLeftRight className="h-3.5 w-3.5 rotate-90 sm:rotate-0" />
            </button>

            <div className="flex items-center gap-2 min-w-0 w-full sm:w-auto">
              <span className="text-[11px] font-medium text-zinc-500 shrink-0 w-12 sm:w-auto">Compare</span>
              <select
                aria-label="Compare target branch or commit"
                value={toRef}
                onChange={(e) => setToRef(e.target.value)}
                className="flex-1 min-w-0 sm:w-56 rounded-lg border border-zinc-200 dark:border-white/[0.12] bg-zinc-50 dark:bg-black px-2.5 py-2 sm:py-1.5 font-mono text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-400 dark:focus:border-white/35"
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
            <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={changesOnly}
                onChange={(e) => setChangesOnly(e.target.checked)}
                className="rounded border-zinc-300 dark:border-white/20 accent-zinc-900 dark:accent-white"
              />
              Changes only
            </label>

            <div className="inline-flex rounded-full border border-zinc-200 dark:border-white/[0.12] p-0.5 bg-zinc-100 dark:bg-black text-xs font-medium">
              <button
                type="button"
                onClick={() => setViewMode('split')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 transition-colors ${
                  viewMode === 'split'
                    ? 'bg-white dark:bg-white text-zinc-950 dark:text-black shadow-sm'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" />
                Split
              </button>
              <button
                type="button"
                onClick={() => setViewMode('unified')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 transition-colors ${
                  viewMode === 'unified'
                    ? 'bg-white dark:bg-white text-zinc-950 dark:text-black shadow-sm'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                <Rows3 className="h-3.5 w-3.5" />
                Unified
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-white/[0.1] bg-white dark:bg-[#060608] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-[#0B0B0E] text-xs">
            <div className="flex flex-wrap items-center gap-2 font-mono">
              {compareData?.from && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] px-2.5 py-0.5 text-zinc-700 dark:text-zinc-300">
                  {compareData.from.type === 'branch' && <GitBranch className="h-2.5 w-2.5" />}
                  {compareData.from.name}
                  <span className="opacity-55">({compareData.from.shortHash})</span>
                </span>
              )}
              <span className="text-zinc-400">→</span>
              {compareData?.to && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 dark:border-white/[0.2] bg-zinc-100 dark:bg-white/[0.08] px-2.5 py-0.5 text-zinc-950 dark:text-white">
                  {compareData.to.type === 'branch' && <GitBranch className="h-2.5 w-2.5" />}
                  {compareData.to.name}
                  <span className="opacity-65">({compareData.to.shortHash})</span>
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
            <div className="p-10 text-center text-sm text-zinc-500">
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
