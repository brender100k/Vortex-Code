import React, { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { AlertCircle, ArrowRight, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { auth, firebaseConfig } from '../lib/firebase';
import { MatrixRedBackground } from './MatrixRedBackground';

type AuthMode = 'login' | 'signup' | 'reset';

export const VortexLogoMark: React.FC<{ className?: string }> = ({ className = 'h-7 w-7' }) => (
  <img
    src="./vortex-icon.png"
    alt="Vortex Code"
    referrerPolicy="no-referrer"
    draggable={false}
    className={`select-none rounded-[22%] object-cover ${className}`}
  />
);

export const AuthScreen: React.FC = () => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [resetSentTo, setResetSentTo] = useState('');
  const [resetCooldown, setResetCooldown] = useState(0);

  useEffect(() => {
    if (resetCooldown <= 0) return;
    const t = window.setInterval(() => {
      setResetCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [resetCooldown]);

  const mapAuthError = (err: unknown): string => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    const map: Record<string, string> = {
      'auth/invalid-credential': 'E-mail ou senha incorretos.',
      'auth/user-not-found': 'Nenhuma conta encontrada com este e-mail.',
      'auth/wrong-password': 'Senha incorreta.',
      'auth/email-already-in-use': 'Este e-mail já está cadastrado. Tente entrar.',
      'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
      'auth/invalid-email': 'Digite um endereço de e-mail válido.',
      'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns instantes e tente novamente.',
      'auth/network-request-failed': 'Sem conexão com a internet para falar com o servidor.',
      'auth/unauthorized-domain': 'Domínio não autorizado no Firebase Auth. Tente enviar novamente pelo aplicativo.',
      'auth/operation-not-allowed': 'O login por E-mail/Senha não está ativo no projeto Firebase.',
      'auth/missing-email': 'Informe seu e-mail para continuar.',
    };
    return map[code] || (err instanceof Error ? err.message : 'Erro ao autenticar.');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Informe seu e-mail.');
      return;
    }

    if (mode === 'reset' && resetCooldown > 0) {
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
      } else if (mode === 'signup') {
        if (password.length < 6) {
          setError('A senha precisa ter pelo menos 6 caracteres.');
          setLoading(false);
          return;
        }
        if (password !== confirmPassword) {
          setError('As senhas não coincidem.');
          setLoading(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim().slice(0, 60) });
        }
      } else {
        auth.languageCode = 'pt-BR';
        await sendPasswordResetEmail(auth, cleanEmail);
        setResetSentTo(cleanEmail);
        setResetCooldown(30);
        setInfo(`Solicitação de redefinição enviada para ${cleanEmail}.`);
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-[#090A0D] px-4 py-10 text-[#F2F3F5]">
      <MatrixRedBackground intensity="normal" />

      <div className="relative z-10 w-full max-w-[428px]">
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="relative mb-4">
            <div className="absolute -inset-2 rounded-2xl bg-[#E53935]/16 blur-xl" />
            <VortexLogoMark className="relative h-12 w-12 shadow-[0_0_24px_rgba(229,57,53,0.28)]" />
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F2F3F5]">
            Vortex Code
          </h1>
          <p className="mt-1.5 text-sm text-[#9CA3AF]">
            Assistente desktop para Windows, voz e controle seguro do PC
          </p>
        </div>

        <div className="rounded-2xl border border-[#2B2E38] bg-[#131419]/90 p-6 shadow-[0_24px_70px_rgba(0,0,0,0.72)] backdrop-blur-md">
          <div className="mb-5 grid grid-cols-3 gap-1 rounded-lg bg-[#0D0E12] p-1">
            {(
              [
                { id: 'login', label: 'Entrar' },
                { id: 'signup', label: 'Criar conta' },
                { id: 'reset', label: 'Recuperar' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id);
                  setError('');
                  setInfo('');
                }}
                className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  mode === tab.id
                    ? 'bg-[#242731] text-white'
                    : 'text-[#8C94A0] hover:text-[#D0D5DD]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#B0B7C3]">Nome</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Como prefere aparecer no perfil"
                  className="w-full rounded-lg border border-[#2C303A] bg-[#0D0E12] px-3.5 py-2.5 text-sm text-[#F2F3F5] placeholder-[#5A6270] transition-colors focus:border-[#E53935]/70"
                  autoComplete="name"
                />
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#B0B7C3]">E-mail</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@exemplo.com"
                required
                className="w-full rounded-lg border border-[#2C303A] bg-[#0D0E12] px-3.5 py-2.5 text-sm text-[#F2F3F5] placeholder-[#5A6270] transition-colors focus:border-[#E53935]/70"
                autoComplete="email"
              />
            </div>

            {mode !== 'reset' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#B0B7C3]">Senha</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  required
                  className="w-full rounded-lg border border-[#2C303A] bg-[#0D0E12] px-3.5 py-2.5 text-sm text-[#F2F3F5] placeholder-[#5A6270] transition-colors focus:border-[#E53935]/70"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                />
              </div>
            )}

            {mode === 'signup' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#B0B7C3]">
                  Confirmar senha
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita a senha"
                  required
                  className="w-full rounded-lg border border-[#2C303A] bg-[#0D0E12] px-3.5 py-2.5 text-sm text-[#F2F3F5] placeholder-[#5A6270] transition-colors focus:border-[#E53935]/70"
                  autoComplete="new-password"
                />
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-[#E53935]/45 bg-[#E53935]/12 px-3 py-2.5 text-xs text-[#FCA5A5]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F87171]" />
                <span>{error}</span>
              </div>
            )}

            {info && (
              <div className="space-y-1.5 rounded-lg border border-[#22C55E]/35 bg-[#22C55E]/10 px-3 py-2.5 text-xs leading-relaxed text-[#A7F3D0]">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#4ADE80]" />
                  <span className="font-medium text-[#DCFCE7]">{info}</span>
                </div>
                {mode === 'reset' && resetSentTo && (
                  <p className="pl-6 text-[11px] text-[#BBF7D0]/90">
                    Confira a pasta <strong className="text-white">Spam</strong>,{' '}
                    <strong className="text-white">Lixo eletrônico</strong> ou{' '}
                    <strong className="text-white">Promoções</strong> (remetente:{' '}
                    <span className="font-mono text-[10.5px]">
                      noreply@{firebaseConfig.projectId}.firebaseapp.com
                    </span>
                    ). Se não chegar em alguns minutos, confirme se digitou exatamente o mesmo
                    e-mail usado ao criar a conta — por segurança, o sistema não revela se um
                    e-mail existe.
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || (mode === 'reset' && resetCooldown > 0)}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#E53935] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#DC2626] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <span>
                    {mode === 'login'
                      ? 'Entrar no Vortex Code'
                      : mode === 'signup'
                        ? 'Criar conta'
                        : resetCooldown > 0
                          ? `Reenviar link em ${resetCooldown}s`
                          : 'Enviar link de recuperação'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-4 flex items-center justify-between text-xs text-[#7E8794]">
            <span>Acesso exclusivo por e-mail e senha</span>
            {mode === 'login' && (
              <button
                type="button"
                onClick={() => {
                  setMode('reset');
                  setError('');
                  setInfo('');
                }}
                className="text-[#C8CDD6] underline-offset-2 hover:text-white hover:underline"
              >
                Esqueci a senha
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-center gap-2 text-center text-[11px] text-[#8E96A4]">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#E53935]" />
          <span>Suas chaves de API e conversas ficam salvas na sua conta e voltam ao entrar.</span>
        </div>
      </div>
    </div>
  );
};
