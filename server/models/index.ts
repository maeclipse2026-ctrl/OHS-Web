import mongoose, { Schema } from 'mongoose';

const BilingualOptionalSchema = new Schema(
  {
    ar: { type: String, default: '' },
    en: { type: String, default: '' },
  },
  { _id: false }
);

const BilingualRequiredSchema = new Schema(
  {
    ar: { type: String, required: true },
    en: { type: String, required: true },
  },
  { _id: false }
);

// 1. Registered Students (minimal personal data: name, grade, section only)
const UserSchema = new Schema(
  {
    nameAr: { type: String, default: '' },
    nameEn: { type: String, default: '' },
    normalizedNameAr: { type: String, index: true, default: '' },
    normalizedNameEn: { type: String, index: true, default: '' },
    grade: { type: String, default: 'الثاني' },
    section: { type: String, enum: ['A', 'B', 'C'], required: true, index: true },
    activeSessionId: { type: String, default: null },
    lastActiveAt: { type: Date, default: Date.now },
    mutedUntil: { type: Date, default: null },
    muteReason: { type: BilingualOptionalSchema, default: () => ({ ar: '', en: '' }) },
    lastSeenSections: {
      assignments: { type: Date, default: null },
      news: { type: Date, default: null },
      schedule: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

// 2. Admins & Owner
const AdminSchema = new Schema(
  {
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['owner', 'admin'], required: true, default: 'admin' },
    displayName: { type: BilingualRequiredSchema, required: true },
    permissions: {
      assignments: { type: Boolean, default: false },
      news: { type: Boolean, default: false },
      newsCategories: { type: Boolean, default: false },
      exams: { type: Boolean, default: false },
      teachers: { type: Boolean, default: false },
      notifications: { type: Boolean, default: false },
      loginRequests: { type: Boolean, default: false },
      users: { type: Boolean, default: false },
      comments: { type: Boolean, default: false },
      statistics: { type: Boolean, default: false },
      scheduled: { type: Boolean, default: false },
    },
    failedAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
  },
  { timestamps: true }
);

// 3. Login Requests (duplicate-name active-session protection)
const LoginRequestSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    requestedName: { type: String, required: true },
    normalizedName: { type: String, required: true, index: true },
    section: { type: String, enum: ['A', 'B', 'C'], required: true },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
    claimToken: { type: String, default: null },
    signOutOtherDevice: { type: Boolean, default: false },
    reviewedByAdminId: { type: Schema.Types.ObjectId, ref: 'Admin', default: null },
    reviewedByName: { type: BilingualOptionalSchema, default: null },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// 4. Assignments (with draft & scheduled publishing support)
const AssignmentSchema = new Schema(
  {
    date: { type: String, required: true, index: true }, // YYYY-MM-DD
    weekday: { type: String, enum: ['sun', 'mon', 'tue', 'wed', 'thu'], required: true },
    section: { type: String, enum: ['A', 'B', 'C'], required: true, index: true },
    period: { type: Number, min: 1, max: 6, required: true },
    subjectId: { type: String, required: true, index: true },
    text: { type: BilingualOptionalSchema, required: true },
    searchNormalized: { type: String, index: true, default: '' },
    dueDate: { type: String, default: '' },
    attachmentUrl: { type: String, default: '' },
    attachmentName: { type: String, default: '' },
    attachmentType: { type: String, default: '' },
    status: { type: String, enum: ['published', 'draft', 'scheduled'], default: 'published', index: true },
    scheduledFor: { type: Date, default: null, index: true },
    createdByAdminId: { type: Schema.Types.ObjectId, ref: 'Admin' },
    createdByName: { type: BilingualOptionalSchema },
  },
  { timestamps: true }
);
AssignmentSchema.index({ date: -1, section: 1, period: 1 }, { unique: true });

// 5. News Categories
const NewsCategorySchema = new Schema(
  {
    name: { type: BilingualRequiredSchema, required: true },
    color: { type: String, default: '#1D4ED8' },
    order: { type: Number, default: 0, index: true },
  },
  { timestamps: true }
);

// 6. News Articles (with draft & scheduled publishing support)
const NewsSchema = new Schema(
  {
    categoryId: { type: String, required: true, index: true },
    title: { type: BilingualOptionalSchema, required: true },
    body: { type: BilingualOptionalSchema, required: true },
    searchNormalized: { type: String, index: true, default: '' },
    imageUrl: { type: String, default: '' },
    pinned: { type: Boolean, default: false, index: true },
    status: { type: String, enum: ['published', 'draft', 'scheduled'], default: 'published', index: true },
    scheduledFor: { type: Date, default: null, index: true },
    publishedAt: { type: Date, default: Date.now, index: true },
    createdByAdminId: { type: Schema.Types.ObjectId, ref: 'Admin' },
    createdByName: { type: BilingualOptionalSchema },
  },
  { timestamps: true }
);
NewsSchema.index({ status: 1, pinned: -1, publishedAt: -1 });

// 7. Exam Schedule (with draft & scheduled publishing support)
const ExamSchema = new Schema(
  {
    subjectId: { type: String, required: true, index: true },
    sections: { type: [String], enum: ['A', 'B', 'C'], required: true },
    date: { type: String, required: true, index: true }, // YYYY-MM-DD
    time: { type: String, default: '' },
    notes: { type: BilingualOptionalSchema, default: () => ({ ar: '', en: '' }) },
    status: { type: String, enum: ['published', 'draft', 'scheduled'], default: 'published', index: true },
    scheduledFor: { type: Date, default: null, index: true },
    createdByAdminId: { type: Schema.Types.ObjectId, ref: 'Admin' },
  },
  { timestamps: true }
);

// 8. Weekly Schedule Teachers (optional teacher name per fixed period)
const TeacherSchema = new Schema(
  {
    section: { type: String, enum: ['A', 'B', 'C'], required: true },
    day: { type: String, enum: ['sun', 'mon', 'tue', 'wed', 'thu'], required: true },
    period: { type: Number, min: 1, max: 6, required: true },
    teacherName: { type: BilingualOptionalSchema, default: () => ({ ar: '', en: '' }) },
  },
  { timestamps: true }
);
TeacherSchema.index({ section: 1, day: 1, period: 1 }, { unique: true });

// 9. Top Notification Bar Notifications (with draft & scheduled support)
const NotificationSchema = new Schema(
  {
    message: { type: BilingualOptionalSchema, required: true },
    severity: { type: String, enum: ['info', 'success', 'warning', 'urgent'], default: 'info' },
    targetType: { type: String, enum: ['everyone', 'section', 'user'], default: 'everyone', index: true },
    targetSection: { type: String, enum: ['A', 'B', 'C', null], default: null },
    targetUserId: { type: String, default: null, index: true },
    targetUserLabel: { type: String, default: '' },
    startAt: { type: Date, default: null },
    endAt: { type: Date, default: null },
    active: { type: Boolean, default: true, index: true },
    status: { type: String, enum: ['published', 'draft', 'scheduled'], default: 'published', index: true },
    scheduledFor: { type: Date, default: null, index: true },
    createdByAdminId: { type: Schema.Types.ObjectId, ref: 'Admin' },
  },
  { timestamps: true }
);

// 10. Notification Dismissals
const NotificationDismissalSchema = new Schema(
  {
    notificationId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
  },
  { timestamps: true }
);
NotificationDismissalSchema.index({ notificationId: 1, userId: 1 }, { unique: true });

// 11. Activity Log (STRICTLY READ-ONLY / APPEND-ONLY)
const ActivityLogSchema = new Schema(
  {
    adminId: { type: String, default: '' },
    adminName: { type: BilingualOptionalSchema, required: true },
    action: {
      type: String,
      enum: [
        'created',
        'edited',
        'deleted',
        'approved',
        'rejected',
        'promoted',
        'removed',
        'logged_in',
        'failed_login',
        'owner_setup',
        'claimed',
        'replied',
        'closed',
        'reopened',
        'muted',
        'published_scheduled',
        'backup_created',
        'backup_restored',
      ],
      required: true,
      index: true,
    },
    itemType: { type: String, required: true, index: true },
    description: { type: BilingualOptionalSchema, required: true },
    createdAt: { type: Date, default: Date.now, immutable: true, index: true },
  },
  { versionKey: false }
);

const blockMutation = function (this: unknown, next: (err?: Error) => void) {
  next(new Error('ActivityLog is strictly read-only and cannot be modified or deleted.'));
};

ActivityLogSchema.pre('updateOne', blockMutation as never);
ActivityLogSchema.pre('updateMany', blockMutation as never);
ActivityLogSchema.pre('findOneAndUpdate', blockMutation as never);
ActivityLogSchema.pre('replaceOne', blockMutation as never);
ActivityLogSchema.pre('deleteOne', blockMutation as never);
ActivityLogSchema.pre('deleteMany', blockMutation as never);
ActivityLogSchema.pre('findOneAndDelete', blockMutation as never);

// 12. Site Settings (singleton document)
const PaletteSchema = new Schema(
  {
    primary: String,
    secondary: String,
    accent: String,
    background: String,
    surface: String,
    text: String,
    success: String,
    warning: String,
    danger: String,
  },
  { _id: false }
);

const SettingsSchema = new Schema(
  {
    singletonKey: { type: String, unique: true, default: 'site_settings' },
    schoolName: { type: BilingualRequiredSchema, required: true },
    ownerName: { type: BilingualRequiredSchema, required: true },
    footerText: { type: BilingualOptionalSchema, default: () => ({ ar: '', en: '' }) },
    defaultLanguage: { type: String, enum: ['ar', 'en'], default: 'ar' },
    logoUrl: { type: String, required: true },
    extractedPalette: {
      light: PaletteSchema,
      dark: PaletteSchema,
    },
    palette: {
      light: PaletteSchema,
      dark: PaletteSchema,
    },
  },
  { timestamps: true }
);

// 13. Private Comments Conversations
const CommentThreadSchema = new Schema(
  {
    targetType: { type: String, enum: ['assignment', 'news'], required: true, index: true },
    targetId: { type: String, required: true, index: true },
    targetMeta: {
      date: { type: String, default: '' },
      section: { type: String, default: '' },
      subjectId: { type: String, default: '' },
      period: { type: Number, default: 0 },
      titleAr: { type: String, default: '' },
      titleEn: { type: String, default: '' },
    },
    studentId: { type: String, required: true, index: true },
    studentSnapshot: {
      nameAr: { type: String, default: '' },
      nameEn: { type: String, default: '' },
      grade: { type: String, default: 'الثاني' },
      section: { type: String, enum: ['A', 'B', 'C'], required: true },
    },
    status: { type: String, enum: ['open', 'closed'], default: 'open', index: true },
    claimedByAdminId: { type: String, default: null },
    claimedByName: { type: BilingualOptionalSchema, default: null },
    claimExpiresAt: { type: Date, default: null },
    unreadByAdmin: { type: Boolean, default: true, index: true },
    unreadByStudent: { type: Boolean, default: false, index: true },
    flagged: { type: Boolean, default: false, index: true },
    lastMessageAt: { type: Date, default: Date.now, index: true },
    lastMessagePreview: { type: String, default: '' },
  },
  { timestamps: true }
);
CommentThreadSchema.index({ studentId: 1, targetType: 1, targetId: 1 }, { unique: true });
CommentThreadSchema.index({ status: 1, lastMessageAt: -1 });
CommentThreadSchema.index({ unreadByAdmin: 1, lastMessageAt: -1 });

// 14. Private Comment Messages (text or voice)
const CommentMessageSchema = new Schema(
  {
    threadId: { type: String, required: true, index: true },
    authorRole: { type: String, enum: ['student', 'admin'], required: true },
    authorId: { type: String, required: true, index: true },
    adminDisplayName: { type: BilingualOptionalSchema, default: null },
    kind: { type: String, enum: ['text', 'voice'], required: true },
    text: { type: String, default: '' },
    audioFileId: { type: String, default: '' },
    audioDurationSec: { type: Number, default: 0 },
    audioMimeType: { type: String, default: '' },
    flagged: { type: Boolean, default: false, index: true },
    flagReason: { type: String, default: '' },
    deleted: { type: Boolean, default: false },
    deletedByAdminId: { type: String, default: null },
    readByStudentAt: { type: Date, default: null },
  },
  { timestamps: true }
);
CommentMessageSchema.index({ threadId: 1, createdAt: 1 });
CommentMessageSchema.index({ audioFileId: 1, createdAt: 1 });

// 15. Student Assignment Completions (private to student; admins only see anonymous totals)
const AssignmentCompletionSchema = new Schema(
  {
    studentId: { type: String, required: true, index: true },
    assignmentId: { type: String, required: true, index: true },
    section: { type: String, enum: ['A', 'B', 'C'], required: true, index: true },
    date: { type: String, required: true, index: true },
    completedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
AssignmentCompletionSchema.index({ studentId: 1, assignmentId: 1 }, { unique: true });

// 16. Push Subscriptions (Web Push VAPID & Expo Mobile Push)
const PushSubscriptionSchema = new Schema(
  {
    userId: { type: String, default: null, index: true },
    deviceId: { type: String, required: true, unique: true },
    channel: { type: String, enum: ['web', 'expo'], required: true },
    webSubscription: {
      endpoint: { type: String, default: '' },
      keys: {
        p256dh: { type: String, default: '' },
        auth: { type: String, default: '' },
      },
    },
    expoPushToken: { type: String, default: '' },
    section: { type: String, enum: ['A', 'B', 'C', null], default: null, index: true },
    prefs: {
      enabled: { type: Boolean, default: false },
      assignments: { type: Boolean, default: true },
      news: { type: Boolean, default: true },
      newsCategories: { type: [String], default: [] },
      examReminder: { type: Boolean, default: true },
      commentReplies: { type: Boolean, default: true },
      targeted: { type: Boolean, default: true },
      quietHoursEnabled: { type: Boolean, default: false },
      quietStart: { type: String, default: '22:00' },
      quietEnd: { type: String, default: '07:00' },
    },
  },
  { timestamps: true }
);

// 17. Anonymous View Statistics (zero PII)
const PageViewStatSchema = new Schema(
  {
    date: { type: String, required: true, index: true }, // YYYY-MM-DD
    itemType: { type: String, enum: ['assignment', 'news', 'schedule'], required: true, index: true },
    itemId: { type: String, required: true, index: true },
    section: { type: String, default: '' },
    titleAr: { type: String, default: '' },
    titleEn: { type: String, default: '' },
    count: { type: Number, default: 1 },
  },
  { timestamps: true }
);
PageViewStatSchema.index({ date: 1, itemType: 1, itemId: 1 }, { unique: true });

// 18. Revoked JWT Tokens (for immediate Bearer & cookie revocation on logout)
const RevokedTokenSchema = new Schema({
  jti: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
});

// 19. Automated & Manual Backup Records (Owner only)
const BackupRecordSchema = new Schema(
  {
    fileId: { type: String, required: true },
    filename: { type: String, required: true },
    sizeBytes: { type: Number, default: 0 },
    trigger: { type: String, enum: ['manual', 'scheduled'], default: 'manual' },
    includesVoice: { type: Boolean, default: false },
    createdByName: { type: BilingualOptionalSchema, default: () => ({ ar: 'النظام', en: 'System' }) },
  },
  { timestamps: true }
);

export const UserModel = mongoose.models.User || mongoose.model('User', UserSchema, 'users');
export const AdminModel = mongoose.models.Admin || mongoose.model('Admin', AdminSchema, 'admins');
export const LoginRequestModel =
  mongoose.models.LoginRequest || mongoose.model('LoginRequest', LoginRequestSchema, 'loginRequests');
export const AssignmentModel =
  mongoose.models.Assignment || mongoose.model('Assignment', AssignmentSchema, 'assignments');
export const NewsCategoryModel =
  mongoose.models.NewsCategory || mongoose.model('NewsCategory', NewsCategorySchema, 'newsCategories');
export const NewsModel = mongoose.models.News || mongoose.model('News', NewsSchema, 'news');
export const ExamModel = mongoose.models.Exam || mongoose.model('Exam', ExamSchema, 'exams');
export const TeacherModel = mongoose.models.Teacher || mongoose.model('Teacher', TeacherSchema, 'teachers');
export const NotificationModel =
  mongoose.models.Notification || mongoose.model('Notification', NotificationSchema, 'notifications');
export const NotificationDismissalModel =
  mongoose.models.NotificationDismissal ||
  mongoose.model('NotificationDismissal', NotificationDismissalSchema, 'notificationDismissals');
export const ActivityLogModel =
  mongoose.models.ActivityLog || mongoose.model('ActivityLog', ActivityLogSchema, 'activityLogs');
export const SettingsModel = mongoose.models.Settings || mongoose.model('Settings', SettingsSchema, 'settings');
export const CommentThreadModel =
  mongoose.models.CommentThread || mongoose.model('CommentThread', CommentThreadSchema, 'comments');
export const CommentMessageModel =
  mongoose.models.CommentMessage || mongoose.model('CommentMessage', CommentMessageSchema, 'commentMessages');
export const AssignmentCompletionModel =
  mongoose.models.AssignmentCompletion ||
  mongoose.model('AssignmentCompletion', AssignmentCompletionSchema, 'assignmentCompletions');
export const PushSubscriptionModel =
  mongoose.models.PushSubscription ||
  mongoose.model('PushSubscription', PushSubscriptionSchema, 'pushSubscriptions');
export const PageViewStatModel =
  mongoose.models.PageViewStat || mongoose.model('PageViewStat', PageViewStatSchema, 'pageViewStats');
export const RevokedTokenModel =
  mongoose.models.RevokedToken || mongoose.model('RevokedToken', RevokedTokenSchema, 'revokedTokens');
export const BackupRecordModel =
  mongoose.models.BackupRecord || mongoose.model('BackupRecord', BackupRecordSchema, 'backups');
