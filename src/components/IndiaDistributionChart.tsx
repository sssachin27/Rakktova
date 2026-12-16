import { useMemo, useState } from 'react';
import { ArrowRight, BarChart3, Globe2, Users } from 'lucide-react';
import { BLOOD_GROUP_MAP } from '../data/bloodGroups';
import {
  INDIA_DATA_CITATION,
  INDIA_POPULATION_MILLIONS,
  INDIA_REGIONAL_ABO,
} from '../data/indiaDistribution';
import type { Donor } from '../types/blood';
import {
  computeIndiaVsRegistryComparison,
  formatMillions,
} from '../utils/distributionLogic';

interface IndiaDistributionChartProps {
  donors: Donor[];
  selectedGroup?: string;
  onSelectGroup?: (groupId: string) => void;
  ctaLabel?: string;
}

type ChartViewMode = 'india' | 'compare' | 'regional';

const ABO_COLORS: Record<'O' | 'B' | 'A' | 'AB', { strokeClass: string; bg: string; text: string }> = {
  O: {
    strokeClass: 'stroke-red-600 dark:stroke-red-500',
    bg: 'bg-red-600 dark:bg-red-500',
    text: 'text-red-700 dark:text-red-400',
  },
  B: {
    strokeClass: 'stroke-rose-500 dark:stroke-rose-400',
    bg: 'bg-rose-500 dark:bg-rose-400',
    text: 'text-rose-700 dark:text-rose-400',
  },
  A: {
    strokeClass: 'stroke-slate-800 dark:stroke-slate-300',
    bg: 'bg-slate-800 dark:bg-slate-300',
    text: 'text-slate-800 dark:text-slate-200',
  },
  AB: {
    strokeClass: 'stroke-amber-600 dark:stroke-amber-500',
    bg: 'bg-amber-600 dark:bg-amber-500',
    text: 'text-amber-700 dark:text-amber-400',
  },
};

