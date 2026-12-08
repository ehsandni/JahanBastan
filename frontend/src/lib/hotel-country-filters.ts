export type HotelFilterRecord = {
  name: string;
  destination: { slug: string };
  starRating: number;
  region?: string | null;
  serviceCategory?: string | null;
  amenitiesDescription?: string | null;
  diningDescription?: string | null;
};

export const emptyHotelFilters = { name: "", city: "", stars: "", region: "", meal: "", category: "", amenity: "" };
export type HotelCountryFilters = typeof emptyHotelFilters;

export function normalizeHotelText(value: string): string {
  return value.trim().toLocaleLowerCase("fa-IR").replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[\s\u200c]+/g, " ");
}

// Editorial values use pipe/newline/comma separators; do not infer facilities
// or meal plans from a hotel's name, rating or marketing summary.
export function hotelFilterTerms(value?: string | null): string[] {
  return [...new Set((value ?? "").split(/[|\n,،;؛]+/).map(term => term.trim()).filter(Boolean))];
}

export function matchesHotelFilters(hotel: HotelFilterRecord, filters: HotelCountryFilters): boolean {
  const includes = (value: string | null | undefined, selected: string) => !selected || hotelFilterTerms(value).some(term => normalizeHotelText(term) === normalizeHotelText(selected));
  return normalizeHotelText(hotel.name).includes(normalizeHotelText(filters.name))
    && (!filters.city || hotel.destination.slug === filters.city)
    && (!filters.stars || hotel.starRating === Number(filters.stars))
    && (!filters.region || normalizeHotelText(hotel.region ?? "") === normalizeHotelText(filters.region))
    && includes(hotel.diningDescription, filters.meal)
    && includes(hotel.serviceCategory, filters.category)
    && includes(hotel.amenitiesDescription, filters.amenity);
}
