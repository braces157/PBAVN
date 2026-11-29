"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  THEME_EVENT,
  THEME_STORAGE_KEY,
  applyThemeToDom,
  persistTheme,
  readPreferredTheme,
  readSavedTheme,
  readSystemTheme,
  type Theme,
} from "@/lib/theme";

let explicitSessionTheme: Theme | null = null;

function getThemeSnapshot(): Theme {
  if (typeof document === "undefined") return "light";
  const attr = document.documentElement.dataset.theme;
  if (attr === "dark" || attr === "light") return attr;
  return explicitSessionTheme ?? readPreferredTheme();
}

function getServerThemeSnapshot(): Theme {
  return "light";
}

function subscribeTheme(onStoreChange: () => void) {
  const onThemeEvent = () => onStoreChange();

  const syncFromSaved = () => {
    const saved = readSavedTheme();
    if (saved) {
      explicitSessionTheme = saved;
      applyThemeToDom(saved);
      onStoreChange();
      return;
    }
    if (explicitSessionTheme) {
      applyThemeToDom(explicitSessionTheme);
      onStoreChange();
      return;
    }
    const current = document.documentElement.dataset.theme;
    if (current !== "dark" && current !== "light") {
      applyThemeToDom(readSystemTheme());
      onStoreChange();
    }
  };

  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === THEME_STORAGE_KEY) {
      const saved = readSavedTheme();
      explicitSessionTheme = saved;
      applyThemeToDom(saved ?? readSystemTheme());
      onStoreChange();
    }
  };

  const onVisibilityChange = () => {
    if (!document.hidden) syncFromSaved();
  };

  const onMediaChange = () => {
    if (explicitSessionTheme || readSavedTheme()) return;
    applyThemeToDom(readSystemTheme());
    onStoreChange();
  };

  window.addEventListener(THEME_EVENT, onThemeEvent);
  window.addEventListener("storage", onStorage);
  window.addEventListener("pageshow", syncFromSaved);
  document.addEventListener("visibilitychange", onVisibilityChange);
  const media = window.matchMedia?.("(prefers-color-scheme: dark)");
  if (media) {
    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", onMediaChange);
    } else if (typeof media.addListener === "function") {
      media.addListener(onMediaChange);
    }
  }

  return () => {
    window.removeEventListener(THEME_EVENT, onThemeEvent);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("pageshow", syncFromSaved);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    if (media) {
      if (typeof media.removeEventListener === "function") {
        media.removeEventListener("change", onMediaChange);
      } else if (typeof media.removeListener === "function") {
        media.removeListener(onMediaChange);
      }
    }
  };
}

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribeTheme, getThemeSnapshot, getServerThemeSnapshot);

  useEffect(() => {
    const saved = readSavedTheme();
    if (saved) explicitSessionTheme = saved;
    const resolved = saved ?? explicitSessionTheme ?? getThemeSnapshot();
    applyThemeToDom(resolved);
  }, []);

  const toggle = () => {
    const current = getThemeSnapshot();
    const next: Theme = current === "dark" ? "light" : "dark";
    explicitSessionTheme = next;
    applyThemeToDom(next, true);
    persistTheme(next);
    window.dispatchEvent(new Event(THEME_EVENT));
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      onClick={toggle}
      className="touch-manipulation"
      aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
      title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
    >
      <Sun className="hidden size-4 dark:block" aria-hidden="true" />
      <Moon className="block size-4 dark:hidden" aria-hidden="true" />
    </Button>
  );
}
