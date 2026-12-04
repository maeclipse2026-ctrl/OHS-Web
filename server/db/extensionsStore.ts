import crypto from 'crypto';
import mongoose from 'mongoose';
import {
  AssignmentCompletionModel,
  BackupRecordModel,
  CommentMessageModel,
  CommentThreadModel,
  PageViewStatModel,
  PushSubscriptionModel,
  RevokedTokenModel,
} from '../models/index';
import { dbStore, type BilingualText } from './store';
import { normalizeArabic } from '../utils/helpers';
import type { SectionId } from '../../shared/timetable.js';

export interface CommentTargetMeta {
  date?: string;
  section?: string;
  subjectId?: string;
  period?: number;
  titleAr?: string;
  titleEn?: string;
}

export interface CommentThreadRecord {
  id: string;
  targetType: 'assignment' | 'news';
  targetId: string;
  targetMeta: CommentTargetMeta;
  studentId: string;
  studentSnapshot: {
    nameAr: string;
    nameEn: string;
    grade: string;
    section: SectionId;
  };
  status: 'open' | 'closed';
  claimedByAdminId: string | null;
  claimedByName: BilingualText | null;
  claimExpiresAt: string | null;
  unreadByAdmin: boolean;
  unreadByStudent: boolean;
  flagged: boolean;
  lastMessageAt: string;
  lastMessagePreview: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommentMessageRecord {
  id: string;
  threadId: string;
  authorRole: 'student' | 'admin';
  authorId: string;
  adminDisplayName: BilingualText | null;
  kind: 'text' | 'voice';
  text: string;
  audioFileId: string;
  audioDurationSec: number;
  audioMimeType: string;
  flagged: boolean;
  flagReason: string;
  deleted: boolean;
  deletedByAdminId: string | null;
  readByStudentAt: string | null;
  createdAt: string;
}

export interface AssignmentCompletionRecord {
  id: string;
  studentId: string;
  assignmentId: string;
  section: SectionId;
  date: string;
  completedAt: string;
}

export interface PushPrefs {
  enabled: boolean;
  assignments: boolean;
  news: boolean;
  newsCategories: string[];
  examReminder: boolean;
  commentReplies: boolean;
  targeted: boolean;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
}

export interface PushSubscriptionRecord {
  id: string;
  userId: string | null;
  deviceId: string;
  channel: 'web' | 'expo';
  webSubscription?: {
    endpoint: string;
    keys: { p256dh: string; auth: string };
  };
  expoPushToken?: string;
  section: SectionId | null;
  prefs: PushPrefs;
  updatedAt: string;
}

export interface BackupRecordItem {
  id: string;
  fileId: string;
  filename: string;
  sizeBytes: number;
  trigger: 'manual' | 'scheduled';
  includesVoice: boolean;
  createdByName: BilingualText;
  createdAt: string;
}

export const DEFAULT_PUSH_PREFS: PushPrefs = {
  enabled: false,
  assignments: true,
  news: true,
  newsCategories: [],
  examReminder: true,
  commentReplies: true,
  targeted: true,
  quietHoursEnabled: false,
  quietStart: '22:00',
  quietEnd: '07:00',
};

function makeId(): string {
  return crypto.randomBytes(12).toString('hex');
}

function toId(doc: { _id?: unknown; id?: string }): string {
  return String(doc._id ?? doc.id ?? '');
}

class ExtensionsStore {
  private memRevokedTokens: Map<string, number> = new Map();
  private memThreads: CommentThreadRecord[] = [];
  private memMessages: CommentMessageRecord[] = [];
  private memCompletions: AssignmentCompletionRecord[] = [];
  private memPushSubs: PushSubscriptionRecord[] = [];
  private memPageViews: Array<{
    date: string;
    itemType: 'assignment' | 'news' | 'schedule';
    itemId: string;
    section: string;
    titleAr: string;
    titleEn: string;
    count: number;
  }> = [];
  private memBackups: BackupRecordItem[] = [];

  private get usingMongo(): boolean {
    return dbStore.usingMongo;
  }

  // -------------------- TOKEN REVOCATION --------------------
  public async revokeToken(jti: string, expiresAtMs: number): Promise<void> {
    if (!jti) return;
    if (!this.usingMongo) {
      this.memRevokedTokens.set(jti, expiresAtMs);
      // Prune expired
      const now = Date.now();
      for (const [k, exp] of this.memRevokedTokens.entries()) {
        if (exp < now) this.memRevokedTokens.delete(k);
      }
      return;
    }
    await RevokedTokenModel.updateOne(
      { jti },
      { $setOnInsert: { jti, expiresAt: new Date(expiresAtMs) } },
      { upsert: true }
    );
  }

  public async isTokenRevoked(jti: string | undefined): Promise<boolean> {
    if (!jti) return false;
    if (!this.usingMongo) {
      const exp = this.memRevokedTokens.get(jti);
      if (!exp) return false;
      if (exp < Date.now()) {
        this.memRevokedTokens.delete(jti);
        return false;
      }
      return true;
    }
    const found = await RevokedTokenModel.exists({ jti });
    return Boolean(found);
  }

