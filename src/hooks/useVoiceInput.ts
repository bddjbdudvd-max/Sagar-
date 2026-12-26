import { useCallback, useRef, useState } from 'react';
import { MicPermissionState } from '../types';
import { requestMicrophoneStream } from '../lib/wakeWordEngine';
import { apiUrl } from '../lib/api';

interface SpeechRecognitionAlt {
  transcript: string;
}

interface SpeechRecognitionRes {
  isFinal: boolean;
  [index: number]: SpeechRecognitionAlt;
}

interface SpeechRecognitionEvt {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionRes;
  };
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: SpeechRecognitionEvt) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export interface UseVoiceInputOptions {
  languageCode: string;
  onFinalTranscript: (text: string, viaWakeWord?: boolean) => void;
  onPermissionChange?: (state: MicPermissionState) => void;
  onError?: (message: string) => void;
}

export function useVoiceInput({ languageCode, onFinalTranscript, onPermissionChange, onError }: UseVoiceInputOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [transcribing, setTranscribing] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const finalBufferRef = useRef('');
  const viaWakeRef = useRef(false);

  const stopTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const startListening = useCallback(
    async (triggeredByWakeWord = false) => {
      if (isRecording || transcribing) return;
      viaWakeRef.current = triggeredByWakeWord;
      finalBufferRef.current = '';
      setInterimText('');

      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

      // Prefer native SpeechRecognition for instant streaming voice-to-text
      if (SpeechCtor) {
        try {
          const rec = new SpeechCtor();
          rec.lang = languageCode || 'en-US';
          rec.interimResults = true;
          rec.continuous = false;

          rec.onresult = (event) => {
            let finalPart = '';
            let interimPart = '';
            for (let i = event.resultIndex; i < event.results.length; i++) {
              const r = event.results[i];
              if (!r || !r[0]) continue;
              if (r.isFinal) finalPart += r[0].transcript;
              else interimPart += r[0].transcript;
            }
            if (finalPart) {
              finalBufferRef.current += `${finalPart} `;
            }
            setInterimText((finalBufferRef.current + interimPart).trim());
          };

          rec.onerror = (ev) => {
            setIsRecording(false);
            recognitionRef.current = null;
            if (ev?.error === 'not-allowed' || ev?.error === 'service-not-allowed') {
              onPermissionChange?.('denied');
              onError?.('Microphone permission denied. Please enable Microphone in browser or Android settings.');
            } else if (ev?.error && ev.error !== 'no-speech' && ev.error !== 'aborted') {
              onError?.(`Voice input error: ${ev.error}`);
            }
          };

          rec.onend = () => {
            setIsRecording(false);
            recognitionRef.current = null;
            const spoken = finalBufferRef.current.trim();
            setInterimText('');
            if (spoken) {
              onFinalTranscript(spoken, viaWakeRef.current);
            }
          };

          recognitionRef.current = rec;
          setIsRecording(true);
          rec.start();
          return;
        } catch {
          recognitionRef.current = null;
        }
      }

      // Fallback: MediaRecorder -> server-side gemini-3.5-transcribe
      const mic = await requestMicrophoneStream();
      onPermissionChange?.(mic.permission);
      if (!mic.stream) {
        onError?.(mic.error || 'Could not access microphone.');
        return;
      }

      streamRef.current = mic.stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(mic.stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stopTracks();
        setIsRecording(false);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 600) return;

        setTranscribing(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const res = String(reader.result || '');
              const comma = res.indexOf(',');
              resolve(comma !== -1 ? res.slice(comma + 1) : res);
            };
            reader.onerror = () => reject(new Error('Failed to read audio recording.'));
            reader.readAsDataURL(blob);
          });

          const response = await fetch(apiUrl('/api/voice/transcribe'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: blob.type || 'audio/webm',
              language: languageCode.slice(0, 2),
            }),
          });
          const data = (await response.json()) as { transcript?: string; error?: string };
          if (!response.ok) {
            onError?.(data.error || 'Voice transcription failed.');
          } else if (data.transcript?.trim()) {
            onFinalTranscript(data.transcript.trim(), viaWakeRef.current);
          }
        } catch {
          onError?.('Could not reach transcription service.');
        } finally {
          setTranscribing(false);
        }
      };

      setIsRecording(true);
      recorder.start();
    },
    [isRecording, languageCode, onError, onFinalTranscript, onPermissionChange, stopTracks, transcribing]
  );

  return {
    isRecording,
    interimText,
    transcribing,
    startListening,
    stopListening,
  };
}
