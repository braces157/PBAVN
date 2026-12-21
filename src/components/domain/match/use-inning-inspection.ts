import { useCallback, useRef, useState } from "react";
import { clampInning, getInningShotDetail, PAD, WIDTH, type ProgressionSeries } from "./progression-model";

export function useInningInspection(series: ProgressionSeries[], totalInnings: number, target: number | null) {
  const [activeInning, setActiveInning] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [source, setSource] = useState({ series, target });
  const changed = source.series !== series || source.target !== target;
  const inspected = changed ? null : clampInning(activeInning, totalInnings);
  // Discard stale selections before rendering the new set, including when the set becomes empty.
  if (changed) setSource({ series, target });
  if (inspected !== activeInning) setActiveInning(inspected);

  const innerWidth = WIDTH - PAD.left - PAD.right;
  const inningFromClientX = useCallback(
    (clientX: number) => {
      const svg = svgRef.current;
      if (!svg) return 1;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0) return 1;
      const relX = ((clientX - rect.left) / rect.width) * WIDTH;
      const raw = Math.round(((relX - PAD.left) / innerWidth) * totalInnings);
      return clampInning(raw, totalInnings);
    },
    [innerWidth, totalInnings],
  );

  const handlePointer = useCallback(
    (clientX: number) => {
      setActiveInning(inningFromClientX(clientX));
    },
    [inningFromClientX],
  );

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "ArrowRight") {
        event.preventDefault();
        setActiveInning((cur) => (cur === null ? 1 : Math.min(totalInnings, cur + 1)));
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        setActiveInning((cur) => (cur === null ? totalInnings : Math.max(1, cur - 1)));
      } else if (event.key === "Home") {
        event.preventDefault();
        setActiveInning(1);
      } else if (event.key === "End") {
        event.preventDefault();
        setActiveInning(totalInnings);
      } else if (event.key === "Escape") {
        setActiveInning(null);
      }
    },
    [totalInnings],
  );

  const inspectedIdx = inspected !== null ? inspected - 1 : null;
  const inspectedDetails =
    inspectedIdx !== null ? series.map((line) => getInningShotDetail(line, inspectedIdx)) : null;
  return { inspected, inspectedIdx, inspectedDetails, svgRef, setActiveInning, handlePointer, handleKeyDown };
}

export type InningInspection = ReturnType<typeof useInningInspection>;
