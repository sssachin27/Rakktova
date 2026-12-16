import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  BloodRequest,
  Donor,
  DonorNotification,
  EmergencyAlert,
  EmergencyResponse,
  Hospital,
  NetworkProfile,
} from '../types/blood';

export interface CloudChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  modelUsed: string;
  sourcesCount: number;
  createdAt: string;
}

function sanitizeId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return clean.length > 0 ? clean : `id-${Date.now()}`;
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return new Date().toISOString();
}

function toDonorDoc(uid: string, donor: Donor) {
  const safeId = sanitizeId(donor.id);
  return {
    id: safeId,
    ownerId: uid,
    name: donor.name.trim().slice(0, 100),
    bloodGroup: donor.bloodGroup.trim().slice(0, 40),
    city: donor.city.trim().slice(0, 80),
    phone: donor.phone.trim().slice(0, 20),
    age: Math.max(18, Math.min(65, Math.round(donor.age))),
    lastDonationDate: (donor.lastDonationDate ?? '').slice(0, 10),
    donationCount: Math.max(0, Math.min(500, Math.round(donor.donationCount))),
    isSample: Boolean(donor.isSample),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function toHospitalDoc(uid: string, hospital: Hospital) {
  const safeId = sanitizeId(hospital.id);
  return {
    id: safeId,
    ownerId: uid,
    name: hospital.name.trim().slice(0, 140),
    city: hospital.city.trim().slice(0, 80),
    state: hospital.state.trim().slice(0, 80),
    phone: hospital.phone.trim().slice(0, 24),
    bloodBankDesk: (hospital.bloodBankDesk ?? '').trim().slice(0, 140),
    isSample: Boolean(hospital.isSample),
    createdAt: serverTimestamp(),
  };
}

function toRequestDoc(uid: string, req: BloodRequest) {
  const safeId = sanitizeId(req.id);
  return {
    id: safeId,
    ownerId: uid,
    hospitalId: sanitizeId(req.hospitalId),
    hospitalName: req.hospitalName.trim().slice(0, 140),
    hospitalCity: req.hospitalCity.trim().slice(0, 80),
    bloodGroup: req.bloodGroup.trim().slice(0, 40),
    unitsNeeded: Math.max(1, Math.min(10, Math.round(req.unitsNeeded))),
    patientReference: (req.patientReference ?? '').trim().slice(0, 100),
    urgency: req.urgency,
    notes: (req.notes ?? '').trim().slice(0, 300),
    status: 'open' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function toNotificationDoc(uid: string, notif: DonorNotification) {
  const safeId = sanitizeId(notif.id);
  return {
    id: safeId,
    ownerId: uid,
    requestId: sanitizeId(notif.requestId),
    donorId: sanitizeId(notif.donorId),
    donorName: notif.donorName.trim().slice(0, 100),
    donorPhone: notif.donorPhone.trim().slice(0, 20),
    donorBloodGroup: notif.donorBloodGroup.trim().slice(0, 40),
    requestedBloodGroup: notif.requestedBloodGroup.trim().slice(0, 40),
    hospitalName: notif.hospitalName.trim().slice(0, 140),
    hospitalCity: notif.hospitalCity.trim().slice(0, 80),
    isEligibleNow: Boolean(notif.isEligibleNow),
    eligibleDate: (notif.eligibleDate ?? '').slice(0, 10),
    message: notif.message.trim().slice(0, 1000),
    trigger: notif.trigger,
    createdAt: serverTimestamp(),
  };
}

export interface UserCollectionsCallbacks {
  onDonors: (donors: Donor[], isInitial: boolean) => void;
  onHospitals: (hospitals: Hospital[], isInitial: boolean) => void;
  onRequests: (requests: BloodRequest[]) => void;
  onNotifications: (notifications: DonorNotification[]) => void;
  onChatMessages: (messages: CloudChatMessage[]) => void;
  onSyncError: (err: Error) => void;
}

export function subscribeUserCollections(
  uid: string,
  callbacks: UserCollectionsCallbacks
): Unsubscribe {
  let donorsInitial = true;
  let hospitalsInitial = true;

  const donorsPath = `users/${uid}/donors`;
  const hospitalsPath = `users/${uid}/hospitals`;
  const requestsPath = `users/${uid}/requests`;
  const notificationsPath = `users/${uid}/notifications`;
  const chatPath = `users/${uid}/chatMessages`;

  const unsubDonors = onSnapshot(
    query(collection(db, donorsPath), where('ownerId', '==', uid)),
    (snap) => {
      const items: Donor[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ''),
            bloodGroup: String(data.bloodGroup ?? 'O+'),
            city: String(data.city ?? ''),
            phone: String(data.phone ?? ''),
            age: Number(data.age ?? 25),
            lastDonationDate: data.lastDonationDate ? String(data.lastDonationDate) : null,
            donationCount: Number(data.donationCount ?? 0),
            isSample: Boolean(data.isSample),
            createdAt: timestampToIso(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callbacks.onDonors(items, donorsInitial);
      donorsInitial = false;
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, donorsPath);
      } catch (wrapped) {
        callbacks.onSyncError(wrapped as Error);
      }
    }
  );

  const unsubHospitals = onSnapshot(
    query(collection(db, hospitalsPath), where('ownerId', '==', uid)),
    (snap) => {
      const items: Hospital[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ''),
            city: String(data.city ?? ''),
            state: String(data.state ?? ''),
            phone: String(data.phone ?? ''),
            bloodBankDesk: data.bloodBankDesk ? String(data.bloodBankDesk) : undefined,
            isSample: Boolean(data.isSample),
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
      callbacks.onHospitals(items, hospitalsInitial);
      hospitalsInitial = false;
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, hospitalsPath);
      } catch (wrapped) {
        callbacks.onSyncError(wrapped as Error);
      }
    }
  );

  const unsubRequests = onSnapshot(
    query(collection(db, requestsPath), where('ownerId', '==', uid)),
    (snap) => {
      const items: BloodRequest[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            hospitalId: String(data.hospitalId ?? ''),
            hospitalName: String(data.hospitalName ?? ''),
            hospitalCity: String(data.hospitalCity ?? ''),
            bloodGroup: String(data.bloodGroup ?? 'O+'),
            unitsNeeded: Number(data.unitsNeeded ?? 1),
            patientReference: String(data.patientReference ?? ''),
            urgency: (data.urgency as BloodRequest['urgency']) ?? 'urgent',
            notes: data.notes ? String(data.notes) : undefined,
            status: (data.status as BloodRequest['status']) ?? 'open',
            createdAt: timestampToIso(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callbacks.onRequests(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, requestsPath);
      } catch (wrapped) {
        callbacks.onSyncError(wrapped as Error);
      }
    }
  );

  const unsubNotifs = onSnapshot(
    query(collection(db, notificationsPath), where('ownerId', '==', uid)),
    (snap) => {
      const items: DonorNotification[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            requestId: String(data.requestId ?? ''),
            donorId: String(data.donorId ?? ''),
            donorName: String(data.donorName ?? ''),
            donorPhone: String(data.donorPhone ?? ''),
            donorBloodGroup: String(data.donorBloodGroup ?? ''),
            requestedBloodGroup: String(data.requestedBloodGroup ?? ''),
            hospitalName: String(data.hospitalName ?? ''),
            hospitalCity: String(data.hospitalCity ?? ''),
            isEligibleNow: Boolean(data.isEligibleNow),
            eligibleDate: data.eligibleDate ? String(data.eligibleDate) : null,
            message: String(data.message ?? ''),
            trigger: (data.trigger as DonorNotification['trigger']) ?? 'hospital_request',
            createdAt: timestampToIso(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callbacks.onNotifications(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, notificationsPath);
      } catch (wrapped) {
        callbacks.onSyncError(wrapped as Error);
      }
    }
  );

  const unsubChat = onSnapshot(
    query(collection(db, chatPath), where('ownerId', '==', uid)),
    (snap) => {
      const items: CloudChatMessage[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            role: (data.role === 'model' ? 'model' : 'user') as 'user' | 'model',
            text: String(data.text ?? ''),
            modelUsed: String(data.modelUsed ?? ''),
            sourcesCount: Number(data.sourcesCount ?? 0),
            createdAt: timestampToIso(data.createdAt),
          };
        })
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      callbacks.onChatMessages(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, chatPath);
      } catch (wrapped) {
        callbacks.onSyncError(wrapped as Error);
      }
    }
  );

  return () => {
    unsubDonors();
    unsubHospitals();
    unsubRequests();
    unsubNotifs();
    unsubChat();
  };
}

