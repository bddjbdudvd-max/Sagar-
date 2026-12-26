import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  MessageSquare,
  Plus,
  Settings,
  Smartphone,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import {
  AlarmItem,
  AppTab,
  AssistantActionProposal,
  AssistantLanguage,
  AvatarState,
  ChatAttachment,
  ChatMessage,
  ChatSession,
  GroundingSource,
  MemoryItem,
  MicPermissionState,
  NoteItem,
  NotificationItem,
  ReminderItem,
  TaskItem,
  ZaraSettings,
} from './types';
import {
  STORAGE_KEYS,
  LANGUAGE_OPTIONS,
  createNewSession,
  loadInitialData,
  resolveAppUrl,
  saveJson,
  formatRelativeDate,
} from './lib/storage';
import {
  FocusAudioPlayer,
  playAlarmChime,
  playWakeChime,
  speakZaraText,
  stopSpeaking,
} from './lib/audioChime';
import {
  WakeDetectionResult,
  WakeEngineStatus,
  WakeWordEngine,
  queryMicrophonePermission,
  requestMicrophoneStream,
} from './lib/wakeWordEngine';
import { useDeviceStatus } from './hooks/useDeviceStatus';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { useVoiceInput } from './hooks/useVoiceInput';
import { apiUrl } from './lib/api';
import { AssistantView } from './components/AssistantView';
import { StudioView } from './components/StudioView';
import { DeviceView } from './components/DeviceView';
import { TasksView } from './components/TasksView';
import { SettingsView } from './components/SettingsView';
import { PWAInstallButton } from './components/PWAInstallButton';

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'assistant', label: 'Assistant', icon: MessageSquare },
  { id: 'studio', label: 'Studio', icon: Sparkles },
  { id: 'device', label: 'Device', icon: Smartphone },
  { id: 'tasks', label: 'Planner', icon: CheckSquare },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const initial = useMemo(() => loadInitialData(), []);
  const isOnline = useOnlineStatus();
  const { status: deviceStatus, refreshStorage, setFlashlight, toggleWakeLock } = useDeviceStatus();

  const [tab, setTab] = useState<AppTab>('assistant');
  const [settings, setSettings] = useState<ZaraSettings>(initial.settings);
  const [chats, setChats] = useState<ChatSession[]>(() =>
    initial.chats.length > 0 ? initial.chats : [createNewSession()]
  );
  const [activeChatId, setActiveChatId] = useState<string>(() =>
    initial.chats.length > 0 ? initial.chats[0].id : ''
  );
  const [tasks, setTasks] = useState<TaskItem[]>(initial.tasks);
  const [notes, setNotes] = useState<NoteItem[]>(initial.notes);
  const [reminders, setReminders] = useState<ReminderItem[]>(initial.reminders);
  const [alarms, setAlarms] = useState<AlarmItem[]>(initial.alarms);
  const [memories, setMemories] = useState<MemoryItem[]>(initial.memories);
  const [notifications, setNotifications] = useState<NotificationItem[]>(initial.notifications);

  // Runtime UI states
  const [isSending, setIsSending] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [toast, setToast] = useState<string>('');
  const [deviceStatusMsg, setDeviceStatusMsg] = useState('');
  const [mediaVolume, setMediaVolume] = useState(80);
  const [screenBrightness, setScreenBrightness] = useState(100);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [trackVersion, setTrackVersion] = useState(0);
  const [pendingAppLaunch, setPendingAppLaunch] = useState<{ name: string; url: string; requiresNativeNote?: boolean } | null>(null);

  // Wake-word engine states
  const [micPermission, setMicPermission] = useState<MicPermissionState>('unknown');
  const [wakeStatus, setWakeStatus] = useState<WakeEngineStatus>('off');
  const [wakeDetail, setWakeDetail] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);
  const [vadActive, setVadActive] = useState(false);

  const playerRef = useRef<FocusAudioPlayer | null>(null);
  if (!playerRef.current) {
    playerRef.current = new FocusAudioPlayer();
  }
  const wakeEngineRef = useRef<WakeWordEngine | null>(null);
  const activeAlarmTimerRef = useRef<number | null>(null);

  // Ensure valid active chat id
  const currentChat = useMemo(() => {
    const found = chats.find((c) => c.id === activeChatId);
    return found || chats[0];
  }, [activeChatId, chats]);

  useEffect(() => {
    if (!activeChatId && currentChat) {
      setActiveChatId(currentChat.id);
    }
  }, [activeChatId, currentChat]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3400);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Persist records cleanly to localStorage
  useEffect(() => saveJson(STORAGE_KEYS.settings, settings), [settings]);
  useEffect(() => saveJson(STORAGE_KEYS.chats, chats), [chats]);
  useEffect(() => saveJson(STORAGE_KEYS.tasks, tasks), [tasks]);
  useEffect(() => saveJson(STORAGE_KEYS.notes, notes), [notes]);
  useEffect(() => saveJson(STORAGE_KEYS.reminders, reminders), [reminders]);
  useEffect(() => saveJson(STORAGE_KEYS.alarms, alarms), [alarms]);
  useEffect(() => saveJson(STORAGE_KEYS.memories, memories), [memories]);
  useEffect(() => saveJson(STORAGE_KEYS.notifications, notifications), [notifications]);

  // Sync Tailwind v4 .dark class + Android status bar theme-color
  useEffect(() => {
    const html = document.documentElement;
    if (settings.theme === 'dark') {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', settings.theme === 'dark' ? '#07080F' : '#F5F7FC');
    }
  }, [settings.theme]);

  // Check microphone permission state quietly on load (does NOT prompt mic)
  useEffect(() => {
    queryMicrophonePermission().then(setMicPermission);
  }, []);

  const speechCode = useMemo(() => {
    return LANGUAGE_OPTIONS.find((l) => l.id === settings.language)?.speechCode || 'en-US';
  }, [settings.language]);

  const updateSettings = useCallback((patch: Partial<ZaraSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateWakeWord = useCallback((patch: Partial<ZaraSettings['wakeWord']>) => {
    setSettings((prev) => ({
      ...prev,
      wakeWord: { ...prev.wakeWord, ...patch },
    }));
  }, []);

  const pushNotification = useCallback((app: string, title: string, body: string) => {
    setNotifications((prev) => [
      { id: `notif-${Date.now()}`, app, title, body, time: Date.now(), read: false },
      ...prev,
    ].slice(0, 30));
  }, []);

  // Alarm clock ticker
  useEffect(() => {
    const checkAlarms = () => {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const timeStr = `${hh}:${mm}`;
      const todayKey = now.toISOString().slice(0, 10);

      setAlarms((prev) => {
        let triggered: AlarmItem | null = null;
        const next = prev.map((a) => {
          if (a.enabled && a.time === timeStr && a.lastTriggeredDate !== todayKey) {
            triggered = a;
            return { ...a, lastTriggeredDate: todayKey };
          }
          return a;
        });
        if (triggered) {
          const al = triggered as AlarmItem;
          playAlarmChime(mediaVolume / 100);
          showToast(`Alarm: ${al.label} (${al.time})`);
          pushNotification('Alarm Clock', al.label, `Scheduled alarm for ${al.time}`);
        }
        return triggered ? next : prev;
      });
    };

    activeAlarmTimerRef.current = window.setInterval(checkAlarms, 15_000);
    return () => {
      if (activeAlarmTimerRef.current !== null) window.clearInterval(activeAlarmTimerRef.current);
    };
  }, [mediaVolume, pushNotification, showToast]);

  // Speak helper
  const handleSpeakText = useCallback(
    (text: string, lang: AssistantLanguage = settings.language, messageId?: string) => {
      setSpeakingMessageId(messageId || null);
      speakZaraText({
        text,
        voiceId: settings.voiceId,
        language: lang,
        useCloudTts: settings.useCloudTts,
        rate: settings.speechRate,
        volume: mediaVolume / 100,
        onStart: () => setIsSpeaking(true),
        onEnd: () => {
          setIsSpeaking(false);
          setSpeakingMessageId(null);
        },
      });
    },
    [mediaVolume, settings.language, settings.speechRate, settings.useCloudTts, settings.voiceId]
  );

  const handleStopSpeaking = useCallback(() => {
    stopSpeaking();
    setIsSpeaking(false);
    setSpeakingMessageId(null);
  }, []);

  // Execute approved or safe action
  const executeAction = useCallback(
    async (action: AssistantActionProposal): Promise<string> => {
      const args = action.args || {};
      switch (action.name) {
        case 'set_alarm': {
          const time = String(args.time || '07:00');
          const label = String(args.label || 'ZARA Alarm');
          setAlarms((prev) => [{ id: `al-${Date.now()}`, time, label, enabled: true }, ...prev]);
          return `Alarm saved for ${time} (${label}).`;
        }
        case 'create_reminder': {
          const title = String(args.title || 'Reminder');
          const dueTime = String(args.dueTime || 'Upcoming');
          setReminders((prev) => [
            { id: `rem-${Date.now()}`, title, dueTime, completed: false, createdAt: Date.now() },
            ...prev,
          ]);
          return `Reminder added: "${title}".`;
        }
        case 'create_note': {
          const title = String(args.title || 'Note');
          const content = String(args.content || '');
          setNotes((prev) => [{ id: `note-${Date.now()}`, title, content, createdAt: Date.now() }, ...prev]);
          return `Note saved: "${title}".`;
        }
        case 'create_task': {
          const title = String(args.title || 'Task');
          const priority = (['low', 'normal', 'high'].includes(String(args.priority)) ? args.priority : 'normal') as 'low' | 'normal' | 'high';
          setTasks((prev) => [
            { id: `task-${Date.now()}`, title, priority, completed: false, createdAt: Date.now() },
            ...prev,
          ]);
          return `Task added: "${title}".`;
        }
        case 'toggle_flashlight': {
          const desired = (['on', 'off', 'toggle'].includes(String(args.state)) ? args.state : 'toggle') as 'on' | 'off' | 'toggle';
          const result = await setFlashlight(desired);
          setDeviceStatusMsg(result.message);
          return result.message;
        }
        case 'set_volume': {
          const level = Math.min(100, Math.max(0, Number(args.level ?? 70)));
          setMediaVolume(level);
          playerRef.current?.setVolume(level / 100);
          return `Media volume adjusted to ${level}%.`;
        }
        case 'set_brightness': {
          const level = Math.min(100, Math.max(35, Number(args.level ?? 80)));
          setScreenBrightness(level);
          return `In-app brightness set to ${level}%.`;
        }
        case 'control_music': {
          const act = String(args.action || 'play');
          if (act === 'play') {
            playerRef.current?.play(mediaVolume / 100);
            setMusicPlaying(true);
            return `Playing ${playerRef.current?.currentTrack.title}.`;
          }
          if (act === 'pause' || act === 'stop') {
            playerRef.current?.stop();
            setMusicPlaying(false);
            return 'Focus audio paused.';
          }
          if (act === 'next') {
            playerRef.current?.next(mediaVolume / 100);
            setTrackVersion((v) => v + 1);
            return `Switched to ${playerRef.current?.currentTrack.title}.`;
          }
          if (act === 'previous') {
            playerRef.current?.prev(mediaVolume / 100);
            setTrackVersion((v) => v + 1);
            return `Switched to ${playerRef.current?.currentTrack.title}.`;
          }
          return 'Playback updated.';
        }
        case 'open_app': {
          const resolved = resolveAppUrl(String(args.appName || ''));
          if (!resolved) {
            return `I couldn't find a safe launcher intent for "${String(args.appName)}". Try YouTube, Maps, WhatsApp, Spotify, Email, Phone, or Settings.`;
          }
          setPendingAppLaunch(resolved);
          return `Ready to open ${resolved.name}.`;
        }
        case 'check_device_status': {
          await refreshStorage();
          let batteryText =
            deviceStatus.batteryLevel !== null
              ? `Battery ${deviceStatus.batteryLevel}%${deviceStatus.batteryCharging ? ' (charging)' : ''}`
              : 'Battery API unavailable';
          let storageText =
            deviceStatus.storageUsedMB !== null
              ? `Storage ${deviceStatus.storageUsedMB} MB used`
              : 'Storage info unavailable';
          try {
            const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean }> };
            if (nav.getBattery) {
              const b = await nav.getBattery();
              batteryText = `Battery ${Math.round(b.level * 100)}%${b.charging ? ' (charging)' : ''}`;
            }
          } catch {
            // fallback to cached state
          }
          try {
            if (navigator.storage?.estimate) {
              const est = await navigator.storage.estimate();
              if (est.usage !== undefined && est.quota !== undefined) {
                const usedMB = Math.round((est.usage / (1024 * 1024)) * 10) / 10;
                const quotaGB = (est.quota / (1024 * 1024 * 1024)).toFixed(1);
                storageText = `Storage ${usedMB} MB used of ${quotaGB} GB quota`;
              }
            }
          } catch {
            // fallback to cached state
          }
          const netText = navigator.onLine ? `Online (${deviceStatus.connectionType})` : 'Offline';
          return `${batteryText} · ${storageText} · ${netText}`;
        }
        case 'remember_preference': {
          if (!settings.memoryEnabled) {
            return 'Memory permission is currently off. Enable Memory in Settings to save preferences.';
          }
          const fact = String(args.fact || '').trim();
          if (fact) {
            setMemories((prev) => [{ id: `mem-${Date.now()}`, fact, createdAt: Date.now() }, ...prev]);
            return `Saved preference: "${fact}".`;
          }
          return 'No preference text provided.';
        }
        default:
          return 'Action completed.';
      }
    },
    [deviceStatus.batteryCharging, deviceStatus.batteryLevel, deviceStatus.connectionType, deviceStatus.online, deviceStatus.storageUsedMB, mediaVolume, refreshStorage, setFlashlight, settings.memoryEnabled]
  );

  // Send message to secure Gemini backend
  const handleSendMessage = useCallback(
    async (text: string, attachment?: ChatAttachment | null, viaWakeWord = false) => {
      const clean = text.trim();
      if (!clean && !attachment) return;
      if (isSending) return;

      handleStopSpeaking();
      const targetChatId = currentChat.id;

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: clean || `Analyze ${attachment?.name || 'attachment'}`,
        timestamp: Date.now(),
        viaWakeWord,
        attachment: attachment
          ? {
              name: attachment.name,
              mimeType: attachment.mimeType,
              kind: attachment.kind,
              previewUrl: attachment.previewUrl,
            }
          : undefined,
      };

      const priorHistory = currentChat.messages.slice(-10).map((m) => ({
        role: m.role,
        text: m.text,
      }));

      setChats((prev) =>
        prev.map((c) => {
          if (c.id !== targetChatId) return c;
          const isFirst = c.messages.length === 0;
          return {
            ...c,
            title: isFirst ? (clean || attachment?.name || 'New Chat').slice(0, 42) : c.title,
            updatedAt: Date.now(),
            messages: [...c.messages, userMsg],
          };
        })
      );

      setIsSending(true);
      try {
        const response = await fetch(apiUrl('/api/chat'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: clean,
            history: priorHistory,
            language: settings.language,
            useWebSearch: settings.webSearchDefault,
            memoryEnabled: settings.memoryEnabled,
            memories: settings.memoryEnabled ? memories.map((m) => m.fact) : [],
            attachment: attachment
              ? {
                  name: attachment.name,
                  mimeType: attachment.mimeType,
                  dataBase64: attachment.dataBase64,
                  kind: attachment.kind,
                }
              : null,
          }),
        });

        const data = (await response.json()) as {
          text?: string;
          sources?: GroundingSource[];
          actions?: AssistantActionProposal[];
          error?: string;
        };

        if (!response.ok) {
          throw new Error(data.error || 'Unable to reach ZARA AI backend.');
        }

        const resolvedActions: AssistantActionProposal[] = [];
        for (const act of data.actions || []) {
          if (!act.requiresConfirmation) {
            const msg = await executeAction(act);
            resolvedActions.push({ ...act, status: 'executed', resultMessage: msg });
          } else {
            resolvedActions.push(act);
          }
        }

        const assistantMsg: ChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.text || 'Done.',
          timestamp: Date.now(),
          language: settings.language,
          sources: data.sources || [],
          actions: resolvedActions,
        };

        setChats((prev) =>
          prev.map((c) =>
            c.id === targetChatId ? { ...c, updatedAt: Date.now(), messages: [...c.messages, assistantMsg] } : c
          )
        );

        if (settings.autoSpeak && assistantMsg.text) {
          handleSpeakText(assistantMsg.text, settings.language, assistantMsg.id);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Something went wrong.';
        const errMsg: ChatMessage = {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: msg,
          timestamp: Date.now(),
          error: true,
        };
        setChats((prev) =>
          prev.map((c) =>
            c.id === targetChatId ? { ...c, updatedAt: Date.now(), messages: [...c.messages, errMsg] } : c
          )
        );
      } finally {
        setIsSending(false);
      }
    },
    [
      currentChat,
      executeAction,
      handleSpeakText,
      handleStopSpeaking,
      isSending,
      memories,
      settings.autoSpeak,
      settings.language,
      settings.memoryEnabled,
      settings.webSearchDefault,
    ]
  );

  // Unified voice input hook (manual mic button OR post-wake-word command capture)
  const { isRecording, interimText, transcribing, startListening, stopListening } = useVoiceInput({
    languageCode: speechCode,
    onFinalTranscript: (transcript, viaWake) => {
      setTab('assistant');
      handleSendMessage(transcript, null, viaWake);
    },
    onPermissionChange: setMicPermission,
    onError: (message) => showToast(message),
  });

  const handleToggleMic = useCallback(() => {
    if (isRecording) {
      stopListening();
    } else {
      handleStopSpeaking();
      startListening(false);
    }
  }, [handleStopSpeaking, isRecording, startListening, stopListening]);

  // Keep refs fresh for wake-word callback
  const handleSendRef = useRef(handleSendMessage);
  handleSendRef.current = handleSendMessage;
  const startListeningRef = useRef(startListening);
  startListeningRef.current = startListening;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const mediaVolRef = useRef(mediaVolume);
  mediaVolRef.current = mediaVolume;

  // Initialize & manage the continuous wake-word activation engine
  useEffect(() => {
    const onWakeDetected = (res: WakeDetectionResult) => {
      if (settingsRef.current.wakeWord.playChime) {
        playWakeChime(mediaVolRef.current / 100);
      }
      setTab('assistant');
      handleStopSpeaking();

      if (res.trailingCommand && res.trailingCommand.length >= 2) {
        showToast(`Hands-free: "${res.trailingCommand}"`);
        handleSendRef.current(res.trailingCommand, null, true);
      } else if (settingsRef.current.wakeWord.continuousCaptureAfterWake) {
        showToast('Yes? Listening for your command…');
        window.setTimeout(() => startListeningRef.current(true), 220);
      }
    };

    const engine = new WakeWordEngine(settings.wakeWord, speechCode, {
      onStatusChange: (status, detail) => {
        setWakeStatus(status);
        setWakeDetail(detail || '');
        if (status === 'permission_denied' || status === 'unsupported') {
          setSettings((prev) =>
            prev.wakeWord.enabled ? { ...prev, wakeWord: { ...prev.wakeWord, enabled: false } } : prev
          );
        }
      },
      onPermissionChange: setMicPermission,
      onAudioLevel: (level, active) => {
        setAudioLevel(level);
        setVadActive(active);
      },
      onWakeDetected,
      onTranscriptHeard: () => {},
    });

    wakeEngineRef.current = engine;
    return () => {
      engine.stop();
      wakeEngineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push wake-word setting changes into live engine
  useEffect(() => {
    const engine = wakeEngineRef.current;
    if (!engine) return;
    engine.updateConfig(settings.wakeWord, speechCode);
    if (settings.wakeWord.enabled) {
      engine.start();
    } else {
      engine.stop();
    }
  }, [settings.wakeWord, speechCode]);

  // Sync Battery API state into wake-word engine for auto-throttling / auto-pause
  useEffect(() => {
    wakeEngineRef.current?.updateBatteryState(deviceStatus.batteryLevel, deviceStatus.batteryCharging);
  }, [deviceStatus.batteryCharging, deviceStatus.batteryLevel]);

  // Sync speaking / manual mic suspension (anti-echo guard)
  useEffect(() => {
    wakeEngineRef.current?.setSuspended('speaking', isSpeaking);
  }, [isSpeaking]);

  useEffect(() => {
    wakeEngineRef.current?.setSuspended('manual_mic', isRecording || transcribing);
  }, [isRecording, transcribing]);

  // Sync tab visibility pause governance
  useEffect(() => {
    const onVisibility = () => {
      if (settings.wakeWord.pauseWhenHidden) {
        wakeEngineRef.current?.setSuspended('hidden', document.hidden);
      } else {
        wakeEngineRef.current?.setSuspended('hidden', false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    onVisibility();
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [settings.wakeWord.pauseWhenHidden]);

  // Action confirmation handler
  const handleActionDecision = async (messageId: string, action: AssistantActionProposal, approve: boolean) => {
    let resultMessage = 'Cancelled by user.';
    let nextStatus: AssistantActionProposal['status'] = 'declined';

    if (approve) {
      resultMessage = await executeAction(action);
      nextStatus = 'executed';
    }

    setChats((prev) =>
      prev.map((c) => {
        if (c.id !== currentChat.id) return c;
        return {
          ...c,
          messages: c.messages.map((m) => {
            if (m.id !== messageId || !m.actions) return m;
            return {
              ...m,
              actions: m.actions.map((a) => (a.id === action.id ? { ...a, status: nextStatus, resultMessage } : a)),
            };
          }),
        };
      })
    );
  };

  const handleNewChat = () => {
    const created = createNewSession();
    setChats((prev) => [created, ...prev]);
    setActiveChatId(created.id);
    setTab('assistant');
  };

  const handleDeleteChat = (id: string) => {
    setChats((prev) => {
      const remaining = prev.filter((c) => c.id !== id);
      if (remaining.length === 0) {
        const fresh = createNewSession();
        setActiveChatId(fresh.id);
        return [fresh];
      }
      if (id === activeChatId) setActiveChatId(remaining[0].id);
      return remaining;
    });
  };

  const handleClearAllChats = () => {
    const fresh = createNewSession();
    setChats([fresh]);
    setActiveChatId(fresh.id);
    showToast('Conversation history cleared.');
  };

  const handleExportChats = () => {
    const blob = new Blob([JSON.stringify(chats, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zara-ai-history-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleMusicControl = (action: 'play' | 'pause' | 'next' | 'previous' | 'stop') => {
    const player = playerRef.current!;
    if (action === 'play') {
      player.play(mediaVolume / 100);
      setMusicPlaying(true);
    } else if (action === 'pause' || action === 'stop') {
      player.stop();
      setMusicPlaying(false);
    } else if (action === 'next') {
      player.next(mediaVolume / 100);
      setTrackVersion((v) => v + 1);
    } else if (action === 'previous') {
      player.prev(mediaVolume / 100);
      setTrackVersion((v) => v + 1);
    }
  };

  const avatarState: AvatarState = isRecording || transcribing
    ? 'listening'
    : isSending
      ? 'thinking'
      : isSpeaking
        ? 'speaking'
        : 'idle';

  const currentTrack = useMemo(() => {
    void trackVersion;
    return playerRef.current!.currentTrack;
  }, [trackVersion]);

  const dimmerOpacity = Math.max(0, (100 - screenBrightness) * 0.008);

  return (
    <div className="zara-backdrop relative flex h-dvh w-full overflow-hidden text-[#0B1020] dark:text-[#F5F7FF]">
      {/* Subtle drifting atmospheric light orbs (pure CSS, GPU-composited) */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="animate-zara-aurora absolute -top-24 -left-24 h-80 w-80 rounded-full bg-violet-600/20 blur-[110px] dark:bg-violet-600/28" />
        <div
          className="animate-zara-aurora absolute top-1/4 -right-24 h-80 w-80 rounded-full bg-blue-500/18 blur-[120px] dark:bg-blue-600/26"
          style={{ animationDelay: '3s' }}
        />
        <div
          className="animate-zara-aurora absolute -bottom-24 left-1/3 h-72 w-72 rounded-full bg-sky-400/12 blur-[110px] dark:bg-sky-500/18"
          style={{ animationDelay: '5.5s' }}
        />
      </div>

      {/* Subtle in-app brightness dimmer veil */}
      {dimmerOpacity > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-50 bg-black"
          style={{ opacity: dimmerOpacity }}
        />
      )}

      {/* Desktop Sleek Floating Glass Rail */}
      <aside className="relative z-10 hidden h-full w-64 shrink-0 flex-col border-r border-indigo-200/50 bg-white/45 px-4 py-5 backdrop-blur-2xl dark:border-violet-500/15 dark:bg-[#050611]/70 lg:flex">
        <div className="flex items-center gap-2.5 px-2">
          <img
            src="/icon.svg"
            alt="ZARA AI"
            className="h-8 w-8 rounded-xl shadow-[0_0_18px_rgba(124,58,237,0.45)]"
          />
          <span className="font-display text-xl font-bold tracking-tight bg-gradient-to-r from-violet-500 via-blue-500 to-sky-400 bg-clip-text text-transparent">
            ZARA AI
          </span>
        </div>

        <button
          type="button"
          onClick={handleNewChat}
          className="mt-5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-500 text-sm font-medium text-white shadow-[0_0_24px_rgba(124,58,237,0.38)] transition hover:brightness-110 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          New Chat
        </button>

        <nav className="mt-6 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`group flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-3 text-sm font-medium transition ${
                  active
                    ? 'bg-gradient-to-r from-violet-600/20 to-blue-500/15 text-slate-900 shadow-[inset_0_0_0_1px_rgba(129,140,248,0.35),0_0_20px_rgba(124,58,237,0.2)] dark:text-white'
                    : 'text-slate-600 hover:bg-white/40 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-white'
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition ${
                    active
                      ? 'bg-gradient-to-br from-violet-600 to-blue-500 text-white shadow-[0_0_16px_rgba(56,189,248,0.45)]'
                      : 'bg-slate-200/70 text-slate-600 group-hover:bg-violet-500/15 group-hover:text-violet-500 dark:bg-white/[0.06] dark:text-slate-300'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Recent Chat History */}
        <div className="mt-6 flex min-h-0 flex-1 flex-col">
          <div className="px-3 text-xs font-medium text-slate-400 dark:text-slate-500">
            Recent Chats
          </div>
          <div className="mt-2 flex-1 space-y-1 overflow-y-auto pr-1">
            {chats.slice(0, 12).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setActiveChatId(c.id);
                  setTab('assistant');
                }}
                className={`block w-full truncate rounded-xl px-3 py-2 text-left text-xs transition ${
                  c.id === currentChat.id && tab === 'assistant'
                    ? 'bg-violet-500/15 font-medium text-slate-900 dark:text-white'
                    : 'text-slate-500 hover:bg-white/30 dark:text-slate-400 dark:hover:bg-white/[0.05]'
                }`}
              >
                <div className="truncate">{c.title}</div>
                <div className="mt-0.5 text-[10px] opacity-60">{formatRelativeDate(c.updatedAt)}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="pt-3">
          <PWAInstallButton />
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Compact Futuristic Mobile Top Bar (OnePlus-friendly) */}
        <header className="pt-safe flex h-14 shrink-0 items-center justify-between gap-3 px-4 backdrop-blur-xl lg:hidden">
          <div className="flex items-center gap-2 shrink-0">
            <img
              src="/icon.svg"
              alt="ZARA AI"
              className="h-7 w-7 rounded-lg shadow-[0_0_14px_rgba(124,58,237,0.45)]"
            />
            <span className="font-display text-lg font-bold tracking-tight bg-gradient-to-r from-violet-500 via-blue-500 to-sky-400 bg-clip-text text-transparent whitespace-nowrap">
              ZARA AI
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label="Language"
              value={settings.language}
              onChange={(e) => updateSettings({ language: e.target.value as AssistantLanguage })}
              className="zara-glass min-h-[36px] rounded-full px-3 text-xs font-medium text-slate-800 focus:outline-none dark:text-slate-100"
            >
              {LANGUAGE_OPTIONS.map((l) => (
                <option key={l.id} value={l.id} className="bg-[#0B0D1E] text-white">
                  {l.label}
                </option>
              ))}
            </select>
            {tab === 'assistant' ? (
              <button
                type="button"
                onClick={handleNewChat}
                aria-label="Start new chat"
                className="zara-glass flex h-9 w-9 items-center justify-center rounded-full text-slate-700 dark:text-slate-200"
              >
                <Plus className="h-4 w-4" />
              </button>
            ) : (
              <PWAInstallButton compact />
            )}
          </div>
        </header>

        {/* Active Workspace View */}
        <main className="min-h-0 flex-1 overflow-hidden">
          {tab === 'assistant' && (
            <AssistantView
              messages={currentChat.messages}
              avatarState={avatarState}
              isSending={isSending}
              isRecording={isRecording}
              transcribing={transcribing}
              interimTranscript={interimText}
              useWebSearch={settings.webSearchDefault}
              language={settings.language}
              wakeStatus={wakeStatus}
              wakeDetail={wakeDetail}
              wakeSettings={settings.wakeWord}
              audioLevel={audioLevel}
              vadActive={vadActive}
              speakingMessageId={speakingMessageId}
              batteryLevel={deviceStatus.batteryLevel}
              onToggleWebSearch={() => updateSettings({ webSearchDefault: !settings.webSearchDefault })}
              onToggleMic={handleToggleMic}
              onToggleWakeWord={() => updateWakeWord({ enabled: !settings.wakeWord.enabled })}
              onSendMessage={(text, attachment) => handleSendMessage(text, attachment, false)}
              onSpeakMessage={(msg) => handleSpeakText(msg.text, msg.language || settings.language, msg.id)}
              onStopSpeaking={handleStopSpeaking}
              onActionDecision={handleActionDecision}
            />
          )}

          {tab === 'studio' && (
            <StudioView
              defaultLanguage={settings.language}
              onSpeakText={(txt, lang) => handleSpeakText(txt, lang)}
            />
          )}

          {tab === 'device' && (
            <DeviceView
              deviceStatus={deviceStatus}
              mediaVolume={mediaVolume}
              screenBrightness={screenBrightness}
              musicPlaying={musicPlaying}
              currentTrack={currentTrack}
              notifications={notifications}
              onRefreshStorage={refreshStorage}
              onToggleFlashlight={async () => {
                const res = await setFlashlight('toggle');
                setDeviceStatusMsg(res.message);
                showToast(res.message);
              }}
              onToggleWakeLock={async () => {
                const res = await toggleWakeLock();
                setDeviceStatusMsg(res.message);
                showToast(res.message);
              }}
              onVolumeChange={(lvl) => {
                setMediaVolume(lvl);
                playerRef.current?.setVolume(lvl / 100);
              }}
              onBrightnessChange={setScreenBrightness}
              onMusicControl={handleMusicControl}
              onReadNotification={(n) => handleSpeakText(`${n.app} notification: ${n.title}. ${n.body}`)}
              onMarkNotificationsRead={() =>
                setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
              }
              statusMessage={deviceStatusMsg}
            />
          )}

          {tab === 'tasks' && (
            <TasksView
              tasks={tasks}
              notes={notes}
              reminders={reminders}
              alarms={alarms}
              onAddTask={(title, priority) =>
                setTasks((prev) => [{ id: `t-${Date.now()}`, title, priority, completed: false, createdAt: Date.now() }, ...prev])
              }
              onToggleTask={(id) =>
                setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)))
              }
              onDeleteTask={(id) => setTasks((prev) => prev.filter((t) => t.id !== id))}
              onAddNote={(title, content) =>
                setNotes((prev) => [{ id: `n-${Date.now()}`, title, content, createdAt: Date.now() }, ...prev])
              }
              onDeleteNote={(id) => setNotes((prev) => prev.filter((n) => n.id !== id))}
              onAddReminder={(title, dueTime) =>
                setReminders((prev) => [
                  { id: `r-${Date.now()}`, title, dueTime, completed: false, createdAt: Date.now() },
                  ...prev,
                ])
              }
              onToggleReminder={(id) =>
                setReminders((prev) => prev.map((r) => (r.id === id ? { ...r, completed: !r.completed } : r)))
              }
              onDeleteReminder={(id) => setReminders((prev) => prev.filter((r) => r.id !== id))}
              onAddAlarm={(time, label) =>
                setAlarms((prev) => [{ id: `a-${Date.now()}`, time, label, enabled: true }, ...prev])
              }
              onToggleAlarm={(id) =>
                setAlarms((prev) => prev.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a)))
              }
              onDeleteAlarm={(id) => setAlarms((prev) => prev.filter((a) => a.id !== id))}
            />
          )}

          {tab === 'settings' && (
            <SettingsView
              settings={settings}
              memories={memories}
              chats={chats}
              activeChatId={currentChat.id}
              micPermission={micPermission}
              wakeStatus={wakeStatus}
              wakeDetail={wakeDetail}
              audioLevel={audioLevel}
              vadActive={vadActive}
              batteryLevel={deviceStatus.batteryLevel}
              onUpdateSettings={updateSettings}
              onUpdateWakeWord={updateWakeWord}
              onTestVoice={() =>
                handleSpeakText(
                  settings.language === 'ur'
                    ? 'السلام علیکم، میں زارا ہوں۔ آپ کی آواز سن کر خوشی ہوئی۔'
                    : settings.language === 'hi'
                      ? 'नमस्ते, मैं ज़ारा हूँ। आज मैं आपकी क्या मदद कर सकती हूँ?'
                      : settings.language === 'sd'
                        ? 'اسلام عليڪم، مان زارا آهيان. مان توهان جي مدد لاءِ تيار آهيان.'
                        : 'Hello, I am Zara. Your personal voice assistant is ready.',
                  settings.language
                )
              }
              onAddMemory={(fact) =>
                setMemories((prev) => [{ id: `m-${Date.now()}`, fact, createdAt: Date.now() }, ...prev])
              }
              onDeleteMemory={(id) => setMemories((prev) => prev.filter((m) => m.id !== id))}
              onSelectChat={(id) => {
                setActiveChatId(id);
                setTab('assistant');
              }}
              onDeleteChat={handleDeleteChat}
              onClearAllChats={handleClearAllChats}
              onExportChats={handleExportChats}
              onRequestMicPermission={async () => {
                const res = await requestMicrophoneStream();
                setMicPermission(res.permission);
                if (res.stream) {
                  res.stream.getTracks().forEach((t) => t.stop());
                  showToast('Microphone permission granted.');
                } else {
                  showToast(res.error || 'Permission was not granted.');
                }
              }}
            />
          )}
        </main>

        {/* Floating Futuristic Mobile Dock (OnePlus Thumb Zone) */}
        <div className="pb-safe shrink-0 px-3 pt-1 lg:hidden">
          <nav className="zara-glass-strong mx-auto grid h-[64px] max-w-md grid-cols-5 items-center rounded-[28px] px-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl text-[10px] font-medium transition ${
                    active ? 'text-sky-600 dark:text-sky-300' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
                      active
                        ? 'bg-gradient-to-br from-violet-600 to-blue-500 text-white shadow-[0_0_16px_rgba(56,189,248,0.55)]'
                        : ''
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Offline Banner */}
      {!isOnline && (
        <div className="fixed top-16 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-medium text-white shadow-lg">
          <WifiOff className="h-3.5 w-3.5" />
          Offline — Cached interface active
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-16 right-4 z-50 flex max-w-xs items-center gap-2.5 rounded-2xl border border-violet-500/25 bg-white px-4 py-2.5 text-xs font-medium text-slate-900 shadow-lg dark:bg-[#14192C] dark:text-white">
          <span className="flex-1">{toast}</span>
          <button
            type="button"
            onClick={() => setToast('')}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Voice-triggered external app launch confirmation modal */}
      {pendingAppLaunch && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center">
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 dark:border-violet-500/25 dark:bg-[#0E111E]">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Open {pendingAppLaunch.name}?
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              {pendingAppLaunch.requiresNativeNote
                ? 'This launches a native Android Settings intent when installed on an Android device.'
                : `ZARA will open ${pendingAppLaunch.name} via its supported link handler.`}
            </p>
            <div className="mt-5 flex gap-2.5">
              <a
                href={pendingAppLaunch.url}
                target={pendingAppLaunch.url.startsWith('http') ? '_blank' : undefined}
                rel={pendingAppLaunch.url.startsWith('http') ? 'noopener noreferrer' : undefined}
                onClick={() => setPendingAppLaunch(null)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-sm font-medium text-white"
              >
                Open App
              </a>
              <button
                type="button"
                onClick={() => setPendingAppLaunch(null)}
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
}
