import * as webpushNs from 'web-push';
import { config } from '../config';
import { extensionsStore, type PushSubscriptionRecord } from '../db/extensionsStore';
import { isWithinQuietHours } from '../utils/moderation';
import type { SectionId } from '../../shared/timetable.js';

const webpush = (webpushNs as unknown as { default?: typeof webpushNs }).default || webpushNs;

let vapidConfigured = false;
if (config.webPushEnabled) {
  try {
    webpush.setVapidDetails(config.vapidSubject, config.vapidPublicKey, config.vapidPrivateKey);
    vapidConfigured = true;
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    console.warn(`Web Push VAPID disabled (check VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY): ${reason}`);
  }
}

export type PushCategory = 'assignments' | 'news' | 'examReminder' | 'commentReplies' | 'targeted';

export interface PushPayload {
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  url: string;
  category: PushCategory;
  newsCategoryId?: string;
}

function getCurrentHHMMInTimezone(tz: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const hh = parts.find((p) => p.type === 'hour')?.value || '12';
    const mm = parts.find((p) => p.type === 'minute')?.value || '00';
    return `${hh}:${mm}`;
  } catch {
    return '12:00';
  }
}

function shouldDeliverToSub(sub: PushSubscriptionRecord, payload: PushPayload, nowHHMM: string): boolean {
  if (!sub.prefs.enabled) return false;
  if (sub.prefs.quietHoursEnabled && isWithinQuietHours(nowHHMM, sub.prefs.quietStart, sub.prefs.quietEnd)) {
    return false;
  }
  switch (payload.category) {
    case 'assignments':
      return sub.prefs.assignments;
    case 'news':
      if (!sub.prefs.news) return false;
      if (
        payload.newsCategoryId &&
        Array.isArray(sub.prefs.newsCategories) &&
        sub.prefs.newsCategories.length > 0
      ) {
        return sub.prefs.newsCategories.includes(payload.newsCategoryId);
      }
      return true;
    case 'examReminder':
      return sub.prefs.examReminder;
    case 'commentReplies':
      return sub.prefs.commentReplies;
    case 'targeted':
      return sub.prefs.targeted;
    default:
      return false;
  }
}

async function sendExpoMessages(tokens: string[], payload: PushPayload) {
  if (tokens.length === 0) return;
  const messages = tokens.map((to) => ({
    to,
    sound: 'default',
    title: payload.titleAr || payload.titleEn,
    body: payload.bodyAr || payload.bodyEn,
    data: { url: payload.url, category: payload.category },
  }));
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  if (config.expoAccessToken) {
    headers.Authorization = `Bearer ${config.expoAccessToken}`;
  }
  try {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers,
      body: JSON.stringify(messages),
    });
  } catch {
    // Non-fatal network error
  }
}

/**
 * Dispatches opt-in Web Push (VAPID) and Expo Mobile Push notifications safely,
 * respecting user preferences and quiet hours.
 */
export async function dispatchPushNotification(
  target: { userId?: string; section?: SectionId; everyone?: boolean },
  payload: PushPayload
): Promise<{ sent: number }> {
  const subs = await extensionsStore.listEnabledPushSubscriptions({
    userId: target.userId,
    section: target.section,
  });
  if (subs.length === 0) return { sent: 0 };

  const nowHHMM = getCurrentHHMMInTimezone(config.appTimezone);
  const eligible = subs.filter((s) => shouldDeliverToSub(s, payload, nowHHMM));
  if (eligible.length === 0) return { sent: 0 };

  let sent = 0;
  const expoTokens: string[] = [];

  for (const sub of eligible) {
    if (sub.channel === 'expo' && sub.expoPushToken) {
      expoTokens.push(sub.expoPushToken);
      sent++;
      continue;
    }
    if (sub.channel === 'web' && vapidConfigured && sub.webSubscription?.endpoint) {
      try {
        await webpush.sendNotification(
          sub.webSubscription,
          JSON.stringify({
            title: payload.titleAr || payload.titleEn,
            titleEn: payload.titleEn,
            body: payload.bodyAr || payload.bodyEn,
            bodyEn: payload.bodyEn,
            url: payload.url,
            icon: '/pwa-192x192.png',
          })
        );
        sent++;
      } catch (err: unknown) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await extensionsStore.deletePushSubscription(sub.deviceId);
        }
      }
    }
  }

  if (expoTokens.length > 0) {
    await sendExpoMessages(expoTokens, payload);
  }

  return { sent };
}
