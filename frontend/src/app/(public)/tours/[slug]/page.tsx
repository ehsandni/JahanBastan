import { TourDetailView } from "@/components/content/tour-detail-view";
import { TourFlightList } from "@/components/content/tour-flight-list";
import { getPublicSettings } from "@/lib/api/public-settings";
import { cache } from "react";
import { hasAvailableHotelRoom, isListedHotelOffer, isTourDepartureBookable } from "@/lib/tour-departure-availability";
import { TourDepartureSelect, DatedCombinedPackages } from "@/components/content/dated-combined-packages";
import type { PublicCombinedPackage } from "@/types/combined-pricing";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";

import { TourHotelFilter, type TourBookingDeparture } from "@/components/content/tour-hotel-filter";
import { TourDepartureCalendar } from "@/components/content/tour-departure-calendar";
import { ApiError, apiGet, PUBLIC_API_BASE_URL } from "@/lib/api/client";
import { currencyLabel } from "@/lib/currency";
import { findCountryImageId } from "@/lib/country-name";
import { formatPersianDate, isoToJalaliInput } from "@/lib/persian-date";
import { absoluteSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ departureId?: string | string[] }> };
type Tour = {
  id: number;
  slug: string;
  title: string;
  summary: string | null;
  description: string | null;
  origin: string | null;
  durationDays: number | null;
  departureDate: string | null;
  priceAmount: string | null;
  currency: string | null;
  transportation: string | null;
  originAirport: string | null;
  originAirportCode: string | null;
  destinationAirport: string | null;
  destinationAirportCode: string | null;
  airlineName: string | null;
  airlineLogoImageId: number | null;
  flightNumber: string | null;
  departureTime: string | null;
  returnDate: string | null;
  returnOriginAirport: string | null;
  returnOriginAirportCode: string | null;
  returnDestinationAirport: string | null;
  returnDestinationAirportCode: string | null;
  returnAirlineName: string | null;
  returnAirlineLogoImageId: number | null;
  returnFlightNumber: string | null;
  returnDepartureTime: string | null;
  returnArrivalTime: string | null;
  destinationLanguage: string | null;
  destinationCurrency: string | null;
  bestTravelTime: string | null;
  ratingScore: string | null;
  ratingCount: number;
  tourType: string | null;
  imageId: number | null;
  galleryImageIds: number[];
  hotelName: string | null;
  itinerary: string | null;
  includedServices: string | null;
  excludedServices: string | null;
  requiredDocuments: string | null;
  tourNotes: string | null;
  refundPolicy: string | null;
  installmentTerms: string | null;
  imageAltText: string | null;
  flightIncluded: boolean;
  airportTransferIncluded: boolean;
  flightPriceAmount: string | null;
  flightPriceCurrency: string | null;
  stayNights: number | null;
  maxPassengers: number | null;
  travelLegs: { title: string | null; description: string | null; stageType: string | null; durationMinutes: number | null; travelClass: string | null; baggageAllowanceKg: number | null; transportation: string | null; departureDate: string | null; departureTime: string | null; arrivalTime: string | null; origin: string | null; originTerminal: string | null; destination: string | null; destinationTerminal: string | null }[];
  itineraryDays: { dayNumber: number; title: string; description: string }[];
  departures: {
    id: number;
    label: string;
    externalCode: string | null;
    priceSetCode: string | null;
    departureDate: string | null;
    returnDate: string | null;
    capacityTotal: number | null;
    capacityRemaining: number | null;
    bookingStatus: string;
    outboundAirlineName: string | null;
    outboundAirlineLogoImageId: number | null;
    outboundOriginAirport: string | null;
    outboundOriginAirportCode: string | null;
    outboundDestinationAirport: string | null;
    outboundDestinationAirportCode: string | null;
    outboundFlightNumber: string | null;
    outboundDepartureTime: string | null;
    outboundArrivalTime: string | null;
    outboundBaggageAllowanceKg: number | null;
    outboundAircraftName: string | null;
    outboundTravelClass: string | null;
    returnAirlineName: string | null;
    returnAirlineLogoImageId: number | null;
    returnOriginAirport: string | null;
    returnOriginAirportCode: string | null;
    returnDestinationAirport: string | null;
    returnDestinationAirportCode: string | null;
    returnFlightNumber: string | null;
    returnDepartureTime: string | null;
    returnArrivalTime: string | null;
    returnBaggageAllowanceKg: number | null;
    returnAircraftName: string | null;
    returnTravelClass: string | null;
    priceAmount: string | null;
    nights: number | null;
    currency: string;
    hotelPrices: {
      id: number;
      hotel: { id: number; name: string; slug: string; starRating: number; defaultRoomType: string | null; guestRating: string | null; summary: string; region: string | null; address: string | null; amenitiesDescription: string | null; imageId: number | null; galleryImageIds: number[] };
      roomType: string;
      serviceType: string;
      doublePrice: string;
      singlePrice: string;
      childWithBedPrice: string;
      packageCurrency: string;
      doubleCurrency?: string | null;
      singleCurrency?: string | null;
      childWithBedCurrency?: string | null;
      childWithoutBedPrice: string;
      childWithoutBedCurrency: string;
      infantPrice: string;
      infantCurrency: string;
      flightPricePerPerson: string;
      flightCurrency: string;
  childWithBedFlightPrice?: string | null;
  childWithBedFlightCurrency?: string;
      isAvailable: boolean;
      isBasePackage: boolean;
      capacityTotal: number | null;
      capacityRemaining: number | null;
    }[];
  }[];
  hotelPackages: { id: number; city: string | null; nights: number; boardType: string | null; doublePrice: string | null; singlePrice: string | null; childWithBedPrice: string | null; childWithoutBedPrice: string | null; currency: string; maxAdults: number | null; maxChildren: number | null; hotel: { name: string; slug: string; starRating: number; defaultRoomType: string | null; summary: string; address: string | null; amenitiesDescription: string | null; guestRating: "excellent" | "good" | "average" | null; imageId: number | null; galleryImageIds: number[] } }[];
  combinedPackages: PublicCombinedPackage[];
  hotel: { name: string; slug: string; starRating: number; summary: string; address: string | null; imageId: number | null; galleryImageIds: number[] } | null;
  destination: { title: string; slug: string; country?: string | null; bestTravelTime: string | null } | null;
  metaTitle: string | null;
  metaDescription: string | null;
  isInstallmentAvailable: boolean;
  isDirectFlight: boolean;
  isLastMinute: boolean;
  badgeLabel: string | null;
};

