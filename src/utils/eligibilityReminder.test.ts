import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildEligibilityCalendarICS,
  buildEligibilityNotificationPayload,
  calculateNextEligibleDonation,
  getEligibilityAlertKey,
  getRelativeISODate,
  shouldTriggerDueEligibilityAlert,
  type PersonalEligibilityReminder,
} from './eligibilityReminder';

const REF_DATE = new Date(2026, 10, 30); // 2026-11-30

test('calculates exact next eligible date across 90d, 120d, 14d, and 28d donation types', () => {
  const whole90 = calculateNextEligibleDonation('2026-11-30', 'whole_blood_standard', REF_DATE);
  assert.ok(whole90);
  assert.equal(whole90.nextEligibleDate, '2027-02-28');
  assert.equal(whole90.daysRemaining, 90);
  assert.equal(whole90.isEligibleNow, false);
  assert.equal(whole90.status, 'upcoming');
  assert.equal(whole90.progressPercent, 0);

  const female120 = calculateNextEligibleDonation('2026-11-30', 'whole_blood_female', REF_DATE);
  assert.ok(female120);
  assert.equal(female120.nextEligibleDate, '2027-03-30');
  assert.equal(female120.daysRemaining, 120);

  const platelets14 = calculateNextEligibleDonation('2026-11-23', 'platelets', REF_DATE);
  assert.ok(platelets14);
  assert.equal(platelets14.nextEligibleDate, '2026-12-07');
  assert.equal(platelets14.daysRemaining, 7);
  assert.equal(platelets14.progressPercent, 50);

  const plasma28 = calculateNextEligibleDonation('2026-11-02', 'plasma', REF_DATE);
  assert.ok(plasma28);
  assert.equal(plasma28.nextEligibleDate, '2026-11-30');
  assert.equal(plasma28.daysRemaining, 0);
  assert.equal(plasma28.isEligibleNow, true);
  assert.equal(plasma28.status, 'eligible_today');
  assert.equal(plasma28.progressPercent, 100);
});

test('distinguishes day 89 cooldown from day 90 eligible_today and day 95 eligible_now', () => {
  const day89Date = getRelativeISODate(89, REF_DATE);
  const day89 = calculateNextEligibleDonation(day89Date, 'whole_blood_standard', REF_DATE);
  assert.ok(day89);
  assert.equal(day89.isEligibleNow, false);
  assert.equal(day89.daysRemaining, 1);
  assert.equal(day89.nextEligibleDate, '2026-12-01');

  const day90Date = getRelativeISODate(90, REF_DATE);
  const day90 = calculateNextEligibleDonation(day90Date, 'whole_blood_standard', REF_DATE);
  assert.ok(day90);
  assert.equal(day90.isEligibleNow, true);
  assert.equal(day90.status, 'eligible_today');
  assert.equal(day90.nextEligibleDate, '2026-11-30');

  const day95Date = getRelativeISODate(95, REF_DATE);
  const day95 = calculateNextEligibleDonation(day95Date, 'whole_blood_standard', REF_DATE);
  assert.ok(day95);
  assert.equal(day95.isEligibleNow, true);
  assert.equal(day95.status, 'eligible_now');
  assert.equal(day95.daysRemaining, 0);
});

test('rejects invalid and future last donation dates', () => {
  assert.equal(calculateNextEligibleDonation('not-a-date', 'whole_blood_standard', REF_DATE), null);
  assert.equal(calculateNextEligibleDonation('2026-12-01', 'whole_blood_standard', REF_DATE), null);
});

test('automatic due check fires once when eligible date is reached and deduplicates thereafter', () => {
  const day90Date = getRelativeISODate(90, REF_DATE);
  const calc = calculateNextEligibleDonation(day90Date, 'whole_blood_standard', REF_DATE);
  assert.ok(calc);
  const expectedKey = getEligibilityAlertKey(calc);

  const reminder: PersonalEligibilityReminder = {
    lastDonationDate: day90Date,
    donationType: 'whole_blood_standard',
    donorName: 'Aarav',
    bloodGroup: 'O+',
    linkedDonorId: null,
    autoNotify: true,
    updatedAt: REF_DATE.toISOString(),
    lastEligibilityAlertKey: null,
  };

  const firstCheck = shouldTriggerDueEligibilityAlert(reminder, REF_DATE);
  assert.equal(firstCheck.due, true);
  assert.equal(firstCheck.alertKey, expectedKey);

  const secondCheck = shouldTriggerDueEligibilityAlert(
    { ...reminder, lastEligibilityAlertKey: expectedKey },
    REF_DATE
  );
  assert.equal(secondCheck.due, false);

  const disabledCheck = shouldTriggerDueEligibilityAlert(
    { ...reminder, autoNotify: false },
    REF_DATE
  );
  assert.equal(disabledCheck.due, false);
});

test('builds notification payloads and valid ICS calendar reminder content', () => {
  const calc = calculateNextEligibleDonation('2026-10-15', 'whole_blood_standard', REF_DATE);
  assert.ok(calc);

  const payload = buildEligibilityNotificationPayload({
    calculation: calc,
    donorName: 'Priya',
    bloodGroup: 'B+',
    reason: 'calculated',
  });
  assert.equal(payload.kind, 'scheduled');
  assert.equal(payload.isEligibleNow, false);
  assert.ok(payload.title.includes('Priya (B+)'));
  assert.ok(payload.body.includes('remaining'));

  const ics = buildEligibilityCalendarICS({
    calculation: calc,
    donorName: 'Priya',
    bloodGroup: 'B+',
    referenceDate: REF_DATE,
  });
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes(`DTSTART;VALUE=DATE:${calc.nextEligibleDate.replace(/-/g, '')}`));
  assert.ok(ics.includes('SUMMARY:Eligible to Donate Blood — Priya (B+)'));
  assert.ok(ics.includes('END:VCALENDAR'));
});
