import React, { useEffect, useRef } from 'react';

interface VortexCallSphereProps {
  energy: number;
  isAiSpeaking: boolean;
  isUserSpeaking: boolean;
  isThinking: boolean;
  micMuted: boolean;
  label: string;
  ariaLabel: string;
  onClick: () => void;
}

interface SphereParticle {
  // Base unit-sphere spherical coordinates
  theta: number;
  phi: number;
  // Base Cartesian unit vector
  bx: number;
  by: number;
  bz: number;
  // Per-particle jitter & harmonic phase
  seed: number;
  size: number;
  layer: number; // 0 = dense outer liquid shell, 1 = swirling mid-vortex, 2 = bright inner dust
}

const PARTICLE_COUNT = 2200;

function createParticles(count: number): SphereParticle[] {
  const list: SphereParticle[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const y = 1 - t * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    const bx = Math.cos(theta) * r;
    const bz = Math.sin(theta) * r;
    const phi = Math.acos(Math.max(-1, Math.min(1, y)));

    // Deterministic pseudo-random distribution so particles never flicker or re-allocate
    const h = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    const rand = h - Math.floor(h);
    const layer = rand < 0.62 ? 0 : rand < 0.87 ? 1 : 2;
    const size =
      layer === 2
        ? 0.9 + (rand * 17) % 1.3
        : layer === 1
          ? 0.85 + (rand * 23) % 1.25
          : 0.75 + (rand * 29) % 1.35;

    list.push({
      theta,
      phi,
      bx,
      by: y,
      bz,
      seed: rand * Math.PI * 2,
      size,
      layer,
    });
  }
  return list;
}

const PARTICLES = createParticles(PARTICLE_COUNT);

