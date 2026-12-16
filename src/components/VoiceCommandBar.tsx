import {
  CheckCircle2,
  CornerDownLeft,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { EXAMPLE_VOICE_COMMANDS, type VoiceCommandAction } from '../utils/voiceCommands';

import type { SpeechVoiceChoice } from '../hooks/useVoiceCommands';

interface VoiceCommandBarProps {
  open: boolean;
  listening: boolean;
  transcribing: boolean;
  interimTranscript: string;
  lastTranscript: string;
  lastSummary: string;
  lastActionType: VoiceCommandAction['type'] | null;
  error: string | null;
  spokenFeedbackEnabled: boolean;
  recognitionMode: 'speech_api' | 'gemini_audio';
  availableVoices: SpeechVoiceChoice[];
  selectedVoiceURI: string;
  onSelectVoiceURI: (uri: string) => void;
  onPreviewVoice: () => void;
  onStartListening: () => void;
  onStopListening: () => void;
  onToggleSpokenFeedback: () => void;
  onRunTextCommand: (text: string) => void;
  onAskAssistant: (prompt: string) => void;
  onClose: () => void;
}

export function VoiceCommandBar({
  open,
  listening,
  transcribing,
  interimTranscript,
  lastTranscript,
  lastSummary,
  lastActionType,
  error,
  spokenFeedbackEnabled,
  recognitionMode,
  availableVoices,
  selectedVoiceURI,
  onSelectVoiceURI,
  onPreviewVoice,
  onStartListening,
  onStopListening,
  onToggleSpokenFeedback,
  onRunTextCommand,
  onAskAssistant,
  onClose,
}: VoiceCommandBarProps) {
  const [manualInput, setManualInput] = useState('');

  if (!open) return null;

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = manualInput.trim();
    if (!cleaned) return;
    onRunTextCommand(cleaned);
    setManualInput('');
  }

  return (
    <section
      aria-label="Voice commands"
      data-testid="voice-command-bar"
      className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/95 shadow-xs"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 space-y-3">
        {/* Top Control Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={listening ? onStopListening : onStartListening}
              disabled={transcribing}
              data-testid="voice-bar-toggle-mic-btn"
              className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-10 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                listening
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-white'
              } disabled:opacity-60`}
            >
              {transcribing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  <span>Transcribing…</span>
                </>
              ) : listening ? (
                <>
                  <MicOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Stop listening</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Speak command</span>
                </>
              )}
            </button>

            <div className="min-w-0">
              {listening ? (
                <p className="text-xs sm:text-sm font-medium text-red-700 dark:text-red-400 truncate">
                  {interimTranscript
                    ? `“${interimTranscript}”`
                    : recognitionMode === 'gemini_audio'
                      ? 'Recording voice command… click Stop listening when done'
                      : 'Listening… say a blood group, city, or page name'}
                </p>
              ) : transcribing ? (
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  Processing your voice command…
                </p>
              ) : lastSummary ? (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm">
                  {lastActionType !== 'unknown' && (
                    <CheckCircle2
                      className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    data-testid="voice-command-summary"
                    className="font-medium text-slate-900 dark:text-slate-100"
                  >
                    {lastSummary}
                  </span>
                  {lastTranscript && (
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      (“{lastTranscript}”)
                    </span>
                  )}
                </div>
              ) : (
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  Hands-free voice control ready — press{' '}
                  <kbd className="px-1.5 py-0.5 text-[11px] font-mono bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded">
                    Alt+V
                  </kbd>{' '}
                  or tap Speak command.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {availableVoices.length > 0 && (
              <div className="flex items-center gap-1">
                <label htmlFor="voice-bar-voice-select" className="sr-only">
                  Select voice command confirmation voice
                </label>
                <select
                  id="voice-bar-voice-select"
                  data-testid="voice-bar-voice-select"
                  value={selectedVoiceURI}
                  onChange={(e) => onSelectVoiceURI(e.target.value)}
                  className="max-w-44 px-2 py-1.5 min-h-9 text-xs bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg focus:outline-none focus:border-red-600"
                >
                  <option value="">Auto voice</option>
                  {availableVoices.slice(0, 40).map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={onPreviewVoice}
                  className="px-2 py-1.5 min-h-9 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
                >
                  Test
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onToggleSpokenFeedback}
              aria-label={
                spokenFeedbackEnabled ? 'Mute spoken voice confirmations' : 'Enable spoken voice confirmations'
              }
              title={spokenFeedbackEnabled ? 'Spoken confirmations on' : 'Spoken confirmations muted'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-9 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              {spokenFeedbackEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Speech on</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Muted</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close voice command bar"
              className="p-2 min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Error Alert or Unknown-Command AI Bridge */}
        {error && (
          <div
            role="alert"
            className="px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200"
          >
            {error}
          </div>
        )}

        {lastActionType === 'unknown' && lastTranscript && !listening && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
            <span className="text-slate-600 dark:text-slate-300">
              Want to ask the Clinical & Donor AI Assistant about “{lastTranscript}”?
            </span>
            <button
              type="button"
              onClick={() => onAskAssistant(lastTranscript)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 font-medium text-white bg-red-600 hover:bg-red-700 rounded-md whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Ask AI Assistant</span>
            </button>
          </div>
        )}

        {/* Quick Example Commands + Text Fallback */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 pt-1 border-t border-slate-100 dark:border-slate-800/80">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
              Try saying:
            </span>
            {EXAMPLE_VOICE_COMMANDS.map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => onRunTextCommand(cmd)}
                className="px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap"
              >
                “{cmd}”
              </button>
            ))}
          </div>

          <form onSubmit={handleManualSubmit} className="flex items-center gap-1.5 shrink-0">
            <label htmlFor="voice-command-manual-input" className="sr-only">
              Or type a voice command
            </label>
            <input
              id="voice-command-manual-input"
              data-testid="voice-command-manual-input"
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="Or type a command…"
              className="w-full sm:w-48 px-2.5 py-1.5 min-h-9 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600"
            />
            <button
              type="submit"
              disabled={!manualInput.trim()}
              aria-label="Run command"
              className="inline-flex items-center justify-center p-2 min-h-9 min-w-9 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 rounded-lg transition-colors"
            >
              <CornerDownLeft className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
