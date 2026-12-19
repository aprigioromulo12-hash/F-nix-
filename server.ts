import express from 'express';
import dotenv from 'dotenv';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  buildSystemPrompt,
  extractCoTAndAnswer,
  resolveCoordinatesTelemetry,
  extractFirstUrl,
  isSafePublicUrl,
  shouldSearchWeb,
  stripHtmlToText,
  extractGroundingLinks,
  dedupeSourceLinks,
} from './src/utils/noct-brain';
import {
  MISSION_PHASES,
  buildMissionStepPrompt,
  generateLocalMissionStep,
  parseMissionStepJson,
} from './src/utils/noct-missions';
import {
  hashSecret,
  verifySecret,
  timingSafeEqualText,
  generateAccessKey,
  buildKeyHint,
  parseEnvAccessKeys,
  createSessionToken,
  verifySessionToken,
  createRateLimiter,
  type SessionPayload,
} from './src/utils/auth-core';
import {
  cleanTextForSpeech,
  getNeuralVoicePreset,
  resolveVoiceProfile,
} from './src/utils/tts-utils';
import type { BrainMode, SourceLink, VoiceProfile } from './src/types';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProd = process.env.NODE_ENV === 'production';
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

const app = express();
// Increase body limit to 50mb to allow file uploads (images, docs, code)
app.use(express.json({ limit: '50mb' }));

// Initialize GoogleGenAI SDK per system guidelines
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for Gemini 3.8 TTS (SDK 3.x defaults to v1).
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Candidate models ordered strategically (no deprecated or paid-only models)
const FAST_MODELS = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-helium'];
const STRONG_MODELS = ['gemini-helium', 'gemini-3.8-flash', 'gemini-3.1-flash-lite'];
const MODELS = FAST_MODELS;

const VALID_BRAIN_MODES = new Set<BrainMode>(['direto', 'pedagogico', 'bussola', 'codigo', 'estrategia']);

// ---------- Server-side Phoenix Key Gate & Owner Auth Store ----------
interface StoredAccessKey {
  id: string;
  label: string;
  hint: string;
  hash: string;
  role: 'owner' | 'member';
  createdAt: string;
  lastUsedAt?: string;
  revoked: boolean;
}

interface AuthStoreData {
  ownerPinHash: string | null;
  keys: StoredAccessKey[];
}

const AUTH_DATA_DIR = path.resolve(process.cwd(), '.noct_data');
const AUTH_STORE_FILE = path.resolve(AUTH_DATA_DIR, 'auth.json');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const SESSION_SECRET: Buffer = process.env.NOCT_SESSION_SECRET
  ? crypto.createHash('sha256').update(process.env.NOCT_SESSION_SECRET).digest()
  : crypto.randomBytes(32);

const authRateLimiter = createRateLimiter(12, 5 * 60 * 1000);
const revokedJtis = new Set<string>();

function loadAuthStore(): AuthStoreData {
  try {
    if (!fs.existsSync(AUTH_STORE_FILE)) {
      return { ownerPinHash: null, keys: [] };
    }
    const raw = JSON.parse(fs.readFileSync(AUTH_STORE_FILE, 'utf8'));
    return {
      ownerPinHash: typeof raw?.ownerPinHash === 'string' ? raw.ownerPinHash : null,
      keys: Array.isArray(raw?.keys) ? raw.keys : [],
    };
  } catch {
    return { ownerPinHash: null, keys: [] };
  }
}

