import type { User } from 'firebase/auth';
import {
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  Globe,
  LogIn,
  LogOut,
  Mic,
  MicOff,
  Moon,
  Radio,
  Sun,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { SUPPORTED_LANGUAGES, type LanguageCode, type TranslationKey } from '../i18n/translations';
import type { TabId } from '../types/blood';
import { formatDisplayDate } from '../utils/bloodLogic';
import {
  calculateNextEligibleDonation,
  type PersonalEligibilityReminder,
} from '../utils/eligibilityReminder';
import type { LocalReminderNotification } from '../utils/localNotifications';

interface HeaderProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  openRequestsCount: number;
  activeEmergencyCount: number;
  onOpenEmergencyHub: () => void;
  user: User | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  personalReminder: PersonalEligibilityReminder | null;
  localNotifications: LocalReminderNotification[];
  onMarkLocalNotificationsRead: () => void;
  onClearLocalNotifications: () => void;
  onOpenEligibilityCalculator: () => void;
  voiceListening: boolean;
  voiceBarOpen: boolean;
  onToggleVoiceCommand: () => void;
}

const NAV_ITEMS: Array<{ id: TabId; labelKey: TranslationKey }> = [
  { id: 'find', labelKey: 'navFind' },
  { id: 'donor', labelKey: 'navDonors' },
  { id: 'groups', labelKey: 'navGroups' },
  { id: 'hospitals', labelKey: 'navHospitals' },
  { id: 'lab3d', labelKey: 'navLab3d' },
];

