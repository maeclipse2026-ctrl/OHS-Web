import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import multer from 'multer';
import sharp from 'sharp';
import { z } from 'zod';
import { ADMIN_PERMISSIONS, config, type AdminPermission } from '../config';
import { dbStore, type AdminRecord, type BilingualText, type PublishStatus } from '../db/store';
import { extensionsStore } from '../db/extensionsStore';
import {
  ADMIN_COOKIE_NAME,
  clearHttpOnlyCookie,
  extractBearerToken,
  optionalAdmin,
  requireAdmin,
  requireOwner,
  requirePermission,
  revokeTokenString,
  setHttpOnlyCookie,
  signAdminToken,
  type AuthedRequest,
} from '../middleware/auth';
import { getIO, getOnlineAdmins } from '../socket';
import { dispatchPushNotification } from '../services/pushService';
import {
  extractPaletteFromImageBuffer,
  getWeekdayKeyForDate,
  sanitizeText,
  type ThemePalettes,
} from '../utils/helpers';
import { getDayLessons, SUBJECTS, type SchoolDayKey, type SectionId } from '../../shared/timetable.js';

export const adminRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024 },
});

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const ALLOWED_FILE_MIMES = new Set([
  ...ALLOWED_IMAGE_MIMES,
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

function safeAdminDto(admin: AdminRecord) {
  return {
    id: admin.id,
    username: admin.username,
    role: admin.role,
    displayName: admin.displayName,
    permissions: admin.permissions,
    createdAt: admin.createdAt,
  };
}

function hasAtLeastOneLang(b?: BilingualText): boolean {
  return Boolean((b?.ar && b.ar.trim()) || (b?.en && b.en.trim()));
}

function cleanBilingual(b?: { ar?: string; en?: string }): BilingualText {
  return {
    ar: sanitizeText(b?.ar || ''),
    en: sanitizeText(b?.en || ''),
  };
}

async function processUploadedFile(file: Express.Multer.File, imagesOnly = false) {
  const allowed = imagesOnly ? ALLOWED_IMAGE_MIMES : ALLOWED_FILE_MIMES;
  if (!allowed.has(file.mimetype)) {
    throw new Error('Unsupported file type');
  }
  if (ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
    // Convert images to optimized WebP (max width 1600px)
    const webpBuffer = await sharp(file.buffer)
      .rotate()
      .resize({ width: 1600, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    const baseName = file.originalname.replace(/\.[^.]+$/, '') + '.webp';
    const fileId = await dbStore.saveFile(webpBuffer, baseName, 'image/webp');
    return {
      url: `/api/files/${fileId}`,
      name: baseName,
      type: 'image/webp',
      rawBuffer: file.buffer,
    };
  }

  const safeName = file.originalname.replace(/[^\w.\-\u0600-\u06FF ]+/g, '_').slice(0, 120);
  const fileId = await dbStore.saveFile(file.buffer, safeName, file.mimetype);
  return {
    url: `/api/files/${fileId}`,
    name: safeName,
    type: file.mimetype,
    rawBuffer: file.buffer,
  };
}

// =========================================================================
// 1. AUTH & FIRST-RUN OWNER SETUP
// =========================================================================
adminRouter.get('/admin/auth/status', async (_req, res) => {
  const hasOwner = await dbStore.hasOwner();
  res.json({ hasOwner });
});

const ownerSetupSchema = z.object({
  setupKey: z.string().min(1),
  username: z.string().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/),
  password: z.string().min(6).max(100),
  displayNameAr: z.string().min(2).max(80).default('أمير حيدر'),
  displayNameEn: z.string().min(2).max(80).default('Ameer Haider'),
});

adminRouter.post('/admin/auth/setup-owner', async (req, res) => {
  const alreadyHasOwner = await dbStore.hasOwner();
  if (alreadyHasOwner) {
    return res.status(403).json({ error: 'Owner account is already configured.' });
  }

  const parsed = ownerSetupSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please fill all fields validly (password min 6 chars).' });
  }

  // Timing-safe comparison against OWNER_SETUP_KEY from .env
  const expectedBuf = Buffer.from(config.ownerSetupKey);
  const providedBuf = Buffer.from(parsed.data.setupKey.trim());
  const keysMatch =
    expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);

  if (!keysMatch) {
    return res.status(403).json({ error: 'Invalid OWNER_SETUP_KEY.' });
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const owner = await dbStore.createAdmin({
    username: parsed.data.username,
    passwordHash,
    role: 'owner',
    displayName: {
      ar: sanitizeText(parsed.data.displayNameAr),
      en: sanitizeText(parsed.data.displayNameEn),
    },
  });

  await dbStore.updateSettings({
    ownerName: owner.displayName,
  });

  await dbStore.appendActivityLog({
    adminId: owner.id,
    adminName: owner.displayName,
    action: 'owner_setup',
    itemType: 'owner',
    description: {
      ar: `تم إنشاء حساب المالك (${owner.username}) بنجاح`,
      en: `Owner account (${owner.username}) initialized`,
    },
  });

  const token = signAdminToken(owner.id);
  setHttpOnlyCookie(req, res, ADMIN_COOKIE_NAME, token, 30 * 24 * 60 * 60 * 1000);
  const isMobile = req.headers['x-client-platform'] === 'mobile';

  return res.status(201).json({ ...(isMobile ? { token } : {}), admin: safeAdminDto(owner) });
});

const loginSchema = z.object({
  username: z.string().min(1).max(60),
  password: z.string().min(1).max(120),
});

adminRouter.post('/admin/auth/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }

  const admin = await dbStore.findAdminByUsername(parsed.data.username);
  if (!admin) {
    await dbStore.appendActivityLog({
      adminId: '',
      adminName: { ar: sanitizeText(parsed.data.username), en: sanitizeText(parsed.data.username) },
      action: 'failed_login',
      itemType: 'auth',
      description: {
        ar: `محاولة دخول فاشلة باسم مستخدم غير معروف (${sanitizeText(parsed.data.username)})`,
        en: `Failed login attempt with unknown username (${sanitizeText(parsed.data.username)})`,
      },
    });
    return res.status(401).json({ error: 'Invalid credentials.' });
  }

  // Check 15-minute lockout after 5 failed attempts
  if (admin.lockUntil && new Date(admin.lockUntil).getTime() > Date.now()) {
    const minsLeft = Math.ceil((new Date(admin.lockUntil).getTime() - Date.now()) / 60000);
    return res.status(423).json({
      error: `Account temporarily locked. Try again in ${minsLeft} minute(s).`,
      errorAr: `تم قفل الحساب مؤقتاً بعد 5 محاولات خاطئة. حاول مجدداً بعد ${minsLeft} دقيقة.`,
    });
  }

  const ok = await bcrypt.compare(parsed.data.password, admin.passwordHash);
  if (!ok) {
    const attempts = admin.failedAttempts + 1;
    const lockUntil = attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
    await dbStore.updateAdmin(admin.id, {
      failedAttempts: attempts >= 5 ? 0 : attempts,
      lockUntil,
    });
    await dbStore.appendActivityLog({
      adminId: admin.id,
      adminName: admin.displayName,
      action: 'failed_login',
      itemType: 'auth',
      description: {
        ar: `كلمة مرور خاطئة (${attempts}/5)${lockUntil ? ' — تم القفل لمدة 15 دقيقة' : ''}`,
        en: `Incorrect password (${attempts}/5)${lockUntil ? ' — locked for 15 minutes' : ''}`,
      },
    });
    return res.status(401).json({ error: 'Invalid credentials.' });
  }

  await dbStore.updateAdmin(admin.id, { failedAttempts: 0, lockUntil: null });
  await dbStore.appendActivityLog({
    adminId: admin.id,
    adminName: admin.displayName,
    action: 'logged_in',
    itemType: 'auth',
    description: {
      ar: `تسجيل دخول ناجح إلى لوحة الإدارة`,
      en: `Signed in to the admin panel`,
    },
  });

  const token = signAdminToken(admin.id);
  setHttpOnlyCookie(req, res, ADMIN_COOKIE_NAME, token, 30 * 24 * 60 * 60 * 1000);
  const isMobile = req.headers['x-client-platform'] === 'mobile';

  return res.json({ ...(isMobile ? { token } : {}), admin: safeAdminDto(admin) });
});

adminRouter.post('/admin/auth/logout', async (req, res) => {
  const rawToken = extractBearerToken(req) || req.cookies?.[ADMIN_COOKIE_NAME];
  await revokeTokenString(rawToken);
  clearHttpOnlyCookie(req, res, ADMIN_COOKIE_NAME);
  return res.json({ ok: true });
});

adminRouter.get('/admin/auth/me', optionalAdmin, async (req: AuthedRequest, res) => {
  return res.json({ admin: req.admin ? safeAdminDto(req.admin) : null });
});

// =========================================================================
// 2. DASHBOARD & FILE UPLOAD
// =========================================================================
adminRouter.get('/admin/dashboard', requireAdmin, async (req: AuthedRequest, res) => {
  const [stats, unreadComments, scheduledData] = await Promise.all([
    dbStore.getDashboardStats(),
    req.admin && (req.admin.role === 'owner' || req.admin.permissions.comments)
      ? extensionsStore.countUnreadForAdmin()
      : Promise.resolve(0),
    req.admin && (req.admin.role === 'owner' || req.admin.permissions.scheduled)
      ? dbStore.listScheduledAndDraftContent()
      : Promise.resolve({ assignments: [], news: [], exams: [], notifications: [] }),
  ]);
  const scheduledCount =
    scheduledData.assignments.length +
    scheduledData.news.length +
    scheduledData.exams.length +
    scheduledData.notifications.length;
  res.json({
    ...stats,
    unreadComments,
    scheduledCount,
    onlineAdmins: getOnlineAdmins(),
  });
});

adminRouter.post('/admin/upload', requireAdmin, upload.single('file'), async (req: AuthedRequest, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });
  try {
    const imagesOnly = req.query.imagesOnly === 'true';
    const processed = await processUploadedFile(req.file, imagesOnly);
    return res.json({
      url: processed.url,
      name: processed.name,
      type: processed.type,
    });
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed' });
  }
});