  // -------------------- PRIVATE COMMENTS --------------------
  public async getThreadById(id: string): Promise<CommentThreadRecord | null> {
    if (!this.usingMongo) {
      return this.memThreads.find((t) => t.id === id) || null;
    }
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await CommentThreadModel.findById(id).lean();
    return doc ? this.mapThread(doc) : null;
  }

  public async findStudentThreadForTarget(
    studentId: string,
    targetType: 'assignment' | 'news',
    targetId: string
  ): Promise<CommentThreadRecord | null> {
    if (!this.usingMongo) {
      return (
        this.memThreads.find(
          (t) => t.studentId === studentId && t.targetType === targetType && t.targetId === targetId
        ) || null
      );
    }
    const doc = await CommentThreadModel.findOne({ studentId, targetType, targetId }).lean();
    return doc ? this.mapThread(doc) : null;
  }

  public async getOrCreateThread(input: {
    targetType: 'assignment' | 'news';
    targetId: string;
    targetMeta: CommentTargetMeta;
    studentId: string;
    studentSnapshot: { nameAr: string; nameEn: string; grade: string; section: SectionId };
  }): Promise<CommentThreadRecord> {
    const existing = await this.findStudentThreadForTarget(input.studentId, input.targetType, input.targetId);
    if (existing) return existing;

    const now = new Date().toISOString();
    if (!this.usingMongo) {
      const rec: CommentThreadRecord = {
        id: makeId(),
        targetType: input.targetType,
        targetId: input.targetId,
        targetMeta: input.targetMeta,
        studentId: input.studentId,
        studentSnapshot: input.studentSnapshot,
        status: 'open',
        claimedByAdminId: null,
        claimedByName: null,
        claimExpiresAt: null,
        unreadByAdmin: true,
        unreadByStudent: false,
        flagged: false,
        lastMessageAt: now,
        lastMessagePreview: '',
        createdAt: now,
        updatedAt: now,
      };
      this.memThreads.unshift(rec);
      return rec;
    }

    const doc = await CommentThreadModel.create({
      ...input,
      status: 'open',
      unreadByAdmin: true,
      unreadByStudent: false,
      lastMessageAt: new Date(now),
    });
    return this.mapThread(doc.toObject());
  }

  public async addCommentMessage(input: {
    threadId: string;
    authorRole: 'student' | 'admin';
    authorId: string;
    adminDisplayName?: BilingualText | null;
    kind: 'text' | 'voice';
    text?: string;
    audioFileId?: string;
    audioDurationSec?: number;
    audioMimeType?: string;
    flagged?: boolean;
    flagReason?: string;
  }): Promise<{ message: CommentMessageRecord; thread: CommentThreadRecord | null }> {
    const now = new Date().toISOString();
    const preview =
      input.kind === 'voice'
        ? `[Voice ${input.audioDurationSec || 1}s]`
        : (input.text || '').slice(0, 120);

    let msg: CommentMessageRecord;
    if (!this.usingMongo) {
      msg = {
        id: makeId(),
        threadId: input.threadId,
        authorRole: input.authorRole,
        authorId: input.authorId,
        adminDisplayName: input.adminDisplayName || null,
        kind: input.kind,
        text: input.text || '',
        audioFileId: input.audioFileId || '',
        audioDurationSec: input.audioDurationSec || 0,
        audioMimeType: input.audioMimeType || '',
        flagged: Boolean(input.flagged),
        flagReason: input.flagReason || '',
        deleted: false,
        deletedByAdminId: null,
        readByStudentAt: input.authorRole === 'student' ? now : null,
        createdAt: now,
      };
      this.memMessages.push(msg);

      const tIdx = this.memThreads.findIndex((t) => t.id === input.threadId);
      if (tIdx >= 0) {
        const cur = this.memThreads[tIdx];
        this.memThreads[tIdx] = {
          ...cur,
          status: input.authorRole === 'student' ? 'open' : cur.status,
          unreadByAdmin: input.authorRole === 'student' ? true : false,
          unreadByStudent: input.authorRole === 'admin' ? true : cur.unreadByStudent,
          flagged: cur.flagged || Boolean(input.flagged),
          lastMessageAt: now,
          lastMessagePreview: preview,
          updatedAt: now,
        };
        return { message: msg, thread: this.memThreads[tIdx] };
      }
      return { message: msg, thread: null };
    }

    const doc = await CommentMessageModel.create({
      threadId: input.threadId,
      authorRole: input.authorRole,
      authorId: input.authorId,
      adminDisplayName: input.adminDisplayName || null,
      kind: input.kind,
      text: input.text || '',
      audioFileId: input.audioFileId || '',
      audioDurationSec: input.audioDurationSec || 0,
      audioMimeType: input.audioMimeType || '',
      flagged: Boolean(input.flagged),
      flagReason: input.flagReason || '',
      readByStudentAt: input.authorRole === 'student' ? new Date(now) : null,
    });
    msg = this.mapMessage(doc.toObject());

    const threadUpdate: Record<string, unknown> = {
      lastMessageAt: new Date(now),
      lastMessagePreview: preview,
      unreadByAdmin: input.authorRole === 'student',
    };
    if (input.authorRole === 'student') {
      threadUpdate.status = 'open';
    } else {
      threadUpdate.unreadByStudent = true;
    }
    if (input.flagged) {
      threadUpdate.flagged = true;
    }
    const updatedThread = await CommentThreadModel.findByIdAndUpdate(
      input.threadId,
      { $set: threadUpdate },
      { new: true }
    ).lean();
    return { message: msg, thread: updatedThread ? this.mapThread(updatedThread) : null };
  }

