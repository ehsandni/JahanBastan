"use client";

import Link from "next/link";
import Image from "next/image";
import { type ReactNode, useRef, useState } from "react";
import { PUBLIC_API_BASE_URL } from "@/lib/api/client";
import { hasBookableTourPackage, tourReturnDate } from "@/lib/tour-departure-availability";
import type { PublicCombinedPackage } from "@/types/combined-pricing";
import { formatCurrency } from "@/lib/currency";
import { formatPersianDate } from "@/lib/persian-date";
import { ArrowLeftIcon, CalendarIcon, PlaneIcon } from "@/components/layout/site-icons";
import styles from "./catalog-layout.module.css";

type Range = {
  departureId?: number;
  departureDate: string;
  returnDate: string | null;
  nights?: number | null;
  price: string | null;
  airlineLogoImageId?: number | null;
};
type Departure = Parameters<typeof hasBookableTourPackage>[0] & {
  id: number;
  departureDate: string | null;
  returnDate: string | null;
  nights?: number | null;
  priceAmount: string | null;
  currency: string | null;
  outboundAirlineLogoImageId?: number | null;
};

export function TourResultDates({
  href,
  slug,
  fallback,
  summaryContent,
  mobileCountry = false,
  airline = "",
  airlineLogoUrl,
  matchingDepartureIds,
}: {
  href: string;
  slug: string | null;
  fallback: Range | null;
  summaryContent: ReactNode;
  mobileCountry?: boolean;
  airline?: string;
  airlineLogoUrl?: string | null;
  matchingDepartureIds?: number[];
}) {
  const [ranges, setRanges] = useState<Range[] | null>(null);
  const [loading, setLoading] = useState(false);
  const pending = useRef(false);
  const [failed, setFailed] = useState(false);

  async function loadDates() {
    if (!slug || ranges || pending.current) return;
    pending.current = true;
    setLoading(true);
    setFailed(false);
    try {
      const response = await fetch(`${PUBLIC_API_BASE_URL}/tours/${encodeURIComponent(slug)}`, {
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error("Could not load tour dates");
      const data: { departures?: Departure[]; combinedPackages?: PublicCombinedPackage[] } = await response.json();
      const unique = new Map<string, Range>();
      for (const item of data.departures ?? []) {
        if (!item.departureDate || !hasBookableTourPackage(item, data.combinedPackages)) continue;
        const price = item.priceAmount ? formatCurrency(item.priceAmount, item.currency) : null;
        const key = String(item.id);
        if (!unique.has(key)) {
          unique.set(key, { departureId: item.id, departureDate: item.departureDate, returnDate: tourReturnDate(item.departureDate, item.returnDate, item.nights), nights: item.nights, price, airlineLogoImageId: item.outboundAirlineLogoImageId });
        }
      }
      setRanges([...unique.values()].sort((a, b) => a.departureDate.localeCompare(b.departureDate)));
    } catch {
      setFailed(true);
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }

  const visible = slug ? (ranges ?? []).filter(range => !matchingDepartureIds || (range.departureId != null && matchingDepartureIds.includes(range.departureId))) : fallback ? [fallback] : [];
  return (
    <details className={styles.dateDisclosure} onToggle={(event) => {
      if (event.currentTarget.open) void loadDates();
    }}>
      <summary>
        {summaryContent}
        <span className={styles.dateToggle}>
          <span className={styles.showDates}><span className={styles.dateDesktopLabel}>مشاهده تاریخ‌ها</span>{mobileCountry && <span className={styles.dateMobileLabel}>مشاهده بازه‌های سفر</span>}</span>
          <span className={styles.hideDates}><span className={styles.dateDesktopLabel}>بستن تاریخ‌ها</span>{mobileCountry && <span className={styles.dateMobileLabel}>بستن بازه‌های سفر</span>}</span>
          {mobileCountry && <span className={styles.dateToggleIcon} aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg></span>}
        </span>
      </summary>
      <div className={styles.dateBody}>
        {loading && <p role="status">در حال دریافت تاریخ‌ها…</p>}
        {failed && <p role="status">دریافت تاریخ‌ها انجام نشد. <button type="button" className="underline" onClick={() => void loadDates()}>تلاش دوباره</button></p>}
        {ranges !== null && visible.length === 0 && <p role="status">تاریخ قابل رزروی مطابق این جست‌وجو پیدا نشد.</p>}
        {visible.length ? <>
          <p className={styles.dateHeading}><span className={styles.dateDesktopLabel}>بازه‌های سفر</span>{mobileCountry && <span className={styles.dateMobileLabel}>بازه‌های برگزاری</span>}</p>
          <ul className={styles.dateRanges}>
            {visible.map((range) => {
              const query = range.departureId ? `?departureId=${range.departureId}` : "";
              const rangeHref = slug ? `${href}${query}` : href;
              const nights = getNightCount(range);
              const logo = range.airlineLogoImageId ? `${PUBLIC_API_BASE_URL}/media/${range.airlineLogoImageId}` : airlineLogoUrl;
              return (
                <li key={range.departureId ?? range.departureDate}>
                  <Link className={styles.dateRange} href={rangeHref} prefetch={false}>
                    {mobileCountry && <div className={styles.mobileDateHeader}>
                      <span className={styles.dateAirline} title={airline}>{logo ? <Image unoptimized src={logo} width={32} height={32} alt={airline ? `لوگوی ${airline}` : "ایرلاین"} /> : <PlaneIcon width={24} height={24} aria-hidden="true" />}</span>
                      {nights !== null && <span className={styles.dateNights}><CalendarIcon width={16} height={16} aria-hidden="true" />{nights.toLocaleString("fa-IR")} شب</span>}
                    </div>}
                    <div className={styles.datePoint}>
                      <span>رفت</span>
                      <TourRangeDate value={range.departureDate} mobileCountry={mobileCountry} />
                    </div>
                    <span className={styles.dateArrow} aria-hidden="true">←</span>
                    <div className={styles.datePoint}>
                      <span>برگشت</span>
                      {range.returnDate ? <TourRangeDate value={range.returnDate} mobileCountry={mobileCountry} /> : <strong>—</strong>}
                    </div>
                    <div className={styles.dateCardFooter}>
                      {nights !== null && <span className={styles.dateNights}><CalendarIcon aria-hidden="true" className="size-3.5" />{nights.toLocaleString("fa-IR")} شب</span>}
                      <span className={styles.dateRangePrice}>{range.price ? <><small>شروع قیمت<span className={styles.dateMobileLabel}> از</span></small> <strong>{range.price}</strong></> : <strong>استعلام قیمت</strong>}</span>
                    </div>
                    {mobileCountry && <span className={styles.mobileDateAction}>مشاهده تور و هتل‌ها<ArrowLeftIcon width={16} height={16} aria-hidden="true" /></span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </> : !loading && (!slug || failed || ranges !== null) && <Link className={styles.dateLink} href={href}>مشاهده جزئیات تور ←</Link>}
      </div>
    </details>
  );
}

const dayMonth = new Intl.DateTimeFormat("fa-IR", { day: "numeric", month: "long", timeZone: "UTC" });
const year = new Intl.DateTimeFormat("fa-IR", { year: "numeric", timeZone: "UTC" });
function TourRangeDate({ value, mobileCountry }: { value: string; mobileCountry: boolean }) {
  const date = new Date(`${value.slice(0, 10)}T12:00:00Z`);
  return <time dateTime={value}><span className={styles.dateFullText}>{formatPersianDate(value)}</span>{mobileCountry && Number.isFinite(date.getTime()) && <span className={styles.dateMobileParts}><strong>{dayMonth.format(date)}</strong><small>{year.format(date)}</small></span>}</time>;
}

function getNightCount(range: Range) {
  if (typeof range.nights === "number" && Number.isInteger(range.nights) && range.nights >= 0) return range.nights;
  if (!range.returnDate) return null;
  const nights = (Date.parse(range.returnDate) - Date.parse(range.departureDate)) / 86400000;
  return Number.isInteger(nights) && nights >= 0 ? nights : null;
}
