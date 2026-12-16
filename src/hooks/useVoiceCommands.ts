import { useCallback, useEffect, useRef, useState } from 'react';
import {
  loadSelectedSpeechVoiceURI,
  saveSelectedSpeechVoiceURI,
} from '../data/assistantVoices';
import { parseVoiceCommand, type VoiceCommandAction } from '../utils/voiceCommands';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const arrayBuffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return window.btoa(binary);
}

export interface SpeechVoiceChoice {
  voiceURI: string;
  name: string;
  lang: string;
}

interface UseVoiceCommandsOptions {
  knownCities: string[];
  speechLang?: string;
  onExecuteAction: (action: VoiceCommandAction) => void;
}

export function useVoiceCommands({
  knownCities,
  speechLang = 'en-IN',
  onExecuteAction,
}: UseVoiceCommandsOptions) {
  const [barOpen, setBarOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [lastTranscript, setLastTranscript] = useState('');
  const [lastSummary, setLastSummary] = useState('');
  const [lastActionType, setLastActionType] = useState<VoiceCommandAction['type'] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [spokenFeedbackEnabled, setSpokenFeedbackEnabled] = useState(true);
  const [forceGeminiFallback, setForceGeminiFallback] = useState(false);
  const [availableVoices, setAvailableVoices] = useState<SpeechVoiceChoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>(() =>
    loadSelectedSpeechVoiceURI()
  );

  const hasWebSpeech = !forceGeminiFallback && Boolean(getSpeechRecognitionCtor());
  const recognitionMode: 'speech_api' | 'gemini_audio' = hasWebSpeech
    ? 'speech_api'
    : 'gemini_audio';

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const autoStopTimerRef = useRef<number | null>(null);
  const latestFinalTranscriptRef = useRef<string>('');

  const knownCitiesRef = useRef(knownCities);
  knownCitiesRef.current = knownCities;

  const onExecuteRef = useRef(onExecuteAction);
  onExecuteRef.current = onExecuteAction;

  const spokenFeedbackRef = useRef(spokenFeedbackEnabled);
  spokenFeedbackRef.current = spokenFeedbackEnabled;

  const speechLangRef = useRef(speechLang);
  speechLangRef.current = speechLang;

  const selectedVoiceURIRef = useRef(selectedVoiceURI);
  selectedVoiceURIRef.current = selectedVoiceURI;

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    function loadVoices() {
      const voices = window.speechSynthesis.getVoices() || [];
      setAvailableVoices(
        voices.map((v) => ({
          voiceURI: v.voiceURI,
          name: v.name,
          lang: v.lang,
        }))
      );
    }
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, []);

  const selectSpeechVoice = useCallback((uri: string) => {
    setSelectedVoiceURI(uri);
    saveSelectedSpeechVoiceURI(uri);
  }, []);

  const speakFeedback = useCallback((text: string, forceSpeak = false) => {
    if (!forceSpeak && !spokenFeedbackRef.current) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = speechLangRef.current || 'en-IN';
      utterance.rate = 1.02;
      const voices = window.speechSynthesis.getVoices() || [];
      if (selectedVoiceURIRef.current) {
        const picked = voices.find((v) => v.voiceURI === selectedVoiceURIRef.current);
        if (picked) utterance.voice = picked;
      } else {
        const langPrefix = (speechLangRef.current || 'en-IN').split('-')[0].toLowerCase();
        const langMatch = voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
        if (langMatch) utterance.voice = langMatch;
      }
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore synthesis restrictions in headless or locked browsers
    }
  }, []);

  const runTranscript = useCallback(
    (transcript: string, options: { speak?: boolean } = {}) => {
      const cleaned = transcript.trim();
      setLastTranscript(cleaned);
      setInterimTranscript('');
      setError(null);

      const action = parseVoiceCommand(cleaned, knownCitiesRef.current);
      setLastSummary(action.summary);
      setLastActionType(action.type);
      onExecuteRef.current(action);

      if (options.speak && action.type !== 'unknown') {
        speakFeedback(action.summary);
      }
    },
    [speakFeedback]
  );

  const releaseMediaResources = useCallback(() => {
    if (autoStopTimerRef.current !== null) {
      window.clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        releaseMediaResources();
      }
    } else {
      releaseMediaResources();
    }

    setListening(false);
  }, [releaseMediaResources]);

  const startGeminiAudioFallback = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError(
        'Microphone voice recording is unavailable in this browser. You can still type or click any command below.'
      );
      setListening(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const chunks = audioChunksRef.current;
        const resolvedMime = recorder.mimeType || mimeType || 'audio/webm';
        releaseMediaResources();
        setListening(false);

        if (chunks.length === 0) return;
        const blob = new Blob(chunks, { type: resolvedMime });
        if (blob.size < 256) {
          setError('Voice clip was too short. Tap Speak command and say a full phrase.');
          return;
        }

        setTranscribing(true);
        try {
          const audioBase64 = await blobToBase64(blob);
          const res = await fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64, mimeType: resolvedMime }),
          });
          const data = (await res.json()) as { transcript?: string; error?: string };
          if (!res.ok) {
            throw new Error(data.error || `Transcription failed (${res.status})`);
          }
          if (!data.transcript) {
            setError('Could not hear a clear command. Please try again or type below.');
            return;
          }
          runTranscript(data.transcript, { speak: true });
        } catch (err) {
          setError(
            err instanceof Error ? err.message : 'Unable to transcribe voice command right now.'
          );
        } finally {
          setTranscribing(false);
        }
      };

      recorder.start();
      setListening(true);
      setError(null);

      // Auto-stop after 8 seconds so short commands never hang open
      autoStopTimerRef.current = window.setTimeout(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      }, 8000);
    } catch {
      releaseMediaResources();
      setListening(false);
      setError(
        'Microphone permission was denied or unavailable. Allow microphone access or type/click a command below.'
      );
    }
  }, [releaseMediaResources, runTranscript]);

  const startListening = useCallback(() => {
    setBarOpen(true);
    setError(null);
    setInterimTranscript('');
    latestFinalTranscriptRef.current = '';

    const Ctor = forceGeminiFallback ? null : getSpeechRecognitionCtor();
    if (!Ctor) {
      void startGeminiAudioFallback();
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = speechLangRef.current || 'en-IN';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognitionRef.current = recognition;

      recognition.onstart = () => {
        setListening(true);
        setError(null);
      };

      recognition.onresult = (event) => {
        let interim = '';
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result?.[0]?.transcript ?? '';
          if (result.isFinal) {
            finalText += text;
          } else {
            interim += text;
          }
        }
        if (interim) {
          setInterimTranscript(interim.trim());
        }
        if (finalText.trim()) {
          latestFinalTranscriptRef.current = finalText.trim();
          setInterimTranscript(finalText.trim());
        }
      };

      recognition.onerror = (event) => {
        recognitionRef.current = null;
        setListening(false);

        if (event.error === 'not-allowed' || event.error === 'audio-capture') {
          setError(
            'Microphone access was denied or no microphone was found. Allow microphone permission or type/click a command below.'
          );
          return;
        }
        if (event.error === 'no-speech') {
          setError('No speech detected. Tap Speak command and try again.');
          return;
        }
        if (event.error === 'aborted') {
          return;
        }
        // If browser speech recognition service is unavailable (e.g. network/service-not-allowed), fall back to Gemini audio transcription
        setForceGeminiFallback(true);
        void startGeminiAudioFallback();
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        setListening(false);
        const captured = latestFinalTranscriptRef.current;
        if (captured) {
          latestFinalTranscriptRef.current = '';
          runTranscript(captured, { speak: true });
        }
      };

      recognition.start();
    } catch {
      setForceGeminiFallback(true);
      void startGeminiAudioFallback();
    }
  }, [forceGeminiFallback, runTranscript, startGeminiAudioFallback]);

  const toggleFromHeader = useCallback(() => {
    if (listening) {
      stopListening();
    } else {
      startListening();
    }
  }, [listening, startListening, stopListening]);

  // Global keyboard shortcut Alt+V to toggle voice command capture
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'v') {
        const target = e.target as HTMLElement | null;
        const isTyping =
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable);
        if (isTyping && !listening) return;
        e.preventDefault();
        toggleFromHeader();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [listening, toggleFromHeader]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
      }
      releaseMediaResources();
    };
  }, [releaseMediaResources]);

  return {
    barOpen,
    setBarOpen,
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
    selectSpeechVoice,
    previewSpeechVoice: () => speakFeedback('Blood Donor Finder voice assistant is ready.', true),
    startListening,
    stopListening,
    toggleFromHeader,
    toggleSpokenFeedback: () => setSpokenFeedbackEnabled((prev) => !prev),
    runTextCommand: (text: string) => runTranscript(text, { speak: false }),
    closeBar: () => {
      stopListening();
      setBarOpen(false);
    },
  };
}
