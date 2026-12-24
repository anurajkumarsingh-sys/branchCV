import { useState } from 'react';
import { Check, Copy, HelpCircle, X } from 'lucide-react';

const SYNTAX_ROWS = [
  { syntax: '# Full Name', meaning: 'Main resume title (top header)' },
  { syntax: '## Section Name', meaning: 'Section heading with rule' },
  { syntax: '**bold text**', meaning: 'Metrics, company or project titles' },
  { syntax: '*italic text*', meaning: 'Tech stack or subtitle' },
  { syntax: '`code`', meaning: 'Inline monospace (LaTeX style)' },
  { syntax: '[Label](https://...)', meaning: 'Clickable link (kept in PDF)' },
  { syntax: 'Left || Right', meaning: 'Flush-right date, city or links' },
  { syntax: '- bullet /   - sub-bullet', meaning: 'Main bullet and nested bullet' },
];

const SNIPPETS = [
  {
    id: 'project',
    title: 'Project with flush-right links',
    note: 'Use " || " with spaces on both sides so spacing matches adjacent projects.',
    code: [
      '**ProjectName — Short Tagline** || **[Live Demo](https://your-demo.vercel.app)** | **[GitHub](https://github.com/username/repo)**',
      '*Node.js, Express.js, PostgreSQL, Redis, Docker*',
      '- Built a REST API using `Express` and `Redis`, cutting **p95 latency from 420ms to 85ms** across **5,000+ daily requests**.',
      '- Implemented JWT auth with role-based access control and **42 automated tests**.',
    ].join('\n'),
  },
  {
    id: 'certs',
    title: 'Certifications section',
    note: 'Dates and Verify links align neatly to the right edge.',
    code: [
      '## Certifications',
      '**AWS Certified Cloud Practitioner** — Amazon Web Services || Apr 2026 | **[Verify](https://aws.amazon.com/verification)**',
      '**Machine Learning Specialization** — DeepLearning.AI (Coursera) || Nov 2025 | **[Verify](https://coursera.org/verify/ID)**',
    ].join('\n'),
  },
  {
    id: 'experience',
    title: 'Experience or Education entry',
    note: 'Two rows keep organization/location and role/dates aligned cleanly.',
    code: [
      '**Company or College Name** || City / Remote',
      'Role or Degree Title; **CGPA: 8.9 / 10.0** || May 2025 – Jul 2025',
      '- Shipped feature reducing manual effort by **35%** across **200+ users**.',
    ].join('\n'),
  },
];

export default function CheatSheetModal({ isOpen, onClose }) {
  const [copiedId, setCopiedId] = useState(null);

  if (!isOpen) return null;

  const copySnippet = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/80 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cheatsheet-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[88dvh] overflow-y-auto rounded-2xl border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-[#0B0B0E] shadow-2xl scrollbar-thin"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-3.5 border-b border-zinc-200 dark:border-white/[0.08] bg-white/95 dark:bg-[#0B0B0E]/95 backdrop-blur">
          <div className="flex items-center gap-2 min-w-0">
            <HelpCircle className="h-4 w-4 shrink-0 text-zinc-700 dark:text-zinc-200" />
            <div>
              <h2 id="cheatsheet-title" className="font-display text-lg leading-tight text-zinc-950 dark:text-white">
                Markdown Cheat Sheet
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Quick formatting guide for resumes
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close cheat sheet"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-5">
          <section className="space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-zinc-500">
              Syntax
            </h3>
            <div className="rounded-xl border border-zinc-200 dark:border-white/[0.08] divide-y divide-zinc-100 dark:divide-white/[0.06] overflow-hidden">
              {SYNTAX_ROWS.map((row) => (
                <div
                  key={row.syntax}
                  className="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-3 bg-zinc-50/60 dark:bg-white/[0.02]"
                >
                  <code className="font-mono text-[11px] text-zinc-900 dark:text-zinc-100 whitespace-pre-wrap break-words">
                    {row.syntax}
                  </code>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 sm:text-right">
                    {row.meaning}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-zinc-500">
              Ready-to-copy snippets
            </h3>

            {SNIPPETS.map((item) => {
              const isCopied = copiedId === item.id;
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-zinc-200 dark:border-white/[0.1] bg-zinc-50/60 dark:bg-black/60 overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-zinc-200/80 dark:border-white/[0.07]">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                        {item.title}
                      </p>
                      <p className="text-[10.5px] text-zinc-500 dark:text-zinc-400">
                        {item.note}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copySnippet(item.id, item.code)}
                      className="shrink-0 inline-flex items-center gap-1 rounded-full border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.12] transition-colors"
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-3 overflow-x-auto font-mono text-[11px] leading-relaxed text-zinc-800 dark:text-zinc-200 scrollbar-thin">
                    {item.code}
                  </pre>
                </div>
              );
            })}
          </section>

          <p className="rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-zinc-50/80 dark:bg-white/[0.03] px-3.5 py-2.5 text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
            <span className="font-medium text-zinc-900 dark:text-zinc-200">PDF export tip:</span>{' '}
            In Chrome or Edge, choose <strong className="text-zinc-900 dark:text-zinc-100">Save as PDF</strong>{' '}
            (not Microsoft Print to PDF) so every link stays clickable. Turn off Headers &amp; footers.
          </p>
        </div>
      </div>
    </div>
  );
}
