"use client";

import Link from "next/link";
import { TripCard } from "@/components/trip-card";
import { useEffect, useState } from "react";

import { hasTourContract, tourAmountText, type TourInvoice } from "@/components/checkout/erp-tour-checkout";
import { PUBLIC_API_BASE_URL } from "@/lib/api/client";
import { formatPersianDate, formatPersianDateTime } from "@/lib/persian-date";

const endpoint = `${PUBLIC_API_BASE_URL}/account/erp-tour-checkouts`;

function invoiceStatus(item: TourInvoice) {
  if (item.state === "cancelled") return "قرارداد لغو شده است.";
  if (item.state === "expired") return "اعتبار پیش‌فاکتور به پایان رسیده است.";
  if (!hasTourContract(item)) return "تأیید قرارداد هنوز کامل نشده است.";
  return "در انتظار اتصال درگاه";
}

export function ErpTourInvoices({ onLoaded, tripView = false }: { onLoaded?: (hasOrders: boolean) => void; tripView?: boolean }) {
  const [items, setItems] = useState<TourInvoice[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [retrying, setRetrying] = useState<string | null>(null);
  const [retryMessage, setRetryMessage] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    fetch(endpoint, { cache: "no-store", credentials: "include", signal: abort.signal })
      .then(async response => {
        if (!response.ok) throw new Error("invoice_list_unavailable");
        return await response.json() as TourInvoice[];
      })
      .then(rows => {
        if (abort.signal.aborted) return;
        setLoadFailed(false);
        setItems(rows);
        onLoaded?.(rows.length > 0);
      })
      .catch(() => {
        if (abort.signal.aborted) return;
        setLoadFailed(true);
        if (!tripView) onLoaded?.(false);
      });
    return () => abort.abort();
  }, [loadAttempt, onLoaded, tripView]);

  async function retry(item: TourInvoice) {
    setRetrying(item.id);
    setRetryMessage("");
    try {
      const response = await fetch(`${endpoint}/${encodeURIComponent(item.id)}/retry`, {
        method: "POST", credentials: "include", cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) {
        setRetryMessage(typeof data.detail === "string" ? data.detail : "بررسی ثبت قرارداد انجام نشد.");
        return;
      }
      setItems(current => current.map(row => row.id === item.id ? data as TourInvoice : row));
    } catch {
      setRetryMessage("ارتباط برای بررسی ثبت قرارداد برقرار نشد.");
    } finally {
      setRetrying(null);
    }
  }

  function invoiceAction(item: TourInvoice) {
    if (hasTourContract(item) && ["awaiting_payment", "expired"].includes(item.state)) {
      return <Link href={`/payment/waiting/?tour=${encodeURIComponent(item.id)}`} className="inline-flex min-h-11 items-center rounded-xl bg-brand px-3 font-bold text-white">مشاهده پیش‌فاکتور</Link>;
    }
    if (item.state === "cancelled") return null;
    return (
      <button type="button" disabled={retrying !== null} onClick={() => void retry(item)} className="min-h-11 rounded-xl bg-brand px-3 font-bold text-white disabled:opacity-60">
        {retrying === item.id ? "در حال بررسی…" : "پیگیری ثبت قرارداد"}
      </button>
    );
  }

  if (tripView && loadFailed) return <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
    دریافت قراردادهای تور انجام نشد. <button type="button" className="font-bold underline" onClick={() => setLoadAttempt(value => value + 1)}>تلاش دوباره</button>
  </p>;
  if (!items.length) return null;
  if (tripView) return (
    <section aria-label="رزروهای تور" className="space-y-3">
      {items.map(item => (
        <TripCard key={item.id} title={item.title} status={invoiceStatus(item)} amount={tourAmountText(item.totals)}
          subtitle={[formatPersianDate(item.departureDate), item.hotelName].filter(Boolean).join(" · ")}
          contractNumber={hasTourContract(item) ? item.contractNumber : null}
          facts={[
            { label: "تاریخ سفر", value: formatPersianDate(item.departureDate) },
            { label: "هتل", value: item.hotelName },
            { label: "مسافران", value: `${item.passengerCount.toLocaleString("fa-IR")} نفر` },
            { label: "زمان ثبت درخواست", value: formatPersianDateTime(item.createdAt) },
          ]}>
          <div>{invoiceAction(item)}</div>
        </TripCard>
      ))}
      {retryMessage && <p role="status" className="text-sm text-muted">{retryMessage}</p>}
    </section>
  );
  return <section className="rounded-2xl border border-border bg-white p-5">
    <h2 className="font-black text-brand">پیش‌فاکتورهای تور</h2>
    <ul className="mt-3 divide-y divide-border">
      {items.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm">
        <div><h3 className="font-bold text-brand">{item.title}</h3><p className="mt-1 text-muted">{item.hotelName} · {formatPersianDate(item.departureDate)}</p><p className="mt-1 text-muted">{invoiceStatus(item)}</p></div>
        {hasTourContract(item) && <span>شماره قرارداد <bdi>{item.contractNumber}</bdi></span>}
        <strong>{tourAmountText(item.totals)}</strong>
        {invoiceAction(item)}
      </li>)}
    </ul>
    {retryMessage && <p className="mt-3 text-sm text-muted" role="status">{retryMessage}</p>}
  </section>;
}

