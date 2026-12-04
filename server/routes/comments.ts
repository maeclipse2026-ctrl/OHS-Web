import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { config } from '../config';
import { dbStore } from '../db/store';
import {
  extensionsStore,
  type CommentMessageRecord,
  type CommentTargetMeta,
  type CommentThreadRecord,
} from '../db/extensionsStore';
import {
  optionalAdmin,
  optionalStudent,
  requireAdmin,
  requirePermission,
  requireStudent,
  type AuthedRequest,
} from '../middleware/auth';
import { getIO, getOnlineAdmins } from '../socket';
import { sanitizeText } from '../utils/helpers';
import { checkMessageModeration } from '../utils/moderation';
import { validateAndTranscodeVoice } from '../utils/audioProcessor';
import { dispatchPushNotification } from '../services/pushService';
import { SUBJECTS } from '../../shared/timetable.js';

export const commentsRouter = Router();

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: Math.min(config.maxUploadMb, 15) * 1024 * 1024 },
});

// Strip any internal admin IDs/usernames when serializing messages for students
function toStudentMessageDto(m: CommentMessageRecord) {
  const safeAudioId = !m.deleted && m.kind === 'voice' && m.audioFileId ? m.audioFileId : '';
  return {
    id: m.id,
    threadId: m.threadId,
    authorRole: m.authorRole,
    senderRole: m.authorRole,
    // Only display name for admin replies — NEVER username, email, or adminId
    adminDisplayName: m.authorRole === 'admin' ? m.adminDisplayName : null,
    senderDisplayName:
      m.authorRole === 'admin'
        ? m.adminDisplayName || { ar: 'الإدارة', en: 'Administration' }
        : { ar: 'أنت', en: 'You' },
    kind: m.kind,
    text: m.deleted ? '' : m.text,
    audioFileId: safeAudioId,
    audioMime: m.audioMimeType || 'audio/mp4',
    audioUrl: safeAudioId ? `/api/v1/audio/${safeAudioId}` : '',
    audioDurationSec: m.audioDurationSec,
    flagged: false,
    flagReason: '',
    deleted: m.deleted,
    readByStudentAt: m.readByStudentAt,
    createdAt: m.createdAt,
  };
}

function toStudentThreadDto(t: CommentThreadRecord) {
  return {
    id: t.id,
    targetType: t.targetType,
    targetId: t.targetId,
    targetMeta: t.targetMeta,
    targetLabel: {
      ar: t.targetMeta?.titleAr || t.targetMeta?.titleEn || t.targetId,
      en: t.targetMeta?.titleEn || t.targetMeta?.titleAr || t.targetId,
    },
    studentId: t.studentId,
    studentNameAr: t.studentSnapshot?.nameAr || '',
    studentNameEn: t.studentSnapshot?.nameEn || '',
    studentGrade: t.studentSnapshot?.grade || '',
    studentSection: t.studentSnapshot?.section || 'A',
    status: t.status,
    claimedByAdminId: null,
    claimedByAdminName: null,
    claimedUntil: null,
    unreadByAdmin: false,
    unreadByStudent: t.unreadByStudent,
    hasFlagged: false,
    lastMessageAt: t.lastMessageAt,
    lastMessagePreview: t.lastMessagePreview,
    createdAt: t.createdAt,
  };
}

