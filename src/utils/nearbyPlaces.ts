import {
  extractDistrictSearchTokens,
  findIndiaStateOrUT,
} from '../data/indiaLocations';
import type { Donor } from '../types/blood';
import { findCompatibleDonors } from './bloodLogic';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface IndianCityPreset {
  id: string;
  name: string;
  state: string;
  stateCode: string;
  district: string;
  center: LatLngPoint;
}

export const INDIAN_CITY_PRESETS: IndianCityPreset[] = [
  { id: 'delhi', name: 'New Delhi', state: 'Delhi (NCT)', stateCode: 'DL', district: 'New Delhi', center: { lat: 28.6139, lng: 77.209 } },
  { id: 'mumbai', name: 'Mumbai', state: 'Maharashtra', stateCode: 'MH', district: 'Mumbai City', center: { lat: 19.076, lng: 72.8777 } },
  { id: 'bengaluru', name: 'Bengaluru', state: 'Karnataka', stateCode: 'KA', district: 'Bengaluru Urban', center: { lat: 12.9716, lng: 77.5946 } },
  { id: 'chennai', name: 'Chennai', state: 'Tamil Nadu', stateCode: 'TN', district: 'Chennai', center: { lat: 13.0827, lng: 80.2707 } },
  { id: 'hyderabad', name: 'Hyderabad', state: 'Telangana', stateCode: 'TS', district: 'Hyderabad', center: { lat: 17.385, lng: 78.4867 } },
  { id: 'kolkata', name: 'Kolkata', state: 'West Bengal', stateCode: 'WB', district: 'Kolkata', center: { lat: 22.5726, lng: 88.3639 } },
  { id: 'pune', name: 'Pune', state: 'Maharashtra', stateCode: 'MH', district: 'Pune', center: { lat: 18.5204, lng: 73.8567 } },
  { id: 'ahmedabad', name: 'Ahmedabad', state: 'Gujarat', stateCode: 'GJ', district: 'Ahmedabad', center: { lat: 23.0225, lng: 72.5714 } },
];

export interface NearbyHospitalPlace {
  id: string;
  name: string;
  primaryTypeLabel: string;
  formattedAddress: string;
  city: string;
  state: string;
  location: LatLngPoint;
  distanceKm: number;
  phone: string | null;
  rating: number | null;
  userRatingCount: number | null;
  websiteURI: string | null;
  googleMapsURI: string | null;
  businessStatus: string | null;
  isOpenNow: boolean | null;
  is24Hours: boolean;
  todayHoursText: string | null;
  weekdayDescriptions: string[];
}

export interface CompactDonorContact {
  id: string;
  name: string;
  bloodGroup: string;
  city: string;
  phone: string;
  isExactMatch: boolean;
  isAvailable: boolean;
}

export interface HospitalDonorAvailability {
  cityMatched: string;
  totalCompatible: number;
  availableNowCount: number;
  exactMatchAvailableCount: number;
  scope: 'district' | 'state' | 'india';
  topAvailableDonors: CompactDonorContact[];
  nationwideAvailableCount: number;
}

/**
 * Great-circle distance in kilometers between two coordinates (Haversine formula).
 */
