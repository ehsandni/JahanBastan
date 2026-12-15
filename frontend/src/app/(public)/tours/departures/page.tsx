import Link from "next/link";
import styles from "@/components/content/catalog-layout.module.css";
import { TourResultRow } from "@/components/content/tour-result-row";
import { Container } from "@/components/ui/container";
import { PUBLIC_API_BASE_URL } from "@/lib/api/client";
import { datedTourCards } from "@/lib/dated-tour-catalog";
import { formatPersianDate } from "@/lib/persian-date";
import { getDepartures, getTourDestinations } from "./catalog";

export const dynamic = "force-dynamic";
export const metadata = { title: "تورهای تاریخ‌دار | جهان باستان" };

export default async function DatedToursPage() {
  const [departures, cities] = await Promise.all([
    getDepartures(),
    getTourDestinations().catch(() => []),
  ]);
  const tours = datedTourCards(departures, cities);
  return <section className={styles.countryPage}><Container className={styles.catalogContainer}>
    <header className={styles.heading}>
      <h1>تورهای تاریخ‌دار</h1>
      <Link href="/tours/">همه تورها ←</Link>
    </header>
    <section className={styles.countryResults} aria-label="فهرست تورها">
      {tours.map(tour => <TourResultRow key={tour.slug} countryLayout
        title={tour.title} summary={tour.summary} slug={tour.slug}
        imageUrl={tour.imageUrl ?? (tour.imageId ? `${PUBLIC_API_BASE_URL}/media/${tour.imageId}` : null)}
        destination={tour.destination?.title ?? "با استعلام"}
        date={tour.departureDate ? formatPersianDate(tour.departureDate) : tour.periodLabel ?? "با استعلام"} duration={tour.durationDays}
        airline={tour.airlineName ?? "با استعلام"} price={tour.displayPrice ?? "استعلام قیمت"}
        dateRanges={{ native: false, datedRanges: tour.datedRanges, departure: tour.departureDate,
          returning: tour.returnDate, price: tour.displayPrice }} />)}
      {!tours.length && <p role="status">در حال حاضر توری برای نمایش موجود نیست.</p>}
    </section>
  </Container></section>;
}
