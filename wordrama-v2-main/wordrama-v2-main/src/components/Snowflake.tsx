"use client";

import { Snowfall } from 'react-snowfall';
import { useEffect, useRef, useState } from 'react';

type SnowProps = {
  instant?: boolean;
};

type Particle = {
  x: number;
  y: number;
  size: number;
  speed: number;
  wind: number;
  rotation: number;
  rotationSpeed: number;
};

const SNOWFLAKE_COUNT = 150;

const random = (min: number, max: number) =>
  Math.random() * (max - min) + min;

function InstantSnow() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrame = 0;
    let disposed = false;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let lastTime = 0;

    const particles: Particle[] = [];

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width;
      canvas.height = height;
    };

    resize();

    const image = new Image();

    const animate = (time: number) => {
      if (disposed) return;

      const delta = lastTime
        ? Math.min((time - lastTime) / 16.67, 3)
        : 0;

      lastTime = time;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, width, height);

      for (const particle of particles) {
        particle.x += particle.wind * delta;
        particle.y += particle.speed * delta;
        particle.rotation += particle.rotationSpeed * delta;

        if (particle.y > height + particle.size) {
          particle.y = -particle.size;
          particle.x = random(0, width);
        }

        if (particle.x > width + particle.size) {
          particle.x = -particle.size;
        }

        if (particle.x < -particle.size) {
          particle.x = width + particle.size;
        }

        const angle = particle.rotation * Math.PI / 180;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);

        ctx.setTransform(
          cos,
          sin,
          -sin,
          cos,
          particle.x,
          particle.y
        );

        ctx.drawImage(
          image,
          -particle.size / 2,
          -particle.size / 2,
          particle.size,
          particle.size
        );
      }

      animationFrame = requestAnimationFrame(animate);
    };

    image.onload = () => {
      if (disposed) return;

      for (let i = 0; i < SNOWFLAKE_COUNT; i++) {
        particles.push({
          x: random(0, width),
          y: random(0, height),
          size: random(5, 27),
          speed: random(1, 3),
          wind: random(-0.5, 2),
          rotation: random(0, 360),
          rotationSpeed: random(-1, 1),
        });
      }

      animate(performance.now());
    };

    image.src = '/images/snowflake.png';

    window.addEventListener('resize', resize);

    return () => {
      disposed = true;
      image.onload = null;
      cancelAnimationFrame(animationFrame);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        pointerEvents: 'none',
      }}
    />
  );
}

function SeasonalSnow() {
  const [snowflakeImages, setSnowflakeImages] =
    useState<CanvasImageSource[]>([]);

  useEffect(() => {
    const img = new Image();
    img.onload = () => setSnowflakeImages([img]);
    img.src = '/images/snowflake.png';

    return () => {
      img.onload = null;
    };
  }, []);

  return (
    <Snowfall
      style={{
        position: 'fixed',
        width: '100vw',
        height: '100vh',
        pointerEvents: 'none',
      }}
      snowflakeCount={150}
      radius={[5, 27]}
      images={snowflakeImages}
    />
  );
}

export default function Snow({ instant = false }: SnowProps) {
  return instant ? <InstantSnow /> : <SeasonalSnow />;
}