type TourDeparture = Tour["departures"][number];

function persianYear(item: Tour): string | null {
  const labelYear = item.departures
    .map((departure) => departure.label.match(/(?:13|14)\d{2}/)?.[0])
    .find(Boolean);
  const departureYear = item.departures
    .map((departure) => {
      if (!departure.departureDate) return null;
      return isoToJalaliInput(departure.departureDate).match(/(?:13|14)\d{2}/)?.[0];
    })
    .find(Boolean);
  const year = labelYear ?? departureYear;
  return year ? Number(year).toLocaleString("fa-IR", { useGrouping: false }) : null;
}

function normalizeTourName(title: string): string {
  return title
    .replaceAll("انتالیا", "آنتالیا")
    .replace(/کوش\s*‌?\s*آداسی/gu, "کوش‌آداسی")
    .replace(/\s*\+\s*/gu, " و ")
    .replace(/\s*\([^)]*\)\s*/gu, " ")
    .replace(/(?:\s+(?:بهار|تابستان|پاییز|زمستان))?\s+(?:(?:13|14)\d{2}|(?:۱۳|۱۴)[۰-۹]{2})\s*$/u, "")
    .replace(/\s+/gu, " ")
    .trim();
}

function tourSeoCopy(item: Tour): { title: string; description: string } {
  const year = persianYear(item);
  const origin = item.origin?.trim();
  const tourName = normalizeTourName(item.title);
  const dateSuffix = year ? ` ${year}` : "";
  const originSuffix = origin ? ` از ${origin}` : "";
  const hasPublishedDeparture = item.departures.some((departure) =>
    Boolean(departure.departureDate),
  );
  const actionLabel = hasPublishedDeparture ? "قیمت و رزرو" : "راهنمای سفر و رزرو";
  const details = hasPublishedDeparture
    ? "تاریخ حرکت، مقایسه هتل‌ها، جزئیات پرواز و خدمات سفر"
    : "مسیر سفر، هتل‌ها، خدمات و شرایط رزرو";
  const installment = item.isInstallmentAvailable ? "، امکان خرید اقساطی" : "";

  return {
    title: `${tourName}${dateSuffix}${originSuffix} | ${actionLabel} | جهان باستان`,
    description: `${actionLabel} ${tourName}${dateSuffix}${originSuffix}؛ ${details}${installment} و پشتیبانی جهان باستان.`,
  };
}

