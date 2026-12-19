/**
 * High-fidelity Web Audio synthesis, Neural TTS (via /api/tts Gemini 3.8 TTS),
 * natural pt-BR browser fallback, and Speech Recognition utility for NOCT V12.
 */
import type { VoiceProfile } from '../types';
import {
  cleanTextForSpeech,
  getNeuralVoicePreset,
  resolveVoiceProfile,
  scoreBrowserVoice,
} from './tts-utils';

let audioCtx: AudioContext | null = null;
let currentAuthToken: string | null = null;
let onAuthExpiredCallback: (() => void) | null = null;

let activeAudioEl: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let activeTtsAbort: AbortController | null = null;
let activeSpeakRequestId = 0;

// In-memory LRU cache of recent neural TTS clips so replay is instant
const TTS_CACHE_LIMIT = 20;
const ttsBlobCache = new Map<string, Blob>();

export function setAudioAuth(
  token: string | null,
  onAuthExpired?: (() => void) | null
) {
  currentAuthToken = token;
  onAuthExpiredCallback = onAuthExpired || null;
  if (!token) {
    stopSpeaking();
    ttsBlobCache.clear();
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

export function playKeyClick() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.025);

    gain.gain.setValueAtTime(0.03, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.025);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.03);
  } catch {
    // Ignore audio errors
  }
}

export function playTransmitSound() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'triangle';

    osc1.frequency.setValueAtTime(440, now);
    osc1.frequency.exponentialRampToValueAtTime(880, now + 0.12);

    osc2.frequency.setValueAtTime(660, now);
    osc2.frequency.exponentialRampToValueAtTime(1320, now + 0.12);

    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.15);
    osc2.stop(now + 0.15);
  } catch {
    // Ignore
  }
}

export function playReceiveSound() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes = [554.37, 659.25, 830.61]; // C#5, E5, G#5
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.04);

      gain.gain.setValueAtTime(0.04, now + idx * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.04 + 0.22);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.04);
      osc.stop(now + idx * 0.04 + 0.23);
    });
  } catch {
    // Ignore
  }
}

export function playAlertSound() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(220, ctx.currentTime);
    osc.frequency.setValueAtTime(180, ctx.currentTime + 0.08);

    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.22);
  } catch {
    // Ignore
  }
}

export function playMicTone(start: boolean) {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    if (start) {
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
    } else {
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.08);
    }

    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  } catch {
    // Ignore
  }
}

// ---------------- Text-to-Speech (Neural Gemini TTS + Smart Browser Fallback) ----------------
export interface VoiceOptions {
  rate?: number;
  pitch?: number;
  voiceProfile?: VoiceProfile;
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const byteString = atob(base64);
  const bytes = new Uint8Array(byteString.length);
  for (let i = 0; i < byteString.length; i++) {
    bytes[i] = byteString.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

function pickBestBrowserPtVoice(profile: VoiceProfile): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -999;
  for (const voice of voices) {
    const score = scoreBrowserVoice(voice, profile);
    if (score > bestScore) {
      bestScore = score;
      best = voice;
    }
  }
  return bestScore > 0 ? best : null;
}

function speakWithBrowserFallback(cleanText: string, opts: VoiceOptions | undefined, requestId: number) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  if (requestId !== activeSpeakRequestId) return;

  try {
    window.speechSynthesis.cancel();
    const profile = resolveVoiceProfile(opts?.voiceProfile);
    const preset = getNeuralVoicePreset(profile);

    // Keep browser fallback close to natural human range to minimize robotic timbre
    const rawRate = typeof opts?.rate === 'number' && Number.isFinite(opts.rate) ? opts.rate : preset.fallbackRate;
    const rawPitch = typeof opts?.pitch === 'number' && Number.isFinite(opts.pitch) ? opts.pitch : preset.fallbackPitch;

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = 'pt-BR';
    utterance.rate = Math.min(1.12, Math.max(0.88, rawRate));
    utterance.pitch = Math.min(1.08, Math.max(0.90, rawPitch));

    const ptVoice = pickBestBrowserPtVoice(profile);
    if (ptVoice) {
      utterance.voice = ptVoice;
    }

    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore browser TTS failures
  }
}

function cacheSet(key: string, blob: Blob) {
  if (ttsBlobCache.has(key)) {
    ttsBlobCache.delete(key);
  } else if (ttsBlobCache.size >= TTS_CACHE_LIMIT) {
    const oldestKey = ttsBlobCache.keys().next().value;
    if (oldestKey) ttsBlobCache.delete(oldestKey);
  }
  ttsBlobCache.set(key, blob);
}

