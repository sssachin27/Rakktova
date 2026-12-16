import { BLOOD_GROUPS, BLOOD_GROUP_MAP } from '../data/bloodGroups';
import type {
  BloodGroupStats,
  BloodRequest,
  Donor,
  DonorEligibility,
  DonorMatch,
  DonorNotification,
  Hospital,
  NotificationTrigger,
} from '../types/blood';

export const COOLDOWN_DAYS = 90;
export const MIN_DONOR_AGE = 18;
export const MAX_DONOR_AGE = 65;

export function formatISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseISODate(dateStr: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

export function formatDisplayDate(dateStr: string | null): string {
  if (!dateStr) return 'Never';
  const parsed = parseISODate(dateStr);
  if (!parsed) return dateStr;
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Normalize phone numbers so +91 98000-00101, 09800000101, and 9800000101 match identically.
 */
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function formatPhoneDisplay(raw: string): string {
  const norm = normalizePhone(raw);
  if (norm.length === 10) {
    return `+91 ${norm.slice(0, 5)} ${norm.slice(5)}`;
  }
  return raw.trim();
}

export function buildTelUrl(phone: string): string {
  const norm = normalizePhone(phone);
  if (norm.length === 10) {
    return `tel:+91${norm}`;
  }
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const norm = normalizePhone(phone);
  const waNumber = norm.length === 10 ? `91${norm}` : norm;
  return `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;
}

export function buildDonorWhatsAppMessage(
  donor: Donor,
  neededBloodGroup: string,
  cityFilter?: string
): string {
  const cityPart = cityFilter?.trim() ? ` in ${cityFilter.trim()}` : '';
  return `Hello ${donor.name}, we urgently need ${neededBloodGroup} blood${cityPart}. You are listed as a compatible (${donor.bloodGroup}) donor on Blood Donor Finder. Could you please let us know if you are able to donate?`;
}

export function getDonorEligibility(
  lastDonationDate: string | null,
  referenceDate: Date = new Date()
): DonorEligibility {
  if (!lastDonationDate) {
    return {
      isAvailable: true,
      daysSinceLastDonation: null,
      daysRemaining: 0,
      nextEligibleDate: null,
    };
  }

  const lastDate = parseISODate(lastDonationDate);
  if (!lastDate) {
    return {
      isAvailable: true,
      daysSinceLastDonation: null,
      daysRemaining: 0,
      nextEligibleDate: null,
    };
  }

  const todayStart = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const msPerDay = 24 * 60 * 60 * 1000;
  const daysSince = Math.floor((todayStart.getTime() - lastDate.getTime()) / msPerDay);

  if (daysSince >= COOLDOWN_DAYS) {
    return {
      isAvailable: true,
      daysSinceLastDonation: daysSince,
      daysRemaining: 0,
      nextEligibleDate: null,
    };
  }

  const nextDate = new Date(lastDate.getFullYear(), lastDate.getMonth(), lastDate.getDate());
  nextDate.setDate(nextDate.getDate() + COOLDOWN_DAYS);
  const daysRemaining = Math.max(1, COOLDOWN_DAYS - Math.max(0, daysSince));

  return {
    isAvailable: false,
    daysSinceLastDonation: Math.max(0, daysSince),
    daysRemaining,
    nextEligibleDate: formatISODate(nextDate),
  };
}

export function canDonateTo(donorBloodGroup: string, recipientBloodGroup: string): boolean {
  const recipientInfo = BLOOD_GROUP_MAP[recipientBloodGroup];
  if (!recipientInfo) return false;
  return recipientInfo.compatibleDonors.includes(donorBloodGroup);
}

export interface SearchFilterOptions {
  city?: string;
  availableOnly?: boolean;
}

export function findCompatibleDonors(
  donors: Donor[],
  recipientBloodGroup: string,
  filters: SearchFilterOptions = {},
  referenceDate: Date = new Date()
): DonorMatch[] {
  const cityQuery = (filters.city ?? '').trim().toLowerCase();
  const availableOnly = Boolean(filters.availableOnly);

  const matches: DonorMatch[] = [];
  for (const donor of donors) {
    if (!canDonateTo(donor.bloodGroup, recipientBloodGroup)) continue;
    if (cityQuery && !donor.city.toLowerCase().includes(cityQuery)) continue;

    const eligibility = getDonorEligibility(donor.lastDonationDate, referenceDate);
    if (availableOnly && !eligibility.isAvailable) continue;

    matches.push({
      donor,
      isExactMatch: donor.bloodGroup === recipientBloodGroup,
      eligibility,
    });
  }

  matches.sort((a, b) => {
    // 1. Exact blood group matches first
    if (a.isExactMatch !== b.isExactMatch) return a.isExactMatch ? -1 : 1;
    // 2. Currently available donors first
    if (a.eligibility.isAvailable !== b.eligibility.isAvailable) {
      return a.eligibility.isAvailable ? -1 : 1;
    }
    // 3. Soonest eligible next
    if (a.eligibility.daysRemaining !== b.eligibility.daysRemaining) {
      return a.eligibility.daysRemaining - b.eligibility.daysRemaining;
    }
    // 4. Alphabetical by name for deterministic ordering
    return a.donor.name.localeCompare(b.donor.name);
  });

  return matches;
}

export interface DonorFormInput {
  name: string;
  bloodGroup: string;
  city: string;
  phone: string;
  age: string;
  lastDonationDate: string;
}

export interface DonorValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof DonorFormInput, string>>;
}

export function validateDonorInput(
  input: DonorFormInput,
  existingDonors: Donor[],
  referenceDate: Date = new Date()
): DonorValidationResult {
  const errors: Partial<Record<keyof DonorFormInput, string>> = {};

  const trimmedName = input.name.trim();
  if (trimmedName.length < 2) {
    errors.name = 'Enter the donor’s full name (at least 2 characters).';
  }

  if (!input.bloodGroup || !BLOOD_GROUP_MAP[input.bloodGroup]) {
    errors.bloodGroup = 'Select a valid blood group.';
  }

  const trimmedCity = input.city.trim();
  if (trimmedCity.length < 2) {
    errors.city = 'Enter a city name.';
  }

  const normalizedPhone = normalizePhone(input.phone);
  if (normalizedPhone.length < 10 || normalizedPhone.length > 15) {
    errors.phone = 'Enter a valid 10-digit phone number.';
  } else {
    const duplicate = existingDonors.find(
      (d) => normalizePhone(d.phone) === normalizedPhone
    );
    if (duplicate) {
      errors.phone = `This phone number is already registered (${duplicate.name}).`;
    }
  }

  const parsedAge = Number(input.age);
  if (
    !input.age.trim() ||
    !Number.isInteger(parsedAge) ||
    parsedAge < MIN_DONOR_AGE ||
    parsedAge > MAX_DONOR_AGE
  ) {
    errors.age = `Donors must be between ${MIN_DONOR_AGE} and ${MAX_DONOR_AGE} years old.`;
  }

  if (input.lastDonationDate.trim()) {
    const parsedDate = parseISODate(input.lastDonationDate);
    if (!parsedDate) {
      errors.lastDonationDate = 'Enter a valid donation date.';
    } else {
      const todayEnd = new Date(
        referenceDate.getFullYear(),
        referenceDate.getMonth(),
        referenceDate.getDate()
      );
      if (parsedDate.getTime() > todayEnd.getTime()) {
        errors.lastDonationDate = 'Last donation date cannot be in the future.';
      }
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function recordDonorDonation(
  donor: Donor,
  referenceDate: Date = new Date()
): Donor {
  return {
    ...donor,
    donationCount: donor.donationCount + 1,
    lastDonationDate: formatISODate(referenceDate),
  };
}

export function createNotificationMessage(params: {
  donor: Donor;
  request: BloodRequest;
  eligibility: DonorEligibility;
}): string {
  const { donor, request, eligibility } = params;
  const unitsText = `${request.unitsNeeded} unit${request.unitsNeeded === 1 ? '' : 's'}`;
  const patientPart = request.patientReference
    ? ` (Ref: ${request.patientReference})`
    : '';

  if (eligibility.isAvailable) {
    return `Urgent ${request.bloodGroup} blood needed (${unitsText}) at ${request.hospitalName}, ${request.hospitalCity}${patientPart}. Hi ${donor.name}, your ${donor.bloodGroup} type is compatible and you are eligible to donate now. Please contact the hospital blood bank if you can help.`;
  }

  const eligibleLabel = formatDisplayDate(eligibility.nextEligibleDate);
  return `${request.bloodGroup} blood request (${unitsText}) at ${request.hospitalName}, ${request.hospitalCity}${patientPart}. Hi ${donor.name}, your ${donor.bloodGroup} type is compatible. You are currently in your 90-day recovery period and will be eligible to donate again on ${eligibleLabel} (${eligibility.daysRemaining} days left).`;
}

export function buildNotificationsForRequest(
  request: BloodRequest,
  donors: Donor[],
  trigger: NotificationTrigger,
  referenceDate: Date = new Date()
): DonorNotification[] {
  const compatible = donors.filter((donor) =>
    canDonateTo(donor.bloodGroup, request.bloodGroup)
  );
  const nowIso = referenceDate.toISOString();

  return compatible.map((donor, idx) => {
    const eligibility = getDonorEligibility(donor.lastDonationDate, referenceDate);
    return {
      id: `notif-${request.id}-${donor.id}-${referenceDate.getTime()}-${idx}`,
      requestId: request.id,
      donorId: donor.id,
      donorName: donor.name,
      donorPhone: donor.phone,
      donorBloodGroup: donor.bloodGroup,
      requestedBloodGroup: request.bloodGroup,
      hospitalName: request.hospitalName,
      hospitalCity: request.hospitalCity,
      isEligibleNow: eligibility.isAvailable,
      eligibleDate: eligibility.nextEligibleDate,
      message: createNotificationMessage({ donor, request, eligibility }),
      trigger,
      createdAt: nowIso,
    };
  });
}

export function buildNotificationsForNewDonor(
  donor: Donor,
  requests: BloodRequest[],
  referenceDate: Date = new Date()
): DonorNotification[] {
  const openCompatibleRequests = requests.filter(
    (req) => req.status === 'open' && canDonateTo(donor.bloodGroup, req.bloodGroup)
  );
  const eligibility = getDonorEligibility(donor.lastDonationDate, referenceDate);
  const nowIso = referenceDate.toISOString();

  return openCompatibleRequests.map((request, idx) => ({
    id: `notif-late-${request.id}-${donor.id}-${referenceDate.getTime()}-${idx}`,
    requestId: request.id,
    donorId: donor.id,
    donorName: donor.name,
    donorPhone: donor.phone,
    donorBloodGroup: donor.bloodGroup,
    requestedBloodGroup: request.bloodGroup,
    hospitalName: request.hospitalName,
    hospitalCity: request.hospitalCity,
    isEligibleNow: eligibility.isAvailable,
    eligibleDate: eligibility.nextEligibleDate,
    message: createNotificationMessage({ donor, request, eligibility }),
    trigger: 'late_registration',
    createdAt: nowIso,
  }));
}

export function computeBloodGroupStats(
  donors: Donor[],
  referenceDate: Date = new Date()
): BloodGroupStats[] {
  const byGroup = new Map<string, Donor[]>();
  for (const donor of donors) {
    const list = byGroup.get(donor.bloodGroup) ?? [];
    list.push(donor);
    byGroup.set(donor.bloodGroup, list);
  }

  return BLOOD_GROUPS.map((group) => {
    const groupDonors = (byGroup.get(group.id) ?? []).slice().sort((a, b) => {
      const aAvail = getDonorEligibility(a.lastDonationDate, referenceDate).isAvailable;
      const bAvail = getDonorEligibility(b.lastDonationDate, referenceDate).isAvailable;
      if (aAvail !== bAvail) return aAvail ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    const availableCount = groupDonors.filter(
      (d) => getDonorEligibility(d.lastDonationDate, referenceDate).isAvailable
    ).length;

    const totalDonations = groupDonors.reduce((sum, d) => sum + d.donationCount, 0);

    return {
      group,
      donorCount: groupDonors.length,
      availableCount,
      totalDonations,
      donors: groupDonors,
    };
  });
}

export interface HospitalFormInput {
  name: string;
  city: string;
  state: string;
  phone: string;
  bloodBankDesk: string;
}

export interface HospitalValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof HospitalFormInput, string>>;
}

export function validateHospitalInput(
  input: HospitalFormInput,
  existingHospitals: Hospital[]
): HospitalValidationResult {
  const errors: Partial<Record<keyof HospitalFormInput, string>> = {};

  if (input.name.trim().length < 3) {
    errors.name = 'Enter the hospital or blood bank name.';
  }
  if (input.city.trim().length < 2) {
    errors.city = 'Enter the city.';
  }
  if (input.state.trim().length < 2) {
    errors.state = 'Enter the state or union territory.';
  }
  const phoneDigits = input.phone.replace(/\D/g, '');
  if (phoneDigits.length < 7 || phoneDigits.length > 15) {
    errors.phone = 'Enter a valid contact phone number.';
  }

  const duplicate = existingHospitals.find(
    (h) =>
      h.name.trim().toLowerCase() === input.name.trim().toLowerCase() &&
      h.city.trim().toLowerCase() === input.city.trim().toLowerCase()
  );
  if (duplicate) {
    errors.name = 'This hospital is already listed in this city.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}
