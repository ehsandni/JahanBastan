import type { Metadata } from "next";
import { MobileDestinationDirectory } from "@/components/content/mobile-destination-directory";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";

import { apiGet } from "@/lib/api/client";
import { normalizePublicSlug, publicSlugPath, type PublicSearchParams } from "@/lib/public-slug-path";
import { DestinationDirectory, type Country } from "../../directory";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<PublicSearchParams>;
};

const getCountry = cache(async (slug: string) => {
  const country = await apiGet<Country>(`/countries/${encodeURIComponent(slug)}`).catch(() => null);
  if (country) return country;
  const countries = await apiGet<{ items: Country[] }>("/countries", { cache: "no-store" });
  return countries.items.find(item => item.slug === slug) ?? null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = normalizePublicSlug((await params).slug);
  const country = await getCountry(slug);
  return country ? {
    title: `مقصدهای گردشگری ${country.name}`,
    alternates: { canonical: publicSlugPath("destinations/country", country.slug) },
  } : {};
}

export default async function CountryDestinations({ params, searchParams }: Props) {
  const slug = normalizePublicSlug((await params).slug);
  const [country, query] = await Promise.all([getCountry(slug), searchParams]);
  if (!country) notFound();
  if (country.slug !== slug) {
    redirect(publicSlugPath("destinations/country", country.slug, query));
  }
  const search = typeof query.search === "string" ? query.search : undefined;
  const destinations = await apiGet<{ items: { id: number; title: string; slug: string; country: string; imageId: number | null }[] }>(`/destinations?pageSize=100&country=${encodeURIComponent(country.name)}`, { cache: "no-store" });
  return <><MobileDestinationDirectory countries={[]} destinations={destinations.items} selectedCountry={country.name} /><div className="hidden sm:block"><DestinationDirectory country={country.name} profile={country} search={search} /></div></>;
}
