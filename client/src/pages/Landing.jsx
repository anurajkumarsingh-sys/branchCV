import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  FileText,
  GitBranch,
  GitCompare,
  MessageSquare,
  Moon,
  RotateCcw,
  Sun,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

const PREVIEW_BRANCHES = {
  'sde-backend': {
    label: 'sde-backend',
    commitHash: 'a4f91c2',
    commitMsg: 'quantify LogLens latency drop',
    stats: { add: 2, del: 2 },
    rows: [
      {
        oldNum: 14,
        newNum: 14,
        oldTokens: [
          { type: 'equal', text: '- ' },
          { type: 'del', text: 'Improved API performance' },
          { type: 'equal', text: ' using database indexing' },
        ],
        newTokens: [
          { type: 'equal', text: '- ' },
          { type: 'add', text: 'Cut p95 API latency 480ms → 95ms' },
          { type: 'equal', text: ' using B-Tree indexing' },
        ],
      },
      {
        oldNum: 18,
        newNum: 18,
        oldTokens: [
          { type: 'equal', text: 'Skills: Java, Node.js, ' },
          { type: 'del', text: 'HTML, CSS' },
          { type: 'equal', text: ', SQL' },
        ],
        newTokens: [
          { type: 'equal', text: 'Skills: Java, Node.js, ' },
          { type: 'add', text: 'Redis, Docker' },
          { type: 'equal', text: ', SQL' },
        ],
      },
    ],
    comment: {
      line: 14,
      anchor: '- Improved API performance using database indexing',
      author: 'Aman Verma (SDE-2, Senior)',
      time: '2h ago',
      body: 'Quantify API latency drop instead of saying "improved performance". Reviewers scan for concrete numbers.',
    },
  },
  'analyst-role': {
    label: 'analyst-role',
    commitHash: 'c82e7b1',
    commitMsg: 'tailor projects for data analyst role',
    stats: { add: 2, del: 2 },
    rows: [
      {
        oldNum: 14,
        newNum: 14,
        oldTokens: [
          { type: 'equal', text: '- Built ' },
          { type: 'del', text: 'REST endpoints for merchant reports' },
        ],
        newTokens: [
          { type: 'equal', text: '- Built ' },
          { type: 'add', text: 'SQL + Python cohort dashboards cutting reporting time 35%' },
        ],
      },
      {
        oldNum: 18,
        newNum: 18,
        oldTokens: [
          { type: 'equal', text: 'Skills: ' },
          { type: 'del', text: 'C++, Express, React' },
          { type: 'equal', text: ', SQL' },
        ],
        newTokens: [
          { type: 'equal', text: 'Skills: ' },
          { type: 'add', text: 'Python, Pandas, Power BI' },
          { type: 'equal', text: ', SQL' },
        ],
      },
    ],
    comment: {
      line: 18,
      anchor: 'Skills: C++, Express, React, SQL',
      author: 'Neha Nair (Data Analyst, 2024)',
      time: '5h ago',
      body: 'Keep Excel/SQL/Power BI ahead of web frameworks on this branch so ATS keyword matching stays tight.',
    },
  },
};

const FEATURES = [
  {
    icon: GitBranch,
    title: 'DAG Branching',
    description: 'Fork main into sde-backend or analyst-role in O(1) without duplicating resume files.',
  },
  {
    icon: GitCompare,
    title: 'Myers Line & Word Diff',
    description: 'Compare any two branches or commits side-by-side with exact inline word highlights.',
  },
  {
    icon: MessageSquare,
    title: 'Anchored Peer Review',
    description: 'Share expiring view or reviewer links. Inline comments stay anchored as lines shift.',
  },
  {
    icon: FileText,
    title: 'ATS PDF Export',
    description: 'Single-column print stylesheet exports crisp, 100% selectable text PDFs from the browser.',
  },
];

function renderTokens(tokens, mode) {
  return tokens.map((tok, idx) => {
    if (tok.type === 'del' && mode === 'old') {
      return (
        <span key={idx} className="diff-del-word px-0.5">
          {tok.text}
        </span>
      );
    }
    if (tok.type === 'add' && mode === 'new') {
      return (
        <span key={idx} className="diff-add-word px-0.5">
          {tok.text}
        </span>
      );
    }
    return <span key={idx}>{tok.text}</span>;
  });
}

