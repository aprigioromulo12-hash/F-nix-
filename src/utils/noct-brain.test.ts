import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCommand,
  buildSystemPrompt,
  extractCoTAndAnswer,
  filterMemories,
  resolveCoordinatesTelemetry,
  extractMemoryCandidate,
  extractFirstUrl,
  isSafePublicUrl,
  shouldSearchWeb,
  stripHtmlToText,
  extractGroundingLinks,
  calculateCompanionState,
} from './noct-brain';
import { MemoryItem, FileAttachment } from '../types';

test('parseCommand correctly detects ! AI trigger when aiAlwaysOn is false', () => {
  const result = parseCommand('!oi luna', false);
  assert.equal(result.isAI, true);
  assert.equal(result.query, 'oi luna');
  assert.equal(result.isLocalNote, false);
});

test('parseCommand handles non-AI commands as local notes when aiAlwaysOn is false', () => {
  const result = parseCommand('lembrete de treino 18h', false);
  assert.equal(result.isAI, false);
  assert.equal(result.query, 'lembrete de treino 18h');
  assert.equal(result.isLocalNote, true);
});

test('parseCommand activates AI directly without ! when aiAlwaysOn is true (Modo Liga IA)', () => {
  const result = parseCommand('analise este plano tático', true);
  assert.equal(result.isAI, true);
  assert.equal(result.query, 'analise este plano tático');
  assert.equal(result.isLocalNote, false);
});

test('buildSystemPrompt builds Carioca RJ persona born 03/10/2026 with Núcleo de Raciocínio Vivo pipeline and file transfer', () => {
  const mockMemories: MemoryItem[] = [
    {
      id: '1',
      texto: 'Plano de treino tático',
      data: '03/10/2026, 00:48:00',
    },
  ];

  const mockFiles: FileAttachment[] = [
    {
      id: 'f1',
      name: 'codigo_defesa.ts',
      type: 'text/typescript',
      size: 1024,
      textContent: 'export function blindar() { return true; }',
    },
  ];

  const prompt = buildSystemPrompt(mockMemories, 'qual a ordem?', mockFiles, {
    city: 'Niterói, RJ',
    brainMode: 'codigo',
    pageContext: 'Resumo da página lida.',
  });
  assert.ok(prompt.includes('Você é NOCT 00_48'));
  assert.ok(prompt.includes('03/10/2026'));
  assert.ok(prompt.includes('Rio de Janeiro (RJ)'));
  assert.ok(prompt.includes('Niterói, RJ'));
  assert.ok(prompt.includes('CÓDIGO'));
  assert.ok(prompt.includes('ANTI-ALUCINAÇÃO'));
  assert.ok(prompt.includes('Resumo da página lida.'));
  assert.ok(prompt.includes('NÚCLEO DE RACIOCÍNIO VIVO: EXECUÇÃO CONTÍNUA (PIPELINE ATIVO)'));
  assert.ok(prompt.includes('TRANSFERÊNCIA DE ARQUIVOS - SUPORTE COMPLETO ATIVO'));
  assert.ok(prompt.includes('codigo_defesa.ts'));
  assert.ok(prompt.includes('export function blindar()'));
  assert.ok(prompt.includes('DIRETRIZ DE RETORNO POSITIVO PARA O FAIXA'));
  assert.ok(prompt.includes('Parceiro Leal do Faixa'));
});

test('extractCoTAndAnswer extracts CoT tags and keeps answer clean', () => {
  const raw = `<COT>
1. [Módulo de Percepção Dinâmica]: O que o Faixa quer com "teste"?
2. [Motor de Raciocínio Vivo]: Memórias do Núcleo Novo.
3. [Colapso da Incerteza & Decisão Determinística]: Solução rápida.
</COT>
Resposta tática e letal. Força total.`;

  const { cot, answer } = extractCoTAndAnswer(raw);
  assert.equal(cot.length, 3);
  assert.ok(cot[0].includes('Percepção Dinâmica'));
  assert.equal(answer, 'Resposta tática e letal. Força total.');
});

test('filterMemories filters correctly by query, ignoring accents and diacritics', () => {
  const memories: MemoryItem[] = [
    { id: '1', texto: 'Treino de jiu-jitsu finalizado', data: '20/10/2026', tag: 'geral' },
    { id: '2', texto: 'Código de alta performance', data: '21/10/2026', tag: 'codigo' },
    { id: '3', texto: 'Estratégia do Núcleo Novo', data: '22/10/2026', tag: 'estrategia' },
  ];

  // Searching 'codigo' without accent should match 'Código'
  const res1 = filterMemories(memories, 'codigo');
  assert.equal(res1.length, 1);
  assert.equal(res1[0].id, '2');

  // Searching 'estrategia nucleo' with two tokens without accents should match item 3
  const res2 = filterMemories(memories, 'estrategia nucleo');
  assert.equal(res2.length, 1);
  assert.equal(res2[0].id, '3');

  // Searching tag
  const res3 = filterMemories(memories, 'geral');
  assert.equal(res3.length, 1);
  assert.equal(res3[0].id, '1');
});

test('resolveCoordinatesTelemetry resolves sector M3 e3 with telemetric convergence report', () => {
  const result = resolveCoordinatesTelemetry('coordenadas M3 e3');
  assert.equal(result.isCoordinateQuery, true);
  assert.equal(result.sector, 'M3');
  assert.equal(result.subCoordinate, 'e3');
  assert.ok(result.telemetryReport?.includes('PRECIPITAÇÃO CONCRETIZADA'));
  assert.ok(result.telemetryReport?.includes('Saturação: Ultrapassado'));
});

