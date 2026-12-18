"use client";

import { useEffect } from "react";

export function RailFocus({ id }: { id: string }) {
  useEffect(() => {
    const target = document.getElementById(id);
    const scroller = target?.closest<HTMLElement>("[data-rail-scroll]");
    if (!target || !scroller) return;

    // Keep the chosen date visible on rotation without scrolling the document.
    function focusDay() {
      if (!target || !scroller) return;
      const day = target.getBoundingClientRect();
      const box = scroller.getBoundingClientRect();
      if (day.left < box.left || day.right > box.right) {
        scroller.scrollLeft += day.left - box.left - 72;
      }
      if (day.top < box.top || day.bottom > box.bottom) {
        scroller.scrollTop += day.top - box.top - 72;
      }
    }
    const observer = new ResizeObserver(focusDay);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [id]);

  return null;
}
