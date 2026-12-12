import { useState, useEffect, useRef, ChangeEvent } from 'react';
import { Inbox, Upload, FileText, Mail, MessageSquare, Calendar, CheckCircle, Sparkles, Eye, Download, AlertTriangle, Play, Trash, Link2, AlertOctagon, Copy } from 'lucide-react';
import { api, CVInboxItem, Attachment, InboxMessage } from '../lib/apiClient';
import { UnmatchedDocumentsQueue } from './UnmatchedDocumentsQueue';

interface Props {
  onNavigateToCandidate?: (candidateId: string) => void;
}

const DEFAULT_DAYS = 30;

export function CVInbox({ onNavigateToCandidate }: Props) {
  const [cvs, setCvs] = useState<CVInboxItem[]>([]);
  const [stats, setStats] = useState({ total: 0, extracted: 0, processing: 0, queued: 0, errors: 0, needsReview: 0 });
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activePollsRef = useRef<Set<string>>(new Set());
  const [activeView, setActiveView] = useState<'inbox' | 'unmatched'>('inbox');
  const [unmatchedCount, setUnmatchedCount] = useState<number>(0);
  const [days, setDays] = useState<number>(DEFAULT_DAYS);
  const [hideRepeats, setHideRepeats] = useState<boolean>(false);

  const sinceDate = () => {
    if (days <= 0) return undefined; // all time
    const d = new Date();
    d.setDate(d.getDate() - days);
    return d.toISOString();
  };

  const genExternalId = () => {
    if (typeof crypto !== 'undefined' && (crypto as any).randomUUID) {
      return (crypto as any).randomUUID();
    }
    return `web-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  };

  useEffect(() => {
    loadData().catch(() => {});
    api.getUnmatchedDocuments({ limit: 1 })
      .then(r => setUnmatchedCount(r.total))
      .catch(() => {});
  }, [days]);

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      // Run items fetch and accurate stats in parallel
      const since = sinceDate();
      const [result, statsResp] = await Promise.all([
        api.getCvInboxItems({ limit: 200, since }),
        api.getCvInboxStats(since).catch(() => null),
      ]);
      const items = result.items;
      setCvs(items);

      // Use /stats endpoint for accurate KPI counts (not limited by the 200-row page)
      if (statsResp) {
        const processing = items.filter(i => i.status === 'processing').length;
        const queued = items.filter(i => i.status === 'queued').length;
        const errors = items.filter(i => i.status === 'error').length;
        const needsReview = items.filter(i => i.status === 'needs_review').length;
        setStats({
          total: statsResp.total,
          extracted: statsResp.extracted,
          processing,
          queued,
          errors,
          needsReview: statsResp.needs_review ?? needsReview,
        });
      } else {
        // Fallback: compute from loaded items only
        const extracted = items.filter(i => i.status === 'extracted').length;
        const processing = items.filter(i => i.status === 'processing').length;
        const queued = items.filter(i => i.status === 'queued').length;
        const errors = items.filter(i => i.status === 'error').length;
        const needsReview = items.filter(i => i.status === 'needs_review').length;
        setStats({ total: result.total, extracted, processing, queued, errors, needsReview });
      }

    } catch (e: any) {
      // Fallback to legacy N+1 approach if new endpoint not yet deployed
      try {
        await loadDataLegacy();
      } catch {
        setError(e?.message || 'Failed to load CV inbox');
      }
    } finally {
      setLoading(false);
    }
  }

  // Legacy fallback loader (kept for compatibility during deploy transition)
  async function loadDataLegacy() {
    const { messages } = await api.listInboxMessages({ limit: 100, offset: 0 });
    const allAttachmentsArrays = await Promise.all(
      messages.map((m) => api.listAttachments(m.id).catch(() => [] as Attachment[]))
    );
    const items: CVInboxItem[] = [];
    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      const atts = allAttachmentsArrays[i] || [];
      for (const a of atts) {
        const resolvedCandidateId = a.candidate_id || a.linked_candidate_id;
        items.push({
          id: a.id,
          messageId: msg.id,
          fileName: a.file_name || 'Attachment',
          source: msg.source,
          senderName: (msg.payload?.sender_name || 'Unknown'),
          senderContact: (msg.payload?.sender_contact || 'Unknown'),
          receivedAt: msg.received_at || new Date().toISOString(),
          candidateId: resolvedCandidateId || null,
          status: resolvedCandidateId ? 'extracted' : 'queued',
        });
      }
    }
    const hydrated = await Promise.all(
      items.map(async (cv) => {
        if (cv.candidateId) return cv;
        try {
          const job = await api.getParsingJobByAttachment(cv.id);
          if (!job) return cv;
          // If job finished but no candidate was linked → needs_review
          const resolvedStatus = job.status === 'extracted'
            ? 'needs_review'
            : (job.status as CVInboxItem['status']);
          return { ...cv, jobId: job.id, status: resolvedStatus };
        } catch { return cv; }
      })
    );
    setCvs(hydrated);
    const total = hydrated.length;
    setStats({
      total,
      extracted: hydrated.filter(i => i.status === 'extracted').length,
      processing: hydrated.filter(i => i.status === 'processing').length,
      queued: hydrated.filter(i => i.status === 'queued').length,
      errors: hydrated.filter(i => i.status === 'error').length,
      needsReview: hydrated.filter(i => i.status === 'needs_review').length,
    });
  }

  async function pollJob(jobId: string, attachmentId: string) {
    let attempts = 0;
    const maxAttempts = 60;
    let stopped = false;
    let timeoutId: number | undefined;
    let delayMs = 2000;
    const maxDelayMs = 10000;
    let resolveDone: (() => void) | null = null;
    const donePromise = new Promise<void>((resolve) => { resolveDone = resolve; });

    const stop = () => {
      stopped = true;
      if (timeoutId) window.clearTimeout(timeoutId);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibilityChange);
      if (resolveDone) resolveDone();
    };

    const schedule = () => {
      if (stopped) return;
      timeoutId = window.setTimeout(() => { void tick(); }, delayMs);
    };

    const onVisibilityChange = () => {
      if (stopped || (typeof document !== 'undefined' && document.hidden)) return;
      delayMs = 2000;
      void tick();
    };

    const tick = async () => {
      if (stopped || (typeof document !== 'undefined' && document.hidden)) return;
      attempts += 1;
      try {
        const job = await api.getParsingJob(jobId);
        if (job.status === 'extracted') {
          stop();
          setCvs(prev => prev.map(cv => cv.id === attachmentId ? { ...cv, status: 'extracted' } : cv));
          await loadData();
          return;
        }
        if (job.status === 'failed') {
          stop();
          setCvs(prev => prev.map(cv => cv.id === attachmentId ? { ...cv, status: 'error', jobError: job.error_message || 'Parsing failed' } : cv));
          return;
        }
        setCvs(prev => prev.map(cv => cv.id === attachmentId ? { ...cv, status: job.status as CVInboxItem['status'] } : cv));
      } catch (e: any) {
        stop();
        setCvs(prev => prev.map(cv => cv.id === attachmentId ? { ...cv, status: 'error', jobError: `Status check failed: ${e?.message || 'unknown'}` } : cv));
        return;
      }
      if (attempts >= maxAttempts) {
        stop();
        setCvs(prev => prev.map(cv => cv.id === attachmentId ? { ...cv, status: 'error', jobError: 'Processing timeout' } : cv));
        return;
      }
      delayMs = Math.min(Math.round(delayMs * 1.5), maxDelayMs);
      schedule();
    };

    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibilityChange);
    await tick();
    return donePromise;
  }

  const startAutoPolling = (items: CVInboxItem[]) => {
    for (const cv of items) {
      if ((cv.status === 'queued' || cv.status === 'processing') && cv.jobId) {
        if (activePollsRef.current.has(cv.jobId)) continue;
        activePollsRef.current.add(cv.jobId);
        void (async () => {
          try { await pollJob(cv.jobId as string, cv.id); }
          finally { activePollsRef.current.delete(cv.jobId as string); }
        })();
      }
    }
  };

  useEffect(() => {
    if (!cvs.length) return;
    startAutoPolling(cvs);
  }, [cvs]);

  const toBase64 = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve((reader.result as string).split(',').pop() || '');
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });

  const handleManualUploadClick = () => fileInputRef.current?.click();

  const handleManualUploadFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const base64 = await toBase64(file);
      const message = await api.createInboxMessage({
        source: 'web',
        status: 'received',
        received_at: new Date().toISOString(),
        external_message_id: genExternalId(),
        payload: { sender_name: 'Manual Upload', sender_contact: 'web' },
      });
      const uploadResult = await api.uploadAttachment(message.id, {
        file_base64: base64,
        file_name: file.name,
        mime_type: file.type || 'application/octet-stream',
        attachment_type: 'cv',
        storage_bucket: 'documents',
        storage_path: `inbox/${file.name}`,
      });
      const attachment = uploadResult.attachment;
      const jobId = uploadResult.job_id || undefined;
      const status = (uploadResult.status as CVInboxItem['status'] | undefined) || 'queued';
      const newCv: CVInboxItem = {
        id: attachment.id,
        messageId: message.id,
        fileName: attachment.file_name || file.name,
        source: 'web',
        senderName: 'Manual Upload',
        senderContact: 'web',
        receivedAt: new Date().toISOString(),
        candidateId: attachment.candidate_id || null,
        jobId,
        status,
      };
      setCvs(prev => [newCv, ...prev]);
      if (jobId) await pollJob(jobId, attachment.id);
    } catch (e: any) {
      setError(e?.message || 'Manual upload failed');
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const handleDelete = async (attachmentId: string) => {
    if (!window.confirm('Delete this CV from inbox?')) return;
    setError(null);
    const previous = cvs;
    setCvs(prev => prev.filter(cv => cv.id !== attachmentId));
    try {
      await api.deleteAttachment(attachmentId);
    } catch (e: any) {
      setError(e?.message || 'Failed to delete CV');
      setCvs(previous);
    }
  };

  const handleRetry = (cvId: string) => {
    setCvs(prev => prev.map(cv => cv.id === cvId ? { ...cv, status: 'processing', jobError: undefined } : cv));
    void (async () => {
      try {
        const res = await api.retryParsing(cvId);
        const jobId = res.job_id;
        setCvs(prev => prev.map(cv => cv.id === cvId ? { ...cv, jobId, status: res.status as CVInboxItem['status'] } : cv));
        await pollJob(jobId, cvId);
      } catch (e: any) {
        setCvs(prev => prev.map(cv => cv.id === cvId ? { ...cv, status: 'error', jobError: `Retry failed: ${e?.message || 'unknown error'}` } : cv));
      }
    })();
  };

  const handleProcess = (attachmentId: string) => {
    handleRetry(attachmentId);
  };

  const handleViewCandidate = (candidateId: string) => {
    if (onNavigateToCandidate) {
      onNavigateToCandidate(candidateId);
    } else {
      // Fallback: navigate via URL
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'candidates');
      url.searchParams.set('candidateId', candidateId);
      window.history.pushState({}, '', url.toString());
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  // Filter includes 'queued' as part of 'processing' tab (matching what the badge counts)
  const statusCVs = filterStatus === 'all'
    ? cvs
    : filterStatus === 'processing'
    ? cvs.filter(cv => cv.status === 'processing' || cv.status === 'queued')
    : filterStatus === 'needs_review'
    ? cvs.filter(cv => cv.status === 'needs_review')
    : cvs.filter(cv => cv.status === filterStatus);
  // Hiding repeats keeps each person's newest CV.
  const olderCopies = statusCVs.filter(cv => cv.repeat && !cv.repeat.isLatest).length;
  const filteredCVs = hideRepeats ? statusCVs.filter(cv => !cv.repeat || cv.repeat.isLatest) : statusCVs;

  const displayStats = {
    total: stats.total,
    processing: stats.processing + stats.queued,
    extracted: stats.extracted,
    errors: stats.errors,
    needsReview: stats.needsReview,
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-3xl">CV Inbox</h1>
          <p className="text-gray-600 mt-1">Automatic AI extraction - CVs become candidates instantly</p>
        </div>
        <div className="flex items-center gap-3">
          {/* Date range selector */}
          <select
            value={days}
            onChange={e => setDays(parseInt(e.target.value, 10))}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-700"
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
            <option value={0}>All time</option>
          </select>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.doc,.docx,.txt,.rtf"
            className="hidden"
            onChange={handleManualUploadFile}
          />
          <button
            onClick={handleManualUploadClick}
            disabled={uploading}
            className={`bg-blue-600 text-white px-6 py-3 rounded-lg transition-colors flex items-center gap-2 shadow-lg ${uploading ? 'opacity-70 cursor-not-allowed' : 'hover:bg-blue-700'}`}
          >
            <Upload className="w-5 h-5" />
            {uploading ? 'Uploading...' : 'Upload CV'}
          </button>
        </div>
      </div>

      {/* View switcher */}
      <div className="flex gap-2 border-b border-gray-200 pb-1 overflow-x-auto">
        <button
          onClick={() => setActiveView('inbox')}
          className={`flex items-center gap-2 px-4 py-2 rounded-t-lg text-sm font-medium transition-colors ${
            activeView === 'inbox' ? 'bg-white border border-b-white border-gray-200 text-blue-700 -mb-px z-10 shadow-sm' : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          <Inbox size={15} />
          CV Inbox
        </button>
        <button
          onClick={() => setActiveView('unmatched')}
          className={`flex items-center gap-2 px-4 py-2 rounded-t-lg text-sm font-medium transition-colors ${
            activeView === 'unmatched' ? 'bg-white border border-b-white border-gray-200 text-amber-600 -mb-px z-10 shadow-sm' : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          <Link2 size={15} />
          Unmatched Queue
          {unmatchedCount > 0 && (
            <span className="px-1.5 py-0.5 bg-amber-500 text-white text-xs font-bold rounded-full min-w-[20px] text-center">{unmatchedCount}</span>
          )}
        </button>
      </div>

      {activeView === 'unmatched' ? (
        <UnmatchedDocumentsQueue onLinked={() => setUnmatchedCount(prev => Math.max(0, prev - 1))} />
      ) : (
        <>
          {/* Stats Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
            <div className="bg-gradient-to-br from-gray-500 to-gray-600 rounded-xl p-4 shadow-lg text-white transition-all hover:scale-105">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm opacity-90">Total CVs</span>
                <Inbox className="w-6 h-6 opacity-80" />
              </div>
              <div className="text-3xl font-bold">{displayStats.total.toLocaleString()}</div>
              <div className="text-xs opacity-75 mt-2">{days > 0 ? `Last ${days} days` : 'All time'}</div>
            </div>
            <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl p-4 shadow-lg text-white transition-all hover:scale-105">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm opacity-90">Processing / Queued</span>
                <Sparkles className="w-6 h-6 opacity-80 animate-pulse" />
              </div>
              <div className="text-3xl font-bold">{displayStats.processing}</div>
              <div className="text-xs opacity-75 mt-2">AI extracting now...</div>
            </div>
            <div className="bg-gradient-to-br from-green-500 to-green-600 rounded-xl p-4 shadow-lg text-white transition-all hover:scale-105">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm opacity-90">Extracted</span>
                <CheckCircle className="w-6 h-6 opacity-80" />
              </div>
              <div className="text-3xl font-bold">{displayStats.extracted}</div>
              <div className="text-xs opacity-75 mt-2">Now candidates</div>
            </div>
            <div className="bg-gradient-to-br from-red-500 to-red-600 rounded-xl p-4 shadow-lg text-white transition-all hover:scale-105">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm opacity-90">Errors</span>
                <AlertTriangle className="w-6 h-6 opacity-80" />
              </div>
              <div className="text-3xl font-bold">{displayStats.errors}</div>
              <div className="text-xs opacity-75 mt-2">Need manual fix</div>
            </div>
            <div
              className={`rounded-xl p-4 shadow-lg text-white transition-all hover:scale-105 cursor-pointer col-span-2 sm:col-span-1 ${
                displayStats.needsReview > 0
                  ? 'bg-gradient-to-br from-amber-500 to-orange-600 ring-2 ring-amber-300'
                  : 'bg-gradient-to-br from-amber-400 to-amber-500'
              }`}
              onClick={() => setFilterStatus('needs_review')}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm opacity-90">Needs Review</span>
                <AlertOctagon className="w-6 h-6 opacity-80" />
              </div>
              <div className="text-3xl font-bold">{displayStats.needsReview}</div>
              <div className="text-xs opacity-75 mt-2">
                {displayStats.needsReview > 0 ? 'Action required → click to view' : 'All clear'}
              </div>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
            <div className="flex items-center gap-2 flex-nowrap overflow-x-auto pb-1 sm:flex-wrap">
              {[
                { key: 'all', label: 'All', count: cvs.length },
                { key: 'processing', label: 'Processing / Queued', count: cvs.filter(c => c.status === 'processing' || c.status === 'queued').length },
                { key: 'extracted', label: 'Extracted', count: cvs.filter(c => c.status === 'extracted').length },
                { key: 'needs_review', label: 'Needs Review', count: cvs.filter(c => c.status === 'needs_review').length },
                { key: 'error', label: 'Errors', count: cvs.filter(c => c.status === 'error').length },
              ].map(tab => (
                <button
                  key={tab.key}
                  onClick={() => setFilterStatus(tab.key)}
                  className={`px-5 py-2.5 rounded-lg transition-all font-medium whitespace-nowrap ${
                    filterStatus === tab.key
                      ? tab.key === 'extracted' ? 'bg-gradient-to-r from-green-600 to-green-700 text-white shadow-lg'
                        : tab.key === 'error' ? 'bg-gradient-to-r from-red-600 to-red-700 text-white shadow-lg'
                        : tab.key === 'needs_review' ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-lg'
                        : 'bg-gradient-to-r from-blue-600 to-blue-700 text-white shadow-lg'
                      : tab.key === 'needs_review' && tab.count > 0
                      ? 'bg-amber-100 text-amber-800 hover:bg-amber-200 font-semibold ring-1 ring-amber-400'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {tab.label} <span className="ml-1 opacity-75">({tab.count})</span>
                </button>
              ))}
            </div>
            {(olderCopies > 0 || hideRepeats) && (
              <label className="inline-flex items-center gap-2 mt-3 text-sm text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hideRepeats}
                  onChange={e => setHideRepeats(e.target.checked)}
                  className="w-4 h-4 rounded border-gray-300"
                />
                Show only the newest CV of each person ({olderCopies} older {olderCopies === 1 ? 'copy' : 'copies'} {hideRepeats ? 'hidden' : 'shown'})
              </label>
            )}
            {days > 0 && (
              <p className="text-xs text-gray-400 mt-2">Showing last {days} days · {cvs.length} CVs loaded · {displayStats.total.toLocaleString()} total</p>
            )}
          </div>

          {/* CV List */}
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            {loading && <div className="px-4 py-3 text-sm text-gray-600 border-b border-gray-100">Loading inbox...</div>}
            {error && <div className="px-4 py-3 text-sm text-red-600 border-b border-red-100 bg-red-50">{error}</div>}
            {/* Column headers — desktop only */}
            <div className="hidden lg:grid lg:grid-cols-[minmax(0,2.5fr)_minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto] gap-x-4 px-4 py-3 bg-gray-50 border-b border-gray-200 text-xs uppercase tracking-wider text-gray-500 font-semibold">
              <div>CV / File</div>
              <div>Source</div>
              <div>Sender</div>
              <div>Received</div>
              <div>Status</div>
              <div>Actions</div>
            </div>
            <div className="divide-y divide-gray-100">
              {filteredCVs.map((cv) => (
                <div
                  key={cv.id}
                  className={`px-4 py-3 transition-colors ${cv.status === 'needs_review' ? 'bg-amber-50 hover:bg-amber-100' : 'hover:bg-gray-50'}`}
                >
                  {/* Card row — stacks on mobile, grid on desktop */}
                  <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[minmax(0,2.5fr)_minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto] lg:gap-x-4 lg:items-center">

                    {/* CV Details */}
                    <div className="flex items-start gap-3 min-w-0">
                      <div className={`w-9 h-9 flex-shrink-0 rounded-lg flex items-center justify-center ${
                        (cv.status === 'processing' || cv.status === 'queued') ? 'bg-blue-100 animate-pulse' :
                        cv.status === 'extracted' ? 'bg-green-100' :
                        cv.status === 'needs_review' ? 'bg-amber-100' : 'bg-red-100'
                      }`}>
                        <FileText className={`w-4 h-4 ${
                          (cv.status === 'processing' || cv.status === 'queued') ? 'text-blue-600' :
                          cv.status === 'extracted' ? 'text-green-600' :
                          cv.status === 'needs_review' ? 'text-amber-600' : 'text-red-600'
                        }`} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-gray-900 text-sm break-words leading-snug">{cv.fileName}</p>
                        {cv.status === 'error' && cv.jobError && (
                          <p className="text-xs text-red-600 mt-0.5 leading-snug">{cv.jobError}</p>
                        )}
                        {/* Source + sender shown inline on mobile (below filename) */}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 lg:hidden">
                          <span className="flex items-center gap-1 text-xs">
                            {(cv.source === 'whatsapp' || cv.source === 'WhatsApp') && <><MessageSquare className="w-3 h-3 text-green-600" /><span className="text-green-700 font-medium">WhatsApp</span></>}
                            {(cv.source === 'email' || cv.source === 'hostinger-imap') && <><Mail className="w-3 h-3 text-blue-600" /><span className="text-blue-700 font-medium">Email</span></>}
                            {cv.source === 'web' && <><Upload className="w-3 h-3 text-purple-600" /><span className="text-purple-700 font-medium">Web</span></>}
                            {!['whatsapp', 'WhatsApp', 'email', 'hostinger-imap', 'web'].includes(cv.source) && <span className="text-gray-500">{cv.source}</span>}
                          </span>
                          <span className="text-xs text-gray-600 font-medium">{cv.senderName || 'Unknown'}</span>
                          {cv.senderContact && <span className="text-xs text-gray-400">{cv.senderContact}</span>}
                          <span className="flex items-center gap-1 text-xs text-gray-400">
                            <Calendar className="w-3 h-3" />
                            {cv.receivedAt ? new Date(cv.receivedAt).toLocaleString() : '-'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Source — desktop only */}
                    <div className="hidden lg:flex items-center gap-1.5">
                      {(cv.source === 'whatsapp' || cv.source === 'WhatsApp') && <><MessageSquare className="w-4 h-4 text-green-600" /><span className="text-sm text-green-700 font-medium">WhatsApp</span></>}
                      {(cv.source === 'email' || cv.source === 'hostinger-imap') && <><Mail className="w-4 h-4 text-blue-600" /><span className="text-sm text-blue-700 font-medium">Email</span></>}
                      {cv.source === 'web' && <><Upload className="w-4 h-4 text-purple-600" /><span className="text-sm text-purple-700 font-medium">Web Form</span></>}
                      {!['whatsapp', 'WhatsApp', 'email', 'hostinger-imap', 'web'].includes(cv.source) && <span className="text-sm text-gray-500">{cv.source}</span>}
                    </div>

                    {/* Sender — desktop only */}
                    <div className="hidden lg:block min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{cv.senderName || 'Unknown'}</p>
                      <p className="text-xs text-gray-500 truncate">{cv.senderContact || '-'}</p>
                      {cv.senderContactNote && <p className="text-xs text-amber-700 mt-0.5 truncate">{cv.senderContactNote}</p>}
                    </div>

                    {/* Received — desktop only */}
                    <div className="hidden lg:flex items-center gap-1.5 text-sm text-gray-500">
                      <Calendar className="w-4 h-4 flex-shrink-0" />
                      <span className="text-xs">{cv.receivedAt ? new Date(cv.receivedAt).toLocaleString() : '-'}</span>
                    </div>

                    {/* Status */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(cv.status === 'processing' || cv.status === 'queued') && (
                        <span className="px-2.5 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-medium flex items-center gap-1">
                          <Sparkles className="w-3 h-3 animate-spin" />
                          {cv.status === 'queued' ? 'Queued' : 'Processing...'}
                        </span>
                      )}
                      {cv.status === 'extracted' && (
                        <span className="px-2.5 py-1 bg-green-100 text-green-700 rounded-full text-xs font-medium flex items-center gap-1">
                          <CheckCircle className="w-3 h-3" />
                          Extracted
                        </span>
                      )}
                      {cv.status === 'needs_review' && (
                        <span className="px-2.5 py-1 bg-amber-100 text-amber-800 rounded-full text-xs font-semibold flex items-center gap-1 ring-1 ring-amber-400">
                          <AlertOctagon className="w-3 h-3" />
                          Needs Review
                        </span>
                      )}
                      {cv.status === 'error' && (
                        <span className="px-2.5 py-1 bg-red-100 text-red-700 rounded-full text-xs font-medium flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          Error
                        </span>
                      )}
                      {cv.repeat?.isRepeat && (
                        <span className="px-2.5 py-1 bg-purple-100 text-purple-700 rounded-full text-xs font-medium flex items-center gap-1">
                          <Copy className="w-3 h-3" />
                          Repeat
                        </span>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {cv.status === 'extracted' && cv.candidateId && (
                        <button
                          onClick={() => handleViewCandidate(cv.candidateId!)}
                          className="px-3 py-1.5 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center gap-1.5 text-xs font-medium"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">View Candidate</span>
                          <span className="sm:hidden">View</span>
                        </button>
                      )}
                      {cv.status === 'needs_review' && (
                        <button
                          onClick={() => handleProcess(cv.id)}
                          className="px-3 py-1.5 bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition-colors flex items-center gap-1.5 text-xs font-medium"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Re-process
                        </button>
                      )}
                      {(cv.status === 'queued' || cv.status === 'error') && (
                        <button
                          onClick={() => handleProcess(cv.id)}
                          className="px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-1.5 text-xs font-medium"
                        >
                          <Play className="w-3.5 h-3.5" />
                          {cv.status === 'error' ? 'Retry' : 'Process'}
                        </button>
                      )}
                      <button
                        className="p-1.5 text-gray-500 hover:bg-gray-100 rounded-lg transition-colors"
                        title="Download"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(cv.id)}
                        className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        title="Delete CV"
                      >
                        <Trash className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {cv.repeat?.isRepeat && (
                    <p className="mt-1.5 text-xs pl-12 text-purple-700">
                      {cv.repeat.sameFileAsEarlier ? 'Same file as before. ' : ''}
                      {cv.repeat.timesReceived} CVs came for this person, the first on {new Date(cv.repeat.firstReceivedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}. All are on one profile.
                    </p>
                  )}

                  {/* Review reason — shown below the row when present */}
                  {cv.reviewReason && cv.reviewReason !== '-' && (
                    <p className={`mt-1.5 text-xs pl-12 ${cv.status === 'needs_review' ? 'text-amber-800 font-medium' : 'text-gray-500'}`}>
                      {cv.reviewReason}
                    </p>
                  )}
                </div>
              ))}
              {!loading && filteredCVs.length === 0 && (
                <div className="px-6 py-10 text-center text-gray-400 text-sm">
                  No CVs found for the current filter.
                </div>
              )}
            </div>
          </div>

          {/* How It Works */}
          <div className="bg-gradient-to-r from-blue-50 to-purple-50 rounded-lg p-6 border border-blue-200">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 bg-blue-600 rounded-lg flex items-center justify-center text-white flex-shrink-0">
                <Sparkles className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <h3 className="font-semibold text-gray-900 mb-2">🤖 Fully Automatic AI Processing</h3>
                <p className="text-sm text-gray-700 mb-4">
                  When a CV arrives from WhatsApp, Email, or Web Form, our AI automatically:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 text-sm mb-4">
                  {['Reads the CV file', 'Extracts all data', 'Creates candidate profile', 'Flags if needs review'].map((step, i) => (
                    <div key={i} className="flex items-center gap-2 text-gray-700">
                      <div className="w-6 h-6 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-semibold">{i + 1}</div>
                      {step}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
