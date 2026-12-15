import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { TourDepartureCalendar } from "@/components/content/tour-departure-calendar";
import { TourDetailView } from "@/components/content/tour-detail-view";
import { TourFlightList } from "@/components/content/tour-flight-list";
import { ClockIcon, LocationIcon, PlaneIcon, SuitcaseIcon } from "@/components/layout/site-icons";
import { apiGet, PUBLIC_API_BASE_URL } from "@/lib/api/client";
import { getPublicSettings } from "@/lib/api/public-settings";
import { findCountryImageId } from "@/lib/country-name";
import {
  dateKey, departureSchedule, departureToken, hotelImages, stayNights, tourPlaces, travelMonths,
} from "@/lib/dated-tour-catalog";
import { datedTourContent, datedTourFlights } from "@/lib/dated-tour-details";
import { formatPersianDate } from "@/lib/persian-date";
import { getDepartures, getTourDestinations } from "../catalog";
import { AvinaDeparturePicker } from "../departure-picker";
import { AvinaHotelSelection } from "../hotel-selection";

export const dynamic = "force-dynamic";
const readDepartures = cache(getDepartures);
type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const selected = (await readDepartures()).find(item => item.id === id || departureToken(item) === id);
  if (!selected || selected.previewOnly) return { robots: { index: false, follow: false } };
  return {
    title: selected.title,
    description: selected.details?.summary || selected.description,
    alternates: { canonical: `/tours/departures/${encodeURIComponent(departureToken(selected))}/` },
  };
}

export default async function DepartureProfile({ params }: Props) {
  const { id } = await params;
  const [departures, settings, countries, cities, faqs] = await Promise.all([
    readDepartures(),
    getPublicSettings().catch(() => null),
    apiGet<{ items: { name: string; imageId: number | null }[] }>("/countries").catch(() => ({ items: [] })),
    getTourDestinations().catch(() => []),
    apiGet<{ items: { id: number; question: string; answer: string }[] }>("/faqs?pageSize=8").catch(() => ({ items: [] })),
  ]);
  const selected = departures.find(item => item.id === id || departureToken(item) === id);
  if (!selected) notFound();
  const schedule = departureSchedule(departures.filter(item => item.kind === selected.kind &&
    item.resourceId === selected.resourceId && item.previewOnly === selected.previewOnly));
  const tour = schedule.find(item => dateKey(item) === dateKey(selected)) ?? selected;
  const { item, included } = datedTourContent(tour);
  const flights = datedTourFlights(tour);
  const city = tourPlaces(tour, cities)[0];
  const images = [...new Set(tour.hotels.flatMap(hotelImages))];
  if (!images.length && city?.imageId) images.push(`${PUBLIC_API_BASE_URL}/media/${city.imageId}`);
  const status = tour.previewOnly ? "پیش‌نمایش" : tour.salesStopped ? "فروش متوقف است"
    : tour.remainingCapacity === 0 ? "تکمیل ظرفیت" : undefined;
  const dateLabel = travelMonths(tour.monthly) ?? [tour.startsOn, tour.endsOn].filter((day): day is string => !!day).map(formatPersianDate).join(" تا ");
  const dates = schedule.map(row => ({
    id: departureToken(row), start: row.startsOn, end: row.endsOn, carrier: row.outbound.carrierName,
    months: travelMonths(row.monthly), nights: stayNights(row),
    time: datedTourFlights(row)[0]?.departureTime, hasHotels: row.hotels.length > 0,
  }));
  const facts = [
    { label: "مقصد", value: city?.title || tour.outbound.destinationName, icon: <LocationIcon className="size-5" /> },
    { label: tour.monthly ? "ماه‌های برگزاری" : "تاریخ حرکت", value: tour.startsOn ? formatPersianDate(tour.startsOn) : dateLabel, icon: <ClockIcon className="size-5" /> },
    { label: "شرکت هواپیمایی", value: flights[0]?.airline, icon: <PlaneIcon className="size-5" /> },
    { label: "وضعیت تور", value: status ?? (tour.remainingCapacity === null ? "ظرفیت با استعلام" : `ظرفیت باقی‌مانده: ${tour.remainingCapacity.toLocaleString("fa-IR")}`), icon: <SuitcaseIcon className="size-5" /> },
  ].filter(fact => !!fact.value);

  return <TourDetailView
    item={item}
    images={images}
    facts={facts}
    tourCountry={city?.country}
    countryFlagImageId={findCountryImageId(countries.items, city?.country)}
    included={included}
    excluded={[]}
    status={status}
    faqs={faqs.items}
    mobileTravelDates={dateLabel}
    mobileDatePicker={dates.length > 1 && <AvinaDeparturePicker dates={dates} selected={departureToken(tour)} mobile />}
    departureFilter={(dates.length > 1 || dateLabel) && <AvinaDeparturePicker dates={dates} selected={departureToken(tour)} />}
    flights={<TourDepartureCalendar key={id} initialDepartureId={tour.id} departures={[{
      id: tour.id, label: tour.title, departureDate: tour.startsOn,
      bookingStatus: status ? "closed" : "open", capacityRemaining: tour.remainingCapacity,
      flightDetails: <TourFlightList flights={flights} />,
    }]} />}
    hotels={tour.hotels.length > 0 && <AvinaHotelSelection
      key={id} tour={{ ...tour, id: selected.id }} faqs={faqs.items}
      exchangeRates={{ usdToIrt: settings?.socialLinks.exchangeRateUsdIrt, eurToIrt: settings?.socialLinks.exchangeRateEurIrt }}
    />}
  />;
}
