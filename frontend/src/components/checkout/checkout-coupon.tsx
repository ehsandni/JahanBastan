"use client";

import { useId, useState, type ReactNode } from "react";

export type Coupon = { code: string; discount: string; gross: string; net: string };
type Total = { currencyCode: string; amount: string };

export function couponRequest(coupon: Coupon | null) {
  return coupon ? { coupon: { code: coupon.code, discount: coupon.discount } } : {};
}

const rial = (amount: string) => BigInt(amount).toLocaleString("fa-IR") + " ریال";

export function CheckoutCoupon({ totals, summary, endpoint, selection, applied, onApply, disabled, onPending }: {
  totals: Total[];
  summary: ReactNode;
  endpoint: string;
  selection: { quoteVersion?: string | null; productIds?: string[]; passengerIds?: number[] };
  applied: Coupon | null;
  onApply: (value: Coupon | null) => void;
  disabled: boolean;
  onPending: (busy: boolean) => void;
}) {
  const id = useId();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const eligible = totals.length > 0 && totals.every(line => line.currencyCode === "IRR");

  async function apply() {
    if (disabled || loading || !eligible) return;
    if (!code.trim() || /\s/.test(code.trim())) {
      setError("کد تخفیف را بدون فاصله وارد کنید.");
      return;
    }
    setLoading(true);
    onPending(true);
    setError("");
    try {
      const response = await fetch(endpoint + "/review", {
        method: "POST", credentials: "include", cache: "no-store",
        headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
        body: JSON.stringify({ ...selection, coupon: { code: code.trim() } }),
        signal: AbortSignal.timeout(25000),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.coupon || !selection.quoteVersion ||
          !["net", "gross", "discount"].every(k => typeof result.coupon[k] === "string" && /^[0-9]{1,24}$/.test(result.coupon[k])) || result.quoteVersion !== selection.quoteVersion) {
        setError(typeof result?.detail === "string" ? result.detail : "کد بررسی نشد. دوباره تلاش کنید.");
        return;
      }
      onApply(result.coupon);
    } catch {
      setError("اتصال برقرار نشد. دوباره تلاش کنید.");
    } finally {
      setLoading(false);
      onPending(false);
    }
  }

  return <section aria-label="خلاصه مبلغ خرید" className="min-w-0 space-y-4 rounded-2xl border border-border bg-white p-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2 text-muted">
      <span>جمع خرید</span><strong className="text-brand">{applied ? rial(applied.gross) : summary}</strong>
    </div>
    {!eligible ? <p className="text-xs leading-6 text-muted">تخفیف فقط برای خرید کاملاً ریالی فعال است.</p> :
      applied ? <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 p-3 text-emerald-800">
        <span className="break-all font-bold">کد <bdi>{applied.code}</bdi> اعمال شد</span>
        <button type="button" disabled={disabled} onClick={() => { onApply(null); setCode(""); }} className="min-h-10 px-2 font-bold underline underline-offset-4">حذف کد</button>
      </div> : <div>
        <label htmlFor={id} className="mb-2 flex items-center gap-2 font-bold text-brand">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4Z M9 15l6-6 M9 9h.1 M15 15h.1"/></svg>
          کد تخفیف
        </label>
        <div className="flex flex-wrap gap-2">
          <input id={id} dir="ltr" autoComplete="off" maxLength={64} disabled={disabled || loading}
            className="min-h-11 min-w-0 flex-1 basis-32 rounded-xl border border-border px-3 text-base focus:ring-2 focus:ring-brand"
            value={code} aria-invalid={!!error} aria-describedby={id + "-error"}
            onChange={event => { event.stopPropagation(); setCode(event.target.value); setError(""); }}
            onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); void apply(); } }} />
          <button type="button" className="min-h-11 rounded-xl bg-blue-50 px-4 font-bold text-brand disabled:opacity-60" disabled={disabled || loading} onClick={() => void apply()}>{loading ? "بررسی…" : "اعمال کد"}</button>
        </div>
        <p id={id + "-error"} role="alert" className="mt-1 text-xs leading-6 text-red-700">{error}</p>
      </div>}
    <div aria-live="polite" className="space-y-3 border-t border-dashed border-border pt-3">
      {applied && <div className="flex flex-wrap justify-between gap-2 text-emerald-700"><span>تخفیف</span><strong>{rial(applied.discount)}</strong></div>}
      <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-brand"><span>قابل پرداخت</span><strong className="text-lg">{applied ? rial(applied.net) : summary}</strong></div>
    </div>
  </section>;
}
