"use client";

import { MobileInquiryAction } from "@/components/mobile-inquiry-action";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TravelCheckout } from "./travel-checkout";
import { Suspense, useEffect, useRef, useState } from "react";

import { CartAddButton } from "@/components/customer-commerce-actions";
import { AccountForm } from "@/components/account-form";
import { PassengerCheckoutModal, type PassengerCheckoutData } from "@/components/passenger-checkout-modal";
import { TourPriceBreakdown } from "@/components/content/tour-price-breakdown";
import { formatPersianDate } from "@/lib/persian-date";
import { formatCurrency } from "@/lib/currency";
import { directTourAmount, finishDirectTourRequest, pendingDirectTourRequest } from "@/lib/direct-tour-request";
import type { TourPriceSummary } from "@/lib/currency-conversion";
import { FlightCheckoutSteps } from "@/components/content/flight-checkout-steps";
import { PUBLIC_API_BASE_URL } from "@/lib/api/client";
import { readCustomerSession } from "@/lib/customer-session";
import { getTourPassengerCounts } from "@/lib/tour-passenger-counts";
import { CalendarIcon, HotelIcon, SuitcaseIcon, UsersIcon } from "@/components/layout/site-icons";
import styles from "./tour-reservation.module.css";

export type TourCheckoutSelection = {
  hotelSummary?: string;
  departureDate?: string | null;
  priceSummary: TourPriceSummary;
  country?: string | null;
  lastTravelDay?: string | null;
  combinedDeparturePriceId?: number;
  tourHotelPriceId?: number;
  departureId: number;
  roomSelection: Record<string, number>;
  tourId: number;
};