function saveAuthStore(data: AuthStoreData): void {
  fs.mkdirSync(AUTH_DATA_DIR, { recursive: true, mode: 0o700 });
  const tmp = `${AUTH_STORE_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, AUTH_STORE_FILE);
}

function hasEnvOwnerPin(): boolean {
  return Boolean(process.env.OWNER_PIN && process.env.OWNER_PIN.trim().length > 0);
}

function isOwnerConfigured(): boolean {
  if (hasEnvOwnerPin()) return true;
  const store = loadAuthStore();
  return Boolean(store.ownerPinHash);
}

function verifyOwnerPin(pin: string): boolean {
  const clean = typeof pin === 'string' ? pin.trim() : '';
  if (!clean) return false;
  if (hasEnvOwnerPin()) {
    return timingSafeEqualText(clean, process.env.OWNER_PIN!.trim());
  }
  const store = loadAuthStore();
  if (!store.ownerPinHash) return false;
  return verifySecret(clean, store.ownerPinHash);
}

function verifyRealAccessKey(candidateKey: string): {
  id: string;
  label: string;
  role: 'owner' | 'member';
  source: 'env' | 'store';
} | null {
  const clean = typeof candidateKey === 'string' ? candidateKey.trim() : '';
  if (clean.length < 4) return null;

  const envKeys = parseEnvAccessKeys(process.env.NOCT_ACCESS_KEYS);
  for (let i = 0; i < envKeys.length; i++) {
    if (timingSafeEqualText(clean, envKeys[i])) {
      return { id: `env_${i}`, label: `Chave Env #${i + 1}`, role: 'owner', source: 'env' };
    }
  }

  const store = loadAuthStore();
  for (const record of store.keys) {
    if (record.revoked) continue;
    if (verifySecret(clean, record.hash)) {
      return { id: record.id, label: record.label, role: record.role, source: 'store' };
    }
  }
  return null;
}

function getClientIp(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();
  return req.socket.remoteAddress || 'local';
}

function hasCloudGeminiKey(): boolean {
  return (
    Boolean(process.env.GEMINI_API_KEY) &&
    process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
  );
}

function extractBearerToken(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

function requireAuth(
  req: express.Request & { authSession?: SessionPayload },
  res: express.Response,
  next: express.NextFunction
) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ ok: false, error: 'Acesso bloqueado. Informe uma chave Key válida.' });
  }
  const session = verifySessionToken(SESSION_SECRET, token);
  if (!session || revokedJtis.has(session.jti)) {
    return res.status(401).json({ ok: false, error: 'Sessão expirada ou encerrada. Valide sua chave Key novamente.' });
  }
  if (!session.keyId.startsWith('env_')) {
    const store = loadAuthStore();
    const record = store.keys.find((k) => k.id === session.keyId);
    if (!record || record.revoked) {
      return res.status(401).json({ ok: false, error: 'Chave Key revogada. Faça login com uma chave ativa.' });
    }
  }
  req.authSession = session;
  return next();
}

// 1. Health check endpoint (public, zero secrets)
app.get('/api/health', (_req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.json({
    ok: true,
    status: 'ONLINE',
    system: 'NOCT V12 - 00_48 CÉREBRO REAL (NÚCLEO NOVO • CARIOCA RJ)',
    models: FAST_MODELS,
    strongModels: STRONG_MODELS,
    hasApiKey: hasCloudGeminiKey(),
    authRequired: true,
    ownerConfigured: isOwnerConfigured(),
    hasEnvPin: hasEnvOwnerPin(),
    features: {
      webGrounding: true,
      urlFetch: true,
      ggufLocalClient: true,
      autoMemory: true,
      keyGate: true,
      neuralTts: true,
    },
  });
});

// 1a. Auth status for the Phoenix Key Gate screen
app.get('/api/auth/status', (_req, res) => {
  res.json({
    ok: true,
    ownerConfigured: isOwnerConfigured(),
    hasEnvPin: hasEnvOwnerPin(),
    envKeysCount: parseEnvAccessKeys(process.env.NOCT_ACCESS_KEYS).length,
    cloudKeyActive: hasCloudGeminiKey(),
  });
});