  public async listMessagesForThread(threadId: string): Promise<CommentMessageRecord[]> {
    if (!this.usingMongo) {
      return this.memMessages
        .filter((m) => m.threadId === threadId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    }
    const docs = await CommentMessageModel.find({ threadId }).sort({ createdAt: 1 }).lean();
    return docs.map((d) => this.mapMessage(d));
  }

  public async findMessageByAudioFileId(audioFileId: string): Promise<CommentMessageRecord | null> {
    if (!audioFileId) return null;
    if (!this.usingMongo) {
      return this.memMessages.find((m) => m.audioFileId === audioFileId) || null;
    }
    const doc = await CommentMessageModel.findOne({ audioFileId }).lean();
    return doc ? this.mapMessage(doc) : null;
  }

  public async listThreadsForStudent(studentId: string): Promise<CommentThreadRecord[]> {
    if (!this.usingMongo) {
      return this.memThreads
        .filter((t) => t.studentId === studentId)
        .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
    }
    const docs = await CommentThreadModel.find({ studentId }).sort({ lastMessageAt: -1 }).lean();
    return docs.map((d) => this.mapThread(d));
  }

  public async countUnreadForStudent(studentId: string): Promise<number> {
    if (!this.usingMongo) {
      return this.memThreads.filter((t) => t.studentId === studentId && t.unreadByStudent).length;
    }
    return CommentThreadModel.countDocuments({ studentId, unreadByStudent: true });
  }

  public async markThreadReadByStudent(threadId: string, studentId: string): Promise<void> {
    const now = new Date().toISOString();
    if (!this.usingMongo) {
      const idx = this.memThreads.findIndex((t) => t.id === threadId && t.studentId === studentId);
      if (idx >= 0) {
        this.memThreads[idx] = { ...this.memThreads[idx], unreadByStudent: false };
      }
      this.memMessages.forEach((m, i) => {
        if (m.threadId === threadId && m.authorRole === 'admin' && !m.readByStudentAt) {
          this.memMessages[i] = { ...m, readByStudentAt: now };
        }
      });
      return;
    }
    if (!mongoose.isValidObjectId(threadId)) return;
    await Promise.all([
      CommentThreadModel.updateOne({ _id: threadId, studentId }, { $set: { unreadByStudent: false } }),
      CommentMessageModel.updateMany(
        { threadId, authorRole: 'admin', readByStudentAt: null },
        { $set: { readByStudentAt: new Date(now) } }
      ),
    ]);
  }

  public async countStudentMessagesInLastHour(studentId: string): Promise<number> {
    const cutoff = Date.now() - 60 * 60 * 1000;
    if (!this.usingMongo) {
      return this.memMessages.filter(
        (m) => m.authorRole === 'student' && m.authorId === studentId && new Date(m.createdAt).getTime() >= cutoff
      ).length;
    }
    return CommentMessageModel.countDocuments({
      authorRole: 'student',
      authorId: studentId,
      createdAt: { $gte: new Date(cutoff) },
    });
  }

  public async listThreadsForAdmin(filters: {
    status?: 'open' | 'closed' | 'all';
    targetType?: 'assignment' | 'news' | 'all';
    section?: string;
    date?: string;
    unreadOnly?: boolean;
    flaggedOnly?: boolean;
    q?: string;
  }): Promise<CommentThreadRecord[]> {
    const normQ = filters.q ? normalizeArabic(filters.q) : '';
    let list: CommentThreadRecord[];
    if (!this.usingMongo) {
      list = [...this.memThreads];
    } else {
      const query: Record<string, unknown> = {};
      if (filters.status && filters.status !== 'all') query.status = filters.status;
      if (filters.targetType && filters.targetType !== 'all') query.targetType = filters.targetType;
      if (filters.section && ['A', 'B', 'C'].includes(filters.section)) {
        query['studentSnapshot.section'] = filters.section;
      }
      if (filters.unreadOnly) query.unreadByAdmin = true;
      if (filters.flaggedOnly) query.flagged = true;
      const docs = await CommentThreadModel.find(query).sort({ lastMessageAt: -1 }).limit(200).lean();
      list = docs.map((d) => this.mapThread(d));
    }

    // Apply consistent filtering for memory & normalized search
    const now = Date.now();
    return list
      .map((t) => {
        if (t.claimExpiresAt && new Date(t.claimExpiresAt).getTime() <= now) {
          return { ...t, claimedByAdminId: null, claimedByName: null, claimExpiresAt: null };
        }
        return t;
      })
      .filter((t) => {
        if (filters.status && filters.status !== 'all' && t.status !== filters.status) return false;
        if (filters.targetType && filters.targetType !== 'all' && t.targetType !== filters.targetType) return false;
        if (filters.section && ['A', 'B', 'C'].includes(filters.section) && t.studentSnapshot.section !== filters.section) {
          return false;
        }
        if (filters.date && !t.lastMessageAt.startsWith(filters.date) && t.targetMeta.date !== filters.date) {
          return false;
        }
        if (filters.unreadOnly && !t.unreadByAdmin) return false;
        if (filters.flaggedOnly && !t.flagged) return false;
        if (normQ) {
          const hay = normalizeArabic(
            `${t.studentSnapshot.nameAr} ${t.studentSnapshot.nameEn} ${t.targetMeta.titleAr || ''} ${t.targetMeta.titleEn || ''} ${t.lastMessagePreview}`
          );
          if (!hay.includes(normQ)) return false;
        }
        return true;
      })
      .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
  }

  public async countUnreadForAdmin(): Promise<number> {
    if (!this.usingMongo) {
      return this.memThreads.filter((t) => t.unreadByAdmin).length;
    }
    return CommentThreadModel.countDocuments({ unreadByAdmin: true });
  }

  public async claimThread(
    threadId: string,
    adminId: string,
    adminName: BilingualText,
    force = false
  ): Promise<{ thread: CommentThreadRecord | null; conflictBy?: BilingualText | null }> {
    const existing = await this.getThreadById(threadId);
    if (!existing) return { thread: null };

    const now = Date.now();
    const activeClaim =
      existing.claimedByAdminId &&
      existing.claimExpiresAt &&
      new Date(existing.claimExpiresAt).getTime() > now;

    if (activeClaim && existing.claimedByAdminId !== adminId && !force) {
      return { thread: existing, conflictBy: existing.claimedByName };
    }

    const expiresAt = new Date(now + 5 * 60 * 1000).toISOString();
    if (!this.usingMongo) {
      const idx = this.memThreads.findIndex((t) => t.id === threadId);
      if (idx >= 0) {
        this.memThreads[idx] = {
          ...this.memThreads[idx],
          claimedByAdminId: adminId,
          claimedByName: adminName,
          claimExpiresAt: expiresAt,
          unreadByAdmin: false,
        };
        return { thread: this.memThreads[idx] };
      }
      return { thread: null };
    }
    const doc = await CommentThreadModel.findByIdAndUpdate(
      threadId,
      {
        $set: {
          claimedByAdminId: adminId,
          claimedByName: adminName,
          claimExpiresAt: new Date(expiresAt),
          unreadByAdmin: false,
        },
      },
      { new: true }
    ).lean();
    return { thread: doc ? this.mapThread(doc) : null };
  }

  public async releaseClaim(threadId: string, adminId?: string): Promise<CommentThreadRecord | null> {
    if (!this.usingMongo) {
      const idx = this.memThreads.findIndex((t) => t.id === threadId);
      if (idx === -1) return null;
      if (adminId && this.memThreads[idx].claimedByAdminId !== adminId) return this.memThreads[idx];
      this.memThreads[idx] = {
        ...this.memThreads[idx],
        claimedByAdminId: null,
        claimedByName: null,
        claimExpiresAt: null,
      };
      return this.memThreads[idx];
    }
    if (!mongoose.isValidObjectId(threadId)) return null;
    const filter: Record<string, unknown> = { _id: threadId };
    if (adminId) filter.claimedByAdminId = adminId;
    const doc = await CommentThreadModel.findOneAndUpdate(
      filter,
      { $set: { claimedByAdminId: null, claimedByName: null, claimExpiresAt: null } },
      { new: true }
    ).lean();
    return doc ? this.mapThread(doc) : null;
  }

  public async updateThreadStatus(threadId: string, status: 'open' | 'closed'): Promise<CommentThreadRecord | null> {
    if (!this.usingMongo) {
      const idx = this.memThreads.findIndex((t) => t.id === threadId);
      if (idx === -1) return null;
      this.memThreads[idx] = { ...this.memThreads[idx], status, unreadByAdmin: false };
      return this.memThreads[idx];
    }
    if (!mongoose.isValidObjectId(threadId)) return null;
    const doc = await CommentThreadModel.findByIdAndUpdate(
      threadId,
      { $set: { status, unreadByAdmin: false } },
      { new: true }
    ).lean();
    return doc ? this.mapThread(doc) : null;
  }

  public async softDeleteMessage(messageId: string, adminId: string): Promise<CommentMessageRecord | null> {
    if (!this.usingMongo) {
      const idx = this.memMessages.findIndex((m) => m.id === messageId);
      if (idx === -1) return null;
      this.memMessages[idx] = {
        ...this.memMessages[idx],
        deleted: true,
        text: '',
        deletedByAdminId: adminId,
      };
      return this.memMessages[idx];
    }
    if (!mongoose.isValidObjectId(messageId)) return null;
    const doc = await CommentMessageModel.findByIdAndUpdate(
      messageId,
      { $set: { deleted: true, text: '', deletedByAdminId: adminId } },
      { new: true }
    ).lean();
    return doc ? this.mapMessage(doc) : null;
  }

  public async cleanupExpiredVoiceFiles(retentionDays: number): Promise<number> {
    const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
    let deletedCount = 0;
    if (!this.usingMongo) {
      for (let i = 0; i < this.memMessages.length; i++) {
        const m = this.memMessages[i];
        if (m.kind === 'voice' && m.audioFileId && new Date(m.createdAt).getTime() < cutoff) {
          await dbStore.deletePrivateFile(m.audioFileId);
          this.memMessages[i] = { ...m, audioFileId: '' };
          deletedCount++;
        }
      }
      return deletedCount;
    }
    const oldDocs = await CommentMessageModel.find({
      kind: 'voice',
      audioFileId: { $ne: '' },
      createdAt: { $lt: new Date(cutoff) },
    }).lean();
    for (const doc of oldDocs) {
      if (doc.audioFileId) {
        await dbStore.deletePrivateFile(String(doc.audioFileId));
        await CommentMessageModel.updateOne({ _id: doc._id }, { $set: { audioFileId: '' } });
        deletedCount++;
      }
    }
    return deletedCount;
  }

  public async listAllVoiceFileIds(): Promise<string[]> {
    if (!this.usingMongo) {
      return this.memMessages.filter((m) => m.kind === 'voice' && m.audioFileId).map((m) => m.audioFileId);
    }
    const docs = await CommentMessageModel.find({ kind: 'voice', audioFileId: { $ne: '' } })
      .select('audioFileId')
      .lean();
    return docs.map((d) => String(d.audioFileId));
  }

  private mapThread(doc: Record<string, unknown>): CommentThreadRecord {
    const snap = (doc.studentSnapshot as Record<string, unknown>) || {};
    const meta = (doc.targetMeta as CommentTargetMeta) || {};
    return {
      id: toId(doc),
      targetType: (doc.targetType as 'assignment' | 'news') || 'assignment',
      targetId: String(doc.targetId || ''),
      targetMeta: meta,
      studentId: String(doc.studentId || ''),
      studentSnapshot: {
        nameAr: String(snap.nameAr || ''),
        nameEn: String(snap.nameEn || ''),
        grade: String(snap.grade || 'الثاني'),
        section: (snap.section as SectionId) || 'A',
      },
      status: (doc.status as 'open' | 'closed') || 'open',
      claimedByAdminId: doc.claimedByAdminId ? String(doc.claimedByAdminId) : null,
      claimedByName: (doc.claimedByName as BilingualText) || null,
      claimExpiresAt: doc.claimExpiresAt ? new Date(doc.claimExpiresAt as string | Date).toISOString() : null,
      unreadByAdmin: Boolean(doc.unreadByAdmin),
      unreadByStudent: Boolean(doc.unreadByStudent),
      flagged: Boolean(doc.flagged),
      lastMessageAt: doc.lastMessageAt
        ? new Date(doc.lastMessageAt as string | Date).toISOString()
        : new Date().toISOString(),
      lastMessagePreview: String(doc.lastMessagePreview || ''),
      createdAt: doc.createdAt ? new Date(doc.createdAt as string | Date).toISOString() : new Date().toISOString(),
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : new Date().toISOString(),
    };
  }

  private mapMessage(doc: Record<string, unknown>): CommentMessageRecord {
    return {
      id: toId(doc),
      threadId: String(doc.threadId || ''),
      authorRole: (doc.authorRole as 'student' | 'admin') || 'student',
      authorId: String(doc.authorId || ''),
      adminDisplayName: (doc.adminDisplayName as BilingualText) || null,
      kind: (doc.kind as 'text' | 'voice') || 'text',
      text: String(doc.text || ''),
      audioFileId: String(doc.audioFileId || ''),
      audioDurationSec: Number(doc.audioDurationSec || 0),
      audioMimeType: String(doc.audioMimeType || ''),
      flagged: Boolean(doc.flagged),
      flagReason: String(doc.flagReason || ''),
      deleted: Boolean(doc.deleted),
      deletedByAdminId: doc.deletedByAdminId ? String(doc.deletedByAdminId) : null,
      readByStudentAt: doc.readByStudentAt
        ? new Date(doc.readByStudentAt as string | Date).toISOString()
        : null,
      createdAt: doc.createdAt ? new Date(doc.createdAt as string | Date).toISOString() : new Date().toISOString(),
    };
  }

  // -------------------- ASSIGNMENT COMPLETIONS --------------------
  public async setAssignmentCompletion(
    studentId: string,
    assignmentId: string,
    section: SectionId,
    date: string,
    done: boolean
  ): Promise<boolean> {
    if (!this.usingMongo) {
      this.memCompletions = this.memCompletions.filter(
        (c) => !(c.studentId === studentId && c.assignmentId === assignmentId)
      );
      if (done) {
        this.memCompletions.push({
          id: makeId(),
          studentId,
          assignmentId,
          section,
          date,
          completedAt: new Date().toISOString(),
        });
      }
      return done;
    }
    if (done) {
      await AssignmentCompletionModel.updateOne(
        { studentId, assignmentId },
        { $set: { section, date, completedAt: new Date() } },
        { upsert: true }
      );
      return true;
    }
    await AssignmentCompletionModel.deleteOne({ studentId, assignmentId });
    return false;
  }

  public async listStudentCompletedIds(studentId: string, assignmentIds?: string[]): Promise<string[]> {
    if (!this.usingMongo) {
      return this.memCompletions
        .filter((c) => c.studentId === studentId && (!assignmentIds || assignmentIds.includes(c.assignmentId)))
        .map((c) => c.assignmentId);
    }
    const filter: Record<string, unknown> = { studentId };
    if (assignmentIds && assignmentIds.length > 0) filter.assignmentId = { $in: assignmentIds };
    const docs = await AssignmentCompletionModel.find(filter).select('assignmentId').lean();
    return docs.map((d) => String(d.assignmentId));
  }

  // -------------------- PUSH SUBSCRIPTIONS --------------------
  public async upsertPushSubscription(input: {
    userId: string | null;
    deviceId: string;
    channel: 'web' | 'expo';
    webSubscription?: { endpoint: string; keys: { p256dh: string; auth: string } };
    expoPushToken?: string;
    section: SectionId | null;
    prefs: Partial<PushPrefs>;
  }): Promise<PushSubscriptionRecord> {
    const now = new Date().toISOString();
    const mergedPrefs: PushPrefs = { ...DEFAULT_PUSH_PREFS, ...input.prefs };
    if (!this.usingMongo) {
      const idx = this.memPushSubs.findIndex((s) => s.deviceId === input.deviceId);
      const rec: PushSubscriptionRecord = {
        id: idx >= 0 ? this.memPushSubs[idx].id : makeId(),
        userId: input.userId,
        deviceId: input.deviceId,
        channel: input.channel,
        webSubscription: input.webSubscription ?? (idx >= 0 ? this.memPushSubs[idx].webSubscription : undefined),
        expoPushToken: input.expoPushToken ?? (idx >= 0 ? this.memPushSubs[idx].expoPushToken : undefined),
        section: input.section,
        prefs: idx >= 0 ? { ...this.memPushSubs[idx].prefs, ...input.prefs } : mergedPrefs,
        updatedAt: now,
      };
      if (idx >= 0) this.memPushSubs[idx] = rec;
      else this.memPushSubs.push(rec);
      return rec;
    }

    const existing = await PushSubscriptionModel.findOne({ deviceId: input.deviceId }).lean();
    const finalPrefs = existing ? { ...DEFAULT_PUSH_PREFS, ...(existing.prefs as PushPrefs), ...input.prefs } : mergedPrefs;
    const doc = await PushSubscriptionModel.findOneAndUpdate(
      { deviceId: input.deviceId },
      {
        $set: {
          userId: input.userId,
          channel: input.channel,
          ...(input.webSubscription ? { webSubscription: input.webSubscription } : {}),
          ...(input.expoPushToken ? { expoPushToken: input.expoPushToken } : {}),
          section: input.section,
          prefs: finalPrefs,
        },
      },
      { upsert: true, new: true }
    ).lean();
    return this.mapPushSub(doc as Record<string, unknown>);
  }

  public async getPushSubscription(deviceId: string): Promise<PushSubscriptionRecord | null> {
    if (!this.usingMongo) {
      return this.memPushSubs.find((s) => s.deviceId === deviceId) || null;
    }
    const doc = await PushSubscriptionModel.findOne({ deviceId }).lean();
    return doc ? this.mapPushSub(doc) : null;
  }

  public async listEnabledPushSubscriptions(filter?: {
    userId?: string;
    section?: SectionId;
  }): Promise<PushSubscriptionRecord[]> {
    let subs: PushSubscriptionRecord[];
    if (!this.usingMongo) {
      subs = this.memPushSubs.filter((s) => s.prefs.enabled);
    } else {
      const q: Record<string, unknown> = { 'prefs.enabled': true };
      if (filter?.userId) q.userId = filter.userId;
      if (filter?.section) q.section = filter.section;
      const docs = await PushSubscriptionModel.find(q).lean();
      subs = docs.map((d) => this.mapPushSub(d));
    }
    return subs.filter((s) => {
      if (filter?.userId && s.userId !== filter.userId) return false;
      if (filter?.section && s.section && s.section !== filter.section) return false;
      return true;
    });
  }

  public async deletePushSubscription(deviceId: string): Promise<void> {
    if (!this.usingMongo) {
      this.memPushSubs = this.memPushSubs.filter((s) => s.deviceId !== deviceId);
      return;
    }
    await PushSubscriptionModel.deleteOne({ deviceId });
  }

  private mapPushSub(doc: Record<string, unknown>): PushSubscriptionRecord {
    return {
      id: toId(doc),
      userId: doc.userId ? String(doc.userId) : null,
      deviceId: String(doc.deviceId || ''),
      channel: (doc.channel as 'web' | 'expo') || 'web',
      webSubscription: doc.webSubscription as PushSubscriptionRecord['webSubscription'],
      expoPushToken: doc.expoPushToken ? String(doc.expoPushToken) : undefined,
      section: (doc.section as SectionId | null) || null,
      prefs: { ...DEFAULT_PUSH_PREFS, ...((doc.prefs as Partial<PushPrefs>) || {}) },
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : new Date().toISOString(),
    };
  }

  // -------------------- ANONYMOUS VIEW ANALYTICS (NO PII) --------------------
  public async recordAnonymousView(input: {
    date: string;
    itemType: 'assignment' | 'news' | 'schedule';
    itemId: string;
    section?: string;
    titleAr?: string;
    titleEn?: string;
  }): Promise<void> {
    if (!this.usingMongo) {
      const idx = this.memPageViews.findIndex(
        (v) => v.date === input.date && v.itemType === input.itemType && v.itemId === input.itemId
      );
      if (idx >= 0) {
        this.memPageViews[idx].count += 1;
        if (input.titleAr && !this.memPageViews[idx].titleAr) this.memPageViews[idx].titleAr = input.titleAr;
        if (input.titleEn && !this.memPageViews[idx].titleEn) this.memPageViews[idx].titleEn = input.titleEn;
      } else {
        this.memPageViews.push({
          date: input.date,
          itemType: input.itemType,
          itemId: input.itemId,
          section: input.section || '',
          titleAr: input.titleAr || '',
          titleEn: input.titleEn || '',
          count: 1,
        });
      }
      return;
    }
    await PageViewStatModel.updateOne(
      { date: input.date, itemType: input.itemType, itemId: input.itemId },
      {
        $inc: { count: 1 },
        $setOnInsert: {
          section: input.section || '',
          titleAr: input.titleAr || '',
          titleEn: input.titleEn || '',
        },
      },
      { upsert: true }
    );
  }

  public async getAnonymousAnalytics(dateFrom: string, dateTo: string) {
    const [users, assignmentsResult] = await Promise.all([
      dbStore.listUsers(),
      dbStore.searchAssignments({ dateFrom, dateTo, limit: 200 }),
    ]);

    // Views in date range
    let views: Array<{
      date: string;
      itemType: 'assignment' | 'news' | 'schedule';
      itemId: string;
      section: string;
      titleAr: string;
      titleEn: string;
      count: number;
    }> = [];
    if (!this.usingMongo) {
      views = this.memPageViews.filter((v) => v.date >= dateFrom && v.date <= dateTo);
    } else {
      const docs = await PageViewStatModel.find({ date: { $gte: dateFrom, $lte: dateTo } }).lean();
      views = docs.map((d) => ({
        date: String(d.date),
        itemType: (d.itemType as 'assignment' | 'news' | 'schedule') || 'news',
        itemId: String(d.itemId),
        section: String(d.section || ''),
        titleAr: String(d.titleAr || ''),
        titleEn: String(d.titleEn || ''),
        count: Number(d.count || 0),
      }));
    }

    const viewsBySection: Record<string, number> = {
      assignments: 0,
      news: 0,
      schedule: 0,
    };
    for (const v of views) {
      if (v.itemType === 'assignment') viewsBySection.assignments += v.count;
      else if (v.itemType === 'news') viewsBySection.news += v.count;
      else if (v.itemType === 'schedule') viewsBySection.schedule += v.count;
    }
    const totalViews = viewsBySection.assignments + viewsBySection.news + viewsBySection.schedule;

    // Top news articles aggregated (strictly anonymous counts; exclude section-level page hits)
    const newsMap = new Map<string, { id: string; title: BilingualText; views: number }>();
    for (const v of views.filter((x) => x.itemType === 'news' && !x.itemId.startsWith('section:'))) {
      const cur = newsMap.get(v.itemId) || {
        id: v.itemId,
        title: { ar: v.titleAr || v.itemId, en: v.titleEn || v.itemId },
        views: 0,
      };
      cur.views += v.count;
      newsMap.set(v.itemId, cur);
    }
    const topNews = [...newsMap.values()].sort((a, b) => b.views - a.views).slice(0, 6);

    // Views by date chart series
    const byDateMap = new Map<string, number>();
    for (const v of views) {
      byDateMap.set(v.date, (byDateMap.get(v.date) || 0) + v.count);
    }
    const viewsByDay = [...byDateMap.entries()]
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date));

