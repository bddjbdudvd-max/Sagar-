import React, { useState } from 'react';
import {
  BatteryCharging,
  Bell,
  ExternalLink,
  Flashlight,
  HardDrive,
  Lock,
  Music,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Sun,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { DeviceStatusSnapshot, NotificationItem } from '../types';
import { SUPPORTED_APP_LINKS, SupportedAppLink, formatRelativeDate } from '../lib/storage';

interface DeviceViewProps {
  deviceStatus: DeviceStatusSnapshot;
  mediaVolume: number;
  screenBrightness: number;
  musicPlaying: boolean;
  currentTrack: { title: string; subtitle: string };
  notifications: NotificationItem[];
  onRefreshStorage: () => void;
  onToggleFlashlight: () => Promise<void>;
  onToggleWakeLock: () => Promise<void>;
  onVolumeChange: (level: number) => void;
  onBrightnessChange: (level: number) => void;
  onMusicControl: (action: 'play' | 'pause' | 'next' | 'previous' | 'stop') => void;
  onReadNotification: (notif: NotificationItem) => void;
  onMarkNotificationsRead: () => void;
  statusMessage: string;
}

export const DeviceView: React.FC<DeviceViewProps> = ({
  deviceStatus,
  mediaVolume,
  screenBrightness,
  musicPlaying,
  currentTrack,
  notifications,
  onRefreshStorage,
  onToggleFlashlight,
  onToggleWakeLock,
  onVolumeChange,
  onBrightnessChange,
  onMusicControl,
  onReadNotification,
  onMarkNotificationsRead,
  statusMessage,
}) => {
  const [confirmApp, setConfirmApp] = useState<SupportedAppLink | null>(null);

  const storagePercent =
    deviceStatus.storageUsedMB !== null && deviceStatus.storageQuotaMB
      ? Math.min(100, Math.round((deviceStatus.storageUsedMB / deviceStatus.storageQuotaMB) * 1000) / 10)
      : 0;

  return (
    <div className="h-full overflow-y-auto px-4 pt-4 pb-8 sm:px-6 lg:px-10">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white sm:text-3xl">
              Device Hub
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Hardware status, supported Android app intents, and permission-safe controls.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshStorage}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-violet-500/20 dark:bg-[#0E111E] dark:text-slate-200"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>

        {statusMessage && (
          <div className="rounded-2xl border border-violet-500/25 bg-violet-50 px-4 py-3 text-xs text-violet-900 dark:bg-violet-500/10 dark:text-violet-200">
            {statusMessage}
          </div>
        )}

        {/* Live Telemetry Cards: Battery, Storage, Network */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="zara-glass rounded-3xl p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Battery</span>
              <BatteryCharging className="h-4 w-4 text-violet-500" />
            </div>
            <div className="mt-2 font-display text-3xl font-semibold text-slate-900 tabular-nums dark:text-white">
              {deviceStatus.batteryLevel !== null ? `${deviceStatus.batteryLevel}%` : 'Unavailable'}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {deviceStatus.batteryLevel !== null
                ? deviceStatus.batteryCharging
                  ? 'Charging'
                  : 'Discharging'
                : 'Browser does not expose Battery API'}
            </div>
            {deviceStatus.batteryLevel !== null && (
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                <div
                  className="h-full origin-left rounded-full bg-gradient-to-r from-violet-500 to-blue-500 transition-transform"
                  style={{ transform: `scaleX(${Math.max(0.02, deviceStatus.batteryLevel / 100)})` }}
                />
              </div>
            )}
          </div>

          <div className="zara-glass rounded-3xl p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Browser Storage</span>
              <HardDrive className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-2 font-display text-3xl font-semibold text-slate-900 tabular-nums dark:text-white">
              {deviceStatus.storageUsedMB !== null ? `${deviceStatus.storageUsedMB} MB` : 'N/A'}
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {deviceStatus.storageQuotaMB
                ? `of ${(deviceStatus.storageQuotaMB / 1024).toFixed(1)} GB quota (${storagePercent}%)`
                : 'Storage estimate unavailable'}
            </div>
            {deviceStatus.storageQuotaMB && (
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                <div
                  className="h-full origin-left rounded-full bg-gradient-to-r from-blue-500 to-indigo-400"
                  style={{ transform: `scaleX(${Math.max(0.02, storagePercent / 100)})` }}
                />
              </div>
            )}
          </div>

          <div className="zara-glass rounded-3xl p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Connectivity</span>
              {deviceStatus.online ? (
                <Wifi className="h-4 w-4 text-emerald-500" />
              ) : (
                <WifiOff className="h-4 w-4 text-amber-500" />
              )}
            </div>
            <div className="mt-2 font-display text-3xl font-semibold text-slate-900 dark:text-white">
              {deviceStatus.online ? 'Online' : 'Offline'}
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {deviceStatus.connectionType !== 'unknown'
                ? `${deviceStatus.connectionType.toUpperCase()}${deviceStatus.downlinkMbps ? ` · ${deviceStatus.downlinkMbps} Mbps` : ''}`
                : deviceStatus.isAndroid
                  ? 'Android device connected'
                  : 'Standard web connection'}
            </div>
          </div>
        </div>

        {/* Hardware & In-App Controls */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-4 zara-glass rounded-3xl p-5">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Quick Controls
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onToggleFlashlight}
                className={`flex min-h-[72px] flex-col items-start justify-between rounded-2xl border p-3.5 text-left transition ${
                  deviceStatus.torchActive
                    ? 'border-blue-400 bg-gradient-to-br from-violet-600 to-blue-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-violet-500/20 dark:bg-[#14192C] dark:text-slate-100'
                }`}
              >
                <Flashlight className="h-5 w-5" />
                <div>
                  <div className="text-sm font-medium">Flashlight</div>
                  <div className="text-[11px] opacity-75">
                    {deviceStatus.torchActive ? 'Active · Tap off' : 'Requests camera'}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={onToggleWakeLock}
                className={`flex min-h-[72px] flex-col items-start justify-between rounded-2xl border p-3.5 text-left transition ${
                  deviceStatus.wakeLockActive
                    ? 'border-violet-400 bg-gradient-to-br from-violet-600 to-indigo-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-violet-500/20 dark:bg-[#14192C] dark:text-slate-100'
                }`}
              >
                <Lock className="h-5 w-5" />
                <div>
                  <div className="text-sm font-medium">Keep Awake</div>
                  <div className="text-[11px] opacity-75">
                    {deviceStatus.wakeLockActive ? 'Screen active' : 'Allow screen timeout'}
                  </div>
                </div>
              </button>
            </div>

            <div className="space-y-3 pt-1">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                    <Volume2 className="h-4 w-4 text-violet-500" />
                    Assistant &amp; Media Volume
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">{mediaVolume}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={mediaVolume}
                  onChange={(e) => onVolumeChange(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-violet-600"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                    <Sun className="h-4 w-4 text-blue-500" />
                    Screen Brightness (In-App)
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">{screenBrightness}%</span>
                </div>
                <input
                  type="range"
                  min={35}
                  max={100}
                  value={screenBrightness}
                  onChange={(e) => onBrightnessChange(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-blue-600"
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Web apps dim only the app viewport. System-wide brightness requires Android <code className="font-mono">WRITE_SETTINGS</code> in a native APK.
                </p>
              </div>
            </div>
          </div>

          {/* Music Playback Controller */}
          <div className="flex flex-col justify-between zara-glass rounded-3xl p-5">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Focus Audio
                </h2>
                <Music className="h-4 w-4 text-blue-500" />
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Ambient playback controllable by voice (&ldquo;pause music&rdquo;, &ldquo;next track&rdquo;).
              </p>

              <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-violet-500/15 dark:bg-[#14192C]">
                <div className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {currentTrack.title}
                </div>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{currentTrack.subtitle}</div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => onMusicControl('previous')}
                aria-label="Previous track"
                className="flex h-12 w-12 items-center justify-center rounded-full border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/10"
              >
                <SkipBack className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => onMusicControl(musicPlaying ? 'pause' : 'play')}
                aria-label={musicPlaying ? 'Pause music' : 'Play music'}
                className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-blue-600 text-white transition hover:from-violet-500 hover:to-blue-500 active:scale-95"
              >
                {musicPlaying ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6 translate-x-0.5" />}
              </button>
              <button
                type="button"
                onClick={() => onMusicControl('next')}
                aria-label="Next track"
                className="flex h-12 w-12 items-center justify-center rounded-full border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/10"
              >
                <SkipForward className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Supported Android App Intents */}
        <div className="zara-glass rounded-3xl p-5">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Supported Apps &amp; Android Intents
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            ZARA asks confirmation before launching external apps or Android settings intents.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {SUPPORTED_APP_LINKS.map((app) => (
              <button
                key={app.id}
                type="button"
                onClick={() => setConfirmApp(app)}
                className="flex min-h-[76px] flex-col items-start justify-between rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-left transition hover:border-violet-400/50 dark:border-violet-500/15 dark:bg-[#14192C] dark:hover:border-violet-500/45"
              >
                <div className="flex w-full items-center justify-between text-xs font-medium text-slate-900 dark:text-white">
                  <span className="truncate">{app.name}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {app.requiresNativeNote ? 'APK intent' : app.category}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Notification Reader Queue */}
        <div className="zara-glass rounded-3xl p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-violet-500" />
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Notifications Queue
              </h2>
            </div>
            {notifications.some((n) => !n.read) && (
              <button
                type="button"
                onClick={onMarkNotificationsRead}
                className="text-xs font-medium text-violet-600 hover:underline dark:text-violet-400"
              >
                Mark all read
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            In-app reminders and assistant alerts. Reading notifications from other Android apps requires native <code className="font-mono">NotificationListenerService</code> permission in an APK.
          </p>

          <div className="mt-4 divide-y divide-slate-200/80 dark:divide-white/10">
            {notifications.map((n) => (
              <div key={n.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-900 dark:text-white">{n.app}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatRelativeDate(n.time)}</span>
                  </div>
                  <div className="mt-0.5 text-sm font-medium text-slate-800 dark:text-slate-100">{n.title}</div>
                  <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{n.body}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onReadNotification(n)}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Read
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Native APK Responsibility Notice */}
        <div className="zara-glass rounded-3xl p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-blue-500" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Security &amp; Native Android Boundaries
            </h2>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            ZARA AI never bypasses Android security or permission dialogs. Features like system-wide Accessibility Service automation, background screen-off wake-word service, reading other apps&apos; notifications, and modifying global system brightness/volume require packaging this app as a signed Android 14+ APK (for example with Capacitor) and granting explicit system permissions inside Android Settings.
          </p>
        </div>
      </div>

      {/* Confirmation dialog before launching external app/intent */}
      {confirmApp && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center">
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 dark:border-violet-500/25 dark:bg-[#0E111E]">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Open {confirmApp.name}?
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              {confirmApp.requiresNativeNote
                ? 'Android system settings intents work directly on Android devices inside a native APK or compatible Chrome handler.'
                : `ZARA will hand off to ${confirmApp.name} using its standard link handler.`}
            </p>
            <div className="mt-5 flex gap-2.5">
              <a
                href={confirmApp.url}
                target={confirmApp.url.startsWith('http') ? '_blank' : undefined}
                rel={confirmApp.url.startsWith('http') ? 'noopener noreferrer' : undefined}
                onClick={() => setConfirmApp(null)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-sm font-medium text-white"
              >
                Open
              </a>
              <button
                type="button"
                onClick={() => setConfirmApp(null)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-slate-200 text-sm font-medium text-slate-700 dark:border-white/10 dark:text-slate-200"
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