function structuredPriceCurrency(currency: string | null): string | null {
  const normalized = currency?.trim().toUpperCase();
  return normalized && normalized !== "IRT" && /^[A-Z]{3}$/.test(normalized)
    ? normalized
    : null;
}

function hasDepartureFlightDetails(departure: TourDeparture) {
  return [
    departure.outboundFlightNumber,
    departure.outboundAirlineName,
    departure.outboundAirlineLogoImageId,
    departure.outboundOriginAirport,
    departure.outboundOriginAirportCode,
    departure.outboundDestinationAirport,
    departure.outboundDestinationAirportCode,
    departure.outboundDepartureTime,
    departure.outboundArrivalTime,
    departure.returnFlightNumber,
    departure.returnAirlineName,
    departure.returnAirlineLogoImageId,
    departure.returnOriginAirport,
    departure.returnOriginAirportCode,
    departure.returnDestinationAirport,
    departure.returnDestinationAirportCode,
    departure.returnDepartureTime,
    departure.returnArrivalTime,
  ].some(Boolean);
}

// Page and metadata share the same fresh read for this server render only.
const readTour = cache((slug: string) => apiGet<Tour>(`/tours/${slug}`, { cache: "no-store" }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const item = await readTour(slug).catch(() => null);
  if (!item) {
    return {
      title: { absolute: "جزئیات تور | جهان باستان" },
      robots: { index: false, follow: false },
    };
  }

  const seo = tourSeoCopy(item);
  const canonical = absoluteSiteUrl(`/tours/${slug}/`);
  const images = item.imageId
    ? [absoluteSiteUrl(`${PUBLIC_API_BASE_URL}/media/${item.imageId}`)]
    : undefined;

  return {
    title: { absolute: seo.title },
    description: seo.description,
    alternates: { canonical },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true },
    },
    openGraph: {
      title: seo.title,
      description: seo.description,
      url: canonical,
      type: "website",
      images,
    },
    twitter: {
      card: "summary_large_image",
      title: seo.title,
      description: seo.description,
      images,
    },
  };
}

