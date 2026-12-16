export type GeminiVoiceId =
  | 'Kore'
  | 'Zephyr'
  | 'Aoede'
  | 'Leda'
  | 'Puck'
  | 'Charon'
  | 'Fenrir'
  | 'Orus';

export interface AssistantVoiceOption {
  id: GeminiVoiceId;
  name: string;
  gender: 'Female' | 'Male';
  tone: string;
  useCase: string;
}

export const GEMINI_ASSISTANT_VOICES: AssistantVoiceOption[] = [
  {
    id: 'Kore',
    name: 'Kore',
    gender: 'Female',
    tone: 'Calm & clear',
    useCase: 'Clinical guidance',
  },
  {
    id: 'Zephyr',
    name: 'Zephyr',
    gender: 'Female',
    tone: 'Warm & reassuring',
    useCase: 'Patient support',
  },
  {
    id: 'Aoede',
    name: 'Aoede',
    gender: 'Female',
    tone: 'Friendly & natural',
    useCase: 'Donor assistance',
  },
  {
    id: 'Leda',
    name: 'Leda',
    gender: 'Female',
    tone: 'Soft & composed',
    useCase: 'Steady counseling',
  },
  {
    id: 'Puck',
    name: 'Puck',
    gender: 'Male',
    tone: 'Upbeat & responsive',
    useCase: 'Quick lookups',
  },
  {
    id: 'Charon',
    name: 'Charon',
    gender: 'Male',
    tone: 'Deep & informative',
    useCase: 'Detailed triage',
  },
  {
    id: 'Fenrir',
    name: 'Fenrir',
    gender: 'Male',
    tone: 'Direct & decisive',
    useCase: 'Emergency dispatch',
  },
  {
    id: 'Orus',
    name: 'Orus',
    gender: 'Male',
    tone: 'Crisp & formal',
    useCase: 'Hospital desk',
  },
];

export const DEFAULT_GEMINI_VOICE: GeminiVoiceId = 'Kore';

const VOICE_STORAGE_KEY = 'bdf_assistant_voice_v1';
const SPEECH_VOICE_STORAGE_KEY = 'bdf_speech_voice_uri_v1';

export function isValidGeminiVoice(value: string | null | undefined): value is GeminiVoiceId {
  return GEMINI_ASSISTANT_VOICES.some((v) => v.id === value);
}

export function loadSelectedGeminiVoice(): GeminiVoiceId {
  try {
    const saved = window.localStorage.getItem(VOICE_STORAGE_KEY);
    if (isValidGeminiVoice(saved)) return saved;
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_GEMINI_VOICE;
}

export function saveSelectedGeminiVoice(voice: GeminiVoiceId): void {
  try {
    window.localStorage.setItem(VOICE_STORAGE_KEY, voice);
  } catch {
    // Ignore storage errors
  }
}

export function loadSelectedSpeechVoiceURI(): string {
  try {
    return window.localStorage.getItem(SPEECH_VOICE_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveSelectedSpeechVoiceURI(uri: string): void {
  try {
    window.localStorage.setItem(SPEECH_VOICE_STORAGE_KEY, uri);
  } catch {
    // Ignore storage errors
  }
}
