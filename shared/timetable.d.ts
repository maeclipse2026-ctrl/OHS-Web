export type SectionId = 'A' | 'B' | 'C';
export type SchoolDayKey = 'sun' | 'mon' | 'tue' | 'wed' | 'thu';
export type DayKey = SchoolDayKey | 'fri' | 'sat';
export type SubjectId =
  | 'ARABIC'
  | 'PHYSICS'
  | 'BIOLOGY'
  | 'ISLAMIC'
  | 'ART'
  | 'CHEMISTRY'
  | 'MATH'
  | 'SOCIAL'
  | 'PE'
  | 'ENGLISH'
  | 'ETHICS'
  | 'COMPUTER'
  | 'FRENCH';

export interface SubjectInfo {
  id: SubjectId;
  ar: string;
  en: string;
  accent: string;
}

export interface DayLesson {
  period: number;
  subjectId: SubjectId;
  subject: SubjectInfo;
}

export const SECTIONS: SectionId[];
export const SECTION_LABELS: Record<SectionId, { ar: string; en: string; shortAr: string; shortEn: string }>;
export const SCHOOL_DAYS: SchoolDayKey[];
export const WEEKEND_DAYS: ('fri' | 'sat')[];
export const ALL_DAYS: DayKey[];
export const DAY_LABELS: Record<DayKey, { ar: string; en: string; shortAr: string; shortEn: string }>;
export const SUBJECTS: Record<SubjectId, SubjectInfo>;
export const SUBJECT_LIST: SubjectInfo[];
export const TIMETABLE: Record<SectionId, Record<SchoolDayKey, SubjectId[]>>;

export function getDayLessons(section: SectionId, dayKey: DayKey): DayLesson[] | null;
export function weekdayIndexToKey(dayIndex: number): DayKey;
export function validateTimetable(): boolean;
