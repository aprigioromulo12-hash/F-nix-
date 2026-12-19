import React, { useState } from 'react';
import { KeyRound, Eye, EyeOff, ShieldCheck, Copy, Check, Loader2, ArrowRight, AlertCircle } from 'lucide-react';

export interface AuthSessionInfo {
  keyId: string;
  label: string;
  role: 'owner' | 'member';
  expiresAt: number;
}

interface PhoenixKeyGateProps {
  ownerConfigured: boolean;
  cloudKeyActive: boolean;
  onAuthenticated: (token: string, session: AuthSessionInfo, cloudKeyActive: boolean) => void;
}

export const PhoenixKeyGate: React.FC<PhoenixKeyGateProps> = ({
  ownerConfigured,
  cloudKeyActive,
  onAuthenticated,
}) => {
  // Normal Key login state
  const [accessKey, setAccessKey] = useState('');
  const [showKey, setShowKey] = useState(false);

  // First-run owner setup state
  const [ownerPin, setOwnerPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [keyLabel, setKeyLabel] = useState('Chave Principal (Dono)');

  // One-time reveal after owner claim
  const [claimedResult, setClaimedResult] = useState<{
    token: string;
    session: AuthSessionInfo;
    generatedKey: string;
    cloudKeyActive: boolean;
  } | null>(null);
  const [copiedClaimed, setCopiedClaimed] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = accessKey.trim();
    if (!clean || submitting) return;

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: clean }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.ok || !data?.token) {
        setErrorMsg(data?.error || 'Chave Key inválida ou revogada.');
        return;
      }
      onAuthenticated(data.token, data.session, Boolean(data.cloudKeyActive));
    } catch {
      setErrorMsg('Não foi possível conectar ao servidor de validação.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetupOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    const pin = ownerPin.trim();
    const confirm = confirmPin.trim();
    if (pin.length < 4 || pin.length > 32) {
      setErrorMsg('Escolha uma senha de dono entre 4 e 32 caracteres.');
      return;
    }
    if (pin !== confirm) {
      setErrorMsg('As senhas digitadas não conferem.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const resp = await fetch('/api/auth/setup-owner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerPin: pin,
          confirmPin: confirm,
          label: keyLabel.trim() || 'Chave Principal (Dono)',
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.ok || !data?.token || !data?.generatedKey) {
        setErrorMsg(data?.error || 'Falha ao configurar a senha de dono.');
        return;
      }
      setClaimedResult({
        token: data.token,
        session: data.session,
        generatedKey: data.generatedKey,
        cloudKeyActive: Boolean(data.cloudKeyActive),
      });
    } catch {
      setErrorMsg('Não foi possível conectar ao servidor.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyClaimed = async () => {
    if (!claimedResult) return;
    try {
      await navigator.clipboard.writeText(claimedResult.generatedKey);
      setCopiedClaimed(true);
      setTimeout(() => setCopiedClaimed(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="min-h-screen w-full relative overflow-hidden bg-[#050a14] flex flex-col justify-end font-mono">
      {/* Phoenix Keys Artwork (renders only the upper ~70% so the 3 keys shine and the baked-in lower area stays hidden on all viewports) */}
      <div className="absolute inset-x-0 top-0 bottom-[300px] sm:bottom-[285px] overflow-hidden flex items-start justify-center bg-[#040a16] select-none pointer-events-none">
        <img
          src="/assets/aistudio/1797640272390_9e6a3ad9.png"
          alt="Chaves Fênix Azul"
          className="h-[142%] w-full sm:w-auto max-w-none object-cover object-top"
        />
        {/* Soft vignette fading the artwork seamlessly into the interactive glass panel */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(to bottom, rgba(5,10,20,0.02) 0%, rgba(5,10,20,0.04) 70%, rgba(5,11,22,0.88) 92%, rgba(5,11,22,1) 100%)',
          }}
        />
      </div>

      {/* Interactive Glass Gate Panel anchored cleanly across the bottom area */}
      <div className="relative z-10 w-full bg-[#050b16]/96 border-t border-cyan-400/45 backdrop-blur-md shadow-[0_-12px_40px_rgba(14,165,233,0.22)] px-4 pt-6 pb-8 sm:pt-7 sm:pb-10">
        <div className="max-w-md mx-auto">
          {claimedResult ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-cyan-300">
                <ShieldCheck className="w-5 h-5 text-[#00e5ff] shrink-0" />
                <div>
                  <h1 className="text-sm sm:text-base font-bold tracking-wider text-white">
                    CHAVE PRINCIPAL GERADA
                  </h1>
                  <p className="text-[11px] text-cyan-200/80">
                    Guarde esta chave agora — ela não será exibida novamente.
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#071529] border border-cyan-400/60 flex items-center justify-between gap-2">
                <code className="text-xs sm:text-sm font-bold text-[#00e5ff] tracking-wider break-all select-all">
                  {claimedResult.generatedKey}
                </code>
                <button
                  type="button"
                  onClick={handleCopyClaimed}
                  className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-cyan-400/60 text-cyan-100 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedClaimed ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#00ff88]" />
                      <span>Copiada</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  onAuthenticated(
                    claimedResult.token,
                    claimedResult.session,
                    claimedResult.cloudKeyActive
                  )
                }
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#0ea5e9] to-[#00e5ff] hover:from-[#38bdf8] hover:to-[#22d3ee] text-[#04111f] font-extrabold text-sm tracking-wider flex items-center justify-center gap-2 shadow-[0_0_24px_rgba(0,229,255,0.35)] cursor-pointer transition-all"
              >
                <span>ENTRAR NO NÚCLEO</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : !ownerConfigured ? (
            <form onSubmit={handleSetupOwner} className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#00e5ff] shrink-0" />
                  <h1 className="text-sm sm:text-base font-bold tracking-wider text-cyan-200">
                    CONFIGURAÇÃO INICIAL DO DONO
                  </h1>
                </div>
                <span className="text-[10px] text-sky-300/80">1º acesso</span>
              </div>

              <p className="text-[11px] text-slate-300 leading-relaxed">
                Defina sua senha de dono para liberar o gerenciamento de chaves e gerar sua primeira Chave Key real.
              </p>

              <div className="space-y-2.5">
                <div className="relative">
                  <input
                    type={showPin ? 'text' : 'password'}
                    value={ownerPin}
                    onChange={(e) => setOwnerPin(e.target.value)}
                    placeholder="Senha de dono (mín. 4 dígitos)"
                    autoComplete="new-password"
                    className="w-full bg-[#091529] border border-cyan-500/45 focus:border-[#00e5ff] rounded-xl px-3.5 py-2.5 pr-10 text-sm text-white placeholder:text-slate-400 outline-hidden transition-colors"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    aria-label={showPin ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-cyan-300 p-1 cursor-pointer"
                  >
                    {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <input
                  type={showPin ? 'text' : 'password'}
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  placeholder="Confirmar senha de dono"
                  autoComplete="new-password"
                  className="w-full bg-[#091529] border border-cyan-500/45 focus:border-[#00e5ff] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 outline-hidden transition-colors"
                  required
                />

                <input
                  type="text"
                  value={keyLabel}
                  onChange={(e) => setKeyLabel(e.target.value)}
                  placeholder="Nome da chave principal"
                  maxLength={60}
                  className="w-full bg-[#091529] border border-cyan-500/30 focus:border-[#00e5ff] rounded-xl px-3.5 py-2 text-xs text-cyan-100 placeholder:text-slate-500 outline-hidden transition-colors"
                />
              </div>

              {errorMsg && (
                <div className="p-2.5 rounded-lg bg-rose-950/80 border border-rose-500/60 text-rose-200 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#0ea5e9] to-[#00e5ff] hover:from-[#38bdf8] hover:to-[#22d3ee] text-[#04111f] font-extrabold text-xs sm:text-sm tracking-wider flex items-center justify-center gap-2 shadow-[0_0_24px_rgba(0,229,255,0.3)] cursor-pointer disabled:opacity-60 transition-all"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>CRIANDO ACESSO...</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="w-4 h-4" />
                    <span>DEFINIR SENHA &amp; GERAR CHAVE KEY</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-[#00e5ff] shrink-0" />
                  <h1 className="text-sm sm:text-base font-bold tracking-wider text-cyan-200">
                    VALIDAÇÃO DE CHAVE KEY FÊNIX
                  </h1>
                </div>
                <span className="text-[10px] text-cyan-300/80">
                  {cloudKeyActive ? 'Núcleo Online' : 'Modo Local'}
                </span>
              </div>

              <div className="relative">
                <KeyRound className="w-4 h-4 text-amber-300/90 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showKey ? 'text' : 'password'}
                  value={accessKey}
                  onChange={(e) => setAccessKey(e.target.value)}
                  placeholder="Digite sua chave Key..."
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  className="w-full bg-[#091529] border border-cyan-500/50 focus:border-[#00e5ff] rounded-xl pl-10 pr-11 py-3 text-sm text-white placeholder:text-slate-400 outline-hidden transition-colors shadow-inner"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label={showKey ? 'Ocultar chave Key' : 'Mostrar chave Key'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-cyan-300 p-1 cursor-pointer"
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {errorMsg && (
                <div className="p-2.5 rounded-lg bg-rose-950/80 border border-rose-500/60 text-rose-200 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !accessKey.trim()}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#0ea5e9] to-[#00e5ff] hover:from-[#38bdf8] hover:to-[#22d3ee] text-[#04111f] font-extrabold text-sm tracking-widest flex items-center justify-center gap-2 shadow-[0_0_24px_rgba(0,229,255,0.3)] cursor-pointer disabled:opacity-50 transition-all"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>VALIDANDO...</span>
                  </>
                ) : (
                  <span>ENTRAR</span>
                )}
              </button>

              <p className="text-center text-[11px] text-slate-400">
                Acesso direto ao núcleo mediante chave Key real validada pelo servidor.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
