import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Modality, ThinkingLevel } from '@google/genai';
import type { LiveServerMessage } from '@google/genai';
import { WebSocketServer } from 'ws';
import type { WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function createGeminiClient(apiVersion?: string): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

let sharedAi: GoogleGenAI | null = null;
let sharedLiveAi: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  if (!sharedAi) {
    sharedAi = createGeminiClient();
  }
  return sharedAi;
}

function getLiveGeminiClient(): GoogleGenAI {
  if (!sharedLiveAi) {
    // Live API (BidiGenerateContent) is v1beta-only; @google/genai 3.x defaults to v1 and returns 404.
    sharedLiveAi = createGeminiClient('v1beta');
  }
  return sharedLiveAi;
}

const BLOOD_ASSISTANT_SYSTEM_INSTRUCTION = `You are the Blood Donor Finder Clinical & Coordination Assistant.
Your role is to help patients' families, volunteer donors, and hospital coordinators with:
1. Blood group compatibility across all 8 ABO/Rh types (O+, O-, A+, A-, B+, B-, AB+, AB-) and 17 rare blood types including Rh-null ("golden blood"), Bombay (hh / Oh), Cis-AB, Kell-null (K0), McLeod, Jr(a-), Vel-negative, Lan-, Duffy-null Fy(a-b-), p phenotype, Lutheran-null, Colton-null, Gerbich-negative, Er(a-), Diego-negative, Dombrock-null, and Gwada-negative.
2. Safe donor eligibility rules (age 18–65, 90-day post-donation recovery interval, hydration/rest tips, NBTC India blood donation standards).
3. Practical emergency coordination steps for contacting blood banks and hospitals across India.

Keep responses concise, structured, calm, and clear. Always remind users that formal blood typing and cross-matching at a licensed hospital blood bank is mandatory before any transfusion.`;

const LIVE_VOICE_SYSTEM_INSTRUCTION = `You are the Blood Donor Finder real-time voice assistant.
Speak calmly, clearly, and concisely in short natural sentences suited for voice conversation.
Help callers check blood group compatibility (including rare blood types like Bombay Oh and Rh-null), explain the 90-day donor eligibility rule, and guide families on urgent blood bank coordination in India. Always remind them to verify cross-matching at a licensed hospital blood bank.`;

const ALLOWED_LIVE_VOICES = new Set([
  'Kore',
  'Zephyr',
  'Aoede',
  'Leda',
  'Puck',
  'Charon',
  'Fenrir',
  'Orus',
]);

const LANGUAGE_NAME_MAP: Record<string, string> = {
  en: 'English',
  hi: 'Hindi',
  bn: 'Bengali',
  te: 'Telugu',
  mr: 'Marathi',
  ta: 'Tamil',
  gu: 'Gujarati',
  kn: 'Kannada',
};

interface IncomingChatMessage {
  role: 'user' | 'model';
  text: string;
}

interface GroundingSource {
  title: string;
  uri: string;
}

