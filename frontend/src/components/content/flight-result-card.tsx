"use client";

import { FlightRouteCard } from "./flight-route-card";
import { PUBLIC_API_BASE_URL } from "@/lib/api/client";

import { MobileInquiryAction } from "@/components/mobile-inquiry-action";
import { CartAddButton } from "@/components/customer-commerce-actions";
import { RefundPolicyButton } from "@/components/content/refund-policy-button";
import {
  type TicketDirection,
  useTicketSelection,
} from "@/components/content/ticket-selection-provider";
import { FlightBoardCard } from "./flight-board-card";
import { formatFlightDate } from "@/lib/persian-date";
import { toPersianDigits } from "@/lib/persian-number";
import { flightCabinLabel } from "@/lib/flight-presentation";
import { hasDetail } from "@/lib/has-detail";
import { formatBaggageAllowance } from "@/lib/baggage";
import { formatCurrency } from "@/lib/currency";
import { formatTravelDuration } from "@/lib/travel-duration";

type FlightResultCardProps = {
  id: number;
  slug: string;
  title: string;
  summary: string;
  serviceCategory: string | null;
  aircraftModel: string | null;
  direction: TicketDirection;
  useReturnLeg?: boolean;
  origin: string | null;
  destination: string | null;
  originAirport: string | null;
  originAirportCode: string | null;
  destinationAirport: string | null;
  destinationAirportCode: string | null;
  departureDate: string | null;
  returnDate: string | null;
  flightClass: string | null;
  departureTime: string | null;
  arrivalTime: string | null;
  returnTime: string | null;
  returnArrivalTime: string | null;
  refundPolicy: string | null;
  provider: string | null;
  providerIconImageId: number | null;
  flightNumber: string | null;
  returnFlightNumber: string | null;
  baggage: string | null;
  stopsCount: number | null;
  availableSeats: number | null;
  price: string | null;
  currency: string;
  isFeatured: boolean;
};

const shownTime = (value: string | null) => value ? toPersianDigits(value.slice(0, 5)) : "—";
const categoryLabels: Record<string, string> = { scheduled: "سیستمی", charter: "چارتر", promotional: "ویژه" };
const airportLabel = (name: string, code: string | null) => code ? `${name} (${code})` : name;

export function FlightResultCard(props: FlightResultCardProps) {
  const selection = useTicketSelection();
  const usesReturnLeg = props.direction === "return" && props.useReturnLeg;
  const baseOrigin = props.originAirport || props.origin || "فرودگاه مبدأ";
  const baseDestination = (
    props.destinationAirport || props.destination || "فرودگاه مقصد"
  );
  const origin = airportLabel(
    usesReturnLeg ? baseDestination : baseOrigin,
    usesReturnLeg ? props.destinationAirportCode : props.originAirportCode,
  );
  const destination = airportLabel(
    usesReturnLeg ? baseOrigin : baseDestination,
    usesReturnLeg ? props.originAirportCode : props.destinationAirportCode,
  );
  const departureTime = usesReturnLeg ? props.returnTime : props.departureTime;
  const arrivalTime = usesReturnLeg ? props.returnArrivalTime : props.arrivalTime;
  const travelDuration = formatTravelDuration(departureTime, arrivalTime);
  const flightNumber = usesReturnLeg
    ? props.returnFlightNumber
    : props.flightNumber;
  const ticketKey = `flight-${props.id}-${props.direction}-${usesReturnLeg ? "embedded" : "direct"}`;
  const selected = selection.isSelected(ticketKey);
  const visible = !selection.roundTrip || selection.activeLeg === props.direction;
  const directionLabel = props.direction === "outbound" ? "بلیت رفت" : "بلیت برگشت";

  if (!visible) return null;

  const price = props.price ? formatCurrency(props.price, props.currency) : "استعلام قیمت";
  const selectTicket = () => selection.selectTicket({
    key: ticketKey,
    direction: props.direction,
    title: props.title,
    provider: props.provider,
    origin,
    destination,
    departureTime,
    arrivalTime,
    price: props.price,
    currency: props.currency,
    travelServiceId: props.id,
  });

  const from = usesReturnLeg ? props.destination || baseDestination : props.origin || baseOrigin;
  const to = usesReturnLeg ? props.origin || baseOrigin : props.destination || baseDestination;
  const date = usesReturnLeg ? props.returnDate : props.departureDate;
  const cabin = flightCabinLabel(props.flightClass) ?? (props.serviceCategory ? categoryLabels[props.serviceCategory] : null);
  const soldOut = props.availableSeats != null && props.availableSeats < 1;
  const selectButton = <button
        aria-pressed={selected}
        className="inline-flex min-h-10 items-center justify-center rounded-md bg-brand px-3 text-xs font-black text-white disabled:opacity-60 lg:w-full lg:text-sm"
        disabled={soldOut}
        onClick={selectTicket}
        type="button"
      >
        {soldOut ? "ظرفیت تکمیل است" : selected ? `${directionLabel} انتخاب شد` : "انتخاب بلیت"}
      </button>;
  return (
    <FlightBoardCard
      id={`ticket-card-${ticketKey}`} origin={from} destination={to} selected={selected}
      roundTrip={selection.roundTrip} price={price} legLabel={selection.roundTrip ? directionLabel : undefined}
      action={!soldOut && !selection.roundTrip
        ? <MobileInquiryAction label="تماس برای استعلام پرواز" description={`${from} به ${to}`}>{selectButton}</MobileInquiryAction>
        : selectButton}
      details={<>
        {(props.isFeatured || hasDetail(props.aircraftModel) || props.stopsCount != null) && (
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 px-3 text-xs text-muted sm:px-0">
            {props.isFeatured && <span className="text-accent-strong">پرفروش</span>}
            {hasDetail(props.aircraftModel) && <span>{props.aircraftModel}</span>}
            {props.stopsCount != null && <span>{props.stopsCount ? `${props.stopsCount.toLocaleString("fa-IR")} توقف` : "بدون توقف"}</span>}
          </div>
        )}
        {hasDetail(props.summary) && <p className="mt-1 line-clamp-2 px-3 text-xs leading-snug text-muted sm:px-0">{props.summary}</p>}
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 sm:px-0">
          {!soldOut && <CartAddButton className={selection.roundTrip ? "min-w-0 flex-1" : "hidden min-w-0 flex-1 sm:block"} buttonClassName="!min-h-10 text-xs sm:text-sm" itemType="flight" travelServiceId={props.id} />}
          <RefundPolicyButton policy={props.refundPolicy} />
        </div>
      </>}
    >
      <FlightRouteCard mobilePreview
        label={props.direction === "outbound" ? "پرواز رفت" : "پرواز برگشت"}
        carrier={props.provider || ""} date={date ? formatFlightDate(date) : undefined}
        logo={props.providerIconImageId ? PUBLIC_API_BASE_URL + "/media/" + props.providerIconImageId : undefined}
        flightNumber={flightNumber} duration={travelDuration || undefined}
        cabin={cabin}
        baggage={hasDetail(props.baggage) ? formatBaggageAllowance(props.baggage) : null}
        origin={{ city: from, code: usesReturnLeg ? props.destinationAirportCode : props.originAirportCode,
          airport: usesReturnLeg ? props.destinationAirport : props.originAirport,
          dateTime: date ?? undefined, time: shownTime(departureTime) }}
        destination={{ city: to, code: usesReturnLeg ? props.originAirportCode : props.destinationAirportCode,
          airport: usesReturnLeg ? props.originAirport : props.destinationAirport, time: shownTime(arrivalTime) }}
      />
    </FlightBoardCard>
  );
}
