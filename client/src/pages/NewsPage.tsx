import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Lock, Mic, Newspaper, PenLine, Pin, Search, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch, pickText, type NewsArticle, type NewsCategory } from '../lib/api';
import { RippleButton, SkeletonCard, SlidingTabs } from '../components/UI';
import { AllCategoriesIcon, HomeSectionIcon, NewsCategoryIcon } from '../components/CustomIcons';
import { ShareButtons } from '../components/ShareButtons';
import { PrivateCommentSheet } from '../components/PrivateCommentSheet';

function getReadableCategoryColor(hex: string | undefined, darkMode: boolean): string {
  const fallback = darkMode ? '#93C5FD' : 'var(--color-primary)';
  if (!hex || !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex.trim())) return fallback;
  if (!darkMode) return hex;
  const raw = hex.trim().slice(1);
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const toLin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const lum = 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
  if (lum >= 0.28) return hex;
  const mix = (c: number) => Math.round(c + (255 - c) * 0.52);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

export const NewsPage: React.FC = () => {
  const {
    lang,
    t,
    darkMode,
    a11y,
    student,
    setShowRegisterModal,
    categories: ctxCategories,
    settings,
    dataVersion,
    markSectionSeen,
    isItemNew,
  } = useApp();
  const { id: routeArticleId } = useParams<{ id?: string }>();
  const navigate = useNavigate();

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [catDir, setCatDir] = useState(1);
  const [searchQ, setSearchQ] = useState<string>('');
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [categories, setCategories] = useState<NewsCategory[]>(ctxCategories);
  const [loading, setLoading] = useState(true);
  const [activeArticle, setActiveArticle] = useState<NewsArticle | null>(null);
  const [commentTarget, setCommentTarget] = useState<{ id: string; title: string } | null>(null);

  const markedSeenRef = useRef(false);
  useEffect(() => {
    if (!markedSeenRef.current) {
      markedSeenRef.current = true;
      markSectionSeen('news');
      apiFetch('/api/v1/stats/view', {
        method: 'POST',
        body: JSON.stringify({ section: 'news' }),
        silentProgress: true,
      }).catch(() => {});
    }
  }, [markSectionSeen]);

  useEffect(() => {
    if (ctxCategories.length > 0) setCategories(ctxCategories);
  }, [ctxCategories]);

  const loadNews = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (selectedCategory !== 'all') qs.set('categoryId', selectedCategory);
      if (searchQ.trim()) qs.set('q', searchQ.trim());
      const res = await apiFetch<{ items: NewsArticle[]; categories: NewsCategory[] }>(
        `/api/v1/news?${qs.toString()}`,
        { cacheKey: `news:${qs.toString()}` }
      );
      setArticles(res.items);
      if (res.categories.length) setCategories(res.categories);
    } catch {
      setArticles([]);
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, searchQ]);

  useEffect(() => {
    const timer = window.setTimeout(loadNews, 150);
    return () => window.clearTimeout(timer);
  }, [loadNews, dataVersion]);

  // Open deep-linked /news/:id article directly
  useEffect(() => {
    if (!routeArticleId) return;
    const found = articles.find((a) => a.id === routeArticleId);
    if (found) {
      setActiveArticle(found);
      return;
    }
    apiFetch<{ item: NewsArticle }>(`/api/v1/news/${routeArticleId}`)
      .then((res) => setActiveArticle(res.item))
      .catch(() => {});
  }, [routeArticleId, articles]);

  // Update page title & record anonymous article view when an article opens
  useEffect(() => {
    if (!activeArticle) return;
    const artTitle = pickText(activeArticle.title, lang);
    const school = pickText(settings.schoolName, lang);
    if (artTitle) document.title = `${artTitle} — ${school}`;
    apiFetch('/api/v1/stats/view', {
      method: 'POST',
      body: JSON.stringify({
        section: 'news',
        targetId: activeArticle.id,
        titleAr: activeArticle.title.ar,
        titleEn: activeArticle.title.en,
      }),
      silentProgress: true,
    }).catch(() => {});
  }, [activeArticle, lang, settings.schoolName]);

  const openArticle = (article: NewsArticle) => {
    setActiveArticle(article);
    navigate(`/news/${article.id}`, { replace: false });
  };

  const closeArticle = () => {
    setActiveArticle(null);
    if (routeArticleId) navigate('/news', { replace: true });
  };

  const allCategoryIds = ['all', ...categories.map((c) => c.id)];
  const handleCategoryChange = (next: string) => {
    const prevIdx = allCategoryIds.indexOf(selectedCategory);
    const nextIdx = allCategoryIds.indexOf(next);
    setCatDir(nextIdx >= prevIdx ? 1 : -1);
    setSelectedCategory(next);
  };

  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const rtlSign = lang === 'ar' ? -1 : 1;

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-IQ' : 'en-GB', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(new Date(iso));
    } catch {
      return iso.slice(0, 10);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      {/* Shared-element Section Header */}
      <div className="relative overflow-hidden rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] p-5 sm:p-6 shadow-[var(--shadow-card)]">
        <motion.div
          layoutId="section-hero-news"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[var(--color-accent)]/14 via-[var(--color-accent)]/5 to-transparent"
        />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <motion.div
              layoutId="section-icon-news"
              className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[var(--color-accent)]/18 to-[var(--color-accent)]/5 ring-1 ring-[var(--color-accent)]/25 flex items-center justify-center shrink-0 shadow-sm"
            >
              <HomeSectionIcon section="news" className="w-9 h-9" />
            </motion.div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{t.navNews}</h1>
              <p className="text-sm text-[var(--color-muted)] mt-0.5">{t.homeNewsDesc}</p>
            </div>
          </div>

          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-[var(--color-muted)] absolute top-1/2 -translate-y-1/2 start-3.5" />
            <input
              type="search"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder={t.searchNewsPlaceholder}
              aria-label={t.searchNewsPlaceholder}
              className="w-full h-11 ps-10 pe-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-sm focus:outline-2 focus:outline-[var(--color-primary)]"
            />
          </div>
        </div>
      </div>

      {/* Category Filter Row with Sliding Indicator ("All / الكل" first) */}
      <div className="overflow-x-auto pb-1">
        <SlidingTabs
          layoutId="news-category-tabs"
          activeId={selectedCategory}
          onChange={handleCategoryChange}
          items={[
            {
              id: 'all',
              label: t.allCategories,
              icon: <AllCategoriesIcon className="w-5 h-5" />,
            },
            ...categories.map((cat) => ({
              id: cat.id,
              label: pickText(cat.name, lang),
              dotColor: cat.color,
              icon: (
                <NewsCategoryIcon
                  categoryId={cat.id}
                  nameAr={cat.name.ar}
                  nameEn={cat.name.en}
                  className="w-5 h-5"
                />
              ),
            })),
          ]}
        />
      </div>

      {/* News Grid with directional cross-fade */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={selectedCategory}
          initial={{ opacity: 0, x: a11y.reduceMotion ? 0 : catDir * rtlSign * 18 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: a11y.reduceMotion ? 0 : -catDir * rtlSign * 18 }}
          transition={{ duration: a11y.reduceMotion ? 0.01 : 0.2 }}
        >
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <SkeletonCard key={i} />
              ))}
            </div>
          ) : articles.length === 0 ? (
            <div className="rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] p-12 text-center space-y-3 text-[var(--color-muted)]">
              <Newspaper className="w-10 h-10 mx-auto opacity-40" />
              <p className="font-semibold">{t.noNewsYet}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" data-testid="news-articles-grid">
              {articles.map((article, idx) => {
                const cat = categoryMap.get(article.categoryId);
                const title = pickText(article.title, lang);
                const body = pickText(article.body, lang);
                const showNew = isItemNew('news', article.publishedAt || article.createdAt);
                return (
                  <motion.article
                    key={article.id}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.28, delay: Math.min(idx * 0.04, 0.22) }}
                    className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] overflow-hidden shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-elevated)] transition-all flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => openArticle(article)}
                      className="text-start flex flex-col flex-1 cursor-pointer group"
                    >
                      <div className="relative h-44 w-full overflow-hidden bg-[var(--color-secondary)]">
                        {article.imageUrl ? (
                          <img
                            src={article.imageUrl}
                            alt={title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div
                            className="w-full h-full flex items-center justify-center gap-4 relative"
                            style={{
                              background: `linear-gradient(135deg, ${cat?.color || 'var(--color-primary)'} 0%, var(--color-secondary) 100%)`,
                            }}
                          >
                            <img
                              src={settings.logoUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-24 h-24 rounded-full object-cover opacity-20 absolute"
                            />
                            <div className="relative z-10 w-16 h-16 rounded-2xl bg-white/15 backdrop-blur-xs border border-white/25 flex items-center justify-center shadow-lg">
                              <NewsCategoryIcon
                                categoryId={cat?.id}
                                nameAr={cat?.name.ar}
                                nameEn={cat?.name.en}
                                className="w-10 h-10"
                              />
                            </div>
                          </div>
                        )}
                        {article.pinned && (
                          <span className="absolute top-3 start-3 inline-flex items-center gap-1 rounded-lg bg-black/65 backdrop-blur-xs text-white px-2.5 py-1 text-xs font-bold">
                            <Pin className="w-3.5 h-3.5" />
                            {t.pinnedBadge}
                          </span>
                        )}
                        {showNew && (
                          <span className="absolute top-3 end-3 px-2 py-0.5 rounded-lg bg-[var(--color-accent)] text-white text-[10px] font-extrabold shadow-md">
                            {lang === 'ar' ? 'جديد' : 'New'}
                          </span>
                        )}
                      </div>

                      <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-2.5">
                          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-muted)]">
                            {cat && (
                              <span
                                className="inline-flex items-center gap-1.5 font-bold"
                                style={{ color: getReadableCategoryColor(cat.color, darkMode) }}
                              >
                                <NewsCategoryIcon
                                  categoryId={cat.id}
                                  nameAr={cat.name.ar}
                                  nameEn={cat.name.en}
                                  className="w-4 h-4 shrink-0"
                                />
                                {pickText(cat.name, lang)}
                              </span>
                            )}
                            {cat && <span aria-hidden="true">·</span>}
                            <span className="tabular-nums">{formatDate(article.publishedAt)}</span>
                          </div>
                          <h2 className="text-lg font-extrabold leading-snug text-[var(--color-text)] group-hover:text-[var(--color-primary)] transition-colors">
                            {title}
                          </h2>
                          <p className="text-sm text-[var(--color-muted)] leading-relaxed line-clamp-3">{body}</p>
                        </div>

                        <span className="text-xs font-bold text-[var(--color-primary)]">{t.readMore}</span>
                      </div>
                    </button>

                    {/* Card footer: Share + Private Comment */}
                    <div className="px-5 py-3 border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2">
                      <ShareButtons
                        compact
                        title={title}
                        text={body.slice(0, 140)}
                        url={`/news/${article.id}`}
                      />
                      {student ? (
                        <button
                          type="button"
                          onClick={() => setCommentTarget({ id: article.id, title })}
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
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-muted)] hover:text-[var(--color-primary)] text-xs font-bold cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>{lang === 'ar' ? 'سجّل للتعليق' : 'Register to comment'}</span>
                        </button>
                      )}
                    </div>
                  </motion.article>
                );
              })}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Full Article Modal */}
      <AnimatePresence>
        {activeArticle && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
            onClick={closeArticle}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              data-testid="news-article-modal"
              className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-2xl"
            >
              {activeArticle.imageUrl && (
                <div className="relative h-60 sm:h-72 overflow-hidden bg-black/5">
                  <img
                    src={activeArticle.imageUrl}
                    alt={pickText(activeArticle.title, lang)}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="p-6 sm:p-8 space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--color-muted)]">
                      {categoryMap.get(activeArticle.categoryId) && (
                        <span
                          className="inline-flex items-center gap-1.5 font-bold"
                          style={{
                            color: getReadableCategoryColor(categoryMap.get(activeArticle.categoryId)?.color, darkMode),
                          }}
                        >
                          <NewsCategoryIcon
                            categoryId={categoryMap.get(activeArticle.categoryId)?.id}
                            nameAr={categoryMap.get(activeArticle.categoryId)?.name.ar}
                            nameEn={categoryMap.get(activeArticle.categoryId)?.name.en}
                            className="w-4 h-4 shrink-0"
                          />
                          {pickText(categoryMap.get(activeArticle.categoryId)?.name, lang)}
                        </span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatDate(activeArticle.publishedAt)}</span>
                      {activeArticle.createdByName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{pickText(activeArticle.createdByName, lang)}</span>
                        </>
                      )}
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight">
                      {pickText(activeArticle.title, lang)}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={closeArticle}
                    aria-label={t.close}
                    className="p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <p className="text-base leading-relaxed whitespace-pre-line text-[var(--color-text)]/90">
                  {pickText(activeArticle.body, lang)}
                </p>

                <div className="pt-4 border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <ShareButtons
                      title={pickText(activeArticle.title, lang)}
                      text={pickText(activeArticle.body, lang).slice(0, 140)}
                      url={`/news/${activeArticle.id}`}
                    />
                    {student ? (
                      <RippleButton
                        size="sm"
                        onClick={() => {
                          const art = activeArticle;
                          closeArticle();
                          setCommentTarget({ id: art.id, title: pickText(art.title, lang) });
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

                  <RippleButton variant="secondary" size="sm" onClick={closeArticle}>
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
        targetType="news"
        targetId={commentTarget?.id || ''}
        targetTitle={commentTarget?.title || ''}
      />
    </div>
  );
};
