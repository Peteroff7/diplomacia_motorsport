"use client";

import React, { useEffect, useRef, useState } from "react";
import { Snowflake } from "lucide-react";
import {
  CHRISTMAS_SNOW_EVENT,
  CHRISTMAS_SNOW_STORAGE_KEY,
  CHRISTMAS_THEME_ENABLED,
} from "@/lib/seasonal-theme";

interface SnowFlake {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  opacity: number;
  isGold: boolean;
}

export function ChristmasOverlay() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mounted, setMounted] = useState(false);
  const [snowEnabled, setSnowEnabled] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (!CHRISTMAS_THEME_ENABLED) return;

    setMounted(true);

    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mediaQuery.matches);

    const handleMotionChange = (e: MediaQueryListEvent) => {
      setReducedMotion(e.matches);
    };
    mediaQuery.addEventListener("change", handleMotionChange);

    try {
      const stored = localStorage.getItem(CHRISTMAS_SNOW_STORAGE_KEY);
      setSnowEnabled(stored !== "off");
    } catch {
      setSnowEnabled(true);
    }

    const handleSnowChange = (e: Event) => {
      const custom = e as CustomEvent<{ enabled: boolean }>;
      if (typeof custom.detail?.enabled === "boolean") {
        setSnowEnabled(custom.detail.enabled);
      }
    };
    window.addEventListener(CHRISTMAS_SNOW_EVENT, handleSnowChange);

    return () => {
      mediaQuery.removeEventListener("change", handleMotionChange);
      window.removeEventListener(CHRISTMAS_SNOW_EVENT, handleSnowChange);
    };
  }, []);

  useEffect(() => {
    if (!CHRISTMAS_THEME_ENABLED || !mounted || !snowEnabled || reducedMotion) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let flakes: SnowFlake[] = [];
    let tick = 0;

    const createFlake = (randomY: boolean): SnowFlake => ({
      x: Math.random() * width,
      y: randomY ? Math.random() * height : -8,
      radius: 1.0 + Math.random() * 1.8,
      speedY: 0.35 + Math.random() * 0.8,
      driftAmp: 0.25 + Math.random() * 0.5,
      driftFreq: 0.005 + Math.random() * 0.01,
      phase: Math.random() * Math.PI * 2,
      opacity: 0.2 + Math.random() * 0.45,
      isGold: Math.random() < 0.18,
    });

    const setupCanvas = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = width < 768 ? 24 : 52;
      if (flakes.length === 0) {
        flakes = Array.from({ length: targetCount }, () => createFlake(true));
      } else if (flakes.length < targetCount) {
        while (flakes.length < targetCount) {
          flakes.push(createFlake(true));
        }
      } else if (flakes.length > targetCount) {
        flakes = flakes.slice(0, targetCount);
      }
    };

    setupCanvas();

    const draw = () => {
      if (document.hidden) {
        animationFrameId = 0;
        return;
      }

      tick += 1;
      ctx.clearRect(0, 0, width, height);

      for (const flake of flakes) {
        flake.y += flake.speedY;
        flake.x += Math.sin(tick * flake.driftFreq + flake.phase) * flake.driftAmp;

        if (flake.y > height + 8) {
          flake.y = -8;
          flake.x = Math.random() * width;
        }
        if (flake.x > width + 8) {
          flake.x = -8;
        } else if (flake.x < -8) {
          flake.x = width + 8;
        }

        ctx.beginPath();
        ctx.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
        ctx.fillStyle = flake.isGold
          ? `rgba(253, 230, 138, ${flake.opacity})`
          : `rgba(226, 240, 255, ${flake.opacity})`;
        ctx.fill();
      }

      animationFrameId = window.requestAnimationFrame(draw);
    };

    const handleVisibilityChange = () => {
      if (!document.hidden && animationFrameId === 0) {
        animationFrameId = window.requestAnimationFrame(draw);
      } else if (document.hidden && animationFrameId !== 0) {
        window.cancelAnimationFrame(animationFrameId);
        animationFrameId = 0;
      }
    };

    window.addEventListener("resize", setupCanvas);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    if (!document.hidden) {
      animationFrameId = window.requestAnimationFrame(draw);
    }

    return () => {
      window.removeEventListener("resize", setupCanvas);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (animationFrameId !== 0) {
        window.cancelAnimationFrame(animationFrameId);
      }
    };
  }, [mounted, snowEnabled, reducedMotion]);

  if (!CHRISTMAS_THEME_ENABLED || !mounted || !snowEnabled || reducedMotion) {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-30 h-full w-full"
      aria-hidden="true"
    />
  );
}

