import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import * as jsx from "react/jsx-runtime";
import * as react from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

function load(path, imports = {}) {
  const source = readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  });
  const compiled = { exports: {} };
  const require = name => {
    if (name === "react/jsx-runtime") return jsx;
    if (name === "react") return react;
    if (name.endsWith(".module.css")) return { default: new Proxy({}, { get: (_, key) => key }) };
    if (name in imports) return imports[name];
    throw new Error(`Unexpected import ${name} in ${path}`);
  };
  runInNewContext(outputText, { module: compiled, exports: compiled.exports, require, URL, URLSearchParams });
  return compiled.exports;
}

const common = {
  "@/lib/country-name": load("lib/country-name.ts"),
  "@/lib/currency": load("lib/currency.ts"),
  "@/lib/has-detail": load("lib/has-detail.ts"),
};
common["@/lib/currency-conversion"] = load("lib/currency-conversion.ts", common);
const catalog = load("lib/dated-tour-catalog.ts", common);
const imports = { ...common, "@/lib/dated-tour-catalog": catalog };
const details = load("lib/dated-tour-details.ts", imports);
const { datedHotelOffers } = load("lib/dated-hotel-offers.ts", {
  ...imports, "@/lib/currency-conversion": load("lib/currency-conversion.ts", common),
});
const hotel = {
  id: "hotel-1", name: "Izmir hotel", city: { name: "ازمیر", country: { name: "ترکیه" } },
  facilities: [], profileSlug: "izmir-hotel", profileImageIds: [9, 8, 9],
};
const city = { title: "ازمیر", slug: "izmir", country: "ترکیه", imageId: 7 };
const cost = (amount, currencyCode = "IRR") => ({ amount: String(amount), currencyCode });
function rate(kind, total, room = "Standard") {
  return { kind, total, hotelId: hotel.id, roomTypeName: room, hotel: [], flight: [] };
}
function departure(overrides = {}) {
  return {
    id: "slot-a", resourceId: "izmir-1", kind: "floating-tour", title: "تور ازمیر",
    startsOn: "2030-01-02", endsOn: "2030-01-06", previewOnly: false, salesStopped: false,
    outbound: { originName: "تهران", destinationName: "فرودگاه ازمیر", serviceNumber: "123",
      carrierName: "Air", departureAt: "2030-01-01T22:30:00Z", arrivalAt: "2030-01-02T00:30:00Z" },
    hotels: [hotel], rates: [rate("double", [cost(1000)])], remainingCapacity: null,
    ...overrides,
  };
}

test("date rows are not products: room variants share one country card and the right itinerary link", () => {
  const cards = catalog.datedTourCards([
    departure(), departure({ id: "slot-b", rates: [rate("single", [cost(3200)])] }),
    departure({ id: "slot-c", startsOn: "2030-01-12", endsOn: "2030-01-16" }),
    departure({ id: "private", resourceId: "secret", previewOnly: true }),
  ], [city]);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].durationDays, 5);
  assert.equal(cards[0].destination.slug, city.slug);
  assert.equal(cards[0].imageUrl, "/backend-gateway/media/9");
  assert.deepEqual(Array.from(cards[0].datedRanges, range => range.id), ["slot-a", "slot-c"]);
  assert.equal(cards[0].slug, "departures/slot-a");
  assert.equal(catalog.departureSchedule([departure(), departure({ id: "b", outbound: {
    ...departure().outbound, serviceNumber: "124",
  } })]).length, 2);
});

test("hotel links and photos stay on published assets or known image origins", () => {
  assert.deepEqual([...catalog.hotelImages(hotel)], ["/backend-gateway/media/9", "/backend-gateway/media/8"]);
  const sources = catalog.hotelImages({
    sourceMainImage: "https://jahanbastan.ir/backend-gateway/media/42",
    sourceGalleryImages: "/uploads/photo.jpg|https://elsewhere.test/photo.jpg|javascript:alert(1)|http://avinaofficial.ir/x",
  });
  assert.deepEqual([...sources], ["/backend-gateway/media/42", "https://avinaofficial.ir/uploads/photo.jpg"]);
});

