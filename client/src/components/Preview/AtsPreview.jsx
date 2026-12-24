import { forwardRef, useMemo, useState } from 'react';

const LINK_TONE_KEY = 'branchcv-link-tone';
const TRAILING_PAREN_DATE_RE =
  /^(.*?)\s*\(((?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+)?\d{4}\s*[–-]\s*(?:Present|Current|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|\d{4}))\)\s*$/i;
const TRAILING_PIPE_DATE_RE =
  /^(.*?)\s*\|\s*((?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+)?\d{4}(?:\s*[–-]\s*(?:Present|Current|\d{4}))?)\s*$/i;

function splitRightColumn(text) {
  const sepIdx = text.indexOf(' || ');
  if (sepIdx !== -1) {
    return {
      left: text.slice(0, sepIdx).trim(),
      right: text.slice(sepIdx + 4).trim(),
    };
  }

  const parenMatch = text.match(TRAILING_PAREN_DATE_RE);
  if (parenMatch && parenMatch[1].trim()) {
    return { left: parenMatch[1].trim(), right: parenMatch[2].trim() };
  }

  const pipeMatch = text.match(TRAILING_PIPE_DATE_RE);
  if (pipeMatch && pipeMatch[1].trim()) {
    return { left: pipeMatch[1].trim(), right: pipeMatch[2].trim() };
  }

  return { left: text, right: '' };
}

function renderInlineMarkdown(text, linkTone = 'black') {
  const tokens = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match;
  let key = 0;
  const linkClass =
    linkTone === 'blue'
      ? 'text-blue-700 hover:underline underline-offset-2'
      : 'text-slate-900 underline decoration-slate-300 underline-offset-2';

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push(
        <strong key={key++} className="font-semibold text-slate-900">
          {raw.slice(2, -2)}
        </strong>
      );
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(
        <code key={key++} className="font-mono text-[10.5px] bg-slate-100 px-1 rounded">
          {raw.slice(1, -1)}
        </code>
      );
    } else if (raw.startsWith('[')) {
      const linkMatch = raw.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        tokens.push(
          <a
            key={key++}
            href={linkMatch[2]}
            target="_blank"
            rel="noreferrer"
            className={linkClass}
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        tokens.push(raw);
      }
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

function renderEntryContent(text, linkTone) {
  const { left, right } = splitRightColumn(text);
  if (!right) return renderInlineMarkdown(left, linkTone);
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="min-w-0">{renderInlineMarkdown(left, linkTone)}</span>
      <span className="shrink-0 text-right tabular-nums text-[10.5px] text-slate-700 whitespace-nowrap">
        {renderInlineMarkdown(right, linkTone)}
      </span>
    </div>
  );
}

function parseResumeMarkdown(markdown) {
  const lines = (markdown || '').replace(/\r\n/g, '\n').split('\n');
  let name = '';
  const contactLines = [];
  const sections = [];
  let currentSection = null;
  let inHeader = true;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith('# ')) {
      name = trimmed.slice(2).trim();
      inHeader = true;
      continue;
    }

    if (trimmed.startsWith('## ')) {
      inHeader = false;
      currentSection = { title: trimmed.slice(3).trim(), items: [] };
      sections.push(currentSection);
      continue;
    }

    if (inHeader && !currentSection) {
      contactLines.push(trimmed);
      continue;
    }

    if (!currentSection) {
      currentSection = { title: '', items: [] };
      sections.push(currentSection);
    }

    const indent = rawLine.length - rawLine.trimStart().length;
    if (/^[-*]\s+/.test(trimmed)) {
      const text = trimmed.replace(/^[-*]\s+/, '');
      currentSection.items.push({
        type: 'bullet',
        level: indent >= 2 ? 1 : 0,
        text,
      });
    } else if (trimmed.startsWith('### ')) {
      currentSection.items.push({
        type: 'subheading',
        text: trimmed.slice(4).trim(),
      });
    } else {
      currentSection.items.push({
        type: 'paragraph',
        text: trimmed,
      });
    }
  }

  return { name, contactLines, sections };
}

