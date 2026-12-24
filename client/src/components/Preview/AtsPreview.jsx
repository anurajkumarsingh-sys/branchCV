import { forwardRef, useMemo } from 'react';

function renderInlineMarkdown(text) {
  const tokens = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match;
  let key = 0;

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
            className="underline underline-offset-2 text-slate-800"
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

  const hasContent = parsed.name || parsed.contactLines.length > 0 || parsed.sections.length > 0;

  return (
    <div className="ats-preview-scroll h-full overflow-auto bg-zinc-100/80 dark:bg-[#08080A] p-2.5 sm:p-5 scrollbar-thin">
      <div
        ref={ref}
        className="ats-sheet mx-auto w-full max-w-[760px] bg-white text-slate-900 border border-zinc-200 dark:border-white/10 shadow-lg px-4 py-4 sm:px-7 sm:py-6 font-serif leading-[1.35]"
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
                  {renderInlineMarkdown(line)}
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
                            {renderInlineMarkdown(item.text)}
                          </li>
                        );
                      }

                      if (item.type === 'paragraph') {
                        return (
                          <li key={iIdx} className="list-none text-[11px] text-slate-800 leading-snug">
                            {renderInlineMarkdown(item.text)}
                          </li>
                        );
                      }

                      if (item.level === 1) {
                        return (
                          <li
                            key={iIdx}
                            className="ml-6 list-disc text-[10.8px] text-slate-800 leading-snug pl-0.5"
                          >
                            {renderInlineMarkdown(item.text)}
                          </li>
                        );
                      }

                      return (
                        <li
                          key={iIdx}
                          className="ml-3.5 list-disc text-[11px] text-slate-900 leading-snug pl-0.5"
                        >
                          {renderInlineMarkdown(item.text)}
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
