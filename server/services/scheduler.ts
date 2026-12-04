import * as cronNs from 'node-cron';
import { config } from '../config';
import { dbStore } from '../db/store';
import { extensionsStore } from '../db/extensionsStore';
import { getIO } from '../socket';
import { dispatchPushNotification } from './pushService';
import { buildBackupZipBuffer } from './backupService';
import { getTodayInTimezone } from '../utils/helpers';
import { SUBJECTS, type SectionId } from '../../shared/timetable.js';

const cron = (cronNs as unknown as { default?: typeof cronNs }).default || cronNs;

let started = false;

function addOneDay(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export async function runScheduledPublishSweep() {
  try {
    const res = await dbStore.publishDueScheduledContent();
    const total =
      res.assignments.length + res.news.length + res.exams.length + res.notifications.length;
    if (total === 0) return;

    for (const a of res.assignments) {
      getIO()?.to(`section:${a.section}`).emit('assignment:updated', a);
      const subj = SUBJECTS[a.subjectId as keyof typeof SUBJECTS];
      await dispatchPushNotification(
        { section: a.section },
        {
          titleAr: `واجب جديد: ${subj?.ar || a.subjectId}`,
          titleEn: `New Assignment: ${subj?.en || a.subjectId}`,
          bodyAr: a.text.ar || a.text.en,
          bodyEn: a.text.en || a.text.ar,
          url: `/assignments?section=${a.section}&date=${a.date}`,
          category: 'assignments',
        }
      );
      await dbStore.appendActivityLog({
        adminId: 'system',
        adminName: { ar: 'الجدولة التلقائية', en: 'Scheduled Publisher' },
        action: 'published_scheduled',
        itemType: 'assignment',
        description: {
          ar: `نشر واجب مجدول (${subj?.ar || a.subjectId} - شعبة ${a.section})`,
          en: `Published scheduled assignment (${subj?.en || a.subjectId} - Section ${a.section})`,
        },
      });
    }

    for (const n of res.news) {
      getIO()?.to('everyone').emit('news:created', n);
      await dispatchPushNotification(
        { everyone: true },
        {
          titleAr: n.title.ar || n.title.en,
          titleEn: n.title.en || n.title.ar,
          bodyAr: (n.body.ar || n.body.en).slice(0, 120),
          bodyEn: (n.body.en || n.body.ar).slice(0, 120),
          url: `/news/${n.id}`,
          category: 'news',
          newsCategoryId: n.categoryId,
        }
      );
      await dbStore.appendActivityLog({
        adminId: 'system',
        adminName: { ar: 'الجدولة التلقائية', en: 'Scheduled Publisher' },
        action: 'published_scheduled',
        itemType: 'news',
        description: {
          ar: `نشر خبر مجدول: ${n.title.ar || n.title.en}`,
          en: `Published scheduled news: ${n.title.en || n.title.ar}`,
        },
      });
    }

    for (const e of res.exams) {
      getIO()?.to('everyone').emit('exam:updated', e);
      await dbStore.appendActivityLog({
        adminId: 'system',
        adminName: { ar: 'الجدولة التلقائية', en: 'Scheduled Publisher' },
        action: 'published_scheduled',
        itemType: 'exam',
        description: {
          ar: `نشر امتحان مجدول (${e.subjectId} - ${e.date})`,
          en: `Published scheduled exam (${e.subjectId} - ${e.date})`,
        },
      });
    }

    for (const nf of res.notifications) {
      if (nf.targetType === 'everyone') getIO()?.to('everyone').emit('notification:updated', nf);
      else if (nf.targetType === 'section' && nf.targetSection) {
        getIO()?.to(`section:${nf.targetSection}`).emit('notification:updated', nf);
      } else if (nf.targetType === 'user' && nf.targetUserId) {
        getIO()?.to(`user:${nf.targetUserId}`).emit('notification:updated', nf);
      }
      await dispatchPushNotification(
        {
          everyone: nf.targetType === 'everyone',
          section: nf.targetSection || undefined,
          userId: nf.targetUserId || undefined,
        },
        {
          titleAr: 'تنبيه مدرسي جديد',
          titleEn: 'New School Alert',
          bodyAr: nf.message.ar || nf.message.en,
          bodyEn: nf.message.en || nf.message.ar,
          url: '/',
          category: 'targeted',
        }
      );
      await dbStore.appendActivityLog({
        adminId: 'system',
        adminName: { ar: 'الجدولة التلقائية', en: 'Scheduled Publisher' },
        action: 'published_scheduled',
        itemType: 'notification',
        description: {
          ar: `نشر تنبيه مجدول`,
          en: `Published scheduled notification`,
        },
      });
    }
  } catch (err) {
    console.error('Scheduled publish sweep error:', err);
  }
}

export async function runEveningExamReminders() {
  try {
    const today = getTodayInTimezone(config.appTimezone);
    const tomorrow = addOneDay(today);
    const exams = await dbStore.listExams();
    const tomorrowExams = exams.filter((e) => e.date === tomorrow);
    for (const ex of tomorrowExams) {
      const subj = SUBJECTS[ex.subjectId as keyof typeof SUBJECTS];
      for (const sec of ex.sections as SectionId[]) {
        await dispatchPushNotification(
          { section: sec },
          {
            titleAr: `تذكير بامتحان الغد: ${subj?.ar || ex.subjectId}`,
            titleEn: `Tomorrow's Exam Reminder: ${subj?.en || ex.subjectId}`,
            bodyAr: `موعد الامتحان غداً (${ex.date})${ex.time ? ` الساعة ${ex.time}` : ''}. بالتوفيق!`,
            bodyEn: `Exam scheduled tomorrow (${ex.date})${ex.time ? ` at ${ex.time}` : ''}. Good luck!`,
            url: '/schedule?tab=exams',
            category: 'examReminder',
          }
        );
      }
    }
  } catch (err) {
    console.error('Exam reminder job error:', err);
  }
}

export async function runVoiceRetentionCleanup() {
  if (config.voiceRetentionDays <= 0) return;
  try {
    const removed = await extensionsStore.cleanupExpiredVoiceFiles(config.voiceRetentionDays);
    if (removed > 0) {
      console.log(`Voice retention cleanup removed ${removed} expired voice file(s).`);
    }
  } catch (err) {
    console.error('Voice retention cleanup error:', err);
  }
}

export async function runScheduledBackup() {
  if (!config.backupEnabled) return;
  try {
    const { buffer, filename } = await buildBackupZipBuffer({ includeVoice: false });
    const fileId = await dbStore.savePrivateFile(buffer, filename, 'application/zip');
    await extensionsStore.saveBackupRecord({
      fileId,
      filename,
      sizeBytes: buffer.length,
      trigger: 'scheduled',
      includesVoice: false,
      createdByName: { ar: 'النسخ الاحتياطي التلقائي', en: 'Automatic Backup' },
    });
    await extensionsStore.pruneOldScheduledBackups(config.backupRetentionCount);
    await dbStore.appendActivityLog({
      adminId: 'system',
      adminName: { ar: 'النسخ الاحتياطي التلقائي', en: 'Automatic Backup' },
      action: 'backup_created',
      itemType: 'backup',
      description: {
        ar: `إنشاء نسخة احتياطية أسبوعية تلقائية (${filename})`,
        en: `Created weekly automatic backup (${filename})`,
      },
    });
  } catch (err) {
    console.error('Scheduled backup job error:', err);
  }
}

export function startScheduledJobs() {
  if (started || process.env.NODE_ENV === 'test') return;
  started = true;

  // Every minute: publish any due scheduled assignments, news, exams, or notifications
  cron.schedule('* * * * *', () => {
    void runScheduledPublishSweep();
  });

  // Every evening at 18:00 in APP_TIMEZONE: exam reminders for tomorrow
  cron.schedule(
    '0 18 * * *',
    () => {
      void runEveningExamReminders();
    },
    { timezone: config.appTimezone }
  );

  // Every day at 03:00 in APP_TIMEZONE: delete expired voice messages older than VOICE_RETENTION_DAYS
  cron.schedule(
    '0 3 * * *',
    () => {
      void runVoiceRetentionCleanup();
    },
    { timezone: config.appTimezone }
  );

  // Every Sunday at 02:00 in APP_TIMEZONE: optional automatic weekly ZIP backup
  cron.schedule(
    '0 2 * * 0',
    () => {
      void runScheduledBackup();
    },
    { timezone: config.appTimezone }
  );
}
