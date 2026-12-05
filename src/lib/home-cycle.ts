"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * Coordinated ambient switcher for homepage showcase cards.
 *
 * Advances strictly ONE registered card per beat in round-robin slot order
 * (Cover Story -> World Rankings -> Season Leaders) so the page stays calm
 * and never shifts multiple panels at once.
 *
 * Automatically pauses when:
 * - the user prefers reduced motion
 * - the browser tab is hidden
 * - the pointer hovers or focus enters a card
 * - the user manually selected a tab/story (30s cooldown on that card)
 */

const BEAT_MS = 6_500;
const MANUAL_COOLDOWN_MS = 30_000;

interface CycleEntry {
  slot: number;
  canAdvance: () => boolean;
  advance: () => void;
}

const entries = new Map<string, CycleEntry>();
let timerId: ReturnType<typeof setInterval> | null = null;
let cursor = 0;
let listenersBound = false;
let reducedMotion = false;
let pageHidden = false;

function bindGlobalListeners() {
  if (listenersBound || typeof window === "undefined") return;
  listenersBound = true;

  pageHidden = document.visibilityState === "hidden";
  document.addEventListener("visibilitychange", () => {
    pageHidden = document.visibilityState === "hidden";
    if (pageHidden) {
      stopTimer();
    } else if (entries.size > 0 && !reducedMotion) {
      startTimer();
    }
  });

  if (typeof window.matchMedia === "function") {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotion = mq.matches;
    const onChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (e.matches) {
        stopTimer();
      } else if (entries.size > 0 && !pageHidden) {
        startTimer();
      }
    };
    mq.addEventListener("change", onChange);
  }
}

function tick() {
  if (reducedMotion || pageHidden || entries.size === 0) return;

  const ordered = [...entries.values()].sort((a, b) => a.slot - b.slot);
  const count = ordered.length;
  for (let offset = 0; offset < count; offset += 1) {
    const idx = (cursor + offset) % count;
    const candidate = ordered[idx];
    if (candidate.canAdvance()) {
      cursor = (idx + 1) % count;
      candidate.advance();
      return;
    }
  }
}

function startTimer() {
  if (timerId !== null || reducedMotion || pageHidden || entries.size === 0) return;
  timerId = setInterval(tick, BEAT_MS);
}

function stopTimer() {
  if (timerId === null) return;
  clearInterval(timerId);
  timerId = null;
}

export function useHomeCycle({
  id,
  slot,
  enabled,
  onAdvance,
}: {
  id: string;
  slot: number;
  enabled: boolean;
  onAdvance: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const cooldownUntilRef = useRef(0);
  const advanceRef = useRef(onAdvance);
  const enabledRef = useRef(enabled);
  const hoveredRef = useRef(hovered);
  const focusedRef = useRef(focused);

  advanceRef.current = onAdvance;
  enabledRef.current = enabled;
  hoveredRef.current = hovered;
  focusedRef.current = focused;

  useEffect(() => {
    bindGlobalListeners();
    const entry: CycleEntry = {
      slot,
      canAdvance: () =>
        enabledRef.current &&
        !hoveredRef.current &&
        !focusedRef.current &&
        Date.now() >= cooldownUntilRef.current,
      advance: () => advanceRef.current(),
    };
    entries.set(id, entry);
    startTimer();

    return () => {
      entries.delete(id);
      if (entries.size === 0) {
        stopTimer();
        cursor = 0;
      }
    };
  }, [id, slot]);

  const notifyManual = useCallback(() => {
    cooldownUntilRef.current = Date.now() + MANUAL_COOLDOWN_MS;
  }, []);

  const handlers = useMemo(
    () => ({
      onPointerEnter: () => setHovered(true),
      onPointerLeave: () => setHovered(false),
      onFocusCapture: () => setFocused(true),
      onBlurCapture: (e: React.FocusEvent<HTMLElement>) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setFocused(false);
        }
      },
    }),
    [],
  );

  return { handlers, notifyManual };
}