export default function Landing() {
  const { isAuthenticated } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [selectedBranch, setSelectedBranch] = useState('sde-backend');
  const [resolvedMap, setResolvedMap] = useState({
    'sde-backend': false,
    'analyst-role': false,
  });

  const active = PREVIEW_BRANCHES[selectedBranch];
  const isResolved = resolvedMap[selectedBranch];

  const toggleResolve = () => {
    setResolvedMap((prev) => ({
      ...prev,
      [selectedBranch]: !prev[selectedBranch],
    }));
  };

  return (
    <div className="min-h-screen bg-surface dark:bg-canvas-dark text-ink dark:text-ink-dark flex flex-col">
      <header className="sticky top-0 z-20 border-b border-subtle dark:border-subtle-dark bg-surface/95 dark:bg-canvas-dark/95 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2 font-semibold text-sm tracking-tight">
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
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-subtle dark:border-subtle-dark text-ink-muted dark:text-ink-dark-muted hover:bg-canvas dark:hover:bg-surface-dark transition-colors"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {isAuthenticated ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-md bg-ink text-white dark:bg-ink-dark dark:text-canvas-dark px-3.5 py-1.5 text-sm font-medium hover:opacity-90 transition-opacity"
              >
                Dashboard
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-md px-3 py-1.5 text-sm font-medium text-ink-muted dark:text-ink-dark-muted hover:text-ink dark:hover:text-ink-dark transition-colors"
                >
                  Log in
                </Link>
                <Link
                  to="/login"
                  state={{ mode: 'register' }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-ink text-white dark:bg-ink-dark dark:text-canvas-dark px-3.5 py-1.5 text-sm font-medium hover:opacity-90 transition-opacity"
                >
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col justify-center">
        <section className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-5 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-subtle dark:border-subtle-dark bg-canvas dark:bg-surface-dark px-3 py-1 text-xs font-mono text-ink-muted dark:text-ink-dark-muted">
              <GitBranch className="h-3 w-3 text-branch-text dark:text-branch-dark-text" />
              git-style resume workspace
            </div>

            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-[1.15] text-ink dark:text-ink-dark">
              Stop naming files Resume_Final_v3.pdf. Version control your resume like code.
            </h1>

            <p className="text-sm sm:text-base text-ink-muted dark:text-ink-dark-muted leading-relaxed">
              Maintain one clean <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-canvas dark:bg-surface-dark border border-subtle dark:border-subtle-dark">main</code> resume, branch for every target role, inspect exact diffs, and send seniors expiring links for line-by-line feedback.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to={isAuthenticated ? '/dashboard' : '/login'}
                state={isAuthenticated ? undefined : { mode: 'register' }}
                className="inline-flex items-center gap-2 rounded-md bg-ink text-white dark:bg-ink-dark dark:text-canvas-dark px-4 py-2.5 text-sm font-medium hover:opacity-90 transition-opacity"
              >
                {isAuthenticated ? 'Open dashboard' : 'Create resume repo'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              {!isAuthenticated && (
                <Link
                  to="/login"
                  className="inline-flex items-center rounded-md border border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark px-4 py-2.5 text-sm font-medium text-ink dark:text-ink-dark hover:bg-canvas dark:hover:bg-subtle-dark/40 transition-colors"
                >
                  Log in
                </Link>
              )}
            </div>

            <div className="pt-2 flex flex-wrap gap-x-5 gap-y-2 text-xs text-ink-muted dark:text-ink-dark-muted">
              <span>Hybrid snapshot + delta history</span>
              <span>3-way sync from main</span>
              <span>1-click ATS PDF export</span>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-xl border border-subtle dark:border-subtle-dark bg-canvas dark:bg-surface-dark overflow-hidden shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-subtle dark:border-subtle-dark bg-surface dark:bg-canvas-dark">
                <div className="flex items-center gap-2 text-xs font-mono">
                  <span className="text-ink-muted dark:text-ink-dark-muted">main</span>
                  <span className="text-ink-muted dark:text-ink-dark-muted">→</span>
                  <div className="inline-flex items-center rounded-md border border-subtle dark:border-subtle-dark p-0.5 bg-canvas dark:bg-surface-dark">
                    {Object.keys(PREVIEW_BRANCHES).map((branchKey) => {
                      const activeTab = selectedBranch === branchKey;
                      return (
                        <button
                          key={branchKey}
                          type="button"
                          onClick={() => setSelectedBranch(branchKey)}
                          className={`px-2 py-0.5 rounded text-xs font-mono transition-colors ${
                            activeTab
                              ? 'bg-branch-bg dark:bg-branch-dark-bg text-branch-text dark:text-branch-dark-text font-medium'
                              : 'text-ink-muted dark:text-ink-dark-muted hover:text-ink dark:hover:text-ink-dark'
                          }`}
                        >
                          {branchKey}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-2.5 text-xs font-mono">
                  <span className="text-ink-muted dark:text-ink-dark-muted">{active.commitHash}</span>
                  <span className="text-emerald-700 dark:text-emerald-400">+{active.stats.add}</span>
                  <span className="text-rose-700 dark:text-rose-400">-{active.stats.del}</span>
                </div>
              </div>

              <div className="px-4 py-2 border-b border-subtle dark:border-subtle-dark bg-canvas dark:bg-surface-dark text-[11px] font-mono text-ink-muted dark:text-ink-dark-muted flex items-center justify-between gap-2">
                <span>commit: {active.commitMsg}</span>
                <span className="hidden sm:inline">interactive preview</span>
              </div>

              <div className="divide-y divide-subtle dark:divide-subtle-dark bg-surface dark:bg-canvas-dark">
                {active.rows.map((row) => (
                  <div key={row.oldNum} className="grid grid-cols-1 sm:grid-cols-2 font-mono text-xs leading-5">
                    <div className="diff-del-row flex gap-2 px-3 py-2 sm:border-r border-subtle dark:border-subtle-dark text-rose-900 dark:text-rose-200">
                      <span className="w-5 shrink-0 text-right select-none opacity-60">{row.oldNum}</span>
                      <span className="select-none opacity-70">-</span>
                      <span className="break-words">{renderTokens(row.oldTokens, 'old')}</span>
                    </div>
                    <div className="diff-add-row flex gap-2 px-3 py-2 text-emerald-900 dark:text-emerald-200">
                      <span className="w-5 shrink-0 text-right select-none opacity-60">{row.newNum}</span>
                      <span className="select-none opacity-70">+</span>
                      <span className="break-words">{renderTokens(row.newTokens, 'new')}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-4 bg-canvas dark:bg-surface-dark border-t border-subtle dark:border-subtle-dark">
                <div
                  className={`rounded-lg border p-3.5 transition-colors ${
                    isResolved
                      ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/5'
                      : 'border-subtle dark:border-subtle-dark bg-surface dark:bg-canvas-dark'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="inline-flex items-center rounded border border-branch-border dark:border-branch-dark-border bg-branch-bg dark:bg-branch-dark-bg px-1.5 py-0.5 font-mono text-[11px] font-medium text-branch-text dark:text-branch-dark-text">
                        L{active.comment.line}
                      </span>
                      <span className="font-medium text-ink dark:text-ink-dark">{active.comment.author}</span>
                      <span className="text-ink-muted dark:text-ink-dark-muted">{active.comment.time}</span>
                    </div>

                    <button
                      type="button"
                      onClick={toggleResolve}
                      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                        isResolved
                          ? 'border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/60 dark:hover:bg-emerald-500/10'
                          : 'border-subtle dark:border-subtle-dark text-ink dark:text-slate-100 hover:bg-canvas dark:hover:bg-surface-dark'
                      }`}
                    >
                      {isResolved ? (
                        <>
                          <RotateCcw className="h-3 w-3" />
                          Resolved · Reopen
                        </>
                      ) : (
                        <>
                          <Check className="h-3 w-3" />
                          Resolve
                        </>
                      )}
                    </button>
                  </div>

                  <p className="mt-2 font-mono text-[11px] text-ink-muted dark:text-ink-dark-muted bg-canvas dark:bg-surface-dark border border-subtle dark:border-subtle-dark rounded px-2 py-1 truncate">
                    {active.comment.anchor}
                  </p>

                  <p
                    className={`mt-2 text-xs leading-relaxed ${
                      isResolved
                        ? 'text-ink-muted dark:text-ink-dark-muted line-through'
                        : 'text-ink dark:text-ink-dark'
                    }`}
                  >
                    {active.comment.body}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="border-t border-subtle dark:border-subtle-dark bg-canvas dark:bg-surface-dark/50">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {FEATURES.map(({ icon: Icon, title, description }) => (
              <div
                key={title}
                className="rounded-lg border border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark p-4"
              >
                <Icon className="h-4 w-4 text-branch-text dark:text-branch-dark-text" />
                <h2 className="mt-2.5 text-sm font-semibold text-ink dark:text-ink-dark">{title}</h2>
                <p className="mt-1 text-xs text-ink-muted dark:text-ink-dark-muted leading-relaxed">
                  {description}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-subtle dark:border-subtle-dark bg-surface dark:bg-canvas-dark">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted dark:text-ink-dark-muted">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink dark:text-ink-dark">
            <GitBranch className="h-3.5 w-3.5" />
            BranchCV
          </span>
          <span>MERN stack · Custom Myers diff · Snapshot + delta storage</span>
        </div>
      </footer>
    </div>
  );
}
