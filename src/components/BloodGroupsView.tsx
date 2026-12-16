import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  MessageCircle,
  Phone,
} from 'lucide-react';
import { BLOOD_GROUPS, OTHER_BLOOD_GROUP_SYSTEMS } from '../data/bloodGroups';
import type { Donor } from '../types/blood';
import {
  buildDonorWhatsAppMessage,
  buildTelUrl,
  buildWhatsAppUrl,
  computeBloodGroupStats,
  formatDisplayDate,
  formatPhoneDisplay,
  getDonorEligibility,
} from '../utils/bloodLogic';
import { IndiaDistributionChart } from './IndiaDistributionChart';

interface BloodGroupsViewProps {
  donors: Donor[];
  onFindGroup: (groupId: string) => void;
  onGoToRegister: () => void;
}

type CategoryFilter = 'all' | 'main' | 'rare';

export function BloodGroupsView({
  donors,
  onFindGroup,
  onGoToRegister,
}: BloodGroupsViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [onlyWithDonors, setOnlyWithDonors] = useState(false);

  const allStats = useMemo(() => computeBloodGroupStats(donors), [donors]);

  const summary = useMemo(() => {
    let availableNow = 0;
    let totalDonations = 0;
    let coveredGroups = 0;
    for (const s of allStats) {
      availableNow += s.availableCount;
      totalDonations += s.totalDonations;
      if (s.donorCount > 0) coveredGroups += 1;
    }
    return {
      totalDonors: donors.length,
      availableNow,
      totalDonations,
      coveredGroups,
    };
  }, [allStats, donors.length]);

  const filteredTableStats = useMemo(() => {
    return allStats.filter((s) => {
      if (categoryFilter !== 'all' && s.group.category !== categoryFilter) return false;
      if (onlyWithDonors && s.donorCount === 0) return false;
      return true;
    });
  }, [allStats, categoryFilter, onlyWithDonors]);

  const populatedGroups = useMemo(
    () => allStats.filter((s) => s.donorCount > 0),
    [allStats]
  );

  return (
    <div className="space-y-8">
      <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
        Blood groups &amp; inventory
      </h1>

      {/* Single-elevation Summary Bar */}
      <section
        aria-label="Registry summary"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-200 dark:divide-slate-800"
      >
        <div className="p-5 space-y-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Registered donors
          </div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {summary.totalDonors}
          </div>
        </div>
        <div className="p-5 space-y-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Available now
          </div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
            {summary.availableNow}
          </div>
        </div>
        <div className="p-5 space-y-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total donations recorded
          </div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-red-600 dark:text-red-400">
            {summary.totalDonations}
          </div>
        </div>
        <div className="p-5 space-y-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Blood groups covered
          </div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {summary.coveredGroups}
            <span className="text-sm font-normal text-slate-400 dark:text-slate-500">
              {' '}
              / {BLOOD_GROUPS.length}
            </span>
          </div>
        </div>
      </section>

      {/* Interactive Indian Population Blood Group Distribution Graph */}
      <IndiaDistributionChart
        donors={donors}
        onSelectGroup={onFindGroup}
        ctaLabel="Find compatible donors"
      />

      {/* 25 Blood Groups Inventory Table */}
      <section
        aria-label="Blood group counts table"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
      >
        <div className="p-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Filter blood group category"
            className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg self-start"
          >
            {(
              [
                { id: 'all', label: 'All 25 groups' },
                { id: 'main', label: 'Main 8 (ABO + Rh)' },
                { id: 'rare', label: 'Rare 17' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCategoryFilter(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  categoryFilter === opt.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyWithDonors}
              onChange={(e) => setOnlyWithDonors(e.target.checked)}
              className="w-4 h-4 accent-red-600 rounded"
            />
            <span>Show only groups with registered donors</span>
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <th scope="col" className="py-3 px-4 sm:px-6">
                  Blood group
                </th>
                <th scope="col" className="py-3 px-4 hidden md:table-cell">
                  Category & frequency
                </th>
                <th scope="col" className="py-3 px-4 text-right whitespace-nowrap">
                  Donors
                </th>
                <th scope="col" className="py-3 px-4 text-right whitespace-nowrap">
                  Available now
                </th>
                <th scope="col" className="py-3 px-4 text-right whitespace-nowrap">
                  Total donations
                </th>
                <th scope="col" className="py-3 px-4 sm:px-6 text-right whitespace-nowrap">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
              {filteredTableStats.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 px-6 text-center text-sm text-slate-500 dark:text-slate-400">
                    No blood groups match the current filter.
                  </td>
                </tr>
              ) : (
                filteredTableStats.map(({ group, donorCount, availableCount, totalDonations }) => (
                  <tr
                    key={group.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="py-3.5 px-4 sm:px-6 align-top">
                      <div className="font-mono font-semibold text-slate-900 dark:text-slate-50">
                        {group.label}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 max-w-md">
                        {group.summary}
                      </div>
                      <div className="mt-1 text-xs text-slate-400 dark:text-slate-500 md:hidden">
                        {group.category === 'main' ? 'Main ABO/Rh' : 'Rare'} · {group.frequency}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-top hidden md:table-cell">
                      <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {group.category === 'main' ? 'Main ABO + Rh' : 'Rare (exact match)'}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {group.frequency}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right align-top font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {donorCount}
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right align-top font-mono tabular-nums font-medium ${
                        availableCount > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-400 dark:text-slate-600'
                      }`}
                    >
                      {availableCount}
                    </td>
                    <td className="py-3.5 px-4 text-right align-top font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {totalDonations}
                    </td>
                    <td className="py-3.5 px-4 sm:px-6 text-right align-top">
                      <button
                        type="button"
                        onClick={() => onFindGroup(group.id)}
                        aria-label={`Search ${group.shortLabel} donors`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md transition-colors whitespace-nowrap"
                      >
                        <span>Find</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* All Donors Listed Under Their Blood Group */}
      <section aria-label="All donors listed by blood group" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            All donors by blood group
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {donors.length} total across {populatedGroups.length} active{' '}
            {populatedGroups.length === 1 ? 'group' : 'groups'}
          </span>
        </div>

        {populatedGroups.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              No donors are registered yet.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Register donors to populate each blood group roster.
            </p>
            <button
              type="button"
              onClick={onGoToRegister}
              className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
            >
              Register a donor
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {populatedGroups.map(({ group, donorCount, availableCount, totalDonations, donors: groupDonors }) => (
              <div
                key={group.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
              >
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-baseline justify-between gap-3">
                  <h3 className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-50">
                    {group.label}
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {donorCount} {donorCount === 1 ? 'donor' : 'donors'} · {availableCount} avail ·{' '}
                    {totalDonations} donations
                  </span>
                </div>
                <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                  {groupDonors.map((donor) => {
                    const elig = getDonorEligibility(donor.lastDonationDate);
                    const waMsg = buildDonorWhatsAppMessage(donor, group.label);
                    return (
                      <li
                        key={donor.id}
                        className="px-5 py-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {donor.name}
                            {donor.isSample && (
                              <span className="ml-1.5 text-xs font-normal text-slate-400 dark:text-slate-500">
                                · Sample
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-1.5">
                            <span>{donor.city}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {formatPhoneDisplay(donor.phone)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {donor.donationCount}{' '}
                              {donor.donationCount === 1 ? 'donation' : 'donations'}
                            </span>
                          </div>
                          <div className="text-xs">
                            {elig.isAvailable ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                                <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span>Available now</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium tabular-nums">
                                <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span>
                                  Eligible {formatDisplayDate(elig.nextEligibleDate)} ({elig.daysRemaining}d)
                                </span>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <a
                            href={buildTelUrl(donor.phone)}
                            aria-label={`Call ${donor.name}`}
                            className="p-2 min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Phone className="w-4 h-4" aria-hidden="true" />
                          </a>
                          <a
                            href={buildWhatsAppUrl(donor.phone, waMsg)}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`WhatsApp ${donor.name}`}
                            className="p-2 min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                          >
                            <MessageCircle className="w-4 h-4" aria-hidden="true" />
                          </a>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Other Major Blood Group Systems Clinical Reference */}
      <section aria-label="Other major blood group systems">
        <details className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl group">
          <summary className="px-5 sm:px-6 py-4 flex items-center justify-between gap-4 cursor-pointer select-none list-none">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                Other major blood group systems beyond ABO & Rh ({OTHER_BLOOD_GROUP_SYSTEMS.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Kell, Duffy, Kidd, MNS, Lewis, P1PK, Lutheran, Diego, Colton, Dombrock, Gerbich,
                and more
              </p>
            </div>
            <ChevronDown
              aria-hidden="true"
              className="w-4 h-4 text-slate-500 transition-transform duration-150 group-open:rotate-180 shrink-0"
            />
          </summary>
          <div className="px-5 sm:px-6 pb-5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2.5 text-xs">
              {OTHER_BLOOD_GROUP_SYSTEMS.map((sys) => (
                <div
                  key={sys.name}
                  className="flex items-baseline justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800/70"
                >
                  <span className="font-medium text-slate-800 dark:text-slate-200">{sys.name}</span>
                  <span className="font-mono text-slate-500 dark:text-slate-400 text-right">
                    {sys.antigens}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </details>
      </section>
    </div>
  );
}
