import React, { useState } from 'react';
import {
  ShieldAlert,
  Square,
  CheckCircle2,
  Loader2,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  BookmarkPlus,
  Download,
  FileText,
  ExternalLink,
  Volume2,
  Code2,
  Lightbulb,
} from 'lucide-react';
import { ActiveMission } from '../types';
import { MISSION_PHASES, formatMissionReport } from '../utils/noct-missions';
import { speakText, VoiceOptions } from '../utils/audio';

interface InlineMissionCardProps {
  mission: ActiveMission;
  voiceOptions?: VoiceOptions;
  onStopMission?: () => void;
  onSaveMissionMemory?: (summary: string) => void;
  onOpenLargeTextBox?: (content: string, title?: string) => void;
  onOpenMissionModal?: () => void;
}

export const InlineMissionCard: React.FC<InlineMissionCardProps> = ({
  mission,
  voiceOptions,
  onStopMission,
  onSaveMissionMemory,
  onOpenLargeTextBox,
  onOpenMissionModal,
}) => {
  const [expandedArtifacts, setExpandedArtifacts] = useState<Record<number, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [savedMem, setSavedMem] = useState(false);

  const completedCount = mission.steps.filter((s) => Boolean(s.result)).length;
  const isExecuting = mission.status === 'executing';

  const statusLabel =
    mission.status === 'executing'
      ? `EXECUTANDO ${completedCount}/5`
      : mission.status === 'completed'
      ? 'CONCLUÍDO 5/5'
      : mission.status === 'aborted'
      ? `INTERROMPIDO ${completedCount}/5`
      : `ERRO ${completedCount}/5`;

  const statusColor =
    mission.status === 'completed'
      ? 'text-[#00ff88] border-[#00ff88]/60 bg-emerald-950/60'
      : mission.status === 'executing'
      ? 'text-amber-300 border-amber-500/70 bg-amber-950/60'
      : 'text-rose-300 border-rose-500/60 bg-rose-950/60';

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleSaveMemory = () => {
    if (!onSaveMissionMemory) return;
    const lastDone = [...mission.steps].reverse().find((s) => s.result);
    const summary = `MISSÃO [${mission.title}] (${mission.status.toUpperCase()}): Alvo=${mission.target}. ${
      lastDone?.result?.intelSummary || mission.objective
    }`;
    onSaveMissionMemory(summary);
    setSavedMem(true);
    setTimeout(() => setSavedMem(false), 2500);
  };

  const handleExport = () => {
    const report = formatMissionReport(mission);
    const blob = new Blob([report], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = mission.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    a.download = `NOCT_MISSAO_${safeName || 'relatorio'}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="my-2.5 p-3 rounded-lg bg-[#0d1118] border-l-4 border-l-amber-400 border border-amber-500/40 font-mono text-xs text-neutral-200 shadow-md space-y-2.5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-neutral-800">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
          <div className="min-w-0">
            <div className="font-bold text-amber-200 text-xs truncate">
              TERMINAL AUTÔNOMO • {mission.title}
            </div>
            <div className="text-[10px] text-neutral-400 truncate">
              Alvo: {mission.target}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className={`px-2 py-0.5 rounded border text-[9px] font-bold ${statusColor}`}>
            {statusLabel}
          </span>
          {isExecuting && onStopMission && (
            <button
              onClick={onStopMission}
              className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              <span>PARAR</span>
            </button>
          )}
        </div>
      </div>

      {/* 5-phase horizontal progress bar */}
      <div className="grid grid-cols-5 gap-1">
        {MISSION_PHASES.map((p) => {
          const done = mission.steps.some((s) => s.phaseNumber === p.num && Boolean(s.result));
          const active = isExecuting && mission.currentPhase === p.num && !done;
          return (
            <div
              key={p.num}
              title={`Fase ${p.num}: ${p.name}`}
              className={`px-1.5 py-1 rounded border text-center text-[9px] font-bold transition-colors ${
                done
                  ? 'bg-emerald-950/70 border-[#00ff88]/60 text-[#00ff88]'
                  : active
                  ? 'bg-amber-950/70 border-amber-400 text-amber-200 animate-pulse'
                  : 'bg-black/60 border-neutral-800 text-neutral-500'
              }`}
            >
              {active ? (
                <span className="inline-flex items-center gap-1 justify-center">
                  <Loader2 className="w-2.5 h-2.5 animate-spin" />
                  F{p.num}
                </span>
              ) : done ? (
                <span className="inline-flex items-center gap-0.5 justify-center">
                  <CheckCircle2 className="w-2.5 h-2.5" />
                  F{p.num}
                </span>
              ) : (
                `F${p.num}`
              )}
            </div>
          );
        })}
      </div>

      {/* Live phase stream */}
      <div className="space-y-2">
        {mission.steps.map((step) => {
          const r = step.result;
          if (!r) {
            if (isExecuting && mission.currentPhase === step.phaseNumber) {
              return (
                <div
                  key={step.phaseNumber}
                  className="p-2 rounded bg-amber-950/20 border border-amber-700/40 text-amber-200 text-[11px] flex items-center gap-2"
                >
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400 shrink-0" />
                  <span>
                    Executando Fase 0{step.phaseNumber}: <strong>{step.phaseName}</strong>...
                  </span>
                </div>
              );
            }
            return null;
          }

          const artifactOpen = Boolean(expandedArtifacts[step.phaseNumber]);
          const artifactCopyId = `${mission.id}-inline-p${step.phaseNumber}`;

          return (
            <div
              key={step.phaseNumber}
              className="p-2.5 rounded bg-[#080c12] border border-neutral-800 space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-[#00ff88] text-[11px]">
                    FASE 0{step.phaseNumber}: {r.phaseTitle || step.phaseName}
                  </span>
                  {step.timestamp && (
                    <span className="text-[9px] text-neutral-500">[{step.timestamp}]</span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-[10px]">
                  <span className="text-[#00ff88] font-bold">{r.confidenceScore}%</span>
                  <button
                    onClick={() => speakText(r.intelSummary, voiceOptions)}
                    title="Ouvir resumo da fase"
                    className="text-neutral-400 hover:text-pink-300 cursor-pointer"
                  >
                    <Volume2 className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-neutral-200 leading-relaxed">{r.intelSummary}</p>
              <p className="text-[11px] text-cyan-300/90 leading-relaxed">
                &gt; {r.tacticalAction}
              </p>

              {r.findings && r.findings.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {r.findings.map((f, idx) => (
                    <span
                      key={idx}
                      title={f.detail}
                      className={`text-[9px] px-1.5 py-0.5 rounded border ${
                        f.severity === 'CRÍTICA'
                          ? 'bg-rose-950/60 border-rose-500/50 text-rose-300'
                          : f.severity === 'ALTA'
                          ? 'bg-amber-950/60 border-amber-500/50 text-amber-300'
                          : f.severity === 'MÉDIA'
                          ? 'bg-cyan-950/60 border-cyan-500/50 text-cyan-300'
                          : 'bg-emerald-950/60 border-emerald-500/50 text-[#00ff88]'
                      }`}
                    >
                      [{f.severity}] {f.item}
                    </span>
                  ))}
                </div>
              )}

              {r.operationalArtifact?.codeOrData && (
                <div className="pt-1">
                  <div className="flex items-center justify-between gap-2 bg-[#111722] border border-neutral-800 rounded px-2 py-1">
                    <button
                      onClick={() =>
                        setExpandedArtifacts((prev) => ({
                          ...prev,
                          [step.phaseNumber]: !prev[step.phaseNumber],
                        }))
                      }
                      className="flex items-center gap-1.5 text-[10px] text-[#00ff88] font-bold cursor-pointer truncate"
                    >
                      <Code2 className="w-3 h-3 shrink-0" />
                      <span className="truncate">
                        {r.operationalArtifact.artifactType}: {r.operationalArtifact.title}
                      </span>
                      {artifactOpen ? (
                        <ChevronUp className="w-3 h-3 shrink-0" />
                      ) : (
                        <ChevronDown className="w-3 h-3 shrink-0" />
                      )}
                    </button>
                    <button
                      onClick={() => handleCopy(r.operationalArtifact!.codeOrData, artifactCopyId)}
                      className="text-[10px] text-neutral-300 hover:text-white flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      {copiedKey === artifactCopyId ? (
                        <Check className="w-3 h-3 text-[#00ff88]" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedKey === artifactCopyId ? 'Copiado' : 'Copiar'}</span>
                    </button>
                  </div>
                  {artifactOpen && (
                    <pre className="mt-1 p-2.5 rounded bg-black border border-neutral-800 text-[10px] text-neutral-200 overflow-x-auto whitespace-pre-wrap break-words leading-relaxed">
                      <code>{r.operationalArtifact.codeOrData}</code>
                    </pre>
                  )}
                </div>
              )}

              {r.specialistSuggestion?.needed && r.specialistSuggestion.suggestedName && (
                <div className="p-2 rounded bg-[#161226] border border-fuchsia-500/40 text-[10px] text-fuchsia-200 flex items-start gap-1.5">
                  <Lightbulb className="w-3 h-3 text-fuchsia-400 mt-0.5 shrink-0" />
                  <span>
                    <strong>Sugestão NOCT:</strong> {r.specialistSuggestion.suggestedName} —{' '}
                    {r.specialistSuggestion.reason}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer Actions */}
      {completedCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-neutral-800">
          {onSaveMissionMemory && (
            <button
              onClick={handleSaveMemory}
              className="px-2 py-1 rounded bg-black border border-neutral-700 hover:border-[#00ff88] text-[10px] text-neutral-200 hover:text-[#00ff88] flex items-center gap-1 cursor-pointer"
            >
              <BookmarkPlus className="w-3 h-3" />
              <span>{savedMem ? 'Salvo!' : 'Salvar Memória'}</span>
            </button>
          )}
          {onOpenLargeTextBox && (
            <button
              onClick={() =>
                onOpenLargeTextBox(formatMissionReport(mission), `Missão: ${mission.title}`)
              }
              className="px-2 py-1 rounded bg-[#091522] border border-cyan-700/60 hover:border-cyan-400 text-[10px] text-cyan-300 flex items-center gap-1 cursor-pointer"
            >
              <FileText className="w-3 h-3" />
              <span>Caixa Grande</span>
            </button>
          )}
          <button
            onClick={handleExport}
            className="px-2 py-1 rounded bg-[#0a1a12] border border-[#00ff88]/50 hover:border-[#00ff88] text-[10px] text-[#00ff88] font-bold flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3 h-3" />
            <span>.TXT</span>
          </button>
          {onOpenMissionModal && (
            <button
              onClick={onOpenMissionModal}
              className="ml-auto px-2 py-1 rounded bg-black border border-amber-500/40 hover:border-amber-400 text-[10px] text-amber-300 flex items-center gap-1 cursor-pointer"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Painel</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
