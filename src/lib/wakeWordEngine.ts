import { MicPermissionState, PowerMode, WakeWordSettings } from '../types';

export type WakeEngineStatus =
  | 'off'
  | 'starting'
  | 'listening'
  | 'triggered'
  | 'paused_speaking'
  | 'paused_hidden'
  | 'paused_battery'
  | 'paused_manual_mic'
  | 'permission_denied'
  | 'unsupported'
  | 'error';

export interface WakeDetectionResult {
  matched: boolean;
  phrase: string;
  trailingCommand: string;
  rawTranscript: string;
}

// Common phonetic mis-hearings for "Zara" across English/South Asian STT engines
const PHONETIC_ZARA_ALIASES = ['zara', 'zahra', 'zaira', 'sara', 'sarah', 'zaara', 'زارا', 'ज़ारा', 'زآرا', 'زارہ'];

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[.,!?;:'"()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchWakePhrase(transcript: string, customPhrases: string[]): WakeDetectionResult {
  const norm = normalizeText(transcript);
  if (!norm) return { matched: false, phrase: '', trailingCommand: '', rawTranscript: transcript };

  const candidates = customPhrases
    .map((p) => normalizeText(p))
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);

  for (const phrase of candidates) {
    const idx = norm.indexOf(phrase);
    if (idx !== -1) {
      const after = transcript.slice(idx + phrase.length).replace(/^[\s,.:;!-]+/, '').trim();
      return { matched: true, phrase, trailingCommand: after, rawTranscript: transcript };
    }
  }

  // Fuzzy phonetic fallback when user configures a phrase containing "zara"
  const expectsZara = candidates.some((c) => c.includes('zara') || c.includes('زارا') || c.includes('ज़ारा'));
  if (expectsZara) {
    for (const alias of PHONETIC_ZARA_ALIASES) {
      const regex = new RegExp(`(?:^|\\s)(?:hey\\s+|ok\\s+|okay\\s+|suno\\s+|hi\\s+)?(${alias})(?:\\s|$|[,.!?])`, 'i');
      const m = regex.exec(norm);
      if (m) {
        const endIdx = m.index + m[0].length;
        const after = norm.slice(endIdx).trim();
        return { matched: true, phrase: m[0].trim(), trailingCommand: after, rawTranscript: transcript };
      }
    }
  }

  return { matched: false, phrase: '', trailingCommand: '', rawTranscript: transcript };
}

export async function queryMicrophonePermission(): Promise<MicPermissionState> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return 'unsupported';
  }
  try {
    if ('permissions' in navigator && typeof navigator.permissions.query === 'function') {
      const result = await navigator.permissions.query({ name: 'microphone' as PermissionName });
      if (result.state === 'granted' || result.state === 'denied' || result.state === 'prompt') {
        return result.state;
      }
    }
  } catch {
    // Safari/Android WebView fallback
  }
  return 'prompt';
}

export async function requestMicrophoneStream(): Promise<{ stream: MediaStream | null; permission: MicPermissionState; error?: string }> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return { stream: null, permission: 'unsupported', error: 'Microphone API is not available in this browser.' };
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    return { stream, permission: 'granted' };
  } catch (err) {
    const name = (err as { name?: string })?.name || '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return {
        stream: null,
        permission: 'denied',
        error: 'Microphone permission was denied. Enable Microphone in Android / browser site settings and try again.',
      };
    }
    if (name === 'NotFoundError') {
      return { stream: null, permission: 'unsupported', error: 'No microphone hardware was detected on this device.' };
    }
    return {
      stream: null,
      permission: 'prompt',
      error: 'Unable to access microphone. Please check your device audio settings.',
    };
  }
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionInstanceLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstanceLike) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

const POLL_INTERVAL_BY_MODE: Record<PowerMode, number> = {
  performance: 65,
  balanced: 130,
  eco: 280,
};

export interface WakeEngineCallbacks {
  onStatusChange: (status: WakeEngineStatus, detail?: string) => void;
  onPermissionChange: (state: MicPermissionState) => void;
  onAudioLevel: (level: number, vadActive: boolean) => void;
  onWakeDetected: (result: WakeDetectionResult) => void;
  onTranscriptHeard: (text: string) => void;
}

/**
 * Two-stage battery-optimized continuous wake-word activation engine:
 *  - Stage 1: Throttled Web Audio RMS Voice Activity Detection (duty-cycled by PowerMode)
 *  - Stage 2: Continuous SpeechRecognition matcher with anti-echo, cooldown, visibility, and battery-level governance
 */