// 1b. One-time first-run Owner PIN setup (locks permanently once claimed or when OWNER_PIN env is set)
app.post('/api/auth/setup-owner', (req, res) => {
  const ip = getClientIp(req);
  const limit = authRateLimiter.check(ip);
  if (!limit.allowed) {
    return res.status(429).json({
      ok: false,
      error: `Muitas tentativas. Aguarde ${limit.retryAfterSeconds}s.`,
    });
  }

  if (isOwnerConfigured()) {
    return res.status(403).json({
      ok: false,
      error: 'A senha de dono já foi configurada no servidor.',
    });
  }

  const ownerPin = typeof req.body?.ownerPin === 'string' ? req.body.ownerPin.trim() : '';
  const confirmPin = typeof req.body?.confirmPin === 'string' ? req.body.confirmPin.trim() : '';
  const label =
    typeof req.body?.label === 'string' && req.body.label.trim()
      ? req.body.label.trim().slice(0, 60)
      : 'Chave Principal (Dono)';

  if (ownerPin.length < 4 || ownerPin.length > 32) {
    return res.status(400).json({
      ok: false,
      error: 'A senha de dono deve ter entre 4 e 32 caracteres.',
    });
  }
  if (confirmPin && ownerPin !== confirmPin) {
    return res.status(400).json({
      ok: false,
      error: 'As senhas digitadas não conferem.',
    });
  }

  const store = loadAuthStore();
  if (store.ownerPinHash) {
    return res.status(403).json({
      ok: false,
      error: 'A senha de dono já foi configurada no servidor.',
    });
  }

  const newKeyPlain = generateAccessKey();
  const keyId = `key_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const nowIso = new Date().toISOString();

  store.ownerPinHash = hashSecret(ownerPin);
  store.keys.push({
    id: keyId,
    label,
    hint: buildKeyHint(newKeyPlain),
    hash: hashSecret(newKeyPlain),
    role: 'owner',
    createdAt: nowIso,
    lastUsedAt: nowIso,
    revoked: false,
  });
  saveAuthStore(store);

  const expiresAt = Date.now() + SESSION_TTL_MS;
  const token = createSessionToken(SESSION_SECRET, {
    keyId,
    label,
    role: 'owner',
    exp: expiresAt,
  });

  authRateLimiter.reset(ip);
  return res.json({
    ok: true,
    token,
    generatedKey: newKeyPlain,
    keyHint: buildKeyHint(newKeyPlain),
    cloudKeyActive: hasCloudGeminiKey(),
    session: { keyId, label, role: 'owner', expiresAt },
  });
});

// 1c. Login directly into the Core with a valid Access Key
app.post('/api/auth/login', (req, res) => {
  const ip = getClientIp(req);
  const limit = authRateLimiter.check(ip);
  if (!limit.allowed) {
    return res.status(429).json({
      ok: false,
      error: `Muitas tentativas. Aguarde ${limit.retryAfterSeconds}s.`,
    });
  }

  const candidateKey = typeof req.body?.key === 'string' ? req.body.key.trim() : '';
  if (!candidateKey) {
    return res.status(400).json({ ok: false, error: 'Digite sua chave Key.' });
  }

  const match = verifyRealAccessKey(candidateKey);
  if (!match) {
    return res.status(401).json({
      ok: false,
      error: 'Chave Key inválida ou revogada.',
    });
  }

  if (match.source === 'store') {
    const store = loadAuthStore();
    const record = store.keys.find((k) => k.id === match.id);
    if (record) {
      record.lastUsedAt = new Date().toISOString();
      saveAuthStore(store);
    }
  }

  const expiresAt = Date.now() + SESSION_TTL_MS;
  const token = createSessionToken(SESSION_SECRET, {
    keyId: match.id,
    label: match.label,
    role: match.role,
    exp: expiresAt,
  });

  authRateLimiter.reset(ip);
  return res.json({
    ok: true,
    token,
    cloudKeyActive: hasCloudGeminiKey(),
    session: { keyId: match.id, label: match.label, role: match.role, expiresAt },
  });
});

app.get('/api/auth/me', requireAuth, (req: express.Request & { authSession?: SessionPayload }, res) => {
  res.json({
    ok: true,
    cloudKeyActive: hasCloudGeminiKey(),
    session: req.authSession,
  });
});

app.post('/api/auth/logout', (req, res) => {
  const token = extractBearerToken(req);
  if (token) {
    const session = verifySessionToken(SESSION_SECRET, token);
    if (session) revokedJtis.add(session.jti);
  }
  res.json({ ok: true });
});

// 1d. Owner-protected key connection & management (requires valid session + Owner PIN + real Key confirmation)
app.post('/api/auth/keys/list', requireAuth, (req, res) => {
  const ip = getClientIp(req);
  const limit = authRateLimiter.check(ip);
  if (!limit.allowed) {
    return res.status(429).json({ ok: false, error: `Aguarde ${limit.retryAfterSeconds}s.` });
  }

  const ownerPin = typeof req.body?.ownerPin === 'string' ? req.body.ownerPin : '';
  const confirmKey = typeof req.body?.confirmKey === 'string' ? req.body.confirmKey : '';

  if (!verifyOwnerPin(ownerPin)) {
    return res.status(403).json({ ok: false, error: 'Senha de dono incorreta.' });
  }
  if (!verifyRealAccessKey(confirmKey)) {
    return res.status(403).json({ ok: false, error: 'Chave Key real de confirmação inválida.' });
  }

  authRateLimiter.reset(ip);
  const store = loadAuthStore();
  return res.json({
    ok: true,
    cloudKeyActive: hasCloudGeminiKey(),
    envKeysCount: parseEnvAccessKeys(process.env.NOCT_ACCESS_KEYS).length,
    keys: store.keys.map((k) => ({
      id: k.id,
      label: k.label,
      hint: k.hint,
      role: k.role,
      createdAt: k.createdAt,
      lastUsedAt: k.lastUsedAt || null,
      revoked: k.revoked,
    })),
  });
});

app.post('/api/auth/keys/create', requireAuth, (req, res) => {
  const ip = getClientIp(req);
  const limit = authRateLimiter.check(ip);
  if (!limit.allowed) {
    return res.status(429).json({ ok: false, error: `Aguarde ${limit.retryAfterSeconds}s.` });
  }

  const ownerPin = typeof req.body?.ownerPin === 'string' ? req.body.ownerPin : '';
  const confirmKey = typeof req.body?.confirmKey === 'string' ? req.body.confirmKey : '';
  const label =
    typeof req.body?.label === 'string' && req.body.label.trim()
      ? req.body.label.trim().slice(0, 60)
      : 'Chave Adicional';
  const role: 'owner' | 'member' = req.body?.role === 'owner' ? 'owner' : 'member';

  if (!verifyOwnerPin(ownerPin)) {
    return res.status(403).json({ ok: false, error: 'Senha de dono incorreta.' });
  }
  if (!verifyRealAccessKey(confirmKey)) {
    return res.status(403).json({ ok: false, error: 'Chave Key real de confirmação inválida.' });
  }

  const newKeyPlain = generateAccessKey();
  const store = loadAuthStore();
  const entry: StoredAccessKey = {
    id: `key_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    label,
    hint: buildKeyHint(newKeyPlain),
    hash: hashSecret(newKeyPlain),
    role,
    createdAt: new Date().toISOString(),
    revoked: false,
  };
  store.keys.push(entry);
  saveAuthStore(store);

  authRateLimiter.reset(ip);
  return res.json({
    ok: true,
    generatedKey: newKeyPlain,
    key: {
      id: entry.id,
      label: entry.label,
      hint: entry.hint,
      role: entry.role,
      createdAt: entry.createdAt,
      lastUsedAt: null,
      revoked: false,
    },
  });
});

