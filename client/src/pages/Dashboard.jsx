import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  GitBranch,
  GitCommitHorizontal,
  LogOut,
  Moon,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

const STARTER_TEMPLATE = [
  '# Ananya Verma',
  'B.Tech CSE, 2026 | NIT Allahabad | ananya.verma@example.edu | +91-9876543210 | github.com/ananyav | linkedin.com/in/ananyav',
  '',
  '## Education',
  '- **National Institute of Technology, Allahabad** — B.Tech in Computer Science & Engineering (2022-2026), CGPA: 8.4/10',
  '- **Relevant Coursework:** Data Structures & Algorithms, Operating Systems, DBMS, Computer Networks',
  '',
  '## Experience',
  '- **Software Engineering Intern, FinStack Labs** (May 2025 - Jul 2025)',
  '  - Built REST endpoints in Node.js and PostgreSQL for merchant settlement reports',
  '  - Reduced manual ops reconciliation time by 35% via automated CSV batch validation',
  '',
  '## Projects',
  '- **CampusQueue — Live Lab Assistance Portal** | Node.js, Express, React, MongoDB',
  '  - Developed queue scheduling for 180+ students across 4 weekly DSA lab sessions',
  '  - Added WebSocket status updates to eliminate manual TA roll-call delays',
  '- **LogLens — HTTP Access Log Analyzer** | Java, Spring Boot, SQL',
  '  - Parsed 100k+ structured access log rows with indexed time-range filtering',
  '',
  '## Skills',
  '- **Languages:** Java, C++, JavaScript, SQL',
  '- **Backend & Web:** Node.js, Express, React, REST APIs, MongoDB, PostgreSQL',
  '- **Tools & CS:** Git, Docker, Linux, DSA, OOP, System Design',
  '',
  '## Achievements',
  '- Solved 450+ DSA problems on LeetCode & Codeforces (Specialist, max rating 1460)',
  '- Finalist, Smart India Hackathon 2024 (Top 10 among 120 college teams)',
].join('\n');

