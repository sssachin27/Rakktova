import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  MessageCircle,
  Phone,
  Plus,
  Radio,
  Search,
} from 'lucide-react';
import { BLOOD_GROUP_MAP, MAIN_BLOOD_GROUPS, RARE_BLOOD_GROUPS } from '../data/bloodGroups';
import { useLanguage } from '../i18n/LanguageContext';
import type {
  BloodRequest,
  DonorNotification,
  EmergencySosDraft,
  Hospital,
  RequestUrgency,
} from '../types/blood';
import {
  buildTelUrl,
  buildWhatsAppUrl,
  formatDisplayDate,
  formatPhoneDisplay,
  validateHospitalInput,
  type HospitalFormInput,
} from '../utils/bloodLogic';

interface HospitalsViewProps {
  hospitals: Hospital[];
  requests: BloodRequest[];
  notifications: DonorNotification[];
  selectedGroup: string;
  preselectedHospitalId?: string | null;
  onAddHospital: (input: HospitalFormInput) => Hospital;
  onCreateRequest: (params: {
    hospitalId: string;
    bloodGroup: string;
    unitsNeeded: number;
    patientReference: string;
    urgency: RequestUrgency;
    notes: string;
  }) => { request: BloodRequest; notifiedCount: number };
  onMarkRequestFulfilled: (requestId: string) => void;
  onOpenEmergencyBroadcast: (draft?: EmergencySosDraft) => void;
}

const INITIAL_HOSPITAL_FORM: HospitalFormInput = {
  name: '',
  city: '',
  state: '',
  phone: '',
  bloodBankDesk: '',
};

function formatDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function HospitalsView({
  hospitals,
  requests,
  notifications,
  selectedGroup,
  preselectedHospitalId,
  onAddHospital,
  onCreateRequest,
  onMarkRequestFulfilled,
  onOpenEmergencyBroadcast,
}: HospitalsViewProps) {
  const { t } = useLanguage();
  const requestFormRef = useRef<HTMLElement | null>(null);

  // Blood request form state
  const [reqHospitalId, setReqHospitalId] = useState(
    preselectedHospitalId ?? hospitals[0]?.id ?? ''
  );
  const [reqBloodGroup, setReqBloodGroup] = useState(selectedGroup || 'O-');
  const [reqUnits, setReqUnits] = useState('1');
  const [reqPatientRef, setReqPatientRef] = useState('');
  const [reqUrgency, setReqUrgency] = useState<RequestUrgency>('urgent');
  const [reqNotes, setReqNotes] = useState('');
  const [reqFeedback, setReqFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (preselectedHospitalId) {
      setReqHospitalId(preselectedHospitalId);
    }
  }, [preselectedHospitalId]);

  // Request list filter
  const [requestFilter, setRequestFilter] = useState<'all' | 'open' | 'fulfilled'>('all');

  // Hospital directory search & add form
  const [hospitalQuery, setHospitalQuery] = useState('');
  const [hospitalForm, setHospitalForm] = useState<HospitalFormInput>(INITIAL_HOSPITAL_FORM);
  const [hospitalErrors, setHospitalErrors] = useState<
    Partial<Record<keyof HospitalFormInput, string>>
  >({});
  const [hospitalAddedMsg, setHospitalAddedMsg] = useState<string | null>(null);

  // Copy feedback for notifications
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const effectiveReqHospitalId = hospitals.some((h) => h.id === reqHospitalId)
    ? reqHospitalId
    : (hospitals[0]?.id ?? '');

  const filteredRequests = useMemo(() => {
    return requests
      .filter((r) => (requestFilter === 'all' ? true : r.status === requestFilter))
      .slice()
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [requests, requestFilter]);

  const filteredHospitals = useMemo(() => {
    const q = hospitalQuery.trim().toLowerCase();
    if (!q) return hospitals;
    return hospitals.filter(
      (h) =>
        h.name.toLowerCase().includes(q) ||
        h.city.toLowerCase().includes(q) ||
        h.state.toLowerCase().includes(q)
    );
  }, [hospitals, hospitalQuery]);

  const openRequestsCount = useMemo(
    () => requests.filter((r) => r.status === 'open').length,
    [requests]
  );

  function handleSubmitRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!effectiveReqHospitalId) return;
    const units = Math.max(1, Math.min(10, parseInt(reqUnits, 10) || 1));
    const { request, notifiedCount } = onCreateRequest({
      hospitalId: effectiveReqHospitalId,
      bloodGroup: reqBloodGroup,
      unitsNeeded: units,
      patientReference: reqPatientRef.trim(),
      urgency: reqUrgency,
      notes: reqNotes.trim(),
    });
    setReqFeedback(
      `Request created for ${request.bloodGroup} (${request.unitsNeeded} unit${request.unitsNeeded === 1 ? '' : 's'}) at ${request.hospitalName}. ${
        notifiedCount > 0
          ? `${notifiedCount} compatible donor${notifiedCount === 1 ? '' : 's'} notified below.`
          : 'No compatible donors registered yet; matching donors who register later will be notified automatically.'
      }`
    );
    setReqPatientRef('');
    setReqNotes('');
  }

  function handleAddHospital(e: React.FormEvent) {
    e.preventDefault();
    const validation = validateHospitalInput(hospitalForm, hospitals);
    if (!validation.valid) {
      setHospitalErrors(validation.errors);
      setHospitalAddedMsg(null);
      return;
    }
    const created = onAddHospital(hospitalForm);
    setHospitalForm(INITIAL_HOSPITAL_FORM);
    setHospitalErrors({});
    setReqHospitalId(created.id);
    setHospitalAddedMsg(`Added ${created.name} (${created.city}, ${created.state}) to directory.`);
  }

  function handleQuickRequestForHospital(hospitalId: string) {
    setReqHospitalId(hospitalId);
    requestFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function handleCopyMessage(notif: DonorNotification) {
    try {
      await navigator.clipboard.writeText(notif.message);
      setCopiedId(notif.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === notif.id ? null : prev)), 2000);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          {t('hospitalsTitle')}
        </h1>
        <button
          type="button"
          onClick={() => onOpenEmergencyBroadcast({ bloodGroup: reqBloodGroup })}
          className="inline-flex items-center gap-2 px-4 py-2 min-h-10 text-xs sm:text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap"
        >
          <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t('actionBroadcastSos')}</span>
        </button>
      </div>

      {/* Top Row: Create Request + Requests Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Create Hospital Request Form */}
        <section
          ref={requestFormRef}
          aria-label="Create hospital blood request"
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4"
        >
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
              Create blood request
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Automatically notifies every compatible donor (donate now if eligible, or on their
              next eligible date).
            </p>
          </div>

          {reqFeedback && (
            <div
              role="status"
              className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-900 dark:text-emerald-200"
            >
              {reqFeedback}
            </div>
          )}

          <form onSubmit={handleSubmitRequest} className="space-y-4">
            <div>
              <label
                htmlFor="hosp-req-hospital"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Hospital
              </label>
              <select
                id="hosp-req-hospital"
                value={effectiveReqHospitalId}
                onChange={(e) => setReqHospitalId(e.target.value)}
                required
                className="w-full px-3 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
              >
                {hospitals.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} — {h.city}, {h.state}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="hosp-req-group"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Blood group needed
                </label>
                <select
                  id="hosp-req-group"
                  value={reqBloodGroup}
                  onChange={(e) => setReqBloodGroup(e.target.value)}
                  className="w-full px-3 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
                >
                  <optgroup label="Main blood types (ABO + Rh)">
                    {MAIN_BLOOD_GROUPS.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Rare & very rare blood types (17)">
                    {RARE_BLOOD_GROUPS.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.label}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <div>
                <label
                  htmlFor="hosp-req-units"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Units needed
                </label>
                <input
                  id="hosp-req-units"
                  type="number"
                  min={1}
                  max={10}
                  value={reqUnits}
                  onChange={(e) => setReqUnits(e.target.value)}
                  required
                  className="w-full px-3 py-2.5 min-h-11 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="hosp-req-urgency"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Urgency
                </label>
                <select
                  id="hosp-req-urgency"
                  value={reqUrgency}
                  onChange={(e) => setReqUrgency(e.target.value as RequestUrgency)}
                  className="w-full px-3 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-red-600"
                >
                  <option value="emergency">Emergency (Immediate)</option>
                  <option value="urgent">Urgent (Within 24 hours)</option>
                  <option value="standard">Standard (Scheduled)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="hosp-req-patient"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Patient / ward ref (optional)
                </label>
                <input
                  id="hosp-req-patient"
                  type="text"
                  value={reqPatientRef}
                  onChange={(e) => setReqPatientRef(e.target.value)}
                  placeholder="e.g. Surgical Ward 3"
                  className="w-full px-3 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="hosp-req-notes"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Notes (optional)
              </label>
              <input
                id="hosp-req-notes"
                type="text"
                value={reqNotes}
                onChange={(e) => setReqNotes(e.target.value)}
                placeholder="Blood bank counter or coordinator instructions"
                className="w-full px-3 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-11 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
            >
              <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Log request & notify compatible donors</span>
            </button>
          </form>
        </section>

        {/* Requests List */}
        <section
          aria-label="Hospital blood requests"
          className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
        >
          <div className="p-5 sm:px-6 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                Blood requests{' '}
                <span className="font-mono text-sm font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                  ({openRequestsCount} open · {requests.length} total)
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Open requests automatically notify matching donors who register later.
              </p>
            </div>

            <div
              role="group"
              aria-label="Filter requests by status"
              className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            >
              {(['all', 'open', 'fulfilled'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setRequestFilter(status)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                    requestFilter === status
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          {filteredRequests.length === 0 ? (
            <div className="p-8 text-center space-y-1.5">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                No {requestFilter === 'all' ? '' : `${requestFilter} `}blood requests yet.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Create a request using the form on the left, or request blood from Find Blood when a
                blood type is unavailable.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredRequests.map((req) => {
                const notifiedForReq = notifications.filter((n) => n.requestId === req.id).length;
                const isOpen = req.status === 'open';
                return (
                  <article
                    key={req.id}
                    data-testid="blood-request-row"
                    className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="font-mono text-sm font-semibold text-red-700 dark:text-red-400">
                          {BLOOD_GROUP_MAP[req.bloodGroup]?.shortLabel ?? req.bloodGroup}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                          {req.hospitalName}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-slate-400">
                        <span>{req.hospitalCity}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {req.unitsNeeded} {req.unitsNeeded === 1 ? 'unit' : 'units'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{req.urgency}</span>
                        {req.patientReference && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Ref: {req.patientReference}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{formatDateTime(req.createdAt)}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs pt-0.5">
                        {isOpen ? (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Open request</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Fulfilled</span>
                          </span>
                        )}
                        <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {notifiedForReq} donor {notifiedForReq === 1 ? 'alert' : 'alerts'} sent
                        </span>
                      </div>
                      {req.notes && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">{req.notes}</p>
                      )}
                    </div>

                    <div className="shrink-0">
                      {isOpen ? (
                        <button
                          type="button"
                          onClick={() => onMarkRequestFulfilled(req.id)}
                          className="px-3.5 py-2 min-h-10 text-xs font-medium rounded-lg transition-colors whitespace-nowrap text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 hover:bg-emerald-100 dark:hover:bg-emerald-950"
                        >
                          Mark fulfilled
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Completed</span>
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Simulated Donor Notification Log */}
      <section
        aria-label="Donor notification log"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
      >
        <div className="p-5 sm:px-6 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
              Notification log{' '}
              <span className="font-mono text-sm font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                ({notifications.length})
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Every compatible donor alert generated from blood shortages, hospital requests, or
              late donor registrations.
            </p>
          </div>
        </div>

        {notifications.length === 0 ? (
          <div className="p-8 text-center space-y-1">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              No donor notifications sent yet.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              When a hospital request is logged or a matching donor registers for an open request,
              the simulated alert and WhatsApp dispatch link appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {notifications.map((notif) => {
              const triggerText =
                notif.trigger === 'late_registration'
                  ? 'New donor matched open request'
                  : notif.trigger === 'shortage_request'
                    ? 'Search shortage alert'
                    : 'Hospital request';
              return (
                <article
                  key={notif.id}
                  data-testid="notification-log-row"
                  className="p-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
                      <span className="font-semibold text-slate-900 dark:text-slate-50">
                        {notif.donorName}
                      </span>
                      <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
                        ({notif.donorBloodGroup} → {notif.requestedBloodGroup})
                      </span>
                      <span className="text-xs text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {triggerText}
                      </span>
                      <span className="text-xs text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {formatDateTime(notif.createdAt)}
                      </span>
                    </div>

                    <div className="text-xs font-medium">
                      {notif.isEligibleNow ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Eligible to donate now · {notif.hospitalName}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400 tabular-nums">
                          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            Eligible again on {formatDisplayDate(notif.eligibleDate)} ·{' '}
                            {notif.hospitalName}
                          </span>
                        </span>
                      )}
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
                      {notif.message}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyMessage(notif)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-10 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      {copiedId === notif.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Copy text</span>
                        </>
                      )}
                    </button>
                    <a
                      href={buildWhatsAppUrl(notif.donorPhone, notif.message)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Send WhatsApp alert to ${notif.donorName}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-10 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Send on WhatsApp</span>
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* India Hospital Directory + Add Hospital Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section
          aria-label="Hospital directory across India"
          className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
        >
          <div className="p-5 sm:px-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                India hospital blood bank directory{' '}
                <span className="font-mono text-sm font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                  ({hospitals.length})
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                11 sample hospitals across major Indian cities plus any hospitals you add.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <label htmlFor="hospital-directory-search" className="sr-only">
                Search hospitals by name, city, or state
              </label>
              <Search
                aria-hidden="true"
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                id="hospital-directory-search"
                type="text"
                value={hospitalQuery}
                onChange={(e) => setHospitalQuery(e.target.value)}
                placeholder="Filter city, state, or hospital"
                className="w-full pl-9 pr-3 py-2 min-h-10 text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredHospitals.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No hospitals match "{hospitalQuery}".
              </div>
            ) : (
              filteredHospitals.map((hospital) => (
                <div
                  key={hospital.id}
                  data-testid="hospital-directory-row"
                  className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                        {hospital.name}
                      </h3>
                      {hospital.isSample && (
                        <span className="text-xs text-slate-400 dark:text-slate-500">
                          · Sample
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-x-2">
                      <span>
                        {hospital.city}, {hospital.state}
                      </span>
                      {hospital.bloodBankDesk && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{hospital.bloodBankDesk}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatPhoneDisplay(hospital.phone)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={buildTelUrl(hospital.phone)}
                      aria-label={`Call ${hospital.name}`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-9 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Call</span>
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenEmergencyBroadcast({
                          bloodGroup: reqBloodGroup,
                          state: hospital.state,
                          district: hospital.city,
                          hospitalName: hospital.name,
                          hospitalPhone: hospital.phone,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-9 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Radio className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>SOS</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickRequestForHospital(hospital.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-9 text-xs font-medium text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 hover:bg-red-100 dark:hover:bg-red-950 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Request blood</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Add Hospital Form */}
        <section
          aria-label="Add hospital to directory"
          className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4"
        >
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
              Add a hospital
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add your local hospital or blood centre to use in shortage requests.
            </p>
          </div>

          {hospitalAddedMsg && (
            <div
              role="status"
              className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-900 dark:text-emerald-200"
            >
              {hospitalAddedMsg}
            </div>
          )}

          <form onSubmit={handleAddHospital} noValidate className="space-y-3.5">
            <div>
              <label
                htmlFor="add-hosp-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Hospital or blood bank name
              </label>
              <input
                id="add-hosp-name"
                type="text"
                value={hospitalForm.name}
                onChange={(e) => {
                  setHospitalForm((p) => ({ ...p, name: e.target.value }));
                  setHospitalErrors((p) => ({ ...p, name: undefined }));
                }}
                placeholder="e.g. Ruby Hall Clinic Blood Bank"
                className="w-full px-3 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600"
              />
              {hospitalErrors.name && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{hospitalErrors.name}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="add-hosp-city"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  City
                </label>
                <input
                  id="add-hosp-city"
                  type="text"
                  value={hospitalForm.city}
                  onChange={(e) => {
                    setHospitalForm((p) => ({ ...p, city: e.target.value }));
                    setHospitalErrors((p) => ({ ...p, city: undefined }));
                  }}
                  placeholder="Pune"
                  className="w-full px-3 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600"
                />
                {hospitalErrors.city && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {hospitalErrors.city}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="add-hosp-state"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  State
                </label>
                <input
                  id="add-hosp-state"
                  type="text"
                  value={hospitalForm.state}
                  onChange={(e) => {
                    setHospitalForm((p) => ({ ...p, state: e.target.value }));
                    setHospitalErrors((p) => ({ ...p, state: undefined }));
                  }}
                  placeholder="Maharashtra"
                  className="w-full px-3 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600"
                />
                {hospitalErrors.state && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {hospitalErrors.state}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="add-hosp-phone"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Blood bank phone
              </label>
              <input
                id="add-hosp-phone"
                type="tel"
                value={hospitalForm.phone}
                onChange={(e) => {
                  setHospitalForm((p) => ({ ...p, phone: e.target.value }));
                  setHospitalErrors((p) => ({ ...p, phone: undefined }));
                }}
                placeholder="e.g. 02026163391"
                className="w-full px-3 py-2.5 min-h-11 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600"
              />
              {hospitalErrors.phone && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {hospitalErrors.phone}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="add-hosp-desk"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Blood bank desk / wing (optional)
              </label>
              <input
                id="add-hosp-desk"
                type="text"
                value={hospitalForm.bloodBankDesk}
                onChange={(e) => setHospitalForm((p) => ({ ...p, bloodBankDesk: e.target.value }))}
                placeholder="e.g. Ground Floor, Emergency Block"
                className="w-full px-3 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-11 text-sm font-medium text-slate-900 dark:text-slate-50 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Add hospital</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
