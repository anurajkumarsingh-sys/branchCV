import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useReactToPrint } from 'react-to-print';
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  FileText,
  GitBranch,
  GitCompare,
  History,
  MessageSquare,
  Moon,
  PanelLeft,
  Save,
  Share2,
  Sun,
  X,
} from 'lucide-react';
import api from '../api/axios';
import { useTheme } from '../context/ThemeContext';
import BranchSidebar from '../components/BranchGraph/BranchSidebar';
import MarkdownEditor from '../components/Editor/MarkdownEditor';
import AtsPreview from '../components/Preview/AtsPreview';
import CommentsPanel from '../components/Comments/CommentsPanel';
import ShareModal from '../components/ShareModal/ShareModal';

export default function Workspace() {
  const { repoId } = useParams();
  const { isDark, toggleTheme } = useTheme();
  const activeBranchIdRef = useRef(null);
  const printRef = useRef(null);

  const [repo, setRepo] = useState(null);
  const [branches, setBranches] = useState([]);
  const [activeBranchId, setActiveBranchId] = useState(null);
  const [commits, setCommits] = useState([]);
  const [loadingRepo, setLoadingRepo] = useState(true);
  const [loadingCommits, setLoadingCommits] = useState(false);
  const [pageError, setPageError] = useState('');

  const [headContent, setHeadContent] = useState('');
  const [draft, setDraft] = useState('');
  const [viewingCommit, setViewingCommit] = useState(null);
  const [viewingContent, setViewingContent] = useState('');
  const [commitMessage, setCommitMessage] = useState('');
  const [savingCommit, setSavingCommit] = useState(false);

  const [syncing, setSyncing] = useState(false);
  const [pendingMergeParent, setPendingMergeParent] = useState(null);

  const [comments, setComments] = useState([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [postingComment, setPostingComment] = useState(false);
  const [selectedLine, setSelectedLine] = useState(1);

  const [rightTab, setRightTab] = useState('preview');
  const [mobileView, setMobileView] = useState('editor');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [newBranchOpen, setNewBranchOpen] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');
  const [creatingBranch, setCreatingBranch] = useState(false);
  const [branchError, setBranchError] = useState('');

  const [discardAction, setDiscardAction] = useState(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const activeBranch = useMemo(
    () => branches.find((b) => b._id === activeBranchId) || null,
    [branches, activeBranchId]
  );

  const isTimeTraveling = Boolean(
    viewingCommit && activeBranch && viewingCommit._id !== activeBranch.headCommitId
  );

  const isDirty = !isTimeTraveling && (draft !== headContent || Boolean(pendingMergeParent));

  const displayedContent = isTimeTraveling ? viewingContent : draft;

  const displayedLines = useMemo(() => {
    if (displayedContent === '') return [''];
    return displayedContent.split('\n');
  }, [displayedContent]);

  const selectedLineText =
    selectedLine && selectedLine >= 1 && selectedLine <= displayedLines.length
      ? displayedLines[selectedLine - 1]
      : '';

  const openCommentCounts = useMemo(() => {
    const map = {};
    for (const c of comments) {
      if (c.status === 'open') {
        map[c.lineNumber] = (map[c.lineNumber] || 0) + 1;
      }
    }
    return map;
  }, [comments]);

  const openCommentTotal = useMemo(
    () => comments.filter((c) => c.status === 'open').length,
    [comments]
  );

  const safeTitle = useMemo(() => {
    const repoPart = (repo?.title || 'Resume').replace(/[^a-zA-Z0-9_-]+/g, '_');
    const branchPart = (activeBranch?.name || 'main').replace(/[^a-zA-Z0-9_-]+/g, '_');
    return `${repoPart}_${branchPart}`;
  }, [repo?.title, activeBranch?.name]);

  const handleExportPdf = useReactToPrint({
    contentRef: printRef,
    documentTitle: safeTitle,
  });

  const loadComments = useCallback(
    async (branchId, commitId = null) => {
      if (!branchId) return;
      setLoadingComments(true);
      try {
        const query = commitId ? `?commitId=${commitId}` : '';
        const res = await api.get(`/repos/${repoId}/branches/${branchId}/comments${query}`);
        if (activeBranchIdRef.current !== branchId) return;
        setComments(res.data.comments || []);
      } catch (err) {
        showToast('error', err.response?.data?.error || 'Could not load comments.');
      } finally {
        if (activeBranchIdRef.current === branchId) setLoadingComments(false);
      }
    },
    [repoId, showToast]
  );

  const loadBranchState = useCallback(
    async (branch) => {
      if (!branch) return;
      activeBranchIdRef.current = branch._id;
      setActiveBranchId(branch._id);
      setViewingCommit(null);
      setViewingContent('');
      setPendingMergeParent(null);
      setCommitMessage('');
      setLoadingCommits(true);

      try {
        const [historyRes, contentRes] = await Promise.all([
          api.get(`/repos/${repoId}/branches/${branch._id}/commits`),
          branch.headCommitId ? api.get(`/commits/${branch.headCommitId}`) : Promise.resolve(null),
        ]);

        if (activeBranchIdRef.current !== branch._id) return;

        const nextCommits = historyRes.data.commits || [];
        setCommits(nextCommits);
        setBranches((prev) =>
          prev.map((b) => (b._id === branch._id ? { ...b, ...historyRes.data.branch } : b))
        );

        const text = contentRes?.data?.content ?? '';
        setHeadContent(text);
        setDraft(text);
        setSelectedLine(1);
        await loadComments(branch._id);
      } catch (err) {
        showToast('error', err.response?.data?.error || 'Failed to load branch data.');
      } finally {
        if (activeBranchIdRef.current === branch._id) setLoadingCommits(false);
      }
    },
    [repoId, loadComments, showToast]
  );

  useEffect(() => {
    let active = true;
    setLoadingRepo(true);
    setPageError('');

    api
      .get(`/repos/${repoId}`)
      .then((res) => {
        if (!active) return;
        const fetchedRepo = res.data.repo;
        const fetchedBranches = res.data.branches || [];
        setRepo(fetchedRepo);
        setBranches(fetchedBranches);

        const initial =
          fetchedBranches.find((b) => b.name === fetchedRepo.defaultBranchName) ||
          fetchedBranches[0];
        if (initial) {
          loadBranchState(initial);
        }
      })
      .catch((err) => {
        if (!active) return;
        setPageError(err.response?.data?.error || 'Could not open this repository.');
      })
      .finally(() => {
        if (active) setLoadingRepo(false);
      });

    return () => {
      active = false;
    };
  }, [repoId, loadBranchState]);

  const runWithDirtyGuard = (action) => {
    if (isDirty) {
      setDiscardAction(() => action);
      return;
    }
    action();
  };

  const handleSelectBranch = (branchId) => {
    if (branchId === activeBranchId) return;
    const target = branches.find((b) => b._id === branchId);
    if (!target) return;
    runWithDirtyGuard(() => {
      setMobileSidebarOpen(false);
      loadBranchState(target);
    });
  };

  const handleSelectCommit = (commit) => {
    if (!activeBranch) return;
    if (commit._id === activeBranch.headCommitId) {
      setViewingCommit(null);
      setViewingContent('');
      setMobileSidebarOpen(false);
      loadComments(activeBranch._id);
      return;
    }

    runWithDirtyGuard(async () => {
      setMobileSidebarOpen(false);
      try {
        const res = await api.get(`/commits/${commit._id}`);
        setViewingCommit(res.data.commit);
        setViewingContent(res.data.content ?? '');
        loadComments(activeBranch._id, commit._id);
      } catch (err) {
        showToast('error', err.response?.data?.error || 'Failed to load commit snapshot.');
      }
    });
  };

  const returnToLatest = () => {
    if (!activeBranch) return;
    setViewingCommit(null);
    setViewingContent('');
    loadComments(activeBranch._id);
  };

  const handleSaveCommit = async (e) => {
    if (e) e.preventDefault();
    if (!activeBranch || isTimeTraveling) return;
    const msg = commitMessage.trim();
    if (!msg) {
      showToast('error', 'Enter a short commit message before saving.');
      return;
    }

    setSavingCommit(true);
    try {
      const payload = {
        content: draft,
        message: msg,
        expectedHeadCommitId: activeBranch.headCommitId,
      };
      if (pendingMergeParent) {
        payload.secondParentId = pendingMergeParent.commitId;
      }

      const res = await api.post(
        `/repos/${repoId}/branches/${activeBranch._id}/commits`,
        payload
      );

      const newCommit = res.data.commit;
      const updatedBranch = res.data.branch;
      setBranches((prev) => prev.map((b) => (b._id === updatedBranch._id ? updatedBranch : b)));
      setCommits((prev) => [newCommit, ...prev]);
      setHeadContent(draft);
      setCommitMessage('');
      setPendingMergeParent(null);
      showToast(
        'success',
        `Saved ${newCommit.shortHash} (${newCommit.isSnapshot ? 'SNAPSHOT' : 'DELTA'})`
      );
      await loadComments(activeBranch._id);
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Could not save commit.');
    } finally {
      setSavingCommit(false);
    }
  };

  const handleCreateBranch = async (e) => {
    e.preventDefault();
    setBranchError('');
    const name = newBranchName.trim();
    if (!name || !activeBranch) return;

    setCreatingBranch(true);
    try {
      const res = await api.post(`/repos/${repoId}/branches`, {
        name,
        sourceBranchId: activeBranch._id,
      });
      const created = res.data.branch;
      setBranches((prev) => [...prev, created]);
      setNewBranchOpen(false);
      setNewBranchName('');
      showToast('success', `Created branch "${created.name}" from ${activeBranch.name}`);
      await loadBranchState(created);
    } catch (err) {
      setBranchError(err.response?.data?.error || 'Could not create branch.');
    } finally {
      setCreatingBranch(false);
    }
  };

  const handleSyncParent = () => {
    if (!activeBranch) return;
    runWithDirtyGuard(async () => {
      setSyncing(true);
      try {
        const res = await api.post(
          `/repos/${repoId}/branches/${activeBranch._id}/sync-parent`,
          {}
        );

        if (res.data.status === 'up-to-date') {
          showToast('info', res.data.message);
          return;
        }

        if (res.data.status === 'conflict') {
          setViewingCommit(null);
          setDraft(res.data.mergedContent);
          setPendingMergeParent({
            branchName: res.data.parentBranchName,
            commitId: res.data.parentHeadCommitId,
            conflictCount: res.data.conflicts?.length || 1,
          });
          setCommitMessage(`Resolve sync conflicts from ${res.data.parentBranchName}`);
          showToast(
            'error',
            `Merge conflict with ${res.data.parentBranchName}. Resolve markers and Save Commit.`
          );
          return;
        }

        const updatedBranch = res.data.branch;
        setBranches((prev) => prev.map((b) => (b._id === updatedBranch._id ? updatedBranch : b)));
        setCommits((prev) => [res.data.commit, ...prev]);
        setHeadContent(res.data.content);
        setDraft(res.data.content);
        setViewingCommit(null);
        setPendingMergeParent(null);
        showToast('success', `Synced cleanly from ${res.data.parentBranchName}`);
        await loadComments(activeBranch._id);
      } catch (err) {
        showToast('error', err.response?.data?.error || 'Could not sync from parent branch.');
      } finally {
        setSyncing(false);
      }
    });
  };

  const cancelPendingMerge = () => {
    setDraft(headContent);
    setPendingMergeParent(null);
    setCommitMessage('');
  };

  const handleAddComment = async ({ lineNumber, body, suggestedText }) => {
    if (!activeBranch) return;
    setPostingComment(true);
    try {
      const payload = { lineNumber, body, suggestedText };
      if (isTimeTraveling && viewingCommit) {
        payload.commitId = viewingCommit._id;
      }
      await api.post(`/repos/${repoId}/branches/${activeBranch._id}/comments`, payload);
      await loadComments(activeBranch._id, isTimeTraveling ? viewingCommit?._id : null);
      showToast('success', `Comment anchored on line ${lineNumber}`);
    } finally {
      setPostingComment(false);
    }
  };

  const handleToggleResolve = async (commentId) => {
    try {
      const res = await api.patch(`/comments/${commentId}/resolve`);
      const updated = res.data.comment;
      setComments((prev) =>
        prev.map((c) => (c._id === commentId ? { ...c, status: updated.status } : c))
      );
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Could not update comment status.');
    }
  };

  const handleAcceptSuggestion = async (commentId) => {
    if (!activeBranch) return;
    try {
      const res = await api.post(`/comments/${commentId}/accept-suggestion`);
      const { commit, branch: updatedBranch, content, appliedLineNumber } = res.data;
      setBranches((prev) => prev.map((b) => (b._id === updatedBranch._id ? updatedBranch : b)));
      setCommits((prev) => [commit, ...prev]);
      setHeadContent(content);
      setDraft(content);
      setViewingCommit(null);
      await loadComments(activeBranch._id);
      showToast('success', `Applied suggestion on line ${appliedLineNumber} (${commit.shortHash})`);
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Could not apply suggestion.');
    }
  };

  if (loadingRepo) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas dark:bg-canvas-dark text-sm text-ink-muted dark:text-ink-dark-muted">
        Loading workspace...
      </div>
    );
  }

  if (pageError || !repo) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas dark:bg-canvas-dark px-4">
        <div className="max-w-md w-full rounded-lg border border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark p-6 space-y-3 text-center">
          <p className="text-sm font-medium text-rose-700 dark:text-rose-400">
            {pageError || 'Repository not found'}
          </p>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-md border border-subtle dark:border-subtle-dark px-3 py-1.5 text-sm hover:bg-canvas dark:hover:bg-canvas-dark"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-surface dark:bg-canvas-dark text-ink dark:text-ink-dark overflow-hidden">
      <header className="no-print h-12 shrink-0 border-b border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark px-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Open branches and history"
            className="lg:hidden inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-subtle dark:border-subtle-dark text-ink-muted dark:text-ink-dark-muted hover:bg-canvas dark:hover:bg-canvas-dark"
          >
            <PanelLeft className="h-4 w-4" />
          </button>

          <Link
            to="/dashboard"
            title="Back to dashboard"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-muted dark:text-ink-dark-muted hover:text-ink dark:hover:text-ink-dark hover:bg-canvas dark:hover:bg-canvas-dark"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>

          <h1 className="text-sm font-semibold tracking-tight truncate">{repo.title}</h1>

          {activeBranch && (
            <span className="hidden sm:inline-flex shrink-0 items-center gap-1 rounded-full border border-branch-border dark:border-branch-dark-border bg-branch-bg dark:bg-branch-dark-bg px-2 py-0.5 font-mono text-[11px] font-medium text-branch-text dark:text-branch-dark-text">
              <GitBranch className="h-2.5 w-2.5" />
              {activeBranch.name}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Link
            to={`/repo/${repoId}/compare?from=${encodeURIComponent(repo.defaultBranchName || 'main')}&to=${encodeURIComponent(activeBranch?.name || 'main')}`}
            className="inline-flex items-center gap-1.5 rounded-md border border-subtle dark:border-subtle-dark px-2.5 py-1 text-xs font-medium hover:bg-canvas dark:hover:bg-canvas-dark transition-colors"
          >
            <GitCompare className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Compare</span>
          </Link>

          <button
            type="button"
            onClick={() => setShareOpen(true)}
            aria-label="Share for Review"
            title="Share for Review"
            className="inline-flex items-center gap-1.5 rounded-md border border-subtle dark:border-subtle-dark px-2.5 py-1 text-xs font-medium hover:bg-canvas dark:hover:bg-canvas-dark transition-colors"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Share for Review</span>
          </button>

          <button
            type="button"
            onClick={() => handleExportPdf()}
            aria-label="Export PDF"
            title="Export PDF"
            className="inline-flex items-center gap-1.5 rounded-md border border-subtle dark:border-subtle-dark px-2.5 py-1 text-xs font-medium hover:bg-canvas dark:hover:bg-canvas-dark transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Export PDF</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-subtle dark:border-subtle-dark text-ink-muted dark:text-slate-100 hover:bg-canvas dark:hover:bg-canvas-dark"
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      <div className="no-print lg:hidden flex items-center border-b border-subtle dark:border-subtle-dark bg-canvas dark:bg-surface-dark px-2 py-1.5 gap-1">
        {[
          { id: 'editor', label: 'Editor' },
          { id: 'preview', label: 'Preview' },
          { id: 'comments', label: `Comments (${openCommentTotal})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setMobileView(t.id)}
            className={`flex-1 rounded px-2 py-1 text-xs font-medium ${
              mobileView === t.id
                ? 'bg-surface dark:bg-canvas-dark border border-subtle dark:border-subtle-dark text-ink dark:text-ink-dark'
                : 'text-ink-muted dark:text-ink-dark-muted'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        <div className="no-print hidden lg:flex h-full">
          <BranchSidebar
            branches={branches}
            activeBranch={activeBranch}
            onSelectBranch={handleSelectBranch}
            onOpenNewBranch={() => {
              setNewBranchName('');
              setBranchError('');
              setNewBranchOpen(true);
            }}
            onSyncParent={handleSyncParent}
            syncing={syncing}
            commits={commits}
            activeCommitId={isTimeTraveling ? viewingCommit?._id : activeBranch?.headCommitId}
            onSelectCommit={handleSelectCommit}
            loadingCommits={loadingCommits}
          />
        </div>

        {mobileSidebarOpen && (
          <div className="lg:hidden fixed inset-0 z-40 flex">
            <div className="relative z-10 h-full shadow-xl">
              <BranchSidebar
                branches={branches}
                activeBranch={activeBranch}
                onSelectBranch={handleSelectBranch}
                onOpenNewBranch={() => {
                  setMobileSidebarOpen(false);
                  setNewBranchName('');
                  setBranchError('');
                  setNewBranchOpen(true);
                }}
                onSyncParent={handleSyncParent}
                syncing={syncing}
                commits={commits}
                activeCommitId={isTimeTraveling ? viewingCommit?._id : activeBranch?.headCommitId}
                onSelectCommit={handleSelectCommit}
                loadingCommits={loadingCommits}
              />
            </div>
            <button
              type="button"
              aria-label="Close sidebar"
              onClick={() => setMobileSidebarOpen(false)}
              className="flex-1 bg-slate-900/40 dark:bg-black/60"
            />
          </div>
        )}

        <section
          className={`no-print ${
            mobileView === 'editor' ? 'flex' : 'hidden'
          } lg:flex flex-col flex-1 min-w-0 min-h-0 border-r border-subtle dark:border-subtle-dark`}
        >
          {isTimeTraveling && viewingCommit && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-amber-50 dark:bg-amber-500/10 border-b border-amber-200 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-2 min-w-0">
                <History className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  Viewing commit <code className="font-mono font-semibold">{viewingCommit.shortHash}</code>
                  {' '}({viewingCommit.isSnapshot ? 'SNAP' : 'DELTA'}, read-only): {viewingCommit.message}
                </span>
              </div>
              <button
                type="button"
                onClick={returnToLatest}
                className="shrink-0 rounded border border-amber-300 dark:border-amber-500/40 bg-white dark:bg-canvas-dark px-2.5 py-1 text-[11px] font-medium hover:bg-amber-100/60 dark:hover:bg-amber-500/20"
              >
                Return to Latest
              </button>
            </div>
          )}

          {pendingMergeParent && !isTimeTraveling && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-rose-50 dark:bg-rose-500/10 border-b border-rose-200 dark:border-rose-500/30 text-xs text-rose-900 dark:text-rose-200">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {pendingMergeParent.conflictCount} sync conflict
                  {pendingMergeParent.conflictCount > 1 ? 's' : ''} with{' '}
                  <code className="font-mono">{pendingMergeParent.branchName}</code>. Remove{' '}
                  <code className="font-mono">&lt;&lt;&lt;&lt;&lt;&lt;&lt;</code> markers and Save Commit.
                </span>
              </div>
              <button
                type="button"
                onClick={cancelPendingMerge}
                className="shrink-0 rounded border border-rose-300 dark:border-rose-500/40 bg-white dark:bg-canvas-dark px-2 py-0.5 text-[11px] font-medium"
              >
                Cancel Merge
              </button>
            </div>
          )}

          <MarkdownEditor
            value={displayedContent}
            onChange={(val) => {
              if (!isTimeTraveling) setDraft(val);
            }}
            readOnly={isTimeTraveling}
            selectedLine={selectedLine}
            onSelectLine={setSelectedLine}
            commentCounts={openCommentCounts}
          />

          <form
            onSubmit={handleSaveCommit}
            className="shrink-0 border-t border-subtle dark:border-subtle-dark bg-canvas dark:bg-surface-dark px-3 py-2 flex flex-wrap sm:flex-nowrap items-center gap-2"
          >
            <div className="shrink-0 flex items-center gap-1.5 text-[11px] font-mono">
              {isTimeTraveling ? (
                <span className="text-amber-700 dark:text-amber-400">read-only</span>
              ) : isDirty ? (
                <span className="rounded bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 px-1.5 py-0.5 font-sans font-medium">
                  Unsaved changes
                </span>
              ) : (
                <span className="text-ink-muted dark:text-ink-dark-muted">
                  L{selectedLine || 1} · clean
                </span>
              )}
            </div>

            <input
              type="text"
              value={commitMessage}
              disabled={isTimeTraveling}
              onChange={(e) => setCommitMessage(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !isTimeTraveling) {
                  handleSaveCommit(e);
                }
              }}
              placeholder={
                isTimeTraveling
                  ? 'Return to latest to commit changes'
                  : 'Commit message...'
              }
              maxLength={200}
              className="flex-1 min-w-[160px] rounded-md border border-subtle dark:border-subtle-dark bg-surface dark:bg-canvas-dark px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40 disabled:opacity-60"
            />

            <button
              type="submit"
              disabled={isTimeTraveling || savingCommit || !isDirty}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-md bg-ink text-white dark:bg-ink-dark dark:text-canvas-dark px-3 py-1.5 text-xs font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              <Save className="h-3.5 w-3.5" />
              {savingCommit ? 'Saving...' : 'Save Commit'}
            </button>
          </form>
        </section>

        <section
          className={`${
            mobileView !== 'editor' ? 'flex' : 'hidden'
          } lg:flex flex-col w-full lg:w-[42%] xl:w-[44%] shrink-0 min-h-0`}
        >
          <div className="no-print hidden lg:flex h-9 shrink-0 items-center border-b border-subtle dark:border-subtle-dark bg-canvas dark:bg-surface-dark px-2 gap-1">
            <button
              type="button"
              onClick={() => setRightTab('preview')}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                rightTab === 'preview'
                  ? 'bg-surface dark:bg-canvas-dark border border-subtle dark:border-subtle-dark text-ink dark:text-ink-dark'
                  : 'border border-transparent text-ink-muted dark:text-ink-dark-muted hover:text-ink dark:hover:text-ink-dark'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              ATS Preview
            </button>

            <button
              type="button"
              onClick={() => setRightTab('comments')}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                rightTab === 'comments'
                  ? 'bg-surface dark:bg-canvas-dark border border-subtle dark:border-subtle-dark text-ink dark:text-ink-dark'
                  : 'border border-transparent text-ink-muted dark:text-ink-dark-muted hover:text-ink dark:hover:text-ink-dark'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Comments
              {openCommentTotal > 0 && (
                <span className="rounded-full bg-branch-bg dark:bg-branch-dark-bg px-1.5 py-px font-mono text-[10px] text-branch-text dark:text-branch-dark-text">
                  {openCommentTotal}
                </span>
              )}
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-hidden">
            <div className={`h-full ${(mobileView === 'preview' && 'block lg:hidden') || ''} ${rightTab === 'preview' ? 'lg:block' : 'lg:hidden'}`}>
              <AtsPreview ref={printRef} content={displayedContent} />
            </div>
            <div className={`no-print h-full ${(mobileView === 'comments' && 'block lg:hidden') || ''} ${rightTab === 'comments' ? 'lg:block' : 'lg:hidden'}`}>
              <CommentsPanel
                comments={comments}
                loading={loadingComments}
                selectedLine={selectedLine}
                selectedLineText={selectedLineText}
                onSelectLine={(line) => setSelectedLine(line)}
                onAddComment={handleAddComment}
                onToggleResolve={handleToggleResolve}
                onAcceptSuggestion={handleAcceptSuggestion}
                canAddComment={Boolean(activeBranch)}
                canManageComments
                canAcceptSuggestion={!isTimeTraveling}
                submitting={postingComment}
              />
            </div>
          </div>
        </section>
      </div>

      {toast && (
        <div
          role="status"
          className={`no-print fixed bottom-4 right-4 z-50 rounded-lg border px-3.5 py-2.5 text-xs font-medium shadow-lg max-w-sm ${
            toast.type === 'error'
              ? 'border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950 text-rose-800 dark:text-rose-200'
              : toast.type === 'info'
              ? 'border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark text-ink dark:text-ink-dark'
              : 'border-emerald-200 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200'
          }`}
        >
          {toast.message}
        </div>
      )}

      {newBranchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 dark:bg-black/65 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl border border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-subtle dark:border-subtle-dark">
              <h2 className="text-sm font-semibold">Create New Branch</h2>
              <button
                type="button"
                onClick={() => setNewBranchOpen(false)}
                aria-label="Close modal"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-muted hover:bg-canvas dark:hover:bg-canvas-dark"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateBranch} className="p-4 space-y-3">
              <p className="text-xs text-ink-muted dark:text-ink-dark-muted">
                Forking from{' '}
                <code className="font-mono font-medium text-branch-text dark:text-branch-dark-text">
                  {activeBranch?.name}
                </code>{' '}
                (O(1) pointer, no duplicated content).
              </p>

              {branchError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{branchError}</p>
              )}

              <div>
                <label htmlFor="new-branch-name" className="block text-xs font-medium text-ink-muted dark:text-ink-dark-muted mb-1">
                  Branch name
                </label>
                <input
                  id="new-branch-name"
                  type="text"
                  required
                  autoFocus
                  pattern="^[a-zA-Z0-9._\/\-]+$"
                  value={newBranchName}
                  onChange={(e) => setNewBranchName(e.target.value)}
                  placeholder="sde-backend"
                  className="w-full rounded-md border border-subtle dark:border-subtle-dark bg-surface dark:bg-canvas-dark px-3 py-1.5 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setNewBranchOpen(false)}
                  className="rounded-md border border-subtle dark:border-subtle-dark px-3 py-1.5 text-xs font-medium hover:bg-canvas dark:hover:bg-canvas-dark"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingBranch}
                  className="rounded-md bg-ink text-white dark:bg-ink-dark dark:text-canvas-dark px-3 py-1.5 text-xs font-medium hover:opacity-90 disabled:opacity-60"
                >
                  {creatingBranch ? 'Creating...' : 'Create branch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ShareModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        repoId={repoId}
        branches={branches}
        activeBranch={activeBranch}
      />

      {discardAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 dark:bg-black/65 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl border border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark shadow-xl p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold">Discard unsaved changes?</h2>
              <p className="mt-1 text-xs text-ink-muted dark:text-ink-dark-muted">
                You have uncommitted edits on <code className="font-mono">{activeBranch?.name}</code>. Save a commit first or discard them to continue.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDiscardAction(null)}
                className="rounded-md border border-subtle dark:border-subtle-dark px-3 py-1.5 text-xs font-medium hover:bg-canvas dark:hover:bg-canvas-dark"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = discardAction;
                  setDiscardAction(null);
                  setPendingMergeParent(null);
                  fn();
                }}
                className="rounded-md bg-rose-600 text-white px-3 py-1.5 text-xs font-medium hover:bg-rose-700"
              >
                Discard &amp; continue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
