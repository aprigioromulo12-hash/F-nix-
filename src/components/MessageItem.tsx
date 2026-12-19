import React, { useState } from 'react';
import {
  Copy,
  Check,
  Volume2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Clock,
  Code as CodeIcon,
  Paperclip,
  FileText,
  FileCode,
  Image as ImageIcon,
  Maximize2,
  ExternalLink,
  Globe,
} from 'lucide-react';
import { Message, FileAttachment } from '../types';
import { speakText, VoiceOptions } from '../utils/audio';
import { getBrainModeOption } from '../utils/noct-brain';
import { InlineMissionCard } from './InlineMissionCard';

interface MessageItemProps {
  message: Message;
  autoExpandCot: boolean;
  voiceOptions?: VoiceOptions;
  onOpenLargeTextBox?: (content: string, title?: string) => void;
  onStopMission?: () => void;
  onSaveMissionMemory?: (summary: string) => void;
  onOpenMissionModal?: () => void;
}

function CodeSnippet({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopyCode = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-2 rounded border border-neutral-800 bg-black overflow-hidden text-xs font-mono">
      <div className="flex items-center justify-between px-3 py-1 bg-[#111] border-b border-neutral-800 text-neutral-400">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#00ff88]">
          <CodeIcon className="w-3.5 h-3.5" />
          {language}
        </span>
        <button
          onClick={handleCopyCode}
          className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white transition-colors cursor-pointer"
        >
          {copied ? <Check className="w-3 h-3 text-[#00ff88]" /> : <Copy className="w-3 h-3 text-neutral-400" />}
          <span>{copied ? 'Copiado' : 'Copiar'}</span>
        </button>
      </div>
      <pre className="p-2.5 overflow-x-auto text-[#e0e0e0] leading-relaxed font-mono text-[12px]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function FilePill({ file }: { file: FileAttachment }) {
  const isImage = file.type.startsWith('image/');
  const isCode =
    file.name.endsWith('.js') ||
    file.name.endsWith('.ts') ||
    file.name.endsWith('.tsx') ||
    file.name.endsWith('.py') ||
    file.name.endsWith('.html') ||
    file.name.endsWith('.css') ||
    file.name.endsWith('.json');

  return (
    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0a1219] border border-cyan-800/60 text-cyan-200 text-xs font-mono my-1">
      {isImage ? (
        <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
      ) : isCode ? (
        <FileCode className="w-3.5 h-3.5 text-[#00ff88]" />
      ) : (
        <FileText className="w-3.5 h-3.5 text-amber-400" />
      )}
      <span className="font-semibold truncate max-w-[200px]">{file.name}</span>
      <span className="text-[10px] text-neutral-400">({(file.size / 1024).toFixed(1)} KB)</span>
      {isImage && file.dataUrl && (
        <img
          src={file.dataUrl}
          alt={file.name}
          className="w-5 h-5 object-cover rounded border border-neutral-700 ml-1"
        />
      )}
    </div>
  );
}

function FormattedContent({ text }: { text: string }) {
  const codeBlockRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = codeBlockRegex.exec(text)) !== null) {
    const textBefore = text.slice(lastIndex, match.index);
    if (textBefore) {
      parts.push(
        <span key={`txt_${lastIndex}`} className="whitespace-pre-wrap">
          {textBefore}
        </span>
      );
    }

    const language = match[1] || 'code';
    const codeContent = match[2];
    parts.push(
      <CodeSnippet key={`code_${match.index}`} language={language} code={codeContent} />
    );

    lastIndex = match.index + match[0].length;
  }

  const remainingText = text.slice(lastIndex);
  if (remainingText) {
    parts.push(
      <span key={`txt_${lastIndex}`} className="whitespace-pre-wrap">
        {remainingText}
      </span>
    );
  }

  return <div>{parts}</div>;
}

