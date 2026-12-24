import React, { useEffect, useState } from 'react';
import { VortexLogoMark } from './AuthScreen';
import { MatrixRedBackground } from './MatrixRedBackground';

interface SplashScreenProps {
  ready: boolean;
  onFinished: () => void;
}

const STAGES = [
  'Inicializando Vortex Code...',
  'Carregando motor de voz, código e visão...',
  'Sincronizando sua conta e chaves salvas...',
];

export const SplashScreen: React.FC<SplashScreenProps> = ({ ready, onFinished }) => {
  const [progress, setProgress] = useState(12);
  const [stageIndex, setStageIndex] = useState(0);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const start = Date.now();
    const minDuration = 1650;

    const timer = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const target = ready ? Math.min(100, Math.round((elapsed / minDuration) * 100)) : Math.min(86, Math.round((elapsed / minDuration) * 86));
      setProgress((prev) => (target > prev ? target : prev));

      if (elapsed < 580) setStageIndex(0);
      else if (elapsed < 1180) setStageIndex(1);
      else setStageIndex(2);

      if (ready && elapsed >= minDuration) {
        setProgress(100);
        window.clearInterval(timer);
        setFading(true);
        window.setTimeout(onFinished, 360);
      }
    }, 45);

    return () => window.clearInterval(timer);
  }, [ready, onFinished]);

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#090A0D] px-6 text-[#F2F3F5] transition-opacity duration-300 ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <MatrixRedBackground intensity="normal" />

      <div className="relative z-10 flex w-full max-w-sm flex-col items-center text-center">
        <div className="relative mb-6 flex h-20 w-20 items-center justify-center">
          <div className="absolute inset-0 animate-ping rounded-2xl border border-[#E53935]/35" style={{ animationDuration: '2.2s' }} />
          <div className="absolute -inset-2 rounded-3xl bg-[#E53935]/12 blur-xl" />
          <VortexLogoMark className="relative h-14 w-14 shadow-[0_0_32px_rgba(229,57,53,0.35)]" />
        </div>

        <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
          Vortex Code
        </h1>
        <p className="mt-1.5 text-xs text-[#9AA2AE]">
          Assistente Desktop Windows · Voz, Código e Controle Seguro
        </p>

        <div className="mt-8 w-full">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1C1F26]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#B91C1C] via-[#E53935] to-[#FF6B66] transition-[width] duration-150"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-3 flex items-center justify-between text-[11px] text-[#8E96A4]">
            <span>{STAGES[stageIndex]}</span>
            <span className="font-mono tabular-nums text-[#E53935]">{progress}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};
