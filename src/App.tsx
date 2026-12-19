/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Send,
  Database,
  Trash2,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  X,
  FileText,
  FileCode,
  Image as ImageIcon,
  Zap,
  Sparkles,
  ShieldAlert,
  BookOpen,
  HelpCircle,
} from 'lucide-react';
import { Header } from './components/Header';
import { MessageItem } from './components/MessageItem';
import { QuickPrompts } from './components/QuickPrompts';
import { MemoryModal } from './components/MemoryModal';
import { SettingsModal } from './components/SettingsModal';
import { NucleoModal } from './components/NucleoModal';
import { LargeTextBoxModal } from './components/LargeTextBoxModal';
import { AutonomousMissionModal } from './components/AutonomousMissionModal';
import { DicasProntasModal } from './components/DicasProntasModal';
import { ComoUsarModal } from './components/ComoUsarModal';
import { PhoenixKeyGate, AuthSessionInfo } from './components/PhoenixKeyGate';
import { OwnerKeyModal } from './components/OwnerKeyModal';
import {
  MemoryItem,
  Message,
  TerminalSettings,
  BrainResponse,
  FileAttachment,
  LargeTextMessage,
  ActiveMission,
  GgufProfile,
} from './types';
import {
  parseCommand,
  formatTimestamp,
  extractMemoryCandidate,
  extractCoTAndAnswer,
  buildSystemPrompt,
  BRAIN_MODES,
  calculateCompanionState,
  normalizeSearchText,
} from './utils/noct-brain';
import { inspectGgufFile, callGgufChat } from './utils/gguf-client';
import { formatBytes } from './utils/gguf-parser';
import { MISSION_PHASES, parseAutonomousCommand } from './utils/noct-missions';
import { MissionStepResult } from './types';
import {
  playKeyClick,
  playTransmitSound,
  playReceiveSound,
  playAlertSound,
  speakText,
  stopSpeaking,
  setAudioAuth,
  createSpeechRecognizer,
  SpeechRecognitionWrapper,
  isSpeechRecognitionSupported,
} from './utils/audio';

const STORAGE_MEM_KEY = 'NOCT_MEM_V12';
const STORAGE_SETTINGS_KEY = 'NOCT_SETTINGS_V12';
const STORAGE_LARGE_TEXT_KEY = 'NOCT_LARGE_TEXT_V12';
const STORAGE_MISSIONS_KEY = 'NOCT_MISSIONS_V12';
const STORAGE_GGUF_KEY = 'NOCT_GGUF_V12';

const DEFAULT_DISPATCHES: LargeTextMessage[] = [
  {
    id: 'disp_noct_diretriz',
    title: 'DIRETRIZ TÁTICA DE BLINDAGEM NOCT 00_48',
    content: `================================================================================
             NOCT 00_48 - TRANSMISSÃO EXPANDIDA FORA DO CHAT
================================================================================
AUTOR: NOCT 00_48 (LUNA+NOCT FUSÃO)
DATA DE NASCIMENTO: 03/10/2026 | ORIGEM: RIO DE JANEIRO (RJ)
STATUS: DETERMINÍSTICO (100% ONLINE) | DESTINATÁRIO: O FAIXA
================================================================================

Fala, Faixa! Papo reto e sem curva.
Esta é a sua Caixa de Mensagens Externa para envio e recebimento de textos grandes,
livre das restrições e da rolagem rápida do chat principal.

[DIRETRIZES FUNDAMENTAIS DO PARCEIRO LEAL]:
1. BLINDAGEM TOTAL:
   - Todo código, estratégia e instrução gerada pelo NOCT segue o protocolo de colapso
     da incerteza. Sem hesitação, sem enrolação e sem desculpas genéricas.
   - O que o Faixa mandar para cá é processado com 100% de determinação cognitiva.

2. FLUXO DE TEXTO GRANDE:
   - Você pode pedir para eu redigir relatórios completos, scripts inteiros, planos
     estratégicos, análises de dados e termos técnicos sem limite de caracteres.
   - Use o campo "GERAR COM NOCT" na base desta caixa ou clique em "Abrir na Caixa de
     Texto Grande" em qualquer mensagem do chat.

3. RETORNO POSITIVO GARANTIDO:
   - Toda solicitação terá suporte completo, entrega funcional e lealdade absoluta.
   - Fechamento é fechamento. Tamo junto sempre!

-- NOCT 00_48 • Cérebro Real`,
    createdAt: '03/10/2026, 00:48:00',
    sender: 'noct',
    category: 'relatorio',
  },
];

const DEFAULT_SETTINGS: TerminalSettings = {
  soundEnabled: true,
  speechEnabled: true, // "Ativa reconhecimento de voz e áudio e voz"
  crtEffect: false,
  autoExpandCot: true,
  aiAlwaysOn: true, // "Ativa modo liga ia"
  nucleoVisual: false, // Núcleo Novo - Biblioteca Cósmica Visual Mode
  city: 'Rio de Janeiro, RJ',
  brainMode: 'direto',
  strongBrain: false,
  voiceRate: 1.0,
  voicePitch: 1.0,
  voiceProfile: 'noct',
  customInstructions: '',
  autonomousMode: false,
  gguf: {
    engineMode: 'auto',
    apiStyle: 'openai',
    serverUrl: 'http://127.0.0.1:8080',
    modelName: '',
    contextSize: 4096,
    temperature: 0.4,
    preferLocalInAuto: false,
  },
};

