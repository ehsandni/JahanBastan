"use client";

import Link from "next/link";
import { ArrowLeftIcon } from "@/components/layout/site-icons";
import styles from "./tour-reservation.module.css";
import { useEffect, useState } from "react";
import { CombinedTourCheckout, type TourCheckoutSelection } from "./combined-tour-checkout";

type SavedSelection = { selection: TourCheckoutSelection; returnHref: string };

export function TourCheckoutPageContent({ selectionId }: { selectionId: string | null }) {
  const [saved, setSaved] = useState<SavedSelection | null | undefined>(undefined);

  useEffect(() => {
    let stored: SavedSelection | null = null;
    if (selectionId) {
      try {
        const raw = sessionStorage.getItem(`tour-checkout:${selectionId}`);
        if (raw) stored = JSON.parse(raw);
      } catch {
        // The visitor can return to the tour list if the selection is unavailable.
      }
    }
    setSaved(stored?.selection?.tourId ? stored : null);
  }, [selectionId]);

  const returnHref = saved?.returnHref && /^\/tours\/[^/\\?#]+\/?(?:\?[^#]*)?#tour-booking$/.test(saved.returnHref)
    ? saved.returnHref
    : "/tours/";

  return (
    <>
      <header className={styles.heading}>
        <h1>رزرو تور</h1>
        {saved !== undefined && (
          <Link href={returnHref} className={styles.back}>
            <ArrowLeftIcon aria-hidden="true" className="size-4 rotate-180" />
            {returnHref === "/tours/" ? "بازگشت به فهرست تورها" : "بازگشت به هتل‌ها و قیمت‌ها"}
          </Link>
        )}
      </header>
      {saved === undefined ? (
        <p className={styles.status} role="status">در حال آماده‌سازی رزرو…</p>
      ) : saved ? (
        <CombinedTourCheckout {...saved.selection} />
      ) : (
        <p className={styles.status}>برای ادامه، تور و اتاق موردنظر را دوباره انتخاب کنید.</p>
      )}
    </>
  );
}