export async function seedCloudDonors(uid: string, donors: Donor[]): Promise<void> {
  const path = `users/${uid}/donors`;
  try {
    const batch = writeBatch(db);
    for (const donor of donors) {
      const payload = toDonorDoc(uid, donor);
      batch.set(doc(db, path, payload.id), payload);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedCloudHospitals(uid: string, hospitals: Hospital[]): Promise<void> {
  const path = `users/${uid}/hospitals`;
  try {
    const batch = writeBatch(db);
    for (const hospital of hospitals) {
      const payload = toHospitalDoc(uid, hospital);
      batch.set(doc(db, path, payload.id), payload);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createDonorWithNotificationsCloud(
  uid: string,
  donor: Donor,
  notifications: DonorNotification[]
): Promise<void> {
  const donorsPath = `users/${uid}/donors`;
  const notifsPath = `users/${uid}/notifications`;
  try {
    const batch = writeBatch(db);
    const donorPayload = toDonorDoc(uid, donor);
    batch.set(doc(db, donorsPath, donorPayload.id), donorPayload);
    for (const notif of notifications) {
      const notifPayload = toNotificationDoc(uid, { ...notif, donorId: donorPayload.id });
      batch.set(doc(db, notifsPath, notifPayload.id), notifPayload);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, donorsPath);
  }
}

export async function recordDonationCloud(uid: string, updatedDonor: Donor): Promise<void> {
  const path = `users/${uid}/donors/${sanitizeId(updatedDonor.id)}`;
  try {
    await updateDoc(doc(db, `users/${uid}/donors`, sanitizeId(updatedDonor.id)), {
      donationCount: updatedDonor.donationCount,
      lastDonationDate: (updatedDonor.lastDonationDate ?? '').slice(0, 10),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDonorCloud(uid: string, donorId: string): Promise<void> {
  const safeId = sanitizeId(donorId);
  const path = `users/${uid}/donors/${safeId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/donors`, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAllDonorsCloud(uid: string, donorIds: string[]): Promise<void> {
  const path = `users/${uid}/donors`;
  try {
    const batch = writeBatch(db);
    for (const id of donorIds) {
      batch.delete(doc(db, path, sanitizeId(id)));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addHospitalCloud(uid: string, hospital: Hospital): Promise<void> {
  const path = `users/${uid}/hospitals`;
  try {
    const payload = toHospitalDoc(uid, hospital);
    await setDoc(doc(db, path, payload.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createRequestWithNotificationsCloud(
  uid: string,
  request: BloodRequest,
  notifications: DonorNotification[]
): Promise<void> {
  const reqPath = `users/${uid}/requests`;
  const notifsPath = `users/${uid}/notifications`;
  try {
    const batch = writeBatch(db);
    const reqPayload = toRequestDoc(uid, request);
    batch.set(doc(db, reqPath, reqPayload.id), reqPayload);
    for (const notif of notifications) {
      const notifPayload = toNotificationDoc(uid, { ...notif, requestId: reqPayload.id });
      batch.set(doc(db, notifsPath, notifPayload.id), notifPayload);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, reqPath);
  }
}

export async function markRequestFulfilledCloud(uid: string, requestId: string): Promise<void> {
  const safeId = sanitizeId(requestId);
  const path = `users/${uid}/requests/${safeId}`;
  try {
    await updateDoc(doc(db, `users/${uid}/requests`, safeId), {
      status: 'fulfilled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveChatMessageCloud(
  uid: string,
  msg: {
    id: string;
    role: 'user' | 'model';
    text: string;
    modelUsed: string;
    sourcesCount: number;
  }
): Promise<void> {
  const path = `users/${uid}/chatMessages`;
  try {
    const safeId = sanitizeId(msg.id);
    await setDoc(doc(db, path, safeId), {
      id: safeId,
      ownerId: uid,
      role: msg.role,
      text: msg.text.trim().slice(0, 8000) || '...',
      modelUsed: msg.modelUsed.slice(0, 60),
      sourcesCount: Math.max(0, Math.min(50, msg.sourcesCount)),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearChatMessagesCloud(uid: string, messageIds: string[]): Promise<void> {
  const path = `users/${uid}/chatMessages`;
  try {
    const batch = writeBatch(db);
    for (const id of messageIds) {
      batch.delete(doc(db, path, sanitizeId(id)));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Shared Interconnected Emergency Broadcast Network (Donors <-> Patients <-> Hospitals)
// ---------------------------------------------------------------------------

function cleanPhoneField(raw: string, minLen: number, fallback: string): string {
  const cleaned = raw.replace(/[^0-9+\-\s]/g, '').trim().slice(0, 24);
  if (cleaned.length >= minLen) return cleaned;
  return fallback;
}

export interface EmergencyNetworkCallbacks {
  onAlerts: (alerts: EmergencyAlert[], isInitial: boolean) => void;
  onNetworkProfiles: (profiles: NetworkProfile[]) => void;
  onMyNetworkProfile: (profile: NetworkProfile | null) => void;
  onSyncError: (err: Error) => void;
}

export function subscribeEmergencyNetwork(
  uid: string,
  callbacks: EmergencyNetworkCallbacks
): Unsubscribe {
  let alertsInitial = true;

  const alertsQuery = query(
    collection(db, 'emergencyAlerts'),
    where('isPublicBroadcast', '==', true),
    limit(30)
  );

  const unsubAlerts = onSnapshot(
    alertsQuery,
    (snap) => {
      const items: EmergencyAlert[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            creatorId: String(data.creatorId ?? ''),
            creatorName: String(data.creatorName ?? 'Network Member'),
            creatorRole:
              (data.creatorRole as EmergencyAlert['creatorRole']) ?? 'patient_family',
            bloodGroup: String(data.bloodGroup ?? 'O+'),
            unitsNeeded: Number(data.unitsNeeded ?? 1),
            urgency: (data.urgency as EmergencyAlert['urgency']) ?? 'urgent',
            state: String(data.state ?? 'India'),
            district: String(data.district ?? ''),
            hospitalName: String(data.hospitalName ?? ''),
            hospitalPhone: String(data.hospitalPhone ?? '108'),
            patientNote: String(data.patientNote ?? ''),
            status: (data.status as EmergencyAlert['status']) ?? 'active',
            responsesCount: Number(data.responsesCount ?? 0),
            isPublicBroadcast: Boolean(data.isPublicBroadcast),
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      callbacks.onAlerts(items, alertsInitial);
      alertsInitial = false;
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'emergencyAlerts');
      } catch (wrapped) {
        callbacks.onSyncError(wrapped as Error);
      }
    }
  );

  const profilesQuery = query(
    collection(db, 'networkProfiles'),
    where('isOptedIn', '==', true),
    limit(50)
  );

  const unsubProfiles = onSnapshot(
    profilesQuery,
    (snap) => {
      const items: NetworkProfile[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: String(data.userId ?? d.id),
            displayName: String(data.displayName ?? ''),
            role: (data.role as NetworkProfile['role']) ?? 'donor',
            bloodGroup: String(data.bloodGroup ?? 'O+'),
            state: String(data.state ?? ''),
            district: String(data.district ?? ''),
            organization: String(data.organization ?? ''),
            dispatchPhone: String(data.dispatchPhone ?? ''),
            availableNow: Boolean(data.availableNow),
            isOptedIn: Boolean(data.isOptedIn),
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      callbacks.onNetworkProfiles(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'networkProfiles');
      } catch (wrapped) {
        callbacks.onSyncError(wrapped as Error);
      }
    }
  );

  const unsubMyProfile = onSnapshot(
    doc(db, 'networkProfiles', sanitizeId(uid)),
    (snap) => {
      if (!snap.exists()) {
        callbacks.onMyNetworkProfile(null);
        return;
      }
      const data = snap.data();
      callbacks.onMyNetworkProfile({
        id: snap.id,
        userId: String(data.userId ?? snap.id),
        displayName: String(data.displayName ?? ''),
        role: (data.role as NetworkProfile['role']) ?? 'donor',
        bloodGroup: String(data.bloodGroup ?? 'O+'),
        state: String(data.state ?? ''),
        district: String(data.district ?? ''),
        organization: String(data.organization ?? ''),
        dispatchPhone: String(data.dispatchPhone ?? ''),
        availableNow: Boolean(data.availableNow),
        isOptedIn: Boolean(data.isOptedIn),
        createdAt: timestampToIso(data.createdAt),
        updatedAt: timestampToIso(data.updatedAt),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `networkProfiles/${uid}`);
      } catch (wrapped) {
        callbacks.onSyncError(wrapped as Error);
      }
    }
  );

  return () => {
    unsubAlerts();
    unsubProfiles();
    unsubMyProfile();
  };
}

export function subscribeEmergencyResponses(
  alertId: string,
  onResponses: (responses: EmergencyResponse[]) => void,
  onSyncError: (err: Error) => void
): Unsubscribe {
  const safeAlertId = sanitizeId(alertId);
  const path = `emergencyAlerts/${safeAlertId}/responses`;

  const responsesQuery = query(
    collection(db, path),
    where('alertId', '==', safeAlertId),
    where('isPublicResponse', '==', true),
    limit(25)
  );

  return onSnapshot(
    responsesQuery,
    (snap) => {
      const items: EmergencyResponse[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            alertId: String(data.alertId ?? safeAlertId),
            responderId: String(data.responderId ?? ''),
            responderName: String(data.responderName ?? ''),
            responderRole: (data.responderRole as EmergencyResponse['responderRole']) ?? 'donor',
            donorBloodGroup: String(data.donorBloodGroup ?? 'O+'),
            city: String(data.city ?? ''),
            callbackPhone: String(data.callbackPhone ?? ''),
            etaMinutes: Number(data.etaMinutes ?? 30),
            message: String(data.message ?? ''),
            isPublicResponse: Boolean(data.isPublicResponse),
            createdAt: timestampToIso(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onResponses(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onSyncError(wrapped as Error);
      }
    }
  );
}

export async function createEmergencyAlertCloud(
  uid: string,
  alert: EmergencyAlert
): Promise<void> {
  const safeId = sanitizeId(alert.id);
  const path = `emergencyAlerts/${safeId}`;
  try {
    await setDoc(doc(db, 'emergencyAlerts', safeId), {
      id: safeId,
      creatorId: uid,
      creatorName: (alert.creatorName.trim() || 'Patient Coordinator').slice(0, 80),
      creatorRole: alert.creatorRole,
      bloodGroup: alert.bloodGroup.trim().slice(0, 40),
      unitsNeeded: Math.max(1, Math.min(10, Math.round(alert.unitsNeeded))),
      urgency: alert.urgency,
      state: (alert.state.trim() || 'India').slice(0, 80),
      district: (alert.district.trim() || 'General').slice(0, 80),
      hospitalName: (alert.hospitalName.trim() || 'District Hospital').slice(0, 140),
      hospitalPhone: cleanPhoneField(alert.hospitalPhone, 3, '108'),
      patientNote: alert.patientNote.trim().slice(0, 240),
      status: 'active',
      responsesCount: 0,
      isPublicBroadcast: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function respondToEmergencyAlertCloud(
  uid: string,
  alertId: string,
  response: EmergencyResponse
): Promise<void> {
  const safeAlertId = sanitizeId(alertId);
  const safeRespId = sanitizeId(response.id);
  const path = `emergencyAlerts/${safeAlertId}/responses/${safeRespId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, `emergencyAlerts/${safeAlertId}/responses`, safeRespId), {
      id: safeRespId,
      alertId: safeAlertId,
      responderId: uid,
      responderName: (response.responderName.trim() || 'Verified Donor').slice(0, 80),
      responderRole: response.responderRole,
      donorBloodGroup: response.donorBloodGroup.trim().slice(0, 40),
      city: (response.city.trim() || 'India').slice(0, 80),
      callbackPhone: cleanPhoneField(response.callbackPhone, 7, '+91 9811000000'),
      etaMinutes: Math.max(5, Math.min(360, Math.round(response.etaMinutes))),
      message: response.message.trim().slice(0, 240),
      isPublicResponse: true,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'emergencyAlerts', safeAlertId), {
      responsesCount: increment(1),
      status: 'responding',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markEmergencyAlertFulfilledCloud(alertId: string): Promise<void> {
  const safeId = sanitizeId(alertId);
  const path = `emergencyAlerts/${safeId}`;
  try {
    await updateDoc(doc(db, 'emergencyAlerts', safeId), {
      status: 'fulfilled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveNetworkProfileCloud(
  uid: string,
  profile: Omit<NetworkProfile, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const safeId = sanitizeId(uid);
  const ref = doc(db, 'networkProfiles', safeId);
  const path = `networkProfiles/${safeId}`;

  const cleanedPhone = profile.dispatchPhone.replace(/[^0-9+\-\s]/g, '').trim().slice(0, 24);
  const safeDispatchPhone = cleanedPhone.length >= 7 ? cleanedPhone : '';

  const mutableFields = {
    displayName: (profile.displayName.trim() || 'Network Member').slice(0, 80),
    role: profile.role,
    bloodGroup: profile.bloodGroup.trim().slice(0, 40),
    state: (profile.state.trim() || 'Delhi').slice(0, 80),
    district: (profile.district.trim() || 'Central Delhi').slice(0, 80),
    organization: profile.organization.trim().slice(0, 140),
    dispatchPhone: safeDispatchPhone,
    availableNow: Boolean(profile.availableNow),
    isOptedIn: Boolean(profile.isOptedIn),
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, mutableFields);
    } else {
      await setDoc(ref, {
        id: safeId,
        userId: uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
