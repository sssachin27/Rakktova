import { useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Clock,
  Droplet,
  RotateCcw,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { BLOOD_GROUP_MAP, MAIN_BLOOD_GROUPS, RARE_BLOOD_GROUPS } from '../data/bloodGroups';
import { ALL_INDIA_DISTRICTS } from '../data/indiaLocations';
import { INDIAN_CITY_SUGGESTIONS } from '../data/seedData';
import type { Donor } from '../types/blood';
import {
  formatDisplayDate,
  formatISODate,
  formatPhoneDisplay,
  getDonorEligibility,
  validateDonorInput,
  type DonorFormInput,
} from '../utils/bloodLogic';
import {
  calculateNextEligibleDonation,
  type DonationTypeId,
  type EligibilityCalculation,
  type PersonalEligibilityReminder,
} from '../utils/eligibilityReminder';
import type { BrowserNotificationPermission } from '../utils/localNotifications';
import { DonationEligibilityCard } from './DonationEligibilityCard';

interface BecomeDonorViewProps {
  donors: Donor[];
  onAddDonor: (input: DonorFormInput) => {
    donor: Donor;
    matchedOpenRequestsCount: number;
  };
  onRecordDonation: (donorId: string) => void;
  onRemoveDonor: (donorId: string) => void;
  onRemoveAllDonors: () => void;
  onRestoreSampleDonors: () => void;
  onGoToHospitals: () => void;
  personalReminder: PersonalEligibilityReminder | null;
  notificationPermission: BrowserNotificationPermission;
  onUpdatePersonalReminder: (
    next: {
      lastDonationDate: string;
      donationType: DonationTypeId;
      donorName: string;
      bloodGroup: string;
      linkedDonorId: string | null;
      autoNotify: boolean;
    },
    options?: { triggerNotification?: boolean }
  ) => void;
  onClearPersonalReminder: () => void;
  onRequestBrowserPermission: () => void;
  onTriggerTestNotification: (calc: EligibilityCalculation) => void;
}

const INITIAL_FORM: DonorFormInput = {
  name: '',
  bloodGroup: 'O+',
  city: '',
  phone: '',
  age: '',
  lastDonationDate: '',
};

export function BecomeDonorView({
  donors,
  onAddDonor,
  onRecordDonation,
  onRemoveDonor,
  onRemoveAllDonors,
  onRestoreSampleDonors,
  onGoToHospitals,
  personalReminder,
  notificationPermission,
  onUpdatePersonalReminder,
  onClearPersonalReminder,
  onRequestBrowserPermission,
  onTriggerTestNotification,
}: BecomeDonorViewProps) {
  const [form, setForm] = useState<DonorFormInput>(INITIAL_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof DonorFormInput, string>>>({});
  const [registrationNotice, setRegistrationNotice] = useState<{
    donorName: string;
    bloodGroup: string;
    matchedOpenRequestsCount: number;
  } | null>(null);
  const [donationFeedback, setDonationFeedback] = useState<string | null>(null);
  const [manageQuery, setManageQuery] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const todayIso = formatISODate(new Date());

  const formEligibilityPreview = useMemo(() => {
    if (!form.lastDonationDate) return null;
    return calculateNextEligibleDonation(form.lastDonationDate, 'whole_blood_standard');
  }, [form.lastDonationDate]);

  const filteredDonors = useMemo(() => {
    const q = manageQuery.trim().toLowerCase();
    if (!q) return donors;
    return donors.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.city.toLowerCase().includes(q) ||
        d.bloodGroup.toLowerCase().includes(q) ||
        d.phone.includes(q)
    );
  }, [donors, manageQuery]);

  function updateField<K extends keyof DonorFormInput>(field: K, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validation = validateDonorInput(form, donors);
    if (!validation.valid) {
      setErrors(validation.errors);
      setRegistrationNotice(null);
      return;
    }

    const result = onAddDonor(form);
    setForm(INITIAL_FORM);
    setErrors({});
    setRegistrationNotice({
      donorName: result.donor.name,
      bloodGroup: result.donor.bloodGroup,
      matchedOpenRequestsCount: result.matchedOpenRequestsCount,
    });
  }

  function handleRecordDonation(donor: Donor) {
    onRecordDonation(donor.id);
    setDonationFeedback(
      `Recorded donation for ${donor.name}. Total donations updated to ${donor.donationCount + 1} and 90-day recovery window started.`
    );
  }

  return (
    <div className="space-y-8">
      <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
        Become a donor &amp; registry
      </h1>

      <DonationEligibilityCard
        donors={donors}
        reminder={personalReminder}
        permission={notificationPermission}
        onUpdateReminder={onUpdatePersonalReminder}
        onClearReminder={onClearPersonalReminder}
        onRequestBrowserPermission={onRequestBrowserPermission}
        onTriggerTestNotification={onTriggerTestNotification}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Registration Form */}
        <section
          aria-label="Donor registration form"
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5"
        >
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
              Donor registration
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Duplicate phone numbers are rejected automatically. Saved in this browser’s local
              storage.
            </p>
          </div>

          {registrationNotice && (
            <div
              role="status"
              className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-900 dark:text-emerald-200 space-y-2"
            >
              <div className="flex items-start gap-2">
                <CheckCircle2
                  aria-hidden="true"
                  className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5"
                />
                <span>
                  <strong>{registrationNotice.donorName}</strong> ({registrationNotice.bloodGroup})
                  has been registered.
                </span>
              </div>
              {registrationNotice.matchedOpenRequestsCount > 0 && (
                <div className="pt-2 border-t border-emerald-200 dark:border-emerald-900/80 flex items-start justify-between gap-2 text-xs">
                  <span className="inline-flex items-start gap-1.5 font-medium">
                    <Bell className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      Matched {registrationNotice.matchedOpenRequestsCount} open hospital{' '}
                      {registrationNotice.matchedOpenRequestsCount === 1 ? 'request' : 'requests'}.
                      Notification logged.
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={onGoToHospitals}
                    className="underline font-semibold whitespace-nowrap shrink-0"
                  >
                    View alert
                  </button>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="donor-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Full name
              </label>
              <input
                id="donor-name"
                type="text"
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? 'donor-name-error' : undefined}
                placeholder="e.g. Sneha Joshi"
                className="w-full px-3 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600"
              />
              {errors.name && (
                <p id="donor-name-error" className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.name}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="donor-blood-group"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Blood group
                </label>
                <select
                  id="donor-blood-group"
                  value={form.bloodGroup}
                  onChange={(e) => updateField('bloodGroup', e.target.value)}
                  aria-invalid={Boolean(errors.bloodGroup)}
                  className="w-full px-3 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
                >
                  <optgroup label="Main blood types (ABO + Rh)">
                    {MAIN_BLOOD_GROUPS.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Rare & very rare blood types (17)">
                    {RARE_BLOOD_GROUPS.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.label}
                      </option>
                    ))}
                  </optgroup>
                </select>
                {errors.bloodGroup && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.bloodGroup}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="donor-age"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Age (18–65)
                </label>
                <input
                  id="donor-age"
                  type="number"
                  min={18}
                  max={65}
                  value={form.age}
                  onChange={(e) => updateField('age', e.target.value)}
                  aria-invalid={Boolean(errors.age)}
                  aria-describedby={errors.age ? 'donor-age-error' : undefined}
                  placeholder="28"
                  className="w-full px-3 py-2.5 min-h-11 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600"
                />
                {errors.age && (
                  <p id="donor-age-error" className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {errors.age}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="donor-city"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  City / District (all India)
                </label>
                <input
                  id="donor-city"
                  type="text"
                  list="indian-cities-datalist"
                  value={form.city}
                  onChange={(e) => updateField('city', e.target.value)}
                  aria-invalid={Boolean(errors.city)}
                  aria-describedby={errors.city ? 'donor-city-error' : undefined}
                  placeholder="e.g. Pune, Varanasi, Wayanad, Leh"
                  className="w-full px-3 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600"
                />
                <datalist id="indian-cities-datalist">
                  {Array.from(
                    new Set([
                      ...INDIAN_CITY_SUGGESTIONS,
                      ...ALL_INDIA_DISTRICTS.map((d) => d.district),
                    ])
                  ).map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
                {errors.city && (
                  <p id="donor-city-error" className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {errors.city}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="donor-phone"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Phone number
                </label>
                <input
                  id="donor-phone"
                  type="tel"
                  value={form.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  aria-invalid={Boolean(errors.phone)}
                  aria-describedby={errors.phone ? 'donor-phone-error' : undefined}
                  placeholder="10-digit mobile number"
                  className="w-full px-3 py-2.5 min-h-11 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600"
                />
                {errors.phone && (
                  <p id="donor-phone-error" className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {errors.phone}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="donor-last-donation"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Last donation date (optional)
              </label>
              <input
                id="donor-last-donation"
                type="date"
                max={todayIso}
                value={form.lastDonationDate}
                onChange={(e) => updateField('lastDonationDate', e.target.value)}
                aria-invalid={Boolean(errors.lastDonationDate)}
                aria-describedby="donor-last-donation-hint"
                className="w-full px-3 py-2.5 min-h-11 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
              />
              <p
                id="donor-last-donation-hint"
                className="mt-1 text-xs text-slate-500 dark:text-slate-400"
              >
                Leave blank if never donated before. Eligible 90 days after last donation.
              </p>
              {formEligibilityPreview && !errors.lastDonationDate && (
                <p className="mt-1.5 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/80 px-2.5 py-1.5 rounded-md">
                  {formEligibilityPreview.isEligibleNow
                    ? `Eligible now (90-day window ended ${formatDisplayDate(
                        formEligibilityPreview.nextEligibleDate
                      )})`
                    : `Next eligible: ${formatDisplayDate(
                        formEligibilityPreview.nextEligibleDate
                      )} (${formEligibilityPreview.daysRemaining}d left)`}
                </p>
              )}
              {errors.lastDonationDate && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {errors.lastDonationDate}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-11 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Register donor</span>
            </button>
          </form>
        </section>

        {/* Manage Registered Donors */}
        <section
          aria-label="Manage registered donors"
          className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
        >
          <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                  Manage donors{' '}
                  <span className="font-mono text-sm font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                    ({donors.length})
                  </span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Record new donations to update counts and restart the 90-day wait, or remove
                  entries.
                </p>
              </div>

              <div className="flex items-center gap-2">
                {donors.length === 0 ? (
                  <button
                    type="button"
                    onClick={onRestoreSampleDonors}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-10 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Restore sample donors</span>
                  </button>
                ) : !confirmClearAll ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-10 text-xs font-medium text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 hover:bg-red-100 dark:hover:bg-red-950 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Remove all donors</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onRemoveAllDonors();
                        setConfirmClearAll(false);
                        setDonationFeedback(null);
                      }}
                      className="px-3 py-2 min-h-10 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg whitespace-nowrap"
                    >
                      Confirm remove all
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="px-3 py-2 min-h-10 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg whitespace-nowrap"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>

            {donors.length > 0 && (
              <div className="relative">
                <label htmlFor="manage-donors-search" className="sr-only">
                  Search registered donors
                </label>
                <Search
                  aria-hidden="true"
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  id="manage-donors-search"
                  type="text"
                  value={manageQuery}
                  onChange={(e) => setManageQuery(e.target.value)}
                  placeholder="Search by name, city, phone, or blood group"
                  className="w-full pl-9 pr-3 py-2 min-h-10 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600"
                />
              </div>
            )}

            {donationFeedback && (
              <div
                role="status"
                className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 flex items-center justify-between gap-3"
              >
                <span>{donationFeedback}</span>
                <button
                  type="button"
                  onClick={() => setDonationFeedback(null)}
                  className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-medium shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>

          {filteredDonors.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {donors.length === 0
                  ? 'No donors registered yet.'
                  : 'No donors match your search filter.'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {donors.length === 0
                  ? 'Use the form on the left to add a donor, or restore the 8 sample donors.'
                  : 'Clear the search box to see all registered donors.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredDonors.map((donor) => {
                const eligibility = getDonorEligibility(donor.lastDonationDate);
                return (
                  <div
                    key={donor.id}
                    data-testid="manage-donor-row"
                    className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="font-mono text-sm font-semibold text-red-700 dark:text-red-400">
                          {BLOOD_GROUP_MAP[donor.bloodGroup]?.shortLabel ?? donor.bloodGroup}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                          {donor.name}
                        </span>
                        {donor.isSample && (
                          <span className="text-xs text-slate-400 dark:text-slate-500">
                            · Sample
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-slate-400">
                        <span>{donor.city}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{formatPhoneDisplay(donor.phone)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">Age {donor.age}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                          {donor.donationCount}{' '}
                          {donor.donationCount === 1 ? 'donation' : 'donations'}
                        </span>
                      </div>
                      <div className="text-xs">
                        {eligibility.isAvailable ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              Available now
                              {donor.lastDonationDate
                                ? ` · Last: ${formatDisplayDate(donor.lastDonationDate)}`
                                : ''}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium tabular-nums">
                            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              Wait {eligibility.daysRemaining}d (eligible{' '}
                              {formatDisplayDate(eligibility.nextEligibleDate)})
                            </span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleRecordDonation(donor)}
                        aria-label={`Record donation for ${donor.name}`}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-10 text-xs font-medium text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Droplet className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" aria-hidden="true" />
                        <span>Record donation</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveDonor(donor.id)}
                        aria-label={`Remove ${donor.name}`}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-10 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
