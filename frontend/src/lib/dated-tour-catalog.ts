import { normalizeCountryName } from "@/lib/country-name";
import { toToman } from "@/lib/currency-conversion";
import { formatCurrency } from "@/lib/currency";
import { hasDetail } from "@/lib/has-detail";

export type Price = { amount: string; currencyCode: string };
type Hotel = {
  id: string;
  profileSlug?: string | null;
  profileImageIds?: number[];
  name: string;
  englishName?: string | null;
  region?: string | null;
  serviceLevel?: string | null;
  city?: { name: string; country: { name: string } } | null;
  facilities: { facility: { name: string } }[];
  latitude?: string | null;
  longitude?: string | null;
  address?: string | null;
  starRating?: number | null;
  sourceMainImage?: string | null;
  sourceGalleryImages?: string | null;
};
export type Leg = {
  originName: string;
  destinationName: string;
  departureAt?: string | null;
  arrivalAt?: string | null;
  carrierName: string;
  carrierLogoUrl?: string | null;
  serviceNumber: string;
};
export type Rate = {
  roomOfferId?: string;
  hotelId: string;
  kind: string;
  roomTypeName?: string | null;
  checkIn?: string | null;
  checkOut?: string | null;
  total: Price[];
  hotel: Price[];
  flight: Price[];
};
type Step = { title?: string | null; location?: string | null; description?: string | null; startTime?: string | null; stayDays?: number | null };
type ProfileDetails = {
  summary?: string | null;
  description?: string | null;
  services?: string | null;
  requiredDocuments?: string | null;
  refundRules?: string | null;
  installmentTerms?: string | null;
  itinerary?: Step[];
};
export type Departure = {
  resourceId: string;
  details?: ProfileDetails;
  includedServices?: string[];
  id: string;
  title: string;
  description?: string | null;
  startsOn: string | null;
  endsOn: string | null;
  publicSlug?: string;
  periodKey?: string | null;
  monthly?: { calendar: "GREGORIAN" | "PERSIAN"; months: number[] } | null;
  nights?: number | null;
  remainingCapacity: number | null;
  kind: "tour" | "floating-tour";
  outbound: Leg;
  returning?: Leg | null;
  hotels: Hotel[];
  rates: Rate[];
  previewOnly: boolean;
  salesStopped: boolean;
  bookingPublicationId?: string | null;
};
export type DestinationRef = { title: string; slug: string; country: string; city?: string | null; imageId?: number | null };
export type DatedRange = { id: string; departureDate: string | null; returnDate: string | null; periodLabel: string | null; nights: number | null; price: string | null; airline: string | null };

const clean = (text?: string | null) => hasDetail(text) ? text.trim() : null;
export const normalizePlace = (name?: string | null) =>
  normalizeCountryName(name).replace(/آ/g, "ا").replace(/[\s‌]+/gu, "").toLowerCase();

type MonthWindow = NonNullable<Departure["monthly"]>;
const monthNames = new Intl.DateTimeFormat("fa-IR-u-ca-gregory", { month: "long", timeZone: "UTC" });
const persianMonths = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
const calendarMonths = {
  PERSIAN: new Intl.DateTimeFormat("en-US-u-ca-persian", { month: "numeric", timeZone: "UTC" }),
  GREGORIAN: new Intl.DateTimeFormat("en-US-u-ca-gregory", { month: "numeric", timeZone: "UTC" }),
};

function publishedMonths(period: MonthWindow) {
  return [...new Set(period.months.filter(month => Number.isInteger(month) && month >= 1 && month <= 12))];
}

export function travelMonths(period?: MonthWindow | null) {
  if (!period) return null;
  return publishedMonths(period).map(month => period.calendar === "PERSIAN"
    ? persianMonths[month - 1] : monthNames.format(Date.UTC(2000, month - 1, 1))).join("، ") || null;
}

// A month is a search window, not a confirmed departure or a calendar day.
export function matchesTravelMonths(period: MonthWindow, from: string, to: string) {
  if (!from && !to) return true;
  const start = Date.parse(from || to);
  const end = Date.parse(to || from);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return false;
  const months = publishedMonths(period);
  if (end - start >= 366 * 86400000) return months.length > 0;
  const formatter = calendarMonths[period.calendar];
  // Every calendar month spans at least 28 days. Include both boundaries.
  for (let time = start; time < end; time += 27 * 86400000) {
    if (months.includes(Number(formatter.format(time)))) return true;
  }
  return months.includes(Number(formatter.format(end)));
}

