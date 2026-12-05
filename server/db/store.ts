import mongoose from 'mongoose';
import crypto from 'crypto';
import { Readable } from 'stream';
import { config, type AdminPermission } from '../config';
import {
  ActivityLogModel,
  AdminModel,
  AssignmentModel,
  ExamModel,
  LoginRequestModel,
  NewsCategoryModel,
  NewsModel,
  NotificationDismissalModel,
  NotificationModel,
  SettingsModel,
  TeacherModel,
  UserModel,
} from '../models/index';
import {
  DEFAULT_LOGO_URL,
  DEFAULT_THEME_PALETTES,
  getTodayInTimezone,
  getWeekdayKeyForDate,
  normalizeArabic,
  type ThemePalettes,
} from '../utils/helpers';
import { getDayLessons, type SchoolDayKey, type SectionId } from '../../shared/timetable.js';

export interface BilingualText {
  ar: string;
  en: string;
}

export interface SiteSettingsDoc {
  schoolName: BilingualText;
  ownerName: BilingualText;
  footerText: BilingualText;
  defaultLanguage: 'ar' | 'en';
  logoUrl: string;
  extractedPalette: ThemePalettes;
  palette: ThemePalettes;
}

export interface AdminRecord {
  id: string;
  username: string;
  passwordHash: string;
  role: 'owner' | 'admin';
  displayName: BilingualText;
  permissions: Record<AdminPermission, boolean>;
  failedAttempts: number;
  lockUntil: string | null;
  createdAt: string;
}

export type PublishStatus = 'published' | 'draft' | 'scheduled';

export interface UserRecord {
  id: string;
  nameAr: string;
  nameEn: string;
  normalizedNameAr: string;
  normalizedNameEn: string;
  grade: string;
  section: SectionId;
  activeSessionId: string | null;
  lastActiveAt: string;
  mutedUntil?: string | null;
  muteReason?: BilingualText;
  lastSeenSections?: {
    assignments?: string | null;
    news?: string | null;
    schedule?: string | null;
  };
  createdAt: string;
}

