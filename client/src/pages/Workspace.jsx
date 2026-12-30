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
  HelpCircle,
  History,
  MessageSquare,
  Moon,
  PanelLeft,
  RotateCcw,
  Save,
  Share2,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import api from '../api/axios';
import { useTheme } from '../context/ThemeContext';
import { extractMarkdownFromPdfFile } from '../utils/pdfImporter';
import { hasConflictMarkers, hasUnsavedDraft } from '../utils/draftGuards';
import BranchSidebar from '../components/BranchGraph/BranchSidebar';
import MarkdownEditor from '../components/Editor/MarkdownEditor';
import AtsPreview from '../components/Preview/AtsPreview';
import CommentsPanel from '../components/Comments/CommentsPanel';
import ShareModal from '../components/ShareModal/ShareModal';
import CheatSheetModal from '../components/Editor/CheatSheetModal';

export default function Workspace() {
  const { repoId } = useParams();
  const { isDark, toggleTheme } = useTheme();
  const activeBranchIdRef = useRef(null);
  const printRef = useRef(null);
  const pdfInputRef = useRef(null);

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
  const [restoreConfirmOpen, setRestoreConfirmOpen] = useState(false);
  const [restoringCommit, setRestoringCommit] = useState(false);
  const [importingPdf, setImportingPdf] = useState(false);

  const [syncing, setSyncing] = useState(false);
  const [pendingMergeParent, setPendingMergeParent] = useState(null);

  const [comments, setComments] = useState([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [postingComment, setPostingComment] = useState(false);
  const [applyingSuggestion, setApplyingSuggestion] = useState(false);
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
  const [cheatSheetOpen, setCheatSheetOpen] = useState(false);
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

  const isDirty = !isTimeTraveling && hasUnsavedDraft(draft, headContent, pendingMergeParent);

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
      setDraft('');
      setHeadContent('');
      setCommits([]);
      setComments([]);
      setViewingCommit(null);
      setViewingContent('');
      setPendingMergeParent(null);
      setCommitMessage('');
      setLoadingCommits(true);

      try {
        const historyRes = await api.get(`/repos/${repoId}/branches/${branch._id}/commits`);
        const { headCommitId } = historyRes.data.branch;
        const contentRes = headCommitId ? await api.get(`/commits/${headCommitId}`) : null;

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
        if (activeBranchIdRef.current !== branch._id) return;
        setPageError(err.response?.data?.error || 'Failed to load branch data. Reopen the repository to retry.');
      } finally {
        if (activeBranchIdRef.current === branch._id) setLoadingCommits(false);
      }
    },
    [repoId, loadComments]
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
        if (activeBranchIdRef.current !== activeBranch._id) return;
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
    setRestoreConfirmOpen(false);
    loadComments(activeBranch._id);
  };

  const handleRestoreCommit = async () => {
    if (!activeBranch || !viewingCommit) return;
    setRestoringCommit(true);
    try {
      const targetHash = viewingCommit.shortHash;
      const restoreMsg = `Restore ${targetHash}: ${viewingCommit.message}`.slice(0, 200);
      const res = await api.post(
        `/repos/${repoId}/branches/${activeBranch._id}/commits`,
        {
          content: viewingContent,
          message: restoreMsg,
          expectedHeadCommitId: activeBranch.headCommitId,
        }
      );

      const newCommit = res.data.commit;
      const updatedBranch = res.data.branch;
      setBranches((prev) => prev.map((b) => (b._id === updatedBranch._id ? updatedBranch : b)));
      setCommits((prev) => [newCommit, ...prev]);
      setHeadContent(viewingContent);
      setDraft(viewingContent);
      setViewingCommit(null);
      setViewingContent('');
      setPendingMergeParent(null);
      setCommitMessage('');
      setRestoreConfirmOpen(false);
      showToast('success', `Restored ${targetHash} as ${newCommit.shortHash}`);
      await loadComments(activeBranch._id);
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Could not restore commit.');
    } finally {
      setRestoringCommit(false);
    }
  };

  const handleSaveCommit = async (e) => {
    if (e) e.preventDefault();
    if (!activeBranch || isTimeTraveling) return;
    if (hasConflictMarkers(draft)) {
      showToast('error', 'Resolve all merge conflict markers before saving.');
      return;
    }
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

  const handleCreateBranch = (e) => {
    e.preventDefault();
    runWithDirtyGuard(createBranch);
  };

  const createBranch = async () => {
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
    if (!activeBranch || applyingSuggestion || isTimeTraveling) return;
    if (isDirty) {
      showToast('error', 'Save your draft before applying a suggestion.');
      return;
    }
    setApplyingSuggestion(true);
    try {
      const res = await api.post(`/comments/${commentId}/accept-suggestion`);
      if (activeBranchIdRef.current !== activeBranch._id) return;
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
    } finally {
      setApplyingSuggestion(false);
    }
  };

  const handleImportPdf = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeBranch || isTimeTraveling) return;
    setImportingPdf(true);
    try {
      const { markdown, pageCount, suggestedTemplate } = await extractMarkdownFromPdfFile(file);
      runWithDirtyGuard(() => {
        if (suggestedTemplate) {
          try {
            localStorage.setItem('branchcv-resume-template', suggestedTemplate);
            window.dispatchEvent(new Event('branchcv-template-change'));
          } catch {
            // Ignore storage failures.
          }
        }
        setDraft(markdown);
        setCommitMessage(`Import ${file.name}`.slice(0, 120));
        setRightTab('preview');
        setMobileView('editor');
        showToast(
          'success',
          `Imported ${file.name} (${pageCount} ${pageCount === 1 ? 'page' : 'pages'}${
            suggestedTemplate === 'latex' ? ', LaTeX style' : ''
          }). Review and Save Commit.`
        );
      });
    } catch (err) {
      showToast('error', err.message || 'Could not parse this PDF file.');
    } finally {
      setImportingPdf(false);
    }
  };

  if (loadingRepo || loadingCommits) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas dark:bg-black text-sm text-zinc-500">
        Loading workspace...
      </div>
    );
  }

  if (pageError || !repo) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas dark:bg-black px-4">
        <div className="max-w-md w-full rounded-2xl border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-[#0B0B0E] p-6 space-y-3 text-center">
          <p className="text-sm font-medium text-rose-700 dark:text-rose-400">
            {pageError || 'Repository not found'}
          </p>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-white/[0.14] px-4 py-1.5 text-sm hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] flex flex-col bg-surface dark:bg-black text-ink dark:text-zinc-100 overflow-hidden">
      <header className="no-print h-14 shrink-0 border-b border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#050507] px-2.5 sm:px-3 flex items-center justify-between gap-1.5 sm:gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Open branches and history"
            className="lg:hidden inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 dark:border-white/[0.12] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
          >
            <PanelLeft className="h-4 w-4" />
          </button>

          <Link
            to="/dashboard"
            title="Back to dashboard"
            className="hidden sm:inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>

          <h1 className="text-xs sm:text-sm font-semibold tracking-tight truncate text-zinc-950 dark:text-white">
            {repo.title}
          </h1>

          {activeBranch && (
            <span className="hidden sm:inline-flex shrink-0 items-center gap-1.5 rounded-full border border-zinc-200 dark:border-white/[0.14] bg-zinc-50 dark:bg-white/[0.05] px-2.5 py-0.5 font-mono text-[11px] font-medium text-zinc-800 dark:text-zinc-200">
              <GitBranch className="h-2.5 w-2.5" />
              {activeBranch.name}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <input
            ref={pdfInputRef}
            type="file"
            accept="application/pdf,.pdf"
            onChange={handleImportPdf}
            className="hidden"
          />
          <button
            type="button"
            disabled={importingPdf || isTimeTraveling}
            onClick={() => pdfInputRef.current?.click()}
            aria-label="Import PDF"
            title={isTimeTraveling ? 'Return to Latest to import a PDF' : 'Import PDF'}
            className="inline-flex h-8 w-8 xl:h-auto xl:w-auto items-center justify-center gap-1.5 rounded-full border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-white/[0.03] xl:px-3 xl:py-1 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.08] disabled:opacity-50 transition-colors"
          >
            <Upload className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">{importingPdf ? 'Importing...' : 'Import PDF'}</span>
          </button>

          <Link
            to={`/repo/${repoId}/compare?from=${encodeURIComponent(repo.defaultBranchName || 'main')}&to=${encodeURIComponent(activeBranch?.name || 'main')}`}
            aria-label="Compare"
            title="Compare"
            className="inline-flex h-8 w-8 sm:h-auto sm:w-auto items-center justify-center gap-1.5 rounded-full border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-white/[0.03] sm:px-3 sm:py-1 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.08] transition-colors"
          >
            <GitCompare className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Compare</span>
          </Link>

          <button
            type="button"
            onClick={() => setShareOpen(true)}
            aria-label="Share for Review"
            title="Share for Review"
            className="inline-flex h-8 w-8 md:h-auto md:w-auto items-center justify-center gap-1.5 rounded-full border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-white/[0.03] md:px-3 md:py-1 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.08] transition-colors"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Share for Review</span>
          </button>

          <button
            type="button"
            onClick={() => handleExportPdf()}
            aria-label="Export PDF"
            title="Export PDF"
            className="inline-flex h-8 w-8 md:h-auto md:w-auto items-center justify-center gap-1.5 rounded-full bg-zinc-950 text-white dark:bg-white dark:text-black md:px-3 md:py-1 text-xs font-medium hover:opacity-90 transition-opacity"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Export PDF</span>
          </button>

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

      <div className="no-print lg:hidden flex items-center border-b border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-[#050507] px-2 gap-1">
        {[
          { id: 'editor', label: 'Editor' },
          { id: 'preview', label: 'Preview' },
          { id: 'comments', label: `Comments (${openCommentTotal})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setMobileView(t.id)}
            className={`relative flex-1 py-2 text-xs font-medium ${
              mobileView === t.id
                ? 'text-zinc-950 dark:text-white'
                : 'text-zinc-500'
            }`}
          >
            {t.label}
            {mobileView === t.id && (
              <span className="absolute inset-x-3 bottom-0 h-[1.5px] bg-zinc-950 dark:bg-white rounded-full" />
            )}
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
            <div className="relative z-10 h-full shadow-2xl">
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
              className="flex-1 bg-black/60 backdrop-blur-sm"
            />
          </div>
        )}

        <section
          className={`no-print ${
            mobileView === 'editor' ? 'flex' : 'hidden'
          } lg:flex flex-col flex-1 min-w-0 min-h-0 border-r border-zinc-200 dark:border-white/[0.08]`}
        >
          {isTimeTraveling && viewingCommit && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-amber-50 dark:bg-amber-500/10 border-b border-amber-200 dark:border-amber-500/25 text-xs text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-2 min-w-0">
                <History className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  Viewing commit <code className="font-mono font-semibold">{viewingCommit.shortHash}</code>
                  {' '}({viewingCommit.isSnapshot ? 'SNAP' : 'DELTA'}, read-only): {viewingCommit.message}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {(viewingCommit.parentId || activeBranch?.headCommitId) && (
                  <Link
                    to={
                      viewingCommit.parentId
                        ? `/repo/${repoId}/compare?from=${viewingCommit.parentId}&to=${viewingCommit._id}`
                        : `/repo/${repoId}/compare?from=${viewingCommit._id}&to=${activeBranch.headCommitId}`
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-amber-300 dark:border-amber-500/40 bg-white dark:bg-black px-2.5 py-0.5 text-[11px] font-medium hover:bg-amber-100/60 dark:hover:bg-amber-500/20"
                  >
                    <GitCompare className="h-3 w-3" />
                    {viewingCommit.parentId ? 'View Diff' : 'Diff vs Latest'}
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setRestoreConfirmOpen(true)}
                  disabled={restoringCommit}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-600 text-white dark:bg-amber-400 dark:text-black px-2.5 py-0.5 text-[11px] font-medium hover:opacity-90 disabled:opacity-60"
                >
                  <RotateCcw className="h-3 w-3" />
                  Restore this commit
                </button>
                <button
                  type="button"
                  onClick={returnToLatest}
                  className="rounded-full border border-amber-300 dark:border-amber-500/40 bg-white dark:bg-black px-2.5 py-0.5 text-[11px] font-medium hover:bg-amber-100/60 dark:hover:bg-amber-500/20"
                >
                  Return to Latest
                </button>
              </div>
            </div>
          )}

          {pendingMergeParent && !isTimeTraveling && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-rose-50 dark:bg-rose-500/10 border-b border-rose-200 dark:border-rose-500/25 text-xs text-rose-900 dark:text-rose-200">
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
                className="shrink-0 rounded-full border border-rose-300 dark:border-rose-500/40 bg-white dark:bg-black px-2.5 py-0.5 text-[11px] font-medium"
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
              readOnly={isTimeTraveling || applyingSuggestion}
            selectedLine={selectedLine}
            onSelectLine={setSelectedLine}
            commentCounts={openCommentCounts}
          />

          <form
            onSubmit={handleSaveCommit}
            className="shrink-0 border-t border-zinc-200 dark:border-white/[0.08] bg-zinc-50/70 dark:bg-[#050507] px-2.5 sm:px-3 py-2 sm:py-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2"
          >
            <div className="shrink-0 hidden sm:flex items-center gap-1.5 text-[11px] font-mono">
              {isTimeTraveling ? (
                <span className="text-amber-700 dark:text-amber-400">read-only</span>
              ) : isDirty ? (
                <span className="rounded-full bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 px-2 py-0.5 font-sans font-medium">
                  Unsaved changes
                </span>
              ) : (
                <span className="text-zinc-500">L{selectedLine || 1} · clean</span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setCheatSheetOpen(true)}
              aria-label="Markdown cheat sheet"
              title="Formatting cheat sheet"
              className="shrink-0 inline-flex h-8 w-8 sm:h-7 sm:w-auto items-center justify-center gap-1 rounded-full border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-[#0B0B0E] sm:px-2.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Help</span>
            </button>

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
                isTimeTraveling ? 'Return to latest to commit changes' : 'Commit message...'
              }
              maxLength={200}
              className="flex-1 min-w-0 rounded-full border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-[#0B0B0E] px-3.5 py-2 sm:py-1.5 text-base sm:text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-zinc-400 dark:focus:border-white/35 disabled:opacity-60"
            />

            <button
              type="submit"
              disabled={isTimeTraveling || savingCommit || !isDirty}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-zinc-950 text-white dark:bg-white dark:text-black px-3.5 py-2 sm:py-1.5 text-xs font-medium hover:opacity-90 disabled:opacity-40 transition-opacity"
            >
              <Save className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{savingCommit ? 'Saving...' : 'Save Commit'}</span>
              <span className="sm:hidden">{savingCommit ? '...' : 'Commit'}</span>
            </button>
          </form>
        </section>

        <section
          className={`${
            mobileView !== 'editor' ? 'flex' : 'hidden'
          } lg:flex flex-col w-full lg:w-[42%] xl:w-[44%] shrink-0 min-h-0`}
        >
          <div className="no-print hidden lg:flex h-10 shrink-0 items-center border-b border-zinc-200 dark:border-white/[0.08] bg-zinc-50/70 dark:bg-[#050507] px-3 gap-1">
            <button
              type="button"
              onClick={() => setRightTab('preview')}
              className={`relative inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium transition-colors ${
                rightTab === 'preview'
                  ? 'text-zinc-950 dark:text-white'
                  : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              ATS Preview
              {rightTab === 'preview' && (
                <span className="absolute inset-x-1 bottom-0 h-[1.5px] bg-zinc-950 dark:bg-white rounded-full" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setRightTab('comments')}
              className={`relative inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium transition-colors ${
                rightTab === 'comments'
                  ? 'text-zinc-950 dark:text-white'
                  : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Comments
              {openCommentTotal > 0 && (
                <span className="rounded-full bg-zinc-200 dark:bg-white/[0.12] px-1.5 py-px font-mono text-[10px] text-zinc-900 dark:text-zinc-100">
                  {openCommentTotal}
                </span>
              )}
              {rightTab === 'comments' && (
                <span className="absolute inset-x-1 bottom-0 h-[1.5px] bg-zinc-950 dark:bg-white rounded-full" />
              )}
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-hidden">
            <div className={`h-full ${mobileView === 'preview' ? 'block' : 'hidden'} ${rightTab === 'preview' ? 'lg:block' : 'lg:hidden'}`}>
              <AtsPreview ref={printRef} content={displayedContent} />
            </div>
            <div className={`no-print h-full ${mobileView === 'comments' ? 'block' : 'hidden'} ${rightTab === 'comments' ? 'lg:block' : 'lg:hidden'}`}>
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
          className={`no-print fixed bottom-4 right-4 z-50 rounded-full border px-4 py-2 text-xs font-medium shadow-xl max-w-sm ${
            toast.type === 'error'
              ? 'border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950 text-rose-800 dark:text-rose-200'
              : toast.type === 'info'
              ? 'border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-[#111114] text-zinc-900 dark:text-zinc-100'
              : 'border-emerald-200 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200'
          }`}
        >
          {toast.message}
        </div>
      )}

      {newBranchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-[#0B0B0E] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-white/[0.08]">
              <h2 className="font-display text-lg text-zinc-950 dark:text-white">Create New Branch</h2>
              <button
                type="button"
                onClick={() => setNewBranchOpen(false)}
                aria-label="Close modal"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateBranch} className="p-5 space-y-3.5">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Forking from{' '}
                <code className="font-mono font-medium text-zinc-900 dark:text-zinc-100">
                  {activeBranch?.name}
                </code>{' '}
                (O(1) pointer, no duplicated content).
              </p>

              {branchError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{branchError}</p>
              )}

              <div>
                <label htmlFor="new-branch-name" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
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
                  className="w-full rounded-lg border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-black px-3 py-2 font-mono text-xs text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-zinc-400 dark:focus:border-white/35"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setNewBranchOpen(false)}
                  className="rounded-full border border-zinc-200 dark:border-white/[0.14] px-3.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingBranch}
                  className="rounded-full bg-zinc-950 text-white dark:bg-white dark:text-black px-4 py-1.5 text-xs font-medium hover:opacity-90 disabled:opacity-60"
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

      <CheatSheetModal isOpen={cheatSheetOpen} onClose={() => setCheatSheetOpen(false)} />

      {restoreConfirmOpen && viewingCommit && activeBranch && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-[#0B0B0E] shadow-2xl p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg text-zinc-950 dark:text-white">
                Restore commit <code className="font-mono text-base">{viewingCommit.shortHash}</code>?
              </h2>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                This saves a new commit on <code className="font-mono">{activeBranch.name}</code> with the content from{' '}
                <span className="font-medium text-zinc-700 dark:text-zinc-200">{viewingCommit.message}</span>. Your existing history stays safe.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={restoringCommit}
                onClick={() => setRestoreConfirmOpen(false)}
                className="rounded-full border border-zinc-200 dark:border-white/[0.14] px-3.5 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.06] disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={restoringCommit}
                onClick={handleRestoreCommit}
                className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 text-white dark:bg-white dark:text-black px-4 py-1.5 text-xs font-medium hover:opacity-90 disabled:opacity-60"
              >
                <RotateCcw className="h-3 w-3" />
                {restoringCommit ? 'Restoring...' : 'Restore commit'}
              </button>
            </div>
          </div>
        </div>
      )}

      {discardAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-[#0B0B0E] shadow-2xl p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg text-zinc-950 dark:text-white">Discard unsaved changes?</h2>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                You have uncommitted edits on <code className="font-mono">{activeBranch?.name}</code>. Save a commit first or discard them to continue.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDiscardAction(null)}
                className="rounded-full border border-zinc-200 dark:border-white/[0.14] px-3.5 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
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
                className="rounded-full bg-rose-600 text-white px-4 py-1.5 text-xs font-medium hover:bg-rose-700"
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
