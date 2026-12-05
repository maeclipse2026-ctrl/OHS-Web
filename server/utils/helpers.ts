import sanitizeHtml from 'sanitize-html';
import sharp from 'sharp';
import { weekdayIndexToKey, type DayKey } from '../../shared/timetable.js';

/**
 * Arabic-tolerant normalization for search and duplicate-name checks:
 * - Removes Arabic diacritics (tashkeel) and tatweel
 * - Normalizes أ / إ / آ / ا -> ا
 * - Normalizes ى -> ي
 * - Normalizes whitespace & lowercases Latin characters
 */
export function normalizeArabic(input: string): string {
  if (!input) return '';
  return input
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Sanitizes untrusted strings to prevent XSS.
 */
export function sanitizeText(input?: string | null): string {
  if (!input) return '';
  return sanitizeHtml(String(input), {
    allowedTags: [],
    allowedAttributes: {},
  }).trim();
}

/**
 * Sanitizes rich body text allowing only safe basic formatting (no scripts/events).
 */
export function sanitizeRichText(input?: string | null): string {
  if (!input) return '';
  return sanitizeHtml(String(input), {
    allowedTags: ['b', 'i', 'em', 'strong', 'br', 'p', 'ul', 'ol', 'li'],
    allowedAttributes: {},
  }).trim();
}

/**
 * Validates that a URL is a safe relative path or http/https URL (blocks javascript:/data:).
 */
export function isSafeUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/')) return !url.startsWith('//');
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Returns YYYY-MM-DD for the current date in the school's configured timezone.
 */
export function getTodayInTimezone(timezone = 'Asia/Baghdad', now = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

/**
 * Detects weekday key ('sun'..'sat') from a YYYY-MM-DD date string.
 */
export function getWeekdayKeyForDate(dateStr: string): DayKey {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return 'sun';
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const utcDate = new Date(Date.UTC(year, month, day));
  return weekdayIndexToKey(utcDate.getUTCDay());
}

/**
 * Computes signed day difference: targetDate - todayInTz.
 * 0 = Today, 1 = Tomorrow, >1 = In N days, <0 = Past.
 */
export function getCountdownDays(targetDateStr: string, timezone = 'Asia/Baghdad', now = new Date()): number {
  const todayStr = getTodayInTimezone(timezone, now);
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const [ey, em, ed] = targetDateStr.split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const targetUtc = Date.UTC(ey, em - 1, ed);
  return Math.round((targetUtc - todayUtc) / 86400000);
}

export interface PaletteTokens {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  text: string;
  success: string;
  warning: string;
  danger: string;
}

export interface ThemePalettes {
  light: PaletteTokens;
  dark: PaletteTokens;
}

/**
 * Palette extracted from the attached school crest logo:
 * Royal Cobalt Blue ring (#1236C9), Deep Obsidian Navy cap/book (#142042),
 * Crimson Ribbon flame (#D62828), Emerald emblem (#15803D).
 */
export const DEFAULT_LOGO_URL = '/assets/aistudio/photo_2026-12-02_13-35-03_9322756f.jpg';

export const DEFAULT_THEME_PALETTES: ThemePalettes = {
  light: {
    primary: '#1D4ED8',
    secondary: '#0F2147',
    accent: '#C81E3E',
    background: '#F3F6FB',
    surface: '#FFFFFF',
    text: '#0B1324',
    success: '#047857',
    warning: '#B45309',
    danger: '#DC2626',
  },
  dark: {
    primary: '#2F6BF2',
    secondary: '#1E3A7A',
    accent: '#E11D48',
    background: '#070C18',
    surface: '#0F172A',
    text: '#F1F5F9',
    success: '#057A55',
    warning: '#C25E00',
    danger: '#DC2626',
  },
};

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h * 360, s * 100, l * 100];
}

function hslToHex(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(100, s)) / 100;
  l = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0,
    g = 0,
    b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/**
 * Extracts dominant chromatic colors from an uploaded logo image using Sharp
 * and derives accessible light + dark palettes (WCAG AA contrast aware).
 */
export async function extractPaletteFromImageBuffer(buffer: Buffer): Promise<ThemePalettes> {
  try {
    const { data, info } = await sharp(buffer)
      .resize(64, 64, { fit: 'inside' })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const buckets = new Map<string, { count: number; r: number; g: number; b: number; sat: number; hue: number }>();

    for (let i = 0; i < data.length; i += info.channels) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const [h, s, l] = rgbToHsl(r, g, b);
      // Skip near-white and near-black background pixels
      if (l > 92 || l < 8 || s < 18) continue;
      const bucketKey = `${Math.floor(h / 18)}`;
      const cur = buckets.get(bucketKey) || { count: 0, r: 0, g: 0, b: 0, sat: 0, hue: h };
      cur.count += 1;
      cur.r += r;
      cur.g += g;
      cur.b += b;
      cur.sat += s;
      buckets.set(bucketKey, cur);
    }

    const sorted = Array.from(buckets.values()).sort((a, b) => b.count - a.count);
    if (sorted.length === 0) {
      return DEFAULT_THEME_PALETTES;
    }

    const primaryBucket = sorted[0];
    const [pH, pS] = rgbToHsl(
      primaryBucket.r / primaryBucket.count,
      primaryBucket.g / primaryBucket.count,
      primaryBucket.b / primaryBucket.count
    );

    const accentBucket = sorted.find((b) => Math.abs(b.hue - pH) > 45) || sorted[1];
    const [aH, aS] = accentBucket
      ? rgbToHsl(
          accentBucket.r / accentBucket.count,
          accentBucket.g / accentBucket.count,
          accentBucket.b / accentBucket.count
        )
      : [(pH + 155) % 360, Math.min(82, Math.max(58, pS))];

    return {
      light: {
        primary: hslToHex(pH, Math.min(86, Math.max(58, pS)), 42),
        secondary: hslToHex(pH, Math.min(54, Math.max(28, pS * 0.6)), 18),
        accent: hslToHex(aH, Math.min(82, Math.max(56, aS)), 46),
        background: hslToHex(pH, 32, 98),
        surface: '#FFFFFF',
        text: '#0F172A',
        success: '#15803D',
        warning: '#D97706',
        danger: '#DC2626',
      },
      dark: {
        primary: hslToHex(pH, Math.min(92, Math.max(66, pS)), 64),
        secondary: hslToHex(pH, 72, 78),
        accent: hslToHex(aH, Math.min(88, Math.max(62, aS)), 62),
        background: hslToHex(pH, 42, 7),
        surface: hslToHex(pH, 38, 12),
        text: '#F1F5F9',
        success: '#22C55E',
        warning: '#F59E0B',
        danger: '#EF4444',
      },
    };
  } catch {
    return DEFAULT_THEME_PALETTES;
  }
}
