import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crosshair,
  ExternalLink,
  Globe,
  LifeBuoy,
  Loader2,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  RefreshCw,
  Search,
  Share2,
  Star,
  Users,
  X,
} from 'lucide-react';
import { BLOOD_GROUP_MAP, MAIN_BLOOD_GROUPS, RARE_BLOOD_GROUPS } from '../data/bloodGroups';
import {
  buildEmergencyBloodAppealMessage,
  ERAKTKOSH_PORTAL_URL,
  INDIA_STATES,
  INDIA_STATES_AND_UTS,
  INDIA_STATES_COUNT,
  INDIA_TOTAL_DISTRICTS,
  INDIA_UTS,
  INDIA_UTS_COUNT,
  NATIONAL_BLOOD_HELPLINES,
  searchIndiaDistricts,
  type IndiaDistrictEntry,
} from '../data/indiaLocations';
import type { Donor } from '../types/blood';
import {
  buildDonorWhatsAppMessage,
  buildTelUrl,
  buildWhatsAppUrl,
  formatPhoneDisplay,
} from '../utils/bloodLogic';
import {
  buildGoogleMapsDirectionsUrl,
  calculateDistanceKm,
  extractCityAndState,
  formatDistanceKm,
  isGmpQuotaError,
  matchDonorsForHospitalCity,
  parseOpeningHours,
  type LatLngPoint,
  type NearbyHospitalPlace,
} from '../utils/nearbyPlaces';

type SearchCategory = 'blood_banks' | 'hospitals' | 'emergency';
type LocationMode = 'district' | 'gps' | 'custom_place';

const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];
const DEFAULT_STATE = INDIA_STATES_AND_UTS.find((s) => s.code === 'DL') ?? INDIA_STATES_AND_UTS[0];
const DEFAULT_DISTRICT = 'New Delhi';

interface NearbyHospitalsMapProps {
  donors: Donor[];
  selectedGroup: string;
  onSelectGroup?: (groupId: string) => void;
  activeCityHint?: string;
  onFilterDonorsByCity?: (city: string) => void;
  onRequestBloodForPlace?: (place: NearbyHospitalPlace) => void;
  compactHeader?: boolean;
}

const PLACE_FIELDS: string[] = [
  'id',
  'displayName',
  'primaryTypeDisplayName',
  'formattedAddress',
  'addressComponents',
  'location',
  'nationalPhoneNumber',
  'internationalPhoneNumber',
  'regularOpeningHours',
  'rating',
  'userRatingCount',
  'websiteURI',
  'googleMapsURI',
  'businessStatus',
];

function buildWhatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/**
 * Dual-mode search bar: instant offline search across all ~790+ Indian districts
 * combined with debounced Google Places (New) Autocomplete for towns, pincodes & hospitals.
 */
