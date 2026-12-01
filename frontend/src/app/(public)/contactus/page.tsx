import type { Metadata } from "next";
import { RecruitmentForm } from "@/components/recruitment-form";

export const metadata: Metadata = {
  title: "همکاری با جهان باستان",
  alternates: { canonical: "/contactus/" },
};

export default function CareersPage() {
  return (
    <section dir="rtl" className="mx-auto max-w-3xl px-4 py-10 sm:py-16">
      <header className="mb-8 border-s-4 border-brand ps-5">
        <h1 className="text-3xl font-black text-brand">همکاری با جهان باستان</h1>
        <p className="mt-3 leading-8">برای هماهنگی مصاحبه، موقعیت شغلی موردنظر، سوابق و راه تماس خود را وارد کنید.</p>
      </header>
      <RecruitmentForm />
    </section>
  );
}
