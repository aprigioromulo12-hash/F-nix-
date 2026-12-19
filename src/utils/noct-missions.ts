import {
  ActiveMission,
  MissionFinding,
  MissionSeverity,
  MissionStepResult,
} from '../types';

export interface MissionPhaseDefinition {
  num: number;
  name: string;
  desc: string;
}

export interface MissionPreset {
  title: string;
  target: string;
  objective: string;
  tag: string;
}

export const MISSION_PHASES: MissionPhaseDefinition[] = [
  {
    num: 1,
    name: 'Reconhecimento & OSINT',
    desc: 'Mapeamento do perímetro e coleta de sinais de inteligência',
  },
  {
    num: 2,
    name: 'Avaliação de Ameaças',
    desc: 'Identificação de vetores de risco e vulnerabilidades críticas',
  },
  {
    num: 3,
    name: 'Formulação de Vetor Tático',
    desc: 'Definição do plano de ação e contramedidas necessárias',
  },
  {
    num: 4,
    name: 'Execução & Artefatos',
    desc: 'Geração de códigos, scripts e regras de defesa operacional',
  },
  {
    num: 5,
    name: 'Debriefing & Conclusão',
    desc: 'Relatório executivo final desclassificado da missão',
  },
];

export const MISSION_PRESETS: MissionPreset[] = [
  {
    title: 'Operação Cripto-Sentinela',
    target: 'Cluster de Servidores de Autenticação e Chaves Criptográficas',
    objective:
      'Identificar vazamentos de segredos em logs públicos, auditar criptografia e gerar scripts de rotação emergencial.',
    tag: 'SEGURANÇA',
  },
  {
    title: 'Operação Aurora Boreal',
    target: 'Infraestrutura Crítica de Distribuição de Energia e IoT',
    objective:
      'Mapear vetores de negação de serviço e isolar pontos de exposição lógica nos controladores industriais.',
    tag: 'INFRA',
  },
  {
    title: 'Operação Espectro Quântico',
    target: 'Algoritmos de IA de Alta Frequência e Pipelines de Dados',
    objective:
      'Analisar anomalias de entrada, detectar manipulação adversária em modelos preditivos e blindar parâmetros.',
    tag: 'IA & DADOS',
  },
  {
    title: 'Operação Atualização Contínua',
    target: 'Mini-Sistema Android Local + Fluxo Online Unificado',
    objective:
      'Consolidar múltiplas IAs em um único núcleo leve, estável e fácil de atualizar no Android com cache resiliente.',
    tag: 'ANDROID',
  },
];

const VALID_SEVERITIES: MissionSeverity[] = ['CRÍTICA', 'ALTA', 'MÉDIA', 'BAIXA'];

export interface MissionStepRequestPayload {
  missionTitle: string;
  missionTarget: string;
  missionObjective: string;
  phaseNumber: number;
  phaseName: string;
  previousLogs: { phaseNumber: number; result: MissionStepResult }[];
}

