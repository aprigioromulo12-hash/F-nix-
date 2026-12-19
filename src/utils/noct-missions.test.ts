import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MISSION_PHASES,
  MISSION_PRESETS,
  buildMissionStepPrompt,
  parseMissionStepJson,
  generateLocalMissionStep,
  formatMissionReport,
  parseAutonomousCommand,
} from './noct-missions';
import { ActiveMission } from '../types';

test('MISSION_PHASES has 5 sequential phases', () => {
  assert.equal(MISSION_PHASES.length, 5);
  assert.deepEqual(
    MISSION_PHASES.map((p) => p.num),
    [1, 2, 3, 4, 5]
  );
  assert.ok(MISSION_PRESETS.length >= 4);
});

test('buildMissionStepPrompt keeps NOCT 00_48 as single unified AI and includes previous logs', () => {
  const prev = generateLocalMissionStep({
    missionTitle: 'Teste',
    missionTarget: 'Servidor Android',
    missionObjective: 'Consolidar fluxo',
    phaseNumber: 1,
    phaseName: MISSION_PHASES[0].name,
    previousLogs: [],
  });

  const prompt = buildMissionStepPrompt({
    missionTitle: 'Teste',
    missionTarget: 'Servidor Android',
    missionObjective: 'Consolidar fluxo',
    phaseNumber: 2,
    phaseName: MISSION_PHASES[1].name,
    previousLogs: [{ phaseNumber: 1, result: prev }],
  });

  assert.ok(prompt.includes('ÚNICA IA central unificada'));
  assert.ok(prompt.includes('Fase 1'));
  assert.ok(prompt.includes('specialistSuggestion'));
});

test('parseMissionStepJson parses fenced JSON, clamps confidenceScore, and normalizes severity', () => {
  const raw = `\`\`\`json
{
  "phaseTitle": "Avaliação de Ameaças",
  "status": "ATENÇÃO",
  "confidenceScore": 145,
  "intelSummary": "Resumo direto",
  "tacticalAction": "Mitigar risco",
  "findings": [{ "severity": "critica", "item": "Timeout", "detail": "Sem fallback" }],
  "operationalArtifact": {
    "artifactType": "SCRIPT",
    "language": "bash",
    "title": "Check",
    "codeOrData": "echo ok"
  },
  "specialistSuggestion": {
    "needed": true,
    "suggestedName": "Monitor de Rede",
    "reason": "Evita quedas",
    "focus": "Latência"
  }
}
\`\`\``;

  const parsed = parseMissionStepJson(raw, 'Fallback', 'gemini-test');
  assert.ok(parsed);
  assert.equal(parsed.confidenceScore, 100);
  assert.equal(parsed.status, 'ATENÇÃO');
  assert.equal(parsed.findings[0].severity, 'CRÍTICA');
  assert.equal(parsed.operationalArtifact?.codeOrData, 'echo ok');
  assert.equal(parsed.specialistSuggestion?.needed, true);
  assert.equal(parsed.specialistSuggestion?.suggestedName, 'Monitor de Rede');
  assert.equal(parsed.model, 'gemini-test');
});

test('parseMissionStepJson returns null on malformed output', () => {
  assert.equal(parseMissionStepJson('not json at all', 'Fase 1'), null);
});

test('formatMissionReport outputs complete tactical report with artifacts and suggestions', () => {
  const step3 = generateLocalMissionStep({
    missionTitle: 'Operação Fluxo Único',
    missionTarget: 'Android',
    missionObjective: 'Manter online',
    phaseNumber: 3,
    phaseName: MISSION_PHASES[2].name,
    previousLogs: [],
  });

  const mission: ActiveMission = {
    id: 'msn-1',
    title: 'Operação Fluxo Único',
    target: 'Android',
    objective: 'Manter online',
    currentPhase: 3,
    totalPhases: 5,
    status: 'completed',
    createdAt: '19/12/2026, 07:45:00',
    steps: [
      {
        phaseNumber: 3,
        phaseName: MISSION_PHASES[2].name,
        timestamp: '07:45:00',
        result: step3,
      },
    ],
  };

  const report = formatMissionReport(mission);
  assert.ok(report.includes('Operação Fluxo Único'));
  assert.ok(report.includes('NOCT 00_48 (Núcleo Único Unificado)'));
  assert.ok(report.includes('SUGESTÃO DE MÓDULO ESPECIALISTA'));
  assert.ok(report.includes('ARTEFATO'));
});

test('parseAutonomousCommand parses prefixes, pipe syntax, toggle state, and /chat override', () => {
  const off = parseAutonomousCommand('oi tudo bem', false);
  assert.equal(off.isAutonomous, false);

  const prefixed = parseAutonomousCommand('/auto Auditar segurança do app Android', false);
  assert.equal(prefixed.isAutonomous, true);
  assert.equal(prefixed.objective, 'Auditar segurança do app Android');

  const piped = parseAutonomousCommand(
    '!auto Op Backup | Servidor Termux | Criar script diário',
    false
  );
  assert.equal(piped.isAutonomous, true);
  assert.equal(piped.title, 'Op Backup');
  assert.equal(piped.target, 'Servidor Termux');
  assert.equal(piped.objective, 'Criar script diário');

  const toggled = parseAutonomousCommand('planejar rotina leve de estudos', true);
  assert.equal(toggled.isAutonomous, true);
  assert.equal(toggled.objective, 'planejar rotina leve de estudos');

  const escapeChat = parseAutonomousCommand('/chat só uma dúvida rápida', true);
  assert.equal(escapeChat.isAutonomous, false);
});

