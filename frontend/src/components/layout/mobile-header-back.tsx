"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { backFallback, hasMobileBack, previousPage, rememberPage, routeKey, type BackEntry } from "@/lib/mobile-back-history";
import styles from "./mobile-header-back.module.css";

const storageKey = "jahan-mobile-back-v1";
type NavigationHistory = {
  currentEntry?: { index: number };
  entries(): { url: string | null; key: string; index: number }[];
  traverseTo(key: string): { finished: Promise<unknown> };
};
function readPages(): BackEntry[] {
  try {
    const data: unknown = JSON.parse(sessionStorage.getItem(storageKey) || "[]");
    return Array.isArray(data) ? data.filter((entry): entry is BackEntry =>
      !!entry && typeof entry.url === "string" && entry.url.startsWith("/")
      && !entry.url.startsWith("//") && !entry.url.includes("\\")
      && Number.isFinite(entry.x) && Number.isFinite(entry.y)) : [];
  } catch { return []; }
}
function savePages(entries: BackEntry[]) {
  try { sessionStorage.setItem(storageKey, JSON.stringify(entries)); } catch { /* Direct-entry fallback still works without storage. */ }
}
function page(): BackEntry {
  return { url: location.pathname + location.search + location.hash, x: scrollX, y: scrollY };
}

export function MobileHeaderBack({ fallbackHref }: { fallbackHref?: string }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const restore = useRef<BackEntry | null>(null);
  const finishRef = useRef<() => void>(() => {});

  useEffect(() => {
    const sync = () => {
      if (!locked.current) savePages(rememberPage(readPages(), page()));
    };
    sync();
    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("hashchange", sync);
    window.addEventListener("pagehide", sync);
    const clear = () => finishRef.current();
    window.addEventListener("pageshow", clear);
    return () => {
      window.removeEventListener("scroll", sync);
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("pagehide", sync);
      window.removeEventListener("pageshow", clear);
    };
  }, [pathname, params]);

  useEffect(() => {
    if (!locked.current) return;
    const target = restore.current;
    if (target && routeKey(target.url) !== routeKey(pathname)) return;
    let frame = 0;
    const started = performance.now();
    const settle = () => {
      if (target) window.scrollTo({ left: target.x, top: target.y, behavior: "instant" });
      if (performance.now() - started < 500) frame = requestAnimationFrame(settle);
      else {
        finishRef.current();
        savePages(rememberPage(readPages(), page()));
      }
    };
    frame = requestAnimationFrame(settle);
    return () => cancelAnimationFrame(frame);
  }, [pathname, params]);

  useEffect(() => () => finishRef.current(), []);

  function goBack() {
    if (locked.current) return;
    savePages(rememberPage(readPages(), page()));
    locked.current = true;
    setBusy(true);
    const root = document.documentElement;
    const oldBehavior = root.style.getPropertyValue("scroll-behavior");
    const oldPriority = root.style.getPropertyPriority("scroll-behavior");
    root.style.setProperty("scroll-behavior", "auto", "important");
    const oldRestoration = history.scrollRestoration;
    history.scrollRestoration = "manual";
    const timeout = window.setTimeout(() => finishRef.current(), 8000);
    finishRef.current = () => {
      clearTimeout(timeout);
      if (!locked.current) return;
      locked.current = false;
      restore.current = null;
      if (oldBehavior) root.style.setProperty("scroll-behavior", oldBehavior, oldPriority);
      else root.style.removeProperty("scroll-behavior");
      history.scrollRestoration = oldRestoration;
      setBusy(false);
    };
    const saved = previousPage(readPages(), location.pathname);
    const navigation = (window as Window & { navigation?: NavigationHistory }).navigation;
    try {
      const currentIndex = navigation?.currentEntry?.index ?? -1;
      const previous = navigation?.entries().filter(entry => entry.index < currentIndex).reverse().find(entry => {
        if (!entry.url) return false;
        const url = new URL(entry.url);
        return url.origin === location.origin && routeKey(url.href) !== routeKey(pathname);
      });
      if (navigation && previous?.url) {
        const url = new URL(previous.url);
        restore.current = saved && routeKey(saved.url) === routeKey(url.href) ? saved : null;
        void navigation.traverseTo(previous.key).finished.then(() => {
          if (!restore.current) finishRef.current();
        }).catch(() => finishRef.current());
        return;
      }
      restore.current = saved ?? { url: fallbackHref || backFallback(pathname), x: 0, y: 0 };
      router.replace(restore.current.url, { scroll: false });
    } catch { finishRef.current(); }
  }

  if (!hasMobileBack(pathname)) return null;
  return <button className={styles.button} type="button" onClick={goBack} disabled={busy}
    aria-label={busy ? "در حال بازگشت به صفحه قبل" : "بازگشت به صفحه قبل"} aria-busy={busy}>
    {busy ? <svg className={styles.spinner} width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" opacity=".2" /><path d="M12 3a9 9 0 0 1 9 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
      : <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7" /></svg>}
  </button>;
}