export class WakeWordEngine {
  private settings: WakeWordSettings;
  private languageCode: string;
  private callbacks: WakeEngineCallbacks;
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private recognition: SpeechRecognitionInstanceLike | null = null;
  private vadTimer: number | null = null;
  private restartTimer: number | null = null;
  private cooldownUntil = 0;
  private running = false;
  private suspendReasons = new Set<'speaking' | 'hidden' | 'battery' | 'manual_mic'>();
  private lastVadActiveAt = 0;
  private energySamples: Float32Array<ArrayBuffer> | null = null;
  private batteryLevel: number | null = null;
  private batteryCharging: boolean | null = null;

  constructor(settings: WakeWordSettings, languageCode: string, callbacks: WakeEngineCallbacks) {
    this.settings = settings;
    this.languageCode = languageCode;
    this.callbacks = callbacks;
  }

  public updateConfig(settings: WakeWordSettings, languageCode: string): void {
    const langChanged = languageCode !== this.languageCode;
    const powerChanged = settings.powerMode !== this.settings.powerMode;
    this.settings = settings;
    this.languageCode = languageCode;

    if (this.running) {
      this.evaluateBatteryPolicy();
      if (powerChanged) {
        this.startVadLoop();
      }
      if (langChanged && this.recognition) {
        try {
          this.recognition.stop();
        } catch {
          // restart handler applies new language
        }
      }
    }
  }

  public updateBatteryState(level: number | null, charging: boolean | null): void {
    this.batteryLevel = level;
    this.batteryCharging = charging;
    if (this.running) {
      this.evaluateBatteryPolicy();
    }
  }

  public setSuspended(reason: 'speaking' | 'hidden' | 'manual_mic', suspended: boolean): void {
    if (suspended) {
      this.suspendReasons.add(reason);
    } else {
      this.suspendReasons.delete(reason);
      if (reason === 'speaking') {
        this.cooldownUntil = Date.now() + this.settings.cooldownMs;
      }
    }
    this.syncRecognitionState();
  }

  private evaluateBatteryPolicy(): void {
    if (
      this.settings.autoPauseLowBattery &&
      this.batteryLevel !== null &&
      !this.batteryCharging &&
      this.batteryLevel <= this.settings.lowBatteryThreshold
    ) {
      this.suspendReasons.add('battery');
    } else {
      this.suspendReasons.delete('battery');
    }
    this.syncRecognitionState();
  }

  public async start(): Promise<boolean> {
    if (this.running) return true;

    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      this.callbacks.onStatusChange(
        'unsupported',
        'Continuous speech recognition is not supported in this browser. Use Chrome on Android for hands-free wake word.'
      );
      return false;
    }

    this.callbacks.onStatusChange('starting', 'Requesting microphone permission…');
    const micResult = await requestMicrophoneStream();
    this.callbacks.onPermissionChange(micResult.permission);

    if (!micResult.stream) {
      this.callbacks.onStatusChange(
        micResult.permission === 'denied' ? 'permission_denied' : 'error',
        micResult.error || 'Could not start microphone.'
      );
      return false;
    }

    this.stream = micResult.stream;
    this.running = true;

