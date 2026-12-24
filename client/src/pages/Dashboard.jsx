import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  FolderGit2,
  GitBranch,
  GitCommitHorizontal,
  Home,
  LogOut,
  Moon,
  Plus,
  Search,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { extractMarkdownFromPdfFile } from '../utils/pdfImporter';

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
  const [importingPdf, setImportingPdf] = useState(false);
  const [importNotice, setImportNotice] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const pdfInputRef = useRef(null);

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
    setImportNotice('');
    setCreateError('');
    setCreateOpen(true);
  };

  const handleImportPdf = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCreateError('');
    setImportNotice('');
    setImportingPdf(true);
    try {
      const { markdown, pageCount, suggestedTemplate } = await extractMarkdownFromPdfFile(file);
      setInitialContent(markdown);
      setShowTemplate(true);
      if (suggestedTemplate) {
        try {
          localStorage.setItem('branchcv-resume-template', suggestedTemplate);
          window.dispatchEvent(new Event('branchcv-template-change'));
        } catch {
          // Ignore storage failures.
        }
      }
      if (!title.trim()) {
        const base = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
        if (base.length >= 2) setTitle(base.slice(0, 120));
      }
      setImportNotice(
        `Imported ${file.name} (${pageCount} ${pageCount === 1 ? 'page' : 'pages'}${
          suggestedTemplate === 'latex' ? ', LaTeX style' : ''
        }). Review Markdown below before creating.`
      );
    } catch (err) {
      setCreateError(err.message || 'Could not parse this PDF file.');
    } finally {
      setImportingPdf(false);
    }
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
    <div className="min-h-screen bg-surface dark:bg-black text-ink dark:text-zinc-100 flex">
      <aside className="hidden md:flex flex-col w-60 shrink-0 border-r border-zinc-200 dark:border-white/[0.08] bg-zinc-50/70 dark:bg-[#050507] sticky top-0 h-screen">
        <div className="px-4 h-16 flex items-center gap-2.5 border-b border-zinc-200/80 dark:border-white/[0.06]">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-zinc-950 text-white dark:bg-white dark:text-black shrink-0 text-[10px] font-bold">
            {initials}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate text-zinc-950 dark:text-white">
              {user?.name}
            </p>
            <p className="text-[11px] text-zinc-500 truncate">{user?.email}</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 text-sm">
          <Link
            to="/dashboard"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 font-medium bg-zinc-200/60 dark:bg-white/[0.07] text-zinc-950 dark:text-white"
          >
            <FolderGit2 className="h-4 w-4 text-zinc-700 dark:text-zinc-200" />
            Repositories
          </Link>
          <Link
            to="/"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/40 dark:hover:bg-white/[0.04] hover:text-zinc-950 dark:hover:text-white transition-colors"
          >
            <Home className="h-4 w-4" />
            Landing page
          </Link>
        </nav>

        <div className="p-3 border-t border-zinc-200/80 dark:border-white/[0.06] space-y-1 text-xs">
          <button
            type="button"
            onClick={toggleTheme}
            className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/40 dark:hover:bg-white/[0.04] hover:text-zinc-950 dark:hover:text-white transition-colors"
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            {isDark ? 'Light mode' : 'Dark mode'}
          </button>
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-zinc-600 dark:text-zinc-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 hover:text-rose-700 dark:hover:text-rose-300 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col relative">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-56 opacity-0 dark:opacity-70 obsidian-glow"
        />

        <header className="md:hidden sticky top-0 z-20 border-b border-zinc-200 dark:border-white/[0.08] bg-white/90 dark:bg-black/85 backdrop-blur px-4 h-14 flex items-center justify-between gap-2">
          <Link to="/" className="inline-flex items-center gap-2 font-semibold text-sm">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-black">
              <GitBranch className="h-3.5 w-3.5" />
            </span>
            BranchCV
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 dark:border-white/[0.12] text-zinc-600 dark:text-zinc-200"
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={logout}
              aria-label="Sign out"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 dark:border-white/[0.12] text-zinc-600 dark:text-zinc-200"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        <main className="relative z-10 flex-1 max-w-5xl w-full mx-auto px-4 sm:px-8 py-7 sm:py-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 sm:gap-5 pb-6 sm:pb-7 border-b border-zinc-200/80 dark:border-white/[0.08]">
            <div>
              <div className="flex items-center gap-2.5 sm:gap-3">
                <h1 className="font-display text-[1.75rem] sm:text-3xl font-normal tracking-[-0.02em] text-zinc-950 dark:text-white">
                  Resume Repositories
                </h1>
                <span className="inline-flex items-center rounded-full border border-zinc-200 dark:border-white/[0.12] bg-zinc-50 dark:bg-white/[0.04] px-2.5 py-0.5 text-xs font-mono text-zinc-600 dark:text-zinc-400">
                  {repos.length}
                </span>
              </div>
              <p className="mt-1.5 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                Keep one clean master resume, branch per role, and review every revision.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto">
              {repos.length > 0 && (
                <div className="relative w-full sm:w-56">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Find repo or branch..."
                    className="w-full rounded-full border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-[#0B0B0D] pl-8 pr-3.5 py-2 sm:py-1.5 text-sm sm:text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-zinc-400 dark:focus:border-white/35"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex w-full sm:w-auto justify-center shrink-0 items-center gap-1.5 rounded-full bg-zinc-950 text-white dark:bg-white dark:text-black px-4 py-2 sm:py-1.5 text-xs font-medium hover:opacity-90 transition-opacity"
              >
                <Plus className="h-3.5 w-3.5" />
                New Resume Repo
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-6 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          {loading ? (
            <div className="mt-7 grid grid-cols-1 lg:grid-cols-2 gap-4">
              {[1, 2].map((key) => (
                <div
                  key={key}
                  className="rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-[#0A0A0D] p-5 animate-pulse space-y-3"
                >
                  <div className="h-4 w-44 rounded bg-zinc-200 dark:bg-white/[0.08]" />
                  <div className="h-3 w-72 rounded bg-zinc-200/70 dark:bg-white/[0.05]" />
                  <div className="h-5 w-28 rounded-full bg-zinc-200/70 dark:bg-white/[0.05]" />
                </div>
              ))}
            </div>
          ) : filteredRepos.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-dashed border-zinc-300 dark:border-white/[0.14] bg-zinc-50/50 dark:bg-[#08080A] px-6 py-16 text-center">
              <span className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-white/[0.04] text-zinc-700 dark:text-zinc-300">
                <GitBranch className="h-5 w-5" />
              </span>
              <h2 className="mt-4 font-display text-xl text-zinc-950 dark:text-white">
                {query.trim() ? 'No matching repositories' : 'No resume repositories yet'}
              </h2>
              <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto leading-relaxed">
                {query.trim()
                  ? 'Try clearing your search filter.'
                  : 'Create your first repository with the preloaded B.Tech CSE Markdown template and start branching by role.'}
              </p>
              {!query.trim() && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="mt-6 inline-flex items-center gap-1.5 rounded-full bg-zinc-950 text-white dark:bg-white dark:text-black px-5 py-2 text-xs font-medium hover:opacity-90 transition-opacity"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create your first resume repo
                </button>
              )}
            </div>
          ) : (
            <div className="mt-7 grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredRepos.map((repo) => {
                const branches = repo.branches || [];
                const visibleBranches = branches.slice(0, 4);
                const extraCount = branches.length - visibleBranches.length;
                const latest = repo.latestCommit;

                return (
                  <article
                    key={repo._id}
                    className="group relative rounded-xl border border-zinc-200 dark:border-white/[0.09] bg-white dark:bg-[#0A0A0D] p-5 flex flex-col justify-between gap-4 hover:border-zinc-300 dark:hover:border-white/[0.22] transition-colors overflow-hidden"
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-px hidden dark:block specular-top opacity-0 group-hover:opacity-100 transition-opacity"
                    />

                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <Link
                          to={`/repo/${repo._id}`}
                          className="text-base font-semibold tracking-tight text-zinc-950 dark:text-white hover:opacity-80 transition-opacity break-words"
                        >
                          {repo.title}
                        </Link>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(repo)}
                          aria-label={`Delete ${repo.title}`}
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {repo.description && (
                        <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                          {repo.description}
                        </p>
                      )}

                      <div className="mt-4 flex flex-wrap items-center gap-1.5">
                        {visibleBranches.map((branch) => (
                          <span
                            key={branch._id}
                            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-white/[0.12] bg-zinc-50 dark:bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px] font-medium text-zinc-700 dark:text-zinc-200"
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                branch.name === (repo.defaultBranchName || 'main')
                                  ? 'bg-emerald-500'
                                  : 'bg-zinc-400 dark:bg-zinc-500'
                              }`}
                            />
                            {branch.name}
                          </span>
                        ))}
                        {extraCount > 0 && (
                          <span className="text-[11px] font-mono text-zinc-500">
                            +{extraCount} more
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-3.5 border-t border-zinc-100 dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-2.5">
                      {latest ? (
                        <div className="min-w-0 flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                          <GitCommitHorizontal className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                          <span className="font-mono text-[11px] text-zinc-700 dark:text-zinc-300 shrink-0">
                            {latest.shortHash}
                          </span>
                          <span className="truncate">{latest.message}</span>
                          <span className="shrink-0 text-zinc-400">· {formatRelativeTime(latest.createdAt)}</span>
                        </div>
                      ) : (
                        <span className="text-xs text-zinc-500">No commits</span>
                      )}

                      <Link
                        to={`/repo/${repo._id}`}
                        className="shrink-0 inline-flex items-center gap-1 rounded-full border border-zinc-200 dark:border-white/[0.14] bg-zinc-50 dark:bg-white/[0.04] px-3 py-1 text-xs font-medium text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.1] transition-colors"
                      >
                        Open
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-repo-title"
        >
          <div className="w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-2xl border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-[#0B0B0E] shadow-2xl scrollbar-thin">
            <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-white/[0.08]">
              <h2 id="create-repo-title" className="font-display text-xl text-zinc-950 dark:text-white">
                New Resume Repository
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-5 space-y-4">
              {createError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
                >
                  {createError}
                </div>
              )}

              <div>
                <label htmlFor="repo-title" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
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
                  className="w-full rounded-lg border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-black px-3.5 py-2 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-zinc-500 dark:focus:border-white/40"
                />
              </div>

              <div>
                <label htmlFor="repo-desc" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                  Description <span className="font-normal text-zinc-400">(optional)</span>
                </label>
                <input
                  id="repo-desc"
                  type="text"
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Core B.Tech CSE resume branched for SDE & Analyst roles"
                  className="w-full rounded-lg border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-black px-3.5 py-2 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-zinc-500 dark:focus:border-white/40"
                />
              </div>

              <div className="rounded-lg border border-zinc-200 dark:border-white/[0.1] bg-zinc-50 dark:bg-black/70 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs">
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">
                      {importNotice ? 'PDF imported to Markdown' : 'Starter template preloaded'}
                    </span>
                    <span className="ml-1.5 text-zinc-500">
                      (on <code className="font-mono">main</code>)
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <input
                      ref={pdfInputRef}
                      type="file"
                      accept="application/pdf,.pdf"
                      onChange={handleImportPdf}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={importingPdf}
                      onClick={() => pdfInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-full border border-zinc-300 dark:border-white/[0.18] bg-white dark:bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.1] disabled:opacity-60 transition-colors"
                    >
                      <Upload className="h-3 w-3" />
                      {importingPdf ? 'Importing...' : 'Import PDF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowTemplate((prev) => !prev)}
                      className="text-xs font-medium text-zinc-900 dark:text-white underline underline-offset-2"
                    >
                      {showTemplate ? 'Hide' : 'Preview / Edit'}
                    </button>
                  </div>
                </div>

                {importNotice && (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                    {importNotice}
                  </p>
                )}

                {showTemplate && (
                  <textarea
                    value={initialContent}
                    onChange={(e) => setInitialContent(e.target.value)}
                    rows={10}
                    className="w-full rounded-md border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-[#0B0B0E] p-2.5 font-mono text-xs leading-relaxed text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-500 dark:focus:border-white/40 scrollbar-thin"
                  />
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-full border border-zinc-200 dark:border-white/[0.14] px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-full bg-zinc-950 text-white dark:bg-white dark:text-black px-5 py-2 text-xs font-medium hover:opacity-90 disabled:opacity-60 transition-opacity"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-repo-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-[#0B0B0E] shadow-2xl p-6 space-y-4">
            <div>
              <h2 id="delete-repo-title" className="font-display text-xl text-zinc-950 dark:text-white">
                Delete repository?
              </h2>
              <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                This permanently removes <span className="font-medium text-zinc-900 dark:text-white">{deleteTarget.title}</span> along with all branches, commits, comments, and share links.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-full border border-zinc-200 dark:border-white/[0.14] px-4 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={deleting}
                onClick={handleDelete}
                className="rounded-full bg-rose-600 text-white px-4 py-1.5 text-xs font-medium hover:bg-rose-700 disabled:opacity-60 transition-colors"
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