// =========================================================================
// 3. ASSIGNMENTS
// =========================================================================
const publishAssignmentsSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sections: z.array(z.enum(['A', 'B', 'C'])).min(1),
  status: z.enum(['published', 'draft', 'scheduled']).optional().default('published'),
  scheduledFor: z.string().nullable().optional().default(null),
  entries: z.array(
    z.object({
      section: z.enum(['A', 'B', 'C']),
      period: z.number().int().min(1).max(6),
      text: z.object({ ar: z.string().optional(), en: z.string().optional() }),
      dueDate: z.string().optional().default(''),
      attachmentUrl: z.string().optional().default(''),
      attachmentName: z.string().optional().default(''),
      attachmentType: z.string().optional().default(''),
    })
  ),
});

adminRouter.post(
  '/admin/assignments/publish',
  requireAdmin,
  requirePermission('assignments'),
  async (req: AuthedRequest, res) => {
    const parsed = publishAssignmentsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid assignment payload.' });
    }
    const weekday = getWeekdayKeyForDate(parsed.data.date);
    if (weekday === 'fri' || weekday === 'sat') {
      return res.status(400).json({ error: 'Cannot publish assignments on Friday or Saturday.' });
    }
    const pubStatus = parsed.data.status as PublishStatus;
    const scheduledFor = pubStatus === 'scheduled' ? parsed.data.scheduledFor : null;
    if (pubStatus === 'scheduled' && (!scheduledFor || Number.isNaN(new Date(scheduledFor).getTime()))) {
      return res.status(400).json({ error: 'Valid scheduled date/time is required.' });
    }

    const saved = [];
    for (const entry of parsed.data.entries) {
      const cleanText = cleanBilingual(entry.text);
      if (!hasAtLeastOneLang(cleanText)) continue;
      const lessons = getDayLessons(entry.section as SectionId, weekday as SchoolDayKey) || [];
      const lesson = lessons.find((l) => l.period === entry.period);
      if (!lesson) continue;
      const rec = await dbStore.upsertAssignment({
        date: parsed.data.date,
        weekday: weekday as SchoolDayKey,
        section: entry.section as SectionId,
        period: entry.period,
        subjectId: lesson.subjectId,
        text: cleanText,
        dueDate: sanitizeText(entry.dueDate),
        attachmentUrl: sanitizeText(entry.attachmentUrl),
        attachmentName: sanitizeText(entry.attachmentName),
        attachmentType: sanitizeText(entry.attachmentType),
        status: pubStatus,
        scheduledFor,
        createdByAdminId: req.admin!.id,
        createdByName: req.admin!.displayName,
      });
      saved.push(rec);
    }

    if (saved.length > 0) {
      await dbStore.appendActivityLog({
        adminId: req.admin!.id,
        adminName: req.admin!.displayName,
        action: 'created',
        itemType: 'assignment',
        description: {
          ar: `${pubStatus === 'draft' ? 'حفظ مسودة' : pubStatus === 'scheduled' ? 'جدولة' : 'نشر'} ${saved.length} واجب(ات) لتاريخ ${parsed.data.date} للشعب (${parsed.data.sections.join(', ')})`,
          en: `${pubStatus === 'draft' ? 'Saved draft' : pubStatus === 'scheduled' ? 'Scheduled' : 'Published'} ${saved.length} assignment(s) for ${parsed.data.date} (Sections ${parsed.data.sections.join(', ')})`,
        },
      });
      if (pubStatus === 'published') {
        getIO()?.emit('assignment:updated', { date: parsed.data.date, sections: parsed.data.sections });
        for (const sec of parsed.data.sections as SectionId[]) {
          void dispatchPushNotification(
            { section: sec },
            {
              titleAr: `واجبات جديدة — ${parsed.data.date}`,
              titleEn: `New Assignments — ${parsed.data.date}`,
              bodyAr: `تم نشر واجبات جديدة للشعبة ${sec}.`,
              bodyEn: `New assignments posted for Section ${sec}.`,
              url: `/assignments?section=${sec}&date=${parsed.data.date}`,
              category: 'assignments',
            }
          );
        }
      }
    }

    return res.status(201).json({ savedCount: saved.length, items: saved });
  }
);

