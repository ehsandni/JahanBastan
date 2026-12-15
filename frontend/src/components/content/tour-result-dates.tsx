"use client";

import Link from "next/link";
import Image from "next/image";
import { type ReactNode, useRef, useState } from "react";
import { PUBLIC_API_BASE_URL } from "@/lib/api/client";
import feedbackStyles from "./tour-date-feedback.module.css";
import type { publicTourDates } from "@/lib/public-tour-dates";
import { formatCurrency } from "@/lib/currency";
import { formatPersianDate } from "@/lib/persian-date";
import { ArrowLeftIcon, CalendarIcon, PlaneIcon } from "@/components/layout/site-icons";
import styles from "./catalog-layout.module.css";

import type { DatedRange } from "@/lib/dated-tour-catalog";

type Range = {
  id?: string;
  airline?: string | null;
  departureId?: number;
  departureDate: string | null;
  periodLabel?: string | null;
  returnDate: string | null;
  nights?: number | null;
  price: string | null;
  airlineLogoImageId?: number | null;
};

export function TourResultDates({
  href,
  slug,
  fallback,
  datedRanges,
  summaryContent,
  mobileCountry = false,
  airline = "",
  airlineLogoUrl,
  matchingDepartureIds,
}: {
  href: string;
  slug: string | null;
  fallback: Range | null;
  datedRanges?: DatedRange[];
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
      const response = await fetch(`/api/tour-dates/${encodeURIComponent(slug)}/`, {
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error("Could not load tour dates");
      const data: { ranges: ReturnType<typeof publicTourDates> } = await response.json();
      if (!Array.isArray(data.ranges)) throw new Error("Invalid date summaries");
      setRanges(data.ranges.map(range => ({ ...range, price: range.priceAmount ? formatCurrency(range.priceAmount, range.currency) : null })));
    } catch {
      setFailed(true);
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }

  const visible: Range[] = slug ? (ranges ?? []).filter(range => !matchingDepartureIds || (range.departureId != null && matchingDepartureIds.includes(range.departureId))) : datedRanges ?? (fallback ? [fallback] : []);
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
        {loading && <p className={feedbackStyles.loading} role="status"><span className={feedbackStyles.spinner} aria-hidden="true" />در حال جست‌وجوی تاریخ‌های قابل رزرو…</p>}
        {failed && <div className={feedbackStyles.feedback}>
          <div role="status"><strong>تاریخ‌های سفر دریافت نشد</strong><p>برای دریافت دوبارهٔ تاریخ‌ها و ظرفیت‌های قابل رزرو، دکمهٔ زیر را بزنید.</p></div>
          <button type="button" onClick={() => void loadDates()}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 7v5h-5M4 17v-5h5" /><path d="M6 7a7 7 0 0 1 11-2l3 3M4 16l3 3a7 7 0 0 0 11-2" /></svg>جست‌وجوی دوبارهٔ تاریخ‌ها</button>
        </div>}
        {ranges !== null && visible.length === 0 && <p role="status">تاریخ قابل رزروی مطابق این جست‌وجو پیدا نشد.</p>}
        {visible.length ? <>
          <p className={styles.dateHeading}><span className={styles.dateDesktopLabel}>بازه‌های سفر</span>{mobileCountry && <span className={styles.dateMobileLabel}>بازه‌های برگزاری</span>}</p>
          <ul className={styles.dateRanges}>
            {visible.map((range) => {
              const query = range.departureId ? `?departureId=${range.departureId}` : "";
              const rangeHref = range.id ? `/tours/departures/${encodeURIComponent(range.id)}/` : slug ? `${href}${query}` : href;
              const nights = getNightCount(range);
              const logo = range.airlineLogoImageId ? `${PUBLIC_API_BASE_URL}/media/${range.airlineLogoImageId}` : airlineLogoUrl;
              return (
                <li key={range.id ?? range.departureId ?? range.departureDate}>
                  <Link className={styles.dateRange} href={rangeHref} prefetch={false}>
                    {mobileCountry && <div className={styles.mobileDateHeader}>
                      <span className={styles.dateAirline} title={range.airline ?? airline}>{logo ? <Image unoptimized src={logo} width={32} height={32} alt={airline ? `لوگوی ${airline}` : "ایرلاین"} /> : <PlaneIcon width={24} height={24} aria-hidden="true" />}</span>
                      {nights !== null && <span className={styles.dateNights}><CalendarIcon width={16} height={16} aria-hidden="true" />{nights.toLocaleString("fa-IR")} شب</span>}
                    </div>}
                    {range.departureDate && range.returnDate ? <>
                      <div className={styles.datePoint}>
                        <span>رفت</span>
                        <TourRangeDate value={range.departureDate} mobileCountry={mobileCountry} />
                      </div>
                      <span className={styles.dateArrow} aria-hidden="true">←</span>
                      <div className={styles.datePoint}>
                        <span>برگشت</span>
                        <TourRangeDate value={range.returnDate} mobileCountry={mobileCountry} />
                      </div>
                    </> : <div className={styles.datePoint} style={{ gridColumn: "1 / -1" }}>
                      {range.departureDate
                        ? <><span>رفت</span><TourRangeDate value={range.departureDate} mobileCountry={mobileCountry} /></>
                        : range.periodLabel ? <><span>ماه‌های برگزاری</span><strong>{range.periodLabel}</strong></>
                          : <strong>استعلام تاریخ سفر</strong>}
                    </div>}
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
  if (!range.departureDate || !range.returnDate) return null;
  const nights = (Date.parse(range.returnDate) - Date.parse(range.departureDate)) / 86400000;
  return Number.isInteger(nights) && nights >= 0 ? nights : null;
}
