import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Archive,
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  Clock,
  FilePlus2,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  LogOut,
  MessageSquare,
  Newspaper,
  ScrollText,
  Settings,
  Shield,
  UserCheck,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch, pickText, type AdminPermission, type OnlineAdmin } from '../../lib/api';
import { RippleButton } from '../UI';
import {
  ExamScheduleAdminTab,
  ManageAssignmentsTab,
  NewsAdminTab,
  NewsCategoriesTab,
  PostAssignmentTab,
  WeeklyTeachersTab,
} from './AdminContentTabs';
import {
  ActivityLogOwnerTab,
  AdminsOwnerTab,
  LoginRequestsAdminTab,
  NotificationsAdminTab,
  SettingsOwnerTab,
  UsersAdminTab,
} from './AdminManagementTabs';
import {
  BackupOwnerTab,
  CommentsInboxTab,
  ScheduledDraftsTab,
  StatisticsAdminTab,
} from './AdminNewTabs';

type TabKey =
  | 'dashboard'
  | 'postAssignment'
  | 'manageAssignments'
  | 'postNews'
  | 'manageNews'
  | 'newsCategories'
  | 'exams'
  | 'teachers'
  | 'notifications'
  | 'commentsInbox'
  | 'scheduled'
  | 'statistics'
  | 'loginRequests'
  | 'users'
  | 'admins'
  | 'activityLog'
  | 'backups'
  | 'settings';

