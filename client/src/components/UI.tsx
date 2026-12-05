import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Download, RefreshCw, Share, WifiOff, X } from 'lucide-react';
import type { SubjectId } from '@shared/timetable.js';
import { useApp } from '../context/AppContext';
import { SubjectEmojiIcon } from './CustomIcons';

// =========================================================================
// RippleButton: hover lift, press feedback, and subtle click ripple
// =========================================================================
interface RippleButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const RippleButton: React.FC<RippleButtonProps> = ({
  children,
  className = '',
  variant = 'primary',
  size = 'md',
  onClick,
  disabled,
  ...rest
}) => {
  const [ripples, setRipples] = useState<Array<{ id: number; x: number; y: number }>>([]);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!disabled) {
      const rect = e.currentTarget.getBoundingClientRect();
      const id = Date.now() + Math.random();
      setRipples((prev) => [...prev.slice(-2), { id, x: e.clientX - rect.left, y: e.clientY - rect.top }]);
      window.setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 550);
    }
    onClick?.(e);
  };

  const sizeClass =
    size === 'sm'
      ? 'px-3.5 py-2 text-xs min-h-[38px]'
      : size === 'lg'
        ? 'px-6 py-3 text-base min-h-[48px]'
        : 'px-4 py-2.5 text-sm min-h-[44px]';

  const variantClass =
    variant === 'primary'
      ? 'bg-[var(--color-primary)] text-white shadow-[0_6px_16px_-6px_var(--color-primary)] hover:brightness-110'
      : variant === 'danger'
        ? 'bg-[var(--color-danger)] text-white shadow-[0_6px_16px_-6px_var(--color-danger)] hover:brightness-110'
        : variant === 'secondary'
          ? 'bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] shadow-[var(--shadow-card)] hover:border-[var(--color-primary)]/35 hover:bg-[var(--color-primary)]/[0.04]'
          : 'bg-transparent text-[var(--color-text)] hover:bg-[var(--color-primary)]/[0.08]';

  return (
    <button
      onClick={handleClick}
      disabled={disabled}
      className={`relative overflow-hidden inline-flex items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap shrink-0 transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] disabled:opacity-50 disabled:pointer-events-none cursor-pointer ${sizeClass} ${variantClass} ${className}`}
      {...rest}
    >
      {ripples.map((r) => (
        <span key={r.id} className="ripple-circle" style={{ left: r.x, top: r.y }} />
      ))}
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </button>
  );
};

// =========================================================================
// SlidingTabs: Framer Motion shared-layout gliding highlight pill
// =========================================================================
export interface SlidingTabItem<T extends string = string> {
  id: T;
  label: string;
  dotColor?: string;
  icon?: React.ReactNode;
}