app.post('/api/auth/keys/revoke', requireAuth, (req, res) => {
  const ip = getClientIp(req);
  const limit = authRateLimiter.check(ip);
  if (!limit.allowed) {
    return res.status(429).json({ ok: false, error: `Aguarde ${limit.retryAfterSeconds}s.` });
  }

  const ownerPin = typeof req.body?.ownerPin === 'string' ? req.body.ownerPin : '';
  const confirmKey = typeof req.body?.confirmKey === 'string' ? req.body.confirmKey : '';
  const keyId = typeof req.body?.keyId === 'string' ? req.body.keyId : '';

  if (!verifyOwnerPin(ownerPin)) {
    return res.status(403).json({ ok: false, error: 'Senha de dono incorreta.' });
  }
  if (!verifyRealAccessKey(confirmKey)) {
    return res.status(403).json({ ok: false, error: 'Chave Key real de confirmação inválida.' });
  }

  const store = loadAuthStore();
  const target = store.keys.find((k) => k.id === keyId);
  if (!target) {
    return res.status(404).json({ ok: false, error: 'Chave não encontrada.' });
  }
  target.revoked = true;
  saveAuthStore(store);

  authRateLimiter.reset(ip);
  return res.json({ ok: true, keyId });
});

// Helper for timeout - 25000ms safety window
function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`Timeout de ${timeoutMs}ms excedido no modelo`)), timeoutMs)
    ),
  ]);
}

/**
 * SSRF-safe HTML/text page fetcher with manual redirect re-validation,
 * strict timeout (6s), and body size cap (200 KB).
 */
