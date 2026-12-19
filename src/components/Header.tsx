import React from 'react';
import {
  Terminal,
  Database,
  Trash2,
  Settings,
  Volume2,
  VolumeX,
  Radio,
  Zap,
  Sparkles,
  ExternalLink,
  FileText,
  ShieldAlert,
  HardDrive,
  KeyRound,
  LogOut,
} from 'lucide-react';
import { TerminalSettings } from '../types';

interface HeaderProps {
  memoryCount: number;
  settings: TerminalSettings;
  onUpdateSettings: (newSettings: Partial<TerminalSettings>) => void;
  onOpenMemoryModal: () => void;
  onOpenSettingsModal: () => void;
  onOpenGgufSettings: () => void;
  onOpenNucleoModal: () => void;
  onOpenLargeTextBox: () => void;
  onOpenMissionModal: () => void;
  onOpenKeyModal?: () => void;
  onLogout?: () => void;
  onClearMemory: () => void;
  isThinking: boolean;
  isListening?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  memoryCount,
  settings,
  onUpdateSettings,
  onOpenMemoryModal,
  onOpenSettingsModal,
  onOpenGgufSettings,
  onOpenNucleoModal,
  onOpenLargeTextBox,
  onOpenMissionModal,
  onOpenKeyModal,
  onLogout,
  onClearMemory,
  isThinking,
  isListening,
}) => {
  const handleOpenStandaloneWindow = () => {
    // "Em uma janela nova"
    window.open(window.location.href, '_blank', 'noopener,noreferrer');
  };

  return (
    <header className="bg-[#111111] border border-[#00ff88] px-3 sm:px-4 py-2 text-xs font-mono flex flex-wrap items-center justify-between gap-2 shadow-lg sticky top-0 z-30">
      {/* Brand & Status: NOCT V12 00_48 | MEMÓRIA: X | ON V12 */}
      <div className="flex items-center gap-2 sm:gap-3">
        <div className="flex items-center gap-1.5">
          <Terminal className="w-4 h-4 text-[#00ff88]" />
          <span className="font-bold tracking-wider text-[#00ff88] text-sm">
            NOCT V12 00_48
          </span>
        </div>

        {/* Carioca RJ Partner Tag (Nascido em 03/10/2026) */}
        <div className="hidden lg:flex items-center gap-1 bg-[#161226] text-fuchsia-300 border border-fuchsia-700/60 px-2 py-0.5 rounded text-[10px] font-bold">
          <span>PARCEIRO LEAL RJ • 03/10/2026 🤝</span>
        </div>

        <span className="text-neutral-500">|</span>
        <div className="text-[#00ff88] flex items-center gap-1">
          <span>MEMÓRIA:</span>
          <span className="font-bold underline text-sm">{memoryCount}</span>
        </div>
        <span className="text-neutral-500">|</span>
        <div className="flex items-center gap-1.5">
          <span
            className={`w-2 h-2 rounded-full ${
              isThinking
                ? 'bg-amber-400 animate-ping'
                : 'bg-[#00ff88] shadow-[0_0_8px_#00ff88]'
            }`}
          />
          <span className="text-[#00ff88] font-bold">
            {isThinking ? 'PENSANDO...' : 'ON V12'}
          </span>
        </div>

        {/* Listening indicator badge */}
        {isListening && (
          <span className="hidden md:inline-flex items-center gap-1 bg-rose-950 text-rose-300 border border-rose-500/60 px-2 py-0.5 rounded text-[10px] animate-pulse">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping" />
            OUVINDO VOZ...
          </span>
        )}
      </div>

      {/* Action Buttons: NÚCLEO NOVO, MODO LIGA IA, MEM, LIMPAR, sound, speech, settings */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        {/* NÚCLEO NOVO Button */}
        <button
          onClick={onOpenNucleoModal}
          title="Abrir o Núcleo Novo: Biblioteca Cósmica & Raciocínio Vivo"
          className="px-2.5 py-1 bg-gradient-to-r from-purple-950/90 to-fuchsia-950/90 hover:from-purple-900 hover:to-fuchsia-900 text-fuchsia-200 border border-fuchsia-500/70 rounded text-xs font-mono font-bold transition-all cursor-pointer flex items-center gap-1 shadow-[0_0_10px_rgba(217,70,239,0.25)]"
        >
          <Sparkles className="w-3.5 h-3.5 text-fuchsia-400 animate-spin" style={{ animationDuration: '8s' }} />
          <span>NÚCLEO NOVO</span>
        </button>

        {/* CAIXA DE MENSAGENS FORA DO CHAT (Texto Grande) */}
        <button
          onClick={onOpenLargeTextBox}
          title="Caixa de Mensagens para Noct poder enviar texto grande fora do chat"
          className="px-2.5 py-1 bg-[#0b1622] hover:bg-[#122235] text-cyan-300 border border-cyan-600/70 rounded text-xs font-mono font-bold transition-all cursor-pointer flex items-center gap-1 shadow-[0_0_8px_rgba(6,182,212,0.2)]"
        >
          <FileText className="w-3.5 h-3.5 text-cyan-400" />
          <span>CAIXA DE TEXTO</span>
        </button>

        {/* AUTONOMIA - Missões Táticas 5 Fases */}
        <button
          onClick={onOpenMissionModal}
          title="Abrir Motor de Autonomia (Missões em 5 fases com NOCT único)"
          className="px-2.5 py-1 bg-[#1f1708] hover:bg-[#2f230b] text-amber-300 border border-amber-500/70 rounded text-xs font-mono font-bold transition-all cursor-pointer flex items-center gap-1 shadow-[0_0_8px_rgba(245,158,11,0.2)]"
        >
          <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
          <span>AUTONOMIA</span>
        </button>

        {/* GGUF Local quick button */}
        <button
          onClick={onOpenGgufSettings}
          title="Configurar modelo GGUF local (llama-server / Ollama) ou inspecionar arquivo .gguf"
          className={`px-2.5 py-1 rounded text-xs font-mono font-bold transition-all cursor-pointer flex items-center gap-1 border ${
            settings.gguf.engineMode === 'gguf'
              ? 'bg-[#10261b] text-[#00ff88] border-[#00ff88]'
              : 'bg-[#111722] text-emerald-300 border-emerald-700/60 hover:border-[#00ff88]'
          }`}
        >
          <HardDrive className="w-3.5 h-3.5" />
          <span>
            {settings.gguf.engineMode === 'gguf'
              ? 'GGUF'
              : settings.gguf.engineMode === 'cloud'
              ? 'NUVEM'
              : 'GGUF'}
          </span>
        </button>

        {/* MODO LIGA IA Toggle */}
        <button
          onClick={() => onUpdateSettings({ aiAlwaysOn: !settings.aiAlwaysOn })}
          title={
            settings.aiAlwaysOn
              ? 'Modo Liga IA ATIVO: Todos os comandos vão direto para o Cérebro IA sem precisar digitar ! no início.'
              : 'Modo Gatilho: Exige prefixo ! para consultar o cérebro. Clique para LIGAR IA direta.'
          }
          className={`px-2.5 py-1 rounded text-xs font-mono font-bold transition-all cursor-pointer flex items-center gap-1 border ${
            settings.aiAlwaysOn
              ? 'bg-[#003318] text-[#00ff88] border-[#00ff88] shadow-[0_0_10px_rgba(0,255,136,0.25)]'
              : 'bg-black text-neutral-400 border-neutral-700 hover:text-white'
          }`}
        >
          <Zap className={`w-3.5 h-3.5 ${settings.aiAlwaysOn ? 'text-[#00ff88]' : 'text-neutral-500'}`} />
          <span>{settings.aiAlwaysOn ? 'IA LIGADA ⚡' : 'LIGA IA'}</span>
        </button>

        {/* MEM button */}
        <button
          onClick={onOpenMemoryModal}
          title="Ver memória viva e baixar .JSON"
          className="px-2.5 py-1 bg-black text-[#00ff88] border border-[#555555] hover:border-[#00ff88] rounded text-xs font-mono transition-colors cursor-pointer flex items-center gap-1"
        >
          <Database className="w-3 h-3" />
          <span>MEM</span>
        </button>

        {/* LIMPAR button */}
        <button
          onClick={onClearMemory}
          title="Apagar tudo 00_48"
          className="px-2.5 py-1 bg-black text-rose-400 border border-[#555555] hover:border-rose-400 rounded text-xs font-mono transition-colors cursor-pointer flex items-center gap-1"
        >
          <Trash2 className="w-3 h-3" />
          <span>LIMPAR</span>
        </button>

        {/* Sound Toggle */}
        <button
          onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
          title={settings.soundEnabled ? 'Sons ativados' : 'Sons silenciados'}
          className="p-1.5 text-neutral-400 hover:text-[#00ff88] rounded hover:bg-neutral-900 transition-colors cursor-pointer"
          aria-label={settings.soundEnabled ? 'Desativar som' : 'Ativar som'}
        >
          {settings.soundEnabled ? (
            <Volume2 className="w-3.5 h-3.5 text-[#00ff88]" />
          ) : (
            <VolumeX className="w-3.5 h-3.5 text-neutral-500" />
          )}
        </button>

        {/* Speech (TTS) Toggle */}
        <button
          onClick={() => onUpdateSettings({ speechEnabled: !settings.speechEnabled })}
          title={settings.speechEnabled ? 'Voz sintética ligada' : 'Voz sintética desligada'}
          className="p-1.5 text-neutral-400 hover:text-fuchsia-400 rounded hover:bg-neutral-900 transition-colors cursor-pointer"
          aria-label="Alternar leitura de voz sintética"
        >
          <Radio
            className={`w-3.5 h-3.5 ${
              settings.speechEnabled ? 'text-fuchsia-400 animate-pulse' : 'text-neutral-500'
            }`}
          />
        </button>

        {/* Em uma janela nova button */}
        <button
          onClick={handleOpenStandaloneWindow}
          title="Abrir aplicativo em uma Janela Nova"
          className="p-1.5 text-neutral-400 hover:text-cyan-300 rounded hover:bg-neutral-900 transition-colors cursor-pointer"
          aria-label="Abrir em uma janela nova"
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </button>

        {/* Owner Key Connection button */}
        {onOpenKeyModal && (
          <button
            onClick={onOpenKeyModal}
            title="Conexão de Chaves Key (Dono)"
            className="px-2 py-1 bg-[#071529] hover:bg-[#0d2442] text-cyan-200 border border-cyan-500/60 hover:border-[#00e5ff] rounded text-xs font-mono font-bold transition-colors cursor-pointer flex items-center gap-1"
            aria-label="Gerenciar Chaves Key"
          >
            <KeyRound className="w-3.5 h-3.5 text-[#00e5ff]" />
            <span className="hidden sm:inline">CHAVE</span>
          </button>
        )}

        {/* Settings modal */}
        <button
          onClick={onOpenSettingsModal}
          title="Configurações do terminal"
          className="p-1.5 text-neutral-400 hover:text-white rounded hover:bg-neutral-900 transition-colors cursor-pointer"
          aria-label="Configurações"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>

        {/* Lock / Logout */}
        {onLogout && (
          <button
            onClick={onLogout}
            title="Bloquear acesso e voltar para a validação da Chave Key"
            className="p-1.5 text-slate-400 hover:text-rose-300 rounded hover:bg-rose-950/50 transition-colors cursor-pointer"
            aria-label="Bloquear e sair"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </header>
  );
};
