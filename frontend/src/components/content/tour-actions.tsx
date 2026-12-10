"use client";

import { useState } from "react";

import { useTourPackageHref } from "./use-tour-package-href";
import { PUBLIC_API_BASE_URL } from "@/lib/api/client";
import styles from "./tour-actions.module.css";

export function TourActions({
  initialDepartureId,
  showBookingAction,
  slug,
  title,
}: {
  initialDepartureId?: number;
  showBookingAction: boolean;
  slug: string;
  title: string;
}) {
  const [message, setMessage] = useState("");
  const packageUrl = useTourPackageHref(`${PUBLIC_API_BASE_URL}/tours/${encodeURIComponent(slug)}/package.pdf`, initialDepartureId);

  async function share() {
    const data = { title, text: `مشاهده ${title}`, url: window.location.href };
    if (navigator.share) {
      await navigator.share(data).catch(() => undefined);
      return;
    }
    await navigator.clipboard.writeText(window.location.href);
    setMessage("لینک تور کپی شد.");
  }

  return (
    <div className={`${styles.actions} grid max-w-sm grid-cols-2 gap-2`}>
      <a
        className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-white/40 bg-white/90 px-3 py-2 text-center text-sm font-bold text-brand shadow-sm transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        href={packageUrl}
      >
        <svg className={styles.icon} aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" /></svg>
        <span className={styles.desktopLabel}>دانلود PDF پکیج</span><span className={styles.mobileLabel}>دریافت برنامه تور (PDF)</span>
      </a>
      <button
        className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-white/40 bg-white/90 px-3 py-2 text-center text-sm font-bold text-brand shadow-sm transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        onClick={share}
        type="button"
      >
        <svg className={styles.icon} aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 10.5 6-4m-6 7 6 4"/></svg>
        <span className={styles.desktopLabel}>اشتراک‌گذاری</span><span className={styles.mobileLabel}>اشتراک‌گذاری تور</span>
      </button>
      {showBookingAction ? (
        <button className="col-span-2 hidden min-h-11 w-full rounded-xl bg-accent-strong px-3 py-2 text-center text-xs font-black leading-5 text-white shadow-[0_10px_22px_rgba(223,79,145,0.28)] transition hover:-translate-y-0.5 hover:bg-accent-strong/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:block" onClick={() => { window.location.hash = "tour-booking"; window.requestAnimationFrame(() => document.getElementById("tour-booking")?.scrollIntoView({ behavior: "smooth", block: "center" })); }} type="button">انتخاب تاریخ و هتل خرید</button>
      ) : null}
      <span aria-live="polite" className="sr-only">{message}</span>
    </div>
  );
}
