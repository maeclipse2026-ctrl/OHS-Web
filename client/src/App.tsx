import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { AppProvider, useApp } from './context/AppContext';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';

// Code-split heavy sections, modals, and the entire Admin Panel for faster initial load
const AssignmentsPage = lazy(() =>
  import('./pages/AssignmentsPage').then((m) => ({ default: m.AssignmentsPage }))
);
const NewsPage = lazy(() =>
  import('./pages/NewsPage').then((m) => ({ default: m.NewsPage }))
);
const SchedulePage = lazy(() =>
  import('./pages/SchedulePage').then((m) => ({ default: m.SchedulePage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);
const RegisterModal = lazy(() =>
  import('./components/RegisterModal').then((m) => ({ default: m.RegisterModal }))
);
const AdminAuthModal = lazy(() =>
  import('./components/AdminAuthModal').then((m) => ({ default: m.AdminAuthModal }))
);
const AdminPanel = lazy(() =>
  import('./components/admin/AdminPanel').then((m) => ({ default: m.AdminPanel }))
);
const MyMessagesModal = lazy(() =>
  import('./components/StudentOverlays').then((m) => ({ default: m.MyMessagesModal }))
);
const PushSettingsModal = lazy(() =>
  import('./components/StudentOverlays').then((m) => ({ default: m.PushSettingsModal }))
);

const PageFallback: React.FC = () => (
  <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-6">
    <div className="h-10 w-56 rounded-xl skeleton-shimmer" />
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      <div className="h-52 rounded-2xl skeleton-shimmer" />
      <div className="h-52 rounded-2xl skeleton-shimmer" />
      <div className="h-52 rounded-2xl skeleton-shimmer" />
    </div>
  </div>
);

const AppShell: React.FC = () => {
  const { a11y } = useApp();
  return (
    <MotionConfig reducedMotion={a11y.reduceMotion ? 'always' : 'user'}>
      <Layout>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/assignments" element={<AssignmentsPage />} />
            <Route path="/news" element={<NewsPage />} />
            <Route path="/news/:id" element={<NewsPage />} />
            <Route path="/schedule" element={<SchedulePage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </Layout>
      <Suspense fallback={null}>
        <RegisterModal />
        <AdminAuthModal />
        <AdminPanel />
        <MyMessagesModal />
        <PushSettingsModal />
      </Suspense>
    </MotionConfig>
  );
};

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </BrowserRouter>
  );
}
