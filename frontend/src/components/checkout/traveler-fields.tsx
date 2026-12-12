"use client";

import { useId } from "react";
import { PassengerDateFields, checkoutToday } from "@/components/checkout/passenger-date-fields";
import { SiteSelect } from "@/components/ui/site-select";
import { checkoutNationalities } from "@/lib/checkout-nationalities";

export type TravelerFieldsValue = {
  firstName: string;
  lastName: string;
  firstNameEn: string;
  lastNameEn: string;
  nationalCode: string;
  birthDate: string;
  passportNumber: string;
  passportExpiryDate: string;
  gender: "male" | "female" | "unspecified";
  nationality: string;
  phone: string;
  email: string;
};

export const emptyTraveler: TravelerFieldsValue = {
  firstName: "", lastName: "", firstNameEn: "", lastNameEn: "", nationalCode: "", birthDate: "",
  passportNumber: "", passportExpiryDate: "", gender: "unspecified", nationality: "IRN", phone: "", email: "",
};

export const buyerNameRequired = "نام و نام خانوادگی خریدار را کامل وارد کنید.";

export function validBuyerName(value: string) {
  const parts = value.trim().split(/\s+/u);
  return parts.length >= 2 && parts.join(" ") !== "کاربر جهان باستان" &&
    parts.every(part => /\p{L}/u.test(part));
}

export function bookingDigits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) - (digit >= "۰" ? 1776 : 1632)));
}

export function travelerIssue(traveler: TravelerFieldsValue, international: boolean, expiryAfter?: string) {
  if (international) {
    const name = /^[A-Z][A-Z '-]{0,59}$/;
    if (!name.test(traveler.firstNameEn.trim()) || !name.test(traveler.lastNameEn.trim())) return "نام و نام خانوادگی انگلیسی را مطابق گذرنامه وارد کنید.";
    if (!/^[A-Z0-9-]{4,24}$/.test(traveler.passportNumber.trim())) return "شماره گذرنامه معتبر را وارد کنید.";
    if (!traveler.passportExpiryDate || (expiryAfter && traveler.passportExpiryDate < expiryAfter)) return "تاریخ انقضای معتبر گذرنامه را انتخاب کنید.";
    if (!checkoutNationalities.some(country => country.value === traveler.nationality)) return "ملیت مسافر را انتخاب کنید.";
  } else if (!traveler.firstName.trim() || !traveler.lastName.trim()) {
    return "نام و نام خانوادگی مسافر را وارد کنید.";
  }
  if ((!international || traveler.nationalCode) && !/^\d{10}$/.test(traveler.nationalCode)) return "کد ملی ده‌رقمی مسافر را وارد کنید.";
  if (!traveler.birthDate || traveler.birthDate > checkoutToday()) return "روز، ماه و سال تولد مسافر را انتخاب کنید.";
  if (traveler.gender === "unspecified") return "جنسیت مسافر را انتخاب کنید.";
  if (traveler.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(traveler.email.trim())) return "ایمیل مسافر معتبر نیست.";
  return "";
}

const genders = [{ value: "female", label: "زن" }, { value: "male", label: "مرد" }];
const inputClass = "min-h-11 w-full rounded-xl border border-border bg-white px-3 font-normal outline-none focus:border-brand focus:ring-2 focus:ring-brand/15";

export function TravelerFields({ traveler, international, index, onChange, expiryAfter, birthMin, birthMax }: {
  traveler: TravelerFieldsValue;
  international: boolean;
  index: number;
  onChange: (update: Partial<TravelerFieldsValue>) => void;
  expiryAfter?: string;
  birthMin?: string;
  birthMax: string;
}) {
  const id = useId();
  function input(key: Exclude<keyof TravelerFieldsValue, "gender">, label: string, { required = false, latin = false, type = "text" } = {}) {
    const transform = (value: string) => key === "nationalCode" ? bookingDigits(value).replace(/\D/g, "").slice(0, 10)
      : latin ? bookingDigits(value).toUpperCase() : type === "tel" ? bookingDigits(value) : value;
    return <label className="grid min-w-0 gap-2 text-sm font-bold text-brand">
      <span>{label}{required ? " *" : ""}</span>
      <input className={inputClass} dir={latin || key === "nationalCode" || type !== "text" ? "ltr" : undefined}
        type={type} value={traveler[key]} required={required} autoCapitalize={latin ? "characters" : undefined}
        maxLength={key === "nationalCode" ? 10 : key === "passportNumber" ? 24 : type === "email" ? 254 : type === "tel" ? 32 : 60}
        inputMode={key === "nationalCode" ? "numeric" : undefined}
        onChange={event => {
          const element = event.currentTarget;
          const original = element.value;
          const next = transform(original);
          if (original !== next) {
            const { selectionStart, selectionEnd, selectionDirection } = element;
            element.value = next;
            if (selectionStart !== null && selectionEnd !== null) {
              element.setSelectionRange(transform(original.slice(0, selectionStart)).length,
                transform(original.slice(0, selectionEnd)).length, selectionDirection ?? undefined);
            }
          }
          onChange({ [key]: next });
        }} />
    </label>;
  }

  const gender = <div className="grid gap-2 text-sm font-bold text-brand">
    <span>جنسیت *</span>
    <SiteSelect id={`${id}-gender`} required ariaLabel={`جنسیت مسافر ${index + 1}`} options={genders} value={traveler.gender === "unspecified" ? "" : traveler.gender}
      onValueChange={value => onChange({ gender: value === "female" ? "female" : "male" })} />
  </div>;
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
    {international ? input("firstNameEn", "نام انگلیسی مطابق گذرنامه", { required: true, latin: true }) : input("firstName", "نام", { required: true })}
    {international ? input("lastNameEn", "نام خانوادگی انگلیسی مطابق گذرنامه", { required: true, latin: true }) : input("lastName", "نام خانوادگی", { required: true })}
    {international ? input("nationalCode", "کد ملی (در صورت داشتن)") : gender}
    <PassengerDateFields label="تاریخ تولد *" value={traveler.birthDate} min={birthMin} max={birthMax} onChange={birthDate => onChange({ birthDate })} />
    {!international && input("nationalCode", "کد ملی", { required: true })}
    {international && <>
      {input("passportNumber", "شماره گذرنامه", { required: true, latin: true })}
      <PassengerDateFields label="انقضای گذرنامه *" expiry min={expiryAfter} value={traveler.passportExpiryDate}
        onChange={passportExpiryDate => onChange({ passportExpiryDate })} />
      {gender}
      <div className="grid gap-2 text-sm font-bold text-brand">
        <span>ملیت *</span>
        <SiteSelect id={`${id}-nationality`} searchable required ariaLabel={`ملیت مسافر ${index + 1}`} options={checkoutNationalities} value={traveler.nationality}
          onValueChange={nationality => onChange({ nationality })} />
      </div>
    </>}
    {input("phone", "تلفن", { type: "tel" })}
    {input("email", "ایمیل", { type: "email" })}
  </div>;
}
