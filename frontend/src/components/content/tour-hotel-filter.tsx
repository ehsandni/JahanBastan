"use client";
import { MobileInquiryAction } from "@/components/mobile-inquiry-action";
import { adjustRoom, emptySelection, isBaseRoom, priceRangeStep, rooms, TourHotelResults, TourRateGrid, useTourHotelFilters, type RoomSelection } from "./tour-hotel-controls";

import Link from "next/link";


import { TourHotelPresentation } from "./tour-hotel-presentation";
import hotelStyles from "./tour-hotel-presentation.module.css";
import { type ReactNode, useEffect, useMemo, useState } from "react";

import { HotelAmenities } from "@/components/content/hotel-amenities";
import { hotelMapSearchUrl } from "@/components/content/hotel-location-map";
import { TourCheckoutButton } from "@/components/checkout/tour-checkout-button";
import { useOnlineSalesEnabled } from "@/components/online-sales-provider";
import { PUBLIC_API_BASE_URL } from "@/lib/api/client";
import { formatCurrency } from "@/lib/currency";
import { TourPriceBreakdown } from "./tour-price-breakdown";
import { summarizeTourPrice, toToman, type ExchangeRates } from "@/lib/currency-conversion";
import { isFinalLocalTourPrice } from "@/lib/tour-price-currency";
import { hasAvailableHotelRoom, isListedHotelOffer, isTourDepartureBookable, tourReturnDate, type TourDepartureAvailability } from "@/lib/tour-departure-availability";

type Hotel = {
  id: number;
  name: string;
  slug: string;
  starRating: number;
  defaultRoomType: string | null;
  guestRating: string | null;
  summary: string;
  region: string | null;
  address: string | null;
  amenitiesDescription: string | null;
  imageId: number | null;
  galleryImageIds: number[];
};

type HotelPrice = {
  id: number;
  hotel: Hotel;
  roomType: string;
  serviceType: string;
  doublePrice: string;
  singlePrice: string;
  extraPrice?: string | null;
  childWithBedPrice: string;
  packageCurrency: string;
  doubleCurrency?: string | null;
  singleCurrency?: string | null;
  extraCurrency?: string | null;
  childWithBedCurrency?: string | null;
  childWithoutBedPrice: string;
  childWithoutBedCurrency: string;
  infantPrice: string;
  infantCurrency: string;
  doubleFlightPrice?: string | null;
  singleFlightPrice?: string | null;
  flightPricePerPerson: string;
  flightCurrency: string;
  childWithBedFlightPrice?: string | null;
  childWithBedFlightCurrency?: string;
  isAvailable: boolean;
  isBasePackage: boolean;
  capacityTotal: number | null;
  capacityRemaining: number | null;
};

type DatedHotelOffer = HotelPrice & { departure: TourBookingDeparture };

export type TourBookingDeparture = TourDepartureAvailability & {
  id: number;
  label: string;
  departureDate: string | null;
  returnDate?: string | null;
  priceAmount: string | null;
  nights: number | null;
  currency: string;
  hotelPrices: HotelPrice[];
};

