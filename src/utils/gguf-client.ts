import { GgufConfig } from '../types';
import {
  GgufParseResult,
  parseGgufHeader,
  buildGgufChatUrl,
  buildGgufModelsUrl,
} from './gguf-parser';

// Inspect up to the first 4 MB of a GGUF file so multi-GB models load instantaneously on Android
const GGUF_HEADER_SLICE_BYTES = 4 * 1024 * 1024;

export async function inspectGgufFile(file: File): Promise<GgufParseResult> {
  const slice = file.slice(0, Math.min(file.size, GGUF_HEADER_SLICE_BYTES));
  const buffer = await slice.arrayBuffer();
  return parseGgufHeader(buffer, file.name, file.size);
}

export interface GgufProbeResult {
  ok: boolean;
  models: string[];
  latencyMs: number;
  endpoint: string;
  error?: string;
}

export async function probeGgufServer(
  config: Pick<GgufConfig, 'serverUrl' | 'apiStyle'>,
  timeoutMs = 5000
): Promise<GgufProbeResult> {
  const endpoint = buildGgufModelsUrl(config.serverUrl, config.apiStyle);
  const start = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch(endpoint, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    const latencyMs = Math.round(performance.now() - start);
    if (!resp.ok) {
      return {
        ok: false,
        models: [],
        latencyMs,
        endpoint,
        error: `Servidor respondeu HTTP ${resp.status}.`,
      };
    }

    const data = await resp.json();
    let models: string[] = [];
    if (config.apiStyle === 'ollama' && Array.isArray(data?.models)) {
      models = data.models
        .map((m: any) => (typeof m?.name === 'string' ? m.name : ''))
        .filter(Boolean);
    } else if (Array.isArray(data?.data)) {
      models = data.data
        .map((m: any) => (typeof m?.id === 'string' ? m.id : ''))
        .filter(Boolean);
    }

    return { ok: true, models, latencyMs, endpoint };
  } catch (err: unknown) {
    const latencyMs = Math.round(performance.now() - start);
    const isAbort = (err as Error)?.name === 'AbortError';
    return {
      ok: false,
      models: [],
      latencyMs,
      endpoint,
      error: isAbort
        ? `Tempo esgotado (${timeoutMs}ms). Verifique se o llama-server/Ollama está ligado.`
        : 'Não foi possível conectar ao servidor local (confira URL, rede ou CORS).',
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface GgufChatResult {
  text: string;
  model: string;
  latencyMs: number;
}

export async function callGgufChat(
  config: GgufConfig,
  systemPrompt: string,
  userPrompt: string,
  timeoutMs = 60000
): Promise<GgufChatResult> {
  const endpoint = buildGgufChatUrl(config.serverUrl, config.apiStyle);
  const start = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const model = config.modelName.trim() || (config.apiStyle === 'ollama' ? 'gemma3:1b' : 'local-gguf');
  const temperature = Math.max(0, Math.min(1.5, Number(config.temperature) || 0.4));

  try {
    const body =
      config.apiStyle === 'ollama'
        ? {
            model,
            stream: false,
            options: {
              temperature,
              num_ctx: Math.max(512, Number(config.contextSize) || 4096),
            },
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
          }
        : {
            model,
            temperature,
            stream: false,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
          };

    const resp = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const latencyMs = Math.round(performance.now() - start);
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new Error(`GGUF HTTP ${resp.status}: ${errText.slice(0, 140) || 'erro no servidor local'}`);
    }

    const data = await resp.json();
    const text: string =
      config.apiStyle === 'ollama'
        ? data?.message?.content || data?.response || ''
        : data?.choices?.[0]?.message?.content || '';

    if (!text.trim()) {
      throw new Error('Servidor GGUF respondeu vazio.');
    }

    return {
      text: text.trim(),
      model: `${data?.model || model} (GGUF LOCAL)`,
      latencyMs,
    };
  } catch (err: unknown) {
    if ((err as Error)?.name === 'AbortError') {
      throw new Error(`Timeout no GGUF local (${Math.round(timeoutMs / 1000)}s).`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
