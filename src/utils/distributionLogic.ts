import {
  INDIA_BLOOD_DISTRIBUTION,
  INDIA_POPULATION_MILLIONS,
  type IndiaBloodTypeStat,
} from '../data/indiaDistribution';
import type { Donor } from '../types/blood';
import { getDonorEligibility } from './bloodLogic';

export interface BloodDistributionComparisonRow {
  stat: IndiaBloodTypeStat;
  estimatedIndiansMillions: number;
  registryDonorCount: number;
  registryAvailableCount: number;
  registryPercent: number;
  /** Positive means registry is over-represented relative to India's population; negative means under-represented. */
  gapPercent: number;
}

export interface AboBreakdownSlice {
  abo: 'O' | 'B' | 'A' | 'AB';
  percent: number;
  estimatedMillions: number;
}

export interface IndiaDistributionSummary {
  rows: BloodDistributionComparisonRow[];
  aboSlices: AboBreakdownSlice[];
  rhPositivePercent: number;
  rhNegativePercent: number;
  totalMainRegistryDonors: number;
  maxBarPercent: number;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatMillions(millions: number): string {
  if (millions >= 100) return `${millions.toFixed(0)}M`;
  return `${millions.toFixed(1)}M`;
}

export function computeIndiaVsRegistryComparison(
  donors: Donor[],
  populationMillions = INDIA_POPULATION_MILLIONS,
  referenceDate: Date = new Date()
): IndiaDistributionSummary {
  const mainIds = new Set<string>(INDIA_BLOOD_DISTRIBUTION.map((s) => s.id));
  const countsByGroup = new Map<string, { total: number; available: number }>();

  let totalMainRegistryDonors = 0;
  for (const donor of donors) {
    if (!mainIds.has(donor.bloodGroup)) continue;
    totalMainRegistryDonors += 1;
    const entry = countsByGroup.get(donor.bloodGroup) ?? { total: 0, available: 0 };
    entry.total += 1;
    if (getDonorEligibility(donor.lastDonationDate, referenceDate).isAvailable) {
      entry.available += 1;
    }
    countsByGroup.set(donor.bloodGroup, entry);
  }

  let maxBarPercent = 0;
  const rows: BloodDistributionComparisonRow[] = INDIA_BLOOD_DISTRIBUTION.map((stat) => {
    const entry = countsByGroup.get(stat.id) ?? { total: 0, available: 0 };
    const registryPercent =
      totalMainRegistryDonors > 0 ? round2((entry.total / totalMainRegistryDonors) * 100) : 0;
    const estimatedIndiansMillions = round2((stat.indiaPercent / 100) * populationMillions);
    const gapPercent = round2(registryPercent - stat.indiaPercent);
    maxBarPercent = Math.max(maxBarPercent, stat.indiaPercent, registryPercent);
    return {
      stat,
      estimatedIndiansMillions,
      registryDonorCount: entry.total,
      registryAvailableCount: entry.available,
      registryPercent,
      gapPercent,
    };
  });

  const aboOrder: Array<'O' | 'B' | 'A' | 'AB'> = ['O', 'B', 'A', 'AB'];
  const aboSlices: AboBreakdownSlice[] = aboOrder.map((abo) => {
    const percent = round2(
      INDIA_BLOOD_DISTRIBUTION.filter((s) => s.abo === abo).reduce(
        (sum, s) => sum + s.indiaPercent,
        0
      )
    );
    return {
      abo,
      percent,
      estimatedMillions: round2((percent / 100) * populationMillions),
    };
  });

  const rhPositivePercent = round2(
    INDIA_BLOOD_DISTRIBUTION.filter((s) => s.rh === 'positive').reduce(
      (sum, s) => sum + s.indiaPercent,
      0
    )
  );
  const rhNegativePercent = round2(
    INDIA_BLOOD_DISTRIBUTION.filter((s) => s.rh === 'negative').reduce(
      (sum, s) => sum + s.indiaPercent,
      0
    )
  );

  return {
    rows,
    aboSlices,
    rhPositivePercent,
    rhNegativePercent,
    totalMainRegistryDonors,
    maxBarPercent: Math.max(35, Math.ceil(maxBarPercent / 5) * 5),
  };
}
