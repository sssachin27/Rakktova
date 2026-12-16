import { COOLDOWN_DAYS, formatDisplayDate, formatISODate, parseISODate } from './bloodLogic';

export type DonationTypeId =
  | 'whole_blood_standard'
  | 'whole_blood_female'
  | 'platelets'
  | 'plasma';

export interface DonationTypeOption {
  id: DonationTypeId;
  label: string;
  shortLabel: string;
  cooldownDays: number;
  guidelineNote: string;
}

export const DONATION_TYPE_OPTIONS: DonationTypeOption[] = [
  {
    id: 'whole_blood_standard',
    label: 'Whole Blood (Standard · 90 days)',
    shortLabel: 'Whole Blood · 90d',
    cooldownDays: COOLDOWN_DAYS,
    guidelineNote: 'NBTC India standard interval for male donors (3 months).',
  },
  {
    id: 'whole_blood_female',
    label: 'Whole Blood (Female NBTC · 120 days)',
    shortLabel: 'Whole Blood (F) · 120d',
    cooldownDays: 120,
    guidelineNote: 'NBTC India recommended interval for female donors (4 months).',
  },
  {
    id: 'platelets',
    label: 'Platelets / Apheresis (14 days)',
    shortLabel: 'Platelets · 14d',
    cooldownDays: 14,
    guidelineNote: 'Standard apheresis platelet recovery interval (max 24/year).',
  },
  {
    id: 'plasma',
    label: 'Plasma / Plasmapheresis (28 days)',
    shortLabel: 'Plasma · 28d',
    cooldownDays: 28,
    guidelineNote: 'Standard plasmapheresis recovery interval.',
  },
];

export const DONATION_TYPE_MAP: Record<DonationTypeId, DonationTypeOption> =
  DONATION_TYPE_OPTIONS.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<DonationTypeId, DonationTypeOption>
  );

export type EligibilityStatus = 'eligible_today' | 'eligible_now' | 'upcoming';

export interface EligibilityCalculation {
  lastDonationDate: string; // YYYY-MM-DD
  nextEligibleDate: string; // YYYY-MM-DD (always populated)
  donationType: DonationTypeId;
  cooldownDays: number;
  daysSinceLastDonation: number;
  daysRemaining: number;
  progressPercent: number; // 0..100
  isEligibleNow: boolean;
  status: EligibilityStatus;
}

export interface PersonalEligibilityReminder {
  lastDonationDate: string; // YYYY-MM-DD
  donationType: DonationTypeId;
  donorName: string;
  bloodGroup: string;
  linkedDonorId: string | null;
  autoNotify: boolean;
  updatedAt: string;
  /** Deduplication key `${lastDonationDate}|${donationType}|${nextEligibleDate}` for eligible-date reached alert */
  lastEligibilityAlertKey: string | null;
}

export interface LocalNotificationPayload {
  title: string;
  body: string;
  tag: string;
  kind: 'eligible_now' | 'scheduled' | 'donation_recorded';
  nextEligibleDate: string;
  isEligibleNow: boolean;
}

export function getDonationCooldownDays(type: DonationTypeId): number {
  return DONATION_TYPE_MAP[type]?.cooldownDays ?? COOLDOWN_DAYS;
}

/**
 * Calculates the exact next eligible donation date and recovery metrics from a last donation date.
 * Returns null if `lastDonationDate` is invalid or in the future relative to `referenceDate`.
 */
export function calculateNextEligibleDonation(
  lastDonationDate: string,
  donationType: DonationTypeId = 'whole_blood_standard',
  referenceDate: Date = new Date()
): EligibilityCalculation | null {
  const parsedLast = parseISODate(lastDonationDate);
  if (!parsedLast) return null;

  const todayStart = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  const msPerDay = 24 * 60 * 60 * 1000;
  const daysSince = Math.floor((todayStart.getTime() - parsedLast.getTime()) / msPerDay);
  if (daysSince < 0) {
    // Future date is invalid for a past donation
    return null;
  }

  const cooldownDays = getDonationCooldownDays(donationType);
  const nextDate = new Date(parsedLast.getFullYear(), parsedLast.getMonth(), parsedLast.getDate());
  nextDate.setDate(nextDate.getDate() + cooldownDays);
  const nextEligibleIso = formatISODate(nextDate);

  const daysRemaining = Math.max(0, cooldownDays - daysSince);
  const isEligibleNow = daysSince >= cooldownDays;
  const progressPercent = Math.min(100, Math.max(0, Math.round((daysSince / cooldownDays) * 100)));

  let status: EligibilityStatus;
  if (daysSince === cooldownDays) {
    status = 'eligible_today';
  } else if (isEligibleNow) {
    status = 'eligible_now';
  } else {
    status = 'upcoming';
  }

  return {
    lastDonationDate: formatISODate(parsedLast),
    nextEligibleDate: nextEligibleIso,
    donationType,
    cooldownDays,
    daysSinceLastDonation: daysSince,
    daysRemaining,
    progressPercent,
    isEligibleNow,
    status,
  };
}

export function getEligibilityAlertKey(calc: EligibilityCalculation): string {
  return `${calc.lastDonationDate}|${calc.donationType}|${calc.nextEligibleDate}`;
}