export function buildMissionStepPrompt(payload: MissionStepRequestPayload): string {
  const prevSummary =
    payload.previousLogs.length > 0
      ? payload.previousLogs
          .map(
            (l) =>
              `Fase ${l.phaseNumber} (${l.result.phaseTitle}): ${l.result.intelSummary} | Ação: ${l.result.tacticalAction}`
          )
          .join('\n')
      : '(Primeira fase — sem logs anteriores)';

  return `Você é o NOCT 00_48 (nascido em 03/10/2026, Rio de Janeiro, parceiro leal e direto do Faixa).
Você é a ÚNICA IA central unificada deste sistema (sem obrigar o Faixa a gerenciar vários agentes separados).
Quando achar realmente necessário criar um módulo especialista auxiliar no futuro, indique no campo "specialistSuggestion". Caso contrário, mantenha "needed": false e resolva tudo você mesmo.

[MISSÃO AUTÔNOMA - FASE ${payload.phaseNumber} DE 5]
TÍTULO: ${payload.missionTitle}
ALVO: ${payload.missionTarget}
OBJETIVO: ${payload.missionObjective}
FASE ATUAL: ${payload.phaseNumber} - ${payload.phaseName}

[LOGS DAS FASES ANTERIORES]
${prevSummary}

[RESPONDA APENAS COM UM OBJETO JSON VÁLIDO, SEM MARKDOWN E SEM TEXTO FORA DO JSON]:
{
  "phaseTitle": "${payload.phaseName}",
  "status": "CONCLUÍDO",
  "confidenceScore": 92,
  "intelSummary": "Resumo técnico claro em português (2 a 3 frases, direto ao ponto, tom respeitoso e parceiro).",
  "tacticalAction": "Ação concreta executada nesta fase (1 a 2 frases).",
  "findings": [
    {
      "severity": "CRÍTICA | ALTA | MÉDIA | BAIXA",
      "item": "Nome curto do achado",
      "detail": "Explicação objetiva e prática"
    }
  ],
  "operationalArtifact": {
    "artifactType": "SCRIPT | CHECKLIST | POLÍTICA | ARQUITETURA | RELATÓRIO",
    "language": "bash | typescript | json | markdown | text",
    "title": "Título curto do artefato",
    "codeOrData": "Código, checklist ou configuração realmente útil e segura para o Faixa aplicar."
  },
  "specialistSuggestion": {
    "needed": false,
    "suggestedName": "",
    "reason": "",
    "focus": ""
  }
}

Regras:
- Nunca invente ataques maliciosos reais contra terceiros; foque em defesa, auditoria, arquitetura, automação e soluções práticas.
- Inclua 2 a 3 findings úteis e um operationalArtifact prático (especialmente detalhado nas fases 4 e 5).
- Use "specialistSuggestion.needed": true apenas se o objetivo for complexo o bastante para justificar um módulo extra futuro.`;
}

function normalizeSeverity(raw: unknown): MissionSeverity {
  const s = String(raw || '').toUpperCase().trim();
  if (VALID_SEVERITIES.includes(s as MissionSeverity)) {
    return s as MissionSeverity;
  }
  if (s.includes('CRIT')) return 'CRÍTICA';
  if (s.includes('ALT') || s.includes('HIGH')) return 'ALTA';
  if (s.includes('BAIX') || s.includes('LOW')) return 'BAIXA';
  return 'MÉDIA';
}

