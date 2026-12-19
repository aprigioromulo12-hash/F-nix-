import React from 'react';
import {
  X,
  HelpCircle,
  Globe,
  Database,
  Mic,
  HardDrive,
  ShieldAlert,
  ShieldCheck,
  BookOpen,
} from 'lucide-react';

interface ComoUsarModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenLibrary: () => void;
  onOpenGguf: () => void;
}

const GUIDE_ITEMS = [
  {
    icon: Globe,
    color: 'text-[#00ff88]',
    title: '1. Conversa + Web Verificada',
    desc: 'Mande sua pergunta direto ou cole um link para resumir. Quando a busca web estiver disponível, os links verificados aparecem abaixo da resposta.',
  },
  {
    icon: Database,
    color: 'text-cyan-300',
    title: '2. Memória Viva Automática',
    desc: 'Escreva "anota: ..." ou "lembra: ..." no chat para fixar um fato importante. No botão MEMÓRIA você busca, fixa e exporta tudo em JSON ou CSV.',
  },
  {
    icon: Mic,
    color: 'text-pink-300',
    title: '3. Voz & Presença Única',
    desc: 'Um toque na barra alterna o jeito de falar entre NOCT RJ (direto) e LUNA MG (acolhedora) usando o mesmo cérebro e a mesma memória.',
  },
  {
    icon: ShieldAlert,
    color: 'text-amber-300',
    title: '4. Terminal Autônomo (5 Fases no Chat)',
    desc: 'Ative o botão AUTÔNOMO na barra (ou digite /auto seu objetivo) para rodar as 5 fases direto no chat com barra de progresso, artefatos copiáveis e botão PARAR.',
  },
  {
    icon: HardDrive,
    color: 'text-emerald-300',
    title: '5. GGUF Local (Termux / Ollama)',
    desc: 'No botão GGUF você pode ler o cabeçalho de um arquivo .gguf sem subir GBs para a nuvem, copiar o comando do llama-server e conectar direto em 127.0.0.1.',
  },
];

export const ComoUsarModal: React.FC<ComoUsarModalProps> = ({
  isOpen,
  onClose,
  onOpenLibrary,
  onOpenGguf,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85">
      <div className="w-full max-w-xl bg-[#0d1219] border border-[#00ff88]/70 rounded-xl shadow-2xl overflow-hidden text-neutral-200 font-mono">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#141821] border-b border-[#00ff88]/40">
          <div className="flex items-center gap-2 text-[#00ff88]">
            <HelpCircle className="w-4 h-4" />
            <h2 className="font-bold text-sm tracking-wide">COMO USAR (GUIA RÁPIDO)</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar guia"
            className="text-neutral-400 hover:text-white p-1 rounded hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-2.5 max-h-[68vh] overflow-y-auto text-xs">
          {GUIDE_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="p-3 bg-[#141821] border border-neutral-800 rounded-lg flex items-start gap-2.5"
              >
                <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${item.color}`} />
                <div className="space-y-0.5">
                  <div className={`font-bold ${item.color}`}>{item.title}</div>
                  <p className="text-[11px] text-neutral-300 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            );
          })}

          <div className="p-3 bg-[#0a1a12] border border-[#00ff88]/40 rounded-lg flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-[#00ff88] mt-0.5 shrink-0" />
            <p className="text-[11px] text-emerald-100 leading-relaxed">
              <strong>Segurança:</strong> você não precisa colar nenhuma chave de API no navegador ou no celular — o modo online usa o servidor configurado com proteção automática.
            </p>
          </div>
        </div>

        {/* Footer actions */}
        <div className="px-4 py-3 bg-[#0a0e13] border-t border-neutral-800 grid grid-cols-2 gap-2">
          <button
            onClick={() => {
              onClose();
              onOpenLibrary();
            }}
            className="py-2 px-3 rounded bg-[#141821] border border-amber-500/60 hover:border-amber-400 text-amber-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Dicas Prontas</span>
          </button>
          <button
            onClick={() => {
              onClose();
              onOpenGguf();
            }}
            className="py-2 px-3 rounded bg-[#0a1a12] border border-[#00ff88]/70 hover:border-[#00ff88] text-[#00ff88] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <HardDrive className="w-3.5 h-3.5" />
            <span>Configurar GGUF</span>
          </button>
        </div>
      </div>
    </div>
  );
};