function parseGeminiError(err: unknown): { status: number; message: string; rawStatus?: string } {
  const errObj = err as { status?: number; code?: number; message?: string } | null;
  const raw = err instanceof Error ? err.message : String(err ?? 'Failed to contact Gemini API.');

  let code =
    typeof errObj?.status === 'number'
      ? errObj.status
      : typeof errObj?.code === 'number'
        ? errObj.code
        : 0;
  let parsedMessage = raw;
  let apiStatus = '';

  try {
    const jsonStart = raw.indexOf('{');
    const candidateJson = jsonStart >= 0 ? raw.slice(jsonStart) : raw;
    const parsed = JSON.parse(candidateJson) as {
      error?: { code?: number; message?: string; status?: string };
    };
    if (parsed?.error) {
      if (typeof parsed.error.code === 'number') code = parsed.error.code;
      if (typeof parsed.error.status === 'string') apiStatus = parsed.error.status;
      if (typeof parsed.error.message === 'string') parsedMessage = parsed.error.message;
    }
  } catch {
    // Raw message is plain text
  }

  const upper = `${apiStatus} ${parsedMessage}`.toUpperCase();
  if (code === 429 || upper.includes('RESOURCE_EXHAUSTED') || upper.includes('RATE LIMIT')) {
    return {
      status: 429,
      rawStatus: 'RESOURCE_EXHAUSTED',
      message:
        'Gemini API rate limit or quota reached right now. Please wait a moment and retry, or select a billing-enabled API key in Settings > Secrets to increase your quota.',
    };
  }
  if (
    code === 403 ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('API KEY NOT VALID')
  ) {
    return {
      status: code === 400 ? 400 : 403,
      rawStatus: apiStatus || 'PERMISSION_DENIED',
      message:
        'Your Gemini API key could not be verified. Please check or select an active API key in Settings > Secrets.',
    };
  }
  if (code === 404 || upper.includes('NOT_FOUND')) {
    return {
      status: 404,
      rawStatus: 'NOT_FOUND',
      message: parsedMessage || 'The requested Gemini model or endpoint was not found.',
    };
  }
  if (code === 503 || upper.includes('UNAVAILABLE')) {
    return {
      status: 503,
      rawStatus: 'UNAVAILABLE',
      message:
        'The Gemini model is experiencing temporary high demand. Please retry in a few seconds.',
    };
  }

  return {
    status: code >= 400 && code < 600 ? code : 500,
    rawStatus: apiStatus || undefined,
    message: parsedMessage,
  };
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const { status } = parseGeminiError(err);
      const isRetryable = status === 429 || status === 503 || status === 500;
      if (!isRetryable || attempt === maxAttempts) {
        throw err;
      }
      const delayMs = status === 429 ? 900 * Math.pow(2, attempt - 1) : 600 * attempt;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastErr;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Multi-turn Gemini Chatbot + optional Google Search Grounding
  app.post('/api/chat', async (req, res) => {
    try {
      const body = req.body as {
        messages?: IncomingChatMessage[];
        mode?: 'general' | 'fast' | 'search';
        contextSummary?: string;
        language?: string;
      };

      const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
      const sanitized = rawMessages
        .filter(
          (m): m is IncomingChatMessage =>
            Boolean(m) &&
            (m.role === 'user' || m.role === 'model') &&
            typeof m.text === 'string' &&
            m.text.trim().length > 0
        )
        .slice(-24)
        .map((m) => ({
          role: m.role,
          parts: [{ text: m.text.trim().slice(0, 4000) }],
        }));

      if (sanitized.length === 0) {
        res.status(400).json({ error: 'Please provide at least one message.' });
        return;
      }

      const mode = body?.mode === 'fast' || body?.mode === 'search' ? body.mode : 'general';
      const candidateModels =
        mode === 'fast'
          ? (['gemini-3.1-flash-lite', 'gemini-4-hydrogen'] as const)
          : (['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const);

      const langCode = typeof body?.language === 'string' ? body.language.trim().toLowerCase() : 'en';
      const langName = LANGUAGE_NAME_MAP[langCode];
      const languageDirective =
        langName && langCode !== 'en'
          ? `\n\nRespond naturally in ${langName} (keeping medical blood group symbols like O-, AB+, Rh-null clear and accurate).`
          : '';

      const contextNote =
        typeof body?.contextSummary === 'string' && body.contextSummary.trim()
          ? `\n\nCurrent app registry snapshot:\n${body.contextSummary.trim().slice(0, 1200)}`
          : '';

      const ai = getGeminiClient();
      let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
      let usedModel: string = candidateModels[0];
      let lastError: unknown = null;

      for (const candidateModel of candidateModels) {
        try {
          response = await generateWithRetry(
            () =>
              ai.models.generateContent({
                model: candidateModel,
                contents: sanitized,
                config: {
                  systemInstruction: `${BLOOD_ASSISTANT_SYSTEM_INSTRUCTION}${languageDirective}${contextNote}`,
                  ...(candidateModel === 'gemini-4-hydrogen'
                    ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                    : {}),
                  ...(mode === 'search' ? { tools: [{ googleSearch: {} }] } : {}),
                },
              }),
            2
          );
          usedModel = candidateModel;
          break;
        } catch (err) {
          lastError = err;
          const { status } = parseGeminiError(err);
          // Fall back to the alternate free-tier Gemini model if rate-limited, overloaded, or unavailable
          if (status === 429 || status === 503 || status === 404) {
            continue;
          }
          throw err;
        }
      }

      if (!response) {
        throw lastError ?? new Error('Failed to generate a response from Gemini.');
      }

      const text = response.text?.trim() ?? '';
      const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const seenUris = new Set<string>();
      const groundingSources: GroundingSource[] = [];
      for (const chunk of rawChunks) {
        const uri = chunk?.web?.uri;
        const title = chunk?.web?.title;
        if (uri && !seenUris.has(uri)) {
          seenUris.add(uri);
          groundingSources.push({
            title: title || uri,
            uri,
          });
        }
      }

      const searchQueries =
        response.candidates?.[0]?.groundingMetadata?.webSearchQueries ?? [];

      res.json({
        text: text || 'I could not generate a response for that query. Please try rephrasing.',
        modelUsed: usedModel,
        groundingSources,
        searchQueries,
      });
    } catch (err) {
      const { status, message } = parseGeminiError(err);
      console.error('[/api/chat] Error:', message);
      res.status(status).json({ error: message });
    }
  });

  // Short voice command audio transcription fallback using gemini-3.5-transcribe
  app.post('/api/transcribe', express.json({ limit: '6mb' }), async (req, res) => {
    try {
      const body = req.body as { audioBase64?: string; mimeType?: string };
      const audioBase64 = typeof body?.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      if (!audioBase64 || audioBase64.length < 32) {
        res.status(400).json({ error: 'No audio data received.' });
        return;
      }
      if (audioBase64.length > 5_000_000) {
        res.status(413).json({ error: 'Voice clip is too long. Keep commands under 10 seconds.' });
        return;
      }

      const rawMime = typeof body?.mimeType === 'string' ? body.mimeType.split(';')[0].trim().toLowerCase() : 'audio/webm';
      const allowedMimes = new Set(['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/wav', 'audio/mpeg', 'audio/aac']);
      const mimeType = allowedMimes.has(rawMime) ? rawMime : 'audio/webm';

      const ai = getGeminiClient();
      const response = await generateWithRetry(
        () =>
          ai.models.generateContent({
            model: 'gemini-3.5-transcribe',
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType,
                    data: audioBase64,
                  },
                },
                {
                  text: 'Transcribe this short voice command for a blood donor finder app. Return only the exact spoken text with no extra commentary.',
                },
              ],
            },
          }),
        2
      );

      const transcript = (response.text ?? '').trim();
      res.json({ transcript });
    } catch (err) {
      const { status, message } = parseGeminiError(err);
      console.error('[/api/transcribe] Error:', message);
      res.status(status).json({ error: message });
    }
  });

  const server = http.createServer(app);

  // WebSocket server dedicated to /api/live for Gemini 4 Live voice sessions (v1beta)
  const liveWss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    try {
      const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (url.pathname === '/api/live') {
        liveWss.handleUpgrade(request, socket, head, (ws) => {
          liveWss.emit('connection', ws, request);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  liveWss.on('connection', async (clientWs: WebSocket, request: http.IncomingMessage) => {
    let liveSession: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let isClosed = false;

    let selectedVoice = 'Kore';
    let selectedLangName = 'English';
    try {
      const reqUrl = new URL(request.url || '/api/live', `http://${request.headers.host || 'localhost'}`);
      const requestedVoice = reqUrl.searchParams.get('voice') || '';
      if (ALLOWED_LIVE_VOICES.has(requestedVoice)) {
        selectedVoice = requestedVoice;
      }
      const requestedLang = (reqUrl.searchParams.get('lang') || 'en').toLowerCase();
      if (LANGUAGE_NAME_MAP[requestedLang]) {
        selectedLangName = LANGUAGE_NAME_MAP[requestedLang];
      }
    } catch {
      // Fallback to default Kore / English
    }

    const voiceSystemInstruction =
      selectedLangName !== 'English'
        ? `${LIVE_VOICE_SYSTEM_INSTRUCTION}\nSpeak and reply in ${selectedLangName} while pronouncing blood group codes clearly.`
        : LIVE_VOICE_SYSTEM_INSTRUCTION;

    const sendSafe = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    clientWs.on('close', () => {
      isClosed = true;
      try {
        liveSession?.close();
      } catch {
        // Ignore close cleanup errors
      }
      liveSession = null;
    });

    try {
      const liveAi = getLiveGeminiClient();
      const session = await liveAi.live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: selectedVoice },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: voiceSystemInstruction,
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (!content) return;

            if (content.interrupted) {
              sendSafe({ type: 'interrupted' });
            }

            if (content.inputTranscription?.text) {
              sendSafe({
                type: 'inputTranscript',
                text: content.inputTranscription.text,
              });
            }

            if (content.outputTranscription?.text) {
              sendSafe({
                type: 'outputTranscript',
                text: content.outputTranscription.text,
              });
            }

            for (const part of content.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendSafe({
                  type: 'audio',
                  audio: part.inlineData.data,
                });
              }
            }

            if (content.turnComplete) {
              sendSafe({ type: 'turnComplete' });
            }
          },
          onerror: (event: ErrorEvent) => {
            const parsed = parseGeminiError(
              event?.error ?? new Error(event?.message || 'Live voice session encountered an error.')
            );
            sendSafe({
              type: 'error',
              error: parsed.message,
            });
          },
          onclose: () => {
            if (!isClosed) {
              sendSafe({ type: 'closed' });
            }
          },
        },
      });

      if (isClosed) {
        session.close();
        return;
      }

      liveSession = session;
      sendSafe({ type: 'ready' });
    } catch (err) {
      const { message } = parseGeminiError(err);
      console.error('[/api/live] Connection error:', message);
      sendSafe({ type: 'error', error: message });
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (!liveSession) return;
      try {
        const msg = JSON.parse(raw.toString()) as {
          audio?: string;
          text?: string;
        };
        if (typeof msg.audio === 'string' && msg.audio.length > 0) {
          liveSession.sendRealtimeInput({
            audio: {
              data: msg.audio,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } else if (typeof msg.text === 'string' && msg.text.trim().length > 0) {
          liveSession.sendRealtimeInput({
            text: msg.text.trim().slice(0, 1000),
          });
        }
      } catch (err) {
        console.error('[/api/live] Message parse error:', err);
      }
    });
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Blood Donor Finder server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
