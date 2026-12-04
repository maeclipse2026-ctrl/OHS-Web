import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Info,
  KeyRound,
  RotateCcw,
  Save,
  Search,
  Shield,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { SECTION_LABELS, SECTIONS, type SectionId } from '@shared/timetable.js';
import { useApp } from '../../context/AppContext';
import {
  apiFetch,
  pickStudentName,
  pickText,
  type ActivityLogItem,
  type AdminPermission,
  type AdminProfile,
  type LoginRequestItem,
  type NotificationItem,
  type PaletteTokens,
  type SiteSettings,
  type StudentProfile,
} from '../../lib/api';
import { RippleButton } from '../UI';

const PERM_LABELS: Record<AdminPermission, { ar: string; en: string }> = {
  assignments: { ar: 'الواجبات', en: 'Assignments' },
  news: { ar: 'الأخبار', en: 'News' },
  newsCategories: { ar: 'أقسام الأخبار', en: 'News Categories' },
  exams: { ar: 'جدول الامتحانات', en: 'Exam Schedule' },
  teachers: { ar: 'أسماء المدرسين', en: 'Weekly Teachers' },
  notifications: { ar: 'التنبيهات العلوية', en: 'Notifications' },
  loginRequests: { ar: 'طلبات الدخول', en: 'Login Requests' },
  users: { ar: 'المستخدمون', en: 'Users' },
  comments: { ar: 'التعليقات الخاصة والردود', en: 'Private Comments Inbox' },
  statistics: { ar: 'الإحصائيات المجهولة', en: 'Anonymous Statistics' },
  scheduled: { ar: 'المسودات والجدولة', en: 'Drafts & Scheduled' },
};

