"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { CatalogHotel } from "./hotel-catalog";
import { CountryFlag } from "./country-flag";
import { HotelStars } from "./hotel-stars";
import { LocationIcon, HotelIcon } from "@/components/layout/site-icons";
import { PUBLIC_API_BASE_URL } from "@/lib/api/client";
import styles from "./mobile-hotel-country.module.css";

const emptyFilters = { name: "", city: "", stars: "", region: "" };
export function MobileHotelCountry({ country, passengerCount, selectedDestinationSlug, flagId }: { country: string; passengerCount: string; selectedDestinationSlug: string; flagId?: number | null }) {
  const [hotels, setHotels] = useState<CatalogHotel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [draft, setDraft] = useState({ ...emptyFilters, city: selectedDestinationSlug });
  const [filters, setFilters] = useState(draft);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true); setError(false);
      try {
        const items: CatalogHotel[] = [];
        let total = Infinity;
        while (items.length < total) {
          const query = new URLSearchParams({ pageSize: "100", offset: String(items.length) });
          if (country) query.set("country", country);
          if (passengerCount) query.set("passengerCount", passengerCount);
          const response = await fetch(`${PUBLIC_API_BASE_URL}/hotels?${query}`, { signal: controller.signal });
          if (!response.ok) throw new Error("Hotel request failed");
          const result = await response.json() as { items: CatalogHotel[]; total: number };
          total = result.total;
          if (!result.items.length && items.length < total) throw new Error("Incomplete hotel page");
          items.push(...result.items);
        }
        if (!controller.signal.aborted) setHotels([...new Map(items.map(hotel => [hotel.id, hotel])).values()]);
      } catch { if (!controller.signal.aborted) setError(true); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load(); return () => controller.abort();
  }, [country, passengerCount, retry]);
  const cities = useMemo(() => [...new Map(hotels.map(hotel => [hotel.destination.slug, hotel.destination])).values()], [hotels]);
  const regions = [...new Set(hotels.map(hotel => hotel.region).filter((value): value is string => Boolean(value)))];
  const groups = cities.map(city => ({ city, hotels: hotels.filter(hotel => hotel.destination.slug === city.slug && (!filters.city || city.slug === filters.city) && (!filters.stars || hotel.starRating === Number(filters.stars)) && (!filters.region || hotel.region === filters.region) && hotel.name.toLocaleLowerCase().includes(filters.name.trim().toLocaleLowerCase())) })).filter(group => group.hotels.length);
  const count = groups.reduce((sum, group) => sum + group.hotels.length, 0);
  return <section className={styles.page} aria-label="هتل‌ها به تفکیک شهر">
    <header className={styles.heading}><h1><CountryFlag country={country} imageId={flagId} />{country ? `هتل‌های ${country}` : "هتل‌های جهان باستان"}</h1><p role="status">{loading ? "در حال دریافت هتل‌ها…" : error ? "دریافت اطلاعات کامل نشد" : `${count.toLocaleString("fa-IR")} هتل در ${groups.length.toLocaleString("fa-IR")} شهر`}</p></header>
    <button className={styles.filterToggle} aria-expanded={open} aria-controls="mobile-country-hotel-filters" onClick={() => setOpen(value => !value)} type="button">فیلتر هتل‌ها<span aria-hidden="true">{open ? "▴" : "▾"}</span></button>
    {open && <form id="mobile-country-hotel-filters" className={styles.filters} aria-label="فیلتر هتل‌های این کشور" onSubmit={event => { event.preventDefault(); setFilters(draft); setOpen(false); }}>
      <label>نام هتل<input type="search" value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} placeholder="نام هتل را جست‌وجو کنید" /></label>
      <label>شهر<select value={draft.city} onChange={event => setDraft({ ...draft, city: event.target.value })}><option value="">همه شهرها</option>{cities.map(city => <option key={city.slug} value={city.slug}>{city.title}</option>)}</select></label>
      <label>تعداد ستاره<select value={draft.stars} onChange={event => setDraft({ ...draft, stars: event.target.value })}><option value="">همه ستاره‌ها</option>{[5,4,3,2,1].map(star => <option key={star} value={star}>{star.toLocaleString("fa-IR")} ستاره</option>)}</select></label>
      <label>منطقه هتل<select value={draft.region} onChange={event => setDraft({ ...draft, region: event.target.value })}><option value="">همه منطقه‌ها</option>{regions.map(region => <option key={region}>{region}</option>)}</select></label>
      <div><button type="submit">اعمال فیلترها</button><button type="button" onClick={() => { setDraft(emptyFilters); setFilters(emptyFilters); }}>پاک کردن</button></div>
    </form>}
    {error && <div className={styles.message}><p>دریافت هتل‌ها انجام نشد.</p><button type="button" onClick={() => setRetry(value => value + 1)}>تلاش دوباره</button></div>}
    {!loading && !error && !groups.length && <p className={styles.message}>هتلی مطابق فیلترهای انتخابی پیدا نشد.</p>}
    {!error && groups.map(({ city, hotels: cityHotels }) => <section key={city.slug} className={styles.city} aria-label={`هتل‌های ${city.title}`}><header><h2><LocationIcon width={16} height={16} />{city.title}</h2><span>{cityHotels.length.toLocaleString("fa-IR")} هتل</span></header><div className={styles.track} tabIndex={0} aria-label={`کارت‌های هتل ${city.title}`}>
      {cityHotels.map(hotel => <Link className={styles.card} key={hotel.id} href={`/hotels/${hotel.slug}/`} aria-label={`مشاهده هتل ${hotel.name}`}>
        {hotel.imageId ? <Image src={`${PUBLIC_API_BASE_URL}/media/${hotel.imageId}`} alt="" fill sizes="(max-width: 639px) 76vw, 280px" /> : <HotelIcon className={styles.placeholder} />}
        <div className={styles.copy}><HotelStars rating={hotel.starRating} /><h3 dir="auto">{hotel.name}</h3><span className={styles.view}>مشاهده هتل <span aria-hidden="true">←</span></span></div>
      </Link>)}
    </div></section>)}
  </section>;
}