export function TourHotelFilter({
  initialDepartureId,
  departureFilter,
  children,
  departures,
  tourId,
  tourSlug,
  destination,
  country,
  exchangeRates,
  faqs,
}: {
  initialDepartureId?: number;
  departureFilter?: ReactNode;
  children?: ReactNode;
  departures: TourBookingDeparture[];
  packages?: unknown[];
  tourId: number;
  tourSlug: string;
  destination?: string | null;
  country?: string | null;
  exchangeRates: ExchangeRates;
  faqs?: { id: number; question: string; answer: string }[];
}) {
  const availableDates = useMemo(
    () => departures.filter((item) => item.departureDate && item.hotelPrices.some(hasAvailableHotelRoom) && isTourDepartureBookable(item)),
    [departures],
  );
  const [departureId, setDepartureId] = useState<number | null>(initialDepartureId ?? null);
  const onlineSalesEnabled = useOnlineSalesEnabled();
  const [selections, setSelections] = useState<Record<number, RoomSelection>>({});
  const faqItems = faqs ?? [];

  const selectedDeparture = departureId === null ? availableDates[0] : availableDates.find((item) => item.id === departureId);
  const packageOffers = useMemo<DatedHotelOffer[]>(
    () => {
      if (!selectedDeparture) return [];
      return selectedDeparture.hotelPrices.filter(isListedHotelOffer)
        .map((offer) => ({ ...offer, departure: selectedDeparture }))
        .sort((first, second) => {
          const availabilityOrder = Number(hasAvailableHotelRoom(second)) - Number(hasAvailableHotelRoom(first));
          if (availabilityOrder) return availabilityOrder;
          const firstTotal = hotelOfferTotalToToman(first, exchangeRates);
          const secondTotal = hotelOfferTotalToToman(second, exchangeRates);
          if (firstTotal === secondTotal) return 0;
          if (firstTotal === null) return 1;
          if (secondTotal === null) return -1;
          return firstTotal - secondTotal;
        });
    },
    [selectedDeparture, exchangeRates],
  );
  const priceRangeLimit = useMemo(() => {
    const highest = packageOffers.reduce((limit, offer) =>
      Math.max(limit, hotelOfferTotalToToman(offer, exchangeRates) ?? 0), priceRangeStep);
    return Math.ceil(highest / priceRangeStep) * priceRangeStep;
  }, [packageOffers, exchangeRates]);
  const filters = useTourHotelFilters(priceRangeLimit);
  const { setRegionFilter } = filters;
  useEffect(() => {
    const selectDeparture = (event: Event) => {
      const departureIdFromEvent = (event as CustomEvent<{ departureId?: number }>).detail?.departureId;
      if (!departureIdFromEvent) return;
      setDepartureId(departureIdFromEvent);
      setRegionFilter("all");
    };
    window.addEventListener("tour-departure-selected", selectDeparture);
    window.addEventListener("tour-hotels-duration-selected", selectDeparture);
    return () => {
      window.removeEventListener("tour-departure-selected", selectDeparture);
      window.removeEventListener("tour-hotels-duration-selected", selectDeparture);
    };
  }, [setRegionFilter]);

  const offers = packageOffers.filter(offer => filters.matches(offer.hotel.region?.trim() || null, offer.hotel.starRating, hotelOfferTotalToToman(offer, exchangeRates)));

  const regions = useMemo(
    () =>
      [...new Set(
        packageOffers
          .map((offer) => offer.hotel.region?.trim())
          .filter((region): region is string => Boolean(region)),
      )].sort((first, second) => first.localeCompare(second, "fa")),
    [packageOffers],
  );
  function updateQuantity(offer: DatedHotelOffer, room: typeof rooms[number], delta: number) {
    if (!offer.isAvailable || offer.capacityRemaining === 0 || !(Number(offer[room.price]) > 0)) return;
    setSelections((current) => {
      const value = current[offer.id] ?? emptySelection;
      const next = adjustRoom(value, room.key, delta, offer.capacityRemaining);
      return { ...current, [offer.id]: next };
    });
  }

  if (!availableDates.length) {
    return (
      <section className="rounded-3xl border border-dashed border-border bg-white p-8 text-center" id="tour-booking">
        <h2 className="text-2xl font-black text-brand">انتخاب تاریخ و هتل</h2>
        <p className="mt-3 text-muted">{departures.some((item) => item.departureDate && item.hotelPrices.length)
          ? "در حال حاضر تاریخ قابل رزروی برای نمایش هتل‌های این تور وجود ندارد."
          : "هنوز برای این تور تاریخ دارای هتل و قیمت ثبت نشده است."}</p>
      </section>
    );
  }

  return (
    <TourHotelResults filters={filters} regions={regions} departureFilter={departureFilter} faqItems={faqItems}
      empty={!offers.length} notice={!selectedDeparture && <p role="status" className="mb-2 text-sm text-muted">برای تاریخ انتخاب‌شده هتل قابل رزروی موجود نیست. از فیلتر تاریخ دیگری انتخاب کنید.</p>}>
          {children}
          {offers.map((offer) => {
            const selection = selections[offer.id] ?? emptySelection;
            const showRooms = rooms.filter(room => room.key !== "extra" || Number(offer.extraPrice) > 0);
            const availableRooms = offer.isAvailable && offer.capacityRemaining !== 0
              ? showRooms.filter(room => Number(offer[room.price]) > 0)
              : [];
            const canSelectRoom = availableRooms.some(room => isBaseRoom(room.key));
            const roomCount = selection.double + selection.single;
            const priceSummary = summarizeTourPrice(rooms.flatMap((room) => {
              const quantity = selection[room.key] * (room.key === "double" ? 2 : 1);
              const roomCurrency = String(offer[room.currency] ?? offer.packageCurrency);
              const parts = [{ amount: String(offer[room.price]), currency: tourLocalCurrency(roomCurrency), quantity }];
              const [flight, flightCurrency] = roomFlight(offer, room.key);
              if (Number(flight) > 0) parts.push({ amount: flight, currency: tourLocalCurrency(flightCurrency), quantity });
              return parts;
            }), exchangeRates);
            return (
              <article className={`${hotelStyles.hotelCardAccent} min-w-0 overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_8px_24px_rgba(16,39,71,.08)]`} key={offer.id}>
                <TourHotelPresentation name={offer.hotel.name} href={`/hotels/${offer.hotel.slug}/?tour=${encodeURIComponent(tourSlug)}`}
                  images={[...new Set([offer.hotel.imageId,...(offer.hotel.galleryImageIds ?? [])])].filter(Boolean).map(id => `${PUBLIC_API_BASE_URL}/media/${id}`)}
                  locationHref={hotelMapSearchUrl({ address: offer.hotel.address, country, destination, name: offer.hotel.name, region: offer.hotel.region })}
                  locationLabel={[destination, offer.hotel.region].filter(Boolean).join(" · ")}
                  roomType={offer.roomType} serviceType={offer.serviceType}
                  stars={offer.hotel.starRating}
                  amenities={<HotelAmenities description={offer.hotel.amenitiesDescription} region={offer.hotel.region} roomType={offer.roomType} serviceType={offer.serviceType} variant="tour-card" />} badges={offer.isBasePackage ? <span className="inline-flex items-center rounded-lg bg-brand-soft px-2 py-1 text-xs font-bold text-brand">هتل پایه پکیج</span> : null}
                  rates={<TourRateGrid
                    showRooms={showRooms} availableRooms={availableRooms} selection={selection} capacity={offer.capacityRemaining}
                    renderPrice={room => <RoomPrice offer={offer} room={room} />}
                    onChange={(room, delta) => updateQuantity(offer, room, delta)}
                  />} />
                {canSelectRoom && roomCount > 0 ? (
                  <div className={hotelStyles.inlineBooking} data-inline-hotel-booking>
                    <TourPriceBreakdown compact summary={priceSummary} />
                    {onlineSalesEnabled ? (
                      <TourCheckoutButton className="account-primary min-h-10 w-full rounded-lg bg-brand px-3 text-xs font-bold text-white disabled:opacity-50 sm:w-auto"
                        disabled={Object.values(selection).reduce((total, value) => total + value, selection.double) > 20}
                        selection={{
                          hotelSummary: [offer.hotel.name, offer.roomType, offer.serviceType].filter(Boolean).join(" · "),
                          departureDate: offer.departure.departureDate,
                          country,
                          lastTravelDay: offer.departure.departureDate ? tourReturnDate(offer.departure.departureDate, offer.departure.returnDate ?? null, offer.departure.nights) ?? offer.departure.departureDate : null,
                          priceSummary, departureId: offer.departure.id, roomSelection: selection, tourHotelPriceId: offer.id, tourId,
                        }}>
                        خرید و ادامه ورود اطلاعات مسافران
                      </TourCheckoutButton>
                    ) : <MobileInquiryAction label="تماس برای استعلام تور و هتل" description="بر اساس تاریخ، اقامت و مسافران انتخاب‌شده"><Link className="account-primary rounded-lg bg-brand px-3 py-2 text-xs font-bold text-white" href="/contact/">تماس با کارشناسان</Link></MobileInquiryAction>}
                  </div>
                ) : !canSelectRoom ? <p className={hotelStyles.bookingUnavailable}>{!offer.isAvailable || offer.capacityRemaining === 0 ? "تکمیل ظرفیت" : "استعلام قیمت و ظرفیت"}</p> : null}
              </article>
            );
          })}
    </TourHotelResults>
  );
}

