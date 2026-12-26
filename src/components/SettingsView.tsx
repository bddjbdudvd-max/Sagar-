import React, { useState } from 'react';
import {
  BatteryCharging,
  Brain,
  Download,
  History,
  Mic,
  Moon,
  Plus,
  Radio,
  Shield,
  Smartphone,
  Sun,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  ChatSession,
  MemoryItem,
  MicPermissionState,
  PowerMode,
  ZaraSettings,
} from '../types';
import { WakeEngineStatus } from '../lib/wakeWordEngine';
import { LANGUAGE_OPTIONS, formatRelativeDate } from '../lib/storage';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  settings: ZaraSettings;
  memories: MemoryItem[];
  chats: ChatSession[];
  activeChatId: string;
  micPermission: MicPermissionState;
  wakeStatus: WakeEngineStatus;
  wakeDetail: string;
  audioLevel: number;
  vadActive: boolean;
  batteryLevel: number | null;
  onUpdateSettings: (patch: Partial<ZaraSettings>) => void;
  onUpdateWakeWord: (patch: Partial<ZaraSettings['wakeWord']>) => void;
  onTestVoice: () => void;
  onAddMemory: (fact: string) => void;
  onDeleteMemory: (id: string) => void;
  onSelectChat: (id: string) => void;
  onDeleteChat: (id: string) => void;
  onClearAllChats: () => void;
  onExportChats: () => void;
  onRequestMicPermission: () => void;
}

