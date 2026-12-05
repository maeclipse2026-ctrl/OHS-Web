import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { pickText } from '../lib/api';
import { HomeSectionIcon } from '../components/CustomIcons';

export const HomePage: React.FC = () => {
  const { lang, t, settings, latestNews } = useApp();
  const navigate = useNavigate();

  const schoolName = pickText(settings.schoolName, lang);
  const ArrowIcon = lang === 'ar' ? ArrowLeft : ArrowRight;

  const cards = [
    {
      id: 'assignments' as const,
      to: '/assignments',
      title: t.navAssignments,
      subtitle: t.homeAssignmentsDesc,
      gradient: 'from-[var(--color-primary)]/18 via-[var(--color-primary)]/6 to-transparent',
      ringAccent: 'group-hover:border-[var(--color-primary)]/50',
      iconWell:
        'bg-gradient-to-br from-[var(--color-primary)]/18 to-[var(--color-primary)]/5 ring-1 ring-[var(--color-primary)]/25',
      ctaColor: 'text-[var(--color-primary)]',
    },
    {
      id: 'news' as const,
      to: '/news',
      title: t.homeNewsTitle,
      subtitle: t.homeNewsDesc,
      gradient: 'from-[var(--color-accent)]/18 via-[var(--color-accent)]/6 to-transparent',
      ringAccent: 'group-hover:border-[var(--color-accent)]/50',
      iconWell:
        'bg-gradient-to-br from-[var(--color-accent)]/18 to-[var(--color-accent)]/5 ring-1 ring-[var(--color-accent)]/25',
      ctaColor: 'text-[var(--color-accent)]',
      isNews: true,
    },
    {
      id: 'schedule' as const,
      to: '/schedule',
      title: t.navSchedule,
      subtitle: t.homeScheduleDesc,
      gradient: 'from-[var(--color-success)]/18 via-[var(--color-success)]/6 to-transparent',
      ringAccent: 'group-hover:border-[var(--color-success)]/50',
      iconWell:
        'bg-gradient-to-br from-[var(--color-success)]/18 to-[var(--color-success)]/5 ring-1 ring-[var(--color-success)]/25',
      ctaColor: 'text-[var(--color-success)]',
    },
  ];

  return (
    <section className="relative overflow-hidden py-12 sm:py-16 lg:py-20 px-4 sm:px-6 min-h-[calc(100vh-14rem)] flex items-center">
      {/* Fresh harmonized ambient color washes derived from the school crest */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="animate-float-slow absolute -top-28 start-[-6%] w-[28rem] h-[28rem] rounded-full blur-3xl opacity-22 dark:opacity-26"
          style={{ backgroundColor: 'var(--color-primary)' }}
        />
        <div
          className="animate-float-delayed absolute bottom-[-12%] end-[-6%] w-[28rem] h-[28rem] rounded-full blur-3xl opacity-16 dark:opacity-22"
          style={{ backgroundColor: 'var(--color-accent)' }}
        />
        <div
          className="animate-float-slow absolute top-[35%] end-[12%] w-72 h-72 rounded-full blur-3xl opacity-12 dark:opacity-15"
          style={{ backgroundColor: 'var(--color-success)' }}
        />
        <img
          src={settings.logoUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="hidden lg:block absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] object-contain opacity-[0.035] dark:opacity-[0.045] select-none"
        />
      </div>

      <div className="relative z-10 max-w-6xl mx-auto w-full space-y-12">
        {/* Short Heading with School Logo and School Name ONLY */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col items-center text-center gap-4"
        >
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-white p-1.5 shadow-[var(--shadow-elevated)] ring-4 ring-[var(--color-primary)]/20 flex items-center justify-center">
            <img
              src={settings.logoUrl}
              alt={schoolName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain rounded-full"
            />
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[var(--color-text)] max-w-2xl">
            {schoolName}
          </h1>
        </motion.div>

        {/* ONLY the Three Main Section Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8 items-stretch" data-testid="home-section-cards">
          {cards.map((card, idx) => (
            <motion.button
              key={card.id}
              type="button"
              onClick={() => navigate(card.to)}
              initial={{ opacity: 0, y: 26 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, delay: 0.08 * idx, ease: [0.16, 1, 0.3, 1] }}
              whileHover={{ y: -6, rotateX: 1.5, rotateY: lang === 'ar' ? -1.5 : 1.5 }}
              whileTap={{ scale: 0.985 }}
              className={`group relative text-start flex flex-col justify-between rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] ${card.ringAccent} p-7 sm:p-8 shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-elevated)] transition-all duration-300 overflow-hidden cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]`}
            >
              <motion.div
                layoutId={`section-hero-${card.id}`}
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${card.gradient} opacity-75 group-hover:opacity-100 transition-opacity`}
              />

              <div className="relative z-10 space-y-5 w-full">
                <motion.div
                  layoutId={`section-icon-${card.id}`}
                  className={`w-16 h-16 rounded-2xl ${card.iconWell} flex items-center justify-center shadow-sm`}
                >
                  <HomeSectionIcon section={card.id} className="w-10 h-10 drop-shadow-xs" />
                </motion.div>

                <div className="space-y-2">
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-text)]">{card.title}</h2>
                  <p className="text-sm sm:text-base text-[var(--color-muted)] leading-relaxed">{card.subtitle}</p>
                </div>

                {/* Live preview of 3 latest news headlines inside News card */}
                {card.isNews && (
                  <div className="pt-3 border-t border-[var(--color-border)] space-y-2">
                    <p className="text-xs font-bold text-[var(--color-accent)]">{t.latestHeadlines}</p>
                    {latestNews.length === 0 ? (
                      <p className="text-xs text-[var(--color-muted)]">{t.noNewsYet}</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {latestNews.slice(0, 3).map((item) => (
                          <li
                            key={item.id}
                            className="text-xs sm:text-sm text-[var(--color-text)]/90 font-medium line-clamp-1 flex items-center gap-2"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-accent)] shrink-0" aria-hidden="true" />
                            <span className="truncate">{pickText(item.title, lang)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <div className={`relative z-10 pt-6 mt-4 flex items-center gap-2 text-sm font-bold ${card.ctaColor}`}>
                <span>{t.openSection}</span>
                <ArrowIcon className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
              </div>
            </motion.button>
          ))}
        </div>
      </div>
    </section>
  );
};
