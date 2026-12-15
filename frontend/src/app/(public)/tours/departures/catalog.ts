import { apiGet } from "@/lib/api/client";
import { loadAllPages, loadArrayPages } from "@/lib/api/load-all-pages";
import type { Departure, DestinationRef } from "@/lib/dated-tour-catalog";

export function getDepartures() {
  return loadArrayPages<Departure>((offset, limit) =>
    apiGet(`/erp/dated-tours?limit=${limit}&offset=${offset}`, { cache: "no-store" }));
}

export function getTourDestinations<T extends DestinationRef = DestinationRef>() {
  return loadAllPages<T>((offset, limit) =>
    apiGet(`/destinations?pageSize=${limit}&offset=${offset}`, { cache: "no-store" }));
}
