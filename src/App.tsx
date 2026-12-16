import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { MessageSquare, Mic, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AssistantDrawer } from './components/AssistantDrawer';
import { BecomeDonorView } from './components/BecomeDonorView';
import { Blood3DLabView } from './components/Blood3DLabView';
import { BloodGroupsView } from './components/BloodGroupsView';
import { EmergencyAlertBanner } from './components/EmergencyAlertBanner';
import { EmergencyNetworkHub, type EmergencyHubTab } from './components/EmergencyNetworkHub';
import { FindBloodView } from './components/FindBloodView';
import { Header } from './components/Header';
import { HospitalsView } from './components/HospitalsView';
import { LocalNotificationToast } from './components/LocalNotificationToast';
import { VoiceCommandBar } from './components/VoiceCommandBar';
import { createSampleDonors, SAMPLE_HOSPITALS } from './data/seedData';
import { auth, googleProvider } from './firebase';
import { useVoiceCommands } from './hooks/useVoiceCommands';
import { LanguageProvider, useLanguage } from './i18n/LanguageContext';
import type {
  BloodRequest,
  ChatSource,
  ChatThreadMessage,
  Donor,
  DonorNotification,
  EmergencyAlert,
  EmergencyCreatorRole,
  EmergencyResponderRole,
  EmergencyResponse,
  EmergencySosDraft,
  EmergencyUrgency,
  Hospital,
  NetworkProfile,
  NotificationTrigger,
  RequestUrgency,
  TabId,
} from './types/blood';
import {
  buildNotificationsForNewDonor,
  buildNotificationsForRequest,
  getDonorEligibility,
  normalizePhone,
  recordDonorDonation,
  type DonorFormInput,
  type HospitalFormInput,
} from './utils/bloodLogic';
import {
  playEmergencyAlertChime,
  triggerEmergencyBrowserNotification,
} from './utils/emergencyAudio';
import {
  buildEligibilityNotificationPayload,
  calculateNextEligibleDonation,
  getEligibilityAlertKey,
  shouldTriggerDueEligibilityAlert,
  type DonationTypeId,
  type EligibilityCalculation,
  type PersonalEligibilityReminder,
} from './utils/eligibilityReminder';
import {
  addHospitalCloud,
  clearChatMessagesCloud,
  createDonorWithNotificationsCloud,
  createEmergencyAlertCloud,
  createRequestWithNotificationsCloud,
  deleteAllDonorsCloud,
  deleteDonorCloud,
  markEmergencyAlertFulfilledCloud,
  markRequestFulfilledCloud,
  recordDonationCloud,
  respondToEmergencyAlertCloud,
  saveChatMessageCloud,
  saveNetworkProfileCloud,
  seedCloudDonors,
  seedCloudHospitals,
  subscribeEmergencyNetwork,
  subscribeEmergencyResponses,
  subscribeUserCollections,
} from './utils/firestoreSync';
import {
  getBrowserNotificationPermission,
  loadLocalReminderNotifications,
  loadPersonalReminder,
  requestBrowserNotificationPermission,
  saveLocalReminderNotifications,
  savePersonalReminder,
  triggerLocalNotification,
  type BrowserNotificationPermission,
  type LocalReminderNotification,
} from './utils/localNotifications';
import {
  loadChatMessages,
  loadDonors,
  loadEmergencyAlerts,
  loadEmergencyResponses,
  loadHospitals,
  loadMyNetworkProfile,
  loadNetworkProfiles,
  loadNotifications,
  loadRequests,
  loadTheme,
  saveChatMessages,
  saveDonors,
  saveEmergencyAlerts,
  saveEmergencyResponses,
  saveHospitals,
  saveMyNetworkProfile,
  saveNetworkProfiles,
  saveNotifications,
  saveRequests,
  saveTheme,
} from './utils/storage';
import type { VoiceCommandAction } from './utils/voiceCommands';

