import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOOD_GROUPS, MAIN_BLOOD_GROUPS, RARE_BLOOD_GROUPS } from '../data/bloodGroups';
import { createSampleDonors, SAMPLE_HOSPITALS } from '../data/seedData';
import {
  buildNotificationsForNewDonor,
  buildNotificationsForRequest,
  canDonateTo,
  computeBloodGroupStats,
  findCompatibleDonors,
  getDonorEligibility,
  normalizePhone,
  recordDonorDonation,
  validateDonorInput,
} from './bloodLogic';
import type { BloodRequest, Donor } from '../types/blood';

const REF_DATE = new Date(2026, 10, 30); // Nov 30, 2026

test('dataset includes all 8 main and 17 rare blood groups (25 total)', () => {
  assert.equal(MAIN_BLOOD_GROUPS.length, 8);
  assert.equal(RARE_BLOOD_GROUPS.length, 17);
  assert.equal(BLOOD_GROUPS.length, 25);
  assert.equal(SAMPLE_HOSPITALS.length, 11);
  assert.equal(createSampleDonors(REF_DATE).length, 8);
});

test('ABO+Rh compatibility rules allow safe donations and block unsafe ones', () => {
  assert.equal(canDonateTo('O-', 'AB+'), true);
  assert.equal(canDonateTo('O+', 'A+'), true);
  assert.equal(canDonateTo('A+', 'O+'), false);
  assert.equal(canDonateTo('B+', 'A+'), false);
  assert.equal(canDonateTo('O-', 'O-'), true);
  assert.equal(canDonateTo('O+', 'O-'), false);
});

test('rare blood groups only match exact same blood group for safety', () => {
  assert.equal(canDonateTo('O-', 'Bombay (Oh)'), false);
  assert.equal(canDonateTo('O+', 'Bombay (Oh)'), false);
  assert.equal(canDonateTo('Bombay (Oh)', 'Bombay (Oh)'), true);
  assert.equal(canDonateTo('Rh-null', 'Rh-null'), true);
  assert.equal(canDonateTo('O-', 'Rh-null'), false);
  assert.equal(canDonateTo('Gwada-negative', 'Gwada-negative'), true);
  assert.equal(canDonateTo('Vel-negative', 'Gwada-negative'), false);
});

test('90-day eligibility rule calculates availability and next eligible date accurately', () => {
  const neverDonated = getDonorEligibility(null, REF_DATE);
  assert.equal(neverDonated.isAvailable, true);
  assert.equal(neverDonated.daysRemaining, 0);

  // 89 days ago -> 1 day remaining
  const day89 = getDonorEligibility('2026-09-02', REF_DATE);
  assert.equal(day89.isAvailable, false);
  assert.equal(day89.daysRemaining, 1);
  assert.equal(day89.nextEligibleDate, '2026-12-01');

  // 90 days ago -> eligible today
  const day90 = getDonorEligibility('2026-09-01', REF_DATE);
  assert.equal(day90.isAvailable, true);
  assert.equal(day90.daysRemaining, 0);
});

test('findCompatibleDonors prioritizes exact matches first, then compatible donors', () => {
  const donors = createSampleDonors(REF_DATE);
  const matches = findCompatibleDonors(donors, 'A+', {}, REF_DATE);
  assert.ok(matches.length >= 3);
  assert.equal(matches[0].donor.bloodGroup, 'A+');
  assert.equal(matches[0].isExactMatch, true);
  // Subsequent matches are compatible (A-, O+, O-)
  assert.equal(matches.slice(1).every((m) => !m.isExactMatch), true);
});

