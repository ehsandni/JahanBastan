"use client";

import { TravelSearch, type InitialTravelSearch, type SearchOption, type TransportSearchOptions } from "./travel-search";

export function HotelSearchEditor({ destinations, initialSearch }: { destinations: SearchOption[]; initialSearch: InitialTravelSearch }) {
  const empty = { origins: [], destinations: [], routes: [] };
  const transport: TransportSearchOptions = { flight: empty, bus: empty, train: empty };
  return <TravelSearch initialPhone serviceType="hotel" showServiceTabs={false} onServiceTypeChange={() => {}}
    destinations={destinations} departures={[]} transportOptions={transport} tourTransportOptions={transport}
    visaCountries={[]} initialSearch={initialSearch} />;
}