export function buildEligibilityNotificationPayload(params: {
  calculation: EligibilityCalculation;
  donorName?: string;
  bloodGroup?: string;
  reason: 'calculated' | 'due_check' | 'donation_recorded' | 'donor_registered';
}): LocalNotificationPayload {
  const { calculation, donorName, bloodGroup, reason } = params;
  const trimmedName = donorName?.trim() ?? '';
  const groupTag = bloodGroup?.trim() ? ` (${bloodGroup.trim()})` : '';
  const whoPrefix = trimmedName ? `${trimmedName}${groupTag}: ` : '';
  const lastLabel = formatDisplayDate(calculation.lastDonationDate);
  const nextLabel = formatDisplayDate(calculation.nextEligibleDate);
  const option = DONATION_TYPE_MAP[calculation.donationType];
  const intervalLabel = `${calculation.cooldownDays}-day ${option.shortLabel.split('·')[0].trim().toLowerCase()}`;

  if (reason === 'donation_recorded') {
    return {
      title: `Donation recorded — Next eligible: ${nextLabel}`,
      body: `${whoPrefix}Thank you for donating! Your ${intervalLabel} recovery window has started. You will be eligible to donate again on ${nextLabel} (${calculation.daysRemaining} days).`,
      tag: `bdf-recorded-${calculation.lastDonationDate}-${calculation.nextEligibleDate}`,
      kind: 'donation_recorded',
      nextEligibleDate: calculation.nextEligibleDate,
      isEligibleNow: false,
    };
  }

  if (calculation.isEligibleNow) {
    const title =
      calculation.status === 'eligible_today'
        ? 'You are eligible to donate blood today!'
        : 'Eligible to donate blood now';
    return {
      title: trimmedName ? `${trimmedName}${groupTag} — ${title}` : title,
      body: `Your ${calculation.cooldownDays}-day recovery window since ${lastLabel} completed on ${nextLabel}. You can safely donate again today.`,
      tag: `bdf-eligible-${calculation.nextEligibleDate}`,
      kind: 'eligible_now',
      nextEligibleDate: calculation.nextEligibleDate,
      isEligibleNow: true,
    };
  }

  const dayWord = calculation.daysRemaining === 1 ? 'day' : 'days';
  const title = `Next eligible donation: ${nextLabel}`;
  const actionNote =
    reason === 'donor_registered'
      ? `Reminder active — we’ll notify you automatically when ${nextLabel} arrives.`
      : `Automatic reminder set — we’ll notify you on ${nextLabel}.`;

  return {
    title: trimmedName ? `${trimmedName}${groupTag} — ${title}` : title,
    body: `${calculation.daysRemaining} ${dayWord} remaining in your ${calculation.cooldownDays}-day recovery period (last donated ${lastLabel}). ${actionNote}`,
    tag: `bdf-scheduled-${calculation.nextEligibleDate}`,
    kind: 'scheduled',
    nextEligibleDate: calculation.nextEligibleDate,
    isEligibleNow: false,
  };
}

/**
 * Determines whether a persisted personal reminder should automatically fire an
 * "eligible now" notification on the current reference date without duplicating.
 */
export function shouldTriggerDueEligibilityAlert(
  reminder: PersonalEligibilityReminder | null,
  referenceDate: Date = new Date()
): { due: boolean; calculation: EligibilityCalculation | null; alertKey: string | null } {
  if (!reminder || !reminder.autoNotify || !reminder.lastDonationDate) {
    return { due: false, calculation: null, alertKey: null };
  }

  const calc = calculateNextEligibleDonation(
    reminder.lastDonationDate,
    reminder.donationType,
    referenceDate
  );
  if (!calc || !calc.isEligibleNow) {
    return { due: false, calculation: calc, alertKey: null };
  }

  const alertKey = getEligibilityAlertKey(calc);
  if (reminder.lastEligibilityAlertKey === alertKey) {
    return { due: false, calculation: calc, alertKey };
  }

  return { due: true, calculation: calc, alertKey };
}

/**
 * Computes an ISO date string N days before `referenceDate` (useful for quick-preset buttons).
 */
export function getRelativeISODate(daysAgo: number, referenceDate: Date = new Date()): string {
  const d = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  d.setDate(d.getDate() - daysAgo);
  return formatISODate(d);
}

/**
 * Generates an RFC 5545 .ics calendar file for the calculated next eligible donation date.
 */
export function buildEligibilityCalendarICS(params: {
  calculation: EligibilityCalculation;
  donorName?: string;
  bloodGroup?: string;
  referenceDate?: Date;
}): string {
  const { calculation, donorName, bloodGroup, referenceDate = new Date() } = params;
  const startDate = calculation.nextEligibleDate.replace(/-/g, '');
  const parsedNext = parseISODate(calculation.nextEligibleDate);
  const endObj = parsedNext
    ? new Date(parsedNext.getFullYear(), parsedNext.getMonth(), parsedNext.getDate() + 1)
    : new Date();
  const endDate = formatISODate(endObj).replace(/-/g, '');
  const stamp = referenceDate.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const who = donorName?.trim()
    ? `${donorName.trim()}${bloodGroup ? ` (${bloodGroup})` : ''}`
    : bloodGroup
      ? `${bloodGroup} Donor`
      : 'Blood Donor';
  const summary = `Eligible to Donate Blood — ${who}`;
  const description = `Your ${calculation.cooldownDays}-day recovery period since ${formatDisplayDate(
    calculation.lastDonationDate
  )} ends today. You are eligible to donate blood again.`;

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Blood Donor Finder//Eligibility Reminder//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:bdf-eligible-${startDate}-${calculation.donationType}@blooddonorfinder`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${startDate}`,
    `DTEND;VALUE=DATE:${endDate}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Blood Donation Eligibility Reminder',
    'TRIGGER:-PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}
