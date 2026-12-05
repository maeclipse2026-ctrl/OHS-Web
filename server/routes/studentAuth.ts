import { Router } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { config } from '../config';
import { dbStore } from '../db/store';
import {
  clearHttpOnlyCookie,
  extractBearerToken,
  optionalStudent,
  revokeTokenString,
  setHttpOnlyCookie,
  signStudentToken,
  STUDENT_COOKIE_NAME,
  type AuthedRequest,
} from '../middleware/auth';
import { getIO } from '../socket';
import { normalizeArabic, sanitizeText } from '../utils/helpers';
import type { SectionId } from '../../shared/timetable.js';

export const studentAuthRouter = Router();

const registerSchema = z.object({
  primaryName: z.string().min(2).max(100),
  secondaryName: z.string().max(100).optional().default(''),
  primaryLang: z.enum(['ar', 'en']).optional().default('ar'),
  grade: z.string().min(1).max(40).optional().default('الثاني'),
  section: z.enum(['A', 'B', 'C']),
});

function detectHasArabic(str: string): boolean {
  return /[\u0600-\u06FF]/.test(str);
}

studentAuthRouter.get('/auth/me', optionalStudent, (req: AuthedRequest, res) => {
  if (!req.student) return res.json({ student: null });
  return res.json({
    student: {
      id: req.student.id,
      nameAr: req.student.nameAr,
      nameEn: req.student.nameEn,
      grade: req.student.grade,
      section: req.student.section,
    },
  });
});

studentAuthRouter.post('/auth/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please provide your full name and section.' });
  }

  const primary = sanitizeText(parsed.data.primaryName);
  const secondary = sanitizeText(parsed.data.secondaryName);
  const grade = sanitizeText(parsed.data.grade) || 'الثاني';
  const section = parsed.data.section as SectionId;

  if (primary.length < 2) {
    return res.status(400).json({ error: 'Name must be at least 2 characters.' });
  }

  let nameAr = '';
  let nameEn = '';
  if (detectHasArabic(primary) || parsed.data.primaryLang === 'ar') {
    nameAr = primary;
    nameEn = secondary;
  } else {
    nameEn = primary;
    nameAr = secondary;
  }

  const normPrimary = normalizeArabic(primary);
  const normSecondary = normalizeArabic(secondary);

  // Check if name already exists
  const existing =
    (await dbStore.findUserByNormalizedName(normPrimary)) ||
    (normSecondary ? await dbStore.findUserByNormalizedName(normSecondary) : null);

  const idleLimitMs = config.sessionIdleDays * 24 * 60 * 60 * 1000;

  if (existing) {
    const isIdleExpired = Date.now() - new Date(existing.lastActiveAt).getTime() > idleLimitMs;
    const isCurrentlyActive = Boolean(existing.activeSessionId) && !isIdleExpired;

    if (isCurrentlyActive) {
      return res.status(409).json({
        code: 'ALREADY_LOGGED_IN',
        userId: existing.id,
        section: existing.section,
        requestedName: primary,
        messageAr: 'هذا المستخدم مسجّل دخوله حالياً. لتسجيل الدخول أرسل طلباً للإدارة.',
        messageEn: 'This user is currently logged in. To log in, send a request to the admin.',
      });
    }

    // Existing user is NOT signed in anywhere -> allow direct sign-in without admin request
    const newSessionId = crypto.randomBytes(16).toString('hex');
    const updated = await dbStore.updateUser(existing.id, {
      activeSessionId: newSessionId,
      lastActiveAt: new Date().toISOString(),
      section,
      ...(nameAr && !existing.nameAr ? { nameAr, normalizedNameAr: normalizeArabic(nameAr) } : {}),
      ...(nameEn && !existing.nameEn ? { nameEn, normalizedNameEn: normalizeArabic(nameEn) } : {}),
    });

    const token = signStudentToken(existing.id, newSessionId);
    setHttpOnlyCookie(req, res, STUDENT_COOKIE_NAME, token, idleLimitMs);
    const isMobile = req.headers['x-client-platform'] === 'mobile';

    return res.json({
      ...(isMobile ? { token } : {}),
      student: {
        id: updated!.id,
        nameAr: updated!.nameAr,
        nameEn: updated!.nameEn,
        grade: updated!.grade,
        section: updated!.section,
      },
    });
  }

  // Brand new student registration
  const sessionId = crypto.randomBytes(16).toString('hex');
  const created = await dbStore.createUser({
    nameAr,
    nameEn,
    grade,
    section,
    activeSessionId: sessionId,
  });

  const token = signStudentToken(created.id, sessionId);
  setHttpOnlyCookie(req, res, STUDENT_COOKIE_NAME, token, idleLimitMs);
  const isMobile = req.headers['x-client-platform'] === 'mobile';

  return res.status(201).json({
    ...(isMobile ? { token } : {}),
    student: {
      id: created.id,
      nameAr: created.nameAr,
      nameEn: created.nameEn,
      grade: created.grade,
      section: created.section,
    },
  });
});