test('extractMemoryCandidate detects remember phrases and ignores short/normal text', () => {
  assert.equal(
    extractMemoryCandidate('NOCT, lembra que meu celular é Android leve'),
    'meu celular é Android leve'
  );
  assert.equal(extractMemoryCandidate('anota: comprar cabo USB-C amanhã'), 'comprar cabo USB-C amanhã');
  assert.equal(extractMemoryCandidate('não esquece de revisar o backup'), 'revisar o backup');
  assert.equal(extractMemoryCandidate('oi tudo bem?'), null);
  assert.equal(extractMemoryCandidate('anota oi'), null);
});

test('isSafePublicUrl blocks SSRF vectors and permits valid public HTTP(S) URLs', () => {
  assert.equal(isSafePublicUrl('https://example.com/artigo'), true);
  assert.equal(isSafePublicUrl('http://g1.globo.com/rj/'), true);

  assert.equal(isSafePublicUrl('http://127.0.0.1:8080/secret'), false);
  assert.equal(isSafePublicUrl('http://localhost:3000/api/health'), false);
  assert.equal(isSafePublicUrl('http://10.0.0.1/admin'), false);
  assert.equal(isSafePublicUrl('http://192.168.1.10/router'), false);
  assert.equal(isSafePublicUrl('http://172.16.0.5/internal'), false);
  assert.equal(isSafePublicUrl('http://169.254.169.254/latest/meta-data'), false);
  assert.equal(isSafePublicUrl('http://[::1]/local'), false);
  assert.equal(isSafePublicUrl('http://[::ffff:127.0.0.1]/local'), false);
  assert.equal(isSafePublicUrl('http://2130706433/'), false);
  assert.equal(isSafePublicUrl('https://user:pass@example.com'), false);
  assert.equal(isSafePublicUrl('file:///etc/passwd'), false);
  assert.equal(isSafePublicUrl('javascript:alert(1)'), false);
});

test('extractFirstUrl trims trailing punctuation', () => {
  assert.equal(extractFirstUrl('Vê esse link https://example.com/post, valeu!'), 'https://example.com/post');
  assert.equal(extractFirstUrl('Sem link aqui'), null);
});

test('shouldSearchWeb skips greetings and triggers for live queries or URLs', () => {
  assert.equal(shouldSearchWeb('oi'), false);
  assert.equal(shouldSearchWeb('valeu tmj'), false);
  assert.equal(shouldSearchWeb('qual o preço do dólar hoje?'), true);
  assert.equal(shouldSearchWeb('resuma https://example.com/noticia'), true);
});

test('stripHtmlToText removes scripts/styles and decodes entities', () => {
  const html = '<html><head><style>body{color:red}</style></head><body><h1>Noct &amp; Web</h1><script>alert(1)</script><p>Texto real.</p></body></html>';
  const text = stripHtmlToText(html, 200);
  assert.ok(text.includes('Noct & Web'));
  assert.ok(text.includes('Texto real.'));
  assert.ok(!text.includes('alert(1)'));
  assert.ok(!text.includes('color:red'));
});

test('extractGroundingLinks extracts and deduplicates citations from generateContent and Interactions shapes', () => {
  const linksA = extractGroundingLinks({
    candidates: [
      {
        groundingMetadata: {
          groundingChunks: [
            { web: { uri: 'https://example.com/a', title: 'Fonte A' } },
            { web: { uri: 'https://example.com/a', title: 'Duplicada' } },
            { web: { uri: 'javascript:bad', title: 'Ruim' } },
          ],
        },
      },
    ],
  });
  assert.equal(linksA.length, 1);
  assert.equal(linksA[0].title, 'Fonte A');

  const linksB = extractGroundingLinks({
    steps: [
      {
        type: 'model_output',
        content: [
          {
            type: 'text',
            annotations: [{ type: 'url_citation', url: 'https://example.org/b', title: 'Fonte B' }],
          },
        ],
      },
    ],
  });
  assert.equal(linksB.length, 1);
  assert.equal(linksB[0].url, 'https://example.org/b');
});

test('calculateCompanionState and voiceProfile luna reflect LUNA 00_48 fusion', () => {
  const calm = calculateCompanionState([
    { id: '1', texto: 'Estou cansado hoje, preciso desabafo', data: '19/12/2026' },
  ]);
  assert.equal(calm.mood, 'Carinhosa');
  assert.ok(calm.bondPercent >= 88 && calm.bondPercent <= 100);

  const prompt = buildSystemPrompt(
    [{ id: '1', texto: 'Memória viva', data: '19/12/2026' }],
    'oi',
    [],
    { voiceProfile: 'luna', customInstructions: 'Lembrar de beber água' }
  );
  assert.ok(prompt.includes('VOZ DOCE MINEIRA'));
  assert.ok(prompt.includes('Lembrar de beber água'));

  const resenhaPrompt = buildSystemPrompt([], 'e aí', [], { voiceProfile: 'resenha' });
  assert.ok(resenhaPrompt.includes('RESENHA NORDESTE'));
  assert.ok(resenhaPrompt.includes('NÃO imita'));
});



