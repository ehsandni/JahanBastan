import Image from "next/image";
import Link from "next/link";
import { MobileFaq } from "@/components/content/mobile-faq";
import { PUBLIC_API_BASE_URL } from "@/lib/api/client";
import styles from "./installment-mobile.module.css";

export function InstallmentMobileIntro({ title, intro, bannerId, minimumDownPaymentPercent, maximumMonths, contactHref }: { title: string; intro: string; bannerId: number | null; minimumDownPaymentPercent: number; maximumMonths: number; contactHref: string }) {
  return <section className={styles.hero} aria-labelledby="mobile-installment-title">
    <div className={styles.heroCopy}><h1 id="mobile-installment-title">{title}</h1><p>{intro}</p></div>
    {bannerId ? <div className={styles.art}><Image src={`${PUBLIC_API_BASE_URL}/media/${bannerId}`} alt="" fill priority sizes="(max-width: 639px) 100vw, 1px" className="object-cover" /></div> : null}
    <dl className={styles.terms}><div><dt>حداقل پیش‌پرداخت</dt><dd>{minimumDownPaymentPercent.toLocaleString("fa-IR")}٪ از مبلغ خرید</dd></div><div><dt>مدت بازپرداخت</dt><dd>تا {maximumMonths.toLocaleString("fa-IR")} ماه</dd></div></dl>
    <a className={styles.primary} href="#installment-calculator">محاسبه اقساط سفر<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2m4 0h2m-8 4h2m4 0h2m-8 3h2m4 0h2"/></svg></a>
    <Link className={styles.secondary} href={contactHref}>دریافت مشاوره اقساط <span aria-hidden="true">←</span></Link>
    <p className={styles.heroNote}>سقف اعتبار و شرایط نهایی پس از بررسی پرونده تعیین می‌شود.</p>
  </section>;
}

export function InstallmentMobileGuide({ minimumDownPaymentPercent, maximumMonths }: { minimumDownPaymentPercent: number; maximumMonths: number }) {
  const steps = [
    { title: "انتخاب سفر و برآورد اقساط", text: `مبلغ سفر و پیش‌پرداخت را مشخص کنید و طرح بازپرداخت تا ${maximumMonths.toLocaleString("fa-IR")} ماه را بررسی کنید.` },
    { title: "مشاوره و اعتبارسنجی", text: "سقف اعتبار با بررسی کد ملی و اعتبار صادرکننده چک تعیین می‌شود. شرایط ضمانت متناسب با پرونده اعلام خواهد شد." },
    { title: "تأیید شرایط و پرداخت", text: `پس از تأیید کارشناس، حداقل ${minimumDownPaymentPercent.toLocaleString("fa-IR")}٪ مبلغ خرید را پرداخت می‌کنید و مانده به‌همراه کارمزد در چک‌های ماهانه تسویه می‌شود.` },
  ];
  return <section className={styles.guide} aria-labelledby="mobile-installment-guide-title"><h2 id="mobile-installment-guide-title">مراحل خرید اقساطی</h2><ol>{steps.map((step, index) => <li key={step.title}><span aria-hidden="true">{(index + 1).toLocaleString("fa-IR")}</span><div><h3>{step.title}</h3><p>{step.text}</p></div></li>)}</ol></section>;
}

export function InstallmentMobileFaq() {
  return <div className={styles.faq}><MobileFaq items={[
      { id: "approval", question: "آیا نتیجه محاسبه‌گر قطعی است؟", answer: "خیر. مبلغ نمایش‌داده‌شده برآورد اولیه است. تأیید نهایی مبلغ و برنامه پرداخت پس از اعتبارسنجی و بررسی کارشناس فروش انجام می‌شود." },
      { id: "guarantee", question: "آیا چک ضمانت لازم است؟", answer: "شرایط چک ضمانت متناسب با پرونده اعلام می‌شود. اعتبار صادرکننده چک نیز پیش از تأیید نهایی بررسی خواهد شد." },
      { id: "limit", question: "سقف خرید اقساطی چقدر است؟", answer: "سقف اعتبار برای هر متقاضی پس از بررسی کد ملی و اعتبارسنجی تعیین می‌شود. برای بررسی شرایط پرونده خود با کارشناس فروش مشورت کنید." },
    ]} /></div>;
}

export function InstallmentServiceIcon({ name }: { name: string }) {
  return <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{name === "hotel" ? <><path d="M3 21V7h18v14M7 7V3h10v4M8 11h2m4 0h2m-8 4h2m4 0h2M10 21v-3h4v3"/></> : name === "flight" ? <path d="m21 3-6 18-3-9-9-3 18-6ZM12 12l9-9"/> : name === "visa" ? <><rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M8 17h8M9 10h6"/></> : name === "tour" ? <><rect x="5" y="7" width="14" height="14" rx="2"/><path d="M9 7V3h6v4M9 10v8m6-8v8"/></> : <><path d="M3 7l9-4 9 4v13l-9-4-9 4V7ZM12 3v13M3 7l9 4 9-4"/></>}</svg>;
}
