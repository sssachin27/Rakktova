import type {
  LocalNotificationPayload,
  PersonalEligibilityReminder,
} from './eligibilityReminder';

export type BrowserNotificationPermission = 'granted' | 'denied' | 'default' | 'unsupported';

export interface LocalReminderNotification extends LocalNotificationPayload {
  id: string;
  createdAt: string;
  deliveredViaBrowser: boolean;
  read: boolean;
}

const REMINDER_KEY = 'bdf_personal_eligibility_reminder_v1';
const LOCAL_NOTIFS_KEY = 'bdf_local_reminder_notifications_v1';

export function getBrowserNotificationPermission(): BrowserNotificationPermission {
  if (typeof window === 'undefined' || typeof window.Notification === 'undefined') {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermission> {
  if (typeof window === 'undefined' || typeof window.Notification === 'undefined') {
    return 'unsupported';
  }
  try {
    const result = await window.Notification.requestPermission();
    return result;
  } catch {
    return window.Notification.permission;
  }
}

/**
 * Dispatches a native browser local Notification when permission is granted,
 * and always returns a structured LocalReminderNotification for in-app toast & history display.
 */
export function triggerLocalNotification(
  payload: LocalNotificationPayload
): LocalReminderNotification {
  let deliveredViaBrowser = false;

  if (
    typeof window !== 'undefined' &&
    typeof window.Notification !== 'undefined' &&
    window.Notification.permission === 'granted'
  ) {
    try {
      new window.Notification(payload.title, {
        body: payload.body,
        tag: payload.tag,
        silent: false,
      });
      deliveredViaBrowser = true;
    } catch {
      // Sandboxed iframes or restricted mobile browsers can throw on new Notification();
      // fall back cleanly to our in-app local notification toast.
      deliveredViaBrowser = false;
    }
  }

  return {
    ...payload,
    id: `local-notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    deliveredViaBrowser,
    read: false,
  };
}

export function loadPersonalReminder(): PersonalEligibilityReminder | null {
  try {
    const raw = window.localStorage.getItem(REMINDER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersonalEligibilityReminder>;
    if (!parsed || typeof parsed.lastDonationDate !== 'string') return null;
    return {
      lastDonationDate: parsed.lastDonationDate,
      donationType: parsed.donationType ?? 'whole_blood_standard',
      donorName: typeof parsed.donorName === 'string' ? parsed.donorName : '',
      bloodGroup: typeof parsed.bloodGroup === 'string' ? parsed.bloodGroup : '',
      linkedDonorId: typeof parsed.linkedDonorId === 'string' ? parsed.linkedDonorId : null,
      autoNotify: parsed.autoNotify !== false,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      lastEligibilityAlertKey:
        typeof parsed.lastEligibilityAlertKey === 'string'
          ? parsed.lastEligibilityAlertKey
          : null,
    };
  } catch {
    return null;
  }
}

export function savePersonalReminder(reminder: PersonalEligibilityReminder | null): void {
  try {
    if (!reminder) {
      window.localStorage.removeItem(REMINDER_KEY);
    } else {
      window.localStorage.setItem(REMINDER_KEY, JSON.stringify(reminder));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalReminderNotifications(): LocalReminderNotification[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_NOTIFS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalReminderNotification[]).slice(0, 20) : [];
  } catch {
    return [];
  }
}

export function saveLocalReminderNotifications(items: LocalReminderNotification[]): void {
  try {
    window.localStorage.setItem(LOCAL_NOTIFS_KEY, JSON.stringify(items.slice(0, 20)));
  } catch {
    // Ignore storage quota errors
  }
}
