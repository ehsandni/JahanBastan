import { normalizeHotelText } from "./hotel-country-filters";

export type HotelSearchGuests = { adults: number; children: number; infants: number; olderChildren: number };
export type HotelSearchDestination = { title: string; slug: string; country: string };

export function hotelSearchHeading(query: string, country: string, destinationSlug: string, destinations: HotelSearchDestination[]) {
  const term = query.trim();
  if (term) {
    const city = destinations.find(item => normalizeHotelText(item.title) === normalizeHotelText(term));
    if (city) return `هتل‌های ${city.title}`;
    const matchingCountry = destinations.find(item => normalizeHotelText(item.country) === normalizeHotelText(term));
    return matchingCountry ? `هتل‌های ${matchingCountry.country}` : `هتل‌های مرتبط با «${term}»`;
  }
  const city = destinations.find(item => item.slug === destinationSlug);
  return city ? `هتل‌های ${city.title}` : country ? `هتل‌های ${country}` : "همهٔ هتل‌ها";
}

export function hotelSearchGuests(params: Record<string, string | undefined>): HotelSearchGuests {
  const count = (value: string | undefined, fallback: number) => value && Number.isSafeInteger(Number(value)) ? Math.max(0, Math.min(20, Number(value))) : fallback;
  const requestedChildren = count(params.childCount, 0);
  const requestedInfants = count(params.infantCount, 0);
  const adults = Math.max(1, count(params.adultCount, Math.max(1, count(params.passengerCount, 2) - requestedChildren - requestedInfants)));
  const children = Math.min(requestedChildren, 20 - adults);
  const infants = Math.min(requestedInfants, 20 - adults - children);
  return { adults, children, infants, olderChildren: Math.min(children, count(params.olderChildCount, 0)) };
}