export function CombinedTourCheckout({ hotelSummary, departureDate, country, lastTravelDay, priceSummary, combinedDeparturePriceId, departureId, roomSelection, tourHotelPriceId, tourId }: TourCheckoutSelection) {
  const router = useRouter();
  const [bookingId, setBookingId] = useState<number | null>(null);
  const [addingToCart, setAddingToCart] = useState(false);
  const [cartItem, setCartItem] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [passengers, setPassengers] = useState<PassengerCheckoutData[]>([]);
  const [confirmedAmount, setConfirmedAmount] = useState<number | null>(null);
  const [sessionState, setSessionState] = useState<"loading" | "signIn" | "ready" | "error">("loading");
  const [sessionAttempt, setSessionAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const customerId = useRef<number | null>(null);
  const [revisedPrice, setRevisedPrice] = useState<{ total: number | null } | null>(null);
  const payable = revisedPrice ? revisedPrice.total : directTourAmount(priceSummary.total);
  const termsAccepted = payable !== null && confirmedAmount === payable;
  const [notice, setNotice] = useState("");
  const [bookingNumber, setBookingNumber] = useState("");
  const counts = getTourPassengerCounts([{ itemType: "tour", roomSelection }]);

  useEffect(() => {
    let active = true;
    void readCustomerSession().then(async response => {
      const session = response.ok ? await response.json() : null;
      if (!active) return;
      if (response.status === 401 || response.status === 403) { setSessionState("signIn"); return; }
      const id = session?.user?.id;
      if (!Number.isSafeInteger(id) || id < 1) { setSessionState("error"); return; }
      if (customerId.current !== null && customerId.current !== id) {
        setPassengers([]);
        setConfirmedAmount(null);
        setRevisedPrice(null);
        setNotice("");
      }
      customerId.current = id;
      setSessionState("ready");
    }).catch(() => { if (active) setSessionState("error"); });
    return () => { active = false; };
  }, [sessionAttempt]);

  function checkSession() {
    setSessionState("loading");
    setSessionAttempt(attempt => attempt + 1);
  }

  async function submit() {
    if (addingToCart || !passengers.length || !termsAccepted || submitting.current || bookingNumber || payable === null || customerId.current === null) return;
    submitting.current = true;
    setBusy(true);
    setNotice("");
    try {
      const payload = {
        acceptedTotalIrt: payable,
        tourSelection: { itemType: "tour", tourId, tourDepartureId: departureId, combinedDeparturePriceId, tourHotelPriceId, roomSelection: Object.fromEntries(Object.entries(roomSelection).sort(([a], [b]) => a.localeCompare(b))) },
        termsAccepted,
        passengers: passengers.map((passenger) => ({
          ...passenger,
          fatherName: passenger.fatherName || null,
          firstNameEn: passenger.firstNameEn || null,
          lastNameEn: passenger.lastNameEn || null,
          age: passenger.age ? Number(passenger.age) : null,
          birthDate: passenger.birthDate || null,
          passportExpiryDate: passenger.passportExpiryDate || null,
          email: passenger.email || null,
          petWeightKg: passenger.hasPet && passenger.petWeightKg ? Number(passenger.petWeightKg) : null,
        })),
      };
      const pending = await pendingDirectTourRequest(customerId.current, JSON.stringify(payload));
      const response = await fetch(`${PUBLIC_API_BASE_URL}/account/bookings`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, directRequestKey: pending.requestKey }),
      });
      if (response.status === 401) {
        setSessionState("signIn");
        return;
      }
      const result = await response.json().catch(() => null);
      if (response.status === 409 && result?.detail?.code === "price_changed") {
        finishDirectTourRequest(pending);
        setConfirmedAmount(null);
        setRevisedPrice({ total: directTourAmount(result.detail.finalTotalIrt) });
        setNotice("قیمت تور تغییر کرده است. مبلغ جدید را پیش از ثبت بررسی کنید.");
        return;
      }
      if (!response.ok || !result?.bookingNumber || !Number.isSafeInteger(result.id) || result.id < 1) {
        setNotice(typeof result?.detail === "string" ? result.detail : result?.detail?.message ?? "ثبت درخواست رزرو انجام نشد. دوباره تلاش کنید.");
        return;
      }
      finishDirectTourRequest(pending);
      setBookingNumber(result.bookingNumber);
      setBookingId(result.id);
      router.push(`/payment/waiting/?booking=${result.id}`);
    } catch {
      setNotice("ارتباط با سرور برقرار نشد.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  const guests = counts && [
    counts.adults && `${counts.adults.toLocaleString("fa-IR")} بزرگسال`,
    counts.children && `${counts.children.toLocaleString("fa-IR")} کودک`,
    counts.infants && `${counts.infants.toLocaleString("fa-IR")} نوزاد`,
  ].filter(Boolean).join("، ");
  const travelDates = departureDate
    ? [formatPersianDate(departureDate), lastTravelDay && lastTravelDay !== departureDate ? formatPersianDate(lastTravelDay) : null].filter(Boolean).join(" تا ")
    : null;
  const total = payable;
  const reviewOpen = passengers.length > 0 && !editing;

  return (
    <div className={styles.checkout}>
      <FlightCheckoutSteps current={bookingNumber || cartItem ? 2 : passengers.length && !editing ? 1 : 0} label="مراحل رزرو تور" />
      {bookingNumber ? (
        <div className={styles.status}>
          <p>شمارهٔ پیگیری <bdi>{bookingNumber}</bdi></p>
          <Link className="font-bold text-brand underline" href={`/payment/waiting/?booking=${bookingId}`}>وضعیت همین سفارش و پرداخت</Link>
        </div>
      ) : payable === null ? (
        <div className="space-y-3" role="status">
          <p>قیمت نهایی این تور نیاز به استعلام دارد.</p>
          <MobileInquiryAction label="تماس برای استعلام تور و هتل"><Link className="font-bold text-brand underline" href="/contact/">تماس با کارشناسان</Link></MobileInquiryAction>
        </div>
      ) : sessionState === "loading" ? <p role="status">در حال بررسی حساب کاربری…</p>
        : sessionState === "error" ? <div role="alert">ارتباط با سرور برقرار نشد. <button type="button" onClick={checkSession}>تلاش دوباره</button></div>
        : sessionState === "signIn" ? (
        <Suspense fallback={null}>
          <AccountForm compact refreshAfterAuthentication={false} onAuthenticated={checkSession} />
        </Suspense>
      ) : cartItem ? <TravelCheckout selection={{itemId: cartItem, passengers}} /> : (
        <div className={styles.columns}>
          <aside className={styles.summary} aria-labelledby="tour-reservation-summary">
            <div className={styles.summaryHeading}>
              <SuitcaseIcon className="size-5" aria-hidden="true" />
              <h2 id="tour-reservation-summary">خلاصهٔ رزرو</h2>
            </div>
            {(hotelSummary || travelDates || guests) && (
              <dl className={styles.summaryDetails}>
                {hotelSummary && (
                  <div>
                    <dt><HotelIcon aria-hidden="true" /> اقامت</dt>
                    <dd><bdi>{hotelSummary}</bdi></dd>
                  </div>
                )}
                {travelDates && (
                  <div>
                    <dt><CalendarIcon aria-hidden="true" /> تاریخ سفر</dt>
                    <dd>{travelDates}</dd>
                  </div>
                )}
                {guests && (
                  <div>
                    <dt><UsersIcon aria-hidden="true" /> مسافران</dt>
                    <dd>{guests}</dd>
                  </div>
                )}
              </dl>
            )}
            <div className={styles.summaryPrice}>
              <span>مبلغ نهایی رزرو</span>
              <strong>{total === null ? "نیاز به استعلام" : <bdi>{formatCurrency(total, "IRT")}</bdi>}</strong>
              {!revisedPrice && priceSummary.foreign.length > 0 && (
                <details className={styles.breakdown}>
                  <summary>ریز محاسبهٔ قیمت</summary>
                  <TourPriceBreakdown summary={priceSummary} />
                </details>
              )}
            </div>
          </aside>
          <div className={styles.formColumn}>
            <PassengerCheckoutModal inline reservationLayout lastTravelDay={lastTravelDay} requiresPassport={!!country?.trim() && !/^(ایران|ايران|iran|irn|ir)$/i.test(country.trim())} fixedPassengerCounts={counts} initialPassengers={passengers} open={editing || !passengers.length}
              onClose={() => undefined} onComplete={value => { setPassengers(value); setEditing(false); setConfirmedAmount(null); }} />
            {reviewOpen ? (
              <section className={styles.review} aria-labelledby="tour-review-heading">
                <h2 id="tour-review-heading">بازبینی و تأیید رزرو</h2>
                <div className={styles.reviewPassengers}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-bold text-brand">مسافران ({passengers.length.toLocaleString("fa-IR")})</h3>
                    <button type="button" className="min-h-10 text-sm font-bold text-brand underline" disabled={busy || addingToCart} onClick={() => {
                      setEditing(true);
                      setConfirmedAmount(null);
                      setNotice("");
                    }}>ویرایش اطلاعات مسافران</button>
                  </div>
                  <ul className={styles.reviewList}>{passengers.map((person, i) => (
                    <li className="grid min-w-0 gap-1" key={i}>
                      <strong className="break-words text-sm text-brand"><bdi>{person.firstNameEn || person.firstName} {person.lastNameEn || person.lastName}</bdi></strong>
                      <span className="text-xs text-muted">{person.passportNumber ? "گذرنامه" : "کد ملی"} · <bdi>{person.passportNumber || person.nationalCode}</bdi></span>
                    </li>
                  ))}</ul>
                </div>
                <div className={styles.reviewActions}>
                  <CartAddButton buttonClassName={styles.alternativePayment} itemType="tour" tourId={tourId} tourDepartureId={departureId} tourHotelPriceId={tourHotelPriceId}
                    combinedDeparturePriceId={combinedDeparturePriceId} roomSelection={roomSelection} disabled={busy}
                    onPendingChange={setAddingToCart} onAdded={setCartItem} idleLabel="انتخاب اقساط، اعتبار آژانس یا کد تخفیف" />
                  <label className={styles.terms}>
                    <input type="checkbox" disabled={busy} checked={termsAccepted} onChange={(event) => setConfirmedAmount(event.target.checked ? payable : null)} />
                    <span><Link href="/terms/" target="_blank" className="font-bold underline">شرایط خرید و استرداد</Link> و مبلغ {formatCurrency(payable, "IRT")} را تأیید می‌کنم.</span>
                  </label>
                  <MobileInquiryAction label="تماس برای استعلام تور و هتل"><button type="button" disabled={busy || addingToCart || !termsAccepted} className={styles.confirm} onClick={() => void submit()}>
                    {busy ? "در حال ثبت…" : "ثبت درخواست رزرو"}
                  </button></MobileInquiryAction>
                </div>
              </section>
            ) : null}
            {notice ? <p role="alert" className={styles.alert}>{notice}</p> : null}
          </div>
        </div>
      )}
    </div>
  );
}