adminRouter.patch(
  '/admin/assignments/:id',
  requireAdmin,
  requirePermission('assignments'),
  async (req: AuthedRequest, res) => {
    const cleanText = cleanBilingual(req.body.text);
    if (!hasAtLeastOneLang(cleanText)) {
      return res.status(400).json({ error: 'Assignment text is required in at least one language.' });
    }
    const updated = await dbStore.updateAssignmentById(String(req.params.id), {
      text: cleanText,
      dueDate: sanitizeText(req.body.dueDate || ''),
      ...(req.body.attachmentUrl !== undefined ? { attachmentUrl: sanitizeText(req.body.attachmentUrl) } : {}),
      ...(req.body.attachmentName !== undefined ? { attachmentName: sanitizeText(req.body.attachmentName) } : {}),
      ...(req.body.attachmentType !== undefined ? { attachmentType: sanitizeText(req.body.attachmentType) } : {}),
    });
    if (!updated) return res.status(404).json({ error: 'Assignment not found.' });

    await dbStore.appendActivityLog({
      adminId: req.admin!.id,
      adminName: req.admin!.displayName,
      action: 'edited',
      itemType: 'assignment',
      description: {
        ar: `تعديل واجب ${SUBJECTS[updated.subjectId as keyof typeof SUBJECTS]?.ar || updated.subjectId} (${updated.date} - شعبة ${updated.section})`,
        en: `Edited ${SUBJECTS[updated.subjectId as keyof typeof SUBJECTS]?.en || updated.subjectId} assignment (${updated.date} - Section ${updated.section})`,
      },
    });
    if ((updated.status || 'published') === 'published') {
      getIO()?.emit('assignment:updated', { date: updated.date, sections: [updated.section] });
    }
    return res.json({ item: updated });
  }
);

adminRouter.delete(
  '/admin/assignments/:id',
  requireAdmin,
  requirePermission('assignments'),
  async (req: AuthedRequest, res) => {
    const deleted = await dbStore.deleteAssignment(String(req.params.id));
    if (!deleted) return res.status(404).json({ error: 'Assignment not found.' });

    await dbStore.appendActivityLog({
      adminId: req.admin!.id,
      adminName: req.admin!.displayName,
      action: 'deleted',
      itemType: 'assignment',
      description: {
        ar: `حذف واجب ${SUBJECTS[deleted.subjectId as keyof typeof SUBJECTS]?.ar || deleted.subjectId} (${deleted.date} - شعبة ${deleted.section})`,
        en: `Deleted ${SUBJECTS[deleted.subjectId as keyof typeof SUBJECTS]?.en || deleted.subjectId} assignment (${deleted.date} - Section ${deleted.section})`,
      },
    });
    getIO()?.emit('assignment:updated', { date: deleted.date, sections: [deleted.section] });
    return res.json({ ok: true });
  }
);

// =========================================================================
// 4. NEWS & NEWS CATEGORIES
// =========================================================================
const newsSchema = z.object({
  categoryId: z.string().min(1),
  title: z.object({ ar: z.string().optional(), en: z.string().optional() }),
  body: z.object({ ar: z.string().optional(), en: z.string().optional() }),
  imageUrl: z.string().optional().default(''),
  pinned: z.boolean().optional().default(false),
  status: z.enum(['published', 'draft', 'scheduled']).optional().default('published'),
  scheduledFor: z.string().nullable().optional().default(null),
  publishedAt: z.string().optional(),
});

