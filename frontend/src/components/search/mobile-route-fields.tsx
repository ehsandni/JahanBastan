"use client";

import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { TravelSearchIcon } from "./travel-search-icon";
import type { SearchOption, ServiceType } from "./travel-search";
import { normalizeSearchText } from "@/lib/travel-search";

type Props = {
  service: ServiceType;
  origins: SearchOption[];
  destinations: SearchOption[];
  origin: string;
  destination: string;
  onOrigin: (value: string) => void;
  onDestination: (value: string) => void;
  advance: () => void;
};

export function MobileRouteFields({ service, origins, destinations, origin, destination, onOrigin, onDestination, advance }: Props) {
  const single = service === "hotel" || service === "visa";
  const [step, setStep] = useState<"origin" | "destination" | null>(null);
  const [query, setQuery] = useState("");
  const destinationTitle = service === "hotel" ? "شهر محل اقامت" : service === "visa" ? "کشور مقصد" : "مقصد";
  const title = step === "origin" ? "مبدأ" : destinationTitle;
  const options = step === "origin" ? origins : destinations;
  const filtered = options.filter(option => option.value && normalizeSearchText(option.label).includes(normalizeSearchText(query)));

  function open(next: typeof step) {
    setQuery("");
    setStep(next);
  }
  function choose(value: string) {
    if (step === "origin") {
      onOrigin(value);
      open("destination");
    } else {
      onDestination(value);
      open(null);
      advance();
    }
  }

  return <><div className="mobile-route-heading" hidden={!origin && !destination}>{single ? (service === "hotel" ? "مقصد هتل" : "کشور مقصد") : "مسیر " + ({ tour: "تور", flight: "هواپیما", bus: "اتوبوس", train: "قطار" }[service])}</div><div className="mobile-route-fields">
    {!single && <input type="hidden" name="departure" value={origin} />}
    <input type="hidden" name={service === "hotel" ? "hotelQuery" : service === "visa" ? "country" : "destination"} value={destination} />
    {!single && <button data-location="origin" type="button" aria-haspopup="dialog" onClick={() => open("origin")}><TravelSearchIcon icon="location" width={16} height={16} /><span>{origin && <small>مبدأ</small>}{origins.find(o => o.value === origin)?.label || origin || "مبدأ"}</span></button>}
    {!single && service !== "tour" && <button className="mobile-route-swap" type="button" aria-label="جابه‌جایی مبدأ و مقصد" onClick={() => {
      const previousDestination = destinations.find(option => option.value === destination)?.label;
      const previousOrigin = origins.find(option => option.value === origin)?.label;
      onOrigin(origins.find(option => option.label === previousDestination)?.value ?? destination);
      onDestination(destinations.find(option => option.label === previousOrigin)?.value ?? origin);
    }}>⇅</button>}
    <button data-location="destination" type="button" aria-haspopup="dialog" onClick={() => open("destination")}><TravelSearchIcon icon="location" width={16} height={16} /><span>{destination && <small>{destinationTitle}</small>}{destinations.find(o => o.value === destination)?.label || destination || (service === "hotel" ? "مقصد هتل" : destinationTitle)}</span></button>
    <Dialog className="location-picker-sheet" open={step !== null} title={title} onClose={() => open(null)}>
      {step && <div className="mobile-location-options">
        <p className="location-picker-prompt">{service === "visa" ? "نام کشور مقصد را جست‌وجو کنید." : step === "origin" ? "نام شهر مبدأ را جست‌وجو کنید." : "نام شهر مقصد را جست‌وجو کنید."}</p><div className="location-picker-search"><TravelSearchIcon icon="search" width={20} height={20} /><input type="search" aria-label={title} placeholder={"جست‌وجوی " + (step === "origin" ? "مبدأ" : destinationTitle)} value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }} /></div><h3>{query.trim() ? "نتایج جست‌وجو" : service === "visa" ? "کشورهای مقصد" : "شهرهای پرجست‌وجو"}</h3>
        {service === "hotel" && query.trim() && <button type="button" onClick={() => choose(query.trim())}>جست‌وجوی «{query.trim()}»</button>}
        <button type="button" onClick={() => { (step === "origin" ? onOrigin : onDestination)(""); open(null); }}>{step === "origin" ? "همهٔ مبدأها" : service === "visa" ? "همهٔ کشورها" : service === "hotel" ? "همهٔ هتل‌ها" : "همهٔ مقصدها"}</button>
        {filtered.map(option => <button key={option.value} type="button" onClick={() => choose(option.value)}><TravelSearchIcon icon="location" width={20} height={20} /><span>{option.label}</span>{option.value === (step === "origin" ? origin : destination) && <span aria-hidden="true">✓</span>}</button>)}
        {!filtered.length && service !== "hotel" && <p role="status">موردی پیدا نشد.</p>}
      </div>}
    </Dialog>
  </div></>;
}
