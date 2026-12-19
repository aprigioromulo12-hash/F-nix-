import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  FileText,
  Copy,
  Check,
  Download,
  Maximize2,
  Minimize2,
  Volume2,
  Trash2,
  Plus,
  Send,
  Loader2,
  Sparkles,
  Edit3,
  Eye,
  Type,
  FileCode,
  Share2,
} from 'lucide-react';
import { LargeTextMessage } from '../types';
import { formatTimestamp } from '../utils/noct-brain';
import { speakText } from '../utils/audio';

interface LargeTextBoxModalProps {
  isOpen: boolean;
  onClose: () => void;
  dispatches: LargeTextMessage[];
  onSaveDispatch: (dispatch: LargeTextMessage) => void;
  onDeleteDispatch: (id: string) => void;
  activeDispatchId?: string | null;
  onRequestNoctGenerate: (prompt: string) => Promise<string | null>;
  isGenerating?: boolean;
}

export const LargeTextBoxModal: React.FC<LargeTextBoxModalProps> = ({
  isOpen,
  onClose,
  dispatches,
  onSaveDispatch,
  onDeleteDispatch,
  activeDispatchId,
  onRequestNoctGenerate,
  isGenerating = false,
}) => {
  const [selectedId, setSelectedId] = useState<string>('');
  const [isEditing, setIsEditing] = useState(false);
  const [editedTitle, setEditedTitle] = useState('');
  const [editedContent, setEditedContent] = useState('');
  const [copied, setCopied] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fontSize, setFontSize] = useState<'sm' | 'base' | 'lg'>('base');
  const [noctPrompt, setNoctPrompt] = useState('');
  const [generationError, setGenerationError] = useState<string | null>(null);

  const activeDispatch = dispatches.find((d) => d.id === selectedId) || dispatches[0];

  // Sync active dispatch selection
  useEffect(() => {
    if (activeDispatchId) {
      setSelectedId(activeDispatchId);
    } else if (dispatches.length > 0 && !dispatches.some((d) => d.id === selectedId)) {
      setSelectedId(dispatches[0].id);
    }
  }, [activeDispatchId, dispatches, selectedId]);

  // Sync edited fields when active dispatch changes
  useEffect(() => {
    if (activeDispatch) {
      setEditedTitle(activeDispatch.title);
      setEditedContent(activeDispatch.content);
    } else {
      setEditedTitle('');
      setEditedContent('');
    }
    setIsEditing(false);
  }, [activeDispatch?.id]);

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isFullscreen) onClose();
      if (e.key === 'Escape' && isFullscreen) setIsFullscreen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, isFullscreen]);

  if (!isOpen) return null;

  const currentContent = isEditing ? editedContent : (activeDispatch?.content || '');
  const currentTitle = isEditing ? editedTitle : (activeDispatch?.title || 'Sem título');

  const wordCount = currentContent.trim() ? currentContent.trim().split(/\s+/).length : 0;
  const charCount = currentContent.length;
  const lineCount = currentContent ? currentContent.split('\n').length : 0;

  const handleCopy = () => {
    if (!currentContent) return;
    navigator.clipboard.writeText(currentContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!currentContent) return;
    const blob = new Blob([currentContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeTitle = (currentTitle || 'NOCT_DESPACHO')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '_')
      .slice(0, 30);
    a.download = `${safeTitle}_${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    setDownloadSuccess(true);
    setTimeout(() => setDownloadSuccess(false), 3000);
  };

  const handleSaveEdit = () => {
    if (!activeDispatch && !editedContent.trim()) return;

    const updated: LargeTextMessage = {
      id: activeDispatch?.id || `disp_${Date.now()}`,
      title: editedTitle.trim() || 'Despacho Sem Título',
      content: editedContent,
      createdAt: activeDispatch?.createdAt || formatTimestamp(),
      sender: activeDispatch?.sender || 'faixa',
      category: activeDispatch?.category || 'documento',
    };

    onSaveDispatch(updated);
    setSelectedId(updated.id);
    setIsEditing(false);
  };

  const handleCreateNew = () => {
    const newDoc: LargeTextMessage = {
      id: `disp_${Date.now()}`,
      title: `Novo Despacho #${dispatches.length + 1}`,
      content: 'Digite ou peça ao NOCT para gerar um texto grande aqui...',
      createdAt: formatTimestamp(),
      sender: 'faixa',
      category: 'documento',
    };
    onSaveDispatch(newDoc);
    setSelectedId(newDoc.id);
    setEditedTitle(newDoc.title);
    setEditedContent(newDoc.content);
    setIsEditing(true);
  };

  const handleAskNoct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noctPrompt.trim() || isGenerating) return;

    setGenerationError(null);
    try {
      const generatedText = await onRequestNoctGenerate(noctPrompt.trim());
      if (generatedText) {
        const newDoc: LargeTextMessage = {
          id: `disp_noct_${Date.now()}`,
          title: noctPrompt.trim().slice(0, 40),
          content: generatedText,
          createdAt: formatTimestamp(),
          sender: 'noct',
          category: 'relatorio',
        };
        onSaveDispatch(newDoc);
        setSelectedId(newDoc.id);
        setNoctPrompt('');
      }
    } catch (err) {
      setGenerationError((err as Error).message || 'Falha ao gerar texto grande com Noct');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/90 backdrop-blur-md font-mono text-neutral-200">
      <div
        className={`w-full bg-[#0b1016] border border-[#00ff88] rounded-xl shadow-[0_0_40px_rgba(0,255,136,0.15)] flex flex-col overflow-hidden transition-all duration-200 ${
          isFullscreen ? 'fixed inset-2 z-60 rounded-lg max-h-none h-[calc(100vh-16px)]' : 'max-w-5xl h-[88vh]'
        }`}
      >
        {/* Top Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#0e141d] border-b border-[#00ff88]/40">
          <div className="flex items-center gap-3">
            <div className="p-1.5 bg-[#00ff88]/10 border border-[#00ff88]/50 rounded text-[#00ff88]">
              <FileText className="w-5 h-5 text-[#00ff88]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-bold text-sm tracking-wide text-[#00ff88]">
                  CAIXA DE MENSAGENS FORA DO CHAT
                </h2>
                <span className="hidden sm:inline-block bg-[#16221c] text-[#00ff88] border border-[#00ff88]/60 text-[10px] px-2 py-0.5 rounded font-bold">
                  NOCT 00_48 • CANAL EXPANDIDO
                </span>
                <span className="text-[10px] text-fuchsia-300 bg-fuchsia-950/60 border border-fuchsia-700/50 px-1.5 py-0.5 rounded">
                  TEXTO GRANDE
                </span>
              </div>
              <p className="text-[11px] text-neutral-400">
                Transmissão direta de textos longos, documentos, relatórios e códigos completos do parceiro Faixa.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setIsFullscreen(!isFullscreen)}
              title={isFullscreen ? 'Sair da tela cheia' : 'Modo Tela Cheia'}
              className="p-1.5 text-neutral-400 hover:text-white rounded hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              onClick={onClose}
              title="Fechar (ESC)"
              className="p-1.5 text-neutral-400 hover:text-rose-400 rounded hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content Body: Sidebar list + Main Reader/Editor */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0">
          {/* Sidebar: Dispatches List */}
          <div className="w-full md:w-64 bg-[#080c11] border-b md:border-b-0 md:border-r border-neutral-800 flex flex-col shrink-0">
            <div className="p-2.5 border-b border-neutral-800 flex items-center justify-between">
              <span className="text-xs font-semibold text-neutral-400 uppercase tracking-wider flex items-center gap-1.5">
                <FileCode className="w-3.5 h-3.5 text-cyan-400" />
                <span>Transmissões ({dispatches.length})</span>
              </span>
              <button
                onClick={handleCreateNew}
                title="Criar novo despacho de texto"
                className="flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#002b15] hover:bg-[#004724] text-[#00ff88] border border-[#00ff88]/50 rounded cursor-pointer transition-colors"
              >
                <Plus className="w-3 h-3" />
                <span>Novo</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1.5 max-h-40 md:max-h-none">
              {dispatches.length === 0 ? (
                <div className="p-4 text-center text-neutral-500 text-xs">
                  <p>Nenhum texto grande transmitido ainda.</p>
                  <p className="mt-1 text-[10px] text-neutral-600">
                    Clique em &quot;Novo&quot; ou solicite ao Noct abaixo.
                  </p>
                </div>
              ) : (
                dispatches.map((disp) => {
                  const isSelected = disp.id === (activeDispatch?.id || selectedId);
                  return (
                    <div
                      key={disp.id}
                      onClick={() => {
                        setSelectedId(disp.id);
                        setIsEditing(false);
                      }}
                      className={`p-2.5 rounded-lg border text-xs cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-[#121c26] border-[#00ff88] text-neutral-100 shadow-sm'
                          : 'bg-[#0b0f15] border-neutral-800/80 text-neutral-400 hover:border-neutral-700 hover:text-neutral-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span
                          className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase tracking-wider ${
                            disp.sender === 'noct'
                              ? 'bg-fuchsia-950/80 text-fuchsia-300 border border-fuchsia-800/50'
                              : 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/50'
                          }`}
                        >
                          {disp.sender === 'noct' ? 'NOCT 00_48' : 'FAIXA'}
                        </span>
                        <span className="text-[10px] text-neutral-500">{disp.createdAt.split(',')[1] || disp.createdAt}</span>
                      </div>
                      <h4 className="font-semibold truncate text-[11px] text-neutral-200">
                        {disp.title || 'Sem título'}
                      </h4>
                      <p className="text-[10px] text-neutral-500 line-clamp-1 mt-0.5">
                        {disp.content.slice(0, 60)}
                      </p>
                    </div>
                  );
                })
              )}
            </div>

            {/* Quick telemetry footer in sidebar */}
            <div className="p-2 bg-[#06090d] border-t border-neutral-800 text-[10px] text-neutral-500 flex items-center justify-between">
              <span>CANAL DETERMINÍSTICO</span>
              <span className="text-[#00ff88] font-bold">100% ONLINE</span>
            </div>
          </div>

          {/* Main Area: Document Header + Toolbar + Text Area + Noct Generator Bar */}
          <div className="flex-1 flex flex-col bg-[#0d131b] overflow-hidden min-h-0">
            {/* Document Header & Controls Toolbar */}
            <div className="p-3 bg-[#0f1620] border-b border-neutral-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex-1 min-w-[200px]">
                {isEditing ? (
                  <input
                    type="text"
                    value={editedTitle}
                    onChange={(e) => setEditedTitle(e.target.value)}
                    placeholder="Título do despacho / documento..."
                    className="w-full bg-[#080d13] border border-[#00ff88] text-[#00ff88] text-xs font-bold rounded px-2.5 py-1.5 focus:outline-hidden"
                  />
                ) : (
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-neutral-100 truncate">
                      {activeDispatch?.title || 'Caixa de Mensagens Vazia'}
                    </h3>
                    {activeDispatch && (
                      <span className="text-[10px] text-neutral-500 bg-[#090e14] px-1.5 py-0.5 rounded border border-neutral-800">
                        {activeDispatch.createdAt}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Action Buttons: Copiar, Baixar, Voz, Editar/Salvar, Excluir */}
              <div className="flex items-center gap-1.5">
                {/* Font size toggle */}
                <div className="hidden sm:flex items-center bg-[#080d13] border border-neutral-700 rounded p-0.5 text-[10px]">
                  <button
                    onClick={() => setFontSize('sm')}
                    className={`px-1.5 py-0.5 rounded cursor-pointer ${fontSize === 'sm' ? 'bg-neutral-700 text-[#00ff88]' : 'text-neutral-400'}`}
                    title="Fonte pequena"
                  >
                    A-
                  </button>
                  <button
                    onClick={() => setFontSize('base')}
                    className={`px-1.5 py-0.5 rounded cursor-pointer ${fontSize === 'base' ? 'bg-neutral-700 text-[#00ff88]' : 'text-neutral-400'}`}
                    title="Fonte média"
                  >
                    A
                  </button>
                  <button
                    onClick={() => setFontSize('lg')}
                    className={`px-1.5 py-0.5 rounded cursor-pointer ${fontSize === 'lg' ? 'bg-neutral-700 text-[#00ff88]' : 'text-neutral-400'}`}
                    title="Fonte grande"
                  >
                    A+
                  </button>
                </div>

                {/* Speak button */}
                <button
                  onClick={() => speakText(currentContent)}
                  title="Ouvir texto completo com voz sintética"
                  disabled={!currentContent}
                  className="p-1.5 bg-[#141b24] hover:bg-[#1f2937] border border-neutral-700 text-fuchsia-400 rounded cursor-pointer transition-colors disabled:opacity-40"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>

                {/* Copy button */}
                <button
                  onClick={handleCopy}
                  title="Copiar todo o texto"
                  disabled={!currentContent}
                  className="flex items-center gap-1 px-2.5 py-1.5 bg-[#141b24] hover:bg-[#1f2937] border border-neutral-700 text-neutral-200 text-xs rounded cursor-pointer transition-colors disabled:opacity-40"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#00ff88]" /> : <Copy className="w-3.5 h-3.5 text-neutral-400" />}
                  <span>{copied ? 'Copiado!' : 'Copiar'}</span>
                </button>

                {/* Baixar TXT/MD */}
                <button
                  onClick={handleDownload}
                  title="Baixar arquivo de texto grande (.TXT)"
                  disabled={!currentContent}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-bold transition-all cursor-pointer border disabled:opacity-40 ${
                    downloadSuccess
                      ? 'bg-emerald-950 text-[#00ff88] border-[#00ff88]'
                      : 'bg-[#002b15] hover:bg-[#004724] text-[#00ff88] border-[#00ff88]/60 hover:border-[#00ff88]'
                  }`}
                >
                  {downloadSuccess ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#00ff88]" />
                      <span>BAIXADO!</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5" />
                      <span>BAIXAR .TXT</span>
                    </>
                  )}
                </button>

                {/* Edit / Save toggle */}
                {isEditing ? (
                  <button
                    onClick={handleSaveEdit}
                    className="flex items-center gap-1 px-3 py-1.5 bg-[#00ff88] text-black font-bold text-xs rounded cursor-pointer hover:bg-[#20ffa0] transition-colors"
                  >
                    <Check className="w-3.5 h-3.5 text-black" />
                    <span>Salvar</span>
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      if (activeDispatch) {
                        setEditedTitle(activeDispatch.title);
                        setEditedContent(activeDispatch.content);
                        setIsEditing(true);
                      }
                    }}
                    title="Editar ou anotar neste despacho"
                    disabled={!activeDispatch}
                    className="flex items-center gap-1 px-2.5 py-1.5 bg-[#141b24] hover:bg-[#1f2937] border border-neutral-700 text-neutral-200 text-xs rounded cursor-pointer transition-colors disabled:opacity-40"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Editar</span>
                  </button>
                )}

                {/* Delete button */}
                {activeDispatch && (
                  <button
                    onClick={() => {
                      if (window.confirm('Excluir este despacho de texto grande?')) {
                        onDeleteDispatch(activeDispatch.id);
                      }
                    }}
                    title="Excluir este despacho"
                    className="p-1.5 bg-[#231416] hover:bg-[#331c1f] border border-rose-900/60 text-rose-400 rounded cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Document Content View / Editor */}
            <div className="flex-1 overflow-y-auto p-4 font-mono leading-relaxed relative min-h-0">
              {isEditing ? (
                <textarea
                  value={editedContent}
                  onChange={(e) => setEditedContent(e.target.value)}
                  placeholder="Escreva seu texto grande aqui..."
                  className={`w-full h-full bg-[#070b10] border border-neutral-700 rounded-lg p-3 text-neutral-100 resize-none focus:outline-hidden focus:border-[#00ff88] font-mono leading-relaxed ${
                    fontSize === 'sm' ? 'text-xs' : fontSize === 'lg' ? 'text-base' : 'text-sm'
                  }`}
                />
              ) : (
                <div
                  className={`whitespace-pre-wrap break-words text-neutral-200 select-text ${
                    fontSize === 'sm' ? 'text-xs' : fontSize === 'lg' ? 'text-base' : 'text-sm'
                  }`}
                >
                  {currentContent ? (
                    currentContent
                  ) : (
                    <div className="text-center py-20 text-neutral-500">
                      <FileText className="w-12 h-12 mx-auto mb-3 opacity-30 text-[#00ff88]" />
                      <p className="text-sm">Nenhum conteúdo selecionado.</p>
                      <p className="text-xs text-neutral-600 mt-1">
                        Use o campo abaixo para pedir ao NOCT 00_48 que gere um texto grande fora do chat.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Document Stats Bar */}
            <div className="px-4 py-1.5 bg-[#090d13] border-t border-neutral-800 text-[11px] text-neutral-400 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span>{lineCount} linhas</span>
                <span>•</span>
                <span>{wordCount} palavras</span>
                <span>•</span>
                <span>{charCount} caracteres</span>
              </div>
              <div className="flex items-center gap-2 text-neutral-500">
                <span className="text-[#00ff88]">NOCT 00_48</span>
                <span>|</span>
                <span>Rio de Janeiro (RJ)</span>
              </div>
            </div>

            {/* Noct Direct Generation Bar (Pedir ao NOCT para gerar texto grande aqui) */}
            <form
              onSubmit={handleAskNoct}
              className="p-3 bg-[#0a0f16] border-t border-neutral-800 flex flex-col sm:flex-row gap-2"
            >
              <div className="relative flex-1">
                <input
                  type="text"
                  placeholder="Pedir ao NOCT para gerar texto grande aqui fora do chat (ex: Plano de ação detalhado, Código backend completo...)"
                  value={noctPrompt}
                  onChange={(e) => setNoctPrompt(e.target.value)}
                  disabled={isGenerating}
                  className="w-full bg-[#121922] border border-neutral-700 text-neutral-100 text-xs rounded px-3 py-2 pr-8 focus:outline-hidden focus:border-[#00ff88] disabled:opacity-50"
                />
                {noctPrompt && !isGenerating && (
                  <button
                    type="button"
                    onClick={() => setNoctPrompt('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={!noctPrompt.trim() || isGenerating}
                className="flex items-center justify-center gap-1.5 px-4 py-2 bg-gradient-to-r from-[#003d1e] to-[#005e2e] hover:from-[#005429] hover:to-[#007a3c] text-[#00ff88] border border-[#00ff88] rounded text-xs font-bold font-mono transition-all cursor-pointer disabled:opacity-40 shadow-[0_0_10px_rgba(0,255,136,0.15)] whitespace-nowrap"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00ff88]" />
                    <span>GERANDO TEXTO GRANDE...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-[#00ff88]" />
                    <span>GERAR COM NOCT</span>
                  </>
                )}
              </button>
            </form>

            {generationError && (
              <div className="px-4 py-1.5 bg-rose-950/80 border-t border-rose-800 text-rose-300 text-xs">
                {generationError}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
