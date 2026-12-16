import { BLOOD_GROUPS, BLOOD_GROUP_MAP } from '../data/bloodGroups';
import { INDIAN_CITY_SUGGESTIONS } from '../data/seedData';
import type { TabId } from '../types/blood';

export type VoiceCommandAction =
  | {
      type: 'search_blood';
      bloodGroup: string;
      city?: string;
      availableOnly?: boolean;
      summary: string;
    }
  | {
      type: 'set_city';
      city: string;
      summary: string;
    }
  | {
      type: 'set_available_only';
      value: boolean;
      summary: string;
    }
  | {
      type: 'clear_filters';
      summary: string;
    }
  | {
      type: 'navigate';
      tab: TabId;
      summary: string;
    }
  | {
      type: 'set_theme';
      theme: 'light' | 'dark';
      summary: string;
    }
  | {
      type: 'toggle_theme';
      summary: string;
    }
  | {
      type: 'open_assistant';
      panel?: 'chat' | 'voice';
      prompt?: string;
      summary: string;
    }
  | {
      type: 'close_assistant';
      summary: string;
    }
  | {
      type: 'open_eligibility';
      summary: string;
    }
  | {
      type: 'show_help';
      summary: string;
    }
  | {
      type: 'unknown';
      transcript: string;
      summary: string;
    };

export const EXAMPLE_VOICE_COMMANDS: string[] = [
  'Find O negative donors in Mumbai',
  'Search Bombay blood available now',
  'Open Hospitals',
  'Show Blood Groups',
  'Open 3D Lab',
  'Switch to dark mode',
  'Check donation eligibility',
];

interface RarePattern {
  id: string;
  patterns: RegExp[];
}

const RARE_GROUP_PATTERNS: RarePattern[] = [
  { id: 'Rh-null', patterns: [/\brh[\s-]*null\b/i, /\bgolden\s+blood\b/i] },
  { id: 'Bombay', patterns: [/\bbombay\b/i, /\bhh\s*blood\b/i, /\boh\s*phenotype\b/i, /\boh\s*blood\b/i] },
  { id: 'Cis-AB', patterns: [/\bcis[\s-]*a\s*b\b/i] },
  { id: 'Kell-null', patterns: [/\bkell[\s-]*null\b/i, /\bk0\b/i, /\bk\s*zero\b/i] },
  { id: 'McLeod', patterns: [/\bmcleod\b/i, /\bmc\s+leod\b/i] },
  { id: 'Jr(a-)', patterns: [/\bjunior[\s-]*(negative|minus)\b/i, /\bjr\s*\(?a[\s-]*\)?/i] },
  { id: 'Vel-negative', patterns: [/\bvel[\s-]*(negative|minus)\b/i] },
  { id: 'Lan-', patterns: [/\blan[\s-]*(negative|minus)\b/i, /\blangereis[\s-]*(negative|minus)?\b/i] },
  { id: 'Duffy-null', patterns: [/\bduffy[\s-]*null\b/i, /\bfy\s*\(?a[\s-]*b[\s-]*\)?/i] },
  { id: 'p-phenotype', patterns: [/\bp[\s-]*phenotype\b/i] },
  { id: 'In(Lu)', patterns: [/\blutheran[\s-]*null\b/i, /\bin\s*\(?\s*lu\s*\)?/i] },
  { id: 'Colton-null', patterns: [/\bcolton[\s-]*null\b/i] },
  { id: 'Gerbich-negative', patterns: [/\bgerbich[\s-]*(negative|minus)?\b/i] },
  { id: 'Er(a-)', patterns: [/\ber[\s-]*a[\s-]*(negative|minus)\b/i, /\ber\s*\(a[\s-]*\)/i] },
  { id: 'Diego-negative', patterns: [/\bdiego[\s-]*(negative|minus)?\b/i] },
  { id: 'Dombrock-null', patterns: [/\bdombrock[\s-]*null\b/i] },
  { id: 'Gwada-negative', patterns: [/\bgwada[\s-]*(negative|minus)?\b/i] },
];