    // Active registered users per section (counts ONLY, zero personal details)
    const studentsBySection: Record<SectionId, { registered: number; active: number }> = {
      A: { registered: 0, active: 0 },
      B: { registered: 0, active: 0 },
      C: { registered: 0, active: 0 },
    };
    for (const u of users) {
      const sec = u.section as SectionId;
      if (!studentsBySection[sec]) continue;
      studentsBySection[sec].registered += 1;
      if (u.activeSessionId) {
        studentsBySection[sec].active += 1;
      }
    }

    // Anonymous assignment completion percentages per section
    let completions: Array<{ section: SectionId; date: string }> = [];
    if (!this.usingMongo) {
      completions = this.memCompletions
        .filter((c) => c.date >= dateFrom && c.date <= dateTo)
        .map((c) => ({ section: c.section, date: c.date }));
    } else {
      const docs = await AssignmentCompletionModel.find({ date: { $gte: dateFrom, $lte: dateTo } })
        .select('section date')
        .lean();
      completions = docs.map((d) => ({ section: d.section as SectionId, date: String(d.date) }));
    }

    const completionBySection: Record<
      SectionId,
      { totalAssignments: number; totalCompletions: number; percent: number }
    > = {
      A: { totalAssignments: 0, totalCompletions: 0, percent: 0 },
      B: { totalAssignments: 0, totalCompletions: 0, percent: 0 },
      C: { totalAssignments: 0, totalCompletions: 0, percent: 0 },
    };
    for (const sec of ['A', 'B', 'C'] as SectionId[]) {
      const assignCount = assignmentsResult.items.filter((a) => a.section === sec).length;
      const studentCount = Math.max(1, studentsBySection[sec].registered);
      const completedCount = completions.filter((c) => c.section === sec).length;
      const denom = assignCount * studentCount;
      const percent = denom > 0 ? Math.min(100, Math.round((completedCount / denom) * 100)) : 0;
      completionBySection[sec] = {
        totalAssignments: assignCount,
        totalCompletions: completedCount,
        percent,
      };
    }

