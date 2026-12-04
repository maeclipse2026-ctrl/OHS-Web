import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, BellOff, CheckCircle2, Lock, MessageSquare, Moon, Send, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  apiFetch,
  pickText,
  type CommentMessage,
  type CommentThread,
  type PushPrefs,
} from '../lib/api';
import { RippleButton } from './UI';
import { VoiceRecorder } from './VoiceRecorder';

// =========================================================================
// 1. MY MESSAGES MODAL (Student's own private conversations with admins)
// =========================================================================
export const MyMessagesModal: React.FC = () => {
  const {
    lang,
    student,
    meta,
    showMyMessagesModal,
    setShowMyMessagesModal,
    setUnreadRepliesCount,
    showToast,
  } = useApp();
  const [threads, setThreads] = useState<CommentThread[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeThread, setActiveThread] = useState<CommentThread | null>(null);
  const [messages, setMessages] = useState<CommentMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [showVoice, setShowVoice] = useState(false);
  const [sending, setSending] = useState(false);

  const loadThreads = useCallback(async () => {
    if (!student) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ items: CommentThread[] }>('/api/v1/comments/mine');
      setThreads(res.items || []);
      const unread = (res.items || []).filter((th) => th.unreadByStudent).length;
      setUnreadRepliesCount(unread);
    } catch {
      setThreads([]);
    } finally {
      setLoading(false);
    }
  }, [student, setUnreadRepliesCount]);

  useEffect(() => {
    if (showMyMessagesModal && student) {
      loadThreads();
    } else if (!showMyMessagesModal) {
      setActiveThread(null);
      setMessages([]);
    }
  }, [showMyMessagesModal, student, loadThreads]);

  const openThread = async (th: CommentThread) => {
    setActiveThread(th);
    try {
      const res = await apiFetch<{ thread: CommentThread; messages: CommentMessage[] }>(
        `/api/v1/comments/threads/${th.id}`
      );
      setActiveThread(res.thread);
      setMessages(res.messages || []);
      if (th.unreadByStudent) {
        await apiFetch(`/api/v1/comments/threads/${th.id}/read`, { method: 'POST', silentProgress: true }).catch(() => {});
        setThreads((prev) => prev.map((x) => (x.id === th.id ? { ...x, unreadByStudent: false } : x)));
        setUnreadRepliesCount((c) => Math.max(0, c - 1));
      }
    } catch {
      showToast(lang === 'ar' ? 'تعذر تحميل المحادثة' : 'Could not load conversation', 'error');
    }
  };

  const handleReplyText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !replyText.trim() || sending) return;
    setSending(true);
    try {
      const res = await apiFetch<{ thread: CommentThread; message: CommentMessage }>(
        `/api/v1/comments/target/${activeThread.targetType}/${activeThread.targetId}/text`,
        {
          method: 'POST',
          body: JSON.stringify({ text: replyText.trim() }),
        }
      );
      setActiveThread(res.thread);
      setMessages((prev) => [...prev, res.message]);
      setReplyText('');
      loadThreads();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to send', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleReplyVoice = async (blob: Blob, durationSec: number, mimeType: string) => {
    if (!activeThread || sending) return;
    setSending(true);
    try {
      const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
      const fd = new FormData();
      fd.append('audio', blob, `voice.${ext}`);
      fd.append('durationSec', String(durationSec));
      const res = await apiFetch<{ thread: CommentThread; message: CommentMessage }>(
        `/api/v1/comments/target/${activeThread.targetType}/${activeThread.targetId}/voice`,
        { method: 'POST', body: fd }
      );
      setActiveThread(res.thread);
      setMessages((prev) => [...prev, res.message]);
      setShowVoice(false);
      loadThreads();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to send voice', 'error');
    } finally {
      setSending(false);
    }
  };

  const statusBadge = (status: CommentThread['status']) => {
    const map = {
      open: { ar: 'مفتوح', en: 'Open', cls: 'bg-[var(--color-primary)]/15 text-[var(--color-primary)]' },
      answered: { ar: 'تم الرد', en: 'Answered', cls: 'bg-[var(--color-success)]/15 text-[var(--color-success)]' },
      closed: { ar: 'مغلق', en: 'Closed', cls: 'bg-slate-500/15 text-[var(--color-muted)]' },
    }[status];
    return <span className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${map.cls}`}>{map[lang]}</span>;
  };

  return (
    <AnimatePresence>
      {showMyMessagesModal && student && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[65] flex items-center justify-center bg-black/55 p-4"
          onClick={() => setShowMyMessagesModal(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            data-testid="my-messages-modal"
            className="w-full max-w-3xl h-[82vh] rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[var(--color-border)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <MessageSquare className="w-5 h-5 text-[var(--color-primary)]" />
                <div>
                  <h2 className="font-extrabold text-base">{lang === 'ar' ? 'رسائلي الخاصة' : 'My Private Messages'}</h2>
                  <p className="text-[11px] text-[var(--color-muted)] flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    <span>{lang === 'ar' ? 'مرئية لك ولإدارة المدرسة فقط' : 'Visible only to you and school admins'}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMyMessagesModal(false)}
                aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
                className="p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 flex flex-col sm:flex-row overflow-hidden">
              {/* Thread list */}
              <div className="sm:w-72 border-b sm:border-b-0 sm:border-e border-[var(--color-border)] overflow-y-auto p-3 space-y-2 shrink-0 max-h-48 sm:max-h-none">
                {loading ? (
                  <div className="space-y-2">
                    <div className="h-14 rounded-xl skeleton-shimmer" />
                    <div className="h-14 rounded-xl skeleton-shimmer" />
                  </div>
                ) : threads.length === 0 ? (
                  <p className="text-xs text-[var(--color-muted)] text-center py-8 px-3">
                    {lang === 'ar'
                      ? 'لم ترسل أي رسائل خاصة بعد. يمكنك إرسال سؤال من تحت أي واجب أو خبر.'
                      : 'You have not sent any private messages yet. Tap "Comment / Ask" under any assignment or news article.'}
                  </p>
                ) : (
                  threads.map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => openThread(th)}
                      className={`w-full text-start p-3 rounded-2xl border transition-colors cursor-pointer space-y-1 ${
                        activeThread?.id === th.id
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
                          : 'border-[var(--color-border)] bg-[var(--color-background)]/60 hover:border-[var(--color-primary)]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold truncate">
                          {pickText(th.targetLabel, lang)}
                        </span>
                        {th.unreadByStudent && (
                          <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-danger)] shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-[var(--color-muted)] line-clamp-1">{th.lastMessagePreview}</p>
                      <div className="flex items-center justify-between pt-0.5">
                        {statusBadge(th.status)}
                        <span className="text-[10px] text-[var(--color-muted)] tabular-nums">
                          {th.lastMessageAt.slice(0, 10)}
                        </span>
                      </div>
                    </button>
                  ))
                )}
              </div>

              {/* Conversation view */}
              <div className="flex-1 flex flex-col overflow-hidden">
                {!activeThread ? (
                  <div className="flex-1 flex items-center justify-center p-6 text-center text-sm text-[var(--color-muted)]">
                    {lang === 'ar' ? 'اختر محادثة لعرض الرسائل والردود' : 'Select a conversation to view messages and replies'}
                  </div>
                ) : (
                  <>
                    <div className="px-4 py-3 border-b border-[var(--color-border)] flex items-center justify-between">
                      <p className="text-sm font-extrabold truncate">{pickText(activeThread.targetLabel, lang)}</p>
                      {statusBadge(activeThread.status)}
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                      {messages.map((m) => {
                        const mine = m.senderRole === 'student';
                        return (
                          <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                            <div
                              className={`max-w-[85%] rounded-2xl px-4 py-2.5 space-y-1 ${
                                mine
                                  ? 'bg-[var(--color-primary)] text-white rounded-ee-md'
                                  : 'bg-[var(--color-background)] border border-[var(--color-border)] rounded-es-md'
                              }`}
                            >
                              <p className={`text-[11px] font-extrabold ${mine ? 'text-white/80' : 'text-[var(--color-primary)]'}`}>
                                {mine ? (lang === 'ar' ? 'أنت' : 'You') : pickText(m.senderDisplayName, lang)}
                              </p>
                              {m.deleted ? (
                                <p className="text-xs italic opacity-75">
                                  {lang === 'ar' ? 'تم حذف الرسالة' : 'Message removed'}
                                </p>
                              ) : m.kind === 'voice' && m.audioFileId ? (
                                <audio controls src={`/api/v1/audio/${m.audioFileId}`} className="w-56 h-9" />
                              ) : (
                                <p className="text-sm whitespace-pre-line">{m.text}</p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {activeThread.status !== 'closed' && (
                      <div className="p-3.5 border-t border-[var(--color-border)] space-y-2">
                        {showVoice ? (
                          <VoiceRecorder
                            maxSeconds={meta.voiceMaxSeconds}
                            sending={sending}
                            onSend={handleReplyVoice}
                            onSwitchToText={() => setShowVoice(false)}
                          />
                        ) : (
                          <form onSubmit={handleReplyText} className="flex items-center gap-2">
                            <input
                              type="text"
                              maxLength={1000}
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              placeholder={lang === 'ar' ? 'أضف رسالة متابعة...' : 'Write a follow-up message...'}
                              className="flex-1 h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
                            />
                            <RippleButton size="sm" variant="secondary" type="button" onClick={() => setShowVoice(true)}>
                              {lang === 'ar' ? 'صوت' : 'Voice'}
                            </RippleButton>
                            <RippleButton size="sm" type="submit" disabled={sending || !replyText.trim()}>
                              <Send className="w-4 h-4" />
                            </RippleButton>
                          </form>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// =========================================================================
// 2. OPT-IN PUSH NOTIFICATIONS & QUIET HOURS MODAL
// =========================================================================
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const PUSH_PREFS_STORAGE_KEY = 'school_portal_push_prefs_v1';

const DEFAULT_PUSH_PREFS: PushPrefs = {
  assignments: true,
  news: true,
  newsCategoryIds: [],
  examReminder: true,
  commentReplies: true,
  targeted: true,
  quietHoursEnabled: true,
  quietStart: '22:00',
  quietEnd: '07:00',
};

export const PushSettingsModal: React.FC = () => {
  const { lang, categories, student, showPushPrefsModal, setShowPushPrefsModal, showToast } = useApp();
  const [prefs, setPrefs] = useState<PushPrefs>(() => {
    try {
      const raw = localStorage.getItem(PUSH_PREFS_STORAGE_KEY);
      return raw ? { ...DEFAULT_PUSH_PREFS, ...JSON.parse(raw) } : DEFAULT_PUSH_PREFS;
    } catch {
      return DEFAULT_PUSH_PREFS;
    }
  });
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [vapidAvailable, setVapidAvailable] = useState(true);

  useEffect(() => {
    if (!showPushPrefsModal) return;
    apiFetch<{ enabled: boolean; publicKey: string }>('/api/v1/push/vapid-public-key', { silentProgress: true })
      .then((res) => setVapidAvailable(Boolean(res.enabled && res.publicKey)))
      .catch(() => setVapidAvailable(false));

    if ('serviceWorker' in navigator && 'PushManager' in window) {
      navigator.serviceWorker.ready
        .then((reg) => reg.pushManager.getSubscription())
        .then((sub) => setSubscribed(Boolean(sub)))
        .catch(() => {});
    }
  }, [showPushPrefsModal]);

  const savePrefsLocal = (next: PushPrefs) => {
    setPrefs(next);
    try {
      localStorage.setItem(PUSH_PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleEnableOrUpdate = async () => {
    setBusy(true);
    try {
      if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
        showToast(
          lang === 'ar'
            ? 'هذا المتصفح لا يدعم الإشعارات الفورية.'
            : 'Push notifications are not supported in this browser.',
          'error'
        );
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        showToast(
          lang === 'ar' ? 'تم رفض إذن الإشعارات من المتصفح.' : 'Notification permission was not granted.',
          'error'
        );
        return;
      }

      const keyRes = await apiFetch<{ enabled: boolean; publicKey: string }>('/api/v1/push/vapid-public-key');
      if (!keyRes.enabled || !keyRes.publicKey) {
        showToast(
          lang === 'ar'
            ? 'مفاتيح VAPID غير مضبوطة على الخادم بعد. تم حفظ تفضيلاتك محلياً.'
            : 'Server VAPID keys are not configured yet. Your preferences were saved locally.',
          'info'
        );
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        const appKey = urlBase64ToUint8Array(keyRes.publicKey);
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appKey.buffer as ArrayBuffer,
        });
      }

      const subJson = sub.toJSON();
      await apiFetch('/api/v1/push/subscribe', {
        method: 'POST',
        body: JSON.stringify({
          platform: 'web',
          section: student?.section || null,
          endpoint: subJson.endpoint,
          keys: subJson.keys,
          preferences: prefs,
        }),
      });
      setSubscribed(true);
      showToast(
        lang === 'ar' ? 'تم تفعيل وحفظ تفضيلات الإشعارات بنجاح!' : 'Push notifications enabled & saved!',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Push setup failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await apiFetch('/api/v1/push/unsubscribe', {
            method: 'POST',
            body: JSON.stringify({ endpoint: sub.endpoint }),
          }).catch(() => {});
          await sub.unsubscribe();
        }
      }
      setSubscribed(false);
      showToast(lang === 'ar' ? 'تم إيقاف الإشعارات الفورية' : 'Push notifications disabled', 'info');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {showPushPrefsModal && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[65] flex items-center justify-center bg-black/55 p-4"
          onClick={() => setShowPushPrefsModal(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-2xl p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[var(--color-primary)]/12 text-[var(--color-primary)] flex items-center justify-center">
                  <Bell className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-extrabold text-base">
                    {lang === 'ar' ? 'الإشعارات الفورية (اختياري)' : 'Push Notifications (Opt-in)'}
                  </h2>
                  <p className="text-xs text-[var(--color-muted)]">
                    {lang === 'ar' ? 'اختر التنبيهات التي تهمك وحدد ساعات الهدوء.' : 'Choose which alerts you want and set quiet hours.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPushPrefsModal(false)}
                aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
                className="p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!vapidAvailable && (
              <div className="rounded-xl bg-[var(--color-warning)]/12 border border-[var(--color-warning)]/30 p-3 text-xs font-semibold text-[var(--color-warning)]">
                {lang === 'ar'
                  ? 'ملاحظة: الإشعارات الفورية تتطلب إضافة مفاتيح VAPID في ملف .env على الخادم.'
                  : 'Note: Web push delivery activates once VAPID keys are added to the server .env.'}
              </div>
            )}

            <div className="space-y-2.5">
              {(
                [
                  { key: 'assignments', ar: 'الواجبات الجديدة لشعبتي', en: 'New assignments for my section' },
                  { key: 'news', ar: 'أخبار وإعلانات المدرسة', en: 'School news & announcements' },
                  { key: 'examReminder', ar: 'تذكير مساءً قبل موعد الامتحان بيوم', en: 'Evening-before exam reminders' },
                  { key: 'commentReplies', ar: 'ردود الإدارة على رسائلي الخاصة', en: 'Admin replies to my private comments' },
                  { key: 'targeted', ar: 'تنبيهات الإدارة العاجلة والمخصّصة', en: 'Targeted & urgent school alerts' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] cursor-pointer"
                >
                  <span className="text-xs sm:text-sm font-bold">{item[lang]}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(prefs[item.key])}
                    onChange={(e) => savePrefsLocal({ ...prefs, [item.key]: e.target.checked })}
                    className="w-4 h-4 accent-[var(--color-primary)]"
                  />
                </label>
              ))}
            </div>

            {prefs.news && categories.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-extrabold text-[var(--color-muted)]">
                  {lang === 'ar' ? 'أقسام الأخبار (اتركها فارغة لكل الأقسام)' : 'News categories (leave empty for all)'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {categories.map((cat) => {
                    const selected = prefs.newsCategoryIds.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          const nextIds = selected
                            ? prefs.newsCategoryIds.filter((x) => x !== cat.id)
                            : [...prefs.newsCategoryIds, cat.id];
                          savePrefsLocal({ ...prefs, newsCategoryIds: nextIds });
                        }}
                        className={`px-3 py-1 rounded-xl text-xs font-bold border cursor-pointer ${
                          selected
                            ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                            : 'bg-[var(--color-background)] border-[var(--color-border)]'
                        }`}
                      >
                        {pickText(cat.name, lang)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quiet Hours */}
            <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-background)] p-4 space-y-3">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="inline-flex items-center gap-2 text-xs font-extrabold">
                  <Moon className="w-4 h-4 text-[var(--color-primary)]" />
                  <span>{lang === 'ar' ? 'ساعات الهدوء (عدم الإزعاج)' : 'Quiet Hours (Do Not Disturb)'}</span>
                </span>
                <input
                  type="checkbox"
                  checked={prefs.quietHoursEnabled}
                  onChange={(e) => savePrefsLocal({ ...prefs, quietHoursEnabled: e.target.checked })}
                />
              </label>
              {prefs.quietHoursEnabled && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-[var(--color-muted)] block mb-1">
                      {lang === 'ar' ? 'من الساعة' : 'From'}
                    </label>
                    <input
                      type="time"
                      value={prefs.quietStart}
                      onChange={(e) => savePrefsLocal({ ...prefs, quietStart: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-[var(--color-muted)] block mb-1">
                      {lang === 'ar' ? 'إلى الساعة' : 'To'}
                    </label>
                    <input
                      type="time"
                      value={prefs.quietEnd}
                      onChange={(e) => savePrefsLocal({ ...prefs, quietEnd: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-xs tabular-nums"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {subscribed ? (
                <RippleButton size="sm" variant="danger" onClick={handleDisable} disabled={busy}>
                  <BellOff className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'إيقاف الإشعارات' : 'Disable Push'}</span>
                </RippleButton>
              ) : (
                <span />
              )}
              <RippleButton size="sm" onClick={handleEnableOrUpdate} disabled={busy}>
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {subscribed
                    ? lang === 'ar'
                      ? 'حفظ التفضيلات'
                      : 'Save Preferences'
                    : lang === 'ar'
                      ? 'تفعيل الإشعارات'
                      : 'Enable Notifications'}
                </span>
              </RippleButton>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