const CITY_ALIASES: Record<string, string> = {
  bangalore: 'Bengaluru',
  bengaluru: 'Bengaluru',
  bombay: 'Mumbai', // only used in explicit city position like "in Bombay" when not "Bombay blood"
  calcutta: 'Kolkata',
  madras: 'Chennai',
  trivandrum: 'Thiruvananthapuram',
  cochin: 'Kochi',
  gurugram: 'Gurugram',
  gurgaon: 'Gurugram',
  'new delhi': 'New Delhi',
  delhi: 'Delhi',
};

/**
 * Extracts a blood group ID (8 main ABO+Rh or 17 rare types) from natural speech text.
 */
export function extractBloodGroupFromSpeech(rawText: string): string | null {
  const text = rawText.trim();
  if (!text) return null;

  // 1. Check rare groups first so "Cis-AB" or "Bombay" isn't shadowed by ABO regexes
  for (const rare of RARE_GROUP_PATTERNS) {
    if (rare.patterns.some((re) => re.test(text))) {
      return rare.id;
    }
  }

  // 2. Direct symbolic forms like "AB+", "AB-", "O−", "O+", "A-", "B+"
  const normalizedSymbols = text.replace(/[−–—]/g, '-');
  const symbolMatch = /\b(ab|a|b|o)\s*([+-])(?=\s|$|[.,!?])/i.exec(normalizedSymbols);
  if (symbolMatch) {
    const letter = symbolMatch[1].toUpperCase();
    const sign = symbolMatch[2];
    const id = `${letter}${sign}`;
    if (BLOOD_GROUP_MAP[id]) return id;
  }

  // 3. Spoken ABO + Rh words: "O negative", "zero positive", "A B minus", "B plus", "bee positive"
  const spokenMatch =
    /\b(a\s*b|ab|zero|oh|o|a|be|bee|b)\s+(positive|pos|plus|negative|neg|minus)\b/i.exec(text);
  if (spokenMatch) {
    const rawLetter = spokenMatch[1].toLowerCase().replace(/\s+/g, '');
    const rawSign = spokenMatch[2].toLowerCase();

    let letter: string | null = null;
    if (rawLetter === 'ab') letter = 'AB';
    else if (rawLetter === 'o' || rawLetter === 'oh' || rawLetter === 'zero') letter = 'O';
    else if (rawLetter === 'a') letter = 'A';
    else if (rawLetter === 'b' || rawLetter === 'be' || rawLetter === 'bee') letter = 'B';

    const sign =
      rawSign === 'positive' || rawSign === 'pos' || rawSign === 'plus' ? '+' : '-';

    if (letter) {
      const id = `${letter}${sign}`;
      if (BLOOD_GROUP_MAP[id]) return id;
    }
  }

  return null;
}

function normalizeCityName(rawCity: string, knownCities: string[]): string {
  const cleaned = rawCity
    .replace(/\b(available|now|only|donors?|blood|please|right now)\b/gi, '')
    .replace(/[.,!?]+$/g, '')
    .trim();
  if (!cleaned) return '';

  const lower = cleaned.toLowerCase();
  if (CITY_ALIASES[lower]) return CITY_ALIASES[lower];

  const allKnown = [...knownCities, ...INDIAN_CITY_SUGGESTIONS];
  const exact = allKnown.find((c) => c.toLowerCase() === lower);
  if (exact) return exact;

  // Title-case fallback
  return cleaned
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Extracts a city name from phrases like "in Mumbai", "near Pune", "city Chennai",
 * or by matching known Indian cities in the transcript.
 */
export function extractCityFromSpeech(
  rawText: string,
  knownCities: string[] = []
): string | undefined {
  const text = rawText.trim();
  if (!text) return undefined;

  // Avoid confusing "Bombay blood" with the city Mumbai
  const withoutBombayBlood = text.replace(/\bbombay\s*(blood|group|type|phenotype|hh|oh)?\b/gi, (m) =>
    /blood|group|type|phenotype|hh|oh/i.test(m) ? '' : m
  );

  // Explicit preposition: "in <city>", "from <city>", "near <city>", "city <city>", "filter by <city>"
  const prepMatch =
    /\b(?:in|from|near|at|city|location|filter(?:\s+by)?(?:\s+city)?)\s+([a-zA-Z][a-zA-Z\s]{1,28}?)(?=\s+(?:available|only|now|donors?|blood|please|right|and)\b|$|[.,!?])/i.exec(
      withoutBombayBlood
    );
  if (prepMatch) {
    const candidate = normalizeCityName(prepMatch[1], knownCities);
    if (
      candidate &&
      !/^(the|a|an|this|that|my|all|india|dark|light|mode|tab|page)$/i.test(candidate)
    ) {
      return candidate;
    }
  }

  // Fallback: match against known cities + Indian city list
  const allCities = Array.from(new Set([...knownCities, ...INDIAN_CITY_SUGGESTIONS])).sort(
    (a, b) => b.length - a.length
  );
  const lowerText = withoutBombayBlood.toLowerCase();
  for (const city of allCities) {
    const escaped = city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(lowerText)) {
      return city;
    }
  }

  // Check city aliases like "Bangalore"
  for (const [alias, canonical] of Object.entries(CITY_ALIASES)) {
    if (alias === 'bombay') continue; // Do not guess Mumbai for standalone "Bombay"
    if (new RegExp(`\\b${alias}\\b`, 'i').test(lowerText)) {
      return canonical;
    }
  }

  return undefined;
}

