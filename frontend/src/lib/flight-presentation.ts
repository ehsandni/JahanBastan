import { hasDetail } from "@/lib/has-detail";

const cabinLabels: Record<string, string> = {
  ECONOMY: "اکونومی",
  PREMIUM_ECONOMY: "پریمیوم اکونومی",
  BUSINESS: "بیزینس",
  FIRST: "فرست کلاس",
};

export function flightCabinLabel(code?: string | null) {
  if (!hasDetail(code)) return null;
  const name = code.trim();
  return cabinLabels[name.toUpperCase()] ?? name;
}

export function flightSearchHref(origin: string, destination: string, date: string | null, roundTrip: boolean, returning?: string | null) {
  const query = new URLSearchParams({ origin, destination });
  if (date) query.set("departureFrom", date);
  query.set("tripType", roundTrip ? "round_trip" : "one_way");
  query.set("showResults", "1");
  if (roundTrip && returning) query.set("departureTo", returning);
  return "/services/flights/?" + query;
}
