"use client";

import { CheckoutCoupon, couponRequest, type Coupon } from "@/components/checkout/checkout-coupon";
import { MobileInquiryAction, useMobileInquiryRedirect } from "@/components/mobile-inquiry-action";
import { BrowserSelect } from "@/components/ui/browser-select";
import { PurchaseSteps } from "./purchase-steps";
import { TravelerFields, bookingDigits, buyerNameRequired, validBuyerName, emptyTraveler, travelerIssue, type TravelerFieldsValue } from "./traveler-fields";
import { checkoutToday } from "./passenger-date-fields";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";

import { PUBLIC_API_BASE_URL } from "@/lib/api/client";
import { formatCurrency } from "@/lib/currency";
import { formatPersianDate, formatPersianDateTime } from "@/lib/persian-date";

const endpoint = `${PUBLIC_API_BASE_URL}/account/erp-tour-checkouts`;
const box = "rounded-2xl border border-border bg-white p-5";
const field = "min-h-11 w-full rounded-xl border border-border bg-white px-3 py-2 text-brand";
const action = "inline-flex min-h-11 items-center justify-center rounded-xl bg-brand px-5 py-2 font-bold text-white disabled:opacity-50";
const secondary = "inline-flex min-h-10 items-center rounded-xl border border-border px-3 py-2 text-sm font-bold text-brand";

export type TourAmount = { currencyCode: string; amount: string };
export type TourInvoice = TourReview & { id: string; preInvoiceNumber: string; contractNumber?: string | null; createdAt: string; expiresAt: string; state: "processing" | "awaiting_payment" | "expired" | "cancelled"; paymentEnabled: false };
export function hasTourContract(invoice: TourInvoice) {
  return typeof invoice.contractNumber === "string" && /^(?=.*[1-9])[0-9]{1,40}$/.test(invoice.contractNumber);
}
type TourRoom = { pricePublicationId: string; roomCode: string; board: string | null; name: string; hotelName: string; checkIn: string; checkOut: string; adults: number; childAgeRanges: [number, number][]; prices: TourAmount[] };
type TourOffer = { publicationId: string; title: string; routeLabel: string; departureDate: string; returnDate: string | null; passportRequired: boolean; flights?: { origin: string; destination: string; departureAt: string; arrivalAt: string; carrier: string; number: string }[]; rooms: TourRoom[] };
type TourReview = { coupon?: Coupon | null; title: string; routeLabel: string; departureDate: string; hotelName: string; roomCount: number; passengerCount: number; totals: TourAmount[]; quoteVersion: string };

export function tourAmountText(prices: TourAmount[]) {
  return prices.map(({ amount, currencyCode }) => formatCurrency(amount, currencyCode)).join(" + ");
}

export function tourInvoiceAmount(invoice: TourInvoice) {
  return invoice.coupon
    ? formatCurrency(invoice.coupon.net, "IRR")
    : tourAmountText(invoice.totals);
}