adminRouter.post('/admin/news', requireAdmin, requirePermission('news'), async (req: AuthedRequest, res) => {
  const parsed = newsSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid news data.' });
  const title = cleanBilingual(parsed.data.title);
  const body = cleanBilingual(parsed.data.body);
  if (!hasAtLeastOneLang(title) || !hasAtLeastOneLang(body)) {
    return res.status(400).json({ error: 'Title and body are required in at least one language.' });
  }
  const pubStatus = parsed.data.status as PublishStatus;
  const scheduledFor = pubStatus === 'scheduled' ? parsed.data.scheduledFor : null;
  if (pubStatus === 'scheduled' && (!scheduledFor || Number.isNaN(new Date(scheduledFor).getTime()))) {
    return res.status(400).json({ error: 'Valid scheduled date/time is required.' });
  }

  const item = await dbStore.createNews({
    categoryId: parsed.data.categoryId,
    title,
    body,
    imageUrl: sanitizeText(parsed.data.imageUrl),
    pinned: parsed.data.pinned,
    status: pubStatus,
    scheduledFor,
    publishedAt: parsed.data.publishedAt || new Date().toISOString(),
    createdByAdminId: req.admin!.id,
    createdByName: req.admin!.displayName,
  });

  await dbStore.appendActivityLog({
    adminId: req.admin!.id,
    adminName: req.admin!.displayName,
    action: 'created',
    itemType: 'news',
    description: {
      ar: `${pubStatus === 'draft' ? 'حفظ مسودة خبر' : pubStatus === 'scheduled' ? 'جدولة خبر' : 'نشر خبر'}: ${title.ar || title.en}`,
      en: `${pubStatus === 'draft' ? 'Saved draft news' : pubStatus === 'scheduled' ? 'Scheduled news' : 'Published news'}: ${title.en || title.ar}`,
    },
  });
  if (pubStatus === 'published') {
    getIO()?.emit('news:created', item);
    void dispatchPushNotification(
      { everyone: true },
      {
        titleAr: title.ar || title.en,
        titleEn: title.en || title.ar,
        bodyAr: (body.ar || body.en).slice(0, 120),
        bodyEn: (body.en || body.ar).slice(0, 120),
        url: `/news/${item.id}`,
        category: 'news',
        newsCategoryId: item.categoryId,
      }
    );
  }
  return res.status(201).json({ item });
});

adminRouter.patch('/admin/news/:id', requireAdmin, requirePermission('news'), async (req: AuthedRequest, res) => {
  const patch: Record<string, unknown> = {};
  if (req.body.categoryId !== undefined) patch.categoryId = String(req.body.categoryId);
  if (req.body.title !== undefined) {
    const title = cleanBilingual(req.body.title);
    if (!hasAtLeastOneLang(title)) return res.status(400).json({ error: 'Title required in at least one language.' });
    patch.title = title;
  }
  if (req.body.body !== undefined) {
    const body = cleanBilingual(req.body.body);
    if (!hasAtLeastOneLang(body)) return res.status(400).json({ error: 'Body required in at least one language.' });
    patch.body = body;
  }
  if (req.body.imageUrl !== undefined) patch.imageUrl = sanitizeText(req.body.imageUrl);
  if (req.body.pinned !== undefined) patch.pinned = Boolean(req.body.pinned);
  if (req.body.publishedAt !== undefined) patch.publishedAt = String(req.body.publishedAt);

  const updated = await dbStore.updateNews(String(req.params.id), patch);
  if (!updated) return res.status(404).json({ error: 'News article not found.' });

  await dbStore.appendActivityLog({
    adminId: req.admin!.id,
    adminName: req.admin!.displayName,
    action: 'edited',
    itemType: 'news',
    description: {
      ar: `تعديل خبر: ${updated.title.ar || updated.title.en}`,
      en: `Edited news: ${updated.title.en || updated.title.ar}`,
    },
  });
  if ((updated.status || 'published') === 'published') {
    getIO()?.emit('news:updated', updated);
  }
  return res.json({ item: updated });
});

adminRouter.delete('/admin/news/:id', requireAdmin, requirePermission('news'), async (req: AuthedRequest, res) => {
  const deleted = await dbStore.deleteNews(String(req.params.id));
  if (!deleted) return res.status(404).json({ error: 'News article not found.' });

  await dbStore.appendActivityLog({
    adminId: req.admin!.id,
    adminName: req.admin!.displayName,
    action: 'deleted',
    itemType: 'news',
    description: {
      ar: `حذف خبر: ${deleted.title.ar || deleted.title.en}`,
      en: `Deleted news: ${deleted.title.en || deleted.title.ar}`,
    },
  });
  getIO()?.emit('news:deleted', { id: deleted.id });
  return res.json({ ok: true });
});

const categorySchema = z.object({
  name: z.object({ ar: z.string().min(1), en: z.string().min(1) }),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#1236C9'),
  order: z.number().int().optional(),
});

adminRouter.post(
  '/admin/news-categories',
  requireAdmin,
  requirePermission('newsCategories'),
  async (req: AuthedRequest, res) => {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Arabic and English category names are required.' });
    const item = await dbStore.createNewsCategory({
      name: cleanBilingual(parsed.data.name),
      color: parsed.data.color,
      order: parsed.data.order,
    });
    await dbStore.appendActivityLog({
      adminId: req.admin!.id,
      adminName: req.admin!.displayName,
      action: 'created',
      itemType: 'newsCategory',
      description: {
        ar: `إضافة قسم أخبار: ${item.name.ar}`,
        en: `Added news category: ${item.name.en}`,
      },
    });
    getIO()?.emit('categories:updated', await dbStore.listNewsCategories());
    return res.status(201).json({ item });
  }
);

adminRouter.patch(
  '/admin/news-categories/:id',
  requireAdmin,
  requirePermission('newsCategories'),
  async (req: AuthedRequest, res) => {
    const patch: Record<string, unknown> = {};
    if (req.body.name) patch.name = cleanBilingual(req.body.name);
    if (req.body.color) patch.color = sanitizeText(req.body.color);
    if (typeof req.body.order === 'number') patch.order = req.body.order;
    const updated = await dbStore.updateNewsCategory(String(req.params.id), patch);
    if (!updated) return res.status(404).json({ error: 'Category not found.' });

    await dbStore.appendActivityLog({
      adminId: req.admin!.id,
      adminName: req.admin!.displayName,
      action: 'edited',
      itemType: 'newsCategory',
      description: {
        ar: `تحديث قسم أخبار: ${updated.name.ar}`,
        en: `Updated news category: ${updated.name.en}`,
      },
    });
    getIO()?.emit('categories:updated', await dbStore.listNewsCategories());
    return res.json({ item: updated });
  }
);

adminRouter.delete(
  '/admin/news-categories/:id',
  requireAdmin,
  requirePermission('newsCategories'),
  async (req: AuthedRequest, res) => {
    const ok = await dbStore.deleteNewsCategory(String(req.params.id));
    if (!ok) return res.status(404).json({ error: 'Category not found.' });

    await dbStore.appendActivityLog({
      adminId: req.admin!.id,
      adminName: req.admin!.displayName,
      action: 'deleted',
      itemType: 'newsCategory',
      description: { ar: `حذف قسم أخبار`, en: `Deleted news category` },
    });
    getIO()?.emit('categories:updated', await dbStore.listNewsCategories());
    return res.json({ ok: true });
  }
);

