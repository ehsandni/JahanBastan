"use client";

import { PlaneIcon } from "@/components/layout/site-icons";
import Link from "next/link";
import { useState } from "react";
import { formatCurrency } from "@/lib/currency";
import type { ShowcaseCard } from "./homepage-service-showcase";
import styles from "./mobile-flight-routes.module.css";

function amountOf(card: ShowcaseCard): number {
  const amount = card.route?.amount;
  if (!amount?.trim()) return Infinity;
  const numeric = Number(amount);
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : Infinity;
}

export function MobileFlightRoutes({ cards }: { cards: ShowcaseCard[] }) {
  const [filter, setFilter] = useState("all");
  const routes = new Map<string, ShowcaseCard>();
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
    <div className={styles.track} tabIndex={0} role="region" aria-label="مسیرهای پرواز">
      {[...routes.entries()].map(([key, card]) => {
        const route = card.route!;
        return <Link key={key} href={card.href} prefetch={false} className={styles.card}>
          <div className={styles.route}>
            <div><small>مبدأ</small><strong>{route.origin}</strong><span>{route.originCode}</span></div>
            <PlaneIcon aria-hidden="true" width={28} height={28} />
            <div><small>مقصد</small><strong>{route.destination}</strong><span>{route.destinationCode}</span></div>
          </div>
          <div className={styles.price}><small>شروع قیمت از</small><strong>{Number.isFinite(amountOf(card)) ? formatCurrency(route.amount, route.currency) : "استعلام قیمت"}</strong></div>
        </Link>;
      })}
    </div>
    {!routes.size && <p role="status">در حال حاضر پروازی برای این مسیرها موجود نیست.</p>}
  </section>;
}
