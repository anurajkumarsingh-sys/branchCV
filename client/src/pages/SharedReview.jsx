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
  const [mobileTab, setMobileTab] = useState('source');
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
        { lineNumber, body, suggestedText, authorName, commitId: data.branch.headCommitId },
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
      <div className="min-h-screen flex items-center justify-center bg-canvas dark:bg-black text-sm text-zinc-500">
        Loading shared resume...
      </div>
    );
  }

  if (errorState || !data) {
    const isGone = errorState?.status === 410;
    return (
      <div className="min-h-screen bg-canvas dark:bg-black text-ink dark:text-zinc-100 flex flex-col relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 opacity-0 dark:opacity-100 obsidian-glow"
        />
        <header className="relative z-10 h-16 border-b border-zinc-200 dark:border-white/[0.08] bg-white/80 dark:bg-black/80 backdrop-blur px-6 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2 font-semibold text-sm">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-black">
              <GitBranch className="h-3.5 w-3.5" />
            </span>
            BranchCV
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 dark:border-white/[0.14] text-zinc-600 dark:text-zinc-100"
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </header>

        <main className="relative z-10 flex-1 flex items-center justify-center px-4">
          <div className="max-w-md w-full rounded-2xl border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-[#0B0B0E] p-8 text-center space-y-3 shadow-2xl">
            <div className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-full bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <Clock className="h-5 w-5" />
            </div>
            <h1 className="font-display text-2xl text-zinc-950 dark:text-white">
              {isGone ? 'Share link is no longer active' : 'Share link not found'}
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {(errorState?.message || '').replace(/\.?$/, '.')} Ask the resume owner to generate a fresh review link.
            </p>
            <div className="pt-2">
              <Link
                to="/"
                className="inline-flex rounded-full bg-zinc-950 text-white dark:bg-white dark:text-black px-5 py-2 text-xs font-medium hover:opacity-90"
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
    <div className="h-[100dvh] flex flex-col bg-surface dark:bg-black text-ink dark:text-zinc-100 overflow-hidden">
      <header className="h-14 shrink-0 border-b border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#050507] px-3 sm:px-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Link
            to="/"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-black"
          >
            <GitBranch className="h-3.5 w-3.5" />
          </Link>
          <h1 className="text-xs sm:text-sm font-semibold truncate text-zinc-950 dark:text-white">
            {data.repo.title}
          </h1>
          <span className="hidden sm:inline-flex shrink-0 items-center gap-1 rounded-full border border-zinc-200 dark:border-white/[0.14] bg-zinc-50 dark:bg-white/[0.05] px-2.5 py-0.5 font-mono text-[11px] font-medium text-zinc-800 dark:text-zinc-200">
            {data.branch.name}
          </span>
          {data.commit && (
            <span className="hidden md:inline font-mono text-[11px] text-zinc-500">
              {data.commit.shortHash}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 sm:px-3 py-0.5 text-[10.5px] sm:text-[11px] font-medium border whitespace-nowrap ${
              canComment
                ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-zinc-200 dark:border-white/[0.12] bg-zinc-50 dark:bg-white/[0.04] text-zinc-600 dark:text-zinc-300'
            }`}
          >
            {canComment ? (
              <>
                <MessageSquare className="h-3 w-3" />
                <span className="hidden sm:inline">Reviewer Access</span>
                <span className="sm:hidden">Reviewer</span>
              </>
            ) : (
              <>
                <Eye className="h-3 w-3" />
                <span className="hidden sm:inline">View-Only Access</span>
                <span className="sm:hidden">View</span>
              </>
            )}
          </span>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-full border border-zinc-200 dark:border-white/[0.14] text-zinc-600 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      <div className="lg:hidden flex items-center border-b border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-[#050507] px-2 gap-1 shrink-0">
        {[
          { id: 'source', label: 'Source' },
          { id: 'preview', label: 'Preview' },
          { id: 'comments', label: `Comments (${(data.comments || []).length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setMobileTab(t.id);
              if (t.id === 'source' || t.id === 'preview') setViewMode(t.id);
            }}
            className={`relative flex-1 py-2 text-xs font-medium ${
              mobileTab === t.id ? 'text-zinc-950 dark:text-white' : 'text-zinc-500'
            }`}
          >
            {t.label}
            {mobileTab === t.id && (
              <span className="absolute inset-x-3 bottom-0 h-[1.5px] bg-zinc-950 dark:bg-white rounded-full" />
            )}
          </button>
        ))}
      </div>

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <section
          className={`${
            mobileTab !== 'comments' ? 'flex' : 'hidden'
          } lg:flex flex-1 min-w-0 min-h-0 flex-col lg:border-r border-zinc-200 dark:border-white/[0.08]`}
        >
          <div className="hidden lg:flex h-10 shrink-0 border-b border-zinc-200 dark:border-white/[0.08] bg-zinc-50/70 dark:bg-[#050507] px-3 items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setViewMode('source')}
                className={`relative inline-flex items-center gap-1.5 px-2.5 py-2.5 text-xs font-medium transition-colors ${
                  viewMode === 'source'
                    ? 'text-zinc-950 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                Line Source
                {viewMode === 'source' && (
                  <span className="absolute inset-x-1 bottom-0 h-[1.5px] bg-zinc-950 dark:bg-white rounded-full" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                className={`relative inline-flex items-center gap-1.5 px-2.5 py-2.5 text-xs font-medium transition-colors ${
                  viewMode === 'preview'
                    ? 'text-zinc-950 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                ATS Preview
                {viewMode === 'preview' && (
                  <span className="absolute inset-x-1 bottom-0 h-[1.5px] bg-zinc-950 dark:bg-white rounded-full" />
                )}
              </button>
            </div>

            {canComment && viewMode === 'source' && (
              <span className="hidden sm:inline text-[11px] text-zinc-500">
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

        <aside
          className={`${
            mobileTab === 'comments' ? 'block' : 'hidden'
          } lg:block h-full w-full lg:w-[380px] xl:w-[410px] shrink-0 min-h-0 overflow-hidden`}
        >
          <CommentsPanel
            comments={data.comments || []}
            loading={false}
            selectedLine={selectedLine}
            selectedLineText={selectedLineText}
            onSelectLine={(line) => {
              setSelectedLine(line);
              setViewMode('source');
              setMobileTab('source');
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
          className="fixed bottom-4 right-4 z-50 rounded-full border border-emerald-200 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950 px-4 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-200 shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
