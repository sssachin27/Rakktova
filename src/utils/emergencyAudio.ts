import type { EmergencyAlert } from '../types/blood';

/**
 * Plays a gentle, unmistakable 2-tone clinical emergency pager chime using Web Audio API.
 * Fails silently when browser autoplay policies block audio before user gesture.
 */
export function playEmergencyAlertChime(urgency: EmergencyAlert['urgency'] = 'critical'): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const pulses = urgency === 'critical' ? [0, 0.28, 0.56] : [0, 0.3];
    const freqs = urgency === 'critical' ? [880, 1174.66, 880] : [784, 987.77];

    pulses.forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqs[idx % freqs.length], now + offset);

      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.14, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.22);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.24);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // Ignore autoplay / restricted audio context errors
  }
}

/**
 * Triggers an OS-level browser Notification for an incoming emergency blood alert
 * when the user has granted Notification permission.
 */
export function triggerEmergencyBrowserNotification(
  alert: EmergencyAlert,
  onClick?: () => void
): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  try {
    const urgencyLabel =
      alert.urgency === 'critical'
        ? 'CRITICAL BLOOD SOS'
        : alert.urgency === 'urgent'
          ? 'URGENT BLOOD NEEDED'
          : 'BLOOD REQUIREMENT';

    const title = `${urgencyLabel}: ${alert.bloodGroup} (${alert.unitsNeeded}u) — ${alert.district}`;
    const body = `${alert.hospitalName}, ${alert.district}, ${alert.state}. Call hospital: ${alert.hospitalPhone}.${
      alert.patientNote ? ` ${alert.patientNote}` : ''
    }`;

    const notif = new Notification(title, {
      body,
      tag: `emergency-sos-${alert.id}`,
      requireInteraction: alert.urgency === 'critical',
    });

    if (onClick) {
      notif.onclick = () => {
        window.focus();
        onClick();
        notif.close();
      };
    }
    return true;
  } catch {
    return false;
  }
}
