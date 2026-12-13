import { hasBookableTourPackage, tourReturnDate } from "./tour-departure-availability";

export type TourDatesSource = {
  departures: Array<Parameters<typeof hasBookableTourPackage>[0] & {
    returnDate: string | null;
    nights?: number | null;
    priceAmount: string | null;
    currency: string | null;
    outboundAirlineLogoImageId?: number | null;
  }>;
  combinedPackages?: Parameters<typeof hasBookableTourPackage>[1];
};

/** Send only bookable date summaries; never ship hotel inventories to the browser. */
export function publicTourDates(source: TourDatesSource) {
  const unique = new Map<number, {
    departureId: number; departureDate: string; returnDate: string | null;
    nights: number | null; priceAmount: string | null; currency: string | null;
    airlineLogoImageId: number | null;
  }>();
  for (const departure of source.departures) {
    if (!departure.departureDate || !hasBookableTourPackage(departure, source.combinedPackages)) continue;
    if (unique.has(departure.id)) continue;
    unique.set(departure.id, {
      departureId: departure.id,
      departureDate: departure.departureDate,
      returnDate: tourReturnDate(departure.departureDate, departure.returnDate, departure.nights),
      nights: departure.nights ?? null,
      priceAmount: departure.priceAmount,
      currency: departure.currency,
      airlineLogoImageId: departure.outboundAirlineLogoImageId ?? null,
    });
  }
  return [...unique.values()].sort((a, b) => a.departureDate.localeCompare(b.departureDate));
}
