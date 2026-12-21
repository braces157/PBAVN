"use client";

import { useEffect, useState } from "react";
import { formatCountdown } from "./featured-model";

export function useKstCountdown(clock: string | null) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    if (!clock) return;
    const tick = () => setNow(new Date());
    tick();
    const timer = setInterval(tick, 30_000);
    return () => clearInterval(timer);
  }, [clock]);
  return clock && now ? formatCountdown(clock, now) : null;
}