const AtsPreview = forwardRef(function AtsPreview({ content }, ref) {
  const parsed = useMemo(() => parseResumeMarkdown(content), [content]);
  const [linkTone, setLinkTone] = useState(() => {
    try {
      return localStorage.getItem(LINK_TONE_KEY) === 'blue' ? 'blue' : 'black';
    } catch {
      return 'black';
    }
  });

  const changeLinkTone = (next) => {
    setLinkTone(next);
    try {
      localStorage.setItem(LINK_TONE_KEY, next);
    } catch {
      // Ignore storage failures in restricted browsing modes.
    }
  };

  const hasContent = parsed.name || parsed.contactLines.length > 0 || parsed.sections.length > 0;

  return (
    <div className="ats-preview-scroll h-full overflow-auto bg-zinc-100/80 dark:bg-[#08080A] p-2.5 sm:p-5 scrollbar-thin">
      <div className="no-print mx-auto mb-2.5 flex max-w-[760px] items-center justify-end gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
        <span>Links</span>
        <div
          role="group"
          aria-label="Resume link color"
          className="inline-flex rounded-full border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-[#0B0B0E] p-0.5"
        >
          {[
            { key: 'black', label: 'Black', dot: 'bg-slate-900 dark:bg-zinc-200' },
            { key: 'blue', label: 'Blue', dot: 'bg-blue-700 dark:bg-blue-500' },
          ].map((opt) => {
            const active = linkTone === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                aria-pressed={active}
                onClick={() => changeLinkTone(opt.key)}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-zinc-900 text-white dark:bg-white dark:text-black'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-current' : opt.dot}`} />
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        ref={ref}
        className={`ats-sheet ${
          linkTone === 'blue' ? 'ats-links-blue' : 'ats-links-black'
        } mx-auto w-full max-w-[760px] bg-white text-slate-900 border border-zinc-200 dark:border-white/10 shadow-lg px-4 py-4 sm:px-7 sm:py-6 font-serif leading-[1.35]`}
      >
        {!hasContent ? (
          <p className="text-xs font-sans text-slate-500 text-center py-10">
            Start typing Markdown on the left to preview your ATS resume.
          </p>
        ) : (
          <>
            <header className="text-center pb-2.5">
              {parsed.name && (
                <h1 className="text-[22px] font-bold tracking-tight text-slate-950 leading-tight">
                  {parsed.name}
                </h1>
              )}
              {parsed.contactLines.map((line, i) => (
                <p key={i} className="mt-1 text-[11px] font-sans text-slate-700 leading-snug">
                  {renderInlineMarkdown(line, linkTone)}
                </p>
              ))}
            </header>

            <div className="space-y-3 mt-1">
              {parsed.sections.map((section, sIdx) => (
                <section key={`${section.title}-${sIdx}`} className="ats-section">
                  {section.title && (
                    <h2 className="text-[11.5px] font-sans font-bold uppercase tracking-[0.06em] text-slate-950 border-b border-slate-800 pb-0.5 mb-1.5">
                      {section.title}
                    </h2>
                  )}

                  <ul className="space-y-1">
                    {section.items.map((item, iIdx) => {
                      if (item.type === 'subheading') {
                        return (
                          <li key={iIdx} className="list-none text-[11.5px] font-semibold text-slate-900 pt-1">
                            {renderEntryContent(item.text, linkTone)}
                          </li>
                        );
                      }

                      if (item.type === 'paragraph') {
                        return (
                          <li key={iIdx} className="list-none text-[11px] text-slate-800 leading-snug">
                            {renderEntryContent(item.text, linkTone)}
                          </li>
                        );
                      }

                      if (item.level === 1) {
                        return (
                          <li
                            key={iIdx}
                            className="ml-6 list-disc text-[10.8px] text-slate-800 leading-snug pl-0.5"
                          >
                            {renderEntryContent(item.text, linkTone)}
                          </li>
                        );
                      }

                      return (
                        <li
                          key={iIdx}
                          className="ml-3.5 list-disc text-[11px] text-slate-900 leading-snug pl-0.5"
                        >
                          {renderEntryContent(item.text, linkTone)}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
});

export default AtsPreview;