export function ErpTourInvoiceStatus({ id }: { id: string }) {
  const [item, setItem] = useState<TourInvoice | null>(null);
  const [attempt, retry] = useState(0);
  const [error, setError] = useState(0);
  const [insurance, setInsurance] = useState<{ sandbox: boolean; policies: { id: string; passengerName: string; ready: boolean }[] }>();
  useEffect(() => {
    const abort = new AbortController();
    fetch(`${endpoint}/${encodeURIComponent(id)}`, { cache: "no-store", signal: abort.signal })
      .then(async response => { if (!response.ok) { setError(response.status); return; } setItem(await response.json() as TourInvoice); })
      .catch(() => { if (!abort.signal.aborted) setError(503); });
    return () => abort.abort();
  }, [id, attempt]);
  useEffect(() => {
    if (!item?.contractNumber) return;
    const abort = new AbortController();
    fetch(`${endpoint}/${encodeURIComponent(id)}/insurance`, { credentials: "include", cache: "no-store", signal: abort.signal })
      .then(async response => { if (response.ok && !abort.signal.aborted) setInsurance((await response.json()).data); })
      .catch(() => {});
    return () => abort.abort();
  }, [id, item?.contractNumber]);
  function refresh() { setItem(null); setError(0); retry(value => value + 1); }
  if (error === 401 || error === 403) return <Link className="underline" href={"/account/?next=" + encodeURIComponent("/payment/waiting/?tour=" + id)}>برای مشاهدهٔ سفارش وارد حساب خریدار شوید</Link>;
  if (!item) return <p role="status">{error === 404 ? "سفارش در حساب شما پیدا نشد." : error ? "دریافت وضعیت سفارش ممکن نشد." : "در حال دریافت وضعیت سفارش…"} {error > 0 && <button type="button" className="underline" onClick={refresh}>تلاش دوباره</button>}</p>;
  return <section className="space-y-2 rounded-xl border border-border bg-white p-4 text-sm">
    <h2 className="font-bold text-brand">{item.title}</h2>
    <p>پیش‌فاکتور <bdi className="font-bold">{item.preInvoiceNumber}</bdi></p>
    {hasTourContract(item) && <p>شماره قرارداد <bdi className="font-bold">{item.contractNumber}</bdi></p>}
    <p>{item.hotelName} · {formatPersianDate(item.departureDate)}</p>
    <p className="font-black">{tourAmountText(item.totals)}</p>
    {insurance?.sandbox && insurance.policies.length > 0 && <section>
      <h3 className="font-bold">بیمهٔ آزمایشی تور</h3>
      <ul>{insurance.policies.map(policy => <li key={policy.id}>
        {policy.passengerName} · {policy.ready
          ? <a className="underline" href={`${endpoint}/${encodeURIComponent(id)}/insurance/${encodeURIComponent(policy.id)}`}>دریافت بیمه‌نامه</a>
          : "در حال صدور"}
      </li>)}</ul>
    </section>}
    <p>{item.state === "awaiting_payment" && hasTourContract(item) ? `اعتبار پیش‌فاکتور تا ${formatPersianDateTime(item.expiresAt)}` : invoiceStatus(item)}</p>
    {item.state === "awaiting_payment" && <p>پرداخت آنلاین این پیش‌فاکتور فعال نیست. برای هماهنگی پرداخت، شمارهٔ پیش‌فاکتور را به <Link className="font-bold underline" href="/contact/">پشتیبانی</Link> اعلام کنید.</p>}
    <button type="button" className="underline" onClick={refresh}>به‌روزرسانی وضعیت</button>
  </section>;
}
