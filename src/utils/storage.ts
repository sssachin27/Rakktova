import { createSampleDonors, SAMPLE_HOSPITALS } from '../data/seedData';
import type {
  BloodRequest,
  ChatThreadMessage,
  Donor,
  DonorNotification,
  EmergencyAlert,
  EmergencyResponse,
  Hospital,
  NetworkProfile,
} from '../types/blood';

const KEYS = {
  donors: 'bdf_donors_v1',
  hospitals: 'bdf_hospitals_v1',
  requests: 'bdf_requests_v1',
  notifications: 'bdf_notifications_v1',
  chat: 'bdf_chat_v1',
  theme: 'bdf_theme',
  emergencyAlerts: 'bdf_emergency_alerts_v1',
  emergencyResponses: 'bdf_emergency_responses_v1',
  networkProfiles: 'bdf_network_profiles_v1',
  myNetworkProfile: 'bdf_my_network_profile_v1',
} as const;

function readJson<T>(key: string, fallback: () => T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback();
    return JSON.parse(raw) as T;
  } catch {
    return fallback();
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in restricted browsers
  }
}

export function loadDonors(): Donor[] {
  return readJson<Donor[]>(KEYS.donors, () => createSampleDonors());
}

export function saveDonors(donors: Donor[]): void {
  writeJson(KEYS.donors, donors);
}

export function loadHospitals(): Hospital[] {
  return readJson<Hospital[]>(KEYS.hospitals, () => SAMPLE_HOSPITALS);
}

export function saveHospitals(hospitals: Hospital[]): void {
  writeJson(KEYS.hospitals, hospitals);
}

export function loadRequests(): BloodRequest[] {
  return readJson<BloodRequest[]>(KEYS.requests, () => []);
}

export function saveRequests(requests: BloodRequest[]): void {
  writeJson(KEYS.requests, requests);
}

export function loadNotifications(): DonorNotification[] {
  return readJson<DonorNotification[]>(KEYS.notifications, () => []);
}

export function saveNotifications(notifications: DonorNotification[]): void {
  writeJson(KEYS.notifications, notifications);
}

export function loadChatMessages(): ChatThreadMessage[] {
  return readJson<ChatThreadMessage[]>(KEYS.chat, () => []);
}

export function saveChatMessages(messages: ChatThreadMessage[]): void {
  writeJson(KEYS.chat, messages.slice(-40));
}

export function loadEmergencyAlerts(): EmergencyAlert[] {
  return readJson<EmergencyAlert[]>(KEYS.emergencyAlerts, () => []);
}

export function saveEmergencyAlerts(alerts: EmergencyAlert[]): void {
  writeJson(KEYS.emergencyAlerts, alerts.slice(0, 30));
}

export function loadEmergencyResponses(): Record<string, EmergencyResponse[]> {
  return readJson<Record<string, EmergencyResponse[]>>(KEYS.emergencyResponses, () => ({}));
}

export function saveEmergencyResponses(map: Record<string, EmergencyResponse[]>): void {
  writeJson(KEYS.emergencyResponses, map);
}

export function loadNetworkProfiles(): NetworkProfile[] {
  return readJson<NetworkProfile[]>(KEYS.networkProfiles, () => []);
}

export function saveNetworkProfiles(profiles: NetworkProfile[]): void {
  writeJson(KEYS.networkProfiles, profiles.slice(0, 50));
}

export function loadMyNetworkProfile(): NetworkProfile | null {
  return readJson<NetworkProfile | null>(KEYS.myNetworkProfile, () => null);
}

export function saveMyNetworkProfile(profile: NetworkProfile | null): void {
  writeJson(KEYS.myNetworkProfile, profile);
}

export function loadTheme(): 'light' | 'dark' {
  try {
    const saved = window.localStorage.getItem(KEYS.theme);
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    window.localStorage.setItem(KEYS.theme, theme);
  } catch {
    // Ignore storage errors
  }
}
