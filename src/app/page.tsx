"use client";

import { useState, useCallback } from "react";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Preload } from "@/components/Preload";

export default function LandingPage() {
  const [ready, setReady] = useState(false);

  const handlePreloadComplete = useCallback(() => {
    setReady(true);
  }, []);

  if (!ready) {
    return <Preload onComplete={handlePreloadComplete} durationMs={2000} />;
  }

  return (
    <main className="flex h-full w-full flex-col items-center justify-center bg-grok-bg px-6">
      <div className="flex max-w-lg flex-col items-center gap-8 text-center animate-fade-in">
        <Logo size={88} />
        <h1 className="text-2xl font-medium leading-relaxed tracking-tight text-grok-text sm:text-3xl">
          Suas vendas no Telegram automatizadas por agentes especializados.
        </h1>
        <Link href="/dashboard" className="rounded-xl bg-grok-accent px-6 py-3 text-sm font-medium text-white transition hover:opacity-90">Abrir dashboard</Link>
      </div>
    </main>
  );
}
