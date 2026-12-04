import React from 'react';
import type { SubjectId } from '@shared/timetable.js';

interface IconProps {
  className?: string;
}

/**
 * Custom emoji-style vector SVG icons designed from scratch on a cohesive 48x48 grid:
 * rounded silhouettes, rich multi-tone fills, subtle glossy highlights, and zero
 * dependence on inconsistent OS/device system emojis.
 */

export const SubjectEmojiIcon: React.FC<{ subjectId: SubjectId; className?: string }> = ({
  subjectId,
  className = 'w-6 h-6',
}) => {
  switch (subjectId) {
    case 'ARABIC':
      // Calligraphy qalam pen + golden nib + inkwell drop
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M12 37C12 33 17 29 22 29C25 29 28 31 28 35C28 39 24 42 18 42C14 42 12 40 12 37Z" fill="#291A10" />
          <path d="M15 36C15 34.5 17 33 19.5 33" stroke="#FDE68A" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
          <path d="M36 6L42 12L24 30L17 31L18 24L36 6Z" fill="#D97706" stroke="#FEF3C7" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M32 10L38 16L34 20L28 14L32 10Z" fill="#92400E" />
          <path d="M18 24L24 30L14 35L18 24Z" fill="#FDE047" stroke="#78350F" strokeWidth="1.5" strokeLinejoin="round" />
          <circle cx="19.5" cy="28.5" r="1.5" fill="#78350F" />
          <path d="M9 40C14 39.5 22 39.5 34 38.5" stroke="#FDE68A" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );

    case 'PHYSICS':
      // High-energy lightning bolt + kinetic wave rings
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <circle cx="24" cy="24" r="19" fill="#0EA5E9" fillOpacity="0.22" stroke="#BAE6FD" strokeWidth="2" strokeDasharray="5 4" />
          <path
            d="M27.5 6L12.5 26.5H23L19.5 42L35.5 21H25L27.5 6Z"
            fill="#FACC15"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M25.5 11.5L17.5 23.5H23.5" stroke="#FEF9C3" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'BIOLOGY':
      // Double-helix DNA with color-coded A-T and G-C base rungs
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <line x1="16" y1="12" x2="32" y2="12" stroke="#FBBF24" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="24" y1="12" x2="32" y2="12" stroke="#FB7185" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="19" y1="19" x2="29" y2="19" stroke="#38BDF8" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="24" y1="19" x2="29" y2="19" stroke="#C084FC" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="19" y1="29" x2="29" y2="29" stroke="#FB7185" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="24" y1="29" x2="29" y2="29" stroke="#FBBF24" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="16" y1="36" x2="32" y2="36" stroke="#C084FC" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="24" y1="36" x2="32" y2="36" stroke="#38BDF8" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M14 7C14 17 34 19 34 24C34 29 14 31 14 41" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
          <path d="M34 7C34 17 14 19 14 24C14 29 34 31 34 41" stroke="#86EFAC" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );

    case 'ISLAMIC':
      // Respectful golden mosque dome, minarets & crescent finial
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          {/* Twin minarets */}
          <rect x="7" y="18" width="5.5" height="22" rx="2" fill="#FFFBEB" stroke="#78350F" strokeWidth="1.4" />
          <path d="M7 18Q9.75 12.5 12.5 18Z" fill="#065F46" />
          <rect x="35.5" y="18" width="5.5" height="22" rx="2" fill="#FFFBEB" stroke="#78350F" strokeWidth="1.4" />
          <path d="M35.5 18Q38.25 12.5 41 18Z" fill="#065F46" />
          {/* Main dome */}
          <path d="M14 27C14 17.5 21 13.5 24 10.5C27 13.5 34 17.5 34 27Z" fill="#065F46" stroke="#FEF3C7" strokeWidth="1.6" />
          {/* Crescent */}
          <path d="M25.2 4.8A3.2 3.2 0 1 0 25.2 10.2A2.4 2.4 0 1 1 25.2 4.8Z" fill="#FFFBEB" />
          {/* Mosque base & arch */}
          <rect x="12" y="27" width="24" height="13" rx="2.5" fill="#FFFBEB" stroke="#78350F" strokeWidth="1.5" />
          <path d="M20.5 40V33.5Q24 29.5 27.5 33.5V40Z" fill="#065F46" />
          <rect x="5" y="39" width="38" height="3.5" rx="1.75" fill="#78350F" />
        </svg>
      );

    case 'ART':
      // Artist paint palette with colorful dollops & brush
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path
            d="M24 8C13.5 8 6 15.5 6 24.5C6 33.5 13.5 40 21.5 40C25 40 26.5 37.5 26 35C25.5 32.8 27.5 31 30 31H34C38.5 31 42 27.5 42 22.8C42 14.5 34 8 24 8Z"
            fill="#FDE68A"
            stroke="#FFFFFF"
            strokeWidth="2"
          />
          <circle cx="14.5" cy="22" r="3.2" fill="#EF4444" />
          <circle cx="19" cy="14.5" r="3.2" fill="#F59E0B" />
          <circle cx="28" cy="14.2" r="3.2" fill="#22C55E" />
          <circle cx="35" cy="19.5" r="3.2" fill="#3B82F6" />
          <circle cx="16.5" cy="31" r="3.2" fill="#8B5CF6" />
          <circle cx="33.5" cy="26.5" r="2.6" fill="#CC217E" />
        </svg>
      );

    case 'CHEMISTRY':
      // Bubbling Erlenmeyer conical flask
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path
            d="M19 9H29V17.5L39.5 36.2C40.7 38.4 39.1 41 36.6 41H11.4C8.9 41 7.3 38.4 8.5 36.2L19 17.5V9Z"
            fill="#FFFFFF"
            fillOpacity="0.22"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M14.5 28H33.5L38.2 36.5C38.8 37.6 38 39 36.7 39H11.3C10 39 9.2 37.6 9.8 36.5L14.5 28Z" fill="#22D3EE" />
          <rect x="16.5" y="7" width="15" height="3.5" rx="1.75" fill="#FFFFFF" />
          <circle cx="21" cy="34" r="2.2" fill="#FFFFFF" />
          <circle cx="28" cy="32.5" r="2.6" fill="#FFFFFF" />
          <circle cx="24.5" cy="23" r="2.1" fill="#F0ABFC" />
          <circle cx="26.5" cy="14.5" r="1.7" fill="#A5F3FC" />
        </svg>
      );

    case 'MATH':
      // Set-square triangle ruler + compass angle arc
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path
            d="M9 39V9L39 39H9Z"
            fill="#FEF3C7"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M15.5 32.5V22L26 32.5H15.5Z" fill="#F76707" />
          <g stroke="#9A3412" strokeWidth="2" strokeLinecap="round">
            <line x1="9" y1="18" x2="12.5" y2="18" />
            <line x1="9" y1="24" x2="13.5" y2="24" />
            <line x1="9" y1="30" x2="12.5" y2="30" />
            <line x1="18" y1="39" x2="18" y2="35.5" />
            <line x1="24" y1="39" x2="24" y2="34.5" />
            <line x1="30" y1="39" x2="30" y2="35.5" />
          </g>
          <path d="M25 11L39 11M32 7V15" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );

    case 'SOCIAL':
      // Colorful Earth globe with accurate green continents
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <circle cx="24" cy="24" r="17.5" fill="#0284C7" stroke="#FFFFFF" strokeWidth="2.2" />
          <path
            d="M12 16C15 12 20 13 21 17C22 20 18 22 19 25C20 28 16 33 13 31C11 28 10 21 12 16Z"
            fill="#4ADE80"
          />
          <path
            d="M27 11C31 11 36 14 37 19C35 21 31 20 29 23C32 25 35 28 33 34C30 37 26 36 25 31C24 27 23 23 26 19C25 16 25 13 27 11Z"
            fill="#4ADE80"
          />
          <ellipse cx="18" cy="15" rx="4.5" ry="2.2" transform="rotate(-28 18 15)" fill="#FFFFFF" opacity="0.3" />
        </svg>
      );

    case 'PE':
      // Classic football with pentagon/hexagon geometry
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <circle cx="24" cy="24" r="17.5" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.2" />
          <polygon points="24,17 30.5,21.8 28,29.5 20,29.5 17.5,21.8" fill="#0F172A" />
          <path d="M24 17V9M30.5 21.8L38 19M28 29.5L33 37M20 29.5L15 37M17.5 21.8L10 19" stroke="#0F172A" strokeWidth="2" />
          <path d="M19 8.5L24 10.5L29 8.5L24 6.5Z" fill="#0F172A" />
          <path d="M38.5 15.5L37 20.5L41 23L41.5 18Z" fill="#0F172A" />
          <path d="M9.5 15.5L11 20.5L7 23L6.5 18Z" fill="#0F172A" />
        </svg>
      );

    case 'ENGLISH':
      // Colorful A / B / C wooden alphabet blocks
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect x="14" y="7" width="19" height="19" rx="4.5" fill="#F43F5E" stroke="#FFFFFF" strokeWidth="1.8" />
          <text x="23.5" y="21" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="13" fontWeight="800" fill="#FFFFFF">A</text>
          <rect x="6" y="23" width="18" height="18" rx="4.5" fill="#FBBF24" stroke="#FFFFFF" strokeWidth="1.8" />
          <text x="15" y="36.5" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="12.5" fontWeight="800" fill="#1E1B4B">B</text>
          <rect x="24" y="23" width="18" height="18" rx="4.5" fill="#34D399" stroke="#FFFFFF" strokeWidth="1.8" />
          <text x="33" y="36.5" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="12.5" fontWeight="800" fill="#064E3B">C</text>
        </svg>
      );

    case 'FRENCH':
      // Golden flaky croissant with tricolor ribbon highlight
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M8 12H20V16H8Z" fill="#1D4ED8" />
          <path d="M18 12H30V16H18Z" fill="#FFFFFF" />
          <path d="M28 12H40V16H28Z" fill="#DC2626" />
          <path
            d="M7 33C8 22 16 17 24 17C32 17 40 22 41 33C37 36.5 33 34 31 30C29 26 19 26 17 30C15 34 11 36.5 7 33Z"
            fill="#F59E0B"
            stroke="#78350F"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M19 18C17.5 23 18.5 27.5 20 28.5M29 18C30.5 23 29.5 27.5 28 28.5" stroke="#92400E" strokeWidth="2" strokeLinecap="round" />
          <path d="M20.5 20.5Q24 19 27.5 20.5" stroke="#FEF3C7" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'ETHICS':
      // Balanced golden scale with warm heart
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M15 41H33L30 37H18L15 41Z" fill="#F59E0B" />
          <rect x="22.5" y="13" width="3" height="25" rx="1.5" fill="#FBBF24" />
          <rect x="10" y="14" width="28" height="3" rx="1.5" fill="#FDE047" />
          <path d="M13 17L9 27H17L13 17Z" stroke="#FEF3C7" strokeWidth="1.5" />
          <path d="M8 27H18C17.2 31 15.2 32.5 13 32.5C10.8 32.5 8.8 31 8 27Z" fill="#F59E0B" />
          <path d="M35 17L31 27H39L35 17Z" stroke="#FEF3C7" strokeWidth="1.5" />
          <path d="M30 27H40C39.2 31 37.2 32.5 35 32.5C32.8 32.5 30.8 31 30 27Z" fill="#F59E0B" />
          <path d="M24 12C23.5 9.2 19 8.5 19 11.8C19 14.2 22.8 16.5 24 17.5C25.2 16.5 29 14.2 29 11.8C29 8.5 24.5 9.2 24 12Z" fill="#FB7185" stroke="#FFFFFF" strokeWidth="1.2" />
        </svg>
      );

    case 'COMPUTER':
      // Modern rounded laptop showing </>
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect x="9" y="10" width="30" height="22" rx="4" fill="#0F172A" stroke="#E2E8F0" strokeWidth="2" />
          <rect x="12" y="13" width="24" height="16" rx="2" fill="#1E293B" />
          <path d="M19 18L15.5 21L19 24M29 18L32.5 21L29 24M25.5 17L22.5 25" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M5 33H43L40.5 37.5C39.8 38.5 38.6 39 37.3 39H10.7C9.4 39 8.2 38.5 7.5 37.5L5 33Z" fill="#CBD5E1" stroke="#475569" strokeWidth="1.5" />
        </svg>
      );
  }
};

