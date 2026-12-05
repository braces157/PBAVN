"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Share2 } from "lucide-react";
import { useLocale } from "@/lib/prefs";
import { cn } from "@/lib/utils";

export function ShareButton({
  title,
  text,
  path,
  className,
  dark = false,
}: {
  title: string;
  text?: string;
  path?: string;
  className?: string;
  dark?: boolean;
}) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { t } = useLocale();

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const flashStatus = (next: "copied" | "failed") => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setStatus(next);
    timerRef.current = setTimeout(() => {
      setStatus("idle");
      timerRef.current = null;
    }, 1800);
  };

  const handleShare = async () => {
    const url =
      typeof window === "undefined"
        ? ""
        : path
          ? new URL(path, window.location.origin).toString()
          : window.location.href;
    if (!url) return;

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text: text ?? title, url });
        return;
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
      }
    }

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        flashStatus("copied");
        return;
      }
      const textarea = document.createElement("textarea");
      textarea.value = url;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      flashStatus(ok ? "copied" : "failed");
    } catch {
      flashStatus("failed");
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleShare()}
        aria-label={
          status === "copied" ? t("Copied") : status === "failed" ? "Copy failed" : t("Share")
        }
        className={cn(
          "inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors sm:min-h-8",
          dark
            ? "border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-zinc-500 hover:bg-zinc-800 hover:text-white"
            : "border-border bg-card text-foreground hover:bg-accent",
          className,
        )}
      >
        {status === "copied" ? (
          <>
            <Check className="size-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <span>{t("Copied")}</span>
          </>
        ) : status === "failed" ? (
          <>
            <AlertCircle className="size-3.5 text-red-700 dark:text-red-400" aria-hidden="true" />
            <span>Copy failed</span>
          </>
        ) : (
          <>
            <Share2 className="size-3.5" aria-hidden="true" />
            <span>{t("Share")}</span>
          </>
        )}
      </button>
      <span className="sr-only" aria-live="polite" role="status">
        {status === "copied"
          ? `${t("Copied")} link to clipboard`
          : status === "failed"
            ? "Unable to copy link to clipboard"
            : ""}
      </span>
    </>
  );
}
