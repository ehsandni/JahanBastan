"use client";

import { hasDetail } from "@/lib/has-detail";
import Image from "next/image";
import { useId, useState } from "react";
import { formatFlightDate } from "@/lib/persian-date";
import styles from "../search/mobile-flight-preview.module.css";

type Endpoint = { city: string; code?: string | null; airport?: string | null; time: string; dateTime?: string };
type Props = { label: string; date?: string; carrier: string; logo?: string; flightNumber?: string | null; cabin?: string | null; aircraft?: string | null; duration?: string; baggage?: string | null; origin: Endpoint; destination: Endpoint };

export function MobileFlightRoute({ label, date, carrier, logo, flightNumber, cabin, aircraft, duration, baggage, origin, destination }: Props) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const departure = origin.dateTime ? new Date(origin.dateTime) : null;
  const departureDate = departure ? formatFlightDate(departure) : date;
  const shortDate = departure && Number.isFinite(departure.getTime()) ? new Intl.DateTimeFormat("fa-IR", { year: "numeric", month: "numeric", day: "numeric", timeZone: "Asia/Tehran" }).format(departure) : date;
  return <section className={styles.leg} aria-label={label}>
    <header className={styles.legHeader}>
      <span className={styles.airline}>{logo && <Image unoptimized src={logo} alt="" width={32} height={32} />}<span className={styles.airlineCopy}><span>{carrier || "شرکت هواپیمایی"}</span><small>{label}</small></span></span>
      <button type="button" className={styles.detailsToggle} aria-expanded={expanded} aria-controls={detailsId} onClick={() => setExpanded(!expanded)}>جزئیات پرواز<span aria-hidden="true" /></button>
    </header>
    <div className={styles.timeline}>
      <div className={styles.endpoint}><time dir="ltr">{origin.time}</time><span>{origin.city} <bdi>{origin.code}</bdi></span></div>
      <div className={styles.connection}><span>{duration || "—"}</span><div className={styles.track} /><time>{shortDate}</time></div>
      <div className={styles.endpoint}><time dir="ltr">{destination.time}</time><span>{destination.city} <bdi>{destination.code}</bdi></span></div>
    </div>
    <dl id={detailsId} hidden={!expanded} className={styles.flightDetails}>
      {[["تاریخ پرواز", departureDate], ["نوع بلیط", label], ["کلاس پروازی", cabin], ["شماره پرواز", flightNumber], ["بار مجاز", baggage], ...(origin.airport ? [["فرودگاه مبدأ", origin.airport]] : []), ...(destination.airport ? [["فرودگاه مقصد", destination.airport]] : []), ...(aircraft ? [["هواپیما", aircraft]] : [])].filter(([, value]) => hasDetail(value)).map(([name, value]) => <div key={name}><dt>{name}</dt><dd><bdi dir={name === "تاریخ پرواز" ? "rtl" : "auto"}>{value}</bdi></dd></div>)}
    </dl>
  </section>;
}
