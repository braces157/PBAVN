"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Long enough to ignore a pointer crossing a list, short enough to beat the click. */
const HOVER_DELAY_MS = 65;
/** A scroll that starts on a link cancels the pointer within this window. */
const TOUCH_DELAY_MS = 60;

export function IntentPrefetch() {
  const router = useRouter();

  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (connection?.saveData || connection?.effectiveType?.includes("2g")) return;

    let timer: ReturnType<typeof setTimeout>;
    const cancel = () => clearTimeout(timer);

    const schedule = (event: Event, delay: number) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement)) return;
      if (link.origin !== location.origin || link.target === "_blank" || link.hasAttribute("download")) return;
      // Live views are rendered per request, and API links are not pages.
      if (link.pathname.startsWith("/api/") || new URLSearchParams(link.search).has("live")) return;
      if (link.pathname === location.pathname && link.search === location.search) return;
      cancel();
      timer = setTimeout(() => {
        if (link.isConnected && !document.hidden) router.prefetch(link.pathname + link.search);
      }, delay);
    };

    const onHover = (event: PointerEvent) => {
      if (event.pointerType === "mouse") schedule(event, HOVER_DELAY_MS);
    };
    const onPress = (event: PointerEvent) => schedule(event, event.pointerType === "mouse" ? 0 : TOUCH_DELAY_MS);
    const onFocus = (event: FocusEvent) => schedule(event, HOVER_DELAY_MS);

    document.addEventListener("pointerover", onHover);
    document.addEventListener("pointerdown", onPress);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("pointerout", cancel);
    document.addEventListener("pointercancel", cancel);
    document.addEventListener("focusout", cancel);
    return () => {
      cancel();
      document.removeEventListener("pointerover", onHover);
      document.removeEventListener("pointerdown", onPress);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("pointerout", cancel);
      document.removeEventListener("pointercancel", cancel);
      document.removeEventListener("focusout", cancel);
    };
  }, [router]);

  return null;
}
