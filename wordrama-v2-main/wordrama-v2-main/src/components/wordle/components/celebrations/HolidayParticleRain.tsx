'use client';

import { useEffect, useRef } from 'react';

type Kind = 'rose' | 'shamrock';
type Particle = { x: number; y: number; size: number; speed: number; wind: number; angle: number; spin: number };
const random = (min: number, max: number) => min + Math.random() * (max - min);

export function HolidayParticleRain({ kind }: { kind: Kind }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let frame = 0;
    let disposed = false;
    let last = 0;
    let width = 0;
    let height = 0;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const particles: Particle[] = [];
    const image = new Image();
    const resize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    resize();
    const draw = (time: number) => {
      if (disposed) return;
      const delta = last ? Math.min((time - last) / 16.67, 3) : 0;
      last = time;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        if (!reduced.matches) {
          p.x += p.wind * delta;
          p.y += p.speed * delta;
          p.angle += p.spin * delta;
          if (p.y > height + p.size) { p.y = -p.size; p.x = random(0, width); }
          if (p.x > width + p.size) p.x = -p.size;
          if (p.x < -p.size) p.x = width + p.size;
        }
        const c = Math.cos(p.angle), s = Math.sin(p.angle);
        ctx.setTransform(c, s, -s, c, p.x, p.y);
        ctx.drawImage(image, -p.size / 2, -p.size / 2, p.size, p.size);
      }
      if (!reduced.matches) frame = requestAnimationFrame(draw);
    };
    const start = () => {
      if (disposed || !image.complete || !image.naturalWidth) return;
      cancelAnimationFrame(frame);
      last = 0;
      particles.length = 0;
      const count = reduced.matches ? 6 : width < 640 ? 50 : 100;
      for (let i = 0; i < count; i++) particles.push({
        x: random(0, width), y: random(0, height), size: random(23, 48),
        speed: random(1.2, 3.2), wind: random(-0.9, 1.2),
        angle: random(0, Math.PI * 2), spin: random(-0.025, 0.025),
      });
      draw(performance.now());
    };
    const onResize = () => { resize(); start(); };
    image.onload = start;
    image.src = `/images/celebrations/${kind}.svg`;
    window.addEventListener('resize', onResize);
    reduced.addEventListener('change', start);
    return () => {
      disposed = true;
      image.onload = null;
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
      reduced.removeEventListener('change', start);
    };
  }, [kind]);
  return <canvas ref={ref} aria-hidden="true" style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', pointerEvents: 'none' }} />;
}
