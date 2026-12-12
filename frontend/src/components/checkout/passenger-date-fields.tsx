"use client";

import { useId, useState } from "react";
import { SiteSelect } from "@/components/ui/site-select";
import { isoToJalaliInput, jalaliInputToIso } from "@/lib/persian-date";
import { JALALI_MONTH_NAMES } from "@/components/ui/jalali-month-year-picker";

type Parts = { year: string; month: string; day: string };
const empty: Parts = { year: "", month: "", day: "" };
const number = new Intl.NumberFormat("fa-IR", { useGrouping: false });
const gregorianMonth = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });
const pad = (part: string) => part.padStart(2, "0");
const tehranDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tehran", day: "2-digit", month: "2-digit", year: "numeric" });

export function checkoutToday() {
  return tehranDay.format(new Date());
}

export function flightBirthBounds(departure: string, kind: "adult" | "child" | "infant") {
  const [year, month, day] = departure.split("-").map(Number);
  function ageBoundary(age: number, delta = 0) {
    const lastDay = new Date(Date.UTC(year - age, month, 0)).getUTCDate();
    return new Date(Date.UTC(year - age, month - 1, Math.min(day, lastDay) + delta)).toISOString().slice(0, 10);
  }
  const maximum = ageBoundary(kind === "adult" ? 12 : kind === "child" ? 2 : 0);
  return {
    birthMin: kind === "adult" ? undefined : ageBoundary(kind === "child" ? 12 : 2, 1),
    birthMax: [maximum, checkoutToday()].sort()[0],
  };
}

function dateParts(value: string, solar: boolean): Parts {
  if (!value) return empty;
  const [year, month, day] = (solar ? isoToJalaliInput(value) : value).split(solar ? "/" : "-");
  return { year, month: String(Number(month)), day: String(Number(day)) };
}

function toIso(parts: Parts, solar: boolean) {
  if (!parts.year || !parts.month || !parts.day) return "";
  if (solar) return jalaliInputToIso(`${parts.year}/${parts.month}/${parts.day}`) ?? "";
  const value = `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : "";
}

export function PassengerDateFields({ label, value, onChange, min, max, expiry = false }: {
  label: string;
  value: string;
  onChange: (date: string) => void;
  min?: string;
  max?: string;
  expiry?: boolean;
}) {
  const [solar, setSolar] = useState(!expiry);
  const [partial, setPartial] = useState<Parts>(empty);
  const id = useId();
  const selected = value ? dateParts(value, solar) : partial;
  const today = checkoutToday();
  const currentYear = Number(dateParts(today, solar).year);
  const startYear = min ? Number(dateParts(min, solar).year) : currentYear - (expiry ? 0 : 120);
  const endYear = max ? Number(dateParts(max, solar).year) : Math.max(currentYear, startYear) + (expiry ? 30 : 0);
  const years = Array.from({ length: Math.max(0, endYear - startYear + 1) }, (_, index) => expiry ? startYear + index : endYear - index);

  function allowed(date: string) {
    return Boolean(date && (!min || date >= min) && (!max || date <= max));
  }

  function pick(key: keyof Parts, part: string) {
    const next = { ...selected, [key]: part };
    const iso = toIso(next, solar);
    if (next.year && next.month && next.day && !allowed(iso)) next.day = "";
    setPartial(next);
    onChange(allowed(iso) ? iso : "");
  }

  const numbered = (values: number[]) => values.map(num => ({ value: String(num), label: solar ? number.format(num) : String(num) }));
  const days = Array.from({ length: 31 }, (_, index) => index + 1).filter(day => !selected.year || !selected.month || allowed(toIso({ ...selected, day: String(day) }, solar)));
  const months = Array.from({ length: 12 }, (_, index) => ({
    value: String(index + 1),
    label: solar ? JALALI_MONTH_NAMES[index] : gregorianMonth.format(new Date(Date.UTC(2024, index, 1))),
  })).filter(month => !selected.year || Array.from({ length: 31 }, (_, i) => String(i + 1))
    .some(day => allowed(toIso({ year: selected.year, month: month.value, day }, solar))));

  return <div className="grid min-w-0 gap-2 text-sm font-bold text-brand" role="group" aria-label={label}>
    <span>{label}</span>
    <div className="flex gap-2" aria-label={`نوع تقویم ${label}`} role="group">
      {[true, false].map(mode => <button type="button" key={String(mode)} aria-pressed={solar === mode}
        className="rounded-lg border border-border px-3 py-1 text-xs aria-pressed:bg-brand aria-pressed:text-white"
        onClick={() => { if (mode !== solar) { setPartial(empty); setSolar(mode); } }}>{mode ? "شمسی" : "میلادی"}</button>)}
    </div>
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)] gap-2">
      <SiteSelect id={`${id}-day`} required searchable ariaLabel={`${label}، روز`} placeholder="روز" options={numbered(days)} value={selected.day} onValueChange={part => pick("day", part)} />
      <SiteSelect id={`${id}-month`} required searchable ariaLabel={`${label}، ماه`} placeholder="ماه" options={months} value={selected.month} onValueChange={part => pick("month", part)} />
      <SiteSelect id={`${id}-year`} required searchable ariaLabel={`${label}، سال`} placeholder="سال" options={numbered(years)} value={selected.year} onValueChange={part => pick("year", part)} />
    </div>
  </div>;
}
