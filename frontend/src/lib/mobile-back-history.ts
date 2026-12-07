export type BackEntry = { url: string; x: number; y: number };

export function routeKey(url: string): string {
  return new URL(url, "https://internal.invalid").pathname.replace(/\/+$/, "") || "/";
}

export function hasMobileBack(pathname: string): boolean {
  const path = routeKey(pathname);
  return !["/", "/destinations", "/payment", "/contact", "/account"].includes(path)
    && !/^\/tours\/(reservation|checkout)(\/|$)/.test(path)
    && !/^\/services\/flights\/checkout(\/|$)/.test(path);
}

export function backFallback(pathname: string): string {
  const path = routeKey(pathname);
  if (path.startsWith("/tours/")) return "/tours/";
  if (path.startsWith("/hotels/")) return "/hotels/";
  if (path.startsWith("/articles/")) return "/articles/";
  if (path.startsWith("/destinations/")) return "/destinations/";
  if (path.startsWith("/account/")) return "/account/";
  if (path.startsWith("/services/flights/")) return "/services/flights/";
  if (path.startsWith("/services/")) return "/services/";
  return "/";
}

export function rememberPage(entries: BackEntry[], page: BackEntry): BackEntry[] {
  const index = entries.findLastIndex(entry => routeKey(entry.url) === routeKey(page.url));
  return [...(index >= 0 ? entries.slice(0, index) : entries), page].slice(-50);
}

export function previousPage(entries: BackEntry[], current: string): BackEntry | undefined {
  return entries.findLast(entry => routeKey(entry.url) !== routeKey(current));
}
