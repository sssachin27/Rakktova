import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  HeartHandshake,
  MessageCircle,
  Phone,
  Radio,
  Search,
  X,
} from 'lucide-react';
import { BLOOD_GROUP_MAP, MAIN_BLOOD_GROUPS, RARE_BLOOD_GROUPS } from '../data/bloodGroups';
import {
  INDIA_STATES_COUNT,
  INDIA_TOTAL_DISTRICTS,
  INDIA_UTS_COUNT,
} from '../data/indiaLocations';
import { useLanguage } from '../i18n/LanguageContext';
import type {
  BloodRequest,
  Donor,
  EmergencySosDraft,
  Hospital,
  RequestUrgency,
} from '../types/blood';
import { IndiaDistributionChart } from './IndiaDistributionChart';
import {
  buildDonorWhatsAppMessage,
  buildTelUrl,
  buildWhatsAppUrl,
  findCompatibleDonors,
  formatDisplayDate,
  formatPhoneDisplay,
  getDonorEligibility,
} from '../utils/bloodLogic';

interface FindBloodViewProps {
  donors: Donor[];
  hospitals: Hospital[];
  openRequestsCount: number;
  activeEmergencyCount: number;
  selectedGroup: string;
  onSelectGroup: (groupId: string) => void;
  cityFilter: string;
  onCityFilterChange: (city: string) => void;
  availableOnly: boolean;
  onAvailableOnlyChange: (value: boolean) => void;
  onCreateShortageRequest: (params: {
    hospitalId: string;
    bloodGroup: string;
    unitsNeeded: number;
    patientReference: string;
    urgency: RequestUrgency;
    notes: string;
  }) => { request: BloodRequest; notifiedCount: number };
  onOpenEmergencyBroadcast: (draft?: EmergencySosDraft) => void;
  onGoToHospitals: () => void;
  onGoToRegister: () => void;
}