// Send login approval request to admin when user is already signed in on another device
const loginReqSchema = z.object({
  userId: z.string().min(1),
  requestedName: z.string().min(2).max(100),
  section: z.enum(['A', 'B', 'C']),
});

studentAuthRouter.post('/auth/login-request', async (req, res) => {
  const parsed = loginReqSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid login request data.' });
  }

  const cleanName = sanitizeText(parsed.data.requestedName);
  const normalizedName = normalizeArabic(cleanName);

  // Spam protection: max 3 requests per name per hour
  const recentCount = await dbStore.countRecentLoginRequests(normalizedName, 60 * 60 * 1000);
  if (recentCount >= 3) {
    return res.status(429).json({
      errorAr: 'تم إرسال الحد الأقصى من الطلبات لهذا الاسم خلال الساعة الماضية. يرجى الانتظار قليلاً.',
      errorEn: 'Maximum 3 login requests per hour reached for this name. Please wait before trying again.',
    });
  }

  const user = await dbStore.findUserById(parsed.data.userId);
  if (!user) {
    return res.status(404).json({ error: 'Account not found.' });
  }

  const requestRecord = await dbStore.createLoginRequest({
    userId: user.id,
    requestedName: cleanName,
    normalizedName,
    section: user.section,
  });

  getIO()?.to('admins').emit('login-request:created', requestRecord);

  return res.status(201).json({ request: requestRecord });
});

// Claim approved login request and set httpOnly cookie on the new device
const claimSchema = z.object({
  requestId: z.string().min(1),
  claimToken: z.string().min(10),
});

studentAuthRouter.post('/auth/claim-request', async (req, res) => {
  const parsed = claimSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid claim payload.' });
  }
  const requestRecord = await dbStore.findLoginRequestById(parsed.data.requestId);
  if (
    !requestRecord ||
    requestRecord.status !== 'approved' ||
    !requestRecord.claimToken ||
    requestRecord.claimToken !== parsed.data.claimToken
  ) {
    return res.status(403).json({ error: 'Approval token is invalid or already used.' });
  }

  const user = await dbStore.findUserById(requestRecord.userId);
  if (!user) return res.status(404).json({ error: 'Student account not found.' });

  // Consume one-time claim token
  await dbStore.updateLoginRequest(requestRecord.id, { claimToken: null });

  const sessionId = requestRecord.signOutOtherDevice
    ? crypto.randomBytes(16).toString('hex')
    : user.activeSessionId || crypto.randomBytes(16).toString('hex');

  await dbStore.updateUser(user.id, {
    activeSessionId: sessionId,
    lastActiveAt: new Date().toISOString(),
  });

  if (requestRecord.signOutOtherDevice) {
    getIO()?.to(`user:${user.id}`).emit('session:revoked', { userId: user.id });
  }

  const idleLimitMs = config.sessionIdleDays * 24 * 60 * 60 * 1000;
  const token = signStudentToken(user.id, sessionId);
  setHttpOnlyCookie(req, res, STUDENT_COOKIE_NAME, token, idleLimitMs);
  const isMobile = req.headers['x-client-platform'] === 'mobile';

  return res.json({
    ...(isMobile ? { token } : {}),
    student: {
      id: user.id,
      nameAr: user.nameAr,
      nameEn: user.nameEn,
      grade: user.grade,
      section: user.section,
    },
  });
});

studentAuthRouter.post('/auth/logout', optionalStudent, async (req: AuthedRequest, res) => {
  const rawToken = extractBearerToken(req) || req.cookies?.[STUDENT_COOKIE_NAME];
  await revokeTokenString(rawToken);
  if (req.student) {
    await dbStore.updateUser(req.student.id, { activeSessionId: null });
  }
  clearHttpOnlyCookie(req, res, STUDENT_COOKIE_NAME);
  return res.json({ ok: true });
});