function toAdminThreadDto(t: CommentThreadRecord) {
  return {
    id: t.id,
    targetType: t.targetType,
    targetId: t.targetId,
    targetMeta: t.targetMeta,
    targetLabel: {
      ar: t.targetMeta?.titleAr || t.targetMeta?.titleEn || t.targetId,
      en: t.targetMeta?.titleEn || t.targetMeta?.titleAr || t.targetId,
    },
    studentId: t.studentId,
    studentNameAr: t.studentSnapshot?.nameAr || '',
    studentNameEn: t.studentSnapshot?.nameEn || '',
    studentGrade: t.studentSnapshot?.grade || '',
    studentSection: t.studentSnapshot?.section || 'A',
    status: t.status,
    claimedByAdminId: t.claimedByAdminId,
    claimedByAdminName: t.claimedByName,
    claimedUntil: t.claimExpiresAt,
    unreadByAdmin: t.unreadByAdmin,
    unreadByStudent: t.unreadByStudent,
    hasFlagged: t.flagged,
    lastMessageAt: t.lastMessageAt,
    lastMessagePreview: t.lastMessagePreview,
    createdAt: t.createdAt,
  };
}

function toAdminMessageDto(m: CommentMessageRecord) {
  const safeAudioId = !m.deleted && m.kind === 'voice' && m.audioFileId ? m.audioFileId : '';
  return {
    ...m,
    senderRole: m.authorRole,
    senderDisplayName:
      m.authorRole === 'admin'
        ? m.adminDisplayName || { ar: 'الإدارة', en: 'Administration' }
        : { ar: 'الطالب', en: 'Student' },
    audioFileId: safeAudioId,
    audioMime: m.audioMimeType || 'audio/mp4',
    audioUrl: safeAudioId ? `/api/v1/audio/${safeAudioId}` : '',
  };
}

async function resolveTargetMeta(
  targetType: 'assignment' | 'news',
  targetId: string
): Promise<CommentTargetMeta | null> {
  if (targetType === 'news') {
    const article = await dbStore.getNewsById(targetId);
    if (!article || (article.status || 'published') !== 'published') return null;
    return {
      titleAr: article.title.ar || article.title.en,
      titleEn: article.title.en || article.title.ar,
    };
  }
  // Assignment targetId may be either assignment ID or composite "YYYY-MM-DD:A:MATH:1"
  const byId = await dbStore.getAssignmentById(targetId);
  if (byId && (byId.status || 'published') === 'published') {
    const subj = SUBJECTS[byId.subjectId as keyof typeof SUBJECTS];
    return {
      date: byId.date,
      section: byId.section,
      subjectId: byId.subjectId,
      period: byId.period,
      titleAr: subj?.ar || byId.subjectId,
      titleEn: subj?.en || byId.subjectId,
    };
  }
  const composite = targetId.match(/^(\d{4}-\d{2}-\d{2}):([ABC]):([A-Z]+)(?::(\d))?$/);
  if (composite) {
    const [, date, section, subjectId, periodStr] = composite;
    const subj = SUBJECTS[subjectId as keyof typeof SUBJECTS];
    if (!subj) return null;
    return {
      date,
      section,
      subjectId,
      period: Number(periodStr || 0),
      titleAr: subj.ar,
      titleEn: subj.en,
    };
  }
  return null;
}

function checkStudentMuted(req: AuthedRequest) {
  const mutedUntil = req.student?.mutedUntil;
  if (!mutedUntil) return null;
  const exp = new Date(mutedUntil).getTime();
  if (exp > Date.now()) {
    return {
      until: mutedUntil,
      reasonAr: req.student?.muteReason?.ar || 'تم إيقاف التعليقات لحسابك مؤقتاً من قبل الإدارة.',
      reasonEn: req.student?.muteReason?.en || 'Commenting is temporarily muted for your account by school admins.',
    };
  }
  return null;
}

// Prevent any browser/CDN caching on ALL comment & audio routes
commentsRouter.use(['/comments', '/audio', '/admin/comments'], (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  next();
});

// =========================================================================
// 1. STUDENT PRIVATE COMMENT ENDPOINTS (Strictly own conversations only)
// =========================================================================

