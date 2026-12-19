import React, { useMemo, useState } from 'react';
import { X, BookOpen, Search, Send, CornerDownLeft } from 'lucide-react';
import {
  filterLibraryTips,
  LIBRARY_CATEGORIES,
  LibraryCategoryId,
  LibraryTip,
} from '../data/prompt-library';
import { BrainMode } from '../types';

interface DicasProntasModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUsePrompt: (text: string, brainMode?: BrainMode) => void;
  onSendPrompt: (text: string, brainMode?: BrainMode) => void;
}

export const DicasProntasModal: React.FC<DicasProntasModalProps> = ({
  isOpen,
  onClose,
  onUsePrompt,
  onSendPrompt,
}) => {
  const [category, setCategory] = useState<LibraryCategoryId>('todas');
  const [query, setQuery] = useState('');

  const tips = useMemo(() => filterLibraryTips(category, query), [category, query]);

  if (!isOpen) return null;

  const handleUse = (tip: LibraryTip) => {
    onUsePrompt(tip.prompt, tip.brainMode);
    onClose();
  };

  const handleSend = (tip: LibraryTip) => {
    onSendPrompt(tip.prompt, tip.brainMode);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85">
      <div className="w-full max-w-2xl bg-[#0d1219] border border-amber-400/70 rounded-xl shadow-2xl overflow-hidden text-neutral-200 font-mono">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#141821] border-b border-amber-500/40">
          <div className="flex items-center gap-2 text-amber-300">
            <BookOpen className="w-4 h-4" />
            <h2 className="font-bold text-sm tracking-wide">DICAS PRONTAS</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar dicas prontas"
            className="text-neutral-400 hover:text-white p-1 rounded hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Categories */}
        <div className="p-3 bg-[#0a0e13] border-b border-neutral-800 space-y-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar dica (ex: compras, Termux, WhatsApp, código)..."
              className="w-full bg-black border border-neutral-700 focus:border-amber-400 rounded pl-9 pr-3 py-2 text-xs text-neutral-100 outline-hidden"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-[11px]">
            {LIBRARY_CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setCategory(cat.id)}
                  className={`px-2.5 py-1 rounded border shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-amber-400 text-black border-amber-300 font-bold'
                      : 'bg-[#141821] text-neutral-300 border-neutral-800 hover:border-amber-500/60'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tips List */}
        <div className="p-3 sm:p-4 max-h-[62vh] overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {tips.length === 0 ? (
            <div className="col-span-full py-10 text-center text-xs text-neutral-400">
              Nenhuma dica encontrada para essa busca.
            </div>
          ) : (
            tips.map((tip) => (
              <div
                key={tip.id}
                className="p-3 bg-[#141821] border border-neutral-800 hover:border-amber-500/50 rounded-lg flex flex-col justify-between gap-2.5 transition-colors"
              >
                <div className="space-y-1">
                  <div className="text-xs font-bold text-amber-200">{tip.title}</div>
                  <p className="text-[11px] text-neutral-300 leading-relaxed">{tip.prompt}</p>
                </div>

                <div className="flex items-center gap-2 pt-1 border-t border-neutral-800/80">
                  <button
                    onClick={() => handleUse(tip)}
                    className="flex-1 py-1.5 px-2 rounded bg-black border border-neutral-700 hover:border-amber-400 text-neutral-200 hover:text-amber-200 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <CornerDownLeft className="w-3 h-3" />
                    <span>PREENCHER</span>
                  </button>
                  <button
                    onClick={() => handleSend(tip)}
                    className="py-1.5 px-2.5 rounded bg-[#00ff88] hover:bg-[#33ff9f] text-black text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Send className="w-3 h-3" />
                    <span>ENVIAR</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
