import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  apiFetch,
  type AdminProfile,
  type NewsArticle,
  type NewsCategory,
  type NotificationItem,
  type SiteSettings,
  type StudentProfile,
} from '../lib/api';
import { translations, type Lang } from '../i18n/translations';

const GUEST_DISMISSED_KEY = 'school_portal_dismissed_notifs_v1';
const LANG_STORAGE_KEY = 'school_portal_lang_v1';
const THEME_STORAGE_KEY = 'school_portal_theme_v1';
const A11Y_STORAGE_KEY = 'school_portal_a11y_v1';
const LAST_SEEN_STORAGE_KEY = 'school_portal_last_seen_v1';

export type TextSizePreset = 'sm' | 'md' | 'lg';
export type ToastVariant = 'info' | 'success' | 'error';
export type PortalSectionKey = 'assignments' | 'news' | 'schedule';

export interface A11yPreferences {
  textSize: TextSizePreset;
  highContrast: boolean;
  reduceMotion: boolean;
}

const DEFAULT_SETTINGS: SiteSettings = {
  schoolName: { ar: 'ثانوية المتفوقين الثانية', en: 'Second High School for Outstanding Students' },
  ownerName: { ar: 'أمير حيدر', en: 'Ameer Haider' },
  footerText: {
    ar: 'البوابة التعليمية الرسمية للصف الثاني المتوسط — الشعب (أ، ب، ج)',
    en: 'Official Academic Portal for Grade 2 — Sections A, B, and C',
  },
  defaultLanguage: 'ar',
  logoUrl: '/assets/aistudio/photo_2026-12-02_13-35-03_9322756f.jpg',
  extractedPalette: {
    light: {
      primary: '#1D4ED8',
      secondary: '#0F2147',
      accent: '#C81E3E',
      background: '#F3F6FB',
      surface: '#FFFFFF',
      text: '#0B1324',
      success: '#047857',
      warning: '#B45309',
      danger: '#DC2626',
    },
    dark: {
      primary: '#2F6BF2',
      secondary: '#1E3A7A',
      accent: '#E11D48',
      background: '#070C18',
      surface: '#0F172A',
      text: '#F1F5F9',
      success: '#057A55',
      warning: '#C25E00',
      danger: '#DC2626',
    },
  },
  palette: {
    light: {
      primary: '#1D4ED8',
      secondary: '#0F2147',
      accent: '#C81E3E',
      background: '#F3F6FB',
      surface: '#FFFFFF',
      text: '#0B1324',
      success: '#047857',
      warning: '#B45309',
      danger: '#DC2626',
    },
    dark: {
      primary: '#2F6BF2',
      secondary: '#1E3A7A',
      accent: '#E11D48',
      background: '#070C18',
      surface: '#0F172A',
      text: '#F1F5F9',
      success: '#057A55',
      warning: '#C25E00',
      danger: '#DC2626',
    },
  },
};

function loadA11yPrefs(): A11yPreferences {
  try {
    const raw = localStorage.getItem(A11Y_STORAGE_KEY);
    if (!raw) return { textSize: 'md', highContrast: false, reduceMotion: false };
    const parsed = JSON.parse(raw);
    return {
      textSize: parsed.textSize === 'sm' || parsed.textSize === 'lg' ? parsed.textSize : 'md',
      highContrast: Boolean(parsed.highContrast),
      reduceMotion: Boolean(parsed.reduceMotion),
    };
  } catch {
    return { textSize: 'md', highContrast: false, reduceMotion: false };
  }
}

function loadLocalLastSeen(): Record<PortalSectionKey, string> {
  try {
    const raw = localStorage.getItem(LAST_SEEN_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      assignments: typeof parsed.assignments === 'string' ? parsed.assignments : '',
      news: typeof parsed.news === 'string' ? parsed.news : '',
      schedule: typeof parsed.schedule === 'string' ? parsed.schedule : '',
    };
  } catch {
    return { assignments: '', news: '', schedule: '' };
  }
}

