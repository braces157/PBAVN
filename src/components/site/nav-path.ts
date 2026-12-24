/**
 * Public path for a prerendered route. Rewrites serve `/schedule` from
 * `/schedule/overview`, and Vercel prerenders `/` as `/index`, so the server
 * would otherwise highlight the wrong menu item.
 */
export function publicPathname(pathname: string): string {
  if (pathname === "/index") return "/";
  return pathname.replace(/\/overview(?:\/.*)?$/, "") || "/";
}
