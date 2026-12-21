import { useCallback, useEffect, useRef, useState } from "react";

export function useBracketPan(enabled: boolean, sectionId: string, compact: boolean) {
  const [isDragging, setIsDragging] = useState(false);
  const [panState, setPanState] = useState({ left: false, right: false });
  const scrollRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; startX: number; scrollLeft: number } | null>(null);
  const suppressClickRef = useRef(false);

  const updatePanState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setPanState((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  useEffect(() => {
    if (!enabled) {
      drag.current = null;
      setIsDragging(false);
      return;
    }
    const el = scrollRef.current;
    if (!el) return;
    updatePanState();
    const ro = new ResizeObserver(() => updatePanState());
    ro.observe(el);
    return () => ro.disconnect();
  }, [enabled, sectionId, compact, updatePanState]);

  const panBy = useCallback((delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  }, []);

  // Pointer capture follows the mouse outside the canvas and is released on removal or cancellation.
  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    suppressClickRef.current = false;
    if (e.pointerType !== "mouse" || e.button !== 0 || (e.target as Element).closest("a, button, input")) return;
    const el = e.currentTarget;
    if (el.scrollWidth <= el.clientWidth) return;
    el.setPointerCapture(e.pointerId);
    drag.current = { pointerId: e.pointerId, startX: e.clientX, scrollLeft: el.scrollLeft };
    setIsDragging(true);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state || state.pointerId !== e.pointerId) return;
    const dx = e.clientX - state.startX;
    if (Math.abs(dx) > 4) suppressClickRef.current = true;
    if (suppressClickRef.current) e.currentTarget.scrollLeft = state.scrollLeft - dx;
  }

  function handleLostCapture(e: React.PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId !== e.pointerId) return;
    drag.current = null;
    setIsDragging(false);
  }

  return {
    panState, isDragging, panBy,
    panProps: {
      ref: scrollRef,
      onScroll: updatePanState,
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onLostPointerCapture: handleLostCapture,
      onClickCapture(e: React.MouseEvent) {
        if (e.detail > 0 && suppressClickRef.current) {
          suppressClickRef.current = false;
          e.preventDefault();
          e.stopPropagation();
        }
      },
    },
  };
}
