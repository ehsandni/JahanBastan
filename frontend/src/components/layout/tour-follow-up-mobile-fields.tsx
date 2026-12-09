"use client";

import { useRef, useState } from "react";
import { MobileRouteFields } from "@/components/search/mobile-route-fields";
import { JalaliDateRangeInput } from "@/components/search/jalali-date-range-input";
import type { SearchOption } from "@/components/search/travel-search";
import { CreditCardIcon, PhoneIcon } from "./site-icons";
import styles from "./footer-newsletter.module.css";

export function TourFollowUpMobileFields({ origins, destinations }: { origins: SearchOption[]; destinations: SearchOption[] }) {
  const root = useRef<HTMLDivElement>(null);
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  // Follow-up requests store readable place names, rather than catalogue IDs.
  const places = (options: SearchOption[]) => [...new Map(options.filter(option => option.value).map(option => [option.label, { label: option.label, value: option.label }])).values()];
  return <div ref={root} className={styles.mobileFields}>
    <label className={styles.mobileTextField}><PhoneIcon width={16} height={16} /><span><span>شماره موبایل</span><input name="phone" type="tel" inputMode="tel" dir="ltr" autoComplete="tel" placeholder="۰۹۱۲۳۴۵۶۷۸۹" required maxLength={32} /></span></label>
    <input type="hidden" name="origin" value={origin} />
    <MobileRouteFields service="tour" origins={places(origins)} destinations={places(destinations)} origin={origin} destination={destination} onOrigin={setOrigin} onDestination={setDestination} advance={() => requestAnimationFrame(() => root.current?.querySelector<HTMLButtonElement>("[data-mobile-date]")?.click())} />
    <JalaliDateRangeInput compact showTripType={false} mobileDateLabel="بازه تاریخ سفر" onComplete={() => root.current?.querySelector<HTMLInputElement>('input[name="budget"]')?.focus()} />
    <label className={styles.mobileTextField}><CreditCardIcon width={16} height={16} /><span><span>سقف بودجه (تومان) <small>اختیاری</small></span><input type="number" name="budget" inputMode="numeric" dir="ltr" min="1" step="1" placeholder="مبلغ مورد نظر" /></span></label>
  </div>;
}
