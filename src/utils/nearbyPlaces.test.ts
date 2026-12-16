import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_INDIA_DISTRICTS,
  buildEmergencyBloodAppealMessage,
  INDIA_STATES_COUNT,
  INDIA_TOTAL_DISTRICTS,
  INDIA_UTS_COUNT,
  searchIndiaDistricts,
} from '../data/indiaLocations';
import { createSampleDonors } from '../data/seedData';
import {
  buildGoogleMapsDirectionsUrl,
  calculateDistanceKm,
  formatDistanceKm,
  isGmpQuotaError,
  matchDonorsForHospitalCity,
  parseOpeningHours,
} from './nearbyPlaces';

test('India locations dataset covers all 28 states, 8 union territories, and 780+ districts', () => {
  assert.equal(INDIA_STATES_COUNT, 28);
  assert.equal(INDIA_UTS_COUNT, 8);
  assert.ok(
    INDIA_TOTAL_DISTRICTS >= 780,
    `Expected at least 780 official Indian districts, got ${INDIA_TOTAL_DISTRICTS}`
  );
  assert.equal(ALL_INDIA_DISTRICTS.length, INDIA_TOTAL_DISTRICTS);

  const lehHits = searchIndiaDistricts('Leh');
  assert.ok(lehHits.some((d) => d.district === 'Leh' && d.stateCode === 'LA'));

  const varanasiHits = searchIndiaDistricts('Varanasi');
  assert.ok(varanasiHits.some((d) => d.district === 'Varanasi' && d.stateCode === 'UP'));

  const tawangHits = searchIndiaDistricts('Tawang');
  assert.ok(tawangHits.some((d) => d.district === 'Tawang' && d.stateCode === 'AR'));
});

test('buildEmergencyBloodAppealMessage includes blood group, compatible groups, hospital, district, and state', () => {
  const msg = buildEmergencyBloodAppealMessage({
    bloodGroupLabel: 'O Negative (O-)',
    compatibleDonorsList: ['O-'],
    hospitalName: 'District Hospital Varanasi',
    districtName: 'Varanasi',
    stateName: 'Uttar Pradesh',
    hospitalPhone: '+91 542 250 1234',
  });
  assert.ok(msg.includes('O Negative (O-)'));
  assert.ok(msg.includes('District Hospital Varanasi'));
  assert.ok(msg.includes('Varanasi, Uttar Pradesh'));
  assert.ok(msg.includes('+91 542 250 1234'));
});

test('calculateDistanceKm computes accurate India inter-city distance', () => {
  // New Delhi to Mumbai is ~1,148 km great-circle
  const km = calculateDistanceKm(
    { lat: 28.6139, lng: 77.209 },
    { lat: 19.076, lng: 72.8777 }
  );
  assert.ok(km > 1130 && km < 1170, `Expected ~1148 km, got ${km}`);
  assert.equal(formatDistanceKm(0.45), '450 m');
  assert.equal(formatDistanceKm(3.24), '3.2 km');
});

test('isGmpQuotaError catches quota errors without false positives', () => {
  assert.equal(isGmpQuotaError({ status: 429 }), true);
  assert.equal(isGmpQuotaError({ status: 'RESOURCE_EXHAUSTED' }), true);
  assert.equal(isGmpQuotaError(new Error('OVER_QUERY_LIMIT reached')), true);
  assert.equal(isGmpQuotaError(new Error('Zero results found')), false);
  assert.equal(isGmpQuotaError(null), false);
});

test('parseOpeningHours detects 24-hour and regular daily schedules', () => {
  const open24 = parseOpeningHours({
    periods: [{ open: { day: 0, hour: 0, minute: 0 }, close: null }],
    weekdayDescriptions: [
      'Monday: Open 24 hours',
      'Tuesday: Open 24 hours',
      'Wednesday: Open 24 hours',
      'Thursday: Open 24 hours',
      'Friday: Open 24 hours',
      'Saturday: Open 24 hours',
      'Sunday: Open 24 hours',
    ],
  } as unknown as google.maps.places.OpeningHours);

  assert.equal(open24.is24Hours, true);
  assert.equal(open24.isOpenNow, true);

  // Wednesday at 10:30 AM (day = 3)
  const wedMorning = new Date(2026, 3, 15, 10, 30);
  const regular = parseOpeningHours(
    {
      periods: [
        {
          open: { day: 3, hour: 9, minute: 0 },
          close: { day: 3, hour: 17, minute: 0 },
        },
      ],
      weekdayDescriptions: [
        'Monday: 9:00 AM – 5:00 PM',
        'Tuesday: 9:00 AM – 5:00 PM',
        'Wednesday: 9:00 AM – 5:00 PM',
        'Thursday: 9:00 AM – 5:00 PM',
        'Friday: 9:00 AM – 5:00 PM',
        'Saturday: Closed',
        'Sunday: Closed',
      ],
    } as unknown as google.maps.places.OpeningHours,
    wedMorning
  );

  assert.equal(regular.is24Hours, false);
  assert.equal(regular.isOpenNow, true);
  assert.equal(regular.todayHoursText, 'Wednesday: 9:00 AM – 5:00 PM');
});

test('matchDonorsForHospitalCity resolves district aliases, state fallback, and nationwide fallback', () => {
  const donors = createSampleDonors();
  const blr = matchDonorsForHospitalCity(donors, 'AB+', 'Bangalore', 'Karnataka');
  assert.equal(blr.scope, 'district');
  assert.ok(blr.totalCompatible > 0);

  // Pune has no direct B+ sample donor, so it falls back to Maharashtra state (Mumbai B+ donor)
  const pune = matchDonorsForHospitalCity(donors, 'B+', 'Pune', 'Maharashtra');
  assert.equal(pune.scope, 'state');
  assert.equal(pune.cityMatched, 'Maharashtra');
  assert.ok(pune.availableNowCount > 0);

  // Remote district with no state donor falls back to nationwide eligible donors
  const leh = matchDonorsForHospitalCity(donors, 'O-', 'Leh', 'Ladakh');
  assert.equal(leh.scope, 'india');
  assert.ok(leh.availableNowCount > 0);
});

test('buildGoogleMapsDirectionsUrl includes place ID and coordinates', () => {
  const url = buildGoogleMapsDirectionsUrl({
    id: 'ChIJTestPlaceId',
    name: 'AIIMS Blood Bank',
    primaryTypeLabel: 'Hospital',
    formattedAddress: 'Ansari Nagar, New Delhi',
    city: 'New Delhi',
    state: 'Delhi',
    location: { lat: 28.5672, lng: 77.21 },
    distanceKm: 1.2,
    phone: '+91 11 2658 8500',
    rating: 4.4,
    userRatingCount: 512,
    websiteURI: null,
    googleMapsURI: null,
    businessStatus: 'OPERATIONAL',
    isOpenNow: true,
    is24Hours: true,
    todayHoursText: 'Open 24 hours',
    weekdayDescriptions: [],
  });
  assert.ok(url.includes('destination_place_id=ChIJTestPlaceId'));
  assert.ok(url.includes('destination=28.5672%2C77.21'));
});
