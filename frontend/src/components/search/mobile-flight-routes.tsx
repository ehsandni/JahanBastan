"use client";

import Link from "next/link";
import { useState } from "react";
import { formatCurrency } from "@/lib/currency";
import type { FlightRouteOffer } from "./homepage-service-showcase";
import styles from "./mobile-flight-routes.module.css";

function amountOf(card: FlightRouteOffer): number {
  const amount = card.route?.amount;
  if (!amount?.trim()) return Infinity;
  const numeric = Number(amount);
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : Infinity;
}

export function MobileFlightRoutes({ cards }: { cards: FlightRouteOffer[] }) {
  const [filter, setFilter] = useState("all");
  const routes = new Map<string, FlightRouteOffer>();
  for (const card of cards) {
    const route = card.route;
    if (!route) continue;
    if (filter === "domestic" && route.international !== false) continue;
    if (filter === "international" && route.international !== true) continue;
    const key = JSON.stringify([route.origin, route.destination, route.currency]);
    const current = routes.get(key);
    if (!current || amountOf(card) < amountOf(current)) routes.set(key, card);
  }
  return <section className={styles.section} aria-labelledby="mobile-flight-route-title">
    <h2 id="mobile-flight-route-title">قیمت بلیط هواپیما بر اساس مسیر</h2>
    <div className={styles.filters} role="group" aria-label="نوع مسیر پرواز">
      {[["all", "همه"], ["domestic", "داخلی"], ["international", "خارجی"]].map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
    </div>
    <div data-service-row="" className={styles.track} tabIndex={0} role="region" aria-label="مسیرهای پرواز">
      {[...routes.entries()].map(([key, card]) => {
        const route = card.route!;
        return <Link key={key} href={card.href} prefetch={false} className={styles.card}>
          <div className={styles.route}>
            <div><small>مبدأ</small><strong>{route.origin}</strong><span>{route.originCode}</span></div>
            <span className={styles.routeSymbol} aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5Z" transform="rotate(-90 12 12)" />
              </svg>
            </span>
            <div><small>مقصد</small><strong>{route.destination}</strong><span>{route.destinationCode}</span></div>
          </div>
          <div className={styles.price}><small>شروع قیمت از</small><strong>{Number.isFinite(amountOf(card)) ? formatCurrency(route.amount, route.currency) : "استعلام قیمت"}</strong></div>
          <span className={styles.action}>جست‌وجوی پرواز<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6M21 12H9" /></svg></span>
        </Link>;
      })}
    </div>
    {!routes.size && <p role="status">در حال حاضر پروازی برای این مسیرها موجود نیست.</p>}
  </section>;
}