export default async function TourPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const related = Promise.all([
    getPublicSettings().catch((): { socialLinks: Record<string, string> } => ({ socialLinks: {} })),
    apiGet<{ items: { id: number; question: string; answer: string }[] }>("/faqs?pageSize=8", { cache: "no-store" }).catch(() => ({ items: [] })),
    apiGet<{ items: { name: string; imageId: number | null }[] }>("/countries", { cache: "no-store" }).catch(() => ({ items: [] })),
  ]);
  const item = await readTour(slug).catch((error: unknown) => {
    if (process.env.NODE_ENV === "development" && (!(error instanceof ApiError) || error.status !== 404)) throw error;
    return null;
  });
  if (!item && ["ayt", "ayt-copy", "ika-ayt-ika", "ika-ayt-ika-copy", "ayt-copy-2", "ayt-copy-3", "ika-ayt-ika-copy-copy", "ayt-copy-2-copy"].includes(slug)) {
    const parent = await apiGet<Tour>("/tours/copy-ayt-copy-2", { cache: "no-store" }).catch(() => null);
    if (parent && ["تور آنتالیا", "آنتالیا"].includes(parent.title)) permanentRedirect("/tours/copy-ayt-copy-2/#tour-dates");
  }
  if (!item && slug === "growtech-antalya-exhibition-tour-copy") {
    const parent = await apiGet<Tour>("/tours/growtech-antalya-exhibition-tour", { cache: "no-store" }).catch(() => null);
    if (parent?.title === "تور نمایشگاه گروتک آنتالیا") permanentRedirect("/tours/growtech-antalya-exhibition-tour/#tour-dates");
  }
  if (!item) notFound();

  const { departureId } = await searchParams;
  // Keep an unavailable or invalid explicit selection distinct from a visit without a date.
  const initialDepartureId = departureId === undefined ? undefined
    : typeof departureId === "string" && /^[1-9]\d*$/.test(departureId) ? Number(departureId) : 0;
  const seo = tourSeoCopy(item);
  const images = [item.imageId, ...item.galleryImageIds].filter(
    (id): id is number => Boolean(id),
  );
  const included = lines(item.includedServices);
  const excluded = lines(item.excludedServices);
  const datedDepartures = [...item.departures]
    .filter((departure) => Boolean(departure.departureDate))
    .sort((first, second) =>
      (first.departureDate ?? "").localeCompare(second.departureDate ?? ""),
    );
  const primaryDeparture = datedDepartures[0] ?? null;
  const flightDepartures = item.departures.filter(hasDepartureFlightDetails);
  const hasDates = datedDepartures.length > 0;
  const hasStandaloneHotels = item.departures.some((departure) =>
    departure.hotelPrices.some(isListedHotelOffer),
  );
  const hasCombinedHotels = Boolean(item.combinedPackages?.length);
  const standaloneDates = item.departures.filter(departure =>
    departure.departureDate && isTourDepartureBookable(departure) && departure.hotelPrices.some(hasAvailableHotelRoom));
  const tabDepartures = hasCombinedHotels || !hasStandaloneHotels ? item.departures : standaloneDates;
  const tabDepartureId = initialDepartureId ?? (hasStandaloneHotels && !hasCombinedHotels ? standaloneDates[0]?.id : undefined);
  const packageDates = [...tabDepartures].filter(departure => departure.departureDate)
    .sort((a, b) => (a.departureDate ?? "").localeCompare(b.departureDate ?? ""));
  const packageDepartureId = tabDepartureId || packageDates.find(departure =>
    item.combinedPackages?.some(item => item.departurePrices?.some(price => price.departureId === departure.id)))?.id
    || packageDates[0]?.id;
  const selectedMobileDeparture = item.departures.find(departure => departure.id === packageDepartureId) ?? primaryDeparture;
  const mobileTravelDates = selectedMobileDeparture?.departureDate ? formatPersianDate(selectedMobileDeparture.departureDate) + (selectedMobileDeparture.returnDate ? ` تا ${formatPersianDate(selectedMobileDeparture.returnDate)}` : "") : "اعلام می‌شود";
  const hasHotels = hasStandaloneHotels || hasCombinedHotels;
  const departureSelect = tabDepartures.some(item => item.departureDate) ? <TourDepartureSelect key={tabDepartureId} departures={tabDepartures} packages={item.combinedPackages ?? []} initialDepartureId={tabDepartureId} /> : undefined;
  const departureFilter = departureSelect && (
    <div className="mt-2 grid gap-1.5 text-xs font-bold text-brand">
      <span>تاریخ برگزاری</span>
      {departureSelect}
    </div>
  );
  const [settings, faqPayload, countryPayload] = await related;
  const tourCountry = item.destination?.country ?? null;
  const countryFlagImageId = findCountryImageId(countryPayload.items, tourCountry);
  const pageUrl = absoluteSiteUrl(`/tours/${item.slug}/`);
  const breadcrumbItems = [
    { "@type": "ListItem", position: 1, name: "خانه", item: absoluteSiteUrl("/") },
    { "@type": "ListItem", position: 2, name: "تورها", item: absoluteSiteUrl("/tours/") },
    ...(item.destination
      ? [{
          "@type": "ListItem",
          position: 3,
          name: item.destination.title,
          item: absoluteSiteUrl(`/destinations/${item.destination.slug}/`),
        }]
      : []),
    {
      "@type": "ListItem",
      position: item.destination ? 4 : 3,
      name: item.title,
      item: pageUrl,
    },
  ];
  const offers = item.departures.flatMap((departure) => {
    const currency = structuredPriceCurrency(departure.currency);
    if (
      !currency ||
      !departure.priceAmount ||
      Number(departure.priceAmount) <= 0 ||
      !isTourDepartureBookable(departure)
    ) {
      return [];
    }
    return [{
      "@type": "Offer",
      name: departure.label,
      price: departure.priceAmount,
      priceCurrency: currency,
      availability: "https://schema.org/InStock",
      url: `${pageUrl}#tour-booking`,
    }];
  });
  const tourJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: breadcrumbItems,
      },
      {
        "@type": "TouristTrip",
        "@id": `${pageUrl}#tour`,
        name: item.title,
        description: seo.description,
        url: pageUrl,
        mainEntityOfPage: pageUrl,
        inLanguage: "fa-IR",
        ...(item.imageId
          ? { image: absoluteSiteUrl(`${PUBLIC_API_BASE_URL}/media/${item.imageId}`) }
          : {}),
        ...(item.origin ? { tripOrigin: { "@type": "Place", name: item.origin } } : {}),
        ...(item.destination
          ? {
              itinerary: {
                "@type": "Place",
                name: item.destination.title,
                url: absoluteSiteUrl(`/destinations/${item.destination.slug}/`),
              },
            }
          : {}),
        ...(item.tourType ? { touristType: item.tourType } : {}),
        provider: {
          "@type": "TravelAgency",
          name: "جهان باستان",
          url: absoluteSiteUrl("/"),
        },
        ...(offers.length ? { offers } : {}),
      },
    ],
  };

  // The overview intentionally contains only tour and destination information.
  // Flight details appear beneath their selected departure date.
  const facts = [
    {
      icon: "▦",
      label: "تاریخ حرکت",
      value: primaryDeparture?.departureDate
        ? formatPersianDate(primaryDeparture.departureDate)
        : "",
      detail: null,
    },
    {
      icon: "¤",
      label: "واحد پول",
      value: currencyLabel(item.destinationCurrency ?? item.currency) || "",
      detail: null,
    },
    {
      icon: "◎",
      label: "زبان",
      value: item.destinationLanguage ?? "",
      detail: null,
    },
    {
      icon: "▦",
      label: "بهترین زمان سفر",
      value: item.bestTravelTime ?? "",
      detail: null,
    },
  ];

  return (
    <>
      <script
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(tourJsonLd).replace(/</g, "\\u003c"),
        }}
        type="application/ld+json"
      />
      <TourDetailView
        item={item}
        images={images.map(id => `${PUBLIC_API_BASE_URL}/media/${id}`)}
        facts={facts}
        tourCountry={tourCountry}
        countryFlagImageId={countryFlagImageId}
        included={included}
        excluded={excluded}
        mobileTravelDates={mobileTravelDates}
        departureFilter={departureFilter}
        packageDepartureId={packageDepartureId}
        downloadHref={`${PUBLIC_API_BASE_URL}/tours/${encodeURIComponent(item.slug)}/package.pdf`}
        faqs={faqPayload.items}
        flights={hasDates || flightDepartures.length ? (
            <TourDepartureCalendar key={initialDepartureId} initialDepartureId={initialDepartureId} departures={item.departures.map((departure) => ({
              id: departure.id,
              label: departure.label,
              departureDate: departure.departureDate,
              bookingStatus: departure.bookingStatus,
              capacityRemaining: departure.capacityRemaining,
              flightDetails: hasDepartureFlightDetails(departure) ? <TourFlightTickets departures={[departure]} item={item} /> : null,
            }))} />
        ) : null}
        hotels={hasHotels ? (
hasStandaloneHotels ? (
              <TourHotelFilter key={initialDepartureId} initialDepartureId={initialDepartureId} country={item.destination?.country} departures={item.departures as TourBookingDeparture[]} destination={item.destination?.title} exchangeRates={{ usdToIrt: settings.socialLinks.exchangeRateUsdIrt, eurToIrt: settings.socialLinks.exchangeRateEurIrt }} faqs={faqPayload.items} packages={[]} tourId={item.id} tourSlug={item.slug}>
                <DatedCombinedPackages country={tourCountry} key={initialDepartureId} initialDepartureId={initialDepartureId} departures={item.departures} exchangeRates={{ usdToIrt: settings.socialLinks.exchangeRateUsdIrt, eurToIrt: settings.socialLinks.exchangeRateEurIrt }} packages={item.combinedPackages ?? []} standaloneHotels={hasStandaloneHotels} tourId={item.id} />
              </TourHotelFilter>
            ) : (
              <div data-tour-hotel-layout className="grid gap-4">
                <div data-tour-hotel-main className="min-w-0">
                  <DatedCombinedPackages country={tourCountry} key={initialDepartureId} initialDepartureId={initialDepartureId} departures={item.departures} exchangeRates={{ usdToIrt: settings.socialLinks.exchangeRateUsdIrt, eurToIrt: settings.socialLinks.exchangeRateEurIrt }} packages={item.combinedPackages ?? []} standaloneHotels={hasStandaloneHotels} tourId={item.id} />
                </div>
              </div>
            )
        ) : null}
      />
    </>
  );
}