commentsRouter.get('/comments/mine', requireStudent, async (req: AuthedRequest, res) => {
  const student = req.student!;
  const [threads, unreadCount] = await Promise.all([
    extensionsStore.listThreadsForStudent(student.id),
    extensionsStore.countUnreadForStudent(student.id),
  ]);
  const muted = checkStudentMuted(req);
  const mapped = threads.map(toStudentThreadDto);
  return res.json({
    items: mapped,
    threads: mapped,
    unreadCount,
    muted,
    voiceMaxSeconds: config.voiceMaxSeconds,
  });
});

commentsRouter.get(
  '/comments/target/:targetType/:targetId',
  requireStudent,
  async (req: AuthedRequest, res) => {
    const targetType = req.params.targetType === 'news' ? 'news' : req.params.targetType === 'assignment' ? 'assignment' : null;
    const targetId = String(req.params.targetId || '').trim();
    if (!targetType || !targetId) {
      return res.status(400).json({ error: 'Invalid comment target.' });
    }

    const student = req.student!;
    const thread = await extensionsStore.findStudentThreadForTarget(student.id, targetType, targetId);
    const muted = checkStudentMuted(req);
    if (!thread) {
      return res.json({
        thread: null,
        messages: [],
        muted,
        voiceMaxSeconds: config.voiceMaxSeconds,
      });
    }

    // Ownership guarantee
    if (thread.studentId !== student.id) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    await extensionsStore.markThreadReadByStudent(thread.id, student.id);
    const messages = await extensionsStore.listMessagesForThread(thread.id);
    return res.json({
      thread: toStudentThreadDto({ ...thread, unreadByStudent: false }),
      messages: messages.map(toStudentMessageDto),
      muted,
      voiceMaxSeconds: config.voiceMaxSeconds,
    });
  }
);

commentsRouter.get('/comments/threads/:threadId', requireStudent, async (req: AuthedRequest, res) => {
  const student = req.student!;
  const thread = await extensionsStore.getThreadById(String(req.params.threadId || ''));
  if (!thread) return res.status(404).json({ error: 'Conversation not found.' });
  if (thread.studentId !== student.id) {
    return res.status(403).json({ error: 'Access denied.' });
  }
  await extensionsStore.markThreadReadByStudent(thread.id, student.id);
  const messages = await extensionsStore.listMessagesForThread(thread.id);
  return res.json({
    thread: toStudentThreadDto({ ...thread, unreadByStudent: false }),
    messages: messages.map(toStudentMessageDto),
    muted: checkStudentMuted(req),
  });
});

const textCommentSchema = z.object({
  text: z.string().trim().min(1, 'Message cannot be empty').max(1000, 'Maximum 1000 characters allowed'),
});

commentsRouter.post(
  '/comments/target/:targetType/:targetId/text',
  requireStudent,
  async (req: AuthedRequest, res) => {
    const targetType = req.params.targetType === 'news' ? 'news' : req.params.targetType === 'assignment' ? 'assignment' : null;
    const targetId = String(req.params.targetId || '').trim();
    if (!targetType || !targetId) {
      return res.status(400).json({ error: 'Invalid comment target.' });
    }

    const muted = checkStudentMuted(req);
    if (muted) {
      return res.status(403).json({
        code: 'STUDENT_MUTED',
        error: muted.reasonEn,
        errorAr: muted.reasonAr,
        mutedUntil: muted.until,
      });
    }

    const parsed = textCommentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please write a message (max 1000 characters).' });
    }

    const student = req.student!;
    const recentCount = await extensionsStore.countStudentMessagesInLastHour(student.id);
    if (recentCount >= config.commentRateLimitPerHour) {
      return res.status(429).json({
        error: `Rate limit reached (${config.commentRateLimitPerHour} messages per hour). Please wait.`,
        errorAr: `وصلت إلى الحد الأقصى (${config.commentRateLimitPerHour} رسائل في الساعة). يرجى الانتظار قليلاً.`,
      });
    }

    const targetMeta = await resolveTargetMeta(targetType, targetId);
    if (!targetMeta) {
      return res.status(404).json({ error: 'Target item not found.' });
    }

    const cleanText = sanitizeText(parsed.data.text).slice(0, 1000);
    if (!cleanText) {
      return res.status(400).json({ error: 'Message cannot be empty.' });
    }

    const moderation = checkMessageModeration(cleanText);
    const thread = await extensionsStore.getOrCreateThread({
      targetType,
      targetId,
      targetMeta,
      studentId: student.id,
      studentSnapshot: {
        nameAr: student.nameAr,
        nameEn: student.nameEn,
        grade: student.grade,
        section: student.section,
      },
    });

    const { message, thread: updatedThread } = await extensionsStore.addCommentMessage({
      threadId: thread.id,
      authorRole: 'student',
      authorId: student.id,
      kind: 'text',
      text: cleanText,
      flagged: moderation.flagged,
      flagReason: moderation.reason,
    });

    // Notify ONLY authorized online admins in admins:comments room — NEVER other students!
    getIO()?.to('admins:comments').emit('comment:new', {
      thread: updatedThread || thread,
      message: toAdminMessageDto(message),
    });

    return res.status(201).json({
      thread: toStudentThreadDto(updatedThread || thread),
      message: toStudentMessageDto(message),
    });
  }
);

