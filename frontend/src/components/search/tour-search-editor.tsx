"use client";

import { TravelSearch, type InitialTravelSearch, type SearchOption, type TransportSearchOptions } from "./travel-search";

export function TourSearchEditor({ origins, destinations, initialSearch }: {
  origins: SearchOption[];
  destinations: SearchOption[];
  initialSearch: InitialTravelSearch;
}) {
  const routes = { origins: [], destinations: [], routes: [] };
  const transport: TransportSearchOptions = { flight: routes, bus: routes, train: routes };
  return <TravelSearch serviceType="tour" showServiceTabs={false} onServiceTypeChange={() => {}}
    destinations={destinations} departures={origins} transportOptions={transport} tourTransportOptions={transport}
    visaCountries={[]} initialSearch={initialSearch} />;
}