export const VortexCallSphere: React.FC<VortexCallSphereProps> = ({
  energy,
  isAiSpeaking,
  isUserSpeaking,
  isThinking,
  micMuted,
  label,
  ariaLabel,
  onClick,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    energy,
    isAiSpeaking,
    isUserSpeaking,
    isThinking,
    micMuted,
  });

  useEffect(() => {
    stateRef.current = {
      energy,
      isAiSpeaking,
      isUserSpeaking,
      isThinking,
      micMuted,
    };
  }, [energy, isAiSpeaking, isUserSpeaking, isThinking, micMuted]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let rafId = 0;
    let time = 0;
    let yaw = 0;
    let pitch = 0.28;
    let smoothEnergy = 0;
    let smoothAgitation = 0;
    let lastTs = performance.now();

    const resize = () => {
      const parent = canvas.parentElement;
      const cssSize = parent ? Math.min(parent.clientWidth, parent.clientHeight) : 340;
      const dim = Math.max(240, Math.min(440, cssSize));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(dim * dpr);
      canvas.height = Math.round(dim * dpr);
      canvas.style.width = `${dim}px`;
      canvas.style.height = `${dim}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const drawFrame = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      const s = stateRef.current;
      const targetEnergy = s.micMuted && !s.isAiSpeaking ? 0 : Math.max(0, Math.min(1, s.energy));
      const targetAgitation = s.isAiSpeaking
        ? 0.72 + targetEnergy * 0.65
        : s.isThinking
          ? 0.48
          : s.isUserSpeaking
            ? 0.22 + targetEnergy * 0.35
            : 0.08;

      smoothEnergy += (targetEnergy - smoothEnergy) * Math.min(1, dt * 11);
      smoothAgitation += (targetAgitation - smoothAgitation) * Math.min(1, dt * 6);

      // Rotate slowly when listening, swirl faster and agitate when AI speaks
      const rotSpeed = s.isAiSpeaking
        ? 0.95 + smoothEnergy * 1.4
        : s.isThinking
          ? 0.65
          : 0.16 + smoothEnergy * 0.28;
      yaw += dt * rotSpeed;
      pitch = 0.26 + Math.sin(time * 0.55) * (s.isAiSpeaking ? 0.24 : 0.11);
      time += dt * (1 + smoothAgitation * 1.85);

      const width = canvas.clientWidth || 340;
      const height = canvas.clientHeight || 340;
      const cx = width / 2;
      const cy = height / 2;
      const baseRadius = Math.min(width, height) * (0.31 + smoothEnergy * 0.065);

      ctx.clearRect(0, 0, width, height);

      // 1. Deep blood-red outer aura
      ctx.globalCompositeOperation = 'source-over';
      const auraGrad = ctx.createRadialGradient(cx, cy, baseRadius * 0.15, cx, cy, baseRadius * 1.58);
      auraGrad.addColorStop(0, `rgba(229, 24, 34, ${(0.28 + smoothEnergy * 0.32).toFixed(3)})`);
      auraGrad.addColorStop(0.45, `rgba(130, 8, 16, ${(0.22 + smoothEnergy * 0.2).toFixed(3)})`);
      auraGrad.addColorStop(0.78, `rgba(60, 2, 6, ${(0.08 + smoothEnergy * 0.09).toFixed(3)})`);
      auraGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * 1.58, 0, Math.PI * 2);
      ctx.fill();

      // 2. Deforming liquid surface silhouette (layered harmonic closed curves)
      const deformAmp = baseRadius * (0.045 + smoothAgitation * 0.075 + smoothEnergy * 0.065);
      const drawLiquidBlob = (
        scale: number,
        phaseOffset: number,
        freqA: number,
        freqB: number,
        fillStyle: string | CanvasGradient,
        strokeStyle?: string
      ) => {
        ctx.beginPath();
        const steps = 84;
        for (let i = 0; i <= steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          const wave =
            Math.sin(a * freqA + time * 1.9 + phaseOffset) * 0.55 +
            Math.cos(a * freqB - time * 1.45 + phaseOffset * 1.3) * 0.32 +
            Math.sin(a * (freqA + 2) + time * 2.8) * 0.13;
          const r = baseRadius * scale + wave * deformAmp * scale;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = fillStyle;
        ctx.fill();
        if (strokeStyle) {
          ctx.strokeStyle = strokeStyle;
          ctx.lineWidth = s.isAiSpeaking ? 1.4 : 0.9;
          ctx.stroke();
        }
      };

      const bodyGrad = ctx.createRadialGradient(
        cx - baseRadius * 0.18,
        cy - baseRadius * 0.2,
        baseRadius * 0.08,
        cx,
        cy,
        baseRadius * 1.05
      );
      bodyGrad.addColorStop(0, 'rgba(180, 14, 24, 0.52)');
      bodyGrad.addColorStop(0.55, 'rgba(92, 6, 12, 0.42)');
      bodyGrad.addColorStop(1, 'rgba(28, 2, 4, 0.16)');
      drawLiquidBlob(1.0, 0, 3, 5, bodyGrad, `rgba(229, 57, 53, ${(0.28 + smoothEnergy * 0.42).toFixed(3)})`);

      const innerBlobGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, baseRadius * 0.72);
      innerBlobGrad.addColorStop(0, `rgba(255, 86, 86, ${(0.35 + smoothEnergy * 0.38).toFixed(3)})`);
      innerBlobGrad.addColorStop(0.52, 'rgba(140, 8, 16, 0.28)');
      innerBlobGrad.addColorStop(1, 'rgba(50, 2, 6, 0)');
      drawLiquidBlob(0.76, 1.8, 4, 3, innerBlobGrad);

      // 3. Bright glowing core
      ctx.globalCompositeOperation = 'lighter';
      const coreScale = 0.26 + smoothEnergy * 0.16 + Math.sin(time * 2.7) * 0.025;
      const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, baseRadius * coreScale * 2.2);
      coreGrad.addColorStop(0, `rgba(255, 224, 224, ${(0.55 + smoothEnergy * 0.4).toFixed(3)})`);
      coreGrad.addColorStop(0.28, `rgba(255, 72, 72, ${(0.62 + smoothEnergy * 0.28).toFixed(3)})`);
      coreGrad.addColorStop(0.6, `rgba(175, 14, 22, ${(0.26 + smoothEnergy * 0.2).toFixed(3)})`);
      coreGrad.addColorStop(1, 'rgba(80, 0, 8, 0)');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * coreScale * 2.2, 0, Math.PI * 2);
      ctx.fill();

      // 4. 2,200 Fibonacci-distributed 3D particles with liquid spherical harmonic deformation
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const cosX = Math.cos(pitch);
      const sinX = Math.sin(pitch);
      const perspective = baseRadius * 3.1;

      const liquidStrength = 0.065 + smoothAgitation * 0.145 + smoothEnergy * 0.12;
      const swirlTwist = s.isAiSpeaking ? 0.55 + smoothEnergy * 0.8 : 0.18;

      for (let i = 0; i < PARTICLES.length; i++) {
        const p = PARTICLES[i];

        // Spherical harmonic liquid wave displacement
        const wave1 = Math.sin(p.phi * 3.0 + time * 1.7 + p.theta * 2.0 + p.seed);
        const wave2 = Math.cos(p.theta * 4.0 - time * 1.35 + p.phi * 2.0);
        const wave3 = s.isAiSpeaking ? Math.sin(p.phi * 7.0 - time * 3.6 + p.seed) * 0.45 : 0;
        const disp = (wave1 * 0.55 + wave2 * 0.45 + wave3) * liquidStrength;

        const layerRadius =
          p.layer === 2 ? 0.44 + Math.sin(time * 2.1 + p.seed) * 0.06 : p.layer === 1 ? 0.78 : 1.0;

        const r = baseRadius * (layerRadius + disp);

        // Gentle vortex twist around Y axis
        const twist = p.by * swirlTwist * Math.sin(time * 0.7 + p.layer);
        const cosT = Math.cos(twist);
        const sinT = Math.sin(twist);
        const tx = p.bx * cosT - p.bz * sinT;
        const tz = p.bx * sinT + p.bz * cosT;

        // Rotate Y then X
        const x1 = tx * cosY - tz * sinY;
        const z1 = tx * sinY + tz * cosY;
        const y2 = p.by * cosX - z1 * sinX;
        const z2 = p.by * sinX + z1 * cosX;

        const zScaled = z2 * r;
        const scale = perspective / (perspective - zScaled);
        const sx = cx + x1 * r * scale;
        const sy = cy + y2 * r * scale;

        // Depth cueing: brighter & larger on front hemisphere
        const depthNorm = Math.max(0, Math.min(1, (z2 + 1) * 0.5));
        const alpha =
          (0.16 + depthNorm * 0.72) *
          (p.layer === 2 ? 0.92 : p.layer === 1 ? 0.65 : 0.78) *
          (0.75 + smoothEnergy * 0.35);

        const dotSize = p.size * (0.62 + depthNorm * 0.95) * (1 + smoothEnergy * 0.25);

        // Color ramp: deep blood red (back) -> crimson (mid) -> scarlet/white-hot (front/core)
        let color: string;
        if (p.layer === 2 && depthNorm > 0.45) {
          color = `rgba(255, ${Math.round(150 + depthNorm * 95)}, ${Math.round(145 + depthNorm * 90)}, ${Math.min(0.95, alpha).toFixed(2)})`;
        } else if (depthNorm > 0.72) {
          color = `rgba(255, ${Math.round(74 + smoothEnergy * 60)}, ${Math.round(72 + smoothEnergy * 55)}, ${Math.min(0.92, alpha).toFixed(2)})`;
        } else if (depthNorm > 0.38) {
          color = `rgba(218, 28, 34, ${alpha.toFixed(2)})`;
        } else {
          color = `rgba(128, 8, 16, ${(alpha * 0.85).toFixed(2)})`;
        }

        ctx.fillStyle = color;
        ctx.fillRect(sx - dotSize * 0.5, sy - dotSize * 0.5, dotSize, dotSize);
      }

      // 5. Fine orbiting vortex filament ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(yaw * 0.35);
      ctx.scale(1, 0.36 + Math.sin(time * 0.8) * 0.08);
      ctx.beginPath();
      const ringR = baseRadius * (1.16 + smoothEnergy * 0.12);
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(239, 68, 68, ${(0.18 + smoothAgitation * 0.28).toFixed(3)})`;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();

      ctx.globalCompositeOperation = 'source-over';
      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className="group relative flex h-[300px] w-[300px] cursor-pointer select-none items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E53935]/70 sm:h-[360px] sm:w-[360px]"
    >
      <canvas
        ref={canvasRef}
        className="pointer-events-none block h-full w-full"
        aria-hidden="true"
      />
      <span className="pointer-events-none absolute bottom-4 rounded-full bg-black/45 px-3 py-1 text-[11px] font-medium tracking-wide text-[#FFE4E6]/90 opacity-85 backdrop-blur-sm transition-opacity group-hover:opacity-100">
        {label}
      </span>
    </button>
  );
};
