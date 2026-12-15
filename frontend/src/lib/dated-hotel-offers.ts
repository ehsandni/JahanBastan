import { summarizeTourPrice, type ExchangeRates } from "@/lib/currency-conversion";
import { validPrice, type Departure, type Rate } from "@/lib/dated-tour-catalog";

// Keep room plans separate. In particular, never combine a child's rate
// from a different room or hotel with the selected adults' price.
export function datedHotelOffers(tour: Departure, exchangeRates: ExchangeRates) {
  const groups = new Map<string, Map<string, Rate[][]>>();
  for (const rate of tour.rates) {
    const hotelGroups = groups.get(rate.hotelId) ?? new Map<string, Rate[][]>();
    groups.set(rate.hotelId, hotelGroups);
    const key = JSON.stringify([rate.roomOfferId, rate.roomTypeName?.trim() || "", rate.checkIn, rate.checkOut]);
    const plans = hotelGroups.get(key) ?? [];
    const plan = plans.find(rows => !rows.some(row => row.kind === rate.kind));
    if (plan) plan.push(rate);
    else plans.push([rate]);
    hotelGroups.set(key, plans);
  }
  return tour.hotels.flatMap(hotel => {
    const plans = [...(groups.get(hotel.id)?.values() ?? [])].flat();
    return (plans.length ? plans : [[]]).map((rates, index) => {
      const byKind = new Map(rates.filter(rate => validPrice(rate.total)).map(rate => [rate.kind, rate.total]));
      const adult = (tour.remainingCapacity == null || tour.remainingCapacity >= 2 ? byKind.get("double") : undefined) ?? byKind.get("single");
      const total = adult ? summarizeTourPrice(adult.map(part => ({
        amount: part.amount, currency: part.currencyCode, quantity: 1,
      })), exchangeRates).total : null;
      return {
        hotel, byKind, total, key: JSON.stringify([hotel.id, index]),
        region: hotel.region?.trim() || hotel.city?.name || "",
        roomType: rates[0]?.roomTypeName?.trim() || "",
      };
    });
  }).sort((a, b) => (a.total ?? Infinity) - (b.total ?? Infinity));
}
