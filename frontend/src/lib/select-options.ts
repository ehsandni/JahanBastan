import { Children, isValidElement, type ReactNode } from "react";

export type SelectChoice = { value: string; label: string; disabled: boolean; group?: string; description?: string; searchText?: string };

export function selectText(children: ReactNode): string {
  return Children.toArray(children).map(child => typeof child === "string" || typeof child === "number"
    ? String(child) : isValidElement<{ children?: ReactNode }>(child) ? selectText(child.props.children) : "").join("");
}

export function selectChoices(children: ReactNode, group?: string, disabled = false): SelectChoice[] {
  return Children.toArray(children).flatMap(child => {
    if (!isValidElement<{ children?: ReactNode; value?: string | number; label?: string; disabled?: boolean; "data-description"?: string; "data-search-text"?: string }>(child)) return [];
    const props = child.props;
    if (child.type === "option") {
      const text = selectText(props.children).replace(/\s+/g, " ").trim();
      return [{ value: String(props.value ?? text), label: props.label ?? text, disabled: disabled || Boolean(props.disabled), group, description: props["data-description"], searchText: props["data-search-text"] }];
    }
    return selectChoices(props.children, child.type === "optgroup" ? props.label : group, disabled || Boolean(props.disabled));
  });
}

export type SelectKind = "short" | "list" | "catalog" | "rating" | "currency" | "sort" | "numeric" | "month";

export function selectPresentation(label: string, name: string | undefined, options: ReadonlyArray<SelectChoice>, forceSearch?: boolean) {
  const items = options.filter(option => option.value !== "" && !option.disabled);
  const heading = `${name || ""} ${label}`;
  const numeric = items.length > 0 && items.every(option => /^\d+$/.test(option.value));
  let kind: SelectKind = "list";
  if (/مرتب|(?:^|\s)sort(?:\s|$)/i.test(heading)) kind = "sort";
  else if (/ارز|واحد قیمت|currency/i.test(heading)) kind = "currency";
  else if (/ستاره|امتیاز|rating/i.test(heading) && numeric && items.every(option => Number(option.value) >= 1 && Number(option.value) <= 5)) kind = "rating";
  else if (/(?:،|^|\s)(?:روز|سال)(?:\s|$)/.test(label) && numeric) kind = "numeric";
  else if (/(?:،|^|\s)ماه(?:\s|$)/.test(label) && numeric && items.length <= 12) kind = "month";
  else if (items.some(option => option.label.length > 65 || option.label.includes(" · ")) || /bookingId|room-code|رزرو|ترکیب اتاق/i.test(heading)) kind = "catalog";
  else if (items.length >= 2 && items.length <= 4 && items.every(option => option.label.length < 28)) kind = "short";
  const searchable = kind === "month" || (kind === "numeric" && items.length <= 31) ? false : forceSearch ?? (items.length > (kind === "catalog" ? 6 : 10));
  const surface = searchable ? "search" : kind === "sort" || kind === "catalog" ? "sheet" : "popover";
  return { kind, count: items.length, searchable, surface };
}

export function selectOptionDescription(kind: SelectKind, option: SelectChoice) {
  if (option.description) return option.description;
  if (kind === "sort") return ({ recommended: "ترتیب پیشنهادی سایت", departure: "از زودترین زمان حرکت", "price-asc": "از کمترین به بیشترین قیمت", "price-desc": "از بیشترین به کمترین قیمت" } as Record<string, string>)[option.value];
  return undefined;
}

export function selectFieldLabel(name?: string) {
  return ({ status: "وضعیت", guestRating: "امتیاز کاربران", rating: "امتیاز", starRating: "تعداد ستاره", country: "کشور", city: "شهر", role: "نقش کاربری", serviceType: "نوع خدمت", category: "دسته‌بندی", appliesTo: "نمایش برای", currency: "واحد پول", bookingId: "رزرو", sort: "مرتب‌سازی", transportClass: "نوع ناوگان" } as Record<string, string>)[name || ""] || "انتخاب گزینه";
}

export function normalizeSelectText(value: string) {
  return value.normalize("NFKC").trim().toLocaleLowerCase("fa-IR").replace(/[يى]/g, "ی").replace(/ك/g, "ک")
    .replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) - (digit >= "۰" ? 1776 : 1632))).replace(/\s+/g, " ");
}

export function nextSelectIndex(options: ReadonlyArray<SelectChoice>, current: number, key: string) {
  const enabled = options.flatMap((option, index) => option.disabled ? [] : [index]);
  if (!enabled.length) return -1;
  if (key === "Home") return enabled[0];
  if (key === "End") return enabled.at(-1)!;
  const index = enabled.indexOf(current);
  if (index < 0) return key === "ArrowUp" ? enabled.at(-1)! : enabled[0];
  return enabled[Math.max(0, Math.min(enabled.length - 1, index + (key === "ArrowUp" ? -1 : 1)))];
}
