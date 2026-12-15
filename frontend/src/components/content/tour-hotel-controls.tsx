"use client";

import { type ReactNode, useState } from "react";
import { SiteSelect } from "@/components/ui/site-select";
import { formatCurrency } from "@/lib/currency";
import { TourRoomRates } from "./tour-room-rates";
import hotelStyles from "./tour-hotel-presentation.module.css";

export type RoomSelection = {
  double: number;
  single: number;
  extra: number;
  childWithBed: number;
  childWithoutBed: number;
  infant: number;
};

export const emptySelection: RoomSelection = {
  double: 0,
  single: 0,
  extra: 0,
  childWithBed: 0,
  childWithoutBed: 0,
  infant: 0,
};

export const rooms = [
  { key: "double", label: "اتاق دوتخته", price: "doublePrice", currency: "doubleCurrency" },
  { key: "single", label: "اتاق یک‌تخته", price: "singlePrice", currency: "singleCurrency" },
  { key: "extra", label: "تخت اضافه", price: "extraPrice", currency: "extraCurrency" },
  { key: "childWithBed", label: "کودک با تخت (۶ تا ۱۲ سال)", price: "childWithBedPrice", currency: "childWithBedCurrency" },
  { key: "childWithoutBed", label: "کودک بدون تخت (۲ تا ۶ سال)", price: "childWithoutBedPrice", currency: "childWithoutBedCurrency" },
  { key: "infant", label: "نوزاد (زیر ۲ سال)", price: "infantPrice", currency: "infantCurrency" },
] as const;

export type Room = typeof rooms[number];

export function isBaseRoom(key: keyof RoomSelection) {
  return key === "double" || key === "single";
}

export function roomQuantityLimit(selection: RoomSelection, key: keyof RoomSelection, capacity: number | null, passengerCapacity?: number | null) {
  const roomCount = selection.double + selection.single;
  const limit = key === "extra" ? (roomCount > 0 ? 20 : 0)
    : !isBaseRoom(key) ? Math.min(20, roomCount)
    : capacity === null ? 20 : Math.min(20, capacity - roomCount + selection[key]);
  if (passengerCapacity == null) return limit;

  // Room inventory and passenger inventory have different units. An extra
  // double room needs two seats, even if only one room has been selected.
  const passengers = selection.double * 2 + selection.single + selection.extra
    + selection.childWithBed + selection.childWithoutBed + selection.infant;
  const seats = key === "double" ? 2 : 1;
  return Math.max(0, Math.min(limit, selection[key] + Math.floor((passengerCapacity - passengers) / seats)));
}

