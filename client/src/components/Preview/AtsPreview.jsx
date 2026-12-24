import { forwardRef, useEffect, useMemo, useState } from 'react';

const LINK_TONE_KEY = 'branchcv-link-tone';
const TEMPLATE_KEY = 'branchcv-resume-template';
const TEMPLATE_CHANGE_EVENT = 'branchcv-template-change';

const TRAILING_PAREN_DATE_RE =
  /^(.*?)\s*\(((?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+)?\d{4}\s*[–-]\s*(?:Present|Current|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|\d{4}))\)\s*$/i;
const TRAILING_PIPE_DATE_RE =
  /^(.*?)\s*\|\s*((?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+)?\d{4}(?:\s*[–-]\s*(?:Present|Current|\d{4}))?)\s*$/i;
const SAFE_HREF_RE = /^(https?:|mailto:|tel:)/i;

function ContactIcon({ href }) {
  const cls = 'inline-block h-[9.5px] w-[9.5px] shrink-0 mr-[3.5px] -translate-y-[0.5px]';
  if (/^tel:/i.test(href)) {
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.07 21 3 13.93 3 5a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.01l-2.2 2.2z" />
      </svg>
    );
  }
  if (/^mailto:/i.test(href)) {
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 4.24-8 5-8-5V6l8 5 8-5v2.24z" />
      </svg>
    );
  }
  if (/github\.com/i.test(href)) {
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.03c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.49 1 .11-.78.42-1.3.76-1.6-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.66.25 2.88.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.63-5.48 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.7.83.58A12 12 0 0 0 12 .5z" />
      </svg>
    );
  }
  if (/linkedin\.com/i.test(href)) {
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14zm-9.5 14v-6.5H7V17h2.5zM8.25 9.4a1.45 1.45 0 1 0 0-2.9 1.45 1.45 0 0 0 0 2.9zM17 17v-3.7c0-1.98-1.06-2.9-2.47-2.9a2.14 2.14 0 0 0-1.93 1.06h-.03v-.96H10.1V17h2.5v-3.2c0-.84.16-1.66 1.2-1.66s1.04.96 1.04 1.72V17H17z" />
      </svg>
    );
  }
  return null;
}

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