export interface LoginRequestRecord {
  id: string;
  userId: string;
  requestedName: string;
  normalizedName: string;
  section: SectionId;
  status: 'pending' | 'approved' | 'rejected';
  claimToken: string | null;
  signOutOtherDevice: boolean;
  reviewedByAdminId: string | null;
  reviewedByName: BilingualText | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface AssignmentRecord {
  id: string;
  date: string;
  weekday: SchoolDayKey;
  section: SectionId;
  period: number;
  subjectId: string;
  text: BilingualText;
  searchNormalized: string;
  dueDate: string;
  attachmentUrl: string;
  attachmentName: string;
  attachmentType: string;
  status?: PublishStatus;
  scheduledFor?: string | null;
  createdByName?: BilingualText;
  createdAt: string;
  updatedAt: string;
}

export interface NewsCategoryRecord {
  id: string;
  name: BilingualText;
  color: string;
  order: number;
}

export interface NewsRecord {
  id: string;
  categoryId: string;
  title: BilingualText;
  body: BilingualText;
  searchNormalized: string;
  imageUrl: string;
  pinned: boolean;
  status?: PublishStatus;
  scheduledFor?: string | null;
  publishedAt: string;
  createdByName?: BilingualText;
  createdAt: string;
}

export interface ExamRecord {
  id: string;
  subjectId: string;
  sections: SectionId[];
  date: string;
  time: string;
  notes: BilingualText;
  status?: PublishStatus;
  scheduledFor?: string | null;
  createdAt: string;
}

export interface TeacherRecord {
  id: string;
  section: SectionId;
  day: SchoolDayKey;
  period: number;
  teacherName: BilingualText;
}

export interface NotificationRecord {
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

export interface ActivityLogRecord {
  id: string;
  adminId: string;
  adminName: BilingualText;
  action:
    | 'created'
    | 'edited'
    | 'deleted'
    | 'approved'
    | 'rejected'
    | 'promoted'
    | 'removed'
    | 'logged_in'
    | 'failed_login'
    | 'owner_setup'
    | 'claimed'
    | 'replied'
    | 'closed'
    | 'reopened'
    | 'muted'
    | 'published_scheduled'
    | 'backup_created'
    | 'backup_restored';
  itemType: string;
  description: BilingualText;
  createdAt: string;
}

interface StoredFile {
  id: string;
  buffer: Buffer;
  contentType: string;
  filename: string;
}

function makeId(): string {
  return crypto.randomBytes(12).toString('hex');
}

function addDaysToDateStr(dateStr: string, offsetDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function findNearestSchoolDate(baseDateStr: string): string {
  for (let offset = 0; offset < 7; offset++) {
    const candidate = addDaysToDateStr(baseDateStr, offset);
    const wk = getWeekdayKeyForDate(candidate);
    if (wk !== 'fri' && wk !== 'sat') return candidate;
  }
  return baseDateStr;
}

function defaultPermissions(all = false): Record<AdminPermission, boolean> {
  return {
    assignments: all,
    news: all,
    newsCategories: all,
    exams: all,
    teachers: all,
    notifications: all,
    loginRequests: all,
    users: all,
    comments: all,
    statistics: all,
    scheduled: all,
  };
}

function toId(doc: { _id?: unknown; id?: string }): string {
  return String(doc._id ?? doc.id ?? '');
}

class SchoolDataStore {
  public usingMongo = false;
  private gridBucket: mongoose.mongo.GridFSBucket | null = null;
  private privateGridBucket: mongoose.mongo.GridFSBucket | null = null;

  // In-memory preview fallback collections
  private memSettings: SiteSettingsDoc;
  private memAdmins: AdminRecord[] = [];
  private memUsers: UserRecord[] = [];
  private memLoginRequests: LoginRequestRecord[] = [];
  private memAssignments: AssignmentRecord[] = [];
  private memCategories: NewsCategoryRecord[] = [];
  private memNews: NewsRecord[] = [];
  private memExams: ExamRecord[] = [];
  private memTeachers: TeacherRecord[] = [];
  private memNotifications: NotificationRecord[] = [];
  private memDismissals: Array<{ notificationId: string; userId: string }> = [];
  private memActivityLogs: ActivityLogRecord[] = [];
  private memFiles: Map<string, StoredFile> = new Map();
  private memPrivateFiles: Map<string, StoredFile> = new Map();

  constructor() {
    this.memSettings = this.buildDefaultSettings();
    this.seedMemoryData();
  }

  private buildDefaultSettings(): SiteSettingsDoc {
    return {
      schoolName: {
        ar: 'ثانوية المتفوقين الثانية',
        en: 'Second High School for Outstanding Students',
      },
      ownerName: {
        ar: 'أمير حيدر',
        en: 'Ameer Haider',
      },
      footerText: {
        ar: 'البوابة التعليمية الرسمية للصف الثاني المتوسط — الشعب (أ، ب، ج)',
        en: 'Official Academic Portal for Grade 2 — Sections A, B, and C',
      },
      defaultLanguage: 'ar',
      logoUrl: DEFAULT_LOGO_URL,
      extractedPalette: structuredClone(DEFAULT_THEME_PALETTES),
      palette: structuredClone(DEFAULT_THEME_PALETTES),
    };
  }

  private defaultCategories(): NewsCategoryRecord[] {
    return [
      { id: 'cat-school', name: { ar: 'أخبار المدرسة', en: 'School News' }, color: '#1D4ED8', order: 0 },
      { id: 'cat-holiday', name: { ar: 'أخبار العطل', en: 'Holiday News' }, color: '#047857', order: 1 },
      { id: 'cat-hajj', name: { ar: 'أخبار الحج', en: 'Hajj News' }, color: '#B45309', order: 2 },
    ];
  }

  private seedMemoryData() {
    const today = getTodayInTimezone(config.appTimezone);
    const activeSchoolDay = findNearestSchoolDate(today);
    const activeWeekday = getWeekdayKeyForDate(activeSchoolDay) as SchoolDayKey;
    const nowIso = new Date().toISOString();

    this.memCategories = this.defaultCategories();

    // Seed sample bilingual news
    this.memNews = [
      {
        id: 'news-1',
        categoryId: 'cat-school',
        title: {
          ar: 'انطلاق الفصل الدراسي الجديد وتوزيع الجداول الأسبوعية للصف الثاني',
          en: 'Launch of the New Term and Grade 2 Weekly Timetables',
        },
        body: {
          ar: 'ترحّب إدارة ثانوية المتفوقين الثانية بجميع طلبة الصف الثاني في الشعب (أ، ب، ج) وتتمنى لهم عاماً دراسياً حافلاً بالتفوق والنجاح. يمكنكم متابعة الواجبات اليومية وجدول الدروس والامتحانات أولاً بأول عبر البوابة الإلكترونية.',
          en: 'The administration of Second High School for Outstanding Students welcomes all Grade 2 students (Sections A, B, and C) and wishes them a year of excellence. Follow daily assignments, weekly lessons, and upcoming exams right here.',
        },
        searchNormalized: normalizeArabic(
          'انطلاق الفصل الدراسي الجديد وتوزيع الجداول الأسبوعية للصف الثاني Launch of the New Term and Grade 2 Weekly Timetables'
        ),
        imageUrl: '',
        pinned: true,
        publishedAt: nowIso,
        createdByName: { ar: 'أمير حيدر', en: 'Ameer Haider' },
        createdAt: nowIso,
      },
      {
        id: 'news-2',
        categoryId: 'cat-school',
        title: {
          ar: 'تفعيل المختبر العلمي للفيزياء والكيمياء لطلبة الصف الثاني',
          en: 'Science Lab Sessions Open for Physics and Chemistry Classes',
        },
        body: {
          ar: 'تم تجهيز مختبر العلوم بأدوات التجارب العملية الحديثة لدروس الفيزياء والكيمياء والأحياء. يرجى من جميع الطلبة الالتزام بإرشادات السلامة وإحضار دفتر المختبر خلال الحصص العملية.',
          en: 'The school science laboratory has been equipped with new instruments for Physics, Chemistry, and Biology practical sessions. Students are kindly reminded to bring their lab notebooks.',
        },
        searchNormalized: normalizeArabic(
          'تفعيل المختبر العلمي للفيزياء والكيمياء Science Lab Sessions Open for Physics and Chemistry'
        ),
        imageUrl: '',
        pinned: false,
        publishedAt: new Date(Date.now() - 86400000).toISOString(),
        createdByName: { ar: 'أمير حيدر', en: 'Ameer Haider' },
        createdAt: new Date(Date.now() - 86400000).toISOString(),
      },
      {
        id: 'news-3',
        categoryId: 'cat-holiday',
        title: {
          ar: 'جدول العطل الرسمية والمناسبات للعام الدراسي الحالي',
          en: 'Official School Holidays and Calendar Announcements',
        },
        body: {
          ar: 'تُعلن إدارة المدرسة أن أيام الجمعة والسبت هي عطلة أسبوعية رسمية، وسيتم نشر أي عطلة رسمية إضافية مباشرة في قسم أخبار العطل وعبر شريط التنبيهات العلوي.',
          en: 'Friday and Saturday remain the official weekly weekend. Any additional official holidays will be posted immediately under Holiday News and announced via the top notification bar.',
        },
        searchNormalized: normalizeArabic(
          'جدول العطل الرسمية والمناسبات Official School Holidays and Calendar Announcements'
        ),
        imageUrl: '',
        pinned: false,
        publishedAt: new Date(Date.now() - 2 * 86400000).toISOString(),
        createdByName: { ar: 'أمير حيدر', en: 'Ameer Haider' },
        createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
      },
      {
        id: 'news-4',
        categoryId: 'cat-hajj',
        title: {
          ar: 'توجيهات وبرامج توعوية بمناسبة موسم الحج المبارك',
          en: 'Educational Awareness Programs for the Blessed Hajj Season',
        },
        body: {
          ar: 'تقيم المدرسة ندوة تثقيفية لطلبتنا الأعزاء للتعريف بمناسك الحج وقيم التعاون والتآخي، مع نشر الإعلانات الخاصة بعطلة عيد الأضحى في حينها.',
          en: 'The school will host an educational seminar introducing students to the values of unity and Hajj traditions, alongside timely holiday updates.',
        },
        searchNormalized: normalizeArabic('موسم الحج المبارك Educational Awareness Programs Hajj Season'),
        imageUrl: '',
        pinned: false,
        publishedAt: new Date(Date.now() - 3 * 86400000).toISOString(),
        createdByName: { ar: 'أمير حيدر', en: 'Ameer Haider' },
        createdAt: new Date(Date.now() - 3 * 86400000).toISOString(),
      },
    ];

    // Seed sample assignments for the active school day (Sections A, B, C)
    const sampleAssignmentCopy: Record<string, BilingualText> = {
      ARABIC: {
        ar: 'قراءة الدرس الثالث وحل تمارين القواعد صفحة ٢٤ في الدفتر.',
        en: 'Read Lesson 3 and solve grammar exercises on page 24 in your notebook.',
      },
      MATH: {
        ar: 'حل المسائل من ١ إلى ٦ في الفصل الثاني (المعادلات الخطية).',
        en: 'Solve problems 1 to 6 in Chapter 2 (Linear Equations).',
      },
      PHYSICS: {
        ar: 'مراجعة قوانين الحركة وحل أسئلة نهاية الفصل صفحة ٣٢.',
        en: 'Review laws of motion and answer chapter review questions on page 32.',
      },
      ENGLISH: {
        ar: 'كتابة فقرة قصيرة باللغة الإنجليزية عن يومك الدراسي وحفظ مفردات الوحدة الثانية.',
        en: 'Write a short paragraph about your school day and study Unit 2 vocabulary.',
      },
      CHEMISTRY: {
        ar: 'حفظ رموز العناصر الكيميائية الأساسية وموازنة المعادلات في ورقة العمل.',
        en: 'Memorize basic chemical element symbols and balance the worksheet equations.',
      },
      COMPUTER: {
        ar: 'مراجعة أساسيات الخوارزميات وتصميم مخطط انسيابي بسيط.',
        en: 'Review algorithm fundamentals and sketch a simple flowchart.',
      },
      BIOLOGY: {
        ar: 'رسم الخلية النباتية مع التأشير على الأجزاء الرئيسية.',
        en: 'Draw and label the main organelles of a plant cell.',
      },
    };

    for (const sec of ['A', 'B', 'C'] as SectionId[]) {
      const lessons = getDayLessons(sec, activeWeekday) || [];
      lessons.slice(0, 3).forEach((lesson) => {
        const copy = sampleAssignmentCopy[lesson.subjectId] || {
          ar: `مراجعة درس ${lesson.subject.ar} والتحضير للحصة القادمة.`,
          en: `Review today's ${lesson.subject.en} lesson and prepare for the next period.`,
        };
        this.memAssignments.push({
          id: makeId(),
          date: activeSchoolDay,
          weekday: activeWeekday,
          section: sec,
          period: lesson.period,
          subjectId: lesson.subjectId,
          text: copy,
          searchNormalized: normalizeArabic(`${copy.ar} ${copy.en} ${lesson.subject.ar} ${lesson.subject.en}`),
          dueDate: addDaysToDateStr(activeSchoolDay, 2),
          attachmentUrl: '',
          attachmentName: '',
          attachmentType: '',
          createdByName: { ar: 'أمير حيدر', en: 'Ameer Haider' },
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      });
    }

    // Seed sample upcoming exams
    this.memExams = [
      {
        id: 'exam-1',
        subjectId: 'MATH',
        sections: ['A', 'B', 'C'],
        date: addDaysToDateStr(today, 1),
        time: '08:30',
        notes: {
          ar: 'امتحان الشهر الأول — الفصل الأول والثاني (إحضار الأدوات الهندسية).',
          en: 'First monthly exam — Chapters 1 & 2 (bring geometry set).',
        },
        createdAt: nowIso,
      },
      {
        id: 'exam-2',
        subjectId: 'PHYSICS',
        sections: ['A', 'B'],
        date: addDaysToDateStr(today, 4),
        time: '09:30',
        notes: {
          ar: 'يشمل الوحدة الأولى: القياس والحركة مع المسائل التطبيقية.',
          en: 'Covers Unit 1: Measurement and Motion including applied problems.',
        },
        createdAt: nowIso,
      },
      {
        id: 'exam-3',
        subjectId: 'ENGLISH',
        sections: ['A', 'B', 'C'],
        date: addDaysToDateStr(today, 7),
        time: '10:00',
        notes: {
          ar: 'الوحدة الأولى والثانية — القراءة والقواعد والإنشاء.',
          en: 'Units 1 & 2 — Reading comprehension, grammar, and composition.',
        },
        createdAt: nowIso,
      },
      {
        id: 'exam-4',
        subjectId: 'ARABIC',
        sections: ['A', 'B', 'C'],
        date: addDaysToDateStr(today, -3),
        time: '08:30',
        notes: {
          ar: 'امتحان تجريبي في القواعد والإملاء.',
          en: 'Practice exam in Arabic grammar and spelling.',
        },
        createdAt: nowIso,
      },
    ];

    // Seed one active welcome notification for everyone
    this.memNotifications = [
      {
        id: 'notif-welcome',
        message: {
          ar: 'مرحباً بكم في البوابة الرسمية لثانوية المتفوقين الثانية — يمكنكم تسجيل اسمكم وشعبتكم لتصلكم التنبيهات المخصّصة.',
          en: 'Welcome to the Second High School for Outstanding Students portal — register your name and section to receive targeted alerts.',
        },
        severity: 'info',
        targetType: 'everyone',
        targetSection: null,
        targetUserId: null,
        targetUserLabel: '',
        startAt: null,
        endAt: null,
        active: true,
        createdAt: nowIso,
      },
    ];
  }

  public async connectDatabase(): Promise<void> {
    const uri = config.mongodbUri;
    const isPlaceholder =
      !uri ||
      uri === 'PASTE_YOUR_MONGODB_CONNECTION_STRING_HERE' ||
      uri.includes('<username>') ||
      uri.includes('<password>') ||
      !/^mongodb(\+srv)?:\/\//i.test(uri);

    if (isPlaceholder) {
      console.warn(
        'MongoDB Notice: MONGODB_URI is not set to a valid mongodb:// or mongodb+srv:// URI. Running in built-in memory mode.'
      );
      this.usingMongo = false;
      return;
    }

    try {
      await mongoose.connect(uri, {
        dbName: config.mongodbDbName,
        serverSelectionTimeoutMS: 10000,
        connectTimeoutMS: 10000,
      });
      this.usingMongo = true;
      if (mongoose.connection.db) {
        this.gridBucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
          bucketName: 'uploads',
        });
        this.privateGridBucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
          bucketName: 'privateMedia',
        });
      }
      console.log(`Connected to MongoDB database "${config.mongodbDbName}".`);
      await this.ensureMongoDefaults();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(
        `MongoDB Notice: Could not reach MONGODB_URI (${msg}). Check Atlas Network Access (allow 0.0.0.0/0) and database credentials. Running in built-in memory fallback mode.`
      );
      this.usingMongo = false;
    }
  }