function value(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

function roomKey(room: TourRoom) {
  return JSON.stringify([room.pricePublicationId, room.roomCode]);
}

function errorMessage(payload: unknown) {
  const detail = typeof payload === "object" && payload !== null && "detail" in payload ? payload.detail : null;
  return typeof detail === "string" ? detail : "اطلاعات واردشده را بررسی کنید و دوباره تلاش کنید.";
}

export function ErpTourCheckout({ publicationId, initialHotel }: { publicationId: string; initialHotel?: string }) {
  const [step, setStep] = useState(0);
  const redirectToInquiry = useMobileInquiryRedirect();
  const router = useRouter();
  const nextId = useRef(1);
  const fallbackKey = useRef<{ quote: string; key: string } | null>(null);
  const [offer, setOffer] = useState<TourOffer | null>(null);
  const [selection, setSelection] = useState<{ quoteVersion?: string }>({});
  const [coupon, setCoupon] = useState<Coupon | null>(null);
  const [checking, setChecking] = useState(false);
  const [review, setReview] = useState<TourReview | null>(null);
  const [reviewRooms, setReviewRooms] = useState<TourRoom[]>([]);
  const [rooms, setRooms] = useState([0]);
  const [passengers, setPassengers] = useState([0]);
  const [travelers, setTravelers] = useState<Record<number, TravelerFieldsValue>>({});
  const [roomAssignments, setRoomAssignments] = useState<Record<number, number | undefined>>({ 0: 0 });
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [requiresLogin, setRequiresLogin] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    fetch(`${endpoint}/offers/${encodeURIComponent(publicationId)}`, { cache: "no-store", signal: abort.signal })
      .then(async response => {
        if (response.status === 401) { setRequiresLogin(true); return; }
        const data = await response.json();
        if (!response.ok) { setMessage(errorMessage(data)); return; }
        setOffer(data as TourOffer);
      })
      .catch(() => { if (!abort.signal.aborted) setMessage("دریافت نرخ و ظرفیت تور ممکن نشد."); })
      .finally(() => { if (!abort.signal.aborted) setLoading(false); });
    return () => abort.abort();
  }, [publicationId]);

  function keyFor(quote: string) {
    if (fallbackKey.current?.quote === quote) return fallbackKey.current.key;
    const storageKey = `jahan-tour-pre-invoice:${publicationId}`;
    let key = crypto.randomUUID();
    try {
      const stored = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
      if (stored?.quote === quote && typeof stored.key === "string") key = stored.key;
      else sessionStorage.setItem(storageKey, JSON.stringify({ quote, key }));
    } catch {}
    fallbackKey.current = { quote, key };
    return key;
  }

  function changePassengerCount(value: number) {
    const count = Math.max(1, Math.min(20, Math.floor(value) || 1));
    const added = Array.from({ length: Math.max(0, count - passengers.length) }, () => nextId.current++);
    setPassengers([...passengers.slice(0, count), ...added]);
    if (rooms.length === 1) setRoomAssignments(current => ({ ...current, ...Object.fromEntries(added.map(id => [id, rooms[0]])) }));
    setReview(null);
    setMessage("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    if (event.defaultPrevented) return;
    event.preventDefault();
    if (redirectToInquiry()) return;
    if (!offer || pending || checking) return;
    const controls = event.currentTarget.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select");
    for (const control of controls) {
      if (!control.closest("[hidden]") && !control.reportValidity()) return;
    }
    const form = new FormData(event.currentTarget);
    if (step === 0) {
      if (passengers.some(id => !rooms.includes(roomAssignments[id] ?? -1)) || rooms.some(room => !passengers.some(id => roomAssignments[id] === room))) {
        setMessage("هر مسافر را به یک اتاق تخصیص دهید و برای هر اتاق دست‌کم یک مسافر انتخاب کنید.");
        return;
      }
      if (new Set(rooms.map(id => {
        const selected = offer.rooms.find(room => roomKey(room) === value(form, `room-code-${id}`));
        return selected && JSON.stringify([selected.hotelName, selected.checkIn, selected.checkOut]);
      })).size > 1) {
        setMessage("همهٔ اتاق‌ها را از یک هتل و یک بازهٔ اقامت انتخاب کنید.");
        return;
      }
      setMessage("");
      setStep(1);
      return;
    }
    if (!validBuyerName(value(form, "buyer-name"))) {
      setMessage(buyerNameRequired);
      setStep(1);
      setReview(null);
      return;
    }
    const confirmed = review && form.has("confirm");
    const departure = offer.returnDate ?? offer.departureDate;
    const people = passengers.map(id => travelers[id] ?? emptyTraveler);
    const invalidPassenger = people.findIndex(person => travelerIssue(person, offer.passportRequired, departure));
    if (invalidPassenger >= 0) {
      setMessage(`مسافر ${(invalidPassenger + 1).toLocaleString("fa-IR")} · ${travelerIssue(people[invalidPassenger], offer.passportRequired, departure)}`);
      setStep(1);
      setReview(null);
      return;
    }
    const payload = {
      publicationId: offer.publicationId,
      buyer: {
        fullName: value(form, "buyer-name"), phone: bookingDigits(value(form, "buyer-phone")), address: value(form, "buyer-address"),
        postalCode: bookingDigits(value(form, "buyer-postal")) || null, landline: bookingDigits(value(form, "buyer-landline")) || null,
      },
      passengers: people.map(person => ({
        firstName: (offer.passportRequired ? person.firstNameEn : person.firstName).trim(),
        lastName: (offer.passportRequired ? person.lastNameEn : person.lastName).trim(),
        birthDate: person.birthDate, gender: person.gender, nationalCode: person.nationalCode || null,
        ...(offer.passportRequired ? {
          passportNumber: person.passportNumber.trim(), passportFirstName: person.firstNameEn.trim(),
          passportLastName: person.lastNameEn.trim(), passportExpiry: person.passportExpiryDate,
          nationality: person.nationality,
        } : {}),
        phone: person.phone.trim() || null, email: person.email.trim() || null,
      })),
      rooms: rooms.map(id => {
        const room = offer.rooms.find(item => roomKey(item) === value(form, `room-code-${id}`));
        return {
          pricePublicationId: room?.pricePublicationId, roomCode: room?.roomCode,
          passengerIndexes: passengers.flatMap((passenger, index) => roomAssignments[passenger] === id ? [index] : []),
        };
      }),
      ...(confirmed ? couponRequest(coupon) : {}),
      quoteVersion: confirmed ? review.quoteVersion : null,
    };
    setPending(true);
    setMessage("");
    try {
      const headers = new Headers({ "Content-Type": "application/json" });
      if (confirmed) headers.set("Idempotency-Key", keyFor(coupon ? JSON.stringify([review.quoteVersion, coupon.code, coupon.discount]) : review.quoteVersion));
      const response = await fetch(confirmed ? endpoint : `${endpoint}/review`, {
        method: "POST", headers, body: JSON.stringify(payload), cache: "no-store",
      });
      if (response.status === 401) { setRequiresLogin(true); return; }
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 409) { setReview(null); setStep(1); }
        setMessage(errorMessage(data));
        return;
      }
      if (confirmed) {
        const invoice = data as TourInvoice | null;
        if (
          !invoice ||
          !hasTourContract(invoice) ||
          typeof invoice.id !== "string" ||
          invoice.paymentEnabled !== false
        ) {
          setMessage("وضعیت پیش‌فاکتور مشخص نشد. ثبت را دوباره بررسی کنید.");
          return;
        }
        if (invoice.state !== "awaiting_payment") {
          setMessage(invoice.state === "cancelled" ? "این قرارداد در آوینا لغو شده است." : "اعتبار این پیش‌فاکتور به پایان رسیده است.");
          return;
        }
        router.push(`/payment/waiting/?tour=${encodeURIComponent(invoice.id)}`);
      } else {
        setReviewRooms(rooms.map(id => offer.rooms.find(room => roomKey(room) === value(form, `room-code-${id}`))!));
        setSelection({ ...payload, quoteVersion: data.quoteVersion });
        setCoupon(null);
        setReview(data as TourReview);
        setStep(2);
      }
    } catch {
      setMessage("ارتباط با سایت برقرار نشد. دوباره تلاش کنید.");
    } finally {
      setPending(false);
    }
  }

  if (requiresLogin) return <div className={box}>
    <p className="mb-3">برای خرید تور وارد حساب کاربری شوید.</p>
    <Link className={action} href={`/account/?next=${encodeURIComponent(`/tours/checkout/?offer=${publicationId}${initialHotel ? `&hotel=${encodeURIComponent(initialHotel)}` : ""}`)}`}>ورود به حساب کاربری</Link>
  </div>;
  if (loading) return <p role="status" className={box}>در حال دریافت گزینه‌های تور…</p>;
  if (!offer) return <p role="alert" className={box}>{message}</p>;

  const matchedRoom = offer.rooms.find(room => room.hotelName === initialHotel);
  const initialRoom = matchedRoom ? roomKey(matchedRoom) : "";
  return <form noValidate className="space-y-5" onSubmit={submit} onChange={event => {
    if ((event.target as HTMLElement).closest("[data-coupon]")) return;
    if (!(event.target instanceof HTMLInputElement) || event.target.name !== "confirm") setReview(null);
  }}>
    <header className="rounded-2xl bg-brand p-6 text-white">
      <h1 className="text-2xl font-black">{offer.title}</h1>
      <p className="mt-2 text-sm">{offer.routeLabel} · {formatPersianDate(offer.departureDate)}{offer.returnDate && ` تا ${formatPersianDate(offer.returnDate)}`}</p>
    </header>
    <PurchaseSteps labels={["انتخاب اتاق", "خریدار و مسافران", "بازبینی و ثبت"]} current={step}
      canOpen={index => !pending && index <= step}
      onOpen={index => { if (index < step) { setReview(null); setMessage(""); setStep(index); } }} />
    <div hidden={step !== 0} className="space-y-4">
    <section className={box} aria-label="تعداد مسافران">
      <label className="grid max-w-40 gap-2 text-sm font-bold text-brand">تعداد مسافران
        <input type="number" min={1} max={20} className={field} value={passengers.length}
          onChange={event => changePassengerCount(Number(event.target.value))} />
      </label>
    </section>
    <fieldset className={`${box} space-y-3`} disabled={pending || checking}>
      <legend className="px-2 font-black text-brand">اتاق‌های انتخابی</legend>
      {rooms.map((id, index) => <fieldset key={id} className="space-y-3 rounded-xl border border-border p-3">
        <legend className="px-2 font-bold">اتاق {(index + 1).toLocaleString("fa-IR")}</legend>
        <label className="grid gap-2 text-sm font-bold">هتل و ترکیب اتاق
          <BrowserSelect className={field} required name={`room-code-${id}`} defaultValue={index === 0 ? initialRoom : ""}>
            <option value="">انتخاب اتاق</option>
            {offer.rooms.map(room => <option key={roomKey(room)} value={roomKey(room)}>{room.hotelName} · {room.name}{room.board && ` · ${room.board}`} · {room.adults.toLocaleString("fa-IR")} بزرگسال{room.childAgeRanges.map(([min, max]) => ` + کودک ${min.toLocaleString("fa-IR")} تا کمتر از ${max.toLocaleString("fa-IR")} سال`).join("")} · {tourAmountText(room.prices)}</option>)}
          </BrowserSelect>
        </label>
        <div className="flex flex-wrap items-center gap-3 text-sm" aria-label={`مسافران اتاق ${index + 1}`} role="group">
          {passengers.map((passenger, personIndex) => <label key={passenger} className="flex items-center gap-2 rounded-lg bg-surface-muted px-3 py-2">
            <input type="checkbox" checked={roomAssignments[passenger] === id}
              onChange={event => {
                const nextRoom = event.currentTarget.checked ? id : undefined;
                setRoomAssignments(current => ({ ...current, [passenger]: nextRoom }));
                setMessage("");
              }} />
            مسافر {(personIndex + 1).toLocaleString("fa-IR")}
          </label>)}
        </div>
        {rooms.length > 1 && <button className={secondary} type="button" onClick={() => { setRooms(current => current.filter(room => room !== id)); setReview(null); }}>حذف این اتاق</button>}
      </fieldset>)}
      <button type="button" className={`${secondary} disabled:opacity-50`} disabled={rooms.length >= 20} onClick={() => { const id = nextId.current++; setRooms(current => [...current, id]); setReview(null); }}>افزودن اتاق</button>
    </fieldset>
    </div>
    <div hidden={step !== 1} className="space-y-5">
    <fieldset className={`${box} grid gap-3 sm:grid-cols-2 lg:grid-cols-3`} disabled={pending || checking}>
      <legend className="px-2 font-black text-brand">اطلاعات خریدار</legend>
      <label>نام کامل خریدار<input autoComplete="name" required name="buyer-name" className={field} /></label>
      <label>شماره همراه خریدار<input autoComplete="tel" required dir="ltr" type="tel" name="buyer-phone" className={field} /></label>
      <label>نشانی<input autoComplete="street-address" required name="buyer-address" className={field} /></label>
      <label>تلفن ثابت (اختیاری)<input dir="ltr" type="tel" name="buyer-landline" className={field} /></label>
      <label>کد پستی (اختیاری)<input dir="ltr" inputMode="numeric" name="buyer-postal" className={field} /></label>
    </fieldset>
    <section className="space-y-4" aria-label="اطلاعات مسافران">
      {passengers.map((id, index) => <fieldset key={id} className={box} disabled={pending || checking}>
        <legend className="px-2 font-black text-brand">مسافر {(index + 1).toLocaleString("fa-IR")}</legend>
        <TravelerFields traveler={travelers[id] ?? emptyTraveler} index={index} international={offer.passportRequired}
          birthMax={checkoutToday()} expiryAfter={offer.returnDate ?? offer.departureDate}
          onChange={changes => setTravelers(current => ({ ...current, [id]: { ...(current[id] ?? emptyTraveler), ...changes } }))} />
      </fieldset>)}
    </section>
    </div>
    {review && <section className={`${box} space-y-3`} aria-live="polite">
      <h2 className="font-black text-brand">تأیید اطلاعات سفر</h2>
      <p>{review.hotelName} · {review.roomCount.toLocaleString("fa-IR")} اتاق · {review.passengerCount.toLocaleString("fa-IR")} مسافر</p>
      <p>{review.routeLabel} · {formatPersianDate(review.departureDate)}{offer.returnDate && ` تا ${formatPersianDate(offer.returnDate)}`}</p>
      {offer.flights?.map((leg, i) => <div key={i} className="rounded-xl border border-border p-3">
        <strong>{i ? "پرواز برگشت" : "پرواز رفت"} · {leg.origin} به {leg.destination}</strong>
        <p>{leg.carrier} · پرواز <bdi>{leg.number}</bdi></p>
        <p>حرکت {formatPersianDateTime(leg.departureAt)} · ورود {formatPersianDateTime(leg.arrivalAt)}</p>
      </div>)}
      {reviewRooms.map((room, i) => <section key={rooms[i]} className="space-y-2 rounded-xl border border-border p-4">
        <h3 className="font-bold">اتاق {(i+1).toLocaleString("fa-IR")} · {room.name} {room.board && `· ${room.board}`}</h3>
        <p>ورود {formatPersianDate(room.checkIn)} · خروج {formatPersianDate(room.checkOut)}</p>
        <p>نرخ اتاق · {tourAmountText(room.prices)}</p>
        {passengers.filter(id => roomAssignments[id] === rooms[i]).map(id => {
          const person = travelers[id];
          return <p key={id}>{offer.passportRequired ? person.firstNameEn + " " + person.lastNameEn : person.firstName + " " + person.lastName} · {offer.passportRequired ? "گذرنامه" : "کد ملی"} <bdi>{offer.passportRequired ? person.passportNumber : person.nationalCode}</bdi></p>;
        })}
      </section>)}
      <div className="flex gap-3">{["ویرایش اتاق‌ها", "ویرایش مسافران"].map((label, index) => <button key={label} type="button" className={secondary} disabled={pending || checking} onClick={() => { setReview(null); setStep(index); }}>{label}</button>)}</div>
      <div data-coupon>
        <CheckoutCoupon totals={review.totals} summary={tourAmountText(review.totals)}
          endpoint={endpoint} selection={selection} applied={coupon}
          disabled={pending} onPending={setChecking} onApply={value => {
            setCoupon(value);
            const confirm = document.querySelector<HTMLInputElement>('input[name="confirm"]');
            if (confirm) confirm.checked = false;
          }} />
      </div>
      <label className="flex gap-2"><input required name="confirm" type="checkbox" />اطلاعات و مبلغ پیش‌فاکتور را تأیید می‌کنم.</label>
    </section>}
    {message && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{message}</p>}
    {step > 0 && <button type="button" disabled={pending || checking} className={secondary} onClick={() => { setStep(step - 1); setReview(null); setMessage(""); }}>مرحلهٔ قبل</button>}
    <MobileInquiryAction label="تماس برای استعلام تور و هتل"><button type="submit" className={action} disabled={pending || checking}>{pending ? "در حال بررسی…" : review ? "تأیید و ثبت قرارداد تور" : step === 0 ? "ادامه به مشخصات مسافران" : "مشاهده خلاصه و قیمت نهایی"}</button></MobileInquiryAction>
  </form>;
}
