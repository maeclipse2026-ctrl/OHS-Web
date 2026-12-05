import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowUpDown,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Lock,
  Mic,
  Paperclip,
  PenLine,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import {
  DAY_LABELS,
  SECTION_LABELS,
  SECTIONS,
  SUBJECT_LIST,
  SUBJECTS,
  type SectionId,
  type SubjectId,
} from '@shared/timetable.js';
import { getSubjectTheme } from '@shared/subjectThemes.js';
import { useApp } from '../context/AppContext';
import {
  apiFetch,
  getDueBadgeStatus,
  pickText,
  type AssignmentItem,
  type DailyAssignmentsResponse,
  type DueBadgeStatus,
} from '../lib/api';
import { RippleButton, SkeletonCard, SlidingTabs, SubjectIcon } from '../components/UI';
import { HomeSectionIcon } from '../components/CustomIcons';
import { SubjectArtwork } from '../components/SubjectArtwork';
import { ShareButtons } from '../components/ShareButtons';
import { PrivateCommentSheet } from '../components/PrivateCommentSheet';

function shiftDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

const DUE_PRIORITY: Record<DueBadgeStatus, number> = {
  overdue: 0,
  due_today: 1,
  due_tomorrow: 2,
  upcoming: 3,
  none: 4,
};

export const AssignmentsPage: React.FC = () => {
  const {
    lang,
    t,
    student,
    meta,
    dataVersion,
    darkMode,
    a11y,
    completedIds,
    toggleAssignmentDone,
    setShowRegisterModal,
    markSectionSeen,
    isItemNew,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'daily' | 'archive'>('daily');
  const [tabDir, setTabDir] = useState(1);

  // Daily tab state
  const [section, setSection] = useState<SectionId>(student?.section || 'A');
  const [secDir, setSecDir] = useState(1);
  const [date, setDate] = useState<string>(meta.today);
  const [sortByDue, setSortByDue] = useState(false);
  const [dailyData, setDailyData] = useState<DailyAssignmentsResponse | null>(null);
  const [dailyLoading, setDailyLoading] = useState(true);

  // Archive tab state
  const [archiveSection, setArchiveSection] = useState<string>('');
  const [archiveSubject, setArchiveSubject] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [searchQ, setSearchQ] = useState<string>('');
  const [archivePage, setArchivePage] = useState(1);
  const [archiveItems, setArchiveItems] = useState<AssignmentItem[]>([]);
  const [archiveTotalPages, setArchiveTotalPages] = useState(1);
  const [archiveLoading, setArchiveLoading] = useState(false);

  // Detail & Private Comment sheets
  const [selectedDetail, setSelectedDetail] = useState<AssignmentItem | null>(null);
  const [commentTarget, setCommentTarget] = useState<{ id: string; title: string } | null>(null);

  const markedSeenRef = useRef(false);
  useEffect(() => {
    if (!markedSeenRef.current) {
      markedSeenRef.current = true;
      markSectionSeen('assignments');
      apiFetch('/api/v1/stats/view', {
        method: 'POST',
        body: JSON.stringify({ section: 'assignments' }),
        silentProgress: true,
      }).catch(() => {});
    }
  }, [markSectionSeen]);

  // Sync default section when student logs in
  useEffect(() => {
    if (student?.section) setSection(student.section);
  }, [student?.section]);

  useEffect(() => {
    setDate(meta.today);
  }, [meta.today]);

  const handleTabChange = (next: 'daily' | 'archive') => {
    setTabDir(next === 'archive' ? 1 : -1);
    setActiveTab(next);
  };

  const handleSectionChange = (next: SectionId) => {
    const prevIdx = SECTIONS.indexOf(section);
    const nextIdx = SECTIONS.indexOf(next);
    setSecDir(nextIdx >= prevIdx ? 1 : -1);
    setSection(next);
  };

  const loadDaily = useCallback(async () => {
    setDailyLoading(true);
    try {
      const res = await apiFetch<DailyAssignmentsResponse>(
        `/api/v1/assignments/daily?section=${section}&date=${date}`,
        { cacheKey: `daily:${section}:${date}` }
      );
      setDailyData(res);
    } catch {
      setDailyData(null);
    } finally {
      setDailyLoading(false);
    }
  }, [section, date]);

  useEffect(() => {
    if (activeTab === 'daily') loadDaily();
  }, [activeTab, loadDaily, dataVersion]);

  const loadArchive = useCallback(async () => {
    setArchiveLoading(true);
    try {
      const qs = new URLSearchParams();
      if (archiveSection) qs.set('section', archiveSection);
      if (archiveSubject) qs.set('subjectId', archiveSubject);
      if (dateFrom) qs.set('dateFrom', dateFrom);
      if (dateTo) qs.set('dateTo', dateTo);
      if (searchQ.trim()) qs.set('q', searchQ.trim());
      qs.set('page', String(archivePage));
      qs.set('limit', '12');

      const res = await apiFetch<{
        items: AssignmentItem[];
        total: number;
        page: number;
        totalPages: number;
      }>(`/api/v1/assignments/archive?${qs.toString()}`, {
        cacheKey: `archive:${qs.toString()}`,
      });
      setArchiveItems(res.items);
      setArchiveTotalPages(res.totalPages);
    } catch {
      setArchiveItems([]);
    } finally {
      setArchiveLoading(false);
    }
  }, [archiveSection, archiveSubject, dateFrom, dateTo, searchQ, archivePage]);

  useEffect(() => {
    if (activeTab === 'archive') {
      const timer = window.setTimeout(loadArchive, 180);
      return () => window.clearTimeout(timer);
    }
  }, [activeTab, loadArchive, dataVersion]);

  // Daily progress ring stats (registered students only)
  const dailyProgress = useMemo(() => {
    const slotsWithHw = (dailyData?.lessons || []).filter((l) => Boolean(l.assignment));
    const total = slotsWithHw.length;
    const done = slotsWithHw.filter((l) => l.assignment && completedIds.has(l.assignment.id)).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, pct };
  }, [dailyData, completedIds]);

  const displayedLessons = useMemo(() => {
    const list = [...(dailyData?.lessons || [])];
    if (!sortByDue) return list;
    return list.sort((a, b) => {
      const sa = a.assignment ? getDueBadgeStatus(a.assignment.dueDate, meta.today) : 'none';
      const sb = b.assignment ? getDueBadgeStatus(b.assignment.dueDate, meta.today) : 'none';
      const diff = DUE_PRIORITY[sa] - DUE_PRIORITY[sb];
      if (diff !== 0) return diff;
      return a.period - b.period;
    });
  }, [dailyData, sortByDue, meta.today]);

  const renderDueBadge = (dueDate?: string) => {
    const status = getDueBadgeStatus(dueDate, meta.today);
    if (status === 'none' || status === 'upcoming') return null;
    const cfg = {
      overdue: {
        ar: 'متأخر',
        en: 'Overdue',
        cls: 'bg-[var(--color-danger)] text-white',
      },
      due_today: {
        ar: 'يُسلّم اليوم',
        en: 'Due today',
        cls: 'bg-[var(--color-warning)] text-white',
      },
      due_tomorrow: {
        ar: 'يُسلّم غداً',
        en: 'Due tomorrow',
        cls: 'bg-[var(--color-primary)] text-white',
      },
    }[status];
    return (
      <span className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${cfg.cls}`}>
        {cfg[lang]}
      </span>
    );
  };

  const PrevIcon = lang === 'ar' ? ChevronRight : ChevronLeft;
  const NextIcon = lang === 'ar' ? ChevronLeft : ChevronRight;
  const rtlSign = lang === 'ar' ? -1 : 1;

  const ringRadius = 18;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - dailyProgress.pct / 100);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      {/* Shared-element Section Header (expands smoothly from Home Assignments card) */}
      <div className="relative overflow-hidden rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] p-5 sm:p-6 shadow-[var(--shadow-card)]">
        <motion.div
          layoutId="section-hero-assignments"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[var(--color-primary)]/14 via-[var(--color-primary)]/5 to-transparent"
        />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <motion.div
              layoutId="section-icon-assignments"
              className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[var(--color-primary)]/18 to-[var(--color-primary)]/5 ring-1 ring-[var(--color-primary)]/25 flex items-center justify-center shrink-0 shadow-sm"
            >
              <HomeSectionIcon section="assignments" className="w-9 h-9" />
            </motion.div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{t.navAssignments}</h1>
              <p className="text-sm text-[var(--color-muted)] mt-0.5">{t.homeAssignmentsDesc}</p>
            </div>
          </div>

          <SlidingTabs
            layoutId="assignments-mode-tabs"
            activeId={activeTab}
            onChange={(id) => handleTabChange(id as 'daily' | 'archive')}
            items={[
              { id: 'daily', label: t.dailyAssignments },
              { id: 'archive', label: t.archiveTab },
            ]}
          />
        </div>
      </div>

      {/* Tab Content with Directional Cross-fade & Slide */}
      <AnimatePresence mode="wait" initial={false}>
        {activeTab === 'daily' ? (
          <motion.div
            key="tab-daily"
            initial={{ opacity: 0, x: a11y.reduceMotion ? 0 : tabDir * rtlSign * 22 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: a11y.reduceMotion ? 0 : -tabDir * rtlSign * 22 }}
            transition={{ duration: a11y.reduceMotion ? 0.01 : 0.22 }}
            className="space-y-6"
          >
            {/* Controls bar: Section Switcher + Date Picker + Sort + Progress Ring */}
            <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <SlidingTabs
                  layoutId="daily-section-switcher"
                  activeId={section}
                  onChange={(s) => handleSectionChange(s as SectionId)}
                  items={SECTIONS.map((s) => ({
                    id: s,
                    label: lang === 'ar' ? SECTION_LABELS[s].ar : SECTION_LABELS[s].en,
                  }))}
                />

                {/* Daily Progress Ring for registered students */}
                {student && dailyProgress.total > 0 && (
                  <div
                    data-testid="daily-progress-ring"
                    className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)]"
                  >
                    <svg className="w-10 h-10 -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
                      <circle
                        cx="22"
                        cy="22"
                        r={ringRadius}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="4"
                        className="text-slate-300 dark:text-slate-700"
                      />
                      <circle
                        cx="22"
                        cy="22"
                        r={ringRadius}
                        fill="none"
                        stroke="var(--color-success)"
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeDasharray={ringCirc}
                        strokeDashoffset={ringOffset}
                        style={{ transition: 'stroke-dashoffset 320ms ease' }}
                      />
                    </svg>
                    <div className="leading-tight">
                      <p className="text-xs font-extrabold tabular-nums text-[var(--color-success)]">
                        {dailyProgress.done}/{dailyProgress.total}{' '}
                        {lang === 'ar' ? 'مكتمل' : 'done'}
                      </p>
                      <p className="text-[10px] font-semibold text-[var(--color-muted)]">
                        {lang === 'ar' ? 'إنجاز اليوم' : "Today's progress"}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <RippleButton
                  size="sm"
                  variant={sortByDue ? 'primary' : 'secondary'}
                  onClick={() => setSortByDue((v) => !v)}
                  title={lang === 'ar' ? 'ترتيب حسب موعد التسليم' : 'Sort by due date'}
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span>{sortByDue ? (lang === 'ar' ? 'الأعجل أولاً' : 'Due first') : lang === 'ar' ? 'حسب الحصص' : 'By period'}</span>
                </RippleButton>

                <RippleButton
                  size="sm"
                  variant="secondary"
                  onClick={() => setDate((d) => shiftDate(d, -1))}
                  aria-label={t.prevDay}
                >
                  <PrevIcon className="w-4 h-4" />
                  <span className="hidden sm:inline">{t.prevDay}</span>
                </RippleButton>

                <label className="relative inline-flex items-center">
                  <span className="sr-only">Date</span>
                  <Calendar className="w-4 h-4 text-[var(--color-primary)] absolute start-3 pointer-events-none" />
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => e.target.value && setDate(e.target.value)}
                    className="h-10 ps-9 pe-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm font-semibold tabular-nums focus:outline-2 focus:outline-[var(--color-primary)]"
                  />
                </label>

                <RippleButton
                  size="sm"
                  variant="secondary"
                  onClick={() => setDate((d) => shiftDate(d, 1))}
                  aria-label={t.nextDay}
                >
                  <span className="hidden sm:inline">{t.nextDay}</span>
                  <NextIcon className="w-4 h-4" />
                </RippleButton>

                {date !== meta.today && (
                  <RippleButton size="sm" variant="ghost" onClick={() => setDate(meta.today)}>
                    {t.todayBtn}
                  </RippleButton>
                )}
              </div>
            </div>

            {/* Detected Weekday Summary */}
            {dailyData && (
              <div className="flex items-center gap-2 text-sm text-[var(--color-muted)] font-semibold">
                <span>{lang === 'ar' ? DAY_LABELS[dailyData.weekday].ar : DAY_LABELS[dailyData.weekday].en}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{dailyData.date}</span>
                <span aria-hidden="true">·</span>
                <span>{lang === 'ar' ? SECTION_LABELS[dailyData.section].ar : SECTION_LABELS[dailyData.section].en}</span>
              </div>
            )}

            {/* Content with section directional cross-fade */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${section}-${date}`}
                initial={{ opacity: 0, x: a11y.reduceMotion ? 0 : secDir * rtlSign * 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: a11y.reduceMotion ? 0 : -secDir * rtlSign * 16 }}
                transition={{ duration: a11y.reduceMotion ? 0.01 : 0.2 }}
              >
                {dailyLoading ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <SkeletonCard key={i} lines={2} />
                    ))}
                  </div>
                ) : dailyData?.isWeekend ? (
                  <div className="rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] p-10 sm:p-14 text-center space-y-3">
                    <div className="w-16 h-16 mx-auto rounded-2xl bg-[var(--color-primary)]/10 text-[var(--color-primary)] flex items-center justify-center">
                      <Calendar className="w-8 h-8" />
                    </div>
                    <h2 className="text-2xl font-extrabold">{t.noSchool}</h2>
                    <p className="text-sm sm:text-base text-[var(--color-muted)] max-w-md mx-auto">{t.weekendDesc}</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" data-testid="daily-lessons-grid">
                    {displayedLessons.map((slot, index) => {
                      const subjectName = lang === 'ar' ? slot.subject.ar : slot.subject.en;
                      const teacher = pickText(slot.teacherName, lang);
                      const hw = slot.assignment;
                      const assignmentText = hw ? pickText(hw.text, lang) : '';
                      const sTheme = getSubjectTheme(slot.subjectId, darkMode);
                      const isDone = Boolean(hw && completedIds.has(hw.id));
                      const showNew = Boolean(hw && isItemNew('assignments', hw.createdAt));

                      return (
                        <motion.article
                          key={`${dailyData?.date}-${dailyData?.section}-${slot.period}`}
                          initial={{ opacity: 0, y: 16 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.26, delay: Math.min(index * 0.04, 0.2) }}
                          className={`rounded-2xl bg-[var(--color-surface)] border overflow-hidden shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-elevated)] transition-all flex flex-col ${
                            isDone ? 'ring-2 ring-[var(--color-success)]/45' : ''
                          }`}
                          style={{ borderColor: sTheme.border }}
                        >
                          {/* 4K WebP Subject Banner */}
                          <div className="relative h-40 overflow-hidden">
                            <SubjectArtwork
                              subjectId={slot.subjectId}
                              compact
                              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                            {/* Period & Subject Icon */}
                            <div
                              className="absolute top-3 start-3 inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-extrabold shadow-md tabular-nums"
                              style={{ backgroundColor: sTheme.main, color: sTheme.textOnMain }}
                            >
                              <SubjectIcon subjectId={slot.subjectId} className="w-4 h-4 shrink-0" />
                              <span>
                                {t.periodLabel} {slot.period}
                              </span>
                            </div>

                            {/* New badge */}
                            {showNew && (
                              <span className="absolute top-3 end-3 px-2 py-0.5 rounded-lg bg-[var(--color-accent)] text-white text-[10px] font-extrabold shadow-md">
                                {lang === 'ar' ? 'جديد' : 'New'}
                              </span>
                            )}

                            <div className="absolute bottom-3 inset-x-4 flex items-end justify-between gap-2 text-white">
                              <div className="min-w-0">
                                <h2 className="text-xl font-extrabold leading-tight truncate drop-shadow-xs">
                                  {subjectName}
                                </h2>
                              </div>
                              {teacher && (
                                <span className="text-xs font-semibold opacity-95 flex items-center gap-1 truncate max-w-[140px]">
                                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">{teacher}</span>
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Assignment Body */}
                          <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                            {hw ? (
                              <>
                                <div className="space-y-2.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    {/* Mark as Done Checkbox (registered students) */}
                                    {student ? (
                                      <button
                                        type="button"
                                        onClick={() => toggleAssignmentDone(hw.id)}
                                        data-testid={`mark-done-${hw.id}`}
                                        className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                                          isDone
                                            ? 'bg-[var(--color-success)] text-white border-[var(--color-success)]'
                                            : 'bg-[var(--color-background)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[var(--color-success)]'
                                        }`}
                                      >
                                        <motion.span
                                          key={String(isDone)}
                                          initial={a11y.reduceMotion ? false : { scale: 0.5 }}
                                          animate={{ scale: 1 }}
                                          transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                                          className="w-4 h-4 rounded-md border border-current inline-flex items-center justify-center"
                                        >
                                          {isDone && <Check className="w-3 h-3 stroke-[3]" />}
                                        </motion.span>
                                        <span>
                                          {isDone
                                            ? lang === 'ar'
                                              ? 'تم الإنجاز'
                                              : 'Done'
                                            : lang === 'ar'
                                              ? 'تحديد كمكتمل'
                                              : 'Mark done'}
                                        </span>
                                      </button>
                                    ) : (
                                      <span />
                                    )}
                                    {renderDueBadge(hw.dueDate)}
                                  </div>

                                  <p
                                    className={`text-sm sm:text-[15px] leading-relaxed whitespace-pre-line ${
                                      isDone ? 'line-through opacity-70' : 'text-[var(--color-text)]'
                                    }`}
                                  >
                                    {assignmentText}
                                  </p>
                                </div>

                                <div className="space-y-3 pt-3 border-t border-[var(--color-border)]">
                                  {hw.dueDate && (
                                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-accent)] tabular-nums">
                                      <Clock className="w-3.5 h-3.5 shrink-0" />
                                      <span>
                                        {t.dueDateLabel}: {hw.dueDate}
                                      </span>
                                    </div>
                                  )}

                                  {hw.attachmentUrl && (
                                    <div>
                                      {hw.attachmentType.startsWith('image/') ? (
                                        <button
                                          type="button"
                                          onClick={() => setSelectedDetail(hw)}
                                          className="w-full rounded-xl overflow-hidden border border-[var(--color-border)] cursor-pointer block"
                                        >
                                          <img
                                            src={hw.attachmentUrl}
                                            alt={hw.attachmentName || subjectName}
                                            loading="lazy"
                                            referrerPolicy="no-referrer"
                                            className="w-full h-36 object-cover hover:scale-[1.02] transition-transform"
                                          />
                                        </button>
                                      ) : (
                                        <a
                                          href={hw.attachmentUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-2 text-xs font-bold text-[var(--color-primary)] hover:underline"
                                        >
                                          <Paperclip className="w-4 h-4" />
                                          <span className="truncate max-w-[220px]">
                                            {hw.attachmentName || t.downloadAttachment}
                                          </span>
                                        </a>
                                      )}
                                    </div>
                                  )}

                                  {/* Action Row: Share + Private Comment / Ask */}
                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                    <ShareButtons
                                      compact
                                      title={`${subjectName} (${hw.date})`}
                                      text={assignmentText.slice(0, 140)}
                                      url={`/assignments`}
                                    />

                                    {student ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setCommentTarget({
                                            id: hw.id,
                                            title: `${subjectName} — ${hw.date}`,
                                          })
                                        }
                                        data-testid={`comment-btn-${hw.id}`}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--color-primary)]/12 text-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-white transition-colors text-xs font-extrabold cursor-pointer"
                                      >
                                        <PenLine className="w-3.5 h-3.5" />
                                        <Mic className="w-3.5 h-3.5" />
                                        <span>{lang === 'ar' ? 'تعليق / سؤال' : 'Comment / Ask'}</span>
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setShowRegisterModal(true)}
                                        data-testid="guest-register-to-comment"
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-muted)] hover:text-[var(--color-primary)] hover:border-[var(--color-primary)] transition-colors text-xs font-bold cursor-pointer"
                                      >
                                        <Lock className="w-3.5 h-3.5" />
                                        <span>{lang === 'ar' ? 'سجّل للتعليق' : 'Register to comment'}</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </>
                            ) : (
                              <div className="py-5 text-center text-sm text-[var(--color-muted)] font-medium">
                                {t.noAssignment}
                              </div>
                            )}
                          </div>
                        </motion.article>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </motion.div>
        ) : (
          /* ==================== ARCHIVE TAB ==================== */
          <motion.div
            key="tab-archive"
            initial={{ opacity: 0, x: a11y.reduceMotion ? 0 : tabDir * rtlSign * 22 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: a11y.reduceMotion ? 0 : -tabDir * rtlSign * 22 }}
            transition={{ duration: a11y.reduceMotion ? 0.01 : 0.22 }}
            className="space-y-6"
          >
            {/* Search & Filters */}
            <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 sm:p-5 space-y-4">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--color-muted)] absolute top-1/2 -translate-y-1/2 start-3.5" />
                <input
                  type="search"
                  value={searchQ}
                  onChange={(e) => {
                    setSearchQ(e.target.value);
                    setArchivePage(1);
                  }}
                  placeholder={t.searchPlaceholder}
                  aria-label={t.searchPlaceholder}
                  className="w-full h-11 ps-10 pe-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm focus:outline-2 focus:outline-[var(--color-primary)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <select
                  value={archiveSection}
                  onChange={(e) => {
                    setArchiveSection(e.target.value);
                    setArchivePage(1);
                  }}
                  aria-label={t.sectionLabel}
                  className="h-11 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm font-medium"
                >
                  <option value="">{t.allSections}</option>
                  {SECTIONS.map((s) => (
                    <option key={s} value={s}>
                      {lang === 'ar' ? SECTION_LABELS[s].ar : SECTION_LABELS[s].en}
                    </option>
                  ))}
                </select>

                <select
                  value={archiveSubject}
                  onChange={(e) => {
                    setArchiveSubject(e.target.value);
                    setArchivePage(1);
                  }}
                  aria-label={t.allSubjects}
                  className="h-11 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm font-medium"
                >
                  <option value="">{t.allSubjects}</option>
                  {SUBJECT_LIST.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {lang === 'ar' ? sub.ar : sub.en}
                    </option>
                  ))}
                </select>

                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setArchivePage(1);
                  }}
                  aria-label={t.fromDate}
                  title={t.fromDate}
                  className="h-11 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm tabular-nums"
                />

                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setArchivePage(1);
                  }}
                  aria-label={t.toDate}
                  title={t.toDate}
                  className="h-11 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm tabular-nums"
                />

                <RippleButton
                  variant="secondary"
                  onClick={() => {
                    setArchiveSection('');
                    setArchiveSubject('');
                    setDateFrom('');
                    setDateTo('');
                    setSearchQ('');
                    setArchivePage(1);
                  }}
                >
                  {t.resetFilters}
                </RippleButton>
              </div>
            </div>

            {/* Archive Results */}
            {archiveLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <SkeletonCard key={i} lines={2} />
                ))}
              </div>
            ) : archiveItems.length === 0 ? (
              <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-12 text-center text-[var(--color-muted)]">
                <FileText className="w-10 h-10 mx-auto mb-3 opacity-40" />
                <p className="font-semibold">{t.noResults}</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="archive-results-list">
                {archiveItems.map((item) => {
                  const sub = SUBJECTS[item.subjectId as SubjectId];
                  const sTheme = getSubjectTheme(item.subjectId as SubjectId, darkMode);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedDetail(item)}
                      className="text-start rounded-2xl bg-[var(--color-surface)] border p-5 hover:shadow-[var(--shadow-elevated)] transition-all flex items-start gap-4 cursor-pointer"
                      style={{ borderColor: sTheme.border }}
                    >
                      <div
                        className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm"
                        style={{ backgroundColor: sTheme.main, color: sTheme.textOnMain }}
                      >
                        <SubjectIcon subjectId={item.subjectId as SubjectId} className="w-7 h-7" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-muted)] font-semibold">
                          <span className="font-extrabold" style={{ color: sTheme.textOnSoft }}>
                            {sub ? (lang === 'ar' ? sub.ar : sub.en) : item.subjectId}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{item.date}</span>
                          <span aria-hidden="true">·</span>
                          <span>{lang === 'ar' ? DAY_LABELS[item.weekday].ar : DAY_LABELS[item.weekday].en}</span>
                          <span aria-hidden="true">·</span>
                          <span>{lang === 'ar' ? SECTION_LABELS[item.section].ar : SECTION_LABELS[item.section].en}</span>
                          {renderDueBadge(item.dueDate)}
                        </div>
                        <p className="text-sm sm:text-base font-medium text-[var(--color-text)] line-clamp-3 leading-relaxed">
                          {pickText(item.text, lang)}
                        </p>
                        {item.dueDate && (
                          <p className="text-xs text-[var(--color-accent)] font-semibold tabular-nums">
                            {t.dueDateLabel}: {item.dueDate}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Pagination */}
            {archiveTotalPages > 1 && (
              <div className="flex items-center justify-center gap-3 pt-2">
                <RippleButton
                  size="sm"
                  variant="secondary"
                  disabled={archivePage <= 1}
                  onClick={() => setArchivePage((p) => Math.max(1, p - 1))}
                >
                  {t.previous}
                </RippleButton>
                <span className="text-xs font-semibold text-[var(--color-muted)] tabular-nums">
                  {t.pageOf(archivePage, archiveTotalPages)}
                </span>
                <RippleButton
                  size="sm"
                  variant="secondary"
                  disabled={archivePage >= archiveTotalPages}
                  onClick={() => setArchivePage((p) => Math.min(archiveTotalPages, p + 1))}
                >
                  {t.next}
                </RippleButton>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full Assignment Detail Modal */}
      <AnimatePresence>
        {selectedDetail && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
            onClick={() => setSelectedDetail(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              className="w-full max-w-xl max-h-[88vh] overflow-y-auto rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-2xl"
            >
              <div className="relative h-48 overflow-hidden">
                <SubjectArtwork
                  subjectId={selectedDetail.subjectId}
                  compact
                  sizes="(max-width: 768px) 100vw, 640px"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                <button
                  type="button"
                  onClick={() => setSelectedDetail(null)}
                  aria-label={t.close}
                  className="absolute top-3 end-3 w-10 h-10 rounded-full bg-black/45 text-white inline-flex items-center justify-center hover:bg-black/65 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
                <div className="absolute bottom-4 inset-x-5 flex items-end gap-3 text-white">
                  <div
                    className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-md"
                    style={{
                      backgroundColor: getSubjectTheme(selectedDetail.subjectId, darkMode).main,
                      color: getSubjectTheme(selectedDetail.subjectId, darkMode).textOnMain,
                    }}
                  >
                    <SubjectIcon subjectId={selectedDetail.subjectId} className="w-7 h-7" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold opacity-90">
                      {selectedDetail.date} ·{' '}
                      {lang === 'ar' ? DAY_LABELS[selectedDetail.weekday].ar : DAY_LABELS[selectedDetail.weekday].en} ·{' '}
                      {lang === 'ar'
                        ? SECTION_LABELS[selectedDetail.section].ar
                        : SECTION_LABELS[selectedDetail.section].en}
                    </p>
                    <h2 className="text-2xl font-extrabold leading-tight">
                      {lang === 'ar'
                        ? SUBJECTS[selectedDetail.subjectId]?.ar
                        : SUBJECTS[selectedDetail.subjectId]?.en}
                    </h2>
                  </div>
                </div>
              </div>

              <div className="p-6 space-y-5">
                <p className="text-base leading-relaxed whitespace-pre-line">
                  {pickText(selectedDetail.text, lang)}
                </p>

                {selectedDetail.dueDate && (
                  <div className="flex items-center gap-2 text-sm font-bold text-[var(--color-accent)] tabular-nums">
                    <Clock className="w-4 h-4" />
                    <span>
                      {t.dueDateLabel}: {selectedDetail.dueDate}
                    </span>
                    {renderDueBadge(selectedDetail.dueDate)}
                  </div>
                )}

                {selectedDetail.attachmentUrl && (
                  <div className="space-y-2">
                    {selectedDetail.attachmentType.startsWith('image/') ? (
                      <img
                        src={selectedDetail.attachmentUrl}
                        alt={selectedDetail.attachmentName}
                        referrerPolicy="no-referrer"
                        className="w-full rounded-2xl border border-[var(--color-border)] max-h-96 object-contain bg-black/5"
                      />
                    ) : (
                      <a
                        href={selectedDetail.attachmentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--color-primary)] text-white text-sm font-semibold"
                      >
                        <Paperclip className="w-4 h-4" />
                        <span>{selectedDetail.attachmentName || t.downloadAttachment}</span>
                      </a>
                    )}
                  </div>
                )}

                <div className="pt-3 border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShareButtons
                      title={`${SUBJECTS[selectedDetail.subjectId]?.[lang] || selectedDetail.subjectId} (${selectedDetail.date})`}
                      text={pickText(selectedDetail.text, lang).slice(0, 140)}
                      url="/assignments"
                    />
                    {student ? (
                      <RippleButton
                        size="sm"
                        onClick={() => {
                          const target = selectedDetail;
                          setSelectedDetail(null);
                          setCommentTarget({
                            id: target.id,
                            title: `${SUBJECTS[target.subjectId]?.[lang] || target.subjectId} — ${target.date}`,
                          });
                        }}
                      >
                        <PenLine className="w-4 h-4" />
                        <span>{lang === 'ar' ? 'تعليق / سؤال خاص' : 'Private Comment'}</span>
                      </RippleButton>
                    ) : (
                      <RippleButton size="sm" variant="secondary" onClick={() => setShowRegisterModal(true)}>
                        <Lock className="w-4 h-4" />
                        <span>{lang === 'ar' ? 'سجّل للتعليق' : 'Register to comment'}</span>
                      </RippleButton>
                    )}
                  </div>
                  <RippleButton variant="secondary" size="sm" onClick={() => setSelectedDetail(null)}>
                    {t.close}
                  </RippleButton>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Private Comment / Voice Question Sheet */}
      <PrivateCommentSheet
        open={Boolean(commentTarget)}
        onClose={() => setCommentTarget(null)}
        targetType="assignment"
        targetId={commentTarget?.id || ''}
        targetTitle={commentTarget?.title || ''}
      />
    </div>
  );
};