// =========================================================================
// Home Page Section Emoji-Style Icons: Assignments 📝, News 📰, Schedule 🗓️
// =========================================================================
export const HomeSectionIcon: React.FC<{ section: 'assignments' | 'news' | 'schedule'; className?: string }> = ({
  section,
  className = 'w-9 h-9',
}) => {
  if (section === 'assignments') {
    return (
      <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
        <rect x="8" y="6" width="26" height="35" rx="5" fill="#FFFFFF" stroke="#1D4ED8" strokeWidth="2.2" />
        <rect x="13" y="12" width="14" height="3" rx="1.5" fill="#93C5FD" />
        <rect x="13" y="19" width="16" height="3" rx="1.5" fill="#CBD5E1" />
        <rect x="13" y="26" width="11" height="3" rx="1.5" fill="#CBD5E1" />
        <path d="M13 33L16 36L22 30" stroke="#10B981" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        {/* Friendly tilted pencil */}
        <g transform="translate(33, 27) rotate(36)">
          <rect x="-4" y="-14" width="8" height="22" rx="2" fill="#FACC15" stroke="#92400E" strokeWidth="1.6" />
          <rect x="-4" y="-16" width="8" height="4.5" rx="1.5" fill="#FB7185" />
          <polygon points="-4,8 4,8 0,15" fill="#FDE68A" stroke="#92400E" strokeWidth="1.2" />
          <polygon points="-1.5,12.5 1.5,12.5 0,15" fill="#0F172A" />
        </g>
      </svg>
    );
  }

  if (section === 'news') {
    return (
      <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
        <rect x="6" y="9" width="32" height="31" rx="5" fill="#FFFFFF" stroke="#C81E3E" strokeWidth="2.2" />
        <path d="M38 15H41C42.1 15 43 15.9 43 17V35C43 37.8 40.8 40 38 40V15Z" fill="#FECDD3" stroke="#C81E3E" strokeWidth="2" />
        <rect x="11" y="14" width="22" height="5.5" rx="2" fill="#E11D48" />
        <rect x="11" y="23" width="11" height="11" rx="2.5" fill="#38BDF8" />
        <rect x="25" y="23" width="8" height="2.8" rx="1.4" fill="#64748B" />
        <rect x="25" y="28" width="8" height="2.8" rx="1.4" fill="#94A3B8" />
        <rect x="25" y="33" width="6" height="2.8" rx="1.4" fill="#94A3B8" />
      </svg>
    );
  }

  // Schedule 🗓️
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="10" width="34" height="31" rx="6" fill="#FFFFFF" stroke="#047857" strokeWidth="2.2" />
      <path d="M7 16C7 12.7 9.7 10 13 10H35C38.3 10 41 12.7 41 16V19H7V16Z" fill="#10B981" />
      <rect x="15" y="6" width="4" height="8" rx="2" fill="#065F46" />
      <rect x="29" y="6" width="4" height="8" rx="2" fill="#065F46" />
      <rect x="12" y="23" width="6" height="5.5" rx="1.8" fill="#A7F3D0" />
      <rect x="21" y="23" width="6" height="5.5" rx="1.8" fill="#FDE047" />
      <rect x="30" y="23" width="6" height="5.5" rx="1.8" fill="#BAE6FD" />
      <rect x="12" y="31.5" width="6" height="5.5" rx="1.8" fill="#E2E8F0" />
      <rect x="21" y="31.5" width="6" height="5.5" rx="1.8" fill="#E2E8F0" />
      <rect x="30" y="31.5" width="6" height="5.5" rx="1.8" fill="#FCA5A5" />
    </svg>
  );
};