function tourLocalCurrency(currency: string | null | undefined) {
  const normalized = currency?.toUpperCase();
  return normalized === "IRR" || normalized === "RIAL" ? "IRT" : currency;
}

function isForeignTourPrice(currency: string | null | undefined) {
  return (tourLocalCurrency(currency) ?? "IRT").toUpperCase() !== "IRT";
}

function formatTourBookingPrice(value: string | number | null | undefined, currency: string | null | undefined) {
  return formatCurrency(value, tourLocalCurrency(currency));
}

function tourPriceToToman(value: string | number | null | undefined, currency: string | null | undefined, rates: ExchangeRates) {
  return toToman(value, tourLocalCurrency(currency), rates);
}

function hotelOfferTotalToToman(offer: HotelPrice, rates: ExchangeRates) {
  // Compare adult prices; a missing double-room price must not rank as free.
  const hasDouble = Number(offer.doublePrice) > 0;
  const roomPrice = hasDouble ? offer.doublePrice : offer.singlePrice;
  const roomCurrency = (hasDouble ? offer.doubleCurrency : offer.singleCurrency) ?? offer.packageCurrency;
  if (!(Number(roomPrice) > 0)) return null;
  const roomTotal = tourPriceToToman(roomPrice, roomCurrency, rates);
  const adultFlight = (hasDouble ? offer.doubleFlightPrice : offer.singleFlightPrice) ?? offer.flightPricePerPerson;
  const flightTotal = Number(adultFlight) > 0
    ? tourPriceToToman(adultFlight, offer.flightCurrency, rates)
    : 0;
  return roomTotal === null || flightTotal === null ? null : roomTotal + flightTotal;
}