    // Stage 1: Lightweight Web Audio VAD analyser
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      this.audioCtx = new AudioCtx();
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.65;
      this.sourceNode = this.audioCtx.createMediaStreamSource(this.stream);
      this.sourceNode.connect(this.analyser);
      this.energySamples = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4));
      this.startVadLoop();
    }

    this.evaluateBatteryPolicy();
    this.syncRecognitionState();
    return true;
  }

  public stop(): void {
    this.running = false;
    this.suspendReasons.clear();
    if (this.vadTimer !== null) {
      window.clearInterval(this.vadTimer);
      this.vadTimer = null;
    }
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    this.stopRecognition();

    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // ignore
      }
      this.sourceNode = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.callbacks.onAudioLevel(0, false);
    this.callbacks.onStatusChange('off');
  }

  private startVadLoop(): void {
    if (this.vadTimer !== null) {
      window.clearInterval(this.vadTimer);
      this.vadTimer = null;
    }
    const effectiveMode: PowerMode =
      this.batteryLevel !== null && !this.batteryCharging && this.batteryLevel <= 30
        ? 'eco'
        : this.settings.powerMode;

    const interval = POLL_INTERVAL_BY_MODE[effectiveMode];
    this.vadTimer = window.setInterval(() => {
      if (!this.running || !this.analyser || !this.energySamples) return;
      if (this.suspendReasons.size > 0) {
        this.callbacks.onAudioLevel(0, false);
        return;
      }

      this.analyser.getFloatTimeDomainData(this.energySamples);
      let sum = 0;
      for (let i = 0; i < this.energySamples.length; i++) {
        sum += this.energySamples[i] * this.energySamples[i];
      }
      const rms = Math.sqrt(sum / this.energySamples.length);
      // Higher sensitivity lowers required RMS threshold
      const threshold = 0.085 - this.settings.sensitivity * 0.072; // ~0.017 to ~0.081
      const vadActive = rms >= Math.max(0.012, threshold);
      const normalized = Math.min(1, rms / 0.14);
      if (vadActive) {
        this.lastVadActiveAt = Date.now();
      }
      this.callbacks.onAudioLevel(normalized, vadActive);
    }, interval);
  }

  private syncRecognitionState(): void {
    if (!this.running) return;

    if (this.suspendReasons.has('manual_mic')) {
      this.stopRecognition();
      this.callbacks.onStatusChange('paused_manual_mic', 'Paused while active command listening.');
      return;
    }
    if (this.suspendReasons.has('speaking')) {
      this.stopRecognition();
      this.callbacks.onStatusChange('paused_speaking', 'Paused while ZARA is speaking (echo guard).');
      return;
    }
    if (this.suspendReasons.has('hidden')) {
      this.stopRecognition();
      this.callbacks.onStatusChange('paused_hidden', 'Paused in background to save battery.');
      return;
    }
    if (this.suspendReasons.has('battery')) {
      this.stopRecognition();
      this.callbacks.onStatusChange(
        'paused_battery',
        `Auto-paused below ${this.settings.lowBatteryThreshold}% battery to conserve power.`
      );
      return;
    }

    this.startRecognition();
  }

  private startRecognition(): void {
    if (!this.running || this.recognition) return;
    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) return;

    try {
      const rec = new SpeechCtor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 2;
      rec.lang = this.languageCode || 'en-US';

      rec.onstart = () => {
        if (this.running && this.suspendReasons.size === 0) {
          this.callbacks.onStatusChange('listening');
        }
      };

      rec.onresult = (event) => {
        if (!this.running || this.suspendReasons.size > 0) return;
        if (Date.now() < this.cooldownUntil) return;

        // Check acoustic energy gate in eco mode (skip silent noise triggers)
        const recentlySpoken =
          this.settings.powerMode !== 'eco' || Date.now() - this.lastVadActiveAt < 2500 || this.lastVadActiveAt === 0;

        let combined = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          if (res && res[0]?.transcript) {
            combined += `${res[0].transcript} `;
          }
        }
        const trimmed = combined.trim();
        if (!trimmed) return;

        this.callbacks.onTranscriptHeard(trimmed);

        if (!recentlySpoken) return;

        const detection = matchWakePhrase(trimmed, this.settings.phrases);
        if (detection.matched) {
          this.cooldownUntil = Date.now() + Math.max(800, this.settings.cooldownMs);
          this.callbacks.onStatusChange('triggered', `Detected "${detection.phrase}"`);
          this.callbacks.onWakeDetected(detection);
        }
      };

      rec.onerror = (ev) => {
        const err = ev?.error || '';
        if (err === 'not-allowed' || err === 'service-not-allowed') {
          this.callbacks.onPermissionChange('denied');
          this.callbacks.onStatusChange(
            'permission_denied',
            'Microphone access blocked. Allow microphone permission in browser settings.'
          );
          this.stop();
          return;
        }
        // Ignore harmless no-speech / aborted errors in continuous mode
      };

      rec.onend = () => {
        this.recognition = null;
        if (this.running && this.suspendReasons.size === 0) {
          // Eco mode introduces a brief breath gap between restarts to reduce CPU/battery wakeups
          const backoff = this.settings.powerMode === 'eco' ? 520 : this.settings.powerMode === 'balanced' ? 240 : 120;
          if (this.restartTimer !== null) window.clearTimeout(this.restartTimer);
          this.restartTimer = window.setTimeout(() => {
            if (this.running && this.suspendReasons.size === 0) {
              this.startRecognition();
            }
          }, backoff);
        }
      };

      this.recognition = rec;
      rec.start();
    } catch {
      this.recognition = null;
    }
  }

  private stopRecognition(): void {
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    if (this.recognition) {
      const rec = this.recognition;
      this.recognition = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // ignore
      }
    }
  }
}
