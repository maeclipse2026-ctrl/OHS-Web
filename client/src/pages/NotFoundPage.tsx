import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Home, SearchX } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { RippleButton } from '../components/UI';

export const NotFoundPage: React.FC = () => {
  const { lang, settings } = useApp();
  const navigate = useNavigate();

  return (
    <section className="max-w-xl mx-auto px-4 py-16 sm:py-24 text-center space-y-6">
      <div className="relative w-24 h-24 mx-auto">
        <img
          src={settings.logoUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="w-24 h-24 rounded-full object-contain bg-white p-1.5 border border-[var(--color-border)] shadow-[var(--shadow-card)]"
        />
        <span className="absolute -bottom-1 -end-1 w-9 h-9 rounded-xl bg-[var(--color-accent)] text-white flex items-center justify-center shadow-md">
          <SearchX className="w-5 h-5" />
        </span>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-extrabold text-[var(--color-primary)] tabular-nums">404</p>
        <h1 className="text-2xl sm:text-3xl font-extrabold">
          {lang === 'ar' ? 'الصفحة غير موجودة' : 'Page Not Found'}
        </h1>
        <p className="text-sm sm:text-base text-[var(--color-muted)] leading-relaxed">
          {lang === 'ar'
            ? 'الرابط الذي حاولت فتحه غير متوفر أو تم نقله. يمكنك العودة إلى الصفحة الرئيسية للمدرسة.'
            : 'The link you tried to open does not exist or may have moved. You can return to the school home page.'}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <RippleButton onClick={() => navigate('/')}>
          <Home className="w-4 h-4" />
          <span>{lang === 'ar' ? 'العودة للرئيسية' : 'Back to Home'}</span>
        </RippleButton>
        <RippleButton variant="secondary" onClick={() => navigate('/assignments')}>
          <span>{lang === 'ar' ? 'الواجبات' : 'Assignments'}</span>
        </RippleButton>
        <RippleButton variant="secondary" onClick={() => navigate('/news')}>
          <span>{lang === 'ar' ? 'الأخبار' : 'News'}</span>
        </RippleButton>
      </div>
    </section>
  );
};
