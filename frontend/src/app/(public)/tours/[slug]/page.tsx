import { getPublicSettings } from "@/lib/api/public-settings";
import { cache } from "react";
import mobileStyles from "@/components/content/tour-mobile-detail.module.css";
import { MobileFaq } from "@/components/content/mobile-faq";
import flightTicketStyles from "@/components/content/tour-flight-tickets.module.css";
import flightPreviewStyles from "@/components/search/mobile-flight-preview.module.css";
import { MobileFlightRoute } from "@/components/content/mobile-flight-route";
import { formatTravelDuration } from "@/lib/travel-duration";
import { toPersianDigits } from "@/lib/persian-number";
import { TourMobileNavigation } from "@/components/content/tour-mobile-navigation";
import { CalendarIcon, CreditCardIcon } from "@/components/layout/site-icons";
import { TourProfileFacts } from "@/components/content/tour-profile-facts";
import { hasAvailableHotelRoom, hasBookableTourPackage, isListedHotelOffer, isTourDepartureBookable } from "@/lib/tour-departure-availability";
import { TourDepartureSelect, DatedCombinedPackages } from "@/components/content/dated-combined-packages";
import type { PublicCombinedPackage } from "@/types/combined-pricing";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";

import { RichText } from "@/components/content/rich-text";
import { CountryFlag } from "@/components/content/country-flag";
import { StructuredTourContent } from "@/components/content/structured-tour-content";
import tourStyles from "@/components/content/structured-tour-content.module.css";
import { TourHotelFilter, type TourBookingDeparture } from "@/components/content/tour-hotel-filter";
import { TourActions } from "@/components/content/tour-actions";
import { TourDetailTabs, type TourSection } from "@/components/content/tour-detail-tabs";
import { TourDepartureCalendar } from "@/components/content/tour-departure-calendar";
import { Container } from "@/components/ui/container";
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
  const hasDocuments = Boolean(
    item.requiredDocuments ||
      item.tourNotes ||
      item.refundPolicy ||
      item.installmentTerms ||
      item.travelLegs.length ||
      item.itineraryDays.length ||
      included.length ||
      excluded.length,
  );
  const tourSections: TourSection[] = [
    "overview",
    ...(hasDates || flightDepartures.length ? (["dates"] as const) : []),
    ...(hasHotels ? (["hotels"] as const) : []),
    ...(hasDocuments ? (["documents"] as const) : []),
  ];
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
      <Container className={`relative z-10 pb-14 ${tourStyles.profileContent} ${mobileStyles.page}`} data-scroll-reveal-skip>
        {(images[1] ?? images[0]) ? <div className={mobileStyles.heroImage}><Image alt={item.imageAltText?.trim() || item.title} src={`${PUBLIC_API_BASE_URL}/media/${images[1] ?? images[0]}`} fill sizes="(max-width: 639px) 100vw, 1px" className="object-cover" priority /></div> : null}
        <header className={mobileStyles.heading}>
          <h1 className="text-xl font-black text-brand sm:text-2xl">{item.title}</h1>
          {tourCountry && <span className={mobileStyles.flag}><CountryFlag country={tourCountry} imageId={countryFlagImageId} /></span>}
          {item.isInstallmentAvailable && <Link className={mobileStyles.installment} href="/installments/"><CreditCardIcon width={15} height={15} aria-hidden="true" />امکان پرداخت اقساطی</Link>}
        </header>

        <div className={`${tourStyles.sideLayout} ${mobileStyles.layout}`}>
        <TourMobileNavigation hotels={hasHotels} flights={hasDates || Boolean(flightDepartures.length)} itinerary={Boolean(item.travelLegs.length || item.itineraryDays.length)} documents={hasDocuments} />
        <TourDetailTabs
          sections={tourSections}
          sidebar
          compact
          departure={departureFilter}
          key={packageDepartureId}
          initialDepartureId={packageDepartureId}
          downloadHref={`${PUBLIC_API_BASE_URL}/tours/${encodeURIComponent(item.slug)}/package.pdf`}
        />
        <div data-tour-overview-documents>
            <div className="tour-tab-panel space-y-4" data-tour-section="overview" id="tour-overview">
              <TourProfileFacts facts={facts} />
              <article className={`${tourStyles.overviewCard} ${tourStyles.compactOverview}`}>
                <header className={tourStyles.overviewHeader}>
                  <span aria-hidden="true" className={tourStyles.overviewIcon}>✦</span>
                  <div><p>شروع یک تجربه تازه</p><h2>معرفی تور</h2></div>
                </header>
                <RichText className={tourStyles.overviewCopy} content={item.description || item.summary || ""} />
                <div className="mt-4">
                  <TourActions key={packageDepartureId} initialDepartureId={packageDepartureId} showBookingAction={hasHotels} slug={item.slug} title={item.title} />
                </div>
              </article>
            </div>
        </div>
        {hasDates || flightDepartures.length ? (
          <div className="tour-tab-panel" data-tour-section="dates">
            <TourDepartureCalendar key={initialDepartureId} initialDepartureId={initialDepartureId} departures={item.departures.map((departure) => ({
              id: departure.id,
              label: departure.label,
              departureDate: departure.departureDate,
              bookingStatus: departure.bookingStatus,
              capacityRemaining: departure.capacityRemaining,
              flightDetails: hasDepartureFlightDetails(departure) ? <TourFlightTickets departures={[departure]} item={item} /> : null,
            }))} />
          </div>
        ) : null}

        {hasHotels ? (
          <div className="tour-tab-panel" data-tour-section="hotels">
            <div className={mobileStyles.hotelHeading} id="tour-mobile-hotels"><h2>انتخاب هتل و اتاق</h2><p><CalendarIcon width={16} height={16} aria-hidden="true" />تاریخ سفر: {mobileTravelDates}</p></div>
            {hasStandaloneHotels ? (
              <TourHotelFilter key={initialDepartureId} initialDepartureId={initialDepartureId} country={item.destination?.country} departures={item.departures as TourBookingDeparture[]} destination={item.destination?.title} exchangeRates={{ usdToIrt: settings.socialLinks.exchangeRateUsdIrt, eurToIrt: settings.socialLinks.exchangeRateEurIrt }} faqs={faqPayload.items} packages={[]} tourId={item.id} tourSlug={item.slug}>
                <DatedCombinedPackages country={tourCountry} key={initialDepartureId} initialDepartureId={initialDepartureId} departures={item.departures} exchangeRates={{ usdToIrt: settings.socialLinks.exchangeRateUsdIrt, eurToIrt: settings.socialLinks.exchangeRateEurIrt }} packages={item.combinedPackages ?? []} standaloneHotels={hasStandaloneHotels} tourId={item.id} />
              </TourHotelFilter>
            ) : (
              <div data-tour-hotel-layout className="grid gap-4">
                <div data-tour-hotel-main className="min-w-0">
                  <DatedCombinedPackages country={tourCountry} key={initialDepartureId} initialDepartureId={initialDepartureId} departures={item.departures} exchangeRates={{ usdToIrt: settings.socialLinks.exchangeRateUsdIrt, eurToIrt: settings.socialLinks.exchangeRateEurIrt }} packages={item.combinedPackages ?? []} standaloneHotels={hasStandaloneHotels} tourId={item.id} />
                </div>
              </div>
            )}
          </div>
        ) : null}
        {images.length > 1 ? (
          <section aria-label="گالری تصاویر تور" className="tour-tab-grid tour-tab-panel mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-tour-section="overview">
            {images.slice(1, 7).map((id, index) => (
              <div className={`relative aspect-square overflow-hidden rounded-3xl ${index === 0 ? "sm:col-span-2 sm:row-span-2" : ""}`} key={id}>
                <Image
                  alt={`${item.imageAltText?.trim() || item.title}، تصویر ${index + 2}`}
                  className="object-cover transition duration-500 hover:scale-105"
                  fill
                  sizes="(max-width:640px) 100vw, 33vw"
                  src={`${PUBLIC_API_BASE_URL}/media/${id}`}
                />
              </div>
            ))}
          </section>
        ) : null}

        <div className="tour-tab-layout" data-tour-overview-documents>
          <main className="space-y-6">
            {hasDocuments ? (
              <div className={`tour-tab-panel ${tourStyles.compactDetails}`} data-tour-section="documents" id="tour-documents">
                <StructuredTourContent item={item} showDepartures={false} showHotelPackages={false} />
              </div>
            ) : null}
            {(included.length || excluded.length) ? (
              <div id="tour-services" className={`tour-tab-grid tour-tab-panel grid sm:grid-cols-2 ${tourStyles.serviceGrid} ${tourStyles.compactDetails}`} data-tour-section="documents">
                <section className={tourStyles.serviceCard}>
                  <header className={tourStyles.serviceHeader}>
                    <span aria-hidden="true" className={tourStyles.serviceIcon}>✓</span>
                    <div><p>همراه این پکیج</p><h2>خدمات داخل برنامه</h2></div>
                  </header>
                  <ul className={tourStyles.serviceList}>{included.map((service) => <li key={service}><span aria-hidden="true">✓</span><span>{service}</span></li>)}</ul>
                </section>
                <section className={`${tourStyles.serviceCard} ${tourStyles.serviceExcluded}`}>
                  <header className={tourStyles.serviceHeader}>
                    <span aria-hidden="true" className={tourStyles.serviceIcon}>×</span>
                    <div><p>نیازمند هماهنگی جداگانه</p><h2>خدمات خارج از برنامه</h2></div>
                  </header>
                  <ul className={tourStyles.serviceList}>{excluded.map((service) => <li key={service}><span aria-hidden="true">—</span><span>{service}</span></li>)}</ul>
                </section>
              </div>
            ) : null}
          </main>
        </div>
        <MobileFaq items={faqPayload.items}/>
        </div>
      </Container>
    </>
  );
}

