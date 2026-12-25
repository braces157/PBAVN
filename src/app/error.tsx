"use client";

import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { AlertTriangle, ExternalLink, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    console.error("Route error:", error);
  }, [error]);

  const handleRetry = () => {
    startTransition(() => {
      router.refresh();
      reset();
    });
  };

  return (
    <div
      role="alert"
      className="mx-auto flex min-h-[60vh] max-w-[640px] flex-col items-center justify-center px-4 text-center"
    >
      <span className="inline-grid size-11 place-items-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400">
        <AlertTriangle className="size-5" aria-hidden="true" />
      </span>
      <p className="mt-4 font-mono text-xs font-medium uppercase tracking-wider text-muted-foreground">
        Request error
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
        Unable to load this page
      </h1>
      <p className="mt-2.5 max-w-md text-sm leading-relaxed text-muted-foreground">
        The association&apos;s data service may be temporarily unreachable or returned an unexpected response.
      </p>
      {error.digest && (
        <p className="mt-3 rounded-md border border-border bg-card px-2.5 py-1 font-mono text-xs text-muted-foreground">
          ref {error.digest}
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-center gap-2.5">
        <Button
          type="button"
          onClick={handleRetry}
          disabled={isPending}
          className="min-h-10 sm:min-h-9"
        >
          <RotateCw
            className={isPending ? "animate-spin motion-reduce:animate-none" : undefined}
            aria-hidden="true"
          />
          <span>{isPending ? "Retrying…" : "Retry"}</span>
        </Button>
        <Button variant="outline" asChild className="min-h-10 hover:no-underline sm:min-h-9">
          <Link href="/">Matches home</Link>
        </Button>
        <Button variant="outline" asChild className="min-h-10 hover:no-underline sm:min-h-9">
          <a href="https://www.pbatour.org/en/index" target="_blank" rel="noreferrer noopener">
            pbatour.org
            <ExternalLink className="size-3.5" aria-hidden="true" />
            <span className="sr-only"> (opens in new tab)</span>
          </a>
        </Button>
      </div>
    </div>
  );
}
