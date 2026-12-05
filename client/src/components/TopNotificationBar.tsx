import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { pickText } from '../lib/api';
import { NotificationSeverityIcon } from './CustomIcons';

export const TopNotificationBar: React.FC = () => {
  const { notifications, dismissNotification, lang, t } = useApp();
  const [expanded, setExpanded] = useState(false);

  if (notifications.length === 0) return null;

  const visible = expanded ? notifications : notifications.slice(0, 3);
  const hiddenCount = Math.max(0, notifications.length - 3);

  const severityStyles = {
    info: {
      bg: 'bg-gradient-to-r from-[var(--color-primary)] via-[var(--color-primary)] to-[var(--color-secondary)] text-white',
      label: t.severityInfo,
    },
    success: {
      bg: 'bg-gradient-to-r from-[var(--color-success)] to-[#065F46] text-white',
      label: t.severitySuccess,
    },
    warning: {
      bg: 'bg-gradient-to-r from-[var(--color-warning)] to-[#92400E] text-white',
      label: t.severityWarning,
    },
    urgent: {
      bg: 'bg-gradient-to-r from-[var(--color-danger)] to-[#991B1B] text-white',
      label: t.severityUrgent,
    },
  };

  return (
    <div className="w-full z-50 relative" aria-live="polite" data-testid="top-notification-bar">
      <AnimatePresence initial={false}>
        {visible.map((notif) => {
          const severity = notif.severity || 'info';
          const style = severityStyles[severity] || severityStyles.info;
          const text = pickText(notif.message, lang);
          return (
            <motion.div
              key={notif.id}
              initial={{ opacity: 0, y: -28 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -24 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className={`${style.bg} border-b border-white/15 shadow-xs`}
            >
              <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm">
                <div className="flex items-center gap-2.5 min-w-0">
                  <NotificationSeverityIcon severity={severity} className="w-5 h-5 shrink-0 drop-shadow-xs" />
                  <span className="font-bold shrink-0">{style.label}:</span>
                  <p className="font-medium leading-snug break-words">{text}</p>
                </div>
                <button
                  type="button"
                  onClick={() => dismissNotification(notif.id)}
                  aria-label={`${t.dismiss} ${text.slice(0, 24)}`}
                  className="p-1.5 rounded-lg hover:bg-white/20 transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>

      {hiddenCount > 0 && (
        <div className="bg-[var(--color-secondary)] text-white text-xs text-center py-1 px-4">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="font-semibold underline underline-offset-2 hover:opacity-90 cursor-pointer"
          >
            {expanded ? t.hideExtra : `+${hiddenCount} ${t.moreNotifications}`}
          </button>
        </div>
      )}
    </div>
  );
};