test('donor validation enforces age 18-65 and rejects duplicate normalized phone numbers', () => {
  const donors = createSampleDonors(REF_DATE);

  const tooYoung = validateDonorInput(
    {
      name: 'Kiran Verma',
      bloodGroup: 'O+',
      city: 'Pune',
      phone: '9876543210',
      age: '17',
      lastDonationDate: '',
    },
    donors,
    REF_DATE
  );
  assert.equal(tooYoung.valid, false);
  assert.ok(tooYoung.errors.age);

  const dupPhone = validateDonorInput(
    {
      name: 'Kiran Verma',
      bloodGroup: 'O+',
      city: 'Pune',
      phone: '+91 98000-00101', // same as sample-donor-1
      age: '25',
      lastDonationDate: '',
    },
    donors,
    REF_DATE
  );
  assert.equal(normalizePhone('+91 98000-00101'), '9800000101');
  assert.equal(dupPhone.valid, false);
  assert.ok(dupPhone.errors.phone);

  const futureDate = validateDonorInput(
    {
      name: 'Kiran Verma',
      bloodGroup: 'O+',
      city: 'Pune',
      phone: '9876543210',
      age: '25',
      lastDonationDate: '2026-12-15',
    },
    donors,
    REF_DATE
  );
  assert.equal(futureDate.valid, false);
  assert.ok(futureDate.errors.lastDonationDate);

  const valid = validateDonorInput(
    {
      name: 'Kiran Verma',
      bloodGroup: 'Cis-AB',
      city: 'Pune',
      phone: '9876543210',
      age: '25',
      lastDonationDate: '2026-01-10',
    },
    donors,
    REF_DATE
  );
  assert.equal(valid.valid, true);
});

test('recordDonorDonation increments count and starts 90-day cooldown', () => {
  const donor: Donor = createSampleDonors(REF_DATE)[2]; // Rohan, 0 donations, never donated
  const updated = recordDonorDonation(donor, REF_DATE);
  assert.equal(updated.donationCount, 1);
  assert.equal(updated.lastDonationDate, '2026-11-30');
  const elig = getDonorEligibility(updated.lastDonationDate, REF_DATE);
  assert.equal(elig.isAvailable, false);
  assert.equal(elig.daysRemaining, 90);
});

test('shortage request and late donor registration generate appropriate notifications', () => {
  const donors = createSampleDonors(REF_DATE);
  const request: BloodRequest = {
    id: 'req-1',
    hospitalId: SAMPLE_HOSPITALS[1].id,
    hospitalName: SAMPLE_HOSPITALS[1].name,
    hospitalCity: SAMPLE_HOSPITALS[1].city,
    bloodGroup: 'Bombay (Oh)',
    unitsNeeded: 2,
    patientReference: 'Ward 4B',
    urgency: 'emergency',
    status: 'open',
    createdAt: REF_DATE.toISOString(),
  };

  // Sample donor 7 is Bombay (Oh) and cooling down (45 days ago)
  const initialNotifs = buildNotificationsForRequest(
    request,
    donors,
    'shortage_request',
    REF_DATE
  );
  assert.equal(initialNotifs.length, 1);
  assert.equal(initialNotifs[0].donorName, 'Vikram Kulkarni');
  assert.equal(initialNotifs[0].isEligibleNow, false);
  assert.ok(initialNotifs[0].message.includes('90-day recovery period'));

  // Later registration of an eligible Bombay (Oh) donor auto-triggers notification
  const newDonor: Donor = {
    id: 'new-bombay',
    name: 'Sneha Joshi',
    bloodGroup: 'Bombay (Oh)',
    city: 'Pune',
    phone: '9811112222',
    age: 27,
    lastDonationDate: null,
    donationCount: 0,
    createdAt: REF_DATE.toISOString(),
  };

  const lateNotifs = buildNotificationsForNewDonor(newDonor, [request], REF_DATE);
  assert.equal(lateNotifs.length, 1);
  assert.equal(lateNotifs[0].trigger, 'late_registration');
  assert.equal(lateNotifs[0].isEligibleNow, true);
  assert.ok(lateNotifs[0].message.includes('eligible to donate now'));
});

test('computeBloodGroupStats aggregates counts across all 25 groups', () => {
  const donors = createSampleDonors(REF_DATE);
  const stats = computeBloodGroupStats(donors, REF_DATE);
  assert.equal(stats.length, 25);
  const totalDonors = stats.reduce((sum, s) => sum + s.donorCount, 0);
  const totalDonations = stats.reduce((sum, s) => sum + s.totalDonations, 0);
  assert.equal(totalDonors, 8);
  assert.equal(totalDonations, 35);
});
