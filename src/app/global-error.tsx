"use client";

import { useEffect } from "react";

const GLOBAL_ERROR_STYLES = `
:root {
  color-scheme: light dark;
  --ge-bg: #fafafa;
  --ge-card: #ffffff;
  --ge-fg: #09090b;
  --ge-muted: #52525b;
  --ge-border: #e4e4e7;
  --ge-primary: #18181b;
  --ge-primary-fg: #fafafa;
  --ge-hover: #f4f4f5;
  --ge-accent: #2563eb;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --ge-bg: #09090b;
    --ge-card: #111114;
    --ge-fg: #fafafa;
    --ge-muted: #a1a1aa;
    --ge-border: #27272a;
    --ge-primary: #fafafa;
    --ge-primary-fg: #09090b;
    --ge-hover: #1f1f24;
    --ge-accent: #60a5fa;
  }
}
:root[data-theme="dark"] {
  --ge-bg: #09090b;
  --ge-card: #111114;
  --ge-fg: #fafafa;
  --ge-muted: #a1a1aa;
  --ge-border: #27272a;
  --ge-primary: #fafafa;
  --ge-primary-fg: #09090b;
  --ge-hover: #1f1f24;
  --ge-accent: #60a5fa;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: var(--ge-bg);
  color: var(--ge-fg);
  font-family: Inter, "Apple SD Gothic Neo", "Malgun Gothic", system-ui, -apple-system, sans-serif;
  -webkit-font-smoothing: antialiased;
}
.ge-card {
  width: 100%;
  max-width: 480px;
  padding: 28px 24px;
  text-align: center;
  background: var(--ge-card);
  border: 1px solid var(--ge-border);
  border-radius: 12px;
}
.ge-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  padding: 0 16px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}
.ge-btn:focus-visible {
  outline: 2px solid var(--ge-accent);
  outline-offset: 2px;
}
.ge-btn-primary {
  background: var(--ge-primary);
  color: var(--ge-primary-fg);
  border: 1px solid transparent;
}
.ge-btn-outline {
  background: transparent;
  color: var(--ge-fg);
  border: 1px solid var(--ge-border);
}
.ge-btn-outline:hover {
  background: var(--ge-hover);
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
`;

/**
 * The boundary for a failure in the root layout itself — the one case the
 * route-level `error.tsx` cannot catch, because that file renders *inside* the
 * layout. It has to carry its own `<html>` and `<body>`.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Global error:", error);
    try {
      const saved = window.localStorage.getItem("pba-theme");
      if (saved === "dark" || saved === "light") {
        document.documentElement.dataset.theme = saved;
      }
    } catch {}
  }, [error]);

  return (
    <html lang="en">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Error · PBA Hub</title>
        <style dangerouslySetInnerHTML={{ __html: GLOBAL_ERROR_STYLES }} />
      </head>
      <body>
        <div role="alert" className="ge-card">
          <div style={{ display: "inline-flex", justifyContent: "center", marginBottom: 14 }} aria-hidden="true">
            <svg width="36" height="36" viewBox="0 0 64 64" fill="none">
              <rect width="64" height="64" rx="14" fill="#09090b" />
              <rect x="2" y="2" width="60" height="60" rx="12" stroke="#27272a" strokeWidth="2" />
              <rect x="12" y="12" width="40" height="40" rx="7" stroke="#3b82f6" strokeWidth="3.5" />
              <circle cx="32" cy="24.5" r="5.5" fill="#e11d48" />
              <circle cx="24" cy="39" r="5.5" fill="#ffffff" />
              <circle cx="40" cy="39" r="5.5" fill="#f59e0b" />
            </svg>
          </div>
          <p
            style={{
              margin: 0,
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "var(--ge-muted)",
            }}
          >
            Application error
          </p>
          <h1 style={{ fontSize: 22, margin: "10px 0 0", fontWeight: 700, letterSpacing: "-0.02em" }}>
            Unable to load PBA Hub
          </h1>
          <p style={{ fontSize: 13.5, lineHeight: 1.55, color: "var(--ge-muted)", margin: "10px 0 0" }}>
            The page failed before it could render. Retrying usually works, or return to the
            homepage.
          </p>
          {error.digest ? (
            <p
              style={{
                display: "inline-block",
                marginTop: 14,
                padding: "4px 10px",
                border: "1px solid var(--ge-border)",
                borderRadius: 6,
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                fontSize: 11.5,
                color: "var(--ge-muted)",
              }}
            >
              ref {error.digest}
            </p>
          ) : null}
          <div style={{ marginTop: 22, display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
            <button type="button" onClick={reset} className="ge-btn ge-btn-primary">
              Try again
            </button>
            <a href="/" className="ge-btn ge-btn-outline">
              Go home
            </a>
            <a
              href="https://www.pbatour.org/en/index"
              target="_blank"
              rel="noreferrer noopener"
              className="ge-btn ge-btn-outline"
            >
              pbatour.org <span aria-hidden="true">↗</span>
              <span className="sr-only"> (opens in new tab)</span>
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
