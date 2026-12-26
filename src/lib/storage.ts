import {
  AlarmItem,
  AssistantLanguage,
  ChatSession,
  MemoryItem,
  NoteItem,
  NotificationItem,
  ReminderItem,
  TaskItem,
  ZaraSettings,
} from '../types';

export const STORAGE_KEYS = {
  settings: 'zara_ai_settings_v1',
  chats: 'zara_ai_chats_v1',
  tasks: 'zara_ai_tasks_v1',
  notes: 'zara_ai_notes_v1',
  reminders: 'zara_ai_reminders_v1',
  alarms: 'zara_ai_alarms_v1',
  memories: 'zara_ai_memories_v1',
  notifications: 'zara_ai_notifications_v1',
};

export const DEFAULT_SETTINGS: ZaraSettings = {
  theme: 'dark',
  language: 'auto',
  voiceId: 'Kore',
  useCloudTts: true,
  autoSpeak: true,
  speechRate: 1.0,
  memoryEnabled: false, // explicit opt-in permission
  webSearchDefault: false,
  notificationsAllowed: false,
  wakeWord: {
    enabled: false, // never silently grab mic without explicit user activation
    phrases: ['Hey Zara', 'Zara', 'اے زارا', 'हे ज़ारा'],
    powerMode: 'balanced',
    sensitivity: 0.55,
    autoPauseLowBattery: true,
    lowBatteryThreshold: 20,
    pauseWhenHidden: true,
    playChime: true,
    cooldownMs: 900,
    continuousCaptureAfterWake: true,
  },
};

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-welcome',
    app: 'ZARA AI',
    title: 'Voice Assistant Ready',
    body: 'Tap the microphone or enable Hands-Free Wake Word to talk in English, Urdu, Hindi, or Sindhi.',
    time: Date.now() - 120_000,
    read: false,
  },
];

export const LANGUAGE_OPTIONS: Array<{ id: AssistantLanguage; label: string; native: string; speechCode: string; rtl?: boolean }> = [
  { id: 'auto', label: 'Auto', native: 'Auto Detect', speechCode: 'en-US' },
  { id: 'en', label: 'English', native: 'English', speechCode: 'en-US' },
  { id: 'ur', label: 'Urdu', native: 'اردو', speechCode: 'ur-PK', rtl: true },
  { id: 'hi', label: 'Hindi', native: 'हिन्दी', speechCode: 'hi-IN' },
  { id: 'sd', label: 'Sindhi', native: 'سنڌي', speechCode: 'sd-PK', rtl: true },
];

export function isRtlText(text: string): boolean {
  // Arabic / Urdu / Sindhi Unicode blocks
  return /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function mergeSettings(saved: Partial<ZaraSettings> | null): ZaraSettings {
  if (!saved) return DEFAULT_SETTINGS;
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    wakeWord: {
      ...DEFAULT_SETTINGS.wakeWord,
      ...(saved.wakeWord || {}),
    },
  };
}

export function createNewSession(): ChatSession {
  return {
    id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: 'New Conversation',
    updatedAt: Date.now(),
    messages: [],
  };
}

export function loadInitialData(): {
  settings: ZaraSettings;
  chats: ChatSession[];
  tasks: TaskItem[];
  notes: NoteItem[];
  reminders: ReminderItem[];
  alarms: AlarmItem[];
  memories: MemoryItem[];
  notifications: NotificationItem[];
} {
  return {
    settings: mergeSettings(loadJson<Partial<ZaraSettings> | null>(STORAGE_KEYS.settings, null)),
    chats: loadJson<ChatSession[]>(STORAGE_KEYS.chats, []),
    tasks: loadJson<TaskItem[]>(STORAGE_KEYS.tasks, []),
    notes: loadJson<NoteItem[]>(STORAGE_KEYS.notes, []),
    reminders: loadJson<ReminderItem[]>(STORAGE_KEYS.reminders, []),
    alarms: loadJson<AlarmItem[]>(STORAGE_KEYS.alarms, []),
    memories: loadJson<MemoryItem[]>(STORAGE_KEYS.memories, []),
    notifications: loadJson<NotificationItem[]>(STORAGE_KEYS.notifications, INITIAL_NOTIFICATIONS),
  };
}