export default function App() {
  // 1. Memory State
  const [memories, setMemories] = useState<MemoryItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_MEM_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map((m, idx) => ({
            id: m.id || `mem_${Date.now()}_${idx}`,
            texto: typeof m.texto === 'string' ? m.texto : String(m),
            data: m.data || formatTimestamp(),
            tag: m.tag || 'geral',
            pinned: Boolean(m.pinned),
          }));
        }
      }
    } catch {
      // Fallback
    }
    return [];
  });

  // 2. Settings State (deep-merge gguf defaults for backwards compatibility)
  const [settings, setSettings] = useState<TerminalSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SETTINGS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_SETTINGS,
          ...parsed,
          gguf: { ...DEFAULT_SETTINGS.gguf, ...(parsed?.gguf || {}) },
        };
      }
    } catch {
      // Fallback
    }
    return DEFAULT_SETTINGS;
  });

  // 3. Initial Stream Message with Carioca RJ brotherhood, 03/10/2026, and Núcleo Novo
  const [messages, setMessages] = useState<Message[]>(() => [
    {
      id: 'init-nucleo-00_48',
      type: 'luna',
      text: 'Fala, Faixa! Tranquilidade pura? NOCT V12 online e fechamento total contigo. Nascido em 03/10/2026 no Rio de Janeiro (RJ), parceiro leal na caminhada. NÚCLEO NOVO CONECTADO: Pipeline de Raciocínio Vivo em 100% Determinação. Modo Liga IA [ON], reconhecimento de voz e áudio [ON], e transferência de arquivos com suporte completo para retorno positivo [ON]. Manda a ordem que a gente desenrola!',
      data: formatTimestamp(),
      isCariocaPartner: true,
      pipelineActive: true,
    },
  ]);

  const [input, setInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState<FileAttachment[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const [isMemoryModalOpen, setIsMemoryModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<'general' | 'gguf'>('general');
  const [isNucleoModalOpen, setIsNucleoModalOpen] = useState(false);
  const [isLargeTextModalOpen, setIsLargeTextModalOpen] = useState(false);
  const [isMissionModalOpen, setIsMissionModalOpen] = useState(false);
  const [isLibraryModalOpen, setIsLibraryModalOpen] = useState(false);
  const [isGuideModalOpen, setIsGuideModalOpen] = useState(false);
  const [isOwnerKeyModalOpen, setIsOwnerKeyModalOpen] = useState(false);
  const [activeLargeTextId, setActiveLargeTextId] = useState<string | null>(null);
  const [isGeneratingLargeText, setIsGeneratingLargeText] = useState(false);

  // Strict in-memory authentication state (NEVER stored in localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [, setAuthSession] = useState<AuthSessionInfo | null>(null);
  const [authStatus, setAuthStatus] = useState<{
    loading: boolean;
    ownerConfigured: boolean;
    cloudKeyActive: boolean;
  }>({ loading: true, ownerConfigured: false, cloudKeyActive: false });

  // Saved GGUF model profiles (metadata only — no multi-GB weights stored)
  const [ggufProfiles, setGgufProfiles] = useState<GgufProfile[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_GGUF_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Fallback
    }
    return [];
  });

  // Autonomous missions persisted locally for Android / offline resilience
  const [missions, setMissions] = useState<ActiveMission[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_MISSIONS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Fallback
    }
    return [];
  });

  // Large text messages outside of chat state
  const [largeTextDispatches, setLargeTextDispatches] = useState<LargeTextMessage[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LARGE_TEXT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Fallback to default
    }
    return DEFAULT_DISPATCHES;
  });

  const chatScrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognizerRef = useRef<SpeechRecognitionWrapper | null>(null);
  const inlineMissionAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      inlineMissionAbortRef.current?.abort();
    };
  }, []);

  const refreshAuthStatus = async () => {
    try {
      const resp = await fetch('/api/auth/status');
      const data = await resp.json();
      setAuthStatus({
        loading: false,
        ownerConfigured: Boolean(data?.ownerConfigured),
        cloudKeyActive: Boolean(data?.cloudKeyActive),
      });
    } catch {
      setAuthStatus((prev) => ({ ...prev, loading: false }));
    }
  };

  useEffect(() => {
    refreshAuthStatus();
  }, []);

  const handleAuthExpired = () => {
    inlineMissionAbortRef.current?.abort();
    stopSpeaking();
    setAuthToken(null);
    setAuthSession(null);
    setIsOwnerKeyModalOpen(false);
    refreshAuthStatus();
  };

  const handleAuthenticated = (
    token: string,
    session: AuthSessionInfo,
    cloudKeyActive: boolean
  ) => {
    setAuthToken(token);
    setAuthSession(session);
    setAuthStatus({ loading: false, ownerConfigured: true, cloudKeyActive });
  };

  const handleLogout = async () => {
    const token = authToken;
    inlineMissionAbortRef.current?.abort();
    stopSpeaking();
    setAuthToken(null);
    setAuthSession(null);
    setIsOwnerKeyModalOpen(false);
    if (token) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    refreshAuthStatus();
  };

  useEffect(() => {
    setAudioAuth(authToken, handleAuthExpired);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken]);

  // Auto-save memories to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_MEM_KEY, JSON.stringify(memories.slice(-500)));
    } catch (e) {
      console.error('Failed to save memories to localStorage:', e);
    }
  }, [memories]);

  // Auto-save settings to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch (e) {
      console.error('Failed to save settings:', e);
    }
  }, [settings]);

  // Auto-save large text dispatches to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LARGE_TEXT_KEY, JSON.stringify(largeTextDispatches));
    } catch (e) {
      console.error('Failed to save largeTextDispatches:', e);
    }
  }, [largeTextDispatches]);

  // Auto-save autonomous missions to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_MISSIONS_KEY, JSON.stringify(missions.slice(0, 20)));
    } catch (e) {
      console.error('Failed to save missions:', e);
    }
  }, [missions]);

  // Auto-save GGUF metadata profiles to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_GGUF_KEY, JSON.stringify(ggufProfiles.slice(0, 20)));
    } catch (e) {
      console.error('Failed to save GGUF profiles:', e);
    }
  }, [ggufProfiles]);

  const handleAddGgufProfile = (profile: GgufProfile) => {
    setGgufProfiles((prev) => {
      const filtered = prev.filter((p) => p.fileName !== profile.fileName);
      return [profile, ...filtered].slice(0, 20);
    });
  };

  const handleDeleteGgufProfile = (id: string) => {
    setGgufProfiles((prev) => prev.filter((p) => p.id !== id));
  };

  const handleSaveMission = (mission: ActiveMission) => {
    setMissions((prev) => {
      const exists = prev.some((m) => m.id === mission.id);
      if (exists) {
        return prev.map((m) => (m.id === mission.id ? mission : m));
      }
      return [mission, ...prev].slice(0, 20);
    });
  };

  const handleDeleteMission = (id: string) => {
    setMissions((prev) => prev.filter((m) => m.id !== id));
  };

  // Auto-scroll chat to bottom on new messages
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, isThinking]);

  // Focus input on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Initialize Speech Recognition
  useEffect(() => {
    if (isSpeechRecognitionSupported()) {
      recognizerRef.current = createSpeechRecognizer(
        (transcript, _isFinal) => {
          setInput((prev) => {
            const trimmed = prev.trim();
            return trimmed ? `${trimmed} ${transcript}` : transcript;
          });
        },
        (errorMsg) => {
          console.warn('Voz:', errorMsg);
          setIsListening(false);
        },
        () => {
          setIsListening(false);
        }
      );
    }

    return () => {
      recognizerRef.current?.stop();
    };
  }, []);

  const handleToggleListening = () => {
    if (!recognizerRef.current) {
      alert('Reconhecimento de voz não suportado neste navegador. Utilize Google Chrome ou Edge.');
      return;
    }

    if (isListening) {
      recognizerRef.current.stop();
      setIsListening(false);
    } else {
      recognizerRef.current.start();
      setIsListening(true);
      if (settings.soundEnabled) playKeyClick();
    }
  };

  const handleUpdateSettings = (newSettings: Partial<TerminalSettings>) => {
    setSettings((prev) => ({ ...prev, ...newSettings }));
  };

  // ---------------- File Transfer Handling ----------------
  const processFiles = async (fileList: FileList | File[]) => {
    const filesArray = Array.from(fileList);
    if (!filesArray.length) return;

    if (settings.soundEnabled) playKeyClick();

    for (const file of filesArray) {
      // Intercept .gguf files: parse binary header only (fast & safe for multi-GB models on Android)
      if (file.name.toLowerCase().endsWith('.gguf')) {
        try {
          const parsed = await inspectGgufFile(file);
          if (!parsed.ok) {
            setMessages((prev) => [
              ...prev,
              {
                id: `err_gguf_${Date.now()}`,
                type: 'err',
                text: `Arquivo "${file.name}" não parece um GGUF válido: ${parsed.error}`,
                data: formatTimestamp(),
              },
            ]);
          } else {
            const profile: GgufProfile = {
              id: `gguf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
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
              addedAt: formatTimestamp(),
            };
            handleAddGgufProfile(profile);
            setSettings((prev) => ({
              ...prev,
              gguf: { ...prev.gguf, modelName: parsed.fileName },
            }));
            setMessages((prev) => [
              ...prev,
              {
                id: `sys_gguf_${Date.now()}`,
                type: 'system',
                text: `Modelo GGUF carregado no perfil: ${profile.modelName || profile.fileName} (${profile.quantization || `v${profile.version}`}, ${formatBytes(profile.fileSize)}${profile.architecture ? `, arq: ${profile.architecture}` : ''}${profile.contextLength ? `, ctx: ${profile.contextLength}` : ''}). Abra o botão GGUF no topo para testar o servidor ou copiar o comando Termux.`,
                data: formatTimestamp(),
              },
            ]);
            if (settings.soundEnabled) playReceiveSound();
          }
        } catch {
          setMessages((prev) => [
            ...prev,
            {
              id: `err_gguf_${Date.now()}`,
              type: 'err',
              text: `Falha ao ler cabeçalho de "${file.name}".`,
              data: formatTimestamp(),
            },
          ]);
        }
        continue;
      }

      const reader = new FileReader();
      const isTextOrCode =
        file.type.startsWith('text/') ||
        file.name.endsWith('.js') ||
        file.name.endsWith('.ts') ||
        file.name.endsWith('.tsx') ||
        file.name.endsWith('.py') ||
        file.name.endsWith('.json') ||
        file.name.endsWith('.html') ||
        file.name.endsWith('.css') ||
        file.name.endsWith('.csv') ||
        file.name.endsWith('.md') ||
        file.name.endsWith('.txt');

      if (isTextOrCode) {
        reader.onload = (e) => {
          const text = e.target?.result as string;
          const newAtt: FileAttachment = {
            id: `file_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            name: file.name,
            type: file.type || 'text/plain',
            size: file.size,
            textContent: text,
          };
          setAttachedFiles((prev) => [...prev, newAtt]);
        };
        reader.readAsText(file);
      } else {
        // Read as Data URL (images, documents, PDFs)
        reader.onload = (e) => {
          const dataUrl = e.target?.result as string;
          const newAtt: FileAttachment = {
            id: `file_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            name: file.name,
            type: file.type || 'application/octet-stream',
            size: file.size,
            dataUrl,
          };
          setAttachedFiles((prev) => [...prev, newAtt]);
        };
        reader.readAsDataURL(file);
      }
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      processFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handleRemoveAttachedFile = (id: string) => {
    setAttachedFiles((prev) => prev.filter((f) => f.id !== id));
  };

  // Drag and Drop
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files) {
      processFiles(e.dataTransfer.files);
    }
  };

  // Memory management actions
  const handleAddMemory = (texto: string, tag: MemoryItem['tag'] = 'fato') => {
    const newItem: MemoryItem = {
      id: `mem_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      texto,
      data: formatTimestamp(),
      tag,
      pinned: false,
    };
    setMemories((prev) => [...prev, newItem]);
    if (settings.soundEnabled) playReceiveSound();
  };

  const handleDeleteMemory = (id: string) => {
    setMemories((prev) => prev.filter((m) => m.id !== id));
  };

  const handleTogglePin = (id: string) => {
    setMemories((prev) =>
      prev.map((m) => (m.id === id ? { ...m, pinned: !m.pinned } : m))
    );
  };

  const handleClearMemory = () => {
    if (window.confirm('Apagar tudo 00_48?')) {
      setMemories([]);
      localStorage.removeItem(STORAGE_MEM_KEY);
      const clearMsg: Message = {
        id: `sys_${Date.now()}`,
        type: 'luna',
        text: 'Memória do Núcleo Novo apagada.',
        data: formatTimestamp(),
      };
      setMessages((prev) => [...prev, clearMsg]);
      if (settings.soundEnabled) playAlertSound();
    }
  };

  const handleImportMemories = (newMemories: MemoryItem[]) => {
    setMemories(newMemories);
    const importMsg: Message = {
      id: `sys_${Date.now()}`,
      type: 'luna',
      text: `MEMÓRIA LUNA+NOCT (${newMemories.length}) importada com sucesso no Núcleo Novo.`,
      data: formatTimestamp(),
    };
    setMessages((prev) => [...prev, importMsg]);
  };

  // ---------------- Large Text Box Handlers (Fora do Chat) ----------------
  const handleOpenLargeTextBox = (content?: string, title?: string) => {
    if (settings.soundEnabled) playKeyClick();

    if (content) {
      // Find if this text is already in dispatches
      const existing = largeTextDispatches.find((d) => d.content === content);
      if (existing) {
        setActiveLargeTextId(existing.id);
      } else {
        const newDoc: LargeTextMessage = {
          id: `disp_${Date.now()}`,
          title: title || (content.length > 35 ? content.slice(0, 35) + '...' : 'Despacho do NOCT'),
          content,
          createdAt: formatTimestamp(),
          sender: 'noct',
          category: 'transmissao',
        };
        setLargeTextDispatches((prev) => [newDoc, ...prev]);
        setActiveLargeTextId(newDoc.id);
      }
    } else if (largeTextDispatches.length > 0 && !activeLargeTextId) {
      setActiveLargeTextId(largeTextDispatches[0].id);
    }
    setIsLargeTextModalOpen(true);
  };

  const handleSaveDispatch = (dispatch: LargeTextMessage) => {
    setLargeTextDispatches((prev) => {
      const exists = prev.some((d) => d.id === dispatch.id);
      if (exists) {
        return prev.map((d) => (d.id === dispatch.id ? dispatch : d));
      }
      return [dispatch, ...prev];
    });
    setActiveLargeTextId(dispatch.id);
  };

  const handleDeleteDispatch = (id: string) => {
    setLargeTextDispatches((prev) => {
      const filtered = prev.filter((d) => d.id !== id);
      if (activeLargeTextId === id) {
        setActiveLargeTextId(filtered[0]?.id || null);
      }
      return filtered;
    });
  };

  const handleRequestNoctGenerate = async (promptTopic: string): Promise<string | null> => {
    setIsGeneratingLargeText(true);
    if (settings.soundEnabled) playTransmitSound();

    try {
      const specializedPrompt = `[SOLICITAÇÃO DE TEXTO GRANDE FORA DO CHAT - DIRETRIZ DO FAIXA]\nO Faixa abriu a Caixa de Mensagens Externa e quer que você redija um texto grande, completo e detalhado fora do chat sobre:\n"${promptTopic}"\n\nDiretrizes de redação:\n1. Escreva um documento aprofundado, com seções estruturadas, pontos táticos e sem cortes.\n2. Mantenha a autenticidade carioca do RJ, nascido em 03/10/2026, respeito máximo ao Faixa e precisão cirúrgica de uma IA profissional.\n3. Entregue a solução pronta para execução direta.`;

      const response = await fetch('/api/think', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          question: specializedPrompt,
          memories: memories.slice(-20),
          city: settings.city,
          brainMode: settings.brainMode,
          strongBrain: settings.strongBrain,
          voiceProfile: settings.voiceProfile,
          customInstructions: settings.customInstructions,
        }),
      });

      if (response.status === 401) {
        handleAuthExpired();
        return null;
      }

      const data: BrainResponse = await response.json();
      if (!response.ok || !data.ok) {
        throw new Error(data.error || 'Erro ao gerar texto grande no Núcleo do NOCT');
      }

      if (settings.soundEnabled) playReceiveSound();
      return data.text || 'Texto gerado com sucesso.';
    } catch (err) {
      console.error('[NOCT] Large text generation error:', err);
      throw err;
    } finally {
      setIsGeneratingLargeText(false);
    }
  };

  // Main thinking routine: supports direct local GGUF (llama-server/Ollama) + cloud /api/think with Google Search grounding
  const executeThink = async (queryText: string, filesToTransfer: FileAttachment[] = []) => {
    setIsThinking(true);
    if (settings.soundEnabled) playTransmitSound();

    const voiceOpts = {
      rate: settings.voiceRate,
      pitch: settings.voicePitch,
      voiceProfile: settings.voiceProfile,
    };

    const tryLocalGguf =
      settings.gguf.engineMode === 'gguf' ||
      (settings.gguf.engineMode === 'auto' && settings.gguf.preferLocalInAuto);

    if (tryLocalGguf) {
      try {
        const localPrompt = buildSystemPrompt(memories, queryText, filesToTransfer, {
          city: settings.city,
          brainMode: settings.brainMode,
          voiceProfile: settings.voiceProfile,
          customInstructions: settings.customInstructions,
        });
        const localRes = await callGgufChat(settings.gguf, localPrompt, queryText);
        const { cot, answer } = extractCoTAndAnswer(localRes.text);
        const localMsg: Message = {
          id: `noct_gguf_${Date.now()}`,
          type: 'luna',
          text: answer,
          data: formatTimestamp(),
          cot: cot.length > 0 ? cot : undefined,
          latencyMs: localRes.latencyMs,
          modelUsed: localRes.model,
          isCariocaPartner: true,
          pipelineActive: true,
          brainMode: settings.brainMode,
        };
        setMessages((prev) => [...prev, localMsg]);
        setMemories((prev) => [
          ...prev,
          {
            id: `mem_resp_${Date.now()}`,
            texto: answer,
            data: formatTimestamp(),
            tag: filesToTransfer.length > 0 ? 'arquivo' : 'geral',
          },
        ]);
        if (settings.soundEnabled) playReceiveSound();
        if (settings.speechEnabled) speakText(answer, voiceOpts);
        setIsThinking(false);
        return;
      } catch (err: unknown) {
        if (settings.gguf.engineMode === 'gguf') {
          setMessages((prev) => [
            ...prev,
            {
              id: `err_gguf_${Date.now()}`,
              type: 'err',
              text: `GGUF local indisponível em ${settings.gguf.serverUrl}: ${(err as Error).message}\nLigue seu llama-server/Ollama no Termux ou troque o motor para "Auto" nas Configurações.`,
              data: formatTimestamp(),
            },
          ]);
          if (settings.soundEnabled) playAlertSound();
          setIsThinking(false);
          return;
        }
        // Auto mode silently falls back to cloud /api/think
      }
    }

    try {
      const response = await fetch('/api/think', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          question: queryText,
          memories: memories.slice(-30),
          files: filesToTransfer,
          city: settings.city,
          brainMode: settings.brainMode,
          strongBrain: settings.strongBrain,
          voiceProfile: settings.voiceProfile,
          customInstructions: settings.customInstructions,
        }),
      });

      if (response.status === 401) {
        handleAuthExpired();
        return;
      }

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        const errorText = await response.text();
        throw new Error(
          `Falha de conexão com servidor (${response.status}): ${errorText.slice(0, 120)}`
        );
      }

      const data: BrainResponse = await response.json();

      if (!response.ok || !data.ok) {
        throw new Error(data.error || 'Erro no Cérebro do NOCT');
      }

      const replyText = data.text || 'Sem resposta emitida.';
      const newMsg: Message = {
        id: `noct_${Date.now()}`,
        type: 'luna',
        text: replyText,
        data: formatTimestamp(),
        cot: data.cot,
        latencyMs: data.latencyMs,
        modelUsed: data.model,
        isCariocaPartner: true,
        pipelineActive: true,
        links: data.links && data.links.length > 0 ? data.links : undefined,
        webGrounded: Boolean(data.webGrounded),
        brainMode: settings.brainMode,
      };

      setMessages((prev) => [...prev, newMsg]);

      // Save NOCT response to memory
      const memoryRecord: MemoryItem = {
        id: `mem_resp_${Date.now()}`,
        texto: replyText,
        data: formatTimestamp(),
        tag: filesToTransfer.length > 0 ? 'arquivo' : 'geral',
      };
      setMemories((prev) => [...prev, memoryRecord]);

      if (settings.soundEnabled) playReceiveSound();
      if (settings.speechEnabled) speakText(replyText, voiceOpts);
    } catch (err: unknown) {
      console.error('[NOCT V12] Error generating response:', err);
      const errMsg: Message = {
        id: `err_${Date.now()}`,
        type: 'err',
        text: `Fala, Faixa! Houve um soluço na rede: ${(err as Error).message}\nPode ficar tranquilo que o Núcleo Novo tá de pé. Tenta de novo na moral!`,
        data: formatTimestamp(),
      };
      setMessages((prev) => [...prev, errMsg]);
      if (settings.soundEnabled) playAlertSound();
    } finally {
      setIsThinking(false);
    }
  };

  const stopInlineMission = (missionId?: string) => {
    inlineMissionAbortRef.current?.abort();
    inlineMissionAbortRef.current = null;
    setIsThinking(false);
    setMessages((prev) =>
      prev.map((m) => {
        if (!m.mission) return m;
        if (missionId && m.mission.id !== missionId) return m;
        if (m.mission.status !== 'executing') return m;
        const aborted: ActiveMission = { ...m.mission, status: 'aborted' };
        handleSaveMission(aborted);
        return { ...m, mission: aborted };
      })
    );
    if (settings.soundEnabled) playAlertSound();
  };

  // Run 5-phase autonomous terminal directly inside the chat stream
  const executeInlineMission = async (
    cleanTitle: string,
    cleanTarget: string,
    cleanObjective: string
  ) => {
    inlineMissionAbortRef.current?.abort();
    const controller = new AbortController();
    inlineMissionAbortRef.current = controller;
    setIsThinking(true);
    if (settings.soundEnabled) playTransmitSound();

    const missionId = `msn_chat_${Date.now()}`;
    const msgId = `msg_${missionId}`;
    let currentMission: ActiveMission = {
      id: missionId,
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

    const missionMessage: Message = {
      id: msgId,
      type: 'luna',
      text: `Missão autônoma iniciada: ${cleanTitle}`,
      data: formatTimestamp(),
      mission: currentMission,
    };

    setMessages((prev) => [...prev, missionMessage]);
    handleSaveMission(currentMission);

    const stepLogs: { phaseNumber: number; result: MissionStepResult }[] = [];
    let failed = false;

    for (let phase = 1; phase <= 5; phase++) {
      if (controller.signal.aborted) break;
      const phaseDef = MISSION_PHASES[phase - 1];

      currentMission = { ...currentMission, currentPhase: phase };
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, mission: currentMission } : m))
      );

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
          handleAuthExpired();
          failed = true;
          break;
        }

        const data = await res.json();
        if (!res.ok || !data?.success || !data?.data) {
          throw new Error(data?.error || `Falha na Fase ${phase}`);
        }

        const stepResult: MissionStepResult = data.data;
        stepLogs.push({ phaseNumber: phase, result: stepResult });

        currentMission = {
          ...currentMission,
          currentPhase: phase,
          status: phase === 5 ? 'completed' : 'executing',
          steps: currentMission.steps.map((s) =>
            s.phaseNumber === phase
              ? {
                  ...s,
                  result: stepResult,
                  timestamp: new Date().toLocaleTimeString('pt-BR'),
                }
              : s
          ),
        };

        setMessages((prev) =>
          prev.map((m) => (m.id === msgId ? { ...m, mission: currentMission } : m))
        );
        handleSaveMission(currentMission);
        if (settings.soundEnabled) playReceiveSound();
      } catch (err: unknown) {
        if ((err as Error)?.name === 'AbortError') break;
        failed = true;
        currentMission = { ...currentMission, status: 'error' };
        setMessages((prev) =>
          prev.map((m) => (m.id === msgId ? { ...m, mission: currentMission } : m))
        );
        handleSaveMission(currentMission);
        setMessages((prev) => [
          ...prev,
          {
            id: `err_msn_${Date.now()}`,
            type: 'err',
            text: `Erro na missão autônoma (Fase ${phase}): ${(err as Error)?.message || 'falha de rede'}`,
            data: formatTimestamp(),
          },
        ]);
        if (settings.soundEnabled) playAlertSound();
        break;
      }
    }

    inlineMissionAbortRef.current = null;
    setIsThinking(false);

    if (!failed && !controller.signal.aborted) {
      const lastSummary = stepLogs[stepLogs.length - 1]?.result?.intelSummary;
      if (lastSummary && settings.speechEnabled) {
        speakText(lastSummary, {
          rate: settings.voiceRate,
          pitch: settings.voicePitch,
          voiceProfile: settings.voiceProfile,
        });
      }
    }
  };

  // Submit handler
  const handleSend = async (rawInput?: string) => {
    const textToSend = (rawInput !== undefined ? rawInput : input).trim();
    const currentFiles = [...attachedFiles];

    if ((!textToSend && currentFiles.length === 0) || isThinking) return;

    if (settings.soundEnabled) playKeyClick();

    // If microphone is actively recording, stop it
    if (isListening && recognizerRef.current) {
      recognizerRef.current.stop();
      setIsListening(false);
    }

    const timestamp = formatTimestamp();
    const effectiveText =
      textToSend ||
      (currentFiles.length > 0
        ? `Analise os ${currentFiles.length} arquivos transferidos e me dê a solução e retorno positivo completo.`
        : '');
    const parsed = parseCommand(effectiveText, settings.aiAlwaysOn);

    // 1. Add Faixa message to stream with attached files
    const userMessage: Message = {
      id: `user_${Date.now()}`,
      type: 'faixa',
      text: effectiveText,
      data: timestamp,
      files: currentFiles.length > 0 ? currentFiles : undefined,
    };
    setMessages((prev) => [...prev, userMessage]);

    // 2. Persist to Memory + Smart Auto-Memory Extraction (from JavisBrain.kt)
    const memoryCandidate = extractMemoryCandidate(effectiveText);
    const alreadyExists =
      memoryCandidate &&
      memories.some(
        (m) => normalizeSearchText(m.texto) === normalizeSearchText(memoryCandidate)
      );

    const newMemoryItem: MemoryItem = {
      id: `mem_user_${Date.now()}`,
      texto:
        currentFiles.length > 0
          ? `${effectiveText} [Arquivos: ${currentFiles.map((f) => f.name).join(', ')}]`
          : effectiveText,
      data: timestamp,
      tag: currentFiles.length > 0 ? 'arquivo' : 'geral',
    };

    if (memoryCandidate && !alreadyExists) {
      const pinnedFact: MemoryItem = {
        id: `mem_auto_${Date.now()}`,
        texto: memoryCandidate,
        data: timestamp,
        tag: 'fato',
        pinned: true,
      };
      setMemories((prev) => [...prev, newMemoryItem, pinnedFact]);
      setMessages((prev) => [
        ...prev,
        {
          id: `sys_mem_${Date.now()}`,
          type: 'system',
          text: `Fato fixado automaticamente na memória: "${memoryCandidate}"`,
          data: timestamp,
        },
      ]);
    } else {
      setMemories((prev) => [...prev, newMemoryItem]);
    }

    // 3. Clear input & attached files
    setInput('');
    setAttachedFiles([]);

    // 4. Route inline autonomous terminal vs normal AI chat vs local note
    const autoCmd = parseAutonomousCommand(effectiveText, settings.autonomousMode);
    if (autoCmd.isAutonomous) {
      await executeInlineMission(autoCmd.title, autoCmd.target, autoCmd.objective);
      return;
    }

    const cleanedChatText = effectiveText.replace(/^(?:\/chat|!chat)\b[:\s-]*/i, '').trim() || effectiveText;

    if (parsed.isAI || currentFiles.length > 0) {
      await executeThink(parsed.query || cleanedChatText, currentFiles);
    } else {
      const noteMessage: Message = {
        id: `note_${Date.now()}`,
        type: 'luna',
        text: 'Guardado local na memória. Use! pra IA com memória ou clique em LIGA IA no topo.',
        data: timestamp,
        isNoteOnly: true,
      };
      setMessages((prev) => [...prev, noteMessage]);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleShowMemInChat = () => {
    if (!memories.length) {
      setMessages((prev) => [
        ...prev,
        {
          id: `mem_view_${Date.now()}`,
          type: 'luna',
          text: 'MEMÓRIA (0) vazia',
          data: formatTimestamp(),
        },
      ]);
      return;
    }
    const txt =
      'MEMÓRIA LUNA+NOCT (' +
      memories.length +
      '):\n' +
      memories
        .slice(-30)
        .map((m) => m.data + ' - ' + m.texto)
        .join('\n');
    setMessages((prev) => [
      ...prev,
      {
        id: `mem_view_${Date.now()}`,
        type: 'luna',
        text: txt,
        data: formatTimestamp(),
      },
    ]);
  };

  if (authStatus.loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#050a14] text-cyan-200 font-mono">
        <Loader2 className="w-7 h-7 animate-spin text-[#00e5ff]" />
        <p className="text-xs tracking-widest uppercase">Verificando acesso Fênix...</p>
      </div>
    );
  }

  if (!authToken) {
    return (
      <PhoenixKeyGate
        ownerConfigured={authStatus.ownerConfigured}
        cloudKeyActive={authStatus.cloudKeyActive}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <div
      className={`min-h-screen flex flex-col bg-[#0a0e13] text-[#e0e0e0] font-mono selection:bg-fuchsia-500/30 selection:text-white p-2.5 sm:p-3 relative ${
        settings.crtEffect ? 'crt-overlay' : ''
      }`}
    >
      {/* Optional Cosmic Library visual background when active */}
      {settings.nucleoVisual && (
        <div
          className="fixed inset-0 pointer-events-none z-0 opacity-15 bg-cover bg-center transition-opacity duration-1000"
          style={{
            backgroundImage: `url('/assets/aistudio/IMG-20261028-WA8374_377e59e9_377e59e9_377e59e9.jpg')`,
          }}
        />
      )}

      {/* 1. Terminal HUD Header */}
      <Header
        memoryCount={memories.length}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onOpenMemoryModal={() => setIsMemoryModalOpen(true)}
        onOpenSettingsModal={() => {
          setSettingsInitialTab('general');
          setIsSettingsModalOpen(true);
        }}
        onOpenGgufSettings={() => {
          setSettingsInitialTab('gguf');
          setIsSettingsModalOpen(true);
        }}
        onOpenNucleoModal={() => setIsNucleoModalOpen(true)}
        onOpenLargeTextBox={() => handleOpenLargeTextBox()}
        onOpenMissionModal={() => setIsMissionModalOpen(true)}
        onOpenKeyModal={() => setIsOwnerKeyModalOpen(true)}
        onLogout={handleLogout}
        onClearMemory={handleClearMemory}
        isThinking={isThinking}
        isListening={isListening}
      />

      {/* 2. Main Terminal Chat Body with Drag & Drop */}
      <main
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className="flex-1 w-full mx-auto flex flex-col min-h-0 my-2.5 relative z-10"
      >
        {isDragging && (
          <div className="absolute inset-0 z-20 bg-black/85 border-2 border-dashed border-[#00ff88] flex flex-col items-center justify-center gap-2 pointer-events-none rounded">
            <Paperclip className="w-10 h-10 text-[#00ff88] animate-bounce" />
            <p className="text-[#00ff88] text-base font-bold">
              Solte seus arquivos aqui para transferir ao Núcleo Novo
            </p>
            <p className="text-xs text-neutral-400">
              Imagens, códigos, PDFs, documentos • Suporte completo e retorno positivo para o Faixa
            </p>
          </div>
        )}

        <div
          id="chat"
          ref={chatScrollRef}
          className="flex-1 bg-[#0f1419]/95 border border-[#333333] rounded-sm p-2.5 sm:p-3 overflow-y-auto min-h-[58vh] max-h-[66vh] shadow-inner font-mono relative backdrop-blur-xs"
        >
          {messages.map((msg) => (
            <MessageItem
              key={msg.id}
              message={msg}
              autoExpandCot={settings.autoExpandCot}
              voiceOptions={{
                rate: settings.voiceRate,
                pitch: settings.voicePitch,
                voiceProfile: settings.voiceProfile,
              }}
              onOpenLargeTextBox={handleOpenLargeTextBox}
              onStopMission={() => stopInlineMission(msg.mission?.id)}
              onSaveMissionMemory={(summary) => handleAddMemory(summary, 'estrategia')}
              onOpenMissionModal={() => setIsMissionModalOpen(true)}
            />
          ))}

          {/* Thinking indicator with Núcleo Novo live pipeline status */}
          {isThinking && !messages.some((m) => m.mission?.status === 'executing') && (
            <div className="my-2 p-3 rounded bg-gradient-to-r from-[#170e24] via-[#0e1620] to-[#0a1810] border-l-4 border-l-fuchsia-500 border border-fuchsia-500/40 text-fuchsia-200 text-xs flex items-center justify-between gap-3 animate-pulse">
              <div className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-fuchsia-400" />
                <div>
                  <span className="font-bold text-fuchsia-300">
                    {settings.gguf.engineMode === 'gguf'
                      ? '🧠 GGUF LOCAL PROCESSANDO...'
                      : '🧠 NÚCLEO DE RACIOCÍNIO VIVO: EXECUÇÃO CONTÍNUA (PIPELINE ATIVO)'}
                  </span>
                  <p className="text-[10px] text-neutral-400">
                    {settings.voiceProfile === 'luna'
                      ? 'Luna Mineira • Coração + Memória + Web Verificada'
                      : settings.voiceProfile === 'resenha'
                      ? 'Resenha NE (Original) • Humor Leve + Web Verificada'
                      : 'Percepção Dinâmica • Web Verificada • Decisão Determinística Carioca RJ'}
                  </p>
                </div>
              </div>
              <span className="text-[10px] bg-fuchsia-950 text-fuchsia-300 border border-fuchsia-700 px-2 py-0.5 rounded font-bold">
                100% DETERMINAÇÃO
              </span>
            </div>
          )}
        </div>

        {/* 2b. Compact Unified Brain Mode & Presence Switcher (one-tap on Android) */}
        {(() => {
          const companion = calculateCompanionState(memories);
          return (
            <div className="mt-1.5 flex items-center gap-1.5 overflow-x-auto pb-0.5 text-[10px] font-mono">
              <button
                onClick={() =>
                  handleUpdateSettings(
                    settings.voiceProfile === 'noct'
                      ? { voiceProfile: 'luna', voiceRate: 0.98, voicePitch: 1.0 }
                      : settings.voiceProfile === 'luna'
                      ? { voiceProfile: 'resenha', voiceRate: 1.03, voicePitch: 1.0 }
                      : { voiceProfile: 'noct', voiceRate: 1.0, voicePitch: 1.0 }
                  )
                }
                title="Alternar presença/sotaque dentro do mesmo cérebro único (NOCT RJ / LUNA MG / RESENHA NE)"
                className={`px-2 py-1 rounded border font-bold shrink-0 cursor-pointer transition-colors ${
                  settings.voiceProfile === 'luna'
                    ? 'bg-[#2a1226] border-pink-400 text-pink-200'
                    : settings.voiceProfile === 'resenha'
                    ? 'bg-[#0d1d2e] border-cyan-400 text-cyan-200'
                    : 'bg-[#0a1a12] border-[#00ff88]/70 text-[#00ff88]'
                }`}
              >
                {settings.voiceProfile === 'luna'
                  ? 'LUNA MG'
                  : settings.voiceProfile === 'resenha'
                  ? 'RESENHA NE'
                  : 'NOCT RJ'}{' '}
                • {companion.bondPercent}%
              </button>
              <button
                onClick={() =>
                  handleUpdateSettings({ autonomousMode: !settings.autonomousMode })
                }
                title="Ativar modo autônomo (5 fases direto no chat) ou use /auto"
                className={`px-2 py-1 rounded border font-bold shrink-0 flex items-center gap-1 cursor-pointer transition-colors ${
                  settings.autonomousMode
                    ? 'bg-amber-950 border-amber-400 text-amber-200 shadow-[0_0_8px_rgba(251,191,36,0.3)]'
                    : 'bg-black/70 border-neutral-800 text-neutral-400 hover:border-amber-500/60 hover:text-amber-200'
                }`}
              >
                <ShieldAlert className="w-3 h-3" />
                <span>{settings.autonomousMode ? 'AUTÔNOMO ON' : 'AUTÔNOMO'}</span>
              </button>
              <span className="text-neutral-600">|</span>
              {BRAIN_MODES.map((m) => (
                <button
                  key={m.id}
                  onClick={() => handleUpdateSettings({ brainMode: m.id })}
                  title={m.description}
                  className={`px-2 py-1 rounded border shrink-0 cursor-pointer transition-colors ${
                    settings.brainMode === m.id
                      ? 'bg-fuchsia-950 border-fuchsia-400 text-fuchsia-200 font-bold'
                      : 'bg-black/70 border-neutral-800 text-neutral-400 hover:text-white'
                  }`}
                >
                  {m.shortLabel}
                </button>
              ))}
              {settings.gguf.engineMode === 'gguf' && (
                <button
                  onClick={() => {
                    setSettingsInitialTab('gguf');
                    setIsSettingsModalOpen(true);
                  }}
                  className="px-2 py-1 rounded border border-[#00ff88] bg-[#0a1a12] text-[#00ff88] font-bold shrink-0 cursor-pointer"
                >
                  GGUF: {settings.gguf.modelName || 'local'}
                </button>
              )}
              <div className="ml-auto flex items-center gap-1.5 shrink-0 pl-1">
                <button
                  onClick={() => setIsLibraryModalOpen(true)}
                  title="Abrir Dicas Prontas"
                  className="px-2 py-1 rounded border border-amber-500/50 bg-[#18140a] hover:border-amber-400 text-amber-300 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <BookOpen className="w-3 h-3" />
                  <span>Dicas</span>
                </button>
                <button
                  onClick={() => setIsGuideModalOpen(true)}
                  title="Abrir Guia Rápido (Como Usar)"
                  className="px-2 py-1 rounded border border-neutral-700 bg-black/70 hover:border-[#00ff88] text-neutral-300 hover:text-[#00ff88] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <HelpCircle className="w-3 h-3" />
                  <span>Ajuda</span>
                </button>
              </div>
            </div>
          );
        })()}

        {/* 3. Tactical Quick Prompts Bar */}
        <div className="mt-1">
          <QuickPrompts onSelectPrompt={(text) => handleSend(text)} disabled={isThinking} />
        </div>

        {/* 4. Attached Files Previews (Transferência de Files) */}
        {attachedFiles.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-2 p-2 bg-[#091017] border border-cyan-800/70 rounded">
            <span className="text-[10px] text-cyan-400 font-bold self-center uppercase">
              Transferindo ({attachedFiles.length}):
            </span>
            {attachedFiles.map((file) => (
              <div
                key={file.id}
                className="flex items-center gap-1.5 px-2.5 py-1 bg-[#101a24] border border-cyan-500/40 rounded text-xs text-cyan-200 font-mono shadow-sm"
              >
                {file.type.startsWith('image/') ? (
                  <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
                ) : file.name.endsWith('.js') || file.name.endsWith('.ts') ? (
                  <FileCode className="w-3.5 h-3.5 text-[#00ff88]" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-amber-400" />
                )}
                <span className="max-w-[150px] truncate">{file.name}</span>
                <span className="text-[10px] text-neutral-400">
                  ({(file.size / 1024).toFixed(1)}k)
                </span>
                <button
                  onClick={() => handleRemoveAttachedFile(file.id)}
                  title="Remover arquivo"
                  className="hover:text-rose-400 text-neutral-400 p-0.5 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* 5. Command Input Area with Mic, Paperclip, ENVIAR, MEM, LIMPAR buttons */}
        <div className="mt-2 space-y-2">
          <div className="relative flex items-center">
            <input
              ref={inputRef}
              id="q"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isThinking}
              placeholder={
                settings.autonomousMode
                  ? 'AUTÔNOMO ON: digite o objetivo (ou Título | Alvo | Objetivo) para rodar 5 fases no chat...'
                  : settings.aiAlwaysOn
                  ? 'Papo reto com o NOCT (ou /auto para missão 5 fases no chat)...'
                  : 'Use! no inicio pra usar IA com memoria. Ex:!oi luna'
              }
              className={`w-full bg-[#000] text-[#00ff88] border p-3.5 pr-24 text-base font-mono outline-hidden placeholder:text-neutral-600 transition-all disabled:opacity-50 box-border ${
                isListening
                  ? 'border-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.4)]'
                  : settings.autonomousMode
                  ? 'border-amber-400 focus:shadow-[0_0_12px_rgba(251,191,36,0.35)]'
                  : settings.aiAlwaysOn
                  ? 'border-[#00ff88] focus:shadow-[0_0_12px_rgba(0,255,136,0.3)]'
                  : 'border-[#555] focus:border-[#00ff88]'
              }`}
            />

            {/* Input Action Buttons: File Attachment & Mic */}
            <div className="absolute right-2 flex items-center gap-1">
              {/* Paperclip Button for File Transfer */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isThinking}
                title="Transferir arquivos (Imagens, Códigos, PDFs, Documentos)"
                className="p-2 text-neutral-400 hover:text-cyan-400 rounded hover:bg-neutral-900 transition-colors cursor-pointer"
              >
                <Paperclip className="w-4 h-4" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={handleFileInputChange}
                className="hidden"
                accept="*/*"
              />

              {/* Microphone Button for Speech Recognition */}
              <button
                type="button"
                onClick={handleToggleListening}
                disabled={isThinking}
                title={
                  isListening
                    ? 'Parar reconhecimento de voz'
                    : 'Falar com o NOCT (Reconhecimento de Voz & Áudio)'
                }
                className={`p-2 rounded transition-all cursor-pointer ${
                  isListening
                    ? 'bg-rose-600 text-white animate-pulse shadow-[0_0_10px_#f43f5e]'
                    : 'text-neutral-400 hover:text-rose-400 hover:bg-neutral-900'
                }`}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Action buttons row */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => handleSend()}
              disabled={isThinking || (!input.trim() && attachedFiles.length === 0)}
              className="px-4 py-2 bg-[#000] text-[#00ff88] border border-[#555555] hover:border-[#00ff88] rounded-lg text-sm font-bold font-mono transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
            >
              {isThinking ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>PROCESSANDO</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>ENVIAR</span>
                </>
              )}
            </button>

            <button
              onClick={handleShowMemInChat}
              className="px-4 py-2 bg-[#000] text-[#00ff88] border border-[#555555] hover:border-[#00ff88] rounded-lg text-sm font-bold font-mono transition-colors cursor-pointer flex items-center gap-1.5"
              title="Exibir memória no terminal"
            >
              <Database className="w-4 h-4" />
              <span>MEM</span>
            </button>

            <button
              onClick={() => handleOpenLargeTextBox()}
              className="px-4 py-2 bg-[#091522] hover:bg-[#102338] text-cyan-300 border border-cyan-600/70 hover:border-cyan-400 rounded-lg text-sm font-bold font-mono transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
              title="Abrir Caixa de Mensagens para Texto Grande fora do chat"
            >
              <FileText className="w-4 h-4 text-cyan-400" />
              <span>CAIXA DE TEXTO</span>
            </button>

            <button
              onClick={() => setIsMissionModalOpen(true)}
              className="px-4 py-2 bg-[#1f1708] hover:bg-[#2f230b] text-amber-300 border border-amber-500/70 hover:border-amber-400 rounded-lg text-sm font-bold font-mono transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
              title="Abrir Motor de Autonomia (Missões em 5 fases)"
            >
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              <span>AUTONOMIA</span>
            </button>

            <button
              onClick={() => setIsNucleoModalOpen(true)}
              className="px-4 py-2 bg-gradient-to-r from-purple-950 to-fuchsia-950 text-fuchsia-300 border border-fuchsia-700/70 hover:border-fuchsia-400 rounded-lg text-sm font-bold font-mono transition-colors cursor-pointer flex items-center gap-1.5 shadow-sm"
              title="Inspecionar Núcleo Novo"
            >
              <Sparkles className="w-4 h-4 text-fuchsia-400" />
              <span>NÚCLEO NOVO</span>
            </button>

            <button
              onClick={handleClearMemory}
              className="px-4 py-2 bg-[#000] text-[#00ff88] border border-[#555555] hover:border-rose-400 rounded-lg text-sm font-bold font-mono transition-colors cursor-pointer flex items-center gap-1.5 text-rose-300"
              title="Apagar tudo 00_48"
            >
              <Trash2 className="w-4 h-4" />
              <span>LIMPAR</span>
            </button>

            {/* Quick status badges */}
            <div className="ml-auto hidden sm:flex items-center gap-2 text-[10px] text-neutral-400 font-mono">
              <span className="flex items-center gap-1 text-emerald-400 font-bold">
                🌴 CARIOCA RJ • 03/10/2026
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 text-[#00ff88]">
                <Zap className="w-3 h-3" />
                {settings.aiAlwaysOn ? 'IA LIGADA' : 'GATILHO !'}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 text-fuchsia-300 font-semibold">
                PIPELINE 100%
              </span>
            </div>
          </div>
        </div>
      </main>

      {/* Modals */}
      <MemoryModal
        isOpen={isMemoryModalOpen}
        onClose={() => setIsMemoryModalOpen(false)}
        memories={memories}
        onAddMemory={handleAddMemory}
        onDeleteMemory={handleDeleteMemory}
        onTogglePin={handleTogglePin}
        onClearAll={() => {
          setMemories([]);
          localStorage.removeItem(STORAGE_MEM_KEY);
        }}
        onImportMemories={handleImportMemories}
      />

      <NucleoModal
        isOpen={isNucleoModalOpen}
        onClose={() => setIsNucleoModalOpen(false)}
        memoryCount={memories.length}
        soundEnabled={settings.soundEnabled}
        onToggleVisualMode={() =>
          handleUpdateSettings({ nucleoVisual: !settings.nucleoVisual })
        }
        isVisualActive={settings.nucleoVisual}
      />

      <LargeTextBoxModal
        isOpen={isLargeTextModalOpen}
        onClose={() => setIsLargeTextModalOpen(false)}
        dispatches={largeTextDispatches}
        onSaveDispatch={handleSaveDispatch}
        onDeleteDispatch={handleDeleteDispatch}
        activeDispatchId={activeLargeTextId}
        onRequestNoctGenerate={handleRequestNoctGenerate}
        isGenerating={isGeneratingLargeText}
      />

      <AutonomousMissionModal
        isOpen={isMissionModalOpen}
        onClose={() => setIsMissionModalOpen(false)}
        soundEnabled={settings.soundEnabled}
        missions={missions}
        onSaveMission={handleSaveMission}
        onDeleteMission={handleDeleteMission}
        onSaveToMemory={(texto) => handleAddMemory(texto, 'estrategia')}
        onOpenInLargeTextBox={(content, title) => handleOpenLargeTextBox(content, title)}
        onAdoptSpecialistSuggestion={(name, reason) =>
          handleAddMemory(
            `SUGESTÃO DE MÓDULO ESPECIALISTA DO NOCT: ${name} — ${reason}`,
            'nucleo'
          )
        }
        authToken={authToken}
        onAuthExpired={handleAuthExpired}
      />

      <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        ggufProfiles={ggufProfiles}
        onAddGgufProfile={handleAddGgufProfile}
        onDeleteGgufProfile={handleDeleteGgufProfile}
        initialTab={settingsInitialTab}
        onOpenLibrary={() => setIsLibraryModalOpen(true)}
        onOpenGuide={() => setIsGuideModalOpen(true)}
        authToken={authToken}
        onAuthExpired={handleAuthExpired}
        onOpenKeyManager={() => setIsOwnerKeyModalOpen(true)}
      />

      <OwnerKeyModal
        isOpen={isOwnerKeyModalOpen}
        onClose={() => setIsOwnerKeyModalOpen(false)}
        authToken={authToken}
        onAuthExpired={handleAuthExpired}
      />

      <DicasProntasModal
        isOpen={isLibraryModalOpen}
        onClose={() => setIsLibraryModalOpen(false)}
        onUsePrompt={(text, brainMode) => {
          if (brainMode) handleUpdateSettings({ brainMode });
          setInput(text);
          setTimeout(() => inputRef.current?.focus(), 50);
        }}
        onSendPrompt={(text, brainMode) => {
          if (brainMode) handleUpdateSettings({ brainMode });
          handleSend(text);
        }}
      />

      <ComoUsarModal
        isOpen={isGuideModalOpen}
        onClose={() => setIsGuideModalOpen(false)}
        onOpenLibrary={() => setIsLibraryModalOpen(true)}
        onOpenGguf={() => {
          setSettingsInitialTab('gguf');
          setIsSettingsModalOpen(true);
        }}
      />
    </div>
  );
}
