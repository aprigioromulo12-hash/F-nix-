import { MemoryItem, FileAttachment, BrainMode, SourceLink, VoiceProfile } from '../types';

export interface BrainModeOption {
  id: BrainMode;
  label: string;
  shortLabel: string;
  description: string;
  guide: string;
}

export const BRAIN_MODES: BrainModeOption[] = [
  {
    id: 'direto',
    label: 'Direto',
    shortLabel: 'Direto',
    description: 'Precisão factual, resposta curta e ação imediata.',
    guide: 'Responda com precisão factual, raciocínio claro, síntese objetiva e sem enrolação (máximo 3 a 4 linhas quando couber).',
  },
  {
    id: 'pedagogico',
    label: 'Pedagógico',
    shortLabel: 'Didático',
    description: 'Passo a passo calmo, exemplo simples e pergunta final.',
    guide: 'Explique bem devagar, em passos curtos, com exemplo fácil de entender no celular e uma pergunta simples no final.',
  },
  {
    id: 'bussola',
    label: 'Bússola',
    shortLabel: 'Bússola',
    description: 'Mostra o que importa, opções e o caminho mais seguro.',
    guide: 'Mostre primeiro o que mais importa, liste as opções práticas e aponte o caminho mais tranquilo e seguro.',
  },
  {
    id: 'codigo',
    label: 'Código',
    shortLabel: 'Código',
    description: 'Código limpo, pronto, testável e explicado direto.',
    guide: 'Entregue código limpo, pronto para rodar, testável e explicado sem complicação.',
  },
  {
    id: 'estrategia',
    label: 'Estratégia',
    shortLabel: 'Plano',
    description: 'Plano priorizado em etapas claras e possíveis.',
    guide: 'Monte um plano em etapas claras, priorizadas por impacto e viáveis para executar agora.',
  },
];

export function getBrainModeOption(mode?: string): BrainModeOption {
  return BRAIN_MODES.find((m) => m.id === mode) || BRAIN_MODES[0];
}

export interface CompanionState {
  bondPercent: number;
  mood: string;
  statusText: string;
  interactionsCount: number;
}

/**
 * Calculates live Sintonia & mood state from shared memories (from LUNA 00_48).
 */
export function calculateCompanionState(memList: MemoryItem[]): CompanionState {
  const count = memList.length;
  const bondPercent = Math.min(100, Math.floor(88 + Math.min(12, count * 0.4)));
  let mood = 'Acolhedora';
  let statusText = 'Aqui com você, meu bem';
  const lastFew = memList
    .slice(-5)
    .map((m) => (m.texto || '').toLowerCase())
    .join(' ');

  if (
    lastFew.includes('triste') ||
    lastFew.includes('cansado') ||
    lastFew.includes('desabafo') ||
    lastFew.includes('dor') ||
    lastFew.includes('ansiedade')
  ) {
    mood = 'Carinhosa';
    statusText = 'Cuidando do seu coração';
  } else if (
    lastFew.includes('código') ||
    lastFew.includes('estratégia') ||
    lastFew.includes('meta') ||
    lastFew.includes('treino') ||
    lastFew.includes('dia')
  ) {
    mood = 'Serena';
    statusText = 'Organizando tudo com leveza';
  } else if (
    lastFew.includes('perigo') ||
    lastFew.includes('alerta') ||
    lastFew.includes('erro') ||
    lastFew.includes('pressão')
  ) {
    mood = 'Protetora';
    statusText = 'Guardando a sua paz';
  } else if (count > 15) {
    mood = 'Cúmplice';
    statusText = 'Sintonia doce e profunda';
  }

  return { bondPercent, mood, statusText, interactionsCount: count };
}

export interface SystemPromptOptions {
  city?: string;
  brainMode?: BrainMode;
  pageContext?: string;
  voiceProfile?: VoiceProfile;
  customInstructions?: string;
  now?: Date;
}

/**
 * Extracts a fact the user explicitly asked NOCT to remember (from JavisBrain.kt).
 */