// =========================================================================
// 5. EXAMS & WEEKLY TEACHERS
// =========================================================================
const examSchema = z.object({
  subjectId: z.string().min(1),
  sections: z.array(z.enum(['A', 'B', 'C'])).min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().max(20).optional().default(''),
  notes: z.object({ ar: z.string().optional(), en: z.string().optional() }).optional(),
  status: z.enum(['published', 'draft', 'scheduled']).optional().default('published'),
  scheduledFor: z.string().nullable().optional().default(null),
});

adminRouter.post('/admin/exams', requireAdmin, requirePermission('exams'), async (req: AuthedRequest, res) => {
  const parsed = examSchema.safeParse(req.body);
  if (!parsed.success || !(parsed.data.subjectId in SUBJECTS)) {
    return res.status(400).json({ error: 'Invalid exam details.' });
  }
  const pubStatus = parsed.data.status as PublishStatus;
  const scheduledFor = pubStatus === 'scheduled' ? parsed.data.scheduledFor : null;
  if (pubStatus === 'scheduled' && (!scheduledFor || Number.isNaN(new Date(scheduledFor).getTime()))) {
    return res.status(400).json({ error: 'Valid scheduled date/time is required.' });
  }
  const item = await dbStore.createExam({
    subjectId: parsed.data.subjectId,
    sections: parsed.data.sections as SectionId[],
    date: parsed.data.date,
    time: sanitizeText(parsed.data.time),
    notes: cleanBilingual(parsed.data.notes),
    status: pubStatus,
    scheduledFor,
    createdByAdminId: req.admin!.id,
  });
  const subj = SUBJECTS[item.subjectId as keyof typeof SUBJECTS];
  await dbStore.appendActivityLog({
    adminId: req.admin!.id,
    adminName: req.admin!.displayName,
    action: 'created',
    itemType: 'exam',
    description: {
      ar: `إضافة امتحان ${subj.ar} بتاريخ ${item.date}`,
      en: `Added ${subj.en} exam on ${item.date}`,
    },
  });
  if (pubStatus === 'published') getIO()?.emit('exam:updated');
  return res.status(201).json({ item });
});

adminRouter.patch('/admin/exams/:id', requireAdmin, requirePermission('exams'), async (req: AuthedRequest, res) => {
  const parsed = examSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid exam update.' });
  const patch: Record<string, unknown> = { ...parsed.data };
  if (parsed.data.time !== undefined) patch.time = sanitizeText(parsed.data.time);
  if (parsed.data.notes !== undefined) patch.notes = cleanBilingual(parsed.data.notes);
  const updated = await dbStore.updateExam(String(req.params.id), patch);
  if (!updated) return res.status(404).json({ error: 'Exam not found.' });
  await dbStore.appendActivityLog({
    adminId: req.admin!.id,
    adminName: req.admin!.displayName,
    action: 'edited',
    itemType: 'exam',
    description: {
      ar: `تعديل امتحان بتاريخ ${updated.date}`,
      en: `Edited exam on ${updated.date}`,
    },
  });
  getIO()?.emit('exam:updated');
  return res.json({ item: updated });
});

adminRouter.delete('/admin/exams/:id', requireAdmin, requirePermission('exams'), async (req: AuthedRequest, res) => {
  const deleted = await dbStore.deleteExam(String(req.params.id));
  if (!deleted) return res.status(404).json({ error: 'Exam not found.' });
  await dbStore.appendActivityLog({
    adminId: req.admin!.id,
    adminName: req.admin!.displayName,
    action: 'deleted',
    itemType: 'exam',
    description: {
      ar: `حذف امتحان بتاريخ ${deleted.date}`,
      en: `Deleted exam on ${deleted.date}`,
    },
  });
  getIO()?.emit('exam:updated');
  return res.json({ ok: true });
});

const teacherSchema = z.object({
  section: z.enum(['A', 'B', 'C']),
  day: z.enum(['sun', 'mon', 'tue', 'wed', 'thu']),
  period: z.number().int().min(1).max(6),
  teacherName: z.object({ ar: z.string().optional(), en: z.string().optional() }),
});

adminRouter.put('/admin/teachers', requireAdmin, requirePermission('teachers'), async (req: AuthedRequest, res) => {
  const parsed = teacherSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid teacher data.' });
  const item = await dbStore.upsertTeacher({
    section: parsed.data.section as SectionId,
    day: parsed.data.day as SchoolDayKey,
    period: parsed.data.period,
    teacherName: cleanBilingual(parsed.data.teacherName),
  });
  await dbStore.appendActivityLog({
    adminId: req.admin!.id,
    adminName: req.admin!.displayName,
    action: 'edited',
    itemType: 'teacher',
    description: {
      ar: `تحديث اسم المدرس للشعبة ${item.section} (${item.day} - الحصة ${item.period})`,
      en: `Updated teacher for Section ${item.section} (${item.day} - Period ${item.period})`,
    },
  });
  getIO()?.emit('schedule:updated');
  return res.json({ item });
});

// =========================================================================
// 6. NOTIFICATIONS
// =========================================================================
adminRouter.get(
  '/admin/notifications',
  requireAdmin,
  requirePermission('notifications'),
  async (_req, res) => {
    const items = await dbStore.listAllNotifications(true);
    res.json({ items });
  }
);

const notificationSchema = z.object({
  message: z.object({ ar: z.string().optional(), en: z.string().optional() }),
  severity: z.enum(['info', 'success', 'warning', 'urgent']).default('info'),
  targetType: z.enum(['everyone', 'section', 'user']).default('everyone'),
  targetSection: z.enum(['A', 'B', 'C']).nullable().optional(),
  targetUserId: z.string().nullable().optional(),
  startAt: z.string().nullable().optional(),
  endAt: z.string().nullable().optional(),
  active: z.boolean().optional().default(true),
  status: z.enum(['published', 'draft', 'scheduled']).optional().default('published'),
  scheduledFor: z.string().nullable().optional().default(null),
});