  private async ensureMongoDefaults() {
    const existingSettings = await SettingsModel.findOne({ singletonKey: 'site_settings' });
    if (!existingSettings) {
      await SettingsModel.create({
        singletonKey: 'site_settings',
        ...this.buildDefaultSettings(),
      });
    }
    const catCount = await NewsCategoryModel.countDocuments();
    if (catCount === 0) {
      for (const c of this.defaultCategories()) {
        await NewsCategoryModel.create({ name: c.name, color: c.color, order: c.order });
      }
    }
  }

  // -------------------- SETTINGS --------------------
  public async getSettings(): Promise<SiteSettingsDoc> {
    if (!this.usingMongo) return structuredClone(this.memSettings);
    const doc = await SettingsModel.findOne({ singletonKey: 'site_settings' }).lean();
    if (!doc) return this.buildDefaultSettings();
    return {
      schoolName: doc.schoolName as BilingualText,
      ownerName: doc.ownerName as BilingualText,
      footerText: (doc.footerText as BilingualText) || { ar: '', en: '' },
      defaultLanguage: (doc.defaultLanguage as 'ar' | 'en') || 'ar',
      logoUrl: String(doc.logoUrl || DEFAULT_LOGO_URL),
      extractedPalette: (doc.extractedPalette as ThemePalettes) || structuredClone(DEFAULT_THEME_PALETTES),
      palette: (doc.palette as ThemePalettes) || structuredClone(DEFAULT_THEME_PALETTES),
    };
  }

  public async updateSettings(patch: Partial<SiteSettingsDoc>): Promise<SiteSettingsDoc> {
    if (!this.usingMongo) {
      this.memSettings = { ...this.memSettings, ...patch };
      return structuredClone(this.memSettings);
    }
    await SettingsModel.findOneAndUpdate(
      { singletonKey: 'site_settings' },
      { $set: patch },
      { upsert: true, new: true }
    );
    return this.getSettings();
  }

  // -------------------- ADMINS --------------------
  public async hasOwner(): Promise<boolean> {
    if (!this.usingMongo) return this.memAdmins.some((a) => a.role === 'owner');
    const count = await AdminModel.countDocuments({ role: 'owner' });
    return count > 0;
  }

  public async findAdminByUsername(username: string): Promise<AdminRecord | null> {
    const lower = username.toLowerCase().trim();
    if (!this.usingMongo) {
      return this.memAdmins.find((a) => a.username === lower) || null;
    }
    const doc = await AdminModel.findOne({ username: lower }).lean();
    return doc ? this.mapAdmin(doc) : null;
  }

  public async findAdminById(id: string): Promise<AdminRecord | null> {
    if (!this.usingMongo) {
      return this.memAdmins.find((a) => a.id === id) || null;
    }
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await AdminModel.findById(id).lean();
    return doc ? this.mapAdmin(doc) : null;
  }

  public async listAdmins(): Promise<AdminRecord[]> {
    if (!this.usingMongo) return this.memAdmins.map((a) => ({ ...a }));
    const docs = await AdminModel.find().sort({ role: -1, createdAt: 1 }).lean();
    return docs.map((d) => this.mapAdmin(d));
  }

  public async createAdmin(input: {
    username: string;
    passwordHash: string;
    role: 'owner' | 'admin';
    displayName: BilingualText;
    permissions?: Partial<Record<AdminPermission, boolean>>;
  }): Promise<AdminRecord> {
    const perms = {
      ...defaultPermissions(input.role === 'owner'),
      ...(input.permissions || {}),
    };
    if (!this.usingMongo) {
      const rec: AdminRecord = {
        id: makeId(),
        username: input.username.toLowerCase().trim(),
        passwordHash: input.passwordHash,
        role: input.role,
        displayName: input.displayName,
        permissions: perms,
        failedAttempts: 0,
        lockUntil: null,
        createdAt: new Date().toISOString(),
      };
      this.memAdmins.push(rec);
      return rec;
    }
    const doc = await AdminModel.create({
      username: input.username.toLowerCase().trim(),
      passwordHash: input.passwordHash,
      role: input.role,
      displayName: input.displayName,
      permissions: perms,
    });
    return this.mapAdmin(doc.toObject());
  }

  public async updateAdmin(
    id: string,
    patch: Partial<{
      displayName: BilingualText;
      permissions: Record<AdminPermission, boolean>;
      passwordHash: string;
      failedAttempts: number;
      lockUntil: string | null;
    }>
  ): Promise<AdminRecord | null> {
    if (!this.usingMongo) {
      const idx = this.memAdmins.findIndex((a) => a.id === id);
      if (idx === -1) return null;
      this.memAdmins[idx] = { ...this.memAdmins[idx], ...patch };
      return this.memAdmins[idx];
    }
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await AdminModel.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean();
    return doc ? this.mapAdmin(doc) : null;
  }

  public async deleteAdmin(id: string): Promise<boolean> {
    if (!this.usingMongo) {
      const before = this.memAdmins.length;
      this.memAdmins = this.memAdmins.filter((a) => a.id !== id || a.role === 'owner');
      return this.memAdmins.length < before;
    }
    if (!mongoose.isValidObjectId(id)) return false;
    const res = await AdminModel.deleteOne({ _id: id, role: { $ne: 'owner' } });
    return res.deletedCount > 0;
  }

  private mapAdmin(doc: Record<string, unknown>): AdminRecord {
    return {
      id: toId(doc),
      username: String(doc.username || ''),
      passwordHash: String(doc.passwordHash || ''),
      role: doc.role === 'owner' ? 'owner' : 'admin',
      displayName: (doc.displayName as BilingualText) || { ar: '', en: '' },
      permissions: {
        ...defaultPermissions(doc.role === 'owner'),
        ...((doc.permissions as Record<AdminPermission, boolean>) || {}),
      },
      failedAttempts: Number(doc.failedAttempts || 0),
      lockUntil: doc.lockUntil ? new Date(doc.lockUntil as string | Date).toISOString() : null,
      createdAt: doc.createdAt ? new Date(doc.createdAt as string | Date).toISOString() : new Date().toISOString(),
    };
  }

  // -------------------- USERS (STUDENTS) --------------------
  public async findUserById(id: string): Promise<UserRecord | null> {
    if (!this.usingMongo) return this.memUsers.find((u) => u.id === id) || null;
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await UserModel.findById(id).lean();
    return doc ? this.mapUser(doc) : null;
  }

  public async findUserByNormalizedName(normalized: string): Promise<UserRecord | null> {
    if (!normalized) return null;
    if (!this.usingMongo) {
      return (
        this.memUsers.find(
          (u) =>
            (u.normalizedNameAr && u.normalizedNameAr === normalized) ||
            (u.normalizedNameEn && u.normalizedNameEn === normalized)
        ) || null
      );
    }
    const doc = await UserModel.findOne({
      $or: [{ normalizedNameAr: normalized }, { normalizedNameEn: normalized }],
    }).lean();
    return doc ? this.mapUser(doc) : null;
  }

  public async createUser(input: {
    nameAr: string;
    nameEn: string;
    grade: string;
    section: SectionId;
    activeSessionId: string;
  }): Promise<UserRecord> {
    const normalizedNameAr = normalizeArabic(input.nameAr);
    const normalizedNameEn = normalizeArabic(input.nameEn);
    const now = new Date().toISOString();
    if (!this.usingMongo) {
      const rec: UserRecord = {
        id: makeId(),
        nameAr: input.nameAr,
        nameEn: input.nameEn,
        normalizedNameAr,
        normalizedNameEn,
        grade: input.grade,
        section: input.section,
        activeSessionId: input.activeSessionId,
        lastActiveAt: now,
        createdAt: now,
      };
      this.memUsers.push(rec);
      return rec;
    }
    const doc = await UserModel.create({
      ...input,
      normalizedNameAr,
      normalizedNameEn,
      lastActiveAt: new Date(),
    });
    return this.mapUser(doc.toObject());
  }

  public async updateUser(id: string, patch: Partial<UserRecord>): Promise<UserRecord | null> {
    if (!this.usingMongo) {
      const idx = this.memUsers.findIndex((u) => u.id === id);
      if (idx === -1) return null;
      this.memUsers[idx] = { ...this.memUsers[idx], ...patch };
      return this.memUsers[idx];
    }
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await UserModel.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean();
    return doc ? this.mapUser(doc) : null;
  }

