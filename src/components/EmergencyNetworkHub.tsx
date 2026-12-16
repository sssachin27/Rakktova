import {
  AlertTriangle,
  Bell,
  Building2,
  CheckCircle2,
  Clock,
  HeartHandshake,
  LogIn,
  MessageCircle,
  PhoneCall,
  Radio,
  Send,
  ShieldCheck,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BLOOD_GROUPS, MAIN_BLOOD_GROUPS, RARE_BLOOD_GROUPS } from '../data/bloodGroups';
import {
  INDIA_STATES_AND_UTS,
  NATIONAL_BLOOD_HELPLINES,
  type IndiaStateOrUT,
} from '../data/indiaLocations';
import type {
  Donor,
  EmergencyAlert,
  EmergencyCreatorRole,
  EmergencyResponderRole,
  EmergencyResponse,
  EmergencySosDraft,
  EmergencyUrgency,
  Hospital,
  NetworkProfile,
  NetworkRole,
} from '../types/blood';
import {
  buildEmergencySosBroadcastMessage,
  buildWhatsAppDirectHref,
  formatTelHref,
  matchContactsForEmergencyAlert,
} from '../utils/emergencyNetwork';
import type { BrowserNotificationPermission } from '../utils/localNotifications';

export type EmergencyHubTab = 'alerts' | 'broadcast' | 'network';

interface EmergencyNetworkHubProps {
  open: boolean;
  initialTab: EmergencyHubTab;
  initialDraft: EmergencySosDraft | null;
  selectedAlertId: string | null;
  onSelectAlertId: (id: string | null) => void;
  onClose: () => void;
  isCloudSynced: boolean;
  currentUserId: string | null;
  currentUserName: string;
  onSignIn: () => void;
  donors: Donor[];
  hospitals: Hospital[];
  alerts: EmergencyAlert[];
  activeResponses: EmergencyResponse[];
  networkProfiles: NetworkProfile[];
  myNetworkProfile: NetworkProfile | null;
  soundMuted: boolean;
  onToggleSoundMuted: () => void;
  notificationPermission: BrowserNotificationPermission;
  onRequestBrowserPermission: () => void;
  onCreateAlert: (input: {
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
  }) => EmergencyAlert;
  onRespondToAlert: (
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
  ) => void;
  onMarkAlertFulfilled: (alertId: string) => void;
  onSaveNetworkProfile: (
    profile: Omit<NetworkProfile, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ) => void;
}

