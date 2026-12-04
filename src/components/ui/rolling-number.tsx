"use client";

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/**
 * Pure-CSS rolling numeric display — smooth vertical digit odometer with zero
 * external animation runtime or SSR hydration wait.
 */
export function RollingNumber({
  value,
  className = "",
}: {
  value: number | string;
  className?: string;
}) {
  const text = String(value);
  return (
    <span
      className={`inline-flex items-baseline tabular-nums leading-none ${className}`}
      aria-label={text}
    >
      {Array.from(text).map((ch, idx) => {
        if (ch < "0" || ch > "9") {
          return (
            <span key={`c-${idx}`} aria-hidden="true">
              {ch}
            </span>
          );
        }
        const digit = ch.charCodeAt(0) - 48;
        return (
          <span
            key={`d-${text.length - idx}`}
            aria-hidden="true"
            className="inline-block h-[1em] overflow-hidden align-top"
          >
            <span
              className="flex flex-col transition-transform duration-[360ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{ transform: `translateY(-${digit * 10}%)` }}
            >
              {DIGITS.map((d) => (
                <span key={d} className="block h-[1em] leading-none">
                  {d}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
