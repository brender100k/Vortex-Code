import React, { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  MailCheck,
  ShieldCheck,
} from 'lucide-react';
import { auth, firebaseConfig, setAuthFlowInProgress } from '../lib/firebase';
import { MatrixRedBackground } from './MatrixRedBackground';

type AuthMode = 'login' | 'signup' | 'reset';
const MIN_PASSWORD_LENGTH = 10;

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
  const [resendingVerify, setResendingVerify] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [resetSentTo, setResetSentTo] = useState('');
  const [needsVerifyEmail, setNeedsVerifyEmail] = useState('');
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  const mapAuthError = (err: unknown): string => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    const map: Record<string, string> = {
      'auth/invalid-credential': 'E-mail ou senha incorretos.',
      'auth/user-not-found': 'Nenhuma conta encontrada com este e-mail.',
      'auth/wrong-password': 'Senha incorreta.',
      'auth/email-already-in-use': 'Este e-mail já está cadastrado. Tente entrar ou confirmar sua caixa de entrada.',
      'auth/weak-password': `A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`,
      'auth/invalid-email': 'Digite um endereço de e-mail válido.',
      'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns instantes e tente novamente.',
      'auth/network-request-failed': 'Sem conexão com a internet para falar com o servidor.',
      'auth/unauthorized-domain': 'Domínio não autorizado no Firebase Auth.',
      'auth/operation-not-allowed': 'O login por E-mail/Senha não está ativo no projeto Firebase.',
      'auth/missing-email': 'Informe seu e-mail para continuar.',
    };
    return map[code] || (err instanceof Error ? err.message : 'Erro ao autenticar.');
  };

  const handleResendVerification = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setError('Informe seu e-mail e senha acima para reenviar o link de confirmação.');
      return;
    }
    if (cooldown > 0) return;

    setResendingVerify(true);
    setError('');
    setInfo('');
    setAuthFlowInProgress(true);
    try {
      auth.languageCode = 'pt-BR';
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      if (cred.user.emailVerified) {
        await cred.user.getIdToken(true);
        setAuthFlowInProgress(false);
        return;
      }
      await sendEmailVerification(cred.user);
      await signOut(auth);
      setNeedsVerifyEmail(cleanEmail);
      setCooldown(30);
      setInfo(`Reenviamos o link de confirmação para ${cleanEmail}.`);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setAuthFlowInProgress(false);
      setResendingVerify(false);
    }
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

    if (mode === 'reset' && cooldown > 0) return;

    setLoading(true);
    try {
      if (mode === 'login') {
        setNeedsVerifyEmail('');
        setAuthFlowInProgress(true);
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        await cred.user.reload();
        if (!cred.user.emailVerified) {
          await signOut(auth);
          setNeedsVerifyEmail(cleanEmail);
          setError(
            'Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada e a pasta Spam / Lixo eletrônico.'
          );
          return;
        }
        // Force fresh ID token so Firestore immediately sees email_verified == true
        await cred.user.getIdToken(true);
      } else if (mode === 'signup') {
        if (password.length < MIN_PASSWORD_LENGTH) {
          setError(`A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`);
          return;
        }
        if (password !== confirmPassword) {
          setError('As senhas não coincidem.');
          return;
        }

        setAuthFlowInProgress(true);
        auth.languageCode = 'pt-BR';
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim().slice(0, 60) });
        }
        await sendEmailVerification(cred.user);
        await signOut(auth);

        setNeedsVerifyEmail(cleanEmail);
        setCooldown(30);
        setMode('login');
        setConfirmPassword('');
        setInfo(
          `Conta criada! Enviamos o link de confirmação para ${cleanEmail}. Só é possível entrar após confirmar o e-mail.`
        );
      } else {
        auth.languageCode = 'pt-BR';
        await sendPasswordResetEmail(auth, cleanEmail);
        setResetSentTo(cleanEmail);
        setCooldown(30);
        setInfo(`Solicitação de redefinição enviada para ${cleanEmail}.`);
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setAuthFlowInProgress(false);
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
                  setResetSentTo('');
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
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="block text-xs font-medium text-[#B0B7C3]">Senha</label>
                  {mode === 'signup' && (
                    <span
                      className={`text-[11px] tabular-nums ${
                        password.length >= MIN_PASSWORD_LENGTH ? 'text-[#4ADE80]' : 'text-[#7E8794]'
                      }`}
                    >
                      {password.length}/{MIN_PASSWORD_LENGTH}+ caracteres
                    </span>
                  )}
                </div>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === 'signup'
                      ? `Mínimo ${MIN_PASSWORD_LENGTH} caracteres`
                      : 'Digite sua senha'
                  }
                  minLength={mode === 'signup' ? MIN_PASSWORD_LENGTH : undefined}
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
                  minLength={MIN_PASSWORD_LENGTH}
                  required
                  className="w-full rounded-lg border border-[#2C303A] bg-[#0D0E12] px-3.5 py-2.5 text-sm text-[#F2F3F5] placeholder-[#5A6270] transition-colors focus:border-[#E53935]/70"
                  autoComplete="new-password"
                />
              </div>
            )}

            {error && (
              <div className="space-y-2 rounded-lg border border-[#E53935]/45 bg-[#E53935]/12 px-3 py-2.5 text-xs text-[#FCA5A5]">
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F87171]" />
                  <span>{error}</span>
                </div>
                {needsVerifyEmail && mode === 'login' && (
                  <button
                    type="button"
                    disabled={resendingVerify || cooldown > 0}
                    onClick={() => void handleResendVerification()}
                    className="ml-6 inline-flex items-center gap-1.5 font-medium text-white underline underline-offset-2 hover:text-[#FCA5A5] disabled:opacity-50"
                  >
                    {resendingVerify ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <MailCheck className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {cooldown > 0
                        ? `Reenviar confirmação em ${cooldown}s`
                        : 'Reenviar e-mail de confirmação'}
                    </span>
                  </button>
                )}
              </div>
            )}

            {info && (
              <div className="space-y-1.5 rounded-lg border border-[#22C55E]/35 bg-[#22C55E]/10 px-3 py-2.5 text-xs leading-relaxed text-[#A7F3D0]">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#4ADE80]" />
                  <span className="font-medium text-[#DCFCE7]">{info}</span>
                </div>
                {mode === 'login' && needsVerifyEmail && (
                  <p className="pl-6 text-[11px] text-[#BBF7D0]/90">
                    Abra seu e-mail (confira também <strong className="text-white">Spam</strong> ou{' '}
                    <strong className="text-white">Lixo eletrônico</strong>), clique no link de
                    verificação e depois entre normalmente.
                  </p>
                )}
                {mode === 'reset' && resetSentTo && (
                  <p className="pl-6 text-[11px] text-[#BBF7D0]/90">
                    Confira a pasta <strong className="text-white">Spam</strong>,{' '}
                    <strong className="text-white">Lixo eletrônico</strong> ou{' '}
                    <strong className="text-white">Promoções</strong> (remetente:{' '}
                    <span className="font-mono text-[10.5px]">
                      noreply@{firebaseConfig.projectId}.firebaseapp.com
                    </span>
                    ). Se não chegar em alguns minutos, confirme se digitou exatamente o mesmo
                    e-mail usado ao criar a conta.
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || (mode === 'reset' && cooldown > 0)}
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
                        ? 'Criar conta e verificar e-mail'
                        : cooldown > 0
                          ? `Reenviar link em ${cooldown}s`
                          : 'Enviar link de recuperação'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-4 flex items-center justify-between text-xs text-[#7E8794]">
            <span>Verificação de e-mail obrigatória</span>
            {mode === 'login' && (
              <button
                type="button"
                onClick={() => {
                  setMode('reset');
                  setError('');
                  setInfo('');
                  setNeedsVerifyEmail('');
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
