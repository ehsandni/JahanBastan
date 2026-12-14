"use client";

import { createContext, useContext, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { RichText } from "@/components/content/rich-text";
import styles from "./homepage-search-guide.module.css";
import { Container } from "@/components/ui/container";
import type { ServiceType } from "@/components/search/travel-search";
import { searchGuides } from "@/lib/search-guides";

const SearchServiceContext = createContext<{
  visaCountry: string;
  setVisaCountry: (country: string) => void;
  visaSearchVersion: number;
  searchVisa: (country: string) => void;
  serviceType: ServiceType;
  setServiceType: (service: ServiceType) => void;
} | null>(null);

function serviceFrom(value?: string | null): ServiceType {
  return searchGuides.find(item => item.service === value)?.service ?? "tour";
}

export function HomepageSearchProvider({ initialService, children, initialVisaCountry = "", initialVisa = false }: { initialService?: string; children: ReactNode; initialVisaCountry?: string; initialVisa?: boolean }) {
  const [serviceType, selectService] = useState<ServiceType>(serviceFrom(initialService));
  const [visaCountry, setVisaCountry] = useState(initialVisaCountry);
  const [visaSearchVersion, setVisaSearchVersion] = useState(initialVisa ? 1 : 0);
  useEffect(() => {
    function restore() {
      const query = new URLSearchParams(location.search);
      selectService(serviceFrom(query.get("travel_type")));
      setVisaCountry(query.get("country") ?? "");
    }
    restore();
    const hero = document.querySelector<HTMLElement>("[data-homepage-hero]");
    if (hero) hero.dataset.ready = "true";
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  const setServiceType = useCallback((service: ServiceType) => {
    if (matchMedia("(max-width: 639px)").matches) {
      if (service !== serviceType) {
        window.history.replaceState(null, "", "/?travel_type=" + service);
        setVisaCountry("");
        setVisaSearchVersion(0);
      }
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    selectService(service);
  }, [serviceType]);

  const value = useMemo(() => ({ serviceType, setServiceType, visaCountry, setVisaCountry, visaSearchVersion,
    searchVisa: (country: string) => { setVisaCountry(country); setVisaSearchVersion(version => version + 1); },
  }), [serviceType, setServiceType, visaCountry, visaSearchVersion]);
  return <SearchServiceContext.Provider value={value}>{children}</SearchServiceContext.Provider>;
}

export function useHomepageSearchService() {
  const context = useContext(SearchServiceContext);
  if (!context) throw new Error("Homepage search requires its provider");
  return context;
}

export function HomepageSearchGuide({ content }: { content: Record<string, string> }) {
  const { serviceType } = useHomepageSearchService();
  const guide = searchGuides.find((item) => item.service === serviceType)!;
  const body = (content[guide.key] ?? guide.text).trim();
  if (!body) return null;
  const parts = body.replace(/\r\n/g, "\n").split(/\n### /);
  const introduction = parts.shift() || "";
  const heading = introduction.match(/^## ([^\n]+)/)?.[1] || `راهنمای ${guide.label}`;
  const introBody = introduction.replace(/^## [^\n]+\n*/, "").trim();
  const group = `home-search-guide-${serviceType}`;

  return (
    <section className={styles.section} aria-labelledby="home-search-guide-title" data-search-guide={serviceType} dir="rtl">
      <Container className={styles.layout}>
        <header className={styles.header}>
          <h2 id="home-search-guide-title">{heading}</h2>
          <a href="/contact/">از کارشناس سفر بپرسید <span aria-hidden="true">←</span></a>
        </header>
        {(parts.length > 0 || introBody) && (
          <div className={styles.entries} key={serviceType}>
            {introBody && <GuideEntry group={group} title="دربارهٔ این راهنما" content={introBody} />}
            {parts.map((part, index) => {
              const firstLine = part.indexOf("\n");
              const title = firstLine < 0 ? part : part.slice(0, firstLine);
              return (
                <GuideEntry
                  key={index}
                  group={group}
                  title={title}
                  content={firstLine < 0 ? "" : part.slice(firstLine).trim()}
                />
              );
            })}
          </div>
        )}
      </Container>
    </section>
  );
}

function GuideEntry({ group, title, content }: { group: string; title: string; content: string }) {
  return (
    <details name={group} className={styles.entry}>
      <summary>{title}</summary>
      <RichText className={styles.answer} content={content} />
    </details>
  );
}