interface AppContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  toggleLang: () => void;
  t: (typeof translations)['ar'] | (typeof translations)['en'];
  darkMode: boolean;
  toggleDarkMode: () => void;
  a11y: A11yPreferences;
  setTextSize: (size: TextSizePreset) => void;
  toggleHighContrast: () => void;
  toggleReduceMotion: () => void;
  settings: SiteSettings;
  setSettings: React.Dispatch<React.SetStateAction<SiteSettings>>;
  categories: NewsCategory[];
  setCategories: React.Dispatch<React.SetStateAction<NewsCategory[]>>;
  latestNews: NewsArticle[];
  notifications: NotificationItem[];
  dismissNotification: (id: string) => Promise<void>;
  student: StudentProfile | null;
  setStudent: React.Dispatch<React.SetStateAction<StudentProfile | null>>;
  logoutStudent: () => Promise<void>;
  admin: AdminProfile | null;
  setAdmin: React.Dispatch<React.SetStateAction<AdminProfile | null>>;
  showRegisterModal: boolean;
  setShowRegisterModal: (open: boolean) => void;
  showAdminModal: boolean;
  setShowAdminModal: (open: boolean) => void;
  showAdminPanel: boolean;
  setShowAdminPanel: (open: boolean) => void;
  showMyMessagesModal: boolean;
  setShowMyMessagesModal: (open: boolean) => void;
  showPushPrefsModal: boolean;
  setShowPushPrefsModal: (open: boolean) => void;
  unreadRepliesCount: number;
  setUnreadRepliesCount: React.Dispatch<React.SetStateAction<number>>;
  completedIds: Set<string>;
  toggleAssignmentDone: (assignmentId: string) => Promise<void>;
  hasNewInSection: (section: PortalSectionKey) => boolean;
  isItemNew: (section: PortalSectionKey, isoDate?: string) => boolean;
  markSectionSeen: (section: PortalSectionKey) => void;
  socket: Socket | null;
  isOnline: boolean;
  meta: {
    today: string;
    timezone: string;
    geminiEnabled: boolean;
    maxUploadMb: number;
    voiceMaxSeconds: number;
    webPushEnabled: boolean;
  };
  toastMessage: string | null;
  toastVariant: ToastVariant;
  showToast: (msg: string, variant?: ToastVariant) => void;
  refreshBootstrap: () => Promise<void>;
  dataVersion: number;
}

const AppContext = createContext<AppContextValue | null>(null);

