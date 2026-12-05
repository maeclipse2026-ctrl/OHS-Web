import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Calendar, ChevronLeft, ChevronRight, Clock, Download, Grid, List, Printer, UserCheck } from 'lucide-react';
import {
  DAY_LABELS,
  SCHOOL_DAYS,
  SECTION_LABELS,
  SECTIONS,
  SUBJECT_LIST,
  SUBJECTS,
  TIMETABLE,
  type SchoolDayKey,
  type SectionId,
  type SubjectId,
} from '@shared/timetable.js';
import { getSubjectTheme } from '@shared/subjectThemes.js';
import { useApp } from '../context/AppContext';
import { apiFetch, pickText, type ExamItem, type TeacherEntry } from '../lib/api';
import { RippleButton, SlidingTabs, SubjectIcon } from '../components/UI';
import { HomeSectionIcon } from '../components/CustomIcons';
import { SubjectArtwork } from '../components/SubjectArtwork';
import { downloadExamSchedulePdf, downloadWeeklyTimetablePdf } from '../lib/pdfExport';

function computeDaysDiff(targetDate: string, todayStr: string): number {
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const [ey, em, ed] = targetDate.split('-').map(Number);
  return Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(ty, tm - 1, td)) / 86400000);
}

export const SchedulePage: React.FC = () => {
  const { lang, t, student, meta, settings, dataVersion, darkMode, a11y, showToast, markSectionSeen, isItemNew } =
    useApp();
  const [mainTab, setMainTab] = useState<'weekly' | 'exams'>('weekly');
  const [tabDir, setTabDir] = useState(1);

  // Weekly Schedule state
  const [section, setSection] = useState<SectionId>(student?.section || 'A');
  const [secDir, setSecDir] = useState(1);
  const [weeklyView, setWeeklyView] = useState<'day' | 'grid'>('day');
  const [teachers, setTeachers] = useState<TeacherEntry[]>([]);
  const [todayWeekday, setTodayWeekday] = useState<string>('sun');
  const [selectedDay, setSelectedDay] = useState<SchoolDayKey>('sun');
  const [exportingPdf, setExportingPdf] = useState(false);

  // Exam Schedule state
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [examToday, setExamToday] = useState<string>(meta.today);
  const [examSectionFilter, setExamSectionFilter] = useState<string>('');
  const [examSubjectFilter, setExamSubjectFilter] = useState<string>('');
  const [examView, setExamView] = useState<'list' | 'calendar'>('list');
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const [y, m] = meta.today.split('-').map(Number);
    return { year: y || 2026, month: (m || 1) - 1 };
  });

  const markedSeenRef = useRef(false);
  useEffect(() => {
    if (!markedSeenRef.current) {
      markedSeenRef.current = true;
      markSectionSeen('schedule');
      apiFetch('/api/v1/stats/view', {
        method: 'POST',
        body: JSON.stringify({ section: 'schedule' }),
        silentProgress: true,
      }).catch(() => {});
    }
  }, [markSectionSeen]);

  useEffect(() => {
    if (student?.section) setSection(student.section);
  }, [student?.section]);

  const loadSchedule = useCallback(async () => {
    try {
      const res = await apiFetch<{
        teachers: TeacherEntry[];
        today: string;
        todayWeekday: string;
      }>('/api/v1/schedule', { cacheKey: 'schedule' });
      setTeachers(res.teachers);
      setTodayWeekday(res.todayWeekday);
      if (SCHOOL_DAYS.includes(res.todayWeekday as SchoolDayKey)) {
        setSelectedDay(res.todayWeekday as SchoolDayKey);
      }
    } catch {
      // Timetable is always available offline from shared/timetable.js
    }
  }, []);

  const loadExams = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (examSectionFilter) qs.set('section', examSectionFilter);
      if (examSubjectFilter) qs.set('subjectId', examSubjectFilter);
      const res = await apiFetch<{ items: ExamItem[]; today: string }>(`/api/v1/exams?${qs.toString()}`, {
        cacheKey: `exams:${qs.toString()}`,
      });
      setExams(res.items);
      if (res.today) setExamToday(res.today);
    } catch {
      setExams([]);
    }
  }, [examSectionFilter, examSubjectFilter]);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule, dataVersion]);

  useEffect(() => {
    loadExams();
  }, [loadExams, dataVersion]);

  const teacherLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of teachers) {
      const name = pickText(entry.teacherName, lang);
      if (name) map.set(`${entry.section}:${entry.day}:${entry.period}`, name);
    }
    return map;
  }, [teachers, lang]);

  // Group exams by date for List view
  const examsByDate = useMemo(() => {
    const groups = new Map<string, ExamItem[]>();
    for (const exam of exams) {
      const list = groups.get(exam.date) || [];
      list.push(exam);
      groups.set(exam.date, list);
    }
    return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [exams]);

  // Month Calendar cells
  const calendarDays = useMemo(() => {
    const first = new Date(Date.UTC(calendarMonth.year, calendarMonth.month, 1));
    const startWeekday = first.getUTCDay();
    const daysInMonth = new Date(Date.UTC(calendarMonth.year, calendarMonth.month + 1, 0)).getUTCDate();
    const cells: Array<{ dateStr: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < startWeekday; i++) cells.push({ dateStr: null, dayNum: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(calendarMonth.month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push({ dateStr: `${calendarMonth.year}-${mm}-${dd}`, dayNum: d });
    }
    return cells;
  }, [calendarMonth]);

  const monthLabel = useMemo(() => {
    const dt = new Date(Date.UTC(calendarMonth.year, calendarMonth.month, 1));
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-IQ' : 'en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dt);
  }, [calendarMonth, lang]);

  const schoolName = pickText(settings.schoolName, lang);
  const rtlSign = lang === 'ar' ? -1 : 1;

  const handleDownloadWeeklyPdf = async () => {
    setExportingPdf(true);
    try {
      await downloadWeeklyTimetablePdf({
        section,
        lang,
        schoolName,
        logoUrl: settings.logoUrl,
        teachers,
      });
      showToast(lang === 'ar' ? 'تم تنزيل جدول الدروس بصيغة PDF' : 'Weekly timetable PDF downloaded', 'success');
    } catch {
      showToast(lang === 'ar' ? 'تعذر إنشاء ملف PDF' : 'Could not generate PDF', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDownloadExamsPdf = async () => {
    setExportingPdf(true);
    try {
      await downloadExamSchedulePdf({
        exams,
        sectionFilter: examSectionFilter,
        lang,
        schoolName,
        logoUrl: settings.logoUrl,
      });
      showToast(lang === 'ar' ? 'تم تنزيل جدول الامتحانات بصيغة PDF' : 'Exam schedule PDF downloaded', 'success');
    } catch {
      showToast(lang === 'ar' ? 'تعذر إنشاء ملف PDF' : 'Could not generate PDF', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const handlePrint = () => {
    if (mainTab === 'weekly' && weeklyView !== 'grid') {
      setWeeklyView('grid');
      window.setTimeout(() => window.print(), 200);
    } else {
      window.print();
    }
  };

  const renderCountdown = (dateStr: string) => {
    const diff = computeDaysDiff(dateStr, examToday);
    if (diff < 0) {
      return <span className="text-xs font-semibold text-[var(--color-muted)]">{t.pastExam}</span>;
    }
    if (diff === 0) {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-[var(--color-danger)] text-white text-xs font-bold">
          {t.todayBadge}
        </span>
      );
    }
    if (diff === 1) {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-[var(--color-warning)] text-white text-xs font-bold">
          {t.tomorrowBadge}
        </span>
      );
    }
    return (
      <span className="text-xs font-bold text-[var(--color-primary)] tabular-nums">{t.inDays(diff)}</span>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      {/* Print-only A4 Official Header */}
      <div className="hidden print-only-header items-center justify-between gap-4 pb-4 mb-4 border-b-2 border-slate-300">
        <div className="flex items-center gap-3">
          <img src={settings.logoUrl} alt={schoolName} className="w-14 h-14 object-contain" />
          <div>
            <h2 className="text-xl font-extrabold">{schoolName}</h2>
            <p className="text-sm font-semibold text-slate-600">
              {mainTab === 'weekly'
                ? `${t.weeklyScheduleTab} — ${SECTION_LABELS[section][lang]}`
                : `${t.examScheduleTab}${examSectionFilter ? ` — ${SECTION_LABELS[examSectionFilter as SectionId]?.[lang] || ''}` : ''}`}
            </p>
          </div>
        </div>
        <span className="text-xs font-bold text-slate-500 tabular-nums">{meta.today}</span>
      </div>

      {/* Shared-element Section Header */}
      <div className="no-print relative overflow-hidden rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] p-5 sm:p-6 shadow-[var(--shadow-card)]">
        <motion.div
          layoutId="section-hero-schedule"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[var(--color-success)]/14 via-[var(--color-success)]/5 to-transparent"
        />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <motion.div
              layoutId="section-icon-schedule"
              className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[var(--color-success)]/18 to-[var(--color-success)]/5 ring-1 ring-[var(--color-success)]/25 flex items-center justify-center shrink-0 shadow-sm"
            >
              <HomeSectionIcon section="schedule" className="w-9 h-9" />
            </motion.div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{t.navSchedule}</h1>
              <p className="text-sm text-[var(--color-muted)] mt-0.5">{t.homeScheduleDesc}</p>
            </div>
          </div>

          <SlidingTabs
            layoutId="schedule-main-tabs"
            size="lg"
            activeId={mainTab}
            onChange={(id) => {
              const next = id as 'weekly' | 'exams';
              setTabDir(next === 'exams' ? 1 : -1);
              setMainTab(next);
            }}
            items={[
              { id: 'weekly', label: t.weeklyScheduleTab },
              { id: 'exams', label: t.examScheduleTab },
            ]}
          />
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {mainTab === 'weekly' ? (
          /* ==================== 1. WEEKLY LESSON SCHEDULE ==================== */
          <motion.div
            key="tab-weekly"
            initial={{ opacity: 0, x: a11y.reduceMotion ? 0 : tabDir * rtlSign * 22 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: a11y.reduceMotion ? 0 : -tabDir * rtlSign * 22 }}
            transition={{ duration: a11y.reduceMotion ? 0.01 : 0.22 }}
            className="space-y-6"
          >
            <div className="no-print rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <SlidingTabs
                layoutId="weekly-section-switcher"
                activeId={section}
                onChange={(s) => {
                  const next = s as SectionId;
                  setSecDir(SECTIONS.indexOf(next) >= SECTIONS.indexOf(section) ? 1 : -1);
                  setSection(next);
                }}
                items={SECTIONS.map((s) => ({
                  id: s,
                  label: lang === 'ar' ? SECTION_LABELS[s].ar : SECTION_LABELS[s].en,
                }))}
              />

              <div className="flex flex-wrap items-center gap-2">
                <RippleButton
                  size="sm"
                  variant={weeklyView === 'day' ? 'primary' : 'secondary'}
                  onClick={() => setWeeklyView('day')}
                >
                  <List className="w-4 h-4" />
                  <span>{t.dayView}</span>
                </RippleButton>
                <RippleButton
                  size="sm"
                  variant={weeklyView === 'grid' ? 'primary' : 'secondary'}
                  onClick={() => setWeeklyView('grid')}
                >
                  <Grid className="w-4 h-4" />
                  <span>{t.fullWeekView}</span>
                </RippleButton>
                <RippleButton
                  size="sm"
                  variant="secondary"
                  onClick={handleDownloadWeeklyPdf}
                  disabled={exportingPdf}
                  data-testid="download-weekly-pdf-btn"
                >
                  <Download className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'تنزيل PDF' : 'Download PDF'}</span>
                </RippleButton>
                <RippleButton
                  size="sm"
                  variant="secondary"
                  onClick={handlePrint}
                  data-testid="print-schedule-btn"
                >
                  <Printer className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'طباعة' : 'Print'}</span>
                </RippleButton>
              </div>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${section}-${weeklyView}`}
                initial={{ opacity: 0, x: a11y.reduceMotion ? 0 : secDir * rtlSign * 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: a11y.reduceMotion ? 0 : -secDir * rtlSign * 16 }}
                transition={{ duration: a11y.reduceMotion ? 0.01 : 0.2 }}
              >
                {weeklyView === 'day' ? (
                  <div className="space-y-5">
                    <div className="no-print overflow-x-auto pb-1">
                      <SlidingTabs
                        layoutId="weekly-day-tabs"
                        activeId={selectedDay}
                        onChange={(d) => setSelectedDay(d as SchoolDayKey)}
                        items={SCHOOL_DAYS.map((day) => ({
                          id: day,
                          label:
                            (lang === 'ar' ? DAY_LABELS[day].ar : DAY_LABELS[day].en) +
                            (day === todayWeekday ? ` (${t.todayBadge})` : ''),
                        }))}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5" data-testid="weekly-day-lessons">
                      {TIMETABLE[section][selectedDay].map((subjectId, idx) => {
                        const period = idx + 1;
                        const subId = subjectId as SubjectId;
                        const sub = SUBJECTS[subId];
                        const sTheme = getSubjectTheme(subId, darkMode);
                        const teacher = teacherLookup.get(`${section}:${selectedDay}:${period}`);
                        return (
                          <motion.div
                            key={`${section}-${selectedDay}-${period}`}
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.22, delay: idx * 0.04 }}
                            className="rounded-2xl bg-[var(--color-surface)] border overflow-hidden shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-elevated)] transition-shadow flex flex-col"
                            style={{ borderColor: sTheme.border }}
                          >
                            <div className="relative h-32 overflow-hidden">
                              <SubjectArtwork
                                subjectId={subId}
                                compact
                                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
                              <span
                                className="absolute top-2.5 start-2.5 inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-extrabold shadow-sm tabular-nums"
                                style={{ backgroundColor: sTheme.main, color: sTheme.textOnMain }}
                              >
                                {t.periodLabel} {period}
                              </span>
                            </div>
                            <div className="p-4 flex items-center gap-3.5">
                              <div
                                className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm"
                                style={{ backgroundColor: sTheme.main, color: sTheme.textOnMain }}
                              >
                                <SubjectIcon subjectId={subId} className="w-7 h-7" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <h3 className="text-lg font-extrabold truncate">{lang === 'ar' ? sub.ar : sub.en}</h3>
                                {teacher && (
                                  <p
                                    className="text-xs font-semibold flex items-center gap-1 mt-0.5 truncate"
                                    style={{ color: sTheme.textOnSoft }}
                                  >
                                    <UserCheck className="w-3.5 h-3.5 shrink-0" />
                                    <span className="truncate">{teacher}</span>
                                  </p>
                                )}
                              </div>
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  /* Full Weekly Grid View */
                  <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] overflow-x-auto shadow-xs">
                    <table className="w-full min-w-[760px] text-sm border-collapse">
                      <thead>
                        <tr className="border-b border-[var(--color-border)] bg-[var(--color-background)]/70">
                          <th className="p-3.5 text-start font-extrabold text-xs text-[var(--color-muted)] w-24">
                            {t.periodLabel}
                          </th>
                          {SCHOOL_DAYS.map((day) => {
                            const isToday = day === todayWeekday;
                            return (
                              <th
                                key={day}
                                className={`p-3.5 text-start font-extrabold ${
                                  isToday ? 'text-[var(--color-primary)] bg-[var(--color-primary)]/8' : ''
                                }`}
                              >
                                <span>{lang === 'ar' ? DAY_LABELS[day].ar : DAY_LABELS[day].en}</span>
                                {isToday && (
                                  <span className="ms-1.5 text-[11px] font-bold text-[var(--color-primary)]">
                                    ({t.todayBadge})
                                  </span>
                                )}
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody>
                        {[1, 2, 3, 4, 5, 6].map((period) => (
                          <tr key={period} className="border-b border-[var(--color-border)] last:border-b-0">
                            <td className="p-3.5 font-extrabold tabular-nums text-[var(--color-muted)]">
                              {t.periodLabel} {period}
                            </td>
                            {SCHOOL_DAYS.map((day) => {
                              const subjectId = TIMETABLE[section][day][period - 1] as SubjectId;
                              const sub = SUBJECTS[subjectId];
                              const sTheme = getSubjectTheme(subjectId, darkMode);
                              const teacher = teacherLookup.get(`${section}:${day}:${period}`);
                              const isToday = day === todayWeekday;
                              return (
                                <td
                                  key={day}
                                  className={`p-2.5 align-top ${isToday ? 'bg-[var(--color-primary)]/5' : ''}`}
                                >
                                  <div
                                    className="flex items-center gap-2.5 rounded-xl p-2 border transition-colors"
                                    style={{
                                      backgroundColor: sTheme.bgSoft,
                                      borderColor: sTheme.border,
                                    }}
                                  >
                                    <span
                                      className="w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 shadow-xs"
                                      style={{ backgroundColor: sTheme.main, color: sTheme.textOnMain }}
                                    >
                                      <SubjectIcon subjectId={subjectId} className="w-5 h-5" />
                                    </span>
                                    <div className="min-w-0">
                                      <p className="font-bold leading-tight truncate" style={{ color: sTheme.textOnSoft }}>
                                        {lang === 'ar' ? sub.ar : sub.en}
                                      </p>
                                      {teacher && (
                                        <p className="text-[11px] text-[var(--color-muted)] truncate mt-0.5">{teacher}</p>
                                      )}
                                    </div>
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </motion.div>
        ) : (
          /* ==================== 2. EXAM SCHEDULE ==================== */
          <motion.div
            key="tab-exams"
            initial={{ opacity: 0, x: a11y.reduceMotion ? 0 : tabDir * rtlSign * 22 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: a11y.reduceMotion ? 0 : -tabDir * rtlSign * 22 }}
            transition={{ duration: a11y.reduceMotion ? 0.01 : 0.22 }}
            className="space-y-6"
          >
            {/* Filters, List/Calendar Toggle, PDF & Print */}
            <div className="no-print rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={examSectionFilter}
                  onChange={(e) => setExamSectionFilter(e.target.value)}
                  aria-label={t.sectionLabel}
                  className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm font-medium"
                >
                  <option value="">{t.allSections}</option>
                  {SECTIONS.map((s) => (
                    <option key={s} value={s}>
                      {lang === 'ar' ? SECTION_LABELS[s].ar : SECTION_LABELS[s].en}
                    </option>
                  ))}
                </select>

                <select
                  value={examSubjectFilter}
                  onChange={(e) => setExamSubjectFilter(e.target.value)}
                  aria-label={t.allSubjects}
                  className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm font-medium"
                >
                  <option value="">{t.allSubjects}</option>
                  {SUBJECT_LIST.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {lang === 'ar' ? sub.ar : sub.en}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <RippleButton
                  size="sm"
                  variant={examView === 'list' ? 'primary' : 'secondary'}
                  onClick={() => setExamView('list')}
                >
                  <List className="w-4 h-4" />
                  <span>{t.listView}</span>
                </RippleButton>
                <RippleButton
                  size="sm"
                  variant={examView === 'calendar' ? 'primary' : 'secondary'}
                  onClick={() => setExamView('calendar')}
                >
                  <Calendar className="w-4 h-4" />
                  <span>{t.calendarView}</span>
                </RippleButton>
                <RippleButton
                  size="sm"
                  variant="secondary"
                  onClick={handleDownloadExamsPdf}
                  disabled={exportingPdf}
                  data-testid="download-exams-pdf-btn"
                >
                  <Download className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'تنزيل PDF' : 'Download PDF'}</span>
                </RippleButton>
                <RippleButton size="sm" variant="secondary" onClick={handlePrint}>
                  <Printer className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'طباعة' : 'Print'}</span>
                </RippleButton>
              </div>
            </div>

            {examView === 'list' ? (
              examsByDate.length === 0 ? (
                <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-12 text-center text-[var(--color-muted)]">
                  <Calendar className="w-10 h-10 mx-auto mb-3 opacity-40" />
                  <p className="font-semibold">{t.noExams}</p>
                </div>
              ) : (
                <div className="space-y-6" data-testid="exam-list-view">
                  {examsByDate.map(([dateStr, dayExams]) => {
                    const isPast = computeDaysDiff(dateStr, examToday) < 0;
                    return (
                      <div key={dateStr} className={`space-y-3 ${isPast ? 'opacity-55' : ''}`}>
                        <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] pb-2">
                          <h3 className="font-extrabold text-base tabular-nums">{dateStr}</h3>
                          {renderCountdown(dateStr)}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                          {dayExams.map((exam) => {
                            const sub = SUBJECTS[exam.subjectId];
                            const sTheme = getSubjectTheme(exam.subjectId, darkMode);
                            const notes = pickText(exam.notes, lang);
                            const showNew = isItemNew('schedule', exam.createdAt);
                            return (
                              <div
                                key={exam.id}
                                className="rounded-2xl bg-[var(--color-surface)] border overflow-hidden shadow-[var(--shadow-card)] flex flex-col"
                                style={{ borderColor: sTheme.border }}
                              >
                                <div className="relative h-32 overflow-hidden">
                                  <SubjectArtwork
                                    subjectId={exam.subjectId}
                                    compact
                                    sizes="(max-width: 768px) 100vw, 50vw"
                                  />
                                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                                  {showNew && (
                                    <span className="absolute top-2.5 end-2.5 px-2 py-0.5 rounded-lg bg-[var(--color-accent)] text-white text-[10px] font-extrabold shadow-md">
                                      {lang === 'ar' ? 'جديد' : 'New'}
                                    </span>
                                  )}
                                  <div className="absolute bottom-3 inset-x-4 flex items-end justify-between gap-2 text-white">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <div
                                        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-md"
                                        style={{ backgroundColor: sTheme.main, color: sTheme.textOnMain }}
                                      >
                                        <SubjectIcon subjectId={exam.subjectId} className="w-6 h-6" />
                                      </div>
                                      <h4 className="font-extrabold text-lg truncate drop-shadow-xs">
                                        {sub ? (lang === 'ar' ? sub.ar : sub.en) : exam.subjectId}
                                      </h4>
                                    </div>
                                    {exam.time && (
                                      <span className="text-xs font-bold bg-black/45 backdrop-blur-xs px-2.5 py-1 rounded-lg inline-flex items-center gap-1 tabular-nums shrink-0">
                                        <Clock className="w-3.5 h-3.5" />
                                        {exam.time}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="p-4 sm:p-5 space-y-2">
                                  <p className="text-xs font-bold" style={{ color: sTheme.textOnSoft }}>
                                    {exam.sections
                                      .map((s) => (lang === 'ar' ? SECTION_LABELS[s].ar : SECTION_LABELS[s].en))
                                      .join(' · ')}
                                  </p>
                                  {notes && <p className="text-sm text-[var(--color-muted)] leading-relaxed">{notes}</p>}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : (
              /* Month Calendar View */
              <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <RippleButton
                    size="sm"
                    variant="secondary"
                    aria-label="Previous month"
                    onClick={() =>
                      setCalendarMonth((m) =>
                        m.month === 0 ? { year: m.year - 1, month: 11 } : { year: m.year, month: m.month - 1 }
                      )
                    }
                  >
                    {lang === 'ar' ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                  </RippleButton>
                  <h3 className="text-lg font-extrabold">{monthLabel}</h3>
                  <RippleButton
                    size="sm"
                    variant="secondary"
                    aria-label="Next month"
                    onClick={() =>
                      setCalendarMonth((m) =>
                        m.month === 11 ? { year: m.year + 1, month: 0 } : { year: m.year, month: m.month + 1 }
                      )
                    }
                  >
                    {lang === 'ar' ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </RippleButton>
                </div>

                <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-bold text-[var(--color-muted)]">
                  {(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const).map((d) => (
                    <div key={d} className="py-2">
                      {lang === 'ar' ? DAY_LABELS[d].shortAr : DAY_LABELS[d].shortEn}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1.5">
                  {calendarDays.map((cell, idx) => {
                    if (!cell.dateStr) return <div key={`empty-${idx}`} className="min-h-[76px]" />;
                    const dayExams = exams.filter((e) => e.date === cell.dateStr);
                    const isToday = cell.dateStr === examToday;
                    const isPast = cell.dateStr < examToday;
                    return (
                      <div
                        key={cell.dateStr}
                        className={`min-h-[82px] rounded-xl border p-2 text-start flex flex-col gap-1 ${
                          isToday
                            ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/6'
                            : 'border-[var(--color-border)] bg-[var(--color-background)]/50'
                        } ${isPast ? 'opacity-60' : ''}`}
                      >
                        <span
                          className={`text-xs font-bold tabular-nums ${
                            isToday ? 'text-[var(--color-primary)]' : 'text-[var(--color-muted)]'
                          }`}
                        >
                          {cell.dayNum}
                        </span>
                        {dayExams.map((ex) => {
                          const sub = SUBJECTS[ex.subjectId];
                          const sTheme = getSubjectTheme(ex.subjectId, darkMode);
                          return (
                            <div
                              key={ex.id}
                              className="text-[11px] font-bold rounded-md px-1.5 py-0.5 truncate flex items-center gap-1"
                              style={{ backgroundColor: sTheme.main, color: sTheme.textOnMain }}
                              title={`${sub ? (lang === 'ar' ? sub.ar : sub.en) : ex.subjectId} (${ex.sections.join(',')})`}
                            >
                              <SubjectIcon subjectId={ex.subjectId} className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{sub ? (lang === 'ar' ? sub.ar : sub.en) : ex.subjectId}</span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
