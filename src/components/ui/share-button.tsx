"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";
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
  const [copied, setCopied] = useState(false);
  const { t } = useLocale();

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
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  return (
    <button
      type="button"
      onClick={() => void handleShare()}
      aria-label={copied ? t("Copied") : t("Share")}
      className={cn(
        "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors",
        dark
          ? "border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-zinc-500 hover:bg-zinc-800 hover:text-white"
          : "border-border bg-card text-foreground hover:bg-accent",
        className,
      )}
    >
      {copied ? (
        <>
          <Check className="size-3.5 text-emerald-500" aria-hidden="true" />
          <span>{t("Copied")}</span>
        </>
      ) : (
        <>
          <Share2 className="size-3.5" aria-hidden="true" />
          <span>{t("Share")}</span>
        </>
      )}
    </button>
  );
}