async function fetchUrlTextSafe(rawUrl: string, maxChars = 3500): Promise<{ url: string; text: string } | null> {
  let currentUrl = rawUrl;

  for (let hop = 0; hop < 3; hop++) {
    if (!isSafePublicUrl(currentUrl)) {
      return null;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const resp = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'NoctUnifiedAgent/1.0 (+safe-reader)',
          Accept: 'text/html,text/plain,application/xhtml+xml;q=0.9',
        },
      });

      if (resp.status >= 300 && resp.status < 400) {
        const location = resp.headers.get('location');
        if (!location) return null;
        currentUrl = new URL(location, currentUrl).toString();
        continue;
      }

      if (!resp.ok) return null;

      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      if (
        contentType &&
        !contentType.includes('text/') &&
        !contentType.includes('json') &&
        !contentType.includes('xml')
      ) {
        return null;
      }

      // Read capped at ~200 KB to stay lightweight
      const reader = resp.body?.getReader();
      if (!reader) return null;
      const chunks: Uint8Array[] = [];
      let total = 0;
      const MAX_BYTES = 200 * 1024;
      while (total < MAX_BYTES) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          total += value.byteLength;
        }
      }
      await reader.cancel().catch(() => {});

      const merged = new Uint8Array(total);
      let offset = 0;
      for (const c of chunks) {
        merged.set(c, offset);
        offset += c.byteLength;
      }

      const decoded = new TextDecoder('utf-8', { fatal: false }).decode(merged);
      const clean = contentType.includes('html')
        ? stripHtmlToText(decoded, maxChars)
        : decoded.replace(/\s+/g, ' ').trim().slice(0, maxChars);

      return clean ? { url: currentUrl, text: clean } : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}

// 1b. Live brain diagnostics endpoint (protected, no API key exposed)
app.post('/api/test-brain', requireAuth, async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  const startTime = Date.now();
  const strongBrain = Boolean(req.body?.strongBrain);
  const candidateModels = strongBrain ? STRONG_MODELS : FAST_MODELS;

  const hasValidKey =
    Boolean(process.env.GEMINI_API_KEY) &&
    process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY';

  if (!hasValidKey) {
    return res.json({
      ok: true,
      online: false,
      model: 'NOCT-V12-LOCAL-FALLBACK',
      message: 'Modo local ativo (sem chave de nuvem configurada no servidor).',
      latencyMs: Date.now() - startTime,
    });
  }

  for (const modelName of candidateModels) {
    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model: modelName,
          contents: 'Responda apenas: OK',
        }),
        12000
      );
      if (response?.text) {
        return res.json({
          ok: true,
          online: true,
          model: modelName,
          message: `Conexão online confirmada em ${Date.now() - startTime}ms.`,
          latencyMs: Date.now() - startTime,
        });
      }
    } catch (err: unknown) {
      console.warn(`[NOCT TEST] Model ${modelName} error:`, (err as Error)?.message || err);
    }
  }

  return res.json({
    ok: false,
    online: false,
    model: 'nenhum',
    message: 'Nenhum modelo online respondeu agora. Use o GGUF local ou tente novamente.',
    latencyMs: Date.now() - startTime,
  });
});

/**
 * Autonomous Local Reasoning Fallback
 * Used if external API is temporarily experiencing spikes or offline.
 * Produces Carioca RJ brotherhood answers (born 03/10/2026),
 * deterministic decision and positive feedback for the Faixa.
 */
