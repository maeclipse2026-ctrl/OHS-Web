import { Router } from 'express';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import { config } from '../config';
import { dbStore } from '../db/store';
import { extensionsStore } from '../db/extensionsStore';
import { optionalStudent, type AuthedRequest } from '../middleware/auth';
import { getTodayInTimezone, getWeekdayKeyForDate, sanitizeText } from '../utils/helpers';
import { getDayLessons, SECTIONS, TIMETABLE, SUBJECTS, type SectionId } from '../../shared/timetable.js';

export const publicRouter = Router();

// Public bootstrap data for initial app load (settings, categories, latest 3 news, config flags)
publicRouter.get('/public/bootstrap', optionalStudent, async (req: AuthedRequest, res) => {
  try {
    const [settings, categories, latestNews, notifications, recentAssign, allExams, unreadRepliesCount] =
      await Promise.all([
        dbStore.getSettings(),
        dbStore.listNewsCategories(),
        dbStore.listNews({ limit: 3 }),
        dbStore.listActiveNotificationsForViewer(req.student || null),
        dbStore.searchAssignments({ limit: 1 }),
        dbStore.listExams(),
        req.student ? extensionsStore.countUnreadForStudent(req.student.id) : Promise.resolve(0),
      ]);

    const latestNewsAt = latestNews[0]?.publishedAt || latestNews[0]?.createdAt || null;
    const latestAssignmentAt = recentAssign.items[0]?.createdAt || null;
    const latestExamAt =
      allExams.reduce<string | null>((max, e) => (!max || e.createdAt > max ? e.createdAt : max), null);

    // If student has unread replies, inject a clean private top-bar reply alert dynamically
    const finalNotifications = [...notifications];
    if (req.student && unreadRepliesCount > 0) {
      finalNotifications.unshift({
        id: 'private-comment-reply-alert',
        message: {
          ar: `لديك رد جديد (${unreadRepliesCount}) من الإدارة على رسائلك الخاصة — افتح "رسائلي" من القائمة العلوية.`,
          en: `You have a new reply (${unreadRepliesCount}) from school admins — open "My messages" in the header menu.`,
        },
        severity: 'success',
        targetType: 'user',
        targetSection: null,
        targetUserId: req.student.id,
        targetUserLabel: '',
        startAt: null,
        endAt: null,
        active: true,
        createdAt: new Date().toISOString(),
      });
    }

    res.json({
      settings,
      categories,
      latestNews,
      notifications: finalNotifications,
      unreadRepliesCount,
      latestTimestamps: {
        assignments: latestAssignmentAt,
        news: latestNewsAt,
        schedule: latestExamAt,
      },
      student: req.student
        ? {
            id: req.student.id,
            nameAr: req.student.nameAr,
            nameEn: req.student.nameEn,
            grade: req.student.grade,
            section: req.student.section,
            mutedUntil: req.student.mutedUntil || null,
            lastSeenSections: req.student.lastSeenSections || {},
          }
        : null,
      meta: {
        today: getTodayInTimezone(config.appTimezone),
        timezone: config.appTimezone,
        geminiEnabled: config.geminiEnabled,
        maxUploadMb: config.maxUploadMb,
        voiceMaxSeconds: config.voiceMaxSeconds,
        webPushEnabled: config.webPushEnabled,
      },
    });
  } catch (err) {
    console.error('Bootstrap error:', err);
    res.status(500).json({ error: 'Failed to load portal data' });
  }
});

// Daily assignments for section + date
publicRouter.get('/assignments/daily', optionalStudent, async (req: AuthedRequest, res) => {
  try {
    const section = String(req.query.section || 'A').toUpperCase() as SectionId;
    if (!SECTIONS.includes(section)) {
      return res.status(400).json({ error: 'Invalid section' });
    }
    const dateParam = String(req.query.date || getTodayInTimezone(config.appTimezone));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      return res.status(400).json({ error: 'Invalid date format (expected YYYY-MM-DD)' });
    }

    const weekday = getWeekdayKeyForDate(dateParam);
    const lessons = getDayLessons(section, weekday);
    if (!lessons) {
      return res.json({
        date: dateParam,
        weekday,
        section,
        isWeekend: true,
        lessons: [],
        completedIds: [],
      });
    }

    const [assignments, teachers] = await Promise.all([
      dbStore.getDailyAssignments(section, dateParam),
      dbStore.listTeachers(),
    ]);
    const assignIds = assignments.map((a) => a.id);
    const completedIds =
      req.student && assignIds.length > 0
        ? await extensionsStore.listStudentCompletedIds(req.student.id, assignIds)
        : [];
    const assignByPeriod = new Map(assignments.map((a) => [a.period, a]));
    const teacherByPeriod = new Map(
      teachers.filter((t) => t.section === section && t.day === weekday).map((t) => [t.period, t.teacherName])
    );

    const enriched = lessons.map((l) => ({
      period: l.period,
      subjectId: l.subjectId,
      subject: l.subject,
      teacherName: teacherByPeriod.get(l.period) || { ar: '', en: '' },
      assignment: assignByPeriod.get(l.period) || null,
    }));

    return res.json({
      date: dateParam,
      weekday,
      section,
      isWeekend: false,
      lessons: enriched,
      completedIds,
    });
  } catch (err) {
    console.error('Daily assignments error:', err);
    return res.status(500).json({ error: 'Failed to load daily assignments' });
  }
});

