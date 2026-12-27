import { useEffect, useRef } from 'react';
import { LINKS } from '../config';

interface LandingViewProps {
  onStart: () => void;
}

interface Star {
  x: number;
  y: number;
  r: number;
  a: number;
  phase: number;
  speed: number;
}

export function LandingView({ onStart }: LandingViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let stars: Star[] = [];
    let rafId = 0;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      stars = Array.from({ length: 90 }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: Math.random() * 1.15 + 0.3,
        a: Math.random() * 0.55 + 0.25,
        phase: Math.random() * Math.PI * 2,
        speed: Math.random() * 0.008 + 0.003,
      }));
    };

    const draw = () => {
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        s.phase += s.speed;
        const alpha = (s.a * (0.65 + 0.35 * Math.sin(s.phase))).toFixed(3);
        ctx.fillStyle = `rgba(235, 228, 250, ${alpha})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      rafId = window.requestAnimationFrame(draw);
    };

    resize();
    window.addEventListener('resize', resize);
    draw();

    return () => {
      window.removeEventListener('resize', resize);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <section className="view-enter relative flex-1 min-h-[calc(100dvh-2.75rem)] w-full nebula-haze flex flex-col justify-between overflow-hidden">
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 w-full h-full" />

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center py-10">
        <div className="mb-6 flex items-center justify-center gap-3 sm:gap-4" style={{ color: '#c9b8f5' }}>
          <span className="h-[1px] w-6 sm:w-10 bg-starlight/30 inline-block" />
          <span
            className="font-serif italic text-base sm:text-lg tracking-[0.14em] leading-none"
            style={{ textShadow: '0 0 18px rgba(201, 184, 245, 0.28)' }}
          >
            Ad Astra per Aspera
          </span>
          <span className="h-[1px] w-6 sm:w-10 bg-starlight/30 inline-block" />
        </div>

        <span className="font-mono text-[10px] sm:text-[11px] tracking-[0.24em] text-slateviolet uppercase mb-4">
          Serving the Greater GTA
        </span>

        <h1 className="font-serif text-6xl sm:text-8xl lg:text-[7.2rem] leading-[0.95] tracking-[-0.02em] text-silver font-normal">
          StarChaser
        </h1>

        <p className="mt-6 max-w-md text-sm sm:text-[15px] text-slateviolet leading-relaxed tracking-wide">
          Find the clearest, darkest skies near you tonight.
        </p>

        <div className="mt-10">
          <button
            type="button"
            onClick={onStart}
            className="btn-editorial px-8 py-3.5 font-mono text-xs tracking-[0.18em] uppercase inline-flex items-center gap-3 cursor-pointer"
          >
            <span>Start Chasing</span>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </main>

      <footer className="relative z-10 w-full hairline-t bg-obsidian/70 backdrop-blur-sm">
        <div className="w-full px-6 py-3.5 grid grid-cols-1 sm:grid-cols-3 items-center gap-2 font-mono text-[10px] tracking-[0.14em] text-slateviolet/80 uppercase">
          <div className="hidden sm:block" />

          <div className="flex items-center justify-center gap-3">
            <a
              href={LINKS.github}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-brass transition-colors"
            >
              GitHub
            </a>
            <span className="text-slateviolet/40">·</span>
            <span className="text-silver/90">Kush Parmar</span>
            <span className="text-slateviolet/40">·</span>
            <a
              href={LINKS.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-brass transition-colors"
            >
              LinkedIn
            </a>
          </div>

          <div className="text-center sm:text-right">
            <span>
              Data: <span className="text-silver">Open-Meteo</span>
            </span>
          </div>
        </div>
      </footer>
    </section>
  );
}
