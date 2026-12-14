"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toPersianDigits } from "@/lib/persian-number";
import { normalizeCountryName } from "@/lib/country-name";
import { TravelSearchIcon } from "./travel-search-icon";
import { ClockIcon } from "@/components/layout/site-icons";
import { useHomepageSearchService } from "./homepage-search-guide";
import type { ShowcaseCard } from "./homepage-service-showcase";
import styles from "./mobile-visa-results.module.css";

const visaTypes = [["all", "همهٔ ویزاها"], ["tourist", "ویزای توریستی"], ["business", "ویزای تجاری"], ["exhibition", "ویزای نمایشگاهی"], ["residency", "ویزای اقامتی"], ["student", "ویزای دانشجویی"]] as const;

export function MobileVisaResults({ cards, active }: { cards: ShowcaseCard[]; active: boolean }) {
  const { visaCountry, setVisaCountry, visaSearchVersion } = useHomepageSearchService();
  const [type, setType] = useState("all");
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const lastSearch = useRef(0);
  const filtered = cards.filter(card => (!visaCountry || normalizeCountryName(card.country || "") === normalizeCountryName(visaCountry)) && (type === "all" || (card.visaType || "other") === type));
  useEffect(() => {
    if (!active || !visaSearchVersion || lastSearch.current === visaSearchVersion || !window.matchMedia("(max-width: 639px)").matches) return;
    lastSearch.current = visaSearchVersion;
    setType("all");
    const frame = requestAnimationFrame(() => {
      root.current?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
      track.current?.scrollTo({ left: 0 });
    });
    return () => cancelAnimationFrame(frame);
  }, [active, visaSearchVersion]);
  if (!active) return null;
  return <section ref={root} id="home-visa-results" className={styles.section} aria-labelledby="home-visa-results-title" tabIndex={-1}>
    <header><h2 id="home-visa-results-title">هزینه و زمان بررسی ویزا</h2></header>
    <div className={styles.tabs} role="group" aria-label="نوع ویزا">{visaTypes.map(([value,label]) => <button key={value} type="button" aria-pressed={type===value} onClick={()=>{setType(value);track.current?.scrollTo({left:0});}}>{value === "tourist" ? <TravelSearchIcon icon="tour" width={18} height={18} /> : <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="7" width="18" height="14" rx="2" /><path d="M8 7V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M3 12h18M10 12v3h4v-3" /></svg>}{label}</button>)}</div>
    {visaCountry && <div className={styles.filter}><span>ویزاهای {visaCountry}</span><button type="button" onClick={()=>setVisaCountry("")}>نمایش همه کشورها ×</button></div>}
    <p className={styles.status} role="status">{filtered.length.toLocaleString("fa-IR")} ویزا{visaCountry ? ` برای ${visaCountry}` : ""} پیدا شد</p>
    {filtered.length ? <div ref={track} data-service-row="" className={styles.track} aria-label="ویزاهای کشورها" tabIndex={0}>{filtered.map(card=><article key={card.id} className={styles.card}>
      <Link href={card.href} className={styles.photo} tabIndex={-1} aria-hidden="true">{card.imageUrl ? <Image src={card.imageUrl} alt="" fill sizes="(max-width:639px) 60vw, 256px" className={styles.image} /> : <span>{card.country}</span>}</Link>
      <div className={styles.body}><h3><Link href={card.href}>{card.country || card.title}</Link></h3><div className={styles.processing}><span><ClockIcon width={14} height={14} />زمان تقریبی بررسی</span><strong>{toPersianDigits(card.processingTime || "پس از بررسی مدارک اعلام می‌شود")}</strong></div><div className={styles.price}><span>هزینهٔ هر نفر</span><strong>{card.price || "استعلام قیمت"}</strong></div><Link href={card.href} className={styles.action}>شرایط و مدارک ویزا<span aria-hidden="true">←</span></Link></div>
    </article>)}</div> : <div className={styles.empty}><p>برای این انتخاب ویزایی پیدا نشد.</p><button type="button" onClick={()=>{setType("all");setVisaCountry("");}}>نمایش همهٔ ویزاها</button></div>}
  </section>;
}