export function IndiaDistributionChart({
  donors,
  selectedGroup,
  onSelectGroup,
  ctaLabel = 'Find donors',
}: IndiaDistributionChartProps) {
  const [viewMode, setViewMode] = useState<ChartViewMode>('india');
  const [focusedGroupId, setFocusedGroupId] = useState<string>('O+');

  const summary = useMemo(() => computeIndiaVsRegistryComparison(donors), [donors]);

  // Keep inspector synced with parent selectedGroup if it's one of the 8 main groups, else user-focused bar
  const activeId = useMemo(() => {
    const validIds = new Set<string>(summary.rows.map((r) => r.stat.id));
    if (validIds.has(focusedGroupId)) return focusedGroupId;
    if (selectedGroup && validIds.has(selectedGroup)) return selectedGroup;
    return 'O+';
  }, [focusedGroupId, selectedGroup, summary.rows]);

  const activeRow = useMemo(
    () => summary.rows.find((r) => r.stat.id === activeId) ?? summary.rows[0],
    [summary.rows, activeId]
  );

  const activeGroupInfo = BLOOD_GROUP_MAP[activeRow.stat.id];

  // Precision SVG Donut geometry for India ABO split (radius 54, circumference 339.29)
  const donutRadius = 54;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutSegments = useMemo(() => {
    let cumulativePct = 0;
    return summary.aboSlices.map((slice) => {
      const length = (slice.percent / 100) * donutCircumference;
      const offset = -(cumulativePct / 100) * donutCircumference;
      cumulativePct += slice.percent;
      return {
        ...slice,
        dashArray: `${Math.max(0, length - 2.2)} ${donutCircumference}`,
        dashOffset: offset,
      };
    });
  }, [summary.aboSlices, donutCircumference]);

  const yAxisMax = viewMode === 'compare' ? summary.maxBarPercent : 35;
  const gridTicks = useMemo(() => {
    if (yAxisMax <= 35) return [0, 10, 20, 30, 35];
    const step = Math.ceil(yAxisMax / 4 / 5) * 5;
    return [0, step, step * 2, step * 3, step * 4];
  }, [yAxisMax]);

  const effectiveAxisMax = gridTicks[gridTicks.length - 1];

  function handleBarClick(groupId: string) {
    setFocusedGroupId(groupId);
    onSelectGroup?.(groupId);
  }

  return (
    <section
      aria-label="Indian population blood group distribution graph"
      data-testid="india-distribution-section"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
    >
      {/* Header & View Mode Controls */}
      <div className="px-5 sm:px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Indian Population Blood Group Distribution
            </h2>
            <span className="font-mono text-xs tabular-nums text-red-700 dark:text-red-400">
              n &gt; 1.4M Indian donors
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Real national ABO &amp; Rh(D) prevalence across India (~{(INDIA_POPULATION_MILLIONS / 1000).toFixed(2)}B
            population) compared with your live donor registry.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Distribution chart view"
          className="w-full sm:w-auto grid grid-cols-3 sm:inline-flex items-center p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl self-start lg:self-auto"
        >
          {(
            [
              { id: 'india', label: 'India Share (%)', shortLabel: 'India %', icon: BarChart3 },
              { id: 'compare', label: 'India vs Registry', shortLabel: 'vs Registry', icon: Users },
              { id: 'regional', label: 'Regional India', shortLabel: 'Regional', icon: Globe2 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setViewMode(tab.id)}
                className={`inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0 hidden sm:inline" aria-hidden="true" />
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split Body: Chart (Left 8 cols) + ABO/Rh & Inspector (Right 4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        {/* Left Chart Stage */}
        <div className="lg:col-span-8 p-5 sm:p-6 flex flex-col justify-between gap-5">
          {viewMode !== 'regional' ? (
            <>
              {/* Legend Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium">
                    <span className="w-2.5 h-2.5 rounded-xs bg-red-600" aria-hidden="true" />
                    <span>India Rh+ (94.13%)</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-600 dark:bg-amber-500" aria-hidden="true" />
                    <span>India Rh− (5.87%)</span>
                  </span>
                  {viewMode === 'compare' && (
                    <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium">
                      <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 dark:bg-emerald-500" aria-hidden="true" />
                      <span>Your Registry ({summary.totalMainRegistryDonors} main donors)</span>
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                  Click any bar to inspect or search donors
                </span>
              </div>

              {/* Vertical Bar Chart Canvas */}
              <div
                data-testid="india-bar-chart"
                className="relative pt-6 pb-2"
              >
                <div className="relative h-64 sm:h-72 flex items-end">
                  {/* Horizontal Gridlines & Y-Axis Ticks */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 flex flex-col justify-between pointer-events-none"
                  >
                    {[...gridTicks].reverse().map((tick) => (
                      <div key={tick} className="flex items-center gap-2.5 w-full">
                        <span className="w-8 text-right font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                          {tick}%
                        </span>
                        <div className="flex-1 border-t border-dashed border-slate-200 dark:border-slate-800" />
                      </div>
                    ))}
                  </div>

                  {/* 8 Blood Group Bar Columns */}
                  <div className="relative z-10 flex-1 pl-10 pr-1 h-full grid grid-cols-8 gap-1.5 sm:gap-3 items-end">
                    {summary.rows.map((row) => {
                      const isSelected = row.stat.id === activeRow.stat.id;
                      const isRhNeg = row.stat.rh === 'negative';
                      const indiaHeightPct = Math.max(
                        2.5,
                        (row.stat.indiaPercent / effectiveAxisMax) * 100
                      );
                      const registryHeightPct =
                        row.registryPercent > 0
                          ? Math.max(2.5, (row.registryPercent / effectiveAxisMax) * 100)
                          : 0;
                      const tallestPct =
                        viewMode === 'compare'
                          ? Math.max(indiaHeightPct, registryHeightPct)
                          : indiaHeightPct;

                      return (
                        <button
                          key={row.stat.id}
                          type="button"
                          onMouseEnter={() => setFocusedGroupId(row.stat.id)}
                          onFocus={() => setFocusedGroupId(row.stat.id)}
                          onClick={() => handleBarClick(row.stat.id)}
                          aria-label={`${row.stat.id}: ${row.stat.indiaPercent}% of India (~${formatMillions(row.estimatedIndiansMillions)}), ${row.registryDonorCount} registered donors`}
                          aria-pressed={isSelected}
                          className={`group relative h-full flex flex-col justify-end items-center rounded-lg px-0.5 sm:px-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                            isSelected
                              ? 'bg-red-50/70 dark:bg-red-950/25'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          {/* Value label positioned directly above the bar top */}
                          <span
                            style={{ bottom: `calc(${Math.min(92, tallestPct)}% + 6px)` }}
                            className={`absolute left-1/2 -translate-x-1/2 font-mono text-[10px] sm:text-xs font-semibold tabular-nums whitespace-nowrap transition-all duration-300 ${
                              isSelected
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {row.stat.indiaPercent.toFixed(row.stat.indiaPercent < 1 ? 2 : 1)}%
                          </span>

                          {/* Bar Track Area */}
                          <div className="w-full h-full flex items-end justify-center gap-0.5 sm:gap-1">
                            {/* India Population Bar */}
                            <div
                              style={{ height: `${indiaHeightPct}%` }}
                              className={`rounded-t-md transition-all duration-300 ${
                                viewMode === 'compare' ? 'w-1/2 max-w-5' : 'w-full max-w-10'
                              } ${
                                isRhNeg
                                  ? isSelected
                                    ? 'bg-gradient-to-t from-amber-700 to-amber-500 ring-2 ring-amber-400/50'
                                    : 'bg-gradient-to-t from-amber-700/90 to-amber-500/90 group-hover:from-amber-600 group-hover:to-amber-400'
                                  : isSelected
                                    ? 'bg-gradient-to-t from-red-700 via-red-600 to-rose-500 ring-2 ring-red-400/50'
                                    : 'bg-gradient-to-t from-red-700/90 via-red-600/90 to-rose-500/85 group-hover:from-red-600 group-hover:to-rose-400'
                              }`}
                            />

                            {/* Optional Registry Comparison Bar */}
                            {viewMode === 'compare' && (
                              <div
                                style={{ height: `${Math.max(1.5, registryHeightPct)}%` }}
                                className={`w-1/2 max-w-5 rounded-t-md transition-all duration-300 ${
                                  row.registryPercent > 0
                                    ? 'bg-gradient-to-t from-emerald-700 to-emerald-500'
                                    : 'bg-slate-200 dark:bg-slate-800'
                                }`}
                              />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* X-Axis Blood Group Labels + Estimated Millions */}
                <div className="pl-10 pr-1 mt-2.5 grid grid-cols-8 gap-1.5 sm:gap-3 text-center">
                  {summary.rows.map((row) => {
                    const isSelected = row.stat.id === activeRow.stat.id;
                    return (
                      <div key={row.stat.id} className="space-y-0.5">
                        <div
                          className={`font-mono text-xs sm:text-sm font-bold ${
                            isSelected
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {row.stat.id}
                        </div>
                        <div className="hidden sm:block font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                          {viewMode === 'compare'
                            ? `${row.registryPercent.toFixed(0)}% reg`
                            : `~${formatMillions(row.estimatedIndiansMillions)}`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            /* Regional India ABO Breakdown View */
            <div data-testid="india-regional-chart" className="space-y-4 py-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-medium text-slate-700 dark:text-slate-300">
                  {(['O', 'B', 'A', 'AB'] as const).map((abo) => (
                    <span key={abo} className="inline-flex items-center gap-1.5">
                      <span className={`w-2.5 h-2.5 rounded-xs ${ABO_COLORS[abo].bg}`} aria-hidden="true" />
                      <span>Group {abo}</span>
                    </span>
                  ))}
                </div>
                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                  Regional ABO share (%) across India
                </span>
              </div>

              <div className="space-y-4">
                {INDIA_REGIONAL_ABO.map((region) => (
                  <div key={region.region} className="space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {region.region}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {region.highlight}
                      </span>
                    </div>
                    <div className="h-7 w-full rounded-lg overflow-hidden flex bg-slate-100 dark:bg-slate-800 font-mono text-[11px] font-semibold tabular-nums text-white">
                      <div
                        style={{ width: `${region.O}%` }}
                        title={`O: ${region.O}%`}
                        className="bg-red-600 flex items-center justify-center overflow-hidden"
                      >
                        <span className="truncate px-1">O {region.O.toFixed(1)}%</span>
                      </div>
                      <div
                        style={{ width: `${region.B}%` }}
                        title={`B: ${region.B}%`}
                        className="bg-rose-500 flex items-center justify-center overflow-hidden"
                      >
                        <span className="truncate px-1">B {region.B.toFixed(1)}%</span>
                      </div>
                      <div
                        style={{ width: `${region.A}%` }}
                        title={`A: ${region.A}%`}
                        className="bg-slate-800 dark:bg-slate-600 flex items-center justify-center overflow-hidden"
                      >
                        <span className="truncate px-1">A {region.A.toFixed(1)}%</span>
                      </div>
                      <div
                        style={{ width: `${region.AB}%` }}
                        title={`AB: ${region.AB}%`}
                        className="bg-amber-600 flex items-center justify-center overflow-hidden"
                      >
                        <span className="truncate px-0.5">{region.AB.toFixed(0)}%</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Key Indian Insights Strip */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="space-y-0.5">
              <div className="text-slate-500 dark:text-slate-400">O+ &amp; B+ Combined</div>
              <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                64.63% of India (~931M)
              </div>
            </div>
            <div className="space-y-0.5">
              <div className="text-slate-500 dark:text-slate-400">All Rh-Negative Combined</div>
              <div className="font-mono font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                5.87% (~84.5M Indians)
              </div>
            </div>
            <div className="space-y-0.5">
              <div className="text-slate-500 dark:text-slate-400">Bombay (hh / Oh) in India</div>
              <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                ~1 in 10,000 (~144K)
              </div>
            </div>
          </div>
        </div>

        {/* Right Companion Panel: ABO Donut + Rh Split + Live Selected Group Inspector */}
        <div className="lg:col-span-4 p-5 sm:p-6 bg-slate-50/60 dark:bg-slate-950/40 flex flex-col justify-between gap-5">
          {/* ABO Donut + Legend */}
          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                India ABO &amp; Rh Split
              </h3>
              <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                National avg
              </span>
            </div>

            <div className="flex items-center gap-4">
              {/* Precision SVG Donut */}
              <div className="relative w-32 h-32 shrink-0">
                <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90" aria-hidden="true">
                  <circle
                    cx="70"
                    cy="70"
                    r={donutRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="16"
                    className="text-slate-200 dark:text-slate-800"
                  />
                  {donutSegments.map((seg) => (
                    <circle
                      key={seg.abo}
                      cx="70"
                      cy="70"
                      r={donutRadius}
                      fill="none"
                      strokeWidth={activeRow.stat.abo === seg.abo ? '18' : '15'}
                      strokeDasharray={seg.dashArray}
                      strokeDashoffset={seg.dashOffset}
                      className={`transition-all duration-300 ${ABO_COLORS[seg.abo].strokeClass}`}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className="font-mono text-base font-bold text-slate-900 dark:text-slate-50">
                    {activeRow.stat.id}
                  </span>
                  <span className="font-mono text-xs font-semibold tabular-nums text-red-700 dark:text-red-400">
                    {activeRow.stat.indiaPercent.toFixed(2)}%
                  </span>
                </div>
              </div>

              {/* Compact ABO Legend */}
              <div className="flex-1 space-y-2">
                {summary.aboSlices.map((slice) => {
                  const active = activeRow.stat.abo === slice.abo;
                  return (
                    <div
                      key={slice.abo}
                      className={`flex items-center justify-between text-xs ${
                        active ? 'font-semibold' : 'font-normal'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300">
                        <span
                          className={`w-2.5 h-2.5 rounded-xs shrink-0 ${ABO_COLORS[slice.abo].bg}`}
                          aria-hidden="true"
                        />
                        <span>Group {slice.abo}</span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {slice.percent.toFixed(2)}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Rh+ vs Rh- Proportional Strip */}
            <div className="pt-2 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                <span className="text-red-700 dark:text-red-400 font-semibold">
                  Rh+ {summary.rhPositivePercent.toFixed(2)}%
                </span>
                <span className="text-amber-700 dark:text-amber-400 font-semibold">
                  Rh− {summary.rhNegativePercent.toFixed(2)}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800">
                <div
                  style={{ width: `${summary.rhPositivePercent}%` }}
                  className="bg-red-600 h-full"
                />
                <div
                  style={{ width: `${summary.rhNegativePercent}%` }}
                  className="bg-amber-500 h-full"
                />
              </div>
            </div>
          </div>

          {/* Focused Blood Group Clinical Card */}
          <div
            data-testid="india-distribution-inspector"
            className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
          >
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-lg font-bold text-slate-900 dark:text-slate-50">
                  {activeRow.stat.id}
                </span>
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  ~{formatMillions(activeRow.estimatedIndiansMillions)} Indians
                </span>
              </div>
              <span className="font-mono text-xs tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
                {activeRow.registryAvailableCount} avail now
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {activeRow.stat.clinicalNote}
            </p>

            {activeGroupInfo && (
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Safe donors:{' '}
                <span className="font-mono text-slate-800 dark:text-slate-200">
                  {activeGroupInfo.compatibleDonors.join(', ')}
                </span>
              </div>
            )}

            {onSelectGroup && (
              <button
                type="button"
                onClick={() => onSelectGroup(activeRow.stat.id)}
                className="w-full mt-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-10 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
              >
                <span>
                  {ctaLabel} for {activeRow.stat.id}
                </span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Real-Data Source Citation Footer */}
      <div className="px-5 sm:px-6 py-3 bg-slate-50 dark:bg-slate-950/70 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
        <span>Data source: {INDIA_DATA_CITATION}</span>
        <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
          Baseline: 1.44B India pop.
        </span>
      </div>
    </section>
  );
}