function AllIndiaLocationSearchInput({
  onSelectDistrict,
  onSelectCustomPlace,
}: {
  onSelectDistrict: (entry: IndiaDistrictEntry) => void;
  onSelectCustomPlace: (point: LatLngPoint, cityLabel: string, stateLabel: string) => void;
}) {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [placeSuggestions, setPlaceSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const trimmed = query.trim();

  // Instant zero-latency matches across all 28 states, 8 UTs, and all official districts
  const matchedDistricts = useMemo(
    () => (trimmed.length >= 2 ? searchIndiaDistricts(trimmed, 6) : []),
    [trimmed]
  );

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (!placesLib) return;
    if (trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setPlaceSuggestions([]);
      setLoading(false);
      return;
    }

    const requestKey = `in::${trimmed}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      setLoading(true);
      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        includedRegionCodes: ['in'],
        language: 'en',
        region: 'IN',
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setPlaceSuggestions(res.suggestions ?? []);
          setDropdownOpen(true);
          setLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setPlaceSuggestions([]);
          setLoading(false);
          if (isGmpQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
        });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed && lastFetchedKeyRef.current === requestKey) {
        lastFetchedKeyRef.current = null;
      }
    };
  }, [placesLib, trimmed]);

  async function handleChoosePlaceSuggestion(
    suggestion: google.maps.places.AutocompleteSuggestion
  ) {
    const pred = suggestion.placePrediction;
    if (!pred) return;
    setDropdownOpen(false);
    setQuery(pred.text.text);

    try {
      const place = pred.toPlace();
      await place.fetchFields({
        fields: ['location', 'displayName', 'formattedAddress', 'addressComponents'],
      });
      sessionTokenRef.current = null;
      lastFetchedKeyRef.current = null;

      if (place.location) {
        const lat =
          typeof place.location.lat === 'function'
            ? place.location.lat()
            : Number(place.location.lat);
        const lng =
          typeof place.location.lng === 'function'
            ? place.location.lng()
            : Number(place.location.lng);
        const { city, state } = extractCityAndState(
          place.addressComponents,
          place.formattedAddress ?? pred.text.text,
          place.displayName ?? pred.mainText?.text ?? trimmed,
          'India'
        );
        onSelectCustomPlace({ lat, lng }, city, state);
      }
    } catch (err) {
      if (isGmpQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
    }
  }

  const hasDropdownItems = matchedDistricts.length > 0 || placeSuggestions.length > 0;

  return (
    <div ref={containerRef} className="relative flex-1 min-w-0">
      <label htmlFor="all-india-district-search" className="sr-only">
        Search any district, town, pincode, or hospital across India
      </label>
      <Search
        aria-hidden="true"
        className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
      />
      <input
        id="all-india-district-search"
        type="text"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setDropdownOpen(true);
        }}
        onFocus={() => {
          if (hasDropdownItems) setDropdownOpen(true);
        }}
        placeholder={`Search any of ${INDIA_TOTAL_DISTRICTS} Indian districts, towns, or pincodes (e.g. Varanasi, Wayanad, Leh)`}
        className="w-full pl-9 pr-9 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600 dark:focus:border-red-500"
      />
      {loading && (
        <Loader2
          aria-hidden="true"
          className="w-4 h-4 text-slate-400 animate-spin absolute right-3 top-1/2 -translate-y-1/2"
        />
      )}
      {!loading && query && (
        <button
          type="button"
          onClick={() => {
            setQuery('');
            setPlaceSuggestions([]);
            setDropdownOpen(false);
          }}
          aria-label="Clear search"
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      )}

      {dropdownOpen && hasDropdownItems && (
        <div
          role="listbox"
          className="absolute z-30 left-0 right-0 mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800"
        >
          {matchedDistricts.length > 0 && (
            <div>
              <div className="px-3.5 py-1.5 bg-slate-50 dark:bg-slate-950 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Official Indian Districts
              </div>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {matchedDistricts.map((entry) => (
                  <li key={`${entry.stateCode}-${entry.district}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setQuery(`${entry.district}, ${entry.stateName}`);
                        setDropdownOpen(false);
                        onSelectDistrict(entry);
                      }}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-red-50/60 dark:hover:bg-red-950/30 transition-colors flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {entry.district}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {entry.stateName} · {entry.regionType === 'ut' ? 'Union Territory' : 'State'}
                        </p>
                      </div>
                      <span className="font-mono text-[11px] text-red-700 dark:text-red-400 shrink-0">
                        {entry.stateCode}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {placeSuggestions.length > 0 && (
            <div>
              <div className="px-3.5 py-1.5 bg-slate-50 dark:bg-slate-950 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Google Maps Places &amp; Localities
              </div>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {placeSuggestions.slice(0, 5).map((s, idx) => {
                  const pred = s.placePrediction;
                  if (!pred) return null;
                  return (
                    <li key={pred.placeId || idx}>
                      <button
                        type="button"
                        onClick={() => void handleChoosePlaceSuggestion(s)}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors flex items-start gap-2.5"
                      >
                        <MapPin
                          className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {pred.mainText?.text ?? pred.text.text}
                          </p>
                          {pred.secondaryText?.text && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {pred.secondaryText.text}
                            </p>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Inner explorer component rendered inside <APIProvider> so useMapsLibrary & useMap work reliably.
 */
function NearbyHospitalsExplorerInner({
  donors,
  selectedGroup,
  onSelectGroup,
  activeCityHint,
  onFilterDonorsByCity,
  onRequestBloodForPlace,
  compactHeader = false,
}: NearbyHospitalsMapProps) {
  const placesLib = useMapsLibrary('places');
  const map = useMap('nearby-hospitals-map');

  // Resolve initial state/district from activeCityHint if provided
  const initialSelection = useMemo(() => {
    if (activeCityHint?.trim()) {
      const hits = searchIndiaDistricts(activeCityHint, 1);
      if (hits[0]) {
        const stateObj =
          INDIA_STATES_AND_UTS.find((s) => s.code === hits[0].stateCode) ?? DEFAULT_STATE;
        return {
          stateCode: stateObj.code,
          district: hits[0].district,
          center: stateObj.center,
        };
      }
    }
    return {
      stateCode: DEFAULT_STATE.code,
      district: DEFAULT_DISTRICT,
      center: DEFAULT_STATE.center,
    };
  }, [activeCityHint]);

  const [locationMode, setLocationMode] = useState<LocationMode>('district');
  const [selectedStateCode, setSelectedStateCode] = useState<string>(initialSelection.stateCode);
  const [selectedDistrict, setSelectedDistrict] = useState<string>(initialSelection.district);
  const [center, setCenter] = useState<LatLngPoint>(initialSelection.center);
  const [customAreaLabel, setCustomAreaLabel] = useState<string>('');
  const [customStateLabel, setCustomStateLabel] = useState<string>('');

  const [userGpsLocation, setUserGpsLocation] = useState<LatLngPoint | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [category, setCategory] = useState<SearchCategory>('blood_banks');
  const [radiusMeters, setRadiusMeters] = useState<number>(15000);
  const [openNowOnly, setOpenNowOnly] = useState<boolean>(false);
  const [retryCount, setRetryCount] = useState<number>(0);

  const [places, setPlaces] = useState<NearbyHospitalPlace[]>([]);
  const [loadingPlaces, setLoadingPlaces] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [expandedDonorPlaceId, setExpandedDonorPlaceId] = useState<string | null>(null);
  const [copiedAppeal, setCopiedAppeal] = useState(false);

  // Deduplication & in-flight refs to prevent StrictMode double-fetches or retry loops
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: Promise<NearbyHospitalPlace[]> } | null>(null);

  const activeStateObj = useMemo(
    () =>
      INDIA_STATES_AND_UTS.find((s) => s.code === selectedStateCode) ?? INDIA_STATES_AND_UTS[0],
    [selectedStateCode]
  );

  const displayDistrict =
    locationMode === 'gps'
      ? 'Your Current Location'
      : locationMode === 'custom_place'
        ? customAreaLabel || activeStateObj.capital
        : selectedDistrict === '__ALL_STATE__'
          ? activeStateObj.capital
          : selectedDistrict;

  const displayState =
    locationMode === 'gps'
      ? 'India'
      : locationMode === 'custom_place'
        ? customStateLabel || activeStateObj.name
        : activeStateObj.name;

  const displayHeadingLocation =
    locationMode === 'gps'
      ? 'Your Current Location'
      : locationMode === 'district' && selectedDistrict === '__ALL_STATE__'
        ? `${activeStateObj.name} (${activeStateObj.districts.length} Districts)`
        : `${displayDistrict}, ${displayState}`;

  const selectedGroupInfo = BLOOD_GROUP_MAP[selectedGroup] ?? MAIN_BLOOD_GROUPS[0];
  const groupShortLabel = selectedGroupInfo.shortLabel;

  // Primitive request key for stable Places API (New) effect
  const latKey = center.lat.toFixed(4);
  const lngKey = center.lng.toFixed(4);
  const locationKey =
    locationMode === 'district'
      ? `dist:${activeStateObj.code}:${selectedDistrict}`
      : `${locationMode}:${latKey},${lngKey}:${customAreaLabel}`;
  const requestKey = `${locationKey}|${category}|${radiusMeters}|${openNowOnly ? '1' : '0'}|${retryCount}`;

  useEffect(() => {
    if (!placesLib) return;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    const searchOrigin: LatLngPoint = { lat: Number(latKey), lng: Number(lngKey) };

    const runQuery = async (): Promise<NearbyHospitalPlace[]> => {
      const { Place } = placesLib;
      let rawPlaces: google.maps.places.Place[] = [];

      if (locationMode === 'gps' && category === 'hospitals') {
        const res = await Place.searchNearby({
          fields: PLACE_FIELDS,
          locationRestriction: {
            center: searchOrigin,
            radius: radiusMeters,
          },
          includedPrimaryTypes: ['hospital'],
          maxResultCount: 18,
          rankPreference: 'DISTANCE',
          language: 'en',
          region: 'IN',
          internalUsageAttributionIds: ATTRIBUTION_IDS,
        });
        rawPlaces = res.places ?? [];
      } else {
        const placeLabel =
          locationMode === 'district'
            ? selectedDistrict === '__ALL_STATE__'
              ? `${activeStateObj.capital}, ${activeStateObj.name}, India`
              : `${selectedDistrict} district, ${activeStateObj.name}, India`
            : locationMode === 'custom_place'
              ? `${customAreaLabel}, ${customStateLabel || 'India'}`
              : 'near me India';

        const textQuery =
          category === 'blood_banks'
            ? `blood bank hospital in ${placeLabel}`
            : category === 'emergency'
              ? `24 hour emergency hospital blood bank in ${placeLabel}`
              : `district hospital medical college blood bank in ${placeLabel}`;

        const res = await Place.searchByText({
          textQuery,
          fields: PLACE_FIELDS,
          locationBias:
            locationMode === 'district'
              ? undefined
              : {
                  center: searchOrigin,
                  radius: radiusMeters,
                },
          maxResultCount: 18,
          isOpenNow: openNowOnly ? true : undefined,
          language: 'en',
          region: 'IN',
          internalUsageAttributionIds: ATTRIBUTION_IDS,
        });
        rawPlaces = res.places ?? [];
      }

      const now = new Date();
      const mapped: NearbyHospitalPlace[] = [];

      // Compute centroid of returned results for district-mode distance reference
      const validCoords: LatLngPoint[] = [];
      for (const p of rawPlaces) {
        if (!p.location) continue;
        const pLat =
          typeof p.location.lat === 'function' ? p.location.lat() : Number(p.location.lat);
        const pLng =
          typeof p.location.lng === 'function' ? p.location.lng() : Number(p.location.lng);
        if (Number.isFinite(pLat) && Number.isFinite(pLng)) {
          validCoords.push({ lat: pLat, lng: pLng });
        }
      }

      const referenceOrigin: LatLngPoint =
        locationMode === 'district' && validCoords.length > 0
          ? {
              lat: validCoords.reduce((acc, c) => acc + c.lat, 0) / validCoords.length,
              lng: validCoords.reduce((acc, c) => acc + c.lng, 0) / validCoords.length,
            }
          : searchOrigin;

      for (const p of rawPlaces) {
        if (!p.location) continue;
        const pLat =
          typeof p.location.lat === 'function' ? p.location.lat() : Number(p.location.lat);
        const pLng =
          typeof p.location.lng === 'function' ? p.location.lng() : Number(p.location.lng);
        if (!Number.isFinite(pLat) || !Number.isFinite(pLng)) continue;

        const distanceKm = calculateDistanceKm(referenceOrigin, { lat: pLat, lng: pLng });
        if (locationMode !== 'district' && category !== 'hospitals' && distanceKm > (radiusMeters / 1000) * 2) {
          continue;
        }

        const hours = parseOpeningHours(p.regularOpeningHours, now);
        if (openNowOnly && hours.isOpenNow === false) {
          continue;
        }

        const formattedAddress = p.formattedAddress ?? '';
        const { city, state } = extractCityAndState(
          p.addressComponents,
          formattedAddress,
          displayDistrict,
          displayState
        );

        mapped.push({
          id: p.id,
          name: p.displayName ?? 'Hospital / Blood Centre',
          primaryTypeLabel:
            p.primaryTypeDisplayName ??
            (category === 'blood_banks' ? 'Blood Bank & Hospital' : 'Hospital'),
          formattedAddress,
          city,
          state,
          location: { lat: pLat, lng: pLng },
          distanceKm,
          phone: p.nationalPhoneNumber ?? p.internationalPhoneNumber ?? null,
          rating: typeof p.rating === 'number' ? p.rating : null,
          userRatingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
          websiteURI: p.websiteURI ?? null,
          googleMapsURI: p.googleMapsURI ?? null,
          businessStatus: p.businessStatus ?? null,
          isOpenNow: hours.isOpenNow,
          is24Hours: hours.is24Hours,
          todayHoursText: hours.todayHoursText,
          weekdayDescriptions: hours.weekdayDescriptions,
        });
      }

      mapped.sort((a, b) => a.distanceKm - b.distanceKm);
      return mapped;
    };

    setLoadingPlaces(true);
    setFetchError(null);

    const activePromise =
      inFlightRef.current && inFlightRef.current.key === requestKey
        ? inFlightRef.current.promise
        : runQuery();

    inFlightRef.current = { key: requestKey, promise: activePromise };

    activePromise
      .then((results) => {
        if (cancelled) return;
        lastFetchedKeyRef.current = requestKey;
        setPlaces(results);
        setSelectedPlaceId((prev) =>
          prev && results.some((r) => r.id === prev) ? prev : (results[0]?.id ?? null)
        );
        setLoadingPlaces(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        // Latch key so we never auto-retry in a loop
        lastFetchedKeyRef.current = requestKey;
        setLoadingPlaces(false);
        if (isGmpQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setFetchError(
            'Google Maps Platform quota limit was reached while loading district hospitals.'
          );
        } else {
          setFetchError(
            err instanceof Error
              ? err.message
              : 'Unable to fetch hospitals for this district right now. Please try again.'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    placesLib,
    requestKey,
    locationMode,
    category,
    latKey,
    lngKey,
    radiusMeters,
    openNowOnly,
    selectedDistrict,
    activeStateObj.code,
    activeStateObj.name,
    activeStateObj.capital,
    customAreaLabel,
    customStateLabel,
    displayDistrict,
    displayState,
  ]);

  // Fit Google Map camera smoothly to returned real district hospitals (or fallback to center)
  useEffect(() => {
    if (!map) return;
    if (places.length === 1) {
      map.panTo(places[0].location);
      map.setZoom(13);
      return;
    }
    if (places.length > 1 && typeof google !== 'undefined' && google.maps?.LatLngBounds) {
      const bounds = new google.maps.LatLngBounds();
      for (const p of places.slice(0, 12)) {
        bounds.extend(p.location);
      }
      if (locationMode === 'gps' && userGpsLocation) {
        bounds.extend(userGpsLocation);
      }
      map.fitBounds(bounds, { top: 48, right: 48, bottom: 48, left: 48 });
      return;
    }
    map.panTo(center);
    map.setZoom(locationMode === 'district' ? 11 : 12);
  }, [map, places, center, locationMode, userGpsLocation]);

  const handleStateChange = useCallback((nextCode: string) => {
    const nextState =
      INDIA_STATES_AND_UTS.find((s) => s.code === nextCode) ?? INDIA_STATES_AND_UTS[0];
    setGpsError(null);
    setLocationMode('district');
    setSelectedStateCode(nextState.code);
    setSelectedDistrict(nextState.districts[0] ?? '__ALL_STATE__');
    setCenter(nextState.center);
  }, []);

  const handleDistrictChange = useCallback(
    (nextDistrict: string) => {
      setGpsError(null);
      setLocationMode('district');
      setSelectedDistrict(nextDistrict);
      setCenter(activeStateObj.center);
    },
    [activeStateObj.center]
  );

  const handleSelectDistrictFromSearch = useCallback((entry: IndiaDistrictEntry) => {
    setGpsError(null);
    setLocationMode('district');
    setSelectedStateCode(entry.stateCode);
    setSelectedDistrict(entry.district);
    setCenter(entry.stateCenter);
  }, []);

  const handleUseMyLocation = useCallback(() => {
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsError('Browser geolocation is not supported on this device.');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextPoint: LatLngPoint = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserGpsLocation(nextPoint);
        setCenter(nextPoint);
        setLocationMode('gps');
        setLocatingGps(false);
      },
      (err) => {
        setLocatingGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError('Location permission denied. Choose any State/UT and District above.');
        } else {
          setGpsError('Could not determine your GPS coordinates. Choose a State & District above.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, []);

  const handleManualRetry = useCallback(() => {
    lastFetchedKeyRef.current = null;
    inFlightRef.current = null;
    setFetchError(null);
    setRetryCount((c) => c + 1);
  }, []);

  const areaDonorSummary = useMemo(
    () => matchDonorsForHospitalCity(donors, selectedGroup, displayDistrict, displayState),
    [donors, selectedGroup, displayDistrict, displayState]
  );

  // Precompute compatible donor availability per distinct city in live results
  const donorAvailabilityByPlaceKey = useMemo(() => {
    const cache: Record<string, ReturnType<typeof matchDonorsForHospitalCity>> = {};
    for (const p of places) {
      const key = `${p.city.trim().toLowerCase()}|${p.state.trim().toLowerCase()}`;
      if (!cache[key]) {
        cache[key] = matchDonorsForHospitalCity(donors, selectedGroup, p.city, p.state);
      }
    }
    return cache;
  }, [places, donors, selectedGroup]);

  const selectedPlace = useMemo(
    () => places.find((p) => p.id === selectedPlaceId) ?? null,
    [places, selectedPlaceId]
  );

  const areaAppealMessage = useMemo(
    () =>
      buildEmergencyBloodAppealMessage({
        bloodGroupLabel: selectedGroupInfo.label,
        compatibleDonorsList: selectedGroupInfo.compatibleDonors,
        hospitalName: selectedPlace?.name,
        districtName: displayDistrict,
        stateName: displayState,
        hospitalPhone: selectedPlace?.phone,
      }),
    [selectedGroupInfo, selectedPlace, displayDistrict, displayState]
  );

  async function handleCopyAppeal() {
    try {
      await navigator.clipboard.writeText(areaAppealMessage);
      setCopiedAppeal(true);
      window.setTimeout(() => setCopiedAppeal(false), 2200);
    } catch {
      // Clipboard API unavailable
    }
  }

  return (
    <section
      id="nearby-hospitals-explorer"
      aria-label="All-India 28 states, 8 UTs, and all districts real hospitals and blood group help"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
    >
      {/* Header & All-India Coverage Bar */}
      <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 text-xs font-semibold text-red-700 dark:text-red-400">
              <span>All-India Live Hospital Directory</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400 font-medium">
                {INDIA_STATES_COUNT} States · {INDIA_UTS_COUNT} Union Territories ·{' '}
                {INDIA_TOTAL_DISTRICTS} Districts
              </span>
            </div>
            <h2
              className={
                compactHeader
                  ? 'text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50'
                  : 'text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50'
              }
            >
              Real Hospitals &amp; Blood Banks — {displayHeadingLocation}
            </h2>
          </div>

          {/* Live Blood Group Availability Summary for Selected District / State */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2.5">
            <Users className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" aria-hidden="true" />
            <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-50">
              {areaDonorSummary.availableNowCount}
            </span>
            <span className="text-slate-600 dark:text-slate-400">
              eligible <strong className="text-slate-900 dark:text-slate-100">{groupShortLabel}</strong>{' '}
              compatible {areaDonorSummary.availableNowCount === 1 ? 'contact' : 'contacts'}{' '}
              {areaDonorSummary.scope === 'district'
                ? `in ${areaDonorSummary.cityMatched}`
                : areaDonorSummary.scope === 'state'
                  ? `across ${areaDonorSummary.cityMatched}`
                  : 'nationwide in registry'}
            </span>
            {onFilterDonorsByCity && locationMode !== 'gps' && (
              <button
                type="button"
                onClick={() => onFilterDonorsByCity(displayDistrict)}
                className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline whitespace-nowrap"
              >
                Filter donors →
              </button>
            )}
          </div>
        </div>

        {/* Cascading 28 States + 8 UTs + All Districts + Blood Group Needed Selectors */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* State / UT Selector */}
          <div className="md:col-span-4">
            <label
              htmlFor="india-state-select"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
            >
              State or Union Territory ({INDIA_STATES_COUNT + INDIA_UTS_COUNT})
            </label>
            <select
              id="india-state-select"
              value={selectedStateCode}
              onChange={(e) => handleStateChange(e.target.value)}
              className="w-full px-3 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
            >
              <optgroup label={`28 States of India`}>
                {INDIA_STATES.map((st) => (
                  <option key={st.code} value={st.code}>
                    {st.name} ({st.districts.length} districts)
                  </option>
                ))}
              </optgroup>
              <optgroup label={`8 Union Territories of India`}>
                {INDIA_UTS.map((ut) => (
                  <option key={ut.code} value={ut.code}>
                    {ut.name} ({ut.districts.length}{' '}
                    {ut.districts.length === 1 ? 'district' : 'districts'})
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          {/* District Selector */}
          <div className="md:col-span-4">
            <label
              htmlFor="india-district-select"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
            >
              District in {activeStateObj.name} ({activeStateObj.districts.length})
            </label>
            <select
              id="india-district-select"
              value={selectedDistrict}
              onChange={(e) => handleDistrictChange(e.target.value)}
              className="w-full px-3 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
            >
              <option value="__ALL_STATE__">
                Capital &amp; Major Blood Banks ({activeStateObj.capital})
              </option>
              {activeStateObj.districts.map((dist) => (
                <option key={dist} value={dist}>
                  {dist}
                </option>
              ))}
            </select>
          </div>

          {/* Needed Blood Group Selector */}
          <div className="md:col-span-4">
            <label
              htmlFor="explorer-blood-group-select"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
            >
              Blood group needed (25 types)
            </label>
            <select
              id="explorer-blood-group-select"
              value={selectedGroup}
              onChange={(e) => onSelectGroup?.(e.target.value)}
              disabled={!onSelectGroup}
              className="w-full px-3 py-2.5 min-h-11 text-sm font-medium bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600 disabled:opacity-80"
            >
              <optgroup label="Main blood types (ABO + Rh)">
                {MAIN_BLOOD_GROUPS.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label} — Safe donors: {g.compatibleDonors.join(', ')}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Rare & very rare blood types (17)">
                {RARE_BLOOD_GROUPS.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label} (Exact match only)
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
        </div>

        {/* Instant All-India District / Pincode Search + GPS Button */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <AllIndiaLocationSearchInput
            onSelectDistrict={handleSelectDistrictFromSearch}
            onSelectCustomPlace={(point, cityLabel, stateLabel) => {
              setGpsError(null);
              setLocationMode('custom_place');
              setCenter(point);
              setCustomAreaLabel(cityLabel);
              setCustomStateLabel(stateLabel);
            }}
          />
          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={locatingGps}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-11 text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {locatingGps ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <Crosshair className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{locatingGps ? 'Locating…' : 'Use My Location'}</span>
          </button>
        </div>

        {gpsError && (
          <p className="text-xs text-amber-700 dark:text-amber-400" role="status">
            {gpsError}
          </p>
        )}

        {/* Facility Category, Radius & Open Now Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
          <div
            role="group"
            aria-label="Hospital facility type"
            className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
          >
            {(
              [
                { id: 'blood_banks', label: 'Blood Banks' },
                { id: 'hospitals', label: 'District Hospitals' },
                { id: 'emergency', label: '24/7 Emergency' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setCategory(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  category === item.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {locationMode !== 'district' && (
              <select
                aria-label="Search radius"
                value={radiusMeters}
                onChange={(e) => setRadiusMeters(Number(e.target.value))}
                className="px-2.5 py-1.5 min-h-9 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:border-red-600"
              >
                <option value={5000}>5 km radius</option>
                <option value={15000}>15 km radius</option>
                <option value={30000}>30 km radius</option>
                <option value={50000}>50 km radius</option>
              </select>
            )}

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-9 text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={openNowOnly}
                onChange={(e) => setOpenNowOnly(e.target.checked)}
                className="w-3.5 h-3.5 accent-red-600 rounded"
              />
              <span>Open now</span>
            </label>
          </div>
        </div>
      </div>

      {/* Main Split: Interactive Google Map (Left 7 cols) + Real District Hospitals List (Right 5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Interactive Google Map */}
        <div className="lg:col-span-7 relative h-[380px] sm:h-[440px] lg:h-[560px] bg-slate-100 dark:bg-slate-950 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800">
          <GoogleMap
            id="nearby-hospitals-map"
            mapId="DEMO_MAP_ID"
            defaultCenter={initialSelection.center}
            defaultZoom={11}
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={false}
            internalUsageAttributionIds={ATTRIBUTION_IDS}
            className="w-full h-full"
          >
            {userGpsLocation && (
              <AdvancedMarker position={userGpsLocation} title="Your current location">
                <Pin background="#2563eb" borderColor="#1e40af" glyphColor="#ffffff" scale={0.95} />
              </AdvancedMarker>
            )}

            {places.map((place, index) => {
              const isSelected = place.id === selectedPlaceId;
              return (
                <AdvancedMarker
                  key={place.id}
                  position={place.location}
                  title={place.name}
                  zIndex={isSelected ? 50 : 10 + index}
                  onClick={() => {
                    setSelectedPlaceId(place.id);
                    map?.panTo(place.location);
                  }}
                >
                  <Pin
                    background={isSelected ? '#991b1b' : '#dc2626'}
                    borderColor={isSelected ? '#450a0a' : '#991b1b'}
                    glyphColor="#ffffff"
                    scale={isSelected ? 1.25 : 1.0}
                  />
                </AdvancedMarker>
              );
            })}

            {selectedPlace && (
              <InfoWindow
                position={selectedPlace.location}
                onCloseClick={() => setSelectedPlaceId(null)}
                pixelOffset={[0, -34]}
                maxWidth={290}
              >
                <div className="p-1 text-slate-900 space-y-1.5 font-sans">
                  <div className="font-semibold text-sm leading-snug text-slate-950">
                    {selectedPlace.name}
                  </div>
                  <div className="text-xs text-slate-600 leading-snug">
                    {selectedPlace.formattedAddress}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    {selectedPlace.rating !== null && (
                      <span className="font-medium text-amber-700">
                        ★ {selectedPlace.rating.toFixed(1)}
                        {selectedPlace.userRatingCount
                          ? ` (${selectedPlace.userRatingCount})`
                          : ''}
                      </span>
                    )}
                    {selectedPlace.isOpenNow !== null && (
                      <>
                        {selectedPlace.rating !== null && <span>·</span>}
                        <span
                          className={
                            selectedPlace.isOpenNow
                              ? 'text-emerald-700 font-medium'
                              : 'text-red-700 font-medium'
                          }
                        >
                          {selectedPlace.is24Hours
                            ? 'Open 24h'
                            : selectedPlace.isOpenNow
                              ? 'Open now'
                              : 'Closed'}
                        </span>
                      </>
                    )}
                  </div>
                  {selectedPlace.phone && (
                    <div className="text-xs font-mono text-slate-800">{selectedPlace.phone}</div>
                  )}
                  <div className="pt-1 flex items-center gap-2">
                    <a
                      href={buildGoogleMapsDirectionsUrl(selectedPlace)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-md"
                    >
                      Directions
                    </a>
                    {selectedPlace.phone && (
                      <a
                        href={buildTelUrl(selectedPlace.phone)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md"
                      >
                        Call
                      </a>
                    )}
                  </div>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>

          {loadingPlaces && (
            <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 shadow-sm text-xs font-medium text-slate-800 dark:text-slate-100">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-red-600" aria-hidden="true" />
              <span>Loading real hospitals in {displayDistrict}…</span>
            </div>
          )}
        </div>

        {/* Detailed Live District Hospital Cards */}
        <div className="lg:col-span-5 flex flex-col h-[460px] lg:h-[560px]">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
              {loadingPlaces
                ? 'Querying Google Maps…'
                : `${places.length} real ${places.length === 1 ? 'hospital' : 'hospitals'} in ${displayDistrict}`}
            </span>
            <span>Need {groupShortLabel}</span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
            {fetchError ? (
              <div className="p-6 text-center space-y-3">
                <AlertTriangle
                  className="w-6 h-6 text-amber-600 dark:text-amber-400 mx-auto"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Unable to load hospitals for {displayDistrict}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xs mx-auto">
                  {fetchError}
                </p>
                <button
                  type="button"
                  onClick={handleManualRetry}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Retry search</span>
                </button>
              </div>
            ) : loadingPlaces && places.length === 0 ? (
              <div className="p-6 space-y-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="space-y-2 animate-pulse">
                    <div className="h-4 w-3/4 bg-slate-200 dark:bg-slate-800 rounded" />
                    <div className="h-3 w-full bg-slate-100 dark:bg-slate-800/60 rounded" />
                    <div className="h-3 w-1/2 bg-slate-100 dark:bg-slate-800/60 rounded" />
                  </div>
                ))}
              </div>
            ) : places.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <Building2 className="w-6 h-6 text-slate-400 mx-auto" aria-hidden="true" />
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  No matching facilities returned for {displayDistrict}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Switch to “District Hospitals” or uncheck “Open now” to view all hospitals in this
                  district.
                </p>
              </div>
            ) : (
              places.map((place) => {
                const isSelected = place.id === selectedPlaceId;
                const cacheKey = `${place.city.trim().toLowerCase()}|${place.state.trim().toLowerCase()}`;
                const donorStats = donorAvailabilityByPlaceKey[cacheKey];
                const isDonorExpanded = expandedDonorPlaceId === place.id;

                const placeSosMsg = buildEmergencyBloodAppealMessage({
                  bloodGroupLabel: selectedGroupInfo.label,
                  compatibleDonorsList: selectedGroupInfo.compatibleDonors,
                  hospitalName: place.name,
                  districtName: place.city || displayDistrict,
                  stateName: place.state || displayState,
                  hospitalPhone: place.phone,
                });

                return (
                  <article
                    key={place.id}
                    onClick={() => {
                      setSelectedPlaceId(place.id);
                      map?.panTo(place.location);
                    }}
                    className={`p-4 space-y-2.5 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-red-50/60 dark:bg-red-950/25'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 leading-snug">
                          {place.name}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {place.primaryTypeLabel}
                          {place.city ? ` · ${place.city}` : ''}
                          {place.state && place.state !== place.city ? `, ${place.state}` : ''}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-semibold tabular-nums text-red-700 dark:text-red-400 whitespace-nowrap shrink-0">
                        {formatDistanceKm(place.distanceKm)}
                      </span>
                    </div>

                    {/* Status & Rating */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      {place.isOpenNow !== null && (
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            place.isOpenNow
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-700 dark:text-red-400'
                          }`}
                        >
                          {place.isOpenNow ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span>
                            {place.is24Hours
                              ? 'Open 24 hours'
                              : place.isOpenNow
                                ? 'Open now'
                                : 'Closed now'}
                          </span>
                        </span>
                      )}

                      {place.rating !== null && (
                        <>
                          {place.isOpenNow !== null && (
                            <span className="text-slate-400" aria-hidden="true">
                              ·
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            <Star
                              className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{place.rating.toFixed(1)}</span>
                            {place.userRatingCount !== null && (
                              <span className="text-slate-500 dark:text-slate-400">
                                ({place.userRatingCount.toLocaleString('en-IN')})
                              </span>
                            )}
                          </span>
                        </>
                      )}
                    </div>

                    {/* Address & Hours */}
                    <div className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                      {place.formattedAddress && (
                        <p className="leading-relaxed">{place.formattedAddress}</p>
                      )}
                      {place.todayHoursText && !place.is24Hours && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          {place.todayHoursText}
                        </p>
                      )}
                    </div>

                    {/* Compatible Blood Group Donor Contacts for this Hospital */}
                    {donorStats && (
                      <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                            <Users
                              className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="tabular-nums">
                              {donorStats.availableNowCount > 0
                                ? `${donorStats.availableNowCount} ${groupShortLabel} donor ${
                                    donorStats.availableNowCount === 1 ? 'contact' : 'contacts'
                                  } (${
                                    donorStats.scope === 'district'
                                      ? donorStats.cityMatched
                                      : donorStats.scope === 'state'
                                        ? `${donorStats.cityMatched} state`
                                        : 'India registry'
                                  })`
                                : `0 eligible ${groupShortLabel} donors registered yet`}
                            </span>
                          </span>
                          {donorStats.topAvailableDonors.length > 0 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedDonorPlaceId((prev) =>
                                  prev === place.id ? null : place.id
                                );
                              }}
                              className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline whitespace-nowrap shrink-0"
                            >
                              {isDonorExpanded ? 'Hide contacts' : 'Show contacts'}
                            </button>
                          )}
                        </div>

                        {isDonorExpanded && donorStats.topAvailableDonors.length > 0 && (
                          <div onClick={(e) => e.stopPropagation()} className="space-y-1.5 pt-1">
                            {donorStats.topAvailableDonors.map((d) => {
                              const waMsg = buildDonorWhatsAppMessage(
                                {
                                  id: d.id,
                                  name: d.name,
                                  bloodGroup: d.bloodGroup,
                                  city: d.city,
                                  phone: d.phone,
                                  age: 28,
                                  lastDonationDate: null,
                                  donationCount: 1,
                                  createdAt: '',
                                },
                                selectedGroupInfo.label,
                                `${place.name}, ${place.city}`
                              );
                              return (
                                <div
                                  key={d.id}
                                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                                >
                                  <div className="min-w-0">
                                    <span className="font-mono font-semibold text-red-700 dark:text-red-400 mr-1.5">
                                      {BLOOD_GROUP_MAP[d.bloodGroup]?.shortLabel ?? d.bloodGroup}
                                    </span>
                                    <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                                      {d.name}
                                    </span>
                                    <span className="text-slate-500 dark:text-slate-400 ml-1">
                                      · {d.city}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <a
                                      href={buildTelUrl(d.phone)}
                                      className="p-1.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-300 dark:hover:bg-slate-700"
                                      aria-label={`Call ${d.name}`}
                                    >
                                      <Phone className="w-3 h-3" aria-hidden="true" />
                                    </a>
                                    <a
                                      href={buildWhatsAppUrl(d.phone, waMsg)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="p-1.5 rounded bg-emerald-700 text-white hover:bg-emerald-800"
                                      aria-label={`WhatsApp ${d.name}`}
                                    >
                                      <MessageCircle className="w-3 h-3" aria-hidden="true" />
                                    </a>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Action Row: Call Hospital, Directions, Request Blood, Share WhatsApp SOS */}
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="flex flex-wrap items-center gap-2 pt-1"
                    >
                      {place.phone && (
                        <a
                          href={buildTelUrl(place.phone)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-8 text-xs font-medium text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap"
                        >
                          <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span className="font-mono tabular-nums">{place.phone}</span>
                        </a>
                      )}
                      <a
                        href={place.googleMapsURI || buildGoogleMapsDirectionsUrl(place)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-8 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                      >
                        <Navigation className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Directions</span>
                      </a>
                      {place.websiteURI && (
                        <a
                          href={place.websiteURI}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-8 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                        >
                          <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Website</span>
                          <ExternalLink className="w-3 h-3 opacity-70" aria-hidden="true" />
                        </a>
                      )}
                      {onRequestBloodForPlace && (
                        <button
                          type="button"
                          onClick={() => onRequestBloodForPlace(place)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-8 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 hover:bg-red-100 dark:hover:bg-red-950 rounded-md transition-colors whitespace-nowrap"
                        >
                          <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Request {groupShortLabel}</span>
                        </button>
                      )}
                      <a
                        href={buildWhatsAppShareUrl(placeSosMsg)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-8 text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/70 hover:bg-emerald-100 dark:hover:bg-emerald-950 rounded-md transition-colors whitespace-nowrap"
                      >
                        <Share2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Share SOS</span>
                      </a>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Need Help for This Blood Group? — Direct Contacts & Official India Helplines */}
      <div className="p-5 sm:p-6 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Available Compatible Blood Group Contacts & Instant SOS Share */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-center gap-2">
              <LifeBuoy className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                Need {selectedGroupInfo.label} Blood Help in {displayDistrict}?
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Safe donor groups:{' '}
              <strong className="font-mono text-slate-800 dark:text-slate-200">
                {selectedGroupInfo.compatibleDonors.join(', ')}
              </strong>
            </span>
          </div>

          {areaDonorSummary.topAvailableDonors.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {areaDonorSummary.topAvailableDonors.map((d) => {
                const waMsg = buildDonorWhatsAppMessage(
                  {
                    id: d.id,
                    name: d.name,
                    bloodGroup: d.bloodGroup,
                    city: d.city,
                    phone: d.phone,
                    age: 28,
                    lastDonationDate: null,
                    donationCount: 1,
                    createdAt: '',
                  },
                  selectedGroupInfo.label,
                  selectedPlace
                    ? `${selectedPlace.name}, ${displayDistrict}`
                    : `${displayDistrict}, ${displayState}`
                );
                return (
                  <div
                    key={d.id}
                    className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="font-mono font-bold text-red-700 dark:text-red-400">
                          {BLOOD_GROUP_MAP[d.bloodGroup]?.shortLabel ?? d.bloodGroup}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {d.name}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {d.city} · <span className="font-mono">{formatPhoneDisplay(d.phone)}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={buildTelUrl(d.phone)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md"
                        aria-label={`Call ${d.name}`}
                      >
                        <Phone className="w-3 h-3" aria-hidden="true" />
                        <span>Call</span>
                      </a>
                      <a
                        href={buildWhatsAppUrl(d.phone, waMsg)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md"
                        aria-label={`WhatsApp ${d.name}`}
                      >
                        <MessageCircle className="w-3 h-3" aria-hidden="true" />
                        <span>WA</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-slate-600 dark:text-slate-400">
              No registered {selectedGroupInfo.label} donors are currently available in this
              registry. Call the nearest hospital blood bank above, check live government stock on
              e-RaktKosh, or broadcast a WhatsApp emergency blood appeal below.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a
              href={buildWhatsAppShareUrl(areaAppealMessage)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-9 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Share {groupShortLabel} SOS on WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={() => void handleCopyAppeal()}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-9 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              {copiedAppeal ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  <span>Appeal copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy blood appeal text</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right: Official India Blood Bank Helplines & e-RaktKosh Live Stock Portal */}
        <div className="lg:col-span-5 space-y-3 lg:border-l lg:border-slate-200 lg:dark:border-slate-800 lg:pl-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              24/7 India Blood Helplines &amp; Live Stock
            </h3>
            <a
              href={ERAKTKOSH_PORTAL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400 hover:underline whitespace-nowrap"
            >
              <span>e-RaktKosh Stock</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {NATIONAL_BLOOD_HELPLINES.map((line) => (
              <a
                key={line.id}
                href={`tel:${line.number}`}
                className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-red-400 dark:hover:border-red-600 transition-colors flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {line.label}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    Tap to call
                  </p>
                </div>
                <span className="font-mono text-sm font-bold tabular-nums text-red-700 dark:text-red-400 shrink-0">
                  {line.number}
                </span>
              </a>
            ))}
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Hospital addresses, phones, hours, and ratings load live via Google Maps Platform for
            every Indian State, Union Territory, and District. Always confirm live component units
            with the hospital blood bank desk or e-RaktKosh before travelling.
          </p>
        </div>
      </div>
    </section>
  );
}

export function NearbyHospitalsMap(props: NearbyHospitalsMapProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!apiKey || apiKey === 'MY_GOOGLE_MAPS_API_KEY') {
    return (
      <section
        id="nearby-hospitals-explorer"
        aria-label="Nearby hospitals map setup notice"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center space-y-2"
      >
        <MapPin className="w-6 h-6 text-red-600 dark:text-red-400 mx-auto" aria-hidden="true" />
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
          Google Maps Platform key required for all-India live hospitals
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
          Configure <code className="font-mono">VITE_GOOGLE_MAPS_API_KEY</code> to search real
          hospitals and blood banks across all {INDIA_STATES_COUNT} States, {INDIA_UTS_COUNT} Union
          Territories, and {INDIA_TOTAL_DISTRICTS} Districts of India.
        </p>
      </section>
    );
  }

  return (
    <APIProvider apiKey={apiKey} region="IN" language="en">
      <NearbyHospitalsExplorerInner {...props} />
    </APIProvider>
  );
}
