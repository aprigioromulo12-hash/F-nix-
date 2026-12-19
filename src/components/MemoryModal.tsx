import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Search,
  Trash2,
  Download,
  Upload,
  Plus,
  Database,
  AlertTriangle,
  Star,
  Tag,
  Check,
} from 'lucide-react';
import { MemoryItem } from '../types';
import { filterMemories, formatTimestamp } from '../utils/noct-brain';

interface MemoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  memories: MemoryItem[];
  onAddMemory: (texto: string, tag?: MemoryItem['tag']) => void;
  onDeleteMemory: (id: string) => void;
  onTogglePin: (id: string) => void;
  onClearAll: () => void;
  onImportMemories: (newMemories: MemoryItem[]) => void;
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return <>{text}</>;
  const tokens = query
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  if (tokens.length === 0) return <>{text}</>;

  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  try {
    const regex = new RegExp(`(${escaped})`, 'gi');
    const parts = text.split(regex);
    return (
      <>
        {parts.map((part, i) => {
          const norm = part.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
          const isMatch = tokens.some((t) => norm === t.toLowerCase());
          return isMatch ? (
            <mark key={i} className="bg-emerald-500/30 text-[#00ff88] font-semibold px-0.5 rounded-xs">
              {part}
            </mark>
          ) : (
            part
          );
        })}
      </>
    );
  } catch {
    return <>{text}</>;
  }
}

