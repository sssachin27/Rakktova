import { BellRing, CheckCircle2, Clock, X } from 'lucide-react';
import { useEffect } from 'react';
import type { LocalReminderNotification } from '../utils/localNotifications';

interface LocalNotificationToastProps {
  toasts: LocalReminderNotification[];
  onDismiss: (id: string) => void;
  onOpenCalculator: () => void;
}

export function LocalNotificationToast({
  toasts,
  onDismiss,
  onOpenCalculator,
}: LocalNotificationToastProps) {
  useEffect(() => {
    if (toasts.length === 0) return;
    const timers = toasts.map((toast) =>
      window.setTimeout(() => {
        onDismiss(toast.id);
      }, 9000)
    );
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [toasts, onDismiss]);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Local donation eligibility notifications"
      data-testid="local-notification-toast-stack"
      className="fixed top-20 right-4 z-40 w-[calc(100vw-2rem)] max-w-sm space-y-2.5 pointer-events-none"
    >
      {toasts.slice(0, 2).map((toast) => {
        const isReady = toast.isEligibleNow;
        return (
          <div
            key={toast.id}
            role="status"
            data-testid="local-notification-toast"
            className={`pointer-events-auto bg-white dark:bg-slate-900 border rounded-xl shadow-lg overflow-hidden ${
              isReady
                ? 'border-emerald-300 dark:border-emerald-800'
                : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            <div className="flex items-stretch">
              <div
                aria-hidden="true"
                className={`w-1.5 shrink-0 ${isReady ? 'bg-emerald-600' : 'bg-red-600'}`}
              />
              <div className="flex-1 p-3.5 space-y-1.5 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {isReady ? (
                      <CheckCircle2
                        className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                        aria-hidden="true"
                      />
                    ) : toast.kind === 'donation_recorded' ? (
                      <BellRing
                        className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <Clock
                        className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-50 leading-snug">
                      {toast.title}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDismiss(toast.id)}
                    aria-label="Dismiss notification"
                    className="p-1 -mr-1 -mt-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors shrink-0"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {toast.body}
                </p>

                <div className="pt-1 flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    {toast.deliveredViaBrowser ? 'Browser + Local alert' : 'Local notification'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenCalculator();
                      onDismiss(toast.id);
                    }}
                    className="font-medium text-red-600 dark:text-red-400 hover:underline"
                  >
                    View reminder
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