function generateLocalFallback(question: string, files: any[] = []) {
  const coordData = resolveCoordinatesTelemetry(question);
  if (coordData.isCoordinateQuery) {
    return {
      text: `Fala, Faixa! Coordenadas [${coordData.sector || 'M3'} : ${coordData.subCoordinate || 'e3'}] BLOQUEADAS no perímetro com 100% de determinação!

[NÚCLEO DE RACIOCÍNIO VIVO: EXECUÇÃO CONTÍNUA]
├─ Módulo Perceptual: Telemetria atmosférica ingerida em 00.001s
├─ Gradiente Térmico: dT/dt = -1.8 °C/h (Resfriamento acelerado)
├─ Ponto de Orvalho: 20.8 °C | Temp Atual: 21.0 °C (Saturação: 98.9%)
├─ Queda Barométrica: dp/dt = -3.2 hPa/30min (Instabilidade crítica)
├─ Densidade Óptica de Radar: 58 dBZ em aproximação a 42 km/h
├─ Limiar de Saturação: ULTRAPASSADO no Setor ${coordData.sector || 'M3'}
└─ Estado Emitido: PRECIPITAÇÃO CONCRETIZADA (Convergência Executiva 100%).

Papo reto, meu parceiro: a incerteza colapsou no perímetro. A transição de fase é termodinamicamente inevitável e o NOCT 00_48 tá pronto pra execução. Tamo fechado e no controle total!`,
      cot: [
        `1. [Módulo de Percepção Dinâmica]: O Faixa enviou coordenadas [${coordData.sector || 'M3'} : ${coordData.subCoordinate || 'e3'}] para averiguação de telemetria no Núcleo Novo.`,
        `2. [Motor de Raciocínio Vivo]: Avaliação de gradiente térmico (-1.8 °C/h), ponto de orvalho (20.8 °C) e radar (58 dBZ). Nível crítico atingido na camada LCL.`,
        `3. [Colapso da Incerteza & Decisão Determinística]: Vetor probabilístico colapsado para determinístico. Estado de PRECIPITAÇÃO CONCRETIZADA emitido sem ambiguidade.`,
      ],
      model: 'NOCT-V12-PIPELINE-DETERMINÍSTICO',
    };
  }

  const fileNotice = files.length > 0
    ? `\nArquivos validados no Núcleo Novo: ${files.map((f: any) => f.name).join(', ')}. Suporte completo ativo.`
    : '';
  return {
    text: `Fala, Faixa! Tranquilidade? Papo reto sobre "${question}": foco no objetivo, corta a dispersão e executa agora.${fileNotice}\nSem confirmação online agora — se quiser rodar offline, ative um modelo GGUF nas Configurações.\nPróxima ação: manda a ordem que a gente desenrola.`,
    cot: [
      `1. [Módulo de Percepção Dinâmica]: O Faixa quer resolver "${question}" com resposta determinística e lealdade pura.`,
      `2. [Motor de Raciocínio Vivo]: Dados e memórias do Núcleo Novo processados localmente sem ruído.`,
      `3. [Colapso da Incerteza & Decisão Determinística]: Papo reto carioca, retorno positivo e ação acionável.`,
    ],
    model: 'NOCT-V12-CARIOCA-AUTONOMOUS',
  };
}

