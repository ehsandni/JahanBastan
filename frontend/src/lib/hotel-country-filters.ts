export type HotelFilterRecord = {
  name: string;
  destination: { slug: string };
  starRating: number;
  region?: string | null;
  serviceCategory?: string | null;
  amenitiesDescription?: string | null;
  diningDescription?: string | null;
  serviceType?: string | null;
};

export const emptyHotelFilters = { name: "", city: "", stars: "", region: "", meal: "", category: "", amenity: "" as string | string[] };
export type HotelCountryFilters = typeof emptyHotelFilters;

export function normalizeHotelText(value: string): string {
  return value.trim().toLocaleLowerCase("fa-IR").replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[\s\u200c]+/g, " ");
}

// Editorial values use pipe/newline/comma separators; do not infer facilities
// or meal plans from a hotel's name, rating or marketing summary.
export function hotelFilterTerms(value?: string | null): string[] {
  return [...new Set((value ?? "").split(/[|\n,،;؛]+/).map(term => term.trim()).filter(Boolean))];
}

export const hotelMealLabels: Record<string, string> = {
  RO: "بدون وعدهٔ غذایی (RO)", BB: "صبحانه (BB)", HB: "صبحانه و یک وعده (HB)",
  FB: "سه وعدهٔ غذایی (FB)", ALL: "همه وعده‌ها (ALL)", AI: "همه وعده‌ها (AI)",
  UALL: "اولترا آل‌اینکلوسیو (UALL)", UAI: "اولترا آل‌اینکلوسیو (UAI)",
  "24H ALL": "آل‌اینکلوسیو ۲۴ ساعته (24H ALL)",
};

export function hotelMealTerms(hotel: HotelFilterRecord): string[] {
  // The imported board basis is authoritative. Free-form dining descriptions
  // can describe restaurants; only explicit meal labels are filter choices.
  const explicitMeals = new Set(["صبحانه", "ناهار", "شام", "صبحانه و شام", "صبحانه و ناهار", "سه وعده غذایی", "بدون غذا"]);
  return [...new Set(hotelFilterTerms(hotel.serviceType || hotel.diningDescription)
    .map(term => hotelMealLabels[term.toUpperCase()] ? term.toUpperCase() : term)
    .filter(term => hotelMealLabels[term] || explicitMeals.has(term)))];
}

export function matchesHotelFilters(hotel: HotelFilterRecord, filters: HotelCountryFilters): boolean {
  const includes = (value: string | null | undefined, selected: string) => !selected || hotelFilterTerms(value).some(term => normalizeHotelText(term) === normalizeHotelText(selected));
  return normalizeHotelText(hotel.name).includes(normalizeHotelText(filters.name))
    && (!filters.city || hotel.destination.slug === filters.city)
    && (!filters.stars || hotel.starRating === Number(filters.stars))
    && (!filters.region || normalizeHotelText(hotel.region ?? "") === normalizeHotelText(filters.region))
    && (!filters.meal || hotelMealTerms(hotel).some(term => normalizeHotelText(term) === normalizeHotelText(filters.meal)))
    && includes(hotel.serviceCategory, filters.category)
    && (Array.isArray(filters.amenity) ? filters.amenity.every(amenity => includes(hotel.amenitiesDescription, amenity)) : includes(hotel.amenitiesDescription, filters.amenity));
}