commentsRouter.post(
  '/comments/target/:targetType/:targetId/voice',
  requireStudent,
  audioUpload.single('audio'),
  async (req: AuthedRequest, res) => {
    const targetType = req.params.targetType === 'news' ? 'news' : req.params.targetType === 'assignment' ? 'assignment' : null;
    const targetId = String(req.params.targetId || '').trim();
    if (!targetType || !targetId) {
      return res.status(400).json({ error: 'Invalid comment target.' });
    }

    const muted = checkStudentMuted(req);
    if (muted) {
      return res.status(403).json({
        code: 'STUDENT_MUTED',
        error: muted.reasonEn,
        errorAr: muted.reasonAr,
        mutedUntil: muted.until,
      });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'Voice recording file is required.' });
    }

    const student = req.student!;
    const recentCount = await extensionsStore.countStudentMessagesInLastHour(student.id);
    if (recentCount >= config.commentRateLimitPerHour) {
      return res.status(429).json({
        error: `Rate limit reached (${config.commentRateLimitPerHour} messages per hour). Please wait.`,
        errorAr: `وصلت إلى الحد الأقصى (${config.commentRateLimitPerHour} رسائل في الساعة). يرجى الانتظار قليلاً.`,
      });
    }

    const targetMeta = await resolveTargetMeta(targetType, targetId);
    if (!targetMeta) {
      return res.status(404).json({ error: 'Target item not found.' });
    }

    try {
      const processed = await validateAndTranscodeVoice({
        buffer: req.file.buffer,
        mimeType: req.file.mimetype,
        reportedDurationSec: Number(req.body?.durationSec) || 1,
      });

      const audioFileId = await dbStore.savePrivateFile(
        processed.buffer,
        processed.filename,
        processed.contentType
      );

      const thread = await extensionsStore.getOrCreateThread({
        targetType,
        targetId,
        targetMeta,
        studentId: student.id,
        studentSnapshot: {
          nameAr: student.nameAr,
          nameEn: student.nameEn,
          grade: student.grade,
          section: student.section,
        },
      });

      const { message, thread: updatedThread } = await extensionsStore.addCommentMessage({
        threadId: thread.id,
        authorRole: 'student',
        authorId: student.id,
        kind: 'voice',
        audioFileId,
        audioDurationSec: processed.durationSec,
        audioMimeType: processed.contentType,
      });

      getIO()?.to('admins:comments').emit('comment:new', {
        thread: updatedThread || thread,
        message: toAdminMessageDto(message),
      });

      return res.status(201).json({
        thread: toStudentThreadDto(updatedThread || thread),
        message: toStudentMessageDto(message),
      });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid audio recording.',
      });
    }
  }
);

