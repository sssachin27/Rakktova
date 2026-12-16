export interface IndiaBloodTypeStat {
  id: 'O+' | 'B+' | 'A+' | 'AB+' | 'O-' | 'B-' | 'A-' | 'AB-';
  abo: 'O' | 'B' | 'A' | 'AB';
  rh: 'positive' | 'negative';
  indiaPercent: number;
  clinicalNote: string;
}

export interface IndiaRegionalAboRow {
  region: string;
  O: number;
  B: number;
  A: number;
  AB: number;
  highlight: string;
}

/**
 * Reference population baseline for India (~1.44 billion, UN / India 2024–2026 projection)
 * used to translate peer-reviewed national percentages into estimated headcounts.
 */
export const INDIA_POPULATION_MILLIONS = 1440;

/**
 * Peer-reviewed national ABO + Rh(D) phenotype distribution in India.
 * Source: Patidar GK, Dhiman Y (2021), "Distribution of ABO and Rh (D) Blood groups in India:
 * A systematic review", ISBT Science Series (pooled analysis of >1.4 million Indian donors).
 * Exact totals: O = 34.56%, B = 34.10%, A = 23.16%, AB = 8.18%; Rh+ = 94.13%, Rh- = 5.87%.
 */
export const INDIA_BLOOD_DISTRIBUTION: readonly IndiaBloodTypeStat[] = [
  {
    id: 'O+',
    abo: 'O',
    rh: 'positive',
    indiaPercent: 32.53,
    clinicalNote: 'Most common blood type in India; strongly dominant in South and West India.',
  },
  {
    id: 'B+',
    abo: 'B',
    rh: 'positive',
    indiaPercent: 32.10,
    clinicalNote: 'Nearly tied with O+ nationally and the #1 blood type across North India.',
  },
  {
    id: 'A+',
    abo: 'A',
    rh: 'positive',
    indiaPercent: 21.80,
    clinicalNote: 'Third most prevalent type; steady across urban and regional blood banks.',
  },
  {
    id: 'AB+',
    abo: 'AB',
    rh: 'positive',
    indiaPercent: 7.70,
    clinicalNote: 'Universal ABO/Rh red-cell recipient; higher prevalence in India than Western Europe.',
  },
  {
    id: 'O-',
    abo: 'O',
    rh: 'negative',
    indiaPercent: 2.03,
    clinicalNote: 'Universal emergency red-cell donor; scarce in India due to 94.13% Rh+ prevalence.',
  },
  {
    id: 'B-',
    abo: 'B',
    rh: 'negative',
    indiaPercent: 2.00,
    clinicalNote: 'Rare Rh-negative type; essential for B- and AB- transfusions in India.',
  },
  {
    id: 'A-',
    abo: 'A',
    rh: 'negative',
    indiaPercent: 1.36,
    clinicalNote: 'Low national prevalence; patients rely on A- or O- volunteer registries.',
  },
  {
    id: 'AB-',
    abo: 'AB',
    rh: 'negative',
    indiaPercent: 0.48,
    clinicalNote: 'Rarest of the 8 main ABO/Rh blood groups in India (<0.5% of population).',
  },
] as const;

/**
 * Regional Indian ABO trends synthesized from multicentric Indian donor studies
 * (Agrawal et al. 2014, Asian J Transfus Sci; Patidar & Dhiman 2021, ISBT Science Series).
 */
export const INDIA_REGIONAL_ABO: readonly IndiaRegionalAboRow[] = [
  {
    region: 'All India (National)',
    O: 34.56,
    B: 34.10,
    A: 23.16,
    AB: 8.18,
    highlight: 'O and B together account for 68.7% of India',
  },
  {
    region: 'North India',
    O: 31.8,
    B: 37.9,
    A: 21.7,
    AB: 8.6,
    highlight: 'B group leads across Delhi, Punjab, UP & Haryana',
  },
  {
    region: 'South India',
    O: 39.4,
    B: 30.8,
    A: 22.6,
    AB: 7.2,
    highlight: 'O group dominates across Tamil Nadu, Kerala & Karnataka',
  },
  {
    region: 'West India',
    O: 35.1,
    B: 33.4,
    A: 23.9,
    AB: 7.6,
    highlight: 'Balanced O & B; highest known Bombay (Oh) incidence',
  },
  {
    region: 'East & Northeast',
    O: 34.2,
    B: 33.8,
    A: 24.4,
    AB: 7.6,
    highlight: 'Slightly higher A prevalence in Eastern & NE states',
  },
] as const;

export const INDIA_DATA_CITATION =
  'Patidar & Dhiman (2021), ISBT Science Series (systematic review of >1.4M Indian donors); Agrawal et al. (2014), Asian J Transfus Sci.';
