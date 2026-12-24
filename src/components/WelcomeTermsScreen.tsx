import React, { useRef, useState } from 'react';
import { ArrowRight, Check, KeyRound, Mic, ShieldCheck } from 'lucide-react';
import { VortexLogoMark } from './AuthScreen';
import { MatrixRedBackground } from './MatrixRedBackground';

export const TERMS_STORAGE_KEY = 'vortex_terms_accepted_v2';
export const TERMS_VERSION = '2.0';

interface WelcomeTermsScreenProps {
  onAccept: () => void;
}

const TERMS_CLAUSES: Array<{ title: string; body: string }> = [
  {
    title: '1. Natureza do Software e Licenciamento de Uso',
    body: 'O Vortex Code é um aplicativo desktop para Windows que reúne conversação com inteligência artificial, modo ligação por voz em tempo real, compartilhamento de tela sob demanda, geração ilimitada de código e automação controlada do sistema e do navegador. O acesso é pessoal, intransferível e sujeito ao cumprimento integral destes Termos de Uso.',
  },
  {
    title: '2. Ações no PC, Navegador e Sistema de Permissões',
    body: 'O aplicativo pode solicitar ações como abrir programas, pesquisar na web, controlar abas pela extensão oficial ou executar comandos do Windows (incluindo desligamento e reinicialização). Nenhuma ação crítica é executada sem a decisão prévia e explícita do usuário no painel de permissão ("Permitir para sempre", "Permitir só para agora" ou "Negar permissão"). Ao escolher "Permitir para sempre", o usuário autoriza a execução automática futura daquela categoria até revogá-la nas Configurações.',
  },
  {
    title: '3. Responsabilidade Integral por Comandos e Códigos Executados',
    body: 'Qualquer comando, script, alteração de sistema ou arquivo gerado pela IA deve ser revisado antes de ser executado em ambientes sensíveis ou com dados importantes. O usuário reconhece ser o único e integral responsável por consequências decorrentes de comandos autorizados, desligamentos programados, exclusões de arquivos ou códigos executados em seu computador.',
  },
  {
    title: '4. Chaves de API (BYOK), Armazenamento em Nuvem e Recuperação',
    body: 'Para modelos pagos e vozes externas (Gemini, OpenAI, Anthropic, Groq, xAI, OpenRouter, ElevenLabs e Cartesia), o usuário utiliza suas próprias chaves de API. Todas as chaves verificadas, conversas, permissões permanentes, voz selecionada, cursor e preferências são vinculadas exclusivamente ao identificador único (UID) da conta do usuário no Firebase Firestore, permitindo recuperação automática ao sair da conta, trocar de dispositivo ou redefinir a senha. O usuário é exclusivamente responsável pelos custos, cotas e revogação de suas chaves junto aos respectivos provedores.',
  },
  {
    title: '5. Privacidade, Microfone e Visão de Tela ao Vivo',
    body: 'O acesso ao microfone é utilizado exclusivamente quando o usuário aciona o ditado ou inicia o modo Ligação por Voz. O compartilhamento de tela ao vivo (ícone de câmera verde) permanece desligado por padrão, só é ativado manualmente pelo usuário e é bloqueado automaticamente quando um modelo sem visão está selecionado. Nenhum áudio ou captura de tela é gravado em segundo plano sem ação visível e intencional do usuário.',
  },
  {
    title: '6. Conteúdo Gerado por Inteligência Artificial',
    body: 'As respostas, pesquisas em tempo real, códigos e recomendações são gerados por modelos automatizados de IA e podem eventualmente conter imprecisões, versões desatualizadas ou comportamentos inesperados. O Vortex Code não substitui auditoria técnica profissional, consultoria jurídica, médica ou financeira.',
  },
  {
    title: '7. Segurança da Conta e Uso Proibido',
    body: 'É estritamente proibido utilizar o Vortex Code para: (a) atividades ilícitas, invasões, criação de malware, automação abusiva ou ataques digitais; (b) tentar burlar controles de autenticação, regras de segurança do Firebase ou limites de provedores de API; (c) compartilhar ou revender acesso à conta de terceiros. O usuário deve manter sua senha e e-mail de recuperação em sigilo.',
  },
  {
    title: '8. Serviços de Terceiros e Extensão de Navegador',
    body: 'O funcionamento de determinados recursos depende da disponibilidade contínua de serviços externos (Firebase, provedores de IA, síntese de voz e busca na internet) e da extensão complementar do Vortex Code instalada manualmente pelo usuário no navegador. Não garantimos disponibilidade ininterrupta desses serviços de terceiros.',
  },
  {
    title: '9. Atualizações do Aplicativo e Revisão dos Termos',
    body: 'O Vortex Code pode receber atualizações automáticas de desempenho, segurança, interface e extensão. Sempre que houver alteração relevante nestes Termos, um novo aviso poderá ser exibido antes do uso contínuo do aplicativo.',
  },
  {
    title: '10. Conformidade Legal (LGPD e Marco Civil) e Aceite Final',
    body: 'O tratamento de dados cadastrais e preferências segue os princípios da Lei Geral de Proteção de Dados (Lei nº 13.709/2018) e do Marco Civil da Internet (Lei nº 12.965/2014). Ao marcar as caixas abaixo e clicar em "Aceitar termos e continuar", o usuário declara que leu, compreendeu e concorda de forma livre, expressa e inequívoca com todas as cláusulas acima.',
  },
];

