export function visaPageTitle(country: string | null, title: string, summary: string, visaType?: string): string {
  const primary = `${title} ${visaType ?? ""}`;
  const text = (/توریست|گردشگر|مهاجرت|تجاری|تحصیل|کاری|tourist|visitor|immigra|business|student|study|work/i.test(primary) ? primary : summary)
    .replace(/غیر\s*مهاجرتی|non[- ]?immigrant/gi, "");
  const kind = /مهاجرت|immigra/i.test(text) ? "مهاجرتی"
    : /توریست|گردشگر|tourist|visitor/i.test(text) ? "توریستی"
      : /تجاری|business/i.test(text) ? "تجاری"
        : /تحصیل|student|study/i.test(text) ? "تحصیلی"
          : /کاری|work/i.test(text) ? "کاری" : "";
  return ["ویزای", kind, country].filter(Boolean).join(" ");
}
