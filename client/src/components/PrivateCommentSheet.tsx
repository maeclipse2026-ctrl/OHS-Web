import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Lock, Mic, PenLine, Send, ShieldAlert, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch, pickText, type CommentMessage, type CommentThread } from '../lib/api';
import { RippleButton } from './UI';
import { VoiceRecorder } from './VoiceRecorder';

const CONSENT_STORAGE_KEY = 'school_portal_comment_consent_v1';

interface PrivateCommentSheetProps {
  open: boolean;
  onClose: () => void;
  targetType: 'assignment' | 'news';
  targetId: string;
  targetTitle: string;
}

export const PrivateCommentSheet: React.FC<PrivateCommentSheetProps> = ({
  open,
  onClose,
  targetType,
  targetId,
  targetTitle,
}) => {
  const { lang, student, meta, showToast, setUnreadRepliesCount, a11y } = useApp();
  const [thread, setThread] = useState<CommentThread | null>(null);
  const [messages, setMessages] = useState<CommentMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [composerMode, setComposerMode] = useState<'text' | 'voice'>('text');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendPlaneFlying, setSendPlaneFlying] = useState(false);
  const [validationErr, setValidationErr] = useState<string | null>(null);
  const [consentSeen, setConsentSeen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CONSENT_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const loadThread = useCallback(async () => {
    if (!open || !student || !targetId) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ thread: CommentThread | null; messages: CommentMessage[] }>(
        `/api/v1/comments/target/${targetType}/${targetId}`
      );
      setThread(res.thread);
      setMessages(res.messages || []);
      if (res.thread?.unreadByStudent) {
        await apiFetch(`/api/v1/comments/threads/${res.thread.id}/read`, {
          method: 'POST',
          silentProgress: true,
        }).catch(() => {});
        setUnreadRepliesCount((c) => Math.max(0, c - 1));
      }
    } catch {
      setThread(null);
      setMessages([]);
    } finally {
      setLoading(false);
    }
  }, [open, student, targetType, targetId, setUnreadRepliesCount]);

  useEffect(() => {
    if (open) {
      setValidationErr(null);
      loadThread();
    }
  }, [open, loadThread]);

  const acknowledgeConsent = () => {
    setConsentSeen(true);
    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, '1');
    } catch {
      // ignore
    }
  };

  const triggerPaperPlane = () => {
    if (a11y.reduceMotion) return;
    setSendPlaneFlying(true);
    window.setTimeout(() => setSendPlaneFlying(false), 650);
  };

  const isMuted = Boolean(student?.mutedUntil && new Date(student.mutedUntil).getTime() > Date.now());

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationErr(null);
    const trimmed = text.trim();
    if (!trimmed) {
      setValidationErr(lang === 'ar' ? 'يرجى كتابة رسالتك أولاً.' : 'Please write your message first.');
      return;
    }
    if (trimmed.length > 1000) {
      setValidationErr(
        lang === 'ar' ? 'الحد الأقصى للرسالة هو 1000 حرف.' : 'Maximum message length is 1000 characters.'
      );
      return;
    }

    setSending(true);
    try {
      const res = await apiFetch<{ thread: CommentThread; message: CommentMessage }>(
        `/api/v1/comments/target/${targetType}/${targetId}/text`,
        {
          method: 'POST',
          body: JSON.stringify({ text: trimmed }),
        }
      );
      acknowledgeConsent();
      setThread(res.thread);
      setMessages((prev) => [...prev, res.message]);
      setText('');
      triggerPaperPlane();
      showToast(
        lang === 'ar' ? 'تم إرسال رسالتك الخاصة إلى الإدارة' : 'Your private message was sent to school admins',
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send';
      setValidationErr(msg);
      showToast(msg, 'error');
    } finally {
      setSending(false);
    }
  };

  const handleSendVoice = async (blob: Blob, durationSec: number, mimeType: string) => {
    setValidationErr(null);
    setSending(true);
    try {
      const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
      const fd = new FormData();
      fd.append('audio', blob, `voice.${ext}`);
      fd.append('durationSec', String(durationSec));
      const res = await apiFetch<{ thread: CommentThread; message: CommentMessage }>(
        `/api/v1/comments/target/${targetType}/${targetId}/voice`,
        {
          method: 'POST',
          body: fd,
        }
      );
      acknowledgeConsent();
      setThread(res.thread);
      setMessages((prev) => [...prev, res.message]);
      triggerPaperPlane();
      showToast(
        lang === 'ar' ? 'تم إرسال رسالتك الصوتية الخاصة' : 'Your private voice message was sent',
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send voice';
      setValidationErr(msg);
      showToast(msg, 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ duration: 0.22 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={lang === 'ar' ? 'رسالة خاصة للإدارة' : 'Private message to school admins'}
            data-testid="private-comment-sheet"
            className="w-full sm:max-w-xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-[var(--color-border)] flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--color-primary)]">
                  <Lock className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'تعليق / سؤال خاص للإدارة' : 'Private Comment / Question'}</span>
                </div>
                <h3 className="text-base font-extrabold truncate">{targetTitle}</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
                className="p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* First-time privacy banner */}
            <div className="px-5 pt-3">
              <div className="rounded-xl bg-[var(--color-primary)]/10 border border-[var(--color-primary)]/20 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs font-semibold text-[var(--color-primary)]">
                <span className="inline-flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {lang === 'ar'
                      ? 'رسالتك خاصة تماماً. فقط إدارة المدرسة يمكنها قراءتها أو سماعها.'
                      : 'Your message is private. Only school admins can read or hear it.'}
                  </span>
                </span>
                {!consentSeen && (
                  <button
                    type="button"
                    onClick={acknowledgeConsent}
                    className="text-[11px] font-extrabold underline shrink-0 cursor-pointer"
                  >
                    {lang === 'ar' ? 'فهمت' : 'Got it'}
                  </button>
                )}
              </div>
            </div>

            {/* Conversation History */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3 min-h-[160px] max-h-[38vh]">
              {loading ? (
                <div className="space-y-2.5">
                  <div className="h-14 w-3/4 rounded-2xl skeleton-shimmer" />
                  <div className="h-14 w-2/3 ms-auto rounded-2xl skeleton-shimmer" />
                </div>
              ) : messages.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--color-muted)]">
                  {lang === 'ar'
                    ? 'لا توجد رسائل بعد حول هذا العنصر. اكتب سؤالك أو سجّل رسالة صوتية أدناه.'
                    : 'No messages yet for this item. Write your question or record a voice note below.'}
                </div>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.senderRole === 'student';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-2.5 space-y-1.5 ${
                          isMine
                            ? 'bg-[var(--color-primary)] text-white rounded-ee-md'
                            : 'bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] rounded-es-md'
                        }`}
                      >
                        <p className={`text-[11px] font-extrabold ${isMine ? 'text-white/85' : 'text-[var(--color-primary)]'}`}>
                          {isMine
                            ? lang === 'ar'
                              ? 'أنت'
                              : 'You'
                            : pickText(msg.senderDisplayName, lang) || (lang === 'ar' ? 'الإدارة' : 'School Admin')}
                        </p>
                        {msg.deleted ? (
                          <p className="text-xs italic opacity-75">
                            {lang === 'ar' ? 'تم حذف هذه الرسالة من قبل الإدارة.' : 'This message was removed by an admin.'}
                          </p>
                        ) : msg.kind === 'voice' && msg.audioFileId ? (
                          <audio
                            controls
                            src={`/api/v1/audio/${msg.audioFileId}`}
                            className="w-56 sm:w-64 h-9"
                          />
                        ) : (
                          <p className="text-sm whitespace-pre-line leading-relaxed">{msg.text}</p>
                        )}
                        <p className={`text-[10px] tabular-nums ${isMine ? 'text-white/70' : 'text-[var(--color-muted)]'}`}>
                          {msg.createdAt.slice(0, 16).replace('T', ' ')}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Composer Area */}
            <div className="p-4 sm:p-5 border-t border-[var(--color-border)] bg-[var(--color-surface)] space-y-3">
              {isMuted ? (
                <div className="rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30 p-3.5 text-xs font-semibold text-[var(--color-danger)] flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-extrabold">
                      {lang === 'ar' ? 'تم تقييد إرسال التعليقات مؤقتاً لحسابك' : 'Commenting is temporarily muted for your account'}
                    </p>
                    {student?.muteReason && pickText(student.muteReason, lang) && (
                      <p className="mt-0.5">{pickText(student.muteReason, lang)}</p>
                    )}
                  </div>
                </div>
              ) : thread?.status === 'closed' ? (
                <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-border)] p-3 text-center text-xs font-semibold text-[var(--color-muted)]">
                  {lang === 'ar' ? 'تم إغلاق هذه المحادثة من قبل الإدارة.' : 'This conversation has been closed by an admin.'}
                </div>
              ) : (
                <>
                  {/* Mode Switch: Text vs Voice */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setComposerMode('text')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        composerMode === 'text'
                          ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                          : 'bg-[var(--color-background)] border-[var(--color-border)]'
                      }`}
                    >
                      <PenLine className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'رسالة نصية' : 'Text'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setComposerMode('voice')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        composerMode === 'voice'
                          ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                          : 'bg-[var(--color-background)] border-[var(--color-border)]'
                      }`}
                    >
                      <Mic className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'رسالة صوتية' : 'Voice'}</span>
                    </button>
                  </div>

                  {validationErr && (
                    <p className="text-xs font-bold text-[var(--color-danger)]">{validationErr}</p>
                  )}

                  {composerMode === 'text' ? (
                    <form onSubmit={handleSendText} className="space-y-2.5">
                      <textarea
                        rows={3}
                        maxLength={1000}
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        placeholder={
                          lang === 'ar'
                            ? 'اكتب سؤالك أو ملاحظتك الخاصة للإدارة...'
                            : 'Write your private question or comment to the school admin...'
                        }
                        data-testid="private-comment-input"
                        className="w-full p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm focus:outline-2 focus:outline-[var(--color-primary)]"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[var(--color-muted)] tabular-nums">
                          {text.length} / 1000
                        </span>
                        <RippleButton
                          type="submit"
                          size="sm"
                          disabled={sending}
                          data-testid="private-comment-send"
                        >
                          <motion.span
                            animate={
                              sendPlaneFlying
                                ? { x: lang === 'ar' ? -18 : 18, y: -14, opacity: [1, 0.2, 1] }
                                : { x: 0, y: 0, opacity: 1 }
                            }
                            transition={{ duration: 0.45 }}
                            className="inline-flex"
                          >
                            <Send className="w-4 h-4" />
                          </motion.span>
                          <span>
                            {sending
                              ? lang === 'ar'
                                ? 'جارٍ الإرسال…'
                                : 'Sending…'
                              : lang === 'ar'
                                ? 'إرسال'
                                : 'Send'}
                          </span>
                        </RippleButton>
                      </div>
                    </form>
                  ) : (
                    <VoiceRecorder
                      maxSeconds={meta.voiceMaxSeconds}
                      sending={sending}
                      onSend={handleSendVoice}
                      onSwitchToText={() => setComposerMode('text')}
                    />
                  )}
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
