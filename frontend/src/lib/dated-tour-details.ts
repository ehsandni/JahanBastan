import type { TourFlight } from "@/components/content/tour-flight-list";
import { offersInstallments, type Departure, type Leg } from "@/lib/dated-tour-catalog";
import { hasDetail } from "@/lib/has-detail";

const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Tehran" });
const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tehran" });

function flightTime(value?: string | null) {
  if (!value) return null;
  // Nora sends offset timestamps. Preserve wall time for zone-less schedules
  // instead of interpreting them in the browser's or server's local timezone.
  const instant = /(?:Z|[+-]\d\d:\d\d)$/i.test(value) ? Date.parse(value) : NaN;
  if (Number.isFinite(instant)) return { date: calendar.format(instant), time: clock.format(instant), instant };
  const local = /^(\d{4}-\d\d-\d\d)T(\d\d:\d\d)/.exec(value);
  return local ? { date: local[1], time: local[2], instant: null } : null;
}

const text = (value?: string | null) => hasDetail(value) ? value.trim() : null;

function flight(leg: Leg, key: string, title: string): TourFlight {
  const departure = flightTime(leg.departureAt);
  const arrival = flightTime(leg.arrivalAt);
  return {
    title, key,
    originCity: text(leg.originName),
    destinationCity: text(leg.destinationName),
    date: departure?.date ?? null,
    departureTime: departure?.time ?? null,
    arrivalTime: arrival?.time ?? null,
    durationMinutes: departure?.instant != null && arrival?.instant != null && arrival.instant >= departure.instant
      ? Math.round((arrival.instant - departure.instant) / 60000) : null,
    number: text(leg.serviceNumber),
    airline: text(leg.carrierName),
  };
}

export function datedTourFlights(tour: Departure) {
  const legs = [flight(tour.outbound, "outbound", "پرواز رفت")];
  if (tour.returning) legs.push(flight(tour.returning, "return", "پرواز برگشت"));
  return legs;
}

export function datedTourContent(tour: Departure) {
  const details = tour.details;
  const included = [...new Set([
    ...(tour.includedServices ?? []),
    ...(details?.services ?? "").split(/\r?\n/),
  ].map(text).filter(hasDetail))];
  let dayNumber = 1;
  const itineraryDays = (details?.itinerary ?? []).filter(step =>
    [step.title, step.location, step.description].some(hasDetail)).map(step => {
    const title = [step.title, step.location, step.startTime, step.stayDays ? `${step.stayDays.toLocaleString("fa-IR")} روز` : null]
      .filter(hasDetail).join(" · ");
    const day = { dayNumber, title, description: text(step.description) ?? "" };
    dayNumber += Math.max(1, step.stayDays ?? 1);
    return day;
  });
  const installmentTerms = text(details?.installmentTerms);
  return {
    item: {
      title: tour.title,
      summary: text(details?.summary),
      description: text(tour.description) ?? text(details?.description),
      requiredDocuments: text(details?.requiredDocuments),
      refundPolicy: text(details?.refundRules),
      installmentTerms,
      isInstallmentAvailable: offersInstallments(tour),
      tourNotes: null, travelLegs: [], itineraryDays, departures: [], hotelPackages: [],
    },
    included,
  };
}
