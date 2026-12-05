import * as archiverNs from 'archiver';
import { PassThrough } from 'stream';
import { z } from 'zod';
import { dbStore, type BilingualText } from '../db/store';
import { extensionsStore } from '../db/extensionsStore';
import { csvEscape } from '../utils/moderation';

function toCsv(headers: string[], rows: unknown[][]): string {
  const headLine = headers.map(csvEscape).join(',');
  const bodyLines = rows.map((r) => r.map(csvEscape).join(','));
  return `\uFEFF${[headLine, ...bodyLines].join('\r\n')}\r\n`;
}

export async function buildBackupZipBuffer(options: { includeVoice?: boolean } = {}): Promise<{
  buffer: Buffer;
  filename: string;
}> {
  const [settings, assignmentsRes, news, categories, exams, teachers, users, activityRes] = await Promise.all([
    dbStore.getSettings(),
    dbStore.searchAssignments({ includeUnpublished: true, limit: 50 }),
    dbStore.listNews({ includeUnpublished: true, limit: 500 }),
    dbStore.listNewsCategories(),
    dbStore.listExams({ includeUnpublished: true }),
    dbStore.listTeachers(),
    dbStore.listUsers(),
    dbStore.listActivityLogs({ limit: 50 }),
  ]);

  // Minimal user list ONLY (never passwords, sessions, tokens, or private comments)
  const minimalUsers = users.map((u) => ({
    id: u.id,
    nameAr: u.nameAr,
    nameEn: u.nameEn,
    grade: u.grade,
    section: u.section,
    createdAt: u.createdAt,
  }));

  const snapshot = {
    exportedAt: new Date().toISOString(),
    version: 1,
    settings,
    categories,
    assignments: assignmentsRes.items,
    news,
    exams,
    teachers,
    users: minimalUsers,
    activityLogs: activityRes.items,
  };

  type ZipArchiveCtor = new (options?: { zlib?: { level?: number } }) => archiverNs.Archiver;
  type LegacyArchiverFn = (format: 'zip', options?: { zlib?: { level?: number } }) => archiverNs.Archiver;
  const ns = archiverNs as unknown as {
    ZipArchive?: ZipArchiveCtor;
    default?: LegacyArchiverFn;
  };
  const archive = ns.ZipArchive
    ? new ns.ZipArchive({ zlib: { level: 9 } })
    : ns.default!('zip', { zlib: { level: 9 } });
  const stream = new PassThrough();
  const chunks: Buffer[] = [];

  const done = new Promise<Buffer>((resolve, reject) => {
    stream.on('data', (chunk: Buffer) => chunks.push(chunk));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
    archive.on('error', reject);
  });

  archive.pipe(stream);

  // JSON files
  archive.append(JSON.stringify(snapshot, null, 2), { name: 'json/backup-full.json' });
  archive.append(JSON.stringify(assignmentsRes.items, null, 2), { name: 'json/assignments.json' });
  archive.append(JSON.stringify(news, null, 2), { name: 'json/news.json' });
  archive.append(JSON.stringify(exams, null, 2), { name: 'json/exams.json' });
  archive.append(JSON.stringify(categories, null, 2), { name: 'json/categories.json' });
  archive.append(JSON.stringify(teachers, null, 2), { name: 'json/teachers.json' });
  archive.append(JSON.stringify(minimalUsers, null, 2), { name: 'json/users-minimal.json' });
  archive.append(JSON.stringify(activityRes.items, null, 2), { name: 'json/activity-log.json' });

  // CSV files
  archive.append(
    toCsv(
      ['id', 'date', 'section', 'period', 'subjectId', 'textAr', 'textEn', 'dueDate', 'status'],
      assignmentsRes.items.map((a) => [
        a.id,
        a.date,
        a.section,
        a.period,
        a.subjectId,
        a.text.ar,
        a.text.en,
        a.dueDate,
        a.status || 'published',
      ])
    ),
    { name: 'csv/assignments.csv' }
  );

  archive.append(
    toCsv(
      ['id', 'categoryId', 'titleAr', 'titleEn', 'pinned', 'status', 'publishedAt'],
      news.map((n) => [n.id, n.categoryId, n.title.ar, n.title.en, n.pinned, n.status || 'published', n.publishedAt])
    ),
    { name: 'csv/news.csv' }
  );

  archive.append(
    toCsv(
      ['id', 'subjectId', 'sections', 'date', 'time', 'notesAr', 'notesEn', 'status'],
      exams.map((e) => [
        e.id,
        e.subjectId,
        e.sections.join('|'),
        e.date,
        e.time,
        e.notes.ar,
        e.notes.en,
        e.status || 'published',
      ])
    ),
    { name: 'csv/exams.csv' }
  );

  archive.append(
    toCsv(
      ['id', 'nameAr', 'nameEn', 'color', 'order'],
      categories.map((c) => [c.id, c.name.ar, c.name.en, c.color, c.order])
    ),
    { name: 'csv/categories.csv' }
  );

  archive.append(
    toCsv(
      ['id', 'nameAr', 'nameEn', 'grade', 'section', 'createdAt'],
      minimalUsers.map((u) => [u.id, u.nameAr, u.nameEn, u.grade, u.section, u.createdAt])
    ),
    { name: 'csv/users-minimal.csv' }
  );

  archive.append(
    toCsv(
      ['id', 'adminNameAr', 'adminNameEn', 'action', 'itemType', 'descriptionAr', 'descriptionEn', 'createdAt'],
      activityRes.items.map((l) => [
        l.id,
        l.adminName.ar,
        l.adminName.en,
        l.action,
        l.itemType,
        l.description.ar,
        l.description.en,
        l.createdAt,
      ])
    ),
    { name: 'csv/activity-log.csv' }
  );

  // Optional voice files (Owner explicitly opts in)
  if (options.includeVoice) {
    const voiceIds = await extensionsStore.listAllVoiceFileIds();
    for (const fileId of voiceIds) {
      const file = await dbStore.getPrivateFile(fileId);
      if (file) {
        archive.append(file.buffer, { name: `voice/${fileId}-${file.filename}` });
      }
    }
  }

  await archive.finalize();
  const buffer = await done;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return {
    buffer,
    filename: `school-backup-${stamp}.zip`,
  };
}