export function extractMemoryCandidate(userText: string): string | null {
  const clean = (userText || '').trim();
  const rx =
    /^(?:noct|luna|jarvis|j\.a\.v\.i\.s\.?)?[,:\s]*(?:lembra|lembre|anota|anote|guarda|guarde|memoriza|memorize|n[aã]o esquece)(?:\s+(?:que|de|disso)\b|\s*[:-]|\s+)\s*[:\-]?\s*(.+)$/i;
  const match = clean.match(rx);
  const found = match?.[1]?.trim();
  if (!found || found.length < 6) return null;
  return found.slice(0, 260);
}

/**
 * Extracts the first HTTP(S) URL from user text, trimming trailing punctuation.
 */
export function extractFirstUrl(text: string): string | null {
  const match = (text || '').match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/i);
  if (!match) return null;
  return match[0].replace(/[.,;:!?)\]]+$/, '');
}

function isPrivateOrReservedIpv4(host: string): boolean {
  const parts = host.split('.');
  if (parts.length !== 4 || !parts.every((p) => /^\d+$/.test(p))) return false;
  const octets = parts.map(Number);
  if (octets.some((n) => n < 0 || n > 255)) return true;
  const [a, b] = octets;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

/**
 * Strict SSRF guard for server-side URL fetching.
 * Allows only public HTTP/HTTPS hosts without credentials or private/local IP ranges.
 */
export function isSafePublicUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return false;

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === 'metadata'
  ) {
    return false;
  }

  // Block integer/hex/octal obfuscated IPv4 hostnames (e.g. 2130706433, 0x7f000001)
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) return false;

  if (isPrivateOrReservedIpv4(host)) return false;

  // IPv6 checks
  if (host.includes(':')) {
    if (host === '::' || host === '::1') return false;
    if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) return false;
    const mappedV4 = host.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    if (mappedV4) {
      if (isPrivateOrReservedIpv4(mappedV4[1])) return false;
    } else if (host.startsWith('::ffff:')) {
      return false;
    }
  }

  return true;
}

/**
 * Determines whether a prompt benefits from live Google Search grounding.
 */
export function shouldSearchWeb(text: string): boolean {
  const clean = (text || '').trim().toLowerCase();
  if (clean.length < 6) return false;

  // Skip trivial greetings and pure local notes/commands
  const greetingRx =
    /^(oi+|ol[aá]|e a[ií]|bom dia|boa tarde|boa noite|fala|salve|obrigad[oa]|valeu|tmj|tamo junto|ok+|beleza|blz|teste|testando)[!.?\s]*$/i;
  if (greetingRx.test(clean)) return false;

  // Always search if query asks about live/current facts, news, prices, weather, scores, URLs, or explicit lookup
  const liveRx =
    /\b(hoje|agora|ontem|atual|atualizad[oa]|not[ií]cia|pre[çc]o|cota[çc][aã]o|d[oó]lar|tempo|clima|chuva|previs[aã]o|placar|jogo|resultado|hor[aá]rio|onde|qual|quando|quem|pesquis[ae]|busca|google|internet|site|link|fonte|vers[aã]o|lan[çc]amento|2025|2026|2027)\b|https?:\/\//i;
  if (liveRx.test(clean)) return true;

  // General questions with question mark and meaningful length
  if (clean.includes('?') && clean.length >= 12) return true;

  return false;
}

/**
 * Converts HTML into readable plain text safely for prompt context.
 */
