"use client";

import { BrowserSelect } from "@/components/ui/browser-select";
import Link from "next/link";
import { ResponsiveFilterPanel } from "./responsive-filter-panel";
import { PriceRangeFilter } from "@/components/search/price-range-filter";
import { transportFacetKeys, transportSearchHref, type TransportKind } from "@/lib/transport-search-state";
import styles from "./transport-results.module.css";

export function TransportResultsTools({ kind, params, minPrice, maxPrice }: {
  kind: TransportKind;
  params: Record<string, string | undefined>;
  minPrice: number;
  maxPrice: number;
}) {
  const base = Object.entries(params).filter(([key, value]) => value && !transportFacetKeys.some(facet => facet === key));
  const active = transportFacetKeys.filter(key => params[key]
    && !(key === "passengerCategory" && params[key] === "all")
    && !(key === "minPrice" && Number(params[key]) <= minPrice)
    && !(key === "maxPrice" && Number(params[key]) >= maxPrice)).length;
  return <div className={styles.tools}>
    <ResponsiveFilterPanel title={`فیلترهای بلیت${active ? ` (${active.toLocaleString("fa-IR")})` : ""}`}>
      <form action="/services/" className={styles.filterForm}>
        {base.map(([key, value]) => <input key={key} name={key} type="hidden" value={value} />)}
        {!params.type && <input name="type" type="hidden" value={kind} />}
        {!params.showResults && <input name="showResults" type="hidden" value="1" />}
        <fieldset><legend>بازهٔ قیمت</legend><PriceRangeFilter initialMin={params.minPrice} initialMax={params.maxPrice} minValue={minPrice} maxValue={maxPrice} /></fieldset>
        <label>شرکت حمل‌ونقل<input name="provider" type="search" maxLength={120} defaultValue={params.provider} placeholder={kind === "train" ? "مثلاً رجا" : "مثلاً همسفر"} /></label>
        <label>{kind === "train" ? "نوع قطار یا کوپه" : "نوع اتوبوس"}<input name="transportClass" type="search" maxLength={120} defaultValue={params.transportClass} placeholder={kind === "train" ? "مثلاً ۴ تخته" : "مثلاً VIP"} /></label>
        <fieldset><legend>ساعت حرکت</legend>
          {[["", "همهٔ ساعت‌ها"], ["morning", "صبح (۵ تا ۱۲)"], ["afternoon", "بعدازظهر (۱۲ تا ۱۸)"], ["night", "شب (۱۸ تا ۲۴)"]].map(([value, label]) =>
            <label className={styles.choice} key={value}><input name="timeSlot" type="radio" value={value} defaultChecked={(params.timeSlot || "") === value} />{label}</label>)}
        </fieldset>
        {kind === "train" && <>
          <fieldset><legend>نوع کوپه</legend>{[["", "همهٔ کوپه‌ها"], ["regular", "عادی"], ["private", "دربست"]].map(([value, label]) =>
            <label className={styles.choice} key={value}><input name="compartmentType" type="radio" value={value} defaultChecked={(params.compartmentType || "") === value} />{label}</label>)}</fieldset>
          <fieldset><legend>نوع مسافران</legend>{[["", "همهٔ مسافران"], ["women", "ویژهٔ خواهران"], ["men", "ویژهٔ برادران"]].map(([value, label]) =>
            <label className={styles.choice} key={value}><input name="passengerCategory" type="radio" value={value} defaultChecked={(params.passengerCategory === "all" ? "" : params.passengerCategory || "") === value} />{label}</label>)}</fieldset>
          <label className={styles.choice}><input name="carTransport" type="checkbox" value="true" defaultChecked={params.carTransport === "true"} />امکان حمل خودرو</label>
        </>}
        <label className={styles.choice}><input name="availableOnly" type="checkbox" value="true" defaultChecked={params.availableOnly === "true"} />فقط ظرفیت موجود</label>
        <label className={styles.choice}><input name="featured" type="checkbox" value="true" defaultChecked={params.featured === "true"} />فقط پرفروش‌ها</label>
        <button className={styles.primary} type="submit">نمایش نتایج</button>
        {active > 0 && <Link className={styles.reset} href={transportSearchHref(params, true)}>پاک کردن فیلترهای بلیت</Link>}
      </form>
    </ResponsiveFilterPanel>
    <form action="/services/" className={styles.sort}>
      {Object.entries(params).filter(([key, value]) => key !== "sort" && value).map(([key, value]) => <input key={key} name={key} type="hidden" value={value} />)}
      <label className="sr-only" htmlFor="mobile-transport-sort">مرتب‌سازی بلیت‌ها</label>
      <BrowserSelect id="mobile-transport-sort" name="sort" defaultValue={params.sort || "recommended"} onChange={event => event.currentTarget.form?.requestSubmit()}>
        <option value="recommended">پیشنهادی</option><option value="departure">زودترین حرکت</option><option value="price-asc">ارزان‌ترین</option><option value="price-desc">گران‌ترین</option>
      </BrowserSelect>
    </form>
  </div>;
}
