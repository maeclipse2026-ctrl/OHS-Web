import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config';
import { dbStore } from '../db/store';
import { extensionsStore } from '../db/extensionsStore';
import {
  optionalStudent,
  requireAdmin,
  requireOwner,
  requirePermission,
  requireStudent,
  type AuthedRequest,
} from '../middleware/auth';
import { getTodayInTimezone } from '../utils/helpers';
import { buildBackupZipBuffer, restoreFromBackupJson } from '../services/backupService';
import { getIO } from '../socket';
import type { SectionId } from '../../shared/timetable.js';

export const featuresRouter = Router();

// Never cache private student progress, push prefs, stats, or backups
featuresRouter.use(['/student', '/push', '/admin/statistics', '/admin/scheduled', '/admin/backups'], (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  next();
});

// =========================================================================
// 1. STUDENT ASSIGNMENT COMPLETIONS ("Mark as done" — private to student)
// =========================================================================
featuresRouter.get('/student/completions', requireStudent, async (req: AuthedRequest, res) => {
  const ids = await extensionsStore.listStudentCompletedIds(req.student!.id);
  return res.json({ completedIds: ids });
});

featuresRouter.post('/student/completions/:assignmentId', requireStudent, async (req: AuthedRequest, res) => {
  const assignmentId = String(req.params.assignmentId || '').trim();
  const done = Boolean(req.body?.done);
  const assignment = await dbStore.getAssignmentById(assignmentId);
  if (!assignment || (assignment.status || 'published') !== 'published') {
    return res.status(404).json({ error: 'Assignment not found.' });
  }
  const saved = await extensionsStore.setAssignmentCompletion(
    req.student!.id,
    assignment.id,
    assignment.section,
    assignment.date,
    done
  );
  return res.json({ assignmentId: assignment.id, done: saved });
});

// Sync "New" badge last-seen timestamps for registered students
const lastSeenSchema = z.object({
  section: z.enum(['assignments', 'news', 'schedule']),
});

featuresRouter.post('/student/last-seen', requireStudent, async (req: AuthedRequest, res) => {
  const parsed = lastSeenSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid section.' });
  const now = new Date().toISOString();
  const prev = req.student!.lastSeenSections || {};
  const next = { ...prev, [parsed.data.section]: now };
  await dbStore.updateUser(req.student!.id, { lastSeenSections: next });
  return res.json({ lastSeenSections: next });
});

// =========================================================================
// 2. OPT-IN PUSH NOTIFICATIONS (Web Push VAPID & Mobile Expo Push)
// =========================================================================
featuresRouter.get('/push/vapid-public-key', (_req, res) => {
  return res.json({
    enabled: config.webPushEnabled,
    publicKey: config.webPushEnabled ? config.vapidPublicKey : '',
  });
});

featuresRouter.get('/push/subscription/:deviceId', optionalStudent, async (req: AuthedRequest, res) => {
  const deviceId = String(req.params.deviceId || '').trim();
  if (!deviceId || deviceId.length > 160) return res.status(400).json({ error: 'Invalid device ID.' });
  const sub = await extensionsStore.getPushSubscription(deviceId);
  // Only return if belongs to this device (and if tied to a user, requires that exact authenticated student)
  if (!sub || (sub.userId && (!req.student || sub.userId !== req.student.id))) {
    return res.json({ subscription: null });
  }
  return res.json({
    subscription: {
      deviceId: sub.deviceId,
      channel: sub.channel,
      section: sub.section,
      prefs: sub.prefs,
      updatedAt: sub.updatedAt,
    },
  });
});

const pushSubscribeSchema = z.object({
  deviceId: z.string().min(4).max(160),
  channel: z.enum(['web', 'expo']).default('web'),
  webSubscription: z
    .object({
      endpoint: z.string().url().max(600),
      keys: z.object({
        p256dh: z.string().min(8).max(200),
        auth: z.string().min(8).max(100),
      }),
    })
    .optional(),
  expoPushToken: z.string().max(200).optional(),
  section: z.enum(['A', 'B', 'C']).nullable().optional(),
  prefs: z
    .object({
      enabled: z.boolean().optional(),
      assignments: z.boolean().optional(),
      news: z.boolean().optional(),
      newsCategories: z.array(z.string()).optional(),
      examReminder: z.boolean().optional(),
      commentReplies: z.boolean().optional(),
      targeted: z.boolean().optional(),
      quietHoursEnabled: z.boolean().optional(),
      quietStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
      quietEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    })
    .optional(),
});

