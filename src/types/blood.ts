export type BloodCategory = 'main' | 'rare';

export interface BloodGroupInfo {
  id: string;
  label: string;
  shortLabel: string;
  category: BloodCategory;
  frequency: string;
  compatibleDonors: string[];
  summary: string;
}

export interface Donor {
  id: string;
  name: string;
  bloodGroup: string;
  city: string;
  phone: string;
  age: number;
  lastDonationDate: string | null; // YYYY-MM-DD or null if never donated
  donationCount: number;
  isSample?: boolean;
  createdAt: string;
}

export interface Hospital {
  id: string;
  name: string;
  city: string;
  state: string;
  phone: string;
  bloodBankDesk?: string;
  isSample?: boolean;
}

export type RequestStatus = 'open' | 'fulfilled';
export type RequestUrgency = 'emergency' | 'urgent' | 'standard';

export interface BloodRequest {
  id: string;
  hospitalId: string;
  hospitalName: string;
  hospitalCity: string;
  bloodGroup: string;
  unitsNeeded: number;
  patientReference: string;
  urgency: RequestUrgency;
  notes?: string;
  status: RequestStatus;
  createdAt: string;
  fulfilledAt?: string;
}

export type NotificationTrigger = 'shortage_request' | 'hospital_request' | 'late_registration';

export interface DonorNotification {
  id: string;
  requestId: string;
  donorId: string;
  donorName: string;
  donorPhone: string;
  donorBloodGroup: string;
  requestedBloodGroup: string;
  hospitalName: string;
  hospitalCity: string;
  isEligibleNow: boolean;
  eligibleDate: string | null;
  message: string;
  trigger: NotificationTrigger;
  createdAt: string;
}

export type TabId = 'find' | 'donor' | 'groups' | 'hospitals' | 'lab3d';

export interface ChatSource {
  title: string;
  uri: string;
}

export interface ChatThreadMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  modelUsed?: string;
  groundingSources?: ChatSource[];
  createdAt: string;
}

export interface DonorEligibility {
  isAvailable: boolean;
  daysSinceLastDonation: number | null;
  daysRemaining: number;
  nextEligibleDate: string | null; // YYYY-MM-DD
}

export interface DonorMatch {
  donor: Donor;
  isExactMatch: boolean;
  eligibility: DonorEligibility;
}

export interface BloodGroupStats {
  group: BloodGroupInfo;
  donorCount: number;
  availableCount: number;
  totalDonations: number;
  donors: Donor[];
}

export type EmergencyUrgency = 'critical' | 'urgent' | 'standard';
export type EmergencyAlertStatus = 'active' | 'responding' | 'fulfilled';
export type EmergencyCreatorRole = 'patient_family' | 'hospital' | 'donor';
export type EmergencyResponderRole = 'donor' | 'hospital' | 'volunteer';
export type NetworkRole = 'donor' | 'hospital' | 'patient';

export interface EmergencyAlert {
  id: string;
  creatorId: string;
  creatorName: string;
  creatorRole: EmergencyCreatorRole;
  bloodGroup: string;
  unitsNeeded: number;
  urgency: EmergencyUrgency;
  state: string;
  district: string;
  hospitalName: string;
  hospitalPhone: string;
  patientNote: string;
  status: EmergencyAlertStatus;
  responsesCount: number;
  isPublicBroadcast: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EmergencyResponse {
  id: string;
  alertId: string;
  responderId: string;
  responderName: string;
  responderRole: EmergencyResponderRole;
  donorBloodGroup: string;
  city: string;
  callbackPhone: string;
  etaMinutes: number;
  message: string;
  isPublicResponse: boolean;
  createdAt: string;
}

export interface NetworkProfile {
  id: string;
  userId: string;
  displayName: string;
  role: NetworkRole;
  bloodGroup: string;
  state: string;
  district: string;
  organization: string;
  dispatchPhone: string;
  availableNow: boolean;
  isOptedIn: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EmergencySosDraft {
  bloodGroup?: string;
  state?: string;
  district?: string;
  hospitalName?: string;
  hospitalPhone?: string;
  unitsNeeded?: number;
  urgency?: EmergencyUrgency;
  patientNote?: string;
}