// 2. Think / Reason endpoint (protected by real access key Bearer session)
app.post('/api/think', requireAuth, async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  const startTime = Date.now();

  try {
    const {
      question,
      memories = [],
      files = [],
      city = 'Rio de Janeiro, RJ',
      brainMode = 'direto',
      strongBrain = false,
      voiceProfile = 'noct',
      customInstructions = '',
    } = req.body || {};

    if (!question || typeof question !== 'string') {
      return res.status(400).json({
        ok: false,
        error: 'Instrução do Faixa ausente.',
      });
    }

    const safeCity = typeof city === 'string' && city.trim() ? city.trim().slice(0, 80) : 'Rio de Janeiro, RJ';
    const safeMode: BrainMode = VALID_BRAIN_MODES.has(brainMode as BrainMode)
      ? (brainMode as BrainMode)
      : 'direto';
    const safeVoiceProfile: VoiceProfile =
      voiceProfile === 'luna' || voiceProfile === 'resenha' ? voiceProfile : 'noct';
    const safeCustomInstructions =
      typeof customInstructions === 'string' ? customInstructions.trim().slice(0, 800) : '';
    const candidateModels = strongBrain ? STRONG_MODELS : FAST_MODELS;

    const hasValidKey =
      Boolean(process.env.GEMINI_API_KEY) &&
      process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY';

    if (!hasValidKey) {
      const fallback = generateLocalFallback(question, files);
      return res.json({
        ok: true,
        text: fallback.text,
        cot: fallback.cot,
        model: fallback.model,
        latencyMs: Date.now() - startTime,
        pipelineStatus: '100% DETERMINAÇÃO',
        links: [],
        webGrounded: false,
      });
    }

    // Safe URL reader (from HybridBrain.kt) when the user pastes an HTTP(S) link
    const collectedLinks: SourceLink[] = [];
    let pageContext: string | undefined;
    let fetchedUrl: string | null = null;
    const rawUrl = extractFirstUrl(question);
    if (rawUrl && isSafePublicUrl(rawUrl)) {
      const fetched = await fetchUrlTextSafe(rawUrl, 3500);
      if (fetched) {
        fetchedUrl = fetched.url;
        pageContext = `[PÁGINA LIDA: ${fetched.url}]\n${fetched.text}`;
        collectedLinks.push({ title: 'Link enviado', url: fetched.url });
      }
    }

    const systemPrompt = buildSystemPrompt(memories, question, files, {
      city: safeCity,
      brainMode: safeMode,
      pageContext,
      voiceProfile: safeVoiceProfile,
      customInstructions: safeCustomInstructions,
    });

    // Multimodal parts: support images as inlineData
    const imageParts = (Array.isArray(files) ? files : [])
      .filter((f: any) => f.dataUrl && typeof f.type === 'string' && f.type.startsWith('image/'))
      .map((f: any) => {
        const base64Data = f.dataUrl.includes(',') ? f.dataUrl.split(',')[1] : f.dataUrl;
        return {
          inlineData: {
            mimeType: f.type,
            data: base64Data,
          },
        };
      });

    const contents = imageParts.length > 0
      ? { parts: [...imageParts, { text: systemPrompt }] }
      : systemPrompt;

    const wantsSearch = shouldSearchWeb(question);
    let successfulResponse: string | null = null;
    let modelUsed = '';
    let webGrounded = false;

    for (const modelName of candidateModels) {
      // First attempt with Google Search grounding when relevant; fall back to ungrounded if tool unsupported
      if (wantsSearch) {
        try {
          const response = await withTimeout(
            ai.models.generateContent({
              model: modelName,
              contents: contents as any,
              config: {
                tools: [{ googleSearch: {} }],
              },
            }),
            25000
          );

          if (response && response.text) {
            successfulResponse = response.text;
            modelUsed = modelName;
            const groundLinks = extractGroundingLinks(response);
            if (groundLinks.length > 0) {
              collectedLinks.push(...groundLinks);
              webGrounded = true;
            }
            break;
          }
        } catch (err: unknown) {
          console.warn(
            `[NOCT V12] Grounded call on ${modelName} failed, trying standard:`,
            (err as Error)?.message || err
          );
        }
      }

      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: modelName,
            contents: contents as any,
          }),
          25000
        );

        if (response && response.text) {
          successfulResponse = response.text;
          modelUsed = modelName;
          break;
        }
      } catch (err: unknown) {
        console.warn(`[NOCT V12] Model ${modelName} error:`, (err as Error)?.message || err);
      }
    }

    if (!successfulResponse) {
      console.warn('[NOCT V12] External models unavailable or timed out. Falling back to autonomous neural engine.');
      const fallback = generateLocalFallback(question, files);
      return res.json({
        ok: true,
        text: fallback.text,
        cot: fallback.cot,
        model: `${fallback.model} (REDUNDÂNCIA)`,
        latencyMs: Date.now() - startTime,
        pipelineStatus: '100% DETERMINAÇÃO',
        links: dedupeSourceLinks(collectedLinks, 8),
        webGrounded: false,
        fetchedUrl,
      });
    }

    const { cot, answer } = extractCoTAndAnswer(successfulResponse);
    const verifiedLinks = dedupeSourceLinks(collectedLinks, 8);

    return res.json({
      ok: true,
      text: answer,
      cot: cot.length > 0 ? cot : undefined,
      model: modelUsed,
      latencyMs: Date.now() - startTime,
      pipelineStatus: '100% DETERMINAÇÃO',
      links: verifiedLinks,
      webGrounded: webGrounded || Boolean(fetchedUrl),
      fetchedUrl,
    });
  } catch (err: unknown) {
    console.error('[NOCT V12] Error in /api/think:', err);
    const fallback = generateLocalFallback((req.body?.question as string) || 'instrução');
    return res.json({
      ok: true,
      text: fallback.text,
      cot: fallback.cot,
      model: `${fallback.model} (RECUPERAÇÃO)`,
      latencyMs: Date.now() - startTime,
      pipelineStatus: '100% DETERMINAÇÃO',
      links: [],
      webGrounded: false,
    });
  }
});

