"use client";

import { TravelSearch, type InitialTravelSearch, type SearchOption, type TransportSearchOptions } from "./travel-search";

export function TransportSearchEditor({ kind, origins, destinations, initialSearch }: {
  kind: "bus" | "train";
  origins: SearchOption[];
  destinations: SearchOption[];
  initialSearch: InitialTravelSearch;
}) {
  const includeSelected = (options: SearchOption[], value: string) => value && !options.some(option => option.value === value)
    ? [...options, { label: value, value }] : options;
  const options = { origins: includeSelected(origins, initialSearch.origin), destinations: includeSelected(destinations, initialSearch.destination), routes: [] };
  const transport: TransportSearchOptions = { flight: options, bus: options, train: options };
  return <TravelSearch serviceType={kind} showServiceTabs={false} onServiceTypeChange={() => {}}
    destinations={destinations} departures={origins} transportOptions={transport} tourTransportOptions={transport}
    visaCountries={[]} initialSearch={initialSearch} />;
}
