import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseGgufHeader,
  mapGgufFileType,
  inferQuantizationFromName,
  formatBytes,
  normalizeGgufEndpoint,
  buildGgufChatUrl,
  buildGgufModelsUrl,
  buildLlamaServerCommand,
} from './gguf-parser';

function buildSyntheticGguf(entries: Array<{ key: string; type: 'string' | 'u32'; value: string | number }>): ArrayBuffer {
  const encoder = new TextEncoder();
  const parts: number[] = [];

  const pushU32 = (v: number) => {
    const b = new ArrayBuffer(4);
    new DataView(b).setUint32(0, v, true);
    parts.push(...new Uint8Array(b));
  };
  const pushU64 = (v: number) => {
    pushU32(v >>> 0);
    pushU32(Math.floor(v / 2 ** 32));
  };
  const pushString = (s: string) => {
    const bytes = encoder.encode(s);
    pushU64(bytes.length);
    parts.push(...bytes);
  };

  // Magic "GGUF"
  pushU32(0x46554747);
  // Version 3
  pushU32(3);
  // Tensor count = 290
  pushU64(290);
  // Metadata KV count
  pushU64(entries.length);

  for (const e of entries) {
    pushString(e.key);
    if (e.type === 'string') {
      pushU32(8);
      pushString(String(e.value));
    } else {
      pushU32(4);
      pushU32(Number(e.value));
    }
  }

  return new Uint8Array(parts).buffer;
}

test('parseGgufHeader reads valid GGUF v3 metadata accurately', () => {
  const buf = buildSyntheticGguf([
    { key: 'general.architecture', type: 'string', value: 'qwen2' },
    { key: 'general.name', type: 'string', value: 'Qwen2.5-1.5B-Instruct' },
    { key: 'general.size_label', type: 'string', value: '1.5B' },
    { key: 'general.file_type', type: 'u32', value: 15 },
    { key: 'qwen2.context_length', type: 'u32', value: 32768 },
    { key: 'qwen2.block_count', type: 'u32', value: 28 },
  ]);

  const parsed = parseGgufHeader(buf, 'qwen2.5-1.5b-instruct-q4_k_m.gguf', 986_000_000);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.version, 3);
  assert.equal(parsed.tensorCount, 290);
  assert.equal(parsed.metadataCount, 6);
  assert.equal(parsed.architecture, 'qwen2');
  assert.equal(parsed.modelName, 'Qwen2.5-1.5B-Instruct');
  assert.equal(parsed.sizeLabel, '1.5B');
  assert.equal(parsed.quantization, 'Q4_K_M');
  assert.equal(parsed.contextLength, 32768);
  assert.equal(parsed.blockCount, 28);
  assert.equal(parsed.truncated, false);
});

test('parseGgufHeader rejects invalid magic bytes and tiny buffers', () => {
  const tiny = new ArrayBuffer(8);
  assert.equal(parseGgufHeader(tiny, 'bad.gguf').ok, false);

  const wrongMagic = new Uint8Array(32).buffer;
  const res = parseGgufHeader(wrongMagic, 'fake.gguf');
  assert.equal(res.ok, false);
  assert.ok(res.error?.includes('GGUF'));
});

test('parseGgufHeader survives truncated metadata slice gracefully', () => {
  const full = new Uint8Array(
    buildSyntheticGguf([
      { key: 'general.architecture', type: 'string', value: 'llama' },
      { key: 'general.name', type: 'string', value: 'Modelo Longo Para Truncar' },
    ])
  );
  const sliced = full.slice(0, full.byteLength - 10).buffer;
  const parsed = parseGgufHeader(sliced, 'llama-q4_k_m.gguf');
  assert.equal(parsed.ok, true);
  assert.equal(parsed.architecture, 'llama');
  assert.equal(parsed.truncated, true);
  assert.equal(parsed.quantization, 'Q4_K_M');
});

test('quantization, byte formatting, URL builders, and llama-server command helpers work', () => {
  assert.equal(mapGgufFileType(15), 'Q4_K_M');
  assert.equal(mapGgufFileType(7), 'Q8_0');
  assert.equal(inferQuantizationFromName('Gemma-3-1B-Q4_K_M.gguf'), 'Q4_K_M');
  assert.equal(formatBytes(1024 * 1024 * 512), '512.0 MB');
  assert.equal(normalizeGgufEndpoint('127.0.0.1:8080/'), 'http://127.0.0.1:8080');
  assert.equal(buildGgufChatUrl('http://127.0.0.1:8080', 'openai'), 'http://127.0.0.1:8080/v1/chat/completions');
  assert.equal(buildGgufChatUrl('http://127.0.0.1:11434', 'ollama'), 'http://127.0.0.1:11434/api/chat');
  assert.equal(buildGgufModelsUrl('http://127.0.0.1:8080', 'openai'), 'http://127.0.0.1:8080/v1/models');
  assert.equal(buildGgufModelsUrl('http://127.0.0.1:11434', 'ollama'), 'http://127.0.0.1:11434/api/tags');

  const cmd = buildLlamaServerCommand({
    fileName: 'qwen2.5-1.5b-q4_k_m.gguf',
    contextSize: 4096,
    port: 8080,
  });
  assert.ok(cmd.includes('llama-server'));
  assert.ok(cmd.includes('qwen2.5-1.5b-q4_k_m.gguf'));
  assert.ok(cmd.includes('--ctx-size 4096'));
  assert.ok(cmd.includes('--port 8080'));
});
