import React from 'react';
import { Target, Brain, Code2, ShieldAlert, Sparkles, HeartHandshake } from 'lucide-react';

interface QuickPromptsProps {
  onSelectPrompt: (promptText: string) => void;
  disabled?: boolean;
}

export const QuickPrompts: React.FC<QuickPromptsProps> = ({ onSelectPrompt, disabled }) => {
  const prompts = [
    {
      label: '🤝 Papo Reto Carioca RJ',
      icon: HeartHandshake,
      text: 'Fala meu irmão, me dá uma visão sincera e leal de parceiro sobre essa situação:',
      color: 'hover:border-emerald-400 hover:text-emerald-300 text-emerald-300 border-emerald-800/50 bg-[#06120b]',
    },
    {
      label: '✨ Núcleo de Raciocínio Vivo',
      icon: Sparkles,
      text: 'Acione o Núcleo de Raciocínio Vivo (Pipeline Ativo) e me entregue a decisão determinística para:',
      color: 'hover:border-fuchsia-400 hover:text-fuchsia-300 text-fuchsia-300 border-fuchsia-800/50 bg-[#120a1c]',
    },
    {
      label: '⚡ Código de Alta Performance',
      icon: Code2,
      text: 'Escreva um código limpo e direto sem enrolação para:',
      color: 'hover:border-cyan-400 hover:text-cyan-300 text-cyan-200 border-cyan-800/50 bg-black',
    },
    {
      label: '🎯 Plano Tático 1, 2, 3',
      icon: Target,
      text: 'Monte um plano estratégico 1, 2, 3 acionável agora para:',
      color: 'hover:border-[#00ff88] hover:text-[#00ff88] text-emerald-300 border-emerald-800/50 bg-black',
    },
    {
      label: '🛡️ Blindagem do Faixa',
      icon: ShieldAlert,
      text: 'Como blindar o foco e eliminar distrações para vencer:',
      color: 'hover:border-rose-400 hover:text-rose-300 text-rose-200 border-rose-800/50 bg-black',
    },
    {
      label: '📍 Coordenadas M3 e3',
      icon: Target,
      text: 'coordenadas M3 e3',
      color: 'hover:border-[#00ff88] hover:text-[#00ff88] text-[#00ff88] border-[#00ff88]/60 bg-[#002412]',
    },
    {
      label: '🧠 Psicologia Jung/Freud sem Caô',
      icon: Brain,
      text: 'Analise com Jung/Freud direto e cru a seguinte situação:',
      color: 'hover:border-purple-400 hover:text-purple-300 text-purple-200 border-purple-800/50 bg-black',
    },
  ];

  return (
    <div className="flex items-center gap-1.5 overflow-x-auto py-1 px-1 text-[11px] font-mono no-scrollbar">
      <span className="text-neutral-500 text-[10px] uppercase font-bold tracking-wider shrink-0 mr-1 hidden sm:inline">
        Atalhos:
      </span>
      {prompts.map((p, i) => {
        const Icon = p.icon;
        return (
          <button
            key={i}
            disabled={disabled}
            onClick={() => onSelectPrompt(p.text)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded border transition-all whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${p.color}`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{p.label}</span>
          </button>
        );
      })}
    </div>
  );
};
