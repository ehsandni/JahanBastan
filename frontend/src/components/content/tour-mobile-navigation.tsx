"use client";

import { type CSSProperties, type MouseEvent, type SVGProps, useCallback, useEffect, useRef, useState, useMemo } from "react";
import { BookIcon, ClipboardIcon, HotelIcon, MapRouteIcon } from "@/components/layout/site-icons";
import styles from "./tour-mobile-detail.module.css";
import { isSectionNavigationPinned } from "@/lib/section-navigation-bounds";

function TourPlaneIcon(props: SVGProps<SVGSVGElement>) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2" /></svg>;
}

function headerHeight() {
  return document.querySelector(".site-header")?.getBoundingClientRect().height ?? 80;
}

function sectionTarget(id: string) {
  // The desktop documents panel also contains the itinerary. Its outer edge
  // is not the start of documents in the continuous mobile layout.
  if (id === "tour-documents") {
    return document.getElementById("tour-mobile-documents") ?? document.getElementById(id);
  }
  return document.getElementById(id);
}

export function TourMobileNavigation({ hotels, flights, documents, itinerary = false }: { hotels: boolean; flights: boolean; documents: boolean; itinerary?: boolean }) {
  const sections = useMemo(() => [
    {id:"tour-overview",label:"معرفی تور",Icon:BookIcon},
    ...(flights ? [{id:"tour-dates",label:"اطلاعات پرواز",Icon:TourPlaneIcon}] : []),
    ...(hotels ? [{id:"tour-mobile-hotels",label:"هتل‌ها و قیمت‌ها",Icon:HotelIcon}] : []),
    ...(itinerary ? [{id:"tour-itinerary",label:"مسیر سفر",Icon:MapRouteIcon}] : []),
    ...(documents ? [{id:"tour-documents",label:"مدارک و قوانین",Icon:ClipboardIcon}] : []),
  ], [hotels, flights, documents, itinerary]);
  const [active, setActive] = useState(sections[0].id);
  const [pinned, setPinned] = useState(false);
  const [top, setTop] = useState(80);
  const root = useRef<HTMLDivElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const pending = useRef<{ id: string; until: number } | null>(null);

  const navigate = useCallback((id: string) => {
    const target = sectionTarget(id);
    if (!target) return;
    const offset = headerHeight() + (navigation.current?.offsetHeight ?? 49) + 16;
    const y = Math.max(0, target.getBoundingClientRect().top + window.scrollY - offset);
    pending.current = { id, until: Date.now() + 1400 };
    setActive(id);
    window.scrollTo({ top: y, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, []);

  function select(event: MouseEvent<HTMLAnchorElement>, id: string) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!sectionTarget(id)) return;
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
      setPinned(isSectionNavigationPinned(root.current, height, navigation.current?.offsetHeight ?? 52));
      const offset = height + (navigation.current?.offsetHeight ?? 49) + 17;
      if (pending.current) {
        const target = sectionTarget(pending.current.id);
        if (target && Math.abs(target.getBoundingClientRect().top - (offset - 1)) > 3 && Date.now() < pending.current.until) return;
        pending.current = null;
      }
      let current = sections[0].id;
      let closest = -Infinity;
      for (const section of sections) {
        const y = sectionTarget(section.id)?.getBoundingClientRect().top ?? Infinity;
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
