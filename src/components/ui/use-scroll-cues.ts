import { useEffect, useRef, useState } from "react";

export function useScrollCues(rowCount: number, columnCount: number, sortId?: string) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [scrollCue, setScrollCue] = useState({ left: false, right: false });

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) {
      setScrollCue({ left: false, right: false });
      return;
    }
    const update = () => {
      const left = el.scrollLeft > 4;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      setScrollCue((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(update);
      ro.observe(el);
      if (el.firstElementChild) ro.observe(el.firstElementChild);
    }
    return () => {
      el.removeEventListener("scroll", update);
      ro?.disconnect();
    };
  }, [rowCount, columnCount, sortId]);
  return { scrollRef, scrollCue };
}
