import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Accessibility,
  AlertCircle,
  Bell,
  CheckCircle2,
  ChevronDown,
  Contrast,
  Globe,
  Info,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Sparkles,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useApp, type PortalSectionKey } from '../context/AppContext';
import { pickStudentName, pickText, subscribeLoadingState } from '../lib/api';
import { TopNotificationBar } from './TopNotificationBar';
import { PWAInstallButton, PWAStatusOverlays, RippleButton } from './UI';
import { SECTION_LABELS } from '@shared/timetable.js';

function getRouteIndex(pathname: string): number {
  if (pathname === '/' || pathname === '') return 0;
  if (pathname.startsWith('/assignments')) return 1;
  if (pathname.startsWith('/news')) return 2;
  if (pathname.startsWith('/schedule')) return 3;
  return 4;
}

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    lang,
    toggleLang,
    t,
    darkMode,
    toggleDarkMode,
    a11y,
    setTextSize,
    toggleHighContrast,
    toggleReduceMotion,
    settings,
    student,
    logoutStudent,
    setShowRegisterModal,
    setShowMyMessagesModal,
    setShowPushPrefsModal,
    unreadRepliesCount,
    hasNewInSection,
    toastMessage,
    toastVariant,
  } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [a11yOpen, setA11yOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const a11yRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  // Track navigation direction between sections (flips automatically in RTL)
  const prevRouteIdxRef = useRef<number>(getRouteIndex(location.pathname));
  const currentRouteIdx = getRouteIndex(location.pathname);
  const navDirection = currentRouteIdx >= prevRouteIdxRef.current ? 1 : -1;
  useEffect(() => {
    prevRouteIdxRef.current = currentRouteIdx;
  }, [currentRouteIdx]);

  // Subscribe to global API loading state for thin top progress bar
  useEffect(() => subscribeLoadingState(setIsLoading), []);

  // Close popovers on outside click / Escape
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (a11yRef.current && !a11yRef.current.contains(e.target as Node)) setA11yOpen(false);
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) setUserMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setA11yOpen(false);
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const navItems: Array<{ path: string; label: string; sectionKey?: PortalSectionKey }> = [
    { path: '/', label: t.navHome },
    { path: '/assignments', label: t.navAssignments, sectionKey: 'assignments' },
    { path: '/news', label: t.navNews, sectionKey: 'news' },
    { path: '/schedule', label: t.navSchedule, sectionKey: 'schedule' },
  ];

  const schoolName = pickText(settings.schoolName, lang);
  const ownerName = pickText(settings.ownerName, lang);
  const footerText = pickText(settings.footerText, lang);
  const studentName = pickStudentName(student, lang);

  // Direction-aware horizontal slide distance (flips in RTL)
  const rtlMultiplier = lang === 'ar' ? -1 : 1;
  const slideOffset = a11y.reduceMotion ? 0 : navDirection * rtlMultiplier * 26;

  const toastStyles = {
    info: 'bg-[var(--color-secondary)] text-white',
    success: 'bg-[var(--color-success)] text-white',
    error: 'bg-[var(--color-danger)] text-white',
  }[toastVariant];
  const ToastIcon = { info: Info, success: CheckCircle2, error: AlertCircle }[toastVariant];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-background)] text-[var(--color-text)]">
      {/* Thin animated progress bar at the very top while data loads */}
      <AnimatePresence>
        {isLoading && (
          <motion.div
            initial={{ scaleX: 0, opacity: 0.9 }}
            animate={{ scaleX: 0.88, opacity: 1 }}
            exit={{ scaleX: 1, opacity: 0 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
            aria-hidden="true"
            className="fixed top-0 inset-x-0 h-[3px] z-[80] origin-left rtl:origin-right bg-gradient-to-r from-[var(--color-primary)] via-[var(--color-accent)] to-[var(--color-success)] pointer-events-none"
          />
        )}
      </AnimatePresence>

      {/* Slim notification bar at the VERY TOP above everything else */}
      <TopNotificationBar />

      {/* Main Header */}
      <header className="sticky top-0 z-40 bg-[var(--color-surface)]/88 backdrop-blur-xl border-b border-[var(--color-border)] shadow-[var(--shadow-card)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-3">
          {/* Zone 1: School Logo & Name */}
          <Link
            to="/"
            className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 md:flex-initial focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] rounded-xl"
          >
            <img
              src={settings.logoUrl}
              alt={schoolName}
              referrerPolicy="no-referrer"
              className="w-9 h-9 sm:w-11 sm:h-11 rounded-full object-contain bg-white p-0.5 ring-2 ring-[var(--color-primary)]/20 shadow-xs shrink-0"
            />
            <span className="font-extrabold text-sm sm:text-base tracking-tight whitespace-nowrap truncate md:max-w-[210px]">
              {schoolName}
            </span>
          </Link>

          {/* Zone 2: ONLY the 4 main navigation links with gliding shared-layout highlight pill & New dots */}
          <nav
            aria-label={lang === 'ar' ? 'التنقل الرئيسي' : 'Main navigation'}
            className="hidden md:flex items-center gap-1 p-1.5 rounded-2xl bg-[var(--color-background)] border border-[var(--color-border)] shrink-0"
          >
            {navItems.map((item) => {
              const isActive =
                item.path === '/'
                  ? location.pathname === '/'
                  : location.pathname.startsWith(item.path);
              const showDot = !isActive && item.sectionKey ? hasNewInSection(item.sectionKey) : false;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`relative px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'text-white'
                      : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="main-nav-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-secondary)] shadow-[0_6px_16px_-6px_var(--color-primary)] ring-1 ring-white/20"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    <span>{item.label}</span>
                    {showDot && (
                      <span
                        aria-label={lang === 'ar' ? 'محتوى جديد' : 'New content'}
                        className="w-2 h-2 rounded-full bg-[var(--color-accent)] ring-2 ring-[var(--color-surface)]"
                      />
                    )}
                  </span>
                </Link>
              );
            })}
          </nav>

          {/* Zone 3: Accessibility, Theme Toggle, Push Bell, PWA Install, and Student Menu / Register */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Accessibility Dropdown Menu (A- / A / A+, High Contrast, Reduce Motion) */}
            <div ref={a11yRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setA11yOpen((v) => !v);
                  setUserMenuOpen(false);
                }}
                aria-label={lang === 'ar' ? 'إعدادات سهولة الوصول' : 'Accessibility settings'}
                aria-expanded={a11yOpen}
                title={lang === 'ar' ? 'سهولة الوصول' : 'Accessibility'}
                data-testid="a11y-menu-btn"
                className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl inline-flex items-center justify-center border transition-colors cursor-pointer ${
                  a11y.highContrast || a11y.reduceMotion || a11y.textSize !== 'md'
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10 text-[var(--color-primary)]'
                    : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-black/[0.04] dark:hover:bg-white/[0.08]'
                }`}
              >
                <Accessibility className="w-4 h-4" />
              </button>

              <AnimatePresence>
                {a11yOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    transition={{ duration: 0.16 }}
                    role="menu"
                    data-testid="a11y-menu-panel"
                    className="absolute end-0 mt-2 w-64 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-2xl p-4 space-y-3.5 z-50"
                  >
                    <p className="text-xs font-extrabold text-[var(--color-muted)]">
                      {lang === 'ar' ? 'إعدادات العرض وسهولة الوصول' : 'Display & Accessibility'}
                    </p>

                    {/* Text Size Controls */}
                    <div className="space-y-1.5">
                      <span className="text-xs font-bold block">
                        {lang === 'ar' ? 'حجم الخط' : 'Text Size'}
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'sm', label: 'A−' },
                            { id: 'md', label: 'A' },
                            { id: 'lg', label: 'A+' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setTextSize(opt.id)}
                            data-testid={`a11y-size-${opt.id}`}
                            className={`py-1.5 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                              a11y.textSize === opt.id
                                ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                                : 'bg-[var(--color-background)] border-[var(--color-border)] hover:border-[var(--color-primary)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* High Contrast Toggle */}
                    <button
                      type="button"
                      onClick={toggleHighContrast}
                      data-testid="a11y-contrast-toggle"
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs font-bold cursor-pointer hover:border-[var(--color-primary)]"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Contrast className="w-4 h-4 text-[var(--color-primary)]" />
                        <span>{lang === 'ar' ? 'تباين عالٍ' : 'High contrast'}</span>
                      </span>
                      <span
                        className={`w-8 h-4.5 rounded-full transition-colors inline-flex items-center p-0.5 ${
                          a11y.highContrast ? 'bg-[var(--color-primary)] justify-end' : 'bg-slate-400/40 justify-start'
                        }`}
                      >
                        <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs" />
                      </span>
                    </button>

                    {/* Reduce Motion Toggle */}
                    <button
                      type="button"
                      onClick={toggleReduceMotion}
                      data-testid="a11y-motion-toggle"
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs font-bold cursor-pointer hover:border-[var(--color-primary)]"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-[var(--color-primary)]" />
                        <span>{lang === 'ar' ? 'تقليل الحركة' : 'Reduce motion'}</span>
                      </span>
                      <span
                        className={`w-8 h-4.5 rounded-full transition-colors inline-flex items-center p-0.5 ${
                          a11y.reduceMotion ? 'bg-[var(--color-primary)] justify-end' : 'bg-slate-400/40 justify-start'
                        }`}
                      >
                        <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs" />
                      </span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={darkMode ? t.lightMode : t.darkMode}
              title={darkMode ? t.lightMode : t.darkMode}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl inline-flex items-center justify-center border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-black/[0.04] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {!student && (
              <button
                type="button"
                onClick={() => setShowPushPrefsModal(true)}
                aria-label={lang === 'ar' ? 'الإشعارات الفورية' : 'Push notifications'}
                title={lang === 'ar' ? 'الإشعارات الفورية' : 'Push notifications'}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl inline-flex items-center justify-center border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-black/[0.04] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
              </button>
            )}

            <PWAInstallButton />

            {student ? (
              <div ref={userMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen((v) => !v);
                    setA11yOpen(false);
                  }}
                  data-testid="student-user-menu-btn"
                  aria-expanded={userMenuOpen}
                  className="relative flex items-center gap-2 px-2.5 sm:px-3 h-9 sm:h-10 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs font-bold hover:border-[var(--color-primary)] transition-colors cursor-pointer"
                >
                  <User className="w-4 h-4 text-[var(--color-primary)] shrink-0" />
                  <span className="hidden sm:inline max-w-[100px] truncate">{studentName}</span>
                  <span className="hidden sm:inline text-[var(--color-primary)]">
                    {lang === 'ar'
                      ? SECTION_LABELS[student.section].shortAr
                      : SECTION_LABELS[student.section].shortEn}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--color-muted)]" />
                  {unreadRepliesCount > 0 && (
                    <span
                      aria-label={lang === 'ar' ? 'ردود جديدة' : 'Unread replies'}
                      className="absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--color-danger)] text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums"
                    >
                      {unreadRepliesCount}
                    </span>
                  )}
                </button>

                <AnimatePresence>
                  {userMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.96 }}
                      transition={{ duration: 0.16 }}
                      role="menu"
                      data-testid="student-user-menu"
                      className="absolute end-0 mt-2 w-60 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-2xl p-2 space-y-1 z-50"
                    >
                      <div className="px-3 py-2 border-b border-[var(--color-border)]">
                        <p className="text-xs font-extrabold truncate">{studentName}</p>
                        <p className="text-[11px] text-[var(--color-muted)]">
                          {student.grade} · {SECTION_LABELS[student.section][lang]}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          setShowMyMessagesModal(true);
                        }}
                        data-testid="my-messages-menu-item"
                        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-bold hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          <MessageSquare className="w-4 h-4 text-[var(--color-primary)]" />
                          <span>{lang === 'ar' ? 'رسائلي' : 'My messages'}</span>
                        </span>
                        {unreadRepliesCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-md bg-[var(--color-danger)] text-white text-[10px] font-extrabold tabular-nums">
                            {unreadRepliesCount}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          setShowPushPrefsModal(true);
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                      >
                        <Bell className="w-4 h-4 text-[var(--color-primary)]" />
                        <span>{lang === 'ar' ? 'الإشعارات الفورية' : 'Push notifications'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          logoutStudent();
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10 cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>{t.logout}</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <RippleButton
                size="sm"
                onClick={() => setShowRegisterModal(true)}
                aria-label={t.register}
                className="px-2.5 sm:px-3.5"
              >
                <User className="w-4 h-4" />
                <span className="text-xs sm:text-sm">{t.register}</span>
              </RippleButton>
            )}

            {/* Mobile menu toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle menu"
              aria-expanded={mobileMenuOpen}
              className="md:hidden w-9 h-9 rounded-xl inline-flex items-center justify-center border border-[var(--color-border)] bg-[var(--color-surface)] cursor-pointer shrink-0"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.nav
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="md:hidden overflow-hidden border-t border-[var(--color-border)] bg-[var(--color-surface)]"
            >
              <div className="px-4 py-3 flex flex-col gap-1.5">
                {navItems.map((item) => {
                  const isActive =
                    item.path === '/'
                      ? location.pathname === '/'
                      : location.pathname.startsWith(item.path);
                  const showDot = !isActive && item.sectionKey ? hasNewInSection(item.sectionKey) : false;
                  return (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() => {
                        navigate(item.path);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full text-start px-4 py-3 rounded-xl font-semibold text-sm transition-colors flex items-center justify-between ${
                        isActive
                          ? 'bg-[var(--color-primary)] text-white'
                          : 'text-[var(--color-text)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span>{item.label}</span>
                      {showDot && (
                        <span className="px-2 py-0.5 rounded-full bg-[var(--color-accent)] text-white text-[10px] font-extrabold">
                          {lang === 'ar' ? 'جديد' : 'New'}
                        </span>
                      )}
                    </button>
                  );
                })}
                {student && (
                  <div className="mt-1 pt-2 border-t border-[var(--color-border)] flex items-center justify-between px-2 text-xs text-[var(--color-muted)]">
                    <span>
                      {studentName} · {lang === 'ar' ? SECTION_LABELS[student.section].ar : SECTION_LABELS[student.section].en}
                    </span>
                  </div>
                )}
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>

      {/* Main Content with direction-aware RTL/LTR page transition */}
      <main className="flex-1 w-full">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${location.pathname}-${lang}`}
            initial={{ opacity: 0, x: slideOffset }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -slideOffset }}
            transition={{ duration: a11y.reduceMotion ? 0.01 : 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="w-full"
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Clean Footer showing School Name + Owner Name */}
      <footer className="mt-auto border-t border-[var(--color-border)] bg-[var(--color-surface)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pe-4 sm:pe-32 pb-20 sm:pb-6 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm">
          <div className="flex items-center gap-3">
            <img
              src={settings.logoUrl}
              alt={schoolName}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-contain bg-white p-0.5 border border-[var(--color-border)]"
            />
            <div>
              <p className="font-bold text-[var(--color-text)]">{schoolName}</p>
              {footerText && <p className="text-xs text-[var(--color-muted)]">{footerText}</p>}
            </div>
          </div>
          <div className="text-xs sm:text-sm text-[var(--color-muted)] flex items-center gap-2">
            <span>{t.ownerLabel}:</span>
            <span className="font-bold text-[var(--color-text)]">{ownerName}</span>
          </div>
        </div>
      </footer>

      {/* Fixed Globe Language Toggle Button in screen corner on EVERY page */}
      <motion.button
        type="button"
        whileHover={a11y.reduceMotion ? undefined : { scale: 1.07 }}
        whileTap={a11y.reduceMotion ? undefined : { scale: 0.94 }}
        onClick={toggleLang}
        aria-label={t.switchLanguage}
        title={t.switchLanguage}
        data-testid="language-toggle"
        className="fixed bottom-5 end-5 z-40 h-12 px-4 rounded-2xl bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-secondary)] text-white shadow-[0_12px_26px_-6px_var(--color-primary)] flex items-center gap-2 font-bold text-sm border border-white/25 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
      >
        <Globe className="w-4 h-4" />
        <span>{lang === 'ar' ? 'EN' : 'عربي'}</span>
      </motion.button>

      {/* Toast message with semantic variant */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.22 }}
            role="status"
            aria-live="polite"
            className={`fixed bottom-20 end-5 z-50 max-w-sm rounded-2xl px-4 py-3 text-sm font-semibold shadow-xl flex items-center gap-2.5 ${toastStyles}`}
          >
            <ToastIcon className="w-4 h-4 shrink-0" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <PWAStatusOverlays />
    </div>
  );
};
