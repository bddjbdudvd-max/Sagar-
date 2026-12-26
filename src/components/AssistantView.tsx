import React, { useRef, useState, useEffect } from 'react';
import {
  Check,
  ExternalLink,
  FileText,
  Globe,
  MessageSquare,
  Mic,
  MicOff,
  Paperclip,
  Radio,
  Send,
  ShieldAlert,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import {
  AssistantActionProposal,
  AssistantLanguage,
  AvatarState,
  ChatAttachment,
  ChatMessage,
  WakeWordSettings,
} from '../types';
import { WakeEngineStatus } from '../lib/wakeWordEngine';
import { formatTimeShort, isRtlText } from '../lib/storage';
import { ZaraAvatar } from './ZaraAvatar';
import { SafeMarkdown } from './SafeMarkdown';

interface AssistantViewProps {
  messages: ChatMessage[];
  avatarState: AvatarState;
  isSending: boolean;
  isRecording: boolean;
  transcribing: boolean;
  interimTranscript: string;
  useWebSearch: boolean;
  language: AssistantLanguage;
  wakeStatus: WakeEngineStatus;
  wakeDetail: string;
  wakeSettings: WakeWordSettings;
  audioLevel: number;
  vadActive: boolean;
  speakingMessageId: string | null;
  batteryLevel: number | null;
  onToggleWebSearch: () => void;
  onToggleMic: () => void;
  onToggleWakeWord: () => void;
  onSendMessage: (text: string, attachment?: ChatAttachment | null) => void;
  onSpeakMessage: (msg: ChatMessage) => void;
  onStopSpeaking: () => void;
  onActionDecision: (messageId: string, action: AssistantActionProposal, approve: boolean) => void;
}

const VOICE_PROMPTS = [
  { label: 'Open YouTube', prompt: 'Open YouTube' },
  { label: 'اردو بات', prompt: 'السلام علیکم زارا! آپ آج میری کیا مدد کر سکتی ہیں؟' },
  { label: 'हिन्दी', prompt: 'ज़ारा, मुझे एक अच्छा विचार बताओ।' },
  { label: 'سنڌي', prompt: 'زارا، سنڌيءَ ۾ هڪ خوبصورت صبح جو سلام چئو۔' },
  { label: 'Device status', prompt: 'Check my battery and storage information' },
];

function getWakeLabel(status: WakeEngineStatus, firstPhrase: string): string {
  switch (status) {
    case 'listening':
      return `Say "${firstPhrase}"`;
    case 'starting':
      return 'Starting mic…';
    case 'triggered':
      return 'Wake word heard';
    case 'paused_speaking':
      return 'Echo guard active';
    case 'paused_hidden':
      return 'Paused in background';
    case 'paused_battery':
      return 'Battery saver paused';
    case 'paused_manual_mic':
      return 'Capturing command…';
    case 'permission_denied':
      return 'Mic access denied';
    case 'unsupported':
      return 'Browser unsupported';
    case 'error':
      return 'Listener error';
    default:
      return 'Hands-free off';
  }
}

export const AssistantView: React.FC<AssistantViewProps> = ({
  messages,
  avatarState,
  isSending,
  isRecording,
  transcribing,
  interimTranscript,
  useWebSearch,
  language,
  wakeStatus,
  wakeDetail,
  wakeSettings,
  audioLevel,
  vadActive,
  speakingMessageId,
  batteryLevel,
  onToggleWebSearch,
  onToggleMic,
  onToggleWakeWord,
  onSendMessage,
  onSpeakMessage,
  onStopSpeaking,
  onActionDecision,
}) => {
  const [viewMode, setViewMode] = useState<'voice' | 'chat'>('voice');
  const [draft, setDraft] = useState('');
  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const [attachError, setAttachError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const lastAssistantMsg = [...messages].reverse().find((m) => m.role === 'assistant');
  const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
  const pendingActionHost = [...messages]
    .reverse()
    .find((m) => m.actions && m.actions.some((a) => a.status === 'pending'));

  useEffect(() => {
    if (viewMode === 'chat') {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, isSending, interimTranscript, viewMode]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setAttachError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setAttachError('File must be under 8 MB.');
      return;
    }

    const isImg = file.type.startsWith('image/');
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      const dataBase64 = comma !== -1 ? result.slice(comma + 1) : '';
      setAttachment({
        name: file.name,
        mimeType: file.type || (isImg ? 'image/jpeg' : 'application/pdf'),
        dataBase64,
        previewUrl: isImg ? result : undefined,
        kind: isImg ? 'image' : 'document',
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if ((!draft.trim() && !attachment) || isSending) return;
    onSendMessage(draft.trim(), attachment);
    setDraft('');
    setAttachment(null);
    setAttachError('');
  };

  const firstPhrase = wakeSettings.phrases[0] || 'Hey Zara';
  const wakeIsOn = wakeSettings.enabled && wakeStatus !== 'off' && wakeStatus !== 'unsupported';

  const statusHeading = isRecording
    ? 'Listening…'
    : transcribing
      ? 'Transcribing…'
      : isSending
        ? 'Thinking…'
        : avatarState === 'speaking'
          ? 'Speaking…'
          : 'ZARA AI';

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      {/* Subtle Top Mode Switcher (Voice Stage vs Chat Stream) */}
      <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-3 pb-1 sm:px-8">
        <div className="zara-glass inline-flex items-center rounded-full p-1">
          <button
            type="button"
            onClick={() => setViewMode('voice')}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-4 text-xs font-medium transition ${
              viewMode === 'voice'
                ? 'bg-gradient-to-r from-violet-600 to-blue-500 text-white shadow-[0_0_20px_rgba(124,58,237,0.45)]'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            <span>Voice</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('chat')}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-4 text-xs font-medium transition ${
              viewMode === 'chat'
                ? 'bg-gradient-to-r from-violet-600 to-blue-500 text-white shadow-[0_0_20px_rgba(37,99,235,0.45)]'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Chat</span>
          </button>
        </div>

        {/* Hands-Free Wake Word quick orb toggle */}
        <button
          type="button"
          onClick={onToggleWakeWord}
          className={`zara-glass inline-flex min-h-[36px] items-center gap-2 rounded-full px-3.5 text-xs font-medium transition whitespace-nowrap shrink-0 ${
            wakeIsOn
              ? 'border-sky-400/50 text-sky-700 shadow-[0_0_18px_rgba(56,189,248,0.28)] dark:text-sky-300'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <Radio className={`h-3.5 w-3.5 ${wakeStatus === 'listening' ? 'text-sky-400' : ''}`} />
          <span>{getWakeLabel(wakeStatus, firstPhrase)}</span>
          {batteryLevel !== null && (
            <span className="hidden font-mono text-[11px] opacity-70 tabular-nums sm:inline">
              · {batteryLevel}%
            </span>
          )}
        </button>
      </div>

      {/* VOICE CONVERSATION STAGE (Open, full-screen, centered 3D avatar) */}
      {viewMode === 'voice' ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-between overflow-y-auto px-5 pt-2 pb-5 sm:px-8">
          {/* Center 3D Avatar + Live Transcript */}
          <div className="flex w-full max-w-2xl flex-1 flex-col items-center justify-center text-center">
            <ZaraAvatar
              state={avatarState}
              size="hero"
              audioLevel={isRecording ? Math.max(0.38, audioLevel) : audioLevel}
              wakeActive={wakeStatus === 'listening'}
              onClick={onToggleMic}
            />

            <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
              {statusHeading}
            </h1>

            {/* Minimal audio energy line when wake word is listening */}
            {wakeStatus === 'listening' && !isRecording && (
              <div className="mt-2.5 h-1 w-40 overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full origin-left rounded-full transition-transform duration-100 ${
                    vadActive
                      ? 'bg-gradient-to-r from-violet-400 via-blue-400 to-sky-300'
                      : 'bg-violet-500/45'
                  }`}
                  style={{ transform: `scaleX(${Math.max(0.06, audioLevel)})` }}
                />
              </div>
            )}

            {/* Open live transcript / latest spoken answer */}
            <div className="mt-3 min-h-[72px] w-full max-w-xl px-2">
              {isRecording || transcribing ? (
                <p
                  className={`text-lg font-medium leading-relaxed text-sky-700 dark:text-sky-200 ${
                    isRtlText(interimTranscript) ? 'rtl-text text-center' : ''
                  }`}
                >
                  {transcribing ? 'Processing your voice…' : interimTranscript || 'Go ahead, I’m listening…'}
                </p>
              ) : lastAssistantMsg ? (
                <div className="space-y-1.5">
                  {lastUserMsg && (
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      “{lastUserMsg.text}”
                    </p>
                  )}
                  <p
                    className={`line-clamp-4 text-[15px] leading-relaxed text-slate-800 dark:text-slate-100 sm:text-base ${
                      isRtlText(lastAssistantMsg.text) ? 'rtl-text text-center' : ''
                    }`}
                  >
                    {lastAssistantMsg.text}
                  </p>
                  <div className="flex items-center justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        speakingMessageId === lastAssistantMsg.id
                          ? onStopSpeaking()
                          : onSpeakMessage(lastAssistantMsg)
                      }
                      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full px-3 text-xs text-violet-700 transition hover:bg-violet-500/15 dark:text-violet-300"
                    >
                      {speakingMessageId === lastAssistantMsg.id ? (
                        <>
                          <Square className="h-3 w-3 fill-current" />
                          <span>Stop Voice</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-3.5 w-3.5" />
                          <span>Replay Voice</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('chat')}
                      className="text-xs text-sky-700 hover:underline dark:text-sky-300"
                    >
                      Open full chat
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:text-[15px]">
                  Tap the glowing microphone to speak in English, اردو, हिन्दी, or سنڌي — or say &ldquo;{firstPhrase}&rdquo; hands-free.
                </p>
              )}

              {wakeDetail && wakeStatus !== 'listening' && wakeStatus !== 'off' && (
                <p className="mt-2 text-xs text-amber-600 dark:text-amber-300">{wakeDetail}</p>
              )}
            </div>

            {/* Inline action confirmation directly on Voice Stage */}
            {pendingActionHost?.actions && (
              <div className="mt-3 w-full max-w-md space-y-2">
                {pendingActionHost.actions
                  .filter((a) => a.status === 'pending')
                  .map((act) => (
                    <div
                      key={act.id}
                      className="zara-glass-strong flex flex-col gap-3 rounded-3xl p-4 text-left"
                    >
                      <div className="flex items-start gap-2.5">
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                        <div className="min-w-0 flex-1 text-xs font-medium text-slate-900 dark:text-white">
                          {act.summary}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => onActionDecision(pendingActionHost.id, act, true)}
                          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-violet-600 to-blue-500 text-xs font-semibold text-white"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => onActionDecision(pendingActionHost.id, act, false)}
                          className="min-h-[40px] flex-1 rounded-full border border-slate-300/40 text-xs font-medium text-slate-700 dark:border-white/15 dark:text-slate-200"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>

          {/* Bottom Glowing Circular Microphone Controls */}
          <div className="mt-4 flex w-full max-w-xl flex-col items-center gap-4">
            {/* Suggested voice actions (lightweight open buttons, not heavy cards) */}
            <div className="flex w-full justify-center gap-2 overflow-x-auto pb-1">
              {VOICE_PROMPTS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onSendMessage(item.prompt)}
                  className="zara-glass min-h-[36px] rounded-full px-3.5 text-xs font-medium text-slate-700 transition hover:border-sky-400/50 hover:text-sky-600 whitespace-nowrap shrink-0 dark:text-slate-200 dark:hover:text-sky-300"
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-center gap-6">
              <button
                type="button"
                onClick={onToggleWebSearch}
                aria-label="Toggle live web search"
                title="Web search grounding"
                className={`zara-glass flex h-12 w-12 items-center justify-center rounded-full transition ${
                  useWebSearch
                    ? 'border-sky-400/70 text-sky-500 shadow-[0_0_20px_rgba(56,189,248,0.4)]'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Globe className="h-5 w-5" />
              </button>

              {/* Centerpiece Glowing Circular Microphone Button */}
              <div className="relative flex items-center justify-center">
                {isRecording && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-3 rounded-full border-2 border-sky-400/70 animate-zara-wave"
                  />
                )}
                <button
                  type="button"
                  onClick={onToggleMic}
                  aria-label={isRecording ? 'Stop listening' : 'Speak to ZARA'}
                  className={`relative flex h-20 w-20 items-center justify-center rounded-full text-white transition duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-400/50 ${
                    isRecording ? 'zara-mic-orb-active scale-105' : 'zara-mic-orb hover:scale-105'
                  }`}
                >
                  {isRecording ? <MicOff className="h-8 w-8" /> : <Mic className="h-8 w-8" />}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setViewMode('chat')}
                aria-label="Type message"
                title="Switch to text chat"
                className="zara-glass flex h-12 w-12 items-center justify-center rounded-full text-slate-600 transition hover:text-violet-500 dark:text-slate-300 dark:hover:text-violet-300"
              >
                <MessageSquare className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* OPEN GLASS CHAT STREAM MODE */
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto px-4 pt-3 pb-6 sm:px-8">
            <div className="mx-auto max-w-3xl space-y-6">
              {messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <ZaraAvatar state={avatarState} size="lg" wakeActive={wakeStatus === 'listening'} onClick={() => setViewMode('voice')} />
                  <p className="mt-4 font-display text-xl font-semibold text-slate-900 dark:text-white">
                    Start a conversation with ZARA
                  </p>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Type below, attach a photo/PDF, or switch to Voice for the full 3D experience.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const rtl = isRtlText(msg.text);
                  const isSpeakingThis = speakingMessageId === msg.id;

                  return (
                    <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[92%] sm:max-w-[82%] ${
                          isUser
                            ? 'rounded-[24px] rounded-br-md bg-gradient-to-br from-violet-600 via-indigo-600 to-blue-600 px-4 py-3 text-white shadow-[0_10px_30px_rgba(99,102,241,0.3)]'
                            : msg.error
                              ? 'zara-glass rounded-[24px] rounded-bl-md border-amber-400/40 px-4 py-3 text-amber-900 dark:text-amber-200'
                              : 'zara-glass rounded-[24px] rounded-bl-md px-4 py-3 text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {msg.attachment && (
                          <div className="mb-2.5 overflow-hidden rounded-2xl border border-white/15">
                            {msg.attachment.kind === 'image' && msg.attachment.previewUrl ? (
                              <img
                                src={msg.attachment.previewUrl}
                                alt={msg.attachment.name}
                                referrerPolicy="no-referrer"
                                className="max-h-56 w-full object-cover"
                              />
                            ) : (
                              <div className="flex items-center gap-2 bg-black/20 px-3 py-2 text-xs">
                                <FileText className="h-4 w-4 shrink-0" />
                                <span className="truncate">{msg.attachment.name}</span>
                              </div>
                            )}
                          </div>
                        )}

                        {msg.generatedImageUrl && (
                          <img
                            src={msg.generatedImageUrl}
                            alt="Generated visual"
                            referrerPolicy="no-referrer"
                            className="mb-2.5 max-h-72 w-full rounded-2xl object-cover"
                          />
                        )}

                        {isUser ? (
                          <p className={`text-[15px] leading-relaxed whitespace-pre-wrap ${rtl ? 'rtl-text' : ''}`}>
                            {msg.text}
                          </p>
                        ) : (
                          <SafeMarkdown content={msg.text} />
                        )}

                        {msg.sources && msg.sources.length > 0 && (
                          <div className="mt-3 border-t border-white/10 pt-2.5">
                            <div className="mb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              Sources
                            </div>
                            <div className="flex flex-wrap gap-x-3 gap-y-1.5">
                              {msg.sources.map((src) => (
                                <a
                                  key={src.url}
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex max-w-[240px] items-center gap-1 text-xs text-sky-600 hover:underline dark:text-sky-400"
                                >
                                  <ExternalLink className="h-3 w-3 shrink-0" />
                                  <span className="truncate">{src.title || src.url.replace(/^https?:\/\//, '')}</span>
                                </a>
                              ))}
                            </div>
                          </div>
                        )}

                        {msg.actions && msg.actions.length > 0 && (
                          <div className="mt-3 space-y-2 border-t border-white/10 pt-2.5">
                            {msg.actions.map((act) => (
                              <div key={act.id} className="rounded-2xl bg-black/15 p-3 dark:bg-white/[0.04]">
                                <div className="flex items-start gap-2.5">
                                  <ShieldAlert
                                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                                      act.status === 'executed'
                                        ? 'text-emerald-400'
                                        : act.status === 'declined'
                                          ? 'text-slate-400'
                                          : 'text-sky-400'
                                    }`}
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                                      {act.summary}
                                    </div>
                                    {act.resultMessage && (
                                      <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                                        {act.resultMessage}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {act.status === 'pending' && (
                                  <div className="mt-2.5 flex gap-2">
                                    <button
                                      type="button"
                                      onClick={() => onActionDecision(msg.id, act, true)}
                                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-violet-600 to-blue-500 text-xs font-medium text-white"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onActionDecision(msg.id, act, false)}
                                      className="min-h-[38px] flex-1 rounded-full border border-white/15 text-xs font-medium text-slate-700 dark:text-slate-200"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-1.5 flex items-center gap-2 px-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="tabular-nums">{formatTimeShort(msg.timestamp)}</span>
                        {msg.viaWakeWord && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Hands-free</span>
                          </>
                        )}
                        {!isUser && !msg.error && (
                          <>
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() => (isSpeakingThis ? onStopSpeaking() : onSpeakMessage(msg))}
                              className="inline-flex min-h-[26px] items-center gap-1 transition hover:text-sky-400"
                            >
                              {isSpeakingThis ? (
                                <>
                                  <Square className="h-3 w-3 fill-current" />
                                  <span>Stop</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="h-3.5 w-3.5" />
                                  <span>Speak</span>
                                </>
                              )}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              {isSending && (
                <div className="flex items-start">
                  <div className="zara-glass inline-flex items-center gap-2.5 rounded-full px-4 py-2.5 text-sm text-slate-700 dark:text-slate-200">
                    <span className="flex items-center gap-1">
                      {[0, 140, 280].map((d) => (
                        <span
                          key={d}
                          className="h-3 w-1 rounded-full bg-gradient-to-t from-violet-500 to-sky-300 animate-zara-bar"
                          style={{ animationDelay: `${d}ms` }}
                        />
                      ))}
                    </span>
                    <span>ZARA is thinking…</span>
                  </div>
                </div>
              )}

              <div ref={bottomRef} />
            </div>
          </div>

          {/* Floating Glass Composer with Glowing Circular Mic Orb */}
          <div className="px-3 pt-2 pb-3 sm:px-6">
            <div className="mx-auto max-w-3xl">
              {(isRecording || transcribing) && (
                <div className="zara-glass mb-2 flex items-center justify-between gap-2 rounded-full border-sky-400/40 px-4 py-2 text-xs text-sky-700 dark:text-sky-200">
                  <span className="truncate">
                    {transcribing ? 'Transcribing…' : interimTranscript || 'Listening… speak now'}
                  </span>
                  {isRecording && (
                    <button type="button" onClick={onToggleMic} className="font-semibold text-sky-400 whitespace-nowrap">
                      Done
                    </button>
                  )}
                </div>
              )}

              {attachment && (
                <div className="zara-glass mb-2 flex items-center justify-between gap-2 rounded-2xl px-3 py-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    {attachment.kind === 'image' && attachment.previewUrl ? (
                      <img src={attachment.previewUrl} alt={attachment.name} className="h-8 w-8 rounded-lg object-cover" />
                    ) : (
                      <FileText className="h-4 w-4 text-violet-400" />
                    )}
                    <span className="truncate">{attachment.name}</span>
                  </div>
                  <button type="button" onClick={() => setAttachment(null)} aria-label="Remove attachment" className="p-1 text-slate-400 hover:text-white">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {attachError && <p className="mb-1.5 text-xs text-amber-400">{attachError}</p>}

              <form onSubmit={handleSubmit} className="flex items-end gap-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,application/pdf,text/plain,.md"
                  onChange={handleFileChange}
                  className="hidden"
                />

                <div className="zara-glass-strong flex min-h-[54px] flex-1 items-center gap-1 rounded-full px-2.5 py-1 focus-within:border-sky-400/55">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Attach file"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-white/10 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                  >
                    <Paperclip className="h-5 w-5" />
                  </button>

                  <button
                    type="button"
                    onClick={onToggleWebSearch}
                    aria-label="Toggle web search"
                    aria-pressed={useWebSearch}
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition ${
                      useWebSearch ? 'bg-sky-500/20 text-sky-400' : 'text-slate-500 hover:bg-white/10 dark:text-slate-300'
                    }`}
                  >
                    <Globe className="h-5 w-5" />
                  </button>

                  <textarea
                    rows={1}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSubmit();
                      }
                    }}
                    placeholder={
                      language === 'ur'
                        ? 'زارا سے اردو میں کچھ پوچھیں…'
                        : language === 'hi'
                          ? 'ज़ारा से हिन्दी में कुछ पूछें…'
                          : language === 'sd'
                            ? 'زارا کان سنڌيءَ ۾ پڇو…'
                            : 'Ask ZARA anything…'
                    }
                    dir={isRtlText(draft) || language === 'ur' || language === 'sd' ? 'rtl' : 'ltr'}
                    className="max-h-24 min-h-[38px] flex-1 resize-none bg-transparent px-2 py-2 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
                  />
                </div>

                {draft.trim() || attachment ? (
                  <button
                    type="submit"
                    disabled={isSending}
                    aria-label="Send message"
                    className="zara-mic-orb flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full text-white transition active:scale-95 disabled:opacity-60"
                  >
                    <Send className="h-5 w-5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onToggleMic}
                    aria-label={isRecording ? 'Stop listening' : 'Start voice command'}
                    className={`flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full text-white transition active:scale-95 ${
                      isRecording ? 'zara-mic-orb-active scale-105' : 'zara-mic-orb hover:scale-105'
                    }`}
                  >
                    {isRecording ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                  </button>
                )}
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
