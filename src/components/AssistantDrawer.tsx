import { useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  Globe,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Trash2,
  Volume2,
  X,
  Zap,
} from 'lucide-react';

import {
  GEMINI_ASSISTANT_VOICES,
  loadSelectedGeminiVoice,
  saveSelectedGeminiVoice,
  type GeminiVoiceId,
} from '../data/assistantVoices';
import { useLanguage } from '../i18n/LanguageContext';
import type { ChatSource, ChatThreadMessage } from '../types/blood';
export type { ChatSource, ChatThreadMessage };

type ChatMode = 'general' | 'fast' | 'search';
type AssistantPanelTab = 'chat' | 'voice';

interface AssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  messages: ChatThreadMessage[];
  onAppendMessages: (userMsg: ChatThreadMessage, modelMsg: ChatThreadMessage) => void;
  onClearChat: () => void;
  contextSummary: string;
  requestedTab?: AssistantPanelTab | null;
  pendingPrompt?: string | null;
  onConsumePendingAction?: () => void;
}

const STARTER_PROMPTS: Array<{ label: string; mode: ChatMode; text: string }> = [
  {
    label: 'Bombay (Oh) compatibility',
    mode: 'general',
    text: 'Why can a Bombay (Oh) patient not receive normal O- blood, and how should families coordinate in India?',
  },
  {
    label: 'India NBTC eligibility rules',
    mode: 'search',
    text: 'What are the latest NBTC India blood donation eligibility rules and e-RaktKosh helpline details?',
  },
  {
    label: 'Quick 90-day check',
    mode: 'fast',
    text: 'Briefly explain the 90-day recovery period after whole blood donation and recovery tips.',
  },
];