featuresRouter.post('/push/subscribe', optionalStudent, async (req: AuthedRequest, res) => {
  const parsed = pushSubscribeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid push subscription payload.' });

  const sub = await extensionsStore.upsertPushSubscription({
    userId: req.student?.id || null,
    deviceId: parsed.data.deviceId,
    channel: parsed.data.channel,
    webSubscription: parsed.data.webSubscription,
    expoPushToken: parsed.data.expoPushToken,
    section: (parsed.data.section ?? req.student?.section ?? null) as SectionId | null,
    prefs: parsed.data.prefs || {},
  });

  return res.json({
    ok: true,
    prefs: sub.prefs,
    section: sub.section,
  });
});

featuresRouter.delete('/push/subscribe/:deviceId', optionalStudent, async (req: AuthedRequest, res) => {
  const deviceId = String(req.params.deviceId || '').trim();
  if (deviceId) {
    const existing = await extensionsStore.getPushSubscription(deviceId);
    if (existing?.userId && (!req.student || existing.userId !== req.student.id)) {
      return res.status(403).json({ error: 'Not allowed to remove another student push subscription.' });
    }
    await extensionsStore.deletePushSubscription(deviceId);
  }
  return res.json({ ok: true });
});

// =========================================================================
// 3. ANONYMOUS VIEW TRACKING (Zero personal data)
// =========================================================================
const viewSchema = z
  .object({
    itemType: z.enum(['assignment', 'news', 'schedule']).optional(),
    itemId: z.string().min(1).max(80).optional(),
    section: z.string().max(24).optional(),
    targetId: z.string().min(1).max(80).optional(),
    titleAr: z.string().max(160).optional().default(''),
    titleEn: z.string().max(160).optional().default(''),
  })
  .refine((d) => Boolean(d.itemType || d.section), {
    message: 'Either itemType or section is required.',
  });

featuresRouter.post('/stats/view', async (req, res) => {
  const parsed = viewSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid view event.' });

  const rawSection = (parsed.data.section || '').toLowerCase();
  const itemType: 'assignment' | 'news' | 'schedule' =
    parsed.data.itemType ||
    (rawSection === 'assignments' || rawSection === 'assignment'
      ? 'assignment'
      : rawSection === 'schedule'
        ? 'schedule'
        : 'news');

  const itemId = parsed.data.itemId || parsed.data.targetId || `section:${itemType}`;
  let titleAr = parsed.data.titleAr || '';
  let titleEn = parsed.data.titleEn || '';

  if (itemType === 'news' && !itemId.startsWith('section:') && (!titleAr || !titleEn)) {
    const art = await dbStore.getNewsById(itemId).catch(() => null);
    if (art) {
      titleAr = titleAr || art.title.ar || '';
      titleEn = titleEn || art.title.en || '';
    }
  }

  const today = getTodayInTimezone(config.appTimezone);
  await extensionsStore.recordAnonymousView({
    date: today,
    itemType,
    itemId,
    section: parsed.data.section || '',
    titleAr,
    titleEn,
  });
  return res.json({ ok: true });
});

// =========================================================================
// 4. ADMIN ANONYMOUS STATISTICS (Require 'statistics' permission)
// =========================================================================
featuresRouter.get(
  '/admin/statistics',
  requireAdmin,
  requirePermission('statistics'),
  async (req, res) => {
    const today = getTodayInTimezone(config.appTimezone);
    const defaultFromDt = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const defaultFrom = defaultFromDt.toISOString().slice(0, 10);
    const dateFrom =
      req.query.dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.dateFrom))
        ? String(req.query.dateFrom)
        : defaultFrom;
    const dateTo =
      req.query.dateTo && /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.dateTo))
        ? String(req.query.dateTo)
        : today;

    const stats = await extensionsStore.getAnonymousAnalytics(dateFrom, dateTo);
    return res.json(stats);
  }
);

// =========================================================================
// 5. ADMIN SCHEDULED & DRAFT CONTENT (Require 'scheduled' permission)
// =========================================================================
featuresRouter.get(
  '/admin/scheduled',
  requireAdmin,
  requirePermission('scheduled'),
  async (_req, res) => {
    const data = await dbStore.listScheduledAndDraftContent();
    return res.json(data);
  }
);

