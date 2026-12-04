import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Pin, Plus, Save, Trash2, Upload } from 'lucide-react';
import {
  DAY_LABELS,
  getDayLessons,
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
import { useApp } from '../../context/AppContext';
import {
  apiFetch,
  pickText,
  type AssignmentItem,
  type ExamItem,
  type NewsArticle,
  type NewsCategory,
  type TeacherEntry,
} from '../../lib/api';
import { RippleButton } from '../UI';

function getWeekdayFromDate(dateStr: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return 'sun';
  const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  return days[new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay()];
}

async function uploadMediaFile(file: File, imagesOnly = false) {
  const fd = new FormData();
  fd.append('file', file);
  return apiFetch<{ url: string; name: string; type: string }>(
    `/api/admin/upload?imagesOnly=${imagesOnly}`,
    { method: 'POST', body: fd }
  );
}

// =========================================================================
// 2. POST ASSIGNMENT (auto-lists 6 fixed periods for chosen Date + Section(s))
// =========================================================================
export const PostAssignmentTab: React.FC = () => {
  const { lang, meta, showToast } = useApp();
  const [date, setDate] = useState(meta.today);
  const [selectedSections, setSelectedSections] = useState<SectionId[]>(['A']);
  const [drafts, setDrafts] = useState<
    Record<
      string,
      {
        ar: string;
        en: string;
        dueDate: string;
        attachmentUrl: string;
        attachmentName: string;
        attachmentType: string;
      }
    >
  >({});
  const [saving, setSaving] = useState(false);
  const [publishStatus, setPublishStatus] = useState<'published' | 'draft' | 'scheduled'>('published');
  const [scheduledFor, setScheduledFor] = useState('');

  const weekday = getWeekdayFromDate(date);
  const isWeekend = weekday === 'fri' || weekday === 'sat';

  const toggleSection = (s: SectionId) => {
    setSelectedSections((prev) =>
      prev.includes(s) ? (prev.length > 1 ? prev.filter((x) => x !== s) : prev) : [...prev, s]
    );
  };

  const updateDraft = (key: string, field: string, value: string) => {
    setDrafts((prev) => {
      const existing = prev[key] || {
        ar: '',
        en: '',
        dueDate: '',
        attachmentUrl: '',
        attachmentName: '',
        attachmentType: '',
      };
      return {
        ...prev,
        [key]: {
          ...existing,
          [field]: value,
        },
      };
    });
  };

  const handlePublish = async () => {
    if (isWeekend) return;
    setSaving(true);
    try {
      const entries = [];
      for (const sec of selectedSections) {
        const lessons = getDayLessons(sec, weekday as SchoolDayKey) || [];
        for (const l of lessons) {
          const key = `${sec}:${l.period}`;
          const d = drafts[key];
          if (d && (d.ar.trim() || d.en.trim())) {
            entries.push({
              section: sec,
              period: l.period,
              text: { ar: d.ar, en: d.en },
              dueDate: d.dueDate,
              attachmentUrl: d.attachmentUrl,
              attachmentName: d.attachmentName,
              attachmentType: d.attachmentType,
            });
          }
        }
      }
      if (entries.length === 0) {
        showToast(lang === 'ar' ? 'اكتب واجباً واحداً على الأقل قبل النشر.' : 'Enter at least one assignment first.');
        return;
      }
      const res = await apiFetch<{ savedCount: number }>('/api/v1/admin/assignments/publish', {
        method: 'POST',
        body: JSON.stringify({
          date,
          sections: selectedSections,
          entries,
          status: publishStatus,
          scheduledFor: publishStatus === 'scheduled' && scheduledFor ? new Date(scheduledFor).toISOString() : null,
        }),
      });
      showToast(
        publishStatus === 'draft'
          ? lang === 'ar'
            ? `تم حفظ ${res.savedCount} مسودة بنجاح`
            : `Saved ${res.savedCount} draft(s)`
          : publishStatus === 'scheduled'
            ? lang === 'ar'
              ? `تمت جدولة ${res.savedCount} واجب(ات) للنشر التلقائي`
              : `Scheduled ${res.savedCount} assignment(s)`
            : lang === 'ar'
              ? `تم نشر ${res.savedCount} واجب(ات) بنجاح!`
              : `Published ${res.savedCount} assignment(s) successfully!`,
        'success'
      );
      setDrafts({});
      setPublishStatus('published');
      setScheduledFor('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error publishing');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-5 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-[var(--color-muted)]">
            {lang === 'ar' ? 'اختر التاريخ' : 'Select Date'}
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm font-bold tabular-nums"
          />
          <p className="text-xs font-semibold text-[var(--color-primary)]">
            {lang === 'ar'
              ? DAY_LABELS[weekday as keyof typeof DAY_LABELS]?.ar
              : DAY_LABELS[weekday as keyof typeof DAY_LABELS]?.en}
          </p>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-bold text-[var(--color-muted)]">
            {lang === 'ar' ? 'الشعب المستهدفة' : 'Target Section(s)'}
          </p>
          <div className="flex gap-2">
            {SECTIONS.map((s) => {
              const active = selectedSections.includes(s);
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => toggleSection(s)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                      : 'bg-[var(--color-background)] border-[var(--color-border)]'
                  }`}
                >
                  {lang === 'ar' ? SECTION_LABELS[s].ar : SECTION_LABELS[s].en}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-[var(--color-muted)]">
              {lang === 'ar' ? 'حالة النشر' : 'Publish Mode'}
            </label>
            <select
              value={publishStatus}
              onChange={(e) => setPublishStatus(e.target.value as 'published' | 'draft' | 'scheduled')}
              className="h-10 px-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs font-bold"
            >
              <option value="published">{lang === 'ar' ? 'نشر الآن' : 'Publish now'}</option>
              <option value="draft">{lang === 'ar' ? 'حفظ كمسودة' : 'Save as draft'}</option>
              <option value="scheduled">{lang === 'ar' ? 'جدولة النشر' : 'Schedule'}</option>
            </select>
          </div>
          {publishStatus === 'scheduled' && (
            <input
              type="datetime-local"
              value={scheduledFor}
              onChange={(e) => setScheduledFor(e.target.value)}
              required
              className="h-10 px-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs"
            />
          )}
          <RippleButton onClick={handlePublish} disabled={saving || isWeekend}>
            <Save className="w-4 h-4" />
            <span>
              {publishStatus === 'draft'
                ? lang === 'ar'
                  ? 'حفظ كمسودة'
                  : 'Save Draft'
                : publishStatus === 'scheduled'
                  ? lang === 'ar'
                    ? 'جدولة الواجبات'
                    : 'Schedule'
                  : lang === 'ar'
                    ? 'نشر الواجبات'
                    : 'Publish Assignments'}
            </span>
          </RippleButton>
        </div>
      </div>

      {isWeekend ? (
        <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-8 text-center text-sm font-semibold text-[var(--color-muted)]">
          {lang === 'ar'
            ? 'الجمعة والسبت لا يوجد دوام. اختر يوماً من الأحد إلى الخميس.'
            : 'No school on Friday/Saturday. Choose Sunday–Thursday.'}
        </div>
      ) : (
        selectedSections.map((sec) => {
          const lessons = getDayLessons(sec, weekday as SchoolDayKey) || [];
          return (
            <div key={sec} className="space-y-3">
              <h3 className="text-base font-extrabold text-[var(--color-primary)]">
                {lang === 'ar' ? SECTION_LABELS[sec].ar : SECTION_LABELS[sec].en}
              </h3>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {lessons.map((l) => {
                  const key = `${sec}:${l.period}`;
                  const d = drafts[key] || {
                    ar: '',
                    en: '',
                    dueDate: '',
                    attachmentUrl: '',
                    attachmentName: '',
                    attachmentType: '',
                  };
                  return (
                    <div
                      key={key}
                      className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-sm">
                          {l.period}. {lang === 'ar' ? l.subject.ar : l.subject.en}
                        </span>
                        <input
                          type="date"
                          value={d.dueDate}
                          onChange={(e) => updateDraft(key, 'dueDate', e.target.value)}
                          title={lang === 'ar' ? 'موعد التسليم (اختياري)' : 'Due date (optional)'}
                          className="h-8 px-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-xs tabular-nums"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={d.ar}
                        onChange={(e) => updateDraft(key, 'ar', e.target.value)}
                        placeholder={lang === 'ar' ? 'نص الواجب بالعربية...' : 'Assignment in Arabic (optional)...'}
                        className="w-full p-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs"
                      />
                      <textarea
                        rows={2}
                        value={d.en}
                        onChange={(e) => updateDraft(key, 'en', e.target.value)}
                        placeholder={lang === 'ar' ? 'نص الواجب بالإنجليزية (اختياري)...' : 'Assignment in English...'}
                        className="w-full p-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-primary)] cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <span>{d.attachmentName || (lang === 'ar' ? 'إرفاق صورة/ملف' : 'Attach image/file')}</span>
                          <input
                            type="file"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              try {
                                const uploaded = await uploadMediaFile(file);
                                updateDraft(key, 'attachmentUrl', uploaded.url);
                                updateDraft(key, 'attachmentName', uploaded.name);
                                updateDraft(key, 'attachmentType', uploaded.type);
                              } catch (err) {
                                showToast(err instanceof Error ? err.message : 'Upload failed');
                              }
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
};

// =========================================================================
// 3. MANAGE ASSIGNMENTS
// =========================================================================
export const ManageAssignmentsTab: React.FC = () => {
  const { lang, showToast } = useApp();
  const [items, setItems] = useState<AssignmentItem[]>([]);
  const [section, setSection] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [editing, setEditing] = useState<AssignmentItem | null>(null);

  const load = useCallback(async () => {
    const qs = new URLSearchParams({ limit: '40' });
    if (section) qs.set('section', section);
    if (dateFilter) {
      qs.set('dateFrom', dateFilter);
      qs.set('dateTo', dateFilter);
    }
    const res = await apiFetch<{ items: AssignmentItem[] }>(`/api/assignments/archive?${qs.toString()}`);
    setItems(res.items);
  }, [section, dateFilter]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleSaveEdit = async () => {
    if (!editing) return;
    await apiFetch(`/api/admin/assignments/${editing.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ text: editing.text, dueDate: editing.dueDate }),
    });
    setEditing(null);
    showToast(lang === 'ar' ? 'تم تحديث الواجب' : 'Assignment updated');
    load();
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/admin/assignments/${id}`, { method: 'DELETE' });
    showToast(lang === 'ar' ? 'تم حذف الواجب' : 'Assignment deleted');
    load();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <select
          value={section}
          onChange={(e) => setSection(e.target.value)}
          className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-sm"
        >
          <option value="">{lang === 'ar' ? 'كل الشعب' : 'All Sections'}</option>
          {SECTIONS.map((s) => (
            <option key={s} value={s}>
              {lang === 'ar' ? SECTION_LABELS[s].ar : SECTION_LABELS[s].en}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-sm"
        />
      </div>

      {editing && (
        <div className="rounded-2xl bg-[var(--color-surface)] border-2 border-[var(--color-primary)] p-4 space-y-3">
          <h4 className="font-bold text-sm">
            {lang === 'ar' ? 'تعديل الواجب' : 'Edit Assignment'} — {editing.date} ({editing.section})
          </h4>
          <textarea
            rows={2}
            value={editing.text.ar}
            onChange={(e) => setEditing({ ...editing, text: { ...editing.text, ar: e.target.value } })}
            placeholder="Arabic"
            className="w-full p-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
          />
          <textarea
            rows={2}
            value={editing.text.en}
            onChange={(e) => setEditing({ ...editing, text: { ...editing.text, en: e.target.value } })}
            placeholder="English"
            className="w-full p-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
          />
          <div className="flex gap-2">
            <RippleButton size="sm" onClick={handleSaveEdit}>
              {lang === 'ar' ? 'حفظ' : 'Save'}
            </RippleButton>
            <RippleButton size="sm" variant="secondary" onClick={() => setEditing(null)}>
              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
            </RippleButton>
          </div>
        </div>
      )}

      <div className="space-y-2.5">
        {items.map((item) => (
          <div
            key={item.id}
            className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-bold text-[var(--color-primary)] tabular-nums">
                {item.date} · {SECTION_LABELS[item.section][lang]} ·{' '}
                {SUBJECTS[item.subjectId]?.[lang] || item.subjectId}
              </p>
              <p className="text-sm truncate max-w-2xl">{pickText(item.text, lang)}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <RippleButton size="sm" variant="secondary" onClick={() => setEditing(item)}>
                {lang === 'ar' ? 'تعديل' : 'Edit'}
              </RippleButton>
              <RippleButton size="sm" variant="danger" onClick={() => handleDelete(item.id)}>
                <Trash2 className="w-4 h-4" />
              </RippleButton>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// =========================================================================
// 4 & 5. POST & MANAGE NEWS
// =========================================================================
export const NewsAdminTab: React.FC<{ mode: 'post' | 'manage' }> = ({ mode }) => {
  const { lang, categories, showToast } = useApp();
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [categoryId, setCategoryId] = useState(categories[0]?.id || '');
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [bodyAr, setBodyAr] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [pinned, setPinned] = useState(false);
  const [publishStatus, setPublishStatus] = useState<'published' | 'draft' | 'scheduled'>('published');
  const [scheduledFor, setScheduledFor] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    if (!categoryId && categories[0]) setCategoryId(categories[0].id);
  }, [categories, categoryId]);

  const load = useCallback(async () => {
    const res = await apiFetch<{ items: NewsArticle[] }>('/api/news');
    setArticles(res.items);
  }, []);

  useEffect(() => {
    if (mode === 'manage') load().catch(() => {});
  }, [mode, load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      categoryId: categoryId || categories[0]?.id,
      title: { ar: titleAr, en: titleEn },
      body: { ar: bodyAr, en: bodyEn },
      imageUrl,
      pinned,
      status: editingId ? undefined : publishStatus,
      scheduledFor: !editingId && publishStatus === 'scheduled' && scheduledFor ? new Date(scheduledFor).toISOString() : null,
    };
    if (editingId) {
      await apiFetch(`/api/v1/admin/news/${editingId}`, { method: 'PATCH', body: JSON.stringify(payload) });
      setEditingId(null);
      showToast(lang === 'ar' ? 'تم تحديث الخبر' : 'News updated', 'success');
      load();
    } else {
      await apiFetch('/api/v1/admin/news', { method: 'POST', body: JSON.stringify(payload) });
      showToast(
        publishStatus === 'draft'
          ? lang === 'ar'
            ? 'تم حفظ الخبر كمسودة'
            : 'News saved as draft'
          : publishStatus === 'scheduled'
            ? lang === 'ar'
              ? 'تمت جدولة الخبر للنشر التلقائي'
              : 'News scheduled for publishing'
            : lang === 'ar'
              ? 'تم نشر الخبر لجميع الشعب'
              : 'News published to all sections',
        'success'
      );
    }
    setTitleAr('');
    setTitleEn('');
    setBodyAr('');
    setBodyEn('');
    setImageUrl('');
    setPinned(false);
    setPublishStatus('published');
    setScheduledFor('');
  };

  if (mode === 'post' || editingId) {
    return (
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-5 space-y-4 max-w-3xl"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-bold">{lang === 'ar' ? 'القسم' : 'Category'}</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {pickText(c.name, lang)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-4">
            <label className="inline-flex items-center gap-2 text-sm font-bold cursor-pointer h-10">
              <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
              <span>{lang === 'ar' ? 'تثبيت الخبر في الأعلى' : 'Pin to top'}</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <input
            type="text"
            value={titleAr}
            onChange={(e) => setTitleAr(e.target.value)}
            placeholder={lang === 'ar' ? 'العنوان بالعربية' : 'Title (Arabic)'}
            className="h-11 px-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
          />
          <input
            type="text"
            value={titleEn}
            onChange={(e) => setTitleEn(e.target.value)}
            placeholder={lang === 'ar' ? 'العنوان بالإنجليزية (اختياري)' : 'Title (English)'}
            className="h-11 px-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
          />
        </div>

        <textarea
          rows={4}
          value={bodyAr}
          onChange={(e) => setBodyAr(e.target.value)}
          placeholder={lang === 'ar' ? 'نص الخبر بالعربية' : 'Article body (Arabic)'}
          className="w-full p-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
        />
        <textarea
          rows={4}
          value={bodyEn}
          onChange={(e) => setBodyEn(e.target.value)}
          placeholder={lang === 'ar' ? 'نص الخبر بالإنجليزية (اختياري)' : 'Article body (English)'}
          className="w-full p-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--color-primary)] cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>{imageUrl ? (lang === 'ar' ? 'تم رفع الصورة' : 'Image uploaded') : lang === 'ar' ? 'رفع صورة الخبر (اختياري)' : 'Upload news image (optional)'}</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const up = await uploadMediaFile(file, true);
                setImageUrl(up.url);
              }}
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {!editingId && (
              <>
                <select
                  value={publishStatus}
                  onChange={(e) => setPublishStatus(e.target.value as 'published' | 'draft' | 'scheduled')}
                  className="h-10 px-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs font-bold"
                >
                  <option value="published">{lang === 'ar' ? 'نشر الآن' : 'Publish now'}</option>
                  <option value="draft">{lang === 'ar' ? 'حفظ كمسودة' : 'Save as draft'}</option>
                  <option value="scheduled">{lang === 'ar' ? 'جدولة النشر' : 'Schedule'}</option>
                </select>
                {publishStatus === 'scheduled' && (
                  <input
                    type="datetime-local"
                    required
                    value={scheduledFor}
                    onChange={(e) => setScheduledFor(e.target.value)}
                    className="h-10 px-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs"
                  />
                )}
              </>
            )}
            {editingId && (
              <RippleButton type="button" variant="secondary" onClick={() => setEditingId(null)}>
                {lang === 'ar' ? 'إلغاء' : 'Cancel'}
              </RippleButton>
            )}
            <RippleButton type="submit">
              <Save className="w-4 h-4" />
              <span>{editingId ? (lang === 'ar' ? 'حفظ التعديل' : 'Save Changes') : lang === 'ar' ? 'حفظ / نشر' : 'Save / Publish'}</span>
            </RippleButton>
          </div>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-3">
      {articles.map((art) => (
        <div
          key={art.id}
          className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="font-bold text-sm truncate max-w-xl">{pickText(art.title, lang)}</p>
            <p className="text-xs text-[var(--color-muted)] tabular-nums">{art.publishedAt.slice(0, 10)}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <RippleButton
              size="sm"
              variant={art.pinned ? 'primary' : 'secondary'}
              onClick={async () => {
                await apiFetch(`/api/admin/news/${art.id}`, {
                  method: 'PATCH',
                  body: JSON.stringify({ pinned: !art.pinned }),
                });
                load();
              }}
            >
              <Pin className="w-4 h-4" />
            </RippleButton>
            <RippleButton
              size="sm"
              variant="secondary"
              onClick={() => {
                setEditingId(art.id);
                setCategoryId(art.categoryId);
                setTitleAr(art.title.ar);
                setTitleEn(art.title.en);
                setBodyAr(art.body.ar);
                setBodyEn(art.body.en);
                setImageUrl(art.imageUrl);
                setPinned(art.pinned);
              }}
            >
              {lang === 'ar' ? 'تعديل' : 'Edit'}
            </RippleButton>
            <RippleButton
              size="sm"
              variant="danger"
              onClick={async () => {
                await apiFetch(`/api/admin/news/${art.id}`, { method: 'DELETE' });
                load();
              }}
            >
              <Trash2 className="w-4 h-4" />
            </RippleButton>
          </div>
        </div>
      ))}
    </div>
  );
};

// =========================================================================
// 6. NEWS CATEGORIES (Add, Rename, Recolor, Reorder, Delete)
// =========================================================================
export const NewsCategoriesTab: React.FC = () => {
  const { lang, categories, setCategories, showToast } = useApp();
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [color, setColor] = useState('#1236C9');

  const reload = async () => {
    const res = await apiFetch<{ categories: NewsCategory[] }>('/api/news/categories');
    setCategories(res.categories);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameAr.trim() || !nameEn.trim()) return;
    await apiFetch('/api/admin/news-categories', {
      method: 'POST',
      body: JSON.stringify({ name: { ar: nameAr, en: nameEn }, color }),
    });
    setNameAr('');
    setNameEn('');
    showToast(lang === 'ar' ? 'تمت إضافة القسم' : 'Category added');
    reload();
  };

  const reorder = async (index: number, dir: -1 | 1) => {
    const swapIdx = index + dir;
    if (swapIdx < 0 || swapIdx >= categories.length) return;
    const a = categories[index];
    const b = categories[swapIdx];
    await Promise.all([
      apiFetch(`/api/admin/news-categories/${a.id}`, { method: 'PATCH', body: JSON.stringify({ order: swapIdx }) }),
      apiFetch(`/api/admin/news-categories/${b.id}`, { method: 'PATCH', body: JSON.stringify({ order: index }) }),
    ]);
    reload();
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <form
        onSubmit={handleAdd}
        className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 flex flex-wrap items-end gap-3"
      >
        <input
          type="text"
          required
          value={nameAr}
          onChange={(e) => setNameAr(e.target.value)}
          placeholder={lang === 'ar' ? 'اسم القسم بالعربية' : 'Arabic name'}
          className="flex-1 min-w-[150px] h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
        />
        <input
          type="text"
          required
          value={nameEn}
          onChange={(e) => setNameEn(e.target.value)}
          placeholder={lang === 'ar' ? 'اسم القسم بالإنجليزية' : 'English name'}
          className="flex-1 min-w-[150px] h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
        />
        <input
          type="color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          className="w-11 h-10 rounded-xl border border-[var(--color-border)] cursor-pointer"
        />
        <RippleButton type="submit" size="sm">
          <Plus className="w-4 h-4" />
          <span>{lang === 'ar' ? 'إضافة' : 'Add'}</span>
        </RippleButton>
      </form>

      <div className="space-y-2.5">
        {categories.map((cat, idx) => (
          <div
            key={cat.id}
            className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <input
                type="color"
                defaultValue={cat.color}
                onBlur={async (e) => {
                  await apiFetch(`/api/admin/news-categories/${cat.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ color: e.target.value }),
                  });
                  reload();
                }}
                className="w-8 h-8 rounded-lg border border-[var(--color-border)] cursor-pointer"
              />
              <div>
                <p className="font-bold text-sm">
                  {cat.name.ar} / {cat.name.en}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <RippleButton size="sm" variant="secondary" disabled={idx === 0} onClick={() => reorder(idx, -1)}>
                <ArrowUp className="w-4 h-4" />
              </RippleButton>
              <RippleButton
                size="sm"
                variant="secondary"
                disabled={idx === categories.length - 1}
                onClick={() => reorder(idx, 1)}
              >
                <ArrowDown className="w-4 h-4" />
              </RippleButton>
              <RippleButton
                size="sm"
                variant="danger"
                onClick={async () => {
                  await apiFetch(`/api/admin/news-categories/${cat.id}`, { method: 'DELETE' });
                  reload();
                }}
              >
                <Trash2 className="w-4 h-4" />
              </RippleButton>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// =========================================================================