test("rates never borrow amounts from a different room, cut off part of a price or sell a closed tour", () => {
  const mixed = [cost(9000), cost(45, "EUR")];
  const rooms = [
    rate("double", mixed), rate("childWithBed", [cost(23, "EUR")]),
    rate("double", [cost(14000)], "Garden"), rate("single", [cost("bad")], "Garden"),
  ];
  const item = departure({ rates: rooms });
  const offers = datedHotelOffers(item, { eurToIrt: 100 });
  assert.equal(offers.length, 2);
  assert.equal(offers[0].total, 1400);
  assert.equal(offers[0].byKind.has("childWithBed"), false);
  assert.equal(offers[0].byKind.has("single"), false);
  assert.equal(offers[1].total, 5400);
  assert.equal(catalog.startingPrice([item]).displayPrice, null);
  const only = catalog.startingPrice([departure({ rates: [rooms[0]] })]);
  assert.match(only.displayPrice, /تومان.*\+.*€/);
  for (const flags of [{ previewOnly: true }, { salesStopped: true }, { remainingCapacity: 0 }]) {
    const locked = departure(flags);
    assert.equal(catalog.sellable(locked), false);
    assert.equal(catalog.startingPrice([locked]).displayPrice, null);
  }
  assert.equal(catalog.startingPrice([departure({ remainingCapacity: 1 })]).displayPrice, null);
  assert.equal(catalog.startingPrice([departure({ rates: [rate("double", [cost(12), cost("bad")])] })]).displayPrice, null);
});

test("Tehran day, leg duration, itinerary, missing fields and duplicate services use the site view model", () => {
  const item = departure({ details: {
    services: "بیمه\nترانسفر", installmentTerms: "ندارد", requiredDocuments: "اعلام نشده",
    itinerary: [{ title: "اقامت", stayDays: 2 }, { title: "بازگشت" }],
  }, includedServices: ["بیمه", "—"] });
  const [leg] = details.datedTourFlights(item);
  assert.equal(leg.date, "2030-01-02");
  assert.equal(leg.departureTime, "02:00");
  assert.equal(leg.durationMinutes, 120);
  const view = details.datedTourContent(item);
  assert.deepEqual([...view.included], ["بیمه", "ترانسفر"]);
  assert.equal(view.item.itineraryDays[1].dayNumber, 3);
  assert.equal(view.item.requiredDocuments, null);
  assert.equal(view.item.isInstallmentAvailable, false);
});

test("responsive rate grid retains age labels and bounds seat-based capacity separately from rooms", () => {
  const controls = load("components/content/tour-hotel-controls.tsx", {
    ...common, "@/components/ui/site-select": {},
    "./tour-room-rates": load("components/content/tour-room-rates.tsx"),
  });
  const { emptySelection, rooms, adjustRoom, TourRateGrid } = controls;
  const double = adjustRoom(emptySelection, "double", 1, null, 3);
  assert.equal(adjustRoom(double, "double", 1, null, 3), double);
  const family = adjustRoom(double, "childWithBed", 1, null, 3);
  assert.equal(family.childWithBed, 1);
  assert.equal(adjustRoom(family, "single", 1, null, 3), family);
  assert.equal(adjustRoom(family, "double", -1, null, 3).childWithBed, 0);
  const markup = renderToStaticMarkup(jsx.jsx(TourRateGrid, {
    showRooms: rooms, availableRooms: rooms, selection: emptySelection, capacity: null,
    renderPrice: () => "۱۰۰ تومان", onChange: () => {},
  }));
  for (const label of ["کودک با تخت (۶ تا ۱۲ سال)", "کودک بدون تخت (۲ تا ۶ سال)", "نوزاد (زیر ۲ سال)"]) {
    assert.ok(markup.includes(label));
  }
  assert.match(markup, /مشاهده قیمت و انتخاب مسافر/);
});

test("flight discovery has the same search URL and Persian cabin labels for either source", () => {
  const { flightCabinLabel, flightSearchHref } = load("lib/flight-presentation.ts", common);
  assert.equal(flightCabinLabel("economy"), flightCabinLabel("ECONOMY"));
  assert.equal(flightCabinLabel("premium_economy"), "پریمیوم اکونومی");
  assert.equal(flightCabinLabel("اعلام نشده"), null);
  const search = new URL(flightSearchHref("تهران", "کیش", "2030-01-02", false, "2030-01-07"), "https://site.test");
  assert.equal(search.pathname, "/services/flights/");
  assert.equal(search.searchParams.get("destination"), "کیش");
  assert.equal(search.searchParams.get("tripType"), "one_way");
  assert.equal(search.searchParams.has("departureTo"), false);
  assert.match(flightSearchHref("A", "B", "2030-01-02", true, "2030-01-07"), /departureTo=2030-01-07/);
});

