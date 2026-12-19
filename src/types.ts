export interface MemoryItem {
  id: string;
  texto: string;
  data: string;
  tag?: 'geral' | 'estrategia' | 'codigo' | 'psicologia' | 'fato' | 'blindagem' | 'arquivo' | 'nucleo';
  pinned?: boolean;
}

export interface FileAttachment {
  id: string;
  name: string;
  type: string;
  size: number;
  dataUrl?: string; // Base64 data (e.g. data:image/png;base64,...)
  textContent?: string; // Parsed string for text/code/data
}

export type BrainMode = 'direto' | 'pedagogico' | 'bussola' | 'codigo' | 'estrategia';

export interface SourceLink {
  title: string;
  url: string;
}

export interface Message {
  id: string;
  type: 'faixa' | 'luna' | 'err' | 'system';
  text: string;
  data: string;
  cot?: string[];
  latencyMs?: number;
  modelUsed?: string;
  isNoteOnly?: boolean;
  files?: FileAttachment[];
  pipelineActive?: boolean;
  isCariocaPartner?: boolean;
  links?: SourceLink[];
  webGrounded?: boolean;
  brainMode?: BrainMode;
  mission?: ActiveMission;
}

export interface BrainResponse {
  ok: boolean;
  text?: string;
  cot?: string[];
  model?: string;
  error?: string;
  latencyMs?: number;
  pipelineStatus?: string;
  links?: SourceLink[];
  webGrounded?: boolean;
  fetchedUrl?: string | null;
}

export type EngineMode = 'auto' | 'cloud' | 'gguf';
export type GgufApiStyle = 'openai' | 'ollama';

export interface GgufConfig {
  engineMode: EngineMode;
  apiStyle: GgufApiStyle;
  serverUrl: string; // e.g. http://127.0.0.1:8080 (llama-server) or http://127.0.0.1:11434 (Ollama)
  modelName: string; // e.g. Qwen2.5-1.5B-Instruct-Q4_K_M.gguf or gemma3:1b
  contextSize: number; // e.g. 4096
  temperature: number; // e.g. 0.4
  preferLocalInAuto: boolean; // try local GGUF before cloud in Auto mode
}

export interface GgufProfile {
  id: string;
  fileName: string;
  fileSize: number;
  version: number;
  tensorCount: number;
  metadataCount: number;
  architecture?: string;
  modelName?: string;
  sizeLabel?: string;
  quantization?: string;
  contextLength?: number;
  blockCount?: number;
  addedAt: string;
}

export type VoiceProfile = 'noct' | 'luna' | 'resenha';

export interface TerminalSettings {
  soundEnabled: boolean;
  speechEnabled: boolean;
  crtEffect: boolean;
  autoExpandCot: boolean;
  aiAlwaysOn: boolean; // Modo Liga IA (Always-on AI without requiring '!')
  nucleoVisual: boolean; // Núcleo Novo - Biblioteca Cósmica Visual Mode
  city: string; // Base city for real-time local context (e.g. "Rio de Janeiro, RJ")
  brainMode: BrainMode; // Unified brain reasoning style inside ONE single NOCT AI
  strongBrain: boolean; // Fast vs Strong Gemini model priority
  voiceRate: number; // TTS speech rate (0.65 - 1.55)
  voicePitch: number; // TTS speech pitch (0.65 - 1.35)
  voiceProfile: VoiceProfile; // Single brain voice/tone: NOCT RJ, LUNA MG or RESENHA NE
  customInstructions: string; // User's persistent special instructions for the unified AI
  autonomousMode: boolean; // Run 5-phase autonomous terminal directly inside chat stream
  gguf: GgufConfig; // Local GGUF model runner configuration (llama-server / Ollama)
}

export interface LargeTextMessage {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  sender: 'noct' | 'faixa';
  category?: 'documento' | 'codigo' | 'estrategia' | 'relatorio' | 'transmissao';
}

export type MissionSeverity = 'CRÍTICA' | 'ALTA' | 'MÉDIA' | 'BAIXA';

export interface MissionFinding {
  severity: MissionSeverity;
  item: string;
  detail: string;
}

export interface MissionArtifact {
  artifactType: string;
  language: string;
  title: string;
  codeOrData: string;
}

export interface SpecialistSuggestion {
  needed: boolean;
  suggestedName?: string;
  reason?: string;
  focus?: string;
}

export interface MissionStepResult {
  phaseTitle: string;
  status: 'CONCLUÍDO' | 'ATENÇÃO' | 'BLOQUEADO';
  confidenceScore: number;
  intelSummary: string;
  tacticalAction: string;
  findings: MissionFinding[];
  operationalArtifact?: MissionArtifact;
  specialistSuggestion?: SpecialistSuggestion;
  model?: string;
}

export interface MissionStep {
  phaseNumber: number;
  phaseName: string;
  timestamp?: string;
  result?: MissionStepResult;
}

export interface ActiveMission {
  id: string;
  title: string;
  target: string;
  objective: string;
  currentPhase: number;
  totalPhases: number;
  status: 'executing' | 'completed' | 'aborted' | 'error';
  createdAt: string;
  steps: MissionStep[];
}