// =========================================================================
// News Category Emoji-Style Icons: School 🏫, Holiday 🏖️, Hajj 🕋
// =========================================================================
export const NewsCategoryIcon: React.FC<{
  categoryId?: string;
  nameAr?: string;
  nameEn?: string;
  className?: string;
}> = ({ categoryId = '', nameAr = '', nameEn = '', className = 'w-5 h-5' }) => {
  const key = `${categoryId} ${nameAr} ${nameEn}`.toLowerCase();

  if (key.includes('holiday') || key.includes('عطل') || key.includes('إجازة')) {
    // Holiday 🏖️ — Sunny beach umbrella over golden sand & turquoise sea
    return (
      <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
        <circle cx="36" cy="12" r="5" fill="#FACC15" />
        <path d="M6 34C14 29 34 29 42 35V41H6V34Z" fill="#FDE68A" />
        <path d="M6 37C15 34 25 39 42 35V42H6V37Z" fill="#38BDF8" />
        <line x1="22" y1="15" x2="18" y2="35" stroke="#92400E" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M9 21C11 12 29 9 35 18L9 21Z" fill="#F43F5E" stroke="#FFFFFF" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M17 19.8C18 13.5 23 11.8 27 18.8Z" fill="#FFFFFF" />
      </svg>
    );
  }

  if (key.includes('hajj') || key.includes('حج') || key.includes('عمرة')) {
    // Hajj 🕋 — Respectful, clean simplified Kaaba with golden Kiswah band
    return (
      <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
        <rect x="9" y="10" width="30" height="30" rx="4" fill="#18181B" stroke="#FDE68A" strokeWidth="1.8" />
        <rect x="9" y="17" width="30" height="4.5" fill="#EAB308" />
        <rect x="27" y="25" width="6.5" height="10" rx="1.2" fill="#FACC15" />
        <circle cx="15" cy="19.2" r="1.2" fill="#78350F" />
        <circle cx="24" cy="19.2" r="1.2" fill="#78350F" />
        <circle cx="33" cy="19.2" r="1.2" fill="#78350F" />
      </svg>
    );
  }

  if (key.includes('school') || key.includes('مدرس') || key.includes('أخبار')) {
    // School 🏫 — Friendly school building with roof clock & entrance arch
    return (
      <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
        <rect x="7" y="22" width="34" height="19" rx="3" fill="#FEF3C7" stroke="#1D4ED8" strokeWidth="1.8" />
        <polygon points="24,8 12,18 36,18" fill="#E11D48" stroke="#FFFFFF" strokeWidth="1.5" strokeLinejoin="round" />
        <rect x="15" y="18" width="18" height="23" fill="#FFFFFF" stroke="#1D4ED8" strokeWidth="1.8" />
        <circle cx="24" cy="23.5" r="3.4" fill="#DBEAFE" stroke="#1D4ED8" strokeWidth="1.5" />
        <path d="M24 21.8V23.8L25.4 24.8" stroke="#1D4ED8" strokeWidth="1.3" strokeLinecap="round" />
        <path d="M20.5 41V33.5C20.5 31.6 22 30 24 30C26 30 27.5 31.6 27.5 33.5V41H20.5Z" fill="#1D4ED8" />
        <rect x="9.5" y="27" width="3.5" height="4.5" rx="1" fill="#38BDF8" />
        <rect x="35" y="27" width="3.5" height="4.5" rx="1" fill="#38BDF8" />
      </svg>
    );
  }

  // Generic colorful category icon for any custom admin-created category
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect x="8" y="10" width="32" height="28" rx="6" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="2" />
      <rect x="14" y="17" width="20" height="4" rx="2" fill="#FFFFFF" />
      <rect x="14" y="25" width="13" height="4" rx="2" fill="#E0F2FE" />
    </svg>
  );
};

