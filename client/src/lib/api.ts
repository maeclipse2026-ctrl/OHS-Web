import type { DayKey, SchoolDayKey, SectionId, SubjectId, SubjectInfo } from '@shared/timetable.js';

export interface BilingualText {
  ar: string;
  en: string;
}

export interface PaletteTokens {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  text: string;
  success: string;
  warning: string;
  danger: string;
}

export interface ThemePalettes {
  light: PaletteTokens;
  dark: PaletteTokens;
}

export interface SiteSettings {
  schoolName: BilingualText;
  ownerName: BilingualText;
  footerText: BilingualText;
  defaultLanguage: 'ar' | 'en';
  logoUrl: string;
  extractedPalette: ThemePalettes;
  palette: ThemePalettes;
}

export interface StudentProfile {
  id: string;
  nameAr: string;
  nameEn: string;
  grade: string;
  section: SectionId;
  mutedUntil?: string | null;
  muteReason?: BilingualText;
  lastSeenSections?: {
    assignments?: string;
    news?: string;
    schedule?: string;
  };
}

export type AdminPermission =
  | 'assignments'
  | 'news'
  | 'newsCategories'
  | 'exams'
  | 'teachers'
  | 'notifications'
  | 'loginRequests'
  | 'users'
  | 'comments'
  | 'statistics'
  | 'scheduled';

export interface AdminProfile {
  id: string;
  username: string;
  role: 'owner' | 'admin';
  displayName: BilingualText;
  permissions: Record<AdminPermission, boolean>;
  createdAt: string;
}

export type PublishStatus = 'draft' | 'scheduled' | 'published';

export interface AssignmentItem {
  id: string;
  date: string;
  weekday: SchoolDayKey;
  section: SectionId;
  period: number;
  subjectId: SubjectId;
  text: BilingualText;
  dueDate: string;
  attachmentUrl: string;
  attachmentName: string;
  attachmentType: string;
  status?: PublishStatus;
  scheduledFor?: string | null;
  createdByName?: BilingualText;
  createdAt: string;
}

export interface DailyLessonSlot {
  period: number;
  subjectId: SubjectId;
  subject: SubjectInfo;
  teacherName: BilingualText;
  assignment: AssignmentItem | null;
}

export interface DailyAssignmentsResponse {
  date: string;
  weekday: DayKey;
  section: SectionId;
  isWeekend: boolean;
  lessons: DailyLessonSlot[];
}

export interface NewsCategory {
  id: string;
  name: BilingualText;
  color: string;
  order: number;
}

export interface NewsArticle {
  id: string;
  categoryId: string;
  title: BilingualText;
  body: BilingualText;
  imageUrl: string;
  pinned: boolean;
  publishedAt: string;
  status?: PublishStatus;
  scheduledFor?: string | null;
  createdByName?: BilingualText;
  createdAt: string;
}

export interface ExamItem {
  id: string;
  subjectId: SubjectId;
  sections: SectionId[];
  date: string;
  time: string;
  notes: BilingualText;
  status?: PublishStatus;
  scheduledFor?: string | null;
  createdAt: string;
}

export interface TeacherEntry {
  id: string;
  section: SectionId;
  day: SchoolDayKey;
  period: number;
  teacherName: BilingualText;
}

export interface NotificationItem {
  id: string;
  message: BilingualText;
  severity: 'info' | 'success' | 'warning' | 'urgent';
  targetType: 'everyone' | 'section' | 'user';
  targetSection: SectionId | null;
  targetUserId: string | null;
  targetUserLabel: string;
  startAt: string | null;
  endAt: string | null;
  active: boolean;
  status?: PublishStatus;
  scheduledFor?: string | null;
  dismissalCount?: number;
  createdAt: string;
}

