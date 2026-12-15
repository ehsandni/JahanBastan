"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { HotelAmenities } from "@/components/content/hotel-amenities";
import { hotelMapSearchUrl } from "@/components/content/hotel-location-map";
import {
  adjustRoom, emptySelection, isBaseRoom, priceRangeStep, rooms,
  TourHotelResults, TourRateGrid, useTourHotelFilters, type RoomSelection,
} from "@/components/content/tour-hotel-controls";
import { TourHotelPresentation } from "@/components/content/tour-hotel-presentation";
import hotelStyles from "@/components/content/tour-hotel-presentation.module.css";
import { TourPriceBreakdown } from "@/components/content/tour-price-breakdown";
import { MobileInquiryAction } from "@/components/mobile-inquiry-action";
import { useOnlineSalesEnabled } from "@/components/online-sales-provider";
import { SiteSelect } from "@/components/ui/site-select";
import { summarizeTourPrice, type ExchangeRates } from "@/lib/currency-conversion";
import { datedHotelOffers } from "@/lib/dated-hotel-offers";
import { hotelImages, normalizePlace, offersInstallments, priceText, sellable, type Departure } from "@/lib/dated-tour-catalog";
import { hasDetail } from "@/lib/has-detail";

type HotelProps = {
  tour: Departure;
  exchangeRates: ExchangeRates;
  faqs: { id: number; question: string; answer: string }[];
};

