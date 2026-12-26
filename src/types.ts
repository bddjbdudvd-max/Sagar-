export type AppTab = 'assistant' | 'studio' | 'device' | 'tasks' | 'settings';

export type AssistantLanguage = 'auto' | 'en' | 'ur' | 'hi' | 'sd';

export type AvatarState = 'idle' | 'listening' | 'thinking' | 'speaking';

export type ZaraVoiceId = 'Kore' | 'Zephyr';

export type StudioToolId =
  | 'photo'
  | 'image'
  | 'writer'
  | 'translator'
  | 'coder'
  | 'homework'
  | 'search'
  | 'summarizer'
  | 'calculator';

export interface GroundingSource {
  url: string;
  title?: string;
}

export interface AssistantActionProposal {
  id: string;
  name:
    | 'set_alarm'
    | 'create_reminder'
    | 'create_note'
    | 'create_task'
    | 'toggle_flashlight'
    | 'set_volume'
    | 'set_brightness'
    | 'open_app'
    | 'control_music'
    | 'check_device_status'
    | 'remember_preference';
  args: Record<string, unknown>;
  requiresConfirmation: boolean;
  summary: string;
  status: 'pending' | 'approved' | 'declined' | 'executed';
  resultMessage?: string;
}

export interface ChatAttachment {
  name: string;
  mimeType: string;
  dataBase64: string;
  previewUrl?: string;
  kind: 'image' | 'document';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  language?: AssistantLanguage;
  sources?: GroundingSource[];
  actions?: AssistantActionProposal[];
  attachment?: {
    name: string;
    mimeType: string;
    kind: 'image' | 'document';
    previewUrl?: string;
  };
  generatedImageUrl?: string;
  viaWakeWord?: boolean;
  error?: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  updatedAt: number;
  messages: ChatMessage[];
}

export interface TaskItem {
  id: string;
  title: string;
  completed: boolean;
  priority: 'low' | 'normal' | 'high';
  createdAt: number;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  createdAt: number;
}

export interface ReminderItem {
  id: string;
  title: string;
  dueTime: string;
  completed: boolean;
  createdAt: number;
}

export interface AlarmItem {
  id: string;
  label: string;
  time: string; // HH:MM 24h
  enabled: boolean;
  lastTriggeredDate?: string;
}

export interface MemoryItem {
  id: string;
  fact: string;
  createdAt: number;
}

export interface NotificationItem {
  id: string;
  app: string;
  title: string;
  body: string;
  time: number;
  read: boolean;
}

export type PowerMode = 'performance' | 'balanced' | 'eco';

export interface WakeWordSettings {
  enabled: boolean;
  phrases: string[];
  powerMode: PowerMode;
  sensitivity: number; // 0.05 to 0.95 (higher = triggers on quieter sounds)
  autoPauseLowBattery: boolean;
  lowBatteryThreshold: number; // percentage 5-50
  pauseWhenHidden: boolean;
  playChime: boolean;
  cooldownMs: number; // 400 - 2000ms
  continuousCaptureAfterWake: boolean;
}

export interface ZaraSettings {
  theme: 'dark' | 'light';
  language: AssistantLanguage;
  voiceId: ZaraVoiceId;
  useCloudTts: boolean;
  autoSpeak: boolean;
  speechRate: number;
  memoryEnabled: boolean;
  webSearchDefault: boolean;
  notificationsAllowed: boolean;
  wakeWord: WakeWordSettings;
}

export type MicPermissionState = 'prompt' | 'granted' | 'denied' | 'unsupported' | 'unknown';

export interface DeviceStatusSnapshot {
  batteryLevel: number | null;
  batteryCharging: boolean | null;
  batterySupported: boolean;
  storageUsedMB: number | null;
  storageQuotaMB: number | null;
  online: boolean;
  connectionType: string;
  downlinkMbps: number | null;
  torchSupported: boolean;
  torchActive: boolean;
  wakeLockSupported: boolean;
  wakeLockActive: boolean;
  userAgent: string;
  isAndroid: boolean;
}