// =========================================================================
// 9. NOTIFICATIONS (Create with live top-bar preview + manage + dismissals)
// =========================================================================
export const NotificationsAdminTab: React.FC = () => {
  const { lang, showToast } = useApp();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [users, setUsers] = useState<StudentProfile[]>([]);
  const [userSearch, setUserSearch] = useState('');

  const [msgAr, setMsgAr] = useState('');
  const [msgEn, setMsgEn] = useState('');
  const [severity, setSeverity] = useState<'info' | 'success' | 'warning' | 'urgent'>('info');
  const [targetType, setTargetType] = useState<'everyone' | 'section' | 'user'>('everyone');
  const [targetSection, setTargetSection] = useState<SectionId>('A');
  const [targetUserId, setTargetUserId] = useState('');
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');
  const [active, setActive] = useState(true);
  const [publishStatus, setPublishStatus] = useState<'published' | 'draft' | 'scheduled'>('published');
  const [scheduledFor, setScheduledFor] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch<{ items: NotificationItem[] }>('/api/admin/notifications');
    setItems(res.items);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  useEffect(() => {
    if (targetType === 'user') {
      apiFetch<{ items: StudentProfile[] }>(`/api/admin/users?q=${encodeURIComponent(userSearch)}`)
        .then((res) => setUsers(res.items))
        .catch(() => {});
    }
  }, [targetType, userSearch]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgAr.trim() && !msgEn.trim()) return;
    await apiFetch('/api/v1/admin/notifications', {
      method: 'POST',
      body: JSON.stringify({
        message: { ar: msgAr, en: msgEn },
        severity,
        targetType,
        targetSection: targetType === 'section' ? targetSection : null,
        targetUserId: targetType === 'user' ? targetUserId : null,
        startAt: startAt || null,
        endAt: endAt || null,
        active,
        status: publishStatus,
        scheduledFor: publishStatus === 'scheduled' && scheduledFor ? new Date(scheduledFor).toISOString() : null,
      }),
    });
    setMsgAr('');
    setMsgEn('');
    setStartAt('');
    setEndAt('');
    setPublishStatus('published');
    setScheduledFor('');
    showToast(lang === 'ar' ? 'تم حفظ التنبيه بنجاح' : 'Notification saved', 'success');
    load();
  };

  const previewBg = {
    info: 'bg-[var(--color-primary)]',
    success: 'bg-[var(--color-success)]',
    warning: 'bg-[var(--color-warning)]',
    urgent: 'bg-[var(--color-danger)]',
  }[severity];

  const PreviewIcon = {
    info: Info,
    success: CheckCircle2,
    warning: AlertTriangle,
    urgent: AlertCircle,
  }[severity];

  return (
    <div className="space-y-6 max-w-4xl">
      <form
        onSubmit={handleCreate}
        className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-5 space-y-4"
      >
        {/* Live Top-Bar Preview */}
        <div className="space-y-1.5">
          <p className="text-xs font-bold text-[var(--color-muted)]">
            {lang === 'ar' ? 'معاينة مباشرة لشريط التنبيه العلوي' : 'Live Top Bar Preview'}
          </p>
          <div className={`rounded-xl ${previewBg} text-white px-4 py-2.5 flex items-center gap-2.5 text-sm`}>
            <PreviewIcon className="w-4 h-4 shrink-0" />
            <span className="font-medium truncate">
              {lang === 'ar'
                ? msgAr || msgEn || 'سيظهر نص التنبيه هنا فور كتابته...'
                : msgEn || msgAr || 'Your notification message preview appears here...'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={msgAr}
            onChange={(e) => setMsgAr(e.target.value)}
            placeholder={lang === 'ar' ? 'نص التنبيه بالعربية' : 'Message (Arabic)'}
            className="h-11 px-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
          />
          <input
            type="text"
            value={msgEn}
            onChange={(e) => setMsgEn(e.target.value)}
            placeholder={lang === 'ar' ? 'نص التنبيه بالإنجليزية (اختياري)' : 'Message (English)'}
            className="h-11 px-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value as typeof severity)}
            className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm font-bold"
          >
            <option value="info">{lang === 'ar' ? 'معلومة (Info)' : 'Info'}</option>
            <option value="success">{lang === 'ar' ? 'إنجاز (Success)' : 'Success'}</option>
            <option value="warning">{lang === 'ar' ? 'تنبيه (Warning)' : 'Warning'}</option>
            <option value="urgent">{lang === 'ar' ? 'عاجل (Urgent)' : 'Urgent'}</option>
          </select>

          <select
            value={targetType}
            onChange={(e) => setTargetType(e.target.value as typeof targetType)}
            className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm font-bold"
          >
            <option value="everyone">{lang === 'ar' ? 'للجميع' : 'Everyone'}</option>
            <option value="section">{lang === 'ar' ? 'لشعبة محددة' : 'Whole Section'}</option>
            <option value="user">{lang === 'ar' ? 'لطالب محدد' : 'Specific Student'}</option>
          </select>

          {targetType === 'section' && (
            <select
              value={targetSection}
              onChange={(e) => setTargetSection(e.target.value as SectionId)}
              className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm font-bold"
            >
              {SECTIONS.map((s) => (
                <option key={s} value={s}>
                  {SECTION_LABELS[s][lang]}
                </option>
              ))}
            </select>
          )}

          {targetType === 'user' && (
            <div className="space-y-1.5">
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder={lang === 'ar' ? 'ابحث عن الطالب...' : 'Search student...'}
                className="w-full h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
              />
              <select
                value={targetUserId}
                onChange={(e) => setTargetUserId(e.target.value)}
                required
                className="w-full h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs font-semibold"
              >
                <option value="">{lang === 'ar' ? '-- اختر طالباً --' : '-- Select student --'}</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {pickStudentName(u, lang)} ({SECTION_LABELS[u.section][lang]})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
          <div>
            <label className="block text-[11px] font-bold text-[var(--color-muted)] mb-1">
              {lang === 'ar' ? 'بداية الظهور (اختياري)' : 'Start time (optional)'}
            </label>
            <input
              type="datetime-local"
              value={startAt}
              onChange={(e) => setStartAt(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[var(--color-muted)] mb-1">
              {lang === 'ar' ? 'نهاية الظهور (اختياري)' : 'End time (optional)'}
            </label>
            <input
              type="datetime-local"
              value={endAt}
              onChange={(e) => setEndAt(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm font-bold cursor-pointer pt-4">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            <span>{lang === 'ar' ? 'مفعّل فوراً' : 'Active immediately'}</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={publishStatus}
            onChange={(e) => setPublishStatus(e.target.value as 'published' | 'draft' | 'scheduled')}
            className="h-9 px-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs font-bold"
          >
            <option value="published">{lang === 'ar' ? 'إرسال الآن' : 'Publish now'}</option>
            <option value="draft">{lang === 'ar' ? 'حفظ كمسودة' : 'Save as draft'}</option>
            <option value="scheduled">{lang === 'ar' ? 'جدولة الإرسال' : 'Schedule'}</option>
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
            <Save className="w-4 h-4" />
            <span>{lang === 'ar' ? 'إرسال / حفظ التنبيه' : 'Send / Save Notification'}</span>
          </RippleButton>
        </div>
      </form>

      {/* Sent Notifications List */}
      <div className="space-y-2.5">
        {items.map((n) => (
          <div
            key={n.id}
            className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="space-y-1 min-w-0">
              <p className="text-sm font-bold">{pickText(n.message, lang)}</p>
              <p className="text-xs text-[var(--color-muted)] flex flex-wrap gap-2">
                <span>{n.severity.toUpperCase()}</span>
                <span>·</span>
                <span>
                  {n.targetType === 'everyone'
                    ? lang === 'ar'
                      ? 'الجميع'
                      : 'Everyone'
                    : n.targetType === 'section'
                      ? `${lang === 'ar' ? 'شعبة' : 'Section'} ${n.targetSection}`
                      : n.targetUserLabel || n.targetUserId}
                </span>
                <span>·</span>
                <span>
                  {lang === 'ar' ? `أغلقه ${n.dismissalCount || 0} مستخدم` : `Dismissed by ${n.dismissalCount || 0}`}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <RippleButton
                size="sm"
                variant={n.active ? 'primary' : 'secondary'}
                onClick={async () => {
                  await apiFetch(`/api/admin/notifications/${n.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ active: !n.active }),
                  });
                  load();
                }}
              >
                {n.active ? (lang === 'ar' ? 'مفعّل' : 'Active') : lang === 'ar' ? 'متوقف' : 'Off'}
              </RippleButton>
              <RippleButton
                size="sm"
                variant="danger"
                onClick={async () => {
                  await apiFetch(`/api/admin/notifications/${n.id}`, { method: 'DELETE' });
                  load();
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
// 10. LOGIN REQUESTS (Accept + "Sign out the other device" / Reject + History)
// =========================================================================
export const LoginRequestsAdminTab: React.FC = () => {
  const { lang, showToast, socket } = useApp();
  const [items, setItems] = useState<LoginRequestItem[]>([]);
  const [signOutFlags, setSignOutFlags] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    const res = await apiFetch<{ items: LoginRequestItem[] }>('/api/admin/login-requests');
    setItems(res.items);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  useEffect(() => {
    if (!socket) return;
    socket.emit('join:admins');
    const onNew = () => load();
    socket.on('login-request:created', onNew);
    return () => {
      socket.off('login-request:created', onNew);
    };
  }, [socket, load]);

  const handleReview = async (id: string, decision: 'approve' | 'reject') => {
    await apiFetch(`/api/admin/login-requests/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({
        decision,
        signOutOtherDevice: Boolean(signOutFlags[id]),
      }),
    });
    showToast(
      decision === 'approve'
        ? lang === 'ar'
          ? 'تمت الموافقة على الطلب'
          : 'Login request approved'
        : lang === 'ar'
          ? 'تم رفض الطلب'
          : 'Login request rejected'
    );
    load();
  };

  const pending = items.filter((r) => r.status === 'pending');
  const history = items.filter((r) => r.status !== 'pending');

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="space-y-3">
        <h3 className="font-extrabold text-base">
          {lang === 'ar' ? `الطلبات المعلّقة (${pending.length})` : `Pending Requests (${pending.length})`}
        </h3>
        {pending.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]">
            {lang === 'ar' ? 'لا توجد طلبات معلّقة حالياً.' : 'No pending login requests.'}
          </p>
        ) : (
          pending.map((req) => (
            <div
              key={req.id}
              className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-warning)]/40 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-extrabold text-sm">{req.requestedName}</p>
                  <p className="text-xs text-[var(--color-muted)]">
                    {SECTION_LABELS[req.section][lang]} · {req.createdAt.slice(0, 16).replace('T', ' ')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <RippleButton size="sm" onClick={() => handleReview(req.id, 'approve')}>
                    <Check className="w-4 h-4" />
                    <span>{lang === 'ar' ? 'قبول' : 'Accept'}</span>
                  </RippleButton>
                  <RippleButton size="sm" variant="danger" onClick={() => handleReview(req.id, 'reject')}>
                    <X className="w-4 h-4" />
                    <span>{lang === 'ar' ? 'رفض' : 'Reject'}</span>
                  </RippleButton>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(signOutFlags[req.id])}
                  onChange={(e) => setSignOutFlags((p) => ({ ...p, [req.id]: e.target.checked }))}
                />
                <span>{lang === 'ar' ? 'تسجيل خروج الجهاز الآخر' : 'Sign out the other device'}</span>
              </label>
            </div>
          ))
        )}
      </div>

      {history.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="font-extrabold text-base">{lang === 'ar' ? 'السجل السابق' : 'Request History'}</h3>
          {history.map((req) => (
            <div
              key={req.id}
              className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-3.5 flex items-center justify-between text-xs"
            >
              <div>
                <span className="font-bold text-sm">{req.requestedName}</span> · {SECTION_LABELS[req.section][lang]}
              </div>
              <span
                className={`font-bold ${
                  req.status === 'approved' ? 'text-[var(--color-success)]' : 'text-[var(--color-danger)]'
                }`}
              >
                {req.status === 'approved'
                  ? lang === 'ar'
                    ? 'تم القبول'
                    : 'Approved'
                  : lang === 'ar'
                    ? 'مرفوض'
                    : 'Rejected'}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// =========================================================================
// 11. USERS (Search, view, remove, Owner promote to admin)
// =========================================================================
export const UsersAdminTab: React.FC = () => {
  const { lang, admin, showToast } = useApp();
  const [q, setQ] = useState('');
  const [users, setUsers] = useState<StudentProfile[]>([]);
  const [promoting, setPromoting] = useState<StudentProfile | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch<{ items: StudentProfile[] }>(`/api/admin/users?q=${encodeURIComponent(q)}`);
    setUsers(res.items);
  }, [q]);

  useEffect(() => {
    const t = window.setTimeout(() => load().catch(() => {}), 180);
    return () => window.clearTimeout(t);
  }, [load]);

  const handlePromote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoting) return;
    await apiFetch(`/api/admin/users/${promoting.id}/promote`, {
      method: 'POST',
      body: JSON.stringify({
        username,
        password,
        displayNameAr: nameAr,
        displayNameEn: nameEn,
        permissions: { assignments: true, news: true },
      }),
    });
    setPromoting(null);
    setUsername('');
    setPassword('');
    showToast(lang === 'ar' ? 'تمت ترقية الطالب إلى مشرف' : 'Student promoted to admin');
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="relative">
        <Search className="w-4 h-4 text-[var(--color-muted)] absolute top-1/2 -translate-y-1/2 start-3.5" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={lang === 'ar' ? 'ابحث باسم الطالب...' : 'Search registered students...'}
          className="w-full h-11 ps-10 pe-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-sm"
        />
      </div>

      {promoting && (
        <form
          onSubmit={handlePromote}
          className="rounded-2xl bg-[var(--color-surface)] border-2 border-[var(--color-primary)] p-4 space-y-3"
        >
          <h4 className="font-extrabold text-sm">
            {lang === 'ar' ? 'ترقية إلى مشرف' : 'Promote to Admin'}: {pickStudentName(promoting, lang)}
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              required
              placeholder={lang === 'ar' ? 'اسم المستخدم' : 'Username'}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
            />
            <input
              required
              type="password"
              minLength={6}
              placeholder={lang === 'ar' ? 'كلمة المرور' : 'Password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
            />
            <input
              required
              placeholder={lang === 'ar' ? 'الاسم بالعربية' : 'Arabic display name'}
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
            />
            <input
              required
              placeholder={lang === 'ar' ? 'الاسم بالإنجليزية' : 'English display name'}
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
            />
          </div>
          <div className="flex gap-2">
            <RippleButton type="submit" size="sm">
              {lang === 'ar' ? 'تأكيد الترقية' : 'Promote'}
            </RippleButton>
            <RippleButton type="button" size="sm" variant="secondary" onClick={() => setPromoting(null)}>
              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
            </RippleButton>
          </div>
        </form>
      )}

      <div className="space-y-2.5">
        {users.map((u) => (
          <div
            key={u.id}
            className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <p className="font-bold text-sm">{pickStudentName(u, lang)}</p>
              <p className="text-xs text-[var(--color-muted)]">
                {u.grade} · {SECTION_LABELS[u.section][lang]}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {admin?.role === 'owner' && (
                <RippleButton
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setPromoting(u);
                    setNameAr(u.nameAr || u.nameEn);
                    setNameEn(u.nameEn || u.nameAr);
                  }}
                >
                  <Shield className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'ترقية لمشرف' : 'Promote'}</span>
                </RippleButton>
              )}
              <RippleButton
                size="sm"
                variant="danger"
                onClick={async () => {
                  await apiFetch(`/api/admin/users/${u.id}`, { method: 'DELETE' });
                  load();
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
// 12. ADMINS & GRANULAR PERMISSIONS (OWNER ONLY)
// =========================================================================
export const AdminsOwnerTab: React.FC = () => {
  const { lang, showToast } = useApp();
  const [admins, setAdmins] = useState<AdminProfile[]>([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch<{ items: AdminProfile[] }>('/api/admin/admins');
    setAdmins(res.items);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/admins', {
      method: 'POST',
      body: JSON.stringify({
        username,
        password,
        displayNameAr: nameAr,
        displayNameEn: nameEn,
        permissions: {},
      }),
    });
    setUsername('');
    setPassword('');
    setNameAr('');
    setNameEn('');
    showToast(lang === 'ar' ? 'تم إنشاء حساب المشرف' : 'Admin account created');
    load();
  };

  const togglePerm = async (adm: AdminProfile, perm: AdminPermission) => {
    const next = { ...adm.permissions, [perm]: !adm.permissions[perm] };
    await apiFetch(`/api/admin/admins/${adm.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ permissions: next }),
    });
    load();
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <form
        onSubmit={handleCreate}
        className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-5 space-y-3"
      >
        <h3 className="font-extrabold text-sm flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-[var(--color-primary)]" />
          <span>{lang === 'ar' ? 'إنشاء مشرف جديد (الاسم بالعربية والإنجليزية مطلوب)' : 'Create New Admin (AR & EN names required)'}</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            required
            placeholder={lang === 'ar' ? 'اسم المستخدم' : 'Username'}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
          />
          <input
            required
            type="password"
            minLength={6}
            placeholder={lang === 'ar' ? 'كلمة المرور' : 'Password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
          />
          <input
            required
            placeholder={lang === 'ar' ? 'الاسم بالعربية' : 'Arabic Name'}
            value={nameAr}
            onChange={(e) => setNameAr(e.target.value)}
            className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
          />
          <input
            required
            placeholder={lang === 'ar' ? 'الاسم بالإنجليزية' : 'English Name'}
            value={nameEn}
            onChange={(e) => setNameEn(e.target.value)}
            className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
          />
        </div>
        <RippleButton type="submit" size="sm">
          {lang === 'ar' ? 'إنشاء المشرف' : 'Create Admin'}
        </RippleButton>
      </form>

      <div className="space-y-3">
        {admins.map((adm) => (
          <div
            key={adm.id}
            className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="font-extrabold text-base">
                  {pickText(adm.displayName, lang)}{' '}
                  <span className="text-xs font-semibold text-[var(--color-primary)]">
                    ({adm.role === 'owner' ? (lang === 'ar' ? 'المالك' : 'Owner') : adm.username})
                  </span>
                </p>
              </div>
              {adm.role !== 'owner' && (
                <RippleButton
                  size="sm"
                  variant="danger"
                  onClick={async () => {
                    await apiFetch(`/api/admin/admins/${adm.id}`, { method: 'DELETE' });
                    load();
                  }}
                >
                  <Trash2 className="w-4 h-4" />
                </RippleButton>
              )}
            </div>

            {adm.role !== 'owner' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[var(--color-border)]">
                {(Object.keys(PERM_LABELS) as AdminPermission[]).map((perm) => (
                  <label key={perm} className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(adm.permissions[perm])}
                      onChange={() => togglePerm(adm, perm)}
                    />
                    <span>{PERM_LABELS[perm][lang]}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

// =========================================================================
// 13. ACTIVITY LOG (OWNER ONLY — STRICTLY READ-ONLY)
// =========================================================================
export const ActivityLogOwnerTab: React.FC = () => {
  const { lang } = useApp();
  const [items, setItems] = useState<ActivityLogItem[]>([]);
  const [action, setAction] = useState('');
  const [itemType, setItemType] = useState('');
  const [q, setQ] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const load = useCallback(async () => {
    const qs = new URLSearchParams({ page: String(page), limit: '20' });
    if (action) qs.set('action', action);
    if (itemType) qs.set('itemType', itemType);
    if (q.trim()) qs.set('q', q.trim());
    if (dateFrom) qs.set('dateFrom', dateFrom);
    if (dateTo) qs.set('dateTo', dateTo);
    const res = await apiFetch<{ items: ActivityLogItem[]; totalPages: number }>(
      `/api/admin/activity-logs?${qs.toString()}`
    );
    setItems(res.items);
    setTotalPages(res.totalPages);
  }, [action, itemType, q, dateFrom, dateTo, page]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="rounded-xl bg-[var(--color-primary)]/10 border border-[var(--color-primary)]/20 px-4 py-3 text-xs font-semibold text-[var(--color-primary)]">
        {lang === 'ar'
          ? 'سجل النشاط للقراءة فقط ولا يمكن تعديل أو حذف أي سجل منه نهائياً.'
          : 'The Activity Log is strictly read-only — entries can never be edited or deleted.'}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder={lang === 'ar' ? 'بحث في السجل...' : 'Search logs...'}
          className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-sm"
        />
        <select
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
          className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-sm"
        >
          <option value="">{lang === 'ar' ? 'كل الإجراءات' : 'All actions'}</option>
          {[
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
          ].map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <select
          value={itemType}
          onChange={(e) => {
            setItemType(e.target.value);
            setPage(1);
          }}
          className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-sm"
        >
          <option value="">{lang === 'ar' ? 'كل الأنواع' : 'All item types'}</option>
          {[
            'assignment',
            'news',
            'newsCategory',
            'exam',
            'teacher',
            'notification',
            'loginRequest',
            'user',
            'admin',
            'settings',
            'auth',
            'owner',
            'comment',
            'backup',
          ].map((tp) => (
            <option key={tp} value={tp}>
              {tp}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-xs tabular-nums"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-xs tabular-nums"
        />
      </div>

      <div className="space-y-2">
        {items.map((log) => (
          <div
            key={log.id}
            className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
          >
            <div className="space-y-0.5">
              <p className="font-bold">
                {pickText(log.adminName, lang)} ·{' '}
                <span className="text-[var(--color-primary)] font-mono text-xs">{log.action}</span> ·{' '}
                <span className="text-xs text-[var(--color-muted)]">{log.itemType}</span>
              </p>
              <p className="text-xs text-[var(--color-text)]/85">{pickText(log.description, lang)}</p>
            </div>
            <span className="text-xs text-[var(--color-muted)] tabular-nums shrink-0">
              {log.createdAt.slice(0, 19).replace('T', ' ')}
            </span>
          </div>
        ))}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <RippleButton size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            {lang === 'ar' ? 'السابق' : 'Previous'}
          </RippleButton>
          <span className="text-xs font-bold tabular-nums">
            {page} / {totalPages}
          </span>
          <RippleButton
            size="sm"
            variant="secondary"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            {lang === 'ar' ? 'التالي' : 'Next'}
          </RippleButton>
        </div>
      )}
    </div>
  );
};

// =========================================================================
// 14. SETTINGS (OWNER ONLY — Live Palette, Logo Upload + Auto Extract, Password)
// =========================================================================
export const SettingsOwnerTab: React.FC = () => {
  const { lang, settings, setSettings, showToast } = useApp();
  const [draft, setDraft] = useState<SiteSettings>(settings);
  const [paletteMode, setPaletteMode] = useState<'light' | 'dark'>('light');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  // Live preview of color edits before saving
  const updateColor = (key: keyof PaletteTokens, val: string) => {
    const next: SiteSettings = {
      ...draft,
      palette: {
        ...draft.palette,
        [paletteMode]: {
          ...draft.palette[paletteMode],
          [key]: val,
        },
      },
    };
    setDraft(next);
    setSettings(next);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ settings: SiteSettings }>('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          schoolName: draft.schoolName,
          ownerName: draft.ownerName,
          footerText: draft.footerText,
          defaultLanguage: draft.defaultLanguage,
          palette: draft.palette,
        }),
      });
      setSettings(res.settings);
      showToast(lang === 'ar' ? 'تم حفظ الإعدادات وتطبيقها لكل الزوار' : 'Settings saved and applied globally');
    } finally {
      setSaving(false);
    }
  };

  const handleResetToImageColors = async () => {
    const res = await apiFetch<{ settings: SiteSettings }>('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({ resetPalette: true }),
    });
    setSettings(res.settings);
    setDraft(res.settings);
    showToast(lang === 'ar' ? 'تمت استعادة ألوان الشعار الأصلية' : 'Reset to logo image colors');
  };

  const handleUploadLogo = async (file: File) => {
    const fd = new FormData();
    fd.append('logo', file);
    const res = await apiFetch<{ settings: SiteSettings }>('/api/admin/settings/logo', {
      method: 'POST',
      body: fd,
    });
    setSettings(res.settings);
    setDraft(res.settings);
    showToast(
      lang === 'ar'
        ? 'تم تحديث الشعار وتوليد لوحة الألوان تلقائياً!'
        : 'New logo uploaded & palette regenerated automatically!'
    );
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/settings/password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    setCurrentPassword('');
    setNewPassword('');
    showToast(lang === 'ar' ? 'تم تغيير كلمة المرور بنجاح' : 'Password changed successfully');
  };

  const tokenKeys: Array<keyof PaletteTokens> = [
    'primary',
    'secondary',
    'accent',
    'background',
    'surface',
    'text',
    'success',
    'warning',
    'danger',
  ];

  return (
    <div className="space-y-6 max-w-4xl">
      <form
        onSubmit={handleSaveSettings}
        className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-6 space-y-5"
      >
        <h3 className="font-extrabold text-base">
          {lang === 'ar' ? 'الهوية والشعار والألوان' : 'School Identity, Logo & Colors'}
        </h3>

        {/* Logo Upload + Auto-Regenerate Palette */}
        <div className="flex flex-wrap items-center gap-4 p-4 rounded-2xl bg-[var(--color-background)] border border-[var(--color-border)]">
          <img
            src={draft.logoUrl}
            alt="School logo"
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-full object-contain bg-white p-1 border border-[var(--color-border)]"
          />
          <div className="space-y-1 flex-1 min-w-[200px]">
            <p className="text-sm font-bold">{lang === 'ar' ? 'شعار المدرسة' : 'School Logo'}</p>
            <p className="text-xs text-[var(--color-muted)]">
              {lang === 'ar'
                ? 'عند رفع شعار جديد يتم استخراج لوحة الألوان تلقائياً منه.'
                : 'Uploading a new logo automatically regenerates the site palette from it.'}
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--color-primary)] text-white text-xs font-bold cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>{lang === 'ar' ? 'رفع شعار جديد' : 'Upload New Logo'}</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleUploadLogo(file);
              }}
            />
          </label>
        </div>

        {/* Bilingual Names */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-bold">{lang === 'ar' ? 'اسم المدرسة (عربي)' : 'School Name (Arabic)'}</label>
            <input
              type="text"
              required
              value={draft.schoolName.ar}
              onChange={(e) => setDraft({ ...draft, schoolName: { ...draft.schoolName, ar: e.target.value } })}
              className="w-full h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold">{lang === 'ar' ? 'اسم المدرسة (إنجليزي)' : 'School Name (English)'}</label>
            <input
              type="text"
              required
              value={draft.schoolName.en}
              onChange={(e) => setDraft({ ...draft, schoolName: { ...draft.schoolName, en: e.target.value } })}
              className="w-full h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold">{lang === 'ar' ? 'اسم المالك (عربي)' : 'Owner Name (Arabic)'}</label>
            <input
              type="text"
              required
              value={draft.ownerName.ar}
              onChange={(e) => setDraft({ ...draft, ownerName: { ...draft.ownerName, ar: e.target.value } })}
              className="w-full h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold">{lang === 'ar' ? 'اسم المالك (إنجليزي)' : 'Owner Name (English)'}</label>
            <input
              type="text"
              required
              value={draft.ownerName.en}
              onChange={(e) => setDraft({ ...draft, ownerName: { ...draft.ownerName, en: e.target.value } })}
              className="w-full h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold">{lang === 'ar' ? 'نص التذييل (عربي)' : 'Footer Text (Arabic)'}</label>
            <input
              type="text"
              value={draft.footerText.ar}
              onChange={(e) => setDraft({ ...draft, footerText: { ...draft.footerText, ar: e.target.value } })}
              className="w-full h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold">{lang === 'ar' ? 'نص التذييل (إنجليزي)' : 'Footer Text (English)'}</label>
            <input
              type="text"
              value={draft.footerText.en}
              onChange={(e) => setDraft({ ...draft, footerText: { ...draft.footerText, en: e.target.value } })}
              className="w-full h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
            />
          </div>
        </div>

        {/* Manual Palette Editor with Live Preview + Reset */}
        <div className="space-y-3 pt-2 border-t border-[var(--color-border)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <RippleButton
                type="button"
                size="sm"
                variant={paletteMode === 'light' ? 'primary' : 'secondary'}
                onClick={() => setPaletteMode('light')}
              >
                {lang === 'ar' ? 'ألوان الوضع الفاتح' : 'Light Mode Colors'}
              </RippleButton>
              <RippleButton
                type="button"
                size="sm"
                variant={paletteMode === 'dark' ? 'primary' : 'secondary'}
                onClick={() => setPaletteMode('dark')}
              >
                {lang === 'ar' ? 'ألوان الوضع الداكن' : 'Dark Mode Colors'}
              </RippleButton>
            </div>
            <RippleButton type="button" size="sm" variant="secondary" onClick={handleResetToImageColors}>
              <RotateCcw className="w-4 h-4" />
              <span>{lang === 'ar' ? 'استعادة ألوان الصورة' : 'Reset to image colors'}</span>
            </RippleButton>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {tokenKeys.map((key) => (
              <label
                key={key}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-xs font-bold"
              >
                <span className="capitalize">{key}</span>
                <input
                  type="color"
                  value={draft.palette[paletteMode][key]}
                  onChange={(e) => updateColor(key, e.target.value)}
                  className="w-8 h-8 rounded-lg cursor-pointer border-0"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2">
          <select
            value={draft.defaultLanguage}
            onChange={(e) => setDraft({ ...draft, defaultLanguage: e.target.value as 'ar' | 'en' })}
            className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm font-semibold"
          >
            <option value="ar">{lang === 'ar' ? 'اللغة الافتراضية: العربية' : 'Default Language: Arabic'}</option>
            <option value="en">{lang === 'ar' ? 'اللغة الافتراضية: الإنجليزية' : 'Default Language: English'}</option>
          </select>

          <RippleButton type="submit" disabled={saving}>
            <Save className="w-4 h-4" />
            <span>{lang === 'ar' ? 'حفظ الإعدادات' : 'Save Settings'}</span>
          </RippleButton>
        </div>
      </form>

      {/* Change Owner Password */}
      <form
        onSubmit={handleChangePassword}
        className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-6 space-y-4"
      >
        <h3 className="font-extrabold text-base flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-[var(--color-primary)]" />
          <span>{lang === 'ar' ? 'تغيير كلمة مرور المالك' : 'Change Owner Password'}</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder={lang === 'ar' ? 'كلمة المرور الحالية' : 'Current password'}
            className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
          />
          <input
            type="password"
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder={lang === 'ar' ? 'كلمة المرور الجديدة (6+)' : 'New password (min 6)'}
            className="h-10 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm"
          />
        </div>
        <RippleButton type="submit" size="sm">
          {lang === 'ar' ? 'تحديث كلمة المرور' : 'Update Password'}
        </RippleButton>
      </form>
    </div>
  );
};
