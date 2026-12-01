"use client";

import { useEffect, useState } from "react";
import { Logo } from "./Logo";

interface PreloadProps {
  onComplete: () => void;
  durationMs?: number;
}

export function Preload({ onComplete, durationMs = 2000 }: PreloadProps) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const interval = setInterval(() => {
      const elapsed = Date.now() - start;
      const p = Math.min(100, (elapsed / durationMs) * 100);
      setProgress(p);
      if (p >= 100) {
        clearInterval(interval);
        // small delay for smoothness
        setTimeout(onComplete, 120);
      }
    }, 16);
    return () => clearInterval(interval);
  }, [durationMs, onComplete]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-grok-bg">
      <div className="relative flex flex-col items-center gap-6">
        <Logo size={96} animated />
        <div className="h-1 w-40 overflow-hidden rounded-full bg-grok-border">
          <div
            className="h-full rounded-full bg-grok-accent transition-all duration-100 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
        <p className="text-sm text-grok-muted tracking-wide">WlcBot</p>
      </div>
    </div>
  );
}
