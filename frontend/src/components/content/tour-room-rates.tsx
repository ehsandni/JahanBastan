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
    <summary>مشاهده قیمت و انتخاب مسافر <span aria-hidden="true">⌄</span></summary>
    {children}
  </details>;
}
