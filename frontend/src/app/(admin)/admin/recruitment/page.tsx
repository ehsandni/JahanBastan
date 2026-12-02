import Link from "next/link";
import { questionnaireLabels } from "@/components/recruitment-questions";
import { adminFetch, requireAdmin } from "@/lib/admin";

type Application = {
  id: string; createdAt: string; fullName: string; phone: string;
  email: string | null; city: string | null; position: string; experience: string; hasResume: boolean; hasPhoto: boolean; answers: Record<string, string> | null;
};

const pageSize = 20;

export default async function RecruitmentInbox({ searchParams }: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { user, cookieHeader } = await requireAdmin();
  if (!["super_admin", "admin"].includes(user.role)) return <p>دسترسی مشاهدهٔ درخواست‌های همکاری را ندارید.</p>;
  const requested = Number((await searchParams).page);
  const page = Number.isSafeInteger(requested) && requested > 0 && requested <= 1000000 ? requested : 1;
  const response = await adminFetch(`/admin/recruitment?offset=${(page - 1) * pageSize}&limit=${pageSize + 1}`, {
    headers: { cookie: cookieHeader }, cache: "no-store",
  });
  const rows: Application[] = response.ok ? await response.json() : [];
  return (
    <section dir="rtl" className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-3xl font-black text-brand">درخواست‌های همکاری</h1>
      {!response.ok ? <p role="alert">دریافت درخواست‌ها انجام نشد. صفحه را دوباره بارگذاری کنید.</p> :
        rows.length === 0 && <p>در این صفحه درخواست همکاری ثبت نشده است.</p>}
      {rows.slice(0, pageSize).map(row => (
        <details key={row.id} className="rounded-2xl border border-border bg-white p-5">
          <summary className="cursor-pointer font-bold">{row.fullName} · {row.position} · {new Date(row.createdAt).toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran" })}</summary>
          <dl className="mt-4 grid gap-2">
            <div><dt>شماره تماس</dt><dd><a dir="ltr" href={`tel:${row.phone}`}>{row.phone}</a></dd></div>
            {row.email && <div><dt>ایمیل</dt><dd><a href={`mailto:${row.email}`}>{row.email}</a></dd></div>}
            {row.city && <div><dt>شهر محل سکونت</dt><dd>{row.city}</dd></div>}
            {!row.answers && <div><dt>سوابق کاری و مهارت‌ها</dt><dd className="whitespace-pre-wrap break-words">{row.experience}</dd></div>}
            {row.answers && Object.entries(questionnaireLabels).map(([key, label]) => {
              const value = row.answers?.[key];
              return value ? <div key={key}><dt className="font-semibold">{label}</dt><dd className="whitespace-pre-wrap break-words">{value}</dd></div> : null;
            })}
            {row.hasPhoto && <div><dt>عکس پرسنلی</dt><dd><a className="font-bold text-brand underline" href={`/backend-gateway/admin/recruitment/${row.id}/photo`} download>دانلود عکس پرسنلی</a></dd></div>}
            {row.hasResume && <div><dt>فایل رزومه</dt><dd><a className="font-bold text-brand underline" href={`/backend-gateway/admin/recruitment/${row.id}/resume`} download>دانلود رزومه (PDF)</a></dd></div>}
          </dl>
        </details>
      ))}
      <nav aria-label="صفحات درخواست‌های همکاری" className="flex gap-4">
        {page > 1 && <Link href={`?page=${page - 1}`}>صفحه قبل</Link>}
        {rows.length > pageSize && <Link href={`?page=${page + 1}`}>صفحه بعد</Link>}
      </nav>
    </section>
  );
}
