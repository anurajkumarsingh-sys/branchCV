import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Clock,
  Code2,
  Eye,
  FileText,
  GitBranch,
  MessageSquare,
  Moon,
  Sun,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import MarkdownEditor from '../components/Editor/MarkdownEditor';
import AtsPreview from '../components/Preview/AtsPreview';
import CommentsPanel from '../components/Comments/CommentsPanel';

const REVIEWER_NAME_KEY = 'branchcv_reviewer_name';

export default function SharedReview() {
  const { token } = useParams();
  const { user } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState(null);

  const [viewMode, setViewMode] = useState('source');
  const [selectedLine, setSelectedLine] = useState(1);
  const [posting, setPosting] = useState(false);
  const [toast, setToast] = useState('');

  const defaultAuthorName = useMemo(() => {
    if (user?.name) return user.name;
    try {
      return sessionStorage.getItem(REVIEWER_NAME_KEY) || '';
    } catch {
      return '';
    }
  }, [user?.name]);

  const fetchShared = useCallback(async () => {
    setLoading(true);
    setErrorState(null);
    try {
      const res = await api.get(`/share/${token}`);
      setData(res.data);
    } catch (err) {
      const status = err.response?.status;
      setErrorState({
        status,
        message:
          err.response?.data?.error ||
          'This share link could not be loaded. It may be invalid, expired, or revoked.',
      });
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchShared();
  }, [fetchShared]);

  const content = data?.content ?? '';
  const lines = useMemo(() => (content === '' ? [''] : content.split('\n')), [content]);
  const selectedLineText =
    selectedLine >= 1 && selectedLine <= lines.length ? lines[selectedLine - 1] : '';

  const openCommentCounts = useMemo(() => {
    const map = {};
    for (const c of data?.comments || []) {
      if (c.status === 'open') {
        map[c.lineNumber] = (map[c.lineNumber] || 0) + 1;
      }
    }
    return map;
  }, [data?.comments]);

  const canComment = Boolean(data?.permissions?.canComment);

  const handleAddComment = async ({ lineNumber, body, suggestedText, authorName }) => {
    if (!data?.repo?._id || !data?.branch?._id) return;
    setPosting(true);
    try {
      try {
        if (authorName) sessionStorage.setItem(REVIEWER_NAME_KEY, authorName);
      } catch {
        // Ignore storage errors in restricted contexts.
      }

      const res = await api.post(
        `/repos/${data.repo._id}/branches/${data.branch._id}/comments`,
        { lineNumber, body, suggestedText, authorName },
        { headers: { 'X-Share-Token': token } }
      );

      setData((prev) => ({
        ...prev,
        comments: [...(prev?.comments || []), res.data.comment].sort(
          (a, b) => a.lineNumber - b.lineNumber
        ),
      }));
      setToast(`Comment posted on line ${lineNumber}`);
      setTimeout(() => setToast(''), 3500);
    } finally {
      setPosting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas dark:bg-canvas-dark text-sm text-ink-muted dark:text-ink-dark-muted">
        Loading shared resume...
      </div>
    );
  }

  if (errorState || !data) {
    const isGone = errorState?.status === 410;
    return (
      <div className="min-h-screen bg-canvas dark:bg-canvas-dark text-ink dark:text-ink-dark flex flex-col">
        <header className="h-14 border-b border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark px-6 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2 font-semibold text-sm">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-ink text-white dark:bg-ink-dark dark:text-canvas-dark">
              <GitBranch className="h-4 w-4" />
            </span>
            BranchCV
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-subtle dark:border-subtle-dark text-ink-muted dark:text-slate-200"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center px-4">
          <div className="max-w-md w-full rounded-xl border border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark p-7 text-center space-y-3">
            <div className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-full bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <Clock className="h-5 w-5" />
            </div>
            <h1 className="text-base font-semibold">
              {isGone ? 'Share link is no longer active' : 'Share link not found'}
            </h1>
            <p className="text-sm text-ink-muted dark:text-ink-dark-muted">
              {(errorState?.message || '').replace(/\.?$/, '.')} Ask the resume owner to generate a fresh review link.
            </p>
            <div className="pt-2">
              <Link
                to="/"
                className="inline-flex rounded-md border border-subtle dark:border-subtle-dark px-3.5 py-1.5 text-sm font-medium hover:bg-canvas dark:hover:bg-canvas-dark"
              >
                Go to BranchCV
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-surface dark:bg-canvas-dark text-ink dark:text-ink-dark overflow-hidden">
      <header className="h-12 shrink-0 border-b border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark px-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Link to="/" className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-ink text-white dark:bg-ink-dark dark:text-canvas-dark">
            <GitBranch className="h-3.5 w-3.5" />
          </Link>
          <h1 className="text-sm font-semibold truncate">{data.repo.title}</h1>
          <span className="hidden sm:inline-flex shrink-0 items-center gap-1 rounded-full border border-branch-border dark:border-branch-dark-border bg-branch-bg dark:bg-branch-dark-bg px-2 py-0.5 font-mono text-[11px] font-medium text-branch-text dark:text-branch-dark-text">
            {data.branch.name}
          </span>
          {data.commit && (
            <span className="hidden md:inline font-mono text-[11px] text-ink-muted dark:text-ink-dark-muted">
              {data.commit.shortHash}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${
              canComment
                ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-subtle dark:border-subtle-dark bg-canvas dark:bg-canvas-dark text-ink-muted dark:text-ink-dark-muted'
            }`}
          >
            {canComment ? (
              <>
                <MessageSquare className="h-3 w-3" />
                Reviewer Access
              </>
            ) : (
              <>
                <Eye className="h-3 w-3" />
                View-Only Access
              </>
            )}
          </span>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-subtle dark:border-subtle-dark text-ink-muted dark:text-slate-200 hover:bg-canvas dark:hover:bg-canvas-dark"
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <section className="flex-1 min-w-0 min-h-0 flex flex-col border-b lg:border-b-0 lg:border-r border-subtle dark:border-subtle-dark">
          <div className="h-9 shrink-0 border-b border-subtle dark:border-subtle-dark bg-canvas dark:bg-surface-dark px-3 flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setViewMode('source')}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium ${
                  viewMode === 'source'
                    ? 'bg-surface dark:bg-canvas-dark border border-subtle dark:border-subtle-dark text-ink dark:text-ink-dark'
                    : 'border border-transparent text-ink-muted dark:text-ink-dark-muted hover:text-ink dark:hover:text-ink-dark'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                Line Source
              </button>
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium ${
                  viewMode === 'preview'
                    ? 'bg-surface dark:bg-canvas-dark border border-subtle dark:border-subtle-dark text-ink dark:text-ink-dark'
                    : 'border border-transparent text-ink-muted dark:text-ink-dark-muted hover:text-ink dark:hover:text-ink-dark'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                ATS Preview
              </button>
            </div>

            {canComment && viewMode === 'source' && (
              <span className="hidden sm:inline text-[11px] text-ink-muted dark:text-ink-dark-muted">
                Click any line number to anchor feedback
              </span>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
            {viewMode === 'source' ? (
              <MarkdownEditor
                value={content}
                readOnly
                selectedLine={selectedLine}
                onSelectLine={setSelectedLine}
                commentCounts={openCommentCounts}
              />
            ) : (
              <AtsPreview content={content} />
            )}
          </div>
        </section>

        <aside className="h-[46%] lg:h-full w-full lg:w-[380px] xl:w-[410px] shrink-0 min-h-0 overflow-hidden">
          <CommentsPanel
            comments={data.comments || []}
            loading={false}
            selectedLine={selectedLine}
            selectedLineText={selectedLineText}
            onSelectLine={(line) => {
              setSelectedLine(line);
              setViewMode('source');
            }}
            onAddComment={handleAddComment}
            canAddComment={canComment}
            canManageComments={false}
            canAcceptSuggestion={false}
            requireAuthorName
            defaultAuthorName={defaultAuthorName}
            submitting={posting}
          />
        </aside>
      </div>

      {toast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 rounded-lg border border-emerald-200 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-200 shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
