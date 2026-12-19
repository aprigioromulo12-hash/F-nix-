import { GgufApiStyle } from '../types';

const GGUF_MAGIC = 0x46554747; // "GGUF" in little-endian ASCII

// GGUF metadata value type IDs (per llama.cpp GGUF specification)
const GGUF_TYPE_UINT8 = 0;
const GGUF_TYPE_INT8 = 1;
const GGUF_TYPE_UINT16 = 2;
const GGUF_TYPE_INT16 = 3;
const GGUF_TYPE_UINT32 = 4;
const GGUF_TYPE_INT32 = 5;
const GGUF_TYPE_FLOAT32 = 6;
const GGUF_TYPE_BOOL = 7;
const GGUF_TYPE_STRING = 8;
const GGUF_TYPE_ARRAY = 9;
const GGUF_TYPE_UINT64 = 10;
const GGUF_TYPE_INT64 = 11;
const GGUF_TYPE_FLOAT64 = 12;

const FILE_TYPE_LABELS: Record<number, string> = {
  0: 'F32',
  1: 'F16',
  2: 'Q4_0',
  3: 'Q4_1',
  7: 'Q8_0',
  8: 'Q5_0',
  9: 'Q5_1',
  10: 'Q2_K',
  11: 'Q3_K_S',
  12: 'Q3_K_M',
  13: 'Q3_K_L',
  14: 'Q4_K_S',
  15: 'Q4_K_M',
  16: 'Q5_K_S',
  17: 'Q5_K_M',
  18: 'Q6_K',
  19: 'IQ2_XXS',
  20: 'IQ2_XS',
  21: 'Q2_K_S',
  22: 'IQ3_XS',
  23: 'IQ3_XXS',
  24: 'IQ1_S',
  25: 'IQ4_NL',
  26: 'IQ3_S',
  27: 'IQ3_M',
  28: 'IQ2_S',
  29: 'IQ2_M',
  30: 'IQ4_XS',
  31: 'IQ1_M',
  32: 'BF16',
};

export interface GgufParseResult {
  ok: boolean;
  error?: string;
  fileName: string;
  fileSize: number;
  version?: number;
  tensorCount?: number;
  metadataCount?: number;
  architecture?: string;
  modelName?: string;
  sizeLabel?: string;
  quantization?: string;
  contextLength?: number;
  blockCount?: number;
  truncated?: boolean;
}

