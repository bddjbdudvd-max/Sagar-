import { AssistantLanguage, ZaraVoiceId } from '../types';
import { apiUrl } from './api';

let sharedAudioCtx: AudioContext | null = null;
let currentAudioElement: HTMLAudioElement | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

// Gentle futuristic dual-tone chime when wake-word triggers
export function playWakeChime(volume = 0.25): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const notes = [587.33, 880]; // D5 -> A5 crystalline fifth
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + idx * 0.085);

    gain.gain.setValueAtTime(0.0001, now + idx * 0.085);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.02, volume * 0.35), now + idx * 0.085 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.085 + 0.26);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.085);
    osc.stop(now + idx * 0.085 + 0.28);
  });
}

// Alarm alert tone
export function playAlarmChime(volume = 0.4): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  for (let i = 0; i < 3; i++) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(i % 2 === 0 ? 740 : 987.77, now + i * 0.24);
    gain.gain.setValueAtTime(0.001, now + i * 0.24);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.05, volume * 0.45), now + i * 0.24 + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.24 + 0.21);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + i * 0.24);
    osc.stop(now + i * 0.24 + 0.22);
  }
}

export function stopSpeaking(): void {
  if (currentAudioElement) {
    currentAudioElement.pause();
    currentAudioElement.currentTime = 0;
    currentAudioElement = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function speakWithBrowserFallback(
  text: string,
  language: AssistantLanguage,
  rate: number,
  volume: number,
  onStart?: () => void,
  onEnd?: () => void
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return;
  }

  const clean = text
    .replace(/```[\s\S]*?```/g, 'Code omitted.')
    .replace(/[#*_`>~]/g, '')
    .trim();

  if (!clean) {
    onEnd?.();
    return;
  }

  const utter = new SpeechSynthesisUtterance(clean);
  const langMap: Record<AssistantLanguage, string> = {
    en: 'en-US',
    ur: 'ur-PK',
    hi: 'hi-IN',
    sd: 'sd-PK',
    auto: 'en-US',
  };
  utter.lang = langMap[language] || 'en-US';
  utter.rate = Math.min(1.6, Math.max(0.7, rate));
  utter.volume = Math.min(1, Math.max(0, volume));

  const voices = window.speechSynthesis.getVoices();
  const targetPrefix = utter.lang.slice(0, 2);
  const preferredVoice =
    voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix) && /female|zira|heera|samantha|google|aria|neerja|uzma|lekha/i.test(v.name)) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix)) ||
    voices.find((v) => /female|samantha|zira|aria|google us english/i.test(v.name));

  if (preferredVoice) {
    utter.voice = preferredVoice;
  }

  utter.onstart = () => onStart?.();
  utter.onend = () => onEnd?.();
  utter.onerror = () => onEnd?.();

  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utter);
}

export interface SpeakOptions {
  text: string;
  voiceId: ZaraVoiceId;
  language: AssistantLanguage;
  useCloudTts: boolean;
  rate?: number;
  volume?: number;
  onStart?: () => void;
  onEnd?: () => void;
}

export async function speakZaraText(opts: SpeakOptions): Promise<'cloud' | 'browser' | 'none'> {
  stopSpeaking();

  const { text, voiceId, language, useCloudTts, rate = 1, volume = 0.85, onStart, onEnd } = opts;

  if (useCloudTts) {
    try {
      const response = await fetch(apiUrl('/api/voice/tts'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice: voiceId, language }),
      });

      if (response.ok) {
        const data = (await response.json()) as { audioBase64?: string; mimeType?: string };
        if (data.audioBase64) {
          const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
          audio.playbackRate = Math.min(1.5, Math.max(0.75, rate));
          audio.volume = Math.min(1, Math.max(0, volume));
          currentAudioElement = audio;

          audio.onplay = () => onStart?.();
          audio.onended = () => {
            if (currentAudioElement === audio) currentAudioElement = null;
            onEnd?.();
          };
          audio.onerror = () => {
            if (currentAudioElement === audio) currentAudioElement = null;
            speakWithBrowserFallback(text, language, rate, volume, onStart, onEnd);
          };

          await audio.play();
          return 'cloud';
        }
      }
    } catch {
      // Fall back cleanly to browser TTS
    }
  }

  speakWithBrowserFallback(text, language, rate, volume, onStart, onEnd);
  return 'browser';
}

// Gentle ambient focus synth for Music Playback control in Device Hub
export class FocusAudioPlayer {
  private ctx: AudioContext | null = null;
  private oscA: OscillatorNode | null = null;
  private oscB: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  public isPlaying = false;
  public trackIndex = 0;

  public readonly tracks = [
    { title: 'Obsidian Calm', subtitle: 'Ambient drone · 432 Hz focus', freqs: [144, 216] },
    { title: 'Midnight Pulse', subtitle: 'Soft binaural indigo pad', freqs: [174, 261] },
    { title: 'Blue Horizon', subtitle: 'Warm study harmonic chord', freqs: [196, 294] },
  ];

  play(volume = 0.35): void {
    this.stop();
    const ctx = getAudioContext();
    if (!ctx) return;
    this.ctx = ctx;

    const track = this.tracks[this.trackIndex % this.tracks.length];
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.02, volume * 0.14), ctx.currentTime + 0.6);

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;

    oscA.type = 'sine';
    oscA.frequency.value = track.freqs[0];
    oscB.type = 'triangle';
    oscB.frequency.value = track.freqs[1];

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    oscA.start();
    oscB.start();

    this.oscA = oscA;
    this.oscB = oscB;
    this.gain = gain;
    this.isPlaying = true;
  }

  setVolume(volume: number): void {
    if (this.gain && this.ctx) {
      this.gain.gain.setTargetAtTime(Math.max(0.0001, volume * 0.14), this.ctx.currentTime, 0.08);
    }
  }

  next(volume = 0.35): void {
    this.trackIndex = (this.trackIndex + 1) % this.tracks.length;
    if (this.isPlaying) this.play(volume);
  }

  prev(volume = 0.35): void {
    this.trackIndex = (this.trackIndex - 1 + this.tracks.length) % this.tracks.length;
    if (this.isPlaying) this.play(volume);
  }

  stop(): void {
    try {
      this.oscA?.stop();
      this.oscB?.stop();
    } catch {
      // ignore already stopped
    }
    this.oscA = null;
    this.oscB = null;
    this.gain = null;
    this.isPlaying = false;
  }

  get currentTrack() {
    return this.tracks[this.trackIndex % this.tracks.length];
  }
}
