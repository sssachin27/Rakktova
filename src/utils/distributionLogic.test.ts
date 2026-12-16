import test from 'node:test';
import assert from 'node:assert/strict';
import { INDIA_BLOOD_DISTRIBUTION } from '../data/indiaDistribution';
import { createSampleDonors } from '../data/seedData';
import { computeIndiaVsRegistryComparison, formatMillions } from './distributionLogic';

test('Patidar & Dhiman (2021) India blood distribution sums to exactly 100%', () => {
  const total = INDIA_BLOOD_DISTRIBUTION.reduce((sum, item) => sum + item.indiaPercent, 0);
  assert.ok(Math.abs(total - 100) < 0.001, `Expected 100%, got ${total}`);
});

test('India ABO and Rh totals match published national review figures', () => {
  const summary = computeIndiaVsRegistryComparison([]);
  const byAbo = Object.fromEntries(summary.aboSlices.map((s) => [s.abo, s.percent]));

  assert.equal(byAbo.O, 34.56);
  assert.equal(byAbo.B, 34.1);
  assert.equal(byAbo.A, 23.16);
  assert.equal(byAbo.AB, 8.18);
  assert.equal(summary.rhPositivePercent, 94.13);
  assert.equal(summary.rhNegativePercent, 5.87);
});

test('computeIndiaVsRegistryComparison excludes rare non-ABO donors from main 8 shares and computes gaps', () => {
  const sampleDonors = createSampleDonors(); // 6 main + 2 rare donors
  const summary = computeIndiaVsRegistryComparison(sampleDonors, 1440);

  assert.equal(summary.totalMainRegistryDonors, 6);
  const oPlus = summary.rows.find((r) => r.stat.id === 'O+');
  assert.ok(oPlus);
  assert.equal(oPlus.registryDonorCount, 1);
  assert.equal(oPlus.estimatedIndiansMillions, 468.43);
  assert.equal(formatMillions(oPlus.estimatedIndiansMillions), '468M');
  assert.equal(formatMillions(6.91), '6.9M');
});