const airportLabel = (name: string | null, code: string | null) => {
  return [name, code ? `(${code})` : null].filter(Boolean).join(" ");
};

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

  return (
    <>
    <article className={`${flightPreviewStyles.card} ${flightTicketStyles.mobile}`} aria-label="اطلاعات پرواز رفت و برگشت" dir="rtl">
      {flights.map((flight) => <MobileFlightRoute
        key={flight.key}
        label={flight.title}
        date={flight.date ? toPersianDigits(isoToJalaliInput(flight.date).replace(/\/0/g, "/")) : undefined}
        carrier={flight.airline || "شرکت هواپیمایی"}
        logo={flight.airlineLogoImageId ? `${PUBLIC_API_BASE_URL}/media/${flight.airlineLogoImageId}` : undefined}
        flightNumber={flight.number}
        cabin={flight.travelClass}
        aircraft={flight.aircraftName}
        duration={formatTravelDuration(flight.departureTime, flight.arrivalTime) ?? undefined}
        baggage={flight.baggageAllowanceKg != null ? `${flight.baggageAllowanceKg.toLocaleString("fa-IR")} کیلوگرم` : undefined}
        origin={{ city: flight.originCity || "مبدأ", code: flight.originAirportCode, airport: flight.originAirport, time: flight.departureTime ? toPersianDigits(flight.departureTime.slice(0, 5)) : "—" }}
        destination={{ city: flight.destinationCity || "مقصد", code: flight.destinationAirportCode, airport: flight.destinationAirport, time: flight.arrivalTime ? toPersianDigits(flight.arrivalTime.slice(0, 5)) : "—" }}
      />)}
    </article>
    <div className={flightTicketStyles.desktop}>
    <section className="grid gap-2 md:grid-cols-2" aria-label="اطلاعات پرواز رفت و برگشت">
      <h2 className="text-sm font-black text-brand md:col-span-2">پروازهای رفت و برگشت</h2>
      {flights.map((flight) => {
        const time = [flight.departureTime?.slice(0, 5), flight.arrivalTime?.slice(0, 5)]
          .filter(Boolean)
          .join(" تا ");
        return (
          <article className={tourStyles.flightTicket} dir="rtl" key={flight.key}>
            <div className={tourStyles.ticketRoute}>
              <h3 aria-label={`از ${flight.originCity || "مبدأ"} به ${flight.destinationCity || "مقصد"}`}>
                <bdi>{flight.originCity || "مبدأ"}</bdi>
                <span aria-hidden="true">←</span>
                <bdi>{flight.destinationCity || "مقصد"}</bdi>
              </h3>
              {flight.airline || flight.airlineLogoImageId ? (
                <div className={tourStyles.ticketAirline}>
                  {flight.airlineLogoImageId ? (
                    <Image unoptimized alt={flight.airline ? "" : "لوگوی ایرلاین"} height={40} width={64}
                      src={`${PUBLIC_API_BASE_URL}/media/${flight.airlineLogoImageId}`} />
                  ) : null}
                  {flight.airline && <span>{flight.airline}</span>}
                </div>
              ) : null}
              <dl className={tourStyles.ticketFacts}>
              {time ? <Fact label="ساعت" value={time} /> : null}
              {flight.originAirport || flight.originAirportCode ? <Fact label="فرودگاه مبدأ" value={airportLabel(flight.originAirport, flight.originAirportCode)} /> : null}
              {flight.destinationAirport || flight.destinationAirportCode ? <Fact label="فرودگاه مقصد" value={airportLabel(flight.destinationAirport, flight.destinationAirportCode)} /> : null}
              {flight.baggageAllowanceKg != null ? <Fact label="بار مجاز" value={`${flight.baggageAllowanceKg.toLocaleString("fa-IR")} کیلوگرم`} /> : null}
              {flight.aircraftName ? <Fact label="هواپیما" value={flight.aircraftName} /> : null}
              {flight.travelClass ? <Fact label="کلاس پرواز" value={flight.travelClass} /> : null}
              </dl>
            </div>
            <div className={tourStyles.ticketStub}>
              <span className={tourStyles.ticketDirection}>{flight.title}</span>
              {flight.date ? <time dateTime={flight.date}>{formatPersianDate(flight.date)}</time> : <span>تاریخ اعلام نشده</span>}
              {flight.number && <span>شماره پرواز <bdi>{flight.number}</bdi></span>}
            </div>
          </article>
        );
      })}
    </section>
    </div>
    </>
  );
}
function Fact({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><dt className="text-muted">{label}</dt><dd className="break-words font-bold text-brand">{value}</dd></div>;
}

function lines(value: string | null) {
  return value?.split(/\r?\n/).map((line) => line.trim()).filter(Boolean) ?? [];
}