commentsRouter.post('/comments/threads/:threadId/read', requireStudent, async (req: AuthedRequest, res) => {
  const student = req.student!;
  const thread = await extensionsStore.getThreadById(String(req.params.threadId || ''));
  if (!thread) return res.status(404).json({ error: 'Conversation not found.' });
  if (thread.studentId !== student.id) return res.status(403).json({ error: 'Access denied.' });
  await extensionsStore.markThreadReadByStudent(thread.id, student.id);
  return res.json({ ok: true });
});

// =========================================================================
// 2. AUTHENTICATED PRIVATE AUDIO STREAMING (ZERO PUBLIC ACCESS)
// =========================================================================
commentsRouter.get(
  '/audio/:fileId',
  optionalStudent,
  optionalAdmin,
  async (req: AuthedRequest, res) => {
    const fileId = String(req.params.fileId || '').trim();
    if (!fileId) return res.status(400).json({ error: 'Invalid audio ID.' });

    if (!req.student && !req.admin) {
      return res.status(401).json({ error: 'Authentication required to play voice messages.' });
    }

    const msg = await extensionsStore.findMessageByAudioFileId(fileId);
    if (!msg || msg.deleted) {
      return res.status(404).json({ error: 'Voice message not found.' });
    }

    const thread = await extensionsStore.getThreadById(msg.threadId);
    if (!thread) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }

    const isAuthorizedAdmin = Boolean(
      req.admin && (req.admin.role === 'owner' || req.admin.permissions.comments)
    );
    const isOwnerStudent = Boolean(req.student && thread.studentId === req.student.id);

    if (!isAuthorizedAdmin && !isOwnerStudent) {
      return res.status(403).json({ error: 'You are not permitted to access this voice message.' });
    }

    const file = await dbStore.getPrivateFile(fileId);
    if (!file) {
      return res.status(404).json({ error: 'Voice file has expired or was removed.' });
    }

    const total = file.buffer.length;
    const range = req.headers.range;
    res.setHeader('Content-Type', file.contentType || 'audio/mp4');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (range) {
      const match = range.match(/bytes=(\d+)-(\d*)/);
      if (match) {
        const start = parseInt(match[1], 10);
        const end = match[2] ? Math.min(total - 1, parseInt(match[2], 10)) : total - 1;
        if (start >= total || start > end) {
          res.status(416).setHeader('Content-Range', `bytes */${total}`);
          return res.end();
        }
        const chunk = file.buffer.subarray(start, end + 1);
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', String(chunk.length));
        return res.send(chunk);
      }
    }

    res.setHeader('Content-Length', String(total));
    return res.send(file.buffer);
  }
);

// =========================================================================
// 3. ADMIN COMMENTS INBOX (Strictly requireAdmin + comments permission)
// =========================================================================
commentsRouter.get('/admin/online-admins', requireAdmin, (_req, res) => {
  const list = getOnlineAdmins();
  return res.json({ items: list, onlineAdmins: list });
});

commentsRouter.get(
  '/admin/comments',
  requireAdmin,
  requirePermission('comments'),
  async (req, res) => {
    const status = (req.query.status as 'open' | 'closed' | 'all') || 'all';
    const targetType = (req.query.targetType as 'assignment' | 'news' | 'all') || 'all';
    const section = req.query.section ? String(req.query.section).toUpperCase() : undefined;
    const date = req.query.date ? String(req.query.date) : undefined;
    const unreadOnly = req.query.unreadOnly === 'true' || req.query.unread === 'true';
    const flaggedOnly = req.query.flaggedOnly === 'true' || req.query.flagged === 'true';
    const q = req.query.q ? String(req.query.q) : undefined;

    const [threads, unreadCount] = await Promise.all([
      extensionsStore.listThreadsForAdmin({
        status,
        targetType,
        section,
        date,
        unreadOnly,
        flaggedOnly,
        q,
      }),
      extensionsStore.countUnreadForAdmin(),
    ]);

    return res.json({
      items: threads.map(toAdminThreadDto),
      unreadCount,
      onlineAdmins: getOnlineAdmins(),
      voiceMaxSeconds: config.voiceMaxSeconds,
    });
  }
);

