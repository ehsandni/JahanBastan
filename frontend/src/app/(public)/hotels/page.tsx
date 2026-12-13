import type { Metadata } from "next";
import { getImageProps } from "next/image";

import {
  HotelCatalog,
  type CatalogHotel,
} from "@/components/content/hotel-catalog";
import { PageIntro } from "@/components/layout/page-intro";
import catalogStyles from "@/components/content/catalog-layout.module.css";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { apiGet, PUBLIC_API_BASE_URL } from "@/lib/api/client";
import { hotelSearchGuests } from "@/lib/hotel-search-state";
import { normalizeCountryName } from "@/lib/country-name";

export const metadata: Metadata = {
  title: "هتل‌ها",
  description:
    "هتل‌های منتشرشده جهان باستان را بر اساس کشور، ستاره و امتیاز مهمان مقایسه کنید.",
  alternates: { canonical: "/hotels/" },
};

type Country = { id: number; name: string; slug: string; imageId: number | null };
type DestinationOption = { id: number; title: string; slug: string; country: string };

// Match the responsive source chosen by each layout, even on high-DPI screens.
// The browser fetches only the first visible card for the current viewport.
function FirstHotelImage({ hotels, firstPage }: { hotels: CatalogHotel[]; firstPage: boolean }) {
  const desktop = hotels.find(hotel => hotel.guestRating === "excellent") ?? hotels[0];
  const mobileId = firstPage && hotels[0]?.imageId;
  const desktopId = desktop?.imageId ?? desktop?.galleryImageIds?.[0];
  function hint(id: number, media: string, sizes: string) {
    const { props } = getImageProps({ src: `${PUBLIC_API_BASE_URL}/media/${id}`, alt: "", fill: true, sizes });
    return <link rel="preload" as="image" media={media} imageSrcSet={props.srcSet} imageSizes={props.sizes} fetchPriority="high" />;
  }
  return <>
    {mobileId ? hint(mobileId, "(max-width: 639px)", "(max-width: 639px) 76vw, 280px") : null}
    {desktopId ? hint(desktopId, "(min-width: 640px)", "(max-width: 640px) 30vw, 260px") : null}
  </>;
}

// Send only fields read by the two layouts. The API also returns pricing,
// editorial copy and nested destination data unused by this listing.
function listingHotel(hotel: CatalogHotel & {
  serviceCategory?: string | null;
  serviceType?: string | null;
  amenitiesDescription?: string | null;
  diningDescription?: string | null;
}) {
  const { id, slug, name, starRating, guestRating, summary, region, address, imageId, galleryImageIds,
    serviceCategory, serviceType, amenitiesDescription, diningDescription, destination } = hotel;
  return { id, slug, name, starRating, guestRating, summary, region, address, imageId, galleryImageIds,
    serviceCategory, serviceType, amenitiesDescription, diningDescription,
    destination: { slug: destination.slug, title: destination.title, country: destination.country } };
}

export default async function HotelsPage({
  searchParams,
}: {
  searchParams: Promise<{ country?: string; passengerCount?: string; destinationSlug?: string; page?: string; hotelQuery?: string; departureFrom?: string; departureTo?: string; adultCount?: string; childCount?: string; infantCount?: string; olderChildCount?: string }>;
}) {
  const rawSearch = await searchParams;
  const initialGuests = hotelSearchGuests(rawSearch);
  const { country = "", passengerCount = "", destinationSlug = "", page = "1", hotelQuery = "", departureFrom = "", departureTo = "" } = rawSearch;
  const pageSize = 24;
  const currentPage = Math.max(1, Number.parseInt(page, 10) || 1);
  const query = new URLSearchParams({ pageSize: String(pageSize), offset: String((currentPage - 1) * pageSize) });
  const hotelSearch = typeof hotelQuery === "string" ? hotelQuery.trim().slice(0, 180) : "";
  if (hotelSearch) query.set("q", hotelSearch);
  if (country) query.set("country", country);
  if (passengerCount) query.set("passengerCount", passengerCount);
  if (destinationSlug) query.set("destinationSlug", destinationSlug);
  const destinationQuery = new URLSearchParams({ pageSize: "100" });


  const [hotelPayload, countryPayload, destinationPayload] = await Promise.all([
    apiGet<{ items: CatalogHotel[]; total: number; limit: number; offset: number }>(`/hotels?${query}`, {
      cache: "no-store",
    }).catch(() => ({ items: [], total: 0, limit: pageSize, offset: 0 })),
    apiGet<{ items: Country[] }>("/countries", { cache: "no-store" }).catch(
      () => ({ items: [] }),
    ),
    apiGet<{ items: DestinationOption[] }>(`/destinations?${destinationQuery}`, { cache: "no-store" }).catch(() => ({ items: [], total: 0, limit: pageSize, offset: 0 })),
  ]);

  return (
    <>
      {destinationPayload.items.length > 0 && <FirstHotelImage hotels={hotelPayload.items} firstPage={currentPage === 1} />}
      <PageIntro compact className={catalogStyles.hotelListIntro}
        eyebrow="اقامت در مقصد"
        title="هتل‌ها بر اساس کشور"
      />
      <section className="py-4 sm:py-6">
        <Container className={catalogStyles.catalogContainer}>
          {destinationPayload.items.length ? (
            <HotelCatalog
              countries={countryPayload.items.map(({ name }) => ({ name }))}
              country={country}
              countryFlagImageIds={Object.fromEntries(countryPayload.items.map((item) => [normalizeCountryName(item.name), item.imageId]))}
              destinations={destinationPayload.items.map(({ id, title, slug, country }) => ({ id, title, slug, country }))}
              hotelSearch={hotelSearch}
              departureFrom={departureFrom}
              departureTo={departureTo}
              initialGuests={initialGuests}
              hotels={hotelPayload.items.map(listingHotel)}
              initialTotal={currentPage === 1 && hotelPayload.items.length ? hotelPayload.total : undefined}
              passengerCount={passengerCount}
              selectedDestinationSlug={destinationSlug}
            />
          ) : (
            <EmptyState
              description="پس از انتشار هتل از پنل مدیریت، اطلاعات آن به‌صورت خودکار اینجا نمایش داده می‌شود."
              title="هتلی در این کشور منتشر نشده است"
            />
          )}
          <div className={catalogStyles.hotelDesktopPagination}><Pagination
            basePath="/hotels/"
            currentPage={currentPage}
            searchParams={{ country, passengerCount, destinationSlug, hotelQuery: hotelSearch }}
            totalPages={Math.ceil(hotelPayload.total / pageSize)}
          /></div>
        </Container>
      </section>
    </>
  );
}