function getStateOrUtByName(name: string): IndiaStateOrUT | undefined {
  const normalized = name.trim().toLowerCase();
  if (!normalized) return undefined;
  return INDIA_STATES_AND_UTS.find(
    (s) => s.name.toLowerCase() === normalized || s.code.toLowerCase() === normalized
  );
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function EmergencyNetworkHub({
  open,
  initialTab,
  initialDraft,
  selectedAlertId,
  onSelectAlertId,
  onClose,
  isCloudSynced,
  currentUserId,
  currentUserName,
  onSignIn,
  donors,
  hospitals,
  alerts,
  activeResponses,
  networkProfiles,
  myNetworkProfile,
  soundMuted,
  onToggleSoundMuted,
  notificationPermission,
  onRequestBrowserPermission,
  onCreateAlert,
  onRespondToAlert,
  onMarkAlertFulfilled,
  onSaveNetworkProfile,
}: EmergencyNetworkHubProps) {
  const [activeTab, setActiveTab] = useState<EmergencyHubTab>(initialTab);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  // Broadcast SOS form state
  const [bloodGroup, setBloodGroup] = useState<string>('O-');
  const [unitsNeeded, setUnitsNeeded] = useState<number>(2);
  const [urgency, setUrgency] = useState<EmergencyUrgency>('critical');
  const [stateName, setStateName] = useState<string>('Delhi');
  const [districtName, setDistrictName] = useState<string>('Central Delhi');
  const [hospitalName, setHospitalName] = useState<string>('');
  const [hospitalPhone, setHospitalPhone] = useState<string>('');
  const [creatorName, setCreatorName] = useState<string>(currentUserName || '');
  const [creatorRole, setCreatorRole] = useState<EmergencyCreatorRole>('patient_family');
  const [patientNote, setPatientNote] = useState<string>('');
  const [broadcastError, setBroadcastError] = useState<string | null>(null);

  // Quick responder pledge form state
  const [respondOpen, setRespondOpen] = useState(false);
  const [responderName, setResponderName] = useState<string>(
    myNetworkProfile?.displayName || currentUserName || ''
  );
  const [responderRole, setResponderRole] = useState<EmergencyResponderRole>('donor');
  const [responderBloodGroup, setResponderBloodGroup] = useState<string>(
    myNetworkProfile?.bloodGroup || 'O+'
  );
  const [responderCity, setResponderCity] = useState<string>(
    myNetworkProfile?.district || 'New Delhi'
  );
  const [responderPhone, setResponderPhone] = useState<string>(
    myNetworkProfile?.dispatchPhone || ''
  );
  const [responderEta, setResponderEta] = useState<number>(30);
  const [responderMessage, setResponderMessage] = useState<string>('');
  const [respondError, setRespondError] = useState<string | null>(null);

  // My Live Network Profile form state
  const [netDisplayName, setNetDisplayName] = useState<string>(
    myNetworkProfile?.displayName || currentUserName || ''
  );
  const [netRole, setNetRole] = useState<NetworkRole>(myNetworkProfile?.role || 'donor');
  const [netBloodGroup, setNetBloodGroup] = useState<string>(
    myNetworkProfile?.bloodGroup || 'O+'
  );
  const [netState, setNetState] = useState<string>(myNetworkProfile?.state || 'Delhi');
  const [netDistrict, setNetDistrict] = useState<string>(
    myNetworkProfile?.district || 'Central Delhi'
  );
  const [netOrg, setNetOrg] = useState<string>(myNetworkProfile?.organization || '');
  const [netPhone, setNetPhone] = useState<string>(myNetworkProfile?.dispatchPhone || '');
  const [netAvailable, setNetAvailable] = useState<boolean>(
    myNetworkProfile?.availableNow ?? true
  );
  const [netOptedIn, setNetOptedIn] = useState<boolean>(myNetworkProfile?.isOptedIn ?? true);
  const [netFilterRole, setNetFilterRole] = useState<'all' | NetworkRole>('all');
  const [netSavedMessage, setNetSavedMessage] = useState<string | null>(null);

  // Sync tab & draft when modal opens
  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setStatusFeedback(null);
    if (initialDraft) {
      if (initialDraft.bloodGroup) setBloodGroup(initialDraft.bloodGroup);
      if (initialDraft.unitsNeeded) setUnitsNeeded(initialDraft.unitsNeeded);
      if (initialDraft.urgency) setUrgency(initialDraft.urgency);
      if (initialDraft.state) {
        const matchedState = getStateOrUtByName(initialDraft.state);
        if (matchedState) {
          setStateName(matchedState.name);
          if (initialDraft.district && matchedState.districts.includes(initialDraft.district)) {
            setDistrictName(initialDraft.district);
          } else if (matchedState.districts[0]) {
            setDistrictName(matchedState.districts[0]);
          }
        }
      }
      if (initialDraft.district && !initialDraft.state) {
        setDistrictName(initialDraft.district);
      }
      if (initialDraft.hospitalName !== undefined) setHospitalName(initialDraft.hospitalName);
      if (initialDraft.hospitalPhone !== undefined) setHospitalPhone(initialDraft.hospitalPhone);
      if (initialDraft.patientNote !== undefined) setPatientNote(initialDraft.patientNote);
    }
  }, [open, initialTab, initialDraft]);

  // Keep responder / network defaults hydrated when profile loads
  useEffect(() => {
    if (myNetworkProfile) {
      setNetDisplayName(myNetworkProfile.displayName);
      setNetRole(myNetworkProfile.role);
      setNetBloodGroup(myNetworkProfile.bloodGroup);
      setNetState(myNetworkProfile.state);
      setNetDistrict(myNetworkProfile.district);
      setNetOrg(myNetworkProfile.organization);
      setNetPhone(myNetworkProfile.dispatchPhone);
      setNetAvailable(myNetworkProfile.availableNow);
      setNetOptedIn(myNetworkProfile.isOptedIn);

      if (!responderName) setResponderName(myNetworkProfile.displayName);
      if (!responderPhone) setResponderPhone(myNetworkProfile.dispatchPhone);
      if (!responderCity) setResponderCity(myNetworkProfile.district);
      setResponderBloodGroup(myNetworkProfile.bloodGroup);
    } else if (currentUserName) {
      if (!creatorName) setCreatorName(currentUserName);
      if (!responderName) setResponderName(currentUserName);
      if (!netDisplayName) setNetDisplayName(currentUserName);
    }
  }, [myNetworkProfile, currentUserName]);

  // Escape key closes modal
  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  // Auto-select first active alert if none selected
  const selectedAlert = useMemo(() => {
    if (selectedAlertId) {
      const found = alerts.find((a) => a.id === selectedAlertId);
      if (found) return found;
    }
    return alerts.find((a) => a.status !== 'fulfilled') ?? alerts[0] ?? null;
  }, [alerts, selectedAlertId]);

  useEffect(() => {
    if (open && selectedAlert && selectedAlert.id !== selectedAlertId) {
      onSelectAlertId(selectedAlert.id);
    }
  }, [open, selectedAlert, selectedAlertId, onSelectAlertId]);

  const activeAlertsCount = useMemo(
    () => alerts.filter((a) => a.status !== 'fulfilled').length,
    [alerts]
  );

  const selectedStateEntry = useMemo(
    () => getStateOrUtByName(stateName) ?? INDIA_STATES_AND_UTS[0],
    [stateName]
  );

  const netStateEntry = useMemo(
    () => getStateOrUtByName(netState) ?? INDIA_STATES_AND_UTS[0],
    [netState]
  );

  const matchedContacts = useMemo(() => {
    if (!selectedAlert) return { compatibleDonors: [], connectedHospitals: [] };
    return matchContactsForEmergencyAlert(selectedAlert, donors, networkProfiles);
  }, [selectedAlert, donors, networkProfiles]);

  const filteredNetworkProfiles = useMemo(() => {
    if (netFilterRole === 'all') return networkProfiles;
    return networkProfiles.filter((p) => p.role === netFilterRole);
  }, [networkProfiles, netFilterRole]);

  if (!open) return null;

  function handleQuickPickHospital(hospitalId: string) {
    const found = hospitals.find((h) => h.id === hospitalId);
    if (!found) return;
    setHospitalName(found.name);
    setHospitalPhone(found.phone);
    const matchedState = getStateOrUtByName(found.state);
    if (matchedState) {
      setStateName(matchedState.name);
      const matchedDist = matchedState.districts.find(
        (d) => d.toLowerCase() === found.city.toLowerCase() || d.toLowerCase().includes(found.city.toLowerCase())
      );
      setDistrictName(matchedDist ?? matchedState.districts[0] ?? found.city);
    } else {
      setDistrictName(found.city);
    }
  }

  function handleBroadcastSubmit(e: FormEvent) {
    e.preventDefault();
    setBroadcastError(null);

    if (hospitalName.trim().length < 2) {
      setBroadcastError('Please enter the hospital or blood bank name.');
      return;
    }
    const cleanPhone = hospitalPhone.replace(/[^0-9+\-\s]/g, '').trim();
    if (cleanPhone.length < 3) {
      setBroadcastError('Please enter a valid hospital phone or emergency helpline number.');
      return;
    }
    const cleanCreator = (creatorName.trim() || currentUserName || 'Patient Coordinator').slice(0, 80);
    if (cleanCreator.length < 2) {
      setBroadcastError('Please enter your name or coordinator label.');
      return;
    }

    const created = onCreateAlert({
      creatorName: cleanCreator,
      creatorRole,
      bloodGroup,
      unitsNeeded,
      urgency,
      state: stateName,
      district: districtName,
      hospitalName: hospitalName.trim(),
      hospitalPhone: cleanPhone,
      patientNote: patientNote.trim(),
    });

    onSelectAlertId(created.id);
    setActiveTab('alerts');
    setPatientNote('');
    setStatusFeedback(
      `Emergency SOS broadcast live for ${created.bloodGroup} (${created.unitsNeeded}u) at ${created.hospitalName}. Compatible donors and connected hospitals have been notified — call directly below.`
    );
  }

  function handleRespondSubmit(e: FormEvent) {
    e.preventDefault();
    setRespondError(null);
    if (!selectedAlert) return;

    const cleanName = responderName.trim();
    if (cleanName.length < 2) {
      setRespondError('Please enter your name or hospital blood bank name.');
      return;
    }
    const cleanPhone = responderPhone.replace(/[^0-9+\-\s]/g, '').trim();
    if (cleanPhone.length < 7) {
      setRespondError('Please enter a valid callback phone number (at least 7 digits).');
      return;
    }

    onRespondToAlert(selectedAlert.id, {
      responderName: cleanName,
      responderRole,
      donorBloodGroup: responderBloodGroup,
      city: responderCity.trim() || selectedAlert.district,
      callbackPhone: cleanPhone,
      etaMinutes: responderEta,
      message: responderMessage.trim(),
    });

    setRespondOpen(false);
    setResponderMessage('');
    setStatusFeedback(
      `Your emergency response was sent live to ${selectedAlert.hospitalName} and the patient coordinator.`
    );
  }

  function handleSaveProfileSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanName = netDisplayName.trim() || currentUserName || 'Network Member';
    onSaveNetworkProfile({
      displayName: cleanName,
      role: netRole,
      bloodGroup: netBloodGroup,
      state: netState,
      district: netDistrict,
      organization: netOrg.trim(),
      dispatchPhone: netPhone.trim(),
      availableNow: netAvailable,
      isOptedIn: netOptedIn,
    });
    setNetSavedMessage(
      isCloudSynced
        ? 'Connected to the live cross-device emergency blood network.'
        : 'Saved locally on this device. Sign in with Google to interconnect live across all devices.'
    );
  }

  const sosShareMessage = selectedAlert ? buildEmergencySosBroadcastMessage(selectedAlert) : '';
  const isCreatorOfSelected = Boolean(
    selectedAlert &&
      (selectedAlert.creatorId === currentUserId ||
        (!isCloudSynced && selectedAlert.creatorId === 'local-user'))
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Emergency Blood Dispatch and Interconnected Network"
      data-testid="emergency-network-hub"
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50">
                  Emergency Blood Dispatch &amp; Live Network
                </h2>
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-mono font-semibold px-2 py-0.5 rounded ${
                    isCloudSynced
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
                      : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900'
                  }`}
                >
                  {isCloudSynced ? 'Live Cloud Network' : 'Local Mode'}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Real-time emergency notifications, direct calling to donors &amp; hospitals, and live pledges across all 28 states &amp; 8 UTs.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {notificationPermission === 'default' && (
              <button
                type="button"
                onClick={onRequestBrowserPermission}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                <Bell className="w-3.5 h-3.5 text-red-600" aria-hidden="true" />
                Enable OS Alerts
              </button>
            )}
            <button
              type="button"
              onClick={onToggleSoundMuted}
              title={soundMuted ? 'Unmute alert chime' : 'Mute alert chime'}
              aria-label={soundMuted ? 'Unmute emergency alert chime' : 'Mute emergency alert chime'}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
            >
              {soundMuted ? (
                <VolumeX className="w-4 h-4 text-slate-400" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4 text-red-600" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{soundMuted ? 'Muted' : 'Chime On'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close emergency network hub"
              className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Cloud interconnect banner for guest users */}
        {!isCloudSynced && (
          <div className="px-4 sm:px-6 py-2.5 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900/60 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
            <span>
              Sign in with Google to broadcast emergency blood alerts live to all signed-in donors, patients, and hospitals in real time.
            </span>
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-white bg-slate-900 dark:bg-amber-500 dark:text-slate-950 hover:bg-slate-800 rounded-lg whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              Sign in to Interconnect Live
            </button>
          </div>
        )}

        {/* Sub-navigation Tabs */}
        <div className="px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-4 sm:gap-6 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('alerts')}
            data-testid="emergency-tab-alerts"
            className={`relative py-3.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'alerts'
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Live Call Room &amp; Alerts
            <span className="ml-1.5 font-mono text-xs tabular-nums">({activeAlertsCount})</span>
            {activeTab === 'alerts' && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-red-600 dark:bg-red-500" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('broadcast')}
            data-testid="emergency-tab-broadcast"
            className={`relative py-3.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'broadcast'
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Broadcast Emergency SOS
            {activeTab === 'broadcast' && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-red-600 dark:bg-red-500" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('network')}
            data-testid="emergency-tab-network"
            className={`relative py-3.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'network'
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Connected Donors &amp; Hospitals
            <span className="ml-1.5 font-mono text-xs tabular-nums">({networkProfiles.length})</span>
            {activeTab === 'network' && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-red-600 dark:bg-red-500" />
            )}
          </button>
        </div>

        {/* Status feedback */}
        {statusFeedback && (
          <div className="mx-4 sm:mx-6 mt-3 px-4 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              {statusFeedback}
            </span>
            <button
              type="button"
              onClick={() => setStatusFeedback(null)}
              className="p-1 hover:bg-emerald-100 dark:hover:bg-emerald-900 rounded"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Main Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {/* TAB 1: LIVE EMERGENCY CALL ROOM & ALERTS */}
          {activeTab === 'alerts' && (
            <div className="space-y-5">
              {alerts.length === 0 ? (
                <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-8 text-center space-y-3">
                  <div className="w-12 h-12 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
                    <AlertTriangle className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                    No active emergency blood broadcasts yet
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                    When a patient needs any of the 25 blood groups urgently, broadcast an SOS to notify compatible donors and call nearby hospitals immediately.
                  </p>
                  <div className="pt-1 flex flex-wrap justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setActiveTab('broadcast')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
                    >
                      <Send className="w-4 h-4" aria-hidden="true" />
                      Broadcast Emergency SOS
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('network')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg"
                    >
                      <Users className="w-4 h-4" aria-hidden="true" />
                      Join Live Network
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Left: Alert List */}
                  <div className="lg:col-span-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Emergency Feed ({alerts.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('broadcast')}
                        className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline"
                      >
                        + New SOS
                      </button>
                    </div>
                    <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
                      {alerts.map((item) => {
                        const isSelected = selectedAlert?.id === item.id;
                        const isFulfilled = item.status === 'fulfilled';
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onSelectAlertId(item.id)}
                            className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                              isSelected
                                ? 'border-red-600 bg-red-50/70 dark:bg-red-950/30 dark:border-red-500'
                                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 hover:border-slate-300 dark:hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`font-mono text-sm font-bold px-2 py-0.5 rounded ${
                                    isFulfilled
                                      ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                                      : 'bg-red-600 text-white'
                                  }`}
                                >
                                  {item.bloodGroup}
                                </span>
                                <span className="text-xs font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                                  {item.unitsNeeded}u
                                </span>
                              </div>
                              <span
                                className={`text-[10px] font-mono font-semibold uppercase px-1.5 py-0.5 rounded ${
                                  isFulfilled
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                                    : item.urgency === 'critical'
                                      ? 'bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300'
                                      : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                                }`}
                              >
                                {isFulfilled ? 'Fulfilled' : item.urgency}
                              </span>
                            </div>
                            <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {item.hospitalName}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                              {item.district}, {item.state}
                            </p>
                            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                              <span>{item.responsesCount} responding</span>
                              <span>{formatRelativeTime(item.createdAt)}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right: Direct Call & Response Room */}
                  {selectedAlert && (
                    <div className="lg:col-span-8 space-y-5">
                      {/* Alert Summary & Primary Hospital Call Card */}
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 sm:p-5 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-lg font-bold px-2.5 py-1 rounded-lg bg-red-600 text-white">
                                {selectedAlert.bloodGroup}
                              </span>
                              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {selectedAlert.unitsNeeded} unit
                                {selectedAlert.unitsNeeded > 1 ? 's' : ''} needed
                              </span>
                              <span className="text-xs font-mono uppercase px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                {selectedAlert.status}
                              </span>
                            </div>
                            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50">
                              {selectedAlert.hospitalName}
                            </h3>
                            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                              {selectedAlert.district}, {selectedAlert.state} · Posted by{' '}
                              <span className="font-medium text-slate-800 dark:text-slate-200">
                                {selectedAlert.creatorName}
                              </span>{' '}
                              ({formatRelativeTime(selectedAlert.createdAt)})
                            </p>
                          </div>

                          {selectedAlert.status !== 'fulfilled' && isCreatorOfSelected && (
                            <button
                              type="button"
                              onClick={() => onMarkAlertFulfilled(selectedAlert.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 hover:bg-emerald-100 rounded-lg"
                            >
                              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                              Mark Fulfilled
                            </button>
                          )}
                        </div>

                        {selectedAlert.patientNote && (
                          <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2.5">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              Ward / Note:{' '}
                            </span>
                            {selectedAlert.patientNote}
                          </div>
                        )}

                        {/* Immediate Direct Action Bar */}
                        <div className="flex flex-wrap items-center gap-2.5 pt-1">
                          <a
                            href={formatTelHref(selectedAlert.hospitalPhone)}
                            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-11 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
                          >
                            <PhoneCall className="w-4 h-4 shrink-0" aria-hidden="true" />
                            Call Hospital ({selectedAlert.hospitalPhone})
                          </a>

                          {selectedAlert.status !== 'fulfilled' && (
                            <button
                              type="button"
                              onClick={() => setRespondOpen((prev) => !prev)}
                              data-testid="toggle-respond-form-btn"
                              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-11 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors"
                            >
                              <HeartHandshake className="w-4 h-4 shrink-0" aria-hidden="true" />
                              {respondOpen ? 'Hide Response Form' : 'I Can Donate / Supply Blood'}
                            </button>
                          )}

                          <a
                            href={buildWhatsAppDirectHref('', sosShareMessage)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-11 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                          >
                            <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                            Share SOS on WhatsApp
                          </a>
                        </div>

                        {/* Inline Responder Pledge Form */}
                        {respondOpen && selectedAlert.status !== 'fulfilled' && (
                          <form
                            onSubmit={handleRespondSubmit}
                            data-testid="emergency-respond-form"
                            className="mt-3 p-4 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900 space-y-3"
                          >
                            <div className="flex items-center justify-between">
                              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                                Respond Live to {selectedAlert.hospitalName}
                              </h4>
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                Shares your callback number with the coordinator
                              </span>
                            </div>

                            {respondError && (
                              <p className="text-xs text-red-600 dark:text-red-400 font-medium">
                                {respondError}
                              </p>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <label className="block space-y-1">
                                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                                  Your Name / Blood Bank
                                </span>
                                <input
                                  type="text"
                                  required
                                  value={responderName}
                                  onChange={(e) => setResponderName(e.target.value)}
                                  placeholder="e.g. Aarav Sharma or City Blood Bank"
                                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                                />
                              </label>

                              <label className="block space-y-1">
                                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                                  Responding As
                                </span>
                                <select
                                  value={responderRole}
                                  onChange={(e) =>
                                    setResponderRole(e.target.value as EmergencyResponderRole)
                                  }
                                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                                >
                                  <option value="donor">Verified Blood Donor</option>
                                  <option value="hospital">Hospital Blood Bank (Units Available)</option>
                                  <option value="volunteer">Volunteer / Coordinator</option>
                                </select>
                              </label>

                              <label className="block space-y-1">
                                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                                  Your Blood Group / Available Stock
                                </span>
                                <select
                                  value={responderBloodGroup}
                                  onChange={(e) => setResponderBloodGroup(e.target.value)}
                                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                                >
                                  {BLOOD_GROUPS.map((g) => (
                                    <option key={g.id} value={g.id}>
                                      {g.label}
                                    </option>
                                  ))}
                                </select>
                              </label>

                              <label className="block space-y-1">
                                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                                  Direct Callback Phone
                                </span>
                                <input
                                  type="tel"
                                  required
                                  value={responderPhone}
                                  onChange={(e) => setResponderPhone(e.target.value)}
                                  placeholder="+91 98XXXXXXXX"
                                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                                />
                              </label>

                              <label className="block space-y-1">
                                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                                  Your City / District
                                </span>
                                <input
                                  type="text"
                                  value={responderCity}
                                  onChange={(e) => setResponderCity(e.target.value)}
                                  placeholder={selectedAlert.district}
                                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                                />
                              </label>

                              <label className="block space-y-1">
                                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                                  Estimated Arrival (Minutes)
                                </span>
                                <input
                                  type="number"
                                  min={5}
                                  max={360}
                                  value={responderEta}
                                  onChange={(e) => setResponderEta(Number(e.target.value) || 30)}
                                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                                />
                              </label>
                            </div>

                            <label className="block space-y-1">
                              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                                Message (Optional)
                              </span>
                              <input
                                type="text"
                                maxLength={240}
                                value={responderMessage}
                                onChange={(e) => setResponderMessage(e.target.value)}
                                placeholder="e.g. Heading to blood bank gate now, 2 units cross-matched ready"
                                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                              />
                            </label>

                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setRespondOpen(false)}
                                className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                data-testid="submit-emergency-response-btn"
                                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                Confirm &amp; Notify Coordinator
                              </button>
                            </div>
                          </form>
                        )}
                      </div>

                      {/* Live Responding Donors & Hospitals */}
                      <div className="space-y-2.5">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <HeartHandshake className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                          Live Responding Donors &amp; Hospitals ({activeResponses.length})
                        </h4>
                        {activeResponses.length === 0 ? (
                          <p className="text-xs text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 bg-white dark:bg-slate-950">
                            Waiting for live pledges. Call matched compatible donors or connected hospital blood banks directly below.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {activeResponses.map((resp) => (
                              <div
                                key={resp.id}
                                className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-2"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                      {resp.responderName}
                                    </p>
                                    <p className="text-xs text-slate-600 dark:text-slate-400">
                                      {resp.responderRole === 'hospital'
                                        ? 'Hospital Blood Bank'
                                        : resp.responderRole === 'volunteer'
                                          ? 'Volunteer'
                                          : 'Blood Donor'}{' '}
                                      · {resp.city}
                                    </p>
                                  </div>
                                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-emerald-600 text-white">
                                    {resp.donorBloodGroup}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300 font-mono">
                                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                  ETA ~{resp.etaMinutes} min
                                </div>
                                {resp.message && (
                                  <p className="text-xs text-slate-700 dark:text-slate-300">
                                    {resp.message}
                                  </p>
                                )}
                                <div className="flex items-center gap-2 pt-1">
                                  <a
                                    href={formatTelHref(resp.callbackPhone)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                                  >
                                    <PhoneCall className="w-3.5 h-3.5" aria-hidden="true" />
                                    Call {resp.callbackPhone}
                                  </a>
                                  <a
                                    href={buildWhatsAppDirectHref(resp.callbackPhone, sosShareMessage)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                                  >
                                    WhatsApp
                                  </a>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Compatible Donors Ready to Call */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Call Compatible Donors ({matchedContacts.compatibleDonors.length})
                          </h4>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            Sorted by availability, district proximity &amp; exact match
                          </span>
                        </div>

                        {matchedContacts.compatibleDonors.length === 0 ? (
                          <p className="text-xs text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3">
                            No locally registered compatible donors found for {selectedAlert.bloodGroup}. Use WhatsApp SOS broadcast or call national blood helplines below.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
                            {matchedContacts.compatibleDonors.slice(0, 12).map((contact) => (
                              <div
                                key={contact.id}
                                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex flex-col justify-between gap-2"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                      {contact.name}
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                      {contact.location}
                                      {contact.source === 'network_donor' ? ' · Live Network' : ''}
                                    </p>
                                  </div>
                                  <div className="flex flex-col items-end gap-1 shrink-0">
                                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900">
                                      {contact.bloodGroup}
                                    </span>
                                    <span
                                      className={`text-[10px] font-medium ${
                                        contact.isAvailableNow
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-amber-600 dark:text-amber-400'
                                      }`}
                                    >
                                      {contact.isAvailableNow ? 'Eligible now' : '90-day cooldown'}
                                    </span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <a
                                    href={formatTelHref(contact.phone)}
                                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-red-600 hover:bg-slate-800 dark:hover:bg-red-700 rounded-lg"
                                  >
                                    <PhoneCall className="w-3.5 h-3.5" aria-hidden="true" />
                                    Call Donor
                                  </a>
                                  <a
                                    href={buildWhatsAppDirectHref(contact.phone, sosShareMessage)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 hover:bg-emerald-100 rounded-lg"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                    Alert
                                  </a>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Connected Hospitals + National Helplines */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3.5 space-y-2">
                          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                            <Building2 className="w-3.5 h-3.5 text-red-600" aria-hidden="true" />
                            Connected Hospital Desks ({matchedContacts.connectedHospitals.length})
                          </h4>
                          {matchedContacts.connectedHospitals.length === 0 ? (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Hospitals joining the Live Network tab appear here for 1-tap blood bank dispatch calling.
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {matchedContacts.connectedHospitals.slice(0, 4).map((hosp) => (
                                <div
                                  key={hosp.id}
                                  className="flex items-center justify-between gap-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                      {hosp.name}
                                    </p>
                                    <p className="text-slate-500 dark:text-slate-400 truncate">
                                      {hosp.location}
                                    </p>
                                  </div>
                                  <a
                                    href={formatTelHref(hosp.phone)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg shrink-0"
                                  >
                                    <PhoneCall className="w-3 h-3" aria-hidden="true" />
                                    Call
                                  </a>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3.5 space-y-2">
                          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            India 24×7 Emergency Helplines
                          </h4>
                          <div className="grid grid-cols-2 gap-2">
                            {NATIONAL_BLOOD_HELPLINES.map((line) => (
                              <a
                                key={line.number}
                                href={`tel:${line.number}`}
                                className="flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-red-400 dark:hover:border-red-700 text-xs transition-colors"
                              >
                                <span className="truncate text-slate-700 dark:text-slate-300 font-medium">
                                  {line.label.replace('Helpline', '').trim()}
                                </span>
                                <span className="font-mono font-bold text-red-600 dark:text-red-400 shrink-0">
                                  {line.number}
                                </span>
                              </a>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: BROADCAST EMERGENCY SOS */}
          {activeTab === 'broadcast' && (
            <form
              onSubmit={handleBroadcastSubmit}
              data-testid="emergency-broadcast-form"
              className="max-w-3xl mx-auto space-y-5"
            >
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                  Broadcast Urgent Patient Blood Requirement
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Instantly alerts all connected users, compatible donors, and hospital blood banks across India with 1-tap calling.
                </p>
              </div>

              {broadcastError && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 font-medium">
                  {broadcastError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Blood Group Needed (All 25)
                  </span>
                  <select
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value)}
                    data-testid="sos-blood-group-select"
                    className="w-full px-3 py-2.5 text-sm font-mono font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <optgroup label="Main ABO & Rh Blood Groups">
                      {MAIN_BLOOD_GROUPS.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.label}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Rare Blood Groups">
                      {RARE_BLOOD_GROUPS.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.label}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Units Needed
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={unitsNeeded}
                    onChange={(e) =>
                      setUnitsNeeded(Math.max(1, Math.min(10, Number(e.target.value) || 1)))
                    }
                    className="w-full px-3 py-2.5 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Urgency Level
                  </span>
                  <select
                    value={urgency}
                    onChange={(e) => setUrgency(e.target.value as EmergencyUrgency)}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="critical">Critical — Immediate (ICU / Trauma)</option>
                    <option value="urgent">Urgent — Within 6 Hours</option>
                    <option value="standard">Scheduled — Within 24 Hours</option>
                  </select>
                </label>
              </div>

              {/* Quick-fill from hospital directory */}
              {hospitals.length > 0 && (
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Quick-Fill From Registered Hospitals (Optional)
                  </span>
                  <select
                    defaultValue=""
                    onChange={(e) => handleQuickPickHospital(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="">— Select a hospital to auto-fill details —</option>
                    {hospitals.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name} ({h.city}, {h.state}) — {h.phone}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    State / Union Territory (All 28 + 8)
                  </span>
                  <select
                    value={stateName}
                    onChange={(e) => {
                      const nextState = e.target.value;
                      setStateName(nextState);
                      const entry = getStateOrUtByName(nextState);
                      if (entry && entry.districts[0]) {
                        setDistrictName(entry.districts[0]);
                      }
                    }}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    {INDIA_STATES_AND_UTS.map((s) => (
                      <option key={s.code} value={s.name}>
                        {s.name} ({s.type === 'ut' ? 'UT' : 'State'})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    District ({selectedStateEntry.districts.length} districts)
                  </span>
                  <select
                    value={districtName}
                    onChange={(e) => setDistrictName(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    {selectedStateEntry.districts.map((dist) => (
                      <option key={dist} value={dist}>
                        {dist}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Hospital / Blood Bank Name
                  </span>
                  <input
                    type="text"
                    required
                    value={hospitalName}
                    onChange={(e) => setHospitalName(e.target.value)}
                    data-testid="sos-hospital-name-input"
                    placeholder="e.g. AIIMS New Delhi Blood Bank"
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Hospital / Blood Bank Call Number
                  </span>
                  <input
                    type="tel"
                    required
                    value={hospitalPhone}
                    onChange={(e) => setHospitalPhone(e.target.value)}
                    data-testid="sos-hospital-phone-input"
                    placeholder="e.g. +91 11 2658 8500"
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Your Name / Coordinator
                  </span>
                  <input
                    type="text"
                    required
                    value={creatorName}
                    onChange={(e) => setCreatorName(e.target.value)}
                    data-testid="sos-creator-name-input"
                    placeholder="e.g. Dr. Mehta or Patient Attendant"
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Posted By
                  </span>
                  <select
                    value={creatorRole}
                    onChange={(e) => setCreatorRole(e.target.value as EmergencyCreatorRole)}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="patient_family">Patient / Family Attendant</option>
                    <option value="hospital">Hospital Blood Bank Staff</option>
                    <option value="donor">Donor / Volunteer Coordinator</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Ward / Component Note (Optional — avoid private medical IDs)
                </span>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={patientNote}
                  onChange={(e) => setPatientNote(e.target.value)}
                  placeholder="e.g. ICU Bed 4, Packed RBC / Platelets required urgently. Ask for Blood Bank Counter 2."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Alerts all connected devices immediately &amp; opens direct donor + hospital calling.
                </p>
                <button
                  type="submit"
                  data-testid="submit-emergency-sos-btn"
                  className="inline-flex items-center gap-2 px-5 py-2.5 min-h-11 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg shadow-sm"
                >
                  <Radio className="w-4 h-4" aria-hidden="true" />
                  Broadcast Emergency SOS Now
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: LIVE CONNECTED NETWORK (DONORS, HOSPITALS & USERS) */}
          {activeTab === 'network' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Opt-in Profile Form */}
              <form
                onSubmit={handleSaveProfileSubmit}
                data-testid="network-profile-form"
                className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 sm:p-5 space-y-3.5 h-fit"
              >
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-red-600" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                    Your Live Network Presence
                  </h3>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Opt in as a Blood Donor, Hospital Blood Bank, or Patient Coordinator so others can alert and call you during emergencies.
                </p>

                {netSavedMessage && (
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 px-3 py-2 rounded-lg">
                    {netSavedMessage}
                  </p>
                )}

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Display Name
                  </span>
                  <input
                    type="text"
                    required
                    value={netDisplayName}
                    onChange={(e) => setNetDisplayName(e.target.value)}
                    placeholder="Your name or hospital coordinator"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Network Role
                    </span>
                    <select
                      value={netRole}
                      onChange={(e) => setNetRole(e.target.value as NetworkRole)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    >
                      <option value="donor">Blood Donor</option>
                      <option value="hospital">Hospital Blood Bank</option>
                      <option value="patient">Patient / Coordinator</option>
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Blood Group
                    </span>
                    <select
                      value={netBloodGroup}
                      onChange={(e) => setNetBloodGroup(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    >
                      {BLOOD_GROUPS.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      State / UT
                    </span>
                    <select
                      value={netState}
                      onChange={(e) => {
                        setNetState(e.target.value);
                        const entry = getStateOrUtByName(e.target.value);
                        if (entry && entry.districts[0]) setNetDistrict(entry.districts[0]);
                      }}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    >
                      {INDIA_STATES_AND_UTS.map((s) => (
                        <option key={s.code} value={s.name}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      District
                    </span>
                    <select
                      value={netDistrict}
                      onChange={(e) => setNetDistrict(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    >
                      {netStateEntry.districts.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Hospital / Organization (Optional)
                  </span>
                  <input
                    type="text"
                    value={netOrg}
                    onChange={(e) => setNetOrg(e.target.value)}
                    placeholder="e.g. Red Cross Blood Centre"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Emergency Call Phone (Shown only when opted in)
                  </span>
                  <input
                    type="tel"
                    value={netPhone}
                    onChange={(e) => setNetPhone(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </label>

                <div className="space-y-2 pt-1">
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={netAvailable}
                      onChange={(e) => setNetAvailable(e.target.checked)}
                      className="rounded border-slate-300 text-red-600 focus:ring-red-600"
                    />
                    Available now for emergency donation / blood bank dispatch
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={netOptedIn}
                      onChange={(e) => setNetOptedIn(e.target.checked)}
                      className="rounded border-slate-300 text-red-600 focus:ring-red-600"
                    />
                    Opt in to live interconnected emergency directory
                  </label>
                </div>

                <button
                  type="submit"
                  data-testid="save-network-profile-btn"
                  className="w-full py-2.5 text-sm font-semibold text-white bg-slate-900 dark:bg-red-600 hover:bg-slate-800 dark:hover:bg-red-700 rounded-lg"
                >
                  Save &amp; Connect Live
                </button>
              </form>

              {/* Connected Directory */}
              <div className="lg:col-span-7 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                    Interconnected Members ({filteredNetworkProfiles.length})
                  </h3>
                  <div className="flex items-center gap-1.5 text-xs">
                    {(['all', 'donor', 'hospital', 'patient'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setNetFilterRole(r)}
                        className={`px-2.5 py-1 rounded-lg font-medium border transition-colors ${
                          netFilterRole === r
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        {r === 'all'
                          ? 'All'
                          : r === 'donor'
                            ? 'Donors'
                            : r === 'hospital'
                              ? 'Hospitals'
                              : 'Patients'}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredNetworkProfiles.length === 0 ? (
                  <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    No opted-in members match this filter yet. Save your Live Network Presence on the left to connect your donor or hospital profile.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[58vh] overflow-y-auto pr-1">
                    {filteredNetworkProfiles.map((member) => (
                      <div
                        key={member.id}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {member.displayName}
                            </p>
                            {member.organization && (
                              <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                                {member.organization}
                              </p>
                            )}
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {member.district}, {member.state}
                            </p>
                          </div>
                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900">
                              {member.bloodGroup}
                            </span>
                            <span className="text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400">
                              {member.role}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span
                            className={`text-[11px] font-medium ${
                              member.availableNow
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-400'
                            }`}
                          >
                            {member.availableNow ? 'Available now' : 'Standby'}
                          </span>
                          {member.dispatchPhone && (
                            <a
                              href={formatTelHref(member.dispatchPhone)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
                            >
                              <PhoneCall className="w-3.5 h-3.5" aria-hidden="true" />
                              Call
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