async function playAudioBlob(blob: Blob, rate: number | undefined, requestId: number): Promise<boolean> {
  if (requestId !== activeSpeakRequestId) return true;

  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }

  const url = URL.createObjectURL(blob);
  activeAudioUrl = url;
  const audio = new Audio(url);
  audio.preload = 'auto';

  // Preserve natural human pitch while gently adjusting speed
  const clampedRate =
    typeof rate === 'number' && Number.isFinite(rate)
      ? Math.min(1.25, Math.max(0.85, rate))
      : 1.0;
  audio.playbackRate = clampedRate;
  if ('preservesPitch' in audio) {
    (audio as HTMLAudioElement & { preservesPitch: boolean }).preservesPitch = true;
  }

  activeAudioEl = audio;

  audio.onended = () => {
    if (activeAudioEl === audio) {
      activeAudioEl = null;
    }
    if (activeAudioUrl === url) {
      URL.revokeObjectURL(url);
      activeAudioUrl = null;
    }
  };

  try {
    await audio.play();
    return true;
  } catch {
    if (activeAudioUrl === url) {
      URL.revokeObjectURL(url);
      activeAudioUrl = null;
    }
    if (activeAudioEl === audio) {
      activeAudioEl = null;
    }
    return false;
  }
}

export function stopSpeaking() {
  activeSpeakRequestId += 1;
  if (activeTtsAbort) {
    activeTtsAbort.abort();
    activeTtsAbort = null;
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // Ignore
    }
    activeAudioEl = null;
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export async function speakText(text: string, opts?: VoiceOptions): Promise<'neural' | 'browser' | 'none'> {
  if (typeof window === 'undefined') return 'none';

  stopSpeaking();
  const requestId = activeSpeakRequestId;
  const cleanText = cleanTextForSpeech(text, 1100);
  if (!cleanText) return 'none';

  const profile = resolveVoiceProfile(opts?.voiceProfile);
  const cacheKey = `${profile}:${cleanText}`;

  // 1. Instant replay from in-memory neural cache
  const cachedBlob = ttsBlobCache.get(cacheKey);
  if (cachedBlob) {
    const played = await playAudioBlob(cachedBlob, opts?.rate, requestId);
    if (played) return 'neural';
  }

  // 2. Request real natural human-sounding neural TTS from protected /api/tts
  if (currentAuthToken) {
    const controller = new AbortController();
    activeTtsAbort = controller;

    try {
      const resp = await fetch('/api/tts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${currentAuthToken}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          text: cleanText,
          voiceProfile: profile,
        }),
      });

      if (resp.status === 401) {
        onAuthExpiredCallback?.();
        return 'none';
      }

      if (resp.ok) {
        const data = await resp.json();
        if (requestId !== activeSpeakRequestId) return 'none';
        if (data?.ok && typeof data.audioBase64 === 'string' && data.audioBase64.length > 0) {
          const blob = base64ToBlob(data.audioBase64, data.mimeType || 'audio/wav');
          cacheSet(cacheKey, blob);
          const played = await playAudioBlob(blob, opts?.rate, requestId);
          if (played) return 'neural';
        }
      }
    } catch (err: unknown) {
      if ((err as Error)?.name === 'AbortError') return 'none';
      // Fall through silently to upgraded browser fallback
    } finally {
      if (activeTtsAbort === controller) {
        activeTtsAbort = null;
      }
    }
  }

  // 3. Offline / unavailable fallback: best available natural pt-BR voice
  speakWithBrowserFallback(cleanText, opts, requestId);
  return 'browser';
}

// ---------------- Speech-to-Text (STT) Recognition ----------------
export interface SpeechRecognitionWrapper {
  start: () => void;
  stop: () => void;
  isSupported: boolean;
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition ||
    (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
  );
}

export function createSpeechRecognizer(
  onTranscript: (text: string, isFinal: boolean) => void,
  onError: (error: string) => void,
  onEnd: () => void
): SpeechRecognitionWrapper {
  if (!isSpeechRecognitionSupported()) {
    return {
      start: () => onError('Reconhecimento de voz não suportado neste navegador.'),
      stop: () => {},
      isSupported: false,
    };
  }

  const SpeechRecognitionClass =
    (window as unknown as { SpeechRecognition?: any }).SpeechRecognition ||
    (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition;

  const recognition = new SpeechRecognitionClass();
  recognition.lang = 'pt-BR';
  recognition.continuous = true;
  recognition.interimResults = true;

  recognition.onresult = (event: any) => {
    let interim = '';
    let final = '';

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const transcript = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        final += transcript;
      } else {
        interim += transcript;
      }
    }

    const text = (final || interim).trim();
    if (text) {
      onTranscript(text, Boolean(final));
    }
  };

  recognition.onerror = (event: any) => {
    console.warn('Speech recognition error:', event.error);
    onError(event.error === 'not-allowed' ? 'Permissão de microfone negada.' : `Erro de voz: ${event.error}`);
  };

  recognition.onend = () => {
    onEnd();
  };

  return {
    start: () => {
      try {
        recognition.start();
        playMicTone(true);
      } catch (e) {
        console.warn('SpeechRecognition start error:', e);
      }
    },
    stop: () => {
      try {
        recognition.stop();
        playMicTone(false);
      } catch (e) {
        console.warn('SpeechRecognition stop error:', e);
      }
    },
    isSupported: true,
  };
}