export function FindBloodView({
  donors,
  hospitals,
  openRequestsCount,
  activeEmergencyCount,
  selectedGroup,
  onSelectGroup,
  cityFilter,
  onCityFilterChange,
  availableOnly,
  onAvailableOnlyChange,
  onCreateShortageRequest,
  onOpenEmergencyBroadcast,
  onGoToHospitals,
  onGoToRegister,
}: FindBloodViewProps) {
  const { t } = useLanguage();
  const [showManualRequest, setShowManualRequest] = useState(false);
  const requestBoxRef = useRef<HTMLElement | null>(null);
  const donorSelectorRef = useRef<HTMLElement | null>(null);

  // Shortage hospital request form state
  const [hospitalId, setHospitalId] = useState(hospitals[0]?.id ?? '');
  const [unitsNeeded, setUnitsNeeded] = useState('1');
  const [patientReference, setPatientReference] = useState('');
  const [urgency, setUrgency] = useState<RequestUrgency>('emergency');
  const [notes, setNotes] = useState('');
  const [requestFeedback, setRequestFeedback] = useState<{
    hospitalName: string;
    bloodGroup: string;
    notifiedCount: number;
  } | null>(null);

  const selectedInfo = BLOOD_GROUP_MAP[selectedGroup] ?? MAIN_BLOOD_GROUPS[0];

  const groupAvailableCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const g of [...MAIN_BLOOD_GROUPS, ...RARE_BLOOD_GROUPS]) {
      counts[g.id] = findCompatibleDonors(donors, g.id, { availableOnly: true }).length;
    }
    return counts;
  }, [donors]);

  const allCompatibleUnfiltered = useMemo(
    () => findCompatibleDonors(donors, selectedInfo.id, {}),
    [donors, selectedInfo.id]
  );

  const matches = useMemo(
    () =>
      findCompatibleDonors(donors, selectedInfo.id, {
        city: cityFilter,
        availableOnly,
      }),
    [donors, selectedInfo.id, cityFilter, availableOnly]
  );

  const availableMatchesCount = useMemo(
    () => matches.filter((m) => m.eligibility.isAvailable).length,
    [matches]
  );

  const totalAvailableForGroup = useMemo(
    () => allCompatibleUnfiltered.filter((m) => m.eligibility.isAvailable).length,
    [allCompatibleUnfiltered]
  );

  const uniqueCities = useMemo(() => {
    const set = new Set<string>();
    for (const d of donors) {
      if (d.city.trim()) set.add(d.city.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [donors]);

  const totalEligibleDonors = useMemo(
    () => donors.filter((d) => getDonorEligibility(d.lastDonationDate).isAvailable).length,
    [donors]
  );

  const isShortage = availableMatchesCount === 0;
  const shouldShowRequestBox = isShortage || showManualRequest;

  const effectiveHospitalId = hospitals.some((h) => h.id === hospitalId)
    ? hospitalId
    : (hospitals[0]?.id ?? '');

  function handleSelectGroup(groupId: string) {
    onSelectGroup(groupId);
    setRequestFeedback(null);
    setShowManualRequest(false);
  }

  function handleSubmitRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!effectiveHospitalId) return;
    const parsedUnits = Math.max(1, Math.min(10, parseInt(unitsNeeded, 10) || 1));
    const result = onCreateShortageRequest({
      hospitalId: effectiveHospitalId,
      bloodGroup: selectedInfo.id,
      unitsNeeded: parsedUnits,
      patientReference: patientReference.trim(),
      urgency,
      notes: notes.trim(),
    });
    setRequestFeedback({
      hospitalName: result.request.hospitalName,
      bloodGroup: result.request.bloodGroup,
      notifiedCount: result.notifiedCount,
    });
    setPatientReference('');
    setNotes('');
  }

  return (
    <div className="space-y-6">
      {/* Compact Clinical Overview Bar & Direct Action Controls (No Starting Prose) */}
      <section aria-label="Live registry overview and quick actions" className="space-y-3">
        <div className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y sm:divide-y-0 divide-x divide-slate-200 dark:divide-slate-800 overflow-hidden">
          <div className="px-4 py-3.5 sm:px-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('kpiRegisteredDonors')}
            </p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-950 dark:text-slate-50">
              {donors.length}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {uniqueCities.length} {uniqueCities.length === 1 ? 'city' : 'cities'}
            </p>
          </div>

          <div className="px-4 py-3.5 sm:px-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('kpiEligibleNow')}
            </p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {totalEligibleDonors}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              90-day NBTC window
            </p>
          </div>

          <div className="px-4 py-3.5 sm:px-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('kpiIndiaDistricts')}
            </p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-950 dark:text-slate-50">
              {INDIA_TOTAL_DISTRICTS}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {INDIA_STATES_COUNT} States · {INDIA_UTS_COUNT} UTs
            </p>
          </div>

          <button
            type="button"
            onClick={() => onOpenEmergencyBroadcast({ bloodGroup: selectedInfo.id })}
            className="px-4 py-3.5 sm:px-5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('kpiOpenAlerts')}
            </p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-red-600 dark:text-red-400">
              {activeEmergencyCount + openRequestsCount}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {hospitals.length} blood banks
            </p>
          </button>
        </div>

        {/* Direct Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onOpenEmergencyBroadcast({
                  bloodGroup: selectedInfo.id,
                  district: cityFilter.trim() || undefined,
                })
              }
              data-testid="find-broadcast-sos-btn"
              className="inline-flex items-center gap-2 px-4 py-2 min-h-10 text-xs sm:text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t('actionBroadcastSos')}</span>
            </button>

            <button
              type="button"
              onClick={onGoToRegister}
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-10 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <HeartHandshake className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
              <span>{t('actionRegisterDonor')}</span>
            </button>

            <button
              type="button"
              onClick={onGoToHospitals}
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-10 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Building2 className="w-4 h-4 shrink-0 text-slate-600 dark:text-slate-300" aria-hidden="true" />
              <span>{t('actionHospitalDesk')}</span>
            </button>
          </div>

          <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {selectedInfo.shortLabel} · {totalAvailableForGroup} ready
          </div>
        </div>
      </section>

      {/* Blood Group Selector Section */}
      <section
        ref={donorSelectorRef}
        aria-label="Select blood group needed"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-6"
      >
        {/* 8 Main Types */}
        <div className="space-y-3">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t('mainBloodTypes')}
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {selectedInfo.frequency}
            </span>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 sm:gap-2.5">
            {MAIN_BLOOD_GROUPS.map((group) => {
              const isSelected = selectedInfo.id === group.id;
              const avail = groupAvailableCounts[group.id] ?? 0;
              return (
                <button
                  key={group.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectGroup(group.id)}
                  className={`flex flex-col items-center justify-center py-3 px-2 min-h-16 rounded-lg border text-center transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                    isSelected
                      ? 'bg-red-600 border-red-600 text-white dark:bg-red-600 dark:border-red-500'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 hover:border-slate-400 dark:hover:border-slate-600'
                  }`}
                >
                  <span className="font-mono text-base sm:text-lg font-semibold leading-none">
                    {group.shortLabel}
                  </span>
                  <span
                    className={`mt-1.5 text-[11px] font-mono tabular-nums leading-none ${
                      isSelected
                        ? 'text-red-100'
                        : avail > 0
                          ? 'text-slate-500 dark:text-slate-400'
                          : 'text-slate-400 dark:text-slate-600'
                    }`}
                  >
                    {avail} avail
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Hairline Divider */}
        <div className="border-t border-slate-200 dark:border-slate-800" />

        {/* 17 Rare Types */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t('rareBloodTypes')}
            </h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
            {RARE_BLOOD_GROUPS.map((group) => {
              const isSelected = selectedInfo.id === group.id;
              const avail = groupAvailableCounts[group.id] ?? 0;
              return (
                <button
                  key={group.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectGroup(group.id)}
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 min-h-11 rounded-lg border text-left text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                    isSelected
                      ? 'bg-red-600 border-red-600 text-white dark:bg-red-600 dark:border-red-500'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-600'
                  }`}
                >
                  <span className="truncate">{group.shortLabel}</span>
                  <span
                    className={`font-mono tabular-nums shrink-0 ${
                      isSelected
                        ? 'text-red-100'
                        : avail > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-400 dark:text-slate-600'
                    }`}
                  >
                    {avail}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Blood Group Compatibility Note */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm">
          <div className="text-slate-700 dark:text-slate-300">
            <span className="font-semibold text-slate-900 dark:text-slate-50">
              {selectedInfo.label}
            </span>
            <span className="mx-2 text-slate-400" aria-hidden="true">
              ·
            </span>
            <span>
              {t('safeDonors')}:{' '}
              <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                {selectedInfo.compatibleDonors.join(', ')}
              </span>
            </span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {selectedInfo.frequency}
          </div>
        </div>
      </section>

      {/* Filter Bar */}
      <section
        aria-label="Filter compatible donors"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative w-full sm:max-w-xs">
            <label htmlFor="find-city-filter" className="sr-only">
              Filter by city
            </label>
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              id="find-city-filter"
              type="text"
              list="donor-cities-list"
              value={cityFilter}
              onChange={(e) => onCityFilterChange(e.target.value)}
              placeholder={t('filterCityPlaceholder')}
              className="w-full pl-9 pr-9 py-2.5 min-h-11 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600 dark:focus:border-red-500"
            />
            {cityFilter && (
              <button
                type="button"
                onClick={() => onCityFilterChange('')}
                aria-label="Clear city filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <datalist id="donor-cities-list">
              {uniqueCities.map((city) => (
                <option key={city} value={city} />
              ))}
            </datalist>
          </div>

          <label className="inline-flex items-center gap-2.5 min-h-11 px-3 py-2 text-sm text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer select-none">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => onAvailableOnlyChange(e.target.checked)}
              className="w-4 h-4 accent-red-600 rounded"
            />
            <span className="whitespace-nowrap">{t('availableNowOnly')}</span>
          </label>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-4 text-sm text-slate-600 dark:text-slate-400">
          <span className="font-mono tabular-nums">
            {matches.length} {matches.length === 1 ? 'donor' : 'donors'} · {availableMatchesCount}{' '}
            available
          </span>
          {!isShortage && (
            <button
              type="button"
              onClick={() => setShowManualRequest((prev) => !prev)}
              className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline whitespace-nowrap shrink-0"
            >
              {showManualRequest ? t('hideHospitalRequest') : t('requestFromHospital')}
            </button>
          )}
        </div>
      </section>

      {/* Shortage / Hospital Request Box */}
      {shouldShowRequestBox && (
        <section
          ref={requestBoxRef}
          aria-label="Hospital blood shortage request"
          className="bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/70 rounded-xl p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle
                aria-hidden="true"
                className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5"
              />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                {isShortage
                  ? `No ${selectedInfo.shortLabel} donors available right now${cityFilter.trim() ? ` in "${cityFilter.trim()}"` : ''}`
                  : `Broadcast ${selectedInfo.shortLabel} request through a hospital`}
              </h2>
            </div>
            <button
              type="button"
              onClick={() =>
                onOpenEmergencyBroadcast({
                  bloodGroup: selectedInfo.id,
                  district: cityFilter.trim() || undefined,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg whitespace-nowrap"
            >
              <Radio className="w-3.5 h-3.5" aria-hidden="true" />
              Live SOS Broadcast
            </button>
          </div>

          {requestFeedback && (
            <div
              role="status"
              className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-900 dark:text-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2
                  aria-hidden="true"
                  className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5"
                />
                <span>
                  Open request logged for <strong>{requestFeedback.bloodGroup}</strong> at{' '}
                  <strong>{requestFeedback.hospitalName}</strong> ({requestFeedback.notifiedCount}{' '}
                  notified).
                </span>
              </div>
              <button
                type="button"
                onClick={onGoToHospitals}
                className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 underline underline-offset-2 whitespace-nowrap shrink-0 self-start sm:self-center"
              >
                View alerts &amp; WhatsApp log
              </button>
            </div>
          )}

          <form
            onSubmit={handleSubmitRequest}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            <div className="sm:col-span-2">
              <label
                htmlFor="shortage-hospital"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Hospital blood bank
              </label>
              <select
                id="shortage-hospital"
                value={effectiveHospitalId}
                onChange={(e) => setHospitalId(e.target.value)}
                required
                className="w-full px-3 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
              >
                {hospitals.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} — {h.city}, {h.state}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="shortage-units"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Units needed
              </label>
              <input
                id="shortage-units"
                type="number"
                min={1}
                max={10}
                value={unitsNeeded}
                onChange={(e) => setUnitsNeeded(e.target.value)}
                required
                className="w-full px-3 py-2.5 min-h-11 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
              />
            </div>

            <div>
              <label
                htmlFor="shortage-urgency"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Urgency
              </label>
              <select
                id="shortage-urgency"
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as RequestUrgency)}
                className="w-full px-3 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
              >
                <option value="emergency">Emergency (Immediate)</option>
                <option value="urgent">Urgent (Within 24 hours)</option>
                <option value="standard">Standard (Scheduled)</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="shortage-reference"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Patient / ward reference (optional)
              </label>
              <input
                id="shortage-reference"
                type="text"
                value={patientReference}
                onChange={(e) => setPatientReference(e.target.value)}
                placeholder="e.g. ICU Bed 12 or Case #408"
                className="w-full px-3 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600"
              />
            </div>

            <div className="sm:col-span-2 flex items-end justify-between gap-3">
              <div className="flex-1">
                <label
                  htmlFor="shortage-notes"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Notes (optional)
                </label>
                <input
                  id="shortage-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contact person or blood bank timing"
                  className="w-full px-3 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-11 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              >
                <Building2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Request blood</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Donor Search Results */}
      <section aria-label="Compatible donors list" className="space-y-3">
        {matches.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
            <p className="text-base font-medium text-slate-900 dark:text-slate-100">
              No matching donors found for {selectedInfo.label}
              {cityFilter.trim() ? ` in "${cityFilter.trim()}"` : ''}
              {availableOnly ? ' (available now)' : ''}.
            </p>
            {(cityFilter.trim() || availableOnly) && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onCityFilterChange('');
                    onAvailableOnlyChange(false);
                  }}
                  className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                >
                  {t('resetFilters')}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
            {matches.map(({ donor, isExactMatch, eligibility }) => {
              const waText = buildDonorWhatsAppMessage(donor, selectedInfo.label, cityFilter);
              return (
                <article
                  key={donor.id}
                  data-testid="donor-match-row"
                  className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <div
                      className={`shrink-0 min-w-16 px-2.5 py-2 rounded-lg border text-center font-mono text-sm font-semibold ${
                        isExactMatch
                          ? 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {BLOOD_GROUP_MAP[donor.bloodGroup]?.shortLabel ?? donor.bloodGroup}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50 truncate">
                          {donor.name}
                        </h3>
                        <span
                          className={`text-xs font-medium ${
                            isExactMatch
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {isExactMatch ? t('exactMatch') : t('compatibleDonor')}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                        <span>{donor.city}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatPhoneDisplay(donor.phone)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">Age {donor.age}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {donor.donationCount}{' '}
                          {donor.donationCount === 1 ? 'donation' : 'donations'}
                        </span>
                      </div>

                      <div className="pt-0.5 flex items-center gap-1.5 text-xs font-medium">
                        {eligibility.isAvailable ? (
                          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              {t('availableNow')}
                              {donor.lastDonationDate
                                ? ` · Last donated ${formatDisplayDate(donor.lastDonationDate)}`
                                : ' · First-time donor'}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span className="tabular-nums">
                              Eligible in {eligibility.daysRemaining}{' '}
                              {eligibility.daysRemaining === 1 ? 'day' : 'days'} (
                              {formatDisplayDate(eligibility.nextEligibleDate)})
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <a
                      href={buildTelUrl(donor.phone)}
                      aria-label={`Call ${donor.name}`}
                      className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-11 text-sm font-medium text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{t('call')}</span>
                    </a>
                    <a
                      href={buildWhatsAppUrl(donor.phone, waText)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`WhatsApp ${donor.name}`}
                      className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-11 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{t('whatsapp')}</span>
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Indian Population Blood Group Distribution Graph */}
      <IndiaDistributionChart
        donors={donors}
        selectedGroup={selectedGroup}
        onSelectGroup={(groupId) => {
          onSelectGroup(groupId);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        ctaLabel="Show donors"
      />
    </div>
  );
}