function formatRelativeTime(value) {
  if (!value) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export default function Dashboard() {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  const [repos, setRepos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [initialContent, setInitialContent] = useState(STARTER_TEMPLATE);
  const [showTemplate, setShowTemplate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchRepos = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const res = await api.get('/repos');
      setRepos(res.data.repos || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load resume repositories.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRepos();
  }, [fetchRepos]);

  const filteredRepos = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return repos;
    return repos.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        (r.description || '').toLowerCase().includes(q) ||
        (r.branches || []).some((b) => b.name.toLowerCase().includes(q))
    );
  }, [repos, query]);

  const openCreateModal = () => {
    setTitle('');
    setDescription('');
    setInitialContent(STARTER_TEMPLATE);
    setShowTemplate(false);
    setCreateError('');
    setCreateOpen(true);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreateError('');
    setCreating(true);
    try {
      await api.post('/repos', {
        title: title.trim(),
        description: description.trim(),
        initialContent,
      });
      setCreateOpen(false);
      await fetchRepos();
    } catch (err) {
      setCreateError(err.response?.data?.error || 'Could not create repository.');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    try {
      await api.delete(`/repos/${deleteTarget._id}`);
      setRepos((prev) => prev.filter((r) => r._id !== deleteTarget._id));
      setDeleteTarget(null);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not delete repository.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const initials = (user?.name || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join('');

  return (
    <div className="min-h-screen bg-canvas dark:bg-canvas-dark text-ink dark:text-ink-dark flex flex-col">
      <header className="sticky top-0 z-20 border-b border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <Link to="/" className="inline-flex items-center gap-2 font-semibold text-sm tracking-tight shrink-0">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-ink text-white dark:bg-ink-dark dark:text-canvas-dark">
              <GitBranch className="h-4 w-4" />
            </span>
            <span>BranchCV</span>
          </Link>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-subtle dark:border-subtle-dark text-ink-muted dark:text-ink-dark-muted hover:bg-canvas dark:hover:bg-canvas-dark transition-colors"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="hidden sm:inline-flex items-center gap-2 pl-1 pr-2 py-1 rounded-md border border-subtle dark:border-subtle-dark bg-canvas dark:bg-canvas-dark text-xs">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-branch-bg dark:bg-branch-dark-bg text-branch-text dark:text-branch-dark-text font-semibold text-[10px]">
                {initials}
              </span>
              <span className="max-w-[140px] truncate font-medium">{user?.name}</span>
            </div>

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-md border border-subtle dark:border-subtle-dark px-2.5 py-1.5 text-xs font-medium text-ink-muted dark:text-ink-dark-muted hover:text-ink dark:hover:text-ink-dark hover:bg-canvas dark:hover:bg-canvas-dark transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-subtle dark:border-subtle-dark">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-semibold tracking-tight">Resume Repositories</h1>
              <span className="inline-flex items-center rounded-full border border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark px-2 py-0.5 text-xs font-mono text-ink-muted dark:text-ink-dark-muted">
                {repos.length}
              </span>
            </div>
            <p className="mt-1 text-sm text-ink-muted dark:text-ink-dark-muted">
              Manage master resumes, branch per role, and review commit history.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {repos.length > 0 && (
              <div className="relative flex-1 sm:w-56">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted dark:text-ink-dark-muted" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Find a repo or branch..."
                  className="w-full rounded-md border border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark pl-8 pr-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
                />
              </div>
            )}

            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-ink text-white dark:bg-ink-dark dark:text-canvas-dark px-3.5 py-1.5 text-sm font-medium hover:opacity-90 transition-opacity"
            >
              <Plus className="h-4 w-4" />
              New Resume Repo
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-md border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-2.5 text-sm text-rose-700 dark:text-rose-300"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2].map((key) => (
              <div
                key={key}
                className="rounded-lg border border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark p-5 animate-pulse space-y-3"
              >
                <div className="h-4 w-44 rounded bg-subtle dark:bg-subtle-dark" />
                <div className="h-3 w-72 rounded bg-canvas dark:bg-canvas-dark" />
                <div className="h-5 w-24 rounded-full bg-canvas dark:bg-canvas-dark" />
              </div>
            ))}
          </div>
        ) : filteredRepos.length === 0 ? (
          <div className="mt-8 rounded-lg border border-dashed border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark px-6 py-14 text-center">
            <GitBranch className="h-8 w-8 mx-auto text-ink-muted dark:text-ink-dark-muted" />
            <h2 className="mt-3 text-base font-semibold">
              {query.trim() ? 'No matching repositories' : 'No resume repositories yet'}
            </h2>
            <p className="mt-1 text-sm text-ink-muted dark:text-ink-dark-muted max-w-sm mx-auto">
              {query.trim()
                ? 'Try clearing your search filter.'
                : 'Create your first repo with the preloaded B.Tech CSE Markdown template and start branching by role.'}
            </p>
            {!query.trim() && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-5 inline-flex items-center gap-1.5 rounded-md bg-ink text-white dark:bg-ink-dark dark:text-canvas-dark px-4 py-2 text-sm font-medium hover:opacity-90 transition-opacity"
              >
                <Plus className="h-4 w-4" />
                Create your first resume repo
              </button>
            )}
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredRepos.map((repo) => {
              const branches = repo.branches || [];
              const visibleBranches = branches.slice(0, 4);
              const extraCount = branches.length - visibleBranches.length;
              const latest = repo.latestCommit;

              return (
                <article
                  key={repo._id}
                  className="rounded-lg border border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark p-5 flex flex-col justify-between gap-4 hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <Link
                        to={`/repo/${repo._id}`}
                        className="text-base font-semibold tracking-tight text-ink dark:text-ink-dark hover:text-branch-text dark:hover:text-branch-dark-text transition-colors break-words"
                      >
                        {repo.title}
                      </Link>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(repo)}
                        aria-label={`Delete ${repo.title}`}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-muted dark:text-ink-dark-muted hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {repo.description && (
                      <p className="mt-1 text-xs text-ink-muted dark:text-ink-dark-muted line-clamp-2">
                        {repo.description}
                      </p>
                    )}

                    <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                      {visibleBranches.map((branch) => (
                        <span
                          key={branch._id}
                          className="inline-flex items-center gap-1 rounded-full border border-branch-border dark:border-branch-dark-border bg-branch-bg dark:bg-branch-dark-bg px-2 py-0.5 font-mono text-[11px] font-medium text-branch-text dark:text-branch-dark-text"
                        >
                          <GitBranch className="h-2.5 w-2.5" />
                          {branch.name}
                        </span>
                      ))}
                      {extraCount > 0 && (
                        <span className="text-[11px] font-mono text-ink-muted dark:text-ink-dark-muted">
                          +{extraCount} more
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-subtle dark:border-subtle-dark flex items-center justify-between gap-3">
                    {latest ? (
                      <div className="min-w-0 flex items-center gap-1.5 text-xs text-ink-muted dark:text-ink-dark-muted">
                        <GitCommitHorizontal className="h-3.5 w-3.5 shrink-0" />
                        <span className="font-mono text-[11px] shrink-0">{latest.shortHash}</span>
                        <span className="truncate">{latest.message}</span>
                        <span className="shrink-0">· {formatRelativeTime(latest.createdAt)}</span>
                      </div>
                    ) : (
                      <span className="text-xs text-ink-muted dark:text-ink-dark-muted">No commits</span>
                    )}

                    <Link
                      to={`/repo/${repo._id}`}
                      className="shrink-0 rounded-md border border-subtle dark:border-subtle-dark px-2.5 py-1 text-xs font-medium text-ink dark:text-ink-dark hover:bg-canvas dark:hover:bg-canvas-dark transition-colors"
                    >
                      Open
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 dark:bg-black/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-repo-title"
        >
          <div className="w-full max-w-xl rounded-xl border border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-subtle dark:border-subtle-dark">
              <h2 id="create-repo-title" className="text-base font-semibold">
                New Resume Repository
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-muted dark:text-ink-dark-muted hover:bg-canvas dark:hover:bg-canvas-dark"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-5 space-y-4">
              {createError && (
                <div
                  role="alert"
                  className="rounded-md border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300"
                >
                  {createError}
                </div>
              )}

              <div>
                <label htmlFor="repo-title" className="block text-xs font-medium text-ink-muted dark:text-ink-dark-muted mb-1.5">
                  Repository title
                </label>
                <input
                  id="repo-title"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Placements 2026 — Master Resume"
                  className="w-full rounded-md border border-subtle dark:border-subtle-dark bg-surface dark:bg-canvas-dark px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
                />
              </div>

              <div>
                <label htmlFor="repo-desc" className="block text-xs font-medium text-ink-muted dark:text-ink-dark-muted mb-1.5">
                  Description <span className="font-normal">(optional)</span>
                </label>
                <input
                  id="repo-desc"
                  type="text"
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Core B.Tech CSE resume branched for SDE & Analyst roles"
                  className="w-full rounded-md border border-subtle dark:border-subtle-dark bg-surface dark:bg-canvas-dark px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
                />
              </div>

              <div className="rounded-md border border-subtle dark:border-subtle-dark bg-canvas dark:bg-canvas-dark p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs">
                    <span className="font-medium text-ink dark:text-ink-dark">Starter template preloaded</span>
                    <span className="ml-1.5 text-ink-muted dark:text-ink-dark-muted">
                      (B.Tech CSE Markdown on <code className="font-mono">main</code>)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowTemplate((prev) => !prev)}
                    className="text-xs font-medium text-branch-text dark:text-branch-dark-text hover:underline"
                  >
                    {showTemplate ? 'Hide' : 'Preview / Edit'}
                  </button>
                </div>

                {showTemplate && (
                  <textarea
                    value={initialContent}
                    onChange={(e) => setInitialContent(e.target.value)}
                    rows={10}
                    className="mt-3 w-full rounded-md border border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark p-2.5 font-mono text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-md border border-subtle dark:border-subtle-dark px-3.5 py-2 text-sm font-medium hover:bg-canvas dark:hover:bg-canvas-dark transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-md bg-ink text-white dark:bg-ink-dark dark:text-canvas-dark px-4 py-2 text-sm font-medium hover:opacity-90 disabled:opacity-60 transition-opacity"
                >
                  {creating ? 'Creating...' : 'Create repository'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 dark:bg-black/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-repo-title"
        >
          <div className="w-full max-w-md rounded-xl border border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark shadow-xl p-5 space-y-4">
            <div>
              <h2 id="delete-repo-title" className="text-base font-semibold">
                Delete repository?
              </h2>
              <p className="mt-1.5 text-sm text-ink-muted dark:text-ink-dark-muted">
                This will permanently remove <span className="font-medium text-ink dark:text-ink-dark">{deleteTarget.title}</span> along with all its branches, commits, comments, and share links.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-md border border-subtle dark:border-subtle-dark px-3.5 py-1.5 text-sm font-medium hover:bg-canvas dark:hover:bg-canvas-dark"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="rounded-md bg-rose-600 text-white px-3.5 py-1.5 text-sm font-medium hover:bg-rose-700 disabled:opacity-60 transition-colors"
              >
                {deleting ? 'Deleting...' : 'Delete repository'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
