export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "pba-theme";
export const THEME_COOKIE_NAME = "pba-theme";
export const THEME_EVENT = "pba-theme-change";

const LIGHT_THEME_COLOR = "#fafafa";
const DARK_THEME_COLOR = "#09090b";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function parseThemeValue(value: string | null | undefined): Theme | null {
  return value === "dark" || value === "light" ? value : null;
}

function readCookieTheme(): Theme | null {
  if (typeof document === "undefined") return null;
  try {
    const raw = document.cookie ?? "";
    for (const part of raw.split(";")) {
      const idx = part.indexOf("=");
      if (idx === -1) continue;
      const key = part.slice(0, idx).trim();
      if (key === THEME_COOKIE_NAME) {
        return parseThemeValue(decodeURIComponent(part.slice(idx + 1).trim()));
      }
    }
  } catch {
    // Cookie access blocked
  }
  return null;
}

function writeCookieTheme(theme: Theme): void {
  if (typeof document === "undefined") return;
  try {
    const secure = typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${THEME_COOKIE_NAME}=${theme}; Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
  } catch {
    // Cookie write blocked
  }
}

export function readSavedTheme(): Theme | null {
  if (typeof window === "undefined") return null;

  let fromLocal: Theme | null = null;
  try {
    fromLocal = parseThemeValue(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    // Storage blocked in private contexts
  }
  if (fromLocal) {
    if (readCookieTheme() !== fromLocal) writeCookieTheme(fromLocal);
    return fromLocal;
  }

  const fromCookie = readCookieTheme();
  if (fromCookie) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, fromCookie);
    } catch {
      // Storage blocked in private contexts
    }
    try {
      window.sessionStorage.setItem(THEME_STORAGE_KEY, fromCookie);
    } catch {
      // Session storage blocked
    }
    return fromCookie;
  }

  try {
    const fromSession = parseThemeValue(window.sessionStorage.getItem(THEME_STORAGE_KEY));
    if (fromSession) return fromSession;
  } catch {
    // Session storage blocked
  }

  return null;
}

export function readSystemTheme(): Theme {
  if (typeof window === "undefined") return "light";
  try {
    return window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function readPreferredTheme(): Theme {
  return readSavedTheme() ?? readSystemTheme();
}

export function persistTheme(theme: Theme): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Storage blocked in private contexts
  }
  try {
    window.sessionStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Session storage blocked
  }
  writeCookieTheme(theme);
}

export function syncThemeMeta(theme: Theme): void {
  if (typeof document === "undefined" || !document.head) return;

  const colorSchemeValue = theme === "light" ? "only light" : "dark";
  let csMeta = document.head.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (!csMeta) {
    csMeta = document.createElement("meta");
    csMeta.name = "color-scheme";
    document.head.appendChild(csMeta);
  }
  csMeta.content = colorSchemeValue;

  const themeColor = theme === "dark" ? DARK_THEME_COLOR : LIGHT_THEME_COLOR;
  const existingThemeMetas = [...document.head.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
  if (existingThemeMetas.length === 0) {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = themeColor;
    document.head.appendChild(meta);
  } else {
    for (const meta of existingThemeMetas) {
      meta.content = themeColor;
    }
  }
}

export function applyThemeToDom(next: Theme, disableTransitions = false): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (disableTransitions) {
    root.dataset.themeSwitching = "1";
  }
  root.dataset.theme = next;
  // `only light` prevents mobile Chrome/Samsung Internet/WebView auto-darkening when light mode is chosen.
  root.style.colorScheme = next === "light" ? "only light" : "dark";
  root.style.backgroundColor = next === "dark" ? DARK_THEME_COLOR : LIGHT_THEME_COLOR;
  syncThemeMeta(next);
  if (disableTransitions) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        delete root.dataset.themeSwitching;
      });
    });
  }
}

export const THEME_INIT_SCRIPT = `(function(){var k="pba-theme",t=null;try{t=localStorage.getItem(k);}catch(e){}if(t!=="dark"&&t!=="light"){try{var m=document.cookie.match(/(?:^|;\\s*)pba-theme=(dark|light)(?:;|$)/);if(m)t=m[1];}catch(e){}}if(t!=="dark"&&t!=="light"){try{t=sessionStorage.getItem(k);}catch(e){}}if(t!=="dark"&&t!=="light"){try{t=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}catch(e){t="light";}}try{var r=document.documentElement,bg=t==="dark"?"#09090b":"#fafafa",cs=t==="light"?"only light":"dark";r.dataset.theme=t;r.style.colorScheme=cs;r.style.backgroundColor=bg;var h=document.head;if(h){var cm=h.querySelector('meta[name="color-scheme"]');if(cm)cm.content=cs;var tms=h.querySelectorAll('meta[name="theme-color"]');for(var i=0;i<tms.length;i++)tms[i].content=bg;}}catch(e){}})();`;