const restoreSchema = z.object({
  version: z.number().optional(),
  categories: z
    .array(
      z.object({
        name: z.object({ ar: z.string(), en: z.string() }),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#1D4ED8'),
        order: z.number().int().optional(),
      })
    )
    .optional(),
  exams: z
    .array(
      z.object({
        subjectId: z.string().min(1),
        sections: z.array(z.enum(['A', 'B', 'C'])).min(1),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        time: z.string().optional().default(''),
        notes: z.object({ ar: z.string(), en: z.string() }).optional(),
      })
    )
    .optional(),
  teachers: z
    .array(
      z.object({
        section: z.enum(['A', 'B', 'C']),
        day: z.enum(['sun', 'mon', 'tue', 'wed', 'thu']),
        period: z.number().int().min(1).max(6),
        teacherName: z.object({ ar: z.string(), en: z.string() }),
      })
    )
    .optional(),
});

/**
 * Safely validates and restores non-destructive school content (categories, exams, teachers)
 * from a previously exported JSON backup without ever modifying admin passwords or Activity Logs.
 */
export async function restoreFromBackupJson(
  rawPayload: unknown,
  actorName: BilingualText,
  actorId: string
): Promise<{ restoredCategories: number; restoredExams: number; restoredTeachers: number }> {
  const parsed = restoreSchema.safeParse(rawPayload);
  if (!parsed.success) {
    throw new Error('Invalid backup JSON structure.');
  }

  let restoredCategories = 0;
  let restoredExams = 0;
  let restoredTeachers = 0;

  if (parsed.data.categories) {
    const existing = await dbStore.listNewsCategories();
    for (const c of parsed.data.categories) {
      const exists = existing.some((e) => e.name.ar === c.name.ar && e.name.en === c.name.en);
      if (!exists) {
        await dbStore.createNewsCategory({ name: c.name, color: c.color, order: c.order });
        restoredCategories++;
      }
    }
  }

  if (parsed.data.teachers) {
    for (const t of parsed.data.teachers) {
      await dbStore.upsertTeacher(t);
      restoredTeachers++;
    }
  }

  if (parsed.data.exams) {
    const existingExams = await dbStore.listExams({ includeUnpublished: true });
    for (const ex of parsed.data.exams) {
      const exists = existingExams.some(
        (e) => e.subjectId === ex.subjectId && e.date === ex.date && e.time === ex.time
      );
      if (!exists) {
        await dbStore.createExam({
          subjectId: ex.subjectId,
          sections: ex.sections,
          date: ex.date,
          time: ex.time,
          notes: ex.notes || { ar: '', en: '' },
          createdByAdminId: actorId,
        });
        restoredExams++;
      }
    }
  }

  await dbStore.appendActivityLog({
    adminId: actorId,
    adminName: actorName,
    action: 'backup_restored',
    itemType: 'backup',
    description: {
      ar: `استعادة نسخة احتياطية (${restoredCategories} فئة، ${restoredExams} امتحان، ${restoredTeachers} معلم)`,
      en: `Restored backup (${restoredCategories} categories, ${restoredExams} exams, ${restoredTeachers} teachers)`,
    },
  });

  return { restoredCategories, restoredExams, restoredTeachers };
}