function float32ToBase64Pcm16(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return window.btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

export function AssistantDrawer({
  open,
  onClose,
  messages,
  onAppendMessages,
  onClearChat,
  contextSummary,
  requestedTab,
  pendingPrompt,
  onConsumePendingAction,
}: AssistantDrawerProps) {
  const { lang, language, t } = useLanguage();
  const [panelTab, setPanelTab] = useState<AssistantPanelTab>('chat');
  const [chatMode, setChatMode] = useState<ChatMode>('general');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  // Live Voice API state + Voice Selector
  const [selectedVoice, setSelectedVoice] = useState<GeminiVoiceId>(() =>
    loadSelectedGeminiVoice()
  );
  const [voiceState, setVoiceState] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [voiceTextPrompt, setVoiceTextPrompt] = useState('');
  const [voiceTranscripts, setVoiceTranscripts] = useState<
    Array<{ id: string; speaker: 'you' | 'assistant'; text: string }>
  >([]);

  // Refs for audio/WS callbacks (avoid stale closures in onaudioprocess)
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const micMutedRef = useRef<boolean>(false);

  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  useEffect(() => {
    if (open && panelTab === 'chat') {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, panelTab, sending]);

  useEffect(() => {
    if (!open) return;
    if (!requestedTab && !pendingPrompt) return;

    if (requestedTab) {
      setPanelTab(requestedTab);
    }
    if (pendingPrompt) {
      setPanelTab('chat');
      void sendChat(pendingPrompt);
    }
    onConsumePendingAction?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, requestedTab, pendingPrompt]);

  // Clean up Live Voice session on unmount
  useEffect(() => {
    return () => {
      stopVoiceSession();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function flushAudioPlayback() {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped sources
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    }
  }

  function scheduleOutputPcm24k(base64Audio: string) {
    const ctx = outputCtxRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const samples = base64Pcm16ToFloat32(base64Audio);
    if (samples.length === 0) return;

    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const startAt = Math.max(ctx.currentTime + 0.02, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;
    activeSourcesRef.current.push(source);
    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
    };
  }

  function appendTranscript(speaker: 'you' | 'assistant', chunk: string) {
    const clean = chunk.trim();
    if (!clean) return;
    setVoiceTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.speaker === speaker) {
        return [
          ...prev.slice(0, -1),
          { ...last, text: `${last.text} ${clean}`.replace(/\s+/g, ' ').trim() },
        ];
      }
      return [...prev.slice(-24), { id: `vt-${Date.now()}-${Math.random()}`, speaker, text: clean }];
    });
  }

  function handleSelectVoice(nextVoice: GeminiVoiceId) {
    setSelectedVoice(nextVoice);
    saveSelectedGeminiVoice(nextVoice);
    if (voiceState === 'live' || voiceState === 'connecting') {
      cleanupVoiceResources();
      setVoiceState('idle');
      window.setTimeout(() => {
        void startVoiceSession(nextVoice);
      }, 120);
    }
  }

  async function startVoiceSession(overrideVoice?: GeminiVoiceId) {
    if (!overrideVoice && (voiceState === 'connecting' || voiceState === 'live')) return;
    const activeVoice = overrideVoice ?? selectedVoice;
    setVoiceError(null);
    setVoiceState('connecting');

    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const params = new URLSearchParams({
        voice: activeVoice,
        lang,
      });
      const ws = new WebSocket(`${protocol}//${window.location.host}/api/live?${params.toString()}`);
      wsRef.current = ws;

      const outputCtx = new AudioContext({ sampleRate: 24000 });
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type?: string;
            audio?: string;
            text?: string;
            error?: string;
          };
          if (msg.type === 'ready') {
            setVoiceState('live');
          } else if (msg.type === 'audio' && msg.audio) {
            scheduleOutputPcm24k(msg.audio);
          } else if (msg.type === 'interrupted') {
            flushAudioPlayback();
          } else if (msg.type === 'inputTranscript' && msg.text) {
            appendTranscript('you', msg.text);
          } else if (msg.type === 'outputTranscript' && msg.text) {
            appendTranscript('assistant', msg.text);
          } else if (msg.type === 'error') {
            cleanupVoiceResources();
            setVoiceError(msg.error || 'Voice session error.');
            setVoiceState('error');
          } else if (msg.type === 'closed') {
            stopVoiceSession();
          }
        } catch {
          // Ignore malformed frames
        }
      };

      ws.onerror = () => {
        cleanupVoiceResources();
        setVoiceError('Could not connect to Live voice WebSocket (/api/live).');
        setVoiceState('error');
      };

      ws.onclose = () => {
        setVoiceState((prev) => (prev === 'error' ? 'error' : 'idle'));
      };

      // Request microphone stream (16kHz PCM capture)
      if (navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              channelCount: 1,
              echoCancellation: true,
              noiseSuppression: true,
            },
          });
          mediaStreamRef.current = stream;

          const inputCtx = new AudioContext({ sampleRate: 16000 });
          inputCtxRef.current = inputCtx;
          const source = inputCtx.createMediaStreamSource(stream);
          const processor = inputCtx.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;

          processor.onaudioprocess = (e) => {
            if (micMutedRef.current) {
              setMicLevel(0);
              return;
            }
            const channel = e.inputBuffer.getChannelData(0);
            let sum = 0;
            for (let i = 0; i < channel.length; i++) {
              sum += channel[i] * channel[i];
            }
            const rms = Math.sqrt(sum / channel.length);
            setMicLevel(Math.min(1, rms * 6));

            const sock = wsRef.current;
            if (sock && sock.readyState === WebSocket.OPEN) {
              const base64 = float32ToBase64Pcm16(channel);
              sock.send(JSON.stringify({ audio: base64 }));
            }
          };

          source.connect(processor);
          processor.connect(inputCtx.destination);
        } catch {
          setVoiceError(
            'Microphone access was denied or unavailable. You can still type a spoken prompt below while connected.'
          );
        }
      }
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Unable to start voice session.');
      setVoiceState('error');
      stopVoiceSession();
    }
  }

  function cleanupVoiceResources() {
    flushAudioPlayback();
    try {
      processorRef.current?.disconnect();
    } catch {
      // Ignore
    }
    processorRef.current = null;

    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }

    if (inputCtxRef.current) {
      void inputCtxRef.current.close();
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close();
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }
    setMicLevel(0);
  }

  function stopVoiceSession() {
    cleanupVoiceResources();
    setVoiceState('idle');
  }

  function sendVoiceTextNudge(e: React.FormEvent) {
    e.preventDefault();
    const text = voiceTextPrompt.trim();
    if (!text || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ text }));
    appendTranscript('you', text);
    setVoiceTextPrompt('');
  }

  async function sendChat(promptText?: string, overrideMode?: ChatMode) {
    const trimmed = (promptText ?? input).trim();
    if (!trimmed || sending) return;

    const activeMode = overrideMode ?? chatMode;
    if (overrideMode) setChatMode(overrideMode);
    setInput('');
    setChatError(null);
    setSending(true);

    const now = new Date();
    const userMsg: ChatThreadMessage = {
      id: `chat-u-${now.getTime()}`,
      role: 'user',
      text: trimmed,
      createdAt: now.toISOString(),
    };

    const payloadMessages = [...messages, userMsg].map((m) => ({
      role: m.role,
      text: m.text,
    }));

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: payloadMessages,
          mode: activeMode,
          contextSummary,
          language: lang,
        }),
      });
      const data = (await res.json()) as {
        text?: string;
        modelUsed?: string;
        groundingSources?: ChatSource[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }

      const modelMsg: ChatThreadMessage = {
        id: `chat-m-${Date.now()}`,
        role: 'model',
        text: data.text ?? 'No response returned.',
        modelUsed: data.modelUsed,
        groundingSources: data.groundingSources ?? [],
        createdAt: new Date().toISOString(),
      };
      onAppendMessages(userMsg, modelMsg);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to reach Gemini assistant.');
    } finally {
      setSending(false);
    }
  }

  if (!open) return null;

  return (
    <aside
      aria-label="Blood Donor Finder AI and Voice Assistant"
      data-testid="assistant-drawer"
      className="fixed inset-y-0 right-0 z-50 w-full sm:w-[440px] bg-white dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
    >
      {/* Drawer Header */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
            {t('assistantTitle')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {language.nativeName} · Voice: <span className="font-mono font-medium">{selectedVoice}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close assistant"
          className="p-2 min-h-10 min-w-10 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-900"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Mode Switcher: Chat vs Live Voice */}
      <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Assistant mode"
          className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={panelTab === 'chat'}
            onClick={() => setPanelTab('chat')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              panelTab === 'chat'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('assistantChatTab')}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={panelTab === 'voice'}
            onClick={() => setPanelTab('voice')}
            data-testid="assistant-voice-tab-btn"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              panelTab === 'voice'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Mic className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('assistantVoiceTab')}</span>
          </button>
        </div>

        {panelTab === 'chat' && messages.length > 0 && (
          <button
            type="button"
            onClick={onClearChat}
            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-600 dark:hover:text-red-400"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear</span>
          </button>
        )}
      </div>

      {/* CHAT & GOOGLE SEARCH TAB */}
      {panelTab === 'chat' && (
        <>
          {/* Model / Grounding Selector */}
          <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Response mode
            </span>
            <div className="inline-flex items-center gap-1" role="group" aria-label="Chat model mode">
              {(
                [
                  { id: 'general', label: 'Standard', icon: MessageSquare },
                  { id: 'search', label: 'Google Search', icon: Globe },
                  { id: 'fast', label: 'Fast', icon: Zap },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = chatMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setChatMode(opt.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-red-600 text-white'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-slate-400'
                    }`}
                  >
                    <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable Thread */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {messages.length === 0 ? (
              <div className="space-y-4 py-4">
                <div className="space-y-1">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Ask about blood compatibility, rare groups, or India blood banks
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Switch to <strong>Google Search</strong> mode for live web-grounded NBTC
                    guidelines and hospital information.
                  </p>
                </div>
                <div className="space-y-2">
                  {STARTER_PROMPTS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => void sendChat(item.text, item.mode)}
                      className="w-full text-left p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600 bg-slate-50 dark:bg-slate-900 transition-colors"
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {item.label}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                        {item.text}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  data-testid="chat-message"
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-red-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {msg.text}
                  </div>
                  {msg.role === 'model' && (
                    <div className="mt-1.5 space-y-1.5 max-w-[90%]">
                      {msg.groundingSources && msg.groundingSources.length > 0 && (
                        <div className="text-xs space-y-1">
                          <div className="font-medium text-slate-500 dark:text-slate-400">
                            Google Search sources:
                          </div>
                          <ul className="space-y-1">
                            {msg.groundingSources.slice(0, 5).map((src) => (
                              <li key={src.uri}>
                                <a
                                  href={src.uri}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-red-700 dark:text-red-400 hover:underline break-all"
                                >
                                  <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                                  <span>{src.title}</span>
                                </a>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {msg.modelUsed && (
                        <div className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                          {msg.modelUsed}
                          {msg.groundingSources && msg.groundingSources.length > 0
                            ? ' · Search grounded'
                            : ''}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}

            {sending && (
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>
                  {chatMode === 'search'
                    ? 'Searching Google and synthesizing answer…'
                    : 'Generating response…'}
                </span>
              </div>
            )}

            {chatError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-300"
              >
                {chatError}
              </div>
            )}
            <div ref={threadEndRef} />
          </div>

          {/* Chat Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendChat();
            }}
            className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-end gap-2"
          >
            <label htmlFor="assistant-chat-input" className="sr-only">
              Ask a blood donation question
            </label>
            <input
              id="assistant-chat-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
              placeholder={
                chatMode === 'search'
                  ? 'Search latest blood bank guidelines…'
                  : t('assistantPlaceholder')
              }
              className="flex-1 px-3.5 py-2.5 min-h-11 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="inline-flex items-center justify-center p-2.5 min-h-11 min-w-11 text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-lg transition-colors"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </>
      )}

      {/* LIVE VOICE API TAB (gemini-4-live) */}
      {panelTab === 'voice' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="p-5 border-b border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  {t('assistantVoiceSelector')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Language: <strong className="text-slate-700 dark:text-slate-300">{language.nativeName}</strong>
                </p>
              </div>
              <Volume2 className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
            </div>

            {/* Gemini Live Prebuilt Voice Selector */}
            <div
              role="radiogroup"
              aria-label="Select AI voice assistant voice"
              data-testid="assistant-voice-selector"
              className="grid grid-cols-2 gap-2"
            >
              {GEMINI_ASSISTANT_VOICES.map((voice) => {
                const isSelected = selectedVoice === voice.id;
                return (
                  <button
                    key={voice.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    data-testid={`voice-option-${voice.id}`}
                    onClick={() => handleSelectVoice(voice.id)}
                    className={`text-left px-3 py-2 rounded-lg border transition-colors ${
                      isSelected
                        ? 'bg-red-50 dark:bg-red-950/40 border-red-600 dark:border-red-500 text-slate-900 dark:text-slate-50'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold">{voice.name}</span>
                      <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        {voice.gender}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {voice.tone}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Audio Level Meter */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                <span>
                  Status:{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {voiceState === 'idle'
                      ? 'Disconnected'
                      : voiceState === 'connecting'
                        ? 'Connecting…'
                        : voiceState === 'live'
                          ? micMuted
                            ? 'Live (Muted)'
                            : `Live · ${selectedVoice}`
                          : 'Error'}
                  </strong>
                </span>
                <span>16kHz in · 24kHz out</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-red-600 transition-transform duration-75 origin-left"
                  style={{ transform: `scaleX(${voiceState === 'live' ? Math.max(0.04, micLevel) : 0})` }}
                />
              </div>
            </div>

            {voiceError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200"
              >
                {voiceError}
              </div>
            )}

            <div className="flex items-center gap-2.5">
              {voiceState !== 'live' && voiceState !== 'connecting' ? (
                <button
                  type="button"
                  onClick={() => void startVoiceSession()}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-11 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
                >
                  <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t('assistantStartVoice')}</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setMicMuted((m) => !m)}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2.5 min-h-11 text-sm font-medium text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                  >
                    {micMuted ? (
                      <>
                        <MicOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{t('assistantUnmuteMic')}</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{t('assistantMuteMic')}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={stopVoiceSession}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-11 text-sm font-medium text-white bg-slate-900 dark:bg-red-700 hover:bg-slate-800 dark:hover:bg-red-800 rounded-lg transition-colors"
                  >
                    <PhoneOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{t('assistantEndVoice')}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Live Transcript Thread */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
            {voiceTranscripts.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Start a voice conversation and ask questions like “Which donors can safely give to
                AB negative?” or “Explain Bombay blood group”. Live audio and transcripts appear
                here.
              </p>
            ) : (
              voiceTranscripts.map((item) => (
                <div
                  key={item.id}
                  className={`text-xs sm:text-sm p-3 rounded-lg ${
                    item.speaker === 'you'
                      ? 'bg-slate-100 dark:bg-slate-900 text-slate-800 dark:text-slate-200'
                      : 'bg-red-50/70 dark:bg-red-950/30 border border-red-100 dark:border-red-900/50 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5">
                    {item.speaker === 'you' ? 'You' : 'Assistant'}
                  </div>
                  <p>{item.text}</p>
                </div>
              ))
            )}
          </div>

          {/* Optional text input during active Live voice session */}
          {voiceState === 'live' && (
            <form
              onSubmit={sendVoiceTextNudge}
              className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
            >
              <label htmlFor="voice-text-nudge" className="sr-only">
                Send a text message to the voice assistant
              </label>
              <input
                id="voice-text-nudge"
                type="text"
                value={voiceTextPrompt}
                onChange={(e) => setVoiceTextPrompt(e.target.value)}
                placeholder="Or type to speak into Live session…"
                className="flex-1 px-3 py-2 min-h-10 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-red-600"
              />
              <button
                type="submit"
                disabled={!voiceTextPrompt.trim()}
                aria-label="Send voice prompt"
                className="p-2.5 min-h-10 min-w-10 inline-flex items-center justify-center rounded-lg bg-red-600 text-white disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </form>
          )}
        </div>
      )}
    </aside>
  );
}
