export function normalizeSearchText(value: string) {
  return value.trim().toLocaleLowerCase("fa-IR").replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/آ/g, "ا").replace(/\s+/g, " ");
}

export type TourSearchDates = {
  from: string;
  to: string;
  mode: "travel" | "departure-range";
  passengers: number;
};

export function matchesTourDates(start: string | null, end: string | null, search: TourSearchDates) {
  if (!search.from && !search.to) return true;
  if (!start) return false;
  return search.mode === "travel"
    ? (!search.from || start === search.from) && (!search.to || end === search.to)
    : (!search.from || start >= search.from) && (!search.to || start <= search.to);
}

export function hasPassengerCapacity(capacity: number | null | undefined, passengers: number) {
  return capacity == null || capacity >= passengers;
}
