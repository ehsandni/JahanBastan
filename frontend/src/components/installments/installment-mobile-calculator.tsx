"use client";

import { useRef } from "react";
import { JalaliDateInput } from "@/components/admin/jalali-date-input";
import { formatCurrency } from "@/lib/currency";
import styles from "./installment-mobile.module.css";

type Props = {
  amount: number; downPayment: number; feeRate: number; months: number; firstPaymentDate: string;
  allowedTerms: number[]; minimumPercent: number; maximumFeeRate: number; expertHref: string; schedule: string[];
  result: { minimumDownPayment: number; safeDownPayment: number; safeFeeRate: number; monthly: number; total: number; installmentFee: number };
  onAmount: (value: number) => void; onDownPayment: (value: number) => void; onFeeRate: (value: number) => void; onMonths: (value: number) => void; onDate: (value: string) => void;
};
const fa = (value: number) => value.toLocaleString("fa-IR");
function parseAmount(value: string) { const parsed = Number(value.replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[^0-9]/g, "")); return Number.isFinite(parsed) ? parsed : 0; }

export function InstallmentMobileCalculator(p: Props) {
  const resultRef = useRef<HTMLDivElement>(null);
  return <section className={styles.mobileCalculator} aria-labelledby="mobile-calculator-title">
    <header><h2 id="mobile-calculator-title">اقساط سفرتان را محاسبه کنید</h2><p>مبلغ خرید و پیش‌پرداخت را وارد کنید تا برآورد پرداخت‌ها را ببینید.</p></header>
    <form className={styles.form} onSubmit={e => { e.preventDefault(); resultRef.current?.focus({ preventScroll: true }); resultRef.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" }); }}>
      <label>مبلغ خرید<span className={styles.moneyInput}><input aria-label="مبلغ خرید" inputMode="numeric" value={p.amount ? fa(p.amount) : ""} onChange={e => p.onAmount(parseAmount(e.target.value))} required /><span>تومان</span></span></label>
      <label>پیش‌پرداخت<span className={styles.moneyInput}><input aria-label="پیش‌پرداخت" inputMode="numeric" value={p.downPayment ? fa(p.downPayment) : ""} onChange={e => p.onDownPayment(parseAmount(e.target.value))} onBlur={() => p.onDownPayment(p.result.safeDownPayment)} /><span>تومان</span></span><small>حداقل {fa(p.minimumPercent)}٪ مبلغ خرید: {formatCurrency(p.result.minimumDownPayment, "IRT")}</small></label>
      {p.downPayment < p.result.minimumDownPayment || p.downPayment > p.amount ? <p className={styles.adjustment} role="status">در برآورد، پیش‌پرداخت {formatCurrency(p.result.safeDownPayment, "IRT")} در نظر گرفته می‌شود.</p> : null}
      <fieldset><legend>مدت بازپرداخت</legend><div className={styles.termOptions}>{p.allowedTerms.map(term => <button key={term} type="button" aria-pressed={p.months === term} onClick={() => p.onMonths(term)}>{fa(term)} ماه</button>)}</div></fieldset>
      <p className={styles.feeCaption}>کارمزد محاسبه: ماهانه {fa(p.result.safeFeeRate)}٪</p>
      <details className={styles.advanced}><summary>کارمزد و زمان‌بندی چک‌ها</summary><div><label>کارمزد ماهانه (درصد)<input type="number" inputMode="decimal" min="0" max={p.maximumFeeRate} step="any" value={p.feeRate} onChange={e => p.onFeeRate(Number(e.target.value) || 0)} onBlur={() => p.onFeeRate(p.result.safeFeeRate)} /><small>حداکثر قابل انتخاب: {fa(p.maximumFeeRate)}٪</small></label><label>تاریخ اولین چک (اختیاری)<JalaliDateInput ariaLabel="تاریخ اولین چک (اختیاری)" className={styles.dateInput} min={new Date().toISOString().slice(0, 10)} value={p.firstPaymentDate || null} onChange={value => p.onDate(value ?? "")} /></label></div></details>
      <button className={styles.primary} type="submit" disabled={p.amount <= 0}>مشاهده برآورد اقساط <span aria-hidden="true">↓</span></button>
    </form>
    <div className={styles.result} ref={resultRef} tabIndex={-1} aria-labelledby="mobile-calculation-result">
      <h3 id="mobile-calculation-result">برآورد پرداخت شما</h3>
      {p.amount > 0 ? <><div className={styles.monthly}><span>مبلغ هر چک</span><strong aria-live="polite">{formatCurrency(p.result.monthly, "IRT")}</strong><small>{fa(p.months)} چک ماهانه</small></div><dl><div><dt>پیش‌پرداخت</dt><dd>{formatCurrency(p.result.safeDownPayment, "IRT")}</dd></div><div><dt>کارمزد کل اقساط</dt><dd>{formatCurrency(p.result.installmentFee, "IRT")}</dd></div><div className={styles.total}><dt>کل مبلغ قابل پرداخت</dt><dd>{formatCurrency(p.result.total, "IRT")}</dd></div></dl></> : <p>برای مشاهده برآورد، مبلغ خرید را وارد کنید.</p>}
      <p className={styles.estimateNote}>این مبالغ برآورد اولیه‌اند. تأیید نهایی پس از اعتبارسنجی و بررسی کارشناس فروش انجام می‌شود.</p>
      <details className={styles.schedule}><summary>جزئیات {fa(p.months)} چک ماهانه</summary><ol>{p.schedule.map((date, index) => <li key={index}><span>چک {fa(index + 1)}<small>{date}</small></span><b>{formatCurrency(p.result.monthly, "IRT")}</b></li>)}</ol></details>
      <a className={styles.primary} href={p.expertHref}>دریافت مشاوره اقساط <span aria-hidden="true">←</span></a>
      <button className={styles.print} type="button" onClick={() => window.print()}>نسخه چاپی برآورد</button>
    </div>
  </section>;
}