export function AvinaHotelSelection({ tour, exchangeRates, faqs }: HotelProps) {
  const onlineSales = useOnlineSalesEnabled();
  const [query, setQuery] = useState("");
  const [hotelId, setHotelId] = useState("all");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [installmentOnly, setInstallmentOnly] = useState(false);
  const [selections, setSelections] = useState<Record<string, RoomSelection>>({});
  const canSell = sellable(tour);
  const canBookDouble = tour.remainingCapacity == null || tour.remainingCapacity >= 2;
  const offers = useMemo(() => datedHotelOffers(tour, exchangeRates), [tour, exchangeRates]);
  const highest = offers.reduce((max, offer) => Math.max(max, offer.total ?? 0), priceRangeStep);
  const filters = useTourHotelFilters(Math.ceil(highest / priceRangeStep) * priceRangeStep);
  const regions = [...new Set(offers.map(offer => offer.region).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fa"));
  const visible = offers.filter(({ hotel, region, byKind, total }) =>
    filters.matches(region, hotel.starRating, total) &&
    normalizePlace([hotel.name, hotel.englishName].filter(Boolean).join(" ")).includes(normalizePlace(query)) &&
    (hotelId === "all" || hotel.id === hotelId) &&
    (!availableOnly || (canSell && (byKind.has("single") || (canBookDouble && byKind.has("double"))))) &&
    (!installmentOnly || offersInstallments(tour)),
  );

  return <TourHotelResults filters={filters} regions={regions} faqItems={faqs} empty={!visible.length}
    onReset={() => { setQuery(""); setHotelId("all"); setAvailableOnly(false); setInstallmentOnly(false); }}
    extraFilters={<div className="mt-2 grid gap-2 text-xs font-bold text-brand">
      <label className="grid gap-1">جستجوی نام هتل
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="نام هتل را وارد کنید" className="min-w-0 rounded-lg border border-border p-2" />
      </label>
      <SiteSelect ariaLabel="هتل" id="avina-hotel-filter" searchable compactMenu className="min-h-8! rounded-lg! text-xs!"
        value={hotelId} onValueChange={setHotelId}
        options={[{ value: "all", label: "همه هتل‌ها" }, ...tour.hotels.map(hotel => ({ value: hotel.id, label: hotel.name }))]} />
      <label className="flex items-center justify-between gap-2">
        فقط تورهای موجود<input type="checkbox" checked={availableOnly} onChange={event => setAvailableOnly(event.target.checked)} className="size-4 accent-brand" />
      </label>
      {offersInstallments(tour) && <label className="flex items-center justify-between gap-2">
        دارای شرایط اقساط<input type="checkbox" checked={installmentOnly} onChange={event => setInstallmentOnly(event.target.checked)} className="size-4 accent-brand" />
      </label>}
    </div>}>
    {visible.map(({ hotel, key, roomType, byKind }) => {
      const selection = selections[key] ?? emptySelection;
      const city = hotel.city?.name ?? tour.outbound.destinationName;
      const facilities = hotel.facilities.map(item => item.facility.name).filter(hasDetail).join("، ");
      const showRooms = rooms.filter(room => room.key !== "extra" || byKind.has("extra"));
      const availableRooms = canSell ? showRooms.filter(room => byKind.has(room.key) && (room.key !== "double" || canBookDouble)) : [];
      const canChoose = availableRooms.some(room => isBaseRoom(room.key));
      const picked = selection.double + selection.single > 0;
      const summary = summarizeTourPrice(rooms.flatMap(room => (byKind.get(room.key) ?? []).map(part => ({
        amount: part.amount, currency: part.currencyCode, quantity: selection[room.key] * (room.key === "double" ? 2 : 1),
      }))), exchangeRates);
      const booking = onlineSales && canSell && tour.kind === "tour" && tour.bookingPublicationId
        ? `/cart/avina-tour/?${new URLSearchParams({ offer: tour.bookingPublicationId, hotel: hotel.name })}` : null;
      return <article key={key} className={`${hotelStyles.hotelCardAccent} min-w-0 overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_8px_24px_rgba(16,39,71,.08)]`}>
        <TourHotelPresentation name={hotel.name} images={hotelImages(hotel)}
          href={hotel.profileSlug ? `/hotels/${encodeURIComponent(hotel.profileSlug)}/` : undefined}
          locationHref={hotelMapSearchUrl({ name: hotel.englishName || hotel.name, address: hotel.address, region: hotel.region,
            destination: city, country: hotel.city?.country.name, latitude: hotel.latitude, longitude: hotel.longitude })}
          locationLabel={[city, hotel.region].filter(hasDetail).join(" · ")}
          stars={hotel.starRating ?? undefined} roomType={roomType} serviceType={hotel.serviceLevel ?? undefined}
          badges={null}
          amenities={<HotelAmenities description={facilities} region={hotel.region ?? null} roomType={roomType} serviceType={hotel.serviceLevel || ""} variant="tour-card" />}
          rates={canChoose && <TourRateGrid
            showRooms={showRooms} availableRooms={availableRooms} selection={selection} capacity={null} passengerCapacity={tour.remainingCapacity}
            renderPrice={room => <strong className="block text-sm text-brand">{priceText(byKind.get(room.key) ?? [])}</strong>}
            onChange={(room, delta) => setSelections(current => ({
              ...current, [key]: adjustRoom(current[key] ?? emptySelection, room.key, delta, null, tour.remainingCapacity),
            }))}
          />} />
        {canChoose && picked ? <div className={hotelStyles.inlineBooking} data-inline-hotel-booking>
          <TourPriceBreakdown compact summary={summary} />
          <MobileInquiryAction label="تماس برای استعلام تور و هتل" description="بر اساس تاریخ، اقامت و مسافران انتخاب‌شده">
            <Link className="account-primary rounded-lg bg-brand px-3 py-2 text-xs font-bold text-white" href={booking ?? "/contact/"}>
              {booking ? "انتخاب اتاق و ادامه خرید" : "تماس با کارشناسان"}
            </Link>
          </MobileInquiryAction>
        </div> : !canChoose && <p className={hotelStyles.bookingUnavailable}>
          {tour.previewOnly ? "پیش‌نمایش" : tour.salesStopped ? "فروش متوقف است" : tour.remainingCapacity === 0 ? "تکمیل ظرفیت" : "استعلام قیمت و ظرفیت"}
        </p>}
      </article>;
    })}
  </TourHotelResults>;
}