export const AdminPanel: React.FC = () => {
  const { lang, admin, setAdmin, showAdminPanel, setShowAdminPanel, isOnline, socket, showToast } = useApp();
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [unreadComments, setUnreadComments] = useState(0);
  const [onlineAdmins, setOnlineAdmins] = useState<OnlineAdmin[]>([]);
  const [stats, setStats] = useState<{
    pendingLoginRequests: number;
    todayAssignments: number;
    latestNewsCount: number;
    upcomingExams: number;
    activeNotifications: number;
  } | null>(null);

  const canComments = Boolean(admin && (admin.role === 'owner' || admin.permissions.comments));

  useEffect(() => {
    if (!showAdminPanel || !admin) return;
    socket?.emit('join:admins');
    apiFetch<typeof stats>('/api/v1/admin/dashboard')
      .then((res) => setStats(res))
      .catch(() => {});
    apiFetch<{ items: OnlineAdmin[] }>('/api/v1/admin/online-admins', { silentProgress: true })
      .then((res) => setOnlineAdmins(res.items || []))
      .catch(() => {});
    if (canComments) {
      apiFetch<{ unreadCount: number }>('/api/v1/admin/comments?unread=true', { silentProgress: true })
        .then((res) => setUnreadComments(res.unreadCount || 0))
        .catch(() => {});
    }
  }, [showAdminPanel, admin, activeTab, socket, canComments]);

  useEffect(() => {
    if (!socket || !admin) return;
    const onOnline = (list: OnlineAdmin[]) => setOnlineAdmins(list || []);
    const onNewComment = () => {
      if (canComments) {
        setUnreadComments((c) => c + 1);
        if (showAdminPanel && activeTab !== 'commentsInbox') {
          showToast(
            lang === 'ar' ? 'رسالة خاصة جديدة في صندوق التعليقات' : 'New private comment in Comments Inbox',
            'info'
          );
        }
      }
    };
    socket.on('admins:online', onOnline);
    socket.on('comment:new', onNewComment);
    return () => {
      socket.off('admins:online', onOnline);
      socket.off('comment:new', onNewComment);
    };
  }, [socket, admin, canComments, showAdminPanel, activeTab, showToast, lang]);

  if (!admin) return null;

  const can = (perm: AdminPermission) => admin.role === 'owner' || Boolean(admin.permissions[perm]);
  const isOwner = admin.role === 'owner';

  const sections: Array<{
    id: TabKey;
    labelAr: string;
    labelEn: string;
    icon: React.ComponentType<{ className?: string }>;
    visible: boolean;
    badge?: number;
  }> = [
    { id: 'dashboard', labelAr: 'لوحة التحكم', labelEn: 'Dashboard', icon: LayoutDashboard, visible: true },
    {
      id: 'commentsInbox',
      labelAr: 'صندوق التعليقات',
      labelEn: 'Comments Inbox',
      icon: MessageSquare,
      visible: can('comments'),
      badge: unreadComments,
    },
    { id: 'postAssignment', labelAr: 'نشر واجب', labelEn: 'Post Assignment', icon: FilePlus2, visible: can('assignments') },
    { id: 'manageAssignments', labelAr: 'إدارة الواجبات', labelEn: 'Manage Assignments', icon: ListChecks, visible: can('assignments') },
    { id: 'postNews', labelAr: 'نشر خبر', labelEn: 'Post News', icon: Newspaper, visible: can('news') },
    { id: 'manageNews', labelAr: 'إدارة الأخبار', labelEn: 'Manage News', icon: BookOpen, visible: can('news') },
    { id: 'newsCategories', labelAr: 'أقسام الأخبار', labelEn: 'News Categories', icon: FolderKanban, visible: can('newsCategories') },
    { id: 'exams', labelAr: 'جدول الامتحانات', labelEn: 'Exam Schedule', icon: CalendarDays, visible: can('exams') },
    { id: 'teachers', labelAr: 'المدرسون', labelEn: 'Weekly Teachers', icon: UserCheck, visible: can('teachers') },
    { id: 'notifications', labelAr: 'التنبيهات', labelEn: 'Notifications', icon: Bell, visible: can('notifications') },
    { id: 'scheduled', labelAr: 'المسودات والمجدول', labelEn: 'Drafts & Scheduled', icon: Clock, visible: can('scheduled') },
    { id: 'statistics', labelAr: 'الإحصائيات', labelEn: 'Statistics', icon: BarChart3, visible: can('statistics') },
    {
      id: 'loginRequests',
      labelAr: 'طلبات الدخول',
      labelEn: 'Login Requests',
      icon: Shield,
      visible: can('loginRequests'),
      badge: stats?.pendingLoginRequests || 0,
    },
    { id: 'users', labelAr: 'المستخدمون', labelEn: 'Users', icon: Users, visible: can('users') },
    { id: 'admins', labelAr: 'المشرفون والصلاحيات', labelEn: 'Admins & Permissions', icon: Shield, visible: isOwner },
    { id: 'activityLog', labelAr: 'سجل النشاط', labelEn: 'Activity Log', icon: ScrollText, visible: isOwner },
    { id: 'backups', labelAr: 'النسخ الاحتياطي', labelEn: 'Backups & Restore', icon: Archive, visible: isOwner },
    { id: 'settings', labelAr: 'الإعدادات والألوان', labelEn: 'Settings', icon: Settings, visible: isOwner },
  ];

  const handleLogoutAdmin = async () => {
    await apiFetch('/api/v1/admin/auth/logout', { method: 'POST' }).catch(() => {});
    setAdmin(null);
    setShowAdminPanel(false);
  };

  return (
    <AnimatePresence>
      {showAdminPanel && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          data-testid="admin-panel"
          className="fixed inset-0 z-[70] bg-[var(--color-background)] flex flex-col overflow-hidden"
        >
          {/* Admin Header */}
          <div className="h-16 px-4 sm:px-6 border-b border-[var(--color-border)] bg-[var(--color-surface)] flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[var(--color-primary)] text-white flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-extrabold text-sm sm:text-base truncate">
                  {pickText(admin.displayName, lang)}
                </h2>
                <p className="text-[11px] font-semibold text-[var(--color-muted)] flex items-center gap-2">
                  <span>
                    {isOwner
                      ? lang === 'ar'
                        ? 'المالك (صلاحية كاملة)'
                        : 'Owner (Full Control)'
                      : lang === 'ar'
                        ? 'مشرف'
                        : 'Admin'}
                  </span>
                  {onlineAdmins.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-[var(--color-success)] font-bold">
                      <span className="w-2 h-2 rounded-full bg-[var(--color-success)]" />
                      <span>
                        {onlineAdmins.length} {lang === 'ar' ? 'متصل' : 'online'}
                      </span>
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <RippleButton size="sm" variant="secondary" onClick={handleLogoutAdmin}>
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">{lang === 'ar' ? 'خروج الإدارة' : 'Sign Out'}</span>
              </RippleButton>
              <button
                type="button"
                onClick={() => setShowAdminPanel(false)}
                aria-label="Close admin panel"
                className="w-10 h-10 rounded-xl border border-[var(--color-border)] inline-flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {!isOnline && (
            <div className="bg-[var(--color-danger)] text-white text-xs font-bold px-4 py-2 flex items-center justify-center gap-2">
              <WifiOff className="w-4 h-4" />
              <span>
                {lang === 'ar'
                  ? 'إجراءات الإدارة تتطلب اتصالاً بالإنترنت.'
                  : 'Admin actions require an active internet connection.'}
              </span>
            </div>
          )}

          {/* Body: Sidebar + Active Content */}
          <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
            <aside className="md:w-64 border-b md:border-b-0 md:border-e border-[var(--color-border)] bg-[var(--color-surface)] p-3 overflow-x-auto md:overflow-y-auto shrink-0">
              <div className="flex md:flex-col gap-1">
                {sections
                  .filter((s) => s.visible)
                  .map((sec) => {
                    const Icon = sec.icon;
                    const active = activeTab === sec.id;
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => setActiveTab(sec.id)}
                        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--color-primary)] text-white shadow-xs'
                            : 'text-[var(--color-muted)] hover:text-[var(--color-text)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{lang === 'ar' ? sec.labelAr : sec.labelEn}</span>
                        </span>
                        {sec.badge ? (
                          <span className="px-1.5 py-0.5 rounded-md bg-[var(--color-danger)] text-white text-[11px] font-extrabold tabular-nums">
                            {sec.badge}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
              </div>
            </aside>

            <div className="flex-1 overflow-y-auto p-5 sm:p-7">
              {activeTab === 'dashboard' && (
                <div className="space-y-6 max-w-5xl">
                  <h3 className="text-xl font-extrabold">{lang === 'ar' ? 'ملخص البوابة' : 'Portal Overview'}</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {[
                      {
                        labelAr: 'التعليقات غير المقروءة',
                        labelEn: 'Unread Comments',
                        value: unreadComments,
                      },
                      {
                        labelAr: 'طلبات الدخول المعلّقة',
                        labelEn: 'Pending Requests',
                        value: stats?.pendingLoginRequests ?? 0,
                      },
                      {
                        labelAr: 'واجبات اليوم',
                        labelEn: "Today's Assignments",
                        value: stats?.todayAssignments ?? 0,
                      },
                      {
                        labelAr: 'الأخبار الحديثة',
                        labelEn: 'Latest News',
                        value: stats?.latestNewsCount ?? 0,
                      },
                      {
                        labelAr: 'الامتحانات القادمة',
                        labelEn: 'Upcoming Exams',
                        value: stats?.upcomingExams ?? 0,
                      },
                      {
                        labelAr: 'التنبيهات النشطة',
                        labelEn: 'Active Alerts',
                        value: stats?.activeNotifications ?? 0,
                      },
                    ].map((stat) => (
                      <div
                        key={stat.labelEn}
                        className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-5 space-y-1.5"
                      >
                        <p className="text-xs font-semibold text-[var(--color-muted)]">
                          {lang === 'ar' ? stat.labelAr : stat.labelEn}
                        </p>
                        <p className="text-3xl font-extrabold text-[var(--color-primary)] tabular-nums">
                          {stat.value}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'commentsInbox' && can('comments') && (
                <CommentsInboxTab onUnreadCountChange={setUnreadComments} />
              )}
              {activeTab === 'postAssignment' && <PostAssignmentTab />}
              {activeTab === 'manageAssignments' && <ManageAssignmentsTab />}
              {activeTab === 'postNews' && <NewsAdminTab mode="post" />}
              {activeTab === 'manageNews' && <NewsAdminTab mode="manage" />}
              {activeTab === 'newsCategories' && <NewsCategoriesTab />}
              {activeTab === 'exams' && <ExamScheduleAdminTab />}
              {activeTab === 'teachers' && <WeeklyTeachersTab />}
              {activeTab === 'notifications' && <NotificationsAdminTab />}
              {activeTab === 'scheduled' && can('scheduled') && <ScheduledDraftsTab />}
              {activeTab === 'statistics' && can('statistics') && <StatisticsAdminTab />}
              {activeTab === 'loginRequests' && <LoginRequestsAdminTab />}
              {activeTab === 'users' && <UsersAdminTab />}
              {activeTab === 'admins' && isOwner && <AdminsOwnerTab />}
              {activeTab === 'activityLog' && isOwner && <ActivityLogOwnerTab />}
              {activeTab === 'backups' && isOwner && <BackupOwnerTab />}
              {activeTab === 'settings' && isOwner && <SettingsOwnerTab />}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
