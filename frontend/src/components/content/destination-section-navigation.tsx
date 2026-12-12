"use client";

import { type CSSProperties, type MouseEvent, useCallback, useEffect, useRef, useState } from "react";
import { SuitcaseIcon, BookIcon, CompassIcon, HotelIcon, LocationIcon } from "@/components/layout/site-icons";
import styles from "./destination-section-navigation.module.css";
import { isSectionNavigationPinned } from "@/lib/section-navigation-bounds";

const sections = [
  { id: "destination-introduction", label: "معرفی مقصد", Icon: BookIcon },
  { id: "destination-attractions", label: "جاذبه‌ها", Icon: CompassIcon },
  { id: "destination-travel-tips", label: "نکات سفر", Icon: LocationIcon },
  { id: "related-tours-title", label: "تورها", Icon: SuitcaseIcon },
  { id: "related-hotels-title", label: "هتل‌ها", Icon: HotelIcon },
];

function headerHeight() {
  return document.querySelector(".site-header")?.getBoundingClientRect().height ?? 80;
}

export function DestinationSectionNavigation() {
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
      setPinned(isSectionNavigationPinned(root.current, height, navigation.current?.offsetHeight ?? 49));
      const offset = height + (navigation.current?.offsetHeight ?? 49) + 17;
      if (pending.current) {
        const target = document.getElementById(pending.current.id);
        if (target && Math.abs(target.getBoundingClientRect().top - (offset - 1)) > 3 && Date.now() < pending.current.until) return;
        pending.current = null;
      }
      let current = sections[0].id;
      for (const section of sections) {
        if ((document.getElementById(section.id)?.getBoundingClientRect().top ?? Infinity) <= offset) current = section.id;
      }
      setActive(current);
    };
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(update); };
    const syncHash = () => {
      const id = window.location.hash.slice(1);
      if (mobile.matches && sections.some(section => section.id === id)) navigate(id);
      schedule();
    };
    syncHash();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("hashchange", syncHash);
    mobile.addEventListener("change", schedule);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("hashchange", syncHash);
      mobile.removeEventListener("change", schedule);
    };
  }, [navigate]);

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
    <nav ref={navigation} className={styles.navigation} aria-label="بخش‌های راهنمای مقصد" data-pinned={pinned || undefined} style={{ "--destination-nav-top": `${top}px` } as CSSProperties}>
      {sections.map(({ id, label, Icon }) => <a key={id} href={`#${id}`} aria-current={active === id ? "location" : undefined} onClick={event => select(event, id)}><Icon width={16} height={16} aria-hidden="true" />{label}</a>)}
    </nav>
  </div>;
}
