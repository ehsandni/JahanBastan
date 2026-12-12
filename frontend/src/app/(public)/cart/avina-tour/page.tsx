import { redirect } from "next/navigation";

export default async function LegacyTourCheckout({ searchParams }: { searchParams: Promise<{ offer?: string; hotel?: string }> }) {
  const { offer, hotel } = await searchParams;
  const query = new URLSearchParams();
  if (offer) query.set("offer", offer);
  if (hotel) query.set("hotel", hotel);
  redirect("/tours/checkout/?" + query);
}