export function mapGgufFileType(fileType?: number): string {
  if (typeof fileType !== 'number' || !Number.isFinite(fileType)) return 'Desconhecida';
  return FILE_TYPE_LABELS[fileType] || `Tipo #${fileType}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function inferQuantizationFromName(fileName: string): string | undefined {
  const match = fileName.match(
    /(IQ\d_[A-Z]+|Q\d_K_[SML]|Q\d_K|Q\d_[01]|BF16|F16|F32)/i
  );
  return match ? match[1].toUpperCase() : undefined;
}

class BinaryReader {
  private view: DataView;
  private bytes: Uint8Array;
  private decoder = new TextDecoder('utf-8', { fatal: false });
  public offset = 0;

  constructor(buffer: ArrayBuffer) {
    this.view = new DataView(buffer);
    this.bytes = new Uint8Array(buffer);
  }

  has(count: number): boolean {
    return count >= 0 && this.offset + count <= this.view.byteLength;
  }

  readUint8(): number {
    if (!this.has(1)) throw new RangeError('Buffer truncado (u8)');
    const val = this.view.getUint8(this.offset);
    this.offset += 1;
    return val;
  }

  readInt8(): number {
    if (!this.has(1)) throw new RangeError('Buffer truncado (i8)');
    const val = this.view.getInt8(this.offset);
    this.offset += 1;
    return val;
  }

  readUint16(): number {
    if (!this.has(2)) throw new RangeError('Buffer truncado (u16)');
    const val = this.view.getUint16(this.offset, true);
    this.offset += 2;
    return val;
  }

  readInt16(): number {
    if (!this.has(2)) throw new RangeError('Buffer truncado (i16)');
    const val = this.view.getInt16(this.offset, true);
    this.offset += 2;
    return val;
  }

  readUint32(): number {
    if (!this.has(4)) throw new RangeError('Buffer truncado (u32)');
    const val = this.view.getUint32(this.offset, true);
    this.offset += 4;
    return val;
  }

  readInt32(): number {
    if (!this.has(4)) throw new RangeError('Buffer truncado (i32)');
    const val = this.view.getInt32(this.offset, true);
    this.offset += 4;
    return val;
  }

  readFloat32(): number {
    if (!this.has(4)) throw new RangeError('Buffer truncado (f32)');
    const val = this.view.getFloat32(this.offset, true);
    this.offset += 4;
    return val;
  }

  readFloat64(): number {
    if (!this.has(8)) throw new RangeError('Buffer truncado (f64)');
    const val = this.view.getFloat64(this.offset, true);
    this.offset += 8;
    return val;
  }

  readUint64(): number {
    if (!this.has(8)) throw new RangeError('Buffer truncado (u64)');
    const low = this.view.getUint32(this.offset, true);
    const high = this.view.getUint32(this.offset + 4, true);
    this.offset += 8;
    return high * 2 ** 32 + low;
  }

  readString(maxStoreLen = 512): string {
    const len = this.readUint64();
    if (!this.has(len)) throw new RangeError('Buffer truncado (string)');
    const sliceLen = Math.min(len, maxStoreLen);
    const text = this.decoder.decode(this.bytes.subarray(this.offset, this.offset + sliceLen));
    this.offset += len;
    return text;
  }

  skipString(): void {
    const len = this.readUint64();
    if (!this.has(len)) throw new RangeError('Buffer truncado (skip string)');
    this.offset += len;
  }

  skipBytes(len: number): void {
    if (!this.has(len)) throw new RangeError('Buffer truncado (skip bytes)');
    this.offset += len;
  }
}

function fixedTypeSize(valueType: number): number | null {
  switch (valueType) {
    case GGUF_TYPE_UINT8:
    case GGUF_TYPE_INT8:
    case GGUF_TYPE_BOOL:
      return 1;
    case GGUF_TYPE_UINT16:
    case GGUF_TYPE_INT16:
      return 2;
    case GGUF_TYPE_UINT32:
    case GGUF_TYPE_INT32:
    case GGUF_TYPE_FLOAT32:
      return 4;
    case GGUF_TYPE_UINT64:
    case GGUF_TYPE_INT64:
    case GGUF_TYPE_FLOAT64:
      return 8;
    default:
      return null;
  }
}

function skipValue(reader: BinaryReader, valueType: number): void {
  const fixed = fixedTypeSize(valueType);
  if (fixed !== null) {
    reader.skipBytes(fixed);
    return;
  }
  if (valueType === GGUF_TYPE_STRING) {
    reader.skipString();
    return;
  }
  if (valueType === GGUF_TYPE_ARRAY) {
    const elemType = reader.readUint32();
    const count = reader.readUint64();
    const elemSize = fixedTypeSize(elemType);
    if (elemSize !== null) {
      reader.skipBytes(elemSize * count);
    } else {
      for (let i = 0; i < count; i++) {
        skipValue(reader, elemType);
      }
    }
    return;
  }
  throw new Error(`Tipo GGUF desconhecido: ${valueType}`);
}

function readScalarValue(reader: BinaryReader, valueType: number): string | number | boolean | undefined {
  switch (valueType) {
    case GGUF_TYPE_UINT8:
      return reader.readUint8();
    case GGUF_TYPE_INT8:
      return reader.readInt8();
    case GGUF_TYPE_UINT16:
      return reader.readUint16();
    case GGUF_TYPE_INT16:
      return reader.readInt16();
    case GGUF_TYPE_UINT32:
      return reader.readUint32();
    case GGUF_TYPE_INT32:
      return reader.readInt32();
    case GGUF_TYPE_FLOAT32:
      return reader.readFloat32();
    case GGUF_TYPE_FLOAT64:
      return reader.readFloat64();
    case GGUF_TYPE_BOOL:
      return reader.readUint8() !== 0;
    case GGUF_TYPE_UINT64:
    case GGUF_TYPE_INT64:
      return reader.readUint64();
    case GGUF_TYPE_STRING:
      return reader.readString(256);
    default:
      skipValue(reader, valueType);
      return undefined;
  }
}

/**
 * Parses a GGUF binary header (from a full buffer or a 1–4MB File.slice()).
 * Safely extracts model metadata without loading multi-GB weights into memory.
 */
export function parseGgufHeader(
  buffer: ArrayBuffer,
  fileName: string,
  fileSize: number = buffer.byteLength
): GgufParseResult {
  const base = { fileName, fileSize };

  if (buffer.byteLength < 24) {
    return {
      ...base,
      ok: false,
      error: 'Arquivo muito pequeno para ser um modelo GGUF válido (mínimo 24 bytes).',
    };
  }

  const reader = new BinaryReader(buffer);
  const magic = reader.readUint32();
  if (magic !== GGUF_MAGIC) {
    return {
      ...base,
      ok: false,
      error: 'Cabeçalho inválido: este arquivo não possui a assinatura binária "GGUF".',
    };
  }

  const version = reader.readUint32();
  if (version < 1 || version > 4) {
    return {
      ...base,
      ok: false,
      error: `Versão GGUF não suportada: v${version}.`,
    };
  }

  const tensorCount = version >= 2 ? reader.readUint64() : reader.readUint32();
  const metadataCount = version >= 2 ? reader.readUint64() : reader.readUint32();

  const meta: Record<string, string | number | boolean> = {};
  let truncated = false;

  const safeLimit = Math.min(metadataCount, 512);
  for (let i = 0; i < safeLimit; i++) {
    try {
      const key = reader.readString(128);
      const valType = reader.readUint32();

      const wantsValue =
        key === 'general.architecture' ||
        key === 'general.name' ||
        key === 'general.basename' ||
        key === 'general.size_label' ||
        key === 'general.file_type' ||
        key.endsWith('.context_length') ||
        key.endsWith('.block_count');

      if (wantsValue && valType !== GGUF_TYPE_ARRAY) {
        const val = readScalarValue(reader, valType);
        if (val !== undefined) {
          meta[key] = val;
        }
      } else {
        skipValue(reader, valType);
      }
    } catch {
      truncated = true;
      break;
    }
  }

  const architecture = typeof meta['general.architecture'] === 'string'
    ? meta['general.architecture']
    : undefined;
  const modelName =
    (typeof meta['general.name'] === 'string' && meta['general.name']) ||
    (typeof meta['general.basename'] === 'string' && meta['general.basename']) ||
    undefined;
  const sizeLabel = typeof meta['general.size_label'] === 'string'
    ? meta['general.size_label']
    : undefined;
  const fileTypeNum = typeof meta['general.file_type'] === 'number'
    ? meta['general.file_type']
    : undefined;
  const quantization =
    fileTypeNum !== undefined
      ? mapGgufFileType(fileTypeNum)
      : inferQuantizationFromName(fileName);

  let contextLength: number | undefined;
  let blockCount: number | undefined;
  for (const [key, val] of Object.entries(meta)) {
    if (typeof val === 'number') {
      if (key.endsWith('.context_length') && (!contextLength || (architecture && key.startsWith(architecture)))) {
        contextLength = val;
      }
      if (key.endsWith('.block_count') && (!blockCount || (architecture && key.startsWith(architecture)))) {
        blockCount = val;
      }
    }
  }

  return {
    ...base,
    ok: true,
    version,
    tensorCount,
    metadataCount,
    architecture,
    modelName,
    sizeLabel,
    quantization,
    contextLength,
    blockCount,
    truncated,
  };
}

/**
 * Validates and normalizes a local/LAN GGUF server URL (llama-server or Ollama).
 */
export function normalizeGgufEndpoint(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return 'http://127.0.0.1:8080';
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return 'http://127.0.0.1:8080';
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return 'http://127.0.0.1:8080';
  }
}

export function buildGgufChatUrl(baseUrl: string, apiStyle: GgufApiStyle): string {
  const clean = normalizeGgufEndpoint(baseUrl);
  if (apiStyle === 'ollama') {
    return clean.endsWith('/api/chat') ? clean : `${clean}/api/chat`;
  }
  return clean.endsWith('/v1/chat/completions') ? clean : `${clean}/v1/chat/completions`;
}

export function buildGgufModelsUrl(baseUrl: string, apiStyle: GgufApiStyle): string {
  const clean = normalizeGgufEndpoint(baseUrl)
    .replace(/\/v1\/chat\/completions$/i, '')
    .replace(/\/api\/chat$/i, '');
  return apiStyle === 'ollama' ? `${clean}/api/tags` : `${clean}/v1/models`;
}

/**
 * Builds the ready-to-run llama-server command for Termux/Linux matching setup_noct.sh.
 */
export function buildLlamaServerCommand(options: {
  fileName: string;
  contextSize?: number;
  port?: number;
  host?: string;
  gpuLayers?: number;
}): string {
  const safeFile = (options.fileName || 'modelo.gguf').replace(/["'`$\\;\n\r]/g, '');
  const ctx = Math.max(512, Math.min(32768, Number(options.contextSize) || 4096));
  const port = Math.max(1, Math.min(65535, Number(options.port) || 8080));
  const host = (options.host || '127.0.0.1').replace(/[^a-zA-Z0-9.:-]/g, '') || '127.0.0.1';
  const ngl = Number.isFinite(options.gpuLayers) ? options.gpuLayers : 0;

  return [
    'llama-server',
    `-m "./${safeFile}"`,
    '--jinja',
    `--ctx-size ${ctx}`,
    `--host ${host}`,
    `--port ${port}`,
    `--n-gpu-layers ${ngl}`,
    '--parallel 1',
  ].join(' \\\n  ');
}
