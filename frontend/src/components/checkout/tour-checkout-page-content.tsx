"use client";

import Link from "next/link";
import { ArrowLeftIcon } from "@/components/layout/site-icons";
import styles from "./tour-reservation.module.css";
import { useSyncExternalStore } from "react";
import { CombinedTourCheckout, type TourCheckoutSelection } from "./combined-tour-checkout";

type SavedSelection = { selection: TourCheckoutSelection; returnHref: string };

function subscribeToStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function readStorage(selectionId: string | null) {
  try {
    return selectionId ? sessionStorage.getItem(`tour-checkout:${selectionId}`) : null;
  } catch {
    return null;
  }
}

function parseSelection(raw: string | null | undefined): SavedSelection | null | undefined {
  if (!raw) return raw === undefined ? undefined : null;
  try {
    const stored: SavedSelection | null = JSON.parse(raw);
    return stored?.selection?.tourId ? stored : null;
  } catch {
    return null;
  }
}

export function TourCheckoutPageContent({ selectionId }: { selectionId: string | null }) {
  const raw = useSyncExternalStore(subscribeToStorage, () => readStorage(selectionId), () => undefined);
  const saved = parseSelection(raw);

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
        <CombinedTourCheckout key={selectionId} {...saved.selection} />
      ) : (
        <p className={styles.status}>برای ادامه، تور و اتاق موردنظر را دوباره انتخاب کنید.</p>
      )}
    </>
  );
}
