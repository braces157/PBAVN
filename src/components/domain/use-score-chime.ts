"use client";

import { useEffect, useRef, useState } from "react";
import type { LiveMatch } from "@/lib/pba/live";
import { playScoreChime } from "@/lib/prefs";

const CHIME_STORAGE_KEY = "pba-live-chime-v1";

export function useScoreChime(matches: LiveMatch[]) {
  const [soundOn, setSoundOn] = useState(false);
  const prevScoresRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    try {
      if (window.localStorage.getItem(CHIME_STORAGE_KEY) === "1") {
        setSoundOn(true);
      }
    } catch {}
  }, []);

  // Chime gently when a point or set changes on any active table while sound alerts are on.
  useEffect(() => {
    const nextMap = new Map<string, string>();
    let scored = false;
    for (const m of matches) {
      const sig = m.sides.map((s) => `${s.setsWon ?? 0}:${s.points ?? 0}`).join("|");
      nextMap.set(m.key, sig);
      const prev = prevScoresRef.current.get(m.key);
      if (prev && prev !== sig) scored = true;
    }
    if (soundOn && scored && prevScoresRef.current.size > 0) {
      playScoreChime();
    }
    prevScoresRef.current = nextMap;
  }, [matches, soundOn]);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    try {
      window.localStorage.setItem(CHIME_STORAGE_KEY, next ? "1" : "0");
    } catch {}
    if (next) playScoreChime();
  };
  return { soundOn, toggleSound };
}
