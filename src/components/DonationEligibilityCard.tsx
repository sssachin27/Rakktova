import {
  Bell,
  BellOff,
  BellRing,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  RotateCcw,
} from 'lucide-react';
import { useMemo } from 'react';
import type { Donor } from '../types/blood';
import { formatDisplayDate, formatISODate } from '../utils/bloodLogic';
import {
  buildEligibilityCalendarICS,
  calculateNextEligibleDonation,
  DONATION_TYPE_MAP,
  DONATION_TYPE_OPTIONS,
  getRelativeISODate,
  type DonationTypeId,
  type EligibilityCalculation,
  type PersonalEligibilityReminder,
} from '../utils/eligibilityReminder';
import type { BrowserNotificationPermission } from '../utils/localNotifications';

interface DonationEligibilityCardProps {
  donors: Donor[];
  reminder: PersonalEligibilityReminder | null;
  permission: BrowserNotificationPermission;
  onUpdateReminder: (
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
  onClearReminder: () => void;
  onRequestBrowserPermission: () => void;
  onTriggerTestNotification: (calc: EligibilityCalculation) => void;
}

export function DonationEligibilityCard({
  donors,
  reminder,
  permission,
  onUpdateReminder,
  onClearReminder,
  onRequestBrowserPermission,
  onTriggerTestNotification,
}: DonationEligibilityCardProps) {
  const todayIso = formatISODate(new Date());

  const lastDonationDate = reminder?.lastDonationDate ?? '';
  const donationType: DonationTypeId = reminder?.donationType ?? 'whole_blood_standard';
  const donorName = reminder?.donorName ?? '';
  const bloodGroup = reminder?.bloodGroup ?? '';
  const linkedDonorId = reminder?.linkedDonorId ?? null;
  const autoNotify = reminder?.autoNotify ?? true;

  const calculation = useMemo(() => {
    if (!lastDonationDate) return null;
    return calculateNextEligibleDonation(lastDonationDate, donationType);
  }, [lastDonationDate, donationType]);

  const donorsWithDate = useMemo(
    () => donors.filter((d) => Boolean(d.lastDonationDate)),
    [donors]
  );

  const selectedOption = DONATION_TYPE_MAP[donationType];

  function handleDateChange(nextDate: string) {
    if (!nextDate) {
      onClearReminder();
      return;
    }
    onUpdateReminder(
      {
        lastDonationDate: nextDate,
        donationType,
        donorName,
        bloodGroup,
        linkedDonorId,
        autoNotify,
      },
      { triggerNotification: true }
    );
  }

  function handleTypeChange(nextType: DonationTypeId) {
    if (!lastDonationDate) {
      onUpdateReminder(
        {
          lastDonationDate: '',
          donationType: nextType,
          donorName,
          bloodGroup,
          linkedDonorId,
          autoNotify,
        },
        { triggerNotification: false }
      );
      return;
    }
    onUpdateReminder(
      {
        lastDonationDate,
        donationType: nextType,
        donorName,
        bloodGroup,
        linkedDonorId,
        autoNotify,
      },
      { triggerNotification: true }
    );
  }

  function handleSelectDonorProfile(donorId: string) {
    if (!donorId) {
      if (lastDonationDate) {
        onUpdateReminder(
          {
            lastDonationDate,
            donationType,
            donorName: '',
            bloodGroup: '',
            linkedDonorId: null,
            autoNotify,
          },
          { triggerNotification: false }
        );
      }
      return;
    }
    const found = donors.find((d) => d.id === donorId);
    if (!found || !found.lastDonationDate) return;

    onUpdateReminder(
      {
        lastDonationDate: found.lastDonationDate,
        donationType,
        donorName: found.name,
        bloodGroup: found.bloodGroup,
        linkedDonorId: found.id,
        autoNotify,
      },
      { triggerNotification: true }
    );
  }

  function handleToggleAutoNotify() {
    if (!lastDonationDate) return;
    onUpdateReminder(
      {
        lastDonationDate,
        donationType,
        donorName,
        bloodGroup,
        linkedDonorId,
        autoNotify: !autoNotify,
      },
      { triggerNotification: !autoNotify }
    );
  }

  function handleDownloadICS() {
    if (!calculation) return;
    const ics = buildEligibilityCalendarICS({
      calculation,
      donorName,
      bloodGroup,
    });
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `blood-donation-eligible-${calculation.nextEligibleDate}.ics`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const quickPresets = [
    { label: 'Today', daysAgo: 0 },
    { label: '45d ago', daysAgo: 45 },
    { label: '90d ago', daysAgo: 90 },
  ];

  return (
    <section
      aria-label="Next eligible donation calculator and automatic local notification"
      data-testid="eligibility-reminder-card"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
    >
      <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" aria-hidden="true" />
            <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-50">
              Next eligible donation calculator & local reminder
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Enter your last donation date to calculate your exact next eligible date and trigger an
            automatic local notification.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {permission === 'default' && (
            <button
              type="button"
              onClick={onRequestBrowserPermission}
              data-testid="enable-browser-notifs-btn"
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-10 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 hover:bg-red-100 dark:hover:bg-red-950 rounded-lg transition-colors whitespace-nowrap"
            >
              <BellRing className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Enable browser alerts</span>
            </button>
          )}
          {permission === 'granted' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 rounded-lg whitespace-nowrap">
              <Bell className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Browser + local alerts on</span>
            </span>
          )}
          {(permission === 'denied' || permission === 'unsupported') && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg whitespace-nowrap">
              <Bell className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>In-app local alerts active</span>
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        {/* Left: Date & Interval Controls */}
        <div className="lg:col-span-7 p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="calc-last-donation-date"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Last donation date
              </label>
              <input
                id="calc-last-donation-date"
                data-testid="calc-last-donation-input"
                type="date"
                max={todayIso}
                value={lastDonationDate}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-full px-3 py-2.5 min-h-11 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
              />
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-0.5">
                  Quick fill:
                </span>
                {quickPresets.map((preset) => {
                  const presetIso = getRelativeISODate(preset.daysAgo);
                  const isSelected = lastDonationDate === presetIso;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => handleDateChange(presetIso)}
                      data-testid={`preset-${preset.daysAgo}d`}
                      className={`px-2 py-1 text-[11px] font-mono rounded border transition-colors ${
                        isSelected
                          ? 'bg-red-600 text-white border-red-600'
                          : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="calc-donation-type"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Donation type & recovery rule
              </label>
              <select
                id="calc-donation-type"
                data-testid="calc-donation-type-select"
                value={donationType}
                onChange={(e) => handleTypeChange(e.target.value as DonationTypeId)}
                className="w-full px-3 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
              >
                {DONATION_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                {selectedOption.guidelineNote}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <label
                htmlFor="calc-linked-donor"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Or load from a registered donor
              </label>
              <select
                id="calc-linked-donor"
                data-testid="calc-donor-select"
                value={linkedDonorId ?? ''}
                onChange={(e) => handleSelectDonorProfile(e.target.value)}
                className="w-full px-3 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
              >
                <option value="">Personal check (enter any date)</option>
                {donorsWithDate.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.bloodGroup}) — last {formatDisplayDate(d.lastDonationDate)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-end">
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 min-h-11 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    Auto-notify on eligible date
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    Fires automatically when date arrives
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoNotify}
                  disabled={!lastDonationDate}
                  onClick={handleToggleAutoNotify}
                  data-testid="auto-notify-switch"
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                    autoNotify ? 'bg-red-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span className="sr-only">Toggle automatic local eligibility notification</span>
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      autoNotify ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Calculated Result & Actions */}
        <div className="lg:col-span-5 p-5 sm:p-6 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col justify-between gap-4">
          {calculation ? (
            <>
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  {calculation.isEligibleNow ? (
                    <span
                      data-testid="eligibility-status-badge"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {calculation.status === 'eligible_today'
                          ? 'Eligible to donate today'
                          : 'Eligible to donate now'}
                      </span>
                    </span>
                  ) : (
                    <span
                      data-testid="eligibility-status-badge"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400"
                    >
                      <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>In {calculation.cooldownDays}-day recovery window</span>
                    </span>
                  )}

                  {donorName && (
                    <span className="text-xs font-mono text-slate-600 dark:text-slate-400 truncate max-w-[160px]">
                      {donorName}
                      {bloodGroup ? ` · ${bloodGroup}` : ''}
                    </span>
                  )}
                </div>

                <div>
                  <div className="text-[11px] uppercase tracking-wider font-medium text-slate-500 dark:text-slate-400">
                    Next eligible donation date
                  </div>
                  <div
                    data-testid="next-eligible-date-value"
                    className="mt-0.5 text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-slate-50"
                  >
                    {formatDisplayDate(calculation.nextEligibleDate)}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    {calculation.isEligibleNow
                      ? `Completed ${calculation.daysSinceLastDonation} days since your last donation on ${formatDisplayDate(
                          calculation.lastDonationDate
                        )}.`
                      : `${calculation.daysRemaining} ${
                          calculation.daysRemaining === 1 ? 'day' : 'days'
                        } remaining (${calculation.daysSinceLastDonation} of ${
                          calculation.cooldownDays
                        } days elapsed since ${formatDisplayDate(calculation.lastDonationDate)}).`}
                  </p>
                </div>

                {/* Recovery Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    <span>Recovery progress</span>
                    <span
                      className={
                        calculation.isEligibleNow
                          ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                          : 'text-slate-700 dark:text-slate-300 font-semibold'
                      }
                    >
                      {calculation.progressPercent}%
                    </span>
                  </div>
                  <div
                    className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
                    role="progressbar"
                    aria-valuenow={calculation.progressPercent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Recovery period completion"
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        calculation.isEligibleNow ? 'bg-emerald-600' : 'bg-red-600'
                      }`}
                      style={{ width: `${calculation.progressPercent}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onTriggerTestNotification(calculation)}
                  data-testid="trigger-notification-now-btn"
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-10 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap"
                >
                  <BellRing className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Notify me now</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadICS}
                  data-testid="download-ics-btn"
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-10 text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
                >
                  <CalendarPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Add to calendar</span>
                </button>
                <button
                  type="button"
                  onClick={onClearReminder}
                  aria-label="Clear saved reminder"
                  className="inline-flex items-center gap-1 px-2.5 py-2 min-h-10 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors whitespace-nowrap ml-auto"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>
            </>
          ) : (
            <div className="my-auto py-4 space-y-2.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <BellOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>No reminder scheduled yet</span>
              </div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Pick your last donation date to calculate your next eligible date.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                As soon as you choose a date—or record a donation below—we calculate the exact date
                and automatically trigger a local notification on this device.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
