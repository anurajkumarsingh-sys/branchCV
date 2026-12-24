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
    <div className="h-full flex flex-col bg-canvas dark:bg-surface-dark">
      <div className="px-3 py-2 border-b border-subtle dark:border-subtle-dark flex items-center gap-1">
        {[
          { id: 'open', label: `Open (${counts.open})` },
          { id: 'resolved', label: `Resolved (${counts.resolved})` },
          { id: 'all', label: `All (${counts.all})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
              filter === tab.id
                ? 'bg-surface dark:bg-canvas-dark text-ink dark:text-ink-dark border border-subtle dark:border-subtle-dark'
                : 'text-ink-muted dark:text-ink-dark-muted hover:text-ink dark:hover:text-ink-dark border border-transparent'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {loading ? (
          <p className="text-xs text-ink-muted dark:text-ink-dark-muted py-4 text-center">
            Loading comments...
          </p>
        ) : visibleComments.length === 0 ? (
          <p className="text-xs text-ink-muted dark:text-ink-dark-muted py-6 text-center">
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
                className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                  isResolved
                    ? 'border-emerald-200 dark:border-emerald-500/25 bg-emerald-50/40 dark:bg-emerald-500/5'
                    : selectedLine === comment.lineNumber
                    ? 'border-branch-border dark:border-branch-dark-border bg-surface dark:bg-canvas-dark'
                    : 'border-subtle dark:border-subtle-dark bg-surface dark:bg-canvas-dark hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="rounded border border-branch-border dark:border-branch-dark-border bg-branch-bg dark:bg-branch-dark-bg px-1.5 py-px font-mono font-medium text-branch-text dark:text-branch-dark-text">
                      L{comment.lineNumber}
                    </span>
                    {shifted && (
                      <span className="font-mono text-[10px] text-ink-muted dark:text-ink-dark-muted">
                        (was L{comment.originalLineNumber})
                      </span>
                    )}
                    {comment.isOutdated && (
                      <span className="rounded bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 px-1.5 py-px text-[10px] font-medium">
                        Outdated
                      </span>
                    )}
                    <span className="font-semibold text-ink dark:text-ink-dark">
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
                      className="inline-flex items-center gap-1 rounded border border-subtle dark:border-subtle-dark px-2 py-0.5 text-[10px] font-medium text-ink dark:text-ink-dark hover:bg-canvas dark:hover:bg-surface-dark disabled:opacity-60"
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
                  <p className="mt-2 rounded bg-canvas dark:bg-surface-dark border border-subtle dark:border-subtle-dark px-2 py-1 font-mono text-[10px] text-ink-muted dark:text-ink-dark-muted truncate">
                    {comment.anchorText}
                  </p>
                )}

                <p
                  className={`mt-2 text-xs leading-relaxed whitespace-pre-wrap ${
                    isResolved
                      ? 'text-ink-muted dark:text-ink-dark-muted line-through'
                      : 'text-ink dark:text-ink-dark'
                  }`}
                >
                  {comment.body}
                </p>

                {comment.suggestedText !== null && comment.suggestedText !== undefined && (
                  <div className="mt-2.5 rounded border border-subtle dark:border-subtle-dark overflow-hidden font-mono text-[10.5px]">
                    <div className="diff-add-row px-2 py-1 text-emerald-900 dark:text-emerald-200 break-words">
                      + {comment.suggestedText}
                    </div>
                    {canAcceptSuggestion && !isResolved && !comment.isOutdated && (
                      <div className="px-2 py-1.5 bg-canvas dark:bg-surface-dark border-t border-subtle dark:border-subtle-dark">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAccept(comment._id);
                          }}
                          className="inline-flex items-center gap-1 rounded bg-emerald-600 text-white px-2.5 py-1 text-[10.5px] font-sans font-medium hover:bg-emerald-700 disabled:opacity-60 transition-colors"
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
          className="border-t border-subtle dark:border-subtle-dark bg-surface dark:bg-canvas-dark p-3 space-y-2"
        >
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-medium text-ink dark:text-ink-dark">
              <MessageSquarePlus className="h-3.5 w-3.5 text-branch-text dark:text-branch-dark-text" />
              {selectedLine ? `Comment on line ${selectedLine}` : 'Select a line in the editor'}
            </span>
            <button
              type="button"
              onClick={() => setShowSuggestionInput((prev) => !prev)}
              className="text-[11px] font-medium text-branch-text dark:text-branch-dark-text hover:underline"
            >
              {showSuggestionInput ? 'Remove suggestion' : '+ Suggest edit'}
            </button>
          </div>

          {selectedLine && selectedLineText && (
            <p className="font-mono text-[10px] text-ink-muted dark:text-ink-dark-muted bg-canvas dark:bg-surface-dark border border-subtle dark:border-subtle-dark rounded px-2 py-1 truncate">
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
              className="w-full rounded-md border border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
          )}

          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={2}
            placeholder="Quantify latency, tighten wording, or flag missing keywords..."
            className="w-full rounded-md border border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark px-2.5 py-1.5 text-xs resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          />

          {showSuggestionInput && (
            <input
              type="text"
              value={suggestedText}
              onChange={(e) => setSuggestedText(e.target.value)}
              placeholder="Replacement line (1-click apply)"
              className="w-full rounded-md border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-500/5 px-2.5 py-1.5 font-mono text-[11px] focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
          )}

          {formError && (
            <p className="text-[11px] text-rose-600 dark:text-rose-400">{formError}</p>
          )}

          <button
            type="submit"
            disabled={submitting || !selectedLine}
            className="w-full rounded-md bg-ink text-white dark:bg-ink-dark dark:text-canvas-dark py-1.5 text-xs font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {submitting ? 'Posting...' : 'Post comment'}
          </button>
        </form>
      )}
    </div>
  );
}