export function Header({
  activeTab,
  onTabChange,
  theme,
  onToggleTheme,
  openRequestsCount,
  activeEmergencyCount,
  onOpenEmergencyHub,
  user,
  authLoading,
  onSignIn,
  onSignOut,
  personalReminder,
  localNotifications,
  onMarkLocalNotificationsRead,
  onClearLocalNotifications,
  onOpenEligibilityCalculator,
  voiceListening,
  voiceBarOpen,
  onToggleVoiceCommand,
}: HeaderProps) {
  const { lang, setLang, t } = useLanguage();
  const firstName = user?.displayName?.split(' ')[0] ?? user?.email?.split('@')[0] ?? 'Account';
  const [notifOpen, setNotifOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  const unreadCount = localNotifications.filter((n) => !n.read).length;
  const activeCalculation = personalReminder?.lastDonationDate
    ? calculateNextEligibleDonation(
        personalReminder.lastDonationDate,
        personalReminder.donationType
      )
    : null;

  useEffect(() => {
    if (!notifOpen) return;
    function handleOutside(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setNotifOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [notifOpen]);

  function handleTogglePopover() {
    setNotifOpen((prev) => {
      const next = !prev;
      if (next && unreadCount > 0) {
        onMarkLocalNotificationsRead();
      }
      return next;
    });
  }

  return (
    <header className="sticky top-0 z-30 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Clean 3-Zone Clinical Header */}
        <div className="h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-5">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => onTabChange('find')}
            className="flex items-center gap-2 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 rounded"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="w-5 h-5 text-red-600 dark:text-red-500 shrink-0"
              fill="currentColor"
            >
              <path d="M12 2.25c-.45 0-.87.22-1.13.59C8.24 6.53 5 11.34 5 14.75a7 7 0 0 0 14 0c0-3.41-3.24-8.22-5.87-11.91a1.38 1.38 0 0 0-1.13-.59Z" />
            </svg>
            <span className="font-display text-sm sm:text-base lg:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
              {t('brandName')}
            </span>
          </button>

          {/* Zone 2: Desktop Navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-5"
            role="tablist"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onTabChange(item.id)}
                  className={`relative py-5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                    isActive
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <span>{t(item.labelKey)}</span>
                  {item.id === 'hospitals' && openRequestsCount > 0 && (
                    <span className="ml-1 font-mono text-xs tabular-nums text-red-600 dark:text-red-400">
                      ({openRequestsCount})
                    </span>
                  )}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-red-600 dark:bg-red-500"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Emergency SOS + Language Converter + Voice + Bell + Theme + Auth */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Emergency SOS Broadcast & Live Call Room */}
            <button
              type="button"
              onClick={onOpenEmergencyHub}
              data-testid="header-emergency-sos-btn"
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 min-h-10 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              <Radio className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t('sosButton')}</span>
              {activeEmergencyCount > 0 && (
                <span className="font-mono text-[11px] tabular-nums bg-black/25 px-1.5 py-0.5 rounded">
                  {activeEmergencyCount}
                </span>
              )}
            </button>

            {/* Language Converter */}
            <div className="relative flex items-center">
              <Globe
                aria-hidden="true"
                className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute left-2.5 pointer-events-none"
              />
              <label htmlFor="header-language-select" className="sr-only">
                {t('languageLabel')}
              </label>
              <select
                id="header-language-select"
                data-testid="header-language-select"
                value={lang}
                onChange={(e) => setLang(e.target.value as LanguageCode)}
                aria-label="Select application language"
                className="pl-7 pr-2 py-2 min-h-10 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg focus:outline-none focus:border-red-600 cursor-pointer"
              >
                {SUPPORTED_LANGUAGES.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.nativeName}
                  </option>
                ))}
              </select>
            </div>

            {/* Voice Command Button */}
            <button
              type="button"
              onClick={onToggleVoiceCommand}
              data-testid="header-voice-command-btn"
              aria-label={
                voiceListening ? 'Stop voice command listening' : 'Start voice command (Alt+V)'
              }
              aria-pressed={voiceListening || voiceBarOpen}
              title="Voice commands (Alt+V)"
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-10 min-w-10 text-xs font-medium rounded-lg border transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                voiceListening
                  ? 'bg-red-600 text-white border-red-600 hover:bg-red-700'
                  : voiceBarOpen
                    ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900'
                    : 'text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              {voiceListening ? (
                <>
                  <MicOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="hidden xl:inline">{t('listening')}</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="hidden xl:inline">{t('voiceButton')}</span>
                </>
              )}
            </button>

            {/* Reminder Bell */}
            <div ref={popoverRef} className="relative">
              <button
                type="button"
                onClick={handleTogglePopover}
                data-testid="header-reminder-bell-btn"
                aria-label={
                  unreadCount > 0
                    ? `Donation eligibility reminders (${unreadCount} unread)`
                    : 'Donation eligibility reminders'
                }
                aria-expanded={notifOpen}
                className="relative inline-flex items-center justify-center p-2 min-h-10 min-w-10 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors duration-150 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              >
                <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span
                    data-testid="header-reminder-unread-badge"
                    className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums"
                  >
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="dialog"
                  aria-label="Donation eligibility reminder center"
                  data-testid="header-reminder-popover"
                  className="absolute right-0 mt-2 w-80 sm:w-96 max-w-[calc(100vw-1.5rem)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden z-50"
                >
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                        Eligibility Reminders
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onOpenEligibilityCalculator();
                      }}
                      className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline whitespace-nowrap"
                    >
                      Open calculator
                    </button>
                  </div>

                  <div className="px-4 py-3 bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800">
                    {activeCalculation ? (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-500 dark:text-slate-400">
                            Next eligible date
                          </span>
                          {activeCalculation.isEligibleNow ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              Eligible now
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400 tabular-nums">
                              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                              {activeCalculation.daysRemaining}d left
                            </span>
                          )}
                        </div>
                        <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                          {formatDisplayDate(activeCalculation.nextEligibleDate)}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Last donated {formatDisplayDate(activeCalculation.lastDonationDate)} ·{' '}
                          {personalReminder?.autoNotify ? 'Auto-alert on' : 'Auto-alert paused'}
                        </p>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          Enter your last donation date to get automatic eligibility reminders.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            onOpenEligibilityCalculator();
                          }}
                          className="px-2.5 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg whitespace-nowrap shrink-0"
                        >
                          Set date
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
                    {localNotifications.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                        No local notifications triggered yet.
                      </div>
                    ) : (
                      localNotifications.slice(0, 8).map((item) => (
                        <div key={item.id} className="px-4 py-3 space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                              {item.title}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 shrink-0 tabular-nums">
                              {new Date(item.createdAt).toLocaleTimeString('en-IN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                            {item.body}
                          </p>
                        </div>
                      ))
                    )}
                  </div>

                  {localNotifications.length > 0 && (
                    <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex justify-end">
                      <button
                        type="button"
                        onClick={onClearLocalNotifications}
                        className="text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                      >
                        Clear history
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center justify-center p-2 min-h-10 min-w-10 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors duration-150 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
            </button>

            {/* Auth Control */}
            {user ? (
              <div className="flex items-center gap-1.5">
                <span className="hidden xl:inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[100px] truncate">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-full border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  ) : null}
                  <span className="truncate">{firstName}</span>
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  aria-label="Sign out"
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 min-h-10 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">{t('signOut')}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={authLoading}
                onClick={onSignIn}
                data-testid="google-signin-btn"
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-10 text-xs font-medium text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t('signIn')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Tablet & Mobile Tab Strip */}
        <nav
          aria-label="Mobile navigation"
          role="tablist"
          className="lg:hidden grid grid-cols-5 border-t border-slate-100 dark:border-slate-900 -mx-4 px-2"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onTabChange(item.id)}
                className={`relative px-1 py-2.5 min-h-11 text-[11px] font-medium whitespace-nowrap text-center truncate transition-colors ${
                  isActive
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <span>{t(item.labelKey)}</span>
                {item.id === 'hospitals' && openRequestsCount > 0 && (
                  <span className="ml-0.5 font-mono tabular-nums text-red-600 dark:text-red-400">
                    ({openRequestsCount})
                  </span>
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2 bottom-0 h-0.5 bg-red-600 dark:bg-red-500"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