    // Aggregate comment counts only (NEVER comment text or student identities!)
    let totalThreads = 0;
    let open = 0;
    let answered = 0;
    let closed = 0;
    let flagged = 0;
    if (!this.usingMongo) {
      const inRangeThreads = this.memThreads.filter(
        (t) => t.createdAt.slice(0, 10) >= dateFrom && t.createdAt.slice(0, 10) <= dateTo
      );
      totalThreads = inRangeThreads.length;
      open = inRangeThreads.filter((t) => t.status === 'open').length;
      closed = inRangeThreads.filter((t) => t.status === 'closed').length;
      answered = inRangeThreads.filter((t) => t.status === 'open' && !t.unreadByAdmin).length;
      flagged = inRangeThreads.filter((t) => t.flagged).length;
    } else {
      const fromDt = new Date(`${dateFrom}T00:00:00.000Z`);
      const toDt = new Date(`${dateTo}T23:59:59.999Z`);
      [totalThreads, open, closed, answered, flagged] = await Promise.all([
        CommentThreadModel.countDocuments({ createdAt: { $gte: fromDt, $lte: toDt } }),
        CommentThreadModel.countDocuments({ status: 'open', createdAt: { $gte: fromDt, $lte: toDt } }),
        CommentThreadModel.countDocuments({ status: 'closed', createdAt: { $gte: fromDt, $lte: toDt } }),
        CommentThreadModel.countDocuments({
          status: 'open',
          unreadByAdmin: false,
          createdAt: { $gte: fromDt, $lte: toDt },
        }),
        CommentThreadModel.countDocuments({ flagged: true, createdAt: { $gte: fromDt, $lte: toDt } }),
      ]);
    }

