"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";

import {
  type ServiceType,
  type TransportSearchOptions,
  TravelSearch,
} from "@/components/search/travel-search";
import { useHomepageSearchService } from "@/components/search/homepage-search-guide";
import { Container } from "@/components/ui/container";
import styles from "./homepage-hero.module.css";

const serviceBanners: Record<ServiceType, string> = {
  tour: "/images/hero/tour-mediterranean-panorama.webp",
  hotel: "/images/hero/hotel-line-panorama.webp",
  flight: "/images/hero/flight-line-panorama.webp",
  bus: "/images/hero/bus-line-panorama.webp",
  train: "/images/hero/train-line-panorama.webp",
  visa: "/images/hero/visa-line-panorama.webp",
};

type Option = { label: string; value: string };

type HomepageHeroProps = {
  visaCountries: Option[];
  destinations: Option[];
  departures: Option[];
  transportOptions: TransportSearchOptions;
  tourTransportOptions: TransportSearchOptions;
};

export function HomepageHero({
  visaCountries,
  destinations,
  departures,
  transportOptions,
  tourTransportOptions,
}: HomepageHeroProps) {
  const { serviceType, setServiceType, searchVisa } = useHomepageSearchService();
  const heroRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const hero = heroRef.current;
    const content = contentRef.current;
    const header = document.querySelector<HTMLElement>(".public-shell .site-header");
    const navigation = document.querySelector<HTMLElement>('.app-bottom-nav[data-nav-layout="phone"]');
    if (!hero || !content || !header) return;
    const resize = () => {
      if (!window.matchMedia("(max-width: 639px)").matches) return;
      const bottom = navigation?.getBoundingClientRect().top ?? window.innerHeight - 80;
      const height = Math.max(160, bottom - header.offsetHeight - content.offsetHeight - 6);
      hero.style.setProperty("--mobile-hero-height", height + "px");
    };
    const observer = new ResizeObserver(resize);
    observer.observe(content);
    observer.observe(header);
    if (navigation) observer.observe(navigation);
    window.addEventListener("resize", resize);
    resize();
    return () => { observer.disconnect(); window.removeEventListener("resize", resize); };
  }, []);

  return (
    <section ref={heroRef} data-homepage-hero className={styles.hero} aria-label="جستجوی خدمات سفر">
      <Container className={styles.layout}>
        <div className={styles.serviceBanner}>
          <picture>
            <source media="(max-width: 639px)" srcSet={`/images/hero/mobile/${serviceType}.webp`} />
            <Image src={serviceBanners[serviceType]} alt="" fill unoptimized loading="eager" />
          </picture>
        </div>
        <div ref={contentRef} className={styles.content}>
          <div id="trip-search" tabIndex={-1} data-home-search="true" className={styles.search}>
            <TravelSearch key={serviceType} visaCountries={visaCountries}
              destinations={destinations} departures={departures} transportOptions={transportOptions}
              tourTransportOptions={tourTransportOptions} serviceType={serviceType} onServiceTypeChange={setServiceType} onVisaSearch={searchVisa} />
          </div>
        </div>
      </Container>
    </section>
  );
}
