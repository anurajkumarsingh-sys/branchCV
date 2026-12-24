import { useMemo, useRef } from 'react';

const LINE_HEIGHT_PX = 22;

export default function MarkdownEditor({
  value,
  onChange,
  readOnly = false,
  selectedLine = null,
  onSelectLine,
  commentCounts = {},
}) {
  const textareaRef = useRef(null);
  const gutterRef = useRef(null);
  const backdropRef = useRef(null);

  const lines = useMemo(() => {
    if (value === '') return [''];
    return value.split('\n');
  }, [value]);

  const handleScroll = () => {
    if (!textareaRef.current) return;
    const { scrollTop, scrollLeft } = textareaRef.current;
    if (gutterRef.current) gutterRef.current.scrollTop = scrollTop;
    if (backdropRef.current) {
      backdropRef.current.scrollTop = scrollTop;
      backdropRef.current.scrollLeft = scrollLeft;
    }
  };

  const handleCursorLine = () => {
    if (!textareaRef.current || !onSelectLine) return;
    const pos = textareaRef.current.selectionStart ?? 0;
    const lineNum = value.slice(0, pos).split('\n').length;
    onSelectLine(lineNum);
  };

  const handleKeyDown = (e) => {
    if (readOnly || e.key !== 'Tab') return;
    e.preventDefault();
    const el = e.currentTarget;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = value.slice(0, start) + '  ' + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.selectionStart = start + 2;
        textareaRef.current.selectionEnd = start + 2;
      }
    });
  };

  const handleGutterClick = (lineNum) => {
    onSelectLine?.(lineNum);
    if (!textareaRef.current) return;
    let offset = 0;
    for (let i = 0; i < lineNum - 1 && i < lines.length; i++) {
      offset += lines[i].length + 1;
    }
    textareaRef.current.focus();
    textareaRef.current.setSelectionRange(offset, offset);
    textareaRef.current.scrollLeft = 0;
  };

  const hasOpenComments = (lineNum) => (commentCounts[lineNum] || 0) > 0;

  return (
    <div className="relative flex flex-1 min-h-0 bg-white dark:bg-[#060608] overflow-hidden font-mono text-[13px]">
      <div
        ref={gutterRef}
        className="w-10 sm:w-14 shrink-0 overflow-hidden select-none border-r border-zinc-200 dark:border-white/[0.07] bg-zinc-50/70 dark:bg-[#050507] py-3"
      >
        {lines.map((_, idx) => {
          const lineNum = idx + 1;
          const isSelected = selectedLine === lineNum;
          const count = commentCounts[lineNum] || 0;
          return (
            <button
              key={lineNum}
              type="button"
              onClick={() => handleGutterClick(lineNum)}
              title={
                count > 0
                  ? `${count} open comment${count > 1 ? 's' : ''} on line ${lineNum}`
                  : `Select line ${lineNum}`
              }
              style={{ height: `${LINE_HEIGHT_PX}px`, lineHeight: `${LINE_HEIGHT_PX}px` }}
              className={`w-full flex items-center justify-end gap-1 pr-2 text-[11px] transition-colors ${
                isSelected
                  ? 'bg-zinc-200/70 dark:bg-white/[0.08] text-zinc-950 dark:text-white font-semibold'
                  : 'text-zinc-400 dark:text-zinc-600 hover:text-zinc-700 dark:hover:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.04]'
              }`}
            >
              {count > 0 && (
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-500 dark:bg-amber-400 shrink-0" />
              )}
              <span>{lineNum}</span>
            </button>
          );
        })}
      </div>

      <div className="relative flex-1 min-w-0 min-h-0">
        <div
          ref={backdropRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden py-3"
        >
          {lines.map((_, idx) => {
            const lineNum = idx + 1;
            const isSelected = selectedLine === lineNum;
            const hasComment = hasOpenComments(lineNum);
            return (
              <div
                key={lineNum}
                style={{ height: `${LINE_HEIGHT_PX}px` }}
                className={
                  isSelected
                    ? 'bg-zinc-100 dark:bg-white/[0.06] border-l-2 border-zinc-900 dark:border-white/70'
                    : hasComment
                    ? 'bg-amber-50/70 dark:bg-amber-500/10 border-l-2 border-amber-400/70'
                    : 'border-l-2 border-transparent'
                }
              />
            );
          })}
        </div>

        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          onScroll={handleScroll}
          onClick={handleCursorLine}
          onKeyUp={handleCursorLine}
          onKeyDown={handleKeyDown}
          readOnly={readOnly}
          spellCheck={false}
          wrap="off"
          aria-label="Resume Markdown Editor"
          style={{ lineHeight: `${LINE_HEIGHT_PX}px` }}
          className={`relative z-10 h-full w-full resize-none overflow-auto bg-transparent px-2.5 sm:px-4 py-3 font-mono text-[12.5px] sm:text-[13px] whitespace-pre focus:outline-none scrollbar-thin ${
            readOnly
              ? 'text-zinc-500 dark:text-zinc-400 cursor-default'
              : 'text-zinc-900 dark:text-zinc-100'
          }`}
        />
      </div>
    </div>
  );
}