commentsRouter.get(
  '/admin/comments/:threadId',
  requireAdmin,
  requirePermission('comments'),
  async (req, res) => {
    const thread = await extensionsStore.getThreadById(String(req.params.threadId || ''));
    if (!thread) return res.status(404).json({ error: 'Conversation not found.' });
    const [messages, student] = await Promise.all([
      extensionsStore.listMessagesForThread(thread.id),
      dbStore.findUserById(thread.studentId),
    ]);
    return res.json({
      thread: toAdminThreadDto(thread),
      messages: messages.map(toAdminMessageDto),
      studentMutedUntil: student?.mutedUntil || null,
      studentMuteReason: student?.muteReason || { ar: '', en: '' },
    });
  }
);

commentsRouter.post(
  '/admin/comments/:threadId/claim',
  requireAdmin,
  requirePermission('comments'),
  async (req: AuthedRequest, res) => {
    const force = Boolean(req.body?.force);
    const admin = req.admin!;
    const result = await extensionsStore.claimThread(
      String(req.params.threadId || ''),
      admin.id,
      admin.displayName,
      force
    );
    if (!result.thread) return res.status(404).json({ error: 'Conversation not found.' });
    if (result.conflictBy) {
      return res.status(409).json({
        code: 'ALREADY_CLAIMED',
        claimedByName: result.conflictBy,
        thread: result.thread,
      });
    }

    await dbStore.appendActivityLog({
      adminId: admin.id,
      adminName: admin.displayName,
      action: 'claimed',
      itemType: 'comment',
      description: {
        ar: `${force ? 'تسلّم' : 'استلام'} محادثة خاصة (${result.thread.targetType})`,
        en: `${force ? 'Took over' : 'Claimed'} private conversation (${result.thread.targetType})`,
      },
    });

    const adminDto = toAdminThreadDto(result.thread);
    getIO()?.to('admins:comments').emit('comment:claimed', { thread: adminDto });
    return res.json({ thread: adminDto });
  }
);

commentsRouter.post(
  '/admin/comments/:threadId/release',
  requireAdmin,
  requirePermission('comments'),
  async (req: AuthedRequest, res) => {
    const thread = await extensionsStore.releaseClaim(String(req.params.threadId || ''), req.admin!.id);
    if (!thread) return res.status(404).json({ error: 'Conversation not found.' });
    const adminDto = toAdminThreadDto(thread);
    getIO()?.to('admins:comments').emit('comment:claimed', { thread: adminDto });
    return res.json({ thread: adminDto });
  }
);