function emitNotificationToTarget(event: string, item: { targetType: string; targetSection: string | null; targetUserId: string | null }) {
  const io = getIO();
  if (!io) return;
  if (item.targetType === 'everyone') {
    io.to('everyone').emit(event, item);
  } else if (item.targetType === 'section' && item.targetSection) {
    io.to(`section:${item.targetSection}`).emit(event, item);
  } else if (item.targetType === 'user' && item.targetUserId) {
    io.to(`user:${item.targetUserId}`).emit(event, item);
  }
}

adminRouter.post(
  '/admin/notifications',
  requireAdmin,
  requirePermission('notifications'),
  async (req: AuthedRequest, res) => {
    const parsed = notificationSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid notification data.' });
    const message = cleanBilingual(parsed.data.message);
    if (!hasAtLeastOneLang(message)) {
      return res.status(400).json({ error: 'Notification message is required in at least one language.' });
    }
    const pubStatus = parsed.data.status as PublishStatus;
    const scheduledFor = pubStatus === 'scheduled' ? parsed.data.scheduledFor : null;
    if (pubStatus === 'scheduled' && (!scheduledFor || Number.isNaN(new Date(scheduledFor).getTime()))) {
      return res.status(400).json({ error: 'Valid scheduled date/time is required.' });
    }

    let targetUserLabel = '';
    if (parsed.data.targetType === 'user' && parsed.data.targetUserId) {
      const targetUser = await dbStore.findUserById(parsed.data.targetUserId);
      if (!targetUser) return res.status(404).json({ error: 'Selected student not found.' });
      targetUserLabel = targetUser.nameAr || targetUser.nameEn;
    }

    const item = await dbStore.createNotification({
      message,
      severity: parsed.data.severity,
      targetType: parsed.data.targetType,
      targetSection: parsed.data.targetType === 'section' ? (parsed.data.targetSection as SectionId) : null,
      targetUserId: parsed.data.targetType === 'user' ? parsed.data.targetUserId || null : null,
      targetUserLabel,
      startAt: parsed.data.startAt || null,
      endAt: parsed.data.endAt || null,
      active: pubStatus === 'published' ? parsed.data.active : false,
      status: pubStatus,
      scheduledFor,
      createdByAdminId: req.admin!.id,
    });

    await dbStore.appendActivityLog({
      adminId: req.admin!.id,
      adminName: req.admin!.displayName,
      action: 'created',
      itemType: 'notification',
      description: {
        ar: `إرسال تنبيه (${item.severity}) إلى ${item.targetType === 'everyone' ? 'الجميع' : item.targetType === 'section' ? `شعبة ${item.targetSection}` : targetUserLabel}`,
        en: `Sent ${item.severity} notification to ${item.targetType === 'everyone' ? 'Everyone' : item.targetType === 'section' ? `Section ${item.targetSection}` : targetUserLabel}`,
      },
    });
    if (pubStatus === 'published') {
      emitNotificationToTarget('notification:created', item);
      void dispatchPushNotification(
        {
          everyone: item.targetType === 'everyone',
          section: item.targetSection || undefined,
          userId: item.targetUserId || undefined,
        },
        {
          titleAr: 'تنبيه مدرسي جديد',
          titleEn: 'New School Alert',
          bodyAr: message.ar || message.en,
          bodyEn: message.en || message.ar,
          url: '/',
          category: 'targeted',
        }
      );
    }
    return res.status(201).json({ item });
  }
);

adminRouter.patch(
  '/admin/notifications/:id',
  requireAdmin,
  requirePermission('notifications'),
  async (req: AuthedRequest, res) => {
    const patch: Record<string, unknown> = {};
    if (req.body.message !== undefined) {
      const msg = cleanBilingual(req.body.message);
      if (!hasAtLeastOneLang(msg)) return res.status(400).json({ error: 'Message required.' });
      patch.message = msg;
    }
    if (req.body.severity !== undefined) patch.severity = req.body.severity;
    if (req.body.active !== undefined) patch.active = Boolean(req.body.active);
    if (req.body.startAt !== undefined) patch.startAt = req.body.startAt || null;
    if (req.body.endAt !== undefined) patch.endAt = req.body.endAt || null;

    const updated = await dbStore.updateNotification(String(req.params.id), patch);
    if (!updated) return res.status(404).json({ error: 'Notification not found.' });

    await dbStore.appendActivityLog({
      adminId: req.admin!.id,
      adminName: req.admin!.displayName,
      action: 'edited',
      itemType: 'notification',
      description: { ar: `تحديث تنبيه`, en: `Updated notification` },
    });
    getIO()?.emit('notification:updated', updated);
    return res.json({ item: updated });
  }
);

adminRouter.delete(
  '/admin/notifications/:id',
  requireAdmin,
  requirePermission('notifications'),
  async (req: AuthedRequest, res) => {
    const ok = await dbStore.deleteNotification(String(req.params.id));
    if (!ok) return res.status(404).json({ error: 'Notification not found.' });

    await dbStore.appendActivityLog({
      adminId: req.admin!.id,
      adminName: req.admin!.displayName,
      action: 'deleted',
      itemType: 'notification',
      description: { ar: `حذف تنبيه`, en: `Deleted notification` },
    });
    getIO()?.emit('notification:deleted', { id: String(req.params.id) });
    return res.json({ ok: true });
  }
);

// =========================================================================
// 7. LOGIN REQUESTS
// =========================================================================
adminRouter.get(
  '/admin/login-requests',
  requireAdmin,
  requirePermission('loginRequests'),
  async (_req, res) => {
    const items = await dbStore.listLoginRequests();
    res.json({ items });
  }
);