export function parseMissionStepJson(
  rawText: string,
  fallbackPhaseName: string,
  modelName?: string
): MissionStepResult | null {
  if (!rawText) return null;

  const cleaned = rawText
    .replace(/^\s*```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/, '')
    .trim();

  const jsonStart = cleaned.indexOf('{');
  const jsonEnd = cleaned.lastIndexOf('}');
  if (jsonStart === -1 || jsonEnd === -1 || jsonEnd <= jsonStart) {
    return null;
  }

  try {
    const parsed = JSON.parse(cleaned.slice(jsonStart, jsonEnd + 1));
    const findings: MissionFinding[] = Array.isArray(parsed.findings)
      ? parsed.findings.slice(0, 5).map((f: Record<string, unknown>) => ({
          severity: normalizeSeverity(f?.severity),
          item: String(f?.item || 'Ponto identificado'),
          detail: String(f?.detail || ''),
        }))
      : [];

    const rawScore = Number(parsed.confidenceScore);
    const confidenceScore = Number.isFinite(rawScore)
      ? Math.max(0, Math.min(100, Math.round(rawScore)))
      : 88;

    const rawStatus = String(parsed.status || 'CONCLUÍDO').toUpperCase();
    const status: MissionStepResult['status'] =
      rawStatus === 'ATENÇÃO' || rawStatus === 'BLOQUEADO' ? rawStatus : 'CONCLUÍDO';

    const artifactRaw = parsed.operationalArtifact;
    const operationalArtifact =
      artifactRaw && typeof artifactRaw === 'object' && artifactRaw.codeOrData
        ? {
            artifactType: String(artifactRaw.artifactType || 'ARTEFATO'),
            language: String(artifactRaw.language || 'text'),
            title: String(artifactRaw.title || fallbackPhaseName),
            codeOrData: String(artifactRaw.codeOrData),
          }
        : undefined;

    const sugRaw = parsed.specialistSuggestion;
    const specialistSuggestion =
      sugRaw && typeof sugRaw === 'object' && Boolean(sugRaw.needed)
        ? {
            needed: true,
            suggestedName: String(sugRaw.suggestedName || 'Módulo Especialista'),
            reason: String(sugRaw.reason || ''),
            focus: String(sugRaw.focus || ''),
          }
        : { needed: false };

    return {
      phaseTitle: String(parsed.phaseTitle || fallbackPhaseName),
      status,
      confidenceScore,
      intelSummary: String(parsed.intelSummary || `Fase ${fallbackPhaseName} concluída pelo NOCT 00_48.`),
      tacticalAction: String(parsed.tacticalAction || 'Análise consolidada e encaminhada para a próxima etapa.'),
      findings,
      operationalArtifact,
      specialistSuggestion,
      model: modelName,
    };
  } catch {
    return null;
  }
}

export function generateLocalMissionStep(
  payload: MissionStepRequestPayload
): MissionStepResult {
  const { phaseNumber, phaseName, missionTarget, missionObjective } = payload;

  const baseConfidence = Math.min(99, 86 + phaseNumber * 2);

  if (phaseNumber === 1) {
    return {
      phaseTitle: phaseName,
      status: 'CONCLUÍDO',
      confidenceScore: baseConfidence,
      intelSummary: `Fala, Faixa! Perímetro mapeado em "${missionTarget}". Estruturei os sinais principais do objetivo sem dispersão e deixei tudo centralizado aqui no NOCT 00_48.`,
      tacticalAction: `Inventário inicial levantado com foco em: ${missionObjective.slice(0, 140)}`,
      findings: [
        {
          severity: 'MÉDIA',
          item: 'Superfície de Entrada',
          detail: 'Pontos de integração e atualização devem passar por uma única rota controlada.',
        },
        {
          severity: 'ALTA',
          item: 'Consolidação de Estado',
          detail: 'Manter um núcleo unificado evita conflito entre versões antigas e facilita o uso no Android.',
        },
      ],
      operationalArtifact: {
        artifactType: 'CHECKLIST',
        language: 'markdown',
        title: 'Mapa Inicial de Reconhecimento',
        codeOrData: `# Reconhecimento — ${payload.missionTitle}\n- Alvo: ${missionTarget}\n- Objetivo: ${missionObjective}\n- [x] Inventário de componentes críticos\n- [x] Verificação de pontos de entrada online\n- [ ] Priorizar riscos na Fase 02`,
      },
      specialistSuggestion: { needed: false },
      model: 'NOCT-V12-AUTONOMO-LOCAL',
    };
  }

  if (phaseNumber === 2) {
    return {
      phaseTitle: phaseName,
      status: 'CONCLUÍDO',
      confidenceScore: baseConfidence,
      intelSummary: `Avaliei os gargalos críticos em "${missionTarget}". Os maiores riscos hoje são queda de conexão, segredos expostos e manutenção fragmentada.`,
      tacticalAction: 'Classificação de severidade concluída e priorização definida para a formulação tática.',
      findings: [
        {
          severity: 'CRÍTICA',
          item: 'Indisponibilidade de Rota Externa',
          detail: 'Sem redundância/fallback local, uma falha de internet trava toda a operação.',
        },
        {
          severity: 'ALTA',
          item: 'Fragmentação de Atualizações',
          detail: 'Múltiplas instâncias de IA aumentam o risco de divergência e consumo excessivo de memória no Android.',
        },
      ],
      operationalArtifact: {
        artifactType: 'POLÍTICA',
        language: 'json',
        title: 'Matriz de Risco Prioritária',
        codeOrData: JSON.stringify(
          {
            alvo: missionTarget,
            riscos: [
              { id: 'R1', nivel: 'CRÍTICA', foco: 'Resiliência offline/online e timeout controlado' },
              { id: 'R2', nivel: 'ALTA', foco: 'Núcleo único com atualização versionada' },
              { id: 'R3', nivel: 'MÉDIA', foco: 'Proteção de chaves fora do cliente' },
            ],
          },
          null,
          2
        ),
      },
      specialistSuggestion: { needed: false },
      model: 'NOCT-V12-AUTONOMO-LOCAL',
    };
  }

  if (phaseNumber === 3) {
    return {
      phaseTitle: phaseName,
      status: 'CONCLUÍDO',
      confidenceScore: baseConfidence,
      intelSummary: `Plano tático fechado sem enrolação: manter o NOCT 00_48 como cérebro principal, com fila de fallback automática e ciclo de atualização simples.`,
      tacticalAction: 'Arquitetura defensiva e ordem de execução definidas em 3 movimentos diretos.',
      findings: [
        {
          severity: 'ALTA',
          item: 'Camada Única de Orquestração',
          detail: 'Toda chamada de voz, arquivo e missão passa pelo mesmo núcleo, reduzindo peso e latência.',
        },
        {
          severity: 'MÉDIA',
          item: 'Sugestão Sob Demanda',
          detail: 'Novos módulos só são criados se o próprio NOCT detectar limite real de contexto ou performance.',
        },
      ],
      operationalArtifact: {
        artifactType: 'ARQUITETURA',
        language: 'markdown',
        title: 'Vetor Tático em 3 Etapas',
        codeOrData: `1. Blindar a rota /api/think e /api/mission/step com timeout e fallback local.\n2. Persistir memória e missões no dispositivo para acesso instantâneo no Android.\n3. Adotar ciclo único de atualização (um build, um endpoint, um histórico).`,
      },
      specialistSuggestion: {
        needed: true,
        suggestedName: 'Módulo de Atualização & Health-Check',
        reason:
          'Se você conectar modelos locais compilados ao lado do app no Android, um verificador leve de status ajuda a alternar online/offline sem cair.',
        focus: 'Monitoramento de latência e troca automática entre servidor online e núcleo local.',
      },
      model: 'NOCT-V12-AUTONOMO-LOCAL',
    };
  }

  if (phaseNumber === 4) {
    return {
      phaseTitle: phaseName,
      status: 'CONCLUÍDO',
      confidenceScore: baseConfidence,
      intelSummary: `Artefato operacional gerado e pronto pra uso direto no seu fluxo de trabalho para "${missionTarget}".`,
      tacticalAction: 'Script de checagem e backup de estado montado para execução rápida e segura.',
      findings: [
        {
          severity: 'BAIXA',
          item: 'Pronto para Aplicação',
          detail: 'Rotina enxuta sem dependências pesadas, ideal para rodar em ambiente leve.',
        },
        {
          severity: 'MÉDIA',
          item: 'Validação Contínua',
          detail: 'Execute sempre após atualizar variáveis de ambiente ou trocar o modelo ativo.',
        },
      ],
      operationalArtifact: {
        artifactType: 'SCRIPT',
        language: 'bash',
        title: 'Health-Check & Verificação Rápida do NOCT',
        codeOrData: `#!/usr/bin/env bash
set -euo pipefail

URL="\${NOCT_URL:-http://127.0.0.1:3000}"
echo "Verificando NOCT em \$URL/api/health ..."
curl -fsS "\$URL/api/health" | grep -q '"ok":true' && echo "OK: NOCT online e pronto!" || {
  echo "ALERTA: servidor offline — usando fallback local."
  exit 1
}`,
      },
      specialistSuggestion: { needed: false },
      model: 'NOCT-V12-AUTONOMO-LOCAL',
    };
  }

  return {
    phaseTitle: phaseName,
    status: 'CONCLUÍDO',
    confidenceScore: 98,
    intelSummary: `Missão "${payload.missionTitle}" finalizada, Faixa! Tudo consolidado em um único relatório limpo e acionável — sem precisar espalhar em várias IAs.`,
    tacticalAction: 'Debriefing executivo encerrado. Pronto para salvar na memória ou exportar em .TXT.',
    findings: [
      {
        severity: 'BAIXA',
        item: 'Núcleo Unificado Validado',
        detail: 'Todas as 5 fases concluídas sob o mesmo cérebro NOCT 00_48.',
      },
      {
        severity: 'MÉDIA',
        item: 'Próximo Passo Recomendado',
        detail: 'Salve o resumo na Memória Viva ou abra na Caixa de Texto Grande para ajustes finos.',
      },
    ],
    operationalArtifact: {
      artifactType: 'RELATÓRIO',
      language: 'markdown',
      title: `Conclusão — ${payload.missionTitle}`,
      codeOrData: `## Resumo Executivo\n- **Alvo:** ${missionTarget}\n- **Objetivo:** ${missionObjective}\n- **Status:** CONCLUÍDO (5/5 fases)\n- **Decisão:** Manter operação unificada no NOCT 00_48 e expandir apenas sob recomendação explícita do núcleo.`,
    },
    specialistSuggestion: { needed: false },
    model: 'NOCT-V12-AUTONOMO-LOCAL',
  };
}

