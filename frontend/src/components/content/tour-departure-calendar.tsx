"use client";

import { type ReactNode, useEffect, useState } from "react";

import { isTourDepartureBookable, type TourDepartureAvailability } from "@/lib/tour-departure-availability";
import mobileStyles from "./tour-mobile-detail.module.css";

export type TourDepartureCalendarItem = TourDepartureAvailability & {
  id: number | string;
  label: string;
  departureDate: string | null;
  flightDetails?: ReactNode;
};

export function TourDepartureCalendar({ departures, initialDepartureId }: {
  departures: TourDepartureCalendarItem[];
  initialDepartureId?: number | string;
}) {
  const [selectedId, setSelectedId] = useState(initialDepartureId);
  const dates = [...departures].filter(item => item.departureDate || item.flightDetails)
    .sort((a, b) => (a.departureDate ?? "").localeCompare(b.departureDate ?? ""));
  const selected = selectedId === undefined
    ? dates.find(isTourDepartureBookable) ?? dates[0]
    : dates.find(item => item.id === selectedId);

  useEffect(() => {
    const sync = (event: Event) => setSelectedId((event as CustomEvent<{ departureId: number }>).detail.departureId);
    window.addEventListener("tour-hotels-duration-selected", sync);
    return () => window.removeEventListener("tour-hotels-duration-selected", sync);
  }, []);

  return (
    <section className="mx-auto w-full max-w-[48rem] scroll-mt-24 sm:rounded-2xl sm:border sm:border-border sm:bg-white sm:p-4" id="tour-dates" aria-label="اطلاعات پرواز">
      <div className={mobileStyles.hotelHeading}><h2>اطلاعات پرواز</h2></div>
      {selected?.flightDetails ?? <p className="text-sm text-muted">اطلاعات پرواز برای این نوبت هنوز ثبت نشده است.</p>}
    </section>
  );
}
