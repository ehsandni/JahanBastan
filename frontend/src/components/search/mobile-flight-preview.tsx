"use client";

import { hasDetail } from "@/lib/has-detail";
import { useId, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { FlightTimelineLeg } from "@/components/content/erp-flight-result-card";
import { PUBLIC_API_BASE_URL } from "@/lib/api/client";
import { formatFlightDate } from "@/lib/persian-date";
import type { ShowcaseCard } from "./homepage-service-showcase";
import styles from "./mobile-flight-preview.module.css";

const clock = new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Tehran" });
const date = new Intl.DateTimeFormat("fa-IR", { year: "numeric", month: "numeric", day: "numeric", timeZone: "Asia/Tehran" });

function FlightLeg({ leg, returning, roundTrip }: { leg: FlightTimelineLeg; returning: boolean; roundTrip: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const cabin = ({ECONOMY:"اقتصادی",BUSINESS:"بیزینس",FIRST:"فرست کلاس"} as Record<string,string>)[leg.cabin_class_code?.toUpperCase() ?? ""] || leg.cabin_class_code;
  const departure = new Date(leg.departure);
  const arrival = new Date(leg.arrival);
  const minutes = Math.max(0, Math.round((arrival.getTime() - departure.getTime()) / 60000));
  const duration = [minutes >= 60 ? `${Math.floor(minutes / 60).toLocaleString("fa-IR")} ساعت` : "", minutes % 60 ? `${(minutes % 60).toLocaleString("fa-IR")} دقیقه` : ""].filter(Boolean).join(" و ");
  const dateLabel = formatFlightDate(departure);
  return <section className={styles.leg} aria-label={returning ? "پرواز برگشت" : "پرواز رفت"}>
    <header className={styles.legHeader}><span className={styles.airline}>{leg.carrier_logo_sha256 && <Image unoptimized src={`${PUBLIC_API_BASE_URL}/erp/airline-logos/${leg.carrier_logo_sha256}`} width={32} height={32} alt="" />}<span className={styles.airlineCopy}><span>{leg.carrier}</span>{roundTrip && <small>{returning ? "پرواز برگشت" : "پرواز رفت"}</small>}</span></span><button className={styles.detailsToggle} type="button" aria-expanded={expanded} aria-controls={detailsId} onClick={() => setExpanded(current => !current)}>جزئیات پرواز<span aria-hidden="true" /></button></header>
    <div className={styles.timeline}><div className={styles.endpoint}><time dir="ltr">{clock.format(departure)}</time><span>{leg.origin} <bdi>{leg.origin_airport?.code}</bdi></span></div><div className={styles.connection}><span>{duration || "—"}</span><div className={styles.track} /><time>{date.format(departure)}</time></div><div className={styles.endpoint}><time dir="ltr">{clock.format(arrival)}</time><span>{leg.destination} <bdi>{leg.destination_airport?.code}</bdi></span></div></div>
    <dl id={detailsId} className={styles.flightDetails} hidden={!expanded}>
      {hasDetail(dateLabel) && <div><dt>تاریخ پرواز</dt><dd><bdi dir="rtl">{dateLabel}</bdi></dd></div>}
      <div><dt>نوع بلیط</dt><dd>{returning ? "پرواز برگشت" : "پرواز رفت"}</dd></div>
      {hasDetail(cabin) && <div><dt>کلاس پروازی</dt><dd>{cabin}</dd></div>}
      {hasDetail(leg.service_number) && <div><dt>شماره پرواز</dt><dd><bdi>{leg.service_number}</bdi></dd></div>}
      {hasDetail(leg.baggage_kg) && Number.isFinite(Number(leg.baggage_kg)) && <div><dt>بار مجاز</dt><dd>{`${Number(leg.baggage_kg).toLocaleString("fa-IR")} کیلوگرم`}</dd></div>}
    </dl>
  </section>;
}

export function MobileFlightPreview({ card }: { card: ShowcaseCard }) {
  const legs = card.transport?.flightLegs;
  const roundTrip = Boolean(legs && legs.length > 1);
  return <article className={styles.card}>
    {legs?.length ? legs.map((leg, index) => <FlightLeg key={leg.departure + index} leg={leg} returning={index > 0} roundTrip={roundTrip} />) : <section className={styles.leg}><header className={styles.legHeader}><span>{card.transport?.carrier}</span><span>{card.transport?.travelClass}</span></header><h3>{card.title}</h3><p className={styles.fallbackSchedule}>{card.transport?.hours} · {card.subtitle}</p></section>}
    <footer><div><small>۱ بزرگسال</small><strong>{card.price || "استعلام قیمت"}</strong></div><Link href={card.href}>انتخاب بلیط</Link></footer>
  </article>;
}
