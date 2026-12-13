"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function MobileVisaHomeRedirect({ country }: { country?: string }) {
  const router = useRouter();
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    if (!window.matchMedia("(max-width: 639px)").matches) return;
    const query = new URLSearchParams({ travel_type: "visa" });
    if (country?.trim()) query.set("country", country.trim());
    router.replace(`/?${query}#home-visa-results`);
    const timer = window.setTimeout(() => setTimedOut(true), 12000);
    return () => window.clearTimeout(timer);
  }, [country, router]);
  if (timedOut) return null;
  return <div data-visa-redirect role="status" className="hidden">در حال بارگذاری ویزاها…</div>;
}