// Safe recursive-descent math evaluator (no eval / new Function)
export function evaluateMathExpression(expr: string): { ok: true; result: number } | { ok: false; error: string } {
  const cleaned = expr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/\^/g, '**')
    .replace(/π/gi, String(Math.PI))
    .replace(/\s+/g, '');

  if (!cleaned) return { ok: false, error: 'Enter a mathematical expression.' };
  if (/[^0-9+\-*/().%]/.test(cleaned)) {
    return { ok: false, error: 'Use numbers and + - * / ^ ( ) % operators, or click Solve with AI.' };
  }

  let i = 0;

  const parseExpression = (): number => {
    let val = parseTerm();
    while (i < cleaned.length && (cleaned[i] === '+' || cleaned[i] === '-')) {
      const op = cleaned[i++];
      const right = parseTerm();
      val = op === '+' ? val + right : val - right;
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parsePower();
    while (i < cleaned.length && (cleaned[i] === '*' || cleaned[i] === '/' || cleaned[i] === '%')) {
      const op = cleaned[i++];
      if (op === '*' && cleaned[i] === '*') {
        i++;
        const exp = parsePower();
        val = Math.pow(val, exp);
      } else {
        const right = parsePower();
        if (op === '*') val *= right;
        else if (op === '/') {
          if (right === 0) throw new Error('Cannot divide by zero.');
          val /= right;
        } else {
          val %= right;
        }
      }
    }
    return val;
  };

  const parsePower = (): number => {
    let val = parseUnary();
    while (cleaned[i] === '*' && cleaned[i + 1] === '*') {
      i += 2;
      val = Math.pow(val, parseUnary());
    }
    return val;
  };

  const parseUnary = (): number => {
    if (cleaned[i] === '+') {
      i++;
      return parseUnary();
    }
    if (cleaned[i] === '-') {
      i++;
      return -parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    if (cleaned[i] === '(') {
      i++;
      const val = parseExpression();
      if (cleaned[i] !== ')') throw new Error('Missing closing parenthesis.');
      i++;
      return val;
    }
    const start = i;
    while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) i++;
    if (start === i) throw new Error('Invalid syntax.');
    const num = Number(cleaned.slice(start, i));
    if (!Number.isFinite(num)) throw new Error('Invalid number.');
    return num;
  };

  try {
    const result = parseExpression();
    if (i !== cleaned.length) return { ok: false, error: 'Unexpected characters in expression.' };
    if (!Number.isFinite(result)) return { ok: false, error: 'Result is out of range.' };
    return { ok: true, result: Math.round(result * 1e10) / 1e10 };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid expression.' };
  }
}

export interface SupportedAppLink {
  id: string;
  name: string;
  subtitle: string;
  url: string;
  category: 'Apps' | 'System' | 'Media';
  requiresNativeNote?: boolean;
}

export const SUPPORTED_APP_LINKS: SupportedAppLink[] = [
  { id: 'youtube', name: 'YouTube', subtitle: 'Open video app or web player', url: 'https://m.youtube.com', category: 'Media' },
  { id: 'maps', name: 'Google Maps', subtitle: 'Open navigation & directions', url: 'https://maps.google.com', category: 'Apps' },
  { id: 'whatsapp', name: 'WhatsApp', subtitle: 'Launch chat messenger', url: 'https://wa.me/', category: 'Apps' },
  { id: 'spotify', name: 'Spotify', subtitle: 'Open music streaming', url: 'https://open.spotify.com', category: 'Media' },
  { id: 'gmail', name: 'Email', subtitle: 'Open default mail composer', url: 'mailto:', category: 'Apps' },
  { id: 'phone', name: 'Phone Dialer', subtitle: 'Open native dial pad', url: 'tel:', category: 'System' },
  {
    id: 'settings',
    name: 'Android Settings',
    subtitle: 'Opens Settings via APK intent',
    url: 'intent:#Intent;action=android.settings.SETTINGS;end',
    category: 'System',
    requiresNativeNote: true,
  },
  {
    id: 'wifi',
    name: 'Wi-Fi Settings',
    subtitle: 'Opens Wi-Fi panel via APK intent',
    url: 'intent:#Intent;action=android.settings.WIFI_SETTINGS;end',
    category: 'System',
    requiresNativeNote: true,
  },
];

export function resolveAppUrl(appName: string): SupportedAppLink | null {
  const q = appName.toLowerCase().trim();
  const match = SUPPORTED_APP_LINKS.find(
    (item) => item.id === q || item.name.toLowerCase().includes(q) || q.includes(item.id)
  );
  if (match) return match;
  if (q.includes('music')) return SUPPORTED_APP_LINKS.find((a) => a.id === 'spotify') || null;
  if (q.includes('map') || q.includes('navigation')) return SUPPORTED_APP_LINKS.find((a) => a.id === 'maps') || null;
  if (q.includes('mail') || q.includes('gmail')) return SUPPORTED_APP_LINKS.find((a) => a.id === 'gmail') || null;
  if (q.includes('call') || q.includes('dial')) return SUPPORTED_APP_LINKS.find((a) => a.id === 'phone') || null;
  if (q.includes('setting')) return SUPPORTED_APP_LINKS.find((a) => a.id === 'settings') || null;
  return null;
}

export function formatTimeShort(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatRelativeDate(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric' });
}
