"use client";
import { useEffect, useState } from "react";
import { PUBLIC_API_BASE_URL } from "@/lib/api/client";
type Terms = {
  agreements: { code: string; title: string; startsAt: string; endsAt: string | null }[];
  rates: { code: string; title: string; kind: string; value: string; currencyCode: string | null }[];
};
export function AvinaAgencyTerms() {
  const [terms, setTerms] = useState<Terms | null>(null);
  useEffect(() => {
    let active = true;
    fetch(`${PUBLIC_API_BASE_URL}/account/agency/terms`, { cache: "no-store", credentials: "include" }).then(async response => {
      if (!response.ok) return;
      const { data } = await response.json() as { data: Terms };
      if (active && data && (data.agreements.length || data.rates.length)) setTerms(data);
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  if (!terms) return null;
  return <section className="rounded-2xl border border-border bg-white p-5">
      <h2 className="font-bold">شرایط همکاری آژانس</h2>
      <ul className="mt-2 space-y-2">
        {terms.agreements.map(item => <li key={item.code}>{item.title} · <bdi>{item.code}</bdi></li>)}
        {terms.rates.map(item => <li key={item.code}>{item.title} · <bdi>{item.value} {item.currencyCode ?? (item.kind.endsWith("_PERCENT") ? "%" : "")}</bdi></li>)}
      </ul>
    </section>;
}
