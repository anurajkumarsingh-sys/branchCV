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
      body: 'Keep SQL, Python, and Power BI ahead of web frameworks on this branch so ATS keyword matching stays tight.',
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
    description: 'Share expiring view or reviewer links. Inline comments auto-remap as lines shift.',
  },
  {
    icon: FileText,
    title: 'ATS PDF Export',
    description: 'Single-column print stylesheet exports crisp, 100% selectable-text PDFs in one click.',
  },
];

const WORKFLOW = [
  {
    step: '01',
    title: 'Branch per role',
    detail: 'Keep one clean main resume. Fork tailored copies for backend, full-stack, or analyst drives.',
  },
  {
    step: '02',
    title: 'Review by line number',
    detail: 'Send a WhatsApp link to seniors. No signup needed — comments and suggestions stay anchored.',
  },
  {
    step: '03',
    title: 'Sync & export PDF',
    detail: 'Update CGPA once on main, 3-way sync across branches, verify diffs, and export clean ATS PDF.',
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
    <div className="min-h-screen bg-surface dark:bg-black text-ink dark:text-zinc-100 flex flex-col relative overflow-x-clip">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-0 opacity-0 dark:opacity-100 obsidian-glow"
      />

      <header className="sticky top-0 z-20 border-b border-zinc-200/80 dark:border-white/[0.08] bg-white/80 dark:bg-black/75 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <Link to="/" className="inline-flex items-center gap-2 font-semibold text-sm tracking-tight shrink-0">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-black">
              <GitBranch className="h-3.5 w-3.5" />
            </span>
            <span>BranchCV</span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm text-zinc-600 dark:text-zinc-400">
            <a href="#features" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
              Features
            </a>
            <a href="#workflow" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
              Workflow
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 dark:border-white/[0.12] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors"
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>

            {isAuthenticated ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 text-white dark:bg-white dark:text-black px-3.5 sm:px-4 py-1.5 text-xs sm:text-sm font-medium hover:opacity-90 transition-opacity"
              >
                Dashboard
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-2 sm:px-3 py-1.5 text-xs sm:text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap"
                >
                  Log in
                </Link>
                <Link
                  to="/login"
                  state={{ mode: 'register' }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 text-white dark:bg-white dark:text-black px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-medium hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex flex-col">
        <section className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-9 pb-12 sm:pt-12 sm:pb-16 lg:pt-20 lg:pb-20 grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-5 space-y-5 sm:space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 dark:border-white/[0.12] bg-zinc-50 dark:bg-white/[0.03] px-3 py-1 text-[11px] font-mono text-zinc-600 dark:text-zinc-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              git-style resume workspace
            </div>

            <h1 className="font-display text-[2rem] sm:text-[2.7rem] lg:text-[3.05rem] font-normal tracking-[-0.025em] leading-[1.1] text-zinc-950 dark:text-white break-words">
              Stop naming files Resume_Final_v3.pdf. Version control your resume like code.
            </h1>

            <p className="text-[15px] text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-md">
              Maintain one clean{' '}
              <code className="font-mono text-xs px-1.5 py-0.5 rounded border border-zinc-200 dark:border-white/[0.12] bg-zinc-50 dark:bg-white/[0.04] text-zinc-800 dark:text-zinc-200">
                main
              </code>{' '}
              resume, branch for every target role, inspect exact diffs, and send seniors expiring links for line-by-line feedback.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to={isAuthenticated ? '/dashboard' : '/login'}
                state={isAuthenticated ? undefined : { mode: 'register' }}
                className="inline-flex items-center gap-2 rounded-full bg-zinc-950 text-white dark:bg-white dark:text-black px-5 py-2.5 text-sm font-medium hover:opacity-90 transition-opacity"
              >
                {isAuthenticated ? 'Open dashboard' : 'Create resume repo'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              {!isAuthenticated && (
                <Link
                  to="/login"
                  className="inline-flex items-center rounded-full border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-white/[0.03] px-5 py-2.5 text-sm font-medium text-zinc-900 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-white/[0.07] transition-colors"
                >
                  Log in
                </Link>
              )}
            </div>

            <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] sm:text-[11.5px] text-zinc-500">
              <span className="whitespace-nowrap">Snapshot + delta storage</span>
              <span className="whitespace-nowrap">· 3-way sync from main</span>
              <span className="whitespace-nowrap">· ATS PDF export</span>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="relative rounded-2xl border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-[#0A0A0D] overflow-hidden shadow-[0_24px_80px_-20px_rgba(0,0,0,0.12)] dark:shadow-[0_32px_90px_-20px_rgba(0,0,0,0.9)]">
              <div
                aria-hidden="true"
                className="pointer-events-none h-px w-full light-specular-top dark:specular-top"
              />

              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-3 sm:px-4 border-b border-zinc-200 dark:border-white/[0.08] bg-zinc-50/80 dark:bg-[#0D0D11]">
                <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
                  <span className="hidden sm:inline pr-2 font-mono text-xs text-zinc-400 dark:text-zinc-500 select-none">
                    main →
                  </span>
                  {Object.keys(PREVIEW_BRANCHES).map((branchKey) => {
                    const activeTab = selectedBranch === branchKey;
                    return (
                      <button
                        key={branchKey}
                        type="button"
                        onClick={() => setSelectedBranch(branchKey)}
                        className={`relative px-2 sm:px-2.5 py-2.5 sm:py-3 font-mono text-[11px] sm:text-xs transition-colors whitespace-nowrap ${
                          activeTab
                            ? 'text-zinc-950 dark:text-white font-medium'
                            : 'text-zinc-500 dark:text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
                        }`}
                      >
                        {branchKey}
                        {activeTab && (
                          <span className="absolute inset-x-1 bottom-0 h-[1.5px] bg-zinc-950 dark:bg-white rounded-full" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 text-[11px] sm:text-xs font-mono py-1.5 sm:py-2 shrink-0">
                  <span className="text-zinc-400 dark:text-zinc-500">{active.commitHash}</span>
                  <span className="text-emerald-700 dark:text-emerald-400">+{active.stats.add}</span>
                  <span className="text-rose-700 dark:text-rose-400">-{active.stats.del}</span>
                </div>
              </div>

              <div className="px-4 py-2 border-b border-zinc-100 dark:border-white/[0.06] bg-white dark:bg-[#09090B] text-[11px] font-mono text-zinc-500 flex items-center justify-between gap-2">
                <span>commit: {active.commitMsg}</span>
                <span className="hidden sm:inline text-zinc-400 dark:text-zinc-600">interactive preview</span>
              </div>

              <div className="divide-y divide-zinc-100 dark:divide-white/[0.06] bg-white dark:bg-[#060608]">
                {active.rows.map((row) => (
                  <div key={row.oldNum} className="grid grid-cols-1 sm:grid-cols-2 font-mono text-xs leading-5">
                    <div className="diff-del-row flex gap-2 px-3.5 py-2.5 sm:border-r border-zinc-100 dark:border-white/[0.06] text-rose-950 dark:text-rose-200">
                      <span className="w-5 shrink-0 text-right select-none opacity-45">{row.oldNum}</span>
                      <span className="select-none opacity-65">-</span>
                      <span className="break-words">{renderTokens(row.oldTokens, 'old')}</span>
                    </div>
                    <div className="diff-add-row flex gap-2 px-3.5 py-2.5 text-emerald-950 dark:text-emerald-200">
                      <span className="w-5 shrink-0 text-right select-none opacity-45">{row.newNum}</span>
                      <span className="select-none opacity-65">+</span>
                      <span className="break-words">{renderTokens(row.newTokens, 'new')}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-4 bg-zinc-50/70 dark:bg-[#0A0A0D] border-t border-zinc-200 dark:border-white/[0.08]">
                <div
                  className={`rounded-xl border p-3.5 transition-colors ${
                    isResolved
                      ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/60 dark:bg-emerald-500/[0.06]'
                      : 'border-zinc-200 dark:border-white/[0.1] bg-white dark:bg-[#111114]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="inline-flex items-center rounded-md border border-zinc-200 dark:border-white/[0.14] bg-zinc-100 dark:bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-800 dark:text-zinc-200">
                        L{active.comment.line}
                      </span>
                      <span className="font-medium text-zinc-900 dark:text-zinc-100">{active.comment.author}</span>
                      <span className="text-zinc-400 dark:text-zinc-500">{active.comment.time}</span>
                    </div>

                    <button
                      type="button"
                      onClick={toggleResolve}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        isResolved
                          ? 'border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/60 dark:hover:bg-emerald-500/10'
                          : 'border-zinc-300 dark:border-white/25 bg-white dark:bg-white/10 text-zinc-950 dark:text-white hover:bg-zinc-50 dark:hover:bg-white/15'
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

                  <p className="mt-2.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400 bg-zinc-50 dark:bg-black/60 border border-zinc-200/80 dark:border-white/[0.07] rounded-md px-2.5 py-1.5 truncate">
                    {active.comment.anchor}
                  </p>

                  <p
                    className={`mt-2.5 text-xs leading-relaxed ${
                      isResolved
                        ? 'text-zinc-400 dark:text-zinc-500 line-through'
                        : 'text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {active.comment.body}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          id="features"
          className="border-t border-zinc-200/80 dark:border-white/[0.08] bg-zinc-50/50 dark:bg-[#050507]"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {FEATURES.map(({ icon: Icon, title, description }) => (
              <div
                key={title}
                className="rounded-xl border border-zinc-200/90 dark:border-white/[0.09] bg-white dark:bg-[#0A0A0D] p-5 hover:border-zinc-300 dark:hover:border-white/[0.18] transition-colors"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] text-zinc-800 dark:text-zinc-200">
                  <Icon className="h-4 w-4" />
                </span>
                <h2 className="mt-4 text-sm font-semibold text-zinc-950 dark:text-white">{title}</h2>
                <p className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {description}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section id="workflow" className="border-t border-zinc-200/80 dark:border-white/[0.08]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-3 gap-8">
            {WORKFLOW.map((item) => (
              <div key={item.step} className="space-y-2">
                <span className="font-mono text-xs text-zinc-400 dark:text-zinc-500">{item.step}</span>
                <h3 className="font-display text-xl text-zinc-950 dark:text-white tracking-tight">
                  {item.title}
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-zinc-200/80 dark:border-white/[0.08] bg-white dark:bg-black">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex items-center justify-between gap-2 text-xs text-zinc-500">
          <span className="inline-flex items-center gap-2 font-medium text-zinc-900 dark:text-zinc-200">
            <GitBranch className="h-3.5 w-3.5" />
            BranchCV
          </span>
        </div>
      </footer>
    </div>
  );
}