export const MessageItem: React.FC<MessageItemProps> = ({
  message,
  autoExpandCot,
  voiceOptions,
  onOpenLargeTextBox,
  onStopMission,
  onSaveMissionMemory,
  onOpenMissionModal,
}) => {
  const [copied, setCopied] = useState(false);
  const [isCotOpen, setIsCotOpen] = useState(autoExpandCot);

  const handleCopy = () => {
    navigator.clipboard.writeText(message.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSpeak = () => {
    speakText(message.text, voiceOptions);
  };

  // Faixa message matching original: background:#1a2a1a;border-left:3px solid #00ff88;text-align:right
  if (message.type === 'faixa') {
    return (
      <div className="my-2 p-2.5 rounded bg-[#1a2a1a] border-l-4 border-l-[#00ff88] text-right font-mono text-sm shadow-sm">
        <div className="flex items-center justify-end gap-2 text-[10px] text-[#00ff88] mb-1">
          <span className="font-bold tracking-wider">[FAIXA]</span>
          <span className="text-neutral-500">{message.data}</span>
        </div>
        {message.files && message.files.length > 0 && (
          <div className="flex flex-wrap justify-end gap-1.5 mb-1.5">
            {message.files.map((f) => (
              <FilePill key={f.id} file={f} />
            ))}
          </div>
        )}
        <div className="text-neutral-100 whitespace-pre-wrap break-words">{message.text}</div>
      </div>
    );
  }

  // Error message matching original: background:#2a1a1a;border-left:3px solid #ff4444;color:#ff8888
  if (message.type === 'err') {
    return (
      <div className="my-2 p-2.5 rounded bg-[#2a1a1a] border-l-4 border-l-[#ff4444] text-[#ff8888] font-mono text-xs shadow-sm">
        <div className="flex items-center gap-2 text-[10px] text-[#ff6666] font-bold mb-1">
          <span>[ERRO]</span>
          <span className="text-neutral-500">{message.data}</span>
        </div>
        <div className="whitespace-pre-wrap break-words">{message.text}</div>
      </div>
    );
  }

  // System note message
  if (message.type === 'system') {
    return (
      <div className="my-2 p-2 rounded bg-[#111722] border-l-4 border-l-cyan-500 text-neutral-300 font-mono text-xs shadow-sm">
        <div className="flex items-center gap-2 text-[10px] text-cyan-400 mb-1">
          <span>[NOTA LOCAL]</span>
          <span className="text-neutral-500">{message.data}</span>
        </div>
        <div className="whitespace-pre-wrap break-words">{message.text}</div>
      </div>
    );
  }

  // Inline 5-phase autonomous terminal mission message
  if (message.mission) {
    return (
      <InlineMissionCard
        mission={message.mission}
        voiceOptions={voiceOptions}
        onStopMission={onStopMission}
        onSaveMissionMemory={onSaveMissionMemory}
        onOpenLargeTextBox={onOpenLargeTextBox}
        onOpenMissionModal={onOpenMissionModal}
      />
    );
  }

  // NOCT 00_48 message matching original: background:#1a1a2a;border-left:3px solid #ff00ff
  return (
    <div className="my-2 p-3 rounded bg-[#1a1a2a] border-l-4 border-l-[#ff00ff] font-mono text-sm text-[#e0e0e0] shadow-md">
      {/* Telemetry and Action bar */}
      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#ff66ff] mb-2 pb-1.5 border-b border-[#ff00ff]/20">
        <div className="flex items-center gap-2">
          <span className="font-bold tracking-wider text-[#ff00ff]">
            LUNA+NOCT [00_48]
          </span>
          {message.modelUsed && (
            <span className="text-[10px] text-neutral-400 flex items-center gap-1">
              <Cpu className="w-3 h-3 text-cyan-400" />
              {message.modelUsed}
            </span>
          )}
          {message.webGrounded && (
            <span className="inline-flex items-center gap-0.5 text-[9px] font-bold bg-emerald-950 text-[#00ff88] border border-[#00ff88]/50 px-1.5 py-0.5 rounded">
              <Globe className="w-2.5 h-2.5" />
              WEB
            </span>
          )}
          {message.brainMode && message.brainMode !== 'direto' && (
            <span className="text-[9px] font-bold bg-purple-950 text-purple-300 border border-purple-700/60 px-1.5 py-0.5 rounded uppercase">
              {getBrainModeOption(message.brainMode).shortLabel}
            </span>
          )}
          {message.latencyMs !== undefined && (
            <span className="text-[10px] text-neutral-500 flex items-center gap-0.5">
              <Clock className="w-2.5 h-2.5" />
              {message.latencyMs}ms
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-neutral-400">
          <span className="text-[10px] text-neutral-500">{message.data}</span>
          {onOpenLargeTextBox && (
            <button
              onClick={() => onOpenLargeTextBox(message.text, 'Despacho NOCT 00_48')}
              title="Abrir na Caixa de Texto Grande fora do chat"
              className="p-1 hover:text-cyan-300 rounded transition-colors cursor-pointer"
              aria-label="Abrir na caixa de texto grande fora do chat"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={handleSpeak}
            title="Ouvir resposta"
            className="p-1 hover:text-[#ff00ff] rounded transition-colors cursor-pointer"
            aria-label="Ouvir resposta de voz"
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleCopy}
            title="Copiar texto"
            className="p-1 hover:text-[#00ff88] rounded transition-colors cursor-pointer"
            aria-label="Copiar texto"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[#00ff88]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Chain of Thought (3 passos) */}
      {message.cot && message.cot.length > 0 && (
        <div className="mb-2 bg-black/60 border border-[#ff00ff]/30 rounded overflow-hidden">
          <button
            onClick={() => setIsCotOpen(!isCotOpen)}
            className="w-full flex items-center justify-between px-2.5 py-1 text-xs text-[#ff99ff] hover:bg-[#ff00ff]/10 transition-colors cursor-pointer select-none"
          >
            <span className="font-semibold flex items-center gap-1.5">
              <span>🧠</span>
              <span>CoT: PENSAMENTO EM 3 PASSOS</span>
            </span>
            <span className="flex items-center gap-1 text-[10px] text-neutral-400">
              <span>{isCotOpen ? 'Ocultar' : 'Ver'}</span>
              {isCotOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </span>
          </button>

          {isCotOpen && (
            <div className="px-2.5 py-1.5 text-xs text-neutral-300 border-t border-[#ff00ff]/20 space-y-1 bg-black/80">
              {message.cot.map((step, idx) => (
                <div key={idx} className="flex gap-1.5 leading-relaxed">
                  <span className="text-[#ff00ff] font-bold select-none">▸</span>
                  <span className="text-[11px]">{step}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Message content */}
      <FormattedContent text={message.text} />

      {/* Verified web source links */}
      {message.links && message.links.length > 0 && (
        <div className="mt-2.5 pt-2 border-t border-emerald-800/40">
          <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#00ff88] mb-1.5">
            <Globe className="w-3 h-3" />
            <span>FONTES VERIFICADAS ({message.links.length})</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {message.links.map((link, idx) => {
              let host = link.title;
              try {
                host = link.title || new URL(link.url).hostname.replace(/^www\./, '');
              } catch {
                host = link.title || link.url;
              }
              return (
                <a
                  key={`${link.url}_${idx}`}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0a1c14] hover:bg-[#102d20] border border-[#00ff88]/40 hover:border-[#00ff88] text-[#9affcb] text-[10px] transition-colors max-w-[260px]"
                  title={link.url}
                >
                  <span className="truncate">{host}</span>
                  <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                </a>
              );
            })}
          </div>
        </div>
      )}

      {/* Banner to open in Large Text Box if message is long */}
      {message.text.length > 140 && onOpenLargeTextBox && (
        <div className="mt-2.5 pt-2 border-t border-[#ff00ff]/20 flex items-center justify-between">
          <span className="text-[10px] text-neutral-500">
            {message.text.length} caracteres
          </span>
          <button
            onClick={() => onOpenLargeTextBox(message.text, 'Despacho NOCT 00_48')}
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#101726] hover:bg-[#18233a] border border-cyan-800/60 hover:border-cyan-400 text-cyan-300 text-[11px] font-semibold cursor-pointer transition-colors"
          >
            <FileText className="w-3 h-3 text-cyan-400" />
            <span>Abrir na Caixa de Texto Grande fora do chat</span>
          </button>
        </div>
      )}
    </div>
  );
};