  public async listUsers(search?: string): Promise<UserRecord[]> {
    const q = search ? normalizeArabic(search) : '';
    if (!this.usingMongo) {
      const list = [...this.memUsers].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (!q) return list;
      return list.filter(
        (u) => u.normalizedNameAr.includes(q) || u.normalizedNameEn.includes(q) || u.section.toLowerCase() === q
      );
    }
    const filter: Record<string, unknown> = {};
    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { normalizedNameAr: { $regex: escaped, $options: 'i' } },
        { normalizedNameEn: { $regex: escaped, $options: 'i' } },
      ];
    }
    const docs = await UserModel.find(filter).sort({ createdAt: -1 }).limit(200).lean();
    return docs.map((d) => this.mapUser(d));
  }

  public async deleteUser(id: string): Promise<boolean> {
    if (!this.usingMongo) {
      const before = this.memUsers.length;
      this.memUsers = this.memUsers.filter((u) => u.id !== id);
      return this.memUsers.length < before;
    }
    if (!mongoose.isValidObjectId(id)) return false;
    const res = await UserModel.deleteOne({ _id: id });
    return res.deletedCount > 0;
  }

  private mapUser(doc: Record<string, unknown>): UserRecord {
    const lastSeen = (doc.lastSeenSections as Record<string, unknown> | undefined) || {};
    return {
      id: toId(doc),
      nameAr: String(doc.nameAr || ''),
      nameEn: String(doc.nameEn || ''),
      normalizedNameAr: String(doc.normalizedNameAr || ''),
      normalizedNameEn: String(doc.normalizedNameEn || ''),
      grade: String(doc.grade || 'الثاني'),
      section: (doc.section as SectionId) || 'A',
      activeSessionId: doc.activeSessionId ? String(doc.activeSessionId) : null,
      lastActiveAt: doc.lastActiveAt ? new Date(doc.lastActiveAt as string | Date).toISOString() : new Date().toISOString(),
      mutedUntil: doc.mutedUntil ? new Date(doc.mutedUntil as string | Date).toISOString() : null,
      muteReason: (doc.muteReason as BilingualText) || { ar: '', en: '' },
      lastSeenSections: {
        assignments: lastSeen.assignments ? new Date(lastSeen.assignments as string | Date).toISOString() : null,
        news: lastSeen.news ? new Date(lastSeen.news as string | Date).toISOString() : null,
        schedule: lastSeen.schedule ? new Date(lastSeen.schedule as string | Date).toISOString() : null,
      },
      createdAt: doc.createdAt ? new Date(doc.createdAt as string | Date).toISOString() : new Date().toISOString(),
    };
  }

  // -------------------- LOGIN REQUESTS --------------------
  public async countRecentLoginRequests(normalizedName: string, withinMs: number): Promise<number> {
    const cutoff = Date.now() - withinMs;
    if (!this.usingMongo) {
      return this.memLoginRequests.filter(
        (r) => r.normalizedName === normalizedName && new Date(r.createdAt).getTime() >= cutoff
      ).length;
    }
    return LoginRequestModel.countDocuments({
      normalizedName,
      createdAt: { $gte: new Date(cutoff) },
    });
  }

  public async createLoginRequest(input: {
    userId: string;
    requestedName: string;
    normalizedName: string;
    section: SectionId;
  }): Promise<LoginRequestRecord> {
    if (!this.usingMongo) {
      const rec: LoginRequestRecord = {
        id: makeId(),
        ...input,
        status: 'pending',
        claimToken: null,
        signOutOtherDevice: false,
        reviewedByAdminId: null,
        reviewedByName: null,
        reviewedAt: null,
        createdAt: new Date().toISOString(),
      };
      this.memLoginRequests.unshift(rec);
      return rec;
    }
    const doc = await LoginRequestModel.create({ ...input, status: 'pending' });
    return this.mapLoginRequest(doc.toObject());
  }

  public async findLoginRequestById(id: string): Promise<LoginRequestRecord | null> {
    if (!this.usingMongo) return this.memLoginRequests.find((r) => r.id === id) || null;
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await LoginRequestModel.findById(id).lean();
    return doc ? this.mapLoginRequest(doc) : null;
  }

  public async listLoginRequests(): Promise<LoginRequestRecord[]> {
    if (!this.usingMongo) {
      return [...this.memLoginRequests].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    const docs = await LoginRequestModel.find().sort({ createdAt: -1 }).limit(150).lean();
    return docs.map((d) => this.mapLoginRequest(d));
  }

  public async updateLoginRequest(id: string, patch: Partial<LoginRequestRecord>): Promise<LoginRequestRecord | null> {
    if (!this.usingMongo) {
      const idx = this.memLoginRequests.findIndex((r) => r.id === id);
      if (idx === -1) return null;
      this.memLoginRequests[idx] = { ...this.memLoginRequests[idx], ...patch };
      return this.memLoginRequests[idx];
    }
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await LoginRequestModel.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean();
    return doc ? this.mapLoginRequest(doc) : null;
  }

  private mapLoginRequest(doc: Record<string, unknown>): LoginRequestRecord {
    return {
      id: toId(doc),
      userId: String(doc.userId || ''),
      requestedName: String(doc.requestedName || ''),
      normalizedName: String(doc.normalizedName || ''),
      section: (doc.section as SectionId) || 'A',
      status: (doc.status as 'pending' | 'approved' | 'rejected') || 'pending',
      claimToken: doc.claimToken ? String(doc.claimToken) : null,
      signOutOtherDevice: Boolean(doc.signOutOtherDevice),
      reviewedByAdminId: doc.reviewedByAdminId ? String(doc.reviewedByAdminId) : null,
      reviewedByName: (doc.reviewedByName as BilingualText) || null,
      reviewedAt: doc.reviewedAt ? new Date(doc.reviewedAt as string | Date).toISOString() : null,
      createdAt: doc.createdAt ? new Date(doc.createdAt as string | Date).toISOString() : new Date().toISOString(),
    };
  }

  // -------------------- ASSIGNMENTS --------------------
  public async getAssignmentById(id: string): Promise<AssignmentRecord | null> {
    if (!this.usingMongo) {
      return this.memAssignments.find((a) => a.id === id) || null;
    }
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await AssignmentModel.findById(id).lean();
    return doc ? this.mapAssignment(doc) : null;
  }

  public async getDailyAssignments(
    section: SectionId,
    date: string,
    includeUnpublished = false
  ): Promise<AssignmentRecord[]> {
    if (!this.usingMongo) {
      return this.memAssignments
        .filter(
          (a) =>
            a.section === section &&
            a.date === date &&
            (includeUnpublished || (a.status || 'published') === 'published')
        )
        .sort((a, b) => a.period - b.period);
    }
    const filter: Record<string, unknown> = { section, date };
    if (!includeUnpublished) {
      filter.$or = [{ status: 'published' }, { status: { $exists: false } }];
    }
    const docs = await AssignmentModel.find(filter).sort({ period: 1 }).lean();
    return docs.map((d) => this.mapAssignment(d));
  }

  public async upsertAssignment(input: {
    date: string;
    weekday: SchoolDayKey;
    section: SectionId;
    period: number;
    subjectId: string;
    text: BilingualText;
    dueDate?: string;
    attachmentUrl?: string;
    attachmentName?: string;
    attachmentType?: string;
    status?: PublishStatus;
    scheduledFor?: string | null;
    createdByAdminId?: string;
    createdByName?: BilingualText;
  }): Promise<AssignmentRecord> {
    const searchNormalized = normalizeArabic(`${input.text.ar} ${input.text.en} ${input.subjectId}`);
    const now = new Date().toISOString();
    const status: PublishStatus = input.status || 'published';
    const scheduledFor = status === 'scheduled' && input.scheduledFor ? input.scheduledFor : null;
    if (!this.usingMongo) {
      const idx = this.memAssignments.findIndex(
        (a) => a.date === input.date && a.section === input.section && a.period === input.period
      );
      if (idx >= 0) {
        const updated: AssignmentRecord = {
          ...this.memAssignments[idx],
          text: input.text,
          searchNormalized,
          dueDate: input.dueDate ?? '',
          attachmentUrl: input.attachmentUrl ?? this.memAssignments[idx].attachmentUrl,
          attachmentName: input.attachmentName ?? this.memAssignments[idx].attachmentName,
          attachmentType: input.attachmentType ?? this.memAssignments[idx].attachmentType,
          status,
          scheduledFor,
          updatedAt: now,
        };
        this.memAssignments[idx] = updated;
        return updated;
      }
      const created: AssignmentRecord = {
        id: makeId(),
        date: input.date,
        weekday: input.weekday,
        section: input.section,
        period: input.period,
        subjectId: input.subjectId,
        text: input.text,
        searchNormalized,
        dueDate: input.dueDate || '',
        attachmentUrl: input.attachmentUrl || '',
        attachmentName: input.attachmentName || '',
        attachmentType: input.attachmentType || '',
        status,
        scheduledFor,
        createdByName: input.createdByName,
        createdAt: now,
        updatedAt: now,
      };
      this.memAssignments.push(created);
      return created;
    }

    const doc = await AssignmentModel.findOneAndUpdate(
      { date: input.date, section: input.section, period: input.period },
      {
        $set: {
          weekday: input.weekday,
          subjectId: input.subjectId,
          text: input.text,
          searchNormalized,
          dueDate: input.dueDate || '',
          attachmentUrl: input.attachmentUrl || '',
          attachmentName: input.attachmentName || '',
          attachmentType: input.attachmentType || '',
          status,
          scheduledFor: scheduledFor ? new Date(scheduledFor) : null,
          createdByAdminId: input.createdByAdminId,
          createdByName: input.createdByName,
        },
      },
      { upsert: true, new: true }
    ).lean();
    return this.mapAssignment(doc as Record<string, unknown>);
  }

  public async updateAssignmentById(
    id: string,
    patch: Partial<{
      text: BilingualText;
      dueDate: string;
      attachmentUrl: string;
      attachmentName: string;
      attachmentType: string;
      status: PublishStatus;
      scheduledFor: string | null;
    }>
  ): Promise<AssignmentRecord | null> {
    const searchNormalized = patch.text ? normalizeArabic(`${patch.text.ar} ${patch.text.en}`) : undefined;
    if (!this.usingMongo) {
      const idx = this.memAssignments.findIndex((a) => a.id === id);
      if (idx === -1) return null;
      this.memAssignments[idx] = {
        ...this.memAssignments[idx],
        ...patch,
        ...(searchNormalized !== undefined ? { searchNormalized } : {}),
        updatedAt: new Date().toISOString(),
      };
      return this.memAssignments[idx];
    }
    if (!mongoose.isValidObjectId(id)) return null;
    const setObj: Record<string, unknown> = { ...patch };
    if (patch.scheduledFor !== undefined) {
      setObj.scheduledFor = patch.scheduledFor ? new Date(patch.scheduledFor) : null;
    }
    if (searchNormalized !== undefined) setObj.searchNormalized = searchNormalized;
    const doc = await AssignmentModel.findByIdAndUpdate(id, { $set: setObj }, { new: true }).lean();
    return doc ? this.mapAssignment(doc) : null;
  }

  public async deleteAssignment(id: string): Promise<AssignmentRecord | null> {
    if (!this.usingMongo) {
      const found = this.memAssignments.find((a) => a.id === id) || null;
      this.memAssignments = this.memAssignments.filter((a) => a.id !== id);
      return found;
    }
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await AssignmentModel.findByIdAndDelete(id).lean();
    return doc ? this.mapAssignment(doc) : null;
  }

  public async searchAssignments(params: {
    section?: string;
    subjectId?: string;
    dateFrom?: string;
    dateTo?: string;
    q?: string;
    page?: number;
    limit?: number;
    includeUnpublished?: boolean;
    status?: PublishStatus;
  }): Promise<{ items: AssignmentRecord[]; total: number; page: number; totalPages: number }> {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(50, Math.max(1, params.limit || 12));
    const normQ = params.q ? normalizeArabic(params.q) : '';

    if (!this.usingMongo) {
      let list = [...this.memAssignments];
      if (params.status) {
        list = list.filter((a) => (a.status || 'published') === params.status);
      } else if (!params.includeUnpublished) {
        list = list.filter((a) => (a.status || 'published') === 'published');
      }
      if (params.section && ['A', 'B', 'C'].includes(params.section)) {
        list = list.filter((a) => a.section === params.section);
      }
      if (params.subjectId) {
        list = list.filter((a) => a.subjectId === params.subjectId);
      }
      if (params.dateFrom) {
        list = list.filter((a) => a.date >= params.dateFrom!);
      }
      if (params.dateTo) {
        list = list.filter((a) => a.date <= params.dateTo!);
      }
      if (normQ) {
        list = list.filter(
          (a) =>
            a.searchNormalized.includes(normQ) ||
            normalizeArabic(a.text.ar).includes(normQ) ||
            normalizeArabic(a.text.en).includes(normQ)
        );
      }
      list.sort((a, b) => b.date.localeCompare(a.date) || a.period - b.period);
      const total = list.length;
      const items = list.slice((page - 1) * limit, page * limit);
      return { items, total, page, totalPages: Math.max(1, Math.ceil(total / limit)) };
    }

    const filter: Record<string, unknown> = {};
    if (params.status) {
      filter.status = params.status;
    } else if (!params.includeUnpublished) {
      filter.$or = [{ status: 'published' }, { status: { $exists: false } }];
    }
    if (params.section && ['A', 'B', 'C'].includes(params.section)) filter.section = params.section;
    if (params.subjectId) filter.subjectId = params.subjectId;
    if (params.dateFrom || params.dateTo) {
      const range: Record<string, string> = {};
      if (params.dateFrom) range.$gte = params.dateFrom;
      if (params.dateTo) range.$lte = params.dateTo;
      filter.date = range;
    }
    if (normQ) {
      const escaped = normQ.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.searchNormalized = { $regex: escaped, $options: 'i' };
    }
    const [total, docs] = await Promise.all([
      AssignmentModel.countDocuments(filter),
      AssignmentModel.find(filter)
        .sort({ date: -1, period: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);
    return {
      items: docs.map((d) => this.mapAssignment(d)),
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  private mapAssignment(doc: Record<string, unknown>): AssignmentRecord {
    return {
      id: toId(doc),
      date: String(doc.date || ''),
      weekday: (doc.weekday as SchoolDayKey) || 'sun',
      section: (doc.section as SectionId) || 'A',
      period: Number(doc.period || 1),
      subjectId: String(doc.subjectId || ''),
      text: (doc.text as BilingualText) || { ar: '', en: '' },
      searchNormalized: String(doc.searchNormalized || ''),
      dueDate: String(doc.dueDate || ''),
      attachmentUrl: String(doc.attachmentUrl || ''),
      attachmentName: String(doc.attachmentName || ''),
      attachmentType: String(doc.attachmentType || ''),
      status: (doc.status as PublishStatus) || 'published',
      scheduledFor: doc.scheduledFor ? new Date(doc.scheduledFor as string | Date).toISOString() : null,
      createdByName: (doc.createdByName as BilingualText) || undefined,
      createdAt: doc.createdAt ? new Date(doc.createdAt as string | Date).toISOString() : new Date().toISOString(),
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : new Date().toISOString(),
    };
  }

  // -------------------- NEWS CATEGORIES --------------------
  public async listNewsCategories(): Promise<NewsCategoryRecord[]> {
    if (!this.usingMongo) {
      return [...this.memCategories].sort((a, b) => a.order - b.order);
    }
    const docs = await NewsCategoryModel.find().sort({ order: 1, createdAt: 1 }).lean();
    return docs.map((d) => ({
      id: toId(d),
      name: (d.name as BilingualText) || { ar: '', en: '' },
      color: String(d.color || '#1236C9'),
      order: Number(d.order || 0),
    }));
  }

  public async createNewsCategory(input: { name: BilingualText; color: string; order?: number }): Promise<NewsCategoryRecord> {
    if (!this.usingMongo) {
      const rec: NewsCategoryRecord = {
        id: makeId(),
        name: input.name,
        color: input.color,
        order: input.order ?? this.memCategories.length,
      };
      this.memCategories.push(rec);
      return rec;
    }
    const count = await NewsCategoryModel.countDocuments();
    const doc = await NewsCategoryModel.create({
      name: input.name,
      color: input.color,
      order: input.order ?? count,
    });
    return {
      id: toId(doc),
      name: doc.name as BilingualText,
      color: String(doc.color),
      order: Number(doc.order),
    };
  }

  public async updateNewsCategory(
    id: string,
    patch: Partial<{ name: BilingualText; color: string; order: number }>
  ): Promise<NewsCategoryRecord | null> {
    if (!this.usingMongo) {
      const idx = this.memCategories.findIndex((c) => c.id === id);
      if (idx === -1) return null;
      this.memCategories[idx] = { ...this.memCategories[idx], ...patch };
      return this.memCategories[idx];
    }
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await NewsCategoryModel.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean();
    if (!doc) return null;
    return {
      id: toId(doc),
      name: doc.name as BilingualText,
      color: String(doc.color),
      order: Number(doc.order),
    };
  }

  public async deleteNewsCategory(id: string): Promise<boolean> {
    if (!this.usingMongo) {
      const before = this.memCategories.length;
      this.memCategories = this.memCategories.filter((c) => c.id !== id);
      return this.memCategories.length < before;
    }
    if (!mongoose.isValidObjectId(id)) return false;
    const res = await NewsCategoryModel.deleteOne({ _id: id });
    return res.deletedCount > 0;
  }

  // -------------------- NEWS --------------------
  public async getNewsById(id: string, includeUnpublished = false): Promise<NewsRecord | null> {
    if (!this.usingMongo) {
      const found = this.memNews.find((n) => n.id === id) || null;
      if (!found) return null;
      if (!includeUnpublished && (found.status || 'published') !== 'published') return null;
      return found;
    }
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await NewsModel.findById(id).lean();
    if (!doc) return null;
    const mapped = this.mapNews(doc);
    if (!includeUnpublished && (mapped.status || 'published') !== 'published') return null;
    return mapped;
  }

  public async listNews(params?: {
    categoryId?: string;
    q?: string;
    limit?: number;
    includeUnpublished?: boolean;
    status?: PublishStatus;
  }): Promise<NewsRecord[]> {
    const normQ = params?.q ? normalizeArabic(params.q) : '';
    const limit = params?.limit || 100;

    if (!this.usingMongo) {
      let list = [...this.memNews];
      if (params?.status) {
        list = list.filter((n) => (n.status || 'published') === params.status);
      } else if (!params?.includeUnpublished) {
        list = list.filter((n) => (n.status || 'published') === 'published');
      }
      if (params?.categoryId && params.categoryId !== 'all') {
        list = list.filter((n) => n.categoryId === params.categoryId);
      }
      if (normQ) {
        list = list.filter(
          (n) =>
            n.searchNormalized.includes(normQ) ||
            normalizeArabic(`${n.title.ar} ${n.title.en} ${n.body.ar} ${n.body.en}`).includes(normQ)
        );
      }
      list.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.publishedAt.localeCompare(a.publishedAt));
      return list.slice(0, limit);
    }

    const filter: Record<string, unknown> = {};
    if (params?.status) {
      filter.status = params.status;
    } else if (!params?.includeUnpublished) {
      filter.$or = [{ status: 'published' }, { status: { $exists: false } }];
    }
    if (params?.categoryId && params.categoryId !== 'all') filter.categoryId = params.categoryId;
    if (normQ) {
      const escaped = normQ.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.searchNormalized = { $regex: escaped, $options: 'i' };
    }
    const docs = await NewsModel.find(filter).sort({ pinned: -1, publishedAt: -1 }).limit(limit).lean();
    return docs.map((d) => this.mapNews(d));
  }

  public async createNews(input: {
    categoryId: string;
    title: BilingualText;
    body: BilingualText;
    imageUrl?: string;
    pinned?: boolean;
    status?: PublishStatus;
    scheduledFor?: string | null;
    publishedAt?: string;
    createdByAdminId?: string;
    createdByName?: BilingualText;
  }): Promise<NewsRecord> {
    const searchNormalized = normalizeArabic(`${input.title.ar} ${input.title.en} ${input.body.ar} ${input.body.en}`);
    const publishedAt = input.publishedAt || new Date().toISOString();
    const status: PublishStatus = input.status || 'published';
    const scheduledFor = status === 'scheduled' && input.scheduledFor ? input.scheduledFor : null;
    if (!this.usingMongo) {
      const rec: NewsRecord = {
        id: makeId(),
        categoryId: input.categoryId,
        title: input.title,
        body: input.body,
        searchNormalized,
        imageUrl: input.imageUrl || '',
        pinned: Boolean(input.pinned),
        status,
        scheduledFor,
        publishedAt,
        createdByName: input.createdByName,
        createdAt: new Date().toISOString(),
      };
      this.memNews.unshift(rec);
      return rec;
    }
    const doc = await NewsModel.create({
      ...input,
      status,
      scheduledFor: scheduledFor ? new Date(scheduledFor) : null,
      searchNormalized,
      publishedAt: new Date(publishedAt),
    });
    return this.mapNews(doc.toObject());
  }

  public async updateNews(
    id: string,
    patch: Partial<{
      categoryId: string;
      title: BilingualText;
      body: BilingualText;
      imageUrl: string;
      pinned: boolean;
      status: PublishStatus;
      scheduledFor: string | null;
      publishedAt: string;
    }>
  ): Promise<NewsRecord | null> {
    if (!this.usingMongo) {
      const idx = this.memNews.findIndex((n) => n.id === id);
      if (idx === -1) return null;
      const merged = { ...this.memNews[idx], ...patch };
      merged.searchNormalized = normalizeArabic(
        `${merged.title.ar} ${merged.title.en} ${merged.body.ar} ${merged.body.en}`
      );
      this.memNews[idx] = merged;
      return merged;
    }
    if (!mongoose.isValidObjectId(id)) return null;
    const existing = await NewsModel.findById(id).lean();
    if (!existing) return null;
    const nextTitle = patch.title || (existing.title as BilingualText);
    const nextBody = patch.body || (existing.body as BilingualText);
    const setObj: Record<string, unknown> = {
      ...patch,
      searchNormalized: normalizeArabic(`${nextTitle.ar} ${nextTitle.en} ${nextBody.ar} ${nextBody.en}`),
    };
    if (patch.publishedAt) setObj.publishedAt = new Date(patch.publishedAt);
    if (patch.scheduledFor !== undefined) {
      setObj.scheduledFor = patch.scheduledFor ? new Date(patch.scheduledFor) : null;
    }
    const doc = await NewsModel.findByIdAndUpdate(id, { $set: setObj }, { new: true }).lean();
    return doc ? this.mapNews(doc) : null;
  }

  public async deleteNews(id: string): Promise<NewsRecord | null> {
    if (!this.usingMongo) {
      const found = this.memNews.find((n) => n.id === id) || null;
      this.memNews = this.memNews.filter((n) => n.id !== id);
      return found;
    }
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await NewsModel.findByIdAndDelete(id).lean();
    return doc ? this.mapNews(doc) : null;
  }

  private mapNews(doc: Record<string, unknown>): NewsRecord {
    return {
      id: toId(doc),
      categoryId: String(doc.categoryId || ''),
      title: (doc.title as BilingualText) || { ar: '', en: '' },
      body: (doc.body as BilingualText) || { ar: '', en: '' },
      searchNormalized: String(doc.searchNormalized || ''),
      imageUrl: String(doc.imageUrl || ''),
      pinned: Boolean(doc.pinned),
      status: (doc.status as PublishStatus) || 'published',
      scheduledFor: doc.scheduledFor ? new Date(doc.scheduledFor as string | Date).toISOString() : null,
      publishedAt: doc.publishedAt ? new Date(doc.publishedAt as string | Date).toISOString() : new Date().toISOString(),
      createdByName: (doc.createdByName as BilingualText) || undefined,
      createdAt: doc.createdAt ? new Date(doc.createdAt as string | Date).toISOString() : new Date().toISOString(),
    };
  }

  // -------------------- EXAMS --------------------
  public async listExams(params?: {
    section?: string;
    subjectId?: string;
    includeUnpublished?: boolean;
    status?: PublishStatus;
  }): Promise<ExamRecord[]> {
    if (!this.usingMongo) {
      let list = [...this.memExams];
      if (params?.status) {
        list = list.filter((e) => (e.status || 'published') === params.status);
      } else if (!params?.includeUnpublished) {
        list = list.filter((e) => (e.status || 'published') === 'published');
      }
      if (params?.section && ['A', 'B', 'C'].includes(params.section)) {
        list = list.filter((e) => e.sections.includes(params.section as SectionId));
      }
      if (params?.subjectId) {
        list = list.filter((e) => e.subjectId === params.subjectId);
      }
      return list.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
    }
    const filter: Record<string, unknown> = {};
    if (params?.status) {
      filter.status = params.status;
    } else if (!params?.includeUnpublished) {
      filter.$or = [{ status: 'published' }, { status: { $exists: false } }];
    }
    if (params?.section && ['A', 'B', 'C'].includes(params.section)) filter.sections = params.section;
    if (params?.subjectId) filter.subjectId = params.subjectId;
    const docs = await ExamModel.find(filter).sort({ date: 1, time: 1 }).lean();
    return docs.map((d) => this.mapExam(d));
  }

  public async createExam(input: {
    subjectId: string;
    sections: SectionId[];
    date: string;
    time?: string;
    notes?: BilingualText;
    status?: PublishStatus;
    scheduledFor?: string | null;
    createdByAdminId?: string;
  }): Promise<ExamRecord> {
    const status: PublishStatus = input.status || 'published';
    const scheduledFor = status === 'scheduled' && input.scheduledFor ? input.scheduledFor : null;
    if (!this.usingMongo) {
      const rec: ExamRecord = {
        id: makeId(),
        subjectId: input.subjectId,
        sections: input.sections,
        date: input.date,
        time: input.time || '',
        notes: input.notes || { ar: '', en: '' },
        status,
        scheduledFor,
        createdAt: new Date().toISOString(),
      };
      this.memExams.push(rec);
      return rec;
    }
    const doc = await ExamModel.create({
      ...input,
      time: input.time || '',
      notes: input.notes || { ar: '', en: '' },
      status,
      scheduledFor: scheduledFor ? new Date(scheduledFor) : null,
    });
    return this.mapExam(doc.toObject());
  }

  public async updateExam(id: string, patch: Partial<ExamRecord>): Promise<ExamRecord | null> {
    if (!this.usingMongo) {
      const idx = this.memExams.findIndex((e) => e.id === id);
      if (idx === -1) return null;
      this.memExams[idx] = { ...this.memExams[idx], ...patch };
      return this.memExams[idx];
    }
    if (!mongoose.isValidObjectId(id)) return null;
    const setObj: Record<string, unknown> = { ...patch };
    if (patch.scheduledFor !== undefined) {
      setObj.scheduledFor = patch.scheduledFor ? new Date(patch.scheduledFor) : null;
    }
    const doc = await ExamModel.findByIdAndUpdate(id, { $set: setObj }, { new: true }).lean();
    return doc ? this.mapExam(doc) : null;
  }

  public async deleteExam(id: string): Promise<ExamRecord | null> {
    if (!this.usingMongo) {
      const found = this.memExams.find((e) => e.id === id) || null;
      this.memExams = this.memExams.filter((e) => e.id !== id);
      return found;
    }
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await ExamModel.findByIdAndDelete(id).lean();
    return doc ? this.mapExam(doc) : null;
  }

  private mapExam(doc: Record<string, unknown>): ExamRecord {
    return {
      id: toId(doc),
      subjectId: String(doc.subjectId || ''),
      sections: Array.isArray(doc.sections) ? (doc.sections as SectionId[]) : [],
      date: String(doc.date || ''),
      time: String(doc.time || ''),
      notes: (doc.notes as BilingualText) || { ar: '', en: '' },
      status: (doc.status as PublishStatus) || 'published',
      scheduledFor: doc.scheduledFor ? new Date(doc.scheduledFor as string | Date).toISOString() : null,
      createdAt: doc.createdAt ? new Date(doc.createdAt as string | Date).toISOString() : new Date().toISOString(),
    };
  }

  // -------------------- TEACHERS --------------------
  public async listTeachers(): Promise<TeacherRecord[]> {
    if (!this.usingMongo) return [...this.memTeachers];
    const docs = await TeacherModel.find().lean();
    return docs.map((d) => ({
      id: toId(d),
      section: d.section as SectionId,
      day: d.day as SchoolDayKey,
      period: Number(d.period),
      teacherName: (d.teacherName as BilingualText) || { ar: '', en: '' },
    }));
  }

  public async upsertTeacher(input: {
    section: SectionId;
    day: SchoolDayKey;
    period: number;
    teacherName: BilingualText;
  }): Promise<TeacherRecord> {
    if (!this.usingMongo) {
      const idx = this.memTeachers.findIndex(
        (t) => t.section === input.section && t.day === input.day && t.period === input.period
      );
      if (idx >= 0) {
        this.memTeachers[idx] = { ...this.memTeachers[idx], teacherName: input.teacherName };
        return this.memTeachers[idx];
      }
      const rec: TeacherRecord = { id: makeId(), ...input };
      this.memTeachers.push(rec);
      return rec;
    }
    const doc = await TeacherModel.findOneAndUpdate(
      { section: input.section, day: input.day, period: input.period },
      { $set: { teacherName: input.teacherName } },
      { upsert: true, new: true }
    ).lean();
    return {
      id: toId(doc as Record<string, unknown>),
      section: input.section,
      day: input.day,
      period: input.period,
      teacherName: input.teacherName,
    };
  }

  // -------------------- NOTIFICATIONS --------------------
  public async listActiveNotificationsForViewer(user: UserRecord | null): Promise<NotificationRecord[]> {
    const now = Date.now();
    const all = await this.listAllNotifications(false);
    const dismissedSet = new Set<string>();
    if (user) {
      if (!this.usingMongo) {
        this.memDismissals
          .filter((d) => d.userId === user.id)
          .forEach((d) => dismissedSet.add(d.notificationId));
      } else {
        const docs = await NotificationDismissalModel.find({ userId: user.id }).lean();
        docs.forEach((d) => dismissedSet.add(String(d.notificationId)));
      }
    }

    return all.filter((n) => {
      if ((n.status || 'published') !== 'published') return false;
      if (!n.active) return false;
      if (dismissedSet.has(n.id)) return false;
      if (n.startAt && new Date(n.startAt).getTime() > now) return false;
      if (n.endAt && new Date(n.endAt).getTime() < now) return false;
      if (n.targetType === 'everyone') return true;
      if (!user) return false;
      if (n.targetType === 'section') return n.targetSection === user.section;
      if (n.targetType === 'user') return n.targetUserId === user.id;
      return false;
    });
  }

  public async listAllNotifications(includeDismissalCounts = true): Promise<NotificationRecord[]> {
    if (!this.usingMongo) {
      return [...this.memNotifications]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((n) => ({
          ...n,
          status: n.status || 'published',
          scheduledFor: n.scheduledFor ?? null,
          dismissalCount: includeDismissalCounts
            ? this.memDismissals.filter((d) => d.notificationId === n.id).length
            : undefined,
        }));
    }
    const docs = await NotificationModel.find().sort({ createdAt: -1 }).lean();
    const countsMap = new Map<string, number>();
    if (includeDismissalCounts) {
      const agg = await NotificationDismissalModel.aggregate([
        { $group: { _id: '$notificationId', count: { $sum: 1 } } },
      ]);
      for (const row of agg) countsMap.set(String(row._id), Number(row.count));
    }
    return docs.map((d) => ({
      id: toId(d),
      message: (d.message as BilingualText) || { ar: '', en: '' },
      severity: (d.severity as NotificationRecord['severity']) || 'info',
      targetType: (d.targetType as NotificationRecord['targetType']) || 'everyone',
      targetSection: (d.targetSection as SectionId | null) || null,
      targetUserId: d.targetUserId ? String(d.targetUserId) : null,
      targetUserLabel: String(d.targetUserLabel || ''),
      startAt: d.startAt ? new Date(d.startAt as string | Date).toISOString() : null,
      endAt: d.endAt ? new Date(d.endAt as string | Date).toISOString() : null,
      active: Boolean(d.active),
      status: (d.status as PublishStatus) || 'published',
      scheduledFor: d.scheduledFor ? new Date(d.scheduledFor as string | Date).toISOString() : null,
      dismissalCount: includeDismissalCounts ? countsMap.get(toId(d)) || 0 : undefined,
      createdAt: d.createdAt ? new Date(d.createdAt as string | Date).toISOString() : new Date().toISOString(),
    }));
  }

  public async createNotification(input: {
    message: BilingualText;
    severity: 'info' | 'success' | 'warning' | 'urgent';
    targetType: 'everyone' | 'section' | 'user';
    targetSection: SectionId | null;
    targetUserId: string | null;
    targetUserLabel?: string;
    startAt: string | null;
    endAt: string | null;
    active: boolean;
    status?: PublishStatus;
    scheduledFor?: string | null;
    createdByAdminId?: string;
  }): Promise<NotificationRecord> {
    const status: PublishStatus = input.status || 'published';
    const scheduledFor = status === 'scheduled' && input.scheduledFor ? input.scheduledFor : null;
    if (!this.usingMongo) {
      const rec: NotificationRecord = {
        id: makeId(),
        ...input,
        status,
        scheduledFor,
        targetUserLabel: input.targetUserLabel || '',
        dismissalCount: 0,
        createdAt: new Date().toISOString(),
      };
      this.memNotifications.unshift(rec);
      return rec;
    }
    const doc = await NotificationModel.create({
      ...input,
      status,
      scheduledFor: scheduledFor ? new Date(scheduledFor) : null,
      startAt: input.startAt ? new Date(input.startAt) : null,
      endAt: input.endAt ? new Date(input.endAt) : null,
    });
    return {
      id: toId(doc),
      message: doc.message as BilingualText,
      severity: doc.severity as NotificationRecord['severity'],
      targetType: doc.targetType as NotificationRecord['targetType'],
      targetSection: (doc.targetSection as SectionId | null) || null,
      targetUserId: doc.targetUserId ? String(doc.targetUserId) : null,
      targetUserLabel: String(doc.targetUserLabel || ''),
      startAt: doc.startAt ? doc.startAt.toISOString() : null,
      endAt: doc.endAt ? doc.endAt.toISOString() : null,
      active: Boolean(doc.active),
      status: (doc.status as PublishStatus) || 'published',
      scheduledFor: doc.scheduledFor ? doc.scheduledFor.toISOString() : null,
      dismissalCount: 0,
      createdAt: doc.createdAt.toISOString(),
    };
  }

  public async updateNotification(id: string, patch: Partial<NotificationRecord>): Promise<NotificationRecord | null> {
    if (!this.usingMongo) {
      const idx = this.memNotifications.findIndex((n) => n.id === id);
      if (idx === -1) return null;
      this.memNotifications[idx] = { ...this.memNotifications[idx], ...patch };
      return this.memNotifications[idx];
    }
    if (!mongoose.isValidObjectId(id)) return null;
    const setObj: Record<string, unknown> = { ...patch };
    if (patch.startAt !== undefined) setObj.startAt = patch.startAt ? new Date(patch.startAt) : null;
    if (patch.endAt !== undefined) setObj.endAt = patch.endAt ? new Date(patch.endAt) : null;
    if (patch.scheduledFor !== undefined) {
      setObj.scheduledFor = patch.scheduledFor ? new Date(patch.scheduledFor) : null;
    }
    const doc = await NotificationModel.findByIdAndUpdate(id, { $set: setObj }, { new: true }).lean();
    if (!doc) return null;
    return {
      id: toId(doc),
      message: doc.message as BilingualText,
      severity: doc.severity as NotificationRecord['severity'],
      targetType: doc.targetType as NotificationRecord['targetType'],
      targetSection: (doc.targetSection as SectionId | null) || null,
      targetUserId: doc.targetUserId ? String(doc.targetUserId) : null,
      targetUserLabel: String(doc.targetUserLabel || ''),
      startAt: doc.startAt ? new Date(doc.startAt as string | Date).toISOString() : null,
      endAt: doc.endAt ? new Date(doc.endAt as string | Date).toISOString() : null,
      active: Boolean(doc.active),
      status: (doc.status as PublishStatus) || 'published',
      scheduledFor: doc.scheduledFor ? new Date(doc.scheduledFor as string | Date).toISOString() : null,
      createdAt: doc.createdAt ? new Date(doc.createdAt as string | Date).toISOString() : new Date().toISOString(),
    };
  }

  public async deleteNotification(id: string): Promise<boolean> {
    if (!this.usingMongo) {
      const before = this.memNotifications.length;
      this.memNotifications = this.memNotifications.filter((n) => n.id !== id);
      this.memDismissals = this.memDismissals.filter((d) => d.notificationId !== id);
      return this.memNotifications.length < before;
    }
    if (!mongoose.isValidObjectId(id)) return false;
    const res = await NotificationModel.deleteOne({ _id: id });
    await NotificationDismissalModel.deleteMany({ notificationId: id });
    return res.deletedCount > 0;
  }

  public async dismissNotificationForUser(notificationId: string, userId: string): Promise<void> {
    if (!this.usingMongo) {
      if (!this.memDismissals.some((d) => d.notificationId === notificationId && d.userId === userId)) {
        this.memDismissals.push({ notificationId, userId });
      }
      return;
    }
    await NotificationDismissalModel.updateOne(
      { notificationId, userId },
      { $setOnInsert: { notificationId, userId } },
      { upsert: true }
    );
  }

  // -------------------- ACTIVITY LOGS (APPEND-ONLY / READ-ONLY) --------------------
  public async appendActivityLog(input: {
    adminId: string;
    adminName: BilingualText;
    action: ActivityLogRecord['action'];
    itemType: string;
    description: BilingualText;
  }): Promise<ActivityLogRecord> {
    const now = new Date().toISOString();
    if (!this.usingMongo) {
      const rec: ActivityLogRecord = {
        id: makeId(),
        ...input,
        createdAt: now,
      };
      this.memActivityLogs.unshift(Object.freeze(rec));
      return rec;
    }
    const doc = await ActivityLogModel.create({
      ...input,
      createdAt: new Date(),
    });
    return {
      id: toId(doc),
      adminId: String(doc.adminId || ''),
      adminName: doc.adminName as BilingualText,
      action: doc.action as ActivityLogRecord['action'],
      itemType: String(doc.itemType),
      description: doc.description as BilingualText,
      createdAt: doc.createdAt.toISOString(),
    };
  }

  public async listActivityLogs(params: {
    adminId?: string;
    action?: string;
    itemType?: string;
    dateFrom?: string;
    dateTo?: string;
    q?: string;
    page?: number;
    limit?: number;
  }): Promise<{ items: ActivityLogRecord[]; total: number; page: number; totalPages: number }> {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(50, Math.max(1, params.limit || 20));
    const normQ = params.q ? normalizeArabic(params.q) : '';

    if (!this.usingMongo) {
      let list = [...this.memActivityLogs];
      if (params.adminId) list = list.filter((l) => l.adminId === params.adminId);
      if (params.action) list = list.filter((l) => l.action === params.action);
      if (params.itemType) list = list.filter((l) => l.itemType === params.itemType);
      if (params.dateFrom) list = list.filter((l) => l.createdAt.slice(0, 10) >= params.dateFrom!);
      if (params.dateTo) list = list.filter((l) => l.createdAt.slice(0, 10) <= params.dateTo!);
      if (normQ) {
        list = list.filter((l) =>
          normalizeArabic(
            `${l.adminName.ar} ${l.adminName.en} ${l.description.ar} ${l.description.en} ${l.itemType} ${l.action}`
          ).includes(normQ)
        );
      }
      const total = list.length;
      const items = list.slice((page - 1) * limit, page * limit);
      return { items, total, page, totalPages: Math.max(1, Math.ceil(total / limit)) };
    }

    const filter: Record<string, unknown> = {};
    if (params.adminId) filter.adminId = params.adminId;
    if (params.action) filter.action = params.action;
    if (params.itemType) filter.itemType = params.itemType;
    if (params.dateFrom || params.dateTo) {
      const range: Record<string, Date> = {};
      if (params.dateFrom) range.$gte = new Date(`${params.dateFrom}T00:00:00.000Z`);
      if (params.dateTo) range.$lte = new Date(`${params.dateTo}T23:59:59.999Z`);
      filter.createdAt = range;
    }
    if (normQ) {
      const escaped = normQ.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { 'description.ar': { $regex: escaped, $options: 'i' } },
        { 'description.en': { $regex: escaped, $options: 'i' } },
        { 'adminName.ar': { $regex: escaped, $options: 'i' } },
        { 'adminName.en': { $regex: escaped, $options: 'i' } },
      ];
    }

    const [total, docs] = await Promise.all([
      ActivityLogModel.countDocuments(filter),
      ActivityLogModel.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);
    return {
      items: docs.map((d) => ({
        id: toId(d),
        adminId: String(d.adminId || ''),
        adminName: (d.adminName as BilingualText) || { ar: '', en: '' },
        action: d.action as ActivityLogRecord['action'],
        itemType: String(d.itemType || ''),
        description: (d.description as BilingualText) || { ar: '', en: '' },
        createdAt: d.createdAt ? new Date(d.createdAt as string | Date).toISOString() : new Date().toISOString(),
      })),
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  // -------------------- FILES (MongoDB GridFS + Memory Fallback) --------------------
  public async saveFile(buffer: Buffer, filename: string, contentType: string): Promise<string> {
    if (!this.usingMongo || !this.gridBucket) {
      const id = makeId();
      this.memFiles.set(id, { id, buffer, filename, contentType });
      return id;
    }

    return new Promise((resolve, reject) => {
      const uploadStream = this.gridBucket!.openUploadStream(filename, {
        metadata: { contentType },
      });
      Readable.from(buffer)
        .pipe(uploadStream)
        .on('error', reject)
        .on('finish', () => resolve(String(uploadStream.id)));
    });
  }

  public async getFile(id: string): Promise<{ buffer: Buffer; contentType: string; filename: string } | null> {
    if (!this.usingMongo || !this.gridBucket) {
      const file = this.memFiles.get(id);
      return file ? { buffer: file.buffer, contentType: file.contentType, filename: file.filename } : null;
    }
    if (!mongoose.isValidObjectId(id)) return null;
    const objId = new mongoose.Types.ObjectId(id);
    const files = await this.gridBucket.find({ _id: objId }).toArray();
    if (!files.length) return null;
    const meta = files[0];
    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      this.gridBucket!
        .openDownloadStream(objId)
        .on('data', (chunk: Buffer) => chunks.push(chunk))
        .on('error', reject)
        .on('end', () => resolve());
    });
    return {
      buffer: Buffer.concat(chunks),
      contentType: String(meta.metadata?.contentType || 'application/octet-stream'),
      filename: String(meta.filename || 'file'),
    };
  }

  // -------------------- PRIVATE FILES (Voice notes & Owner Backups — NEVER publicly accessible) --------------------
  public async savePrivateFile(buffer: Buffer, filename: string, contentType: string): Promise<string> {
    if (!this.usingMongo || !this.privateGridBucket) {
      const id = makeId();
      this.memPrivateFiles.set(id, { id, buffer, filename, contentType });
      return id;
    }
    return new Promise((resolve, reject) => {
      const uploadStream = this.privateGridBucket!.openUploadStream(filename, {
        metadata: { contentType, private: true },
      });
      Readable.from(buffer)
        .pipe(uploadStream)
        .on('error', reject)
        .on('finish', () => resolve(String(uploadStream.id)));
    });
  }

  public async getPrivateFile(id: string): Promise<{ buffer: Buffer; contentType: string; filename: string } | null> {
    if (!this.usingMongo || !this.privateGridBucket) {
      const file = this.memPrivateFiles.get(id);
      return file ? { buffer: file.buffer, contentType: file.contentType, filename: file.filename } : null;
    }
    if (!mongoose.isValidObjectId(id)) return null;
    const objId = new mongoose.Types.ObjectId(id);
    const files = await this.privateGridBucket.find({ _id: objId }).toArray();
    if (!files.length) return null;
    const meta = files[0];
    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      this.privateGridBucket!
        .openDownloadStream(objId)
        .on('data', (chunk: Buffer) => chunks.push(chunk))
        .on('error', reject)
        .on('end', () => resolve());
    });
    return {
      buffer: Buffer.concat(chunks),
      contentType: String(meta.metadata?.contentType || 'application/octet-stream'),
      filename: String(meta.filename || 'private-file'),
    };
  }

  public async deletePrivateFile(id: string): Promise<boolean> {
    if (!id) return false;
    if (!this.usingMongo || !this.privateGridBucket) {
      return this.memPrivateFiles.delete(id);
    }
    if (!mongoose.isValidObjectId(id)) return false;
    try {
      await this.privateGridBucket.delete(new mongoose.Types.ObjectId(id));
      return true;
    } catch {
      return false;
    }
  }

  // -------------------- SCHEDULED & DRAFT PUBLISHING --------------------
  public async publishDueScheduledContent(): Promise<{
    assignments: AssignmentRecord[];
    news: NewsRecord[];
    exams: ExamRecord[];
    notifications: NotificationRecord[];
  }> {
    const now = Date.now();
    const publishedAssignments: AssignmentRecord[] = [];
    const publishedNews: NewsRecord[] = [];
    const publishedExams: ExamRecord[] = [];
    const publishedNotifications: NotificationRecord[] = [];

    const [allAssign, allNews, allExams, allNotifs] = await Promise.all([
      this.searchAssignments({ status: 'scheduled', limit: 50 }),
      this.listNews({ status: 'scheduled', limit: 100 }),
      this.listExams({ status: 'scheduled' }),
      this.listAllNotifications(false),
    ]);

    for (const a of allAssign.items) {
      if (a.scheduledFor && new Date(a.scheduledFor).getTime() <= now) {
        const updated = await this.updateAssignmentById(a.id, { status: 'published', scheduledFor: null });
        if (updated) publishedAssignments.push(updated);
      }
    }
    for (const n of allNews) {
      if (n.scheduledFor && new Date(n.scheduledFor).getTime() <= now) {
        const updated = await this.updateNews(n.id, {
          status: 'published',
          scheduledFor: null,
          publishedAt: new Date().toISOString(),
        });
        if (updated) publishedNews.push(updated);
      }
    }
    for (const e of allExams) {
      if (e.scheduledFor && new Date(e.scheduledFor).getTime() <= now) {
        const updated = await this.updateExam(e.id, { status: 'published', scheduledFor: null });
        if (updated) publishedExams.push(updated);
      }
    }
    for (const nf of allNotifs) {
      if (nf.status === 'scheduled' && nf.scheduledFor && new Date(nf.scheduledFor).getTime() <= now) {
        const updated = await this.updateNotification(nf.id, { status: 'published', scheduledFor: null, active: true });
        if (updated) publishedNotifications.push(updated);
      }
    }

    return {
      assignments: publishedAssignments,
      news: publishedNews,
      exams: publishedExams,
      notifications: publishedNotifications,
    };
  }

  public async listScheduledAndDraftContent() {
    const [assignDrafts, assignSched, newsDrafts, newsSched, examDrafts, examSched, allNotifs] = await Promise.all([
      this.searchAssignments({ status: 'draft', limit: 50 }),
      this.searchAssignments({ status: 'scheduled', limit: 50 }),
      this.listNews({ status: 'draft', limit: 100 }),
      this.listNews({ status: 'scheduled', limit: 100 }),
      this.listExams({ status: 'draft' }),
      this.listExams({ status: 'scheduled' }),
      this.listAllNotifications(false),
    ]);
    return {
      assignments: [...assignSched.items, ...assignDrafts.items],
      news: [...newsSched, ...newsDrafts],
      exams: [...examSched, ...examDrafts],
      notifications: allNotifs.filter((n) => n.status === 'draft' || n.status === 'scheduled'),
    };
  }

  // -------------------- DASHBOARD COUNTERS --------------------
  public async getDashboardStats() {
    const today = getTodayInTimezone(config.appTimezone);
    const [pendingRequests, todayAssignments, allNews, allExams, allNotifications] = await Promise.all([
      this.listLoginRequests().then((list) => list.filter((r) => r.status === 'pending').length),
      this.searchAssignments({ dateFrom: today, dateTo: today, limit: 50 }).then((r) => r.total),
      this.listNews({ limit: 5 }),
      this.listExams(),
      this.listAllNotifications(false),
    ]);
    const now = Date.now();
    const activeNotifications = allNotifications.filter(
      (n) =>
        n.active &&
        (!n.startAt || new Date(n.startAt).getTime() <= now) &&
        (!n.endAt || new Date(n.endAt).getTime() >= now)
    ).length;
    const upcomingExams = allExams.filter((e) => e.date >= today).length;
    return {
      pendingLoginRequests: pendingRequests,
      todayAssignments,
      latestNewsCount: allNews.length,
      upcomingExams,
      activeNotifications,
      usingMongo: this.usingMongo,
    };
  }
}

export const dbStore = new SchoolDataStore();