commentsRouter.post(
  '/admin/comments/:threadId/reply/text',
  requireAdmin,
  requirePermission('comments'),
  async (req: AuthedRequest, res) => {
    const parsed = textCommentSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Please enter a reply (max 1000 characters).' });

    const admin = req.admin!;
    const thread = await extensionsStore.getThreadById(String(req.params.threadId || ''));
    if (!thread) return res.status(404).json({ error: 'Conversation not found.' });

    // Refresh 5-minute claim automatically while replying
    await extensionsStore.claimThread(thread.id, admin.id, admin.displayName, true);

    const cleanText = sanitizeText(parsed.data.text).slice(0, 1000);
    const { message, thread: updatedThread } = await extensionsStore.addCommentMessage({
      threadId: thread.id,
      authorRole: 'admin',
      authorId: admin.id,
      adminDisplayName: admin.displayName,
      kind: 'text',
      text: cleanText,
    });

    // Activity Log records WHO and WHAT — NEVER the message content!
    await dbStore.appendActivityLog({
      adminId: admin.id,
      adminName: admin.displayName,
      action: 'replied',
      itemType: 'comment',
      description: {
        ar: `رد نصي على تعليق خاص (${thread.targetType})`,
        en: `Sent text reply to private comment (${thread.targetType})`,
      },
    });

    // Private notification ONLY to that exact student's room!
    getIO()?.to(`user:${thread.studentId}`).emit('comment:reply', {
      threadId: thread.id,
      targetType: thread.targetType,
      targetId: thread.targetId,
      message: toStudentMessageDto(message),
    });
    getIO()?.to('admins:comments').emit('comment:updated', {
      thread: toAdminThreadDto(updatedThread || thread),
      message: toAdminMessageDto(message),
    });

    await dispatchPushNotification(
      { userId: thread.studentId },
      {
        titleAr: 'لديك رد جديد من الإدارة',
        titleEn: 'You have a new reply',
        bodyAr: `ردّ ${admin.displayName.ar} على رسالتك الخاصة.`,
        bodyEn: `${admin.displayName.en} replied to your private message.`,
        url: thread.targetType === 'news' ? `/news/${thread.targetId}` : '/assignments',
        category: 'commentReplies',
      }
    );

    return res.status(201).json({
      thread: toAdminThreadDto(updatedThread || thread),
      message: toAdminMessageDto(message),
    });
  }
);

commentsRouter.post(
  '/admin/comments/:threadId/reply/voice',
  requireAdmin,
  requirePermission('comments'),
  audioUpload.single('audio'),
  async (req: AuthedRequest, res) => {
    if (!req.file) return res.status(400).json({ error: 'Voice recording is required.' });
    const admin = req.admin!;
    const thread = await extensionsStore.getThreadById(String(req.params.threadId || ''));
    if (!thread) return res.status(404).json({ error: 'Conversation not found.' });

    try {
      const processed = await validateAndTranscodeVoice({
        buffer: req.file.buffer,
        mimeType: req.file.mimetype,
        reportedDurationSec: Number(req.body?.durationSec) || 1,
      });

      const audioFileId = await dbStore.savePrivateFile(
        processed.buffer,
        processed.filename,
        processed.contentType
      );

      await extensionsStore.claimThread(thread.id, admin.id, admin.displayName, true);

      const { message, thread: updatedThread } = await extensionsStore.addCommentMessage({
        threadId: thread.id,
        authorRole: 'admin',
        authorId: admin.id,
        adminDisplayName: admin.displayName,
        kind: 'voice',
        audioFileId,
        audioDurationSec: processed.durationSec,
        audioMimeType: processed.contentType,
      });

      await dbStore.appendActivityLog({
        adminId: admin.id,
        adminName: admin.displayName,
        action: 'replied',
        itemType: 'comment',
        description: {
          ar: `رد صوتي (${processed.durationSec} ثانية) على تعليق خاص`,
          en: `Sent voice reply (${processed.durationSec}s) to private comment`,
        },
      });

      getIO()?.to(`user:${thread.studentId}`).emit('comment:reply', {
        threadId: thread.id,
        targetType: thread.targetType,
        targetId: thread.targetId,
        message: toStudentMessageDto(message),
      });
      getIO()?.to('admins:comments').emit('comment:updated', {
        thread: toAdminThreadDto(updatedThread || thread),
        message: toAdminMessageDto(message),
      });

      await dispatchPushNotification(
        { userId: thread.studentId },
        {
          titleAr: 'لديك رد صوتي جديد',
          titleEn: 'You have a new voice reply',
          bodyAr: `أرسل ${admin.displayName.ar} رداً صوتياً على رسالتك الخاصة.`,
          bodyEn: `${admin.displayName.en} sent a voice reply to your private message.`,
          url: thread.targetType === 'news' ? `/news/${thread.targetId}` : '/assignments',
          category: 'commentReplies',
        }
      );

      return res.status(201).json({
        thread: toAdminThreadDto(updatedThread || thread),
        message: toAdminMessageDto(message),
      });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not process voice reply.',
      });
    }
  }
);