export function departureToken(tour: Departure) {
  return clean(tour.publicSlug) ?? tour.id;
}

export function departureProductKey(tour: Departure) {
  // ERP can publish each departure under a separate resource. Keep the
  // booking identity on the individual schedule rows.
  const title = normalizePlace(tour.title);
  const origin = normalizePlace(tour.outbound.originName);
  const destination = normalizePlace(tour.outbound.destinationName);
  if (tour.kind === "tour" && title && origin && destination && tour.hotels.length) {
    return JSON.stringify([tour.kind, title, origin, destination, tour.previewOnly]);
  }
  return JSON.stringify([tour.kind, tour.resourceId, tour.previewOnly]);
}

export function findDeparture(items: Departure[], token: string) {
  let slug = token;
  try {
    slug = decodeURIComponent(token);
  } catch {
    return undefined;
  }
  const exact = items.find(item => item.id === slug || departureToken(item) === slug);
  if (exact) return exact;
  // Some proxies normalize the Persian prefix and repeated hyphens.
  const suffix = slug.match(/-([a-f0-9]{16})$/i)?.[1];
  return suffix ? items.find(item => item.publicSlug?.endsWith("--" + suffix)) : undefined;
}

// The return flight can leave the morning after hotel checkout.
// Only use a single agreed hotel window, never add up room alternatives.
function pricedStayNights(rows: readonly { checkIn?: string | null; checkOut?: string | null }[]) {
  let window: string | undefined;
  let nights: number | undefined;
  for (const { checkIn, checkOut } of rows) {
    if (!checkIn || !checkOut) continue;
    const key = checkIn + "/" + checkOut;
    if (window === key) continue;
    if (window) return undefined;
    window = key;
    nights = (Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000;
    if (!Number.isInteger(nights) || nights <= 0) return undefined;
  }
  return nights;
}

export function stayNights(tour: Departure) {
  const hotelNights = tour.kind === "tour" ? pricedStayNights(tour.rates) : tour.nights;
  if (hotelNights != null && Number.isInteger(hotelNights) && hotelNights >= 0) return hotelNights;
  const count = tour.startsOn && tour.endsOn
    ? (Date.parse(tour.endsOn) - Date.parse(tour.startsOn)) / 86400000 : tour.nights;
  return count != null && Number.isInteger(count) && count >= 0 ? count : null;
}

export function hotelImages(hotel: Hotel) {
  const images = new Set<string>();
  for (const id of hotel.profileImageIds ?? []) {
    if (Number.isSafeInteger(id) && id > 0) images.add(`/backend-gateway/media/${id}`);
  }
  // Prefer locally published assets, with the same trusted image origins as
  // the public site. Never proxy arbitrary URLs supplied by a catalogue.
  if (images.size > 1) return [...images];
  const sources = [hotel.sourceMainImage, ...(hotel.sourceGalleryImages || "").split("|")];
  for (const source of sources) {
    const value = clean(source);
    if (!value) continue;
    if (/^\/(?:backend-gateway|api\/v1)\/media\/\d+$/.test(value)) {
      images.add(value.replace("/api/v1/", "/backend-gateway/"));
      continue;
    }
    const base = "https://avinaofficial.ir/";
    if (!URL.canParse(value, base)) continue;
    const url = new URL(value, base);
    if (url.protocol !== "https:" || url.username || url.password) continue;
    if (["jahanbastan.ir", "www.jahanbastan.ir"].includes(url.host)) {
      if (/^\/(backend-gateway|api\/v1)\/media\/\d+$/.test(url.pathname)) {
        images.add(url.pathname.replace("/api/v1/", "/backend-gateway/"));
      }
    } else if (["avinaofficial.ir", "www.adalyahotels.com"].includes(url.host)) {
      images.add(url.href);
    }
    if (images.size === 7) break;
  }
  return [...images];
}

export function offersInstallments(tour: Departure) {
  const terms = clean(tour.details?.installmentTerms);
  return !!terms && !/(?:ندارد|غیرفعال|امکان‌?پذیر نیست|فقط نقدی|^no$|^false$)/i.test(terms);
}

export function sellable(tour: Departure) {
  return !tour.previewOnly && !tour.salesStopped && (tour.remainingCapacity === null || tour.remainingCapacity > 0);
}

export function validPrice(parts: Price[]) {
  return parts.length > 0 && parts.every(p => /^\d+(?:\.\d+)?$/.test(p.amount.trim()) && Number.isFinite(Number(p.amount))
    && Number(p.amount) >= 0 && /^[a-z]{3,5}$/i.test(p.currencyCode));
}

function formatTourAmount(amount: string, currency: string) {
  if (currency.toUpperCase() === "IRR") {
    const toman = toToman(amount, currency, {});
    if (toman !== null) return formatCurrency(toman, "IRT");
  }
  return formatCurrency(amount, currency);
}

export const priceText = (prices: Price[]) => prices.map(p => formatTourAmount(p.amount, p.currencyCode)).join(" + ");

// Only compare like-for-like offers. With a fixed flight supplement the
// cheapest hotel in each currency can be shown without inventing an FX rate.
function mixedFareMinima(offers: Price[][]) {
  const local = offers[0]?.find(p => p.currencyCode === "IRR");
  if (!local) return null;
  const minima = new Map<string, Price>();
  for (const offer of offers) {
    const foreign = offer.find(p => p.currencyCode !== "IRR");
    if (offer.length !== 2 || !foreign || !offer.some(p => p.currencyCode === "IRR" && p.amount === local.amount)) return null;
    const previous = minima.get(foreign.currencyCode);
    if (!previous || Number(foreign.amount) < Number(previous.amount)) minima.set(foreign.currencyCode, foreign);
  }
  const options = [...minima.values()].sort((a, b) => a.currencyCode.localeCompare(b.currencyCode));
  const alternatives = options.map(p => formatTourAmount(p.amount, p.currencyCode)).join(" یا ");
  return {
    label: (options.length > 1 ? "(" + alternatives + ")" : alternatives) + " + " + formatTourAmount(local.amount, local.currencyCode),
  };
}

// A package can be a sum of currencies. Never choose a cheap component of
// another room or order incomparable currencies as though they were the same.
export function startingPrice(departures: Departure[]) {
  const rates = departures.filter(sellable).flatMap(d => d.rates.filter(r =>
    (r.kind !== "double" || d.remainingCapacity === null || d.remainingCapacity >= 2) && validPrice(r.total)));
  const doubles = rates.filter(rate => rate.kind === "double");
  const offers = (doubles.length ? doubles : rates.filter(rate => rate.kind === "single")).map(r => r.total);
  const currency = offers[0]?.[0]?.currencyCode;
  if (currency && offers.every(parts => parts.length === 1 && parts[0].currencyCode === currency)) {
    const priceAmount = String(offers.reduce((lowest, parts) => Math.min(lowest, Number(parts[0].amount)), Infinity));
    return { priceAmount, currency, displayPrice: formatTourAmount(priceAmount, currency) };
  }
  const minima = offers.length > 1 ? mixedFareMinima(offers) : null;
  if (minima) return { priceAmount: null, currency: null, displayPrice: minima.label };
  const texts = new Set(offers.map(priceText));
  return { priceAmount: null, currency: null, displayPrice: texts.size === 1 ? priceText(offers[0]) : null };
}

export function tourPlaces(tour: Departure, destinations: readonly DestinationRef[]) {
  const places = new Map<string, DestinationRef>();
  const add = (name: string, country = "") => {
    const title = clean(name);
    if (!title) return;
    const key = normalizePlace(title);
    const matches = destinations.filter(d => (!country || normalizePlace(country) === normalizePlace(d.country))
      && (normalizePlace(d.title) === key || normalizePlace(d.city) === key));
    const city = matches.length === 1 ? matches[0] : null;
    const place = city ?? { title, slug: title, country: normalizeCountryName(country) };
    places.set(`${normalizePlace(place.country)}:${normalizePlace(place.title)}`, place);
  };
  // Floating packages may use an airport name for the flight endpoint.
  // Prefer known hotel cities and still expose the inbound city if distinct.
  for (const hotel of tour.hotels) if (hotel.city) add(hotel.city.name, hotel.city.country.name);
  const city = tour.outbound.destinationName;
  if (!places.size || destinations.some(d => normalizePlace(d.title) === normalizePlace(city))) add(city);
  return [...places.values()];
}

export function dateKey(tour: Departure) {
  const leg = (item?: Leg | null) => item && [item.originName, item.destinationName, item.carrierName, item.departureAt, item.arrivalAt, item.serviceNumber];
  return JSON.stringify([tour.kind, tour.resourceId, tour.startsOn, tour.endsOn, tour.periodKey, tour.monthly, tour.nights,
    leg(tour.outbound), leg(tour.returning),
    tour.previewOnly, tour.salesStopped, tour.remainingCapacity, tour.bookingPublicationId]);
}

// A floating departure has one public row per room. Collapse only rows of the
// same itinerary and publication. Keep the opaque public id for each link.
export function departureSchedule(items: Departure[]) {
  const groups = new Map<string, Departure[]>();
  for (const item of items) {
    const key = dateKey(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return [...groups.values()].map(group => group.length === 1 ? group[0] : {
    ...group[0],
    hotels: [...new Map(group.flatMap(d => d.hotels).map(hotel => [hotel.id, hotel])).values()],
    rates: group.flatMap(d => d.rates.map(rate => ({ ...rate, roomOfferId: d.id }))),
  }).sort((a, b) => (a.startsOn ?? "9999").localeCompare(b.startsOn ?? "9999"));
}

export function datedTourCards(items: Departure[], destinations: readonly DestinationRef[] = []) {
  const products = new Map<string, Departure[]>();
  for (const item of items) {
    if (item.previewOnly) continue;
    const key = departureProductKey(item);
    const group = products.get(key);
    if (group) group.push(item);
    else products.set(key, [item]);
  }
  return [...products.values()].map(product => {
    const schedule = departureSchedule(product);
    const first = schedule.find(sellable) ?? schedule[0];
    const cities = new Map<string, DestinationRef>();
    for (const tour of [first, ...schedule]) {
      for (const place of tourPlaces(tour, destinations)) cities.set(place.slug, place);
    }
    const routeDestinations = [...cities.values()];
    const destination = routeDestinations[0] ?? null;
    const departureDate = first.startsOn?.slice(0, 10) ?? null;
    const returnDate = first.endsOn?.slice(0, 10) ?? null;
    const nights = stayNights(first);
    const datedRanges: DatedRange[] = schedule.map(tour => ({
      id: departureToken(tour),
      departureDate: tour.startsOn?.slice(0, 10) ?? null,
      returnDate: tour.endsOn?.slice(0, 10) ?? null,
      periodLabel: travelMonths(tour.monthly),
      nights: stayNights(tour),
      price: startingPrice([tour]).displayPrice,
      airline: clean(tour.outbound.carrierName),
    }));
    return {
      id: first.id,
      slug: `departures/${encodeURIComponent(departureToken(first))}`,
      title: first.title,
      summary: clean(first.details?.summary) ?? clean(first.description) ?? clean(first.details?.description),
      imageId: destination?.imageId ?? null,
      imageUrl: first.hotels.flatMap(hotelImages)[0],
      destination, routeDestinations,
      durationDays: nights !== null ? nights + 1 : null,
      departureDate, returnDate, datedRanges, periodLabel: travelMonths(first.monthly),
      origin: first.outbound.originName,
      ...startingPrice(schedule),
      airlineName: clean(first.outbound.carrierName),
      transportation: "پرواز", hotelName: first.hotels[0]?.name ?? null,
      tourType: null, hotel: null, badgeLabel: null, isFeatured: false,
      isDirectFlight: false, isLastMinute: false, isHomeRecommended: false,
      isInstallmentAvailable: offersInstallments(first),
    };
  });
}

type Option = { label: string; value: string };
export function withTourOptions(options: readonly Option[], additions: readonly Option[]) {
  const unique = new Map(options.map(o => [o.value, o]));
  const labels = new Set(options.map(o => normalizePlace(o.label)));
  for (const option of additions) {
    const key = normalizePlace(option.label);
    if (!key || unique.has(option.value) || labels.has(key)) continue;
    labels.add(key);
    unique.set(option.value, option);
  }
  return [...unique.values()];
}
