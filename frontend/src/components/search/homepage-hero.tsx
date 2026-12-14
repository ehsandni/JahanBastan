"use client";

import { useState } from "react";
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

const mobileBannerHeights: Record<ServiceType, number> = {
  tour: 816, hotel: 980, flight: 612, bus: 612, train: 612, visa: 1224,
};

type Option = { label: string; value: string };

type HomepageHeroProps = {
  visaCountries: Option[];
  destinations: Option[];
  departures: Option[];
  transportOptions: TransportSearchOptions;
  tourTransportOptions: TransportSearchOptions;
};

function ServicePicture({ serviceType }: { serviceType: ServiceType }) {
  const [loading, setLoading] = useState(true);
  return (
    <picture data-loading={loading}>
      <source media="(width < 1024px)" width={1224} height={mobileBannerHeights[serviceType]} srcSet={`/images/hero/mobile/${serviceType}.webp`} />
      <Image src={serviceBanners[serviceType]} alt="" width={2172} height={724} unoptimized loading="eager" fetchPriority="high"
        onLoad={() => setLoading(false)} onError={() => setLoading(false)} />
    </picture>
  );
}

export function HomepageHero({
  visaCountries,
  destinations,
  departures,
  transportOptions,
  tourTransportOptions,
}: HomepageHeroProps) {
  const { serviceType, setServiceType, searchVisa, visaCountry } = useHomepageSearchService();
  return (
    <section data-homepage-hero className={styles.hero} aria-label="جستجوی خدمات سفر">
      <Container className={styles.layout}>
        <div className={styles.serviceBanner}>
          <ServicePicture key={serviceType} serviceType={serviceType} />
        </div>
        <div className={styles.content}>
          <div id="trip-search" tabIndex={-1} data-home-search="true" className={styles.search}>
            <TravelSearch key={serviceType === "visa" ? `${serviceType}:${visaCountry}` : serviceType} initialCountry={visaCountry} visaCountries={visaCountries}
              destinations={destinations} departures={departures} transportOptions={transportOptions}
              tourTransportOptions={tourTransportOptions} serviceType={serviceType} onServiceTypeChange={setServiceType} onVisaSearch={searchVisa} />
          </div>
        </div>
      </Container>
    </section>
  );
}