function renderInlineMarkdown(text, opts, keyPrefix = 'k') {
  const { linkTone = 'black', template = 'classic', showContactIcons = false } = opts;
  const tokens = [];
  const regex = /(\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\)|(?<!\*)\*[^*\n]+\*(?!\*))/g;
  let lastIndex = 0;
  let match;
  let key = 0;
  const linkClass =
    linkTone === 'blue'
      ? 'text-blue-700 hover:underline underline-offset-2'
      : template === 'latex'
      ? 'text-black hover:underline underline-offset-2'
      : 'text-slate-900 underline decoration-slate-300 underline-offset-2';

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    const k = `${keyPrefix}-${key++}`;

    if (raw.startsWith('***') && raw.endsWith('***') && raw.length > 6) {
      tokens.push(
        <strong key={k} className="font-bold italic">
          {renderInlineMarkdown(raw.slice(3, -3), opts, k)}
        </strong>
      );
    } else if (raw.startsWith('**') && raw.endsWith('**') && raw.length > 4) {
      tokens.push(
        <strong
          key={k}
          className={template === 'latex' ? 'font-bold text-black' : 'font-bold text-slate-950'}
        >
          {renderInlineMarkdown(raw.slice(2, -2), opts, k)}
        </strong>
      );
    } else if (raw.startsWith('*') && raw.endsWith('*') && raw.length > 2) {
      tokens.push(
        <em key={k} className="italic">
          {renderInlineMarkdown(raw.slice(1, -1), opts, k)}
        </em>
      );
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(
        <code
          key={k}
          className={
            template === 'latex'
              ? 'text-[10.2px]'
              : 'font-mono text-[10.5px] bg-slate-100 px-1 rounded'
          }
        >
          {raw.slice(1, -1)}
        </code>
      );
    } else if (raw.startsWith('[')) {
      const linkMatch = raw.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch && SAFE_HREF_RE.test(linkMatch[2])) {
        const href = linkMatch[2];
        const icon = showContactIcons && template === 'latex' ? <ContactIcon href={href} /> : null;
        tokens.push(
          <a
            key={k}
            href={href}
            target={/^mailto:|^tel:/i.test(href) ? undefined : '_blank'}
            rel={/^mailto:|^tel:/i.test(href) ? undefined : 'noreferrer'}
            className={icon ? `inline-flex items-center ${linkClass}` : linkClass}
          >
            {icon}
            <span>{linkMatch[1]}</span>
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

function renderEntryContent(text, opts) {
  const { left, right } = splitRightColumn(text);
  if (!right) return renderInlineMarkdown(left, opts);
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="min-w-0">{renderInlineMarkdown(left, opts, 'l')}</span>
      <span
        className={`shrink-0 text-right tabular-nums whitespace-nowrap ${
          opts.template === 'latex' ? 'text-[10.2px] text-black' : 'text-[10.5px] text-slate-700'
        }`}
      >
        {renderInlineMarkdown(right, opts, 'r')}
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

function readStored(key, fallback, allowed) {
  try {
    const val = localStorage.getItem(key);
    return allowed.includes(val) ? val : fallback;
  } catch {
    return fallback;
  }
}

const AtsPreview = forwardRef(function AtsPreview({ content }, ref) {
  const parsed = useMemo(() => parseResumeMarkdown(content), [content]);
  const [linkTone, setLinkTone] = useState(() => readStored(LINK_TONE_KEY, 'black', ['black', 'blue']));
  const [template, setTemplate] = useState(() =>
    readStored(TEMPLATE_KEY, 'classic', ['classic', 'latex'])
  );

  useEffect(() => {
    const syncTemplate = () => {
      setTemplate(readStored(TEMPLATE_KEY, 'classic', ['classic', 'latex']));
    };
    window.addEventListener(TEMPLATE_CHANGE_EVENT, syncTemplate);
    window.addEventListener('storage', syncTemplate);
    return () => {
      window.removeEventListener(TEMPLATE_CHANGE_EVENT, syncTemplate);
      window.removeEventListener('storage', syncTemplate);
    };
  }, []);

  const changeLinkTone = (next) => {
    setLinkTone(next);
    try {
      localStorage.setItem(LINK_TONE_KEY, next);
    } catch {
      // Ignore storage failures in restricted browsing modes.
    }
  };

  const changeTemplate = (next) => {
    setTemplate(next);
    try {
      localStorage.setItem(TEMPLATE_KEY, next);
    } catch {
      // Ignore storage failures in restricted browsing modes.
    }
  };

  const isLatex = template === 'latex';
  const inlineOpts = { linkTone, template };
  const hasContent = parsed.name || parsed.contactLines.length > 0 || parsed.sections.length > 0;

  return (
    <div className="ats-preview-scroll h-full overflow-auto bg-zinc-100/80 dark:bg-[#08080A] p-2.5 sm:p-5 scrollbar-thin">
      <div className="no-print mx-auto mb-2.5 flex max-w-[760px] flex-wrap items-center justify-end gap-x-3 gap-y-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
        <div className="inline-flex items-center gap-1.5">
          <span>Template</span>
          <div
            role="group"
            aria-label="Resume template"
            className="inline-flex rounded-full border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-[#0B0B0E] p-0.5"
          >
            {[
              { key: 'classic', label: 'Classic' },
              { key: 'latex', label: 'LaTeX' },
            ].map((opt) => {
              const active = template === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => changeTemplate(opt.key)}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-zinc-900 text-white dark:bg-white dark:text-black'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5">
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
      </div>

      <div
        ref={ref}
        className={`ats-sheet ${isLatex ? 'ats-template-latex' : ''} ${
          linkTone === 'blue' ? 'ats-links-blue' : 'ats-links-black'
        } mx-auto w-full max-w-[760px] bg-white text-slate-900 border border-zinc-200 dark:border-white/10 shadow-lg ${
          isLatex ? 'px-4 py-4 sm:px-6 sm:py-5' : 'px-4 py-4 sm:px-7 sm:py-6 font-serif leading-[1.35]'
        }`}
      >
        {!hasContent ? (
          <p className="text-xs font-sans text-slate-500 text-center py-10">
            Start typing Markdown on the left to preview your ATS resume.
          </p>
        ) : (
          <>
            <header className={`text-center ${isLatex ? 'pb-1.5' : 'pb-2.5'}`}>
              {parsed.name && (
                <h1
                  className={
                    isLatex
                      ? 'ats-latex-name'
                      : 'text-[22px] font-bold tracking-tight text-slate-950 leading-tight'
                  }
                >
                  {parsed.name}
                </h1>
              )}
              {parsed.contactLines.map((line, i) => (
                <p
                  key={i}
                  className={
                    isLatex
                      ? 'mt-0.5 text-[10.2px] text-black leading-snug'
                      : 'mt-1 text-[11px] font-sans text-slate-700 leading-snug'
                  }
                >
                  {renderInlineMarkdown(line, { ...inlineOpts, showContactIcons: true }, `h-${i}`)}
                </p>
              ))}
            </header>

            <div className={`ats-sections ${isLatex ? 'space-y-2.5 mt-1' : 'space-y-3 mt-1'}`}>
              {parsed.sections.map((section, sIdx) => (
                <section key={`${section.title}-${sIdx}`} className="ats-section">
                  {section.title && (
                    <h2
                      className={
                        isLatex
                          ? 'ats-latex-heading'
                          : 'text-[11.5px] font-sans font-bold uppercase tracking-[0.06em] text-slate-950 border-b border-slate-800 pb-0.5 mb-1.5'
                      }
                    >
                      {section.title}
                    </h2>
                  )}

                  <ul className={isLatex ? 'space-y-[2.5px]' : 'space-y-1'}>
                    {section.items.map((item, iIdx) => {
                      const prevItem = iIdx > 0 ? section.items[iIdx - 1] : null;
                      const startsNewEntry =
                        item.type === 'paragraph' &&
                        prevItem?.type === 'bullet' &&
                        item.text.includes(' || ');

                      if (item.type === 'subheading') {
                        return (
                          <li
                            key={iIdx}
                            className={`list-none font-bold pt-1 ${
                              isLatex ? 'text-[11px] text-black' : 'text-[11.5px] text-slate-900'
                            }`}
                          >
                            {renderEntryContent(item.text, inlineOpts)}
                          </li>
                        );
                      }

                      if (item.type === 'paragraph') {
                        return (
                          <li
                            key={iIdx}
                            className={`list-none leading-snug ${startsNewEntry ? 'pt-1.5' : ''} ${
                              isLatex ? 'text-[10.6px] text-black' : 'text-[11px] text-slate-800'
                            }`}
                          >
                            {renderEntryContent(item.text, inlineOpts)}
                          </li>
                        );
                      }

                      if (item.level === 1) {
                        return (
                          <li
                            key={iIdx}
                            className={`ml-6 list-disc leading-snug pl-0.5 ${
                              isLatex ? 'text-[10.2px] text-black' : 'text-[10.8px] text-slate-800'
                            }`}
                          >
                            {renderEntryContent(item.text, inlineOpts)}
                          </li>
                        );
                      }

                      return (
                        <li
                          key={iIdx}
                          className={`ml-4 list-disc leading-snug pl-0.5 ${
                            isLatex ? 'text-[10.5px] text-black' : 'text-[11px] text-slate-900'
                          }`}
                        >
                          {renderEntryContent(item.text, inlineOpts)}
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
