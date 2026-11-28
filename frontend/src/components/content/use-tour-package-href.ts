"use client";

import { useEffect, useState } from "react";

export function useTourPackageHref(href?: string, initialDepartureId?: number) {
  const [departureId, setDepartureId] = useState(initialDepartureId);

  useEffect(() => {
    function onDeparture(event: Event) {
      const id = (event as CustomEvent<{ departureId?: number }>).detail?.departureId;
      if (id) setDepartureId(id);
    }
    window.addEventListener("tour-departure-selected", onDeparture);
    window.addEventListener("tour-hotels-duration-selected", onDeparture);
    return () => {
      window.removeEventListener("tour-departure-selected", onDeparture);
      window.removeEventListener("tour-hotels-duration-selected", onDeparture);
    };
  }, []);

  return href && departureId ? `${href}?departureId=${departureId}` : href;
}
