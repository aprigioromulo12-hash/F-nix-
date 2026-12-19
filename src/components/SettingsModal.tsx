import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Sliders,
  Volume2,
  Monitor,
  Radio,
  Brain,
  Shield,
  Zap,
  Mic,
  FolderUp,
  MapPin,
  Cpu,
  HardDrive,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  Trash2,
  Loader2,
  Globe,
  BookOpen,
  HelpCircle,
  KeyRound,
  Square,
} from 'lucide-react';
import { EngineMode, GgufApiStyle, GgufProfile, TerminalSettings } from '../types';
import { BRAIN_MODES } from '../utils/noct-brain';
import { speakText, stopSpeaking } from '../utils/audio';
import {
  buildLlamaServerCommand,
  formatBytes,
  normalizeGgufEndpoint,
} from '../utils/gguf-parser';
import { inspectGgufFile, probeGgufServer } from '../utils/gguf-client';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: TerminalSettings;
  onUpdateSettings: (newSettings: Partial<TerminalSettings>) => void;
  ggufProfiles: GgufProfile[];
  onAddGgufProfile: (profile: GgufProfile) => void;
  onDeleteGgufProfile: (id: string) => void;
  initialTab?: 'general' | 'gguf';
  onOpenLibrary?: () => void;
  onOpenGuide?: () => void;
  authToken?: string;
  onAuthExpired?: () => void;
  onOpenKeyManager?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  ggufProfiles,
  onAddGgufProfile,
  onDeleteGgufProfile,
  initialTab = 'general',
  onOpenLibrary,
  onOpenGuide,
  authToken,
  onAuthExpired,
  onOpenKeyManager,
}) => {
  const [activeTab, setActiveTab] = useState<'general' | 'gguf'>(initialTab);
  const [testingOnline, setTestingOnline] = useState(false);
  const [onlineStatus, setOnlineStatus] = useState<{
    ok: boolean;
    message: string;
    model?: string;
  } | null>(null);

  const [testingGguf, setTestingGguf] = useState(false);
  const [ggufStatus, setGgufStatus] = useState<{
    ok: boolean;
    message: string;
    models: string[];
  } | null>(null);

  const [inspectingFile, setInspectingFile] = useState(false);
  const [inspectMessage, setInspectMessage] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [testingVoice, setTestingVoice] = useState(false);
  const [voiceEngineLabel, setVoiceEngineLabel] = useState<string | null>(null);

  const ggufInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const updateGguf = (patch: Partial<TerminalSettings['gguf']>) => {
    onUpdateSettings({
      gguf: { ...settings.gguf, ...patch },
    });
  };

  const handleTestOnline = async () => {
    setTestingOnline(true);
    setOnlineStatus(null);
    try {
      const resp = await fetch('/api/test-brain', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ strongBrain: settings.strongBrain }),
      });
      if (resp.status === 401) {
        onAuthExpired?.();
        return;
      }
      const data = await resp.json();
      setOnlineStatus({
        ok: Boolean(data?.ok && data?.online),
        model: data?.model,
        message: data?.message || 'Teste concluído.',
      });
    } catch {
      setOnlineStatus({
        ok: false,
        message: 'Sem resposta do servidor. Verifique sua internet ou use GGUF local.',
      });
    } finally {
      setTestingOnline(false);
    }
  };

  const handleTestGgufServer = async () => {
    setTestingGguf(true);
    setGgufStatus(null);
    const normalized = normalizeGgufEndpoint(settings.gguf.serverUrl);
    if (normalized !== settings.gguf.serverUrl) {
      updateGguf({ serverUrl: normalized });
    }
    const res = await probeGgufServer({
      serverUrl: normalized,
      apiStyle: settings.gguf.apiStyle,
    });
    if (res.ok) {
      setGgufStatus({
        ok: true,
        models: res.models,
        message: `Online (${res.latencyMs}ms) em ${res.endpoint}.`,
      });
      if (!settings.gguf.modelName.trim() && res.models.length > 0) {
        updateGguf({ modelName: res.models[0] });
      }
    } else {
      setGgufStatus({
        ok: false,
        models: [],
        message: res.error || 'Servidor GGUF não respondeu.',
      });
    }
    setTestingGguf(false);
  };

  const handleSelectGgufFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setInspectingFile(true);
    setInspectMessage(null);
    try {
      const parsed = await inspectGgufFile(file);
      if (!parsed.ok) {
        setInspectMessage({
          ok: false,
          text: parsed.error || 'Arquivo GGUF inválido.',
        });
        return;
      }

      const profile: GgufProfile = {
        id: `gguf_${Date.now()}`,
        fileName: parsed.fileName,
        fileSize: parsed.fileSize,
        version: parsed.version || 3,
        tensorCount: parsed.tensorCount || 0,
        metadataCount: parsed.metadataCount || 0,
        architecture: parsed.architecture,
        modelName: parsed.modelName,
        sizeLabel: parsed.sizeLabel,
        quantization: parsed.quantization,
        contextLength: parsed.contextLength,
        blockCount: parsed.blockCount,
        addedAt: new Date().toLocaleString('pt-BR'),
      };

      onAddGgufProfile(profile);
      updateGguf({
        modelName: parsed.fileName,
        contextSize: parsed.contextLength
          ? Math.min(8192, Math.max(2048, parsed.contextLength))
          : settings.gguf.contextSize,
      });

      setInspectMessage({
        ok: true,
        text: `GGUF v${profile.version} lido em milissegundos: ${profile.modelName || profile.fileName} (${profile.quantization || 'quant?'}, ${formatBytes(profile.fileSize)}).`,
      });
    } catch {
      setInspectMessage({
        ok: false,
        text: 'Erro ao ler o cabeçalho do arquivo .gguf.',
      });
    } finally {
      setInspectingFile(false);
    }
  };

  const handleCopyCommand = (profile: GgufProfile) => {
    let port = 8080;
    try {
      const parsed = new URL(normalizeGgufEndpoint(settings.gguf.serverUrl));
      if (parsed.port) port = Number(parsed.port) || 8080;
    } catch {
      port = 8080;
    }
    const cmd = buildLlamaServerCommand({
      fileName: profile.fileName,
      contextSize: settings.gguf.contextSize,
      port,
    });
    navigator.clipboard.writeText(cmd);
    setCopiedId(profile.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const engineModes: Array<{ id: EngineMode; label: string; desc: string }> = [
    { id: 'auto', label: 'Auto', desc: 'Online + Web (fallback seguro)' },
    { id: 'cloud', label: 'Nuvem', desc: 'Gemini + Busca Google' },
    { id: 'gguf', label: 'GGUF Local', desc: 'llama-server / Ollama' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85">
      <div className="w-full max-w-xl bg-[#0d1219] border border-[#00ff88] rounded-xl shadow-2xl overflow-hidden text-neutral-200">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#111] border-b border-[#00ff88]/50">
          <div className="flex items-center gap-2 text-[#00ff88]">
            <Sliders className="w-4 h-4 text-[#00ff88]" />
            <h2 className="font-bold text-sm tracking-wide">CONFIGURAÇÃO DO TERMINAL NOCT V12</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar configurações"
            className="text-neutral-400 hover:text-white p-1 rounded hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 bg-[#0a0e13] border-b border-neutral-800 font-mono text-xs">
          <button
            onClick={() => setActiveTab('general')}
            className={`py-2.5 px-3 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors border-b-2 ${
              activeTab === 'general'
                ? 'border-[#00ff88] text-[#00ff88] bg-[#0f1a15]'
                : 'border-transparent text-neutral-400 hover:text-white'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>CÉREBRO & WEB</span>
          </button>
          <button
            onClick={() => setActiveTab('gguf')}
            className={`py-2.5 px-3 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors border-b-2 ${
              activeTab === 'gguf'
                ? 'border-[#00ff88] text-[#00ff88] bg-[#0f1a15]'
                : 'border-transparent text-neutral-400 hover:text-white'
            }`}
          >
            <HardDrive className="w-3.5 h-3.5" />
            <span>GGUF LOCAL ({ggufProfiles.length})</span>
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-3.5 text-xs font-mono max-h-[72vh] overflow-y-auto">
          {(onOpenLibrary || onOpenGuide || onOpenKeyManager) && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {onOpenKeyManager && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenKeyManager();
                  }}
                  className="py-2 px-3 rounded-lg bg-[#071529] border border-cyan-500/60 hover:border-[#00e5ff] text-cyan-200 font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[#00e5ff]" />
                  <span>Chave Key</span>
                </button>
              )}
              {onOpenLibrary && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenLibrary();
                  }}
                  className="py-2 px-3 rounded-lg bg-[#141821] border border-amber-500/50 hover:border-amber-400 text-amber-300 font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Dicas Prontas</span>
                </button>
              )}
              {onOpenGuide && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenGuide();
                  }}
                  className="py-2 px-3 rounded-lg bg-[#141821] border border-[#00ff88]/50 hover:border-[#00ff88] text-[#00ff88] font-bold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Como Usar</span>
                </button>
              )}
            </div>
          )}
          {activeTab === 'general' ? (
            <>
              {/* Voice Presence Profile (Single Unified Brain: NOCT RJ, LUNA MG or RESENHA NE) */}
              <div className="p-3 bg-[#151120] border border-fuchsia-700/50 rounded-lg space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-fuchsia-300">Presença &amp; Sotaque (Cérebro Único)</span>
                  <span className="text-[10px] text-pink-300">Fusão 00_48</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    onClick={() =>
                      onUpdateSettings({
                        voiceProfile: 'noct',
                        voiceRate: 1.0,
                        voicePitch: 1.0,
                      })
                    }
                    className={`p-2 rounded border text-left cursor-pointer transition-colors ${
                      settings.voiceProfile === 'noct' || !settings.voiceProfile
                        ? 'bg-[#0a1a12] border-[#00ff88] text-[#00ff88]'
                        : 'bg-black border-neutral-800 text-neutral-400 hover:text-white'
                    }`}
                  >
                    <div className="font-bold text-[11px]">NOCT RJ</div>
                    <div className="text-[9px] opacity-80">Neural • Carioca</div>
                  </button>
                  <button
                    onClick={() =>
                      onUpdateSettings({
                        voiceProfile: 'luna',
                        voiceRate: 0.98,
                        voicePitch: 1.0,
                      })
                    }
                    className={`p-2 rounded border text-left cursor-pointer transition-colors ${
                      settings.voiceProfile === 'luna'
                        ? 'bg-[#2a1226] border-pink-400 text-pink-200'
                        : 'bg-black border-neutral-800 text-neutral-400 hover:text-white'
                    }`}
                  >
                    <div className="font-bold text-[11px]">LUNA MG</div>
                    <div className="text-[9px] opacity-80">Neural • Acolhedora</div>
                  </button>
                  <button
                    onClick={() =>
                      onUpdateSettings({
                        voiceProfile: 'resenha',
                        voiceRate: 1.03,
                        voicePitch: 1.0,
                      })
                    }
                    className={`p-2 rounded border text-left cursor-pointer transition-colors ${
                      settings.voiceProfile === 'resenha'
                        ? 'bg-[#0d1d2e] border-cyan-400 text-cyan-200'
                        : 'bg-black border-neutral-800 text-neutral-400 hover:text-white'
                    }`}
                  >
                    <div className="font-bold text-[11px]">RESENHA NE</div>
                    <div className="text-[9px] opacity-80">Neural • Animado (original)</div>
                  </button>
                </div>
              </div>

              {/* Base City */}
              <div className="p-3 bg-[#111722] border border-neutral-800 rounded-lg space-y-2">
                <div className="flex items-center gap-2 text-[#00ff88] font-semibold">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Base / Cidade (Contexto Local &amp; Data Real)</span>
                </div>
                <input
                  type="text"
                  value={settings.city}
                  onChange={(e) => onUpdateSettings({ city: e.target.value })}
                  placeholder="Ex: Rio de Janeiro, RJ"
                  className="w-full bg-black border border-neutral-700 focus:border-[#00ff88] rounded px-3 py-2 text-xs text-neutral-100 outline-hidden"
                />
              </div>

              {/* Custom Instructions */}
              <div className="p-3 bg-[#111722] border border-neutral-800 rounded-lg space-y-2">
                <span className="font-semibold text-neutral-200 block">
                  Instruções Especiais do Faixa
                </span>
                <textarea
                  rows={2}
                  value={settings.customInstructions}
                  onChange={(e) => onUpdateSettings({ customInstructions: e.target.value })}
                  placeholder="Ex: Lembra sempre de me perguntar se bebi água e responder com foco leve..."
                  className="w-full bg-black border border-neutral-700 focus:border-[#00ff88] rounded px-3 py-2 text-xs text-neutral-100 outline-hidden resize-none"
                />
              </div>

              {/* Brain Mode Selector (Single Unified AI) */}
              <div className="p-3 bg-[#111722] border border-neutral-800 rounded-lg space-y-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-fuchsia-300 font-semibold">
                    <Brain className="w-3.5 h-3.5" />
                    Modo do Cérebro Único
                  </span>
                  <span className="text-[10px] text-neutral-400">1 IA leve com 5 estilos</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {BRAIN_MODES.map((m) => {
                    const selected = settings.brainMode === m.id;
                    return (
                      <button
                        key={m.id}
                        onClick={() => onUpdateSettings({ brainMode: m.id })}
                        title={m.description}
                        className={`px-2 py-1.5 rounded border text-left transition-colors cursor-pointer ${
                          selected
                            ? 'bg-fuchsia-950 border-fuchsia-400 text-fuchsia-200 font-bold'
                            : 'bg-black border-neutral-800 text-neutral-400 hover:text-white'
                        }`}
                      >
                        <div className="text-[11px]">{m.label}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Strong Brain + Connection Test */}
              <div className="p-3 bg-[#0a1a12] border border-[#00ff88]/40 rounded-lg space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-start gap-2 pr-2">
                    <Cpu className="w-4 h-4 text-[#00ff88] mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold text-[#00ff88]">Cérebro Forte (vs Rápido)</p>
                      <p className="text-[11px] text-neutral-300">
                        Prioriza modelos mais fortes para análises longas. Desligado = resposta mais leve no Android.
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => onUpdateSettings({ strongBrain: !settings.strongBrain })}
                    aria-label="Alternar Cérebro Forte"
                    className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
                      settings.strongBrain ? 'bg-[#00ff88]' : 'bg-neutral-700'
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-full bg-black transition-transform absolute top-1 ${
                        settings.strongBrain ? 'left-6' : 'left-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#00ff88]/20">
                  <button
                    onClick={handleTestOnline}
                    disabled={testingOnline}
                    className="px-3 py-1.5 rounded bg-black border border-[#00ff88]/70 hover:border-[#00ff88] text-[#00ff88] font-bold text-[11px] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {testingOnline ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Globe className="w-3.5 h-3.5" />
                    )}
                    <span>{testingOnline ? 'TESTANDO...' : 'TESTAR CONEXÃO ONLINE'}</span>
                  </button>
                  {onlineStatus && (
                    <span
                      className={`text-[11px] flex items-center gap-1 ${
                        onlineStatus.ok ? 'text-[#00ff88]' : 'text-amber-300'
                      }`}
                    >
                      {onlineStatus.ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>
                        {onlineStatus.message}
                        {onlineStatus.model ? ` [${onlineStatus.model}]` : ''}
                      </span>
                    </span>
                  )}
                </div>
              </div>

              {/* Voice Tuning */}
              <div className="p-3 bg-[#111722] border border-neutral-800 rounded-lg space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Radio className="w-4 h-4 text-cyan-400 shrink-0" />
                    <div>
                      <span className="font-semibold text-neutral-100 block">
                        Voz Neural Natural (Automática)
                      </span>
                      <span className="text-[10px] text-cyan-300/80 block">
                        Áudio humano 24kHz com fallback automático offline
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => onUpdateSettings({ speechEnabled: !settings.speechEnabled })}
                    aria-label="Alternar Voz Neural"
                    className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
                      settings.speechEnabled ? 'bg-cyan-500' : 'bg-neutral-700'
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-full bg-black transition-transform absolute top-1 ${
                        settings.speechEnabled ? 'left-6' : 'left-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <label className="space-y-1">
                    <div className="flex justify-between text-[11px] text-neutral-300">
                      <span>Ritmo (velocidade)</span>
                      <span className="text-cyan-300 font-bold">{settings.voiceRate.toFixed(2)}x</span>
                    </div>
                    <input
                      type="range"
                      min={0.85}
                      max={1.25}
                      step={0.01}
                      value={Math.min(1.25, Math.max(0.85, settings.voiceRate))}
                      onChange={(e) => onUpdateSettings({ voiceRate: parseFloat(e.target.value) })}
                      className="w-full accent-cyan-400"
                    />
                  </label>
                  <label className="space-y-1">
                    <div className="flex justify-between text-[11px] text-neutral-300">
                      <span>Tom (fallback offline)</span>
                      <span className="text-cyan-300 font-bold">{settings.voicePitch.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.90}
                      max={1.08}
                      step={0.01}
                      value={Math.min(1.08, Math.max(0.90, settings.voicePitch))}
                      onChange={(e) => onUpdateSettings({ voicePitch: parseFloat(e.target.value) })}
                      className="w-full accent-cyan-400"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    disabled={testingVoice}
                    onClick={async () => {
                      setTestingVoice(true);
                      setVoiceEngineLabel(null);
                      const sampleText =
                        settings.voiceProfile === 'luna'
                          ? 'Oi, meu bem! Tô aqui bem pertinho de você, viu? Agora a voz tá bem mais natural e suave.'
                          : settings.voiceProfile === 'resenha'
                          ? 'Eita rapaz, presta atenção! Agora sim a voz tá natural e animada, pronta pra desenrolar essa resenha contigo!'
                          : 'Fala, Faixa! Agora a voz do NOCT tá bem natural, tranquila e pronta na moral.';
                      const engine = await speakText(sampleText, {
                        rate: settings.voiceRate,
                        pitch: settings.voicePitch,
                        voiceProfile: settings.voiceProfile,
                      });
                      setVoiceEngineLabel(
                        engine === 'neural'
                          ? 'Voz neural ativa (24kHz)'
                          : engine === 'browser'
                          ? 'Fallback do navegador (offline)'
                          : null
                      );
                      setTestingVoice(false);
                    }}
                    className="px-2.5 py-1.5 rounded bg-[#071529] border border-cyan-500/60 hover:border-[#00e5ff] text-cyan-200 text-[11px] font-bold cursor-pointer flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {testingVoice && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span>{testingVoice ? 'Gerando áudio...' : 'Ouvir teste de voz'}</span>
                  </button>
                  <button
                    onClick={() => stopSpeaking()}
                    className="px-2 py-1.5 rounded bg-black border border-neutral-700 hover:border-rose-400 text-neutral-300 hover:text-rose-300 text-[11px] cursor-pointer flex items-center gap-1"
                  >
                    <Square className="w-2.5 h-2.5 fill-current" />
                    <span>Parar</span>
                  </button>
                  {voiceEngineLabel && (
                    <span className="text-[10px] text-cyan-300/90">{voiceEngineLabel}</span>
                  )}
                </div>
              </div>

              {/* Modo Liga IA Toggle */}
              <div className="flex items-center justify-between p-3 bg-[#111722] border border-neutral-800 rounded-lg">
                <div className="flex items-start gap-2.5 pr-2">
                  <Zap className="w-4 h-4 text-[#00ff88] mt-0.5 shrink-0" />
                  <div>
                    <p className="font-semibold text-[#00ff88]">Modo Liga IA (Always-On)</p>
                    <p className="text-[11px] text-neutral-400">
                      Processa todas as mensagens diretamente sem exigir o prefixo !.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => onUpdateSettings({ aiAlwaysOn: !settings.aiAlwaysOn })}
                  aria-label="Alternar Modo Liga IA"
                  className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
                    settings.aiAlwaysOn ? 'bg-[#00ff88]' : 'bg-neutral-700'
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded-full bg-black transition-transform absolute top-1 ${
                      settings.aiAlwaysOn ? 'left-6' : 'left-1'
                    }`}
                  />
                </button>
              </div>

              {/* Audio + CRT + CoT compact rows */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
                  className={`p-2.5 rounded-lg border text-left cursor-pointer transition-colors ${
                    settings.soundEnabled
                      ? 'bg-[#0f1a15] border-[#00ff88]/60 text-[#00ff88]'
                      : 'bg-[#111722] border-neutral-800 text-neutral-400'
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5 mb-1" />
                  <div className="font-bold text-[11px]">Sons Web</div>
                  <div className="text-[10px] opacity-80">{settings.soundEnabled ? 'LIGADO' : 'MUDO'}</div>
                </button>
                <button
                  onClick={() => onUpdateSettings({ crtEffect: !settings.crtEffect })}
                  className={`p-2.5 rounded-lg border text-left cursor-pointer transition-colors ${
                    settings.crtEffect
                      ? 'bg-[#0f1a15] border-[#00ff88]/60 text-[#00ff88]'
                      : 'bg-[#111722] border-neutral-800 text-neutral-400'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5 mb-1" />
                  <div className="font-bold text-[11px]">Efeito CRT</div>
                  <div className="text-[10px] opacity-80">{settings.crtEffect ? 'LIGADO' : 'OFF'}</div>
                </button>
                <button
                  onClick={() => onUpdateSettings({ autoExpandCot: !settings.autoExpandCot })}
                  className={`p-2.5 rounded-lg border text-left cursor-pointer transition-colors ${
                    settings.autoExpandCot
                      ? 'bg-purple-950/60 border-purple-500/60 text-purple-300'
                      : 'bg-[#111722] border-neutral-800 text-neutral-400'
                  }`}
                >
                  <Brain className="w-3.5 h-3.5 mb-1" />
                  <div className="font-bold text-[11px]">CoT Aberto</div>
                  <div className="text-[10px] opacity-80">{settings.autoExpandCot ? 'SIM' : 'OCULTO'}</div>
                </button>
              </div>

              {/* Quick active capabilities */}
              <div className="flex flex-wrap gap-2 text-[10px] text-neutral-300">
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-950/60 border border-rose-800/60 text-rose-300">
                  <Mic className="w-3 h-3" /> STT Voz Ativo
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-cyan-950/60 border border-cyan-800/60 text-cyan-300">
                  <FolderUp className="w-3 h-3" /> Arquivos + Imagens
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-950/60 border border-emerald-800/60 text-[#00ff88]">
                  <Shield className="w-3 h-3" /> Auto-Memória Ativa
                </span>
              </div>
            </>
          ) : (
            <>
              {/* Engine Mode Selector */}
              <div className="p-3 bg-[#111722] border border-neutral-800 rounded-lg space-y-2">
                <p className="font-semibold text-[#00ff88]">Motor de Execução (IA Única)</p>
                <div className="grid grid-cols-3 gap-2">
                  {engineModes.map((mode) => {
                    const selected = settings.gguf.engineMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        onClick={() => updateGguf({ engineMode: mode.id })}
                        className={`p-2 rounded border text-left cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[#0a1a12] border-[#00ff88] text-[#00ff88]'
                            : 'bg-black border-neutral-800 text-neutral-400 hover:text-white'
                        }`}
                      >
                        <div className="font-bold text-[11px]">{mode.label}</div>
                        <div className="text-[9px] text-neutral-400 mt-0.5 leading-tight">{mode.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Local GGUF Server Config */}
              <div className="p-3 bg-[#111722] border border-neutral-800 rounded-lg space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-neutral-100">Servidor GGUF Local (Termux / PC / LAN)</span>
                  <div className="flex rounded overflow-hidden border border-neutral-700 text-[10px]">
                    {(['openai', 'ollama'] as GgufApiStyle[]).map((style) => (
                      <button
                        key={style}
                        onClick={() => {
                          const defaultUrl =
                            style === 'ollama' ? 'http://127.0.0.1:11434' : 'http://127.0.0.1:8080';
                          const shouldSwapPort =
                            settings.gguf.serverUrl === 'http://127.0.0.1:8080' ||
                            settings.gguf.serverUrl === 'http://127.0.0.1:11434';
                          updateGguf({
                            apiStyle: style,
                            ...(shouldSwapPort ? { serverUrl: defaultUrl } : {}),
                          });
                        }}
                        className={`px-2 py-1 font-bold cursor-pointer ${
                          settings.gguf.apiStyle === style
                            ? 'bg-[#00ff88] text-black'
                            : 'bg-black text-neutral-400 hover:text-white'
                        }`}
                      >
                        {style === 'openai' ? 'llama-server' : 'Ollama'}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="block space-y-1">
                  <span className="text-[10px] text-neutral-400">URL do servidor local</span>
                  <input
                    type="text"
                    value={settings.gguf.serverUrl}
                    onChange={(e) => updateGguf({ serverUrl: e.target.value })}
                    placeholder={
                      settings.gguf.apiStyle === 'ollama'
                        ? 'http://127.0.0.1:11434'
                        : 'http://127.0.0.1:8080'
                    }
                    className="w-full bg-black border border-neutral-700 focus:border-[#00ff88] rounded px-3 py-2 text-xs text-[#00ff88] outline-hidden"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[10px] text-neutral-400">Nome do modelo</span>
                    <input
                      type="text"
                      value={settings.gguf.modelName}
                      onChange={(e) => updateGguf({ modelName: e.target.value })}
                      placeholder={
                        settings.gguf.apiStyle === 'ollama'
                          ? 'gemma3:1b'
                          : 'Qwen2.5-1.5B-Instruct-Q4_K_M.gguf'
                      }
                      className="w-full bg-black border border-neutral-700 focus:border-[#00ff88] rounded px-2.5 py-1.5 text-xs text-neutral-100 outline-hidden"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[10px] text-neutral-400">Contexto (tokens)</span>
                    <select
                      value={settings.gguf.contextSize}
                      onChange={(e) => updateGguf({ contextSize: Number(e.target.value) })}
                      className="w-full bg-black border border-neutral-700 focus:border-[#00ff88] rounded px-2.5 py-1.5 text-xs text-neutral-100 outline-hidden"
                    >
                      <option value={2048}>2048 (leve)</option>
                      <option value={4096}>4096 (padrão)</option>
                      <option value={8192}>8192 (estendido)</option>
                    </select>
                  </label>
                </div>

                {settings.gguf.engineMode === 'auto' && (
                  <label className="flex items-center gap-2 text-[11px] text-neutral-300 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={settings.gguf.preferLocalInAuto}
                      onChange={(e) => updateGguf({ preferLocalInAuto: e.target.checked })}
                      className="accent-[#00ff88]"
                    />
                    <span>No modo Auto, tentar GGUF local antes da Nuvem</span>
                  </label>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    onClick={handleTestGgufServer}
                    disabled={testingGguf}
                    className="px-3 py-1.5 rounded bg-black border border-[#00ff88]/70 hover:border-[#00ff88] text-[#00ff88] font-bold text-[11px] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {testingGguf ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <HardDrive className="w-3.5 h-3.5" />
                    )}
                    <span>{testingGguf ? 'VERIFICANDO...' : 'TESTAR SERVIDOR GGUF'}</span>
                  </button>
                  {ggufStatus && (
                    <span
                      className={`text-[11px] flex items-center gap-1 ${
                        ggufStatus.ok ? 'text-[#00ff88]' : 'text-amber-300'
                      }`}
                    >
                      {ggufStatus.ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{ggufStatus.message}</span>
                    </span>
                  )}
                </div>

                {ggufStatus?.models && ggufStatus.models.length > 0 && (
                  <div className="pt-1 space-y-1">
                    <span className="text-[10px] text-neutral-400">Modelos detectados (toque para usar):</span>
                    <div className="flex flex-wrap gap-1.5">
                      {ggufStatus.models.map((m) => (
                        <button
                          key={m}
                          onClick={() => updateGguf({ modelName: m })}
                          className={`px-2 py-0.5 rounded border text-[10px] cursor-pointer ${
                            settings.gguf.modelName === m
                              ? 'bg-[#00ff88] text-black border-[#00ff88] font-bold'
                              : 'bg-black text-emerald-300 border-emerald-800 hover:border-[#00ff88]'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Real .gguf File Inspector */}
              <div className="p-3 bg-[#0a1a12] border border-[#00ff88]/40 rounded-lg space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#00ff88]">Carregar Arquivo .GGUF (Leitor Real de Cabeçalho)</p>
                    <p className="text-[11px] text-neutral-300 mt-0.5">
                      Lê só o cabeçalho binário (sem subir GBs para a nuvem e sem travar o Android). Salva o perfil e gera o comando Termux pronto.
                    </p>
                  </div>
                </div>

                <input
                  ref={ggufInputRef}
                  type="file"
                  accept=".gguf,application/octet-stream"
                  onChange={handleSelectGgufFile}
                  className="hidden"
                />
                <button
                  onClick={() => ggufInputRef.current?.click()}
                  disabled={inspectingFile}
                  className="w-full py-2.5 px-3 rounded border border-dashed border-[#00ff88]/70 hover:border-[#00ff88] bg-black/70 text-[#00ff88] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {inspectingFile ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>{inspectingFile ? 'LENDO CABEÇALHO GGUF...' : 'SELECIONAR ARQUIVO .GGUF'}</span>
                </button>

                {inspectMessage && (
                  <div
                    className={`p-2 rounded border text-[11px] flex items-start gap-1.5 ${
                      inspectMessage.ok
                        ? 'bg-emerald-950/60 border-[#00ff88]/50 text-[#9affcb]'
                        : 'bg-rose-950/60 border-rose-500/50 text-rose-300'
                    }`}
                  >
                    {inspectMessage.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    )}
                    <span>{inspectMessage.text}</span>
                  </div>
                )}

                {ggufProfiles.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {ggufProfiles.map((p) => {
                      const isSelected = settings.gguf.modelName === p.fileName;
                      return (
                        <div
                          key={p.id}
                          className={`p-2.5 rounded border text-[11px] space-y-1.5 ${
                            isSelected
                              ? 'bg-black border-[#00ff88]'
                              : 'bg-black/70 border-neutral-800'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold text-neutral-100 truncate">
                                {p.modelName || p.fileName}
                              </div>
                              <div className="text-[10px] text-neutral-400 truncate">
                                {p.fileName}
                              </div>
                            </div>
                            <span className="text-[10px] bg-emerald-950 text-[#00ff88] border border-emerald-700 px-1.5 py-0.5 rounded font-bold shrink-0">
                              {p.quantization || `GGUF v${p.version}`}
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-neutral-300">
                            <span>Tamanho: {formatBytes(p.fileSize)}</span>
                            {p.architecture && <span>Arq: {p.architecture}</span>}
                            {p.sizeLabel && <span>Params: {p.sizeLabel}</span>}
                            {p.contextLength && <span>Ctx: {p.contextLength}</span>}
                            {p.blockCount && <span>Camadas: {p.blockCount}</span>}
                            <span>Tensores: {p.tensorCount}</span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <button
                              onClick={() => updateGguf({ modelName: p.fileName, engineMode: 'gguf' })}
                              className="px-2 py-1 rounded bg-[#00ff88] hover:bg-[#33ff9f] text-black font-bold text-[10px] cursor-pointer"
                            >
                              {isSelected && settings.gguf.engineMode === 'gguf'
                                ? 'EM USO'
                                : 'USAR ESTE GGUF'}
                            </button>
                            <button
                              onClick={() => handleCopyCommand(p)}
                              className="px-2 py-1 rounded bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 text-[10px] flex items-center gap-1 cursor-pointer"
                            >
                              {copiedId === p.id ? (
                                <Check className="w-3 h-3 text-[#00ff88]" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>{copiedId === p.id ? 'Copiado' : 'Copiar comando Termux'}</span>
                            </button>
                            <button
                              onClick={() => onDeleteGgufProfile(p.id)}
                              aria-label="Remover perfil GGUF"
                              className="ml-auto p-1 text-neutral-500 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="p-2.5 bg-black border border-neutral-800 rounded text-[10px] text-neutral-400 leading-relaxed">
                <strong className="text-neutral-200">Dica Android / Termux:</strong> rode seu{' '}
                <code>llama-server</code> localmente (ex: porta 8080) e aponte a URL acima. As chamadas GGUF vão direto do aparelho para o seu servidor local — rápido, privado e sem gastar nuvem.
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