export const WelcomeTermsScreen: React.FC<WelcomeTermsScreenProps> = ({ onAccept }) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollPct, setScrollPct] = useState(0);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptLiability, setAcceptLiability] = useState(false);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll <= 0) {
      setScrollPct(100);
      return;
    }
    setScrollPct(Math.min(100, Math.round((el.scrollTop / maxScroll) * 100)));
  };

  const canProceed = acceptTerms && acceptLiability;

  const handleConfirm = () => {
    if (!canProceed) return;
    try {
      localStorage.setItem(
        TERMS_STORAGE_KEY,
        JSON.stringify({ accepted: true, version: TERMS_VERSION, at: new Date().toISOString() })
      );
    } catch {
      // Ignore storage quota errors cleanly
    }
    onAccept();
  };

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center bg-[#090A0D] px-4 py-8 text-[#F2F3F5]">
      <MatrixRedBackground intensity="normal" />

      <div className="relative z-10 flex w-full max-w-[680px] flex-col overflow-hidden rounded-2xl border border-[#2A2D36] bg-[#121318]/92 shadow-[0_24px_80px_rgba(0,0,0,0.75)] backdrop-blur-md">
        {/* Header */}
        <div className="border-b border-[#23262F] px-6 py-5">
          <div className="flex items-center gap-3">
            <VortexLogoMark className="h-10 w-10 shrink-0" />
            <div>
              <h1 className="font-display text-xl font-semibold tracking-tight text-white">
                Bem-vindo ao Vortex Code
              </h1>
              <p className="mt-0.5 text-xs text-[#9AA2AE]">
                Antes de começar, leia com atenção e aceite os Termos de Uso e Responsabilidade.
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="flex items-center gap-2 rounded-lg border border-[#242731] bg-[#0E0F13]/90 px-3 py-2 text-xs text-[#C8CDD6]">
              <Mic className="h-3.5 w-3.5 shrink-0 text-[#E53935]" />
              <span>Voz rápida em tempo real</span>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-[#242731] bg-[#0E0F13]/90 px-3 py-2 text-xs text-[#C8CDD6]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#E53935]" />
              <span>Ações com permissão</span>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-[#242731] bg-[#0E0F13]/90 px-3 py-2 text-xs text-[#C8CDD6]">
              <KeyRound className="h-3.5 w-3.5 shrink-0 text-[#E53935]" />
              <span>APIs e chats na sua conta</span>
            </div>
          </div>
        </div>

        {/* Reading progress strip */}
        <div className="h-0.5 w-full bg-[#1C1F27]">
          <div
            className="h-full bg-[#E53935] transition-[width] duration-150"
            style={{ width: `${scrollPct}%` }}
          />
        </div>

        {/* Heavy Terms Container */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="max-h-[300px] space-y-4 overflow-y-auto px-6 py-4 text-xs leading-relaxed text-[#B6BDC9]"
        >
          <div className="flex items-center justify-between text-[11px] text-[#7E8794]">
            <span className="font-medium uppercase tracking-wider text-[#E53935]">
              Termo de Uso, Privacidade e Responsabilidade
            </span>
            <span>Versão {TERMS_VERSION} · Vigência imediata</span>
          </div>

          {TERMS_CLAUSES.map((clause) => (
            <section key={clause.title} className="space-y-1">
              <h2 className="font-display text-xs font-semibold text-[#F2F3F5]">{clause.title}</h2>
              <p className="text-[#9FA7B4]">{clause.body}</p>
            </section>
          ))}
        </div>

        {/* Mandatory checkboxes + CTA */}
        <div className="space-y-3 border-t border-[#23262F] bg-[#0F1014]/90 px-6 py-4">
          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[#D0D5DD]">
            <button
              type="button"
              role="checkbox"
              aria-checked={acceptTerms}
              onClick={() => setAcceptTerms((v) => !v)}
              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                acceptTerms
                  ? 'border-[#E53935] bg-[#E53935] text-white'
                  : 'border-[#3C414F] bg-[#16181F] hover:border-[#606778]'
              }`}
            >
              {acceptTerms && <Check className="h-3 w-3 stroke-[3]" />}
            </button>
            <span onClick={() => setAcceptTerms((v) => !v)}>
              Li e concordo integralmente com os <strong className="text-white">Termos de Uso, Política de Privacidade e Cláusulas de Responsabilidade</strong> do Vortex Code.
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[#D0D5DD]">
            <button
              type="button"
              role="checkbox"
              aria-checked={acceptLiability}
              onClick={() => setAcceptLiability((v) => !v)}
              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                acceptLiability
                  ? 'border-[#E53935] bg-[#E53935] text-white'
                  : 'border-[#3C414F] bg-[#16181F] hover:border-[#606778]'
              }`}
            >
              {acceptLiability && <Check className="h-3 w-3 stroke-[3]" />}
            </button>
            <span onClick={() => setAcceptLiability((v) => !v)}>
              Entendo que o aplicativo executa ações no PC e navegador somente com minha autorização e assumo total responsabilidade pelos comandos autorizados e pelas chaves de API da minha conta.
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-[#78808E]">
              {scrollPct < 85
                ? 'Role para ler todas as cláusulas antes de aceitar.'
                : 'Leitura concluída.'}
            </span>
            <button
              type="button"
              disabled={!canProceed}
              onClick={handleConfirm}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#E53935] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#DC2626] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <span>Aceitar termos e entrar</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
