"use client";

import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "./button";

const SearchDialog = lazy(() => import("./search-dialog"));

export function CommandSearch() {
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const returnFocus = useRef<HTMLElement | null>(null);

  function show(trigger: HTMLElement | null) {
    returnFocus.current = trigger;
    setReady(true);
    setOpen(true);
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const inField =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      const isCmdK = event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey) && !event.altKey;
      const isSlash = event.key === "/" && !inField && !event.metaKey && !event.ctrlKey && !event.altKey;
      if (isCmdK || isSlash) {
        event.preventDefault();
        if (open) setOpen(false);
        else show(document.activeElement instanceof HTMLElement ? document.activeElement : null);
      } else if (event.key === "Escape" && open) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        data-search-trigger="desktop"
        onClick={(e) => show(e.currentTarget)}
        onMouseEnter={() => setReady(true)}
        onFocus={() => setReady(true)}
        className="hidden h-9 w-[210px] justify-between px-3 text-xs font-normal text-muted-foreground sm:inline-flex xl:w-[196px] 2xl:w-[220px]"
      >
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <Search className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">Search players…</span>
        </span>
        <kbd
          aria-hidden="true"
          className="mono pointer-events-none inline-flex h-5 shrink-0 items-center gap-0.5 rounded border border-border bg-secondary px-1.5 text-[10px] font-medium text-muted-foreground"
        >
          ⌘K
        </kbd>
      </Button>

      <Button
        type="button"
        variant="outline"
        size="icon"
        data-search-trigger="mobile"
        onClick={(e) => show(e.currentTarget)}
        onMouseEnter={() => setReady(true)}
        onFocus={() => setReady(true)}
        className="h-10 w-10 sm:hidden"
        aria-label="Search players"
        title="Search players"
      >
        <Search className="size-4" aria-hidden="true" />
      </Button>

      {ready && (
        <Suspense fallback={open ? <span role="status" className="sr-only">Loading search…</span> : null}>
          <SearchDialog open={open} setOpen={setOpen} returnFocus={returnFocus} />
        </Suspense>
      )}
    </>
  );
}
