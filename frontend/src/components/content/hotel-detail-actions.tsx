"use client";

import { useState } from "react";
import styles from "./hotel-detail-mobile.module.css";

export function HotelShareButton({ name }: { name: string }) {
  const [message, setMessage] = useState("");
  async function share() {
    setMessage("");
    if (navigator.share) {
      try { await navigator.share({ title: name, url: window.location.href }); }
      catch (error) { if (!(error instanceof DOMException && error.name === "AbortError")) setMessage("اشتراک‌گذاری انجام نشد. دوباره تلاش کنید."); }
      return;
    }
    try { await navigator.clipboard.writeText(window.location.href); setMessage("لینک هتل کپی شد."); }
    catch { setMessage("کپی لینک انجام نشد. دوباره تلاش کنید."); }
  }
  return <div className={styles.share}>
    <button aria-label="اشتراک‌گذاری هتل" onClick={() => void share()} type="button">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 10.5 6-4m-6 7 6 4"/></svg>
    </button>
    <span role="status">{message}</span>
  </div>;
}