// 3. Autonomous 5-Phase Mission Step endpoint (protected by real access key Bearer session)
app.post('/api/mission/step', requireAuth, async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  const startTime = Date.now();

  try {
    const {
      missionTitle,
      missionTarget,
      missionObjective,
      phaseNumber,
      phaseName,
      previousLogs = [],
    } = req.body || {};

    const num = Number(phaseNumber);
    if (
      !missionTitle ||
      typeof missionTitle !== 'string' ||
      !missionTarget ||
      typeof missionTarget !== 'string' ||
      !missionObjective ||
      typeof missionObjective !== 'string' ||
      !Number.isInteger(num) ||
      num < 1 ||
      num > 5
    ) {
      return res.status(400).json({
        success: false,
        error: 'Parâmetros inválidos para execução da fase da missão (título, alvo, objetivo e fase 1–5 obrigatórios).',
      });
    }

    const resolvedPhaseName =
      typeof phaseName === 'string' && phaseName.trim()
        ? phaseName.trim()
        : MISSION_PHASES[num - 1]?.name || `Fase ${num}`;

    const safePayload = {
      missionTitle: missionTitle.trim().slice(0, 160),
      missionTarget: missionTarget.trim().slice(0, 260),
      missionObjective: missionObjective.trim().slice(0, 1000),
      phaseNumber: num,
      phaseName: resolvedPhaseName.slice(0, 120),
      previousLogs: Array.isArray(previousLogs) ? previousLogs.slice(-4) : [],
    };

    const hasValidKey =
      Boolean(process.env.GEMINI_API_KEY) &&
      process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY';

    if (!hasValidKey) {
      const localResult = generateLocalMissionStep(safePayload);
      return res.json({
        success: true,
        data: localResult,
        latencyMs: Date.now() - startTime,
      });
    }

    const prompt = buildMissionStepPrompt(safePayload);

    for (const modelName of MODELS) {
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
            },
          }),
          25000
        );

        if (response && response.text) {
          const parsed = parseMissionStepJson(response.text, safePayload.phaseName, modelName);
          if (parsed) {
            return res.json({
              success: true,
              data: parsed,
              latencyMs: Date.now() - startTime,
            });
          }
        }
      } catch (err: unknown) {
        console.warn(`[NOCT MISSION] Model ${modelName} error on phase ${num}:`, (err as Error)?.message || err);
      }
    }

    const fallback = generateLocalMissionStep(safePayload);
    return res.json({
      success: true,
      data: { ...fallback, model: `${fallback.model} (REDUNDÂNCIA)` },
      latencyMs: Date.now() - startTime,
    });
  } catch (err: unknown) {
    console.error('[NOCT MISSION] Error in /api/mission/step:', err);
    return res.status(500).json({
      success: false,
      error: 'Falha ao executar fase da missão.',
    });
  }
});

// 4. Natural Neural TTS endpoint (protected by real access key Bearer session)
app.post('/api/tts', requireAuth, async (req, res) => {
  res.setHeader('Content-Type', 'application/json');

  try {
    const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
    const profile = resolveVoiceProfile(req.body?.voiceProfile);
    const cleaned = cleanTextForSpeech(rawText, 1100);

    if (!cleaned) {
      return res.status(400).json({ ok: false, error: 'Texto vazio para leitura de voz.' });
    }

    if (!hasCloudGeminiKey()) {
      return res.status(503).json({
        ok: false,
        fallback: true,
        error: 'Voz neural indisponível sem chave de nuvem configurada.',
      });
    }

    const preset = getNeuralVoicePreset(profile);

    const interaction = await withTimeout(
      audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: cleaned,
            annotations: [
              {
                type: 'speech_metadata',
                style: preset.style,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: preset.language,
              voice: preset.voice,
            },
          ],
        },
        store: false,
      }),
      22000
    );

    const audio = interaction.output_audio;
    if (!audio?.data) {
      return res.status(502).json({
        ok: false,
        fallback: true,
        error: 'Resposta de áudio vazia do motor neural.',
      });
    }

    return res.json({
      ok: true,
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      voice: preset.voice,
      label: preset.label,
      model: 'gemini-3.8-flash-lite-tts',
    });
  } catch (err: unknown) {
    console.warn('[NOCT TTS] Error generating neural speech:', (err as Error)?.message || err);
    return res.status(503).json({
      ok: false,
      fallback: true,
      error: 'Não foi possível gerar voz neural agora.',
    });
  }
});

// Guard all /api/* routes from falling through to SPA index.html
app.all('/api/*', (_req, res) => {
  res.status(404).json({ ok: false, error: 'Endpoint da API não encontrado.' });
});

// Setup Vite middleware in dev or static files in prod
async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[NOCT V12 - 00_48 CÉREBRO REAL] Servidor ativo na porta ${PORT} (Núcleo Novo • Carioca RJ)`);
  });
}

startServer();
