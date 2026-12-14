"use client";

import { hasDetail } from "@/lib/has-detail";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PUBLIC_API_BASE_URL } from "@/lib/api/client";
import type { PublicCombinedPackage } from "@/types/combined-pricing";
import { Dialog } from "@/components/ui/dialog";
import { TourHotelGallery } from "./tour-hotel-gallery";
import { RichText } from "./rich-text";
import styles from "./combined-package-card.module.css";

type Assignment = PublicCombinedPackage["hotels"][number];
type HotelInfo = Assignment["hotel"] & {
  destination?: { city?: string | null; title?: string };
  city?: string | null;
  defaultRoomType?: string | null;
  summary?: string;
  description?: string;
  address?: string | null;
  amenitiesDescription?: string | null;
  policiesDescription?: string | null;
  cancellationPolicy?: string | null;
};

async function loadHotelInfo(slug: string, signal?: AbortSignal): Promise<HotelInfo> {
  const timeout = AbortSignal.timeout(8_000);
  const response = await fetch(`${PUBLIC_API_BASE_URL}/hotels/${encodeURIComponent(slug)}`, {
    cache: "no-store",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error("Hotel information unavailable");
  return response.json() as Promise<HotelInfo>;
}

function StayStars({ rating }: { rating: number }) {
  const count = Math.max(0, Math.min(5, Math.round(rating)));
  return <span className={styles.stars} role="img" aria-label={`${count.toLocaleString("fa-IR")} ستاره`}>
    {Array.from({ length: count }, (_, index) => <svg key={index} aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="m12 3 2.78 5.63 6.22.9-4.5 4.39 1.06 6.2L12 17.19l-5.56 2.93 1.06-6.2L3 9.53l6.22-.9L12 3Z"/></svg>)}
  </span>;
}

export function CombinedMobileStays({ hotels }: { hotels: Assignment[] }) {
  const root = useRef<HTMLDivElement>(null);
  const [information, setInformation] = useState<Record<string, HotelInfo>>({});
  const [active, setActive] = useState<number | null>(null);
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const slugs = [...new Set(hotels.map(row => row.hotel.slug))].join("\n");

  useEffect(() => {
    const media = window.matchMedia("(max-width: 639px)");
    const controller = new AbortController();
    const load = () => {
      observer?.disconnect();
      for (const slug of slugs.split("\n").filter(Boolean)) {
        // Only descriptive hotel details are loaded here. Prices stay in the
        // selected departure payload and are never replaced by catalog prices.
        void loadHotelInfo(slug, controller.signal)
          .then(hotel => setInformation(current => ({ ...current, [slug]: hotel })))
          .catch(() => { if (!controller.signal.aborted) setFailed(current => ({ ...current, [slug]: true })); });
      }
    };
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) load();
    }, { rootMargin: "200px" });
    const observe = () => {
      if (!media.matches) { observer?.disconnect(); return; }
      if (observer && root.current) observer.observe(root.current); else load();
    };
    observe();
    media.addEventListener("change", observe);
    return () => { observer?.disconnect(); controller.abort(); media.removeEventListener("change", observe); };
  }, [slugs]);

  const selected = active === null ? null : hotels[active];
  const details = selected ? information[selected.hotel.slug] : null;
  const gallery = selected ? [...new Set([selected.hotel.imageId, ...selected.hotel.galleryImageIds].filter(Boolean))].map(id => `${PUBLIC_API_BASE_URL}/media/${id}`) : [];

  function retryHotel(slug: string) {
    setFailed(current => ({ ...current, [slug]: false }));
    void loadHotelInfo(slug)
      .then(hotel => setInformation(current => ({ ...current, [slug]: hotel })))
      .catch(() => setFailed(current => ({ ...current, [slug]: true })));
  }

  return <div className={styles.mobile} ref={root}>
    <p className={styles.summary}>اقامت ترکیبی<span>{hotels.map(row => {
      const hotel = information[row.hotel.slug];
      const city = hotel?.city || hotel?.destination?.city || hotel?.destination?.title;
      return `${row.nights.toLocaleString("fa-IR")} شب${city ? ` ${city}` : ""}`;
    }).join(" + ")}</span></p>
    <ol className={styles.stays} aria-label="هتل‌های این ترکیب به ترتیب اقامت">
      {hotels.map((row, index) => {
        const hotel = information[row.hotel.slug];
        const city = hotel?.city || hotel?.destination?.city || hotel?.destination?.title;
        const cover = row.hotel.imageId || row.hotel.galleryImageIds[0];
        const room = row.roomType?.trim() || (row.hotel as HotelInfo).defaultRoomType || hotel?.defaultRoomType;
        const board = row.boardType?.replace(/^\s*[0-5۰-۵]\s*[*★☆]?\s*\/\s*/, "").trim();
        return <li className={styles.stay} key={`${row.hotel.slug}-${index}`} aria-label={`اقامت ${(index + 1).toLocaleString("fa-IR")} از ${hotels.length.toLocaleString("fa-IR")}`}>
          <button type="button" className={styles.photo} onClick={() => setActive(index)} aria-label={`تصاویر و اطلاعات ${row.hotel.name}`}>
            {cover ? <Image alt={row.hotel.name} src={`${PUBLIC_API_BASE_URL}/media/${cover}`} fill sizes="96px" /> : "بدون تصویر"}
          </button>
          <div className={styles.info}>
            <div className={styles.identity}>
              <p className={styles.stayLabel}>اقامت {(index + 1).toLocaleString("fa-IR")} · {row.nights.toLocaleString("fa-IR")} شب</p>
              <h3 className={styles.name} dir="auto">{row.hotel.name}</h3>
              <StayStars rating={row.hotel.starRating}/>
              <div className={styles.locationActions}>
                {city && <span className={styles.location}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg><bdi>{city}</bdi></span>}
                <Link className={styles.details} href={`/hotels/${row.hotel.slug}/`} aria-label={`جزئیات هتل ${row.hotel.name}`}><span>جزئیات هتل</span><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m14 7-5 5 5 5"/></svg></Link>
              </div>
            </div>
            {(hasDetail(room) || hasDetail(board)) && <dl className={styles.room}>
              {hasDetail(room) && <div><dt>نوع اتاق</dt><dd><bdi>{room}</bdi></dd></div>}
              {hasDetail(board) && <div><dt><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 3v8M3.5 3v5a2.5 2.5 0 0 0 5 0V3M6 11v10M14 3v18M14 3c4 1 5 4 5 7h-5"/></svg>خدمات</dt><dd><bdi>{board}</bdi></dd></div>}
            </dl>}
          </div>
        </li>;
      })}
    </ol>
    {selected && <Dialog open title={`اطلاعات هتل ${selected.hotel.name}`} onClose={() => setActive(null)}>
      <TourHotelGallery name={selected.hotel.name} gallery={gallery}/>
      <dl className={styles.detailFacts}>
        {(details?.city || details?.destination?.city || details?.destination?.title) && <div><dt>شهر</dt><dd>{details?.city || details?.destination?.city || details?.destination?.title}</dd></div>}
        <div><dt>درجه هتل</dt><dd>{selected.hotel.starRating.toLocaleString("fa-IR")} ستاره</dd></div>
        {selected.boardType && <div><dt>خدمات</dt><dd><bdi>{selected.boardType.replace(/^\s*[0-5۰-۵]\s*[*★☆]?\s*\/\s*/, "").trim()}</bdi></dd></div>}
      </dl>
      <div className="mt-4 space-y-4 text-sm leading-7 text-brand">
        {!details ? <div role="status"><p>{failed[selected.hotel.slug] ? "دریافت اطلاعات هتل ممکن نشد؛ صفحه کامل هتل را مشاهده کنید." : "در حال دریافت اطلاعات هتل…"}</p>{failed[selected.hotel.slug] && <button className="min-h-11 underline underline-offset-4" type="button" onClick={() => retryHotel(selected.hotel.slug)}>تلاش دوباره</button>}</div> : <>
          {details.address && <div><h3 className="font-bold">آدرس</h3><p>{details.address}</p></div>}
          {(details.description || details.summary) && <div><h3 className="font-bold">درباره هتل</h3><RichText content={details.description || details.summary || ""}/></div>}
          {details.amenitiesDescription && <div><h3 className="font-bold">امکانات هتل</h3><ul className={styles.amenities}>{details.amenitiesDescription.split(/[|\n]/).map(value => value.trim()).filter(Boolean).map((value, index) => <li key={index}>{value}</li>)}</ul></div>}
          {details.policiesDescription && <div><h3 className="font-bold">قوانین هتل</h3><RichText content={details.policiesDescription}/></div>}
          {details.cancellationPolicy && <div><h3 className="font-bold">قوانین لغو و استرداد</h3><RichText content={details.cancellationPolicy}/></div>}
        </>}
        <Link className="inline-flex min-h-11 items-center underline underline-offset-4" href={`/hotels/${selected.hotel.slug}/`}>مشاهده صفحه کامل هتل</Link>
      </div>
    </Dialog>}
  </div>;
}
