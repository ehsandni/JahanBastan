"use client";

import { type ReactNode, useEffect, useRef } from "react";
import styles from "./tour-room-rates.module.css";

export function TourRoomRates({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 639px)");
    const update = () => { if (root.current) root.current.open = !media.matches; };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return <details className={styles.rates} ref={root} open>
    <summary>مشاهده قیمت و انتخاب مسافر <svg className={styles.chevron} aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg></summary>
    <p className={styles.hint}><strong>قیمت‌ها برای هر نفر است.</strong><span>تعداد مسافران را با دکمه‌های + و − انتخاب کنید.</span></p>
    {children}
  </details>;
}
