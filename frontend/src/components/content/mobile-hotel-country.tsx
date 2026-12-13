"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { CatalogHotel } from "./hotel-catalog";
import { CountryFlag } from "./country-flag";
import { HotelStars } from "./hotel-stars";
import { LocationIcon, HotelIcon } from "@/components/layout/site-icons";
import { MobileHotelFilterPicker } from "./mobile-hotel-filter-picker";
import { emptyHotelFilters, hotelFilterTerms, hotelMealTerms, hotelMealLabels, matchesHotelFilters } from "@/lib/hotel-country-filters";
import { PUBLIC_API_BASE_URL } from "@/lib/api/client";
import { formatPersianDate } from "@/lib/persian-date";
import { HotelSearchEditor } from "@/components/search/hotel-search-editor";
import { hotelSearchHeading, hotelSearchGuests, type HotelSearchGuests, type HotelSearchDestination } from "@/lib/hotel-search-state";
import styles from "./mobile-hotel-country.module.css";

const emptyFilters = emptyHotelFilters;
type FilterHotel = Pick<CatalogHotel, "id" | "name" | "slug" | "starRating" | "region" | "imageId" | "destination"> & { serviceCategory?: string | null; amenitiesDescription?: string | null; diningDescription?: string | null; serviceType?: string | null };
function FilterSymbol({ kind }: { kind: "star" | "meal" | "category" | "amenity" }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{kind === "star" ? <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z" /> : kind === "meal" ? <><path d="M4 3v6a3 3 0 0 0 6 0V3M7 3v18M17 3v18M17 3c5 3 5 10 0 10" /></> : kind === "category" ? <path d="m3 6 4 5 5-7 5 7 4-5-2 13H5ZM6 16h12" /> : <><path d="M3 21V4h11v17M14 10h7v11M1 21h22M7 7h3M7 11h3M7 15h3M7 21v-3h3v3M17 13h1M17 17h1" /></>}</svg>;
}
function DisclosureArrow({ open }: { open: boolean }) {
  return <svg className={styles.arrow} data-open={open} viewBox="0 0 12 12" aria-hidden="true"><path fill="currentColor" d="m2 4 4 5 4-5Z" /></svg>;
}
const pageSize = 100;
function filterPageUrl(offset: number, country: string, passengerCount: string, hotelSearch: string, selectedDestinationSlug: string) {
  const query = new URLSearchParams({ view: "filters", pageSize: String(pageSize), offset: String(offset) });
  if (country) query.set("country", country);
  if (hotelSearch) query.set("q", hotelSearch);
  if (selectedDestinationSlug) query.set("destinationSlug", selectedDestinationSlug);
  if (passengerCount) query.set("passengerCount", passengerCount);
  return `${PUBLIC_API_BASE_URL}/hotels?${query}`;
}

export function MobileHotelCountry({ active = true, initialHotels, initialTotal, country, passengerCount, selectedDestinationSlug, flagId, hotelSearch = "", departureFrom = "", departureTo = "", destinations = [], initialGuests }: { active?: boolean; initialHotels?: FilterHotel[]; initialTotal?: number; destinations?: HotelSearchDestination[]; initialGuests?: HotelSearchGuests; hotelSearch?: string; departureFrom?: string; departureTo?: string; country: string; passengerCount: string; selectedDestinationSlug: string; flagId?: number | null }) {
  // Show the server's first cards immediately while the remaining filter
  // inventory loads. Keep totals and filter submission pending until complete.
  const firstPage = initialTotal !== undefined && initialHotels?.length && process.env.NODE_ENV === "production"
    ? initialHotels : undefined;
  const [hotels, setHotels] = useState<FilterHotel[]>(firstPage ?? []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [draft, setDraft] = useState({ ...emptyFilters });
  const [filters, setFilters] = useState(draft);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    async function load() {
      setLoading(true); setError(false);
      try {
        // The development catalogue may point to a different API. Never mix
        // origins, or reuse a partial snapshot when retrying after an error.
        const items: FilterHotel[] = !retry && firstPage ? [...firstPage] : [];
        let total = items.length ? initialTotal ?? Infinity : Infinity;
        async function readPage(offset: number) {
          const response = await fetch(filterPageUrl(offset, country, passengerCount, hotelSearch, selectedDestinationSlug), {
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
            headers: { "x-mobile-hotel-catalog": "1" },
          });
          if (!response.ok) throw new Error("Hotel request failed");
          return await response.json() as { items: FilterHotel[]; total: number };
        }

        // At most two in flight. Append in catalogue order, even when the
        // second page arrives first. Never skip rows on a short page.
        while (items.length < total && !controller.signal.aborted) {
          const offset = items.length;
          const pages = [readPage(offset)];
          if (Number.isFinite(total) && offset + pageSize < total) {
            pages.push(readPage(offset + pageSize));
          }
          for (const result of await Promise.all(pages)) {
            total = result.total;
            if (!result.items.length && items.length < total) throw new Error("Incomplete hotel page");
            items.push(...result.items);
            if (result.items.length !== pageSize || items.length >= total) break;
          }
        }
        if (!controller.signal.aborted) setHotels([...new Map(items.map(hotel => [hotel.id, hotel])).values()]);
      } catch { if (!controller.signal.aborted) setError(true); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load(); return () => controller.abort();
  }, [active, country, passengerCount, hotelSearch, selectedDestinationSlug, retry, firstPage, initialTotal]);
  const groups = useMemo(() => {
    const byCity = new Map<string, { city: FilterHotel["destination"]; hotels: FilterHotel[] }>();
    for (const hotel of hotels) {
      const city = hotel.destination;
      let group = byCity.get(city.slug);
      if (!group) {
        group = { city, hotels: [] };
        byCity.set(city.slug, group);
      }
      if (matchesHotelFilters(hotel, filters)) group.hotels.push(hotel);
    }
    return [...byCity.values()].filter(group => group.hotels.length);
  }, [hotels, filters]);
  const options = useMemo(() => {
    if (!open) return null;
    const collator = new Intl.Collator("fa");
    const choices = (values: string[], labels?: Record<string, string>) =>
      [...new Set(values)].map(value => ({ value, label: labels?.[value] ?? value }))
        .sort((a, b) => collator.compare(a.label, b.label));
    return {
      regions: choices(hotels.flatMap(hotel => hotel.region ? [hotel.region] : [])),
      meals: choices(hotels.flatMap(hotelMealTerms), hotelMealLabels),
      categories: choices(hotels.flatMap(hotel => hotelFilterTerms(hotel.serviceCategory))),
      amenities: choices(hotels.flatMap(hotel => hotelFilterTerms(hotel.amenitiesDescription))),
    };
  }, [hotels, open]);
  const selectField = (key: "stars" | "region" | "meal" | "category" | "amenity", label: string, values: { value: string; label: string }[], icon: React.ReactNode, searchable = false) => <div className={styles.filterField}>
    <MobileHotelFilterPicker label={label} allLabel={key === "stars" ? "همه" : key === "region" ? "همهٔ مناطق" : key === "meal" ? "همهٔ خدمات پذیرایی" : "همهٔ دسته‌بندی‌ها"} icon={icon} value={draft[key]} searchable={searchable} multiple={key === "amenity"} options={values} onChange={value => {
      if (key === "amenity") setDraft(current => ({ ...current, amenity: value }));
      else if (typeof value === "string") setDraft(current => ({ ...current, [key]: value }));
    }} />
  </div>;
  const heading = hotelSearchHeading(hotelSearch, country, selectedDestinationSlug, destinations);
  const searchValue = hotelSearch || destinations.find(city => city.slug === selectedDestinationSlug)?.title || country;
  const guests = initialGuests ?? hotelSearchGuests({ passengerCount });
  const count = groups.reduce((sum, group) => sum + group.hotels.length, 0);
  return <section className={styles.page} aria-busy={loading} aria-label="هتل‌ها به تفکیک شهر">
    {/* Start the first two secondary pages alongside hydration on phones only. */}
    {loading && !retry && firstPage && initialTotal !== undefined && [firstPage.length, firstPage.length + pageSize]
      .filter(offset => offset < initialTotal)
      .map(offset => <link key={offset} rel="preload" as="fetch" crossOrigin="anonymous"
        media="(max-width: 639px)" fetchPriority="low" href={filterPageUrl(offset, country, passengerCount, hotelSearch, selectedDestinationSlug)} />)}
    <header className={styles.heading}><h1><CountryFlag country={country} imageId={flagId} />{heading}</h1><p role="status">{loading ? "در حال دریافت هتل‌ها…" : error ? "دریافت اطلاعات کامل نشد" : `${count.toLocaleString("fa-IR")} هتل موجود`}</p></header>
    <div id="trip-search" className={styles.searchEditor} data-hotel-search-editor>
      <HotelSearchEditor key={JSON.stringify([searchValue, departureFrom, departureTo, guests])} destinations={destinations.map(city => ({ label: city.title, value: city.title }))}
        initialSearch={{ origin: "", destination: searchValue, departureFrom, departureTo, tripType: "round_trip", ...guests }} />
    </div>
    {(departureFrom || departureTo) && <p className={styles.message} role="status">{departureFrom ? `ورود: ${formatPersianDate(departureFrom)}` : ""}{departureTo ? ` · خروج: ${formatPersianDate(departureTo)}` : ""} — موجودی و قیمت اقامت در این تاریخ نیاز به استعلام دارد.</p>}
    <div className={styles.filterPanel}>
    <button className={styles.filterToggle} aria-expanded={open} aria-controls="mobile-country-hotel-filters" onClick={() => setOpen(value => !value)} type="button">فیلتر هتل‌ها<DisclosureArrow open={open} /></button>
    {options && <form id="mobile-country-hotel-filters" className={styles.filters} aria-label="فیلترهای تکمیلی هتل" onSubmit={event => { event.preventDefault(); setFilters(draft); setOpen(false); }}>
      <div className={styles.pairedFields}>
        {selectField("stars", "تعداد ستاره", [5,4,3,2,1].map(star => ({ value: String(star), label: `${star.toLocaleString("fa-IR")} ستاره` })), <FilterSymbol kind="star" />)}
        {selectField("region", "منطقهٔ هتل", options.regions, <LocationIcon />, true)}
      </div>
      {selectField("meal", "وعده‌های غذایی", options.meals, <FilterSymbol kind="meal" />)}
      {selectField("category", "دسته‌بندی هتل", options.categories, <FilterSymbol kind="category" />)}
      {selectField("amenity", "امکانات هتل", options.amenities, <FilterSymbol kind="amenity" />, true)}
      <button className={styles.apply} disabled={loading || error} type="submit">اعمال فیلترها</button>
      {Object.values(draft).some(value => Array.isArray(value) ? value.length : Boolean(value)) && <button className={styles.clear} type="button" onClick={() => { setDraft(emptyFilters); setFilters(emptyFilters); }}>پاک کردن فیلترها</button>}
    </form>}
    </div>
    {error && <div className={styles.message}><p>دریافت هتل‌ها انجام نشد.</p><button type="button" onClick={() => setRetry(value => value + 1)}>تلاش دوباره</button></div>}
    {!loading && !error && !groups.length && <p className={styles.message}>هتلی مطابق فیلترهای انتخابی پیدا نشد.</p>}
    {!error && groups.map((group, index) => <HotelRail key={group.city.slug} city={group.city} cityHotels={group.hotels} loading={loading} first={index === 0} />)}
  </section>;
}

// Keep every link and snap position accessible, but build images, stars and
// controls in batches as the user approaches them, including keyboard users.
function HotelRail({ city, cityHotels, loading, first }: { city: FilterHotel["destination"]; cityHotels: FilterHotel[]; loading: boolean; first: boolean }) {
  const [limit, setLimit] = useState(4);
  function revealAhead(event: React.UIEvent<HTMLDivElement> | React.FocusEvent<HTMLDivElement>) {
    if (limit >= cityHotels.length) return;
    const track = event.currentTarget;
    const focused = event.type === "focus" ? Array.prototype.indexOf.call(track.children, event.target) : -1;
    const stride = track.scrollWidth / cityHotels.length;
    const current = Math.max(focused, Math.ceil(Math.abs(track.scrollLeft) / stride));
    if (current + 3 >= limit) setLimit(Math.min(cityHotels.length, current + 6));
  }
  return <section className={styles.city} aria-label={`هتل‌های ${city.title}`}><header><h2><LocationIcon width={16} height={16} />{city.title}</h2>{!loading && <span>{cityHotels.length.toLocaleString("fa-IR")} هتل</span>}</header>
    <div className={styles.track} onScroll={revealAhead} onFocus={revealAhead} tabIndex={0} aria-label={`کارت‌های هتل ${city.title}`}>
      {cityHotels.map((hotel, index) => <Link prefetch={false} className={styles.card} key={hotel.id} href={`/hotels/${hotel.slug}/`} aria-label={`مشاهده هتل ${hotel.name}`}>
        {index < limit && <>
          {hotel.imageId ? <Image src={`${PUBLIC_API_BASE_URL}/media/${hotel.imageId}`} alt="" fill fetchPriority={first && index === 0 ? "high" : "auto"} sizes="(max-width: 639px) 76vw, 280px" /> : <HotelIcon className={styles.placeholder} />}
          <div className={styles.copy}><HotelStars rating={hotel.starRating} /><h3 dir="auto">{hotel.name}</h3><span className={styles.view}>مشاهده هتل <span aria-hidden="true">←</span></span></div>
        </>}
      </Link>)}
    </div>
  </section>;
}