    return {
      dateFrom,
      dateTo,
      totalViews,
      viewsBySection,
      viewsByDay,
      topNews,
      completionBySection,
      commentsStats: {
        totalThreads,
        open,
        answered,
        closed,
        flagged,
      },
      studentsBySection,
    };
  }

  // -------------------- OWNER BACKUP RECORDS --------------------
  public async saveBackupRecord(input: {
    fileId: string;
    filename: string;
    sizeBytes: number;
    trigger: 'manual' | 'scheduled';
    includesVoice: boolean;
    createdByName: BilingualText;
  }): Promise<BackupRecordItem> {
    const now = new Date().toISOString();
    if (!this.usingMongo) {
      const rec: BackupRecordItem = { id: makeId(), ...input, createdAt: now };
      this.memBackups.unshift(rec);
      return rec;
    }
    const doc = await BackupRecordModel.create(input);
    return {
      id: toId(doc),
      fileId: String(doc.fileId),
      filename: String(doc.filename),
      sizeBytes: Number(doc.sizeBytes || 0),
      trigger: (doc.trigger as 'manual' | 'scheduled') || 'manual',
      includesVoice: Boolean(doc.includesVoice),
      createdByName: (doc.createdByName as BilingualText) || { ar: 'النظام', en: 'System' },
      createdAt: doc.createdAt.toISOString(),
    };
  }

