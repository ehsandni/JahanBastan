"use client";

import { TravelSearch, type SearchOption, type TransportSearchOptions } from "./travel-search";

export function FlightSearchEditor({ origins, destinations, initialSearch }: {
  origins: SearchOption[];
  destinations: SearchOption[];
  initialSearch: { origin: string; destination: string; departureFrom: string; departureTo: string; tripType: "one_way" | "round_trip"; adults: number; children: number; infants: number };
}) {
  const options = { origins, destinations, routes: [] };
  const transportOptions: TransportSearchOptions = { flight: options, train: options, bus: options };
  return <TravelSearch serviceType="flight" onServiceTypeChange={() => {}} destinations={destinations} departures={origins} transportOptions={transportOptions} tourTransportOptions={transportOptions} visaCountries={[]} initialSearch={initialSearch} />;
}
