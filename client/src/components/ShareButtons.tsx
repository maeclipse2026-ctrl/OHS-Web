import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';
import { useApp } from '../context/AppContext';

interface ShareButtonsProps {
  title: string;
  text: string;
  url: string;
  compact?: boolean;
}

export const ShareButtons: React.FC<ShareButtonsProps> = ({ title, text, url, compact = false }) => {
  const { lang, showToast } = useApp();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const absoluteUrl = url.startsWith('http') ? url : `${window.location.origin}${url}`;
  const sharePayload = `${title}\n${text}\n${absoluteUrl}`.trim();

  const handlePrimaryShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url: absoluteUrl });
        return;
      } catch {
        // User cancelled or browser blocked -> fall through to share menu
      }
    }
    setOpen((v) => !v);
  };

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(absoluteUrl);
      setCopied(true);
      showToast(lang === 'ar' ? 'تم نسخ الرابط!' : 'Link copied to clipboard!', 'success');
      window.setTimeout(() => {
        setCopied(false);
        setOpen(false);
      }, 1000);
    } catch {
      showToast(lang === 'ar' ? 'تعذر نسخ الرابط' : 'Could not copy link', 'error');
    }
  };

  const waHref = `https://wa.me/?text=${encodeURIComponent(sharePayload)}`;
  const tgHref = `https://t.me/share/url?url=${encodeURIComponent(absoluteUrl)}&text=${encodeURIComponent(title)}`;

  return (
    <div ref={wrapRef} className="relative inline-flex" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={handlePrimaryShare}
        aria-label={lang === 'ar' ? 'مشاركة' : 'Share'}
        title={lang === 'ar' ? 'مشاركة' : 'Share'}
        className={`inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] transition-colors cursor-pointer font-bold ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-xs'
        }`}
      >
        <Share2 className="w-3.5 h-3.5" />
        <span>{lang === 'ar' ? 'مشاركة' : 'Share'}</span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute bottom-full mb-2 end-0 w-44 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-2xl p-1.5 space-y-1 z-40"
        >
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[#16A34A]"
          >
            <span>WhatsApp</span>
          </a>
          <a
            href={tgHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[#0284C7]"
          >
            <span>Telegram</span>
          </a>
          <button
            type="button"
            onClick={handleCopy}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer text-start"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[var(--color-success)]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{lang === 'ar' ? 'نسخ الرابط' : 'Copy Link'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