  public async listBackupRecords(): Promise<BackupRecordItem[]> {
    if (!this.usingMongo) {
      return [...this.memBackups].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    const docs = await BackupRecordModel.find().sort({ createdAt: -1 }).limit(50).lean();
    return docs.map((d) => ({
      id: toId(d),
      fileId: String(d.fileId),
      filename: String(d.filename),
      sizeBytes: Number(d.sizeBytes || 0),
      trigger: (d.trigger as 'manual' | 'scheduled') || 'manual',
      includesVoice: Boolean(d.includesVoice),
      createdByName: (d.createdByName as BilingualText) || { ar: 'النظام', en: 'System' },
      createdAt: d.createdAt ? new Date(d.createdAt as string | Date).toISOString() : new Date().toISOString(),
    }));
  }

  public async pruneOldScheduledBackups(retentionCount: number): Promise<number> {
    const all = await this.listBackupRecords();
    const scheduled = all.filter((b) => b.trigger === 'scheduled');
    if (scheduled.length <= retentionCount) return 0;
    const toRemove = scheduled.slice(retentionCount);
    for (const b of toRemove) {
      await dbStore.deletePrivateFile(b.fileId);
      if (!this.usingMongo) {
        this.memBackups = this.memBackups.filter((x) => x.id !== b.id);
      } else if (mongoose.isValidObjectId(b.id)) {
        await BackupRecordModel.deleteOne({ _id: b.id });
      }
    }
    return toRemove.length;
  }
}

export const extensionsStore = new ExtensionsStore();
