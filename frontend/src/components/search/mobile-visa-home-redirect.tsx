"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function MobileVisaHomeRedirect({ country }: { country?: string }) {
  const router = useRouter();
  useEffect(() => {
    if (!window.matchMedia("(max-width: 639px)").matches) return;
    const query = new URLSearchParams({ travel_type: "visa" });
    if (country?.trim()) query.set("country", country.trim());
    router.replace(`/?${query}#home-visa-results`);
  }, [country, router]);
  return null;
}
