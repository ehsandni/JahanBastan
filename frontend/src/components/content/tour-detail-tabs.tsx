"use client";

import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";

import { useTourPackageHref } from "./use-tour-package-href";

export type TourSection = "overview" | "dates" | "hotels" | "documents";

const items: Array<{ id: TourSection; label: string; hash: string }> = [
  { id: "overview", label: "معرفی تور", hash: "tour-overview" },
  { id: "dates", label: "اطلاعات پرواز", hash: "tour-dates" },
  { id: "hotels", label: "هتل‌ها و قیمت‌ها", hash: "tour-booking" },
  { id: "documents", label: "مدارک و قوانین", hash: "tour-documents" },
];

function sectionFromHash(
  hash: string,
  visibleItems: typeof items,
): TourSection | null {
  const value = hash === "#tour-flights-title" ? "tour-dates" : hash.replace(/^#/, "");
  return visibleItems.find((item) => item.hash === value)?.id ?? null;
}

export function TourDetailTabs({ sections, sticky = false, compact = false, sidebar = false, departure, downloadHref, initialDepartureId }: { sections: TourSection[]; sticky?: boolean; compact?: boolean; sidebar?: boolean; departure?: ReactNode; downloadHref?: string; initialDepartureId?: number }) {
  const packageHref = useTourPackageHref(downloadHref, initialDepartureId);
  const visibleItems = useMemo(
    () => items.filter((item) => sections.includes(item.id)),
    [sections],
  );
  const defaultSection = sections.includes("hotels")
    ? "hotels"
    : (visibleItems[0]?.id ?? "overview");
  const tabsRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<TourSection>(defaultSection);
  const [showHotelsUnderDates, setShowHotelsUnderDates] = useState(false);

  useEffect(() => {
    const syncWithHash = () =>
      setActive(sectionFromHash(window.location.hash, visibleItems) ?? defaultSection);
    const selectDeparture = (event: Event) => {
      const showHotels = (event as CustomEvent<{ showHotels?: boolean }>).detail?.showHotels;
      setShowHotelsUnderDates(Boolean(showHotels));
      if (sections.includes("dates")) setActive("dates");
    };
    syncWithHash();
    window.addEventListener("hashchange", syncWithHash);
    window.addEventListener("tour-departure-selected", selectDeparture);
    return () => {
      window.removeEventListener("hashchange", syncWithHash);
      window.removeEventListener("tour-departure-selected", selectDeparture);
    };
  }, [defaultSection, sections, visibleItems]);

  useEffect(() => {
    if (compact || defaultSection !== "hotels" || window.location.hash) return;
    const frame = window.requestAnimationFrame(() => {
      tabsRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [compact, defaultSection]);

  useEffect(() => {
    if (sidebar) return;
    const nav = tabsRef.current?.querySelector("nav");
    const tab = nav?.querySelector('[aria-selected="true"]');
    if (!nav || !tab) return;
    const viewport = nav.getBoundingClientRect();
    const selected = tab.getBoundingClientRect();
    if (selected.left < viewport.left) nav.scrollBy({ left: selected.left - viewport.left });
    else if (selected.right > viewport.right) nav.scrollBy({ left: selected.right - viewport.right });
  }, [active, sidebar]);

  function select(section: TourSection, hash: string) {
    setActive(section);
    window.history.replaceState(null, "", `#${hash}`);
  }

  return (
    <>
      <div ref={tabsRef} data-tour-side-menu={sidebar || undefined} data-active-tour-section={active} data-inline-tour-hotels={active === "dates" && showHotelsUnderDates ? "true" : undefined} className={sidebar ? "min-w-0 rounded-xl border border-border bg-surface p-2" : `${compact ? "mt-3" : "mt-6"} flex min-w-0 items-center scroll-mt-24 gap-1.5 rounded-xl border border-border bg-surface p-1.5 shadow-sm ${sticky ? "sticky top-[calc(5rem+env(safe-area-inset-top,0px)+5px)] z-30 lg:top-2" : ""}`}>
        {!sidebar && departure && <div className="w-36 shrink-0 sm:w-44">{departure}</div>}
        <nav aria-label="بخش‌های تور" className={sidebar ? "grid grid-cols-2 gap-1 lg:grid-cols-1" : "flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none]"} role="tablist">
        {visibleItems.map((item) => (
          <button
            aria-controls={item.hash}
            aria-selected={active === item.id}
            className={`${sidebar ? "min-h-11" : ""} shrink-0 whitespace-nowrap rounded-lg px-2 py-2 text-xs sm:px-3 sm:text-sm font-black transition ${active === item.id ? "bg-brand text-white" : "text-brand hover:bg-brand hover:text-white"}`}
            key={item.id}
            onClick={() => select(item.id, item.hash)}
            role="tab"
            type="button"
          >
            {item.label}
          </button>
        ))}
        </nav>
        {downloadHref && (
          <div className={sidebar ? "mt-2 border-t border-border pt-2" : "flex shrink-0 items-center gap-1 border-s border-border ps-1.5 sm:gap-2"}>
            {downloadHref && (
              <a aria-label="دانلود PDF پکیج" className={sidebar ? "flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-border px-3 text-sm font-bold text-brand hover:bg-brand-soft" : "inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-border px-2 text-xs font-bold text-brand hover:bg-brand-soft"} href={packageHref}>
                <svg aria-hidden="true" className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4" /></svg>
                <span className={sidebar ? undefined : "hidden sm:inline"}>دانلود PDF</span>
              </a>
            )}
          </div>
        )}
        {sidebar && departure && <div className="mt-2 border-t border-border pt-2">{departure}</div>}
      </div>
      <style jsx global>{`
        .tour-tab-panel { display: none; }
        .tour-tab-panel[data-tour-section="${active}"] { display: block !important; }
        .tour-tab-grid[data-tour-section="${active}"] { display: grid !important; }
        [data-inline-tour-hotels="true"] ~ .tour-tab-panel[data-tour-section="hotels"] { display: block !important; }
        ${active !== "hotels" ? `@media (min-width: 1024px) { .tour-tab-layout { grid-template-columns: minmax(0, 1fr); } }` : ""}
      `}</style>
    </>
  );
}
