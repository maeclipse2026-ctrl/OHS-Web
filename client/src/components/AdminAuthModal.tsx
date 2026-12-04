import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { KeyRound, Loader2, Lock, Shield, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch, type AdminProfile } from '../lib/api';
import { RippleButton } from './UI';

export const AdminAuthModal: React.FC = () => {
  const { lang, showAdminModal, setShowAdminModal, setAdmin, setShowAdminPanel, refreshBootstrap } = useApp();
  const [checking, setChecking] = useState(true);
  const [hasOwner, setHasOwner] = useState(true);

  // Login fields
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  // First-run Owner Setup fields
  const [setupKey, setSetupKey] = useState('');
  const [displayNameAr, setDisplayNameAr] = useState('أمير حيدر');
  const [displayNameEn, setDisplayNameEn] = useState('Ameer Haider');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!showAdminModal) return;
    setError('');
    setChecking(true);
    apiFetch<{ hasOwner: boolean }>('/api/admin/auth/status')
      .then((res) => setHasOwner(res.hasOwner))
      .catch(() => setHasOwner(true))
      .finally(() => setChecking(false));
  }, [showAdminModal]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ admin: AdminProfile }>('/api/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), password }),
      });
      setAdmin(res.admin);
      setShowAdminModal(false);
      setShowAdminPanel(true);
      setPassword('');
    } catch (err) {
      const eObj = err as Error & { payload?: { errorAr?: string } };
      setError(lang === 'ar' && eObj.payload?.errorAr ? eObj.payload.errorAr : eObj.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetupOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ admin: AdminProfile }>('/api/admin/auth/setup-owner', {
        method: 'POST',
        body: JSON.stringify({
          setupKey: setupKey.trim(),
          username: username.trim(),
          password,
          displayNameAr: displayNameAr.trim(),
          displayNameEn: displayNameEn.trim(),
        }),
      });
      setAdmin(res.admin);
      setShowAdminModal(false);
      setShowAdminPanel(true);
      refreshBootstrap();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {showAdminModal && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4"
          onClick={() => setShowAdminModal(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 14 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            data-testid="admin-auth-modal"
            className="w-full max-w-md rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] p-6 sm:p-7 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[var(--color-primary)] text-white flex items-center justify-center">
                  {hasOwner ? <Lock className="w-5 h-5" /> : <Shield className="w-5 h-5" />}
                </div>
                <h2 className="text-lg font-extrabold">
                  {hasOwner
                    ? lang === 'ar'
                      ? 'تسجيل دخول الإدارة'
                      : 'Admin Sign In'
                    : lang === 'ar'
                      ? 'الإعداد الأولي لحساب المالك'
                      : 'First-Run Owner Setup'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAdminModal(false)}
                aria-label="Close"
                className="p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {checking ? (
              <div className="py-10 flex justify-center">
                <Loader2 className="w-7 h-7 animate-spin text-[var(--color-primary)]" />
              </div>
            ) : hasOwner ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="admin-user" className="block text-sm font-bold">
                    {lang === 'ar' ? 'اسم المستخدم' : 'Username'}
                  </label>
                  <input
                    id="admin-user"
                    type="text"
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="admin-pass" className="block text-sm font-bold">
                    {lang === 'ar' ? 'كلمة المرور' : 'Password'}
                  </label>
                  <input
                    id="admin-pass"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
                  />
                </div>
                {error && (
                  <p role="alert" className="text-xs font-bold text-[var(--color-danger)]">
                    {error}
                  </p>
                )}
                <RippleButton type="submit" className="w-full" disabled={submitting}>
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : lang === 'ar' ? (
                    'دخول'
                  ) : (
                    'Sign In'
                  )}
                </RippleButton>
              </form>
            ) : (
              <form onSubmit={handleSetupOwner} className="space-y-3.5">
                <p className="text-xs text-[var(--color-muted)] leading-relaxed">
                  {lang === 'ar'
                    ? 'أدخل مفتاح الإعداد OWNER_SETUP_KEY من ملف .env لإنشاء حساب المالك لمرة واحدة فقط.'
                    : 'Enter OWNER_SETUP_KEY from your .env file to initialize the Owner account once.'}
                </p>

                <div className="space-y-1">
                  <label htmlFor="setup-key" className="block text-xs font-bold">
                    OWNER_SETUP_KEY
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[var(--color-muted)] absolute top-1/2 -translate-y-1/2 start-3" />
                    <input
                      id="setup-key"
                      type="password"
                      required
                      value={setupKey}
                      onChange={(e) => setSetupKey(e.target.value)}
                      className="w-full h-10 ps-9 pe-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="owner-name-ar" className="block text-xs font-bold">
                      {lang === 'ar' ? 'الاسم بالعربية' : 'Arabic Name'}
                    </label>
                    <input
                      id="owner-name-ar"
                      type="text"
                      required
                      value={displayNameAr}
                      onChange={(e) => setDisplayNameAr(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="owner-name-en" className="block text-xs font-bold">
                      {lang === 'ar' ? 'الاسم بالإنجليزية' : 'English Name'}
                    </label>
                    <input
                      id="owner-name-en"
                      type="text"
                      required
                      value={displayNameEn}
                      onChange={(e) => setDisplayNameEn(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="owner-username" className="block text-xs font-bold">
                    {lang === 'ar' ? 'اسم المستخدم للمالك' : 'Owner Username'}
                  </label>
                  <input
                    id="owner-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="ameer"
                    className="w-full h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="owner-password" className="block text-xs font-bold">
                    {lang === 'ar' ? 'كلمة المرور (6 أحرف على الأقل)' : 'Password (min 6 chars)'}
                  </label>
                  <input
                    id="owner-password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
                  />
                </div>

                {error && (
                  <p role="alert" className="text-xs font-bold text-[var(--color-danger)]">
                    {error}
                  </p>
                )}

                <RippleButton type="submit" className="w-full" disabled={submitting}>
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : lang === 'ar' ? (
                    'إنشاء حساب المالك والدخول'
                  ) : (
                    'Create Owner Account'
                  )}
                </RippleButton>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
