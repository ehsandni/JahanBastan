"use client";

import { type CSSProperties, type MouseEvent, useCallback, useEffect, useRef, useState, useMemo } from "react";
import { BookIcon, ClipboardIcon, HotelIcon, PlaneIcon, ShieldIcon, CalendarIcon } from "@/components/layout/site-icons";
import styles from "./tour-mobile-detail.module.css";


function headerHeight() {
  return document.querySelector(".site-header")?.getBoundingClientRect().height ?? 80;
}

export function TourMobileNavigation({ hotels, flights, documents, services, itinerary }: { hotels: boolean; flights: boolean; documents: boolean; services: boolean; itinerary: boolean }) {
  const sections = useMemo(() => [
    ...(hotels ? [{id:"tour-mobile-hotels",label:"هتل‌ها و قیمت‌ها",Icon:HotelIcon}] : []),
    ...(flights ? [{id:"tour-dates",label:"بلیط پرواز",Icon:PlaneIcon}] : []),
    ...(documents ? [{id:"tour-mobile-documents",label:"مدارک",Icon:ClipboardIcon}] : []),
    ...(services ? [{id:"tour-services",label:"خدمات تور",Icon:ShieldIcon}] : []),
    {id:"tour-overview",label:"توضیحات تور",Icon:BookIcon},
    ...(itinerary ? [{id:"tour-itinerary",label:"برنامه سفر",Icon:CalendarIcon}] : []),
  ], [hotels, flights, documents, services, itinerary]);
  const [active, setActive] = useState(sections[0].id);
  const [pinned, setPinned] = useState(false);
  const [top, setTop] = useState(80);
  const root = useRef<HTMLDivElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const pending = useRef<{ id: string; until: number } | null>(null);

  const navigate = useCallback((id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    const offset = headerHeight() + (navigation.current?.offsetHeight ?? 49) + 16;
    const y = Math.max(0, target.getBoundingClientRect().top + window.scrollY - offset);
    pending.current = { id, until: Date.now() + 1400 };
    setActive(id);
    window.scrollTo({ top: y, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, []);

  function select(event: MouseEvent<HTMLAnchorElement>, id: string) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!document.getElementById(id)) return;
    event.preventDefault();
    // Keep Next's history state and the page's query parameters intact.
    window.history.pushState(window.history.state, "", `#${id}`);
    navigate(id);
  }

  useEffect(() => {

    let frame = 0;
    const update = () => {
      frame = 0;

      if (!window.matchMedia("(max-width: 639px)").matches) { setPinned(false); return; }
      const height = headerHeight();
      setTop(height);
      setPinned((root.current?.getBoundingClientRect().top ?? Infinity) <= height && (root.current?.parentElement?.getBoundingClientRect().bottom ?? 0) > height + 60);
      const offset = height + (navigation.current?.offsetHeight ?? 49) + 17;
      if (pending.current) {
        const target = document.getElementById(pending.current.id);
        if (target && Math.abs(target.getBoundingClientRect().top - (offset - 1)) > 3 && Date.now() < pending.current.until) return;
        pending.current = null;
      }
      let current = sections[0].id;
      let closest = -Infinity;
      for (const section of sections) {
        const y = document.getElementById(section.id)?.getBoundingClientRect().top ?? Infinity;
        if (y <= offset && y > closest) { closest = y; current = section.id; }
      }
      setActive(current);
    };
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(update); };
    const syncHash = () => {
      const id = window.location.hash.slice(1);
      if (window.matchMedia("(max-width: 639px)").matches && sections.some(section => section.id === id)) navigate(id);
      schedule();
    };
    syncHash();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("hashchange", syncHash);
    window.addEventListener("popstate", syncHash);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("hashchange", syncHash);
      window.removeEventListener("popstate", syncHash);
    };
  }, [navigate, sections]);

  useEffect(() => {
    const nav = navigation.current;
    const selected = nav?.querySelector('[aria-current="location"]');
    if (!nav || !selected) return;
    const outer = nav.getBoundingClientRect();
    const inner = selected.getBoundingClientRect();
    if (inner.left < outer.left) nav.scrollBy({ left: inner.left - outer.left - 12 });
    else if (inner.right > outer.right) nav.scrollBy({ left: inner.right - outer.right + 12 });
  }, [active]);

  return <div className={styles.root} ref={root}>
    <nav ref={navigation} className={styles.navigation} aria-label="بخش‌های تور در موبایل" data-pinned={pinned || undefined} style={{ "--tour-nav-top": `${top}px` } as CSSProperties}>
      {sections.map(({ id, label, Icon }) => <a key={id} href={`#${id}`} aria-current={active === id ? "location" : undefined} onClick={event => select(event, id)}><Icon width={16} height={16} aria-hidden="true" />{label}</a>)}
    </nav>
  </div>;
}
