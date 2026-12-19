import { BrainMode } from '../types';

export type LibraryCategoryId = 'todas' | 'dia_a_dia' | 'planos' | 'pesquisa' | 'codigo' | 'mensagens';

export interface LibraryCategory {
  id: LibraryCategoryId;
  label: string;
}

export interface LibraryTip {
  id: string;
  category: Exclude<LibraryCategoryId, 'todas'>;
  title: string;
  prompt: string;
  brainMode?: BrainMode;
}

export const LIBRARY_CATEGORIES: LibraryCategory[] = [
  { id: 'todas', label: 'Todas' },
  { id: 'dia_a_dia', label: 'Dia a Dia' },
  { id: 'planos', label: 'Planos' },
  { id: 'pesquisa', label: 'Pesquisa Web' },
  { id: 'codigo', label: 'Código & GGUF' },
  { id: 'mensagens', label: 'Mensagens' },
];

export const LIBRARY_TIPS: LibraryTip[] = [
  {
    id: 'dia-resumo-rotina',
    category: 'dia_a_dia',
    title: 'Organizar meu dia hoje',
    prompt: 'Me ajude a organizar meu dia de hoje em 3 prioridades claras e fáceis de cumprir:',
    brainMode: 'direto',
  },
  {
    id: 'dia-lista-compras',
    category: 'dia_a_dia',
    title: 'Lista de compras econômica',
    prompt: 'Monte uma lista de compras semanal econômica e prática para casa com estimativa simples:',
    brainMode: 'direto',
  },
  {
    id: 'dia-explicar-simples',
    category: 'dia_a_dia',
    title: 'Explicar como para iniciante',
    prompt: 'Me explique passo a passo, bem simples e sem termos difíceis, como funciona:',
    brainMode: 'pedagogico',
  },
  {
    id: 'plano-123',
    category: 'planos',
    title: 'Plano rápido 1, 2, 3',
    prompt: 'Monte um plano estratégico direto em 3 passos acionáveis hoje para:',
    brainMode: 'estrategia',
  },
  {
    id: 'plano-decisao',
    category: 'planos',
    title: 'Prós e contras antes de decidir',
    prompt: 'Analise com sinceridade os prós, contras e o melhor caminho entre essas opções:',
    brainMode: 'bussola',
  },
  {
    id: 'plano-financas',
    category: 'planos',
    title: 'Ajustar orçamento do mês',
    prompt: 'Me ajude a dividir minha renda mensal de forma simples para economizar sem passar aperto:',
    brainMode: 'estrategia',
  },
  {
    id: 'pesquisa-resumir-link',
    category: 'pesquisa',
    title: 'Ler e resumir um link',
    prompt: 'Leia esse link e resuma os pontos mais importantes em português claro: ',
    brainMode: 'direto',
  },
  {
    id: 'pesquisa-verificar-fato',
    category: 'pesquisa',
    title: 'Checar informação atual',
    prompt: 'Pesquise na web com fontes confiáveis e me diga o que está confirmado hoje sobre:',
    brainMode: 'bussola',
  },
  {
    id: 'pesquisa-comparar',
    category: 'pesquisa',
    title: 'Comparar produtos / preços',
    prompt: 'Compare as melhores opções custo-benefício atualmente no Brasil para:',
    brainMode: 'bussola',
  },
  {
    id: 'codigo-debug',
    category: 'codigo',
    title: 'Achar e corrigir erro no código',
    prompt: 'Analise esse erro, explique a causa em uma frase e me entregue o código corrigido:',
    brainMode: 'codigo',
  },
  {
    id: 'codigo-termux-gguf',
    category: 'codigo',
    title: 'Comando Termux para GGUF',
    prompt: 'Me passe o comando otimizado para rodar um modelo GGUF leve no llama-server pelo Termux no Android (arm64).',
    brainMode: 'codigo',
  },
  {
    id: 'codigo-android-webview',
    category: 'codigo',
    title: 'Revisar Android / Gradle',
    prompt: 'Revise essa configuração Kotlin/Gradle para Android 15 e aponte melhorias para deixar o APK mais leve:',
    brainMode: 'codigo',
  },
  {
    id: 'msg-whatsapp',
    category: 'mensagens',
    title: 'Mensagem educada no WhatsApp',
    prompt: 'Escreva uma mensagem curta, educada e direta para eu enviar no WhatsApp sobre:',
    brainMode: 'direto',
  },
  {
    id: 'msg-cobranca',
    category: 'mensagens',
    title: 'Responder com firmeza e respeito',
    prompt: 'Escreva uma resposta firme, clara e respeitosa para resolver essa situação sem briga:',
    brainMode: 'bussola',
  },
  {
    id: 'msg-anuncio',
    category: 'mensagens',
    title: 'Texto pronto para venda / anúncio',
    prompt: 'Crie um anúncio curto e chamativo para vender isso rápido e com clareza:',
    brainMode: 'direto',
  },
];

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function filterLibraryTips(
  category: LibraryCategoryId,
  query: string
): LibraryTip[] {
  const q = normalize(query.trim());
  return LIBRARY_TIPS.filter((tip) => {
    if (category !== 'todas' && tip.category !== category) {
      return false;
    }
    if (!q) return true;
    return (
      normalize(tip.title).includes(q) || normalize(tip.prompt).includes(q)
    );
  });
}
