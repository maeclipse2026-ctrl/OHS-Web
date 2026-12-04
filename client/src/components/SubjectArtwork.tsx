import React, { useState } from 'react';
import { SUBJECTS, type SubjectId } from '@shared/timetable.js';
import { getSubjectBannerUrls, getSubjectTheme } from '@shared/subjectThemes.js';
import { useApp } from '../context/AppContext';
import { SubjectEmojiIcon } from './CustomIcons';

interface SubjectArtworkProps {
  subjectId: SubjectId;
  className?: string;
  compact?: boolean;
  sizes?: string;
}

/**
 * Serves each subject's unique, scientifically/culturally accurate 4K (3840x2160) WebP
 * illustration with responsive srcSet (640w, 1280w, 3840w), native lazy loading,
 * a soft subject-colored shimmer placeholder while loading, gentle parallax hover shift,
 * and a resilient icon fallback.
 */
export const SubjectArtwork: React.FC<SubjectArtworkProps> = ({
  subjectId,
  className = '',
  compact = false,
  sizes = '(max-width: 640px) 640px, (max-width: 1280px) 1280px, 1920px',
}) => {
  const { darkMode, lang, a11y } = useApp();
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  const theme = getSubjectTheme(subjectId, darkMode);
  const urls = getSubjectBannerUrls(subjectId);
  const subjectInfo = SUBJECTS[subjectId];
  const altLabel = subjectInfo ? (lang === 'ar' ? subjectInfo.ar : subjectInfo.en) : subjectId;

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (a11y.reduceMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = ((e.clientX - rect.left) / rect.width - 0.5) * -8;
    const ry = ((e.clientY - rect.top) / rect.height - 0.5) * -6;
    setParallax({ x: rx, y: ry });
  };

  return (
    <div
      onMouseMove={handleMove}
      onMouseLeave={() => setParallax({ x: 0, y: 0 })}
      className={`relative w-full overflow-hidden select-none ${compact ? 'h-full' : 'aspect-video'} ${className}`}
      style={{
        background: `linear-gradient(135deg, ${theme.gradientFrom} 0%, ${theme.gradientVia} 52%, ${theme.gradientTo} 100%)`,
      }}
    >
      {/* Soft animated placeholder shimmer until WebP image finishes decoding */}
      {!loaded && !failed && (
        <div
          aria-hidden="true"
          className="absolute inset-0 skeleton-shimmer opacity-55 pointer-events-none"
        />
      )}

      {!failed ? (
        <img
          src={urls.src1280}
          srcSet={urls.srcSet}
          sizes={sizes}
          alt={altLabel}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          style={
            a11y.reduceMotion
              ? undefined
              : {
                  transform: `translate3d(${parallax.x}px, ${parallax.y}px, 0) scale(1.06)`,
                  transition: 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1), opacity 300ms ease',
                }
          }
          className={`w-full h-full object-cover ${loaded ? 'opacity-100' : 'opacity-0'}`}
        />
      ) : (
        /* Resilient fallback if offline & uncached */
        <div className="w-full h-full flex items-center justify-center">
          <SubjectEmojiIcon subjectId={subjectId} className="w-16 h-16 drop-shadow-md" />
        </div>
      )}
    </div>
  );
};