function getGroupDisplayName(groupId: string): string {
  return BLOOD_GROUP_MAP[groupId]?.shortLabel ?? groupId;
}

/**
 * Parses a natural-language voice transcript into a typed Blood Donor Finder action.
 */
export function parseVoiceCommand(
  rawTranscript: string,
  knownCities: string[] = []
): VoiceCommandAction {
  const transcript = rawTranscript.trim();
  if (!transcript) {
    return {
      type: 'unknown',
      transcript: '',
      summary: 'No speech detected. Try saying "Find O negative in Mumbai".',
    };
  }

  const lower = transcript.toLowerCase();

  // 1. Help command
  if (
    /^(help|voice\s+help|commands|voice\s+commands|what\s+can\s+i\s+say|show\s+commands)\b/i.test(
      lower
    )
  ) {
    return {
      type: 'show_help',
      summary: 'Showing available voice commands.',
    };
  }

  // 2. Theme commands
  if (/\b(dark\s+mode|dark\s+theme|enable\s+dark|switch\s+to\s+dark)\b/i.test(lower)) {
    return {
      type: 'set_theme',
      theme: 'dark',
      summary: 'Switched to dark mode.',
    };
  }
  if (/\b(light\s+mode|light\s+theme|enable\s+light|switch\s+to\s+light)\b/i.test(lower)) {
    return {
      type: 'set_theme',
      theme: 'light',
      summary: 'Switched to light mode.',
    };
  }
  if (/\b(toggle\s+theme|switch\s+theme|change\s+theme)\b/i.test(lower)) {
    return {
      type: 'toggle_theme',
      summary: 'Toggled color theme.',
    };
  }

  // 3. Assistant drawer commands
  if (/\b(close|hide|dismiss)\s+(the\s+)?(ai|assistant|chat|voice\s+assistant)\b/i.test(lower)) {
    return {
      type: 'close_assistant',
      summary: 'Closed AI assistant.',
    };
  }
  if (
    /\b(open|start|launch)\s+(the\s+)?(live\s+voice|voice\s+chat|voice\s+assistant)\b/i.test(lower)
  ) {
    return {
      type: 'open_assistant',
      panel: 'voice',
      summary: 'Opened Live Voice assistant.',
    };
  }
  if (/\b(open|start|show)\s+(the\s+)?(ai|assistant|chat|chatbot)\b/i.test(lower)) {
    return {
      type: 'open_assistant',
      panel: 'chat',
      summary: 'Opened Clinical & Donor AI Assistant.',
    };
  }
  const askMatch = /^(?:ask\s+(?:ai|assistant)\s+)(.+)$/i.exec(transcript);
  if (askMatch && askMatch[1].trim()) {
    return {
      type: 'open_assistant',
      panel: 'chat',
      prompt: askMatch[1].trim(),
      summary: `Asking AI Assistant: "${askMatch[1].trim()}"`,
    };
  }

  // 4. Clear / reset filters
  if (
    /\b(clear|reset|remove)\s+(all\s+)?(filters?|city|search)\b/i.test(lower) ||
    /\bshow\s+all\s+cities\b/i.test(lower)
  ) {
    return {
      type: 'clear_filters',
      summary: 'Cleared city and availability filters.',
    };
  }

  // 5. Blood group search (works even if combined with city and "available now")
  const bloodGroup = extractBloodGroupFromSpeech(transcript);
  const availableOnlyRequested =
    /\b(available\s*(now|only)?|only\s+available|eligible\s+now|ready\s+now)\b/i.test(lower);
  const showAllAvailabilityRequested =
    /\b(show\s+all\s+donors|include\s+unavailable|all\s+donors|any\s+availability)\b/i.test(lower);

  if (bloodGroup) {
    const city = extractCityFromSpeech(transcript, knownCities);
    const availableOnly = availableOnlyRequested
      ? true
      : showAllAvailabilityRequested
        ? false
        : undefined;
    const parts = [getGroupDisplayName(bloodGroup)];
    if (city) parts.push(`in ${city}`);
    if (availableOnly === true) parts.push('available now');
    return {
      type: 'search_blood',
      bloodGroup,
      city,
      availableOnly,
      summary: `Showing compatible donors for ${parts.join(' · ')}.`,
    };
  }

  // 6. Eligibility calculator / reminder
  if (
    /\b(eligib(ility|le)|next\s+donation|donation\s+date|reminder|reminders|90[\s-]*day)\b/i.test(
      lower
    ) &&
    !/\b(available\s+only)\b/i.test(lower)
  ) {
    return {
      type: 'open_eligibility',
      summary: 'Opened Next Eligible Donation Calculator.',
    };
  }

  // 7. Navigation across tabs
  if (/\b(3d|three\s*d|lab|blood\s+lab|cell\s+lab|3d\s+lab)\b/i.test(lower)) {
    return {
      type: 'navigate',
      tab: 'lab3d',
      summary: 'Opened 3D Blood Lab.',
    };
  }
  if (/\b(hospitals?|blood\s+banks?|shortage\s+requests?|requests?|alerts?)\b/i.test(lower)) {
    return {
      type: 'navigate',
      tab: 'hospitals',
      summary: 'Opened Hospitals & Requests.',
    };
  }
  if (
    /\b(blood\s+groups?|distribution|india\s+chart|statistics|stats|inventory|rare\s+groups?|rare\s+blood)\b/i.test(
      lower
    )
  ) {
    return {
      type: 'navigate',
      tab: 'groups',
      summary: 'Opened Blood Groups & India Distribution.',
    };
  }
  if (
    /\b(become\s+a?\s*donor|register(\s+as\s+a?)?\s*donor|add\s+donor|manage\s+donors|donors?\s+tab|open\s+donors?)\b/i.test(
      lower
    )
  ) {
    return {
      type: 'navigate',
      tab: 'donor',
      summary: 'Opened Donor Registration & Registry.',
    };
  }
  if (/\b(find\s+blood|search\s+blood|find\s+donors?|go\s+home|home\s+page)\b/i.test(lower)) {
    const city = extractCityFromSpeech(transcript, knownCities);
    if (city) {
      return {
        type: 'set_city',
        city,
        summary: `Filtered Find Blood donors to ${city}.`,
      };
    }
    return {
      type: 'navigate',
      tab: 'find',
      summary: 'Opened Find Blood.',
    };
  }

  // 8. Standalone availability filter
  if (availableOnlyRequested) {
    return {
      type: 'set_available_only',
      value: true,
      summary: 'Showing only donors available to donate now.',
    };
  }
  if (showAllAvailabilityRequested) {
    return {
      type: 'set_available_only',
      value: false,
      summary: 'Showing all compatible donors regardless of cooldown.',
    };
  }

  // 9. Standalone city filter ("filter by Mumbai", "city Pune", "Delhi")
  const cityOnly = extractCityFromSpeech(transcript, knownCities);
  if (cityOnly) {
    return {
      type: 'set_city',
      city: cityOnly,
      summary: `Filtered donors to ${cityOnly}.`,
    };
  }

  // 10. Check if user named any blood group label directly
  const exactLabelMatch = BLOOD_GROUPS.find(
    (g) => g.label.toLowerCase() === lower || g.shortLabel.toLowerCase() === lower
  );
  if (exactLabelMatch) {
    return {
      type: 'search_blood',
      bloodGroup: exactLabelMatch.id,
      summary: `Showing compatible donors for ${exactLabelMatch.shortLabel}.`,
    };
  }

  return {
    type: 'unknown',
    transcript,
    summary: `Didn't recognize "${transcript}" as a quick command.`,
  };
}
