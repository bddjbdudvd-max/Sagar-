import { GoogleGenAI } from '@google/genai';

const apiKey = process.env.GEMINI_API_KEY;

export function isGeminiConfigured(): boolean {
  return Boolean(apiKey && apiKey.trim().length > 0);
}

// Primary client for text, multimodal, search grounding, function calling, and image generation.
export const ai = new GoogleGenAI({
  apiKey: apiKey || '',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client required for gemini-3.5-transcribe and gemini-3.8-flash-lite-tts.
export const audioAi = new GoogleGenAI({
  apiKey: apiKey || '',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export interface FormattedApiError {
  status: number;
  message: string;
  code: string;
}

export function formatGeminiError(err: unknown): FormattedApiError {
  const raw = err as { status?: number; message?: string; error?: { message?: string; code?: number; status?: string } };
  const status = raw?.status ?? raw?.error?.code ?? 500;
  const msg = raw?.error?.message || raw?.message || 'Unexpected AI service error.';

  if (!isGeminiConfigured()) {
    return {
      status: 503,
      code: 'API_KEY_MISSING',
      message: 'ZARA AI server key is not configured yet. Please check Settings > Secrets in AI Studio.',
    };
  }

  if (status === 403 || /PERMISSION_DENIED|API_KEY_INVALID/i.test(msg)) {
    return {
      status: 403,
      code: 'API_KEY_INVALID',
      message: 'The server API key appears invalid or lacks permission. Please verify it in Settings > Secrets.',
    };
  }

  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(msg)) {
    return {
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      message: 'Quota limit reached or this feature requires a billing-enabled API key in Settings > Secrets.',
    };
  }

  if (status === 404 || /NOT_FOUND/i.test(msg)) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: 'The requested AI model is currently unavailable. Please try again shortly.',
    };
  }

  return {
    status: typeof status === 'number' && status >= 400 && status < 600 ? status : 500,
    code: 'AI_ERROR',
    message: msg.slice(0, 320),
  };
}