interface SlidingTabsProps<T extends string> {
  layoutId: string;
  items: SlidingTabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function SlidingTabs<T extends string>({
  layoutId,
  items,
  activeId,
  onChange,
  className = '',
  size = 'md',
}: SlidingTabsProps<T>) {
  const padClass =
    size === 'sm'
      ? 'px-3 py-1.5 text-xs min-h-[36px]'
      : size === 'lg'
        ? 'px-5 py-3 text-sm sm:text-base min-h-[48px]'
        : 'px-4 py-2 text-sm min-h-[42px]';

  return (
    <div
      role="tablist"
      className={`inline-flex flex-wrap items-center gap-1 p-1.5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-[var(--shadow-card)] ${className}`}
    >
      {items.map((item) => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            role="tab"
            aria-selected={isActive}
            type="button"
            onClick={() => onChange(item.id)}
            className={`relative inline-flex items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] ${padClass} ${
              isActive ? 'text-white' : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            {isActive && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                className="absolute inset-0 rounded-xl bg-[var(--color-primary)] shadow-[0_6px_16px_-6px_var(--color-primary)] ring-1 ring-white/20"
                style={item.dotColor ? { backgroundColor: item.dotColor } : undefined}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-2">
              {item.icon ? (
                <span className="shrink-0 inline-flex items-center">{item.icon}</span>
              ) : (
                item.dotColor && !isActive && (
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.dotColor }}
                    aria-hidden="true"
                  />
                )
              )}
              {item.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// =========================================================================
// SubjectIcon: Custom emoji-style vector SVG icon for all 13 subjects
// =========================================================================
export const SubjectIcon: React.FC<{ subjectId: SubjectId; className?: string }> = ({
  subjectId,
  className = 'w-6 h-6',
}) => <SubjectEmojiIcon subjectId={subjectId} className={className} />;

// =========================================================================
// Skeleton shimmer card
// =========================================================================
export const SkeletonCard: React.FC<{ lines?: number; className?: string }> = ({ lines = 3, className = '' }) => (
  <div
    className={`rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-5 space-y-3 ${className}`}
  >
    <div className="h-32 w-full rounded-xl skeleton-shimmer" />
    <div className="h-5 w-2/3 rounded-lg skeleton-shimmer" />
    {Array.from({ length: lines }).map((_, idx) => (
      <div key={idx} className="h-3.5 rounded-md skeleton-shimmer" style={{ width: `${92 - idx * 14}%` }} />
    ))}
  </div>
);

// =========================================================================
// PWA Install Button + iOS Safari Guide + Offline Banner + Update Prompt
// =========================================================================
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export const PWAInstallButton: React.FC = () => {
  const { t } = useApp();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSModal, setShowIOSModal] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);
    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (isInstalled) return null;

  if (deferredPrompt) {
    return (
      <RippleButton
        size="sm"
        variant="secondary"
        onClick={async () => {
          await deferredPrompt.prompt();
          const { outcome } = await deferredPrompt.userChoice;
          if (outcome === 'accepted') setDeferredPrompt(null);
        }}
        aria-label={t.installApp}
      >
        <Download className="w-4 h-4" />
        <span className="hidden sm:inline">{t.installApp}</span>
      </RippleButton>
    );
  }

  if (isIOS) {
    return (
      <>
        <RippleButton size="sm" variant="secondary" onClick={() => setShowIOSModal(true)} aria-label={t.installApp}>
          <Share className="w-4 h-4" />
          <span className="hidden sm:inline">{t.installApp}</span>
        </RippleButton>
        {showIOSModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold">{t.iosInstallTitle}</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSModal(false)}
                  aria-label={t.close}
                  className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-sm leading-relaxed text-[var(--color-muted)]">{t.iosInstallHint}</p>
              <RippleButton className="w-full" onClick={() => setShowIOSModal(false)}>
                {t.close}
              </RippleButton>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const PWAStatusOverlays: React.FC = () => {
  const { isOnline, t } = useApp();
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [applyUpdate, setApplyUpdate] = useState<(() => void) | null>(null);

  useEffect(() => {
    let mounted = true;
    import('virtual:pwa-register')
      .then(({ registerSW }) => {
        if (!mounted) return;
        const updateSW = registerSW({
          onNeedRefresh() {
            setUpdateAvailable(true);
            setApplyUpdate(() => () => updateSW(true));
          },
        });
      })
      .catch(() => {
        // Ignore in non-SW environments
      });
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <>
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-4 start-4 z-40 flex items-center gap-2 rounded-xl bg-[var(--color-warning)] px-4 py-2.5 text-xs font-semibold text-white shadow-lg"
        >
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>{t.offlineMode}</span>
        </div>
      )}

      {updateAvailable && applyUpdate && (
        <div
          role="status"
          className="fixed bottom-4 end-16 z-40 flex items-center gap-3 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] px-4 py-3 text-sm shadow-xl"
        >
          <RefreshCw className="w-4 h-4 text-[var(--color-primary)] shrink-0" />
          <span className="font-medium">{t.updateAvailable}</span>
          <RippleButton size="sm" onClick={applyUpdate}>
            {t.reloadNow}
          </RippleButton>
          <button
            type="button"
            onClick={() => setUpdateAvailable(false)}
            aria-label={t.dismiss}
            className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </>
  );
};