export const MemoryModal: React.FC<MemoryModalProps> = ({
  isOpen,
  onClose,
  memories,
  onAddMemory,
  onDeleteMemory,
  onTogglePin,
  onClearAll,
  onImportMemories,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('todos');
  const [newFact, setNewFact] = useState('');
  const [newTag, setNewTag] = useState<MemoryItem['tag']>('fato');
  const [confirmClear, setConfirmClear] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Auto-focus search bar when opening modal
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  let filtered = filterMemories(memories, searchTerm);
  if (selectedTag !== 'todos') {
    filtered = filtered.filter((m) => m.tag === selectedTag);
  }

  // Sort pinned first, then chronological
  filtered = [...filtered].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFact.trim()) return;
    onAddMemory(newFact.trim(), newTag);
    setNewFact('');
  };

  const handleDownloadJSON = () => {
    const exportPayload = {
      sistema: 'NOCT V12 - 00_48 CÉREBRO REAL (NÚCLEO NOVO)',
      geradoEm: formatTimestamp(),
      totalRegistros: memories.length,
      memoria: memories,
    };
    const dataStr =
      'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(exportPayload, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `NOCT_V12_MEMORIAS_00_48_${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();

    setDownloadSuccess(true);
    setTimeout(() => setDownloadSuccess(false), 3000);
  };

  const handleDownloadCSV = () => {
    const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ['Indice', 'Data/Hora', 'Tag', 'Prioritaria', 'Conteudo'].map(esc).join(','),
      ...memories.map((m, idx) =>
        [idx + 1, m.data, m.tag || 'geral', m.pinned ? 'SIM' : 'NAO', m.texto]
          .map(esc)
          .join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NOCT_LUNA_MEMORIAS_00_48_${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        const memoryArray = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.memoria)
          ? parsed.memoria
          : null;

        if (Array.isArray(memoryArray)) {
          const validated: MemoryItem[] = memoryArray.map((item, idx) => ({
            id: item.id || `imp_${Date.now()}_${idx}`,
            texto: typeof item.texto === 'string' ? item.texto : String(item),
            data: item.data || formatTimestamp(),
            tag: item.tag || 'geral',
            pinned: Boolean(item.pinned),
          }));
          onImportMemories(validated);
        } else {
          alert('Arquivo JSON não possui formato de memória válido.');
        }
      } catch (err) {
        alert('Falha ao importar JSON: ' + (err as Error).message);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const tags = [
    { id: 'todos', label: 'Todos' },
    { id: 'fato', label: 'Fatos' },
    { id: 'estrategia', label: 'Estratégia' },
    { id: 'codigo', label: 'Código' },
    { id: 'psicologia', label: 'Psicologia' },
    { id: 'blindagem', label: 'Blindagem' },
    { id: 'nucleo', label: 'Núcleo' },
    { id: 'geral', label: 'Geral' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm font-mono">
      <div className="w-full max-w-2xl bg-[#0c1117] border border-[#00ff88] rounded-xl shadow-2xl flex flex-col max-h-[85vh] overflow-hidden text-neutral-200">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#111] border-b border-[#00ff88]/50">
          <div className="flex items-center gap-2.5 text-[#00ff88]">
            <Database className="w-5 h-5 text-[#00ff88]" />
            <div>
              <h2 className="font-bold text-sm tracking-wide flex items-center gap-2">
                <span>MEMÓRIA LUNA+NOCT (00_48)</span>
                <span className="text-[10px] bg-black text-[#00ff88] border border-[#00ff88]/60 px-2 py-0.5 rounded font-bold">
                  {memories.length} registros
                </span>
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-white p-1 rounded hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action bar: Search + Baixar JSON button + Import + Clear */}
        <div className="p-3 border-b border-neutral-800 flex flex-wrap items-center gap-2 bg-[#090d12]">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Pesquisar memórias em tempo real..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-[#131922] border border-neutral-700 text-neutral-100 text-xs rounded pl-8 pr-8 py-1.5 focus:outline-hidden focus:border-[#00ff88]"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  searchInputRef.current?.focus();
                }}
                title="Limpar pesquisa"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white p-0.5 rounded cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Quick badge showing search count */}
          {searchTerm.trim() && (
            <span className="text-[11px] bg-[#0d1e16] border border-[#00ff88]/40 text-[#00ff88] px-2 py-1 rounded font-semibold whitespace-nowrap">
              {filtered.length} {filtered.length === 1 ? 'encontrada' : 'encontradas'}
            </span>
          )}

          <div className="flex items-center gap-1.5">
            {/* Dedicated prominent button to download memories in a JSON file */}
            <button
              onClick={handleDownloadJSON}
              title="Baixar todas as memórias em arquivo .JSON"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold font-mono transition-all cursor-pointer border ${
                downloadSuccess
                  ? 'bg-emerald-900/80 text-[#00ff88] border-[#00ff88]'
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
                  <span>BAIXAR MEMÓRIAS (.JSON)</span>
                </>
              )}
            </button>

            <button
              onClick={handleDownloadCSV}
              title="Exportar memórias em planilha CSV"
              className="flex items-center gap-1 bg-[#141b24] hover:bg-[#1f2937] border border-emerald-700/60 text-emerald-300 text-xs px-2.5 py-1.5 rounded cursor-pointer transition-colors font-bold"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>

            <label
              title="Importar memórias de um arquivo .JSON"
              className="flex items-center gap-1 bg-[#141b24] hover:bg-[#1f2937] border border-neutral-700 text-neutral-200 text-xs px-2.5 py-1.5 rounded cursor-pointer transition-colors"
            >
              <Upload className="w-3.5 h-3.5 text-fuchsia-400" />
              <span>Importar</span>
              <input type="file" accept=".json" onChange={handleImport} className="hidden" />
            </label>

            {confirmClear ? (
              <div className="flex items-center gap-1 bg-rose-950 border border-rose-600 px-2 py-1 rounded">
                <AlertTriangle className="w-3 h-3 text-rose-400" />
                <span className="text-[10px] text-rose-300">Apagar?</span>
                <button
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="bg-rose-600 text-white text-[10px] px-1.5 py-0.5 rounded font-bold cursor-pointer hover:bg-rose-500"
                >
                  Sim
                </button>
                <button
                  onClick={() => setConfirmClear(false)}
                  className="text-neutral-400 text-[10px] px-1 hover:text-white"
                >
                  Não
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmClear(true)}
                title="Apagar toda a memória viva"
                className="flex items-center gap-1 bg-[#231416] hover:bg-[#331c1f] border border-rose-900/60 text-rose-300 text-xs px-2 py-1.5 rounded cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                <span>Limpar</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter tags bar */}
        <div className="px-3 py-1.5 bg-[#0e131b] border-b border-neutral-800 flex items-center gap-1 overflow-x-auto text-[11px] no-scrollbar">
          <Tag className="w-3 h-3 text-neutral-500 shrink-0 mr-1" />
          {tags.map((t) => (
            <button
              key={t.id}
              onClick={() => setSelectedTag(t.id)}
              className={`px-2 py-0.5 rounded-full whitespace-nowrap cursor-pointer transition-colors ${
                selectedTag === t.id
                  ? 'bg-emerald-500/20 text-[#00ff88] border border-emerald-500/50 font-semibold'
                  : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Add manual fact form */}
        <form onSubmit={handleAdd} className="p-3 bg-[#111720] border-b border-neutral-800 flex gap-2">
          <input
            type="text"
            placeholder="Gravar fato ou diretriz no Núcleo Novo..."
            value={newFact}
            onChange={(e) => setNewFact(e.target.value)}
            className="flex-1 bg-[#090d12] border border-neutral-700 text-neutral-100 text-xs rounded px-3 py-1.5 focus:outline-hidden focus:border-[#00ff88]"
          />
          <select
            value={newTag}
            onChange={(e) => setNewTag(e.target.value as MemoryItem['tag'])}
            className="bg-[#090d12] border border-neutral-700 text-neutral-300 text-xs rounded px-2 py-1.5"
          >
            <option value="fato">Fato</option>
            <option value="estrategia">Estratégia</option>
            <option value="codigo">Código</option>
            <option value="psicologia">Psicologia</option>
            <option value="blindagem">Blindagem</option>
            <option value="nucleo">Núcleo</option>
            <option value="geral">Geral</option>
          </select>
          <button
            type="submit"
            className="flex items-center gap-1 bg-[#000] hover:bg-[#111] border border-[#00ff88] text-[#00ff88] text-xs px-3 py-1.5 rounded font-semibold cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Gravar</span>
          </button>
        </form>

        {/* Memory list */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
          {filtered.length === 0 ? (
            <div className="text-center py-10 text-neutral-500">
              <Database className="w-8 h-8 mx-auto mb-2 opacity-30 text-[#00ff88]" />
              {searchTerm.trim() ? (
                <>
                  <p className="text-neutral-300 font-semibold">
                    Nenhuma memória encontrada para &ldquo;{searchTerm}&rdquo;
                  </p>
                  <p className="text-[11px] text-neutral-500 mt-1">
                    Verifique os termos ou limpe o filtro de busca.
                  </p>
                  <button
                    onClick={() => {
                      setSearchTerm('');
                      searchInputRef.current?.focus();
                    }}
                    className="mt-3 inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-neutral-900 hover:bg-neutral-800 text-[#00ff88] border border-neutral-700 rounded cursor-pointer transition-colors"
                  >
                    <X className="w-3 h-3" />
                    <span>Limpar filtro</span>
                  </button>
                </>
              ) : (
                <>
                  <p>MEMÓRIA (0) vazia.</p>
                  <p className="text-[11px] text-neutral-600 mt-1">
                    Converse com o NOCT para registrar sinapses no Núcleo Novo.
                  </p>
                </>
              )}
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className={`p-3 rounded-lg border flex items-start justify-between gap-3 group transition-all ${
                  item.pinned
                    ? 'bg-[#141d27] border-amber-500/40 shadow-xs'
                    : 'bg-[#0f151e] border-neutral-800/80 hover:border-[#00ff88]/40'
                }`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 text-[10px] text-neutral-400 mb-1">
                    <span className="text-[#00ff88] font-semibold">[{item.data}]</span>
                    {item.tag && (
                      <span className="bg-[#192230] text-cyan-300 px-1.5 py-0.5 rounded text-[9px] border border-cyan-800/40 uppercase font-bold">
                        {item.tag}
                      </span>
                    )}
                    {item.pinned && (
                      <span className="text-amber-400 font-bold flex items-center gap-1 text-[9px]">
                        <Star className="w-2.5 h-2.5 fill-amber-400" /> PRIORITÁRIA
                      </span>
                    )}
                  </div>
                  <p className="text-neutral-200 whitespace-pre-wrap break-words leading-relaxed text-xs sm:text-sm">
                    <HighlightedText text={item.texto} query={searchTerm} />
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {/* Pin button */}
                  <button
                    onClick={() => onTogglePin(item.id)}
                    title={item.pinned ? 'Remover prioridade' : 'Fixar prioridade'}
                    className={`p-1.5 rounded transition-colors cursor-pointer ${
                      item.pinned
                        ? 'text-amber-400 hover:text-amber-300'
                        : 'text-neutral-600 hover:text-amber-400 opacity-60 group-hover:opacity-100'
                    }`}
                  >
                    <Star className={`w-3.5 h-3.5 ${item.pinned ? 'fill-amber-400' : ''}`} />
                  </button>

                  <button
                    onClick={() => onDeleteMemory(item.id)}
                    title="Excluir este registro"
                    className="opacity-40 group-hover:opacity-100 text-neutral-500 hover:text-rose-400 p-1.5 rounded transition-all cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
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
