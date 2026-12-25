"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Search } from "lucide-react";
import { Button } from "./button";

type SearchModal = typeof import("./search-modal").default;

export function CommandSearch() {
  const [open, setOpen] = useState(false);
  const [Modal, setModal] = useState<SearchModal | null>(null);
  const [failed, setFailed] = useState(false);
  const [term, setTerm] = useState("");
  const requested = useRef(false);
  const navigatingRef = useRef(false);
  const returnFocus = useRef<HTMLElement | null>(null);

  const preload = useCallback(() => {
    if (requested.current) return;
    requested.current = true;
    setFailed(false);
    import("./search-modal").then(
      module => setModal(() => module.default),
      () => setFailed(true),
    );
  }, []);

  const show = useCallback((trigger: HTMLElement | null) => {
    returnFocus.current = trigger;
    navigatingRef.current = false;
    setTerm("");
    setOpen(true);
    preload();
  }, [preload]);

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
  }, [open, show]);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        data-search-trigger="desktop"
        onClick={(e) => show(e.currentTarget)}
        onPointerEnter={preload}
        onPointerDown={preload}
        onFocus={preload}
        className="hidden h-9 w-[210px] justify-between px-3 text-xs font-normal text-muted-foreground sm:inline-flex xl:w-[196px] 2xl:w-[220px]"
      >
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <Search className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">Search players…</span>
        </span>
        <kbd
          aria-hidden="true"
          className="mono pointer-events-none inline-flex h-5 shrink-0 items-center gap-0.5 rounded border border-border bg-secondary px-1.5 text-[12px] font-medium text-muted-foreground"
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
        onPointerDown={preload}
        onFocus={preload}
        className="h-10 w-10 sm:hidden"
        aria-label="Search players"
        title="Search players"
      >
        <Search className="size-4" aria-hidden="true" />
      </Button>

      {Modal ? (
        <Modal
          open={open}
          onOpenChange={setOpen}
          term={term}
          setTerm={setTerm}
          close={(navigating = false) => {
            navigatingRef.current = navigating;
            setOpen(false);
          }}
          onCloseAutoFocus={(event) => {
            if (!navigatingRef.current) {
              const target = returnFocus.current?.isConnected && returnFocus.current.offsetParent !== null
                ? returnFocus.current
                : Array.from(document.querySelectorAll<HTMLElement>("[data-search-trigger]"))
                    .find(button => button.offsetParent !== null);
              if (target) {
                event.preventDefault();
                target.focus();
              }
            }
          }}
        />
      ) : open && createPortal(
        // Shown only while the dialog code is on its way. A portal, because the blurred
        // header would otherwise trap a fixed overlay inside itself.
        <div className="fixed inset-0 z-50 bg-black/55" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Search players and pages"
            onClick={event => event.stopPropagation()}
            className="mx-auto mt-[12dvh] w-[calc(100vw-28px)] max-w-[540px] space-y-3 rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-2xl"
          >
            <input
              autoFocus
              aria-label="Search players and pages"
              value={term}
              onChange={event => setTerm(event.target.value)}
              placeholder="Search PBA & UMB players, pages…"
              className="h-10 w-full border-b bg-transparent text-sm"
            />
            <p role="status" className="text-sm text-muted-foreground">
              {failed ? "Could not load search." : "Loading search…"}
            </p>
            <div className="flex gap-2">
              {failed && (
                <Button onClick={() => {
                  requested.current = false;
                  preload();
                }}>Retry</Button>
              )}
              <Button variant="outline" onClick={() => setOpen(false)}>Close</Button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