function TourFlightTickets({
  departures,
  item,
}: {
  departures: TourDeparture[];
  item: Tour;
}) {
  const normalizeAirline = (name: string | null | undefined) =>
    name?.toLowerCase().replace(/[\s\u200c\u200d]+/g, "").replace(/ي/g, "ی").replace(/ك/g, "ک");
  const tourAirline = normalizeAirline(item.airlineName);
  const fallbackLogo = (airline: string | null | undefined) =>
    tourAirline && normalizeAirline(airline) === tourAirline ? item.airlineLogoImageId : null;

  const flights = departures.flatMap((departure) => {
    const hasOutbound = [
      departure.outboundFlightNumber,
      departure.outboundAirlineName,
      departure.outboundAirlineLogoImageId,
      departure.outboundOriginAirport,
      departure.outboundOriginAirportCode,
      departure.outboundDestinationAirport,
      departure.outboundDestinationAirportCode,
      departure.outboundDepartureTime,
      departure.outboundArrivalTime,
    ].some(Boolean);
    const hasReturn = [
      departure.returnFlightNumber,
      departure.returnAirlineName,
      departure.returnAirlineLogoImageId,
      departure.returnOriginAirport,
      departure.returnOriginAirportCode,
      departure.returnDestinationAirport,
      departure.returnDestinationAirportCode,
      departure.returnDepartureTime,
      departure.returnArrivalTime,
    ].some(Boolean);

    return [
      ...(hasOutbound
        ? [{
            key: `${departure.id}-outbound`,
            title: "پرواز رفت",
            departureLabel: departure.label,
            date: departure.departureDate,
            originCity: item.origin,
            destinationCity: item.destination?.title,
            originAirport: departure.outboundOriginAirport,
            originAirportCode: departure.outboundOriginAirportCode,
            destinationAirport: departure.outboundDestinationAirport,
            destinationAirportCode: departure.outboundDestinationAirportCode,
            airline: departure.outboundAirlineName,
            airlineLogoImageId: departure.outboundAirlineLogoImageId ?? fallbackLogo(departure.outboundAirlineName),
            number: departure.outboundFlightNumber,
            departureTime: departure.outboundDepartureTime,
            arrivalTime: departure.outboundArrivalTime,
            baggageAllowanceKg: departure.outboundBaggageAllowanceKg,
            aircraftName: departure.outboundAircraftName,
            travelClass: departure.outboundTravelClass,
          }]
        : []),
      ...(hasReturn
        ? [{
            key: `${departure.id}-return`,
            title: "پرواز برگشت",
            departureLabel: departure.label,
            date: departure.returnDate,
            originCity: item.destination?.title,
            destinationCity: item.origin,
            originAirport: departure.returnOriginAirport,
            originAirportCode: departure.returnOriginAirportCode,
            destinationAirport: departure.returnDestinationAirport,
            destinationAirportCode: departure.returnDestinationAirportCode,
            airline: departure.returnAirlineName,
            airlineLogoImageId: departure.returnAirlineLogoImageId ?? fallbackLogo(departure.returnAirlineName),
            number: departure.returnFlightNumber,
            departureTime: departure.returnDepartureTime,
            arrivalTime: departure.returnArrivalTime,
            baggageAllowanceKg: departure.returnBaggageAllowanceKg,
            aircraftName: departure.returnAircraftName,
            travelClass: departure.returnTravelClass,
          }]
        : []),
    ];
  });

  return <TourFlightList flights={flights} />;
}

function lines(value: string | null) {
  return value?.split(/\r?\n/).map((line) => line.trim()).filter(Boolean) ?? [];
}
