"use client";

import { useEffect, useId, useRef, useState } from "react";
import { JalaliDateInput } from "./admin/jalali-date-input";
import { SiteSelect } from "./ui/site-select";
import { JALALI_MONTH_NAMES } from "./ui/jalali-month-year-picker";
import { birthDateDays, birthDateIso, birthDateParts, changeBirthDatePart, type BirthDateParts } from "@/lib/account-birth-date";
import styles from "./account-dashboard-mobile.module.css";

const number = new Intl.NumberFormat("fa-IR", { useGrouping: false });
const todayFormatter = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" });

export function AccountBirthDateInput({ value, mobile, label = "تاریخ تولد", required = false, name = "birthDate", min, expiry = false }: { value: string | null; mobile: boolean; label?: string; required?: boolean; name?: string; min?: string; expiry?: boolean }) {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [parts, setParts] = useState(() => birthDateParts(value, expiry));
  useEffect(() => {
    const form = rootRef.current?.closest("form");
    const reset = () => setParts(birthDateParts(value, expiry));
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [mobile, value, expiry]);
  const today = todayFormatter.format(new Date());
  const future = new Date(`${today}T12:00:00Z`);
  future.setUTCFullYear(future.getUTCFullYear() + 30);
  const maximum = expiry ? future.toISOString().slice(0, 10) : today;
  const current = birthDateParts(maximum, expiry);
  const iso = birthDateIso(parts, maximum, min, expiry);
  const incomplete = Boolean(parts.day || parts.month || parts.year) && !iso;
  const minimumYear = min ? Number(birthDateParts(min, expiry).year) : Math.min(Number(current.year) - 120, Number(parts.year) || Number(current.year));
  const years = Array.from({ length: Number(current.year) - minimumYear + 1 }, (_, index) => expiry ? minimumYear + index : Number(current.year) - index);
  const monthNames = expiry ? Array.from({ length: 12 }, (_, index) => new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2000, index, 1)))) : JALALI_MONTH_NAMES;
  const months = monthNames.map((month, index) => ({ value: String(index + 1), label: month }))
    .filter(month => !parts.year || birthDateDays({ ...parts, month: month.value }, maximum, min, expiry).length > 0);
  const options = (values: number[]) => values.map(value => ({ value: String(value), label: expiry ? String(value) : number.format(value), searchText: String(value) }));

  function choose(key: keyof BirthDateParts, value: string) {
    setParts(previous => changeBirthDatePart(previous, key, value, maximum, min, expiry));
  }

  if (!mobile) return <JalaliDateInput ariaLabel={label} required={required} yearSelection className="min-h-11 w-full rounded-xl border border-border bg-white px-3 text-sm font-normal text-foreground outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15" min={min} max={maximum} name={name} value={iso} onChange={value => setParts(birthDateParts(value, expiry))} />;

  const partLabel = label.replace(/^تاریخ\s+/, "");
  return <div ref={rootRef} className={styles.birthDate} role="group" aria-label={label} aria-describedby={incomplete ? `${id}-hint` : required ? `${id}-required` : undefined}>
    {required && <span id={`${id}-required`} className="sr-only">انتخاب روز، ماه و سال تولد الزامی است.</span>}
    <div className={styles.dateParts}>
      <label><span>روز</span><SiteSelect customMobile ariaLabel={`روز ${partLabel}`} id={`${id}-day`} compactMenu placeholder="روز" value={parts.day} onValueChange={value => choose("day", value)} options={[{ value: "", label: "روز" }, ...options(birthDateDays(parts, maximum, min, expiry))]} /></label>
      <label><span>ماه</span><SiteSelect customMobile ariaLabel={`ماه ${partLabel}`} id={`${id}-month`} compactMenu placeholder="ماه" value={parts.month} onValueChange={value => choose("month", value)} options={[{ value: "", label: "ماه" }, ...months]} /></label>
      <label><span>سال</span><SiteSelect customMobile ariaLabel={`سال ${partLabel}`} id={`${id}-year`} compactMenu searchable searchPlaceholder="سال" placeholder="سال" value={parts.year} onValueChange={value => choose("year", value)} options={[{ value: "", label: "سال" }, ...options(years)]} /></label>
    </div>
    <input name={name} type="hidden" value={iso ?? ""} />
    <input name={`${name}Incomplete`} type="hidden" value={incomplete ? "true" : "false"} />
    {incomplete && <p id={`${id}-hint`} className={styles.dateHint}>روز، ماه و سال را کامل انتخاب کنید.</p>}
  </div>;
}