adminRouter.post(
  '/admin/login-requests/:id/review',
  requireAdmin,
  requirePermission('loginRequests'),
  async (req: AuthedRequest, res) => {
    const decision = req.body.decision === 'approve' ? 'approved' : req.body.decision === 'reject' ? 'rejected' : null;
    if (!decision) return res.status(400).json({ error: 'Decision must be approve or reject.' });
    const signOutOtherDevice = Boolean(req.body.signOutOtherDevice);

    const existing = await dbStore.findLoginRequestById(String(req.params.id));
    if (!existing) return res.status(404).json({ error: 'Login request not found.' });
    if (existing.status !== 'pending') return res.status(409).json({ error: 'Request already reviewed.' });

    const claimToken = decision === 'approved' ? crypto.randomBytes(24).toString('hex') : null;
    const updated = await dbStore.updateLoginRequest(existing.id, {
      status: decision,
      claimToken,
      signOutOtherDevice,
      reviewedByAdminId: req.admin!.id,
      reviewedByName: req.admin!.displayName,
      reviewedAt: new Date().toISOString(),
    });

    await dbStore.appendActivityLog({
      adminId: req.admin!.id,
      adminName: req.admin!.displayName,
      action: decision === 'approved' ? 'approved' : 'rejected',
      itemType: 'loginRequest',
      description: {
        ar: `${decision === 'approved' ? 'الموافقة على' : 'رفض'} طلب تسجيل دخول الطالب: ${existing.requestedName}`,
        en: `${decision === 'approved' ? 'Approved' : 'Rejected'} login request for student: ${existing.requestedName}`,
      },
    });

    getIO()
      ?.to(`login-request:${existing.id}`)
      .emit('login-request:resolved', {
        requestId: existing.id,
        status: decision,
        claimToken,
      });

    return res.json({ item: updated });
  }
);

// =========================================================================
// 8. USERS (STUDENTS)
// =========================================================================
adminRouter.get('/admin/users', requireAdmin, async (req: AuthedRequest, res) => {
  // Allowed if admin has users OR notifications permission (to pick notification targets)
  if (req.admin!.role !== 'owner' && !req.admin!.permissions.users && !req.admin!.permissions.notifications) {
    return res.status(403).json({ error: 'Missing permission' });
  }
  const q = req.query.q ? String(req.query.q) : undefined;
  const items = await dbStore.listUsers(q);
  return res.json({ items });
});

adminRouter.delete('/admin/users/:id', requireAdmin, requirePermission('users'), async (req: AuthedRequest, res) => {
  const user = await dbStore.findUserById(String(req.params.id));
  if (!user) return res.status(404).json({ error: 'User not found.' });
  await dbStore.deleteUser(user.id);
  getIO()?.to(`user:${user.id}`).emit('session:revoked', { userId: user.id });
  await dbStore.appendActivityLog({
    adminId: req.admin!.id,
    adminName: req.admin!.displayName,
    action: 'removed',
    itemType: 'user',
    description: {
      ar: `حذف حساب الطالب: ${user.nameAr || user.nameEn}`,
      en: `Removed student account: ${user.nameEn || user.nameAr}`,
    },
  });
  return res.json({ ok: true });
});

// Promote registered student to Admin (Owner only)
const promoteSchema = z.object({
  username: z.string().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/),
  password: z.string().min(6).max(100),
  displayNameAr: z.string().min(2).max(80),
  displayNameEn: z.string().min(2).max(80),
  permissions: z.record(z.string(), z.boolean()).optional(),
});

adminRouter.post('/admin/users/:id/promote', requireAdmin, requireOwner, async (req: AuthedRequest, res) => {
  const user = await dbStore.findUserById(String(req.params.id));
  if (!user) return res.status(404).json({ error: 'Student not found.' });
  const parsed = promoteSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Valid username, password, and bilingual names required.' });

  const dup = await dbStore.findAdminByUsername(parsed.data.username);
  if (dup) return res.status(409).json({ error: 'Username already exists.' });

  const perms: Partial<Record<AdminPermission, boolean>> = {};
  for (const key of ADMIN_PERMISSIONS) {
    perms[key] = Boolean(parsed.data.permissions?.[key]);
  }
  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const created = await dbStore.createAdmin({
    username: parsed.data.username,
    passwordHash,
    role: 'admin',
    displayName: {
      ar: sanitizeText(parsed.data.displayNameAr),
      en: sanitizeText(parsed.data.displayNameEn),
    },
    permissions: perms,
  });

  await dbStore.appendActivityLog({
    adminId: req.admin!.id,
    adminName: req.admin!.displayName,
    action: 'promoted',
    itemType: 'admin',
    description: {
      ar: `ترقية الطالب ${user.nameAr || user.nameEn} إلى مشرف (${created.username})`,
      en: `Promoted student ${user.nameEn || user.nameAr} to admin (${created.username})`,
    },
  });
  return res.status(201).json({ admin: safeAdminDto(created) });
});

// =========================================================================
// 9. OWNER ONLY: ADMINS & PERMISSIONS
// =========================================================================
adminRouter.get('/admin/admins', requireAdmin, requireOwner, async (_req, res) => {
  const list = await dbStore.listAdmins();
  res.json({ items: list.map(safeAdminDto) });
});

adminRouter.post('/admin/admins', requireAdmin, requireOwner, async (req: AuthedRequest, res) => {
  const parsed = promoteSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Valid username, password, and AR/EN names required.' });
  const dup = await dbStore.findAdminByUsername(parsed.data.username);
  if (dup) return res.status(409).json({ error: 'Username already exists.' });

  const perms: Partial<Record<AdminPermission, boolean>> = {};
  for (const key of ADMIN_PERMISSIONS) {
    perms[key] = Boolean(parsed.data.permissions?.[key]);
  }
  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const created = await dbStore.createAdmin({
    username: parsed.data.username,
    passwordHash,
    role: 'admin',
    displayName: {
      ar: sanitizeText(parsed.data.displayNameAr),
      en: sanitizeText(parsed.data.displayNameEn),
    },
    permissions: perms,
  });

  await dbStore.appendActivityLog({
    adminId: req.admin!.id,
    adminName: req.admin!.displayName,
    action: 'created',
    itemType: 'admin',
    description: {
      ar: `إنشاء حساب مشرف جديد: ${created.displayName.ar} (${created.username})`,
      en: `Created admin account: ${created.displayName.en} (${created.username})`,
    },
  });
  return res.status(201).json({ admin: safeAdminDto(created) });
});

