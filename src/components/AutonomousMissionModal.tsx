import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  ShieldAlert,
  Play,
  Square,
  CheckCircle2,
  Clock,
  Code2,
  Download,
  Copy,
  Check,
  Sparkles,
  Volume2,
  RotateCcw,
  BookmarkPlus,
  FileText,
  Lightbulb,
  History,
  Trash2,
} from 'lucide-react';
import { ActiveMission, MissionStepResult } from '../types';
import {
  MISSION_PHASES,
  MISSION_PRESETS,
  formatMissionReport,
} from '../utils/noct-missions';
import { formatTimestamp } from '../utils/noct-brain';
import {
  playKeyClick,
  playTransmitSound,
  playReceiveSound,
  playAlertSound,
  speakText,
} from '../utils/audio';

interface AutonomousMissionModalProps {
  isOpen: boolean;
  onClose: () => void;
  soundEnabled: boolean;
  missions: ActiveMission[];
  onSaveMission: (mission: ActiveMission) => void;
  onDeleteMission: (id: string) => void;
  onSaveToMemory: (texto: string) => void;
  onOpenInLargeTextBox: (content: string, title: string) => void;
  onAdoptSpecialistSuggestion?: (suggestionName: string, reason: string) => void;
  authToken?: string;
  onAuthExpired?: () => void;
}

