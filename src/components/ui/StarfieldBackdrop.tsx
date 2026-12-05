"use client";

import { memo, useEffect, useRef } from "react";

interface Star {
  x: number;
  y: number;
  r: number;
  baseAlpha: number;
  phase: number;
  speed: number;
}

export const StarfieldBackdrop = memo(function StarfieldBackdrop({
  className = "",
}: {
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let width = 0;
    let height = 0;
    let stars: Star[] = [];

    const initStars = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.min(140, Math.max(70, Math.floor((width * height) / 14000)));
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: Math.random() > 0.86 ? 1.6 : Math.random() > 0.45 ? 1.1 : 0.7,
        baseAlpha: 0.25 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        speed: 0.008 + Math.random() * 0.015,
      }));
    };

    initStars();
    window.addEventListener("resize", initStars);

    let lastFrame = 0;
    const render = (time: number) => {
      animId = window.requestAnimationFrame(render);
      // Throttle to ~24fps to keep GPU headroom free for the 3D WebGL Earth
      if (time - lastFrame < 42) return;
      lastFrame = time;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        s.phase += s.speed;
        const alpha = s.baseAlpha * (0.65 + 0.35 * Math.sin(s.phase));
        ctx.fillStyle = `rgba(224, 242, 254, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    animId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener("resize", initStars);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className={[
        "pointer-events-none fixed inset-0 overflow-hidden bg-[#020612]",
        className,
      ].join(" ")}
    >
      {/* Static cosmic nebula gradients (zero repaint cost) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 20% 20%, rgba(14,165,233,0.12), transparent 45%), radial-gradient(circle at 80% 75%, rgba(79,70,229,0.14), transparent 48%), radial-gradient(circle at 50% 50%, rgba(56,189,248,0.06), transparent 60%)",
        }}
      />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_40%,rgba(2,6,18,0.75)_100%)]" />
    </div>
  );
});
