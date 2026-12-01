"use client";

import { type FormEvent, useRef, useState } from "react";
import { PUBLIC_API_BASE_URL } from "@/lib/api/client";

const fieldClass = "mt-2 block w-full rounded-xl border border-border bg-white px-4 py-3 focus:border-brand";

export function RecruitmentForm() {
  const requestId = useRef("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      requestId.current ||= crypto.randomUUID();
      const application = JSON.stringify({
        id: requestId.current,
        fullName: fields.get("fullName"), phone: fields.get("phone"),
        email: fields.get("email") || null, city: fields.get("city") || null,
        position: fields.get("position"), experience: fields.get("experience"),
      });
      const resume = fields.get("resume");
      let body: BodyInit = application;
      let endpoint = "/recruitment";
      if (resume instanceof File && resume.name) {
        if (resume.size > 5 * 1024 * 1024) throw new Error("حجم رزومه باید حداکثر ۵ مگابایت باشد.");
        const upload = new FormData();
        upload.set("application", application);
        upload.set("resume", resume);
        body = upload;
        endpoint = "/recruitment/with-resume";
      }
      const response = await fetch(PUBLIC_API_BASE_URL + endpoint, {
        method: "POST",
        headers: typeof body === "string" ? { "Content-Type": "application/json" } : undefined,
        body,
      });
      if (response.status === 413) throw new Error("حجم رزومه باید حداکثر ۵ مگابایت باشد.");
      if (response.status === 415) throw new Error("یک فایل PDF معتبر برای رزومه انتخاب کنید.");
      if (response.status === 422) throw new Error("نام، شماره تماس، ایمیل و اطلاعات شغلی را بررسی کنید.");
      if (response.status === 429) throw new Error("تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.");
      if (!response.ok) throw new Error("ثبت درخواست انجام نشد. دوباره تلاش کنید.");
      setSent(true);
    } catch (cause) {
      setError(cause instanceof TypeError ? "ارتباط با سایت برقرار نشد. دوباره تلاش کنید." : cause instanceof Error ? cause.message : "ثبت درخواست انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) return <p role="status" className="rounded-2xl bg-surface-muted p-6 font-bold text-brand">درخواست همکاری شما ثبت شد. در صورت دعوت به مصاحبه، با شما تماس می‌گیریم.</p>;

  return (
    <form onSubmit={submit} className="rounded-3xl border border-border bg-white p-5 shadow-sm sm:p-8">
      <fieldset disabled={busy} className="grid gap-5 sm:grid-cols-2">
        <label>نام و نام خانوادگی<input className={fieldClass} name="fullName" autoComplete="name" required maxLength={150} /></label>
        <label>شماره تماس<input className={fieldClass} name="phone" type="tel" dir="ltr" autoComplete="tel" required maxLength={32} placeholder="۰۹۱۲۱۲۳۴۵۶۷" /></label>
        <label>ایمیل (اختیاری)<input className={fieldClass} name="email" type="email" dir="ltr" autoComplete="email" maxLength={254} /></label>
        <label>شهر محل سکونت (اختیاری)<input className={fieldClass} name="city" autoComplete="address-level2" maxLength={100} /></label>
        <label className="sm:col-span-2">موقعیت شغلی موردنظر<input className={fieldClass} name="position" required maxLength={120} placeholder="مثلاً کارشناس فروش تور" /></label>
        <label className="sm:col-span-2">سوابق کاری و مهارت‌ها<textarea className={fieldClass} name="experience" rows={5} required maxLength={4000} /></label>
        <label className="sm:col-span-2">فایل رزومه (اختیاری)
          <input className={fieldClass} type="file" name="resume" accept=".pdf,application/pdf" aria-describedby="resume-hint" />
          <span id="resume-hint" className="mt-1 block text-sm text-muted">فایل PDF، حداکثر ۵ مگابایت</span>
        </label>
      </fieldset>
      {error && <p role="alert" className="mt-4 text-red-700">{error}</p>}
      <button disabled={busy} className="mt-6 rounded-xl bg-brand px-6 py-3 font-bold text-white disabled:opacity-60">{busy ? "در حال ثبت…" : "ارسال درخواست همکاری"}</button>
    </form>
  );
}
