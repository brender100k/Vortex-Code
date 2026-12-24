import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { AlertCircle, ArrowRight, ChevronDown, ChevronUp, ExternalLink, Info, Loader2 } from 'lucide-react';
import { auth, firebaseConfig } from '../lib/firebase';

type AuthMode = 'login' | 'signup' | 'reset';

export const VortexLogoMark: React.FC<{ className?: string }> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
    <rect width="36" height="36" rx="9" fill="#1C1E23" stroke="#2E323A" strokeWidth="1" />
    <path
      d="M10.5 11.5L18 25.5L25.5 11.5"
      stroke="#F2F3F5"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="18" cy="12.5" r="2.6" fill="#E53935" />
  </svg>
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
  const [showSetupNotice, setShowSetupNotice] = useState(false);

  const mapAuthError = (err: unknown): string => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code === 'auth/operation-not-allowed') {
      setShowSetupNotice(true);
      return 'O método E-mail/Senha ainda não foi ativado no Firebase Console. Siga o aviso abaixo para ativar em segundos.';
    }
    const map: Record<string, string> = {
      'auth/invalid-credential': 'E-mail ou senha incorretos.',
      'auth/user-not-found': 'Nenhuma conta encontrada com este e-mail.',
      'auth/wrong-password': 'Senha incorreta.',
      'auth/email-already-in-use': 'Este e-mail já está cadastrado. Tente entrar.',
      'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
      'auth/invalid-email': 'Digite um endereço de e-mail válido.',
      'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns instantes e tente novamente.',
    };
    return map[code] || (err instanceof Error ? err.message : 'Erro ao autenticar.');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Informe seu e-mail.');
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
        await sendPasswordResetEmail(auth, cleanEmail);
        setInfo('Enviamos um link de recuperação para o seu e-mail.');
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const consoleAuthUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#0F1012] px-4 py-10 text-[#F2F3F5]">
      <div className="w-full max-w-[420px]">
        <div className="mb-8 flex flex-col items-center text-center">
          <VortexLogoMark className="mb-4 h-11 w-11" />
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F2F3F5]">
            Vortex Code
          </h1>
          <p className="mt-1.5 text-sm text-[#98A0AB]">
            Assistente desktop para Windows, voz e controle seguro do PC
          </p>
        </div>

        <div className="rounded-2xl border border-[#27292F] bg-[#16171A] p-6">
          <div className="mb-5 grid grid-cols-3 gap-1 rounded-lg bg-[#0F1012] p-1">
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
                    ? 'bg-[#22252C] text-white'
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
                <label className="mb-1.5 block text-xs font-medium text-[#B0B7C3]">
                  Nome
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Como prefere aparecer no perfil"
                  className="w-full rounded-lg border border-[#2A2D35] bg-[#101114] px-3.5 py-2.5 text-sm text-[#F2F3F5] placeholder-[#5A6270] transition-colors focus:border-[#4A505E]"
                  autoComplete="name"
                />
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#B0B7C3]">
                E-mail
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@exemplo.com"
                required
                className="w-full rounded-lg border border-[#2A2D35] bg-[#101114] px-3.5 py-2.5 text-sm text-[#F2F3F5] placeholder-[#5A6270] transition-colors focus:border-[#4A505E]"
                autoComplete="email"
              />
            </div>

            {mode !== 'reset' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#B0B7C3]">
                  Senha
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  required
                  className="w-full rounded-lg border border-[#2A2D35] bg-[#101114] px-3.5 py-2.5 text-sm text-[#F2F3F5] placeholder-[#5A6270] transition-colors focus:border-[#4A505E]"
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
                  className="w-full rounded-lg border border-[#2A2D35] bg-[#101114] px-3.5 py-2.5 text-sm text-[#F2F3F5] placeholder-[#5A6270] transition-colors focus:border-[#4A505E]"
                  autoComplete="new-password"
                />
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-[#E53935]/40 bg-[#E53935]/10 px-3 py-2.5 text-xs text-[#FCA5A5]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F87171]" />
                <span>{error}</span>
              </div>
            )}

            {info && (
              <div className="flex items-start gap-2 rounded-lg border border-[#22C55E]/35 bg-[#22C55E]/10 px-3 py-2.5 text-xs text-[#86EFAC]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#4ADE80]" />
                <span>{info}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#E53935] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#DC2626] disabled:opacity-60"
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
                onClick={() => setMode('reset')}
                className="text-[#B8C0CC] underline-offset-2 hover:text-white hover:underline"
              >
                Esqueci a senha
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-[#24272E] bg-[#141518]">
          <button
            type="button"
            onClick={() => setShowSetupNotice((v) => !v)}
            className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-medium text-[#A4ACB8] transition-colors hover:text-[#F2F3F5]"
          >
            <span className="flex items-center gap-2">
              <Info className="h-3.5 w-3.5 text-[#E53935]" />
              Configuração Firebase (E-mail e Senha)
            </span>
            {showSetupNotice ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
          {showSetupNotice && (
            <div className="border-t border-[#22252C] px-4 py-3 text-xs leading-relaxed text-[#9AA2AE]">
              <p>
                Por padrão, o Firebase é provisionado apenas com login Google. Para usar{' '}
                <strong className="text-[#E4E7EC]">E-mail e senha</strong> sem Google:
              </p>
              <ol className="mt-2 list-decimal space-y-1 pl-4">
                <li>Abra o Console do Firebase do seu projeto.</li>
                <li>Vá em Authentication → Sign-in method.</li>
                <li>Clique em E-mail/senha, ative e salve.</li>
              </ol>
              <a
                href={consoleAuthUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-1.5 font-medium text-[#F2F3F5] underline underline-offset-2 hover:text-[#FF7B72]"
              >
                <span>Abrir Authentication no Console</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