featuresRouter.post(
  '/admin/scheduled/:kind/:id/publish-now',
  requireAdmin,
  requirePermission('scheduled'),
  async (req: AuthedRequest, res) => {
    const kind = String(req.params.kind || '');
    const id = String(req.params.id || '');
    let updated: unknown = null;

    if (kind === 'assignment') {
      const a = await dbStore.updateAssignmentById(id, { status: 'published', scheduledFor: null });
      if (a) {
        getIO()?.to(`section:${a.section}`).emit('assignment:updated', a);
        updated = a;
      }
    } else if (kind === 'news') {
      const n = await dbStore.updateNews(id, {
        status: 'published',
        scheduledFor: null,
        publishedAt: new Date().toISOString(),
      });
      if (n) {
        getIO()?.to('everyone').emit('news:created', n);
        updated = n;
      }
    } else if (kind === 'exam') {
      const e = await dbStore.updateExam(id, { status: 'published', scheduledFor: null });
      if (e) {
        getIO()?.to('everyone').emit('exam:updated', e);
        updated = e;
      }
    } else if (kind === 'notification') {
      const nf = await dbStore.updateNotification(id, { status: 'published', scheduledFor: null, active: true });
      if (nf) {
        getIO()?.to('everyone').emit('notification:updated', nf);
        updated = nf;
      }
    } else {
      return res.status(400).json({ error: 'Invalid scheduled item kind.' });
    }

    if (!updated) return res.status(404).json({ error: 'Scheduled item not found.' });

    await dbStore.appendActivityLog({
      adminId: req.admin!.id,
      adminName: req.admin!.displayName,
      action: 'published_scheduled',
      itemType: kind,
      description: {
        ar: `نشر عنصر مجدول/مسودة الآن (${kind})`,
        en: `Published draft/scheduled item now (${kind})`,
      },
    });
    return res.json({ ok: true, item: updated });
  }
);

featuresRouter.delete(
  '/admin/scheduled/:kind/:id',
  requireAdmin,
  requirePermission('scheduled'),
  async (req: AuthedRequest, res) => {
    const kind = String(req.params.kind || '');
    const id = String(req.params.id || '');
    let deleted = false;
    if (kind === 'assignment') deleted = Boolean(await dbStore.deleteAssignment(id));
    else if (kind === 'news') deleted = Boolean(await dbStore.deleteNews(id));
    else if (kind === 'exam') deleted = Boolean(await dbStore.deleteExam(id));
    else if (kind === 'notification') deleted = await dbStore.deleteNotification(id);
    else return res.status(400).json({ error: 'Invalid kind.' });

    if (!deleted) return res.status(404).json({ error: 'Item not found.' });
    await dbStore.appendActivityLog({
      adminId: req.admin!.id,
      adminName: req.admin!.displayName,
      action: 'deleted',
      itemType: kind,
      description: {
        ar: `إلغاء وحذف مسودة/عنصر مجدول (${kind})`,
        en: `Cancelled and deleted draft/scheduled item (${kind})`,
      },
    });
    return res.json({ ok: true });
  }
);

// =========================================================================
// 6. BACKUP & EXPORT / RESTORE (Strictly Owner Only)
// =========================================================================
featuresRouter.get('/admin/backups', requireAdmin, requireOwner, async (_req, res) => {
  const items = await extensionsStore.listBackupRecords();
  return res.json({
    items,
    backupEnabled: config.backupEnabled,
    retentionCount: config.backupRetentionCount,
  });
});

featuresRouter.get('/admin/backups/download', requireAdmin, requireOwner, async (req: AuthedRequest, res) => {
  try {
    const includeVoice = req.query.includeVoice === 'true';
    const { buffer, filename } = await buildBackupZipBuffer({ includeVoice });

    await dbStore.appendActivityLog({
      adminId: req.admin!.id,
      adminName: req.admin!.displayName,
      action: 'backup_created',
      itemType: 'backup',
      description: {
        ar: `تحميل نسخة احتياطية كاملة (${filename})${includeVoice ? ' مع الملفات الصوتية' : ''}`,
        en: `Downloaded full backup ZIP (${filename})${includeVoice ? ' including voice files' : ''}`,
      },
    });

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    return res.send(buffer);
  } catch (err) {
    console.error('Backup export error:', err);
    return res.status(500).json({ error: 'Failed to generate backup archive.' });
  }
});

featuresRouter.get('/admin/backups/files/:fileId', requireAdmin, requireOwner, async (req, res) => {
  const fileId = String(req.params.fileId || '').trim();
  const records = await extensionsStore.listBackupRecords();
  if (!records.some((r) => r.fileId === fileId)) {
    return res.status(404).json({ error: 'Backup file not found.' });
  }
  const file = await dbStore.getPrivateFile(fileId);
  if (!file) return res.status(404).json({ error: 'Backup file not found.' });
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(file.filename)}"`);
  return res.send(file.buffer);
});

featuresRouter.post('/admin/backups/restore', requireAdmin, requireOwner, async (req: AuthedRequest, res) => {
  try {
    const summary = await restoreFromBackupJson(req.body, req.admin!.displayName, req.admin!.id);
    return res.json({ ok: true, ...summary });
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid backup file.' });
  }
});
