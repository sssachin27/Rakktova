import assert from 'node:assert/strict';
import test from 'node:test';
import { GEMINI_ASSISTANT_VOICES, isValidGeminiVoice } from '../data/assistantVoices';
import { SUPPORTED_LANGUAGES, translate } from '../i18n/translations';
import type { Donor, EmergencyAlert, NetworkProfile } from '../types/blood';
import {
  buildEmergencySosBroadcastMessage,
  buildWhatsAppDirectHref,
  formatTelHref,
  matchContactsForEmergencyAlert,
  sanitizeDispatchPhone,
} from './emergencyNetwork';

const SAMPLE_ALERT: EmergencyAlert = {
  id: 'sos-1',
  creatorId: 'user-1',
  creatorName: 'Dr. Kavita Rao',
  creatorRole: 'hospital',
  bloodGroup: 'A-',
  unitsNeeded: 2,
  urgency: 'critical',
  state: 'Delhi',
  district: 'New Delhi',
  hospitalName: 'AIIMS Blood Centre',
  hospitalPhone: '011-26593726',
  patientNote: 'Trauma Ward 3',
  status: 'active',
  responsesCount: 0,
  isPublicBroadcast: true,
  createdAt: '2026-06-01T10:00:00.000Z',
  updatedAt: '2026-06-01T10:00:00.000Z',
};

test('matchContactsForEmergencyAlert matches compatible donors, prioritizes district & deduplicates phones', () => {
  const donors: Donor[] = [
    {
      id: 'd1',
      name: 'Rohan A- Delhi',
      bloodGroup: 'A-',
      city: 'New Delhi',
      phone: '+91 9811000001',
      age: 29,
      lastDonationDate: null,
      donationCount: 2,
      isSample: false,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'd2',
      name: 'Meera O- Mumbai',
      bloodGroup: 'O-',
      city: 'Mumbai',
      phone: '+91 9822000002',
      age: 31,
      lastDonationDate: null,
      donationCount: 4,
      isSample: false,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'd3',
      name: 'Incompatible B+ Delhi',
      bloodGroup: 'B+',
      city: 'New Delhi',
      phone: '+91 9811000003',
      age: 26,
      lastDonationDate: null,
      donationCount: 1,
      isSample: false,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'd4',
      name: 'Duplicate Network Donor',
      bloodGroup: 'O-',
      city: 'New Delhi',
      phone: '+91 9811000099',
      age: 34,
      lastDonationDate: null,
      donationCount: 3,
      isSample: false,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const networkProfiles: NetworkProfile[] = [
    {
      id: 'net-1',
      userId: 'u-net-1',
      displayName: 'Live Network O- Donor',
      role: 'donor',
      bloodGroup: 'O-',
      state: 'Delhi',
      district: 'New Delhi',
      organization: '',
      dispatchPhone: '+91 9811000099',
      availableNow: true,
      isOptedIn: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-06-01T09:00:00.000Z',
    },
    {
      id: 'net-2',
      userId: 'u-net-2',
      displayName: 'Duty Officer',
      role: 'hospital',
      bloodGroup: 'O+',
      state: 'Delhi',
      district: 'New Delhi',
      organization: 'Safdarjung Blood Bank',
      dispatchPhone: '011-26730000',
      availableNow: true,
      isOptedIn: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-06-01T09:00:00.000Z',
    },
  ];

  const result = matchContactsForEmergencyAlert(
    SAMPLE_ALERT,
    donors,
    networkProfiles,
    new Date('2026-06-01T12:00:00.000Z')
  );

  // Should exclude B+ and deduplicate d4 (same 10-digit phone as net-1)
  assert.equal(result.compatibleDonors.length, 3);
  assert.equal(
    result.compatibleDonors.some((d) => d.bloodGroup === 'B+'),
    false
  );
  // Same-district donors must rank ahead of out-of-state Mumbai donor
  assert.equal(result.compatibleDonors[0].isSameDistrict, true);
  assert.equal(result.compatibleDonors[2].location, 'Mumbai');
  // Connected hospital included
  assert.equal(result.connectedHospitals.length, 1);
  assert.equal(result.connectedHospitals[0].name, 'Safdarjung Blood Bank');
});

test('emergency broadcast message, tel href, WhatsApp href, and phone sanitization work cleanly', () => {
  const msg = buildEmergencySosBroadcastMessage(SAMPLE_ALERT);
  assert.match(msg, /CRITICAL EMERGENCY BLOOD SOS/);
  assert.match(msg, /A-/);
  assert.match(msg, /AIIMS Blood Centre/);
  assert.match(msg, /Trauma Ward 3/);

  assert.equal(formatTelHref('+91 98110-12345'), 'tel:+919811012345');
  assert.equal(formatTelHref(''), 'tel:108');
  assert.match(buildWhatsAppDirectHref('9811012345', 'SOS'), /^https:\/\/wa\.me\/919811012345\?text=/);
  assert.equal(sanitizeDispatchPhone('(011) 2659-3726'), '011 2659-3726');
  assert.equal(sanitizeDispatchPhone('x'), '108');
});

test('all 8 languages provide non-empty translations and all 8 Gemini Live voices validate', () => {
  assert.equal(SUPPORTED_LANGUAGES.length, 8);
  for (const lang of SUPPORTED_LANGUAGES) {
    assert.ok(translate(lang.code, 'brandName').length > 0);
    assert.ok(translate(lang.code, 'sosButton').length > 0);
    assert.ok(translate(lang.code, 'actionBroadcastSos').length > 0);
  }

  assert.equal(GEMINI_ASSISTANT_VOICES.length, 8);
  for (const voice of GEMINI_ASSISTANT_VOICES) {
    assert.equal(isValidGeminiVoice(voice.id), true);
  }
  assert.equal(isValidGeminiVoice('InvalidVoice'), false);
});
