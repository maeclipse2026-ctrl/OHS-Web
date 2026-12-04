import dotenv from 'dotenv';
import crypto from 'crypto';

dotenv.config();

function cleanEnv(value: string | undefined, fallback = ''): string {
  const trimmed = (value ?? fallback).trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function normalizeVapidSubject(raw: string | undefined): string {
  const cleaned = cleanEnv(raw, 'mailto:admin@example.com');
  if (!cleaned) return 'mailto:admin@example.com';
  const candidate =
    !/^(mailto:|https?:\/\/)/i.test(cleaned) && cleaned.includes('@')
      ? `mailto:${cleaned}`
      : cleaned;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'mailto:' || parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return candidate;
    }
  } catch {
    // fall through to safe default
  }
  return 'mailto:admin@example.com';
}

const rawJwtSecret = cleanEnv(process.env.JWT_SECRET);
const isPlaceholderSecret =
  !rawJwtSecret || rawJwtSecret === 'CHANGE_ME_TO_A_LONG_RANDOM_STRING' || rawJwtSecret.length < 16;

// Use an ephemeral random secret in memory if JWT_SECRET is still a placeholder
const runtimeJwtSecret = isPlaceholderSecret
  ? crypto.randomBytes(32).toString('hex')
  : rawJwtSecret;

const rawGeminiKey = cleanEnv(process.env.GEMINI_API_KEY);
const isGeminiConfigured = Boolean(
  rawGeminiKey && rawGeminiKey !== 'MY_GEMINI_API_KEY' && rawGeminiKey.length > 8
);

const vapidPublicKey = cleanEnv(process.env.VAPID_PUBLIC_KEY);
const vapidPrivateKey = cleanEnv(process.env.VAPID_PRIVATE_KEY);
const vapidSubject = normalizeVapidSubject(process.env.VAPID_SUBJECT);
const webPushEnabled = Boolean(vapidPublicKey.length > 20 && vapidPrivateKey.length > 20);

export const config = {
  nodeEnv: cleanEnv(process.env.NODE_ENV, 'development'),
  isProd: cleanEnv(process.env.NODE_ENV) === 'production',
  port: Number(process.env.PORT) || 3000,
  clientUrl: cleanEnv(process.env.CLIENT_URL, 'http://localhost:3000'),
  mongodbUri: cleanEnv(process.env.MONGODB_URI),
  mongodbDbName: cleanEnv(process.env.MONGODB_DB_NAME, 'school_site'),
  jwtSecret: runtimeJwtSecret,
  jwtExpiresIn: cleanEnv(process.env.JWT_EXPIRES_IN, '30d'),
  ownerSetupKey: cleanEnv(process.env.OWNER_SETUP_KEY, 'CHANGE_ME_ONE_TIME_SETUP_KEY'),
  sessionIdleDays: Math.max(1, Number(process.env.SESSION_IDLE_DAYS) || 30),
  appTimezone: cleanEnv(process.env.APP_TIMEZONE, 'Asia/Baghdad'),
  maxUploadMb: Math.max(1, Number(process.env.MAX_UPLOAD_MB) || 10),
  geminiApiKey: isGeminiConfigured ? rawGeminiKey : '',
  geminiEnabled: isGeminiConfigured,
  voiceMaxSeconds: Math.max(10, Math.min(300, Number(process.env.VOICE_MAX_SECONDS) || 60)),
  voiceRetentionDays: Math.max(0, Number(process.env.VOICE_RETENTION_DAYS ?? 0) || 0),
  commentRateLimitPerHour: Math.max(1, Number(process.env.COMMENT_RATE_LIMIT_PER_HOUR) || 15),
  vapidPublicKey,
  vapidPrivateKey,
  vapidSubject,
  webPushEnabled,
  expoAccessToken: cleanEnv(process.env.EXPO_ACCESS_TOKEN),
  backupEnabled: cleanEnv(process.env.BACKUP_ENABLED, 'false').toLowerCase() === 'true',
  backupRetentionCount: Math.max(1, Number(process.env.BACKUP_RETENTION_COUNT) || 8),
};

export const ADMIN_PERMISSIONS = [
  'assignments',
  'news',
  'newsCategories',
  'exams',
  'teachers',
  'notifications',
  'loginRequests',
  'users',
  'comments',
  'statistics',
  'scheduled',
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];