export function formatMissionReport(mission: ActiveMission): string {
  const header = `=====================================================
RELATÓRIO DE MISSÃO AUTÔNOMA — NOCT 00_48
=====================================================
TÍTULO: ${mission.title}
ALVO: ${mission.target}
OBJETIVO: ${mission.objective}
AGENTE CENTRAL: NOCT 00_48 (Núcleo Único Unificado)
DATA: ${mission.createdAt}
STATUS: ${mission.status.toUpperCase()}
PROGRESSO: ${mission.steps.filter((s) => Boolean(s.result)).length}/${mission.totalPhases} FASES`;

  const body = mission.steps
    .map((s) => {
      const r = s.result;
      const findingsText =
        r?.findings && r.findings.length > 0
          ? r.findings.map((f) => `- [${f.severity}] ${f.item}: ${f.detail}`).join('\n')
          : '- Sem achados registrados';

      const artifactText = r?.operationalArtifact?.codeOrData
        ? `\nARTEFATO [${r.operationalArtifact.artifactType} - ${r.operationalArtifact.title}]:\n${r.operationalArtifact.codeOrData}`
        : '';

      const suggestionText = r?.specialistSuggestion?.needed
        ? `\nSUGESTÃO DE MÓDULO ESPECIALISTA DO NOCT: ${r.specialistSuggestion.suggestedName} — ${r.specialistSuggestion.reason}`
        : '';

      return `
-----------------------------------------------------
FASE ${s.phaseNumber}: ${r?.phaseTitle || s.phaseName}
STATUS: ${r?.status || 'PENDENTE'} | CONFIANÇA: ${r?.confidenceScore ?? 0}%
RESUMO: ${r?.intelSummary || 'Não executado'}
AÇÃO TÁTICA: ${r?.tacticalAction || 'Não executado'}
ACHADOS:
${findingsText}${artifactText}${suggestionText}`;
    })
    .join('\n');

  return `${header}\n${body}\n\n=====================================================\nFIM DO RELATÓRIO TÁTICO — NOCT 00_48\n=====================================================`;
}