export const AutonomousMissionModal: React.FC<AutonomousMissionModalProps> = ({
  isOpen,
  onClose,
  soundEnabled,
  missions,
  onSaveMission,
  onDeleteMission,
  onSaveToMemory,
  onOpenInLargeTextBox,
  onAdoptSpecialistSuggestion,
  authToken,
  onAuthExpired,
}) => {
  const [title, setTitle] = useState(MISSION_PRESETS[3].title);
  const [target, setTarget] = useState(MISSION_PRESETS[3].target);
  const [objective, setObjective] = useState(MISSION_PRESETS[3].objective);

  const [activeMission, setActiveMission] = useState<ActiveMission | null>(null);
  const [executing, setExecuting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedMemoryBanner, setSavedMemoryBanner] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (!activeMission && missions.length > 0) {
      setActiveMission(missions[0]);
    }
  }, [isOpen, missions, activeMission]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  if (!isOpen) return null;

  const clickSfx = () => {
    if (soundEnabled) playKeyClick();
  };

  const applyPreset = (preset: (typeof MISSION_PRESETS)[number]) => {
    clickSfx();
    setTitle(preset.title);
    setTarget(preset.target);
    setObjective(preset.objective);
    setErrorMsg(null);
  };

  const stopMission = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setExecuting(false);
    setActiveMission((prev) => {
      if (!prev || prev.status === 'completed') return prev;
      const aborted: ActiveMission = { ...prev, status: 'aborted' };
      onSaveMission(aborted);
      return aborted;
    });
    if (soundEnabled) playAlertSound();
  };

  const startMission = async () => {
    const cleanTitle = title.trim();
    const cleanTarget = target.trim();
    const cleanObjective = objective.trim();
    if (!cleanTitle || !cleanTarget || !cleanObjective || executing) return;

    setErrorMsg(null);
    setShowHistory(false);
    setSavedMemoryBanner(false);
    if (soundEnabled) playTransmitSound();

    const controller = new AbortController();
    abortRef.current = controller;
    setExecuting(true);

    let currentMissionState: ActiveMission = {
      id: `msn-${Date.now()}`,
      title: cleanTitle,
      target: cleanTarget,
      objective: cleanObjective,
      currentPhase: 1,
      totalPhases: 5,
      status: 'executing',
      createdAt: formatTimestamp(),
      steps: MISSION_PHASES.map((p) => ({
        phaseNumber: p.num,
        phaseName: p.name,
      })),
    };

    setActiveMission(currentMissionState);
    onSaveMission(currentMissionState);

    const stepLogs: { phaseNumber: number; result: MissionStepResult }[] = [];
    let failed = false;

    for (let phase = 1; phase <= 5; phase++) {
      if (controller.signal.aborted) break;
      const phaseDef = MISSION_PHASES[phase - 1];

      currentMissionState = {
        ...currentMissionState,
        currentPhase: phase,
      };
      setActiveMission(currentMissionState);

      try {
        const res = await fetch('/api/mission/step', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
          },
          signal: controller.signal,
          body: JSON.stringify({
            missionTitle: cleanTitle,
            missionTarget: cleanTarget,
            missionObjective: cleanObjective,
            phaseNumber: phase,
            phaseName: phaseDef.name,
            previousLogs: stepLogs,
          }),
        });

        if (res.status === 401) {
          onAuthExpired?.();
          failed = true;
          break;
        }

        const data = await res.json();
        if (!res.ok || !data?.success || !data?.data) {
          throw new Error(data?.error || `Falha na Fase ${phase}`);
        }

        const stepResult: MissionStepResult = data.data;
        stepLogs.push({ phaseNumber: phase, result: stepResult });

        currentMissionState = {
          ...currentMissionState,
          currentPhase: phase,
          status: phase === 5 ? 'completed' : 'executing',
          steps: currentMissionState.steps.map((s) =>
            s.phaseNumber === phase
              ? {
                  ...s,
                  result: stepResult,
                  timestamp: new Date().toLocaleTimeString('pt-BR'),
                }
              : s
          ),
        };

        setActiveMission(currentMissionState);
        onSaveMission(currentMissionState);
        if (soundEnabled) playReceiveSound();
      } catch (err: unknown) {
        if ((err as Error)?.name === 'AbortError') {
          break;
        }
        failed = true;
        setErrorMsg((err as Error)?.message || 'Erro durante a execução da missão.');
        currentMissionState = { ...currentMissionState, status: 'error' };
        setActiveMission(currentMissionState);
        onSaveMission(currentMissionState);
        if (soundEnabled) playAlertSound();
        break;
      }
    }

    abortRef.current = null;
    setExecuting(false);
    if (!failed && !controller.signal.aborted && soundEnabled) {
      playReceiveSound();
    }
  };

  const handleCopy = (content: string, id: string) => {
    clickSfx();
    navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleExport = () => {
    if (!activeMission) return;
    clickSfx();
    const report = formatMissionReport(activeMission);
    const blob = new Blob([report], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = activeMission.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    a.download = `NOCT_MISSAO_${safeName || 'relatorio'}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleSaveSummaryToMemory = () => {
    if (!activeMission) return;
    clickSfx();
    const lastCompleted = [...activeMission.steps].reverse().find((s) => s.result);
    const summary = `MISSÃO [${activeMission.title}] (${activeMission.status.toUpperCase()}): Alvo=${activeMission.target}. ${
      lastCompleted?.result?.intelSummary || activeMission.objective
    }`;
    onSaveToMemory(summary);
    setSavedMemoryBanner(true);
    setTimeout(() => setSavedMemoryBanner(false), 3000);
  };

  const handleOpenReportInLargeBox = () => {
    if (!activeMission) return;
    clickSfx();
    const report = formatMissionReport(activeMission);
    onOpenInLargeTextBox(report, `Missão: ${activeMission.title}`);
    onClose();
  };

  const completedCount = activeMission
    ? activeMission.steps.filter((s) => Boolean(s.result)).length
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/90 backdrop-blur-md font-mono text-neutral-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="autonomia-modal-title"
    >
      <div className="w-full max-w-5xl max-h-[92vh] bg-[#0b1016] border border-[#00ff88] rounded-xl shadow-[0_0_40px_rgba(0,255,136,0.16)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-3 bg-[#0e141d] border-b border-[#00ff88]/40">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded bg-amber-500/10 border border-amber-500/50 text-amber-400 shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="autonomia-modal-title"
                  className="font-bold text-sm tracking-wide text-[#00ff88]"
                >
                  AUTONOMIA — MISSÕES 5 FASES
                </h2>
                <span className="text-[10px] bg-[#002b15] text-[#00ff88] border border-[#00ff88]/50 px-2 py-0.5 rounded font-bold">
                  NÚCLEO ÚNICO • NOCT 00_48
                </span>
              </div>
              <p className="text-[11px] text-neutral-400 truncate">
                Uma única IA executa as 5 fases e sugere módulo extra só quando realmente necessário.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => {
                clickSfx();
                setShowHistory((v) => !v);
              }}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded border text-xs cursor-pointer transition-colors ${
                showHistory
                  ? 'bg-[#002b15] border-[#00ff88] text-[#00ff88]'
                  : 'bg-[#121821] border-neutral-700 text-neutral-300 hover:border-neutral-500'
              }`}
              title="Histórico de missões salvas"
            >
              <History className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Histórico</span>
              <span>({missions.length})</span>
            </button>

            <button
              onClick={onClose}
              aria-label="Fechar painel de autonomia"
              className="p-1.5 text-neutral-400 hover:text-rose-400 rounded hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-4">
          {showHistory ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                  Missões Salvas no Dispositivo
                </h3>
                <button
                  onClick={() => setShowHistory(false)}
                  className="text-xs text-neutral-400 hover:text-[#00ff88] cursor-pointer"
                >
                  Voltar ao painel
                </button>
              </div>
              {missions.length === 0 ? (
                <div className="text-center py-10 text-neutral-500 text-xs border border-dashed border-neutral-800 rounded-lg">
                  Nenhuma missão executada ainda.
                </div>
              ) : (
                missions.map((m) => (
                  <div
                    key={m.id}
                    className="p-3 bg-[#0f1620] border border-neutral-800 hover:border-[#00ff88]/50 rounded-lg flex items-center justify-between gap-3 transition-colors"
                  >
                    <button
                      onClick={() => {
                        clickSfx();
                        setActiveMission(m);
                        setTitle(m.title);
                        setTarget(m.target);
                        setObjective(m.objective);
                        setShowHistory(false);
                      }}
                      className="flex-1 text-left cursor-pointer min-w-0"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-neutral-100">
                        <span className="truncate">{m.title}</span>
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded uppercase border ${
                            m.status === 'completed'
                              ? 'bg-emerald-950 text-[#00ff88] border-[#00ff88]/50'
                              : m.status === 'aborted'
                              ? 'bg-amber-950 text-amber-300 border-amber-600/50'
                              : 'bg-neutral-900 text-neutral-300 border-neutral-700'
                          }`}
                        >
                          {m.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-400 truncate mt-0.5">{m.target}</p>
                      <p className="text-[10px] text-neutral-500 mt-0.5">
                        {m.createdAt} • {m.steps.filter((s) => Boolean(s.result)).length}/5 fases
                      </p>
                    </button>

                    <button
                      onClick={() => onDeleteMission(m.id)}
                      title="Excluir missão"
                      className="p-1.5 text-neutral-500 hover:text-rose-400 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          ) : (
            <>
              {/* Mission Configuration Card */}
              <div className="bg-[#0f1620] border border-neutral-800 rounded-xl p-3.5 sm:p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-800">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                      Configuração da Operação
                    </span>
                    <h3 className="text-sm sm:text-base font-bold text-neutral-100">
                      Execução Autônoma em 5 Etapas
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    {executing ? (
                      <button
                        onClick={stopMission}
                        className="flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs transition-colors cursor-pointer"
                      >
                        <Square className="w-3.5 h-3.5 fill-current" />
                        <span>Parar Operação</span>
                      </button>
                    ) : (
                      <button
                        onClick={startMission}
                        disabled={!title.trim() || !target.trim() || !objective.trim()}
                        className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#00ff88] hover:bg-[#33ffa0] text-black font-bold text-xs transition-all cursor-pointer disabled:opacity-40 shadow-[0_0_16px_rgba(0,255,136,0.25)]"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Lançar Missão</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Presets */}
                <div>
                  <span className="text-[11px] text-neutral-400 block mb-2">
                    Prescrições prontas (ou escreva a sua abaixo):
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {MISSION_PRESETS.map((p) => {
                      const active = title === p.title;
                      return (
                        <button
                          key={p.title}
                          onClick={() => applyPreset(p)}
                          disabled={executing}
                          className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer disabled:opacity-50 ${
                            active
                              ? 'bg-[#002614] border-[#00ff88]/70 text-[#00ff88]'
                              : 'bg-[#080d13] border-neutral-800 hover:border-neutral-600 text-neutral-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className="text-[10px] font-bold text-cyan-300">{p.tag}</span>
                          </div>
                          <div className="text-xs font-bold text-neutral-100 leading-snug">
                            {p.title}
                          </div>
                          <div className="text-[10px] text-neutral-400 line-clamp-2 mt-1">
                            {p.objective}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Inputs */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="mission-title-input"
                      className="block text-[11px] text-neutral-400 mb-1"
                    >
                      Nome da Operação
                    </label>
                    <input
                      id="mission-title-input"
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      disabled={executing}
                      className="w-full bg-[#080d13] border border-neutral-700 rounded-lg px-3 py-2 text-xs text-neutral-100 focus:outline-hidden focus:border-[#00ff88]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="mission-target-input"
                      className="block text-[11px] text-neutral-400 mb-1"
                    >
                      Alvo / Sistema
                    </label>
                    <input
                      id="mission-target-input"
                      type="text"
                      value={target}
                      onChange={(e) => setTarget(e.target.value)}
                      disabled={executing}
                      className="w-full bg-[#080d13] border border-neutral-700 rounded-lg px-3 py-2 text-xs text-neutral-100 focus:outline-hidden focus:border-[#00ff88]"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label
                      htmlFor="mission-objective-input"
                      className="block text-[11px] text-neutral-400 mb-1"
                    >
                      Objetivo Estratégico
                    </label>
                    <textarea
                      id="mission-objective-input"
                      value={objective}
                      onChange={(e) => setObjective(e.target.value)}
                      disabled={executing}
                      rows={2}
                      className="w-full bg-[#080d13] border border-neutral-700 rounded-lg px-3 py-2 text-xs text-neutral-100 focus:outline-hidden focus:border-[#00ff88]"
                    />
                  </div>
                </div>

                {errorMsg && (
                  <div className="p-2.5 bg-rose-950/70 border border-rose-700 rounded-lg text-rose-200 text-xs">
                    {errorMsg}
                  </div>
                )}
              </div>

              {/* Active Mission Timeline & Feed */}
              {activeMission && (
                <div className="bg-[#0f1620] border border-neutral-800 rounded-xl p-3.5 sm:p-4 space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-neutral-800 pb-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-[#00ff88]/10 border border-[#00ff88]/40 flex items-center justify-center text-[#00ff88] shrink-0">
                        <Sparkles className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-neutral-100 truncate">
                          {activeMission.title}
                        </h3>
                        <p className="text-[11px] text-neutral-400">
                          STATUS:{' '}
                          <span className="text-[#00ff88] font-bold uppercase">
                            {activeMission.status}
                          </span>{' '}
                          • {completedCount}/5 FASES • NOCT 00_48
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        onClick={handleSaveSummaryToMemory}
                        disabled={completedCount === 0}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#080d13] border border-neutral-700 hover:border-[#00ff88] text-xs text-neutral-200 hover:text-[#00ff88] cursor-pointer disabled:opacity-40"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />
                        <span>{savedMemoryBanner ? 'Salvo!' : 'Salvar Memória'}</span>
                      </button>

                      <button
                        onClick={handleOpenReportInLargeBox}
                        disabled={completedCount === 0}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#091522] border border-cyan-700/70 hover:border-cyan-400 text-xs text-cyan-300 cursor-pointer disabled:opacity-40"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Caixa Grande</span>
                      </button>

                      <button
                        onClick={handleExport}
                        disabled={completedCount === 0}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#002b15] border border-[#00ff88]/60 hover:border-[#00ff88] text-xs font-bold text-[#00ff88] cursor-pointer disabled:opacity-40"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Exportar .TXT</span>
                      </button>

                      {!executing && (
                        <button
                          onClick={() => setActiveMission(null)}
                          title="Limpar visualização"
                          className="p-1.5 rounded bg-[#080d13] border border-neutral-700 text-neutral-400 hover:text-white cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 5 Phase Progress Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                    {MISSION_PHASES.map((p) => {
                      const isDone = activeMission.steps.some(
                        (s) => s.phaseNumber === p.num && Boolean(s.result)
                      );
                      const isCurrent = activeMission.currentPhase === p.num && executing && !isDone;
                      return (
                        <div
                          key={p.num}
                          className={`p-2.5 rounded-lg border transition-all ${
                            isDone
                              ? 'bg-[#002614]/80 border-[#00ff88]/60 text-[#00ff88]'
                              : isCurrent
                              ? 'bg-amber-950/40 border-amber-500/80 text-amber-200 animate-pulse'
                              : 'bg-[#080d13] border-neutral-800 text-neutral-500'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] font-bold mb-1">
                            <span>FASE 0{p.num}</span>
                            {isDone ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#00ff88]" />
                            ) : isCurrent ? (
                              <Clock className="w-3.5 h-3.5 text-amber-400 animate-spin" />
                            ) : (
                              <span>AGUARD.</span>
                            )}
                          </div>
                          <div className="text-[11px] font-semibold text-neutral-100 leading-tight">
                            {p.name}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Detailed Phase Results */}
                  <div className="space-y-3">
                    {activeMission.steps.map((step) => {
                      if (!step.result) return null;
                      const r = step.result;
                      const artifactId = `${activeMission.id}-p${step.phaseNumber}`;

                      return (
                        <div
                          key={step.phaseNumber}
                          className="bg-[#080d13] border border-neutral-800 rounded-lg p-3.5 space-y-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 pb-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2 py-0.5 rounded bg-[#00ff88]/10 text-[#00ff88] border border-[#00ff88]/40 font-bold text-[11px]">
                                FASE {step.phaseNumber}: {r.phaseTitle || step.phaseName}
                              </span>
                              {step.timestamp && (
                                <span className="text-[10px] text-neutral-500">
                                  [{step.timestamp}]
                                </span>
                              )}
                              {r.model && (
                                <span className="text-[10px] text-cyan-400/80">{r.model}</span>
                              )}
                            </div>

                            <div className="flex items-center gap-3">
                              <span className="text-[11px] text-[#00ff88] font-bold">
                                Confiança: {r.confidenceScore}%
                              </span>
                              <button
                                onClick={() => speakText(r.intelSummary)}
                                className="text-neutral-400 hover:text-fuchsia-400 flex items-center gap-1 cursor-pointer"
                                title="Ouvir resumo da fase"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                                <span className="text-[11px]">Ouvir</span>
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            <div className="bg-[#0e151f] p-2.5 rounded border border-neutral-800/80">
                              <span className="text-[10px] text-[#00ff88] font-bold block mb-1">
                                &gt; INTELIGÊNCIA OBTIDA
                              </span>
                              <p className="text-neutral-200 leading-relaxed">{r.intelSummary}</p>
                            </div>
                            <div className="bg-[#0e151f] p-2.5 rounded border border-neutral-800/80">
                              <span className="text-[10px] text-cyan-400 font-bold block mb-1">
                                &gt; AÇÃO TÁTICA
                              </span>
                              <p className="text-neutral-200 leading-relaxed">{r.tacticalAction}</p>
                            </div>
                          </div>

                          {r.findings && r.findings.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {r.findings.map((f, idx) => (
                                <div
                                  key={idx}
                                  className="bg-[#0d121a] border border-neutral-800 p-2.5 rounded flex items-start gap-2"
                                >
                                  <span
                                    className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase shrink-0 border ${
                                      f.severity === 'CRÍTICA'
                                        ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                                        : f.severity === 'ALTA'
                                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                                        : f.severity === 'MÉDIA'
                                        ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                                        : 'bg-emerald-500/15 text-[#00ff88] border-emerald-500/40'
                                    }`}
                                  >
                                    {f.severity}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="font-bold text-neutral-100 text-[11px]">
                                      {f.item}
                                    </div>
                                    <div className="text-[11px] text-neutral-400 mt-0.5">
                                      {f.detail}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Operational Artifact */}
                          {r.operationalArtifact?.codeOrData && (
                            <div className="rounded border border-neutral-700 bg-black overflow-hidden">
                              <div className="flex items-center justify-between px-3 py-1.5 bg-[#121822] border-b border-neutral-800">
                                <span className="flex items-center gap-1.5 text-[11px] text-[#00ff88] font-bold truncate">
                                  <Code2 className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">
                                    {r.operationalArtifact.artifactType}: {r.operationalArtifact.title}
                                  </span>
                                </span>
                                <button
                                  onClick={() =>
                                    handleCopy(r.operationalArtifact!.codeOrData, artifactId)
                                  }
                                  className="flex items-center gap-1 px-2 py-0.5 rounded bg-neutral-900 hover:bg-neutral-800 text-[10px] text-neutral-200 cursor-pointer shrink-0"
                                >
                                  {copiedId === artifactId ? (
                                    <>
                                      <Check className="w-3 h-3 text-[#00ff88]" />
                                      <span>Copiado</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3 h-3" />
                                      <span>Copiar</span>
                                    </>
                                  )}
                                </button>
                              </div>
                              <pre className="p-3 overflow-x-auto text-[11px] text-neutral-200 leading-relaxed whitespace-pre-wrap break-words">
                                <code>{r.operationalArtifact.codeOrData}</code>
                              </pre>
                            </div>
                          )}

                          {/* Local AI Suggestion for creating a specialist module */}
                          {r.specialistSuggestion?.needed && r.specialistSuggestion.suggestedName && (
                            <div className="p-3 rounded-lg bg-[#161226] border border-fuchsia-500/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                              <div className="flex items-start gap-2 min-w-0">
                                <Lightbulb className="w-4 h-4 text-fuchsia-400 shrink-0 mt-0.5" />
                                <div className="text-[11px]">
                                  <div className="font-bold text-fuchsia-200">
                                    Sugestão do NOCT 00_48: {r.specialistSuggestion.suggestedName}
                                  </div>
                                  <p className="text-neutral-300 mt-0.5">
                                    {r.specialistSuggestion.reason}
                                  </p>
                                </div>
                              </div>
                              {onAdoptSpecialistSuggestion && (
                                <button
                                  onClick={() =>
                                    onAdoptSpecialistSuggestion(
                                      r.specialistSuggestion!.suggestedName!,
                                      r.specialistSuggestion!.reason || ''
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded bg-fuchsia-600/30 hover:bg-fuchsia-600/50 border border-fuchsia-400 text-fuchsia-100 text-[11px] font-bold cursor-pointer shrink-0"
                                >
                                  Registrar na Memória
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