function formatPriceRangeLabel(value: number) {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toLocaleString("fa-IR", { maximumFractionDigits: 1 })} میلیون تومان`;
  }

  return formatCurrency(value, "IRT");
}

export function adjustRoom(selection: RoomSelection, key: keyof RoomSelection, delta: number, capacity: number | null, passengerCapacity?: number | null) {
  const quantity = selection[key] + delta;
  if (quantity < 0 || quantity > roomQuantityLimit(selection, key, capacity, passengerCapacity)) return selection;
  const next = { ...selection, [key]: quantity };
  if (delta < 0 && isBaseRoom(key)) {
    for (const { key: addOn } of rooms) {
      if (!isBaseRoom(addOn)) next[addOn] = Math.min(next[addOn], roomQuantityLimit(next, addOn, capacity, passengerCapacity));
    }
  }
  return next;
}

export function TourRateGrid({
  showRooms, availableRooms, selection, capacity, passengerCapacity, renderPrice, onChange,
}: {
  showRooms: Room[];
  availableRooms: Room[];
  selection: RoomSelection;
  capacity: number | null;
  passengerCapacity?: number | null;
  renderPrice: (room: Room) => ReactNode;
  onChange: (room: Room, delta: number) => void;
}) {
  const canSelectRoom = availableRooms.some(room => isBaseRoom(room.key));
  return (
    <TourRoomRates><div className={showRooms.length === 6 ? hotelStyles.rateGrid + " " + hotelStyles.sixRateGrid : hotelStyles.rateGrid} aria-label="نرخ‌های اتاق و مسافر">
      {showRooms.map((room) => {
        const available = availableRooms.includes(room);
        const quantity = selection[room.key];
        const double = room.key === "double";
        return (
          <div className={hotelStyles.rateTile} data-room-kind={room.key} data-primary={double && available} data-active={quantity > 0} data-unavailable={!available} key={room.key}>
            <p className={hotelStyles.rateLabel}>{room.label}</p>
            <div className={hotelStyles.ratePrice}>
              {available ? renderPrice(room) : <span className="font-bold text-muted">ناموجود</span>}
            </div>
            {available && canSelectRoom ? (
              <div className={hotelStyles.rateControl} dir="rtl">
                <button aria-label={double ? "افزودن یک اتاق دوتخته" : `افزودن ${room.label}`} className="hover:bg-surface-muted disabled:opacity-35" disabled={quantity >= roomQuantityLimit(selection, room.key, capacity, passengerCapacity)} onClick={() => onChange(room, 1)} type="button">+</button>
                <output aria-label={double ? "تعداد مسافر اتاق دوتخته" : `تعداد ${room.label}`}>{(double ? quantity * 2 : quantity).toLocaleString("fa-IR")}</output>
                <button aria-label={double ? "کم کردن یک اتاق دوتخته" : `کم کردن ${room.label}`} className="hover:bg-surface-muted disabled:opacity-35" disabled={!quantity} onClick={() => onChange(room, -1)} type="button">−</button>
              </div>
            ) : null}
          </div>
        );
      })}
    </div></TourRoomRates>
  );
}

export const priceRangeStep = 500_000;

export function useTourHotelFilters(priceRangeLimit: number) {
  const [regionFilter, setRegionFilter] = useState("all");
  const [stars, setStars] = useState<number | "all">("all");
  const [minimumTotal, setMinimumTotal] = useState(0);
  const [maximumTotal, setMaximumTotal] = useState<number | null>(null);
  const minimumRangeValue = Math.min(minimumTotal, priceRangeLimit);
  const maximumRangeValue = Math.max(minimumRangeValue, Math.min(maximumTotal ?? priceRangeLimit, priceRangeLimit));
  const matches = (region: string | null, rating: number | null | undefined, total: number | null) =>
    (regionFilter === "all" || regionFilter === region) && (stars === "all" || rating === stars) &&
    ((minimumRangeValue === 0 && maximumTotal === null) ||
      (total !== null && total >= minimumRangeValue && (maximumTotal === null || total <= maximumRangeValue)));
  return { matches, regionFilter, setRegionFilter, stars, setStars, priceRangeLimit,
    setMinimumTotal, minimumRangeValue, maximumTotal, setMaximumTotal, maximumRangeValue };
}

export function TourHotelResults({
  children, filters, regions, departureFilter, faqItems, empty, onReset, extraFilters, notice,
}: {
  children: ReactNode;
  filters: ReturnType<typeof useTourHotelFilters>;
  regions: string[];
  departureFilter?: ReactNode;
  faqItems: { id: number; question: string; answer: string }[];
  empty: boolean;
  onReset?: () => void;
  extraFilters?: ReactNode;
  notice?: ReactNode;
}) {
  const { regionFilter, setRegionFilter, stars, setStars, priceRangeLimit,
    setMinimumTotal, minimumRangeValue, maximumTotal, setMaximumTotal, maximumRangeValue } = filters;
  const minimumRangePercent = (minimumRangeValue / priceRangeLimit) * 100;
  const maximumRangePercent = (maximumRangeValue / priceRangeLimit) * 100;
  const lowLabel = formatPriceRangeLabel(minimumRangeValue);
  const highLabel = maximumTotal === null ? "بدون سقف" : formatPriceRangeLabel(maximumRangeValue);

  return (
    <section className="space-y-5" data-tour-booking-section>
      <div data-tour-hotel-layout className="grid gap-4 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <aside data-tour-sidebar-filters aria-label="فیلترهای هتل" className="h-fit min-w-0 bg-surface p-2 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:overscroll-contain">
          {notice}
          <div className="flex items-center justify-between border-b border-border pb-1.5"><h2 className="flex items-center gap-1.5 text-[.78rem] font-black text-brand">فیلترها</h2><button className="rounded-lg bg-surface-muted px-2 py-1 text-xs font-bold text-brand" onClick={() => { setRegionFilter("all"); setStars("all"); setMinimumTotal(0); setMaximumTotal(null); onReset?.(); }} type="button">پاک کردن</button></div>
          {departureFilter}
          <div className="mt-2 grid gap-1 text-xs font-bold text-brand"><span>منطقه هتل</span><SiteSelect className="min-h-8! rounded-lg! text-xs!" compactMenu ariaLabel="منطقه هتل" id="tour-region-filter" onValueChange={setRegionFilter} options={[{ label: "همه مناطق", value: "all" }, ...regions.map((region) => ({ label: region, value: region }))]} value={regionFilter} /></div>
          <fieldset className={hotelStyles.priceFilter}>
            <legend>بازه قیمت نهایی (تومان)</legend>
            <div className={hotelStyles.priceSlider} data-overlap-at-zero={maximumRangeValue === 0 || undefined} dir="rtl">
              <div aria-hidden="true" className={hotelStyles.priceRail}>
                <span style={{ insetInlineStart: minimumRangePercent + "%", insetInlineEnd: (100 - maximumRangePercent) + "%" }} />
              </div>
              <input aria-label="حداقل قیمت به تومان" aria-valuetext={lowLabel} className={hotelStyles.priceMinimum}
                min={0} max={priceRangeLimit} step={priceRangeStep} type="range" value={minimumRangeValue}
                onChange={event => setMinimumTotal(Math.min(event.currentTarget.valueAsNumber, maximumRangeValue))} />
              <input aria-label="حداکثر قیمت به تومان" aria-valuetext={highLabel} className={hotelStyles.priceMaximum}
                min={0} max={priceRangeLimit} step={priceRangeStep} type="range" value={maximumRangeValue}
                onChange={event => {
                  const amount = Math.max(event.currentTarget.valueAsNumber, minimumRangeValue);
                  setMaximumTotal(amount === priceRangeLimit ? null : amount);
                }} />
            </div>
            <div className={hotelStyles.priceLabels}>
              <div><span>از</span><strong title={formatCurrency(minimumRangeValue, "IRT")}>{lowLabel}</strong></div>
              <div><span>تا</span><strong title={maximumTotal === null ? highLabel : formatCurrency(maximumRangeValue, "IRT")}>{highLabel}</strong></div>
            </div>
          </fieldset>
          <div className="mt-2 grid gap-1 text-xs font-bold text-brand">
            <span>ستاره هتل</span>
            <SiteSelect
              ariaLabel="ستاره هتل"
              className="min-h-8! rounded-lg! text-xs!"
              compactMenu
              id="tour-stars-filter"
              onValueChange={(value) => setStars(value === "all" ? "all" : Number(value))}
              options={[
                { label: "همه ستاره‌ها", value: "all" },
                ...[5, 4, 3, 2, 1].map(value => ({ label: `${value.toLocaleString("fa-IR")} ستاره`, value: String(value) })),
              ]}
              value={String(stars)}
            />
          </div>
          {extraFilters}
        </aside>
        <div data-tour-hotel-main id="tour-booking" className="min-w-0 scroll-mt-24"><div id="tour-hotel-results" className="space-y-4">
          {children}
          {empty ? <div role="status" className="rounded-3xl border border-dashed border-border p-10 text-center text-muted">هتلی با این فیلترها پیدا نشد.</div> : null}
        </div></div>
      </div>
      {faqItems.length ? <section data-tour-hotel-main className="hidden rounded-3xl border border-[#d6e5f8] bg-white p-5 shadow-sm sm:block sm:p-7"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-black text-accent-strong">راهنمای رزرو</p><h2 className="mt-1 text-2xl font-black text-brand">سوالات متداول</h2></div><span className="text-sm text-muted">پاسخ پرسش‌های پرتکرار پیش از انتخاب هتل</span></div><div className="mt-5 divide-y divide-[#dce8f6]">{faqItems.map((faq, index) => <details className="group py-3" key={faq.id} open={index === 0}><summary className="cursor-pointer list-none font-black text-brand"><span className="ml-3 inline-grid size-7 place-items-center rounded-full bg-[#fff0f6] text-accent-strong">+</span>{faq.question}</summary><p className="mr-10 mt-3 leading-7 text-muted">{faq.answer}</p></details>)}</div></section> : null}
    </section>
  );
}
