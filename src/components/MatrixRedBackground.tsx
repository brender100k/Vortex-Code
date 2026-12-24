import React, { useEffect, useRef } from 'react';

interface MatrixRedBackgroundProps {
  intensity?: 'normal' | 'subtle' | 'strong';
  className?: string;
}

interface NodeDot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  pulsePhase: number;
}

interface MatrixColumn {
  y: number;
  speed: number;
  length: number;
  alpha: number;
}

const GLYPHS = '01VORTEX<>[]{}#$%&*+=:/\\アイウエオカキクケコサシスセソ0101';

export const MatrixRedBackground: React.FC<MatrixRedBackgroundProps> = ({
  intensity = 'normal',
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;

    const mouse = { x: -9999, y: -9999, targetX: -9999, targetY: -9999, active: false };
    const dotFactor = intensity === 'strong' ? 1.2 : intensity === 'subtle' ? 0.65 : 1;
    const rainOpacity = intensity === 'strong' ? 0.34 : intensity === 'subtle' ? 0.14 : 0.24;
    const lineOpacity = intensity === 'strong' ? 0.42 : intensity === 'subtle' ? 0.2 : 0.34;

    const fontSize = 14;
    let columns: MatrixColumn[] = [];
    let dots: NodeDot[] = [];

    const initScene = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Falling red Matrix columns
      const colCount = Math.max(18, Math.floor(width / 26));
      columns = Array.from({ length: colCount }, () => ({
        y: Math.random() * height,
        speed: 0.9 + Math.random() * 1.9,
        length: 8 + Math.floor(Math.random() * 14),
        alpha: 0.35 + Math.random() * 0.65,
      }));

      // Interactive red constellation dots & lines
      const dotCount = Math.min(95, Math.max(36, Math.floor(((width * height) / 17000) * dotFactor)));
      dots = Array.from({ length: dotCount }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.52,
        vy: (Math.random() - 0.5) * 0.52,
        r: 1.5 + Math.random() * 2.2,
        alpha: 0.4 + Math.random() * 0.55,
        pulsePhase: Math.random() * Math.PI * 2,
      }));
    };

    initScene();

    const onResize = () => initScene();
    const onPointerMove = (e: PointerEvent) => {
      mouse.targetX = e.clientX;
      mouse.targetY = e.clientY;
      mouse.active = true;
    };
    const onPointerLeave = () => {
      mouse.active = false;
      mouse.targetX = -9999;
      mouse.targetY = -9999;
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });

    let tick = 0;

    const renderFrame = () => {
      tick += 0.018;

      // Smooth cursor interpolation for silky parallax/attraction feel
      if (mouse.active) {
        if (mouse.x < -1000) {
          mouse.x = mouse.targetX;
          mouse.y = mouse.targetY;
        } else {
          mouse.x += (mouse.targetX - mouse.x) * 0.14;
          mouse.y += (mouse.targetY - mouse.y) * 0.14;
        }
      } else {
        mouse.x += (-9999 - mouse.x) * 0.05;
        mouse.y += (-9999 - mouse.y) * 0.05;
      }

      // Rich obsidian graphite backdrop
      ctx.fillStyle = '#090A0D';
      ctx.fillRect(0, 0, width, height);

      // Subtle crimson aura tracking cursor
      if (mouse.active && mouse.x > -500) {
        const aura = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 260);
        aura.addColorStop(0, 'rgba(229, 57, 53, 0.14)');
        aura.addColorStop(0.55, 'rgba(180, 28, 28, 0.05)');
        aura.addColorStop(1, 'rgba(9, 10, 13, 0)');
        ctx.fillStyle = aura;
        ctx.fillRect(0, 0, width, height);
      }

      // 1) Red Matrix falling code rain
      ctx.font = `500 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const spacingX = width / columns.length;
      for (let i = 0; i < columns.length; i++) {
        const col = columns[i];
        const baseX = i * spacingX + spacingX * 0.5;
        // Slight horizontal deflection near mouse cursor
        let xOffset = 0;
        if (mouse.active && mouse.x > -500) {
          const dx = baseX - mouse.x;
          if (Math.abs(dx) < 150) {
            xOffset = (dx >= 0 ? 1 : -1) * (1 - Math.abs(dx) / 150) * 14;
          }
        }

        for (let t = 0; t < col.length; t++) {
          const charY = col.y - t * (fontSize + 2);
          if (charY < -20 || charY > height + 20) continue;
          const fade = 1 - t / col.length;
          const glyphIdx = Math.abs(Math.floor((i * 17 + t * 13 + tick * 6))) % GLYPHS.length;
          const glyph = GLYPHS[glyphIdx];

          if (t === 0) {
            ctx.fillStyle = `rgba(255, 118, 112, ${(rainOpacity * 1.45 * col.alpha).toFixed(3)})`;
          } else {
            ctx.fillStyle = `rgba(229, 57, 53, ${(rainOpacity * fade * col.alpha).toFixed(3)})`;
          }
          ctx.fillText(glyph, baseX + xOffset, charY);
        }

        if (!prefersReduced) {
          col.y += col.speed;
          if (col.y - col.length * (fontSize + 2) > height + 40) {
            col.y = -Math.random() * 180;
            col.speed = 0.9 + Math.random() * 1.9;
          }
        }
      }

      // 2) Interactive crimson dots ("bolinhas") pushed/pulled by mouse
      const linkDist = 135;
      const mouseRadius = 185;

      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        if (!prefersReduced) {
          d.x += d.vx;
          d.y += d.vy;
          if (d.x < -20) d.x = width + 20;
          if (d.x > width + 20) d.x = -20;
          if (d.y < -20) d.y = height + 20;
          if (d.y > height + 20) d.y = -20;
        }

        // Mouse attraction + gentle swirl
        if (mouse.active && mouse.x > -500) {
          const dx = mouse.x - d.x;
          const dy = mouse.y - d.y;
          const dist = Math.hypot(dx, dy);
          if (dist < mouseRadius && dist > 1) {
            const pull = (1 - dist / mouseRadius) * 0.032;
            // Gently pull dots slightly toward cursor zone while keeping breathing room
            if (dist > 62) {
              d.x += dx * pull;
              d.y += dy * pull;
            } else {
              d.x -= dx * pull * 1.3;
              d.y -= dy * pull * 1.3;
            }
          }
        }
      }

      // 3) Connecting lines between nearby dots
      ctx.lineWidth = 1;
      for (let i = 0; i < dots.length; i++) {
        const a = dots[i];
        for (let j = i + 1; j < dots.length; j++) {
          const b = dots[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist < linkDist) {
            const alpha = (1 - dist / linkDist) * lineOpacity;
            ctx.strokeStyle = `rgba(229, 57, 53, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }

        // Direct glowing filament lines to cursor
        if (mouse.active && mouse.x > -500) {
          const mdx = a.x - mouse.x;
          const mdy = a.y - mouse.y;
          const mDist = Math.hypot(mdx, mdy);
          if (mDist < mouseRadius) {
            const mAlpha = (1 - mDist / mouseRadius) * Math.min(0.85, lineOpacity * 2.1);
            ctx.strokeStyle = `rgba(255, 75, 70, ${mAlpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(mouse.x, mouse.y);
            ctx.stroke();
          }
        }
      }

      // 4) Render glowing crimson dots
      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        const pulse = 0.85 + Math.sin(tick * 2.2 + d.pulsePhase) * 0.15;
        let boost = 0;
        if (mouse.active && mouse.x > -500) {
          const mDist = Math.hypot(d.x - mouse.x, d.y - mouse.y);
          if (mDist < mouseRadius) boost = (1 - mDist / mouseRadius) * 0.55;
        }
        const radius = d.r * (pulse + boost * 0.45);
        const alpha = Math.min(1, d.alpha * pulse + boost * 0.45);

        ctx.beginPath();
        ctx.arc(d.x, d.y, radius * 2.2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(229, 57, 53, ${(alpha * 0.16).toFixed(3)})`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(d.x, d.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, ${boost > 0.15 ? 120 : 68}, ${boost > 0.15 ? 110 : 64}, ${alpha.toFixed(3)})`;
        ctx.fill();
      }

      // Subtle dark vignette for crisp card legibility
      const vignette = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.18,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.72
      );
      vignette.addColorStop(0, 'rgba(9, 10, 13, 0.22)');
      vignette.addColorStop(1, 'rgba(5, 6, 8, 0.72)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [intensity]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 ${className}`}
    />
  );
};