// Searchable Assignment Archive with Arabic-tolerant normalization
publicRouter.get('/assignments/archive', async (req, res) => {
  try {
    const section = req.query.section ? String(req.query.section).toUpperCase() : undefined;
    const subjectId = req.query.subjectId ? String(req.query.subjectId).toUpperCase() : undefined;
    const dateFrom = req.query.dateFrom ? String(req.query.dateFrom) : undefined;
    const dateTo = req.query.dateTo ? String(req.query.dateTo) : undefined;
    const q = req.query.q ? String(req.query.q) : undefined;
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 12;

    const result = await dbStore.searchAssignments({ section, subjectId, dateFrom, dateTo, q, page, limit });
    return res.json(result);
  } catch (err) {
    console.error('Archive search error:', err);
    return res.status(500).json({ error: 'Failed to search archive' });
  }
});

// News & Categories
publicRouter.get('/news/categories', async (_req, res) => {
  try {
    const categories = await dbStore.listNewsCategories();
    res.json({ categories });
  } catch {
    res.status(500).json({ error: 'Failed to load news categories' });
  }
});

publicRouter.get('/news/:id', async (req, res) => {
  try {
    const item = await dbStore.getNewsById(String(req.params.id || ''));
    if (!item || (item.status || 'published') !== 'published') {
      return res.status(404).json({ error: 'News article not found' });
    }
    const categories = await dbStore.listNewsCategories();
    return res.json({ item, categories });
  } catch {
    return res.status(500).json({ error: 'Failed to load news article' });
  }
});

publicRouter.get('/news', async (req, res) => {
  try {
    const categoryId = req.query.categoryId ? String(req.query.categoryId) : undefined;
    const q = req.query.q ? String(req.query.q) : undefined;
    const limit = Number(req.query.limit) || 100;
    const [items, categories] = await Promise.all([
      dbStore.listNews({ categoryId, q, limit }),
      dbStore.listNewsCategories(),
    ]);
    res.json({ items, categories });
  } catch {
    res.status(500).json({ error: 'Failed to load news' });
  }
});

// Weekly Schedule + Teachers
publicRouter.get('/schedule', async (_req, res) => {
  try {
    const teachers = await dbStore.listTeachers();
    res.json({
      timetable: TIMETABLE,
      subjects: SUBJECTS,
      teachers,
      today: getTodayInTimezone(config.appTimezone),
      todayWeekday: getWeekdayKeyForDate(getTodayInTimezone(config.appTimezone)),
    });
  } catch {
    res.status(500).json({ error: 'Failed to load schedule' });
  }
});

// Exam Schedule
publicRouter.get('/exams', async (req, res) => {
  try {
    const section = req.query.section ? String(req.query.section).toUpperCase() : undefined;
    const subjectId = req.query.subjectId ? String(req.query.subjectId).toUpperCase() : undefined;
    const items = await dbStore.listExams({ section, subjectId });
    res.json({
      items,
      today: getTodayInTimezone(config.appTimezone),
    });
  } catch {
    res.status(500).json({ error: 'Failed to load exams' });
  }
});

// Active notifications for viewer
publicRouter.get('/notifications/active', optionalStudent, async (req: AuthedRequest, res) => {
  try {
    const items = await dbStore.listActiveNotificationsForViewer(req.student || null);
    res.json({ items });
  } catch {
    res.status(500).json({ error: 'Failed to load notifications' });
  }
});

// Dismiss notification for registered student (guests store dismissal locally)
publicRouter.post('/notifications/:id/dismiss', optionalStudent, async (req: AuthedRequest, res) => {
  try {
    const id = String(req.params.id || '');
    if (!id) return res.status(400).json({ error: 'Invalid notification ID' });
    if (req.student) {
      await dbStore.dismissNotificationForUser(id, req.student.id);
    }
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ error: 'Failed to dismiss notification' });
  }
});

// Uploaded file serving (GridFS or memory fallback)
publicRouter.get('/files/:id', async (req, res) => {
  try {
    const file = await dbStore.getFile(String(req.params.id || ''));
    if (!file) return res.status(404).json({ error: 'File not found' });
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(file.filename)}"`);
    return res.send(file.buffer);
  } catch {
    return res.status(500).json({ error: 'Failed to load file' });
  }
});

// Optional Gemini name transliteration / translation helper (server-side only)
const transliterateSchema = z.object({
  text: z.string().min(1).max(120),
  targetLang: z.enum(['ar', 'en']),
});

publicRouter.post('/ai/transliterate', async (req, res) => {
  if (!config.geminiEnabled) {
    return res.status(404).json({ error: 'Name helper is not enabled' });
  }
  const parsed = transliterateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid input' });
  }
  try {
    const ai = new GoogleGenAI({
      apiKey: config.geminiApiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const cleanName = sanitizeText(parsed.data.text);
    const targetName = parsed.data.targetLang === 'ar' ? 'Arabic' : 'English';
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Transliterate or translate this person's full name into ${targetName}. Return ONLY the resulting name with no quotes, explanation, or extra punctuation.\nName: ${cleanName}`,
    });
    const result = sanitizeText(response.text || '').replace(/^["'«»]+|["'«»]+$/g, '');
    return res.json({ result });
  } catch (err) {
    console.error('Gemini transliteration error:', err);
    return res.status(502).json({ error: 'Could not transliterate name right now' });
  }
});