const ToggleSwitch: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label: string }> = ({
  checked,
  onChange,
  label,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`relative h-7 w-12 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
      checked ? 'bg-gradient-to-r from-violet-600 to-blue-600' : 'bg-slate-300 dark:bg-white/15'
    }`}
  >
    <span
      className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white transition-transform ${
        checked ? 'translate-x-5' : ''
      }`}
    />
  </button>
);

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  memories,
  chats,
  activeChatId,
  micPermission,
  wakeStatus,
  wakeDetail,
  audioLevel,
  vadActive,
  batteryLevel,
  onUpdateSettings,
  onUpdateWakeWord,
  onTestVoice,
  onAddMemory,
  onDeleteMemory,
  onSelectChat,
  onDeleteChat,
  onClearAllChats,
  onExportChats,
  onRequestMicPermission,
}) => {
  const [newPhrase, setNewPhrase] = useState('');
  const [newMemory, setNewMemory] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const addPhrase = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPhrase.trim();
    if (!trimmed) return;
    if (settings.wakeWord.phrases.some((p) => p.toLowerCase() === trimmed.toLowerCase())) {
      setNewPhrase('');
      return;
    }
    onUpdateWakeWord({ phrases: [...settings.wakeWord.phrases, trimmed] });
    setNewPhrase('');
  };

  const removePhrase = (phrase: string) => {
    if (settings.wakeWord.phrases.length <= 1) return;
    onUpdateWakeWord({ phrases: settings.wakeWord.phrases.filter((p) => p !== phrase) });
  };

  return (
    <div className="h-full overflow-y-auto px-4 pt-4 pb-10 sm:px-6 lg:px-10">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white sm:text-3xl">
            Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Voice, wake-word battery controls, memory permissions, history, and Android setup.
          </p>
        </div>

        {/* Continuous Wake-Word Voice Activation Engine */}
        <section className="space-y-4 zara-glass rounded-3xl p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <Radio className="mt-0.5 h-5 w-5 shrink-0 text-blue-500" />
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Hands-Free Wake Word
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Battery-optimized continuous listener that triggers ZARA when you speak a custom wake phrase.
                </p>
              </div>
            </div>
            <ToggleSwitch
              label="Enable hands-free wake word"
              checked={settings.wakeWord.enabled}
              onChange={(enabled) => onUpdateWakeWord({ enabled })}
            />
          </div>

          {/* Microphone Permission Status */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-white/10 dark:bg-[#14192C]">
            <div className="flex items-center gap-2.5 text-xs">
              <Mic className="h-4 w-4 text-violet-500" />
              <div>
                <div className="font-medium text-slate-900 dark:text-white">
                  Microphone permission: <span className="capitalize">{micPermission}</span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Engine state: {wakeStatus.replace(/_/g, ' ')}
                  {wakeDetail ? ` · ${wakeDetail}` : ''}
                </div>
              </div>
            </div>
            {micPermission !== 'granted' && micPermission !== 'unsupported' && (
              <button
                type="button"
                onClick={onRequestMicPermission}
                className="min-h-[38px] rounded-lg bg-violet-600 px-3.5 text-xs font-medium text-white hover:bg-violet-500"
              >
                Allow Mic
              </button>
            )}
          </div>

          {/* Live VAD Meter */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Live voice activity gate</span>
              <span>{vadActive ? 'Speech detected' : 'Standby'}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
              <div
                className={`h-full origin-left rounded-full transition-transform duration-100 ${
                  vadActive ? 'bg-gradient-to-r from-violet-500 to-blue-400' : 'bg-violet-500/40'
                }`}
                style={{ transform: `scaleX(${Math.max(0.03, audioLevel)})` }}
              />
            </div>
          </div>

          {/* Custom Wake Phrases */}
          <div>
            <label className="text-xs font-medium text-slate-700 dark:text-slate-200">
              Custom wake phrases
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              {settings.wakeWord.phrases.map((phrase) => (
                <span
                  key={phrase}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 dark:border-violet-500/25 dark:bg-[#14192C] dark:text-slate-100"
                >
                  <span>{phrase}</span>
                  {settings.wakeWord.phrases.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removePhrase(phrase)}
                      aria-label={`Remove ${phrase}`}
                      className="text-slate-400 hover:text-rose-500"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </span>
              ))}
            </div>
            <form onSubmit={addPhrase} className="mt-2.5 flex gap-2">
              <input
                type="text"
                value={newPhrase}
                onChange={(e) => setNewPhrase(e.target.value)}
                placeholder="Add phrase (e.g. Suno Zara, سنڌي زارا)"
                className="min-h-[42px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-violet-500 focus:outline-none dark:border-violet-500/20 dark:bg-[#07080F] dark:text-white"
              />
              <button
                type="submit"
                className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-violet-500/25 dark:bg-[#14192C] dark:text-white"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </form>
          </div>

          {/* Power Mode Selector */}
          <div>
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                <BatteryCharging className="h-4 w-4 text-emerald-500" />
                Battery optimization mode
              </span>
              {batteryLevel !== null && (
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  Battery {batteryLevel}%
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'eco', title: 'Eco', desc: 'Lowest drain' },
                  { id: 'balanced', title: 'Balanced', desc: 'Recommended' },
                  { id: 'performance', title: 'Fast', desc: 'Instant wake' },
                ] as Array<{ id: PowerMode; title: string; desc: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdateWakeWord({ powerMode: m.id })}
                  className={`min-h-[54px] rounded-xl border p-2.5 text-center transition ${
                    settings.wakeWord.powerMode === m.id
                      ? 'border-violet-500 bg-violet-600/10 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200'
                      : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-white/10 dark:bg-[#14192C] dark:text-slate-300'
                  }`}
                >
                  <div className="text-xs font-semibold">{m.title}</div>
                  <div className="text-[10px] opacity-75">{m.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Sensitivity & Battery Threshold Sliders */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-200">Mic sensitivity</span>
                <span className="font-mono tabular-nums text-slate-500">
                  {Math.round(settings.wakeWord.sensitivity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={0.95}
                step={0.05}
                value={settings.wakeWord.sensitivity}
                onChange={(e) => onUpdateWakeWord({ sensitivity: Number(e.target.value) })}
                className="h-2 w-full cursor-pointer accent-violet-600"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-200">Auto-pause battery below</span>
                <span className="font-mono tabular-nums text-slate-500">
                  {settings.wakeWord.lowBatteryThreshold}%
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={45}
                step={5}
                value={settings.wakeWord.lowBatteryThreshold}
                onChange={(e) => onUpdateWakeWord({ lowBatteryThreshold: Number(e.target.value) })}
                className="h-2 w-full cursor-pointer accent-blue-600"
              />
            </div>
          </div>

          {/* Toggles */}
          <div className="divide-y divide-slate-200/80 pt-1 dark:divide-white/10">
            <div className="flex items-center justify-between gap-4 py-2.5">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-white">Pause when app is hidden</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Saves battery whenever you switch tabs or lock your phone.</div>
              </div>
              <ToggleSwitch
                label="Pause wake listener when hidden"
                checked={settings.wakeWord.pauseWhenHidden}
                onChange={(pauseWhenHidden) => onUpdateWakeWord({ pauseWhenHidden })}
              />
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-white">Auto-pause on low battery</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Suspends continuous listening while discharging below threshold.</div>
              </div>
              <ToggleSwitch
                label="Auto-pause on low battery"
                checked={settings.wakeWord.autoPauseLowBattery}
                onChange={(autoPauseLowBattery) => onUpdateWakeWord({ autoPauseLowBattery })}
              />
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-white">Play wake chime</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Gentle tone confirms ZARA heard your wake phrase.</div>
              </div>
              <ToggleSwitch
                label="Play wake chime"
                checked={settings.wakeWord.playChime}
                onChange={(playChime) => onUpdateWakeWord({ playChime })}
              />
            </div>
          </div>
        </section>

        {/* Voice, Language & Theme */}
        <section className="space-y-4 zara-glass rounded-3xl p-5">
          <div className="flex items-center gap-2.5">
            <Volume2 className="h-5 w-5 text-violet-500" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Voice &amp; Language
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-200">
                Conversation language
              </label>
              <select
                value={settings.language}
                onChange={(e) => onUpdateSettings({ language: e.target.value as ZaraSettings['language'] })}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 dark:border-violet-500/20 dark:bg-[#14192C] dark:text-white"
              >
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label} — {l.native}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-200">
                Female voice profile
              </label>
              <div className="flex gap-2">
                {(['Kore', 'Zephyr'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => onUpdateSettings({ voiceId: v })}
                    className={`min-h-[44px] flex-1 rounded-xl border text-xs font-medium transition ${
                      settings.voiceId === v
                        ? 'border-violet-500 bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-white/10 dark:bg-[#14192C] dark:text-slate-200'
                    }`}
                  >
                    {v === 'Kore' ? 'Kore (Warm)' : 'Zephyr (Bright)'}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={onTestVoice}
                  className="min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-violet-500/25 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  Test
                </button>
              </div>
            </div>
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-200">Speech speed</span>
              <span className="font-mono tabular-nums text-slate-500">{settings.speechRate.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={0.8}
              max={1.35}
              step={0.05}
              value={settings.speechRate}
              onChange={(e) => onUpdateSettings({ speechRate: Number(e.target.value) })}
              className="h-2 w-full cursor-pointer accent-violet-600"
            />
          </div>

          <div className="divide-y divide-slate-200/80 dark:divide-white/10">
            <div className="flex items-center justify-between gap-4 py-2.5">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-white">Natural neural voice (Cloud TTS)</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Uses ZARA&apos;s server-side Gemini female voice with browser speech fallback.</div>
              </div>
              <ToggleSwitch
                label="Use natural cloud TTS"
                checked={settings.useCloudTts}
                onChange={(useCloudTts) => onUpdateSettings({ useCloudTts })}
              />
            </div>

            <div className="flex items-center justify-between gap-4 py-2.5">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-white">Auto-speak replies</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Automatically read ZARA&apos;s responses aloud.</div>
              </div>
              <ToggleSwitch
                label="Auto-speak replies"
                checked={settings.autoSpeak}
                onChange={(autoSpeak) => onUpdateSettings({ autoSpeak })}
              />
            </div>

            <div className="flex items-center justify-between gap-4 py-2.5">
              <div className="flex items-center gap-2.5">
                {settings.theme === 'dark' ? <Moon className="h-4 w-4 text-violet-400" /> : <Sun className="h-4 w-4 text-amber-500" />}
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-white">Appearance</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Currently using {settings.theme === 'dark' ? 'Dark AMOLED mode' : 'Light mode'}.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
                className="min-h-[40px] rounded-xl border border-slate-200 px-3.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-violet-500/25 dark:text-slate-100 dark:hover:bg-white/10"
              >
                Switch to {settings.theme === 'dark' ? 'Light' : 'Dark'}
              </button>
            </div>
          </div>
        </section>

        {/* Memory & Preferences with Explicit Permission */}
        <section className="space-y-4 zara-glass rounded-3xl p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-2.5">
              <Brain className="mt-0.5 h-5 w-5 text-violet-500" />
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Memory Permission
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Only when enabled will ZARA store personal preferences locally on this device.
                </p>
              </div>
            </div>
            <ToggleSwitch
              label="Allow ZARA to remember preferences"
              checked={settings.memoryEnabled}
              onChange={(memoryEnabled) => onUpdateSettings({ memoryEnabled })}
            />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newMemory.trim()) return;
              onAddMemory(newMemory.trim());
              setNewMemory('');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={newMemory}
              onChange={(e) => setNewMemory(e.target.value)}
              placeholder="Add a preference (e.g. I prefer short answers in Urdu)"
              className="min-h-[42px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-violet-500 focus:outline-none dark:border-violet-500/20 dark:bg-[#07080F] dark:text-white"
            />
            <button
              type="submit"
              className="min-h-[42px] rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 text-xs font-medium text-white"
            >
              Save
            </button>
          </form>

          {memories.length > 0 && (
            <div className="divide-y divide-slate-200/80 dark:divide-white/10">
              {memories.map((m) => (
                <div key={m.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <span className="text-slate-800 dark:text-slate-200">{m.fact}</span>
                  <button
                    type="button"
                    onClick={() => onDeleteMemory(m.id)}
                    aria-label="Delete memory"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Chat History Management */}
        <section className="space-y-4 zara-glass rounded-3xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <History className="h-5 w-5 text-blue-500" />
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Conversation History
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onExportChats}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON
              </button>
              {chats.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-rose-500/30 px-3 text-xs font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear All
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-200/80 dark:divide-white/10">
            {chats.length === 0 ? (
              <p className="py-4 text-xs text-slate-500">No saved conversations yet.</p>
            ) : (
              chats.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => onSelectChat(c.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div
                      className={`truncate text-sm font-medium ${
                        c.id === activeChatId
                          ? 'text-violet-600 dark:text-violet-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {c.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {c.messages.length} messages · {formatRelativeDate(c.updatedAt)}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteChat(c.id)}
                    aria-label="Delete chat"
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Android PWA Installation & Native APK Packaging Guide */}
        <section className="space-y-4 zara-glass rounded-3xl p-5">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-5 w-5 text-violet-500" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Android Installation &amp; Native APK Notes
            </h2>
          </div>

          <PWAInstallButton />

          <div className="space-y-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            <p className="flex items-start gap-2">
              <Shield className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
              <span>
                <strong className="text-slate-900 dark:text-white">Works immediately as an Android 14+ PWA:</strong> Install directly from Chrome on OnePlus and other Android phones with full-screen display, offline shell caching, camera/flashlight torch (device dependent), live microphone commands, hands-free wake word while foregrounded, and server-secured Gemini AI.
              </span>
            </p>
            <p className="pl-6">
              <strong className="text-slate-900 dark:text-white">Requires a Native Android APK (e.g., Capacitor + Android Studio):</strong> Always-on screen-off wake-word Foreground Service, reading notifications from other apps (<code className="font-mono">NotificationListenerService</code>), Android Accessibility automation, system-wide brightness/volume sliders (<code className="font-mono">WRITE_SETTINGS</code>), and background native clock alarms. Keep your Gemini API key on your hosted backend server—never embed keys in an APK.
            </p>
          </div>
        </section>
      </div>

      {confirmClear && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center">
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 dark:border-violet-500/25 dark:bg-[#0E111E]">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Clear all conversations?
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              This permanently removes your saved chat history from this device.
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onClearAllChats();
                  setConfirmClear(false);
                }}
                className="min-h-[44px] flex-1 rounded-xl bg-rose-600 text-sm font-medium text-white hover:bg-rose-500"
              >
                Clear History
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[44px] flex-1 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 dark:border-white/10 dark:text-slate-200"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