export function calculateDistanceKm(a: LatLngPoint, b: LatLngPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Detects whether an error from Google Maps Platform JS SDK or Places API indicates quota exhaustion.
 * Triggers Tier 2 in-app quota banner without firing false positives on empty results.
 */
export function isGmpQuotaError(err: unknown): boolean {
  if (!err) return false;
  const record = typeof err === 'object' ? (err as Record<string, unknown>) : null;
  const status = record?.status ?? record?.code;
  if (status === 429 || status === 'RESOURCE_EXHAUSTED' || status === 'OVER_QUERY_LIMIT') {
    return true;
  }
  const message =
    err instanceof Error
      ? err.message
      : typeof record?.message === 'string'
        ? record.message
        : String(err);
  const upper = message.toUpperCase();
  return (
    upper.includes('OVER_QUERY_LIMIT') ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('OVERQUOTAMAPERROR') ||
    upper.includes('QUOTA') ||
    upper.includes('429')
  );
}

/**
 * Normalizes Indian metro & district aliases so Places names (e.g., "Bangalore", "Mumbai Suburban")
 * reliably match registered donor cities ("Bengaluru", "Mumbai").
 */
const CITY_ALIASES: Record<string, string[]> = {
  delhi: [
    'delhi',
    'new delhi',
    'central delhi',
    'east delhi',
    'north delhi',
    'south delhi',
    'west delhi',
    'shahdara',
    'ncr',
    'gurugram',
    'gurgaon',
    'noida',
    'gautam buddha nagar',
    'faridabad',
    'ghaziabad',
  ],
  bengaluru: ['bengaluru', 'bangalore', 'bengaluru urban', 'bengaluru rural'],
  mumbai: ['mumbai', 'bombay', 'mumbai city', 'mumbai suburban', 'navi mumbai', 'thane'],
  chennai: ['chennai', 'madras'],
  kolkata: ['kolkata', 'calcutta', 'howrah'],
  hyderabad: ['hyderabad', 'secunderabad', 'ranga reddy', 'medchal'],
  pune: ['pune', 'pimpri-chinchwad'],
  ahmedabad: ['ahmedabad', 'gandhinagar'],
  jaipur: ['jaipur', 'jaipur rural'],
  lucknow: ['lucknow'],
  kochi: ['kochi', 'cochin', 'ernakulam'],
  chandigarh: ['chandigarh', 'mohali', 'panchkula'],
  vellore: ['vellore'],
  guwahati: ['guwahati', 'kamrup', 'dispur'],
  bhubaneswar: ['bhubaneswar', 'khordha'],
  jamshedpur: ['jamshedpur', 'east singhbhum'],
  visakhapatnam: ['visakhapatnam', 'vizag'],
  vijayawada: ['vijayawada', 'ntr'],
  prayagraj: ['prayagraj', 'allahabad'],
  aurangabad: ['aurangabad', 'chhatrapati sambhajinagar'],
};

function expandCityTokens(city: string): string[] {
  const rawTokens = extractDistrictSearchTokens(city);
  const expanded = new Set<string>(rawTokens);
  for (const token of rawTokens) {
    for (const variants of Object.values(CITY_ALIASES)) {
      if (variants.some((v) => token.includes(v) || v.includes(token))) {
        for (const v of variants) expanded.add(v);
      }
    }
  }
  return Array.from(expanded);
}

/**
 * Extracts city and state from Google Places addressComponents with formattedAddress fallback.
 */
export function extractCityAndState(
  addressComponents: google.maps.places.AddressComponent[] | undefined,
  formattedAddress: string,
  fallbackCity: string,
  fallbackState: string
): { city: string; state: string } {
  let city = '';
  let state = '';

  if (Array.isArray(addressComponents)) {
    for (const comp of addressComponents) {
      const types = comp.types ?? [];
      if (!city && types.includes('locality')) {
        city = comp.longText ?? comp.shortText ?? '';
      } else if (!city && types.includes('administrative_area_level_3')) {
        city = comp.longText ?? comp.shortText ?? '';
      } else if (!city && types.includes('administrative_area_level_2')) {
        city = comp.longText ?? comp.shortText ?? '';
      }
      if (!state && types.includes('administrative_area_level_1')) {
        state = comp.longText ?? comp.shortText ?? '';
      }
    }
  }

  if (!city && formattedAddress) {
    const lowerAddr = formattedAddress.toLowerCase();
    for (const preset of INDIAN_CITY_PRESETS) {
      const tokens = expandCityTokens(preset.name);
      if (tokens.some((t) => lowerAddr.includes(t))) {
        city = preset.name;
        if (!state) state = preset.state;
        break;
      }
    }
  }

  return {
    city: city || fallbackCity,
    state: state || fallbackState,
  };
}

/**
 * Evaluates current open status and today's schedule from Places regularOpeningHours
 * without depending on beta-only Place.isOpen().
 */
export function parseOpeningHours(
  openingHours: google.maps.places.OpeningHours | null | undefined,
  now: Date = new Date()
): {
  isOpenNow: boolean | null;
  is24Hours: boolean;
  todayHoursText: string | null;
  weekdayDescriptions: string[];
} {
  if (!openingHours) {
    return { isOpenNow: null, is24Hours: false, todayHoursText: null, weekdayDescriptions: [] };
  }

  const weekdayDescriptions = openingHours.weekdayDescriptions ?? [];
  const jsDay = now.getDay(); // 0 = Sunday ... 6 = Saturday
  // Google weekdayDescriptions starts on Monday (index 0 = Monday ... 6 = Sunday)
  const descIndex = jsDay === 0 ? 6 : jsDay - 1;
  const todayDesc = weekdayDescriptions[descIndex] ?? null;

  const periods = openingHours.periods ?? [];
  const is24Hours =
    (periods.length === 1 &&
      periods[0].open?.day === 0 &&
      periods[0].open?.hour === 0 &&
      periods[0].open?.minute === 0 &&
      !periods[0].close) ||
    Boolean(todayDesc && todayDesc.toLowerCase().includes('open 24 hours'));

  if (is24Hours) {
    return {
      isOpenNow: true,
      is24Hours: true,
      todayHoursText: todayDesc ?? 'Open 24 hours',
      weekdayDescriptions,
    };
  }

  if (periods.length === 0) {
    return {
      isOpenNow: null,
      is24Hours: false,
      todayHoursText: todayDesc,
      weekdayDescriptions,
    };
  }

  const currentMinutesOfWeek = jsDay * 24 * 60 + now.getHours() * 60 + now.getMinutes();
  const weekMinutes = 7 * 24 * 60;

  let openNow = false;
  for (const period of periods) {
    if (!period.open) continue;
    const openMin = period.open.day * 24 * 60 + period.open.hour * 60 + period.open.minute;
    if (!period.close) {
      openNow = true;
      break;
    }
    const closeMin = period.close.day * 24 * 60 + period.close.hour * 60 + period.close.minute;
    if (closeMin >= openMin) {
      if (currentMinutesOfWeek >= openMin && currentMinutesOfWeek < closeMin) {
        openNow = true;
        break;
      }
    } else {
      if (
        (currentMinutesOfWeek >= openMin && currentMinutesOfWeek < weekMinutes) ||
        currentMinutesOfWeek < closeMin
      ) {
        openNow = true;
        break;
      }
    }
  }

  return {
    isOpenNow: openNow,
    is24Hours: false,
    todayHoursText: todayDesc,
    weekdayDescriptions,
  };
}

/**
 * Matches live registered compatible donors for a hospital's district/city, falling back to
 * state-wide and nationwide eligible donors so emergency blood group help is always actionable.
 */
export function matchDonorsForHospitalCity(
  donors: Donor[],
  bloodGroupId: string,
  cityName: string,
  stateName?: string
): HospitalDonorAvailability {
  const tokens = expandCityTokens(cityName);
  const allCompatible = findCompatibleDonors(donors, bloodGroupId, {});
  const allAvailableNationwide = allCompatible.filter((m) => m.eligibility.isAvailable);

  const districtMatches =
    tokens.length > 0
      ? allCompatible.filter((m) => {
          const donorCity = m.donor.city.trim().toLowerCase();
          return tokens.some((t) => donorCity.includes(t) || t.includes(donorCity));
        })
      : [];

  const districtAvailable = districtMatches.filter((m) => m.eligibility.isAvailable);
  if (districtMatches.length > 0) {
    return {
      cityMatched: cityName,
      totalCompatible: districtMatches.length,
      availableNowCount: districtAvailable.length,
      exactMatchAvailableCount: districtAvailable.filter((m) => m.isExactMatch).length,
      scope: 'district',
      topAvailableDonors: (districtAvailable.length > 0 ? districtAvailable : districtMatches)
        .slice(0, 4)
        .map((m) => ({
          id: m.donor.id,
          name: m.donor.name,
          bloodGroup: m.donor.bloodGroup,
          city: m.donor.city,
          phone: m.donor.phone,
          isExactMatch: m.isExactMatch,
          isAvailable: m.eligibility.isAvailable,
        })),
      nationwideAvailableCount: allAvailableNationwide.length,
    };
  }

  // Fallback 1: check all districts/capital within the same State/UT
  const stateObj = stateName ? findIndiaStateOrUT(stateName) : null;
  if (stateObj) {
    const stateTokens = new Set<string>();
    for (const d of stateObj.districts) {
      for (const t of expandCityTokens(d)) stateTokens.add(t);
    }
    for (const t of expandCityTokens(stateObj.capital)) stateTokens.add(t);
    stateTokens.add(stateObj.name.toLowerCase());

    const stateMatches = allCompatible.filter((m) => {
      const donorCity = m.donor.city.trim().toLowerCase();
      return Array.from(stateTokens).some((t) => donorCity.includes(t) || t.includes(donorCity));
    });
    const stateAvailable = stateMatches.filter((m) => m.eligibility.isAvailable);
    if (stateMatches.length > 0) {
      return {
        cityMatched: stateObj.name,
        totalCompatible: stateMatches.length,
        availableNowCount: stateAvailable.length,
        exactMatchAvailableCount: stateAvailable.filter((m) => m.isExactMatch).length,
        scope: 'state',
        topAvailableDonors: (stateAvailable.length > 0 ? stateAvailable : stateMatches)
          .slice(0, 4)
          .map((m) => ({
            id: m.donor.id,
            name: m.donor.name,
            bloodGroup: m.donor.bloodGroup,
            city: m.donor.city,
            phone: m.donor.phone,
            isExactMatch: m.isExactMatch,
            isAvailable: m.eligibility.isAvailable,
          })),
        nationwideAvailableCount: allAvailableNationwide.length,
      };
    }
  }

  // Fallback 2: nationwide eligible compatible donors
  return {
    cityMatched: 'India',
    totalCompatible: allCompatible.length,
    availableNowCount: allAvailableNationwide.length,
    exactMatchAvailableCount: allAvailableNationwide.filter((m) => m.isExactMatch).length,
    scope: 'india',
    topAvailableDonors: (allAvailableNationwide.length > 0 ? allAvailableNationwide : allCompatible)
      .slice(0, 4)
      .map((m) => ({
        id: m.donor.id,
        name: m.donor.name,
        bloodGroup: m.donor.bloodGroup,
        city: m.donor.city,
        phone: m.donor.phone,
        isExactMatch: m.isExactMatch,
        isAvailable: m.eligibility.isAvailable,
      })),
    nationwideAvailableCount: allAvailableNationwide.length,
  };
}

/**
 * Builds a Google Maps Directions URL targeting a specific place ID and coordinates.
 */
export function buildGoogleMapsDirectionsUrl(place: NearbyHospitalPlace): string {
  const dest = encodeURIComponent(place.name);
  const params = new URLSearchParams({
    api: '1',
    destination: `${place.location.lat},${place.location.lng}`,
    destination_place_id: place.id,
  });
  return `https://www.google.com/maps/dir/?${params.toString()}&query=${dest}`;
}

export function formatDistanceKm(km: number): string {
  if (!Number.isFinite(km)) return '';
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}
