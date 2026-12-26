import React, { useEffect, useRef } from 'react';
import { DEFAULT_SPHERE_COLOR, deriveSpherePalette, rgba } from '../lib/sphereColors';

export type SphereBehaviorMode = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';

interface VortexCallSphereProps {
  energy: number;
  isAiSpeaking: boolean;
  isUserSpeaking: boolean;
  isThinking: boolean;
  micMuted?: boolean;
  mode?: SphereBehaviorMode;
  color?: string;
  variant?: 'full' | 'mini';
  size?: number;
  label?: string;
  ariaLabel?: string;
  onClick?: () => void;
}

interface SphereParticle {
  theta: number;
  phi: number;
  bx: number;
  by: number;
  bz: number;
  seed: number;
  size: number;
  layer: number;
}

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

    const h = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    const rand = h - Math.floor(h);
    const layer = rand < 0.62 ? 0 : rand < 0.87 ? 1 : 2;
    const size =
      layer === 2
        ? 0.9 + ((rand * 17) % 1.3)
        : layer === 1
          ? 0.85 + ((rand * 23) % 1.25)
          : 0.75 + ((rand * 29) % 1.35);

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

const FULL_PARTICLES = createParticles(2000);
const MINI_PARTICLES = createParticles(92);

export const VortexCallSphere: React.FC<VortexCallSphereProps> = ({
  energy,
  isAiSpeaking,
  isUserSpeaking,
  isThinking,
  micMuted = false,
  mode,
  color = DEFAULT_SPHERE_COLOR,
  variant = 'full',
  size,
  label = '',
  ariaLabel = 'Esfera de voz reativa Vortex',
  onClick,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    energy,
    isAiSpeaking,
    isUserSpeaking,
    isThinking,
    micMuted,
    mode,
    color,
    variant,
  });

  useEffect(() => {
    stateRef.current = {
      energy,
      isAiSpeaking,
      isUserSpeaking,
      isThinking,
      micMuted,
      mode,
      color,
      variant,
    };
  }, [energy, isAiSpeaking, isUserSpeaking, isThinking, micMuted, mode, color, variant]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const isMini = variant === 'mini';
    const particles = isMini ? MINI_PARTICLES : FULL_PARTICLES;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let time = 0;
    let waveTime = 0;
    let yaw = 0;
    let pitch = 0.22;
    let roll = 0;
    let leanX = 0;
    let leanY = 0;

    let smoothEnergy = 0;
    let prevEnergy = 0;
    let syllablePulse = 0;
    let wListen = 0;
    let wThink = 0;
    let wSpeak = 0;
    let lastTs = performance.now();
    let lastRenderTs = 0;
    const minFrameInterval = isMini ? 1000 / 24 : 0; // Low-CPU ~24fps cap for mini floating panel

    const resize = () => {
      if (isMini) {
        const dim = size || 38;
        canvas.width = dim;
        canvas.height = dim;
        canvas.style.width = `${dim}px`;
        canvas.style.height = `${dim}px`;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        return;
      }
      const parent = canvas.parentElement;
      const cssSize = size || (parent ? Math.min(parent.clientWidth, parent.clientHeight) : 340);
      const dim = Math.max(140, Math.min(440, cssSize));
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
      if (minFrameInterval > 0 && ts - lastRenderTs < minFrameInterval) {
        rafId = requestAnimationFrame(drawFrame);
        return;
      }
      const dt = Math.min(0.06, Math.max(0.004, (ts - lastTs) / 1000));
      lastTs = ts;
      lastRenderTs = ts;

      const s = stateRef.current;
      const palette = deriveSpherePalette(s.color);

      const resolvedMode: SphereBehaviorMode = s.mode
        ? s.mode
        : s.isAiSpeaking
          ? 'speaking'
          : s.isThinking
            ? 'thinking'
            : s.isUserSpeaking
              ? 'listening'
              : 'idle';

      const targetListen = resolvedMode === 'listening' ? 1 : 0;
      const targetThink = resolvedMode === 'thinking' ? 1 : 0;
      const targetSpeak = resolvedMode === 'speaking' ? 1 : 0;

      const blendSpeed = 1 - Math.exp(-6.5 * dt);
      wListen += (targetListen - wListen) * blendSpeed;
      wThink += (targetThink - wThink) * blendSpeed;
      wSpeak += (targetSpeak - wSpeak) * blendSpeed;

      const rawEnergy = s.micMuted && resolvedMode !== 'speaking' ? 0 : Math.max(0, Math.min(1, s.energy));
      // Faster syllable attack when speaking so each spoken syllable pulses vividly
      const energyRate = rawEnergy > smoothEnergy ? 24 : 9.5;
      smoothEnergy += (rawEnergy - smoothEnergy) * (1 - Math.exp(-energyRate * dt));

      const transient = Math.max(0, rawEnergy - prevEnergy);
      prevEnergy += (rawEnergy - prevEnergy) * (1 - Math.exp(-16 * dt));
      syllablePulse = Math.max(syllablePulse * Math.exp(-10 * dt), Math.min(1, transient * 2.6 + smoothEnergy * 0.85));

      const motionScale = reducedMotion ? 0.22 : 1;
      const rotSpeed =
        (0.14 + wListen * 0.14 + wThink * 1.18 + wSpeak * (0.65 + smoothEnergy * 0.95)) * motionScale;
      yaw += dt * rotSpeed;
      time += dt * (1 + wThink * 0.85 + wSpeak * 1.15) * motionScale;
      waveTime += dt * (1.2 + wThink * 2.6) * motionScale;

      // Living postures:
      // - Idle: upright, gentle breath
      // - Listening: leans forward & tilts attentively (+pitch, slight roll, forward/down shift)
      // - Thinking: swirling helical waves + upright orbital gyro tilt
      // - Speaking: expressive syllable bounce + upright radial bloom
      const breathPhase = Math.sin(time * 1.45) + 0.35 * Math.sin(time * 2.9);
      const idleScale = 1 + (1 - Math.min(1, wListen + wThink + wSpeak)) * 0.048 * breathPhase;

      const targetPitch = 0.16 + wListen * 0.34 + wThink * 0.14 * Math.sin(time * 1.1) + wSpeak * 0.12 * Math.sin(time * 2.4);
      const targetRoll = wListen * -0.22 + wThink * 0.16 * Math.cos(time * 0.9);
      const targetLeanX = wListen * -0.045;
      const targetLeanY = wListen * 0.055 - wSpeak * syllablePulse * 0.02;

      const postureBlend = 1 - Math.exp(-5.5 * dt);
      pitch += (targetPitch - pitch) * postureBlend;
      roll += (targetRoll - roll) * postureBlend;
      leanX += (targetLeanX - leanX) * postureBlend;
      leanY += (targetLeanY - leanY) * postureBlend;

      const width = isMini ? canvas.width : canvas.clientWidth || 340;
      const height = isMini ? canvas.height : canvas.clientHeight || 340;
      const cx = width * (0.5 + leanX);
      const cy = height * (0.5 + leanY);
      const pulseExpansion =
        wSpeak * (smoothEnergy * (isMini ? 0.18 : 0.09) + syllablePulse * (isMini ? 0.22 : 0.105)) +
        wListen * smoothEnergy * (isMini ? 0.08 : 0.04);
      const baseRadius = Math.min(width, height) * (isMini ? 0.33 : 0.31) * idleScale * (1 + pulseExpansion);

      ctx.clearRect(0, 0, width, height);

      // 1. Volumetric outer aura
      ctx.globalCompositeOperation = 'source-over';
      const auraIntensity = 0.24 + smoothEnergy * 0.26 + wSpeak * syllablePulse * 0.18 + wThink * 0.08;
      const auraRadius = baseRadius * (isMini ? 1.38 : 1.58);
      const auraGrad = ctx.createRadialGradient(cx, cy, baseRadius * 0.12, cx, cy, auraRadius);
      auraGrad.addColorStop(0, rgba(palette.base, auraIntensity));
      auraGrad.addColorStop(0.5, rgba(palette.deep, auraIntensity * 0.55));
      auraGrad.addColorStop(1, rgba(palette.auraOuter, 0));
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, auraRadius, 0, Math.PI * 2);
      ctx.fill();

      // 2. Liquid deforming silhouette (full mode renders dual harmonic shells; mini keeps single ultra-light glow shell)
      if (!isMini) {
        const deformAmp = baseRadius * (0.035 + wThink * 0.065 + wSpeak * (0.04 + syllablePulse * 0.09) + wListen * 0.025);
        const drawLiquidBlob = (
          scale: number,
          phaseOffset: number,
          freqA: number,
          freqB: number,
          fillStyle: string | CanvasGradient,
          strokeStyle?: string
        ) => {
          ctx.beginPath();
          const steps = 76;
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
            ctx.lineWidth = wSpeak > 0.3 ? 1.4 : 0.9;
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
        bodyGrad.addColorStop(0, rgba(palette.mid, 0.5));
        bodyGrad.addColorStop(0.58, rgba(palette.deep, 0.4));
        bodyGrad.addColorStop(1, rgba(palette.auraOuter, 0.14));
        drawLiquidBlob(1.0, 0, 3, 5, bodyGrad, rgba(palette.base, 0.26 + smoothEnergy * 0.38));

        const innerBlobGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, baseRadius * 0.72);
        innerBlobGrad.addColorStop(0, rgba(palette.bright, 0.32 + smoothEnergy * 0.34));
        innerBlobGrad.addColorStop(0.55, rgba(palette.deep, 0.24));
        innerBlobGrad.addColorStop(1, rgba(palette.auraOuter, 0));
        drawLiquidBlob(0.75, 1.8, 4, 3, innerBlobGrad);
      }

      // 3. Radiant living core
      ctx.globalCompositeOperation = 'lighter';
      const coreScale = (0.26 + smoothEnergy * 0.14 + wSpeak * syllablePulse * 0.15 + Math.sin(time * 2.4) * 0.025);
      const coreRadius = baseRadius * coreScale * (isMini ? 1.9 : 2.15);
      const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreRadius);
      coreGrad.addColorStop(0, rgba(palette.coreHot, 0.56 + smoothEnergy * 0.34 + wSpeak * syllablePulse * 0.2));
      coreGrad.addColorStop(0.32, rgba(palette.bright, 0.58 + smoothEnergy * 0.25));
      coreGrad.addColorStop(0.68, rgba(palette.mid, 0.24));
      coreGrad.addColorStop(1, rgba(palette.auraOuter, 0));
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
      ctx.fill();

      // 4. 3D Fibonacci Particle Field with distinct behavioral wave deformation
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const cosX = Math.cos(pitch);
      const sinX = Math.sin(pitch);
      const cosZ = Math.cos(roll);
      const sinZ = Math.sin(roll);
      const perspective = baseRadius * 3.1;

      const liquidStrength =
        0.04 +
        (1 - Math.min(1, wListen + wThink + wSpeak)) * 0.025 +
        wListen * (0.04 + smoothEnergy * 0.08) +
        wThink * 0.125 +
        wSpeak * (0.09 + syllablePulse * 0.17);
      const swirlTwist = 0.14 + wThink * 0.68 + wSpeak * (0.38 + smoothEnergy * 0.65);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        // Idle gentle breath wave + Listen directional lean + Think traveling wave ripples + Speak syllable radial spikes
        const idleWave = Math.sin(p.phi * 2.2 + time * 1.45 + p.seed) * 0.35;
        const thinkWave =
          wThink *
          Math.sin(p.phi * 5.0 - waveTime * 3.4 + p.theta * 2.0) *
          0.95;
        const speakWave =
          wSpeak *
          (Math.sin(p.phi * 6.5 - time * 4.2 + p.seed) * 0.45 + syllablePulse * 0.85);
        const listenWave =
          wListen *
          Math.cos(p.theta * 3.0 + time * 2.1 + p.phi) *
          (0.35 + smoothEnergy * 0.6);

        const disp = (idleWave + thinkWave + speakWave + listenWave) * liquidStrength;

        const layerRadius =
          p.layer === 2 ? 0.46 + Math.sin(time * 2.0 + p.seed) * 0.05 : p.layer === 1 ? 0.78 : 1.0;

        const r = baseRadius * (layerRadius + disp);

        const twist = p.by * swirlTwist * Math.sin(time * 0.75 + p.layer);
        const cosT = Math.cos(twist);
        const sinT = Math.sin(twist);
        const tx = p.bx * cosT - p.bz * sinT;
        const tz = p.bx * sinT + p.bz * cosT;

        // Rotate Y -> X (pitch/tilt) -> Z (roll/lean)
        const x1 = tx * cosY - tz * sinY;
        const z1 = tx * sinY + tz * cosY;
        const y2 = p.by * cosX - z1 * sinX;
        const z2 = p.by * sinX + z1 * cosX;
        const x3 = x1 * cosZ - y2 * sinZ;
        const y3 = x1 * sinZ + y2 * cosZ;

        const zScaled = z2 * r;
        const scale = perspective / (perspective - zScaled);
        const sx = cx + x3 * r * scale;
        const sy = cy + y3 * r * scale;

        const depthNorm = Math.max(0, Math.min(1, (z2 + 1) * 0.5));
        const alpha =
          (0.2 + depthNorm * 0.72) *
          (p.layer === 2 ? 0.94 : p.layer === 1 ? 0.68 : 0.8) *
          (0.75 + smoothEnergy * 0.3 + wSpeak * syllablePulse * 0.2);

        const sizeMul = isMini ? 1.08 : 1;
        const dotSize = p.size * sizeMul * (0.64 + depthNorm * 0.92) * (1 + smoothEnergy * 0.22 + wSpeak * syllablePulse * 0.18);

        if (p.layer === 2 && depthNorm > 0.45) {
          ctx.fillStyle = rgba(palette.coreHot, Math.min(0.95, alpha));
        } else if (depthNorm > 0.7) {
          ctx.fillStyle = rgba(palette.bright, Math.min(0.92, alpha));
        } else if (depthNorm > 0.36) {
          ctx.fillStyle = rgba(palette.base, alpha);
        } else {
          ctx.fillStyle = rgba(palette.deep, alpha * 0.85);
        }

        ctx.fillRect(sx - dotSize * 0.5, sy - dotSize * 0.5, dotSize, dotSize);
      }

      // 5. Orbital thinking/listening filament ring
      if (!isMini || wThink > 0.2 || wSpeak > 0.2 || wListen > 0.2) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(roll + yaw * (0.35 + wThink * 0.5));
        ctx.scale(1, 0.34 + wListen * 0.12 + Math.sin(time * 0.9) * 0.07);
        ctx.beginPath();
        const ringR = baseRadius * (1.14 + smoothEnergy * 0.1 + wThink * 0.08);
        ctx.arc(0, 0, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(palette.bright, 0.16 + wThink * 0.26 + wSpeak * 0.2 + wListen * 0.16);
        ctx.lineWidth = isMini ? 0.9 : 1.15;
        ctx.stroke();
        ctx.restore();
      }

      ctx.globalCompositeOperation = 'source-over';
      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [variant, size]);

  if (variant === 'mini') {
    const dim = size || 38;
    const content = (
      <canvas
        ref={canvasRef}
        className="pointer-events-none block"
        style={{ width: `${dim}px`, height: `${dim}px` }}
        aria-hidden="true"
      />
    );
    if (!onClick) {
      return (
        <div
          className="relative flex shrink-0 items-center justify-center rounded-full"
          style={{ width: `${dim}px`, height: `${dim}px` }}
        >
          {content}
        </div>
      );
    }
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        style={{ width: `${dim}px`, height: `${dim}px` }}
        className="group relative flex shrink-0 cursor-pointer select-none items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
      >
        {content}
      </button>
    );
  }

  const wrapperSizeStyle = size ? { width: `${size}px`, height: `${size}px` } : undefined;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      style={wrapperSizeStyle}
      className={`group relative flex cursor-pointer select-none items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
        size ? '' : 'h-[300px] w-[300px] sm:h-[360px] sm:w-[360px]'
      }`}
    >
      <canvas
        ref={canvasRef}
        className="pointer-events-none block h-full w-full"
        aria-hidden="true"
      />
      {label ? (
        <span className="pointer-events-none absolute bottom-4 rounded-full bg-black/45 px-3 py-1 text-[11px] font-medium tracking-wide text-white/90 opacity-85 backdrop-blur-sm transition-opacity group-hover:opacity-100">
          {label}
        </span>
      ) : null}
    </button>
  );
};
