import type { Metadata } from "next";
import { TourCheckoutPageContent } from "@/components/checkout/tour-checkout-page-content";
import { Container } from "@/components/ui/container";
import styles from "@/components/checkout/tour-reservation.module.css";

export const metadata: Metadata = {
  title: "رزرو تور",
  robots: { index: false, follow: false },
};

export default async function TourCheckoutPage({ searchParams }: {
  searchParams: Promise<{ selection?: string | string[] }>;
}) {
  const { selection } = await searchParams;
  const selectionId = typeof selection === "string" && /^[0-9a-f-]{36}$/.test(selection) ? selection : null;

  return (
    <section className={styles.page} dir="rtl">
      <Container className={styles.container}>
        <TourCheckoutPageContent selectionId={selectionId} />
      </Container>
    </section>
  );
}