commentsRouter.patch(
  '/admin/comments/:threadId/status',
  requireAdmin,
  requirePermission('comments'),
  async (req: AuthedRequest, res) => {
    const status = req.body?.status === 'closed' ? 'closed' : req.body?.status === 'open' ? 'open' : null;
    if (!status) return res.status(400).json({ error: 'Invalid status.' });
    const updated = await extensionsStore.updateThreadStatus(String(req.params.threadId || ''), status);
    if (!updated) return res.status(404).json({ error: 'Conversation not found.' });

    await dbStore.appendActivityLog({
      adminId: req.admin!.id,
      adminName: req.admin!.displayName,
      action: status === 'closed' ? 'closed' : 'reopened',
      itemType: 'comment',
      description: {
        ar: status === 'closed' ? 'إغلاق محادثة خاصة' : 'إعادة فتح محادثة خاصة',
        en: status === 'closed' ? 'Closed private conversation' : 'Reopened private conversation',
      },
    });

    const adminDto = toAdminThreadDto(updated);
    getIO()?.to('admins:comments').emit('comment:updated', { thread: adminDto });
    return res.json({ thread: adminDto });
  }
);

commentsRouter.delete(
  '/admin/comments/messages/:messageId',
  requireAdmin,
  requirePermission('comments'),
  async (req: AuthedRequest, res) => {
    const deleted = await extensionsStore.softDeleteMessage(
      String(req.params.messageId || ''),
      req.admin!.id
    );
    if (!deleted) return res.status(404).json({ error: 'Message not found.' });

    await dbStore.appendActivityLog({
      adminId: req.admin!.id,
      adminName: req.admin!.displayName,
      action: 'deleted',
      itemType: 'comment',
      description: {
        ar: 'حذف رسالة داخل محادثة خاصة (حذف ناعم)',
        en: 'Soft-deleted a message in a private conversation',
      },
    });

    getIO()?.to('admins:comments').emit('comment:message-deleted', {
      threadId: deleted.threadId,
      messageId: deleted.id,
    });
    return res.json({ ok: true, message: toAdminMessageDto(deleted) });
  }
);

const muteSchema = z.object({
  hours: z.number().min(0).max(24 * 90),
  reasonAr: z.string().max(240).optional().default(''),
  reasonEn: z.string().max(240).optional().default(''),
});

commentsRouter.post(
  '/admin/comments/students/:studentId/mute',
  requireAdmin,
  requirePermission('comments'),
  async (req: AuthedRequest, res) => {
    const parsed = muteSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid mute duration or reason.' });
    const studentId = String(req.params.studentId || '');
    const user = await dbStore.findUserById(studentId);
    if (!user) return res.status(404).json({ error: 'Student not found.' });

    const mutedUntil =
      parsed.data.hours > 0
        ? new Date(Date.now() + parsed.data.hours * 60 * 60 * 1000).toISOString()
        : null;
    const muteReason = {
      ar: sanitizeText(parsed.data.reasonAr),
      en: sanitizeText(parsed.data.reasonEn),
    };

    await dbStore.updateUser(studentId, { mutedUntil, muteReason });

    await dbStore.appendActivityLog({
      adminId: req.admin!.id,
      adminName: req.admin!.displayName,
      action: 'muted',
      itemType: 'user',
      description: {
        ar:
          parsed.data.hours > 0
            ? `كتم تعليقات الطالب لمدة ${parsed.data.hours} ساعة`
            : `إلغاء كتم تعليقات الطالب`,
        en:
          parsed.data.hours > 0
            ? `Muted student from commenting for ${parsed.data.hours} hour(s)`
            : `Unmuted student commenting`,
      },
    });

    return res.json({ ok: true, mutedUntil, muteReason });
  }
);
