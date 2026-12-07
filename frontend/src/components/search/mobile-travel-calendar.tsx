"use client";
import { useState } from "react";
import { isoToJalaliInput, jalaliInputToIso } from "@/lib/persian-date";
import { JALALI_MONTH_NAMES } from "@/components/ui/jalali-month-year-picker";

type Props = { start: string | null; end: string | null; roundTrip: boolean; step: "departure" | "return"; available: ReadonlySet<string>; onStep: (step: "departure" | "return") => void; onSelect: (date: string) => void; onClose: () => void; onConfirm: () => void; onClear: () => void; onAddReturn?: () => void; onRemoveReturn?: () => void; };
export function MobileTravelCalendar({ start, end, roundTrip, step, available, onStep, onSelect, onClose, onConfirm, onClear, onAddReturn, onRemoveReturn }: Props) {
  const [picker, setPicker] = useState<"month" | "year" | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const [solar, setSolar] = useState(true);
  const [anchor, setAnchor] = useState(start || today);
  const parts = solar ? isoToJalaliInput(anchor).split("/").map(Number) : anchor.split("-").map(Number);
  const [year, month] = parts;
  const iso = (y: number, m: number, d: number) => solar ? jalaliInputToIso(`${y}/${m}/${d}`) : `${y}-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
  const first = iso(year, month, 1)!;
  const offset = (new Date(first + "T12:00:00Z").getUTCDay() + 1) % 7;
  const length = solar ? (month <= 6 ? 31 : month <= 11 ? 30 : jalaliInputToIso(`${year}/12/30`) ? 30 : 29) : new Date(year, month, 0).getDate();
  const format = (date: string) => new Intl.DateTimeFormat(solar ? "fa-IR" : "fa-IR-u-ca-gregory", {day:"numeric",month:"long",year:"numeric"}).format(new Date(date+"T12:00:00Z"));
  const move = (delta: number) => {
    const index = year * 12 + month - 1 + delta;
    const next = iso(Math.floor(index / 12), index % 12 + 1, 1);
    if (next) setAnchor(next);
    setPicker(null);
  };
  return <section className="mobile-travel-calendar" data-single-date={!roundTrip || undefined} dir="rtl">
    <header><div><h2>{!roundTrip && onAddReturn ? "تاریخ رفت" : "انتخاب تاریخ سفر"}</h2>{onAddReturn && <button className="calendar-add-return" type="button" onClick={roundTrip ? onRemoveReturn : onAddReturn}>{roundTrip ? "− حذف برگشت" : "＋ افزودن برگشت"}</button>}<button type="button" aria-label="بستن تقویم" onClick={onClose}>×</button></div>
      <nav hidden={!roundTrip && Boolean(onAddReturn)} aria-label="مرحله انتخاب تاریخ"><button type="button" aria-pressed={step === "departure"} onClick={()=>onStep("departure")}><small>شروع سفر</small><strong>{start ? format(start) : "انتخاب تاریخ"}</strong></button>{roundTrip && <button type="button" disabled={!start} aria-pressed={step === "return"} onClick={()=>onStep("return")}><small>پایان سفر</small><strong>{end ? format(end) : "پس از انتخاب شروع سفر"}</strong></button>}</nav>
    </header>
    <div className="mobile-calendar-tools"><div>{[true,false].map(value=><button type="button" key={String(value)} aria-pressed={solar===value} onClick={()=>{setSolar(value);setPicker(null);}}>{value ? "شمسی" : "میلادی"}</button>)}</div><button type="button" onClick={()=>setAnchor(today)}>برو به امروز</button></div>
    <div className="mobile-calendar-month"><div className="mobile-calendar-navigation"><button type="button" aria-label="ماه قبل" onClick={()=>move(-1)}>‹</button><button className="calendar-picker-toggle" type="button" aria-label="ماه" aria-expanded={picker==="month"} onClick={()=>setPicker(picker==="month" ? null : "month")}>{solar ? JALALI_MONTH_NAMES[month-1] : new Intl.DateTimeFormat("fa-IR-u-ca-gregory",{month:"long"}).format(new Date(year,month-1,15))}<span aria-hidden="true" /></button><button className="calendar-picker-toggle" type="button" aria-label="سال" aria-expanded={picker==="year"} onClick={()=>setPicker(picker==="year" ? null : "year")}>{year.toLocaleString("fa-IR",{useGrouping:false})}<span aria-hidden="true" /></button><button type="button" aria-label="ماه بعد" onClick={()=>move(1)}>›</button></div>
      {picker ? <div className="calendar-picker-grid" role="group" aria-label={picker === "month" ? "انتخاب ماه" : "انتخاب سال"}>{Array.from({length:picker === "month" ? 12 : 30},(_,i)=>{const currentYear=solar ? Number(isoToJalaliInput(today).split("/")[0]) : Number(today.slice(0,4));const value=picker === "month" ? i+1 : currentYear+i;const label=picker === "month" ? (solar ? JALALI_MONTH_NAMES[i] : new Intl.DateTimeFormat("fa-IR-u-ca-gregory",{month:"long"}).format(new Date(year,i,15))) : value.toLocaleString("fa-IR",{useGrouping:false});const targetYear=picker === "year" ? value : year;const targetMonth=picker === "month" ? value : 12;const nextMonth=targetMonth === 12 ? iso(targetYear+1,1,1) : iso(targetYear,targetMonth+1,1);const past=Boolean(nextMonth && nextMonth <= today);return <button type="button" key={value} disabled={past} aria-pressed={value === (picker === "month" ? month : year)} onClick={()=>{setAnchor(iso(picker === "year" ? value : year,picker === "month" ? value : month,1)!);setPicker(null);}}>{label}</button>})}</div> : <><div className="mobile-calendar-week">{["ش","ی","د","س","چ","پ","ج"].map(d=><span key={d}>{d}</span>)}</div>
      <div className="mobile-calendar-days" data-complete-range={Boolean(start && end && start !== end) || undefined}>{Array.from({length:offset},(_,i)=><span key={`empty-${i}`} />)}{Array.from({length},(_,i)=>{const date=iso(year,month,i+1)!;return <button key={date} type="button" disabled={date<today} aria-label={format(date)} aria-pressed={date===start||date===end} data-range-start={date===start||undefined} data-range-end={date===end||undefined} data-today={date===today||undefined} data-range={Boolean(start&&end&&date>start&&date<end)||undefined} onClick={()=>onSelect(date)}>{(i+1).toLocaleString("fa-IR")}{available.has(date)&&<i />}</button>})}</div>
    </>} </div><footer><button type="button" disabled={!start||(roundTrip&&!end)} onClick={onConfirm}><span className="calendar-confirm-label"><span aria-hidden="true">✓</span> تأیید تاریخ</span>{start && !roundTrip && <span key={`${start}-${end}-${solar}`} className="calendar-confirm-date">{format(start)}{end && roundTrip && <> تا {format(end)}</>}</span>}</button><button type="button" className="calendar-clear" disabled={!start && !end} onClick={onClear}><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="5" width="16" height="16" rx="2" /><path d="M8 3v4M16 3v4M4 10h16M9 13l6 5M15 13l-6 5" /></svg><span>حذف تاریخ</span></button></footer>
  </section>;
}
