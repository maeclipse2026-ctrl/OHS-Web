import { normalizeArabic } from './helpers';

const EN_BAD_WORDS = [
  'fuck',
  'shit',
  'bitch',
  'bastard',
  'asshole',
  'idiot',
  'stupid',
  'dumb',
  'moron',
  'shut up',
  'loser',
  'kill yourself',
  'crap',
  'slut',
  'whore',
];

const AR_BAD_WORDS = [
  'حمار',
  'غبي',
  'كلب',
  'تافه',
  'سافل',
  'حقير',
  'لعنة',
  'اخرس',
  'احمق',
  'منحط',
  'قذر',
  'وقح',
  'بليد',
  'زفت',
].map((w) => normalizeArabic(w));

export interface ModerationResult {
  flagged: boolean;
  reason: string;
}

/**
 * Flags profanity or spam in Arabic & English without silently deleting the student's message.
 * Admins see a clear flag indicator in the Comments Inbox.
 */
export function checkMessageModeration(text: string): ModerationResult {
  const raw = (text || '').trim();
  if (!raw) return { flagged: false, reason: '' };

  const normalized = normalizeArabic(raw);

  for (const word of EN_BAD_WORDS) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(raw)) {
      return { flagged: true, reason: 'Inappropriate language detected' };
    }
  }

  for (const word of AR_BAD_WORDS) {
    if (word && normalized.includes(word)) {
      return { flagged: true, reason: 'Inappropriate language detected' };
    }
  }

  // Repeated character flood (e.g., "aaaaaaaaaaaa" or "!!!!!!!" 10+ times)
  if (/(.)\1{9,}/u.test(raw)) {
    return { flagged: true, reason: 'Repeated character spam' };
  }

  // Excessive external links (2+ URLs)
  const urls = raw.match(/https?:\/\/\S+|www\.\S+/gi) || [];
  if (urls.length >= 2) {
    return { flagged: true, reason: 'Multiple external links (possible spam)' };
  }

  // Mostly uppercase shouting (English, >= 25 letters)
  const latinLetters = raw.match(/[A-Za-z]/g) || [];
  if (latinLetters.length >= 25) {
    const upperCount = (raw.match(/[A-Z]/g) || []).length;
    if (upperCount / latinLetters.length > 0.85) {
      return { flagged: true, reason: 'Excessive uppercase text' };
    }
  }

  return { flagged: false, reason: '' };
}

export type DueBadgeStatus = 'overdue' | 'due_today' | 'due_tomorrow' | 'upcoming' | 'none';

/**
 * Computes assignment due-date urgency relative to `todayStr` (YYYY-MM-DD in APP_TIMEZONE).
 */
export function getDueBadgeStatus(dueDate: string | undefined | null, todayStr: string): DueBadgeStatus {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return 'none';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(todayStr)) return 'none';
  const [dy, dm, dd] = dueDate.split('-').map(Number);
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const diffDays = Math.round(
    (Date.UTC(dy, dm - 1, dd) - Date.UTC(ty, tm - 1, td)) / (24 * 60 * 60 * 1000)
  );
  if (diffDays < 0) return 'overdue';
  if (diffDays === 0) return 'due_today';
  if (diffDays === 1) return 'due_tomorrow';
  return 'upcoming';
}

/**
 * Checks whether a given HH:MM time (in APP_TIMEZONE) falls inside quiet hours.
 */
export function isWithinQuietHours(currentHHMM: string, quietStart: string, quietEnd: string): boolean {
  const toMin = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return -1;
    return h * 60 + m;
  };
  const now = toMin(currentHHMM);
  const start = toMin(quietStart);
  const end = toMin(quietEnd);
  if (now < 0 || start < 0 || end < 0 || start === end) return false;
  if (start < end) {
    return now >= start && now < end;
  }
  // Spans midnight (e.g., 22:00 to 07:00)
  return now >= start || now < end;
}

/**
 * Safely encodes a value for CSV export (mitigates spreadsheet formula injection too).
 */
export function csvEscape(value: unknown): string {
  let str = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
