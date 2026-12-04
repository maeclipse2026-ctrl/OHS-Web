import type { SubjectId } from './timetable.js';

export interface SubjectColorVariant {
  main: string;
  textOnMain: string;
  bgSoft: string;
  textOnSoft: string;
  border: string;
  gradientFrom: string;
  gradientVia: string;
  gradientTo: string;
}

export interface SubjectThemeEntry {
  id: SubjectId;
  slug: string;
  light: SubjectColorVariant;
  dark: SubjectColorVariant;
}

export interface SubjectBannerUrls {
  src640: string;
  src1280: string;
  src3840: string;
  srcSet: string;
}

export const SUBJECT_THEMES: Record<SubjectId, SubjectThemeEntry>;
export function getSubjectTheme(subjectId: SubjectId, isDark?: boolean): SubjectColorVariant;
export function getSubjectBannerUrls(subjectId: SubjectId): SubjectBannerUrls;