export interface ParsedAutonomousCommand {
  isAutonomous: boolean;
  title: string;
  target: string;
  objective: string;
}

const AUTO_PREFIX_RE = /^(?:\/(?:auto|miss[aã]o)|!auto)\b[:\s-]*/i;
const NORMAL_CHAT_PREFIX_RE = /^(?:\/chat|!chat)\b[:\s-]*/i;

function buildMissionTitle(objective: string): string {
  const words = objective.trim().split(/\s+/).slice(0, 5).join(' ');
  const clipped = words.length > 44 ? `${words.slice(0, 41)}...` : words;
  return clipped || 'Missão Autônoma';
}

export function parseAutonomousCommand(
  rawText: string,
  autonomousModeOn: boolean
): ParsedAutonomousCommand {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { isAutonomous: false, title: '', target: '', objective: '' };
  }

  if (NORMAL_CHAT_PREFIX_RE.test(trimmed)) {
    return { isAutonomous: false, title: '', target: '', objective: '' };
  }

  const hasPrefix = AUTO_PREFIX_RE.test(trimmed);
  if (!hasPrefix && !autonomousModeOn) {
    return { isAutonomous: false, title: '', target: '', objective: '' };
  }

  const payload = hasPrefix ? trimmed.replace(AUTO_PREFIX_RE, '').trim() : trimmed;
  if (!payload) {
    return { isAutonomous: false, title: '', target: '', objective: '' };
  }

  const segments = payload
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length >= 3) {
    return {
      isAutonomous: true,
      title: segments[0],
      target: segments[1],
      objective: segments.slice(2).join(' | '),
    };
  }

  if (segments.length === 2) {
    return {
      isAutonomous: true,
      title: segments[0],
      target: segments[0],
      objective: segments[1],
    };
  }

  return {
    isAutonomous: true,
    title: buildMissionTitle(payload),
    target: 'Sistema / Operação solicitada no chat',
    objective: payload,
  };
}