export function ChristmasSnowToggle() {
  const [mounted, setMounted] = useState(false);
  const [snowEnabled, setSnowEnabled] = useState(true);

  useEffect(() => {
    if (!CHRISTMAS_THEME_ENABLED) return;
    setMounted(true);
    try {
      const stored = localStorage.getItem(CHRISTMAS_SNOW_STORAGE_KEY);
      setSnowEnabled(stored !== "off");
    } catch {
      setSnowEnabled(true);
    }
  }, []);

  if (!CHRISTMAS_THEME_ENABLED) return null;

  const isOn = mounted ? snowEnabled : true;

  function toggleSnow() {
    const next = !isOn;
    setSnowEnabled(next);
    try {
      localStorage.setItem(CHRISTMAS_SNOW_STORAGE_KEY, next ? "on" : "off");
    } catch {
      // Ignora erro de armazenamento privado
    }
    window.dispatchEvent(
      new CustomEvent(CHRISTMAS_SNOW_EVENT, { detail: { enabled: next } })
    );
  }

  return (
    <button
      type="button"
      onClick={toggleSnow}
      aria-label={isOn ? "Desativar neve natalina" : "Ativar neve natalina"}
      title={isOn ? "Desativar neve natalina" : "Ativar neve natalina"}
      className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
        isOn
          ? "border-sky-400/40 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25"
          : "border-motorsport-border bg-motorsport-surface text-slate-500 hover:text-slate-300"
      }`}
    >
      <Snowflake className="h-4 w-4" />
    </button>
  );
}

const BULB_PALETTE = [
  {
    color: "bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.9)]",
    anim: "xmas-bulb-a",
  },
  {
    color: "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]",
    anim: "xmas-bulb-b",
  },
  {
    color: "bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.9)]",
    anim: "xmas-bulb-c",
  },
  {
    color: "bg-sky-300 shadow-[0_0_8px_rgba(56,189,248,0.85)]",
    anim: "xmas-bulb-a",
  },
];

export function ChristmasLightsBar() {
  if (!CHRISTMAS_THEME_ENABLED) return null;

  const bulbs = Array.from({ length: 20 }, (_, i) => ({
    id: i,
    ...BULB_PALETTE[i % BULB_PALETTE.length],
    hideMobile: i % 2 === 1,
  }));

  return (
    <div
      className="pointer-events-none relative h-3.5 w-full overflow-hidden border-b border-emerald-500/15 bg-[#06090F]/80"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 1200 14"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full opacity-50"
      >
        <path
          d="M0 2 Q 75 10, 150 2 T 300 2 T 450 2 T 600 2 T 750 2 T 900 2 T 1050 2 T 1200 2"
          fill="none"
          stroke="#1e293b"
          strokeWidth="1.2"
        />
      </svg>
      <div className="relative mx-auto flex h-full max-w-7xl items-start justify-around px-3 pt-1">
        {bulbs.map((bulb) => (
          <span
            key={bulb.id}
            className={`${
              bulb.hideMobile ? "hidden sm:inline-flex" : "inline-flex"
            } flex-col items-center`}
          >
            <span className="h-0.5 w-1 rounded-t-sm bg-slate-700" />
            <span
              className={`h-1.5 w-1.5 rounded-full ${bulb.color} ${bulb.anim}`}
            />
          </span>
        ))}
      </div>
    </div>
  );
}

export function SantaHatIcon() {
  if (!CHRISTMAS_THEME_ENABLED) return null;

  return (
    <svg
      viewBox="0 0 32 32"
      className="pointer-events-none absolute -top-2.5 -left-2 h-6 w-6 -rotate-12 drop-shadow-[0_2px_4px_rgba(0,0,0,0.7)]"
      aria-hidden="true"
    >
      <path
        d="M5 20 C7 9, 17 4, 26 8 C23 11, 22 15, 23 20 Z"
        fill="#E10600"
        stroke="#991B1B"
        strokeWidth="1"
      />
      <circle cx="27" cy="9" r="3" fill="#F8FAFC" />
      <rect x="3" y="18.5" width="22" height="4.5" rx="2.25" fill="#F8FAFC" />
    </svg>
  );
}

