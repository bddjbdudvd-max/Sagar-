import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ai, audioAi, formatGeminiError, isGeminiConfigured } from './server/gemini.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '16mb' }));

// Allow Capacitor Android WebView origins to call hosted /api/* endpoints cleanly
app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  const allowed = new Set(['https://localhost', 'http://localhost', 'capacitor://localhost']);
  if (origin && (allowed.has(origin) || origin === process.env.APP_URL)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  next();
});

// Supported languages helper
const LANGUAGE_DIRECTIVES: Record<string, string> = {
  auto: 'Detect the language the user writes or speaks in (English, Urdu / اردو, Hindi / हिन्दी, or Sindhi / سنڌي) and respond naturally in that exact same language and script.',
  en: 'Respond in clear, warm, natural English.',
  ur: 'Respond in natural, polite Urdu (اردو script). Keep technical terms or code accurate and easy to understand.',
  hi: 'Respond in natural, polite Hindi (देवनागरी script). Keep technical terms or code accurate and easy to understand.',
  sd: 'Respond in natural, polite Sindhi (سنڌي script). Keep technical terms or code accurate and easy to understand.',
};

// Function declarations for ZARA AI voice commands & device actions
const ZARA_TOOLS = [
  {
    type: 'function' as const,
    name: 'set_alarm',
    description: 'Set an alarm for a specific time (24-hour HH:MM format) with an optional label.',
    parameters: {
      type: 'object',
      properties: {
        time: { type: 'string', description: '24-hour time formatted as HH:MM, e.g. 07:30 or 18:00.' },
        label: { type: 'string', description: 'Short label describing the alarm.' },
      },
      required: ['time'],
    },
  },
  {
    type: 'function' as const,
    name: 'create_reminder',
    description: 'Create a reminder for the user.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'What to remind the user about.' },
        dueTime: { type: 'string', description: 'Human-readable due time or date, e.g. Today 5:00 PM or Tomorrow morning.' },
      },
      required: ['title'],
    },
  },
  {
    type: 'function' as const,
    name: 'create_note',
    description: 'Save a new text note for the user.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Concise note title.' },
        content: { type: 'string', description: 'Body content of the note.' },
      },
      required: ['title', 'content'],
    },
  },
  {
    type: 'function' as const,
    name: 'create_task',
    description: 'Add a new to-do task for the user.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Actionable task title.' },
        priority: { type: 'string', enum: ['low', 'normal', 'high'], description: 'Task priority level.' },
      },
      required: ['title'],
    },
  },
  {
    type: 'function' as const,
    name: 'toggle_flashlight',
    description: 'Turn the device flashlight/torch on or off (requires explicit camera permission confirmation).',
    parameters: {
      type: 'object',
      properties: {
        state: { type: 'string', enum: ['on', 'off', 'toggle'], description: 'Desired flashlight state.' },
      },
      required: ['state'],
    },
  },
  {
    type: 'function' as const,
    name: 'set_volume',
    description: 'Adjust the in-app assistant / media playback volume level (0 to 100).',
    parameters: {
      type: 'object',
      properties: {
        level: { type: 'number', description: 'Target volume percentage from 0 to 100.' },
      },
      required: ['level'],
    },
  },
  {
    type: 'function' as const,
    name: 'set_brightness',
    description: 'Adjust the in-app screen dimmer / display brightness level (10 to 100).',
    parameters: {
      type: 'object',
      properties: {
        level: { type: 'number', description: 'Target brightness percentage from 10 to 100.' },
      },
      required: ['level'],
    },
  },
  {
    type: 'function' as const,
    name: 'open_app',
    description: 'Request opening a supported Android app or settings page (e.g., Settings, YouTube, Maps, WhatsApp, Spotify, Calculator, Clock, Camera, Phone, Email).',
    parameters: {
      type: 'object',
      properties: {
        appName: { type: 'string', description: 'Name of the app or settings screen to open.' },
      },
      required: ['appName'],
    },
  },
  {
    type: 'function' as const,
    name: 'control_music',
    description: 'Control in-app focus music / media playback.',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['play', 'pause', 'next', 'previous', 'stop'], description: 'Playback control command.' },
      },
      required: ['action'],
    },
  },
  {
    type: 'function' as const,
    name: 'check_device_status',
    description: 'Check battery level, storage quota, and internet connectivity status.',
    parameters: {
      type: 'object',
      properties: {
        focus: { type: 'string', enum: ['all', 'battery', 'storage', 'network'], description: 'Which device status metric to highlight.' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'remember_preference',
    description: 'Propose remembering a user preference or personal fact (only executed if memory permission is enabled and user confirms).',
    parameters: {
      type: 'object',
      properties: {
        fact: { type: 'string', description: 'Short fact or preference to remember.' },
      },
      required: ['fact'],
    },
  },
];

const SENSITIVE_ACTIONS = new Set([
  'toggle_flashlight',
  'open_app',
  'set_volume',
  'set_brightness',
  'remember_preference',
  'set_alarm',
]);

function summarizeAction(name: string, args: Record<string, unknown>): string {
  switch (name) {
    case 'set_alarm':
      return `Set alarm for ${args.time || 'specified time'}${args.label ? ` (${args.label})` : ''}`;
    case 'create_reminder':
      return `Add reminder: "${args.title}"${args.dueTime ? ` · ${args.dueTime}` : ''}`;
    case 'create_note':
      return `Save note: "${args.title}"`;
    case 'create_task':
      return `Add task: "${args.title}"`;
    case 'toggle_flashlight':
      return `Turn flashlight ${args.state || 'toggle'} (requests camera permission)`;
    case 'set_volume':
      return `Set media volume to ${args.level ?? 50}%`;
    case 'set_brightness':
      return `Set screen brightness to ${args.level ?? 80}%`;
    case 'open_app':
      return `Open ${args.appName || 'app'}`;
    case 'control_music':
      return `Music playback: ${args.action}`;
    case 'check_device_status':
      return `Read device ${args.focus || 'battery, storage & network'} status`;
    case 'remember_preference':
      return `Remember preference: "${args.fact}"`;
    default:
      return `Run ${name}`;
  }
}

function buildSystemInstruction(language: string, memories: string[], memoryEnabled: boolean): string {
  const langRule = LANGUAGE_DIRECTIVES[language] || LANGUAGE_DIRECTIVES.auto;
  const memoryBlock =
    memoryEnabled && memories.length > 0
      ? `\n\nSaved user preferences (permitted by user):\n${memories.map((m) => `- ${m}`).join('\n')}`
      : '';

  return `You are ZARA AI, a warm, articulate, intelligent, and futuristic personal female AI assistant designed for Android.
Personality:
- Helpful, respectful, calm, concise yet thorough when explaining concepts.
- Never claim to bypass Android security or permission controls. If the user asks for something requiring native Android system privileges (like silently reading other apps' notifications or changing system-wide accessibility settings), politely explain that it requires explicit Android permission in the native APK wrapper.
- Speak naturally as a helpful assistant in conversations (suitable for text-to-speech playback—avoid excessive emojis or noisy markdown clutter in short spoken replies).
- ${langRule}
- When the user asks to perform an action (set an alarm, create a reminder/note/task, toggle flashlight, adjust volume/brightness, open an app, control music, check battery/storage/network, or remember a preference), call the corresponding tool function. Always confirm briefly in text as well so the user receives a friendly spoken confirmation.${memoryBlock}`;
}

function extractSources(steps: unknown[] | undefined): Array<{ url: string; title?: string }> {
  const map = new Map<string, { url: string; title?: string }>();
  if (!Array.isArray(steps)) return [];
  for (const rawStep of steps) {
    const step = rawStep as { type?: string; content?: Array<{ type?: string; annotations?: Array<{ type?: string; url?: string; title?: string }> }> };
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if (ann.type === 'url_citation' && ann.url && !map.has(ann.url)) {
              map.set(ann.url, { url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }
  return Array.from(map.values());
}

// Health check (never leaks secrets)
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    aiConfigured: isGeminiConfigured(),
    service: 'ZARA AI Backend',
  });
});

// Primary multilingual assistant chat + tools + search grounding + multimodal attachments
app.post('/api/chat', async (req: Request, res: Response) => {
  try {
    if (!isGeminiConfigured()) {
      return res.status(503).json({
        error: 'ZARA AI server key is not configured yet. Please check Settings > Secrets.',
        code: 'API_KEY_MISSING',
      });
    }

    const {
      message = '',
      history = [],
      language = 'auto',
      useWebSearch = false,
      memoryEnabled = false,
      memories = [],
      attachment = null,
    } = req.body as {
      message?: string;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
      language?: string;
      useWebSearch?: boolean;
      memoryEnabled?: boolean;
      memories?: string[];
      attachment?: { mimeType: string; dataBase64: string; name?: string; kind?: string } | null;
    };

    const trimmedMsg = String(message || '').trim();
    if (!trimmedMsg && !attachment) {
      return res.status(400).json({ error: 'Please provide a message or attachment.' });
    }

    const safeMemories = Array.isArray(memories)
      ? memories.filter((m): m is string => typeof m === 'string').slice(0, 20)
      : [];

    const recentHistory = Array.isArray(history) ? history.slice(-10) : [];
    const contextTranscript = recentHistory
      .filter((item) => item && typeof item.text === 'string' && item.text.trim())
      .map((item) => `${item.role === 'user' ? 'User' : 'ZARA'}: ${item.text.slice(0, 1200)}`)
      .join('\n');

    const promptText = contextTranscript
      ? `Previous conversation context:\n${contextTranscript}\n\nLatest user message:\n${trimmedMsg || 'Please analyze the attached file.'}`
      : trimmedMsg || 'Please analyze the attached file.';

    const inputPayload = attachment?.dataBase64
      ? [
          attachment.kind === 'image' || attachment.mimeType?.startsWith('image/')
            ? {
                type: 'image' as const,
                mime_type: attachment.mimeType || 'image/jpeg',
                data: attachment.dataBase64,
              }
            : {
                type: 'document' as const,
                mime_type: attachment.mimeType || 'application/pdf',
                data: attachment.dataBase64,
              },
          {
            type: 'text' as const,
            text: promptText,
          },
        ]
      : promptText;

    const tools: Array<Record<string, unknown>> = [...ZARA_TOOLS];
    if (useWebSearch) {
      tools.push({ type: 'google_search' });
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: inputPayload as never,
      system_instruction: buildSystemInstruction(language, safeMemories, Boolean(memoryEnabled)),
      tools: tools as never,
      store: false,
    });

    const sources = extractSources(interaction.steps as unknown[] | undefined);
    const functionCalls = ((interaction.steps ?? []) as Array<{ type?: string; id?: string; name?: string; arguments?: Record<string, unknown> }>).filter(
      (step) => step.type === 'function_call' && step.name
    );

    const actions = functionCalls.map((call, idx) => {
      const name = call.name!;
      const args = (call.arguments && typeof call.arguments === 'object' ? call.arguments : {}) as Record<string, unknown>;
      return {
        id: call.id || `act-${Date.now()}-${idx}`,
        name,
        args,
        requiresConfirmation: SENSITIVE_ACTIONS.has(name),
        summary: summarizeAction(name, args),
        status: SENSITIVE_ACTIONS.has(name) ? 'pending' : 'approved',
      };
    });

    let text = (interaction.output_text ?? '').trim();
    if (!text && actions.length > 0) {
      const first = actions[0];
      text = first.requiresConfirmation
        ? `I'm ready to ${first.summary.toLowerCase()}. Please confirm below before I proceed.`
        : `Done — I'll ${first.summary.toLowerCase()}.`;
    } else if (!text) {
      text = "I didn't receive a clear response for that request. Please try rephrasing.";
    }

    return res.json({
      text,
      sources,
      actions,
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    return res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
  }
});

// Dedicated AI Studio endpoint: photo, writer, translator, coder, homework, search, summarizer, calculator
app.post('/api/studio', async (req: Request, res: Response) => {
  try {
    if (!isGeminiConfigured()) {
      return res.status(503).json({
        error: 'ZARA AI server key is not configured yet. Please check Settings > Secrets.',
        code: 'API_KEY_MISSING',
      });
    }

    const {
      tool = 'writer',
      prompt = '',
      targetLanguage = 'ur',
      tone = 'Professional',
      codeLanguage = 'TypeScript',
      subject = 'General',
      attachment = null,
    } = req.body as {
      tool?: string;
      prompt?: string;
      targetLanguage?: string;
      tone?: string;
      codeLanguage?: string;
      subject?: string;
      attachment?: { mimeType: string; dataBase64: string; kind?: string } | null;
    };

    const userText = String(prompt || '').trim();
    if (!userText && !attachment) {
      return res.status(400).json({ error: 'Please enter content or attach a file.' });
    }

    const langNameMap: Record<string, string> = {
      en: 'English',
      ur: 'Urdu (اردو script)',
      hi: 'Hindi (हिन्दी Devanagari script)',
      sd: 'Sindhi (سنڌي script)',
      auto: 'English',
    };

    let systemInstruction = 'You are ZARA AI, an expert personal assistant.';
    let tools: Array<Record<string, unknown>> | undefined;

    switch (tool) {
      case 'photo':
        systemInstruction = `You are ZARA AI's visual analyst. Examine the uploaded photo carefully and describe details, text (OCR), objects, or answer the user's question clearly and helpfully. ${LANGUAGE_DIRECTIVES[targetLanguage] || LANGUAGE_DIRECTIVES.auto}`;
        break;
      case 'writer':
        systemInstruction = `You are ZARA AI's writing assistant. Draft polished, clear, engaging text in a ${tone} tone. ${LANGUAGE_DIRECTIVES[targetLanguage] || LANGUAGE_DIRECTIVES.auto}`;
        break;
      case 'translator':
        systemInstruction = `You are ZARA AI's precision multilingual translator specializing in English, Urdu, Hindi, and Sindhi. Translate the user's text accurately into ${langNameMap[targetLanguage] || 'Urdu (اردو script)'}, preserving tone and meaning. Include the translated text first, followed by a brief pronunciation guide in Latin script if helpful.`;
        break;
      case 'coder':
        systemInstruction = `You are ZARA AI's senior coding assistant. Write clean, modern, well-commented ${codeLanguage} code, explain the logic concisely, and point out edge cases or bugs when asked.`;
        break;
      case 'homework':
        systemInstruction = `You are ZARA AI's patient tutor for ${subject}. Solve the problem step by step so the student actually learns the method, clearly highlighting the final answer. ${LANGUAGE_DIRECTIVES[targetLanguage] || LANGUAGE_DIRECTIVES.auto}`;
        break;
      case 'search':
        systemInstruction = `You are ZARA AI's live web researcher. Provide accurate, up-to-date answers grounded in web search results with concise bullet takeaways. ${LANGUAGE_DIRECTIVES[targetLanguage] || LANGUAGE_DIRECTIVES.auto}`;
        tools = [{ type: 'google_search' }];
        break;
      case 'summarizer':
        systemInstruction = `You are ZARA AI's document summarizer. Extract: 1) Executive Summary (2-3 sentences), 2) Key Takeaways (concise bullets), and 3) Action Items or Important Dates (if any). ${LANGUAGE_DIRECTIVES[targetLanguage] || LANGUAGE_DIRECTIVES.auto}`;
        break;
      case 'calculator':
        systemInstruction = `You are ZARA AI's math & word-problem calculator. Show the formula, clean step-by-step arithmetic, and a clear Final Answer.`;
        break;
      default:
        break;
    }

    const inputPayload = attachment?.dataBase64
      ? [
          attachment.kind === 'image' || attachment.mimeType?.startsWith('image/')
            ? { type: 'image' as const, mime_type: attachment.mimeType || 'image/jpeg', data: attachment.dataBase64 }
            : { type: 'document' as const, mime_type: attachment.mimeType || 'application/pdf', data: attachment.dataBase64 },
          { type: 'text' as const, text: userText || 'Please analyze this attachment.' },
        ]
      : userText;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: inputPayload as never,
      system_instruction: systemInstruction,
      ...(tools ? { tools: tools as never } : {}),
      store: false,
    });

    const sources = extractSources(interaction.steps as unknown[] | undefined);
    return res.json({
      text: (interaction.output_text ?? '').trim() || 'No output returned.',
      sources,
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    return res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
  }
});

// AI Image Generation via gemini-3.1-flash-lite-image
app.post('/api/image/generate', async (req: Request, res: Response) => {
  try {
    if (!isGeminiConfigured()) {
      return res.status(503).json({
        error: 'ZARA AI server key is not configured yet. Please check Settings > Secrets.',
        code: 'API_KEY_MISSING',
      });
    }

    const { prompt = '', aspectRatio = '1:1' } = req.body as {
      prompt?: string;
      aspectRatio?: string;
    };

    const trimmed = String(prompt || '').trim();
    if (!trimmed) {
      return res.status(400).json({ error: 'Please describe the image you want ZARA to generate.' });
    }

    const allowedRatios = new Set(['1:1', '3:4', '4:3', '9:16', '16:9']);
    const safeRatio = allowedRatios.has(aspectRatio) ? aspectRatio : '1:1';

    const interaction = await ai.interactions.create({
      model: 'gemini-3.1-flash-lite-image',
      input: trimmed,
      response_format: {
        type: 'image',
        aspect_ratio: safeRatio as '1:1' | '3:4' | '4:3' | '9:16' | '16:9',
      },
      store: false,
    });

    const img = interaction.output_image;
    if (!img?.data) {
      return res.status(502).json({
        error: 'The image generator returned no image. Try adjusting your prompt.',
        code: 'NO_IMAGE_OUTPUT',
      });
    }

    const mimeType = img.mime_type || 'image/png';
    return res.json({
      imageUrl: `data:${mimeType};base64,${img.data}`,
      mimeType,
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    const extraHint =
      formatted.status === 429 || formatted.status === 403
        ? ' Image generation requires a billing-enabled Gemini API key in Settings > Secrets.'
        : '';
    return res.status(formatted.status).json({
      error: formatted.message + extraHint,
      code: formatted.code,
    });
  }
});

// Natural female voice Text-to-Speech via audioAi (v1beta) + gemini-3.8-flash-lite-tts
app.post('/api/voice/tts', async (req: Request, res: Response) => {
  try {
    if (!isGeminiConfigured()) {
      return res.status(503).json({ error: 'AI voice requires a configured server API key.', code: 'API_KEY_MISSING' });
    }

    const { text = '', voice = 'Kore', language = 'en' } = req.body as {
      text?: string;
      voice?: string;
      language?: string;
    };

    const cleanText = String(text || '')
      .replace(/```[\s\S]*?```/g, 'Code block omitted.')
      .replace(/[#*_`>~]/g, '')
      .trim()
      .slice(0, 1200);

    if (!cleanText) {
      return res.status(400).json({ error: 'No text provided for speech synthesis.' });
    }

    const safeVoice = voice === 'Zephyr' ? 'Zephyr' : 'Kore';
    const bcpMap: Record<string, string> = {
      en: 'en-US',
      ur: 'ur-PK',
      hi: 'hi-IN',
      sd: 'sd-PK',
      auto: 'en-US',
    };

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: cleanText,
          annotations: [
            {
              type: 'speech_metadata',
              style: 'Warm, calm, articulate, natural female personal assistant voice',
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: bcpMap[language] || 'en-US',
            voice: safeVoice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      return res.status(502).json({ error: 'Speech synthesis returned empty audio.' });
    }

    return res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    return res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
  }
});

// Audio transcription via audioAi (v1beta) + gemini-3.5-transcribe
app.post('/api/voice/transcribe', async (req: Request, res: Response) => {
  try {
    if (!isGeminiConfigured()) {
      return res.status(503).json({ error: 'Transcription requires a configured server API key.', code: 'API_KEY_MISSING' });
    }

    const { audioBase64 = '', mimeType = 'audio/webm', language = 'auto' } = req.body as {
      audioBase64?: string;
      mimeType?: string;
      language?: string;
    };

    if (!audioBase64) {
      return res.status(400).json({ error: 'No audio recording received.' });
    }

    const promptHint =
      language === 'ur'
        ? 'Transcribe this speech accurately in Urdu (or English words spoken).'
        : language === 'hi'
          ? 'Transcribe this speech accurately in Hindi (or English words spoken).'
          : language === 'sd'
            ? 'Transcribe this speech accurately in Sindhi (or Urdu/English words spoken).'
            : 'Transcribe this audio accurately in its spoken language (English, Urdu, Hindi, or Sindhi). Return only the spoken transcript.';

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: audioBase64,
          mime_type: mimeType.split(';')[0] || 'audio/webm',
        },
        {
          type: 'text',
          text: promptHint,
        },
      ],
      store: false,
    });

    return res.json({
      transcript: (interaction.output_text ?? '').trim(),
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    return res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
  }
});

// Serve frontend (Vite dev middleware in dev, dist/ in production)
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ZARA AI server running on http://0.0.0.0:${PORT} (AI configured: ${isGeminiConfigured()})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ZARA AI server:', err);
  process.exit(1);
});
