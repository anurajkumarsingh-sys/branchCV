import { useMemo, useState } from 'react';
import {
  Check,
  MessageSquarePlus,
  RotateCcw,
  Sparkles,
} from 'lucide-react';

export default function CommentsPanel({
  comments,
  loading,
  selectedLine,
  selectedLineText,
  onSelectLine,
  onAddComment,
  onToggleResolve,
  onAcceptSuggestion,
  canAddComment = true,
  canManageComments = true,
  canAcceptSuggestion = true,
  requireAuthorName = false,
  defaultAuthorName = '',
  submitting = false,
}) {
  const [filter, setFilter] = useState('open');
  const [body, setBody] = useState('');
  const [suggestedText, setSuggestedText] = useState('');
  const [authorName, setAuthorName] = useState(defaultAuthorName);
  const [showSuggestionInput, setShowSuggestionInput] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [formError, setFormError] = useState('');

  const counts = useMemo(() => {
    let open = 0;
    let resolved = 0;
    for (const c of comments) {
      if (c.status === 'resolved') resolved++;
      else open++;
    }
    return { open, resolved, all: comments.length };
  }, [comments]);

  const visibleComments = useMemo(() => {
    if (filter === 'all') return comments;
    return comments.filter((c) => c.status === filter);
  }, [comments, filter]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!selectedLine) {
      setFormError('Click a line number in the editor first.');
      return;
    }
    if (requireAuthorName && !authorName.trim()) {
      setFormError('Enter your name so the author knows who left this feedback.');
      return;
    }
    if (!body.trim()) {
      setFormError('Write a comment before posting.');
      return;
    }

    try {
      await onAddComment({
        lineNumber: selectedLine,
        body: body.trim(),
        suggestedText: showSuggestionInput && suggestedText !== '' ? suggestedText : null,
        authorName: requireAuthorName ? authorName.trim() : undefined,
      });
      setBody('');
      setSuggestedText('');
      setShowSuggestionInput(false);
    } catch (err) {
      setFormError(err.response?.data?.error || 'Could not post comment.');
    }
  };

  const handleResolve = async (commentId) => {
    setBusyId(commentId);
    try {
      await onToggleResolve(commentId);
    } finally {
      setBusyId(null);
    }
  };

  const handleAccept = async (commentId) => {
    setBusyId(commentId);
    try {
      await onAcceptSuggestion(commentId);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="h-full flex flex-col bg-zinc-50/60 dark:bg-[#050507]">
      <div className="px-3 border-b border-zinc-200 dark:border-white/[0.08] flex items-center gap-1">
        {[
          { id: 'open', label: `Open (${counts.open})` },
          { id: 'resolved', label: `Resolved (${counts.resolved})` },
          { id: 'all', label: `All (${counts.all})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`relative px-2.5 py-2.5 text-[11px] font-medium transition-colors ${
              filter === tab.id
                ? 'text-zinc-950 dark:text-white'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
            }`}
          >
            {tab.label}
            {filter === tab.id && (
              <span className="absolute inset-x-1 bottom-0 h-[1.5px] bg-zinc-950 dark:bg-white rounded-full" />
            )}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3 scrollbar-thin">
        {loading ? (
          <p className="text-xs text-zinc-500 py-4 text-center">Loading comments...</p>
        ) : visibleComments.length === 0 ? (
          <p className="text-xs text-zinc-500 py-6 text-center">
            {filter === 'open'
              ? 'No open comments on this branch.'
              : filter === 'resolved'
              ? 'No resolved comments yet.'
              : 'Click any line number to anchor your first comment.'}
          </p>
        ) : (
          visibleComments.map((comment) => {
            const isResolved = comment.status === 'resolved';
            const shifted =
              comment.originalLineNumber !== undefined &&
              comment.originalLineNumber !== comment.lineNumber;
            const busy = busyId === comment._id;

            return (
              <div
                key={comment._id}
                onClick={() => onSelectLine?.(comment.lineNumber)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') onSelectLine?.(comment.lineNumber);
                }}
                className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                  isResolved
                    ? 'border-emerald-200 dark:border-emerald-500/25 bg-emerald-50/40 dark:bg-emerald-500/[0.05]'
                    : selectedLine === comment.lineNumber
                    ? 'border-zinc-400 dark:border-white/[0.26] bg-white dark:bg-[#0D0D11]'
                    : 'border-zinc-200 dark:border-white/[0.09] bg-white dark:bg-[#0A0A0D] hover:border-zinc-300 dark:hover:border-white/[0.18]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="rounded-md border border-zinc-200 dark:border-white/[0.14] bg-zinc-100 dark:bg-white/[0.06] px-1.5 py-px font-mono font-medium text-zinc-800 dark:text-zinc-200">
                      L{comment.lineNumber}
                    </span>
                    {shifted && (
                      <span className="font-mono text-[10px] text-zinc-500">
                        (was L{comment.originalLineNumber})
                      </span>
                    )}
                    {comment.isOutdated && (
                      <span className="rounded bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 px-1.5 py-px text-[10px] font-medium">
                        Outdated
                      </span>
                    )}
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {comment.authorName}
                    </span>
                  </div>

                  {canManageComments && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleResolve(comment._id);
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-zinc-200 dark:border-white/[0.16] px-2.5 py-0.5 text-[10px] font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.08] disabled:opacity-60"
                    >
                      {isResolved ? (
                        <>
                          <RotateCcw className="h-2.5 w-2.5" />
                          Reopen
                        </>
                      ) : (
                        <>
                          <Check className="h-2.5 w-2.5" />
                          Resolve
                        </>
                      )}
                    </button>
                  )}
                </div>

                {comment.anchorText && (
                  <p className="mt-2 rounded-md bg-zinc-50 dark:bg-black/60 border border-zinc-200/80 dark:border-white/[0.07] px-2 py-1 font-mono text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                    {comment.anchorText}
                  </p>
                )}

                <p
                  className={`mt-2 text-xs leading-relaxed whitespace-pre-wrap ${
                    isResolved
                      ? 'text-zinc-400 dark:text-zinc-500 line-through'
                      : 'text-zinc-700 dark:text-zinc-200'
                  }`}
                >
                  {comment.body}
                </p>

                {comment.suggestedText !== null && comment.suggestedText !== undefined && (
                  <div className="mt-2.5 rounded-lg border border-zinc-200 dark:border-white/[0.1] overflow-hidden font-mono text-[10.5px]">
                    <div className="diff-add-row px-2.5 py-1.5 text-emerald-900 dark:text-emerald-200 break-words">
                      + {comment.suggestedText}
                    </div>
                    {canAcceptSuggestion && !isResolved && !comment.isOutdated && (
                      <div className="px-2.5 py-1.5 bg-zinc-50 dark:bg-[#08080A] border-t border-zinc-200 dark:border-white/[0.08]">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAccept(comment._id);
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-emerald-600 text-white px-3 py-1 text-[10.5px] font-sans font-medium hover:bg-emerald-500 disabled:opacity-60 transition-colors"
                        >
                          <Sparkles className="h-3 w-3" />
                          {busy ? 'Applying...' : 'Accept Suggestion'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {canAddComment && (
        <form
          onSubmit={handleSubmit}
          className="border-t border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#08080A] p-3 space-y-2"
        >
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-medium text-zinc-900 dark:text-zinc-100">
              <MessageSquarePlus className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
              {selectedLine ? `Comment on line ${selectedLine}` : 'Select a line in the editor'}
            </span>
            <button
              type="button"
              onClick={() => setShowSuggestionInput((prev) => !prev)}
              className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300 underline underline-offset-2 hover:text-zinc-950 dark:hover:text-white"
            >
              {showSuggestionInput ? 'Remove suggestion' : '+ Suggest edit'}
            </button>
          </div>

          {selectedLine && selectedLineText && (
            <p className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400 bg-zinc-50 dark:bg-black/60 border border-zinc-200 dark:border-white/[0.08] rounded-md px-2 py-1 truncate">
              {selectedLineText}
            </p>
          )}

          {requireAuthorName && (
            <input
              type="text"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder="Your name (e.g. Aman, Senior)"
              maxLength={80}
              className="w-full rounded-lg border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-[#0B0B0E] px-2.5 py-2 sm:py-1.5 text-base sm:text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-400 dark:focus:border-white/35"
            />
          )}

          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={2}
            placeholder="Quantify latency, tighten wording, or flag missing keywords..."
            className="w-full rounded-lg border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-[#0B0B0E] px-2.5 py-2 sm:py-1.5 text-base sm:text-xs text-zinc-900 dark:text-zinc-100 resize-none focus:outline-none focus:border-zinc-400 dark:focus:border-white/35"
          />

          {showSuggestionInput && (
            <input
              type="text"
              value={suggestedText}
              onChange={(e) => setSuggestedText(e.target.value)}
              placeholder="Replacement line (1-click apply)"
              className="w-full rounded-lg border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-500/[0.06] px-2.5 py-2 sm:py-1.5 font-mono text-sm sm:text-[11px] text-zinc-900 dark:text-emerald-100 focus:outline-none focus:border-emerald-500"
            />
          )}

          {formError && (
            <p className="text-[11px] text-rose-600 dark:text-rose-400">{formError}</p>
          )}

          <button
            type="submit"
            disabled={submitting || !selectedLine}
            className="w-full rounded-full bg-zinc-950 text-white dark:bg-white dark:text-black py-1.5 text-xs font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {submitting ? 'Posting...' : 'Post comment'}
          </button>
        </form>
      )}
    </div>
  );
}
