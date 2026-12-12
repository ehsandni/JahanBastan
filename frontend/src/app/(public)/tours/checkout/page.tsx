import type { Metadata } from "next";
import Link from "next/link";

import { ErpTourCheckout } from "@/components/checkout/erp-tour-checkout";
import { Container } from "@/components/ui/container";

export const metadata: Metadata = { title: "خرید تور", robots: { index: false, follow: false } };

export default async function AvinaTourCheckoutPage({ searchParams }: { searchParams: Promise<{ offer?: string; hotel?: string }> }) {
  const { offer, hotel } = await searchParams;
  return <Container className="max-w-4xl py-8 sm:py-12">
    <Link href="/tours/" className="mb-4 inline-block font-bold text-brand">بازگشت به تورها</Link>
    {typeof offer === "string" && /^[a-f0-9-]{36}$/i.test(offer)
      ? <ErpTourCheckout publicationId={offer} initialHotel={typeof hotel === "string" ? hotel.slice(0, 200) : undefined} />
      : <p className="rounded-2xl border border-border bg-white p-5">برای خرید، ابتدا یک تور را انتخاب کنید.</p>}
  </Container>;
}
