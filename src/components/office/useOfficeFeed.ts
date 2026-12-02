"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { OfficeEngine } from "./engine";
import type { OfficePayload } from "./types";

export type FeedStatus = "loading" | "live" | "offline";

const POLL_MS = 3000;
const RETRY_MS = 8000;

/** Consome /api/office (dados reais) e alimenta o motor. Pausa com a aba oculta. */
export function useOfficeFeed(engineRef: RefObject<OfficeEngine | null>) {
  const [status, setStatus] = useState<FeedStatus>("loading");
  const [botCount, setBotCount] = useState<number | null>(null);
  const cursor = useRef<string | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let ctrl: AbortController | null = null;

    const tick = async () => {
      if (stopped) return;
      let next = POLL_MS;
      try {
        ctrl = new AbortController();
        const qs = cursor.current ? `?since=${encodeURIComponent(cursor.current)}` : "";
        const res = await fetch(`/api/office${qs}`, { cache: "no-store", signal: ctrl.signal });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as OfficePayload;
        const eng = engineRef.current;
        if (eng) {
          eng.setBots(data.bots);
          eng.pushEvents(data.events, Date.parse(data.serverTime));
        }
        cursor.current = data.cursor;
        setBotCount(data.bots.length);
        setStatus("live");
      } catch (e) {
        if (stopped || (e instanceof DOMException && e.name === "AbortError")) return;
        setStatus("offline");
        next = RETRY_MS;
      }
      if (!stopped) timer = setTimeout(tick, next);
    };

    const onVis = () => {
      if (document.hidden) {
        clearTimeout(timer);
        ctrl?.abort();
      } else {
        clearTimeout(timer);
        tick();
      }
    };

    document.addEventListener("visibilitychange", onVis);
    tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
      ctrl?.abort();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [engineRef]);

  return { status, botCount };
}
