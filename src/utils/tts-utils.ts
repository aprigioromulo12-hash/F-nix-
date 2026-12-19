import type { VoiceProfile } from '../types';

export interface NeuralVoicePreset {
  voice: 'Charon' | 'Kore' | 'Puck';
  style: string;
  label: string;
  language: 'pt-BR';
  defaultRate: number;
  defaultPitch: number;
  fallbackPitch: number;
  fallbackRate: number;
}

export const NEURAL_VOICE_PRESETS: Record<VoiceProfile, NeuralVoicePreset> = {
  noct: {
    voice: 'Charon',
    style:
      'Natural, warm Brazilian Portuguese male speaker from Rio de Janeiro. Relaxed conversational pacing, friendly confidence, expressive pauses, sounds completely human and spontaneous.',
    label: 'Voz Neural • NOCT RJ',
    language: 'pt-BR',
    defaultRate: 1.0,
    defaultPitch: 1.0,
    fallbackPitch: 0.96,
    fallbackRate: 1.0,
  },
  luna: {
    voice: 'Kore',
    style:
      'Natural, warm, sweet Brazilian Portuguese female speaker from Minas Gerais. Gentle smile in the voice, calm affectionate cadence, clear natural breathing and human intonation.',
    label: 'Voz Neural • LUNA MG',
    language: 'pt-BR',
    defaultRate: 0.98,
    defaultPitch: 1.0,
    fallbackPitch: 1.04,
    fallbackRate: 0.96,
  },
  resenha: {
    voice: 'Puck',
    style:
      'Original lively Brazilian Portuguese male speaker with warm Northeast Brazil humor. Upbeat conversational energy, playful natural storytelling rhythm, human and expressive.',
    label: 'Voz Neural • RESENHA NE',
    language: 'pt-BR',
    defaultRate: 1.03,
    defaultPitch: 1.0,
    fallbackPitch: 0.95,
    fallbackRate: 1.04,
  },
};

export function resolveVoiceProfile(raw: unknown): VoiceProfile {
  if (raw === 'luna' || raw === 'resenha') return raw;
  return 'noct';
}

export function getNeuralVoicePreset(profile: unknown): NeuralVoicePreset {
  return NEURAL_VOICE_PRESETS[resolveVoiceProfile(profile)];
}

/**
 * Strips markdown, code blocks, URLs, box-drawing ASCII, and excessive symbols
 * so neither neural TTS nor browser TTS reads punctuation aloud robotically.
 */
export function cleanTextForSpeech(rawText: string, maxChars = 1100): string {
  if (!rawText || typeof rawText !== 'string') return '';

  const cleaned = rawText
    .replace(/<[^>]*>/g, ' ')
    .replace(/```[\s\S]*?```/g, ' Bloco de código disponível na tela. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/https?:\/\/\S+/g, ' link disponível na tela ')
    .replace(/[├└─│═╔╗╚╝▸•●◆◇★☆]+/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/\b00_48\b/g, 'zero zero quarenta e oito')
    .replace(/[*_#~|[\]{}()<>\\]/g, ' ')
    .replace(/\s*:\s*\n/g, '. ')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ', ')
    .replace(/\.{2,}/g, '.')
    .replace(/,{2,}/g, ',')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (cleaned.length <= maxChars) return cleaned;

  const sliced = cleaned.slice(0, maxChars);
  const lastStop = Math.max(
    sliced.lastIndexOf('. '),
    sliced.lastIndexOf('! '),
    sliced.lastIndexOf('? ')
  );
  if (lastStop > maxChars * 0.55) {
    return sliced.slice(0, lastStop + 1).trim();
  }
  return `${sliced.trim()}...`;
}

/**
 * Scores browser SpeechSynthesisVoice candidates so natural/neural pt-BR voices
 * always beat legacy robotic compact/eSpeak voices.
 */
export function scoreBrowserVoice(
  voice: { name: string; lang: string; localService?: boolean },
  profile: VoiceProfile
): number {
  const lang = (voice.lang || '').toLowerCase();
  const name = (voice.name || '').toLowerCase();
  if (!lang.startsWith('pt')) return -100;

  let score = 0;
  if (lang === 'pt-br' || lang.startsWith('pt-br')) score += 40;
  else if (lang === 'pt_br') score += 40;
  else score += 10;

  // Strongly prefer natural / neural / online voices over robotic engines
  if (/natural|neural|online|wavenet|chirp|multilingual/i.test(name)) score += 60;
  if (/google portugu[eê]s do brasil/i.test(name)) score += 50;
  if (/francisca|ant[oô]nio|thalita|maria|luciana|camila|vit[oó]ria|brenda|donato|fabio|giovanna|leila|leticia|nicolau|raquel|yara/i.test(name)) {
    score += 30;
  }
  if (/espeak|mbrola|compact|festival|pico/i.test(name)) score -= 80;
  if (voice.localService === false) score += 12;

  const isFemaleName = /female|feminina|francisca|thalita|maria|luciana|camila|vit[oó]ria|brenda|giovanna|leila|leticia|raquel|yara|helena/i.test(name);
  const isMaleName = /male|masculin|ant[oô]nio|daniel|ricardo|felipe|rafael|tiago|thiago|lucas|bruno|jorge|donato|fabio|nicolau/i.test(name);

  if (profile === 'luna') {
    if (isFemaleName) score += 25;
    if (isMaleName) score -= 10;
  } else {
    if (isMaleName) score += 25;
    if (isFemaleName) score -= 5;
  }

  return score;
}
