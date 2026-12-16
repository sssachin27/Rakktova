import { AlertTriangle, PhoneCall, Radio, Volume2, VolumeX, X } from 'lucide-react';
import type { EmergencyAlert } from '../types/blood';
import { formatTelHref } from '../utils/emergencyNetwork';

interface EmergencyAlertBannerProps {
  alert: EmergencyAlert | null;
  soundMuted: boolean;
  onToggleMute: () => void;
  onOpenCallRoom: (alertId: string) => void;
  onDismiss: () => void;
}

export function EmergencyAlertBanner({
  alert,
  soundMuted,
  onToggleMute,
  onOpenCallRoom,
  onDismiss,
}: EmergencyAlertBannerProps) {
  if (!alert || alert.status === 'fulfilled') return null;

  const isCritical = alert.urgency === 'critical';

  return (
    <div
      role="alert"
      aria-live="assertive"
      data-testid="emergency-alert-banner"
      className={`border-b ${
        isCritical
          ? 'bg-red-700 text-white border-red-800'
          : 'bg-amber-600 text-white border-amber-700'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-4 h-4 text-white" aria-hidden="true" />
          </div>
          <div className="min-w-0 text-xs sm:text-sm leading-snug">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-mono font-bold uppercase tracking-wider text-[11px] bg-black/25 px-1.5 py-0.5 rounded">
                {isCritical ? 'CRITICAL BLOOD SOS' : 'URGENT BLOOD ALERT'}
              </span>
              <span className="font-mono font-bold text-sm sm:text-base">
                {alert.bloodGroup}
              </span>
              <span className="text-white/90">
                ({alert.unitsNeeded} unit{alert.unitsNeeded > 1 ? 's' : ''})
              </span>
              <span className="font-semibold truncate">
                {alert.hospitalName}
              </span>
              <span className="text-white/85">
                — {alert.district}, {alert.state}
              </span>
            </div>
            {alert.patientNote && (
              <p className="text-xs text-white/85 truncate mt-0.5">{alert.patientNote}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={formatTelHref(alert.hospitalPhone)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-9 text-xs font-semibold bg-white text-red-700 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <PhoneCall className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Call Hospital ({alert.hospitalPhone})
          </a>
          <button
            type="button"
            onClick={() => onOpenCallRoom(alert.id)}
            data-testid="emergency-banner-open-room"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-9 text-xs font-semibold bg-black/25 hover:bg-black/35 text-white border border-white/25 rounded-lg transition-colors whitespace-nowrap"
          >
            <Radio className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Call Donors &amp; Respond ({alert.responsesCount})
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={soundMuted ? 'Unmute emergency alert chime' : 'Mute emergency alert chime'}
            title={soundMuted ? 'Unmute alert chime' : 'Mute alert chime'}
            className="p-2 min-h-9 min-w-9 rounded-lg bg-black/20 hover:bg-black/30 text-white transition-colors"
          >
            {soundMuted ? (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss emergency banner"
            className="p-2 min-h-9 min-w-9 rounded-lg bg-black/20 hover:bg-black/30 text-white transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
