"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { PUBLIC_API_BASE_URL } from "@/lib/api/client";
import styles from "./mobile-destination-directory.module.css";

type Country = { id: number; name: string; slug?: string; imageId: number | null };
type Destination = { id: number; title: string; slug: string; country: string; imageId?: number | null };

export function MobileDestinationDirectory({ countries, destinations, selectedCountry }: { countries: Country[]; destinations: Destination[]; selectedCountry?: string }) {
  const [query, setQuery] = useState("");
  const normalize = (value: string) => value.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/\u200c/g, " ").trim();
  const visible = countries.filter(country => normalize(country.name).includes(normalize(query)));
  // Use document navigation for destination details: Next's automatic scroll
  // target can skip the hero and land on the section navigation instead.
  if (selectedCountry) return <section className={`${styles.root} ${styles.countryPage}`}><h1>مقصدهای {selectedCountry}</h1><div className={styles.destinationGrid}>{destinations.filter(item => normalize(item.country) === normalize(selectedCountry)).map(item => <a className={styles.destinationCard} key={item.id} href={`/destinations/${item.slug}/`}><div className={styles.destinationImage}>{item.imageId ? <Image unoptimized src={`${PUBLIC_API_BASE_URL}/media/${item.imageId}`} alt={item.title} fill sizes="(max-width: 639px) 50vw, 240px" /> : <span>بدون تصویر</span>}</div><div className={styles.destinationCopy}><h2>{item.title}</h2><span>جزئیات مقصد <span aria-hidden="true">←</span></span></div></a>)}</div>{!destinations.some(item => normalize(item.country) === normalize(selectedCountry)) && <p>هنوز مقصدی برای این کشور منتشر نشده است.</p>}</section>;
  return <section className={styles.root}>
    <h1>مقصدها بر اساس کشور</h1>
    <label className={styles.search}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><input aria-label="جست‌وجوی نام کشور" placeholder="جست‌وجوی نام کشور" value={query} onChange={event => setQuery(event.target.value)} type="search" /></label>
    <div className={styles.grid}>
      {visible.map(country => <Link className={styles.country} key={country.id} href={`/destinations/country/${encodeURIComponent(country.slug || country.name)}/`}>
        <span className={styles.flag}>{country.imageId ? <Image unoptimized src={`${PUBLIC_API_BASE_URL}/media/${country.imageId}`} alt="" fill sizes="76px" /> : <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></svg>}</span>
        <span>{country.name}</span>
      </Link>)}
    </div>
    {!visible.length && <p role="status">کشوری با این نام پیدا نشد.</p>}
    {selectedCountry && <section className={styles.results} id="country-destinations"><h2>مقصدهای {selectedCountry}</h2>{destinations.filter(item => normalize(item.country) === normalize(selectedCountry)).map(item => <Link key={item.id} href={`/destinations/${item.slug}/`}>{item.title}<span aria-hidden="true">←</span></Link>)}</section>}
  </section>;
}
