import { BLOOD_GROUP_MAP } from '../data/bloodGroups';
import type { Donor, EmergencyAlert, NetworkProfile } from '../types/blood';
import { getDonorEligibility } from './bloodLogic';

export interface MatchedEmergencyContact {
  id: string;
  source: 'registered_donor' | 'network_donor' | 'network_hospital';
  name: string;
  bloodGroup: string;
  location: string;
  phone: string;
  isExactMatch: boolean;
  isSameDistrict: boolean;
  isSameState: boolean;
  isAvailableNow: boolean;
  organization?: string;
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase();
}

export function formatTelHref(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : 'tel:108';
}

export function formatWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function buildEmergencySosBroadcastMessage(alert: EmergencyAlert): string {
  const urgencyTag =
    alert.urgency === 'critical'
      ? 'CRITICAL EMERGENCY BLOOD SOS'
      : alert.urgency === 'urgent'
        ? 'URGENT BLOOD REQUIREMENT'
        : 'BLOOD REQUIREMENT ALERT';

  const lines = [
    `*${urgencyTag}*`,
    `Blood Group Required: *${alert.bloodGroup}* (${alert.unitsNeeded} unit${alert.unitsNeeded > 1 ? 's' : ''})`,
    `Hospital: ${alert.hospitalName}`,
    `Location: ${alert.district}, ${alert.state}`,
    `Hospital Contact: ${alert.hospitalPhone}`,
    `Posted by: ${alert.creatorName}`,
  ];
  if (alert.patientNote.trim()) {
    lines.push(`Clinical Note: ${alert.patientNote.trim()}`);
  }
  lines.push('If you can donate or supply compatible blood, please call the hospital immediately.');
  return lines.join('\n');
}

export function buildWhatsAppDirectHref(phone: string, message: string): string {
  const waPhone = formatWhatsAppPhone(phone);
  const encoded = encodeURIComponent(message);
  if (waPhone.length >= 10) {
    return `https://wa.me/${waPhone}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

/**
 * Matches all compatible donors (from local/cloud donor registry AND live opted-in network profiles)
 * as well as connected hospital blood banks in the same state/district for rapid emergency calling.
 */
export function matchContactsForEmergencyAlert(
  alert: EmergencyAlert,
  donors: Donor[],
  networkProfiles: NetworkProfile[],
  referenceDate: Date = new Date()
): {
  compatibleDonors: MatchedEmergencyContact[];
  connectedHospitals: MatchedEmergencyContact[];
} {
  const groupInfo = BLOOD_GROUP_MAP[alert.bloodGroup];
  const compatibleSet = new Set<string>(
    groupInfo ? groupInfo.compatibleDonors : [alert.bloodGroup]
  );

  const alertDistrict = normalizeText(alert.district);
  const alertState = normalizeText(alert.state);

  const seenPhoneKeys = new Set<string>();
  const compatibleDonors: MatchedEmergencyContact[] = [];
  const connectedHospitals: MatchedEmergencyContact[] = [];

  // 1. Connected live network profiles first (real-time opted-in donors & hospitals)
  for (const profile of networkProfiles) {
    if (!profile.isOptedIn || !profile.dispatchPhone.trim()) continue;
    const isSameDistrict =
      alertDistrict.length > 0 &&
      (normalizeText(profile.district) === alertDistrict ||
        normalizeText(profile.district).includes(alertDistrict) ||
        alertDistrict.includes(normalizeText(profile.district)));
    const isSameState =
      alertState.length > 0 && normalizeText(profile.state) === alertState;

    if (profile.role === 'hospital') {
      connectedHospitals.push({
        id: `net-hosp-${profile.id}`,
        source: 'network_hospital',
        name: profile.organization.trim() || profile.displayName,
        bloodGroup: profile.bloodGroup,
        location: `${profile.district}, ${profile.state}`,
        phone: profile.dispatchPhone,
        isExactMatch: profile.bloodGroup === alert.bloodGroup,
        isSameDistrict,
        isSameState,
        isAvailableNow: profile.availableNow,
        organization: profile.displayName,
      });
      continue;
    }

    if (profile.role === 'donor' && compatibleSet.has(profile.bloodGroup)) {
      const phoneKey = profile.dispatchPhone.replace(/\D/g, '').slice(-10);
      if (phoneKey) seenPhoneKeys.add(phoneKey);
      compatibleDonors.push({
        id: `net-donor-${profile.id}`,
        source: 'network_donor',
        name: profile.displayName,
        bloodGroup: profile.bloodGroup,
        location: `${profile.district}, ${profile.state}`,
        phone: profile.dispatchPhone,
        isExactMatch: profile.bloodGroup === alert.bloodGroup,
        isSameDistrict,
        isSameState,
        isAvailableNow: profile.availableNow,
        organization: profile.organization || undefined,
      });
    }
  }

  // 2. Registered donors directory
  for (const donor of donors) {
    if (!compatibleSet.has(donor.bloodGroup)) continue;
    const phoneKey = donor.phone.replace(/\D/g, '').slice(-10);
    if (phoneKey && seenPhoneKeys.has(phoneKey)) continue;
    if (phoneKey) seenPhoneKeys.add(phoneKey);

    const eligibility = getDonorEligibility(donor.lastDonationDate, referenceDate);
    const donorCity = normalizeText(donor.city);
    const isSameDistrict =
      alertDistrict.length > 0 &&
      (donorCity === alertDistrict ||
        donorCity.includes(alertDistrict) ||
        alertDistrict.includes(donorCity));

    compatibleDonors.push({
      id: `reg-donor-${donor.id}`,
      source: 'registered_donor',
      name: donor.name,
      bloodGroup: donor.bloodGroup,
      location: donor.city,
      phone: donor.phone,
      isExactMatch: donor.bloodGroup === alert.bloodGroup,
      isSameDistrict,
      isSameState: false,
      isAvailableNow: eligibility.isAvailable,
    });
  }

  // Sort donors: available now > same district > same state > exact blood group > live network first
  compatibleDonors.sort((a, b) => {
    if (a.isAvailableNow !== b.isAvailableNow) return a.isAvailableNow ? -1 : 1;
    if (a.isSameDistrict !== b.isSameDistrict) return a.isSameDistrict ? -1 : 1;
    if (a.isSameState !== b.isSameState) return a.isSameState ? -1 : 1;
    if (a.isExactMatch !== b.isExactMatch) return a.isExactMatch ? -1 : 1;
    if (a.source !== b.source) return a.source === 'network_donor' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  // Sort connected hospitals: same district > same state > available now
  connectedHospitals.sort((a, b) => {
    if (a.isSameDistrict !== b.isSameDistrict) return a.isSameDistrict ? -1 : 1;
    if (a.isSameState !== b.isSameState) return a.isSameState ? -1 : 1;
    if (a.isAvailableNow !== b.isAvailableNow) return a.isAvailableNow ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return { compatibleDonors, connectedHospitals };
}

/**
 * Sanitizes phone string to match strict Firestore regex (`^[0-9+\-\s]{min,24}$`)
 */
export function sanitizeDispatchPhone(raw: string, fallback = '108'): string {
  const cleaned = raw.replace(/[^0-9+\-\s]/g, '').trim().slice(0, 24);
  if (cleaned.length >= 3) return cleaned;
  return fallback;
}