function roomFlight(offer: HotelPrice, room: keyof RoomSelection): [string, string] {
  if (room === "childWithBed" && isFinalLocalTourPrice(offer.childWithBedCurrency ?? offer.packageCurrency)) return ["0", "IRT"];
  if (room === "childWithBed") return [offer.childWithBedFlightPrice ?? "0", offer.childWithBedFlightCurrency ?? "IRT"];
  if (room === "childWithoutBed" && isForeignTourPrice(offer.childWithoutBedCurrency)) return [offer.childWithBedFlightPrice ?? "0", offer.childWithBedFlightCurrency ?? "IRT"];
  if (room === "double") return [offer.doubleFlightPrice ?? offer.flightPricePerPerson, offer.flightCurrency];
  if (room === "single") return [offer.singleFlightPrice ?? offer.flightPricePerPerson, offer.flightCurrency];
  if (room === "extra") return [offer.flightPricePerPerson, offer.flightCurrency];
  return ["0", "IRT"];
}

function RoomPrice({ offer, room }: { offer: HotelPrice; room: typeof rooms[number] }) {
  const hotelPrice = formatTourBookingPrice(
    String(offer[room.price]),
    String(offer[room.currency] ?? offer.packageCurrency),
  );
  if (room.key === "infant" || (room.key === "childWithBed" && isFinalLocalTourPrice(offer.childWithBedCurrency ?? offer.packageCurrency)) || (room.key === "childWithoutBed" && !isForeignTourPrice(offer.childWithoutBedCurrency))) {
    return <>
      <strong className="block text-sm text-brand">{hotelPrice}</strong>
      {room.key === "childWithBed" ? <span>مبلغ نهایی</span> : null}
    </>;
  }
  const [flight, flightCurrency] = roomFlight(offer, room.key);
  const hasFlight = Number(flight) > 0;
  const flightPrice = formatTourBookingPrice(flight, flightCurrency);
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-1 gap-y-0.5 font-bold text-brand">
      <span>{hotelPrice}</span>
      {hasFlight ? (
        <>
          <span aria-label="به علاوه" className="text-lg leading-none text-muted">
            +
          </span>
          <span>{flightPrice}</span>
        </>
      ) : null}
      {!hasFlight ? <span className="basis-full text-[11px] font-medium text-muted">هزینه هتل</span> : null}
    </div>
  );
}