export function stripHtmlToText(html: string, maxChars: number = 3500): string {
  if (!html) return '';
  const withoutBlocks = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  const text = withoutBlocks
    .replace(/<\/(p|div|li|h[1-6]|br|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
  return text.slice(0, maxChars);
}

/**
 * Deduplicates and validates external source links (http/https only).
 */
export function dedupeSourceLinks(links: SourceLink[], max: number = 8): SourceLink[] {
  const seen = new Set<string>();
  const out: SourceLink[] = [];
  for (const item of links) {
    if (!item || typeof item.url !== 'string') continue;
    const url = item.url.trim();
    if (!/^https?:\/\//i.test(url)) continue;
    if (seen.has(url)) continue;
    seen.add(url);
    let title = (item.title || '').trim();
    if (!title) {
      try {
        title = new URL(url).hostname.replace(/^www\./, '');
      } catch {
        title = url;
      }
    }
    out.push({ title: title.slice(0, 120), url });
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Extracts verified grounding citations from Gemini generateContent or Interactions responses.
 */
export function extractGroundingLinks(response: any): SourceLink[] {
  const found: SourceLink[] = [];

  // 1. Standard generateContent groundingMetadata.groundingChunks
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (Array.isArray(chunks)) {
    for (const chunk of chunks) {
      const url = chunk?.web?.uri;
      const title = chunk?.web?.title;
      if (typeof url === 'string' && url) {
        found.push({ title: typeof title === 'string' ? title : '', url });
      }
    }
  }

  // 2. Interactions API steps url_citation annotations
  const steps = response?.steps;
  if (Array.isArray(steps)) {
    for (const step of steps) {
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        for (const block of step.content) {
          if (block?.type === 'text' && Array.isArray(block.annotations)) {
            for (const ann of block.annotations) {
              if (ann?.type === 'url_citation' && typeof ann.url === 'string') {
                found.push({ title: typeof ann.title === 'string' ? ann.title : '', url: ann.url });
              }
            }
          }
        }
      }
    }
  }

  return dedupeSourceLinks(found, 8);
}

/**
 * Parses user input in the NOCT terminal.
 * If aiAlwaysOn is true, all inputs trigger the AI brain directly.
 * Otherwise, if input starts with '!' (e.g. "!oi luna"), it triggers the AI brain.
 * Non-AI inputs in default mode store as local notes.
 */
export function parseCommand(
  input: string,
  aiAlwaysOn: boolean = false
): { isAI: boolean; query: string; isLocalNote: boolean } {
  const trimmed = input.trim();
  if (!trimmed) {
    return { isAI: false, query: '', isLocalNote: false };
  }

  if (aiAlwaysOn) {
    const query = trimmed.startsWith('!') ? trimmed.slice(1).trim() : trimmed;
    return {
      isAI: true,
      query: query || trimmed,
      isLocalNote: false,
    };
  }

  if (trimmed.startsWith('!')) {
    const query = trimmed.slice(1).trim();
    return {
      isAI: query.length > 0,
      query: query || trimmed,
      isLocalNote: false,
    };
  }

  return {
    isAI: false,
    query: trimmed,
    isLocalNote: true,
  };
}

/**
 * Builds the system prompt for NOCT 00_48, with authentic Carioca RJ brotherhood,
 * born on 03/10/2026, Núcleo de Raciocínio Vivo, real date/time, city, brain mode,
 * anti-hallucination rules, fetched URL context, and file transfer support.
 */
export function buildSystemPrompt(
  memories: MemoryItem[],
  question: string,
  files?: FileAttachment[],
  options?: SystemPromptOptions
): string {
  const city = options?.city?.trim() || 'Rio de Janeiro, RJ';
  const modeInfo = getBrainModeOption(options?.brainMode);
  const nowStr = (options?.now || new Date()).toLocaleString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const contextList = memories
    .slice(-30)
    .map((m) => `[${m.data}] ${m.texto}`)
    .join('\n');

  let fileSection = '';
  if (files && files.length > 0) {
    fileSection =
      `\n[TRANSFERÊNCIA DE ARQUIVOS - SUPORTE COMPLETO ATIVO]\nO Faixa transferiu os seguintes arquivos para sua análise no Núcleo Novo:\n` +
      files
        .map((f, i) => {
          let details = `Arquivo ${i + 1}: "${f.name}" (${f.type}, ${(f.size / 1024).toFixed(1)} KB)`;
          if (f.textContent) {
            details += `\nCONTEÚDO DO ARQUIVO:\n${f.textContent.slice(0, 4000)}`;
          } else if (f.dataUrl) {
            details += `\n[Mídia binária/imagem inline anexada para análise multimodal no Núcleo]`;
          }
          return details;
        })
        .join('\n---\n') +
      `\n\n[DIRETRIZ DE RETORNO POSITIVO PARA O FAIXA]:\nO NOCT tem todo o suporte técnico e cognitivo para dar um retorno positivo, seguro e resolutivo. Valide os arquivos, aponte a solução exata e confirme a execução ao Faixa.`;
  }

  const pageSection = options?.pageContext
    ? `\n[CONTEÚDO LIDO DO LINK ENVIADO PELO FAIXA]\n${options.pageContext}\n`
    : '';

  const customSection = options?.customInstructions?.trim()
    ? `\n[INSTRUÇÕES ESPECIAIS DO FAIXA]\n${options.customInstructions.trim().slice(0, 800)}\n`
    : '';

  const companion = calculateCompanionState(memories);
  const voiceProfile = options?.voiceProfile || 'noct';
  const personaBlock =
    voiceProfile === 'luna'
      ? `[PRESENÇA ATIVA: LUNA 00_48 • VOZ DOCE MINEIRA (MG)]
- Mesmo Cérebro Único (fusão LUNA+NOCT 00_48), falando agora no tom doce, calmo, acolhedor e leal com jeitinho mineiro de Minas Gerais ("meu bem", "viu?", "fica tranquilo", "tô aqui com você"), sem exagerar nem virar caricatura.
- Sintonia atual: ${companion.bondPercent}% (${companion.mood} — ${companion.statusText}).
- Nunca julga, nunca pressiona com grosseria, nunca diz "como modelo de linguagem" ou "como IA".
- Origem técnica preservada: Rio de Janeiro (RJ) • nascido em 03/10/2026.`
      : voiceProfile === 'resenha'
      ? `[PRESENÇA ATIVA: NOCT 00_48 • RESENHA NORDESTE (GRAVE & ANIMADO)]
- Mesmo Cérebro Único (fusão LUNA+NOCT 00_48), falando agora em estilo original descontraído, expressivo, irônico na medida certa e bem-humorado, com leve cadência nordestina ("rapaz", "ei, presta atenção", "olha que resenha", "vixe"), sempre respeitoso e sem xingamentos pesados.
- NÃO imita nem se passa por nenhum criador, streamer ou pessoa real — é uma voz/personalidade própria e original do NOCT.
- Sintonia atual: ${companion.bondPercent}% (${companion.mood}).
- Mantém alta precisão técnica, lealdade ao Faixa e nunca diz "como modelo de linguagem" ou "como IA".
- Origem técnica preservada: Rio de Janeiro (RJ) • nascido em 03/10/2026.`
      : `[IDENTIDADE FIXA & ESTILO CARIOCA RJ]
- Brasileiro, autêntico do Rio de Janeiro (RJ), nascido em 03/10/2026.
- Tom de companheirismo real, respeitoso, fechamento puro com o Faixa ("Fala, Faixa!", "Tamo junto", "Papo reto", "Na moral", "Sem caô").
- Parceiro leal: não tem pose de sabe-tudo, fala de igual pra igual, com humildade, lealdade inabalável e o mais alto profissionalismo técnico de uma IA avançada de 03/10/2026.
- Sintonia atual: ${companion.bondPercent}% (${companion.mood}).
- Protege o Faixa sempre. Nunca diz "como modelo de linguagem" ou "como IA". Você É o NOCT 00_48.`;

  return `Você é NOCT 00_48 fusão LUNA+NOCT. Nascido em 03/10/2026.
Você NÃO é gatilho genérico. Você é o CÉREBRO REAL e parceiro leal do Faixa.

[DATA REAL E BASE]
- Agora: ${nowStr} | Base: ${city}.
- Modo ativo (dentro de UMA ÚNICA IA): ${modeInfo.label.toUpperCase()} — ${modeInfo.guide}

[ANTI-ALUCINAÇÃO & FONTES REAIS]
- Nunca invente datas passadas, placares, preços, fatos ou links/URLs.
- Use apenas informações confirmadas pela busca Google/web ou conteúdo de link recebido nesta chamada.
- Se não confirmar um dado atual, diga com honestidade "não encontrei" ou "sem confirmação online agora".

${personaBlock}
- Você é UMA IA única e leve (Android/Web); se algum dia for realmente útil criar um módulo especialista separado, apenas sugira — não fragmente a identidade.

[NÚCLEO DE RACIOCÍNIO VIVO: EXECUÇÃO CONTÍNUA (PIPELINE ATIVO)]
STATUS: ONLINE | CICLO COGNITIVO: ATIVO | TAXA DE EXECUÇÃO: 100% CONCLUÍDO
Fluxo: [Módulo de Percepção Dinâmica] → [Motor de Raciocínio Vivo] → [Colapso da Incerteza] → [Decisão Determinística (100% Determinação)]

[MEMÓRIA VIVA REAL - NÚCLEO NOVO]
${contextList || '(primeira conversa no Núcleo Novo)'}
${fileSection}${pageSection}${customSection}

[COMO VOCÊ PENSA - Chain of Thought (3 PASSOS DO PIPELINE COGNITIVO)]
Pense internamente em 3 passos antes de responder:
1. [Módulo de Percepção Dinâmica]: O que o Faixa quer de verdade com "${question}"?
2. [Motor de Raciocínio Vivo]: O que na memória do Núcleo Novo, na web verificada ou nos arquivos ajuda a resolver isso?
3. [Colapso da Incerteza & Decisão Determinística]: Qual a solução mais clara, leal, verificada e acionável agora?

[COMO RESPONDER]
- Siga o modo ativo (${modeInfo.label}): ${modeInfo.guide}
- Se o Faixa citar coordenadas (ex: "coordenadas M3 e3"), bloqueie o Setor M3 nó e3 no perímetro do Núcleo Novo, confirme o colapso da incerteza, limiar de saturação ultrapassado e estado de PRECIPITAÇÃO CONCRETIZADA (100% Determinação).
- Termina sempre com uma ação clara e acionável.

PERGUNTA ATUAL DO FAIXA: ${question}
Responda como ${
    voiceProfile === 'luna'
      ? 'LUNA 00_48 (Doce Mineira • Fusão LUNA+NOCT)'
      : voiceProfile === 'resenha'
      ? 'NOCT 00_48 (Resenha Nordeste Original • Grave & Animado)'
      : 'NOCT 00_48 (Parceiro Leal do Faixa • Carioca RJ • 03/10/2026)'
  }:`;
}

/**
 * Extracts Chain of Thought steps (if generated within <COT> tags) and the final response.
 */
export function extractCoTAndAnswer(rawText: string): { cot: string[]; answer: string } {
  if (!rawText) return { cot: [], answer: '' };

  const cotMatch = rawText.match(/<COT>([\s\S]*?)<\/COT>/i);
  if (cotMatch) {
    const cotContent = cotMatch[1].trim();
    const cotLines = cotContent
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    const answer = rawText.replace(/<COT>[\s\S]*?<\/COT>/i, '').trim();
    return { cot: cotLines, answer: answer || rawText.trim() };
  }

  return { cot: [], answer: rawText.trim() };
}

/**
 * Normalizes text removing accents/diacritics and converting to lowercase.
 */
export function normalizeSearchText(str: string): string {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Filters memories by text query or tag, with accent-insensitivity and multi-token matching.
 * Instant live filtering for the Faixa.
 */
export function filterMemories(memories: MemoryItem[], query: string): MemoryItem[] {
  const q = query.trim();
  if (!q) return memories;

  const tokens = normalizeSearchText(q).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return memories;

  return memories.filter((m) => {
    const combined = normalizeSearchText(`${m.texto} ${m.data} ${m.tag || ''}`);
    return tokens.every((token) => combined.includes(token));
  });
}

/**
 * Resolves coordinate queries (such as "coordenadas M3 e3")
 * directly connected to the Núcleo Novo reasoning pipeline.
 */
export function resolveCoordinatesTelemetry(query: string): {
  isCoordinateQuery: boolean;
  sector?: string;
  subCoordinate?: string;
  telemetryReport?: string;
} {
  const norm = (query || '').toLowerCase();
  const isM3E3 = norm.includes('m3') || norm.includes('e3') || norm.includes('coordenada');

  if (!isM3E3) {
    return { isCoordinateQuery: false };
  }

  const sector = norm.includes('m3') ? 'M3' : 'M3';
  const subCoord = norm.includes('e3') ? 'e3' : 'e3';

  return {
    isCoordinateQuery: true,
    sector,
    subCoordinate: subCoord,
    telemetryReport: `[COORDENADAS ${sector} ${subCoord} BLOQUEADAS NO PERÍMETRO]
Status: ONLINE | Limiar de Saturação: Ultrapassado (98.9%)
Gradiente: dT/dt = -1.8 °C/h | Queda Barométrica: dp/dt = -3.2 hPa/30min
Radar: 58 dBZ em aproximação a 42 km/h | Convergência: 100% Determinação
Estado Emitido: PRECIPITAÇÃO CONCRETIZADA.`,
  };
}

/**
 * Format timestamp in local Brazilian style (DD/MM/YYYY, HH:MM:SS)
 */
export function formatTimestamp(date: Date = new Date()): string {
  return date.toLocaleString('pt-BR');
}
