import { useCallback, useEffect, useState } from 'react';
import { Ban, Check, Copy, Link2, X } from 'lucide-react';
import api from '../../api/axios';

const DURATION_OPTIONS = [
  { value: '24h', label: '24 Hours' },
  { value: '7d', label: '7 Days' },
  { value: '30d', label: '30 Days' },
];

function formatExpiry(dateValue) {
  const d = new Date(dateValue);
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ShareModal({ isOpen, onClose, repoId, branches = [], activeBranch }) {
  const [branchId, setBranchId] = useState(activeBranch?._id || '');
  const [role, setRole] = useState('reviewer');
  const [duration, setDuration] = useState('7d');

  const [shares, setShares] = useState([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [error, setError] = useState('');
  const [latestCreatedUrl, setLatestCreatedUrl] = useState('');

  useEffect(() => {
    if (isOpen && activeBranch?._id) {
      setBranchId(activeBranch._id);
    }
  }, [isOpen, activeBranch?._id]);

  const fetchShares = useCallback(async () => {
    if (!repoId) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/repos/${repoId}/shares`);
      setShares(res.data.shares || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not load share links.');
    } finally {
      setLoading(false);
    }
  }, [repoId]);

  useEffect(() => {
    if (isOpen) {
      setLatestCreatedUrl('');
      fetchShares();
    }
  }, [isOpen, fetchShares]);

  if (!isOpen) return null;

  const buildFullUrl = (token) => `${window.location.origin}/share/${token}`;

  const handleCopy = async (id, url) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      const input = document.createElement('input');
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setCreating(true);
    try {
      const res = await api.post(`/repos/${repoId}/share`, {
        branchId: branchId || activeBranch?._id,
        role,
        duration,
      });
      const created = res.data.shareLink;
      setShares((prev) => [created, ...prev]);
      const fullUrl = buildFullUrl(created.token);
      setLatestCreatedUrl(fullUrl);
      await handleCopy(created._id, fullUrl);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not generate share link.');
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (shareId) => {
    setRevokingId(shareId);
    setError('');
    try {
      await api.delete(`/shares/${shareId}`);
      setShares((prev) =>
        prev.map((s) => (s._id === shareId ? { ...s, isRevoked: true } : s))
      );
    } catch (err) {
      setError(err.response?.data?.error || 'Could not revoke share link.');
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-[#0B0B0E] shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-white/[0.08]">
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-zinc-500 dark:text-zinc-300" />
            <h2 id="share-modal-title" className="font-display text-lg text-zinc-950 dark:text-white">
              Share for Peer Review
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share modal"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/[0.08]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-5 scrollbar-thin">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label htmlFor="share-branch" className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Branch
                </label>
                <select
                  id="share-branch"
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-zinc-200 dark:border-white/[0.12] bg-zinc-50 dark:bg-black px-2.5 font-mono text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-400 dark:focus:border-white/35"
                >
                  {branches.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="share-role" className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Access
                </label>
                <select
                  id="share-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="h-9 w-full rounded-lg border border-zinc-200 dark:border-white/[0.12] bg-zinc-50 dark:bg-black px-2.5 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-400 dark:focus:border-white/35"
                >
                  <option value="reviewer">Reviewer</option>
                  <option value="view">View-Only</option>
                </select>
              </div>

              <div>
                <label htmlFor="share-duration" className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Expires in
                </label>
                <select
                  id="share-duration"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  className="h-9 w-full rounded-lg border border-zinc-200 dark:border-white/[0.12] bg-zinc-50 dark:bg-black px-2.5 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-400 dark:focus:border-white/35"
                >
                  {DURATION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={creating}
              className="w-full rounded-full bg-zinc-950 text-white dark:bg-white dark:text-black py-2 text-xs font-medium hover:opacity-90 disabled:opacity-60 transition-opacity"
            >
              {creating ? 'Generating link...' : 'Generate & Copy Share Link'}
            </button>
          </form>

          {latestCreatedUrl && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/[0.08] p-3.5 space-y-2">
              <p className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                Link ready — send it to your senior or peer on WhatsApp:
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={latestCreatedUrl}
                  className="flex-1 min-w-0 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-white dark:bg-black px-2.5 py-1 font-mono text-[11px] text-zinc-900 dark:text-zinc-100"
                />
                <button
                  type="button"
                  onClick={() => handleCopy('latest', latestCreatedUrl)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-300 dark:border-emerald-500/40 px-3 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100/70 dark:hover:bg-emerald-500/20"
                >
                  {copiedId === 'latest' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedId === 'latest' ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
              Existing Share Links ({shares.length})
            </h3>

            {loading ? (
              <p className="text-xs text-zinc-500 py-3">Loading links...</p>
            ) : shares.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4 border border-dashed border-zinc-200 dark:border-white/[0.12] rounded-xl text-center">
                No share links generated yet.
              </p>
            ) : (
              <div className="space-y-2">
                {shares.map((share) => {
                  const inactive = share.isRevoked || share.isExpired;
                  const url = buildFullUrl(share.token);

                  return (
                    <div
                      key={share._id}
                      className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 text-xs ${
                        inactive
                          ? 'border-zinc-200 dark:border-white/[0.06] bg-zinc-50/70 dark:bg-black/40 opacity-65'
                          : 'border-zinc-200 dark:border-white/[0.1] bg-zinc-50 dark:bg-[#050507]'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-white/[0.05] px-2 py-px font-mono text-[10px] text-zinc-800 dark:text-zinc-200">
                            {share.branchName}
                          </span>
                          <span
                            className={`rounded-full px-2 py-px text-[10px] font-medium ${
                              share.role === 'reviewer'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                : 'bg-zinc-200/70 text-zinc-700 dark:bg-white/[0.08] dark:text-zinc-300'
                            }`}
                          >
                            {share.role === 'reviewer' ? 'Reviewer' : 'View-Only'}
                          </span>
                          {share.isRevoked ? (
                            <span className="rounded-full bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300 px-2 py-px text-[10px] font-medium">
                              Revoked
                            </span>
                          ) : share.isExpired ? (
                            <span className="rounded-full bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 px-2 py-px text-[10px] font-medium">
                              Expired
                            </span>
                          ) : null}
                        </div>
                        <p className="font-mono text-[10px] text-zinc-500 truncate">
                          /share/{share.token.slice(0, 14)}… · expires {formatExpiry(share.expiresAt)}
                        </p>
                      </div>

                      {!inactive && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopy(share._id, url)}
                            className="inline-flex items-center gap-1 rounded-full border border-zinc-200 dark:border-white/[0.14] bg-white dark:bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.1]"
                          >
                            {copiedId === share._id ? (
                              <Check className="h-3 w-3 text-emerald-500" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            {copiedId === share._id ? 'Copied' : 'Copy'}
                          </button>
                          <button
                            type="button"
                            disabled={revokingId === share._id}
                            onClick={() => handleRevoke(share._id)}
                            className="inline-flex items-center gap-1 rounded-full border border-rose-200 dark:border-rose-500/30 px-2.5 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/10 disabled:opacity-60"
                          >
                            <Ban className="h-3 w-3" />
                            Revoke
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
