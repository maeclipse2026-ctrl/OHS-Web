import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Loader2, ShieldCheck, Sparkles, UserPlus, X } from 'lucide-react';
import { SECTION_LABELS, SECTIONS, type SectionId } from '@shared/timetable.js';
import { useApp } from '../context/AppContext';
import { apiFetch, type StudentProfile } from '../lib/api';
import { RippleButton } from './UI';

interface ConflictInfo {
  userId: string;
  section: SectionId;
  requestedName: string;
  messageAr: string;
  messageEn: string;
}

export const RegisterModal: React.FC = () => {
  const {
    lang,
    t,
    showRegisterModal,
    setShowRegisterModal,
    setStudent,
    socket,
    meta,
    showToast,
  } = useApp();

  const [primaryName, setPrimaryName] = useState('');
  const [secondaryName, setSecondaryName] = useState('');
  const [grade, setGrade] = useState(lang === 'ar' ? 'الثاني' : 'Second Grade');
  const [section, setSection] = useState<SectionId>('A');
  const [submitting, setSubmitting] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [error, setError] = useState('');

  const [conflict, setConflict] = useState<ConflictInfo | null>(null);
  const [waitingRequestId, setWaitingRequestId] = useState<string | null>(null);
  const [requestResult, setRequestResult] = useState<'pending' | 'approved' | 'rejected' | null>(null);

  useEffect(() => {
    if (!showRegisterModal) {
      setError('');
      setConflict(null);
      setWaitingRequestId(null);
      setRequestResult(null);
    }
  }, [showRegisterModal]);

  // Listen in real time for admin decision on pending login request
  useEffect(() => {
    if (!socket || !waitingRequestId) return;
    socket.emit('join:login-request', waitingRequestId);

    const onResolved = async (payload: {
      requestId: string;
      status: 'approved' | 'rejected';
      claimToken?: string | null;
    }) => {
      if (payload.requestId !== waitingRequestId) return;
      setRequestResult(payload.status);
      if (payload.status === 'approved' && payload.claimToken) {
        try {
          const res = await apiFetch<{ student: StudentProfile }>('/api/auth/claim-request', {
            method: 'POST',
            body: JSON.stringify({ requestId: payload.requestId, claimToken: payload.claimToken }),
          });
          setStudent(res.student);
          showToast(t.requestApprovedMsg);
          window.setTimeout(() => setShowRegisterModal(false), 900);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Claim failed');
        }
      }
    };

    socket.on('login-request:resolved', onResolved);
    return () => {
      socket.off('login-request:resolved', onResolved);
    };
  }, [socket, waitingRequestId, setStudent, showToast, setShowRegisterModal, t.requestApprovedMsg]);

  const handleTransliterate = async () => {
    if (!primaryName.trim()) return;
    setTranslating(true);
    try {
      const targetLang = lang === 'ar' ? 'en' : 'ar';
      const res = await apiFetch<{ result: string }>('/api/ai/transliterate', {
        method: 'POST',
        body: JSON.stringify({ text: primaryName.trim(), targetLang }),
      });
      if (res.result) setSecondaryName(res.result);
    } catch {
      // Keep editable manually
    } finally {
      setTranslating(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setConflict(null);
    if (primaryName.trim().length < 2) {
      setError(lang === 'ar' ? 'يرجى إدخال الاسم الكامل.' : 'Please enter your full name.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ student: StudentProfile }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          primaryName: primaryName.trim(),
          secondaryName: secondaryName.trim(),
          primaryLang: lang,
          grade: grade.trim() || 'الثاني',
          section,
        }),
      });
      setStudent(res.student);
      setShowRegisterModal(false);
    } catch (err) {
      const eObj = err as Error & { status?: number; payload?: Record<string, unknown> };
      if (eObj.status === 409 && eObj.payload?.code === 'ALREADY_LOGGED_IN') {
        setConflict(eObj.payload as unknown as ConflictInfo);
      } else {
        setError(eObj.message || 'Registration failed');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendLoginRequest = async () => {
    if (!conflict) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await apiFetch<{ request: { id: string } }>('/api/auth/login-request', {
        method: 'POST',
        body: JSON.stringify({
          userId: conflict.userId,
          requestedName: conflict.requestedName,
          section: conflict.section,
        }),
      });
      setWaitingRequestId(res.request.id);
      setRequestResult('pending');
    } catch (err) {
      const eObj = err as Error & { payload?: { errorAr?: string; errorEn?: string } };
      setError(
        lang === 'ar'
          ? eObj.payload?.errorAr || eObj.message
          : eObj.payload?.errorEn || eObj.message
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {showRegisterModal && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setShowRegisterModal(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="register-modal-title"
            className="w-full max-w-md rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] p-6 sm:p-7 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[var(--color-primary)]/10 text-[var(--color-primary)] flex items-center justify-center">
                  <UserPlus className="w-5 h-5" />
                </div>
                <h2 id="register-modal-title" className="text-lg font-extrabold">
                  {t.registerModalTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowRegisterModal(false)}
                aria-label={t.close}
                className="p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {waitingRequestId ? (
              <div className="py-6 text-center space-y-4">
                {requestResult === 'pending' && (
                  <>
                    <Loader2 className="w-12 h-12 mx-auto text-[var(--color-primary)] animate-spin" />
                    <h3 className="text-lg font-extrabold">{t.waitingApprovalTitle}</h3>
                    <p className="text-sm text-[var(--color-muted)] leading-relaxed">{t.waitingApprovalDesc}</p>
                  </>
                )}
                {requestResult === 'approved' && (
                  <>
                    <CheckCircle2 className="w-12 h-12 mx-auto text-[var(--color-success)]" />
                    <h3 className="text-lg font-extrabold text-[var(--color-success)]">{t.requestApprovedMsg}</h3>
                  </>
                )}
                {requestResult === 'rejected' && (
                  <>
                    <AlertCircle className="w-12 h-12 mx-auto text-[var(--color-danger)]" />
                    <h3 className="text-lg font-extrabold text-[var(--color-danger)]">{t.requestRejectedMsg}</h3>
                    <RippleButton variant="secondary" onClick={() => setWaitingRequestId(null)}>
                      {t.close}
                    </RippleButton>
                  </>
                )}
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="rounded-xl bg-[var(--color-background)] border border-[var(--color-border)] p-3.5 flex items-start gap-2.5 text-xs text-[var(--color-muted)] leading-relaxed">
                  <ShieldCheck className="w-4 h-4 text-[var(--color-success)] shrink-0 mt-0.5" />
                  <p>{t.registerPrivacyNote}</p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="reg-primary-name" className="block text-sm font-bold">
                    {t.fullNameLabel}
                  </label>
                  <input
                    id="reg-primary-name"
                    type="text"
                    required
                    value={primaryName}
                    onChange={(e) => setPrimaryName(e.target.value)}
                    placeholder={lang === 'ar' ? 'مثال: علي حسين محمد' : 'e.g., Ali Hussein Mohammed'}
                    className="w-full h-11 px-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm focus:outline-2 focus:outline-[var(--color-primary)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="reg-secondary-name" className="block text-sm font-bold">
                      {t.otherLangNameLabel}
                    </label>
                    {meta.geminiEnabled && (
                      <button
                        type="button"
                        disabled={translating || !primaryName.trim()}
                        onClick={handleTransliterate}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[var(--color-primary)] hover:underline disabled:opacity-40 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{t.fillOtherLang}</span>
                      </button>
                    )}
                  </div>
                  <input
                    id="reg-secondary-name"
                    type="text"
                    value={secondaryName}
                    onChange={(e) => setSecondaryName(e.target.value)}
                    placeholder={lang === 'ar' ? 'Ali Hussein Mohammed' : 'علي حسين محمد'}
                    className="w-full h-11 px-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm focus:outline-2 focus:outline-[var(--color-primary)]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="reg-grade" className="block text-sm font-bold">
                      {t.gradeFieldLabel}
                    </label>
                    <input
                      id="reg-grade"
                      type="text"
                      value={grade}
                      onChange={(e) => setGrade(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="reg-section" className="block text-sm font-bold">
                      {t.sectionFieldLabel}
                    </label>
                    <select
                      id="reg-section"
                      value={section}
                      onChange={(e) => setSection(e.target.value as SectionId)}
                      className="w-full h-11 px-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm font-semibold"
                    >
                      {SECTIONS.map((s) => (
                        <option key={s} value={s}>
                          {lang === 'ar' ? SECTION_LABELS[s].ar : SECTION_LABELS[s].en}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {conflict && (
                  <div className="rounded-xl border border-[var(--color-warning)]/40 bg-[var(--color-warning)]/10 p-4 space-y-3 text-sm">
                    <p className="font-semibold text-[var(--color-text)]">
                      {lang === 'ar' ? conflict.messageAr : conflict.messageEn}
                    </p>
                    <RippleButton
                      type="button"
                      variant="primary"
                      className="w-full"
                      disabled={submitting}
                      onClick={handleSendLoginRequest}
                    >
                      {t.sendLoginRequest}
                    </RippleButton>
                  </div>
                )}

                {error && (
                  <p role="alert" className="text-xs font-bold text-[var(--color-danger)]">
                    {error}
                  </p>
                )}

                {!conflict && (
                  <RippleButton type="submit" className="w-full" disabled={submitting}>
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : t.confirmRegister}
                  </RippleButton>
                )}
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
