import React, { useEffect, useState } from 'react';
import {
  X,
  KeyRound,
  ShieldCheck,
  Eye,
  EyeOff,
  Plus,
  Copy,
  Check,
  Trash2,
  Loader2,
  AlertCircle,
  Lock,
} from 'lucide-react';

interface KeyListItem {
  id: string;
  label: string;
  hint: string;
  role: 'owner' | 'member';
  createdAt: string;
  lastUsedAt: string | null;
  revoked: boolean;
}

interface OwnerKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  authToken: string;
  onAuthExpired: () => void;
}

export const OwnerKeyModal: React.FC<OwnerKeyModalProps> = ({
  isOpen,
  onClose,
  authToken,
  onAuthExpired,
}) => {
  const [ownerPin, setOwnerPin] = useState('');
  const [confirmKey, setConfirmKey] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [showConfirmKey, setShowConfirmKey] = useState(false);

  const [unlocked, setUnlocked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [cloudKeyActive, setCloudKeyActive] = useState(false);
  const [envKeysCount, setEnvKeysCount] = useState(0);
  const [keys, setKeys] = useState<KeyListItem[]>([]);

  const [newLabel, setNewLabel] = useState('');
  const [newRole, setNewRole] = useState<'member' | 'owner'>('member');
  const [creating, setCreating] = useState(false);
  const [newlyGeneratedKey, setNewlyGeneratedKey] = useState<string | null>(null);
  const [copiedNew, setCopiedNew] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  // Clear sensitive fields whenever modal closes
  useEffect(() => {
    if (!isOpen) {
      setOwnerPin('');
      setConfirmKey('');
      setUnlocked(false);
      setErrorMsg(null);
      setNewlyGeneratedKey(null);
      setNewLabel('');
      setKeys([]);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${authToken}`,
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownerPin.trim() || !confirmKey.trim() || loading) return;

    setLoading(true);
    setErrorMsg(null);
    try {
      const resp = await fetch('/api/auth/keys/list', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          ownerPin: ownerPin.trim(),
          confirmKey: confirmKey.trim(),
        }),
      });
      if (resp.status === 401) {
        onAuthExpired();
        return;
      }
      const data = await resp.json();
      if (!resp.ok || !data?.ok) {
        setErrorMsg(data?.error || 'Confirmação de dono recusada.');
        return;
      }
      setCloudKeyActive(Boolean(data.cloudKeyActive));
      setEnvKeysCount(Number(data.envKeysCount || 0));
      setKeys(Array.isArray(data.keys) ? data.keys : []);
      setUnlocked(true);
    } catch {
      setErrorMsg('Falha ao conectar com o servidor.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating) return;

    setCreating(true);
    setErrorMsg(null);
    setNewlyGeneratedKey(null);
    try {
      const resp = await fetch('/api/auth/keys/create', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          ownerPin: ownerPin.trim(),
          confirmKey: confirmKey.trim(),
          label: newLabel.trim() || 'Chave Adicional',
          role: newRole,
        }),
      });
      if (resp.status === 401) {
        onAuthExpired();
        return;
      }
      const data = await resp.json();
      if (!resp.ok || !data?.ok || !data?.generatedKey) {
        setErrorMsg(data?.error || 'Não foi possível gerar nova chave.');
        return;
      }
      setNewlyGeneratedKey(data.generatedKey);
      if (data.key) {
        setKeys((prev) => [data.key, ...prev]);
      }
      setNewLabel('');
    } catch {
      setErrorMsg('Erro ao gerar chave no servidor.');
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (keyId: string) => {
    setRevokingId(keyId);
    setErrorMsg(null);
    try {
      const resp = await fetch('/api/auth/keys/revoke', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          ownerPin: ownerPin.trim(),
          confirmKey: confirmKey.trim(),
          keyId,
        }),
      });
      if (resp.status === 401) {
        onAuthExpired();
        return;
      }
      const data = await resp.json();
      if (!resp.ok || !data?.ok) {
        setErrorMsg(data?.error || 'Falha ao revogar chave.');
        return;
      }
      setKeys((prev) => prev.map((k) => (k.id === keyId ? { ...k, revoked: true } : k)));
    } catch {
      setErrorMsg('Erro ao comunicar com o servidor.');
    } finally {
      setRevokingId(null);
    }
  };

  const handleCopyNew = async () => {
    if (!newlyGeneratedKey) return;
    try {
      await navigator.clipboard.writeText(newlyGeneratedKey);
      setCopiedNew(true);
      setTimeout(() => setCopiedNew(false), 2000);
    } catch {
      // Ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm font-mono"
      role="dialog"
      aria-modal="true"
      aria-label="Conexão de Chaves Key (Dono)"
    >
      <div className="w-full max-w-lg bg-[#071120] border border-cyan-400/70 rounded-xl shadow-[0_0_32px_rgba(14,165,233,0.22)] overflow-hidden text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#0a182d] border-b border-cyan-500/35">
          <div className="flex items-center gap-2 text-cyan-200">
            <KeyRound className="w-4 h-4 text-[#00e5ff]" />
            <h2 className="font-bold text-xs sm:text-sm tracking-wide">
              CONEXÃO CHAVE KEY • DONO
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar painel de chaves"
            className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
          {!unlocked ? (
            <form onSubmit={handleUnlock} className="space-y-3.5">
              <div className="p-3 rounded-lg bg-[#0b1d36] border border-cyan-500/30 flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-[#00e5ff] mt-0.5 shrink-0" />
                <p className="text-[11px] text-slate-200 leading-relaxed">
                  Para liberar a conexão e o gerenciamento das chaves, confirme <strong>sua senha de dono</strong> e uma <strong>Chave Key real ativa</strong>.
                </p>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] text-cyan-200 font-semibold">Senha de dono</span>
                <div className="relative">
                  <input
                    type={showPin ? 'text' : 'password'}
                    value={ownerPin}
                    onChange={(e) => setOwnerPin(e.target.value)}
                    placeholder="Digite sua senha de dono"
                    autoComplete="off"
                    className="w-full bg-[#040c17] border border-cyan-500/40 focus:border-[#00e5ff] rounded-lg px-3 py-2.5 pr-10 text-sm text-white outline-hidden"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    aria-label="Mostrar senha de dono"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-cyan-300 cursor-pointer"
                  >
                    {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-cyan-200 font-semibold">
                  Chave Key real de confirmação
                </span>
                <div className="relative">
                  <input
                    type={showConfirmKey ? 'text' : 'password'}
                    value={confirmKey}
                    onChange={(e) => setConfirmKey(e.target.value)}
                    placeholder="FNX-XXXX-XXXX-XXXX-XXXX"
                    autoComplete="off"
                    className="w-full bg-[#040c17] border border-cyan-500/40 focus:border-[#00e5ff] rounded-lg px-3 py-2.5 pr-10 text-sm text-white outline-hidden"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmKey((v) => !v)}
                    aria-label="Mostrar chave de confirmação"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-cyan-300 cursor-pointer"
                  >
                    {showConfirmKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>

              {errorMsg && (
                <div className="p-2.5 rounded-lg bg-rose-950/80 border border-rose-500/60 text-rose-200 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !ownerPin.trim() || !confirmKey.trim()}
                className="w-full py-2.5 rounded-lg bg-gradient-to-r from-[#0ea5e9] to-[#00e5ff] hover:from-[#38bdf8] hover:to-[#22d3ee] text-[#04111f] font-extrabold tracking-wide flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>VALIDANDO...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>VALIDAR &amp; LIBERAR CONEXÃO</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              {/* Server cloud status (never reveals secret) */}
              <div className="p-3 rounded-lg bg-[#0b1d36] border border-cyan-500/35 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-cyan-200 text-[11px]">
                    Conexão Nuvem do Servidor
                  </div>
                  <div className="text-[11px] text-slate-300 mt-0.5">
                    {cloudKeyActive
                      ? 'Ativa no servidor (IA + Voz Neural disponíveis).'
                      : 'Somente modo local ativo no momento.'}
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                    cloudKeyActive
                      ? 'bg-emerald-950 border-[#00ff88]/60 text-[#00ff88]'
                      : 'bg-amber-950 border-amber-500/60 text-amber-200'
                  }`}
                >
                  {cloudKeyActive ? 'ATIVA' : 'LOCAL'}
                </span>
              </div>

              {/* Create new Key */}
              <form
                onSubmit={handleCreateKey}
                className="p-3 rounded-lg bg-[#040c17] border border-cyan-500/35 space-y-2.5"
              >
                <div className="font-bold text-cyan-200 text-[11px] flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-[#00e5ff]" />
                  <span>Gerar Nova Chave Key</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="Nome (ex: Celular 2)"
                    maxLength={60}
                    className="sm:col-span-2 bg-[#091529] border border-cyan-500/35 focus:border-[#00e5ff] rounded px-2.5 py-2 text-xs text-white outline-hidden"
                  />
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as 'member' | 'owner')}
                    className="bg-[#091529] border border-cyan-500/35 focus:border-[#00e5ff] rounded px-2 py-2 text-xs text-cyan-100 outline-hidden"
                  >
                    <option value="member">Acesso</option>
                    <option value="owner">Dono</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={creating}
                  className="w-full py-2 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-cyan-400/60 text-cyan-100 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {creating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>{creating ? 'Gerando...' : 'Gerar Chave Key Real'}</span>
                </button>
              </form>

              {newlyGeneratedKey && (
                <div className="p-3 rounded-lg bg-[#082236] border border-[#00e5ff] space-y-2">
                  <div className="text-[11px] font-bold text-[#00e5ff]">
                    Nova chave gerada (exibida apenas uma vez):
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-xs font-bold text-white break-all select-all">
                      {newlyGeneratedKey}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyNew}
                      className="px-2.5 py-1 rounded bg-[#00e5ff] text-[#04111f] font-bold text-[10px] flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      {copiedNew ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Copiada</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="p-2.5 rounded-lg bg-rose-950/80 border border-rose-500/60 text-rose-200 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Stored keys list */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span className="font-bold text-cyan-200">
                    Chaves salvas ({keys.length})
                  </span>
                  {envKeysCount > 0 && (
                    <span className="text-[10px] text-cyan-300/80">
                      + {envKeysCount} configurada(s) no servidor
                    </span>
                  )}
                </div>
                {keys.length === 0 ? (
                  <p className="text-[11px] text-slate-400 text-center py-4 border border-dashed border-slate-700 rounded-lg">
                    Nenhuma chave gerada no painel ainda.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {keys.map((k) => (
                      <div
                        key={k.id}
                        className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                          k.revoked
                            ? 'bg-slate-950/60 border-slate-800 opacity-60'
                            : 'bg-[#091529] border-cyan-500/30'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-white truncate">{k.label}</span>
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-sky-950 border border-cyan-700/60 text-cyan-200 uppercase">
                              {k.role === 'owner' ? 'Dono' : 'Acesso'}
                            </span>
                            {k.revoked && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-950 border border-rose-700/60 text-rose-300 uppercase">
                                Revogada
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-cyan-300/80 mt-0.5">
                            {k.hint} • criada {new Date(k.createdAt).toLocaleDateString('pt-BR')}
                          </div>
                        </div>
                        {!k.revoked && (
                          <button
                            type="button"
                            onClick={() => handleRevoke(k.id)}
                            disabled={revokingId === k.id}
                            title="Revogar chave"
                            className="p-1.5 rounded border border-rose-500/40 text-rose-300 hover:bg-rose-950/70 cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            {revokingId === k.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