test("the public directory consumes all pages and never reuses a previous price on failure", async () => {
  const calls = [];
  const { getDepartures, getTourDestinations } = load("app/(public)/tours/departures/catalog.ts", {
    "@/lib/api/load-all-pages": load("lib/api/load-all-pages.ts"),
    "@/lib/api/client": { apiGet: async (path, init) => {
      assert.equal(init.cache, "no-store");
      calls.push(path);
      const n = new URL(path, "https://site.test").searchParams;
      const offset = Number(n.get("offset"));
      if (path.startsWith("/destinations")) return { total: 101, offset, limit: 100, items: offset ? [city] : Array(100).fill(city) };
      if (calls.length > 4) throw Error("offline");
      return offset ? [departure()] : Array(100).fill(departure());
    } },
  });
  assert.equal((await getDepartures()).length, 101);
  assert.equal((await getTourDestinations()).length, 101);
  await assert.rejects(getDepartures(), /offline/);
});

test("month-only inventory stays discoverable without inventing dates or merging distinct schedules", () => {
  const monthly = { calendar: "PERSIAN", months: [1, 1, 2, 13] };
  const spring = departure({ monthly, startsOn: null, endsOn: null, nights: 5, publicSlug: "izmir-spring" });
  const winter = departure({ ...spring, id: "slot-b", publicSlug: "izmir-winter", monthly: { calendar: "GREGORIAN", months: [12] } });
  const cards = catalog.datedTourCards([spring, winter], [city]);
  assert.equal(cards[0].datedRanges.length, 2);
  assert.equal(cards[0].durationDays, 6);
  assert.equal(cards[0].departureDate, null);
  assert.equal(cards[0].periodLabel, "فروردین، اردیبهشت");
  assert.equal(cards[0].datedRanges[0].id, "izmir-spring");
  assert.equal(cards[0].slug, "departures/izmir-spring");
  assert.equal(catalog.matchesTravelMonths(monthly, "2030-03-19", "2030-06-22"), true);
  assert.equal(catalog.matchesTravelMonths(monthly, "2030-07-12", "2030-07-18"), false);
  assert.equal(catalog.matchesTravelMonths(winter.monthly, "2030-12-01", "2030-12-04"), true);
});

test("identically named rooms in separate publications never share passenger prices", () => {
  const [tour] = catalog.departureSchedule([
    departure({ rates: [rate("double", [cost(300)])] }),
    departure({ id: "slot-b", rates: [rate("childWithBed", [cost(30)]), rate("double", [cost(400)])] }),
  ]);
  const offers = datedHotelOffers(tour, {});
  assert.equal(offers.length, 2);
  assert.equal(offers[0].byKind.has("childWithBed"), false);
  assert.equal(offers[1].byKind.get("childWithBed")[0].amount, "30");
});

test("early return keeps flight date but shows priced nights per departure", () => {
  const slot = departure({
    kind: "tour", startsOn: "2030-01-04", endsOn: "2030-01-11",
    rates: ["double", "single"].map(kind => ({
      ...rate(kind, [cost(1000)]), checkIn: "2030-01-04", checkOut: "2030-01-10",
    })),
  });
  assert.equal(catalog.stayNights(slot), 6);
  assert.equal(catalog.stayNights({ ...slot, rates: [] }), 7);
  assert.equal(catalog.stayNights({ ...slot, rates: [slot.rates[0], { ...slot.rates[1], checkOut: "2030-01-07" }] }), 7);
  assert.equal(catalog.stayNights(departure({ nights: 3 })), 3);
  assert.equal(catalog.datedTourCards([slot], [city])[0].durationDays, 7);
  assert.equal(slot.endsOn, "2030-01-11");
});

test("mixed currency departures show per-currency adult minima with the same flight once", () => {
  const flight = cost(559000000);
  const slot = departure({ rates: [
    rate("double", [flight, cost(150, "USD")]), rate("double", [cost(270, "EUR"), flight]),
    rate("double", [flight, cost(310, "EUR")]), rate("childWithBed", [flight, cost(1, "EUR")]),
  ] });
  const price = catalog.startingPrice([slot]);
  assert.match(price.displayPrice, /۲۷۰.*یا.*۱۵۰.*۵۵٬۹۰۰٬۰۰۰/);
  assert.equal(price.priceAmount, null);
  assert.equal(catalog.startingPrice([{ ...slot, rates: [...slot.rates, rate("double", [cost(1), cost(12, "USD")])] }]).displayPrice, null);
});