adminRouter.patch('/admin/admins/:id', requireAdmin, requireOwner, async (req: AuthedRequest, res) => {
  const target = await dbStore.findAdminById(String(req.params.id));
  if (!target) return res.status(404).json({ error: 'Admin not found.' });

  const patch: Record<string, unknown> = {};
  if (req.body.displayName) {
    const clean = cleanBilingual(req.body.displayName);
    if (clean.ar && clean.en) patch.displayName = clean;
  }
  if (req.body.permissions && target.role !== 'owner') {
    const perms = { ...target.permissions };
    for (const key of ADMIN_PERMISSIONS) {
      if (typeof req.body.permissions[key] === 'boolean') {
        perms[key] = req.body.permissions[key];
      }
    }
    patch.permissions = perms;
  }
  if (req.body.newPassword && String(req.body.newPassword).length >= 6) {
    patch.passwordHash = await bcrypt.hash(String(req.body.newPassword), 12);
  }

  const updated = await dbStore.updateAdmin(target.id, patch);
  if (!updated) return res.status(404).json({ error: 'Admin not found.' });

  await dbStore.appendActivityLog({
    adminId: req.admin!.id,
    adminName: req.admin!.displayName,
    action: 'edited',
    itemType: 'admin',
    description: {
      ar: `تحديث صلاحيات/بيانات المشرف: ${updated.displayName.ar}`,
      en: `Updated admin permissions/profile: ${updated.displayName.en}`,
    },
  });
  return res.json({ admin: safeAdminDto(updated) });
});

adminRouter.delete('/admin/admins/:id', requireAdmin, requireOwner, async (req: AuthedRequest, res) => {
  const target = await dbStore.findAdminById(String(req.params.id));
  if (!target || target.role === 'owner') {
    return res.status(400).json({ error: 'Cannot delete the Owner account.' });
  }
  await dbStore.deleteAdmin(target.id);
  await dbStore.appendActivityLog({
    adminId: req.admin!.id,
    adminName: req.admin!.displayName,
    action: 'removed',
    itemType: 'admin',
    description: {
      ar: `حذف حساب المشرف: ${target.displayName.ar} (${target.username})`,
      en: `Removed admin account: ${target.displayName.en} (${target.username})`,
    },
  });
  return res.json({ ok: true });
});

// =========================================================================
// 10. OWNER ONLY: READ-ONLY ACTIVITY LOG (NO UPDATE / DELETE ROUTES EXIST)
// =========================================================================
adminRouter.get('/admin/activity-logs', requireAdmin, requireOwner, async (req, res) => {
  const result = await dbStore.listActivityLogs({
    adminId: req.query.adminId ? String(req.query.adminId) : undefined,
    action: req.query.action ? String(req.query.action) : undefined,
    itemType: req.query.itemType ? String(req.query.itemType) : undefined,
    dateFrom: req.query.dateFrom ? String(req.query.dateFrom) : undefined,
    dateTo: req.query.dateTo ? String(req.query.dateTo) : undefined,
    q: req.query.q ? String(req.query.q) : undefined,
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 20,
  });
  res.json(result);
});

// =========================================================================
// 11. OWNER ONLY: SETTINGS (NAMES, LOGO + AUTO PALETTE, COLORS, PASSWORD)
// =========================================================================
adminRouter.post(
  '/admin/settings/logo',
  requireAdmin,
  requireOwner,
  upload.single('logo'),
  async (req: AuthedRequest, res) => {
    if (!req.file) return res.status(400).json({ error: 'No logo image uploaded.' });
    try {
      const processed = await processUploadedFile(req.file, true);
      const extractedPalette = await extractPaletteFromImageBuffer(processed.rawBuffer);
      const updated = await dbStore.updateSettings({
        logoUrl: processed.url,
        extractedPalette,
        palette: extractedPalette,
      });
      await dbStore.appendActivityLog({
        adminId: req.admin!.id,
        adminName: req.admin!.displayName,
        action: 'edited',
        itemType: 'settings',
        description: {
          ar: `رفع شعار جديد للمدرسة وتحديث لوحة الألوان تلقائياً`,
          en: `Uploaded new school logo and regenerated color palette`,
        },
      });
      getIO()?.emit('settings:updated', updated);
      return res.json({ settings: updated });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Logo upload failed.' });
    }
  }
);

adminRouter.patch('/admin/settings', requireAdmin, requireOwner, async (req: AuthedRequest, res) => {
  const current = await dbStore.getSettings();
  const patch: Record<string, unknown> = {};

  if (req.body.schoolName) {
    const clean = cleanBilingual(req.body.schoolName);
    if (clean.ar && clean.en) patch.schoolName = clean;
  }
  if (req.body.ownerName) {
    const clean = cleanBilingual(req.body.ownerName);
    if (clean.ar && clean.en) {
      patch.ownerName = clean;
      await dbStore.updateAdmin(req.admin!.id, { displayName: clean });
    }
  }
  if (req.body.footerText) {
    patch.footerText = cleanBilingual(req.body.footerText);
  }
  if (req.body.defaultLanguage === 'ar' || req.body.defaultLanguage === 'en') {
    patch.defaultLanguage = req.body.defaultLanguage;
  }
  if (req.body.resetPalette === true) {
    patch.palette = current.extractedPalette;
  } else if (req.body.palette && req.body.palette.light && req.body.palette.dark) {
    patch.palette = req.body.palette as ThemePalettes;
  }

  const updated = await dbStore.updateSettings(patch);
  await dbStore.appendActivityLog({
    adminId: req.admin!.id,
    adminName: req.admin!.displayName,
    action: 'edited',
    itemType: 'settings',
    description: {
      ar: `تحديث إعدادات الموقع والألوان`,
      en: `Updated site settings and theme palette`,
    },
  });
  getIO()?.emit('settings:updated', updated);
  return res.json({ settings: updated });
});

adminRouter.post('/admin/settings/password', requireAdmin, requireOwner, async (req: AuthedRequest, res) => {
  const currentPassword = String(req.body.currentPassword || '');
  const newPassword = String(req.body.newPassword || '');
  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }
  const ok = await bcrypt.compare(currentPassword, req.admin!.passwordHash);
  if (!ok) {
    return res.status(401).json({ error: 'Current password is incorrect.' });
  }
  const passwordHash = await bcrypt.hash(newPassword, 12);
  await dbStore.updateAdmin(req.admin!.id, { passwordHash });
  await dbStore.appendActivityLog({
    adminId: req.admin!.id,
    adminName: req.admin!.displayName,
    action: 'edited',
    itemType: 'settings',
    description: { ar: `تغيير كلمة مرور المالك`, en: `Changed Owner password` },
  });
  return res.json({ ok: true });
});
