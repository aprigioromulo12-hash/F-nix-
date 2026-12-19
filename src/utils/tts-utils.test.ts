import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cleanTextForSpeech,
  getNeuralVoicePreset,
  resolveVoiceProfile,
  scoreBrowserVoice,
} from './tts-utils';

test('resolveVoiceProfile defaults safely to noct and supports luna and resenha', () => {
  assert.equal(resolveVoiceProfile('luna'), 'luna');
  assert.equal(resolveVoiceProfile('resenha'), 'resenha');
  assert.equal(resolveVoiceProfile('noct'), 'noct');
  assert.equal(resolveVoiceProfile('unknown'), 'noct');
  assert.equal(resolveVoiceProfile(undefined), 'noct');
});

test('getNeuralVoicePreset maps each profile to a distinct natural Gemini voice', () => {
  const noct = getNeuralVoicePreset('noct');
  const luna = getNeuralVoicePreset('luna');
  const resenha = getNeuralVoicePreset('resenha');

  assert.equal(noct.language, 'pt-BR');
  assert.equal(luna.language, 'pt-BR');
  assert.equal(resenha.language, 'pt-BR');
  assert.notEqual(noct.voice, luna.voice);
  assert.notEqual(noct.voice, resenha.voice);
  assert.notEqual(luna.voice, resenha.voice);
});

test('cleanTextForSpeech strips markdown, code blocks, URLs, emojis and tree chars', () => {
  const raw = `Fala, **Faixa**! 🚀\n\`\`\`js\nconsole.log(1)\n\`\`\`\nVeja https://example.com/a\n├─ item 00_48`;
  const clean = cleanTextForSpeech(raw);
  assert.ok(!clean.includes('**'));
  assert.ok(!clean.includes('console.log'));
  assert.ok(!clean.includes('https://'));
  assert.ok(!clean.includes('├─'));
  assert.ok(!clean.includes('🚀'));
  assert.ok(clean.includes('zero zero quarenta e oito'));
  assert.ok(clean.includes('Bloco de código disponível na tela'));
});

test('scoreBrowserVoice prefers natural pt-BR voices and penalizes eSpeak', () => {
  const naturalPtBr = { name: 'Microsoft Antonio Online (Natural) - Portuguese (Brazil)', lang: 'pt-BR', localService: false };
  const roboticPtBr = { name: 'eSpeak pt-BR', lang: 'pt-BR', localService: true };
  const enUs = { name: 'Google US English', lang: 'en-US', localService: false };

  assert.ok(scoreBrowserVoice(naturalPtBr, 'noct') > scoreBrowserVoice(roboticPtBr, 'noct'));
  assert.ok(scoreBrowserVoice(enUs, 'noct') < 0);
});