export interface LoginRequestItem {
  id: string;
  userId: string;
  requestedName: string;
  section: SectionId;
  status: 'pending' | 'approved' | 'rejected';
  signOutOtherDevice: boolean;
  reviewedByName: BilingualText | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface ActivityLogItem {
  id: string;
  adminId: string;
  adminName: BilingualText;
  action: string;
  itemType: string;
  description: BilingualText;
  createdAt: string;
}

export interface CommentThread {
  id: string;
  targetType: 'assignment' | 'news';
  targetId: string;
  targetLabel: BilingualText;
  studentId: string;
  studentNameAr: string;
  studentNameEn: string;
  studentGrade: string;
  studentSection: SectionId;
  status: 'open' | 'answered' | 'closed';
  claimedByAdminId: string | null;
  claimedByAdminName: BilingualText | null;
  claimedUntil: string | null;
  unreadByAdmin: boolean;
  unreadByStudent: boolean;
  hasFlagged: boolean;
  lastMessageAt: string;
  lastMessagePreview: string;
  createdAt: string;
}

export interface CommentMessage {
  id: string;
  threadId: string;
  senderRole: 'student' | 'admin';
  senderDisplayName: BilingualText;
  kind: 'text' | 'voice';
  text: string;
  audioFileId: string;
  audioDurationSec: number;
  audioMime: string;
  flagged: boolean;
  flagReason: string;
  deleted: boolean;
  createdAt: string;
}

export interface OnlineAdmin {
  id: string;
  displayName: BilingualText;
  role: 'owner' | 'admin';
  canComments: boolean;
}

export interface PushPrefs {
  assignments: boolean;
  news: boolean;
  newsCategoryIds: string[];
  examReminder: boolean;
  commentReplies: boolean;
  targeted: boolean;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
}

export interface AnalyticsSummary {
  dateFrom: string;
  dateTo: string;
  totalViews: number;
  viewsBySection: Record<string, number>;
  viewsByDay: Array<{ date: string; count: number }>;
  topNews: Array<{ id: string; title: BilingualText; views: number }>;
  completionBySection: Record<SectionId, { totalAssignments: number; totalCompletions: number; percent: number }>;
  commentsStats: { totalThreads: number; open: number; answered: number; closed: number; flagged: number };
  studentsBySection: Record<SectionId, { registered: number; active: number }>;
}

export interface ScheduledContentBundle {
  assignments: AssignmentItem[];
  news: NewsArticle[];
  exams: ExamItem[];
  notifications: NotificationItem[];
}

export interface BackupRecord {
  id: string;
  filename: string;
  fileId: string;
  sizeBytes: number;
  includeVoice: boolean;
  trigger: 'manual' | 'scheduled';
  createdByName: BilingualText;
  createdAt: string;
}

export type DueBadgeStatus = 'overdue' | 'due_today' | 'due_tomorrow' | 'upcoming' | 'none';

export function getDueBadgeStatus(dueDate: string | undefined | null, todayStr: string): DueBadgeStatus {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return 'none';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(todayStr)) return 'none';
  const [dy, dm, dd] = dueDate.split('-').map(Number);
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const diffDays = Math.round((Date.UTC(dy, dm - 1, dd) - Date.UTC(ty, tm - 1, td)) / 86400000);
  if (diffDays < 0) return 'overdue';
  if (diffDays === 0) return 'due_today';
  if (diffDays === 1) return 'due_tomorrow';
  return 'upcoming';
}

const CACHE_PREFIX = 'school_portal_cache_v1:';
const PRIVATE_URL_PATTERN = /\/api\/(v1\/)?(admin|auth|comments|audio|push|me|student|progress|backup|notifications)/i;

// Global in-flight request counter for the top loading progress bar
let inflightCount = 0;
const loadingListeners = new Set<(loading: boolean) => void>();

export function subscribeLoadingState(listener: (loading: boolean) => void): () => void {
  loadingListeners.add(listener);
  listener(inflightCount > 0);
  return () => {
    loadingListeners.delete(listener);
  };
}

function notifyLoading(delta: number) {
  inflightCount = Math.max(0, inflightCount + delta);
  const active = inflightCount > 0;
  for (const fn of loadingListeners) {
    fn(active);
  }
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit & { cacheKey?: string; silentProgress?: boolean } = {}
): Promise<T> {
  const { cacheKey, silentProgress, headers, ...rest } = options;
  const normalizedUrl = url.startsWith('/api/') && !url.startsWith('/api/v1/')
    ? url.replace(/^\/api\//, '/api/v1/')
    : url;
  const isPrivateUrl = PRIVATE_URL_PATTERN.test(normalizedUrl);
  const allowCache = Boolean(cacheKey && !isPrivateUrl && (!rest.method || rest.method === 'GET'));

  const isFormData = rest.body instanceof FormData;
  const reqHeaders: Record<string, string> = {
    'X-Requested-With': 'SchoolPortal',
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(headers as Record<string, string> | undefined),
  };

  if (!silentProgress) notifyLoading(1);
  try {
    const response = await fetch(normalizedUrl, {
      credentials: 'include',
      headers: reqHeaders,
      ...rest,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const err = new Error(data.error || data.messageEn || 'Request failed') as Error & {
        status?: number;
        payload?: Record<string, unknown>;
      };
      err.status = response.status;
      err.payload = data;
      throw err;
    }
    if (allowCache && cacheKey) {
      try {
        // Strip private user fields if caching public bootstrap
        if (cacheKey === 'bootstrap' && data && typeof data === 'object') {
          const safePublic = {
            settings: data.settings,
            categories: data.categories,
            latestNews: data.latestNews,
            notifications: Array.isArray(data.notifications)
              ? data.notifications.filter((n: NotificationItem) => n.targetType === 'everyone')
              : [],
            student: null,
            unreadRepliesCount: 0,
            latestTimestamps: data.latestTimestamps,
            meta: data.meta,
          };
          localStorage.setItem(CACHE_PREFIX + cacheKey, JSON.stringify(safePublic));
        } else {
          localStorage.setItem(CACHE_PREFIX + cacheKey, JSON.stringify(data));
        }
      } catch {
        // Ignore storage quota errors
      }
    }
    return data as T;
  } catch (err) {
    if (allowCache && cacheKey && !navigator.onLine) {
      const cached = localStorage.getItem(CACHE_PREFIX + cacheKey);
      if (cached) {
        return JSON.parse(cached) as T;
      }
    }
    throw err;
  } finally {
    if (!silentProgress) notifyLoading(-1);
  }
}

export function pickText(text: BilingualText | undefined | null, lang: 'ar' | 'en'): string {
  if (!text) return '';
  if (lang === 'ar') return text.ar?.trim() || text.en?.trim() || '';
  return text.en?.trim() || text.ar?.trim() || '';
}

export function pickStudentName(student: { nameAr?: string; nameEn?: string } | null, lang: 'ar' | 'en'): string {
  if (!student) return '';
  if (lang === 'ar') return student.nameAr?.trim() || student.nameEn?.trim() || '';
  return student.nameEn?.trim() || student.nameAr?.trim() || '';
}
