import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  Flag,
  Lock,
  Mic,
  PenLine,
  Play,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  Upload,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SECTION_LABELS, SECTIONS, type SectionId } from '@shared/timetable.js';
import { useApp } from '../../context/AppContext';
import {
  apiFetch,
  pickText,
  type AnalyticsSummary,
  type BackupRecord,
  type CommentMessage,
  type CommentThread,
  type OnlineAdmin,
  type ScheduledContentBundle,
} from '../../lib/api';
import { RippleButton } from '../UI';
import { VoiceRecorder } from '../VoiceRecorder';

function playSubtleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  } catch {
    // AudioContext blocked until interaction
  }
}

// =========================================================================
// 1. COMMENTS INBOX TAB (Permission: comments)
// =========================================================================
export const CommentsInboxTab: React.FC<{ onUnreadCountChange?: (n: number) => void }> = ({
  onUnreadCountChange,
}) => {
  const { lang, admin, meta, socket, showToast } = useApp();
  const [threads, setThreads] = useState<CommentThread[]>([]);
  const [onlineAdmins, setOnlineAdmins] = useState<OnlineAdmin[]>([]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('school_admin_sound_v1') !== '0';
    } catch {
      return true;
    }
  });

  // Filters
  const [statusFilter, setStatusFilter] = useState('');
  const [targetTypeFilter, setTargetTypeFilter] = useState('');
  const [sectionFilter, setSectionFilter] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [searchQ, setSearchQ] = useState('');

  // Selected thread
  const [selectedThread, setSelectedThread] = useState<CommentThread | null>(null);
  const [messages, setMessages] = useState<CommentMessage[]>([]);
  const [replyMode, setReplyMode] = useState<'text' | 'voice'>('text');
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  // Takeover & Mute dialogs
  const [confirmTakeover, setConfirmTakeover] = useState(false);
  const [showMuteModal, setShowMuteModal] = useState(false);
  const [muteHours, setMuteHours] = useState(24);
  const [muteReasonAr, setMuteReasonAr] = useState('');
  const [muteReasonEn, setMuteReasonEn] = useState('');

  const loadThreads = useCallback(async () => {
    const qs = new URLSearchParams();
    if (statusFilter) qs.set('status', statusFilter);
    if (targetTypeFilter) qs.set('targetType', targetTypeFilter);
    if (sectionFilter) qs.set('section', sectionFilter);
    if (unreadOnly) qs.set('unread', 'true');
    if (flaggedOnly) qs.set('flagged', 'true');
    if (searchQ.trim()) qs.set('q', searchQ.trim());

    try {
      const res = await apiFetch<{ items: CommentThread[]; unreadCount: number }>(
        `/api/v1/admin/comments?${qs.toString()}`
      );
      setThreads(res.items || []);
      onUnreadCountChange?.(res.unreadCount || 0);
    } catch {
      setThreads([]);
    }
  }, [statusFilter, targetTypeFilter, sectionFilter, unreadOnly, flaggedOnly, searchQ, onUnreadCountChange]);

  const loadOnlineAdmins = useCallback(async () => {
    try {
      const res = await apiFetch<{ items: OnlineAdmin[] }>('/api/v1/admin/online-admins', {
        silentProgress: true,
      });
      setOnlineAdmins(res.items || []);
    } catch {
      // ignore
    }
  }, []);

  const loadThreadDetail = useCallback(async (threadId: string) => {
    try {
      const res = await apiFetch<{ thread: CommentThread; messages: CommentMessage[] }>(
        `/api/v1/admin/comments/${threadId}`
      );
      setSelectedThread(res.thread);
      setMessages(res.messages || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(loadThreads, 150);
    return () => window.clearTimeout(timer);
  }, [loadThreads]);

  useEffect(() => {
    loadOnlineAdmins();
  }, [loadOnlineAdmins]);

  useEffect(() => {
    if (!socket) return;
    socket.emit('join:admins');
    const onOnline = (list: OnlineAdmin[]) => setOnlineAdmins(list || []);
    const onNewComment = () => {
      if (soundEnabled) playSubtleChime();
      loadThreads();
      if (selectedThread) loadThreadDetail(selectedThread.id);
    };
    const onUpdated = () => {
      loadThreads();
      if (selectedThread) loadThreadDetail(selectedThread.id);
    };

    socket.on('admins:online', onOnline);
    socket.on('comment:new', onNewComment);
    socket.on('comment:claimed', onUpdated);
    socket.on('comment:updated', onUpdated);
    return () => {
      socket.off('admins:online', onOnline);
      socket.off('comment:new', onNewComment);
      socket.off('comment:claimed', onUpdated);
      socket.off('comment:updated', onUpdated);
    };
  }, [socket, soundEnabled, loadThreads, selectedThread, loadThreadDetail]);

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('school_admin_sound_v1', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const isClaimedByOther = Boolean(
    selectedThread?.claimedByAdminId &&
      selectedThread.claimedByAdminId !== admin?.id &&
      selectedThread.claimedUntil &&
      new Date(selectedThread.claimedUntil).getTime() > Date.now()
  );

  const isClaimedByMe = Boolean(
    selectedThread?.claimedByAdminId &&
      selectedThread.claimedByAdminId === admin?.id &&
      selectedThread.claimedUntil &&
      new Date(selectedThread.claimedUntil).getTime() > Date.now()
  );

  const handleClaim = async (force = false) => {
    if (!selectedThread) return;
    try {
      const res = await apiFetch<{ thread: CommentThread }>(
        `/api/v1/admin/comments/${selectedThread.id}/claim`,
        {
          method: 'POST',
          body: JSON.stringify({ force }),
        }
      );
      setSelectedThread(res.thread);
      setConfirmTakeover(false);
      loadThreads();
      showToast(lang === 'ar' ? 'تم حجز المحادثة للرد (5 دقائق)' : 'Conversation claimed for 5 minutes', 'success');
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 409) {
        setConfirmTakeover(true);
      } else {
        showToast(err instanceof Error ? err.message : 'Claim failed', 'error');
      }
    }
  };

  const handleRelease = async () => {
    if (!selectedThread) return;
    const res = await apiFetch<{ thread: CommentThread }>(
      `/api/v1/admin/comments/${selectedThread.id}/release`,
      { method: 'POST' }
    );
    setSelectedThread(res.thread);
    loadThreads();
  };

  const handleReplyText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedThread || !replyText.trim() || sending) return;
    setSending(true);
    try {
      const res = await apiFetch<{ thread: CommentThread; message: CommentMessage }>(
        `/api/v1/admin/comments/${selectedThread.id}/reply/text`,
        {
          method: 'POST',
          body: JSON.stringify({ text: replyText.trim() }),
        }
      );
      setSelectedThread(res.thread);
      setMessages((prev) => [...prev, res.message]);
      setReplyText('');
      loadThreads();
      showToast(lang === 'ar' ? 'تم إرسال الرد للطالب' : 'Reply sent to student', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Reply failed', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleReplyVoice = async (blob: Blob, durationSec: number, mimeType: string) => {
    if (!selectedThread || sending) return;
    setSending(true);
    try {
      const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
      const fd = new FormData();
      fd.append('audio', blob, `reply.${ext}`);
      fd.append('durationSec', String(durationSec));
      const res = await apiFetch<{ thread: CommentThread; message: CommentMessage }>(
        `/api/v1/admin/comments/${selectedThread.id}/reply/voice`,
        { method: 'POST', body: fd }
      );
      setSelectedThread(res.thread);
      setMessages((prev) => [...prev, res.message]);
      loadThreads();
      showToast(lang === 'ar' ? 'تم إرسال الرد الصوتي للطالب' : 'Voice reply sent to student', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Voice reply failed', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleStatusChange = async (status: 'open' | 'answered' | 'closed') => {
    if (!selectedThread) return;
    const res = await apiFetch<{ thread: CommentThread }>(
      `/api/v1/admin/comments/${selectedThread.id}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }) }
    );
    setSelectedThread(res.thread);
    loadThreads();
  };

  const handleSoftDeleteMsg = async (msgId: string) => {
    if (!selectedThread) return;
    await apiFetch(`/api/v1/admin/comments/messages/${msgId}`, { method: 'DELETE' });
    setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, deleted: true, text: '', audioFileId: '' } : m)));
    showToast(lang === 'ar' ? 'تم حذف الرسالة' : 'Message soft-deleted', 'info');
  };

  const handleMuteStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedThread) return;
    await apiFetch(`/api/v1/admin/comments/students/${selectedThread.studentId}/mute`, {
      method: 'POST',
      body: JSON.stringify({
        hours: muteHours,
        reasonAr: muteReasonAr,
        reasonEn: muteReasonEn,
      }),
    });
    setShowMuteModal(false);
    setMuteReasonAr('');
    setMuteReasonEn('');
    showToast(lang === 'ar' ? 'تم كتم تعليقات الطالب مؤقتاً' : 'Student muted temporarily', 'success');
  };

  return (
    <div className="space-y-4">
      {/* Online Admins Bar + Sound Toggle */}
      <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-extrabold text-[var(--color-success)]">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-success)] animate-pulse" />
            <span>{lang === 'ar' ? 'المشرفون المتصلون الآن:' : 'Online admins now:'}</span>
          </span>
          {onlineAdmins.length === 0 ? (
            <span className="text-[var(--color-muted)]">—</span>
          ) : (
            onlineAdmins.map((oa) => (
              <span
                key={oa.id}
                className="px-2.5 py-1 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)] font-bold"
              >
                {pickText(oa.displayName, lang)}
              </span>
            ))
          )}
        </div>

        <button
          type="button"
          onClick={toggleSound}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs font-bold cursor-pointer"
        >
          {soundEnabled ? <Volume2 className="w-4 h-4 text-[var(--color-primary)]" /> : <VolumeX className="w-4 h-4 text-[var(--color-muted)]" />}
          <span>{soundEnabled ? (lang === 'ar' ? 'التنبيه الصوتي مفعّل' : 'Sound On') : lang === 'ar' ? 'التنبيه الصوتي متوقف' : 'Sound Off'}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-[var(--color-muted)] absolute top-1/2 -translate-y-1/2 start-3" />
          <input
            type="search"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder={lang === 'ar' ? 'ابحث باسم الطالب أو الموضوع...' : 'Search student or item...'}
            className="w-full h-9 ps-9 pe-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 px-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs font-bold"
        >
          <option value="">{lang === 'ar' ? 'كل الحالات' : 'All statuses'}</option>
          <option value="open">{lang === 'ar' ? 'مفتوح' : 'Open'}</option>
          <option value="answered">{lang === 'ar' ? 'تم الرد' : 'Answered'}</option>
          <option value="closed">{lang === 'ar' ? 'مغلق' : 'Closed'}</option>
        </select>
        <select
          value={targetTypeFilter}
          onChange={(e) => setTargetTypeFilter(e.target.value)}
          className="h-9 px-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs font-bold"
        >
          <option value="">{lang === 'ar' ? 'الواجبات والأخبار' : 'Assignments & News'}</option>
          <option value="assignment">{lang === 'ar' ? 'الواجبات' : 'Assignments'}</option>
          <option value="news">{lang === 'ar' ? 'الأخبار' : 'News'}</option>
        </select>
        <select
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          className="h-9 px-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs font-bold"
        >
          <option value="">{lang === 'ar' ? 'كل الشعب' : 'All Sections'}</option>
          {SECTIONS.map((s) => (
            <option key={s} value={s}>
              {SECTION_LABELS[s][lang]}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-3 px-1">
          <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} />
            <span>{lang === 'ar' ? 'غير مقروء' : 'Unread'}</span>
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer text-[var(--color-danger)]">
            <input type="checkbox" checked={flaggedOnly} onChange={(e) => setFlaggedOnly(e.target.checked)} />
            <span>{lang === 'ar' ? 'مُبلّغ' : 'Flagged'}</span>
          </label>
        </div>
      </div>

      {/* Split Pane: List + Conversation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[520px]">
        {/* Thread list */}
        <div className="lg:col-span-5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-3 space-y-2 max-h-[600px] overflow-y-auto">
          {threads.length === 0 ? (
            <p className="text-center text-xs text-[var(--color-muted)] py-12">
              {lang === 'ar' ? 'لا توجد رسائل خاصة مطابقة.' : 'No private comments found.'}
            </p>
          ) : (
            threads.map((th) => {
              const active = selectedThread?.id === th.id;
              const studentDisplay = lang === 'ar' ? th.studentNameAr || th.studentNameEn : th.studentNameEn || th.studentNameAr;
              return (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => loadThreadDetail(th.id)}
                  className={`w-full text-start p-3.5 rounded-2xl border transition-colors cursor-pointer space-y-1.5 ${
                    active
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
                      : 'border-[var(--color-border)] bg-[var(--color-background)]/60 hover:border-[var(--color-primary)]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-sm truncate">{studentDisplay}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {th.hasFlagged && <Flag className="w-3.5 h-3.5 text-[var(--color-danger)]" />}
                      {th.unreadByAdmin && <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-primary)]" />}
                    </div>
                  </div>
                  <p className="text-[11px] font-bold text-[var(--color-primary)] truncate">
                    {SECTION_LABELS[th.studentSection]?.[lang]} · {pickText(th.targetLabel, lang)}
                  </p>
                  <p className="text-xs text-[var(--color-muted)] line-clamp-1">{th.lastMessagePreview}</p>
                  <div className="flex items-center justify-between text-[10px] text-[var(--color-muted)] pt-0.5">
                    <span>{th.status.toUpperCase()}</span>
                    {th.claimedByAdminName && th.claimedUntil && new Date(th.claimedUntil).getTime() > Date.now() && (
                      <span className="text-[var(--color-warning)] font-bold">
                        {lang === 'ar' ? 'قيد المعالجة:' : 'Claimed:'} {pickText(th.claimedByAdminName, lang)}
                      </span>
                    )}
                    <span className="tabular-nums">{th.lastMessageAt.slice(0, 16).replace('T', ' ')}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Thread Detail */}
        <div className="lg:col-span-7 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] flex flex-col overflow-hidden max-h-[600px]">
          {!selectedThread ? (
            <div className="flex-1 flex items-center justify-center p-8 text-center text-sm text-[var(--color-muted)]">
              {lang === 'ar' ? 'اختر محادثة من القائمة للرد عليها' : 'Select a conversation from the list to reply'}
            </div>
          ) : (
            <>
              {/* Conversation Header */}
              <div className="p-4 border-b border-[var(--color-border)] space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="font-extrabold text-sm">
                      {selectedThread.studentNameAr} / {selectedThread.studentNameEn}
                    </h4>
                    <p className="text-xs text-[var(--color-muted)]">
                      {selectedThread.studentGrade} · {SECTION_LABELS[selectedThread.studentSection]?.[lang]} ·{' '}
                      <span className="font-bold text-[var(--color-primary)]">
                        {pickText(selectedThread.targetLabel, lang)}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!isClaimedByMe && (
                      <RippleButton size="sm" variant="secondary" onClick={() => handleClaim(false)}>
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>{isClaimedByOther ? (lang === 'ar' ? 'استلام المحادثة' : 'Take Over') : lang === 'ar' ? 'حجز للرد' : 'Claim'}</span>
                      </RippleButton>
                    )}
                    {isClaimedByMe && (
                      <RippleButton size="sm" variant="secondary" onClick={handleRelease}>
                        <span>{lang === 'ar' ? 'تحرير الحجز' : 'Release'}</span>
                      </RippleButton>
                    )}
                    {selectedThread.status !== 'closed' ? (
                      <RippleButton size="sm" variant="secondary" onClick={() => handleStatusChange('closed')}>
                        {lang === 'ar' ? 'إغلاق' : 'Close'}
                      </RippleButton>
                    ) : (
                      <RippleButton size="sm" variant="secondary" onClick={() => handleStatusChange('open')}>
                        {lang === 'ar' ? 'إعادة فتح' : 'Reopen'}
                      </RippleButton>
                    )}
                    <RippleButton size="sm" variant="danger" onClick={() => setShowMuteModal(true)}>
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'كتم الطالب' : 'Mute'}</span>
                    </RippleButton>
                  </div>
                </div>

                {isClaimedByOther && (
                  <div className="rounded-xl bg-[var(--color-warning)]/12 border border-[var(--color-warning)]/30 px-3 py-2 text-xs font-bold text-[var(--color-warning)] flex items-center justify-between gap-2">
                    <span>
                      {lang === 'ar'
                        ? `قيد المعالجة حالياً بواسطة: ${pickText(selectedThread.claimedByAdminName, lang)}`
                        : `Currently being handled by: ${pickText(selectedThread.claimedByAdminName, lang)}`}
                    </span>
                  </div>
                )}

                {confirmTakeover && (
                  <div className="rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[var(--color-danger)]">
                      {lang === 'ar'
                        ? 'هذه المحادثة محجوزة لمشرف آخر. هل تريد استلامها بالقوة؟'
                        : 'Another admin is currently handling this conversation. Confirm takeover?'}
                    </span>
                    <div className="flex gap-2">
                      <RippleButton size="sm" variant="danger" onClick={() => handleClaim(true)}>
                        {lang === 'ar' ? 'تأكيد الاستلام' : 'Confirm Takeover'}
                      </RippleButton>
                      <RippleButton size="sm" variant="secondary" onClick={() => setConfirmTakeover(false)}>
                        {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                      </RippleButton>
                    </div>
                  </div>
                )}
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.map((m) => {
                  const isAdminMsg = m.senderRole === 'admin';
                  return (
                    <div key={m.id} className={`flex flex-col ${isAdminMsg ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-2.5 space-y-1.5 ${
                          isAdminMsg
                            ? 'bg-[var(--color-primary)] text-white rounded-ee-md'
                            : 'bg-[var(--color-background)] border border-[var(--color-border)] rounded-es-md'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 text-[11px]">
                          <span className={`font-extrabold ${isAdminMsg ? 'text-white/85' : 'text-[var(--color-primary)]'}`}>
                            {pickText(m.senderDisplayName, lang)}
                          </span>
                          {!m.deleted && (
                            <button
                              type="button"
                              onClick={() => handleSoftDeleteMsg(m.id)}
                              title={lang === 'ar' ? 'حذف الرسالة' : 'Remove message'}
                              className="opacity-70 hover:opacity-100 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {m.flagged && !m.deleted && (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--color-danger)] text-white text-[10px] font-bold">
                            <AlertTriangle className="w-3 h-3" />
                            <span>{m.flagReason || 'Flagged'}</span>
                          </div>
                        )}

                        {m.deleted ? (
                          <p className="text-xs italic opacity-70">
                            {lang === 'ar' ? 'رسالة محذوفة' : 'Message removed'}
                          </p>
                        ) : m.kind === 'voice' && m.audioFileId ? (
                          <audio controls src={`/api/v1/audio/${m.audioFileId}`} className="w-56 h-9" />
                        ) : (
                          <p className="text-sm whitespace-pre-line">{m.text}</p>
                        )}
                        <p className={`text-[10px] tabular-nums ${isAdminMsg ? 'text-white/70' : 'text-[var(--color-muted)]'}`}>
                          {m.createdAt.slice(0, 16).replace('T', ' ')}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Admin Reply Composer */}
              <div className="p-3.5 border-t border-[var(--color-border)] space-y-2.5 bg-[var(--color-surface)]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setReplyMode('text')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold border cursor-pointer ${
                      replyMode === 'text'
                        ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                        : 'bg-[var(--color-background)] border-[var(--color-border)]'
                    }`}
                  >
                    <PenLine className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'رد نصي' : 'Text Reply'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReplyMode('voice')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold border cursor-pointer ${
                      replyMode === 'voice'
                        ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                        : 'bg-[var(--color-background)] border-[var(--color-border)]'
                    }`}
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'رد صوتي' : 'Voice Reply'}</span>
                  </button>
                </div>

                {replyMode === 'text' ? (
                  <form onSubmit={handleReplyText} className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={1000}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder={lang === 'ar' ? 'اكتب ردك الخاص للطالب...' : 'Write your private reply to the student...'}
                      className="flex-1 h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
                    />
                    <RippleButton size="sm" type="submit" disabled={sending || !replyText.trim()}>
                      <Send className="w-4 h-4" />
                      <span>{lang === 'ar' ? 'إرسال' : 'Send'}</span>
                    </RippleButton>
                  </form>
                ) : (
                  <VoiceRecorder
                    maxSeconds={meta.voiceMaxSeconds}
                    sending={sending}
                    onSend={handleReplyVoice}
                    onSwitchToText={() => setReplyMode('text')}
                  />
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Mute Student Dialog */}
      {showMuteModal && selectedThread && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-4" onClick={() => setShowMuteModal(false)}>
          <form
            onSubmit={handleMuteStudent}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] p-5 space-y-4 shadow-2xl"
          >
            <h4 className="font-extrabold text-base text-[var(--color-danger)]">
              {lang === 'ar' ? 'تقييد تعليقات الطالب مؤقتاً' : 'Temporarily Mute Student'}
            </h4>
            <div>
              <label className="text-xs font-bold block mb-1">{lang === 'ar' ? 'المدة (بالساعات)' : 'Duration (hours)'}</label>
              <select
                value={muteHours}
                onChange={(e) => setMuteHours(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
              >
                <option value={1}>1 {lang === 'ar' ? 'ساعة' : 'hour'}</option>
                <option value={24}>24 {lang === 'ar' ? 'ساعة (يوم)' : 'hours (1 day)'}</option>
                <option value={72}>72 {lang === 'ar' ? 'ساعة (3 أيام)' : 'hours (3 days)'}</option>
                <option value={168}>168 {lang === 'ar' ? 'ساعة (أسبوع)' : 'hours (1 week)'}</option>
                <option value={0}>{lang === 'ar' ? 'إلغاء الكتم فوراً' : 'Unmute immediately'}</option>
              </select>
            </div>
            <input
              type="text"
              value={muteReasonAr}
              onChange={(e) => setMuteReasonAr(e.target.value)}
              placeholder={lang === 'ar' ? 'سبب الكتم بالعربية (اختياري)' : 'Reason in Arabic (optional)'}
              className="w-full h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
            />
            <input
              type="text"
              value={muteReasonEn}
              onChange={(e) => setMuteReasonEn(e.target.value)}
              placeholder={lang === 'ar' ? 'سبب الكتم بالإنجليزية (اختياري)' : 'Reason in English (optional)'}
              className="w-full h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
            />
            <div className="flex justify-end gap-2">
              <RippleButton type="button" size="sm" variant="secondary" onClick={() => setShowMuteModal(false)}>
                {lang === 'ar' ? 'إلغاء' : 'Cancel'}
              </RippleButton>
              <RippleButton type="submit" size="sm" variant="danger">
                {lang === 'ar' ? 'تأكيد' : 'Confirm'}
              </RippleButton>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

// =========================================================================
// 2. ANONYMOUS STATISTICS TAB (Permission: statistics)
// =========================================================================
export const StatisticsAdminTab: React.FC = () => {
  const { lang, meta } = useApp();
  const [dateFrom, setDateFrom] = useState(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() - 14);
    return dt.toISOString().slice(0, 10);
  });
  const [dateTo, setDateTo] = useState(meta.today);
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<AnalyticsSummary>(
        `/api/v1/admin/statistics?dateFrom=${dateFrom}&dateTo=${dateTo}`
      );
      setData(res);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    load();
  }, [load]);

  const maxDayViews = Math.max(1, ...(data?.viewsByDay || []).map((d) => d.count));

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <BarChart3 className="w-5 h-5 text-[var(--color-primary)]" />
          <div>
            <h3 className="font-extrabold text-base">{lang === 'ar' ? 'إحصائيات الاستخدام المجهولة' : 'Anonymous Portal Statistics'}</h3>
            <p className="text-xs text-[var(--color-muted)]">
              {lang === 'ar'
                ? 'أرقام إجمالية مجهولة تماماً — لا تتبع أي طالب بعينه ولا تعرض محتوى التعليقات.'
                : 'Strictly aggregate & anonymous metrics — never tracks individual students or comment content.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-9 px-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs tabular-nums"
          />
          <span className="text-xs font-bold text-[var(--color-muted)]">→</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="h-9 px-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs tabular-nums"
          />
          <RippleButton size="sm" variant="secondary" onClick={load}>
            <RefreshCw className="w-3.5 h-3.5" />
          </RippleButton>
        </div>
      </div>

      {loading || !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="h-28 rounded-2xl skeleton-shimmer" />
          <div className="h-28 rounded-2xl skeleton-shimmer" />
          <div className="h-28 rounded-2xl skeleton-shimmer" />
        </div>
      ) : (
        <>
          {/* Summary KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4">
              <p className="text-xs font-semibold text-[var(--color-muted)]">{lang === 'ar' ? 'إجمالي الزيارات' : 'Total Section Views'}</p>
              <p className="text-3xl font-extrabold text-[var(--color-primary)] tabular-nums mt-1">{data.totalViews}</p>
            </div>
            <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4">
              <p className="text-xs font-semibold text-[var(--color-muted)]">{lang === 'ar' ? 'محادثات التعليقات' : 'Comment Threads'}</p>
              <p className="text-3xl font-extrabold text-[var(--color-accent)] tabular-nums mt-1">{data.commentsStats.totalThreads}</p>
              <p className="text-[11px] text-[var(--color-muted)] mt-0.5 tabular-nums">
                {lang === 'ar'
                  ? `مفتوح: ${data.commentsStats.open} · مُجاب: ${data.commentsStats.answered}`
                  : `Open: ${data.commentsStats.open} · Answered: ${data.commentsStats.answered}`}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4">
              <p className="text-xs font-semibold text-[var(--color-muted)]">{lang === 'ar' ? 'الطلاب المسجلون' : 'Registered Students'}</p>
              <p className="text-3xl font-extrabold text-[var(--color-success)] tabular-nums mt-1">
                {SECTIONS.reduce((sum, s) => sum + (data.studentsBySection[s]?.registered || 0), 0)}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4">
              <p className="text-xs font-semibold text-[var(--color-muted)]">{lang === 'ar' ? 'رسائل مُبلّغ عنها' : 'Flagged Threads'}</p>
              <p className="text-3xl font-extrabold text-[var(--color-warning)] tabular-nums mt-1">{data.commentsStats.flagged}</p>
            </div>
          </div>

          {/* Views Over Time Bar Chart */}
          <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-5 space-y-4">
            <h4 className="font-extrabold text-sm">{lang === 'ar' ? 'الزيارات اليومية' : 'Daily Views'}</h4>
            {data.viewsByDay.length === 0 ? (
              <p className="text-xs text-[var(--color-muted)]">{lang === 'ar' ? 'لا توجد زيارات في هذه الفترة.' : 'No views recorded in this range.'}</p>
            ) : (
              <div className="flex items-end gap-2 h-40 overflow-x-auto pb-2">
                {data.viewsByDay.map((d) => {
                  const pct = Math.max(8, Math.round((d.count / maxDayViews) * 100));
                  return (
                    <div key={d.date} className="flex flex-col items-center gap-1.5 min-w-[44px] flex-1 h-full justify-end">
                      <span className="text-[10px] font-extrabold tabular-nums text-[var(--color-primary)]">{d.count}</span>
                      <div
                        className="w-full max-w-[36px] rounded-t-lg bg-gradient-to-t from-[var(--color-primary)] to-[var(--color-secondary)]"
                        style={{ height: `${pct}%` }}
                      />
                      <span className="text-[10px] text-[var(--color-muted)] tabular-nums">{d.date.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section Completion & Students Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-5 space-y-3">
              <h4 className="font-extrabold text-sm">{lang === 'ar' ? 'نسبة إنجاز الواجبات حسب الشعبة (مجهول)' : 'Assignment Completion by Section (Anonymous)'}</h4>
              {SECTIONS.map((s) => {
                const info = data.completionBySection[s] || { totalAssignments: 0, totalCompletions: 0, percent: 0 };
                return (
                  <div key={s} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>{SECTION_LABELS[s][lang]}</span>
                      <span className="tabular-nums text-[var(--color-success)]">
                        {info.percent}% ({info.totalCompletions})
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[var(--color-background)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--color-success)]"
                        style={{ width: `${Math.min(100, info.percent)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-5 space-y-3">
              <h4 className="font-extrabold text-sm">{lang === 'ar' ? 'أكثر الأخبار قراءة' : 'Most-Viewed News Articles'}</h4>
              {data.topNews.length === 0 ? (
                <p className="text-xs text-[var(--color-muted)]">{lang === 'ar' ? 'لا توجد بيانات بعد.' : 'No article view data yet.'}</p>
              ) : (
                <div className="space-y-2">
                  {data.topNews.map((art, i) => (
                    <div key={art.id} className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-[var(--color-border)] last:border-b-0">
                      <span className="font-bold truncate">
                        {i + 1}. {pickText(art.title, lang)}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-[var(--color-primary)]/12 text-[var(--color-primary)] font-extrabold tabular-nums shrink-0">
                        {art.views}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

// =========================================================================
// 3. SCHEDULED & DRAFTS TAB (Permission: scheduled)
// =========================================================================
export const ScheduledDraftsTab: React.FC = () => {
  const { lang, showToast } = useApp();
  const [bundle, setBundle] = useState<ScheduledContentBundle>({
    assignments: [],
    news: [],
    exams: [],
    notifications: [],
  });
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<ScheduledContentBundle>('/api/v1/admin/scheduled');
      setBundle(res);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const publishNow = async (type: 'assignment' | 'news' | 'exam' | 'notification', id: string) => {
    await apiFetch(`/api/v1/admin/scheduled/${type}/${id}/publish-now`, { method: 'POST' });
    showToast(lang === 'ar' ? 'تم النشر الفوري بنجاح!' : 'Published live now!', 'success');
    load();
  };

  const deleteDraft = async (type: 'assignment' | 'news' | 'exam' | 'notification', id: string) => {
    await apiFetch(`/api/v1/admin/scheduled/${type}/${id}`, { method: 'DELETE' });
    showToast(lang === 'ar' ? 'تم حذف المسودة / الجدولة' : 'Draft / scheduled item removed', 'info');
    load();
  };

  const rows: Array<{
    type: 'assignment' | 'news' | 'exam' | 'notification';
    id: string;
    label: string;
    status: string;
    scheduledFor: string | null;
  }> = [
    ...bundle.assignments.map((a) => ({
      type: 'assignment' as const,
      id: a.id,
      label: `${a.date} (${a.section}) — ${pickText(a.text, lang).slice(0, 70)}`,
      status: a.status || 'draft',
      scheduledFor: a.scheduledFor || null,
    })),
    ...bundle.news.map((n) => ({
      type: 'news' as const,
      id: n.id,
      label: pickText(n.title, lang),
      status: n.status || 'draft',
      scheduledFor: n.scheduledFor || null,
    })),
    ...bundle.exams.map((e) => ({
      type: 'exam' as const,
      id: e.id,
      label: `${e.subjectId} — ${e.date}`,
      status: e.status || 'draft',
      scheduledFor: e.scheduledFor || null,
    })),
    ...bundle.notifications.map((nt) => ({
      type: 'notification' as const,
      id: nt.id,
      label: pickText(nt.message, lang),
      status: nt.status || 'draft',
      scheduledFor: nt.scheduledFor || null,
    })),
  ];

  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-extrabold text-base">{lang === 'ar' ? 'المسودات والمحتوى المجدول' : 'Drafts & Scheduled Publishing'}</h3>
          <p className="text-xs text-[var(--color-muted)]">
            {lang === 'ar'
              ? 'يتم نشر العناصر المجدولة تلقائياً في الوقت المحدد، أو يمكنك نشرها الآن.'
              : 'Scheduled items publish automatically at their target time, or you can publish them immediately.'}
          </p>
        </div>
        <RippleButton size="sm" variant="secondary" onClick={load}>
          <RefreshCw className="w-4 h-4" />
        </RippleButton>
      </div>

      {loading ? (
        <div className="h-32 rounded-2xl skeleton-shimmer" />
      ) : rows.length === 0 ? (
        <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-10 text-center text-xs text-[var(--color-muted)]">
          <Clock className="w-8 h-8 mx-auto mb-2 opacity-40" />
          <p>{lang === 'ar' ? 'لا توجد مسودات أو عناصر مجدولة حالياً.' : 'No drafts or scheduled items at the moment.'}</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {rows.map((r) => (
            <div
              key={`${r.type}-${r.id}`}
              className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 text-[11px] font-extrabold">
                  <span className="px-2 py-0.5 rounded-lg bg-[var(--color-primary)]/12 text-[var(--color-primary)] uppercase">
                    {r.type}
                  </span>
                  <span className="px-2 py-0.5 rounded-lg bg-[var(--color-warning)]/15 text-[var(--color-warning)] uppercase">
                    {r.status}
                  </span>
                  {r.scheduledFor && (
                    <span className="text-[var(--color-muted)] tabular-nums">
                      {r.scheduledFor.slice(0, 16).replace('T', ' ')}
                    </span>
                  )}
                </div>
                <p className="text-sm font-bold truncate">{r.label}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <RippleButton size="sm" onClick={() => publishNow(r.type, r.id)}>
                  <Play className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'نشر الآن' : 'Publish Now'}</span>
                </RippleButton>
                <RippleButton size="sm" variant="danger" onClick={() => deleteDraft(r.type, r.id)}>
                  <Trash2 className="w-4 h-4" />
                </RippleButton>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// =========================================================================
// 4. BACKUP & RESTORE TAB (OWNER ONLY)
// =========================================================================
export const BackupOwnerTab: React.FC = () => {
  const { lang, showToast } = useApp();
  const [records, setRecords] = useState<BackupRecord[]>([]);
  const [includeVoice, setIncludeVoice] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ items: BackupRecord[] }>('/api/v1/admin/backups');
      setRecords(res.items || []);
    } catch {
      setRecords([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleDownloadZip = async () => {
    setDownloading(true);
    try {
      const resp = await fetch(`/api/v1/admin/backups/download?includeVoice=${includeVoice}`, {
        credentials: 'include',
        headers: { 'X-Requested-With': 'SchoolPortal' },
      });
      if (!resp.ok) throw new Error('Backup download failed');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `school-backup-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(lang === 'ar' ? 'تم تنزيل النسخة الاحتياطية (ZIP)' : 'Backup ZIP downloaded!', 'success');
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Download failed', 'error');
    } finally {
      setDownloading(false);
    }
  };

  const handleRestoreFile = async (file: File) => {
    setRestoring(true);
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const res = await apiFetch<{
        ok: boolean;
        restored: Record<string, number>;
      }>('/api/v1/admin/backups/restore', {
        method: 'POST',
        body: JSON.stringify(json),
      });
      showToast(
        lang === 'ar'
          ? `تمت الاستعادة بنجاح (${Object.values(res.restored || {}).reduce((a, b) => a + b, 0)} سجل)`
          : `Backup restored safely (${Object.values(res.restored || {}).reduce((a, b) => a + b, 0)} items)`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid backup JSON file', 'error');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* One-click Backup Export */}
      <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--color-primary)]/12 text-[var(--color-primary)] flex items-center justify-center shrink-0">
            <Archive className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-extrabold text-base">{lang === 'ar' ? 'النسخ الاحتياطي والتصدير (للمالك فقط)' : 'Backup & Export (Owner Only)'}</h3>
            <p className="text-xs text-[var(--color-muted)] mt-0.5">
              {lang === 'ar'
                ? 'ينشئ ملف ZIP يحتوي على نسخة JSON كاملة وجداول CSV (بدون كلمات مرور أو مفاتيح سرية).'
                : 'Downloads a ZIP archive containing JSON + CSV exports (never includes password hashes or secrets).'}
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
          <input type="checkbox" checked={includeVoice} onChange={(e) => setIncludeVoice(e.target.checked)} />
          <span>{lang === 'ar' ? 'تضمين الرسائل الصوتية الخاصة في الملف' : 'Include private voice recordings in ZIP'}</span>
        </label>

        <div className="flex flex-wrap items-center gap-3">
          <RippleButton onClick={handleDownloadZip} disabled={downloading}>
            <Download className="w-4 h-4" />
            <span>
              {downloading
                ? lang === 'ar'
                  ? 'جارٍ التجهيز…'
                  : 'Building ZIP…'
                : lang === 'ar'
                  ? 'تنزيل نسخة احتياطية الآن (ZIP)'
                  : 'Download Backup ZIP Now'}
            </span>
          </RippleButton>

          <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[var(--color-primary)] text-xs font-extrabold cursor-pointer">
            <Upload className="w-4 h-4 text-[var(--color-primary)]" />
            <span>
              {restoring
                ? lang === 'ar'
                  ? 'جارٍ الاستعادة…'
                  : 'Restoring…'
                : lang === 'ar'
                  ? 'استعادة من ملف backup.json'
                  : 'Restore from backup.json'}
            </span>
            <input
              type="file"
              accept="application/json,.json"
              className="hidden"
              disabled={restoring}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleRestoreFile(file);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        <p className="text-[11px] text-[var(--color-muted)] flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5" />
          <span>
            {lang === 'ar'
              ? 'الاستعادة تتحقق من صحة البيانات ولا تحذف السجلات الحالية تلقائياً.'
              : 'Restore validates the JSON schema and imports non-destructively.'}
          </span>
        </p>
      </div>

      {/* Automatic Weekly Backups History */}
      <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-5 space-y-3">
        <h4 className="font-extrabold text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[var(--color-success)]" />
          <span>{lang === 'ar' ? 'سجل النسخ الاحتياطية المحفوظة' : 'Saved Backups History'}</span>
        </h4>
        {records.length === 0 ? (
          <p className="text-xs text-[var(--color-muted)]">
            {lang === 'ar'
              ? 'لا توجد نسخ محفوظة على الخادم بعد. يمكنك تفعيل النسخ الأسبوعي التلقائي عبر BACKUP_ENABLED=true.'
              : 'No server-saved backups yet. Enable automatic weekly backups via BACKUP_ENABLED=true in .env.'}
          </p>
        ) : (
          <div className="space-y-2">
            {records.map((rec) => (
              <div
                key={rec.id}
                className="rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-3 flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-extrabold">{rec.filename}</p>
                  <p className="text-[11px] text-[var(--color-muted)] tabular-nums">
                    {rec.trigger.toUpperCase()} · {Math.max(1, Math.round(rec.sizeBytes / 1024))} KB ·{' '}
                    {rec.createdAt.slice(0, 16).replace('T', ' ')}
                  </p>
                </div>
                {rec.fileId && (
                  <a
                    href={`/api/v1/admin/backups/files/${rec.fileId}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--color-primary)] text-white font-bold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'تنزيل' : 'Download'}</span>
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
