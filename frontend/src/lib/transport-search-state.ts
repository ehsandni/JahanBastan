export type TransportKind = "bus" | "train";

export const transportFacetKeys = ["provider", "transportClass", "timeSlot", "availableOnly", "featured", "minPrice", "maxPrice", "compartmentType", "passengerCategory", "carTransport"] as const;

export function transportSearchHeading(kind: TransportKind, origin = "", destination = "", country = "") {
  const label = kind === "bus" ? "اتوبوس" : "قطار";
  const from = origin.trim(), to = destination.trim();
  if (from && to) return `بلیت ${label} ${from} به ${to}`;
  if (from) return `بلیت‌های ${label} از ${from}`;
  if (to) return `بلیت‌های ${label} به ${to}`;
  return `بلیت‌های ${label}${country.trim() ? ` ${country.trim()}` : ""}`;
}

export function transportSearchGuests(params: Record<string, string | undefined>) {
  const count = (value: string | undefined, fallback: number) => value && Number.isSafeInteger(Number(value)) ? Math.max(0, Math.min(20, Number(value))) : fallback;
  const children = count(params.childCount, 0), infants = count(params.infantCount, 0);
  const adults = Math.max(1, count(params.adultCount, Math.max(1, count(params.passengerCount, 1) - children - infants)));
  return { adults, children: Math.min(children, 20 - adults), infants: Math.min(infants, Math.max(0, 20 - adults - children)) };
}

export function transportSearchHref(params: Record<string, string | undefined>, clearFacets = false) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value && !(clearFacets && transportFacetKeys.some(facet => facet === key))) query.set(key, value);
  }
  query.set("showResults", "1");
  return `/services/?${query}`;
}