// =========================================================================
// Notification Severity Emoji-Style Icons: Info, Success, Warning, Urgent
// =========================================================================
export const NotificationSeverityIcon: React.FC<{
  severity: 'info' | 'success' | 'warning' | 'urgent';
  className?: string;
}> = ({ severity, className = 'w-5 h-5' }) => {
  switch (severity) {
    case 'success':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <circle cx="24" cy="24" r="20" fill="#FFFFFF" />
          <circle cx="24" cy="24" r="17" fill="#10B981" />
          <path d="M16 24.5L21.5 30L33 18.5" stroke="#FFFFFF" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'warning':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M24 6L43 39C44 40.8 42.7 43 40.6 43H7.4C5.3 43 4 40.8 5 39L24 6Z" fill="#FEF08A" stroke="#FFFFFF" strokeWidth="2.4" strokeLinejoin="round" />
          <line x1="24" y1="18" x2="24" y2="29" stroke="#78350F" strokeWidth="4.2" strokeLinecap="round" />
          <circle cx="24" cy="35.5" r="2.6" fill="#78350F" />
        </svg>
      );
    case 'urgent':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <circle cx="24" cy="24" r="20" fill="#FFFFFF" />
          <circle cx="24" cy="24" r="17" fill="#EF4444" />
          <path d="M24 13C19.5 13 16.5 16.2 16.5 21V26.5L14 29.5H34L31.5 26.5V21C31.5 16.2 28.5 13 24 13Z" fill="#FEF08A" />
          <circle cx="24" cy="33.5" r="2.8" fill="#FFFFFF" />
        </svg>
      );
    case 'info':
    default:
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <circle cx="24" cy="24" r="20" fill="#FFFFFF" />
          <circle cx="24" cy="24" r="17" fill="#2563EB" />
          <circle cx="24" cy="15.5" r="2.6" fill="#FFFFFF" />
          <line x1="24" y1="22" x2="24" y2="34" stroke="#FFFFFF" strokeWidth="4.2" strokeLinecap="round" />
        </svg>
      );
  }
};

export const AllCategoriesIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <rect x="8" y="8" width="14" height="14" rx="4" fill="#3B82F6" stroke="#FFFFFF" strokeWidth="1.6" />
    <rect x="26" y="8" width="14" height="14" rx="4" fill="#F43F5E" stroke="#FFFFFF" strokeWidth="1.6" />
    <rect x="8" y="26" width="14" height="14" rx="4" fill="#10B981" stroke="#FFFFFF" strokeWidth="1.6" />
    <rect x="26" y="26" width="14" height="14" rx="4" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="1.6" />
  </svg>
);
