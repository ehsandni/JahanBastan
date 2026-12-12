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
type FilterHotel = CatalogHotel & { serviceCategory?: string | null; amenitiesDescription?: string | null; diningDescription?: string | null; serviceType?: string | null };
function FilterSymbol({ kind }: { kind: "star" | "meal" | "category" | "amenity" }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{kind === "star" ? <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z" /> : kind === "meal" ? <><path d="M4 3v6a3 3 0 0 0 6 0V3M7 3v18M17 3v18M17 3c5 3 5 10 0 10" /></> : kind === "category" ? <path d="m3 6 4 5 5-7 5 7 4-5-2 13H5ZM6 16h12" /> : <><path d="M3 21V4h11v17M14 10h7v11M1 21h22M7 7h3M7 11h3M7 15h3M7 21v-3h3v3M17 13h1M17 17h1" /></>}</svg>;
}
function DisclosureArrow({ open }: { open: boolean }) {
  return <svg className={styles.arrow} data-open={open} viewBox="0 0 12 12" aria-hidden="true"><path fill="currentColor" d="m2 4 4 5 4-5Z" /></svg>;
}
export function MobileHotelCountry({ country, passengerCount, selectedDestinationSlug, flagId, hotelSearch = "", departureFrom = "", departureTo = "", destinations = [], initialGuests }: { destinations?: HotelSearchDestination[]; initialGuests?: HotelSearchGuests; hotelSearch?: string; departureFrom?: string; departureTo?: string; country: string; passengerCount: string; selectedDestinationSlug: string; flagId?: number | null }) {
  const [hotels, setHotels] = useState<FilterHotel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [draft, setDraft] = useState({ ...emptyFilters });
  const [filters, setFilters] = useState(draft);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true); setError(false);
      try {
        const items: FilterHotel[] = [];
        let total = Infinity;
        while (items.length < total) {
          const query = new URLSearchParams({ pageSize: "100", offset: String(items.length) });
          if (country) query.set("country", country);
          if (hotelSearch) query.set("q", hotelSearch);
          if (selectedDestinationSlug) query.set("destinationSlug", selectedDestinationSlug);
          if (passengerCount) query.set("passengerCount", passengerCount);
          const response = await fetch(`${PUBLIC_API_BASE_URL}/hotels?${query}`, {
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
            headers: { "x-mobile-hotel-catalog": "1" },
          });
          if (!response.ok) throw new Error("Hotel request failed");
          const result = await response.json() as { items: FilterHotel[]; total: number };
          total = result.total;
          if (!result.items.length && items.length < total) throw new Error("Incomplete hotel page");
          items.push(...result.items);
        }
        if (!controller.signal.aborted) setHotels([...new Map(items.map(hotel => [hotel.id, hotel])).values()]);
      } catch { if (!controller.signal.aborted) setError(true); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load(); return () => controller.abort();
  }, [country, passengerCount, hotelSearch, selectedDestinationSlug, retry]);
  const cities = useMemo(() => [...new Map(hotels.map(hotel => [hotel.destination.slug, hotel.destination])).values()], [hotels]);
  const regions = [...new Set(hotels.map(hotel => hotel.region).filter((value): value is string => Boolean(value)))];
  const terms = (key: "diningDescription" | "serviceCategory" | "amenitiesDescription") => [...new Set(hotels.flatMap(hotel => hotelFilterTerms(hotel[key])))].sort((a, b) => a.localeCompare(b, "fa"));
  const selectField = (key: "stars" | "region" | "meal" | "category" | "amenity", label: string, values: { value: string; label: string }[], icon: React.ReactNode, searchable = false) => <div className={styles.filterField}>
    <MobileHotelFilterPicker label={label} allLabel={key === "stars" ? "همه" : key === "region" ? "همهٔ مناطق" : key === "meal" ? "همهٔ خدمات پذیرایی" : "همهٔ دسته‌بندی‌ها"} icon={icon} value={draft[key]} searchable={searchable} multiple={key === "amenity"} options={key === "stars" ? values : [...values].sort((a,b) => a.label.localeCompare(b.label,"fa"))} onChange={value => {
      if (key === "amenity") setDraft(current => ({ ...current, amenity: value }));
      else if (typeof value === "string") setDraft(current => ({ ...current, [key]: value }));
    }} />
  </div>;
  const groups = cities.map(city => ({ city, hotels: hotels.filter(hotel => hotel.destination.slug === city.slug && matchesHotelFilters(hotel, filters)) })).filter(group => group.hotels.length);
  const heading = hotelSearchHeading(hotelSearch, country, selectedDestinationSlug, destinations);
  const searchValue = hotelSearch || destinations.find(city => city.slug === selectedDestinationSlug)?.title || country;
  const guests = initialGuests ?? hotelSearchGuests({ passengerCount });
  const count = groups.reduce((sum, group) => sum + group.hotels.length, 0);
  return <section className={styles.page} aria-label="هتل‌ها به تفکیک شهر">
    <header className={styles.heading}><h1><CountryFlag country={country} imageId={flagId} />{heading}</h1><p role="status">{loading ? "در حال دریافت هتل‌ها…" : error ? "دریافت اطلاعات کامل نشد" : `${count.toLocaleString("fa-IR")} هتل موجود`}</p></header>
    <div id="trip-search" className={styles.searchEditor} data-hotel-search-editor>
      <HotelSearchEditor key={JSON.stringify([searchValue, departureFrom, departureTo, guests])} destinations={destinations.map(city => ({ label: city.title, value: city.title }))}
        initialSearch={{ origin: "", destination: searchValue, departureFrom, departureTo, tripType: "round_trip", ...guests }} />
    </div>
    {(departureFrom || departureTo) && <p className={styles.message} role="status">{departureFrom ? `ورود: ${formatPersianDate(departureFrom)}` : ""}{departureTo ? ` · خروج: ${formatPersianDate(departureTo)}` : ""} — موجودی و قیمت اقامت در این تاریخ نیاز به استعلام دارد.</p>}
    <div className={styles.filterPanel}>
    <button className={styles.filterToggle} aria-expanded={open} aria-controls="mobile-country-hotel-filters" onClick={() => setOpen(value => !value)} type="button">فیلتر هتل‌ها<DisclosureArrow open={open} /></button>
    {open && <form id="mobile-country-hotel-filters" className={styles.filters} aria-label="فیلترهای تکمیلی هتل" onSubmit={event => { event.preventDefault(); setFilters(draft); setOpen(false); }}>
      <div className={styles.pairedFields}>
        {selectField("stars", "تعداد ستاره", [5,4,3,2,1].map(star => ({ value: String(star), label: `${star.toLocaleString("fa-IR")} ستاره` })), <FilterSymbol kind="star" />)}
        {selectField("region", "منطقهٔ هتل", regions.map(region => ({ value: region, label: region })), <LocationIcon />, true)}
      </div>
      {selectField("meal", "وعده‌های غذایی", [...new Set(hotels.flatMap(hotelMealTerms))].map(value => ({ value, label: hotelMealLabels[value] ?? value })), <FilterSymbol kind="meal" />)}
      {selectField("category", "دسته‌بندی هتل", terms("serviceCategory").map(value => ({ value, label: value })), <FilterSymbol kind="category" />)}
      {selectField("amenity", "امکانات هتل", terms("amenitiesDescription").map(value => ({ value, label: value })), <FilterSymbol kind="amenity" />, true)}
      <button className={styles.apply} disabled={loading || error} type="submit">اعمال فیلترها</button>
      {Object.values(draft).some(value => Array.isArray(value) ? value.length : Boolean(value)) && <button className={styles.clear} type="button" onClick={() => { setDraft(emptyFilters); setFilters(emptyFilters); }}>پاک کردن فیلترها</button>}
    </form>}
    </div>
    {error && <div className={styles.message}><p>دریافت هتل‌ها انجام نشد.</p><button type="button" onClick={() => setRetry(value => value + 1)}>تلاش دوباره</button></div>}
    {!loading && !error && !groups.length && <p className={styles.message}>هتلی مطابق فیلترهای انتخابی پیدا نشد.</p>}
    {!loading && !error && groups.map(({ city, hotels: cityHotels }) => <section key={city.slug} className={styles.city} aria-label={`هتل‌های ${city.title}`}><header><h2><LocationIcon width={16} height={16} />{city.title}</h2><span>{cityHotels.length.toLocaleString("fa-IR")} هتل</span></header><div className={styles.track} tabIndex={0} aria-label={`کارت‌های هتل ${city.title}`}>
      {cityHotels.map(hotel => <Link className={styles.card} key={hotel.id} href={`/hotels/${hotel.slug}/`} aria-label={`مشاهده هتل ${hotel.name}`}>
        {hotel.imageId ? <Image src={`${PUBLIC_API_BASE_URL}/media/${hotel.imageId}`} alt="" fill sizes="(max-width: 639px) 76vw, 280px" /> : <HotelIcon className={styles.placeholder} />}
        <div className={styles.copy}><HotelStars rating={hotel.starRating} /><h3 dir="auto">{hotel.name}</h3><span className={styles.view}>مشاهده هتل <span aria-hidden="true">←</span></span></div>
      </Link>)}
    </div></section>)}
  </section>;
}
