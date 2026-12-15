"use client";

import { useRouter } from "next/navigation";
import { SiteSelect } from "@/components/ui/site-select";
import { formatPersianDate } from "@/lib/persian-date";

type DateChoice = { id: string; start: string | null; end: string | null; months: string | null; nights: number | null; carrier: string; time?: string | null; hasHotels: boolean };

export function AvinaDeparturePicker({ dates, selected, mobile }: {
  dates: DateChoice[];
  selected: string;
  mobile?: boolean;
}) {
  const router = useRouter();
  const periods = new Map<string, number>();
  for (const { start, end } of dates) {
    const key = start + ":" + end;
    periods.set(key, (periods.get(key) ?? 0) + 1);
  }
  const options = dates.map(date => {
    const start = date.start ? formatPersianDate(date.start).split(" ").slice(0, 2).join(" ") : date.months;
    const duration = date.nights !== null ? date.nights.toLocaleString("fa-IR") + " شب" : "";
    const sameDay = (periods.get(date.start + ":" + date.end) ?? 0) > 1;
    return {
      value: date.id,
      label: [[start, duration].filter(Boolean).join("، ") || "استعلام تاریخ", sameDay && date.carrier, sameDay && date.time].filter(Boolean).join(" · "),
    };
  });
  return <div className="mt-2 grid gap-1.5 text-xs font-bold text-brand">
    <span>تاریخ برگزاری</span>
    <SiteSelect ariaLabel="تاریخ برگزاری" compactMenu className="h-10! min-h-10! rounded-lg! text-sm!"
      id={mobile ? "tour-mobile-departure-select" : "tour-departure-select"}
      options={options} value={selected}
      onValueChange={value => {
        const date = dates.find(option => option.id === value);
        if (!date || date.id === selected) return;
        const anchor = date.hasHotels ? mobile ? "tour-mobile-hotels" : "tour-booking" : "tour-dates";
        router.push(`/tours/departures/${encodeURIComponent(date.id)}/#${anchor}`);
      }}
    />
  </div>;
}