// 7. EXAM SCHEDULE CRUD
// =========================================================================
export const ExamScheduleAdminTab: React.FC = () => {
  const { lang, meta, showToast } = useApp();
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [subjectId, setSubjectId] = useState<SubjectId>('MATH');
  const [sections, setSections] = useState<SectionId[]>(['A', 'B', 'C']);
  const [date, setDate] = useState(meta.today);
  const [time, setTime] = useState('08:30');
  const [notesAr, setNotesAr] = useState('');
  const [notesEn, setNotesEn] = useState('');
  const [publishStatus, setPublishStatus] = useState<'published' | 'draft' | 'scheduled'>('published');
  const [scheduledFor, setScheduledFor] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch<{ items: ExamItem[] }>('/api/v1/exams');
    setExams(res.items);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/v1/admin/exams', {
      method: 'POST',
      body: JSON.stringify({
        subjectId,
        sections,
        date,
        time,
        notes: { ar: notesAr, en: notesEn },
        status: publishStatus,
        scheduledFor: publishStatus === 'scheduled' && scheduledFor ? new Date(scheduledFor).toISOString() : null,
      }),
    });
    setNotesAr('');
    setNotesEn('');
    setPublishStatus('published');
    setScheduledFor('');
    showToast(lang === 'ar' ? 'تم حفظ الامتحان بنجاح' : 'Exam saved successfully', 'success');
    load();
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAdd}
        className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-5 space-y-4 max-w-3xl"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value as SubjectId)}
            className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm font-bold"
          >
            {SUBJECT_LIST.map((s) => (
              <option key={s.id} value={s.id}>
                {lang === 'ar' ? s.ar : s.en}
              </option>
            ))}
          </select>
          <input
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm tabular-nums"
          />
          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm tabular-nums"
          />
        </div>

        <div className="flex items-center gap-2">
          {SECTIONS.map((s) => {
            const on = sections.includes(s);
            return (
              <button
                key={s}
                type="button"
                onClick={() =>
                  setSections((prev) =>
                    prev.includes(s) ? (prev.length > 1 ? prev.filter((x) => x !== s) : prev) : [...prev, s]
                  )
                }
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                  on
                    ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                    : 'bg-[var(--color-background)] border-[var(--color-border)]'
                }`}
              >
                {SECTION_LABELS[s][lang]}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={notesAr}
            onChange={(e) => setNotesAr(e.target.value)}
            placeholder={lang === 'ar' ? 'ملاحظات بالعربية (اختياري)' : 'Notes (Arabic, optional)'}
            className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
          />
          <input
            type="text"
            value={notesEn}
            onChange={(e) => setNotesEn(e.target.value)}
            placeholder={lang === 'ar' ? 'ملاحظات بالإنجليزية (اختياري)' : 'Notes (English, optional)'}
            className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={publishStatus}
            onChange={(e) => setPublishStatus(e.target.value as 'published' | 'draft' | 'scheduled')}
            className="h-9 px-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs font-bold"
          >
            <option value="published">{lang === 'ar' ? 'نشر الآن' : 'Publish now'}</option>
            <option value="draft">{lang === 'ar' ? 'حفظ كمسودة' : 'Save as draft'}</option>
            <option value="scheduled">{lang === 'ar' ? 'جدولة النشر' : 'Schedule'}</option>
          </select>
          {publishStatus === 'scheduled' && (
            <input
              type="datetime-local"
              required
              value={scheduledFor}
              onChange={(e) => setScheduledFor(e.target.value)}
              className="h-9 px-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs"
            />
          )}
          <RippleButton type="submit" size="sm">
            <Plus className="w-4 h-4" />
            <span>{lang === 'ar' ? 'إضافة امتحان' : 'Add Exam'}</span>
          </RippleButton>
        </div>
      </form>

      <div className="space-y-2.5 max-w-3xl">
        {exams.map((ex) => (
          <div
            key={ex.id}
            className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 flex items-center justify-between gap-3"
          >
            <div>
              <p className="font-bold text-sm">
                {SUBJECTS[ex.subjectId]?.[lang]} · <span className="tabular-nums">{ex.date}</span>{' '}
                {ex.time && `(${ex.time})`}
              </p>
              <p className="text-xs text-[var(--color-muted)]">
                {ex.sections.map((s) => SECTION_LABELS[s][lang]).join(' · ')}
              </p>
            </div>
            <RippleButton
              size="sm"
              variant="danger"
              onClick={async () => {
                await apiFetch(`/api/admin/exams/${ex.id}`, { method: 'DELETE' });
                load();
              }}
            >
              <Trash2 className="w-4 h-4" />
            </RippleButton>
          </div>
        ))}
      </div>
    </div>
  );
};

// =========================================================================
// 8. WEEKLY SCHEDULE TEACHERS (Edit optional teacher names; order fixed)
// =========================================================================
export const WeeklyTeachersTab: React.FC = () => {
  const { lang, showToast } = useApp();
  const [section, setSection] = useState<SectionId>('A');
  const [day, setDay] = useState<SchoolDayKey>('sun');
  const [teachers, setTeachers] = useState<Record<string, { ar: string; en: string }>>({});

  useEffect(() => {
    apiFetch<{ teachers: TeacherEntry[] }>('/api/schedule')
      .then((res) => {
        const map: Record<string, { ar: string; en: string }> = {};
        for (const t of res.teachers) {
          map[`${t.section}:${t.day}:${t.period}`] = { ar: t.teacherName.ar, en: t.teacherName.en };
        }
        setTeachers(map);
      })
      .catch(() => {});
  }, []);

  const lessons = TIMETABLE[section][day];

  const saveTeacher = async (period: number) => {
    const key = `${section}:${day}:${period}`;
    const val = teachers[key] || { ar: '', en: '' };
    await apiFetch('/api/admin/teachers', {
      method: 'PUT',
      body: JSON.stringify({ section, day, period, teacherName: val }),
    });
    showToast(lang === 'ar' ? 'تم حفظ اسم المدرس' : 'Teacher saved');
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex flex-wrap gap-3">
        {SECTIONS.map((s) => (
          <RippleButton key={s} size="sm" variant={section === s ? 'primary' : 'secondary'} onClick={() => setSection(s)}>
            {SECTION_LABELS[s][lang]}
          </RippleButton>
        ))}
        <div className="w-px bg-[var(--color-border)] mx-1" />
        {SCHOOL_DAYS.map((d) => (
          <RippleButton key={d} size="sm" variant={day === d ? 'primary' : 'secondary'} onClick={() => setDay(d)}>
            {DAY_LABELS[d][lang]}
          </RippleButton>
        ))}
      </div>

      <div className="space-y-3">
        {lessons.map((subjectId, idx) => {
          const period = idx + 1;
          const key = `${section}:${day}:${period}`;
          const val = teachers[key] || { ar: '', en: '' };
          return (
            <div
              key={key}
              className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-center"
            >
              <div className="font-bold text-sm">
                {period}. {SUBJECTS[subjectId as SubjectId][lang]}
              </div>
              <input
                type="text"
                value={val.ar}
                onChange={(e) => setTeachers((p) => ({ ...p, [key]: { ...val, ar: e.target.value } }))}
                placeholder={lang === 'ar' ? 'اسم المدرس بالعربية' : 'Teacher (Arabic)'}
                className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
              />
              <input
                type="text"
                value={val.en}
                onChange={(e) => setTeachers((p) => ({ ...p, [key]: { ...val, en: e.target.value } }))}
                placeholder={lang === 'ar' ? 'اسم المدرس بالإنجليزية' : 'Teacher (English)'}
                className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
              />
              <RippleButton size="sm" onClick={() => saveTeacher(period)}>
                <Save className="w-4 h-4" />
                <span>{lang === 'ar' ? 'حفظ' : 'Save'}</span>
              </RippleButton>
            </div>
          );
        })}
      </div>
    </div>
  );
};
