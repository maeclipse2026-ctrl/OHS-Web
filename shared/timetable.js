/**
 * Fixed Weekly Timetable for Grade 2 (الثاني) - Sections A, B, C.
 * Shared by both client and server. Never editable in the UI.
 */

export const SECTIONS = ['A', 'B', 'C'];

export const SECTION_LABELS = {
  A: { ar: 'الثاني أ', en: 'Grade 2 - A', shortAr: 'أ', shortEn: 'A' },
  B: { ar: 'الثاني ب', en: 'Grade 2 - B', shortAr: 'ب', shortEn: 'B' },
  C: { ar: 'الثاني ج', en: 'Grade 2 - C', shortAr: 'ج', shortEn: 'C' },
};

export const SCHOOL_DAYS = ['sun', 'mon', 'tue', 'wed', 'thu'];
export const WEEKEND_DAYS = ['fri', 'sat'];
export const ALL_DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export const DAY_LABELS = {
  sun: { ar: 'الأحد', en: 'Sunday', shortAr: 'أحد', shortEn: 'Sun' },
  mon: { ar: 'الإثنين', en: 'Monday', shortAr: 'إثنين', shortEn: 'Mon' },
  tue: { ar: 'الثلاثاء', en: 'Tuesday', shortAr: 'ثلاثاء', shortEn: 'Tue' },
  wed: { ar: 'الأربعاء', en: 'Wednesday', shortAr: 'أربعاء', shortEn: 'Wed' },
  thu: { ar: 'الخميس', en: 'Thursday', shortAr: 'خميس', shortEn: 'Thu' },
  fri: { ar: 'الجمعة', en: 'Friday', shortAr: 'جمعة', shortEn: 'Fri' },
  sat: { ar: 'السبت', en: 'Saturday', shortAr: 'سبت', shortEn: 'Sat' },
};

export const SUBJECTS = {
  ARABIC: { id: 'ARABIC', ar: 'عربي', en: 'Arabic', accent: '#7A4B2A' },
  PHYSICS: { id: 'PHYSICS', ar: 'فيزياء', en: 'Physics', accent: '#0C74C9' },
  BIOLOGY: { id: 'BIOLOGY', ar: 'احياء', en: 'Biology', accent: '#238641' },
  ISLAMIC: { id: 'ISLAMIC', ar: 'اسلامية', en: 'Islamic Studies', accent: '#D4A017' },
  ART: { id: 'ART', ar: 'فنية', en: 'Art', accent: '#CC217E' },
  CHEMISTRY: { id: 'CHEMISTRY', ar: 'كيمياء', en: 'Chemistry', accent: '#7335E8' },
  MATH: { id: 'MATH', ar: 'رياضيات', en: 'Mathematics', accent: '#F76707' },
  SOCIAL: { id: 'SOCIAL', ar: 'اجتماعيات', en: 'Social Studies', accent: '#0A8282' },
  PE: { id: 'PE', ar: 'رياضة', en: 'Physical Education', accent: '#D92626' },
  ENGLISH: { id: 'ENGLISH', ar: 'E', en: 'English', accent: '#2230B8' },
  ETHICS: { id: 'ETHICS', ar: 'اخلاقية', en: 'Ethics', accent: '#8E1F4B' },
  COMPUTER: { id: 'COMPUTER', ar: 'حاسوب', en: 'Computer', accent: '#475569' },
  FRENCH: { id: 'FRENCH', ar: 'فرنسي', en: 'French', accent: '#B7D63A' },
};

export const SUBJECT_LIST = Object.values(SUBJECTS);

export const TIMETABLE = {
  A: {
    sun: ['ARABIC', 'PHYSICS', 'BIOLOGY', 'ISLAMIC', 'ART', 'CHEMISTRY'],
    mon: ['MATH', 'SOCIAL', 'PHYSICS', 'ARABIC', 'PE', 'ENGLISH'],
    tue: ['SOCIAL', 'ARABIC', 'COMPUTER', 'CHEMISTRY', 'ENGLISH', 'MATH'],
    wed: ['FRENCH', 'MATH', 'ENGLISH', 'ISLAMIC', 'ARABIC', 'SOCIAL'],
    thu: ['ENGLISH', 'ETHICS', 'COMPUTER', 'BIOLOGY', 'MATH', 'FRENCH'],
  },
  B: {
    sun: ['PHYSICS', 'ARABIC', 'SOCIAL', 'BIOLOGY', 'CHEMISTRY', 'MATH'],
    mon: ['SOCIAL', 'PHYSICS', 'ENGLISH', 'ETHICS', 'MATH', 'ARABIC'],
    tue: ['COMPUTER', 'SOCIAL', 'ISLAMIC', 'ENGLISH', 'PE', 'ARABIC'],
    wed: ['CHEMISTRY', 'PE', 'ARABIC', 'SOCIAL', 'MATH', 'ENGLISH'],
    thu: ['BIOLOGY', 'ENGLISH', 'ISLAMIC', 'MATH', 'ART', 'COMPUTER'],
  },
  C: {
    sun: ['BIOLOGY', 'ISLAMIC', 'MATH', 'CHEMISTRY', 'ARABIC', 'SOCIAL'],
    mon: ['COMPUTER', 'ARABIC', 'SOCIAL', 'ENGLISH', 'ETHICS', 'MATH'],
    tue: ['PHYSICS', 'ENGLISH', 'ARABIC', 'PE', 'COMPUTER', 'SOCIAL'],
    wed: ['ARABIC', 'SOCIAL', 'MATH', 'ENGLISH', 'PE', 'ISLAMIC'],
    thu: ['ART', 'MATH', 'BIOLOGY', 'PHYSICS', 'CHEMISTRY', 'ENGLISH'],
  },
};

/**
 * Returns the 6 lessons for a given section and day, or null if Fri/Sat.
 */
export function getDayLessons(section, dayKey) {
  if (!SECTIONS.includes(section)) return null;
  if (!SCHOOL_DAYS.includes(dayKey)) return null;
  const subjects = TIMETABLE[section][dayKey];
  return subjects.map((subjectId, idx) => ({
    period: idx + 1,
    subjectId,
    subject: SUBJECTS[subjectId],
  }));
}

/**
 * Converts JS Date.getDay() (0=Sun..6=Sat) to our day key.
 */
export function weekdayIndexToKey(dayIndex) {
  return ALL_DAYS[dayIndex] || 'sun';
}

/**
 * Startup validation: ensures every section has Sun-Thu,
 * every school day has exactly 6 periods, and every subject ID exists.
 */
export function validateTimetable() {
  const validSubjectIds = new Set(Object.keys(SUBJECTS));
  for (const section of SECTIONS) {
    const sectionDays = TIMETABLE[section];
    if (!sectionDays) {
      throw new Error(`Timetable validation failed: missing section ${section}`);
    }
    for (const day of SCHOOL_DAYS) {
      const periods = sectionDays[day];
      if (!Array.isArray(periods) || periods.length !== 6) {
        throw new Error(
          `Timetable validation failed: section ${section} day ${day} must have exactly 6 periods (got ${periods?.length ?? 0})`
        );
      }
      for (let i = 0; i < periods.length; i++) {
        const subjectId = periods[i];
        if (!validSubjectIds.has(subjectId)) {
          throw new Error(
            `Timetable validation failed: invalid subject "${subjectId}" at section ${section} day ${day} period ${i + 1}`
          );
        }
      }
    }
  }
  return true;
}