function AppContent() {
  const { language, t } = useLanguage();

  const [activeTab, setActiveTab] = useState<TabId>('find');
  const [selectedGroup, setSelectedGroup] = useState<string>('A+');
  const [cityFilter, setCityFilter] = useState<string>('');
  const [availableOnly, setAvailableOnly] = useState<boolean>(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadTheme());

  const [donors, setDonors] = useState<Donor[]>(() => loadDonors());
  const [hospitals, setHospitals] = useState<Hospital[]>(() => loadHospitals());
  const [requests, setRequests] = useState<BloodRequest[]>(() => loadRequests());
  const [notifications, setNotifications] = useState<DonorNotification[]>(() => loadNotifications());
  const [chatMessages, setChatMessages] = useState<ChatThreadMessage[]>(() => loadChatMessages());

  // Interconnected Emergency Dispatch Network state
  const [emergencyAlerts, setEmergencyAlerts] = useState<EmergencyAlert[]>(() =>
    loadEmergencyAlerts()
  );
  const [localEmergencyResponsesMap, setLocalEmergencyResponsesMap] = useState<
    Record<string, EmergencyResponse[]>
  >(() => loadEmergencyResponses());
  const [cloudEmergencyResponses, setCloudEmergencyResponses] = useState<EmergencyResponse[]>([]);
  const [networkProfiles, setNetworkProfiles] = useState<NetworkProfile[]>(() =>
    loadNetworkProfiles()
  );
  const [myNetworkProfile, setMyNetworkProfile] = useState<NetworkProfile | null>(() =>
    loadMyNetworkProfile()
  );
  const [emergencyHubOpen, setEmergencyHubOpen] = useState(false);
  const [emergencyHubInitialTab, setEmergencyHubInitialTab] = useState<EmergencyHubTab>('alerts');
  const [emergencyDraft, setEmergencyDraft] = useState<EmergencySosDraft | null>(null);
  const [selectedEmergencyAlertId, setSelectedEmergencyAlertId] = useState<string | null>(null);
  const [bannerAlertId, setBannerAlertId] = useState<string | null>(() => {
    const firstActive = loadEmergencyAlerts().find((a) => a.status !== 'fulfilled');
    return firstActive ? firstActive.id : null;
  });
  const [soundMuted, setSoundMuted] = useState(false);

  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantRequestedTab, setAssistantRequestedTab] = useState<'chat' | 'voice' | null>(null);
  const [assistantPendingPrompt, setAssistantPendingPrompt] = useState<string | null>(null);

  // Personal donation eligibility reminder & automatic local notifications
  const [personalReminder, setPersonalReminder] = useState<PersonalEligibilityReminder | null>(() =>
    loadPersonalReminder()
  );
  const [localNotifications, setLocalNotifications] = useState<LocalReminderNotification[]>(() =>
    loadLocalReminderNotifications()
  );
  const [activeToasts, setActiveToasts] = useState<LocalReminderNotification[]>([]);
  const [notificationPermission, setNotificationPermission] =
    useState<BrowserNotificationPermission>(() => getBrowserNotificationPermission());

  // Firebase Auth & Cloud Firestore Sync state
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);

  const seededDonorsRef = useRef<Set<string>>(new Set());
  const seededHospitalsRef = useRef<Set<string>>(new Set());
  const sourcesByMessageIdRef = useRef<Map<string, ChatSource[]>>(new Map());
  const knownAlertIdsRef = useRef<Set<string>>(new Set());
  const soundMutedRef = useRef(soundMuted);

  const isCloudSynced = Boolean(user && user.emailVerified);

  useEffect(() => {
    soundMutedRef.current = soundMuted;
  }, [soundMuted]);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveTheme(theme);
  }, [theme]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthLoading(false);
      if (!nextUser) {
        // Restore guest localStorage state cleanly on sign-out
        setDonors(loadDonors());
        setHospitals(loadHospitals());
        setRequests(loadRequests());
        setNotifications(loadNotifications());
        setChatMessages(loadChatMessages());
        const localAlerts = loadEmergencyAlerts();
        setEmergencyAlerts(localAlerts);
        setLocalEmergencyResponsesMap(loadEmergencyResponses());
        setCloudEmergencyResponses([]);
        setNetworkProfiles(loadNetworkProfiles());
        setMyNetworkProfile(loadMyNetworkProfile());
        knownAlertIdsRef.current.clear();
        const firstActive = localAlerts.find((a) => a.status !== 'fulfilled');
        setBannerAlertId(firstActive ? firstActive.id : null);
      }
    });
    return () => unsubscribe();
  }, []);

  // Subscribe to private Cloud Firestore collections when signed in
  useEffect(() => {
    if (!user || !user.emailVerified) return;
    const uid = user.uid;

    const unsubscribe = subscribeUserCollections(uid, {
      onDonors: (items, isInitial) => {
        if (isInitial && items.length === 0 && !seededDonorsRef.current.has(uid)) {
          seededDonorsRef.current.add(uid);
          void seedCloudDonors(uid, createSampleDonors()).catch((err) => {
            setStatusError(err instanceof Error ? err.message : 'Unable to seed cloud donors.');
          });
          return;
        }
        setDonors(items);
      },
      onHospitals: (items, isInitial) => {
        if (isInitial && items.length === 0 && !seededHospitalsRef.current.has(uid)) {
          seededHospitalsRef.current.add(uid);
          void seedCloudHospitals(uid, SAMPLE_HOSPITALS).catch((err) => {
            setStatusError(err instanceof Error ? err.message : 'Unable to seed cloud hospitals.');
          });
          return;
        }
        setHospitals(items);
      },
      onRequests: (items) => setRequests(items),
      onNotifications: (items) => setNotifications(items),
      onChatMessages: (items) => {
        setChatMessages(
          items.map((m) => ({
            id: m.id,
            role: m.role,
            text: m.text,
            modelUsed: m.modelUsed || undefined,
            groundingSources: sourcesByMessageIdRef.current.get(m.id) ?? [],
            createdAt: m.createdAt,
          }))
        );
      },
      onSyncError: (err) => {
        setStatusError(err.message);
      },
    });

    return () => unsubscribe();
  }, [user]);

  // Subscribe to Shared Interconnected Emergency Network (Donors <-> Patients <-> Hospitals)
  useEffect(() => {
    if (!user || !user.emailVerified) return;
    const uid = user.uid;

    const unsubscribe = subscribeEmergencyNetwork(uid, {
      onAlerts: (items, isInitial) => {
        setEmergencyAlerts(items);
        if (isInitial) {
          knownAlertIdsRef.current = new Set(items.map((a) => a.id));
          const activeFirst = items.find((a) => a.status !== 'fulfilled');
          if (activeFirst) {
            setBannerAlertId((prev) => prev ?? activeFirst.id);
          }
          return;
        }

        const newlyArrived = items.filter(
          (a) =>
            !knownAlertIdsRef.current.has(a.id) &&
            a.status !== 'fulfilled' &&
            a.creatorId !== uid
        );
        for (const item of items) {
          knownAlertIdsRef.current.add(item.id);
        }

        if (newlyArrived.length > 0) {
          const newest = newlyArrived[0];
          setBannerAlertId(newest.id);
          if (!soundMutedRef.current) {
            playEmergencyAlertChime(newest.urgency);
          }
          triggerEmergencyBrowserNotification(newest, () => {
            setSelectedEmergencyAlertId(newest.id);
            setEmergencyHubInitialTab('alerts');
            setEmergencyHubOpen(true);
          });
        }
      },
      onNetworkProfiles: (profiles) => setNetworkProfiles(profiles),
      onMyNetworkProfile: (profile) => setMyNetworkProfile(profile),
      onSyncError: (err) => setStatusError(err.message),
    });

    return () => unsubscribe();
  }, [user]);

  // Quota-disciplined: ONLY subscribe to responses for the currently inspected alert when hub is open
  useEffect(() => {
    if (!emergencyHubOpen || !isCloudSynced || !selectedEmergencyAlertId) {
      setCloudEmergencyResponses([]);
      return;
    }

    const unsubscribe = subscribeEmergencyResponses(
      selectedEmergencyAlertId,
      (responses) => setCloudEmergencyResponses(responses),
      (err) => setStatusError(err.message)
    );

    return () => unsubscribe();
  }, [emergencyHubOpen, isCloudSynced, selectedEmergencyAlertId]);

  // Persist domain state in localStorage when in guest (local) mode
  useEffect(() => {
    if (!isCloudSynced) saveDonors(donors);
  }, [donors, isCloudSynced]);

  useEffect(() => {
    if (!isCloudSynced) saveHospitals(hospitals);
  }, [hospitals, isCloudSynced]);

  useEffect(() => {
    if (!isCloudSynced) saveRequests(requests);
  }, [requests, isCloudSynced]);

  useEffect(() => {
    if (!isCloudSynced) saveNotifications(notifications);
  }, [notifications, isCloudSynced]);

  useEffect(() => {
    if (!isCloudSynced) saveChatMessages(chatMessages);
  }, [chatMessages, isCloudSynced]);

  useEffect(() => {
    if (!isCloudSynced) saveEmergencyAlerts(emergencyAlerts);
  }, [emergencyAlerts, isCloudSynced]);

  useEffect(() => {
    if (!isCloudSynced) saveEmergencyResponses(localEmergencyResponsesMap);
  }, [localEmergencyResponsesMap, isCloudSynced]);

  useEffect(() => {
    if (!isCloudSynced) saveNetworkProfiles(networkProfiles);
  }, [networkProfiles, isCloudSynced]);

  useEffect(() => {
    if (!isCloudSynced) saveMyNetworkProfile(myNetworkProfile);
  }, [myNetworkProfile, isCloudSynced]);

  // Persist personal eligibility reminder & local notification history on this device
  useEffect(() => {
    savePersonalReminder(personalReminder);
  }, [personalReminder]);

  useEffect(() => {
    saveLocalReminderNotifications(localNotifications);
  }, [localNotifications]);

  function dispatchEligibilityLocalNotification(params: {
    calculation: EligibilityCalculation;
    donorName?: string;
    bloodGroup?: string;
    reason: 'calculated' | 'due_check' | 'donation_recorded' | 'donor_registered';
  }) {
    const payload = buildEligibilityNotificationPayload(params);
    const created = triggerLocalNotification(payload);
    setLocalNotifications((prev) => [created, ...prev].slice(0, 20));
    setActiveToasts((prev) => [created, ...prev].slice(0, 2));
  }

  // Automatically check on load and every 60s whether the saved eligibility date has been reached
  useEffect(() => {
    function runDueCheck() {
      const check = shouldTriggerDueEligibilityAlert(personalReminder, new Date());
      if (!check.due || !check.calculation || !check.alertKey || !personalReminder) return;

      const payload = buildEligibilityNotificationPayload({
        calculation: check.calculation,
        donorName: personalReminder.donorName,
        bloodGroup: personalReminder.bloodGroup,
        reason: 'due_check',
      });
      const created = triggerLocalNotification(payload);
      setLocalNotifications((prev) => [created, ...prev].slice(0, 20));
      setActiveToasts((prev) => [created, ...prev].slice(0, 2));
      setPersonalReminder((prev) =>
        prev ? { ...prev, lastEligibilityAlertKey: check.alertKey } : prev
      );
    }

    runDueCheck();
    const intervalId = window.setInterval(runDueCheck, 60_000);
    return () => window.clearInterval(intervalId);
  }, [personalReminder]);

  async function handleRequestBrowserPermission() {
    const next = await requestBrowserNotificationPermission();
    setNotificationPermission(next);
  }

  function handleUpdatePersonalReminder(
    next: {
      lastDonationDate: string;
      donationType: DonationTypeId;
      donorName: string;
      bloodGroup: string;
      linkedDonorId: string | null;
      autoNotify: boolean;
    },
    options: { triggerNotification?: boolean } = {}
  ) {
    const calc = next.lastDonationDate
      ? calculateNextEligibleDonation(next.lastDonationDate, next.donationType)
      : null;

    const shouldNotifyNow = Boolean(options.triggerNotification && calc && next.autoNotify);
    const nextReminder: PersonalEligibilityReminder = {
      ...next,
      updatedAt: new Date().toISOString(),
      lastEligibilityAlertKey:
        shouldNotifyNow && calc && calc.isEligibleNow ? getEligibilityAlertKey(calc) : null,
    };

    setPersonalReminder(nextReminder);

    if (shouldNotifyNow && calc) {
      dispatchEligibilityLocalNotification({
        calculation: calc,
        donorName: next.donorName,
        bloodGroup: next.bloodGroup,
        reason: 'calculated',
      });
    }
  }

  function handleClearPersonalReminder() {
    setPersonalReminder(null);
  }

  function handleTriggerTestNotification(calc: EligibilityCalculation) {
    dispatchEligibilityLocalNotification({
      calculation: calc,
      donorName: personalReminder?.donorName,
      bloodGroup: personalReminder?.bloodGroup,
      reason: 'calculated',
    });
  }

  function handleDismissToast(id: string) {
    setActiveToasts((prev) => prev.filter((item) => item.id !== id));
  }

  function handleMarkLocalNotificationsRead() {
    setLocalNotifications((prev) => prev.map((n) => (n.read ? n : { ...n, read: true })));
  }

  function handleClearLocalNotifications() {
    setLocalNotifications([]);
  }

  function handleOpenEligibilityCalculator() {
    setActiveTab('donor');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleToggleTheme() {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }

  async function handleSignIn() {
    setStatusError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google sign-in was cancelled.';
      if (!message.includes('popup-closed-by-user')) {
        setStatusError(message);
      }
    }
  }

  async function handleSignOut() {
    setStatusError(null);
    try {
      await signOut(auth);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to sign out.');
    }
  }

  // Emergency Interconnect Handlers
  function handleOpenEmergencyHub() {
    setEmergencyDraft(null);
    setEmergencyHubInitialTab('alerts');
    setEmergencyHubOpen(true);
  }

  function handleOpenEmergencyBroadcast(draft?: EmergencySosDraft) {
    setEmergencyDraft(draft ?? null);
    setEmergencyHubInitialTab('broadcast');
    setEmergencyHubOpen(true);
  }

  function handleOpenEmergencyCallRoom(alertId: string) {
    setSelectedEmergencyAlertId(alertId);
    setEmergencyDraft(null);
    setEmergencyHubInitialTab('alerts');
    setEmergencyHubOpen(true);
  }

  function handleCreateEmergencyAlert(input: {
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
  }): EmergencyAlert {
    const now = new Date();
    const iso = now.toISOString();
    const alert: EmergencyAlert = {
      id: `sos-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
      creatorId: isCloudSynced && user ? user.uid : 'local-user',
      creatorName: input.creatorName,
      creatorRole: input.creatorRole,
      bloodGroup: input.bloodGroup,
      unitsNeeded: input.unitsNeeded,
      urgency: input.urgency,
      state: input.state,
      district: input.district,
      hospitalName: input.hospitalName,
      hospitalPhone: input.hospitalPhone,
      patientNote: input.patientNote,
      status: 'active',
      responsesCount: 0,
      isPublicBroadcast: true,
      createdAt: iso,
      updatedAt: iso,
    };

    knownAlertIdsRef.current.add(alert.id);
    setSelectedEmergencyAlertId(alert.id);
    setBannerAlertId(alert.id);

    if (!soundMuted) {
      playEmergencyAlertChime(alert.urgency);
    }
    triggerEmergencyBrowserNotification(alert, () => handleOpenEmergencyCallRoom(alert.id));

    if (isCloudSynced && user) {
      void createEmergencyAlertCloud(user.uid, alert).catch((err) => {
        setStatusError(
          err instanceof Error ? err.message : 'Unable to broadcast emergency alert to Firestore.'
        );
      });
    } else {
      setEmergencyAlerts((prev) => [alert, ...prev]);
    }

    return alert;
  }

  function handleRespondToEmergencyAlert(
    alertId: string,
    input: {
      responderName: string;
      responderRole: EmergencyResponderRole;
      donorBloodGroup: string;
      city: string;
      callbackPhone: string;
      etaMinutes: number;
      message: string;
    }
  ) {
    const now = new Date();
    const response: EmergencyResponse = {
      id: `resp-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
      alertId,
      responderId: isCloudSynced && user ? user.uid : 'local-user',
      responderName: input.responderName,
      responderRole: input.responderRole,
      donorBloodGroup: input.donorBloodGroup,
      city: input.city,
      callbackPhone: input.callbackPhone,
      etaMinutes: input.etaMinutes,
      message: input.message,
      isPublicResponse: true,
      createdAt: now.toISOString(),
    };

    if (isCloudSynced && user) {
      void respondToEmergencyAlertCloud(user.uid, alertId, response).catch((err) => {
        setStatusError(
          err instanceof Error ? err.message : 'Unable to send emergency response to Firestore.'
        );
      });
      return;
    }

    setLocalEmergencyResponsesMap((prev) => ({
      ...prev,
      [alertId]: [response, ...(prev[alertId] ?? [])],
    }));
    setEmergencyAlerts((prev) =>
      prev.map((a) =>
        a.id === alertId
          ? {
              ...a,
              status: a.status === 'fulfilled' ? 'fulfilled' : 'responding',
              responsesCount: a.responsesCount + 1,
              updatedAt: now.toISOString(),
            }
          : a
      )
    );
  }

  function handleMarkEmergencyAlertFulfilled(alertId: string) {
    if (bannerAlertId === alertId) {
      setBannerAlertId(null);
    }

    if (isCloudSynced && user) {
      void markEmergencyAlertFulfilledCloud(alertId).catch((err) => {
        setStatusError(
          err instanceof Error ? err.message : 'Unable to mark emergency alert fulfilled.'
        );
      });
      return;
    }

    setEmergencyAlerts((prev) =>
      prev.map((a) =>
        a.id === alertId
          ? { ...a, status: 'fulfilled', updatedAt: new Date().toISOString() }
          : a
      )
    );
  }

  function handleSaveNetworkProfile(
    profileInput: Omit<NetworkProfile, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ) {
    if (isCloudSynced && user) {
      void saveNetworkProfileCloud(user.uid, profileInput).catch((err) => {
        setStatusError(
          err instanceof Error ? err.message : 'Unable to update live network profile.'
        );
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const localProfile: NetworkProfile = {
      id: 'local-user',
      userId: 'local-user',
      ...profileInput,
      createdAt: myNetworkProfile?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };
    setMyNetworkProfile(localProfile);
    setNetworkProfiles((prev) => {
      const others = prev.filter((p) => p.id !== localProfile.id);
      return localProfile.isOptedIn ? [localProfile, ...others] : others;
    });
  }

  function createRequestWithNotifications(
    params: {
      hospitalId: string;
      bloodGroup: string;
      unitsNeeded: number;
      patientReference: string;
      urgency: RequestUrgency;
      notes: string;
    },
    trigger: NotificationTrigger
  ): { request: BloodRequest; notifiedCount: number } {
    const hospital = hospitals.find((h) => h.id === params.hospitalId) ?? hospitals[0];
    const now = new Date();
    const request: BloodRequest = {
      id: `req-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
      hospitalId: hospital.id,
      hospitalName: hospital.name,
      hospitalCity: hospital.city,
      bloodGroup: params.bloodGroup,
      unitsNeeded: params.unitsNeeded,
      patientReference: params.patientReference,
      urgency: params.urgency,
      notes: params.notes || undefined,
      status: 'open',
      createdAt: now.toISOString(),
    };

    const generated = buildNotificationsForRequest(request, donors, trigger, now);

    if (isCloudSynced && user) {
      void createRequestWithNotificationsCloud(user.uid, request, generated).catch((err) => {
        setStatusError(err instanceof Error ? err.message : 'Unable to save request to Firestore.');
      });
    } else {
      setRequests((prev) => [request, ...prev]);
      if (generated.length > 0) {
        setNotifications((prev) => [...generated, ...prev]);
      }
    }

    return { request, notifiedCount: generated.length };
  }

  function handleAddDonor(input: DonorFormInput): {
    donor: Donor;
    matchedOpenRequestsCount: number;
  } {
    const now = new Date();
    const newDonor: Donor = {
      id: `donor-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
      name: input.name.trim(),
      bloodGroup: input.bloodGroup,
      city: input.city.trim(),
      phone: normalizePhone(input.phone),
      age: Number(input.age),
      lastDonationDate: input.lastDonationDate.trim() || null,
      donationCount: input.lastDonationDate.trim() ? 1 : 0,
      isSample: false,
      createdAt: now.toISOString(),
    };

    const lateNotifications = buildNotificationsForNewDonor(newDonor, requests, now);

    if (isCloudSynced && user) {
      void createDonorWithNotificationsCloud(user.uid, newDonor, lateNotifications).catch((err) => {
        setStatusError(err instanceof Error ? err.message : 'Unable to save donor to Firestore.');
      });
    } else {
      setDonors((prev) => [newDonor, ...prev]);
      if (lateNotifications.length > 0) {
        setNotifications((prev) => [...lateNotifications, ...prev]);
      }
    }

    if (newDonor.lastDonationDate) {
      const calc = calculateNextEligibleDonation(
        newDonor.lastDonationDate,
        'whole_blood_standard',
        now
      );
      if (calc) {
        setPersonalReminder({
          lastDonationDate: calc.lastDonationDate,
          donationType: 'whole_blood_standard',
          donorName: newDonor.name,
          bloodGroup: newDonor.bloodGroup,
          linkedDonorId: newDonor.id,
          autoNotify: true,
          updatedAt: now.toISOString(),
          lastEligibilityAlertKey: calc.isEligibleNow ? getEligibilityAlertKey(calc) : null,
        });
        dispatchEligibilityLocalNotification({
          calculation: calc,
          donorName: newDonor.name,
          bloodGroup: newDonor.bloodGroup,
          reason: 'donor_registered',
        });
      }
    }

    return {
      donor: newDonor,
      matchedOpenRequestsCount: lateNotifications.length,
    };
  }

  function handleRecordDonation(donorId: string) {
    const now = new Date();
    const target = donors.find((d) => d.id === donorId);
    if (!target) return;

    const updated = recordDonorDonation(target, now);

    if (isCloudSynced && user) {
      void recordDonationCloud(user.uid, updated).catch((err) => {
        setStatusError(
          err instanceof Error ? err.message : 'Unable to record donation in Firestore.'
        );
      });
    } else {
      setDonors((prev) => prev.map((d) => (d.id === donorId ? updated : d)));
    }

    if (updated.lastDonationDate) {
      const calc = calculateNextEligibleDonation(
        updated.lastDonationDate,
        'whole_blood_standard',
        now
      );
      if (calc) {
        setPersonalReminder({
          lastDonationDate: calc.lastDonationDate,
          donationType: 'whole_blood_standard',
          donorName: updated.name,
          bloodGroup: updated.bloodGroup,
          linkedDonorId: updated.id,
          autoNotify: true,
          updatedAt: now.toISOString(),
          lastEligibilityAlertKey: null,
        });
        dispatchEligibilityLocalNotification({
          calculation: calc,
          donorName: updated.name,
          bloodGroup: updated.bloodGroup,
          reason: 'donation_recorded',
        });
      }
    }
  }

  function handleRemoveDonor(donorId: string) {
    if (isCloudSynced && user) {
      void deleteDonorCloud(user.uid, donorId).catch((err) => {
        setStatusError(
          err instanceof Error ? err.message : 'Unable to remove donor from Firestore.'
        );
      });
      return;
    }
    setDonors((prev) => prev.filter((d) => d.id !== donorId));
  }

  function handleRemoveAllDonors() {
    if (isCloudSynced && user) {
      void deleteAllDonorsCloud(
        user.uid,
        donors.map((d) => d.id)
      ).catch((err) => {
        setStatusError(err instanceof Error ? err.message : 'Unable to clear cloud donors.');
      });
      return;
    }
    setDonors([]);
  }

  function handleRestoreSampleDonors() {
    const sample = createSampleDonors();
    if (isCloudSynced && user) {
      void seedCloudDonors(user.uid, sample).catch((err) => {
        setStatusError(err instanceof Error ? err.message : 'Unable to restore sample donors.');
      });
      return;
    }
    setDonors(sample);
  }

  function handleAddHospital(input: HospitalFormInput): Hospital {
    const hospital: Hospital = {
      id: `hosp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: input.name.trim(),
      city: input.city.trim(),
      state: input.state.trim(),
      phone: input.phone.trim(),
      bloodBankDesk: input.bloodBankDesk.trim() || undefined,
      isSample: false,
    };

    if (isCloudSynced && user) {
      void addHospitalCloud(user.uid, hospital).catch((err) => {
        setStatusError(err instanceof Error ? err.message : 'Unable to add hospital to Firestore.');
      });
    } else {
      setHospitals((prev) => [hospital, ...prev]);
    }
    return hospital;
  }

  function handleMarkRequestFulfilled(requestId: string) {
    if (isCloudSynced && user) {
      void markRequestFulfilledCloud(user.uid, requestId).catch((err) => {
        setStatusError(
          err instanceof Error ? err.message : 'Unable to mark request fulfilled in Firestore.'
        );
      });
      return;
    }

    setRequests((prev) =>
      prev.map((r) =>
        r.id === requestId && r.status === 'open'
          ? { ...r, status: 'fulfilled', fulfilledAt: new Date().toISOString() }
          : r
      )
    );
  }

  function handleAppendChatMessages(userMsg: ChatThreadMessage, modelMsg: ChatThreadMessage) {
    if (modelMsg.groundingSources && modelMsg.groundingSources.length > 0) {
      sourcesByMessageIdRef.current.set(modelMsg.id, modelMsg.groundingSources);
    }

    if (isCloudSynced && user) {
      void Promise.all([
        saveChatMessageCloud(user.uid, {
          id: userMsg.id,
          role: 'user',
          text: userMsg.text,
          modelUsed: '',
          sourcesCount: 0,
        }),
        saveChatMessageCloud(user.uid, {
          id: modelMsg.id,
          role: 'model',
          text: modelMsg.text,
          modelUsed: modelMsg.modelUsed ?? '',
          sourcesCount: modelMsg.groundingSources?.length ?? 0,
        }),
      ]).catch((err) => {
        setStatusError(err instanceof Error ? err.message : 'Unable to save chat to Firestore.');
      });
      return;
    }

    setChatMessages((prev) => [...prev, userMsg, modelMsg]);
  }

  function handleClearChat() {
    sourcesByMessageIdRef.current.clear();
    if (isCloudSynced && user) {
      void clearChatMessagesCloud(
        user.uid,
        chatMessages.map((m) => m.id)
      ).catch((err) => {
        setStatusError(err instanceof Error ? err.message : 'Unable to clear chat in Firestore.');
      });
      return;
    }
    setChatMessages([]);
  }

  function handleFindGroupFromTable(groupId: string) {
    setSelectedGroup(groupId);
    setActiveTab('find');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const openRequestsCount = useMemo(
    () => requests.filter((r) => r.status === 'open').length,
    [requests]
  );

  const activeEmergencyCount = useMemo(
    () => emergencyAlerts.filter((a) => a.status !== 'fulfilled').length,
    [emergencyAlerts]
  );

  const bannerAlert = useMemo(() => {
    if (!bannerAlertId) return null;
    return emergencyAlerts.find((a) => a.id === bannerAlertId && a.status !== 'fulfilled') ?? null;
  }, [emergencyAlerts, bannerAlertId]);

  const activeEmergencyResponses = useMemo(() => {
    if (isCloudSynced) return cloudEmergencyResponses;
    if (!selectedEmergencyAlertId) return [];
    return localEmergencyResponsesMap[selectedEmergencyAlertId] ?? [];
  }, [isCloudSynced, cloudEmergencyResponses, localEmergencyResponsesMap, selectedEmergencyAlertId]);

  const assistantContextSummary = useMemo(() => {
    const availableCount = donors.filter(
      (d) => getDonorEligibility(d.lastDonationDate).isAvailable
    ).length;
    return `${donors.length} registered donors (${availableCount} eligible now), ${hospitals.length} India hospitals, ${openRequestsCount} open blood requests, ${activeEmergencyCount} live emergency SOS broadcasts, currently inspecting ${selectedGroup}.`;
  }, [donors, hospitals.length, openRequestsCount, activeEmergencyCount, selectedGroup]);

  const knownCities = useMemo(() => {
    const set = new Set<string>();
    for (const d of donors) {
      if (d.city.trim()) set.add(d.city.trim());
    }
    for (const h of hospitals) {
      if (h.city.trim()) set.add(h.city.trim());
    }
    return Array.from(set);
  }, [donors, hospitals]);

  function handleExecuteVoiceCommand(action: VoiceCommandAction) {
    switch (action.type) {
      case 'search_blood':
        setSelectedGroup(action.bloodGroup);
        if (action.city !== undefined) setCityFilter(action.city);
        if (action.availableOnly !== undefined) setAvailableOnly(action.availableOnly);
        setActiveTab('find');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        break;
      case 'set_city':
        setCityFilter(action.city);
        setActiveTab('find');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        break;
      case 'set_available_only':
        setAvailableOnly(action.value);
        setActiveTab('find');
        break;
      case 'clear_filters':
        setCityFilter('');
        setAvailableOnly(false);
        setActiveTab('find');
        break;
      case 'navigate':
        setActiveTab(action.tab);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        break;
      case 'set_theme':
        setTheme(action.theme);
        break;
      case 'toggle_theme':
        setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
        break;
      case 'open_assistant':
        setAssistantRequestedTab(action.panel ?? 'chat');
        if (action.prompt) {
          setAssistantPendingPrompt(action.prompt);
        }
        setAssistantOpen(true);
        break;
      case 'close_assistant':
        setAssistantOpen(false);
        break;
      case 'open_eligibility':
        setActiveTab('donor');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        break;
      case 'show_help':
      case 'unknown':
        break;
    }
  }

  const voice = useVoiceCommands({
    knownCities,
    speechLang: language.speechLang,
    onExecuteAction: handleExecuteVoiceCommand,
  });

  function handleAskAssistantFromVoice(prompt: string) {
    setAssistantRequestedTab('chat');
    setAssistantPendingPrompt(prompt);
    setAssistantOpen(true);
  }

  const currentUserName =
    user?.displayName || user?.email?.split('@')[0] || myNetworkProfile?.displayName || '';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        openRequestsCount={openRequestsCount}
        activeEmergencyCount={activeEmergencyCount}
        onOpenEmergencyHub={handleOpenEmergencyHub}
        user={user}
        authLoading={authLoading}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
        personalReminder={personalReminder}
        localNotifications={localNotifications}
        onMarkLocalNotificationsRead={handleMarkLocalNotificationsRead}
        onClearLocalNotifications={handleClearLocalNotifications}
        onOpenEligibilityCalculator={handleOpenEligibilityCalculator}
        voiceListening={voice.listening}
        voiceBarOpen={voice.barOpen}
        onToggleVoiceCommand={voice.toggleFromHeader}
      />

      <EmergencyAlertBanner
        alert={bannerAlert}
        soundMuted={soundMuted}
        onToggleMute={() => setSoundMuted((prev) => !prev)}
        onOpenCallRoom={handleOpenEmergencyCallRoom}
        onDismiss={() => setBannerAlertId(null)}
      />

      <VoiceCommandBar
        open={voice.barOpen}
        listening={voice.listening}
        transcribing={voice.transcribing}
        interimTranscript={voice.interimTranscript}
        lastTranscript={voice.lastTranscript}
        lastSummary={voice.lastSummary}
        lastActionType={voice.lastActionType}
        error={voice.error}
        spokenFeedbackEnabled={voice.spokenFeedbackEnabled}
        recognitionMode={voice.recognitionMode}
        availableVoices={voice.availableVoices}
        selectedVoiceURI={voice.selectedVoiceURI}
        onSelectVoiceURI={voice.selectSpeechVoice}
        onPreviewVoice={voice.previewSpeechVoice}
        onStartListening={voice.startListening}
        onStopListening={voice.stopListening}
        onToggleSpokenFeedback={voice.toggleSpokenFeedback}
        onRunTextCommand={voice.runTextCommand}
        onAskAssistant={handleAskAssistantFromVoice}
        onClose={voice.closeBar}
      />

      <LocalNotificationToast
        toasts={activeToasts}
        onDismiss={handleDismissToast}
        onOpenCalculator={handleOpenEligibilityCalculator}
      />

      {statusError && (
        <div
          role="alert"
          className="bg-red-50 dark:bg-red-950/60 border-b border-red-200 dark:border-red-900 px-4 py-2.5 text-xs text-red-800 dark:text-red-200"
        >
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            <span>{statusError}</span>
            <button
              type="button"
              onClick={() => setStatusError(null)}
              aria-label="Dismiss error"
              className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-900"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {activeTab === 'lab3d' ? (
        <main className="flex-1 w-full">
          <Blood3DLabView selectedGroup={selectedGroup} onSelectGroup={setSelectedGroup} />
        </main>
      ) : (
        <>
          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
            {activeTab === 'find' && (
              <FindBloodView
                donors={donors}
                hospitals={hospitals}
                openRequestsCount={openRequestsCount}
                activeEmergencyCount={activeEmergencyCount}
                selectedGroup={selectedGroup}
                onSelectGroup={setSelectedGroup}
                cityFilter={cityFilter}
                onCityFilterChange={setCityFilter}
                availableOnly={availableOnly}
                onAvailableOnlyChange={setAvailableOnly}
                onCreateShortageRequest={(params) =>
                  createRequestWithNotifications(params, 'shortage_request')
                }
                onOpenEmergencyBroadcast={handleOpenEmergencyBroadcast}
                onGoToHospitals={() => setActiveTab('hospitals')}
                onGoToRegister={() => setActiveTab('donor')}
              />
            )}

            {activeTab === 'donor' && (
              <BecomeDonorView
                donors={donors}
                onAddDonor={handleAddDonor}
                onRecordDonation={handleRecordDonation}
                onRemoveDonor={handleRemoveDonor}
                onRemoveAllDonors={handleRemoveAllDonors}
                onRestoreSampleDonors={handleRestoreSampleDonors}
                onGoToHospitals={() => setActiveTab('hospitals')}
                personalReminder={personalReminder}
                notificationPermission={notificationPermission}
                onUpdatePersonalReminder={handleUpdatePersonalReminder}
                onClearPersonalReminder={handleClearPersonalReminder}
                onRequestBrowserPermission={() => void handleRequestBrowserPermission()}
                onTriggerTestNotification={handleTriggerTestNotification}
              />
            )}

            {activeTab === 'groups' && (
              <BloodGroupsView
                donors={donors}
                onFindGroup={handleFindGroupFromTable}
                onGoToRegister={() => setActiveTab('donor')}
              />
            )}

            {activeTab === 'hospitals' && (
              <HospitalsView
                hospitals={hospitals}
                requests={requests}
                notifications={notifications}
                selectedGroup={selectedGroup}
                onAddHospital={handleAddHospital}
                onCreateRequest={(params) =>
                  createRequestWithNotifications(params, 'hospital_request')
                }
                onMarkRequestFulfilled={handleMarkRequestFulfilled}
                onOpenEmergencyBroadcast={handleOpenEmergencyBroadcast}
              />
            )}
          </main>

          <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 mt-12">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <p>
                {t('brandName')} —{' '}
                {isCloudSynced
                  ? 'Synced with Firebase Cloud Firestore.'
                  : 'Stored locally in this browser (sign in to sync live across devices).'}
                {' '}Always verify blood typing and cross-matching at a licensed hospital blood bank
                before transfusion.
              </p>
              <p className="font-mono tabular-nums whitespace-nowrap shrink-0">
                25 blood groups · 90-day eligibility rule
              </p>
            </div>
          </footer>
        </>
      )}

      {/* Persistent AI Chat, Google Search & Live Voice Launcher */}
      {!assistantOpen && (
        <button
          type="button"
          onClick={() => setAssistantOpen(true)}
          data-testid="open-assistant-btn"
          aria-label="Open AI chat, Google Search, and Voice assistant"
          className={
            activeTab === 'lab3d'
              ? 'fixed top-[7.5rem] md:top-20 right-4 z-30 inline-flex items-center gap-2 px-3.5 py-2 min-h-10 text-xs font-medium text-slate-100 bg-slate-950/92 hover:bg-slate-900 border border-slate-700 rounded-xl shadow-lg transition-colors whitespace-nowrap'
              : 'fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 px-4 py-2.5 min-h-11 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-xl shadow-lg transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600'
          }
        >
          <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t('aiVoiceButton')}</span>
          <Mic className="w-3.5 h-3.5 opacity-80 shrink-0" aria-hidden="true" />
        </button>
      )}

      <EmergencyNetworkHub
        open={emergencyHubOpen}
        initialTab={emergencyHubInitialTab}
        initialDraft={emergencyDraft}
        selectedAlertId={selectedEmergencyAlertId}
        onSelectAlertId={setSelectedEmergencyAlertId}
        onClose={() => setEmergencyHubOpen(false)}
        isCloudSynced={isCloudSynced}
        currentUserId={user?.uid ?? null}
        currentUserName={currentUserName}
        onSignIn={() => void handleSignIn()}
        donors={donors}
        hospitals={hospitals}
        alerts={emergencyAlerts}
        activeResponses={activeEmergencyResponses}
        networkProfiles={networkProfiles}
        myNetworkProfile={myNetworkProfile}
        soundMuted={soundMuted}
        onToggleSoundMuted={() => setSoundMuted((prev) => !prev)}
        notificationPermission={notificationPermission}
        onRequestBrowserPermission={() => void handleRequestBrowserPermission()}
        onCreateAlert={handleCreateEmergencyAlert}
        onRespondToAlert={handleRespondToEmergencyAlert}
        onMarkAlertFulfilled={handleMarkEmergencyAlertFulfilled}
        onSaveNetworkProfile={handleSaveNetworkProfile}
      />

      <AssistantDrawer
        open={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        messages={chatMessages}
        onAppendMessages={handleAppendChatMessages}
        onClearChat={handleClearChat}
        contextSummary={assistantContextSummary}
        requestedTab={assistantRequestedTab}
        pendingPrompt={assistantPendingPrompt}
        onConsumePendingAction={() => {
          setAssistantRequestedTab(null);
          setAssistantPendingPrompt(null);
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AppContent />
    </LanguageProvider>
  );
}
