"use client";

import { type CSSProperties, type MouseEvent, useCallback, useEffect, useRef, useState } from "react";
import { isSectionNavigationPinned } from "@/lib/section-navigation-bounds";
import styles from "./hotel-detail-mobile.module.css";

const sections = [
  { id: "hotel-about", label: "درباره هتل" },
  { id: "hotel-facilities", label: "امکانات" },
  { id: "hotel-location", label: "موقعیت" },
];
const headerHeight = () => document.querySelector(".site-header")?.getBoundingClientRect().height ?? 80;

export function HotelSectionNavigation() {
  const [active, setActive] = useState("hotel-about");
  const [pinned, setPinned] = useState(false);
  const [top, setTop] = useState(80);
  const root = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  const pending = useRef<{ id: string; until: number } | null>(null);
  const navigate = useCallback((id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    const offset = headerHeight() + (nav.current?.offsetHeight ?? 56) + 16;
    pending.current = { id, until: Date.now() + 1400 };
    setActive(id);
    window.scrollTo({ top: Math.max(0, target.getBoundingClientRect().top + window.scrollY - offset), behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, []);
  function select(event: MouseEvent<HTMLAnchorElement>, id: string) {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.history.replaceState(window.history.state, "", `#${id}`);
    navigate(id);
  }
  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 639px)");
    let frame = 0;
    const update = () => {
      frame = 0;
      if (!mobile.matches) { setPinned(false); return; }
      const height = headerHeight();
      setTop(height);
      setPinned(isSectionNavigationPinned(root.current, height, nav.current?.offsetHeight ?? 56));
      const offset = height + (nav.current?.offsetHeight ?? 56) + 18;
      if (pending.current) {
        const target = document.getElementById(pending.current.id);
        if (target && Math.abs(target.getBoundingClientRect().top - (offset - 2)) > 3 && Date.now() < pending.current.until) return;
        pending.current = null;
      }
      let current = "hotel-about";
      for (const id of [...sections.map(s => s.id), "hotel-reservation"]) {
        if ((document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= offset) current = id;
      }
      setActive(current);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    const syncHash = () => {
      const id = window.location.hash.slice(1);
      if (mobile.matches && [...sections.map(s => s.id), "hotel-reservation"].includes(id)) navigate(id);
      schedule();
    };
    syncHash();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("hashchange", syncHash);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("scroll", schedule); window.removeEventListener("resize", schedule); window.removeEventListener("hashchange", syncHash); };
  }, [navigate]);
  return <div className={styles.navigationRoot} ref={root}>
    <nav className={styles.navigation} ref={nav} aria-label="بخش‌های اطلاعات هتل" data-pinned={pinned || undefined} style={{ "--hotel-nav-top": `${top}px` } as CSSProperties}>
      <a className={styles.reserve} href="#hotel-reservation" onClick={e => select(e, "hotel-reservation")} aria-current={active === "hotel-reservation" ? "location" : undefined}>رزرو هتل</a>
      <div>{sections.map(({ id, label }) => <a key={id} href={`#${id}`} onClick={e => select(e, id)} aria-current={active === id ? "location" : undefined}>{label}</a>)}</div>
    </nav>
  </div>;
}