function loadGuestDismissed(): string[] {
  try {
    const raw = localStorage.getItem(GUEST_DISMISSED_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    return saved === 'en' || saved === 'ar' ? saved : 'ar';
  });
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
  });
  const [a11y, setA11y] = useState<A11yPreferences>(loadA11yPrefs);

  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState<NewsCategory[]>([]);
  const [latestNews, setLatestNews] = useState<NewsArticle[]>([]);
  const [rawNotifications, setRawNotifications] = useState<NotificationItem[]>([]);
  const [guestDismissed, setGuestDismissed] = useState<string[]>(loadGuestDismissed);
  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [showMyMessagesModal, setShowMyMessagesModal] = useState(false);
  const [showPushPrefsModal, setShowPushPrefsModal] = useState(false);
  const [unreadRepliesCount, setUnreadRepliesCount] = useState(0);
  const [completedIds, setCompletedIds] = useState<Set<string>>(() => new Set());
  const [latestTimestamps, setLatestTimestamps] = useState<Record<PortalSectionKey, string | null>>({
    assignments: null,
    news: null,
    schedule: null,
  });
  const [lastSeenSections, setLastSeenSections] = useState<Record<PortalSectionKey, string>>(loadLocalLastSeen);
  const [seenBaseline, setSeenBaseline] = useState<Record<PortalSectionKey, string>>(loadLocalLastSeen);

  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastVariant, setToastVariant] = useState<ToastVariant>('info');
  const [dataVersion, setDataVersion] = useState(0);
  const [meta, setMeta] = useState({
    today: new Date().toISOString().slice(0, 10),
    timezone: 'Asia/Baghdad',
    geminiEnabled: false,
    maxUploadMb: 10,
    voiceMaxSeconds: 60,
    webPushEnabled: false,
  });

  const socketRef = useRef<Socket | null>(null);
  const [socketState, setSocketState] = useState<Socket | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string, variant: ToastVariant = 'info') => {
    setToastMessage(msg);
    setToastVariant(variant);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 4500);
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    localStorage.setItem(LANG_STORAGE_KEY, next);
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'ar' ? 'en' : 'ar');
  }, [lang, setLang]);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      localStorage.setItem(THEME_STORAGE_KEY, next ? 'dark' : 'light');
      return next;
    });
  }, []);

  const updateA11y = useCallback((updater: (prev: A11yPreferences) => A11yPreferences) => {
    setA11y((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(A11Y_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const setTextSize = useCallback(
    (textSize: TextSizePreset) => updateA11y((p) => ({ ...p, textSize })),
    [updateA11y]
  );
  const toggleHighContrast = useCallback(
    () => updateA11y((p) => ({ ...p, highContrast: !p.highContrast })),
    [updateA11y]
  );
  const toggleReduceMotion = useCallback(
    () => updateA11y((p) => ({ ...p, reduceMotion: !p.reduceMotion })),
    [updateA11y]
  );

  // Sync <html> lang, dir, dark class, accessibility classes, and dynamic CSS palette tokens
  useEffect(() => {
    const html = document.documentElement;
    html.lang = lang;
    html.dir = lang === 'ar' ? 'rtl' : 'ltr';
    html.classList.toggle('dark', darkMode);
    html.classList.remove('a11y-text-sm', 'a11y-text-md', 'a11y-text-lg');
    html.classList.add(`a11y-text-${a11y.textSize}`);
    html.classList.toggle('a11y-high-contrast', a11y.highContrast);
    html.classList.toggle('a11y-reduce-motion', a11y.reduceMotion);

    const activeTokens = darkMode ? settings.palette.dark : settings.palette.light;
    if (activeTokens) {
      html.style.setProperty('--color-primary', activeTokens.primary);
      html.style.setProperty('--color-secondary', activeTokens.secondary);
      html.style.setProperty('--color-accent', activeTokens.accent);
      html.style.setProperty('--color-background', activeTokens.background);
      html.style.setProperty('--color-surface', activeTokens.surface);
      html.style.setProperty('--color-text', activeTokens.text);
      html.style.setProperty('--color-success', activeTokens.success);
      html.style.setProperty('--color-warning', activeTokens.warning);
      html.style.setProperty('--color-danger', activeTokens.danger);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) themeMeta.setAttribute('content', activeTokens.primary);
    }
  }, [lang, darkMode, a11y, settings.palette]);

  // Update page title with live school name
  useEffect(() => {
    const name = lang === 'ar' ? settings.schoolName.ar : settings.schoolName.en;
    if (name) document.title = name;
  }, [lang, settings.schoolName]);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await apiFetch<{
        settings: SiteSettings;
        categories: NewsCategory[];
        latestNews: NewsArticle[];
        notifications: NotificationItem[];
        student: StudentProfile | null;
        unreadRepliesCount?: number;
        latestTimestamps?: Record<PortalSectionKey, string | null>;
        meta: {
          today: string;
          timezone: string;
          geminiEnabled: boolean;
          maxUploadMb: number;
          voiceMaxSeconds?: number;
          webPushEnabled?: boolean;
        };
      }>('/api/v1/public/bootstrap', { cacheKey: 'bootstrap' });

      setSettings(data.settings);
      setCategories(data.categories);
      setLatestNews(data.latestNews);
      setRawNotifications(data.notifications);
      setStudent(data.student);
      setUnreadRepliesCount(data.unreadRepliesCount || 0);
      if (data.latestTimestamps) {
        setLatestTimestamps(data.latestTimestamps);
      }
      if (data.student?.lastSeenSections) {
        const merged: Record<PortalSectionKey, string> = {
          assignments: data.student.lastSeenSections.assignments || lastSeenSections.assignments || '',
          news: data.student.lastSeenSections.news || lastSeenSections.news || '',
          schedule: data.student.lastSeenSections.schedule || lastSeenSections.schedule || '',
        };
        setLastSeenSections(merged);
        setSeenBaseline(merged);
      }
      setMeta({
        today: data.meta.today,
        timezone: data.meta.timezone,
        geminiEnabled: data.meta.geminiEnabled,
        maxUploadMb: data.meta.maxUploadMb,
        voiceMaxSeconds: data.meta.voiceMaxSeconds ?? 60,
        webPushEnabled: Boolean(data.meta.webPushEnabled),
      });
      if (!localStorage.getItem(LANG_STORAGE_KEY) && data.settings.defaultLanguage) {
        setLangState(data.settings.defaultLanguage);
      }
    } catch {
      // Offline fallback already handled in apiFetch
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load completions when student logs in
  useEffect(() => {
    if (!student) {
      setCompletedIds(new Set());
      return;
    }
    apiFetch<{ completedIds: string[] }>('/api/v1/student/completions', { silentProgress: true })
      .then((res) => setCompletedIds(new Set(res.completedIds || [])))
      .catch(() => {});
  }, [student]);

  const toggleAssignmentDone = useCallback(
    async (assignmentId: string) => {
      if (!student) {
        setShowRegisterModal(true);
        return;
      }
      const nextDone = !completedIds.has(assignmentId);
      setCompletedIds((prev) => {
        const next = new Set(prev);
        if (nextDone) next.add(assignmentId);
        else next.delete(assignmentId);
        return next;
      });
      try {
        await apiFetch(`/api/v1/student/completions/${assignmentId}`, {
          method: 'PUT',
          body: JSON.stringify({ completed: nextDone }),
          silentProgress: true,
        });
      } catch {
        // Rollback on failure
        setCompletedIds((prev) => {
          const next = new Set(prev);
          if (nextDone) next.delete(assignmentId);
          else next.add(assignmentId);
          return next;
        });
        showToast(lang === 'ar' ? 'تعذر حفظ حالة الواجب' : 'Could not save assignment progress', 'error');
      }
    },
    [student, completedIds, lang, showToast]
  );

  const hasNewInSection = useCallback(
    (section: PortalSectionKey) => {
      const latest = latestTimestamps[section];
      if (!latest) return false;
      const seen = lastSeenSections[section];
      if (!seen) return true;
      return latest > seen;
    },
    [latestTimestamps, lastSeenSections]
  );

  const isItemNew = useCallback(
    (section: PortalSectionKey, isoDate?: string) => {
      if (!isoDate) return false;
      const baseline = seenBaseline[section];
      if (!baseline) return false;
      return isoDate > baseline;
    },
    [seenBaseline]
  );

  const markSectionSeen = useCallback(
    (section: PortalSectionKey) => {
      const nowIso = new Date().toISOString();
      setSeenBaseline((prev) => ({
        ...prev,
        [section]: lastSeenSections[section] || prev[section] || '',
      }));
      setLastSeenSections((prev) => {
        const next = { ...prev, [section]: nowIso };
        try {
          localStorage.setItem(LAST_SEEN_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      if (student) {
        apiFetch('/api/v1/student/last-seen', {
          method: 'POST',
          body: JSON.stringify({ section }),
          silentProgress: true,
        }).catch(() => {});
      }
    },
    [student, lastSeenSections]
  );

  // Check initial admin session silently (no UI hint shown if not logged in)
  useEffect(() => {
    refreshBootstrap();
    apiFetch<{ admin: AdminProfile }>('/api/v1/admin/auth/me', { silentProgress: true })
      .then((res) => setAdmin(res.admin))
      .catch(() => setAdmin(null));
  }, [refreshBootstrap]);

  // Online/offline listeners
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      refreshBootstrap();
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refreshBootstrap]);

  // Socket.IO connection & real-time events
  useEffect(() => {
    const s = io({ withCredentials: true, transports: ['polling', 'websocket'] });
    socketRef.current = s;
    setSocketState(s);

    s.on('settings:updated', (next: SiteSettings) => {
      setSettings(next);
    });

    s.on('categories:updated', (next: NewsCategory[]) => {
      setCategories(next);
      setDataVersion((v) => v + 1);
    });

    s.on('news:created', (item: NewsArticle) => {
      setLatestNews((prev) => {
        if (prev.some((n) => n.id === item.id)) return prev;
        return [item, ...prev]
          .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.publishedAt.localeCompare(a.publishedAt))
          .slice(0, 3);
      });
      setLatestTimestamps((prev) => ({ ...prev, news: item.publishedAt || new Date().toISOString() }));
      setDataVersion((v) => v + 1);
    });

    s.on('news:updated', () => {
      refreshBootstrap();
      setDataVersion((v) => v + 1);
    });

    s.on('news:deleted', () => {
      refreshBootstrap();
      setDataVersion((v) => v + 1);
    });

    s.on('assignment:updated', () => {
      setLatestTimestamps((prev) => ({ ...prev, assignments: new Date().toISOString() }));
      setDataVersion((v) => v + 1);
    });
    s.on('exam:updated', () => {
      setLatestTimestamps((prev) => ({ ...prev, schedule: new Date().toISOString() }));
      setDataVersion((v) => v + 1);
    });
    s.on('schedule:updated', () => setDataVersion((v) => v + 1));

    s.on('notification:created', (item: NotificationItem) => {
      setRawNotifications((prev) => (prev.some((n) => n.id === item.id) ? prev : [item, ...prev]));
    });

    s.on('notification:updated', () => {
      apiFetch<{ items: NotificationItem[] }>('/api/v1/notifications/active', { silentProgress: true })
        .then((res) => setRawNotifications(res.items))
        .catch(() => {});
    });

    s.on('notification:deleted', ({ id }: { id: string }) => {
      setRawNotifications((prev) => prev.filter((n) => n.id !== id));
    });

    s.on('comment:reply', () => {
      setUnreadRepliesCount((c) => c + 1);
      showToast(
        lang === 'ar'
          ? 'لديك رد جديد من الإدارة على رسالتك الخاصة'
          : 'You have a new private reply from the school admin',
        'success'
      );
      setRawNotifications((prev) => {
        if (prev.some((n) => n.id === 'private-reply-alert')) return prev;
        return [
          {
            id: 'private-reply-alert',
            message: {
              ar: 'لديك رد جديد على رسالتك الخاصة — افتح "رسائلي" من قائمة حسابك',
              en: 'You have a new reply to your private message — open "My messages" in your account menu',
            },
            severity: 'info',
            targetType: 'user',
            targetSection: null,
            targetUserId: null,
            targetUserLabel: '',
            startAt: null,
            endAt: null,
            active: true,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ];
      });
    });

    s.on('session:revoked', () => {
      setStudent(null);
      showToast(translations[lang].sessionRevokedMsg, 'error');
    });

    return () => {
      s.disconnect();
      socketRef.current = null;
    };
  }, [refreshBootstrap, showToast, lang]);

  // Join student section & user rooms whenever student changes (verified server-side)
  useEffect(() => {
    const s = socketRef.current;
    if (!s || !student) return;
    s.emit('join:section', student.section);
    s.emit('join:user', student.id);
    apiFetch<{ items: NotificationItem[] }>('/api/v1/notifications/active', { silentProgress: true })
      .then((res) => setRawNotifications(res.items))
      .catch(() => {});
  }, [student]);

  // Hidden keyboard sequence listener (default: kmzx from VITE_ADMIN_KEY_SEQUENCE)
  useEffect(() => {
    const secret = String(import.meta.env.VITE_ADMIN_KEY_SEQUENCE || 'kmzx').toLowerCase();
    let buffer = '';
    let lastTime = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;

      const now = Date.now();
      if (now - lastTime > 2200) buffer = '';
      lastTime = now;
      buffer = (buffer + e.key.toLowerCase()).slice(-secret.length);

      if (buffer === secret) {
        buffer = '';
        if (admin) {
          setShowAdminPanel(true);
        } else {
          setShowAdminModal(true);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [admin]);

  const dismissNotification = useCallback(
    async (id: string) => {
      setRawNotifications((prev) => prev.filter((n) => n.id !== id));
      if (id === 'private-reply-alert') return;
      if (student) {
        await apiFetch(`/api/v1/notifications/${id}/dismiss`, { method: 'POST', silentProgress: true }).catch(() => {});
      } else {
        setGuestDismissed((prev) => {
          const next = Array.from(new Set([...prev, id]));
          localStorage.setItem(GUEST_DISMISSED_KEY, JSON.stringify(next));
          return next;
        });
      }
    },
    [student]
  );

  const logoutStudent = useCallback(async () => {
    await apiFetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => {});
    setStudent(null);
    setUnreadRepliesCount(0);
    setCompletedIds(new Set());
    refreshBootstrap();
    showToast(lang === 'ar' ? 'تم تسجيل الخروج بنجاح' : 'Signed out successfully', 'info');
  }, [refreshBootstrap, lang, showToast]);

  // Filter active notifications by time window and guest local dismissals
  const notifications = useMemo(() => {
    const now = Date.now();
    return rawNotifications.filter((n) => {
      if (!n.active) return false;
      if (!student && guestDismissed.includes(n.id)) return false;
      if (n.startAt && new Date(n.startAt).getTime() > now) return false;
      if (n.endAt && new Date(n.endAt).getTime() < now) return false;
      return true;
    });
  }, [rawNotifications, student, guestDismissed]);

  const value: AppContextValue = {
    lang,
    setLang,
    toggleLang,
    t: translations[lang],
    darkMode,
    toggleDarkMode,
    a11y,
    setTextSize,
    toggleHighContrast,
    toggleReduceMotion,
    settings,
    setSettings,
    categories,
    setCategories,
    latestNews,
    notifications,
    dismissNotification,
    student,
    setStudent,
    logoutStudent,
    admin,
    setAdmin,
    showRegisterModal,
    setShowRegisterModal,
    showAdminModal,
    setShowAdminModal,
    showAdminPanel,
    setShowAdminPanel,
    showMyMessagesModal,
    setShowMyMessagesModal,
    showPushPrefsModal,
    setShowPushPrefsModal,
    unreadRepliesCount,
    setUnreadRepliesCount,
    completedIds,
    toggleAssignmentDone,
    hasNewInSection,
    isItemNew,
    markSectionSeen,
    socket: socketState,
    isOnline,
    meta,
    toastMessage,
    toastVariant,
    showToast,
    refreshBootstrap,
    dataVersion,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
