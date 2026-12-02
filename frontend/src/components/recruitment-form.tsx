"use client";

import { type FormEvent, useRef, useState } from "react";
import {
  abilities, computerSkills, cooperation, history, languages, military, personal,
  questionnaireLabels, selfScores, type Question,
} from "./recruitment-questions";
import { PUBLIC_API_BASE_URL } from "@/lib/api/client";

const fieldClass = "mt-2 block w-full rounded-xl border border-border bg-white px-4 py-3 focus:border-brand";

function Questions({ fields, prefix = "" }: { fields: Question[]; prefix?: string }) {
  return fields.map(({ key, label, options, type, max }) => {
    const name = `question.${prefix}${key}`;
    return <label key={name} className={type === "textarea" ? "sm:col-span-2" : undefined}>
      {label}
      {options ? <select className={fieldClass} name={name}>
        <option value="">انتخاب کنید</option>
        {options.map(option => <option key={option}>{option}</option>)}
      </select> : type === "textarea" ?
        <textarea className={fieldClass} name={name} rows={3} maxLength={500} /> :
        <input className={fieldClass} name={name} type={type ?? "text"} min={type === "number" ? 0 : undefined} max={max} maxLength={220} />}
    </label>;
  });
}

function History({ group, title, max }: { group: keyof typeof history; title: string; max: number }) {
  const [count, setCount] = useState(1);
  return <section className="space-y-3">
    <h3 className="text-lg font-bold text-brand">{title}</h3>
    {Array.from({ length: count }, (_, row) => <fieldset key={row} className="grid gap-4 rounded-2xl border border-border p-4 sm:grid-cols-2">
      <legend className="px-2 text-sm">ردیف {(row + 1).toLocaleString("fa-IR")}</legend>
      <Questions fields={history[group]} prefix={`${group}.${row}.`} />
    </fieldset>)}
    {count < max && <button type="button" className="rounded-xl border border-border px-4 py-2 font-semibold text-brand" onClick={() => setCount(count + 1)}>افزودن ردیف</button>}
  </section>;
}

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
      const answers = Object.fromEntries(Object.keys(questionnaireLabels)
        .map(key => [key, String(fields.get(`question.${key}`) ?? "").trim()])
        .filter(([, value]) => value));
      const computer = fields.getAll("computerSkills").join("، ");
      if (computer) answers.computerSkills = computer;
      const application = JSON.stringify({
        id: requestId.current,
        fullName: fields.get("fullName"), phone: fields.get("phone"),
        email: fields.get("email") || null, city: fields.get("city") || null,
        position: fields.get("position"), experience: fields.get("question.abilities") || "—", answers,
      });
      const resume = fields.get("resume");
      const photo = fields.get("photo");
      const hasResume = resume instanceof File && Boolean(resume.name);
      const hasPhoto = photo instanceof File && Boolean(photo.name);
      let body: BodyInit = application;
      let endpoint = "/recruitment";
      if (hasResume || hasPhoto) {
        if (hasResume && resume.size > 5 * 1024 * 1024) throw new Error("حجم رزومه باید حداکثر ۵ مگابایت باشد.");
        const upload = new FormData();
        upload.set("application", application);
        if (hasResume) upload.set("resume", resume);
        if (hasPhoto) {
          if (photo.size > 2 * 1024 * 1024) throw new Error("حجم عکس باید حداکثر ۲ مگابایت باشد.");
          upload.set("photo", photo);
        }
        body = upload;
        endpoint = "/recruitment/with-resume";
      }
      const response = await fetch(PUBLIC_API_BASE_URL + endpoint, {
        method: "POST",
        headers: typeof body === "string" ? { "Content-Type": "application/json" } : undefined,
        body,
      });
      if (response.status === 413) throw new Error("اندازه فایل‌ها را بررسی کنید. رزومه تا ۵ و عکس تا ۲ مگابایت پذیرفته می‌شود.");
      if (response.status === 415) throw new Error("فرمت فایل را بررسی کنید. رزومه باید PDF و عکس باید JPG یا PNG باشد.");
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
      <fieldset disabled={busy} className="space-y-8">
        <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-4 text-lg font-bold text-brand">اطلاعات شخصی و تماس</legend>
        <label>نام و نام خانوادگی<input className={fieldClass} name="fullName" autoComplete="name" required maxLength={150} /></label>
        <label>شماره همراه<input className={fieldClass} name="phone" type="tel" dir="ltr" autoComplete="tel" required maxLength={32} placeholder="۰۹۱۲۱۲۳۴۵۶۷" /></label>
        <label>ایمیل (اختیاری)<input className={fieldClass} name="email" type="email" dir="ltr" autoComplete="email" maxLength={254} /></label>
        <label>شهر محل سکونت (اختیاری)<input className={fieldClass} name="city" autoComplete="address-level2" maxLength={100} /></label>
        <label className="sm:col-span-2">موقعیت شغلی موردنظر<input className={fieldClass} name="position" required maxLength={120} placeholder="مثلاً کارشناس فروش تور" /></label>
        <Questions fields={personal} />
        <label>عکس پرسنلی (اختیاری)
          <input className={fieldClass} type="file" name="photo" accept=".jpg,.jpeg,.png,image/jpeg,image/png" />
          <span className="mt-1 block text-sm text-muted">JPG یا PNG، حداکثر ۲ مگابایت</span>
        </label>
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2"><legend className="mb-3 text-lg font-bold text-brand">خدمت نظام وظیفه</legend><Questions fields={military} /></fieldset>
        <History group="education" title="سوابق تحصیلی و آموزشی از آخرین مدرک" max={5} />
        <History group="employment" title="تجربیات شغلی از آخرین سابقه" max={5} />
        <fieldset className="grid gap-4"><legend className="mb-3 text-lg font-bold text-brand">تسلط به زبان‌های خارجی</legend>
          <fieldset className="grid gap-3 sm:grid-cols-3"><legend className="mb-2">انگلیسی</legend><Questions fields={languages.english} prefix="english." /></fieldset>
          <fieldset className="grid gap-3 sm:grid-cols-2"><legend className="mb-2">زبان دیگر</legend><Questions fields={languages.otherLanguage} prefix="otherLanguage." /></fieldset>
        </fieldset>
        <fieldset className="grid gap-3"><legend className="mb-3 text-lg font-bold text-brand">آشنایی با کامپیوتر</legend>
          <div className="flex flex-wrap gap-4">{computerSkills.map(skill => <label key={skill} className="inline-flex items-center gap-2"><input type="checkbox" name="computerSkills" value={skill} />{skill}</label>)}</div>
          <Questions fields={[{ key: "computerOther", label: "سایر مهارت‌های کامپیوتری" }]} />
        </fieldset>
        <History group="training" title="دوره‌ها و گواهینامه‌های آموزشی" max={4} />
        <fieldset className="grid gap-4 sm:grid-cols-2"><legend className="mb-3 text-lg font-bold text-brand">مهارت‌ها و علایق</legend><Questions fields={abilities} /></fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2"><legend className="mb-3 text-lg font-bold text-brand">خودارزیابی متقاضی از ۰ تا ۱۰۰</legend><Questions fields={selfScores} /></fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2"><legend className="mb-3 text-lg font-bold text-brand">شرایط همکاری</legend><Questions fields={cooperation} /></fieldset>
        <fieldset className="grid gap-4"><legend className="mb-3 text-lg font-bold text-brand">تأیید و رزومه</legend>
        <Questions fields={[{ key: "signedDate", label: "تاریخ تأیید" }]} />
        <label className="flex items-start gap-2"><input className="mt-1" type="checkbox" name="question.declaration" value="تأیید شد" required />صحت اطلاعات واردشده را تأیید می‌کنم.</label>
        <label className="sm:col-span-2">فایل رزومه (اختیاری)
          <input className={fieldClass} type="file" name="resume" accept=".pdf,application/pdf" aria-describedby="resume-hint" />
          <span id="resume-hint" className="mt-1 block text-sm text-muted">فایل PDF، حداکثر ۵ مگابایت</span>
        </label>
        </fieldset>
      </fieldset>
      {error && <p role="alert" className="mt-4 text-red-700">{error}</p>}
      <button disabled={busy} className="mt-6 rounded-xl bg-brand px-6 py-3 font-bold text-white disabled:opacity-60">{busy ? "در حال ثبت…" : "ارسال درخواست همکاری"}</button>
    </form>
  );
}
